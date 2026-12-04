'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  Smartphone,
  type LucideIcon,
} from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import type { ChannelDef } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import type { IntegrationDto } from '@/services/integrations'
import { RegisterWebhookButton } from './register-webhook-button'
import { effectiveStatus, StatusBadge, type IntegrationDisplayStatus } from './status-badge'
import { WebhookCopy } from './webhook-copy'

export interface ChannelCardProps {
  channel: ChannelDef
  integration: IntegrationDto | null
  /** Canales aún no verificados se muestran como "Disponible próximamente". */
  comingSoon?: boolean
}

const ICONS: Record<string, LucideIcon> = {
  TELEGRAM: Send,
  WHATSAPP: MessageCircle,
  INSTAGRAM: MessageCircle,
  MESSENGER: MessageSquare,
  EMAIL: Mail,
  SMS: Smartphone,
  LINE: MessageCircle,
  VOICE: Phone,
}

/** Tarjeta de canal en /integrations: estado verificado, error y webhook real. */
export function ChannelCard({ channel, integration, comingSoon = false }: ChannelCardProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const Icon = ICONS[channel.id] ?? MessageSquare

  const verified = effectiveStatus(integration) === 'CONNECTED'
  const status: IntegrationDisplayStatus =
    comingSoon && !verified ? 'COMING_SOON' : effectiveStatus(integration)
  const disabled = status === 'COMING_SOON'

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
          <span className="rounded-lg bg-accent-soft p-2 text-accent">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <CardTitle className="truncate">{channel.label}</CardTitle>
            <p className="text-xs text-ink-muted">{channel.tagline}</p>
          </div>
        </div>
        <StatusBadge status={status} />
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        <p className="text-sm leading-relaxed text-ink-soft">{channel.description}</p>

        {integration && !disabled && (
          <div className="space-y-1 text-xs text-ink-muted">
            <p>
              <span className="font-medium text-ink-soft">Cuenta:</span> {integration.identifier}
            </p>
            <p>
              <span className="font-medium text-ink-soft">Última sincronización:</span>{' '}
              {formatDate(integration.lastSyncedAt, true)}
            </p>
            {integration.lastError && (
              <p className="text-cherry">Último error: {integration.lastError}</p>
            )}
          </div>
        )}

        <div className="mt-auto space-y-3">
          {integration && !disabled && <WebhookCopy url={integration.webhookUrl} />}
          {channel.id === 'TELEGRAM' && integration && (
            <RegisterWebhookButton
              integrationId={integration.id}
              credentialsReady={integration.configuredCredentials.includes('botToken')}
              className="w-full"
            />
          )}
          {error && <p className="text-xs text-cherry">{error}</p>}
          <Button
            variant="secondary"
            size="sm"
            onClick={configure}
            disabled={busy || disabled}
            className="w-full"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUpRight className="h-4 w-4" />
            )}
            {disabled ? 'Disponible próximamente' : integration ? 'Configurar' : 'Configurar canal'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
