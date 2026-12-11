/**
 * Lógica de negocio de canales: CRUD de integraciones, cifrado de credenciales
 * y el pipeline completo de ingestión de webhooks (idempotente y transaccional).
 * No depende de React ni de adaptadores concretos (solo de channels/registry).
 */
import type { ChannelIntegration, Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { HttpError } from '@/lib/api'
import { CHANNEL_MAP, type ChannelId } from '@/lib/constants'
import { safeJson } from '@/lib/utils'
import { decryptCredentials, encryptCredentials } from '@/lib/security/crypto'
import { enqueueJob } from '@/lib/jobs/enqueue'
import { publishEvent } from '@/lib/realtime/publish'
import { getAdapter } from '@/channels/registry'
import type { IntegrationSnapshot, NormalizedInbound } from '@/channels/types'

export interface IntegrationDto {
  id: string
  channel: ChannelId
  name: string
  identifier: string
  status: string
  config: Record<string, unknown>
  webhookUrl: string
  /** Solo nombres de campos configurados; NUNCA los valores secretos. */
  configuredCredentials: string[]
  lastError: string | null
  healthCheckedAt: string | null
  lastSyncedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface IntegrationInput {
  channel: ChannelId
  name: string
  identifier: string
  credentials?: Record<string, string>
  config?: Record<string, unknown>
}

export interface IntegrationPatch {
  name?: string
  identifier?: string
  credentials?: Record<string, string>
  config?: Record<string, unknown>
  status?: string
}

export function getAppUrl(): string {
  const configured = (
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.APP_URL ??
    'http://localhost:3000'
  ).replace(/\/$/, '')
  // En producción en Vercel, NEXT_PUBLIC_APP_URL puede apuntar a un dominio de
  // despliegue protegido por SSO (p. ej. *-sercor1.vercel.app), inalcanzable
  // para Telegram. En ese caso se prefiere el dominio de producción real.
  const prodDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (prodDomain && process.env.VERCEL_ENV === 'production') {
    try {
      const host = new URL(configured).hostname
      if (host.endsWith('.vercel.app') && host !== prodDomain) return `https://${prodDomain}`
    } catch {
      // configured no es una URL válida: se devuelve tal cual.
    }
  }
  return configured
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue
}

function webhookUrl(integration: ChannelIntegration): string {
  return `${getAppUrl()}/api/webhooks/${integration.channel.toLowerCase()}?token=${integration.webhookToken}`
}

export async function toSnapshot(integration: ChannelIntegration): Promise<IntegrationSnapshot> {
  return {
    id: integration.id,
    workspaceId: integration.workspaceId,
    channel: integration.channel as ChannelId,
    name: integration.name,
    identifier: integration.identifier,
    credentials: await decryptCredentials(integration.credentials),
    config: safeJson<Record<string, unknown>>(integration.config, {}),
    webhookToken: integration.webhookToken,
  }
}

async function toDto(integration: ChannelIntegration): Promise<IntegrationDto> {
  const credentials = await decryptCredentials(integration.credentials)
  return {
    id: integration.id,
    channel: integration.channel as ChannelId,
    name: integration.name,
    identifier: integration.identifier,
    status: integration.status,
    config: safeJson<Record<string, unknown>>(integration.config, {}),
    webhookUrl: webhookUrl(integration),
    configuredCredentials: Object.entries(credentials)
      .filter(([key, value]) => key !== 'v' && value.trim() !== '')
      .map(([key]) => key),
    lastError: integration.lastError,
    healthCheckedAt: integration.healthCheckedAt?.toISOString() ?? null,
    lastSyncedAt: integration.lastSyncedAt?.toISOString() ?? null,
    createdAt: integration.createdAt.toISOString(),
    updatedAt: integration.updatedAt.toISOString(),
  }
}

export async function listIntegrations(workspaceId: string): Promise<IntegrationDto[]> {
  const rows = await prisma.channelIntegration.findMany({
    where: { workspaceId },
    orderBy: { createdAt: 'desc' },
  })
  return Promise.all(rows.map(toDto))
}

export async function getIntegration(workspaceId: string, id: string): Promise<IntegrationDto> {
  const row = await prisma.channelIntegration.findFirst({ where: { id, workspaceId } })
  if (!row) throw new HttpError(404, 'Integración no encontrada', 'NOT_FOUND')
  return toDto(row)
}

export async function createIntegration(
  workspaceId: string,
  input: IntegrationInput,
): Promise<IntegrationDto> {
  const existing = await prisma.channelIntegration.findFirst({
    where: { workspaceId, channel: input.channel, identifier: input.identifier },
    select: { id: true },
  })
  if (existing) {
    throw new HttpError(409, 'Ya existe una integración con ese identificador', 'CONFLICT')
  }

  const credentials = await encryptCredentials(input.credentials ?? {})
  const hasCredentials = Object.entries(input.credentials ?? {}).some(([, value]) => value.trim() !== '')
  const row = await prisma.channelIntegration.create({
    data: {
      workspaceId,
      channel: input.channel,
      name: input.name || `${CHANNEL_MAP[input.channel]?.label ?? input.channel} ${input.identifier}`,
      identifier: input.identifier,
      credentials: credentials as unknown as Prisma.InputJsonValue,
      config: toJson(input.config ?? {}),
      status: hasCredentials ? 'DISCONNECTED' : 'DEMO',
    },
  })
  await prisma.auditLog.create({
    data: {
      workspaceId,
      action: 'integration.created',
      targetType: 'ChannelIntegration',
      targetId: row.id,
      metadata: toJson({ channel: input.channel, identifier: input.identifier }),
    },
  })
  return toDto(row)
}

export async function updateIntegration(
  workspaceId: string,
  id: string,
  patch: IntegrationPatch,
): Promise<IntegrationDto> {
  const row = await prisma.channelIntegration.findFirst({ where: { id, workspaceId } })
  if (!row) throw new HttpError(404, 'Integración no encontrada', 'NOT_FOUND')

  const existingCredentials = await decryptCredentials(row.credentials)
  const merged: Record<string, string> = { ...existingCredentials }
  for (const [key, value] of Object.entries(patch.credentials ?? {})) {
    // La UI reenvía los campos enmascarados (••••••••): conservar el valor previo.
    if (!value || value.startsWith('•') || value.startsWith('****')) continue
    merged[key] = value
  }

  const updated = await prisma.channelIntegration.update({
    where: { id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.identifier !== undefined ? { identifier: patch.identifier } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.credentials !== undefined
        ? { credentials: (await encryptCredentials(merged)) as unknown as Prisma.InputJsonValue }
        : {}),
      ...(patch.config !== undefined ? { config: toJson(patch.config) } : {}),
      lastError: null,
    },
  })
  await prisma.auditLog.create({
    data: {
      workspaceId,
      action: 'integration.credentials.updated',
      targetType: 'ChannelIntegration',
      targetId: id,
      metadata: toJson({
        channel: row.channel,
        credentialKeys: Object.keys(patch.credentials ?? {}),
        fieldsChanged: Object.keys(patch).filter((key) => key !== 'credentials'),
      }),
    },
  })
  return toDto(updated)
}

export async function deleteIntegration(workspaceId: string, id: string): Promise<void> {
  const row = await prisma.channelIntegration.findFirst({ where: { id, workspaceId } })
  if (!row) throw new HttpError(404, 'Integración no encontrada', 'NOT_FOUND')

  await prisma.$transaction(async (tx) => {
    // Conversation.externalId es nullable y la FK no tiene ON DELETE CASCADE:
    // hay que borrar primero las conversaciones (y sus hijos) del canal.
    await tx.conversation.deleteMany({ where: { integrationId: id } })
    await tx.channelIntegration.delete({ where: { id } })
    await tx.auditLog.create({
      data: {
        workspaceId,
        action: 'integration.deleted',
        targetType: 'ChannelIntegration',
        targetId: id,
        metadata: toJson({ channel: row.channel }),
      },
    })
  })
}

export interface TestResult {
  ok: boolean
  status: string
  detail?: string
  checkedAt: string
}

export async function testIntegration(workspaceId: string, id: string): Promise<TestResult> {
  const row = await prisma.channelIntegration.findFirst({ where: { id, workspaceId } })
  if (!row) throw new HttpError(404, 'Integración no encontrada', 'NOT_FOUND')
  const adapter = getAdapter(row.channel)
  const snapshot = await toSnapshot(row)

  if (!adapter?.healthCheck) {
    return { ok: false, status: 'ERROR', detail: 'Este canal no soporta prueba de conexión', checkedAt: new Date().toISOString() }
  }

  const health = await adapter.healthCheck(snapshot)
  const noCredentials = Object.values(snapshot.credentials).every((value) => !value.trim())
  const status = health.ok ? 'CONNECTED' : noCredentials ? 'DEMO' : 'ERROR'
  await prisma.channelIntegration.update({
    where: { id },
    data: {
      status,
      lastError: health.ok ? null : (health.detail ?? 'Error desconocido'),
      healthCheckedAt: health.checkedAt,
    },
  })
  await prisma.auditLog.create({
    data: {
      workspaceId,
      action: 'integration.health.checked',
      targetType: 'ChannelIntegration',
      targetId: id,
      metadata: toJson({ ok: health.ok, status }),
    },
  })
  return {
    ok: health.ok,
    status,
    detail: health.detail,
    checkedAt: health.checkedAt.toISOString(),
  }
}

export async function getSetupForIntegration(workspaceId: string, id: string) {
  const row = await prisma.channelIntegration.findFirst({ where: { id, workspaceId } })
  if (!row) throw new HttpError(404, 'Integración no encontrada', 'NOT_FOUND')
  const adapter = getAdapter(row.channel)
  if (!adapter) throw new HttpError(400, 'Canal no soportado', 'UNSUPPORTED_CHANNEL')
  return adapter.getSetupInfo({ appUrl: getAppUrl(), integration: await toSnapshot(row) })
}

/** Resuelve la integración desde el token secreto de la URL del webhook. */
export async function findWebhookIntegration(
  token: string,
  channel: string,
): Promise<ChannelIntegration | null> {
  if (!token) return null
  const row = await prisma.channelIntegration.findUnique({ where: { webhookToken: token } })
  if (!row || row.channel.toUpperCase() !== channel.toUpperCase()) return null
  return row
}

/** Auditoría de firmas rechazadas. Nunca incluir el body ni secretos. */
export async function recordWebhookAudit(
  workspaceId: string,
  integrationId: string,
  channel: string,
  reason: string,
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        workspaceId,
        action: 'webhook.rejected',
        targetType: 'ChannelIntegration',
        targetId: integrationId,
        metadata: toJson({ channel, reason }),
      },
    })
  } catch {
    // La auditoría no debe impedir responder al proveedor.
  }
}

function inferMessageType(item: NormalizedInbound): string {
  if (item.attachments?.length) {
    const mime = item.attachments[0].mimeType
    if (mime.startsWith('image/')) return 'IMAGE'
    if (mime.startsWith('audio/')) return 'AUDIO'
    if (mime.startsWith('video/')) return 'VIDEO'
    return 'FILE'
  }
  return 'TEXT'
}

function activityType(channel: string): string {
  if (channel === 'EMAIL') return 'EMAIL'
  if (channel === 'VOICE') return 'CALL'
  return 'NOTE'
}

export interface ProcessResult {
  processed: number
  conversationIds: string[]
  eventIds: string[]
}

/**
 * Persistencia idempotente del webhook: Contact + ContactIdentifier,
 * Conversation, Message, Activity y OutboxEvent en UNA transacción. Después se
 * publica el evento en el bus y se encola la sugerencia de IA si está activa.
 */
export async function processInboundMessages(input: {
  integration: ChannelIntegration
  messages: NormalizedInbound[]
}): Promise<ProcessResult> {
  const { integration, messages } = input
  if (!messages.length) return { processed: 0, conversationIds: [], eventIds: [] }

  const created: Array<{ conversationId: string; messageId: string; eventId: string }> = []

  await prisma.$transaction(async (tx) => {
    for (const item of messages) {
      if (!item.externalMessageId || !item.externalConversationId || !item.externalSenderId) continue

      // Idempotencia: reintentos del proveedor no duplican mensajes ni contadores.
      const duplicate = await tx.message.findUnique({
        where: {
          integrationId_externalId: {
            integrationId: integration.id,
            externalId: item.externalMessageId,
          },
        },
        select: { id: true },
      })
      if (duplicate) continue

      let identifier = await tx.contactIdentifier.findUnique({
        where: {
          workspaceId_channel_externalId: {
            workspaceId: integration.workspaceId,
            channel: integration.channel,
            externalId: item.externalSenderId,
          },
        },
        select: { id: true, contactId: true },
      })
      let contactId = identifier?.contactId

      if (!contactId) {
        const contact = await tx.contact.create({
          data: {
            workspaceId: integration.workspaceId,
            name: item.senderName || item.externalSenderId,
            lastSeenAt: item.sentAt,
          },
        })
        contactId = contact.id
        await tx.contactIdentifier.create({
          data: {
            workspaceId: integration.workspaceId,
            contactId,
            integrationId: integration.id,
            channel: integration.channel,
            externalId: item.externalSenderId,
            displayName: item.senderName,
          },
        })
      } else {
        await tx.contact.update({
          where: { id: contactId },
          data: {
            lastSeenAt: item.sentAt ?? new Date(),
            ...(item.senderName ? { name: item.senderName } : {}),
          },
        })
        if (identifier) {
          await tx.contactIdentifier.update({
            where: { id: identifier.id },
            data: { displayName: item.senderName ?? undefined, integrationId: integration.id },
          })
        }
      }

      const conversation = await tx.conversation.upsert({
        where: {
          integrationId_externalId: {
            integrationId: integration.id,
            externalId: item.externalConversationId,
          },
        },
        create: {
          workspaceId: integration.workspaceId,
          integrationId: integration.id,
          contactId,
          externalId: item.externalConversationId,
          status: 'OPEN',
          priority: 'NORMAL',
          unreadCount: 1,
          lastMessageAt: item.sentAt ?? new Date(),
          ...(item.text ? { subject: item.text.slice(0, 120) } : {}),
        },
        update: {
          unreadCount: { increment: 1 },
          lastMessageAt: item.sentAt ?? new Date(),
        },
      })

      const message = await tx.message.create({
        data: {
          workspaceId: integration.workspaceId,
          conversationId: conversation.id,
          integrationId: integration.id,
          externalId: item.externalMessageId,
          direction: 'INBOUND',
          senderType: 'CONTACT',
          type: inferMessageType(item),
          body: item.text ?? '',
          attachments: toJson(item.attachments ?? []),
          metadata: toJson(item.raw ?? {}),
          status: 'DELIVERED',
        },
      })

      await tx.activity.create({
        data: {
          workspaceId: integration.workspaceId,
          type: activityType(integration.channel),
          subject: `Mensaje ${integration.channel.toLowerCase()}`,
          body: item.text?.slice(0, 500),
          contactId,
        },
      })

      const outbox = await tx.outboxEvent.create({
        data: {
          workspaceId: integration.workspaceId,
          type: 'message.created',
          payload: toJson({
            messageId: message.id,
            conversationId: conversation.id,
            channel: integration.channel,
            externalMessageId: item.externalMessageId,
          }),
        },
      })
      created.push({ conversationId: conversation.id, messageId: message.id, eventId: outbox.id })
    }

    await tx.channelIntegration.update({
      where: { id: integration.id },
      data: { lastSyncedAt: new Date() },
    })
  })

  if (!created.length) return { processed: 0, conversationIds: [], eventIds: [] }

  const setting = await prisma.aiSetting.findUnique({
    where: { workspaceId: integration.workspaceId },
    select: { enabled: true, features: true },
  })
  const features = safeJson<Record<string, unknown>>(setting?.features ?? {}, {})

  for (const item of created) {
    await publishEvent(
      integration.workspaceId,
      'message.created',
      {
        messageId: item.messageId,
        conversationId: item.conversationId,
        channel: integration.channel,
        integrationId: integration.id,
      },
      { eventId: item.eventId },
    )
    if (setting?.enabled && features.suggestions !== false) {
      await enqueueJob({
        workspaceId: integration.workspaceId,
        kind: 'AI_SUGGESTION',
        payload: {
          conversationId: item.conversationId,
          messageId: item.messageId,
          kind: 'REPLY',
          channel: integration.channel,
        },
        idempotencyKey: `ai:${item.conversationId}:${item.messageId}:REPLY`,
      })
    }
  }

  return {
    processed: created.length,
    conversationIds: created.map((item) => item.conversationId),
    eventIds: created.map((item) => item.eventId),
  }
}
