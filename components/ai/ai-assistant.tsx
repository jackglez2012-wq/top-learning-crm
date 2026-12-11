'use client'

import { useState, type FormEvent } from 'react'
import { Bot, Send, Sparkles } from 'lucide-react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Textarea } from '@/components/ui'
import { cn } from '@/lib/utils'

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

interface AssistantResponse {
  answer: string
  provider: string
  model: string
  enabled: boolean
}

const QUICK_PROMPTS = [
  '¿Cuántas conversaciones abiertas hay hoy?',
  'Resume qué debería atender primero',
  '¿Cómo registro el webhook de Telegram?',
  'Dame ideas para responder más rápido a un cliente nuevo',
]

export function AiAssistant() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Hola, soy el asistente IA de Top Learning CRM. Puedo ayudarte con la bandeja, contactos, pipeline, integraciones y el centro de ayuda. Pregúntame lo que necesites.',
    },
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [meta, setMeta] = useState<{ provider: string; model: string } | null>(null)

  async function send(text: string) {
    const message = text.trim()
    if (!message || busy) return
    setBusy(true)
    setError(null)
    const history = messages.slice(-6)
    setMessages((prev) => [...prev, { role: 'user', content: message }])
    setInput('')
    try {
      const response = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'chat', message, history }),
      })
      const payload = (await response.json()) as { data?: AssistantResponse; error?: { message?: string } }
      if (!response.ok || !payload.data) throw new Error(payload.error?.message ?? 'No se pudo obtener respuesta de la IA')
      setMeta({ provider: payload.data.provider, model: payload.data.model })
      setMessages((prev) => [...prev, { role: 'assistant', content: payload.data!.answer }])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'No pude responder ahora mismo. Inténtalo de nuevo en unos segundos.' },
      ])
    } finally {
      setBusy(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void send(input)
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
          Chatbot IA del CRM
        </CardTitle>
        {meta && (
          <Badge tone="blue" className="text-[10px]">
            {meta.provider} · {meta.model}
          </Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-lg bg-neutral-50 p-3">
          {messages.map((item, index) => (
            <div key={index} className={cn('flex', item.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-6',
                  item.role === 'user'
                    ? 'rounded-br-sm bg-accent text-white'
                    : 'rounded-bl-sm bg-white text-ink-soft shadow-sm',
                )}
              >
                {item.role === 'assistant' && (
                  <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-accent">
                    <Bot className="h-3 w-3" aria-hidden="true" /> Asistente IA
                  </span>
                )}
                {item.content}
              </div>
            </div>
          ))}
          {busy && <p className="text-xs text-ink-muted">La IA está escribiendo…</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={busy}
              onClick={() => void send(prompt)}
              className="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs text-ink-soft transition hover:border-accent hover:text-accent disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            rows={2}
            placeholder="Pregunta al asistente IA… Ej.: ¿qué conversaciones tengo abiertas?"
            className="min-h-[44px] flex-1 resize-none"
            disabled={busy}
          />
          <Button type="submit" disabled={busy || !input.trim()} className="gap-1">
            <Send className="h-4 w-4" aria-hidden="true" />
            {busy ? '…' : 'Enviar'}
          </Button>
        </form>

        {error && <p className="text-xs text-red-600">{error}</p>}
        <p className="text-[11px] text-ink-muted">
          Funciona con modelos gratuitos de OpenRouter. La IA sugiere y responde dentro del CRM; nunca envía mensajes sola a tus clientes.
        </p>
      </CardContent>
    </Card>
  )
}
