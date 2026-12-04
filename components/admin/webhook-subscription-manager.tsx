'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, Check, Copy, Loader2, Pencil, Plus, Send, Trash2, Webhook } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Modal,
} from '@/components/ui'
import { WEBHOOK_EVENTS } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import { adminFetch } from './api'

interface WebhookSubscription {
  id: string
  name: string
  url: string
  events: string[]
  enabled: boolean
  status: string
  failureCount: number
  lastDeliveryAt: string | null
  createdAt: string
}

interface CreatedSubscription extends WebhookSubscription {
  secret: string
}

/** Componente reutilizable: el agente de integraciones puede montarlo dentro de /integrations. */
export function WebhookSubscriptionManager() {
  const [subscriptions, setSubscriptions] = useState<WebhookSubscription[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [createdSecret, setCreatedSecret] = useState<{ name: string; secret: string } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<WebhookSubscription | null>(null)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<string[]>([...WEBHOOK_EVENTS])
  const [enabled, setEnabled] = useState(true)
  const [secret, setSecret] = useState('')

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setSubscriptions(await adminFetch<WebhookSubscription[]>('/api/webhook-subscriptions'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las suscripciones')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  function resetForm() {
    setName('')
    setUrl('')
    setEvents([...WEBHOOK_EVENTS])
    setEnabled(true)
    setSecret('')
  }

  function openCreate() {
    setEditing(null)
    setNotice(null)
    resetForm()
    setOpen(true)
  }

  function openEdit(item: WebhookSubscription) {
    setEditing(item)
    setNotice(null)
    setName(item.name)
    setUrl(item.url)
    setEvents(item.events)
    setEnabled(item.enabled)
    setSecret('')
    setOpen(true)
  }

  function toggleEvent(eventName: string) {
    setEvents((current) =>
      current.includes(eventName)
        ? current.filter((item) => item !== eventName)
        : [...current, eventName],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    const payload = { name, url, events, enabled, ...(secret ? { secret } : {}) }
    try {
      if (editing) {
        await adminFetch(`/api/webhook-subscriptions/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        setNotice('Suscripción actualizada. El secreto solo se muestra al crear la suscripción.')
      } else {
        const created = await adminFetch<CreatedSubscription>('/api/webhook-subscriptions', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        setCreatedSecret({ name: created.name, secret: created.secret })
        setCopied(false)
      }
      setOpen(false)
      resetForm()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la suscripción')
    } finally {
      setSaving(false)
    }
  }

  async function handleTest(item: WebhookSubscription) {
    setBusyId(item.id)
    setError(null)
    setNotice(null)
    try {
      await adminFetch(`/api/webhook-subscriptions/${item.id}/test`, { method: 'POST' })
      setNotice(`Evento de prueba encolado para "${item.name}".`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la prueba')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(item: WebhookSubscription) {
    if (!window.confirm(`¿Eliminar la suscripción "${item.name}"? Se borrarán sus entregas.`)) return
    setBusyId(item.id)
    setError(null)
    try {
      await adminFetch(`/api/webhook-subscriptions/${item.id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la suscripción')
    } finally {
      setBusyId(null)
    }
  }

  async function copySecret() {
    if (!createdSecret) return
    try {
      await navigator.clipboard.writeText(createdSecret.secret)
      setCopied(true)
    } catch {
      setError('No se pudo copiar; selecciona el texto manualmente.')
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-accent-border bg-accent-soft px-3 py-2 text-sm text-accent">
          {notice}
        </div>
      )}

      {createdSecret && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-green-800">
                Secreto de «{createdSecret.name}» — cópialo ahora
              </p>
              <p className="mt-1 text-xs text-green-700">
                No volverá a mostrarse. Guárdalo en la variable de tu flujo de n8n.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void copySecret()}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </Button>
          </div>
          <code className="mt-3 block break-all rounded border border-green-200 bg-white px-3 py-2 text-xs text-ink">
            {createdSecret.secret}
          </code>
          <button
            type="button"
            onClick={() => setCreatedSecret(null)}
            className="mt-2 text-xs text-green-800 underline hover:no-underline"
          >
            Ya lo copié, ocultar
          </button>
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Nueva suscripción
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Suscripciones salientes</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando suscripciones…
            </div>
          ) : subscriptions.length === 0 ? (
            <EmptyState
              icon={<Webhook className="h-5 w-5" />}
              title="Sin suscripciones"
              description="Añade una URL de n8n para recibir los eventos del CRM."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs uppercase tracking-wide text-ink-muted">
                    <th className="py-2 pr-4 font-medium">Nombre</th>
                    <th className="py-2 pr-4 font-medium">URL</th>
                    <th className="py-2 pr-4 font-medium">Eventos</th>
                    <th className="py-2 pr-4 font-medium">Estado</th>
                    <th className="py-2 pr-4 font-medium">Última entrega</th>
                    <th className="py-2 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptions.map((item) => (
                    <tr key={item.id} className="border-b border-neutral-100 last:border-0">
                      <td className="py-3 pr-4 font-medium text-ink">{item.name}</td>
                      <td className="max-w-[200px] truncate py-3 pr-4 text-ink-soft" title={item.url}>{item.url}</td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {item.events.length ? (
                            item.events.map((eventName) => <Badge key={eventName} tone="blue">{eventName}</Badge>)
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={item.enabled ? 'green' : 'neutral'}>
                          {item.enabled ? 'Activa' : 'Inactiva'}
                        </Badge>
                        {item.failureCount > 0 && (
                          <span className="mt-1 block text-xs text-red-700">{item.failureCount} fallos</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-ink-muted">{formatDate(item.lastDeliveryAt, true)}</td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyId === item.id}
                            onClick={() => void handleTest(item)}
                          >
                            <Send className="h-3.5 w-3.5" /> Probar
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => openEdit(item)}>
                            <Pencil className="h-3.5 w-3.5" /> Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busyId === item.id}
                            onClick={() => void handleDelete(item)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar suscripción' : 'Nueva suscripción'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Nombre
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="n8n produccion" required className="mt-1" />
          </label>
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            URL del webhook
            <Input
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://n8n.example.com/webhook/..."
              required
              className="mt-1"
            />
          </label>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Eventos</p>
            <div className="mt-2 space-y-1">
              {WEBHOOK_EVENTS.map((eventName) => (
                <label key={eventName} className="flex items-center gap-2 text-sm text-ink-soft">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-accent"
                    checked={events.includes(eventName)}
                    onChange={() => toggleEvent(eventName)}
                  />
                  {eventName}
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            <input
              type="checkbox"
              className="h-4 w-4 accent-accent"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            Suscripción activa
          </label>
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Secreto {editing ? '(dejar vacío para conservarlo)' : '(opcional, se genera automáticamente)'}
            <Input
              type="password"
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              placeholder="Mínimo 8 caracteres"
              className="mt-1"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving || !name.trim() || !url.trim() || events.length === 0}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Guardar cambios' : 'Crear suscripción'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
