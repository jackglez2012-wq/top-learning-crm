import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type NoticeTone = 'error' | 'success' | 'info'

export interface InlineNoticeProps {
  tone?: NoticeTone
  title?: string
  children?: ReactNode
  action?: ReactNode
  onDismiss?: () => void
  className?: string
}

const tones: Record<NoticeTone, { wrapper: string; icon: typeof Info }> = {
  error: {
    wrapper: 'border-cherry-border bg-cherry-soft text-cherry',
    icon: CircleAlert,
  },
  success: {
    wrapper: 'border-green-200 bg-green-50 text-green-700',
    icon: CircleCheck,
  },
  info: {
    wrapper: 'border-accent-border bg-accent-soft text-deep',
    icon: Info,
  },
}

export function InlineNotice({
  tone = 'info',
  title,
  children,
  action,
  onDismiss,
  className,
}: InlineNoticeProps) {
  const { wrapper, icon: Icon } = tones[tone]

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm',
        wrapper,
        className,
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
          className="-mr-1 -mt-0.5 shrink-0 rounded p-1 opacity-70 transition-opacity duration-150 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
