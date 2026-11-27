import { forwardRef, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, rows = 4, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(
        'w-full resize-y rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-ink',
        'placeholder:text-ink-muted',
        'focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent',
        'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:opacity-60',
        className,
      )}
      {...props}
    />
  )
})
