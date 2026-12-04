'use client'

import { UserRound } from 'lucide-react'
import { Badge, Button, EmptyState } from '@/components/ui'
import { CHANNEL_MAP, STATUS_LABELS } from '@/lib/constants'
import { cn, initials } from '@/lib/utils'
import { MODE_LABELS, relativeTime, truncate } from './format'
import type { ConversationView, TagOption } from './types'

interface InboxListProps {
  conversations: ConversationView[]
  selectedId: string | null
  loading: boolean
  error: string | null
  total: number
  hasMore: boolean
  onSelect: (id: string) => void
  onLoadMore: () => void
  onRetry: () => void
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-3" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex animate-pulse gap-3">
          <div className="h-9 w-9 shrink-0 rounded-full bg-neutral-100" />
          <div className="flex-1 space-y-2 py-1">
            <div className="h-3 w-2/5 rounded bg-neutral-100" />
            <div className="h-2.5 w-1/2 rounded bg-neutral-100" />
            <div className="h-2.5 w-4/5 rounded bg-neutral-100" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function InboxList({
  conversations,
  selectedId,
  loading,
  error,
  total,
  hasMore,
  onSelect,
  onLoadMore,
  onRetry,
}: InboxListProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      <div className="flex items-center justify-between border-b border-neutral-100 px-3 py-2">
        <span className="text-xs font-medium text-ink-muted">
          {loading ? 'Cargando…' : `${total} conversación${total === 1 ? '' : 'es'}`}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {error ? (
          <div className="space-y-3 p-4">
            <p className="text-sm text-red-600">No se pudo cargar la bandeja: {error}</p>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        ) : loading ? (
          <ListSkeleton />
        ) : conversations.length === 0 ? (
          <EmptyState
            className="border-0 py-10"
            title="No hay conversaciones con estos filtros"
            description="Prueba a cambiar los filtros de la bandeja."
          />
        ) : (
          conversations.map((conversation) => {
            const channel = CHANNEL_MAP[conversation.integration.channel]
            const accent = channel?.accent ?? '#71717A'
            const lastMessage = conversation.messages[0]
            const unread = conversation.unreadCount > 0
            const selected = conversation.id === selectedId
            const human = conversation.mode === 'HUMAN'
            const tags = new Map<string, TagOption>()
            for (const relation of conversation.tags) tags.set(relation.tag.id, relation.tag)
            for (const relation of conversation.contact.tags) tags.set(relation.tag.id, relation.tag)

            return (
              <button
                key={conversation.id}
                type="button"
                onClick={() => onSelect(conversation.id)}
                className={cn(
                  'block w-full border-b border-neutral-100 px-3 py-3 text-left transition hover:bg-neutral-50',
                  selected && 'border-l-2 border-l-accent bg-accent-soft',
                )}
              >
                <div className="flex gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-xs font-semibold text-ink-soft">
                    {initials(conversation.contact.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-ink">
                        {conversation.contact.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-ink-muted">
                        {relativeTime(conversation.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-medium"
                        style={{ color: accent }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: accent }}
                        />
                        {channel?.label ?? conversation.integration.name}
                      </span>
                      <Badge className="px-1.5 py-0 text-[10px]">
                        {STATUS_LABELS[conversation.status] ?? conversation.status}
                      </Badge>
                      {human && (
                        <span
                          title={`Modo ${MODE_LABELS.HUMAN}`}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-accent"
                        >
                          <UserRound className="h-3 w-3" aria-hidden="true" />
                          Humano
                        </span>
                      )}
                      {conversation.integration.status === 'DEMO' && (
                        <Badge tone="orange" className="px-1.5 py-0 text-[10px]">
                          Demo
                        </Badge>
                      )}
                    </div>
                    {tags.size > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {Array.from(tags.values())
                          .slice(0, 3)
                          .map((tag) => (
                            <span
                              key={tag.id}
                              className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-ink-soft"
                            >
                              {tag.name}
                            </span>
                          ))}
                      </div>
                    )}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-ink-muted">
                        {lastMessage?.body
                          ? `${lastMessage.isInternal ? 'Nota interna: ' : ''}${truncate(lastMessage.body, 70)}`
                          : truncate(null, 70)}
                      </p>
                      {unread && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
                          {conversation.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>

      {hasMore && !error && (
        <div className="border-t border-neutral-100 p-2">
          <Button variant="secondary" size="sm" onClick={onLoadMore} className="w-full">
            Cargar más
          </Button>
        </div>
      )}
    </div>
  )
}
