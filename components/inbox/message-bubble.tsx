'use client'

import { Badge } from '@/components/ui'
import { cn, formatTime } from '@/lib/utils'
import { MESSAGE_STATUS_LABELS } from './format'
import type { MessageView } from './types'

interface MessageBubbleProps {
  message: MessageView
  demo?: boolean
}

export function MessageBubble({ message, demo = false }: MessageBubbleProps) {
  const outbound = message.direction === 'OUTBOUND'
  const internal = message.isInternal
  const statusLabel = MESSAGE_STATUS_LABELS[message.status] ?? message.status

  return (
    <div className={cn('flex w-full', outbound ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[78%]', outbound ? 'items-end' : 'items-start')}>
        <div
          className={cn(
            'rounded-lg px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words',
            internal
              ? 'border border-accent-border bg-accent-soft text-ink'
              : outbound
                ? 'bg-ink text-white'
                : 'bg-neutral-100 text-ink',
          )}
        >
          {internal && (
            <Badge tone="orange" className="mb-1 uppercase tracking-wide">
              Nota interna
            </Badge>
          )}
          {message.body || '(sin contenido)'}
        </div>
        <div
          className={cn(
            'mt-1 flex items-center gap-2 text-[10px] text-ink-muted',
            outbound ? 'justify-end' : 'justify-start',
          )}
        >
          {demo && (
            <Badge tone="orange" className="px-1 py-0 text-[10px]">
              DEMO
            </Badge>
          )}
          {outbound && !internal && (
            <span className={message.status === 'FAILED' ? 'text-red-600' : undefined}>
              {statusLabel}
            </span>
          )}
          {message.error && <span className="text-red-600">{message.error}</span>}
          <span>{formatTime(message.createdAt)}</span>
        </div>
      </div>
    </div>
  )
}
