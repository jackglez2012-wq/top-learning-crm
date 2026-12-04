import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { HttpError } from '@/lib/api'
import { publishEvent } from '@/lib/realtime/publish'

/** Incluye todo lo que la bandeja necesita para pintar una conversación. */
export const conversationInclude = {
  contact: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatarUrl: true,
      notes: true,
      customAttributes: true,
      company: { select: { id: true, name: true } },
      tags: { include: { tag: true } },
    },
  },
  integration: { select: { id: true, channel: true, name: true, status: true } },
  assignee: { select: { id: true, name: true } },
  team: { select: { id: true, name: true } },
  tags: { include: { tag: true } },
  messages: { orderBy: { createdAt: 'desc' }, take: 1 },
  _count: { select: { messages: true } },
} satisfies Prisma.ConversationInclude

export type ConversationWithDetails = Prisma.ConversationGetPayload<{
  include: typeof conversationInclude
}>

export interface ListConversationsInput {
  workspaceId: string
  channel?: string
  status?: string
  assigneeId?: string
  mode?: string
  teamId?: string
  contactId?: string
  unread?: boolean
  search?: string
  tagId?: string
  limit?: number
  /** Cursor simple: índice de desplazamiento (offset). */
  cursor?: number
}

function clampLimit(value: number | undefined): number {
  return Math.min(Math.max(value ?? 50, 1), 100)
}

export async function listConversations(input: ListConversationsInput): Promise<{
  items: ConversationWithDetails[]
  total: number
  nextCursor: number | null
}> {
  const where: Prisma.ConversationWhereInput = { workspaceId: input.workspaceId }

  if (input.channel) where.integration = { channel: input.channel }
  if (input.status) where.status = input.status
  if (input.assigneeId) where.assigneeId = input.assigneeId
  if (input.mode) where.mode = input.mode
  if (input.teamId) where.teamId = input.teamId
  if (input.contactId) where.contactId = input.contactId
  if (input.unread) where.unreadCount = { gt: 0 }
  if (input.tagId) where.tags = { some: { tagId: input.tagId } }

  const take = clampLimit(input.limit)
  const skip = Math.max(input.cursor ?? 0, 0)
  const orderBy: Prisma.ConversationOrderByWithRelationInput[] = [
    { lastMessageAt: 'desc' },
    { id: 'desc' },
  ]

  if (input.search) {
    // Prisma no permite comparar con el último mensaje de la relación en la query,
    // así que filtramos en dominio (insensible a acentos/mayúsculas) y aplicamos
    // skip/take sobre ese resultado ya depurado.
    const candidates = await prisma.conversation.findMany({
      where,
      include: conversationInclude,
      orderBy,
    })
    const term = input.search.trim().toLocaleLowerCase('es')
    const matches = candidates.filter((conversation) => {
      if (conversation.subject?.toLocaleLowerCase('es').includes(term)) return true
      if (conversation.contact.name.toLocaleLowerCase('es').includes(term)) return true
      const lastMessage = conversation.messages[0]
      return lastMessage?.body?.toLocaleLowerCase('es').includes(term) ?? false
    })
    const items = matches.slice(skip, skip + take)
    return {
      items,
      total: matches.length,
      nextCursor: skip + items.length < matches.length ? skip + items.length : null,
    }
  }

  const [items, total] = await prisma.$transaction([
    prisma.conversation.findMany({ where, include: conversationInclude, orderBy, skip, take }),
    prisma.conversation.count({ where }),
  ])

  return {
    items,
    total,
    nextCursor: skip + items.length < total ? skip + items.length : null,
  }
}

export async function getConversation(
  workspaceId: string,
  id: string,
): Promise<ConversationWithDetails | null> {
  return prisma.conversation.findFirst({
    where: { id, workspaceId },
    include: conversationInclude,
  })
}

export interface UpdateConversationInput {
  workspaceId: string
  id: string
  mode?: string
  teamId?: string | null
  status?: string
  priority?: string
  assigneeId?: string | null
  subject?: string | null
}

export async function updateConversation(
  input: UpdateConversationInput,
): Promise<ConversationWithDetails> {
  const current = await prisma.conversation.findFirst({
    where: { id: input.id, workspaceId: input.workspaceId },
    select: { id: true, status: true },
  })
  if (!current) throw new HttpError(404, 'Conversación no encontrada', 'NOT_FOUND')

  if (input.mode !== undefined && input.mode !== 'AUTOMATIC' && input.mode !== 'HUMAN') {
    throw new HttpError(400, 'Modo de conversación no válido', 'INVALID_MODE')
  }

  if (input.assigneeId) {
    const membership = await prisma.membership.findFirst({
      where: {
        workspaceId: input.workspaceId,
        userId: input.assigneeId,
        isActive: true,
      },
      select: { id: true },
    })
    if (!membership) {
      throw new HttpError(400, 'El agente no pertenece a este workspace', 'INVALID_ASSIGNEE')
    }
  }

  if (input.teamId) {
    const team = await prisma.team.findFirst({
      where: { id: input.teamId, workspaceId: input.workspaceId },
      select: { id: true },
    })
    if (!team) throw new HttpError(400, 'El equipo no pertenece a este workspace', 'INVALID_TEAM')
  }

  const data: Prisma.ConversationUpdateInput = {}
  if (input.mode !== undefined) data.mode = input.mode
  if (input.teamId !== undefined) {
    data.team = input.teamId ? { connect: { id: input.teamId } } : { disconnect: true }
  }
  if (input.status !== undefined) {
    data.status = input.status
    // Al resolver o cerrar se registra el momento; al reabrir se limpia.
    data.resolvedAt =
      input.status === 'RESOLVED' || input.status === 'CLOSED' ? new Date() : null
  }
  if (input.priority !== undefined) data.priority = input.priority
  if (input.assigneeId !== undefined) data.assignee = input.assigneeId ? { connect: { id: input.assigneeId } } : { disconnect: true }
  if (input.subject !== undefined) data.subject = input.subject

  await prisma.conversation.update({ where: { id: current.id }, data })
  await publishEvent(input.workspaceId, 'conversation.updated', {
    conversationId: current.id,
    mode: input.mode,
    teamId: input.teamId,
    status: input.status,
    priority: input.priority,
    assigneeId: input.assigneeId,
    subject: input.subject,
  })

  const updated = await getConversation(input.workspaceId, current.id)
  if (!updated) throw new HttpError(404, 'Conversación no encontrada', 'NOT_FOUND')
  return updated
}

export async function markConversationRead(
  workspaceId: string,
  id: string,
): Promise<{ id: string; unreadCount: number }> {
  const result = await prisma.conversation.updateMany({
    where: { id, workspaceId },
    data: { unreadCount: 0 },
  })
  if (result.count === 0) {
    throw new HttpError(404, 'Conversación no encontrada', 'NOT_FOUND')
  }
  await publishEvent(workspaceId, 'conversation.updated', {
    conversationId: id,
    unreadCount: 0,
  })
  return { id, unreadCount: 0 }
}

export interface ConversationTagInput {
  workspaceId: string
  conversationId: string
  tagId: string
}

async function assertConversationAndTag(input: ConversationTagInput) {
  const [conversation, tag] = await Promise.all([
    prisma.conversation.findFirst({
      where: { id: input.conversationId, workspaceId: input.workspaceId },
      select: { id: true },
    }),
    prisma.tag.findFirst({
      where: { id: input.tagId, workspaceId: input.workspaceId },
      select: { id: true, name: true, color: true },
    }),
  ])
  if (!conversation || !tag) {
    throw new HttpError(404, 'Conversación o etiqueta no encontrada', 'NOT_FOUND')
  }
  return tag
}

export async function addConversationTag(input: ConversationTagInput) {
  const tag = await assertConversationAndTag(input)
  await prisma.conversationTag.upsert({
    where: {
      conversationId_tagId: { conversationId: input.conversationId, tagId: input.tagId },
    },
    update: {},
    create: { conversationId: input.conversationId, tagId: input.tagId },
  })
  await publishEvent(input.workspaceId, 'conversation.updated', {
    conversationId: input.conversationId,
    tagId: input.tagId,
    action: 'tag.added',
  })
  return tag
}

export async function removeConversationTag(input: ConversationTagInput) {
  const tag = await assertConversationAndTag(input)
  await prisma.conversationTag.deleteMany({
    where: { conversationId: input.conversationId, tagId: input.tagId },
  })
  await publishEvent(input.workspaceId, 'conversation.updated', {
    conversationId: input.conversationId,
    tagId: input.tagId,
    action: 'tag.removed',
  })
  return tag
}
