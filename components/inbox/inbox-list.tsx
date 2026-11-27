'use client'

import { Badge, Button, EmptyState } from '@/components/ui'
import { CHANNEL_MAP, STATUS_LABELS } from '@/lib/constants'
import { cn, initials } from '@/lib/utils'
import { relativeTime, truncate } from './format'
import type { ConversationView } from './types'

interface InboxListProps {
  conversations: ConversationView[]
  selectedId: string | null
  loading: boolean
  error: string | null
  total: number
  hasMore: boolean
  onSelect: (id: string) => void
  onLoadMore: () => void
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
          <p className="p-4 text-sm text-red-600">{error}</p>
        ) : !loading && conversations.length === 0 ? (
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
                    <div className="mt-1 flex items-center gap-2">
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
                      {conversation.integration.status === 'DEMO' && (
                        <Badge tone="orange" className="px-1.5 py-0 text-[10px]">
                          Demo
                        </Badge>
                      )}
                    </div>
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

      {hasMore && (
        <div className="border-t border-neutral-100 p-2">
          <Button variant="secondary" size="sm" onClick={onLoadMore} className="w-full">
            Cargar más
          </Button>
        </div>
      )}
    </div>
  )
}
