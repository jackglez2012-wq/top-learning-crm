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
        'w-full resize-y rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink',
        'placeholder:text-ink-muted',
        'transition-colors duration-150 hover:border-neutral-300',
        'focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20',
        'disabled:cursor-not-allowed disabled:bg-bone disabled:text-ink-muted disabled:opacity-60',
        className,
      )}
      {...props}
    />
  )
})
