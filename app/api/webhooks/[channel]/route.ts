import { getAdapter } from '@/channels/registry'
import type { InboundEnvelope } from '@/channels/types'
import { safeEqual, getQueryValue } from '@/lib/security/webhook'
import type { HeaderBag } from '@/lib/security/webhook'
import { apiError, apiOk } from '@/lib/utils'
import {
  findWebhookIntegration,
  processInboundMessages,
  recordWebhookAudit,
  toSnapshot,
} from '@/services/integrations'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ channel: string }>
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
    return twiml(getQueryValue(query, 'say') ?? '')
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
 */
export async function POST(request: Request, { params }: RouteContext) {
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
    return apiOk({ received: true, processed: result.processed })
  } catch (error) {
    // Sin bodies ni secretos en logs: solo el mensaje sanitizado.
    console.error('[webhook] fallo al procesar', error instanceof Error ? error.message : 'error desconocido')
    return apiError('WEBHOOK_PROCESSING_ERROR', 'No se pudo procesar el webhook', 500)
  }
}
