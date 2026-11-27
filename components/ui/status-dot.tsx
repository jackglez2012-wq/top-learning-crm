import { cn } from '@/lib/utils'

export interface StatusDotProps {
  status: string
  className?: string
}

const GREEN = new Set(['CONNECTED', 'OPEN', 'DONE'])
const ORANGE = new Set(['PENDING'])
const RED = new Set(['ERROR'])

export function StatusDot({ status, className }: StatusDotProps) {
  const tone = GREEN.has(status)
    ? 'bg-green-500'
    : ORANGE.has(status)
      ? 'bg-accent'
      : RED.has(status)
        ? 'bg-red-500'
        : 'bg-neutral-400'

  return (
    <span
      role="img"
      aria-label={status}
      title={status}
      className={cn('inline-block h-2 w-2 shrink-0 rounded-full', tone, className)}
    />
  )
}
