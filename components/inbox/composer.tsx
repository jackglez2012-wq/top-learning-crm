'use client'

import { useState, type KeyboardEvent } from 'react'
import { Button, Select, Textarea } from '@/components/ui'
import { cn } from '@/lib/utils'
import { errorMessage } from './api'
import type { TagOption } from './types'

interface ComposerProps {
  onSend: (body: string, isInternal: boolean) => Promise<void>
  onToggleTag: (tagId: string) => Promise<void>
  tags: TagOption[]
  activeTagIds: string[]
  sending: boolean
  /** En modo humano el composer no ofrece sugerencias automáticas. */
  humanMode: boolean
  disabled?: boolean
}

export function Composer({
  onSend,
  onToggleTag,
  tags,
  activeTagIds,
  sending,
  humanMode,
  disabled = false,
}: ComposerProps) {
  const [body, setBody] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const working = sending || busy || disabled

  async function submit() {
    const text = body.trim()
    if (!text || working) return
    setBusy(true)
    setError(null)
    try {
      await onSend(text, isInternal)
      setBody('')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submit()
    }
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="border-t border-neutral-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Button
          variant={isInternal ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setIsInternal((value) => !value)}
          aria-pressed={isInternal}
          className={cn('border', isInternal ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-neutral-200')}
        >
          Nota interna
        </Button>

        <div className="max-w-[180px]">
          <Select
            aria-label="Añadir etiqueta"
            value=""
            disabled={working}
            onChange={(event) => {
              if (event.target.value) void run(() => onToggleTag(event.target.value))
            }}
            className="h-8 py-0 text-xs"
          >
            <option value="">Añadir etiqueta…</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id} disabled={activeTagIds.includes(tag.id)}>
                {tag.name}
              </option>
            ))}
          </Select>
        </div>

        <span className="ml-auto text-[11px] text-ink-muted">
          {humanMode ? 'Respuesta manual · sin sugerencias' : 'Respuesta desde la bandeja'}
        </span>
      </div>

      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={3}
        disabled={working}
        placeholder={isInternal ? 'Escribe una nota interna…' : 'Escribe un mensaje…'}
        className={cn(
          'resize-none',
          isInternal && 'border-amber-200 bg-amber-50 placeholder:text-amber-700',
        )}
      />

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-ink-muted">
          Enter para enviar · Shift+Enter para nueva línea
          {isInternal ? ' · La nota no se enviará al cliente' : ''}
        </span>
        <Button onClick={() => void submit()} disabled={working || !body.trim()} size="sm">
          {working ? 'Enviando…' : isInternal ? 'Guardar nota' : 'Enviar'}
        </Button>
      </div>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  )
}
