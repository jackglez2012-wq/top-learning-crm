'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ExternalLink, Loader2, PlugZap, Save } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Select, Textarea } from '@/components/ui'
import type { SetupFieldDef } from '@/lib/constants'
import type { SetupInfo } from '@/channels/types'
import type { IntegrationDto } from '@/services/integrations'
import { RegisterWebhookButton } from './register-webhook-button'
import { effectiveStatus, StatusBadge } from './status-badge'
import { WebhookCopy } from './webhook-copy'

export interface SetupFormProps {
  integration: IntegrationDto
  fields: SetupFieldDef[]
  setup: SetupInfo
}

const MASK = '••••••••'

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Ocurrió un error inesperado'
}

/** Formulario dinámico de credenciales + instrucciones paso a paso del canal. */
export function SetupForm({ integration, fields, setup }: SetupFormProps) {
  const router = useRouter()
  const [name, setName] = useState(integration.name)
  const [identifier, setIdentifier] = useState(integration.identifier)
  const [credentials, setCredentials] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      fields.map((field) => [
        field.key,
        integration.configuredCredentials.includes(field.key) ? MASK : '',
      ]),
    ),
  )
  const [configText, setConfigText] = useState(JSON.stringify(integration.config, null, 2))
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)

  async function save() {
    setBusy('save')
    setError('')
    setMessage('')
    let config: Record<string, unknown>
    try {
      const parsed: unknown = JSON.parse(configText)
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Debe ser un objeto JSON')
      }
      config = parsed as Record<string, unknown>
    } catch (cause) {
      setError(`Configuración avanzada inválida: ${errorMessage(cause)}`)
      setBusy(null)
      return
    }

    try {
      const response = await fetch(`/api/channels/${integration.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, identifier, credentials, config }),
      })
      const body = (await response.json()) as {
        data?: unknown
        error?: { message?: string }
      }
      if (!response.ok) throw new Error(body.error?.message ?? 'No se pudo guardar')
      setMessage('Cambios guardados correctamente.')
      router.refresh()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  async function test() {
    setBusy('test')
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/channels/${integration.id}/test`, { method: 'POST' })
      const body = (await response.json()) as {
        data?: { ok?: boolean; detail?: string }
        error?: { message?: string }
      }
      if (!response.ok) throw new Error(body.error?.message ?? 'No se pudo probar la conexión')
      const detail = body.data?.detail
      setMessage(
        body.data?.ok
          ? `Conexión correcta${detail ? `: ${detail}` : ''}.`
          : `Sin conexión${detail ? `: ${detail}` : ''}. Revisa las credenciales.`,
      )
      router.refresh()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <CardTitle>Credenciales y configuración</CardTitle>
          <StatusBadge status={effectiveStatus(integration)} />
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-ink-soft">Nombre visible</span>
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-ink-soft">Identificador</span>
              <Input
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="Phone ID, Page ID, bot, buzón…"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((field) => {
              const value = credentials[field.key] ?? ''
              return (
                <label key={field.key} className="space-y-1.5">
                  <span className="text-xs font-medium text-ink-soft">
                    {field.label}
                    {field.required && <span className="ml-1 text-accent">*</span>}
                  </span>
                  {field.type === 'select' ? (
                    <Select value={value} onChange={(event) => setCredentials({ ...credentials, [field.key]: event.target.value })}>
                      <option value="">Selecciona…</option>
                      {(field.key === 'provider' ? ['gmail', 'graph', 'resend', 'postmark', 'imap'] : []).map(
                        (option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ),
                      )}
                    </Select>
                  ) : (
                    <Input
                      type={field.type === 'password' ? 'password' : 'text'}
                      value={value}
                      autoComplete="off"
                      onChange={(event) =>
                        setCredentials({ ...credentials, [field.key]: event.target.value })
                      }
                      placeholder={
                        value === MASK ? 'Guardado: deja el punto para conservarlo' : field.help ?? ''
                      }
                    />
                  )}
                  {field.help && field.type === 'select' && (
                    <span className="block text-[11px] text-ink-muted">{field.help}</span>
                  )}
                </label>
              )
            })}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-soft">
              Configuración avanzada (JSON, opcional)
            </span>
            <Textarea
              rows={4}
              value={configText}
              onChange={(event) => setConfigText(event.target.value)}
              className="font-mono text-xs"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={busy !== null}>
              {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar
            </Button>
            <Button variant="secondary" onClick={test} disabled={busy !== null}>
              {busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
              Probar conexión
            </Button>
            {integration.channel === 'TELEGRAM' && (
              <RegisterWebhookButton
                integrationId={integration.id}
                credentialsReady={integration.configuredCredentials.includes('botToken')}
              />
            )}
            {integration.lastError && (
              <span className="text-xs text-cherry">Último error: {integration.lastError}</span>
            )}
          </div>

          {message && <p className="text-sm text-green-700">{message}</p>}
          {error && <p className="text-sm text-cherry">{error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Webhook</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-ink-soft">
            Copia esta URL en la configuración del proveedor. El token secreto la
            identifica dentro del workspace; no lo compartas.
          </p>
          <WebhookCopy url={setup.webhookUrl} />
          {setup.verificationToken && (
            <p className="text-xs text-ink-muted">
              Verify token: <code className="rounded bg-neutral-100 px-1 py-0.5">{setup.verificationToken}</code>
            </p>
          )}
          {setup.requiredScopes && setup.requiredScopes.length > 0 && (
            <div className="text-xs text-ink-muted">
              Permisos requeridos: {setup.requiredScopes.join(', ')}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pasos para conectar {setup.channel.toLowerCase()}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <ol className="space-y-3">
            {setup.instructions.map((instruction, index) => (
              <li key={`${instruction.step}-${index}`} className="flex gap-3 text-sm text-ink-soft">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-medium text-ink">
                  {index + 1}
                </span>
                <span>
                  <span className="font-medium text-ink">{instruction.step}. </span>
                  {instruction.detail}
                </span>
              </li>
            ))}
          </ol>
          <Link
            href={setup.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
          >
            Ver documentación oficial <ExternalLink className="h-4 w-4" />
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
