import { Inbox } from '@/components/inbox/inbox'
import type { InboxFilters } from '@/components/inbox/types'
import { requireUser } from '@/lib/auth'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function InboxPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireUser()
  const params = await searchParams
  const unread = first(params.unread)

  const initialFilters: InboxFilters = {
    channel: first(params.channel) || undefined,
    status: first(params.status) || undefined,
    assigneeId: first(params.assigneeId) || undefined,
    mode: first(params.mode) || undefined,
    teamId: first(params.teamId) || undefined,
    search: first(params.search) || undefined,
    tagId: first(params.tagId) || undefined,
    unread: unread === 'true' || unread === '1',
  }

  return (
    <Inbox
      initialFilters={initialFilters}
      initialConversationId={first(params.conversation) || null}
      currentUserId={session.user.id}
      isAdmin={session.role === 'OWNER' || session.role === 'ADMIN'}
    />
  )
}
