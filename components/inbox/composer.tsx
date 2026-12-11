'use client'

import { useState, type KeyboardEvent } from 'react'
import { Sparkles, WandSparkles } from 'lucide-react'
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
  conversationId?: string | null
}

export function Composer({
  onSend,
  onToggleTag,
  tags,
  activeTagIds,
  sending,
  humanMode,
  disabled = false,
  conversationId,
}: ComposerProps) {
  const [body, setBody] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aiNote, setAiNote] = useState<string | null>(null)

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

  async function aiAnswer(payload: Record<string, unknown>): Promise<string> {
    const response = await fetch('/api/ai/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const parsed = (await response.json()) as { data?: { answer?: string }; error?: { message?: string } }
    if (!response.ok || !parsed.data?.answer) {
      throw new Error(parsed.error?.message ?? 'La IA no pudo generar el texto')
    }
    return parsed.data.answer
  }

  function suggestReply() {
    if (!conversationId || working) return
    void run(async () => {
      const answer = await aiAnswer({ action: 'suggest-reply', conversationId })
      setBody(answer)
      setAiNote('Sugerencia IA insertada en el borrador. Revísala antes de enviar.')
    })
  }

  function improveDraft() {
    const text = body.trim()
    if (!text || working) return
    void run(async () => {
      const answer = await aiAnswer({ action: 'improve-text', text })
      setBody(answer)
      setAiNote('Texto mejorado con IA. Revísalo antes de enviar.')
    })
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
          {humanMode ? 'Respuesta manual · IA bajo demanda' : 'Respuesta desde la bandeja'}
        </span>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={suggestReply}
          disabled={working || !conversationId}
          className="gap-1"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {working ? 'La IA trabaja…' : 'Sugerir respuesta IA'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={improveDraft}
          disabled={working || !body.trim()}
          className="gap-1"
        >
          <WandSparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Mejorar texto
        </Button>
        {aiNote && <span className="text-[11px] text-ink-muted">{aiNote}</span>}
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
