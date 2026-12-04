export interface DashboardRecentItem {
  id: string
  subject: string | null
  status: string
  channel: string
  contactName: string
  lastMessageAt: string | null
}

export interface DashboardOverview {
  contacts: number
  conversationsOpen: number
  conversationsPending: number
  conversationsResolved: number
  newLeads: number
  messagesInbound: number
  messagesOutbound: number
  byChannel: Record<string, number>
  recent: DashboardRecentItem[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}

function readText(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/** Normaliza la respuesta de /api/dashboard/overview sin confiar en su forma. */
export function parseOverview(value: unknown): DashboardOverview | null {
  if (!isRecord(value)) return null

  const byChannel: Record<string, number> = {}
  if (isRecord(value.byChannel)) {
    for (const [channel, count] of Object.entries(value.byChannel)) {
      byChannel[channel] = readNumber(count)
    }
  }

  const recent: DashboardRecentItem[] = Array.isArray(value.recent)
    ? value.recent.filter(isRecord).map((item) => ({
        id: readText(item.id) ?? '',
        subject: readText(item.subject),
        status: readText(item.status) ?? '',
        channel: readText(item.channel) ?? '',
        contactName: readText(item.contactName) ?? 'Contacto sin nombre',
        lastMessageAt: readText(item.lastMessageAt),
      }))
    : []

  return {
    contacts: readNumber(value.contacts),
    conversationsOpen: readNumber(value.conversationsOpen),
    conversationsPending: readNumber(value.conversationsPending),
    conversationsResolved: readNumber(value.conversationsResolved),
    newLeads: readNumber(value.newLeads),
    messagesInbound: readNumber(value.messagesInbound),
    messagesOutbound: readNumber(value.messagesOutbound),
    byChannel,
    recent,
  }
}
