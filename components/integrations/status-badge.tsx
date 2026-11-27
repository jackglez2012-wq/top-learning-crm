import { Badge, StatusDot } from '@/components/ui'
import { STATUS_LABELS } from '@/lib/constants'
import { cn } from '@/lib/utils'

export interface StatusBadgeProps {
  status: string
  className?: string
}

/** Badge de estado del canal usando el StatusDot del design system. */
export function StatusBadge({ status, className }: StatusBadgeProps) {
  const tone =
    status === 'CONNECTED'
      ? 'green'
      : status === 'ERROR' || status === 'EXPIRED'
        ? 'red'
        : status === 'DEMO' || status === 'CONNECTING'
          ? 'orange'
          : 'neutral'

  return (
    <Badge tone={tone} className={cn('gap-1.5', className)}>
      <StatusDot status={status} />
      {STATUS_LABELS[status] ?? status}
    </Badge>
  )
}
