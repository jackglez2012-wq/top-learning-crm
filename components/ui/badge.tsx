import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export type BadgeTone = 'neutral' | 'orange' | 'green' | 'red' | 'blue'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
}

const tones: Record<BadgeTone, string> = {
  neutral: 'border-line bg-bone text-ink-soft',
  // "orange" se conserva por compatibilidad; ahora usa el azul del contrato.
  orange: 'border-accent-border bg-accent-soft text-deep',
  green: 'border-green-200 bg-green-50 text-green-700',
  red: 'border-cherry-border bg-cherry-soft text-cherry',
  blue: 'border-accent-border bg-accent-soft text-deep',
}

export function Badge({ tone = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
