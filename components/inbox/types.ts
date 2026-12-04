/** Vista serializada (JSON) de los datos que consume la bandeja. */

export interface InboxFilters {
  channel?: string
  status?: string
  assigneeId?: string
  mode?: string
  teamId?: string
  search?: string
  tagId?: string
  unread?: boolean
}

export interface UserOption {
  id: string
  name: string
}

export interface TeamOption {
  id: string
  name: string
}

export interface InboxOptions {
  teams: TeamOption[]
  agents: UserOption[]
}

export interface TagOption {
  id: string
  name: string
  color: string
}

export interface ContactView {
  id: string
  name: string
  email: string | null
  phone: string | null
  avatarUrl: string | null
  notes: string | null
  customAttributes: Record<string, unknown> | null
  company: { id: string; name: string } | null
  tags: Array<{ tag: TagOption }>
}

export interface IntegrationView {
  id: string
  channel: string
  name: string
  status: string
}

export interface ConversationView {
  id: string
  subject: string | null
  status: string
  mode: string
  priority: string
  unreadCount: number
  lastMessageAt: string
  createdAt: string
  contact: ContactView
  integration: IntegrationView
  assignee: UserOption | null
  team: TeamOption | null
  tags: Array<{ tag: TagOption }>
  messages: Array<{
    id: string
    body: string | null
    direction: string
    senderType: string
    origin: string
    isInternal: boolean
    createdAt: string
  }>
  _count: { messages: number }
}

export interface ConversationListResult {
  items: ConversationView[]
  total: number
  nextCursor: number | null
}

export interface MessageView {
  id: string
  conversationId: string
  direction: string
  senderType: string
  origin: string
  body: string | null
  isInternal: boolean
  status: string
  error: string | null
  createdAt: string
  sender: UserOption | null
  metadata?: unknown
}

export interface MessageListResult {
  items: MessageView[]
  total: number
  nextCursor: number | null
}

/** Ficha ampliada del contacto que consume el panel derecho de la bandeja. */
export interface InboxContactDetail {
  id: string
  name: string
  email: string | null
  phone: string | null
  companyId: string | null
  company: { id: string; name: string } | null
  notes: string | null
  avatarUrl: string | null
  lastSeenAt: string | null
  createdAt: string
  customAttributes: Record<string, unknown> | null
  tags: Array<{ tag: TagOption }>
  identifiers: Array<{ id: string; channel: string; externalId: string; displayName: string | null }>
  deals: Array<{
    id: string
    title: string
    status: string
    amountCents: number | null
    currency: string
    stage: { id: string; name: string }
    owner: UserOption | null
  }>
  conversations: Array<{
    id: string
    subject: string | null
    status: string
    mode: string
    lastMessageAt: string
    integration: { id: string; channel: string; name: string } | null
    assignee: UserOption | null
  }>
}

export type MobileTab = 'list' | 'thread' | 'contact'
