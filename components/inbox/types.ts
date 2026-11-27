/** Vista serializada (JSON) de los datos que consume la bandeja. */

export interface InboxFilters {
  channel?: string
  status?: string
  assigneeId?: string
  search?: string
  tagId?: string
  unread?: boolean
}

export interface UserOption {
  id: string
  name: string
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
  company: { id: string; name: string } | null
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
  priority: string
  unreadCount: number
  lastMessageAt: string
  createdAt: string
  contact: ContactView
  integration: IntegrationView
  assignee: UserOption | null
  tags: Array<{ tag: TagOption }>
  messages: Array<{
    id: string
    body: string | null
    direction: string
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

export type MobileTab = 'list' | 'thread' | 'contact'
