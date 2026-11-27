'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, Loader2 } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import type { ChannelDef } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import type { IntegrationDto } from '@/services/integrations'
import { StatusBadge } from './status-badge'
import { WebhookCopy } from './webhook-copy'

export interface ChannelCardProps {
  channel: ChannelDef
  integration: IntegrationDto | null
}

/** Tarjeta de canal en /integrations: color propio, estado y acceso a configuración. */
export function ChannelCard({ channel, integration }: ChannelCardProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function configure() {
    if (integration) {
      router.push(`/integrations/${integration.id}`)
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // El identificador real se edita en el formulario de configuración.
        body: JSON.stringify({
          channel: channel.id,
          name: channel.label,
          identifier: `${channel.id.toLowerCase()}-pending`,
        }),
      })
      const body = (await response.json()) as {
        data?: { id?: string }
        error?: { message?: string }
      }
      if (!response.ok || !body.data?.id) {
        throw new Error(body.error?.message ?? 'No se pudo crear la integración')
      }
      router.push(`/integrations/${body.data.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la integración')
      setBusy(false)
    }
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-1 h-3 w-3 shrink-0 rounded-sm"
            style={{ backgroundColor: channel.accent }}
          />
          <div className="min-w-0">
            <CardTitle className="truncate">{channel.label}</CardTitle>
            <p className="text-xs text-ink-muted">{channel.tagline}</p>
          </div>
        </div>
        <StatusBadge status={integration?.status ?? 'DISCONNECTED'} />
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        <p className="text-sm leading-relaxed text-ink-soft">{channel.description}</p>

        {integration && (
          <div className="space-y-1 text-xs text-ink-muted">
            <p>
              <span className="font-medium text-ink-soft">Cuenta:</span> {integration.identifier}
            </p>
            <p>
              <span className="font-medium text-ink-soft">Última sincronización:</span>{' '}
              {formatDate(integration.lastSyncedAt, true)}
            </p>
            {integration.lastError && (
              <p className="text-red-600">{integration.lastError}</p>
            )}
          </div>
        )}

        <div className="mt-auto space-y-3">
          {integration && <WebhookCopy url={integration.webhookUrl} />}
          {error && <p className="text-xs text-red-600">{error}</p>}
          <Button variant="secondary" size="sm" onClick={configure} disabled={busy} className="w-full">
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUpRight className="h-4 w-4" />
            )}
            {integration ? 'Configurar' : 'Configurar canal'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
