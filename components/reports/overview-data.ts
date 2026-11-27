/** Agregaciones de reportes en JS (sin SQL complejo, portable SQLite/Postgres). */
import { prisma } from '@/lib/db'
import { CHANNEL_MAP, STATUS_LABELS } from '@/lib/constants'

export interface OverviewTotals {
  conversations: number
  messages: number
  messagesInbound: number
  messagesOutbound: number
  resolved: number
  resolutionRate: number
  dealsOpen: number
  dealsWon: number
  wonAmountCents: number
  overdueTasks: number
  publishedArticles: number
  collections: number
}

export interface OverviewPoint {
  channel: string
  label: string
  count: number
}

export interface SeriesPoint {
  date: string
  conversations: number
  messages: number
}

export interface OverviewData {
  totals: OverviewTotals
  byChannel: OverviewPoint[]
  byStatus: OverviewPoint[]
  series: SeriesPoint[]
  generatedAt: string
}

function dayKey(value: Date): string {
  return value.toISOString().slice(0, 10)
}

export async function getOverviewData(workspaceId: string): Promise<OverviewData> {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6))

  const [
    conversations,
    messagesInbound,
    messagesOutbound,
    messagesInRange,
    dealsOpen,
    dealsWon,
    wonAmount,
    overdueTasks,
    publishedArticles,
    collections,
  ] = await Promise.all([
    prisma.conversation.findMany({
      where: { workspaceId },
      select: { status: true, createdAt: true, integration: { select: { channel: true } } },
    }),
    prisma.message.count({ where: { workspaceId, direction: 'INBOUND' } }),
    prisma.message.count({ where: { workspaceId, direction: 'OUTBOUND' } }),
    prisma.message.findMany({
      where: { workspaceId, createdAt: { gte: start } },
      select: { createdAt: true },
    }),
    prisma.deal.count({ where: { workspaceId, status: 'OPEN' } }),
    prisma.deal.count({ where: { workspaceId, status: 'WON' } }),
    prisma.deal.aggregate({ where: { workspaceId, status: 'WON' }, _sum: { amountCents: true } }),
    prisma.task.count({
      where: { workspaceId, dueAt: { lt: now }, status: { notIn: ['DONE', 'CANCELLED'] } },
    }),
    prisma.article.count({ where: { workspaceId, status: 'PUBLISHED' } }),
    prisma.collection.count({ where: { workspaceId } }),
  ])

  const resolved = conversations.filter((item) => item.status === 'RESOLVED' || item.status === 'CLOSED').length
  const channelCounts = new Map<string, number>()
  const statusCounts = new Map<string, number>()
  for (const conversation of conversations) {
    const channel = conversation.integration.channel
    channelCounts.set(channel, (channelCounts.get(channel) ?? 0) + 1)
    statusCounts.set(conversation.status, (statusCounts.get(conversation.status) ?? 0) + 1)
  }

  const dates: string[] = []
  for (let offset = 0; offset < 7; offset += 1) {
    const day = new Date(start)
    day.setUTCDate(day.getUTCDate() + offset)
    dates.push(dayKey(day))
  }
  const conversationsByDay = new Map<string, number>()
  const messagesByDay = new Map<string, number>()
  for (const conversation of conversations) {
    const key = dayKey(conversation.createdAt)
    if (dates.includes(key)) conversationsByDay.set(key, (conversationsByDay.get(key) ?? 0) + 1)
  }
  for (const message of messagesInRange) {
    const key = dayKey(message.createdAt)
    messagesByDay.set(key, (messagesByDay.get(key) ?? 0) + 1)
  }

  return {
    totals: {
      conversations: conversations.length,
      messages: messagesInbound + messagesOutbound,
      messagesInbound,
      messagesOutbound,
      resolved,
      resolutionRate: conversations.length === 0 ? 0 : Math.round((resolved / conversations.length) * 1000) / 10,
      dealsOpen,
      dealsWon,
      wonAmountCents: wonAmount._sum.amountCents ?? 0,
      overdueTasks,
      publishedArticles,
      collections,
    },
    byChannel: Array.from(channelCounts.entries())
      .map(([channel, count]) => ({ channel, label: CHANNEL_MAP[channel]?.label ?? channel, count }))
      .sort((a, b) => b.count - a.count),
    byStatus: Array.from(statusCounts.entries())
      .map(([status, count]) => ({ channel: status, label: STATUS_LABELS[status] ?? status, count }))
      .sort((a, b) => b.count - a.count),
    series: dates.map((date) => ({
      date,
      conversations: conversationsByDay.get(date) ?? 0,
      messages: messagesByDay.get(date) ?? 0,
    })),
    generatedAt: now.toISOString(),
  }
}
