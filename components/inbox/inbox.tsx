'use client'

import { useCallback, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { useEventStream, type StreamEvent } from '@/hooks/use-event-stream'
import { apiFetch, errorMessage } from './api'
import { ContactPanel } from './contact-panel'
import { ConversationPanel } from './conversation-panel'
import { FiltersBar } from './filters-bar'
import { InboxList } from './inbox-list'
import { useInboxConversations } from './use-inbox-conversations'
import type {
  ConversationView,
  InboxFilters,
  InboxOptions,
  MessageListResult,
  MessageView,
  MobileTab,
  TagOption,
  TeamOption,
  UserOption,
} from './types'

interface InboxProps {
  initialFilters?: InboxFilters
  /** Hilo abierto desde un enlace (por ejemplo /contacts/[id] → /inbox?conversation=…). */
  initialConversationId?: string | null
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

export function Inbox({
  initialFilters = {},
  initialConversationId = null,
  currentUserId,
  isAdmin = false,
}: InboxProps) {
  const [filters, setFilters] = useState<InboxFilters>(initialFilters)
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId)
  const [pinned, setPinned] = useState<ConversationView | null>(null)
  const [messages, setMessages] = useState<MessageView[]>([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [messagesError, setMessagesError] = useState<string | null>(null)
  const [messagesVersion, setMessagesVersion] = useState(0)
  const [sending, setSending] = useState(false)
  const [agents, setAgents] = useState<UserOption[]>([])
  const [teams, setTeams] = useState<TeamOption[]>([])
  const [tags, setTags] = useState<TagOption[]>([])
  const [globalError, setGlobalError] = useState<string | null>(null)
  const [mobileTab, setMobileTab] = useState<MobileTab>(initialConversationId ? 'thread' : 'list')

  const { conversations, total, hasMore, loading, error, reload, loadMore } =
    useInboxConversations(filters)

  // Refleja los filtros en la URL sin provocar una navegación completa.
  useEffect(() => {
    const params = new URLSearchParams()
    if (filters.channel) params.set('channel', filters.channel)
    if (filters.status) params.set('status', filters.status)
    if (filters.assigneeId) params.set('assigneeId', filters.assigneeId)
    if (filters.mode) params.set('mode', filters.mode)
    if (filters.teamId) params.set('teamId', filters.teamId)
    if (filters.search) params.set('search', filters.search)
    if (filters.tagId) params.set('tagId', filters.tagId)
    if (filters.unread) params.set('unread', 'true')
    if (selectedId && selectedId === initialConversationId) params.set('conversation', selectedId)
    const query = params.toString()
    window.history.replaceState(
      null,
      '',
      query ? `${window.location.pathname}?${query}` : window.location.pathname,
    )
  }, [filters, selectedId, initialConversationId])

  useEffect(() => {
    void apiFetch<InboxOptions>('/api/conversations/options')
      .then((options) => {
        setAgents(options.agents ?? [])
        setTeams(options.teams ?? [])
      })
      .catch(() => {
        setAgents([])
        setTeams([])
      })
    void apiFetch<unknown>('/api/tags')
      .then((data) => setTags(asArray<TagOption>(data)))
      .catch(() => setTags([]))
  }, [])

  // Un enlace profundo puede apuntar a un hilo filtrado fuera de la lista: lo
  // cargamos aparte para poder abrirlo de todos modos.
  useEffect(() => {
    if (!initialConversationId) return
    const controller = new AbortController()
    void apiFetch<ConversationView>(`/api/conversations/${initialConversationId}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return
        setPinned(data)
        setSelectedId(data.id)
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setGlobalError(errorMessage(caught))
      })
    return () => controller.abort()
  }, [initialConversationId])

  useEffect(() => {
    if (!selectedId) {
      if (conversations.length > 0) setSelectedId(conversations[0].id)
      return
    }
    if (conversations.some((conversation) => conversation.id === selectedId)) return
    if (pinned?.id === selectedId) return
    setSelectedId(conversations[0]?.id ?? null)
  }, [conversations, selectedId, pinned])

  useEffect(() => {
    if (!selectedId) {
      setMessages([])
      return
    }
    const controller = new AbortController()
    setMessagesLoading(true)
    setMessagesError(null)
    void apiFetch<MessageListResult>(
      `/api/conversations/${selectedId}/messages?limit=100`,
      { signal: controller.signal },
    )
      .then((result) => setMessages(result.items))
      .catch((caught) => {
        if (!controller.signal.aborted) setMessagesError(errorMessage(caught))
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

  const selected =
    conversations.find((conversation) => conversation.id === selectedId) ??
    (pinned?.id === selectedId ? pinned : null)

  async function patchConversation(patch: Record<string, unknown>) {
    if (!selectedId) return
    try {
      await apiFetch(`/api/conversations/${selectedId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      if (pinned?.id === selectedId) {
        const refreshed = await apiFetch<ConversationView>(`/api/conversations/${selectedId}`)
        setPinned(refreshed)
      }
      await reload()
    } catch (caught) {
      setGlobalError(errorMessage(caught))
      throw caught
    }
  }

  async function handleSend(body: string, isInternal: boolean) {
    if (!selectedId) return
    setSending(true)
    try {
      const created = await apiFetch<MessageView>(
        `/api/conversations/${selectedId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body, isInternal, origin: 'HUMAN' }),
        },
      )
      setMessages((previous) => [...previous, created])
      await reload()
    } finally {
      setSending(false)
    }
  }

  const handleModeChange = async (mode: string) => patchConversation({ mode })
  const handleTeamChange = async (teamId: string | null) => patchConversation({ teamId })
  const handleStatusChange = async (status: string) => patchConversation({ status })
  const handleReopen = async () => patchConversation({ status: 'OPEN' })
  const handleAssign = async (assigneeId: string | null) => patchConversation({ assigneeId })

  async function handleToggleTag(tagId: string) {
    if (!selectedId) return
    const isActive = selected?.tags.some((relation) => relation.tag.id === tagId) ?? false
    await apiFetch(`/api/conversations/${selectedId}/tags`, {
      method: isActive ? 'DELETE' : 'POST',
      body: JSON.stringify({ tagId }),
    })
    await reload()
  }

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
          <FiltersBar
            filters={filters}
            onChange={setFilters}
            agents={agents}
            teams={teams}
            tags={tags}
          />
          <InboxList
            conversations={conversations}
            selectedId={selectedId}
            loading={loading}
            error={error}
            total={total}
            hasMore={hasMore}
            onSelect={selectConversation}
            onLoadMore={() => void loadMore()}
            onRetry={() => void reload()}
          />
        </section>

        <section className={cn('min-h-0', mobileTab !== 'thread' && 'hidden lg:block')}>
          <ConversationPanel
            conversation={selected}
            messages={messages}
            loading={messagesLoading}
            messagesError={messagesError}
            sending={sending}
            agents={agents}
            teams={teams}
            tags={tags}
            onSend={handleSend}
            onModeChange={handleModeChange}
            onTeamChange={handleTeamChange}
            onStatusChange={handleStatusChange}
            onReopen={handleReopen}
            onAssign={handleAssign}
            onToggleTag={handleToggleTag}
            onRetryMessages={() => setMessagesVersion((version) => version + 1)}
          />
        </section>

        <section className={cn('min-h-0', mobileTab !== 'contact' && 'hidden xl:block')}>
          <ContactPanel
            conversation={selected}
            tags={tags}
            onToggleTag={handleToggleTag}
            onContactUpdated={() => void reload()}
          />
        </section>
      </div>
    </div>
  )
}
