import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { HttpError } from '@/lib/api'
import { MESSAGE_ORIGINS } from '@/lib/constants'
import { enqueueJob } from '@/lib/jobs/enqueue'
import { publishEvent } from '@/lib/realtime/publish'

export const messageInclude = {
  sender: { select: { id: true, name: true } },
} satisfies Prisma.MessageInclude

export type MessageWithSender = Prisma.MessageGetPayload<{
  include: typeof messageInclude
}>

export interface ListMessagesInput {
  workspaceId: string
  conversationId: string
  limit?: number
  cursor?: number
}

export async function listMessages(input: ListMessagesInput): Promise<{
  items: MessageWithSender[]
  total: number
  nextCursor: number | null
}> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversationId, workspaceId: input.workspaceId },
    select: { id: true },
  })
  if (!conversation) throw new HttpError(404, 'Conversación no encontrada', 'NOT_FOUND')

  const take = Math.min(Math.max(input.limit ?? 100, 1), 100)
  const skip = Math.max(input.cursor ?? 0, 0)
  const where: Prisma.MessageWhereInput = {
    workspaceId: input.workspaceId,
    conversationId: conversation.id,
  }

  const [items, total] = await prisma.$transaction([
    prisma.message.findMany({
      where,
      include: messageInclude,
      orderBy: { createdAt: 'asc' },
      skip,
      take,
    }),
    prisma.message.count({ where }),
  ])

  return {
    items,
    total,
    nextCursor: skip + items.length < total ? skip + items.length : null,
  }
}

export interface CreateOutboundMessageInput {
  workspaceId: string
  conversationId: string
  senderId: string
  body: string
  isInternal: boolean
  /** Origen del mensaje. Por defecto HUMAN (operador en la bandeja). */
  origin?: string
}

/**
 * `senderType` describe al emisor desde el punto de vista del canal; `origin`
 * describe quién generó el mensaje dentro de la app. Un operador humano siempre
 * es AGENT, mientras que automatización, API y bot son BOT.
 */
function senderTypeFor(origin: string): string {
  return origin === 'AUTOMATION' || origin === 'API' || origin === 'BOT' ? 'BOT' : 'AGENT'
}

export async function createOutboundMessage(
  input: CreateOutboundMessageInput,
): Promise<MessageWithSender> {
  const origin = input.origin ?? 'HUMAN'
  if (!MESSAGE_ORIGINS.includes(origin as (typeof MESSAGE_ORIGINS)[number])) {
    throw new HttpError(400, 'Origen de mensaje no válido', 'INVALID_ORIGIN')
  }

  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversationId, workspaceId: input.workspaceId },
    select: { id: true, integrationId: true, firstReplyAt: true, mode: true },
  })
  if (!conversation) throw new HttpError(404, 'Conversación no encontrada', 'NOT_FOUND')

  // El modo se comprueba aquí, justo antes de persistir/enviar: no basta con
  // que n8n iniciara el job cuando la conversación estaba en modo automático.
  if (
    (origin === 'AUTOMATION' || origin === 'API') &&
    conversation.mode !== 'AUTOMATIC'
  ) {
    throw new HttpError(
      423,
      'La conversación está en modo humano; la automatización está pausada',
      'MODE_HUMAN',
    )
  }

  const now = new Date()

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        integrationId: conversation.integrationId,
        senderId: input.senderId,
        direction: 'OUTBOUND',
        senderType: senderTypeFor(origin),
        body: input.body,
        isInternal: input.isInternal,
        origin,
        // Las notas internas nunca se envían al proveedor: no quedan en cola.
        status: input.isInternal ? 'SENT' : 'QUEUED',
      },
      include: messageInclude,
    })

    await tx.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageAt: now,
        ...(!input.isInternal && !conversation.firstReplyAt ? { firstReplyAt: now } : {}),
      },
    })

    return created
  })

  if (!input.isInternal) {
    await enqueueJob({
      workspaceId: input.workspaceId,
      kind: 'SEND_MESSAGE',
      payload: { messageId: message.id },
      idempotencyKey: `send:${message.id}`,
    })
  }

  // Nota: no llamamos a dispatchWebhook aquí. El evento saliente ya queda
  // registrado como OutboxEvent y el webhook de entrada es quien dispara n8n;
  // volver a despacharlo aquí provocaría un ciclo.
  await publishEvent(input.workspaceId, 'message.created', {
    conversationId: conversation.id,
    messageId: message.id,
    isInternal: input.isInternal,
    origin: message.origin,
    senderType: message.senderType,
  })

  return message
}

export interface UpdateMessageInput {
  workspaceId: string
  id: string
  status?: string
  error?: string | null
}

export async function updateMessage(input: UpdateMessageInput): Promise<MessageWithSender> {
  const existing = await prisma.message.findFirst({
    where: { id: input.id, workspaceId: input.workspaceId },
    select: { id: true },
  })
  if (!existing) throw new HttpError(404, 'Mensaje no encontrado', 'NOT_FOUND')

  const data: Prisma.MessageUpdateInput = {}
  if (input.status !== undefined) data.status = input.status
  if (input.error !== undefined) data.error = input.error

  const updated = await prisma.message.update({
    where: { id: existing.id },
    data,
    include: messageInclude,
  })

  await publishEvent(input.workspaceId, 'message.updated', {
    conversationId: updated.conversationId,
    messageId: updated.id,
    status: updated.status,
  })

  return updated
}

/** Borra solo la copia local; nunca contacta al proveedor del canal. */
export async function deleteMessage(workspaceId: string, id: string): Promise<{ id: string }> {
  const existing = await prisma.message.findFirst({
    where: { id, workspaceId },
    select: { id: true, conversationId: true },
  })
  if (!existing) throw new HttpError(404, 'Mensaje no encontrado', 'NOT_FOUND')

  await prisma.message.delete({ where: { id: existing.id } })
  await publishEvent(workspaceId, 'message.deleted', {
    conversationId: existing.conversationId,
    messageId: existing.id,
  })
  return { id: existing.id }
}
