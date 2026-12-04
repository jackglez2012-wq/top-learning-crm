/** DTOs usados por los componentes cliente del CRM. Las fechas pueden llegar como Date (RSC) o ISO (fetch). */
export type DateValue = Date | string

export interface IdName {
  id: string
  name: string
}

export interface TagDto {
  id: string
  name: string
  color: string
}

export interface ContactTagDto {
  tag: TagDto
}

export type CompanySummary = IdName

export interface ContactListItem {
  id: string
  name: string
  email: string | null
  phone: string | null
  avatarUrl: string | null
  notes: string | null
  companyId: string | null
  company?: CompanySummary | null
  tags: ContactTagDto[]
  customAttributes?: unknown
  /** Solo presente en respuestas de /api/contacts?duplicate=... */
  possibleDuplicate?: boolean
  lastSeenAt: DateValue | null
  createdAt: DateValue
}

export interface IdentifierDto {
  id: string
  channel: string
  externalId: string
  displayName: string | null
}

export interface ConversationItem {
  id: string
  subject: string | null
  status: string
  priority: string
  unreadCount: number
  lastMessageAt: DateValue
  integration: { id: string; channel: string; name: string } | null
  assignee: IdName | null
}

export interface DealSummary {
  id: string
  title: string
  amountCents: number | null
  currency: string
  status: string
  stage: IdName
  pipeline: IdName
  createdAt: DateValue
}

export interface ActivityItem {
  id: string
  type: string
  subject: string | null
  body: string | null
  occurredAt: DateValue
  actor: IdName | null
  contact?: IdName | null
  company?: IdName | null
  deal?: { id: string; title: string } | null
}

export interface ContactDetail extends ContactListItem {
  identifiers: IdentifierDto[]
  conversations: ConversationItem[]
  deals: DealSummary[]
  activities: ActivityItem[]
}

export interface CompanyListItem {
  id: string
  name: string
  domain: string | null
  email: string | null
  phone: string | null
  address: string | null
  notes: string | null
  _count?: { contacts: number; deals: number }
  createdAt: DateValue
}

export interface CompanyDetail extends CompanyListItem {
  contacts: ContactListItem[]
  deals: DealSummary[]
  activities: ActivityItem[]
}

export interface StageDto {
  id: string
  name: string
  position: number
  color: string | null
}

export interface PipelineDto {
  id: string
  name: string
  isDefault: boolean
  stages: StageDto[]
}

export interface DealCard {
  id: string
  title: string
  description: string | null
  amountCents: number | null
  currency: string
  status: string
  stageId: string
  pipelineId: string
  expectedCloseAt: DateValue | null
  closedAt: DateValue | null
  createdAt: DateValue
  contact: IdName | null
  company: IdName | null
  owner: IdName | null
  stage: { id: string; name: string; position: number }
  pipeline: IdName
}

export interface DealsPayload {
  pipeline: PipelineDto
  stages: StageDto[]
  deals: DealCard[]
}

export interface TaskItem {
  id: string
  title: string
  description: string | null
  status: string
  priority: string
  dueAt: DateValue | null
  completedAt: DateValue | null
  createdAt: DateValue
  assignee: IdName | null
  contact: IdName | null
  company: IdName | null
  deal: { id: string; title: string } | null
}

export interface Option {
  id: string
  name: string
}

export interface UserOption extends Option {
  email: string
}

export interface TagWithCounts extends TagDto {
  _count: { contacts: number; conversations: number }
}
