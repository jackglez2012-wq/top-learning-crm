'use client'

import { useEffect, useRef } from 'react'
import { Badge, EmptyState } from '@/components/ui'
import { CHANNEL_MAP, STATUS_LABELS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { Composer } from './composer'
import { MessageBubble } from './message-bubble'
import type { ConversationView, MessageView, TagOption, UserOption } from './types'

interface ConversationPanelProps {
  conversation: ConversationView | null
  messages: MessageView[]
  loading: boolean
  sending: boolean
  agents: UserOption[]
  tags: TagOption[]
  onSend: (body: string, isInternal: boolean) => Promise<void>
  onResolve: () => Promise<void>
  onAssign: (assigneeId: string | null) => Promise<void>
  onToggleTag: (tagId: string) => Promise<void>
}

export function ConversationPanel({
  conversation,
  messages,
  loading,
  sending,
  agents,
  tags,
  onSend,
  onResolve,
  onAssign,
  onToggleTag,
}: ConversationPanelProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, conversation?.id])

  if (!conversation) {
    return (
      <EmptyState
        className="h-full"
        title="Selecciona una conversación"
        description="El hilo y las respuestas aparecerán aquí."
      />
    )
  }

  const channel = CHANNEL_MAP[conversation.integration.channel]
  const demo = conversation.integration.status === 'DEMO'
  const activeTagIds = conversation.tags.map((relation) => relation.tag.id)

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white">
      <div className="border-b border-neutral-200 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-ink">
              {conversation.subject || conversation.contact.name}
            </h2>
            <p className="mt-0.5 truncate text-xs text-ink-muted">
              {conversation.contact.name} · {channel?.label ?? conversation.integration.name}
            </p>
          </div>
          <Badge className="shrink-0">
            {STATUS_LABELS[conversation.status] ?? conversation.status}
          </Badge>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
          <span>Prioridad: {conversation.priority.toLowerCase()}</span>
          <span>·</span>
          <span>Agente: {conversation.assignee?.name ?? 'Sin asignar'}</span>
          {demo && (
            <Badge tone="orange" className="text-[10px]">
              Canal DEMO
            </Badge>
          )}
        </div>
      </div>

      <div className={cn('min-h-0 flex-1 space-y-3 overflow-y-auto bg-neutral-50 px-4 py-4')}>
        {loading ? (
          <p className="text-center text-xs text-ink-muted">Cargando mensajes…</p>
        ) : messages.length === 0 ? (
          <p className="text-center text-xs text-ink-muted">Todavía no hay mensajes en este hilo.</p>
        ) : (
          messages.map((message) => (
            <MessageBubble key={message.id} message={message} demo={demo} />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <Composer
        onSend={onSend}
        onResolve={onResolve}
        onAssign={onAssign}
        onToggleTag={onToggleTag}
        agents={agents}
        tags={tags}
        activeTagIds={activeTagIds}
        currentAssigneeId={conversation.assignee?.id ?? null}
        status={conversation.status}
        sending={sending}
      />
    </div>
  )
}
