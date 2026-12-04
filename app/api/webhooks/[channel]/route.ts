import type { ChannelIntegration } from '@prisma/client'
import { getAdapter } from '@/channels/registry'
import type { InboundEnvelope, NormalizedInbound } from '@/channels/types'
import { prisma } from '@/lib/db'
import { safeEqual, getQueryValue } from '@/lib/security/webhook'
import { clientKey, rateLimit } from '@/lib/security/rate-limit'
import type { HeaderBag } from '@/lib/security/webhook'
import { apiError, apiOk, safeJson } from '@/lib/utils'
import { runAutomations } from '@/services/automations'
import { dispatchWebhook } from '@/services/webhooks'
import {
  findWebhookIntegration,
  processInboundMessages,
  recordWebhookAudit,
  toSnapshot,
  type ProcessResult,
} from '@/services/integrations'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ channel: string }>
}

interface CreatedMessage {
  id: string
  conversationId: string
  contactId: string
  content: string
  mode: string
}

function readQuery(request: Request): HeaderBag {
  const query: HeaderBag = {}
  for (const [key, value] of new URL(request.url).searchParams.entries()) {
    const current = query[key]
    if (typeof current === 'string') query[key] = [current, value]
    else if (Array.isArray(current)) current.push(value)
    else query[key] = value
  }
  return query
}

function readHeaders(request: Request): HeaderBag {
  const headers: HeaderBag = {}
  for (const [key, value] of request.headers.entries()) headers[key] = value
  return headers
}

function text(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value) return value
  }
  return undefined
}

/**
 * Recupera los mensajes recién creados. El pipeline ya persistió todo: aquí solo
 * se necesitan los IDs y el modo real de la conversación para decidir si n8n
 * debe recibir el evento.Compatible con un ProcessResult que exponga `messages`.
 */
async function resolveCreatedMessages(
  result: ProcessResult,
  integration: ChannelIntegration,
  normalized: NormalizedInbound[],
): Promise<CreatedMessage[]> {
  let messageIds: string[] = []

  const extended = result as unknown as { messages?: Array<Record<string, unknown>> }
  if (Array.isArray(extended.messages)) {
    messageIds = extended.messages
      .map((item) => text(item, 'messageId', 'id'))
      .filter((value): value is string => Boolean(value))
  }

  if (!messageIds.length && result.eventIds?.length) {
    const events = await prisma.outboxEvent.findMany({
      where: { id: { in: result.eventIds } },
      select: { payload: true },
    })
    messageIds = events
      .map((event) => text(safeJson<Record<string, unknown>>(event.payload, {}), 'messageId'))
      .filter((value): value is string => Boolean(value))
  }

  if (!messageIds.length && normalized.length) {
    const rows = await prisma.message.findMany({
      where: {
        integrationId: integration.id,
        externalId: { in: normalized.map((item) => item.externalMessageId).filter(Boolean) },
      },
      select: { id: true },
    })
    messageIds = rows.map((row) => row.id)
  }

  if (!messageIds.length) return []

  const rows = await prisma.message.findMany({
    where: { id: { in: messageIds } },
    select: {
      id: true,
      conversationId: true,
      body: true,
      conversation: { select: { mode: true, contactId: true } },
    },
  })
  return rows.map((row) => ({
    id: row.id,
    conversationId: row.conversationId,
    contactId: row.conversation.contactId,
    content: row.body ?? '',
    mode: row.conversation.mode,
  }))
}

/** TwiML mínimo para el webhook de voz (llamada saliente iniciada desde el CRM). */
function twiml(say: string): Response {
  const escaped = say
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><Response><Say language="es-MX">${escaped || 'Hola, gracias por llamar.'}</Say></Response>`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  )
}

/** GET: challenge de verificación de Meta / TwiML de voz; el resto responde "ok". */
export async function GET(request: Request, { params }: RouteContext) {
  const { channel } = await params
  const query = readQuery(request)
  const integration = await findWebhookIntegration(getQueryValue(query, 'token') ?? '', channel)

  if (channel.toUpperCase() === 'VOICE' && getQueryValue(query, 'twiml') === '1') {
    // Texto fijo: nunca permitir que un parámetro de URL controle el TTS.
    return twiml('Hola, gracias por llamar. Un agente te atenderá en breve.')
  }

  const mode = getQueryValue(query, 'hub.mode')
  const verifyToken = getQueryValue(query, 'hub.verify_token')
  const challenge = getQueryValue(query, 'hub.challenge')

  if (mode === 'subscribe' && challenge !== undefined) {
    if (!integration) return apiError('NOT_FOUND', 'Integración no encontrada', 404)
    const snapshot = await toSnapshot(integration)
    const expected =
      snapshot.credentials.verifyToken ||
      (channel.toUpperCase() === 'WHATSAPP' ? process.env.WHATSAPP_VERIFY_TOKEN : undefined) ||
      process.env.META_VERIFY_TOKEN ||
      ''
    if (!expected || !safeEqual(verifyToken ?? '', expected)) {
      await recordWebhookAudit(
        integration.workspaceId,
        integration.id,
        channel,
        'verify_token_mismatch',
      )
      return apiError('INVALID_VERIFY_TOKEN', 'Verify token no válido', 403)
    }
    return new Response(challenge, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }

  return new Response('ok', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}

/**
 * POST único para los 8 canales:
 * token → integración, raw body → firma → normalizar → transacción → 200 rápido.
 *
 * Después de persistir, los mensajes en modo AUTOMATIC se reenvían a n8n. Un
 * fallo de n8n NUNCA rompe el webhook: el mensaje ya quedó guardado y se responde 200.
 */
export async function POST(request: Request, { params }: RouteContext) {
  const limited = rateLimit(`webhook:${clientKey(request)}`, 180, 60_000)
  if (!limited.allowed) {
    return apiError('RATE_LIMITED', 'Demasiadas peticiones. Intenta de nuevo en unos segundos.', 429)
  }
  const { channel } = await params
  const query = readQuery(request)
  const token = getQueryValue(query, 'token') ?? ''
  const integration = await findWebhookIntegration(token, channel)
  if (!integration) return apiError('NOT_FOUND', 'Integración no encontrada', 404)

  // Leer los bytes exactos ANTES de cualquier parseo (indispensable para HMAC).
  const rawBody = await request.text()
  const adapter = getAdapter(channel)
  if (!adapter) return apiError('UNSUPPORTED_CHANNEL', 'Canal no soportado', 400)

  const envelope: InboundEnvelope = {
    workspaceId: integration.workspaceId,
    integrationId: integration.id,
    channel: integration.channel as InboundEnvelope['channel'],
    rawBody,
    headers: readHeaders(request),
    query,
    requestUrl: request.url,
  }
  const snapshot = await toSnapshot(integration)

  try {
    const verification = await adapter.verifyWebhook(envelope, snapshot)
    if (!verification.ok) {
      await recordWebhookAudit(
        integration.workspaceId,
        integration.id,
        channel,
        verification.reason ?? 'firma inválida',
      )
      return apiError('INVALID_SIGNATURE', verification.reason ?? 'Firma no válida', 401)
    }

    const normalized = await adapter.normalizeInbound(envelope, snapshot)
    if (!normalized.length) {
      // Payloads vacíos, estados o echoes: nunca lanzar, confirmar recepción.
      return apiOk({ received: true, processed: 0 })
    }

    const result = await processInboundMessages({ integration, messages: normalized })

    try {
      if (result.processed > 0) {
        const created = await resolveCreatedMessages(result, integration, normalized)
        for (const item of created) {
          // Modo HUMAN: se guarda el mensaje, pero no hay webhooks ni automatizaciones.
          if (item.mode !== 'AUTOMATIC') continue
          try {
            await dispatchWebhook({
              workspaceId: integration.workspaceId,
              eventType: 'message.created',
              contactId: item.contactId,
              conversationId: item.conversationId,
              messageId: item.id,
              channel: integration.channel,
              direction: 'INBOUND',
              content: item.content,
              mode: item.mode,
            })
            await runAutomations({
              workspaceId: integration.workspaceId,
              conversationId: item.conversationId,
              messageId: item.id,
              channel: integration.channel,
              content: item.content,
            })
          } catch (error) {
            // n8n es un efecto secundario: su fallo no debe rechazar el webhook.
            console.error(
              '[webhook] efecto n8n omitido',
              error instanceof Error ? error.message : 'error desconocido',
            )
          }
        }
      }
    } catch (error) {
      console.error(
        '[webhook] no se pudieron resolver los mensajes creados',
        error instanceof Error ? error.message : 'error desconocido',
      )
    }

    return apiOk({ received: true, processed: result.processed })
  } catch (error) {
    // Sin bodies ni secretos en logs: solo el mensaje sanitizado.
    console.error('[webhook] fallo al procesar', error instanceof Error ? error.message : 'error desconocido')
    return apiError('WEBHOOK_PROCESSING_ERROR', 'No se pudo procesar el webhook', 500)
  }
}
