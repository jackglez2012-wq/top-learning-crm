import { withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { CHANNEL_MAP } from '@/lib/constants'
import { prisma } from '@/lib/db'
import { apiOk } from '@/lib/utils'

/** Forma pública de /api/dashboard/overview (métricas reales del workspace). */
export interface ConversationStatusCounts {
  OPEN: number
  PENDING: number
  RESOLVED: number
  CLOSED: number
  total: number
}

export interface MessageDirectionCounts {
  INBOUND: number
  OUTBOUND: number
  total: number
}

export interface DashboardOverviewData {
  totals: {
    contacts: number
    conversations: number
    messages: number
    messagesInbound: number
    messagesOutbound: number
    newDeals: number
    dealsOpen: number
    leads: number
    overdueTasks: number
  }
  conversations: ConversationStatusCounts
  messages: MessageDirectionCounts
  byMode: { AUTOMATIC: number; HUMAN: number }
  byChannel: { channel: string; label: string; count: number }[]
  recent: {
    id: string
    subject: string | null
    status: string
    channel: string
    contactName: string
    lastMessageAt: string
  }[]
  generatedAt: string
  // Alias de conveniencia para que el dashboard consuma sin adaptaciones.
  stats: DashboardOverviewData['totals']
  conversationsByStatus: ConversationStatusCounts
  messagesByDirection: MessageDirectionCounts
  totalContacts: number
  newDeals: number
  dealsOpen: number
  leads: number
  overdueTasks: number
}

export const GET = withErrors(async (_request: Request) => {
  const session = await requireUser()
  const workspaceId = session.workspaceId
  const now = new Date()

  const [contacts, statusGroups, modeGroups, directionGroups, dealsOpen, overdueTasks, conversationsWithChannel, recentRows] =
    await Promise.all([
      prisma.contact.count({ where: { workspaceId } }),
      prisma.conversation.groupBy({
        by: ['status'],
        where: { workspaceId },
        _count: { _all: true },
      }),
      prisma.conversation.groupBy({
        by: ['mode'],
        where: { workspaceId },
        _count: { _all: true },
      }),
      prisma.message.groupBy({
        by: ['direction'],
        where: { workspaceId },
        _count: { _all: true },
      }),
      prisma.deal.count({ where: { workspaceId, status: 'OPEN' } }),
      prisma.task.count({
        where: { workspaceId, dueAt: { lt: now }, status: { notIn: ['DONE', 'CANCELLED'] } },
      }),
      prisma.conversation.findMany({
        where: { workspaceId },
        select: { integration: { select: { channel: true } } },
      }),
      prisma.conversation.findMany({
        where: { workspaceId },
        take: 10,
        orderBy: { lastMessageAt: 'desc' },
        select: {
          id: true,
          subject: true,
          status: true,
          lastMessageAt: true,
          contact: { select: { name: true } },
          integration: { select: { channel: true } },
        },
      }),
    ])

  const statusCounts: ConversationStatusCounts = {
    OPEN: 0,
    PENDING: 0,
    RESOLVED: 0,
    CLOSED: 0,
    total: 0,
  }
  for (const group of statusGroups) {
    const key = group.status as keyof Omit<ConversationStatusCounts, 'total'>
    if (key in statusCounts) statusCounts[key] = group._count._all
    statusCounts.total += group._count._all
  }

  const modeCounts: DashboardOverviewData['byMode'] = { AUTOMATIC: 0, HUMAN: 0 }
  for (const group of modeGroups) {
    if (group.mode === 'AUTOMATIC') modeCounts.AUTOMATIC = group._count._all
    if (group.mode === 'HUMAN') modeCounts.HUMAN = group._count._all
  }

  const directionCounts: MessageDirectionCounts = { INBOUND: 0, OUTBOUND: 0, total: 0 }
  for (const group of directionGroups) {
    if (group.direction === 'INBOUND') directionCounts.INBOUND = group._count._all
    if (group.direction === 'OUTBOUND') directionCounts.OUTBOUND = group._count._all
    directionCounts.total += group._count._all
  }

  const channelCounts = new Map<string, number>()
  for (const row of conversationsWithChannel) {
    const channel = row.integration.channel
    channelCounts.set(channel, (channelCounts.get(channel) ?? 0) + 1)
  }

  const totals: DashboardOverviewData['totals'] = {
    contacts,
    conversations: statusCounts.total,
    messages: directionCounts.total,
    messagesInbound: directionCounts.INBOUND,
    messagesOutbound: directionCounts.OUTBOUND,
    newDeals: dealsOpen,
    dealsOpen,
    leads: dealsOpen,
    overdueTasks,
  }

  const data: DashboardOverviewData = {
    totals,
    conversations: statusCounts,
    messages: directionCounts,
    byMode: modeCounts,
    byChannel: Array.from(channelCounts.entries())
      .map(([channel, count]) => ({ channel, label: CHANNEL_MAP[channel]?.label ?? channel, count }))
      .sort((a, b) => b.count - a.count),
    recent: recentRows.map((row) => ({
      id: row.id,
      subject: row.subject,
      status: row.status,
      channel: row.integration.channel,
      contactName: row.contact.name,
      lastMessageAt: row.lastMessageAt.toISOString(),
    })),
    generatedAt: now.toISOString(),
    stats: totals,
    conversationsByStatus: statusCounts,
    messagesByDirection: directionCounts,
    totalContacts: contacts,
    newDeals: dealsOpen,
    dealsOpen,
    leads: dealsOpen,
    overdueTasks,
  }

  return apiOk(data)
})
