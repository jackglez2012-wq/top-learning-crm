/**
 * Entrega de eventos hacia n8n. El job WEBHOOK_DELIVERY del orquestador llama a
 * deliverWebhook() con el id de un WebhookDelivery ya persistido.
 *
 * El body firmado tiene EXACTAMENTE la forma del contrato de Fase 2; la firma
 * cubre los bytes enviados (JSON.stringify del objeto canonicalizado).
 */
import type { WebhookDelivery, WebhookSubscription } from '@prisma/client'
import { prisma } from '@/lib/db'
import { signWebhookPayload } from '@/lib/security/webhook'
import { safeJson } from '@/lib/utils'

export interface DeliveryResult {
  ok: boolean
  status: number
  error?: string
}

type DeliveryWithSubscription = WebhookDelivery & { subscription: WebhookSubscription }

const DELIVERY_TIMEOUT_MS = 10_000
const MAX_FAILURES = 3

function readText(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string') return value
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  }
  return ''
}

/** Serializa el payload canónico del contrato (mismo orden de claves siempre). */
function buildRawBody(delivery: DeliveryWithSubscription): string {
  const stored = safeJson<Record<string, unknown>>(delivery.payload, {})
  return JSON.stringify({
    event: readText(stored, 'event') || delivery.eventType || 'message.created',
    event_id: delivery.eventId,
    workspace_id: delivery.workspaceId,
    contact_id: readText(stored, 'contact_id', 'contactId'),
    conversation_id: readText(stored, 'conversation_id', 'conversationId'),
    message_id: readText(stored, 'message_id', 'messageId'),
    channel: readText(stored, 'channel'),
    direction: readText(stored, 'direction') || 'INBOUND',
    automation_mode: readText(stored, 'automation_mode', 'mode') || 'AUTOMATIC',
    content: readText(stored, 'content', 'text'),
    created_at: readText(stored, 'created_at', 'createdAt') || delivery.createdAt.toISOString(),
  })
}

async function persistResult(
  delivery: DeliveryWithSubscription,
  ok: boolean,
  status: number,
  error?: string,
): Promise<void> {
  await prisma.webhookDelivery.update({
    where: { id: delivery.id },
    data: {
      status: ok ? 'DELIVERED' : 'FAILED',
      attempts: { increment: 1 },
      responseCode: status > 0 ? status : null,
      lastError: error ?? null,
      deliveredAt: ok ? new Date() : null,
    },
  })

  const failureCount = Math.max(0, delivery.subscription.failureCount) + (ok ? 0 : 1)
  await prisma.webhookSubscription.update({
    where: { id: delivery.subscriptionId },
    data: {
      failureCount: ok ? 0 : failureCount,
      lastDeliveryAt: new Date(),
      status: ok || failureCount < MAX_FAILURES ? 'ACTIVE' : 'ERROR',
    },
  })
}

/** Entrega un WebhookDelivery a la URL de su suscripción con HMAC y timeout. */
export async function deliverWebhook(deliveryId: string): Promise<DeliveryResult> {
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: deliveryId },
    include: { subscription: true },
  })
  if (!delivery) return { ok: false, status: 404, error: 'Entrega no encontrada' }

  const secret = process.env.N8N_WEBHOOK_SECRET?.trim() ?? ''
  if (!secret) {
    const error = 'N8N_WEBHOOK_SECRET no configurado'
    await persistResult(delivery, false, 0, error)
    return { ok: false, status: 0, error }
  }

  const rawBody = buildRawBody(delivery)
  const event = readText({ event: delivery.eventType }, 'event') || 'message.created'

  try {
    const response = await fetch(delivery.subscription.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Conversa-Event': event,
        'X-Conversa-Delivery': delivery.eventId,
        'X-Conversa-Signature': signWebhookPayload(rawBody, secret),
      },
      body: rawBody,
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      cache: 'no-store',
    })
    const ok = response.ok
    const error = ok ? undefined : `n8n respondió ${response.status}`
    await persistResult(delivery, ok, response.status, error)
    return ok ? { ok: true, status: response.status } : { ok: false, status: response.status, error }
  } catch {
    // No propagar el mensaje de error: puede contener la URL con credenciales.
    const error = 'No se pudo entregar el webhook (timeout o error de red)'
    await persistResult(delivery, false, 0, error)
    return { ok: false, status: 0, error }
  }
}
