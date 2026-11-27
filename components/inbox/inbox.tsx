'use client'

import { useCallback, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { useConversations } from '@/hooks/use-conversations'
import { useEventStream, type StreamEvent } from '@/hooks/use-event-stream'
import { apiFetch, errorMessage } from './api'
import { ContactPanel } from './contact-panel'
import { ConversationPanel } from './conversation-panel'
import { FiltersBar } from './filters-bar'
import { InboxList } from './inbox-list'
import type {
  ConversationView,
  InboxFilters,
  MessageListResult,
  MessageView,
  MobileTab,
  TagOption,
  UserOption,
} from './types'

interface InboxProps {
  initialFilters?: InboxFilters
  currentUserId?: string
  isAdmin?: boolean
}

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[]
  if (value && typeof value === 'object' && 'items' in value) {
    const items = (value as { items: unknown }).items
    if (Array.isArray(items)) return items as T[]
  }
  return []
}

export function Inbox({ initialFilters = {}, currentUserId, isAdmin = false }: InboxProps) {
  const [filters, setFilters] = useState<InboxFilters>(initialFilters)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [messages, setMessages] = useState<MessageView[]>([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [messagesVersion, setMessagesVersion] = useState(0)
  const [sending, setSending] = useState(false)
  const [agents, setAgents] = useState<UserOption[]>([])
  const [tags, setTags] = useState<TagOption[]>([])
  const [globalError, setGlobalError] = useState<string | null>(null)
  const [mobileTab, setMobileTab] = useState<MobileTab>('list')

  const { conversations, total, hasMore, loading, error, reload, loadMore } =
    useConversations(filters)

  // Refleja los filtros en la URL sin provocar una navegación completa.
  useEffect(() => {
    const params = new URLSearchParams()
    if (filters.channel) params.set('channel', filters.channel)
    if (filters.status) params.set('status', filters.status)
    if (filters.assigneeId) params.set('assigneeId', filters.assigneeId)
    if (filters.search) params.set('search', filters.search)
    if (filters.tagId) params.set('tagId', filters.tagId)
    if (filters.unread) params.set('unread', 'true')
    const query = params.toString()
    window.history.replaceState(
      null,
      '',
      query ? `${window.location.pathname}?${query}` : window.location.pathname,
    )
  }, [filters])

  useEffect(() => {
    void apiFetch<unknown>('/api/users?limit=100')
      .then((data) => setAgents(asArray<UserOption>(data)))
      .catch(() => setAgents([]))
    void apiFetch<unknown>('/api/tags')
      .then((data) => setTags(asArray<TagOption>(data)))
      .catch(() => setTags([]))
  }, [])

  useEffect(() => {
    if (conversations.length === 0) return
    if (!conversations.some((conversation) => conversation.id === selectedId)) {
      setSelectedId(conversations[0].id)
    }
  }, [conversations, selectedId])

  useEffect(() => {
    if (!selectedId) {
      setMessages([])
      return
    }
    const controller = new AbortController()
    setMessagesLoading(true)
    void apiFetch<MessageListResult>(
      `/api/conversations/${selectedId}/messages?limit=100`,
      { signal: controller.signal },
    )
      .then((result) => setMessages(result.items))
      .catch((caught) => {
        if (!controller.signal.aborted) setGlobalError(errorMessage(caught))
      })
      .finally(() => {
        if (!controller.signal.aborted) setMessagesLoading(false)
      })

    return () => controller.abort()
  }, [selectedId, messagesVersion])

  // Marcar como leída solo al abrir la conversación (o al cambiar de filtros).
  // Si se hiciera en cada evento SSE, el evento `conversation.updated` que nosotros
  // publicamos provocaría un ciclo infinito de relecturas.
  useEffect(() => {
    if (!selectedId) return
    void apiFetch(`/api/conversations/${selectedId}/read`, { method: 'POST' })
      .then(() => reload())
      .catch(() => undefined)
  }, [selectedId, reload])

  const handleStreamEvent = useCallback(
    (event: StreamEvent) => {
      void reload()
      // conversation.updated llega incluso cuando nosotros marcamos como leída:
      // en ese caso basta con revalidar la lista, no el hilo.
      if (event.type !== 'conversation.updated') {
        setMessagesVersion((version) => version + 1)
      }
    },
    [reload],
  )
  useEventStream(handleStreamEvent)

  const selected = conversations.find((conversation) => conversation.id === selectedId) ?? null

  async function patchConversation(patch: Record<string, unknown>) {
    if (!selectedId) return
    await apiFetch(`/api/conversations/${selectedId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
    await reload()
  }

  const handleSend = useCallback(
    async (body: string, isInternal: boolean) => {
      if (!selectedId) return
      setSending(true)
      try {
        const created = await apiFetch<MessageView>(
          `/api/conversations/${selectedId}/messages`,
          { method: 'POST', body: JSON.stringify({ body, isInternal }) },
        )
        setMessages((previous) => [...previous, created])
        await reload()
      } finally {
        setSending(false)
      }
    },
    [selectedId, reload],
  )

  const handleResolve = useCallback(async () => {
    await patchConversation({ status: 'RESOLVED' })
  }, [selectedId, reload]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleAssign = useCallback(
    async (assigneeId: string | null) => {
      await patchConversation({ assigneeId })
    },
    [selectedId, reload], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const handleToggleTag = useCallback(
    async (tagId: string) => {
      if (!selectedId) return
      const isActive = selected?.tags.some((relation) => relation.tag.id === tagId) ?? false
      await apiFetch(`/api/conversations/${selectedId}/tags`, {
        method: isActive ? 'DELETE' : 'POST',
        body: JSON.stringify({ tagId }),
      })
      await reload()
    },
    [selectedId, selected, reload],
  )

  function selectConversation(id: string) {
    setSelectedId(id)
    setMobileTab('thread')
  }

  return (
    <div className="flex h-[calc(100dvh-8rem)] min-h-[32rem] flex-col gap-3 p-3">
      <header className="flex shrink-0 items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Bandeja de entrada</h1>
          <p className="text-xs text-ink-muted">
            {total} conversación{total === 1 ? '' : 'es'} · {currentUserId ? 'Sesión activa' : ''}
            {isAdmin ? ' · Administrador' : ''}
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1 lg:hidden">
          {(['list', 'thread', 'contact'] as MobileTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMobileTab(tab)}
              className={cn(
                'rounded px-2 py-1 text-xs font-medium transition',
                mobileTab === tab ? 'bg-ink text-white' : 'text-ink-soft',
              )}
            >
              {tab === 'list' ? 'Bandeja' : tab === 'thread' ? 'Chat' : 'Contacto'}
            </button>
          ))}
        </div>
      </header>

      {globalError && (
        <p className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {globalError}
        </p>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_18rem]">
        <section
          className={cn(
            'flex min-h-0 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white',
            mobileTab !== 'list' && 'hidden lg:flex',
          )}
        >
          <FiltersBar filters={filters} onChange={setFilters} agents={agents} tags={tags} />
          <InboxList
            conversations={conversations}
            selectedId={selectedId}
            loading={loading}
            error={error}
            total={total}
            hasMore={hasMore}
            onSelect={selectConversation}
            onLoadMore={() => void loadMore()}
          />
        </section>

        <section className={cn('min-h-0', mobileTab !== 'thread' && 'hidden lg:block')}>
          <ConversationPanel
            conversation={selected}
            messages={messages}
            loading={messagesLoading}
            sending={sending}
            agents={agents}
            tags={tags}
            onSend={handleSend}
            onResolve={handleResolve}
            onAssign={handleAssign}
            onToggleTag={handleToggleTag}
          />
        </section>

        <section className={cn('min-h-0', mobileTab !== 'contact' && 'hidden xl:block')}>
          <ContactPanel conversation={selected} tags={tags} onToggleTag={handleToggleTag} />
        </section>
      </div>
    </div>
  )
}
