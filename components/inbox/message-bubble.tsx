'use client'

import { Badge } from '@/components/ui'
import { cn, formatTime } from '@/lib/utils'
import {
  MESSAGE_STATUS_LABELS,
  ORIGIN_LABELS,
  SENDER_TYPE_LABELS,
} from './format'
import type { MessageView } from './types'

interface MessageBubbleProps {
  message: MessageView
  demo?: boolean
}

export function MessageBubble({ message, demo = false }: MessageBubbleProps) {
  const outbound = message.direction === 'OUTBOUND'
  const internal = message.isInternal
  const author = SENDER_TYPE_LABELS[message.senderType] ?? (outbound ? 'Agente' : 'Cliente')
  const originLabel = ORIGIN_LABELS[message.origin] ?? message.origin
  const statusLabel = MESSAGE_STATUS_LABELS[message.status] ?? message.status

  return (
    <div className={cn('flex w-full', outbound ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[78%]', outbound ? 'items-end' : 'items-start')}>
        <div
          className={cn(
            'rounded-lg px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words',
            internal
              ? 'border border-amber-200 bg-amber-50 text-amber-900'
              : outbound
                ? 'bg-ink text-white'
                : 'bg-neutral-100 text-ink',
          )}
        >
          {internal && (
            <Badge className="mb-1 border-amber-200 bg-amber-50 text-[10px] uppercase tracking-wide text-amber-700">
              Nota interna · no enviada al canal
            </Badge>
          )}
          {message.body || '(sin contenido)'}
        </div>
        <div
          className={cn(
            'mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-ink-muted',
            outbound ? 'justify-end' : 'justify-start',
          )}
        >
          <span className="font-medium">{author}</span>
          {demo && (
            <Badge tone="orange" className="px-1 py-0 text-[10px]">
              DEMO
            </Badge>
          )}
          <Badge tone={internal ? 'orange' : 'neutral'} className="px-1 py-0 text-[10px]">
            {originLabel}
          </Badge>
          {outbound && (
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
