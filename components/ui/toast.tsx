'use client'

import { useEffect } from 'react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { NoticeTone } from './inline-notice'

export interface ToastProps {
  message: string
  tone?: NoticeTone
  onClose: () => void
  duration?: number
}

const tones: Record<NoticeTone, { wrapper: string; icon: typeof Info }> = {
  error: { wrapper: 'border-cherry-border text-cherry', icon: CircleAlert },
  success: { wrapper: 'border-green-200 text-green-700', icon: CircleCheck },
  info: { wrapper: 'border-accent-border text-deep', icon: Info },
}

/** Aviso flotante simple: lo controla el componente que decide cuándo cerrarlo. */
export function Toast({ message, tone = 'info', onClose, duration = 4000 }: ToastProps) {
  useEffect(() => {
    if (duration <= 0) return
    const timer = window.setTimeout(onClose, duration)
    return () => window.clearTimeout(timer)
  }, [duration, onClose])

  const { wrapper, icon: Icon } = tones[tone]

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'fixed bottom-4 right-4 z-[60] flex max-w-sm items-start gap-2.5 rounded-lg border bg-white px-3 py-2.5 text-sm shadow-panel',
        wrapper,
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1 text-ink">{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar aviso"
        className="rounded p-0.5 text-ink-muted transition-colors duration-150 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
