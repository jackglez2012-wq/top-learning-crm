'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'

export interface WebhookCopyProps {
  url: string
  className?: string
  disabled?: boolean
}

/** Muestra la URL de webhook y la copia al portapapeles con un clic. */
export function WebhookCopy({ url, className, disabled = false }: WebhookCopyProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle')

  async function copy() {
    if (disabled) return
    try {
      await navigator.clipboard.writeText(url)
      setState('copied')
      window.setTimeout(() => setState('idle'), 2000)
    } catch {
      setState('error')
    }
  }

  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)}>
      <code
        className="min-w-0 flex-1 truncate rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-ink-soft"
        title={url}
      >
        {disabled ? 'Disponible al guardar la integración' : url}
      </code>
      <Button
        size="sm"
        variant="secondary"
        onClick={copy}
        disabled={disabled || !url}
        aria-label="Copiar URL de webhook"
      >
        {state === 'copied' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {state === 'copied' ? 'Copiado' : state === 'error' ? 'No se pudo copiar' : 'Copiar'}
      </Button>
    </div>
  )
}
