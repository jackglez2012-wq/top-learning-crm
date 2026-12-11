'use client'

import { useEffect, useRef, useState } from 'react'
import { Bot, RotateCcw, Sparkles, UserRound } from 'lucide-react'
import { Badge, Button, EmptyState, Select } from '@/components/ui'
import { CHANNEL_MAP, STATUS_LABELS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { errorMessage } from './api'
import { Composer } from './composer'
import { MODE_LABELS } from './format'
import { MessageBubble } from './message-bubble'
import type {
  ConversationView,
  MessageView,
  TagOption,
  TeamOption,
  UserOption,
} from './types'

interface ConversationPanelProps {
  conversation: ConversationView | null
  messages: MessageView[]
  loading: boolean
  messagesError: string | null
  sending: boolean
  agents: UserOption[]
  teams: TeamOption[]
  tags: TagOption[]
  onSend: (body: string, isInternal: boolean) => Promise<void>
  onModeChange: (mode: string) => Promise<void>
  onTeamChange: (teamId: string | null) => Promise<void>
  onStatusChange: (status: string) => Promise<void>
  onReopen: () => Promise<void>
  onAssign: (assigneeId: string | null) => Promise<void>
  onToggleTag: (tagId: string) => Promise<void>
  onRetryMessages: () => void
}

function MessagesSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          className={cn('flex animate-pulse', row % 2 === 0 ? 'justify-start' : 'justify-end')}
        >
          <div className="h-14 w-2/3 rounded-lg bg-neutral-100" />
        </div>
      ))}
    </div>
  )
}

export function ConversationPanel({
  conversation,
  messages,
  loading,
  messagesError,
  sending,
  agents,
  teams,
  tags,
  onSend,
  onModeChange,
  onTeamChange,
  onStatusChange,
  onReopen,
  onAssign,
  onToggleTag,
  onRetryMessages,
}: ConversationPanelProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const [summaryBusy, setSummaryBusy] = useState(false)
  const [summaryError, setSummaryError] = useState<string | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, conversation?.id])

  useEffect(() => {
    setActionError(null)
    setSummary(null)
    setSummaryError(null)
  }, [conversation?.id])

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
  const human = conversation.mode === 'HUMAN'
  const closed = conversation.status === 'RESOLVED' || conversation.status === 'CLOSED'

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setActionError(null)
    try {
      await action()
    } catch (caught) {
      setActionError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  async function summarizeWithAi() {
    if (!conversation || summaryBusy) return
    setSummaryBusy(true)
    setSummaryError(null)
    try {
      const response = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'summarize', conversationId: conversation.id }),
      })
      const parsed = (await response.json()) as { data?: { answer?: string }; error?: { message?: string } }
      if (!response.ok || !parsed.data?.answer) {
        throw new Error(parsed.error?.message ?? 'No se pudo resumir la conversación')
      }
      setSummary(parsed.data.answer)
    } catch (caught) {
      setSummaryError(errorMessage(caught))
    } finally {
      setSummaryBusy(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white">
      <div className="shrink-0 border-b border-neutral-200 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-ink">
              {conversation.subject || conversation.contact.name}
            </h2>
            <p className="mt-0.5 truncate text-xs text-ink-muted">
              {conversation.contact.name} · {channel?.label ?? conversation.integration.name}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge tone={human ? 'orange' : 'blue'}>
              {human ? <UserRound className="h-3 w-3" aria-hidden="true" /> : <Bot className="h-3 w-3" aria-hidden="true" />}
              {MODE_LABELS[conversation.mode] ?? conversation.mode}
            </Badge>
            <Badge>{STATUS_LABELS[conversation.status] ?? conversation.status}</Badge>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 rounded-lg border border-neutral-200 p-1"
            role="group"
            aria-label="Modo de la conversación"
          >
            {(['AUTOMATIC', 'HUMAN'] as const).map((mode) => {
              const active = conversation.mode === mode
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={busy}
                  aria-pressed={active}
                  onClick={() => void run(() => onModeChange(mode))}
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition disabled:opacity-50',
                    active
                      ? 'bg-accent text-white'
                      : 'text-ink-soft hover:bg-neutral-100',
                  )}
                >
                  {mode === 'AUTOMATIC' ? (
                    <Bot className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <UserRound className="h-3 w-3" aria-hidden="true" />
                  )}
                  {MODE_LABELS[mode]}
                </button>
              )
            })}
          </div>

          <div className="min-w-[8rem] flex-1">
            <Select
              aria-label="Equipo"
              value={conversation.team?.id ?? ''}
              disabled={busy}
              onChange={(event) => void run(() => onTeamChange(event.target.value || null))}
              className="h-8 py-0 text-xs"
            >
              <option value="">Sin equipo</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-[8rem] flex-1">
            <Select
              aria-label="Responsable"
              value={conversation.assignee?.id ?? ''}
              disabled={busy}
              onChange={(event) => void run(() => onAssign(event.target.value || null))}
              className="h-8 py-0 text-xs"
            >
              <option value="">Sin asignar</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-[8rem] flex-1">
            <Select
              aria-label="Estado de la conversación"
              value={conversation.status}
              disabled={busy}
              onChange={(event) => void run(() => onStatusChange(event.target.value))}
              className="h-8 py-0 text-xs"
            >
              {['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'].map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status] ?? status}
                </option>
              ))}
            </Select>
          </div>

          {closed && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void run(onReopen)}
              className="gap-1"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reabrir
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            disabled={busy || summaryBusy}
            onClick={() => void summarizeWithAi()}
            className="gap-1"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {summaryBusy ? 'Resumiendo…' : 'Resumir con IA'}
          </Button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
          <span>Prioridad: {conversation.priority.toLowerCase()}</span>
          <span>·</span>
          <span>Equipo: {conversation.team?.name ?? 'Sin equipo'}</span>
          {demo && (
            <Badge tone="orange" className="text-[10px]">
              Canal DEMO
            </Badge>
          )}
        </div>

        {human && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Control humano: la automatización está pausada. Los mensajes siguen registrándose.
          </p>
        )}
        {summary && (
          <div className="mt-2 rounded-lg border border-accent-border bg-accent-soft px-3 py-2 text-xs text-ink-soft">
            <p className="mb-1 flex items-center gap-1 font-medium text-deep">
              <Sparkles className="h-3 w-3" aria-hidden="true" /> Resumen IA
            </p>
            <div className="whitespace-pre-wrap leading-5">{summary}</div>
          </div>
        )}
        {summaryError && <p className="mt-2 text-xs text-red-600">{summaryError}</p>}
        {actionError && <p className="mt-2 text-xs text-red-600">{actionError}</p>}
      </div>

      <div className={cn('min-h-0 flex-1 space-y-3 overflow-y-auto bg-neutral-50 px-4 py-4')}>
        {loading ? (
          <MessagesSkeleton />
        ) : messagesError ? (
          <div className="space-y-3 text-center">
            <p className="text-xs text-red-600">No se pudo cargar el hilo: {messagesError}</p>
            <Button variant="secondary" size="sm" onClick={onRetryMessages}>
              Reintentar
            </Button>
          </div>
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
        onToggleTag={onToggleTag}
        tags={tags}
        activeTagIds={activeTagIds}
        sending={sending}
        humanMode={human}
        disabled={busy}
        conversationId={conversation.id}
      />
    </div>
  )
}
