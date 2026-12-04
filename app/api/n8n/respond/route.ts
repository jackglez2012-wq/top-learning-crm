import { z } from 'zod'
import { HttpError, withErrors } from '@/lib/api'
import { requireApiKey } from '@/lib/api-auth'
import { prisma } from '@/lib/db'
import { enqueueJob } from '@/lib/jobs/enqueue'
import { publishEvent } from '@/lib/realtime/publish'
import { verifyWebhookSignature } from '@/lib/security/webhook'
import { apiOk, safeJson } from '@/lib/utils'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Los bots nunca escriben notas internas: `internal: true` se rechaza en la
 * validación (además de forzarse a false al crear el mensaje).
 */
const respondSchema = z.object({
  event_id: z.string().trim().min(1, 'event_id es requerido'),
  conversation_id: z.string().trim().min(1, 'conversation_id es requerido'),
  text: z.string().trim().min(1, 'text es requerido').max(4000),
  internal: z.literal(false).optional().default(false),
})

/**
 * Callback de n8n. Orden de comprobaciones (todas en servidor):
 * API key → HMAC → delivery no usada → workspace → conversación → modo AUTOMATIC.
 */
export const POST = withErrors(async (request: Request) => {
  const principal = await requireApiKey(request, 'webhook')

  // La firma cubre los bytes exactos: leer antes de parsear JSON.
  const rawBody = await request.text()
  const signature = request.headers.get('x-conversa-signature') ?? undefined
  const secret = process.env.N8N_WEBHOOK_SECRET?.trim() ?? ''
  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    throw new HttpError(401, 'X-Conversa-Signature no válida', 'INVALID_SIGNATURE')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody) as unknown
  } catch {
    throw new HttpError(400, 'El cuerpo debe ser JSON válido', 'INVALID_JSON')
  }
  const input = respondSchema.parse(parsed)

  const delivery = await prisma.webhookDelivery.findFirst({
    where: { eventId: input.event_id },
  })
  if (!delivery) throw new HttpError(404, 'Evento de entrega no encontrado', 'DELIVERY_NOT_FOUND')
  if (delivery.respondedAt) {
    throw new HttpError(409, 'El evento ya fue procesado', 'ALREADY_PROCESSED')
  }
  if (delivery.workspaceId !== principal.workspaceId) {
    throw new HttpError(403, 'El evento pertenece a otro workspace', 'FORBIDDEN')
  }

  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversation_id, workspaceId: principal.workspaceId },
    select: { id: true, workspaceId: true, integrationId: true, mode: true },
  })
  if (!conversation) {
    throw new HttpError(404, 'Conversación no encontrada', 'CONVERSATION_NOT_FOUND')
  }

  const payload = safeJson<Record<string, unknown>>(delivery.payload, {})
  const deliveryConversationId =
    typeof payload.conversation_id === 'string' ? payload.conversation_id : undefined
  if (deliveryConversationId && deliveryConversationId !== conversation.id) {
    throw new HttpError(403, 'El evento no corresponde a esta conversación', 'FORBIDDEN')
  }
  if (conversation.mode !== 'AUTOMATIC') {
    throw new HttpError(423, 'La conversación está en modo humano', 'MODE_HUMAN')
  }

  const message = await prisma.$transaction(async (tx) => {
    // Reclaim atómico: dos callbacks concurrentes con el mismo event_id no duplican respuesta.
    const claimed = await tx.webhookDelivery.updateMany({
      where: { id: delivery.id, respondedAt: null },
      data: { respondedAt: new Date(), status: 'RESPONDED' },
    })
    if (claimed.count !== 1) {
      throw new HttpError(409, 'El evento ya fue procesado', 'ALREADY_PROCESSED')
    }

    // Volver a comprobar el modo justo antes de crear la respuesta.
    const fresh = await tx.conversation.findFirst({
      where: { id: conversation.id, workspaceId: principal.workspaceId },
      select: { mode: true },
    })
    if (!fresh || fresh.mode !== 'AUTOMATIC') {
      throw new HttpError(423, 'La conversación está en modo humano', 'MODE_HUMAN')
    }

    return tx.message.create({
      data: {
        workspaceId: principal.workspaceId,
        conversationId: conversation.id,
        integrationId: conversation.integrationId,
        direction: 'OUTBOUND',
        senderType: 'BOT',
        type: 'TEXT',
        body: input.text,
        status: 'QUEUED',
        origin: 'API',
        isInternal: false,
        metadata: { eventId: input.event_id, source: 'n8n', apiKeyId: principal.keyId },
      },
    })
  })

  await enqueueJob({
    workspaceId: principal.workspaceId,
    kind: 'SEND_MESSAGE',
    payload: { messageId: message.id },
    idempotencyKey: `send:${message.id}`,
  })

  // La respuesta de n8n NO vuelve a disparar dispatchWebhook/runAutomations:
  // solo se publica en tiempo real para el inbox.
  const event = await publishEvent(principal.workspaceId, 'message.created', {
    messageId: message.id,
    conversationId: conversation.id,
    eventId: input.event_id,
    direction: 'OUTBOUND',
    origin: 'API',
  })

  return apiOk(
    {
      messageId: message.id,
      conversationId: conversation.id,
      eventId: event.id,
      queued: true,
    },
    { status: 201 },
  )
})
