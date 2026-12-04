/**
 * Webhooks salientes: suscripciones, secretos hasheados y cola de entregas.
 * El job WEBHOOK_DELIVERY (orquestador) llama a services/n8n.ts#deliverWebhook
 * con el deliveryId y aplica la firma X-Conversa-Signature al raw body.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { HttpError } from '@/lib/api'
import { WEBHOOK_EVENTS } from '@/lib/constants'
import { prisma } from '@/lib/db'
import { enqueueJob } from '@/lib/jobs/enqueue'
import { safeJson } from '@/lib/utils'

export const webhookSubscriptionCreateSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
  url: z.string().trim().url('La URL debe ser válida').max(500),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, 'Selecciona al menos un evento'),
  enabled: z.boolean().default(true),
  /** Opcional: si no se envía se genera uno y se devuelve una sola vez. */
  secret: z.string().trim().min(8, 'El secreto debe tener al menos 8 caracteres').max(200).optional(),
})

export const webhookSubscriptionUpdateSchema = webhookSubscriptionCreateSchema.partial()

export type WebhookSubscriptionCreateInput = z.infer<typeof webhookSubscriptionCreateSchema>
export type WebhookSubscriptionUpdateInput = z.infer<typeof webhookSubscriptionUpdateSchema>

export interface DispatchWebhookInput {
  workspaceId: string
  eventType: string
  contactId?: string
  conversationId?: string
  messageId?: string
  channel?: string
  direction?: string
  content?: string
  mode?: string
}

export interface WebhookSubscriptionView {
  id: string
  name: string
  url: string
  events: string[]
  enabled: boolean
  status: string
  failureCount: number
  lastDeliveryAt: Date | null
  createdAt: Date
  updatedAt: Date
}

const publicFields = {
  id: true,
  name: true,
  url: true,
  events: true,
  enabled: true,
  status: true,
  failureCount: true,
  lastDeliveryAt: true,
  createdAt: true,
  updatedAt: true,
} as const

/** SHA-256 del secreto compartido; el texto en claro nunca se persiste. */
export function hashWebhookSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex')
}

/** Secreto aleatorio para nuevas suscripciones cuando el usuario no aporta uno. */
export function generateWebhookSecret(): string {
  return randomBytes(32).toString('hex')
}

function toView(row: {
  id: string
  name: string
  url: string
  events: unknown
  enabled: boolean
  status: string
  failureCount: number
  lastDeliveryAt: Date | null
  createdAt: Date
  updatedAt: Date
}): WebhookSubscriptionView {
  return { ...row, events: safeJson<string[]>(row.events, []) }
}

export async function listWebhookSubscriptions(workspaceId: string): Promise<WebhookSubscriptionView[]> {
  const rows = await prisma.webhookSubscription.findMany({
    where: { workspaceId },
    select: publicFields,
    orderBy: { createdAt: 'desc' },
  })
  return rows.map(toView)
}

export async function getWebhookSubscription(
  workspaceId: string,
  id: string,
): Promise<WebhookSubscriptionView | null> {
  const row = await prisma.webhookSubscription.findFirst({
    where: { id, workspaceId },
    select: publicFields,
  })
  return row ? toView(row) : null
}

export async function createWebhookSubscription(
  workspaceId: string,
  input: WebhookSubscriptionCreateInput,
): Promise<{ subscription: WebhookSubscriptionView; secret: string }> {
  const existing = await prisma.webhookSubscription.findFirst({
    where: { workspaceId, url: input.url },
    select: { id: true },
  })
  if (existing) throw new HttpError(409, 'Ya existe una suscripción con esa URL', 'CONFLICT')

  const secret = input.secret?.trim() || generateWebhookSecret()
  const row = await prisma.webhookSubscription.create({
    data: {
      workspaceId,
      name: input.name,
      url: input.url,
      events: input.events,
      enabled: input.enabled,
      secretHash: hashWebhookSecret(secret),
    },
    select: publicFields,
  })
  return { subscription: toView(row), secret }
}

export async function updateWebhookSubscription(
  workspaceId: string,
  id: string,
  input: WebhookSubscriptionUpdateInput,
): Promise<WebhookSubscriptionView> {
  const existing = await prisma.webhookSubscription.findFirst({
    where: { id, workspaceId },
    select: { id: true },
  })
  if (!existing) throw new HttpError(404, 'Suscripción no encontrada', 'NOT_FOUND')

  if (input.url) {
    const duplicate = await prisma.webhookSubscription.findFirst({
      where: { workspaceId, url: input.url, id: { not: id } },
      select: { id: true },
    })
    if (duplicate) throw new HttpError(409, 'Ya existe una suscripción con esa URL', 'CONFLICT')
  }

  const row = await prisma.webhookSubscription.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.url !== undefined ? { url: input.url } : {}),
      ...(input.events !== undefined ? { events: input.events } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(input.secret !== undefined ? { secretHash: hashWebhookSecret(input.secret) } : {}),
    },
    select: publicFields,
  })
  return toView(row)
}

export async function deleteWebhookSubscription(workspaceId: string, id: string): Promise<void> {
  const result = await prisma.webhookSubscription.deleteMany({ where: { id, workspaceId } })
  if (result.count === 0) throw new HttpError(404, 'Suscripción no encontrada', 'NOT_FOUND')
}

type DeliveryTarget = { id: string }
type PayloadBase = Record<string, string | null>

/** Crea las entregas y encola un job idempotente por cada una. */
async function createDeliveries(
  workspaceId: string,
  targets: DeliveryTarget[],
  eventType: string,
  base: PayloadBase,
): Promise<number> {
  const deliveryIds: string[] = []
  for (const target of targets) {
    const eventId = randomUUID()
    const payload: Prisma.InputJsonValue = {
      ...base,
      event_id: eventId,
      created_at: new Date().toISOString(),
    }
    const delivery = await prisma.webhookDelivery.create({
      data: { workspaceId, subscriptionId: target.id, eventId, eventType, payload },
      select: { id: true },
    })
    deliveryIds.push(delivery.id)
  }

  await Promise.all(
    deliveryIds.map((deliveryId) =>
      enqueueJob({
        workspaceId,
        kind: 'WEBHOOK_DELIVERY',
        payload: { deliveryId },
        idempotencyKey: `deliver:${deliveryId}`,
      }),
    ),
  )
  return deliveryIds.length
}

/**
 * Despacha un evento a todas las suscripciones activas suscritas a él.
 * Devuelve el número de entregas creadas (0 si no hay destinatarios).
 */
export async function dispatchWebhook(input: DispatchWebhookInput): Promise<number> {
  const subscriptions = await prisma.webhookSubscription.findMany({
    where: { workspaceId: input.workspaceId, enabled: true },
    select: { id: true, events: true },
  })
  const targets = subscriptions.filter((subscription) =>
    safeJson<string[]>(subscription.events, []).includes(input.eventType),
  )
  if (targets.length === 0) return 0

  const base: PayloadBase = {
    event: input.eventType,
    workspace_id: input.workspaceId,
    contact_id: input.contactId ?? null,
    conversation_id: input.conversationId ?? null,
    message_id: input.messageId ?? null,
    channel: input.channel ?? null,
    direction: input.direction ?? null,
    automation_mode: input.mode ?? null,
    content: input.content ?? null,
  }
  return createDeliveries(input.workspaceId, targets, input.eventType, base)
}

/** Envía un evento de prueba `conversation.updated` a UNA suscripción. */
export async function testWebhookSubscription(
  workspaceId: string,
  subscriptionId: string,
): Promise<{ deliveries: number; eventType: string }> {
  const subscription = await prisma.webhookSubscription.findFirst({
    where: { id: subscriptionId, workspaceId },
    select: { id: true },
  })
  if (!subscription) throw new HttpError(404, 'Suscripción no encontrada', 'NOT_FOUND')

  const conversation = await prisma.conversation.findFirst({
    where: { workspaceId },
    select: { id: true, contactId: true },
    orderBy: { lastMessageAt: 'desc' },
  })
  const base: PayloadBase = {
    event: 'conversation.updated',
    workspace_id: workspaceId,
    contact_id: conversation?.contactId ?? null,
    conversation_id: conversation?.id ?? null,
    message_id: null,
    channel: null,
    direction: null,
    automation_mode: null,
    content: 'Evento de prueba enviado desde Top Learning',
  }
  const deliveries = await createDeliveries(workspaceId, [subscription], 'conversation.updated', base)
  return { deliveries, eventType: 'conversation.updated' }
}
