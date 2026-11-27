'use client'

import { useState } from 'react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { formatDate } from '@/lib/utils'

export interface SuggestionCardProps {
  id: string
  kind: string
  content: string
  status: string
  model?: string | null
  createdAt: string
  onChanged?: (status: 'ACCEPTED' | 'DISCARDED') => void
}

export function SuggestionCard({ id, kind, content, status, model, createdAt, onChanged }: SuggestionCardProps) {
  const [currentStatus, setCurrentStatus] = useState(status)
  const [error, setError] = useState('')

  async function update(nextStatus: 'ACCEPTED' | 'DISCARDED') {
    try {
      const response = await fetch(`/api/ai/suggestions/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      const payload = (await response.json()) as { error?: { message?: string } }
      if (!response.ok) throw new Error(payload.error?.message ?? 'No se pudo actualizar')
      setCurrentStatus(nextStatus)
      onChanged?.(nextStatus)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{kind}</CardTitle>
        <Badge tone={currentStatus === 'ACCEPTED' ? 'green' : currentStatus === 'DISCARDED' ? 'neutral' : 'orange'}>
          {currentStatus}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="whitespace-pre-wrap text-sm text-ink-soft">{content}</p>
        <p className="text-xs text-ink-muted">
          {model ?? 'modo local'} · {formatDate(createdAt, true)}
        </p>
        {currentStatus === 'PENDING' && (
          <div className="flex gap-2">
            <Button size="sm" onClick={() => update('ACCEPTED')}>Aceptar</Button>
            <Button size="sm" variant="secondary" onClick={() => update('DISCARDED')}>Descartar</Button>
          </div>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </CardContent>
    </Card>
  )
}
