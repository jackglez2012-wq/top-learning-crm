'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, Loader2, Pencil, Plus, Trash2, Workflow } from 'lucide-react'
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
  PageHeader,
  Select,
  Textarea,
} from '@/components/ui'
import { AUTOMATION_ACTIONS, CHANNELS, STATUS_LABELS, WEBHOOK_EVENTS } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import { adminFetch } from './api'

interface AutomationConditions {
  channels?: string[]
  keywords?: string[]
  mode?: string
}

interface AutomationConfig {
  text?: string
  tagId?: string
  eventType?: string
}

type AutomationAction = (typeof AUTOMATION_ACTIONS)[number]

interface AutomationRule {
  id: string
  name: string
  enabled: boolean
  trigger: string
  conditions: AutomationConditions
  action: AutomationAction
  config: AutomationConfig
  createdAt: string
}

interface TagOption {
  id: string
  name: string
}

const ACTION_LABELS: Record<AutomationAction, string> = {
  NOTIFY_WEBHOOK: 'Notificar webhook',
  FIXED_REPLY: 'Respuesta fija',
  TAG_CONVERSATION: 'Etiquetar conversación',
}

export function AutomationsManager() {
  const [rules, setRules] = useState<AutomationRule[]>([])
  const [tags, setTags] = useState<TagOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<AutomationRule | null>(null)
  const [name, setName] = useState('')
  const [channels, setChannels] = useState<string[]>([])
  const [keywords, setKeywords] = useState('')
  const [mode, setMode] = useState('')
  const [action, setAction] = useState<AutomationAction>('NOTIFY_WEBHOOK')
  const [text, setText] = useState('')
  const [tagId, setTagId] = useState('')
  const [eventType, setEventType] = useState<string>('message.created')

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const [ruleRows, tagRows] = await Promise.all([
        adminFetch<AutomationRule[]>('/api/automations'),
        adminFetch<TagOption[]>('/api/tags'),
      ])
      setRules(ruleRows)
      setTags(tagRows)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las automatizaciones')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  function resetForm() {
    setName('')
    setChannels([])
    setKeywords('')
    setMode('')
    setAction('NOTIFY_WEBHOOK')
    setText('')
    setTagId('')
    setEventType('message.created')
  }

  function openCreate() {
    setEditing(null)
    resetForm()
    setOpen(true)
  }

  function openEdit(rule: AutomationRule) {
    setEditing(rule)
    setName(rule.name)
    setChannels(rule.conditions.channels ?? [])
    setKeywords((rule.conditions.keywords ?? []).join(', '))
    setMode(rule.conditions.mode ?? '')
    setAction(rule.action)
    setText(rule.config.text ?? '')
    setTagId(rule.config.tagId ?? '')
    setEventType(rule.config.eventType ?? 'message.created')
    setOpen(true)
  }

  function toggleChannel(channel: string) {
    setChannels((current) =>
      current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    const payload = {
      name,
      trigger: 'MESSAGE_CREATED',
      conditions: {
        ...(channels.length ? { channels } : {}),
        ...(keywords.trim() ? { keywords: keywords.split(',').map((item) => item.trim()).filter(Boolean) } : {}),
        ...(mode ? { mode } : {}),
      },
      action,
      config:
        action === 'FIXED_REPLY'
          ? { text }
          : action === 'TAG_CONVERSATION'
            ? { tagId }
            : { eventType },
    }
    try {
      if (editing) {
        await adminFetch(`/api/automations/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      } else {
        await adminFetch('/api/automations', { method: 'POST', body: JSON.stringify(payload) })
      }
      setOpen(false)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la regla')
    } finally {
      setSaving(false)
    }
  }

  async function handleToggle(rule: AutomationRule) {
    setBusyId(rule.id)
    setError(null)
    try {
      await adminFetch(`/api/automations/${rule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !rule.enabled }),
      })
      setRules((current) =>
        current.map((item) => (item.id === rule.id ? { ...item, enabled: !item.enabled } : item)),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la regla')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(rule: AutomationRule) {
    if (!window.confirm(`¿Eliminar la regla "${rule.name}"?`)) return
    setBusyId(rule.id)
    setError(null)
    try {
      await adminFetch(`/api/automations/${rule.id}`, { method: 'DELETE' })
      setRules((current) => current.filter((item) => item.id !== rule.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la regla')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automatizaciones"
        description="Reglas que reaccionan a los mensajes entrantes."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Nueva regla
          </Button>
        }
      />

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Reglas activas</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando reglas…
            </div>
          ) : rules.length === 0 ? (
            <EmptyState
              icon={<Workflow className="h-5 w-5" />}
              title="Sin automatizaciones"
              description="Crea una regla para responder o notificar automáticamente."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs uppercase tracking-wide text-ink-muted">
                    <th className="py-2 pr-4 font-medium">Nombre</th>
                    <th className="py-2 pr-4 font-medium">Condiciones</th>
                    <th className="py-2 pr-4 font-medium">Acción</th>
                    <th className="py-2 pr-4 font-medium">Estado</th>
                    <th className="py-2 pr-4 font-medium">Creada</th>
                    <th className="py-2 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => (
                    <tr key={rule.id} className="border-b border-neutral-100 last:border-0">
                      <td className="py-3 pr-4 font-medium text-ink">{rule.name}</td>
                      <td className="py-3 pr-4 text-ink-muted">
                        <span className="block max-w-[260px] truncate">
                          {rule.conditions.channels?.length
                            ? `Canales: ${rule.conditions.channels.join(', ')}`
                            : 'Todos los canales'}
                        </span>
                        {rule.conditions.keywords?.length ? (
                          <span className="block max-w-[260px] truncate text-xs">
                            Palabras: {rule.conditions.keywords.join(', ')}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 pr-4"><Badge tone="blue">{ACTION_LABELS[rule.action] ?? rule.action}</Badge></td>
                      <td className="py-3 pr-4">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-soft">
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            disabled={busyId === rule.id}
                            onChange={() => void handleToggle(rule)}
                            className="h-4 w-4 accent-accent"
                          />
                          {rule.enabled ? 'Activa' : 'Inactiva'}
                        </label>
                      </td>
                      <td className="py-3 pr-4 text-ink-muted">{formatDate(rule.createdAt)}</td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => openEdit(rule)}>
                            <Pencil className="h-3.5 w-3.5" /> Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busyId === rule.id}
                            onClick={() => void handleDelete(rule)}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Eliminar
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar regla' : 'Nueva regla'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Nombre
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Responder cotizaciones" required className="mt-1" />
          </label>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Disparador</p>
            <Select value="MESSAGE_CREATED" disabled className="mt-1">
              <option value="MESSAGE_CREATED">Mensaje creado</option>
            </Select>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Canales (vacío = todos)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {CHANNELS.map((channel) => (
                <label
                  key={channel.id}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs ${
                    channels.includes(channel.id)
                      ? 'border-accent-border bg-accent-soft text-accent'
                      : 'border-neutral-200 text-ink-soft hover:border-accent'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={channels.includes(channel.id)}
                    onChange={() => toggleChannel(channel.id)}
                  />
                  {channel.label}
                </label>
              ))}
            </div>
          </div>

          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Palabras clave (separadas por coma)
            <Input
              value={keywords}
              onChange={(event) => setKeywords(event.target.value)}
              placeholder="cotización, precio"
              className="mt-1"
            />
          </label>

          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Modo de conversación (opcional)
            <Select value={mode} onChange={(event) => setMode(event.target.value)} className="mt-1">
              <option value="">Cualquiera</option>
              <option value="AUTOMATIC">{STATUS_LABELS.AUTOMATIC}</option>
              <option value="HUMAN">{STATUS_LABELS.HUMAN}</option>
            </Select>
          </label>

          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Acción
            <Select
              value={action}
              onChange={(event) => setAction(event.target.value as AutomationAction)}
              className="mt-1"
            >
              {AUTOMATION_ACTIONS.map((item) => (
                <option key={item} value={item}>{ACTION_LABELS[item]}</option>
              ))}
            </Select>
          </label>

          {action === 'FIXED_REPLY' && (
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Texto de la respuesta (solo en modo automático)
              <Textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Hola, hemos recibido tu mensaje…"
                rows={3}
                required
                className="mt-1"
              />
            </label>
          )}

          {action === 'TAG_CONVERSATION' && (
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Etiqueta
              <Select value={tagId} onChange={(event) => setTagId(event.target.value)} required className="mt-1">
                <option value="">Selecciona una etiqueta</option>
                {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
              </Select>
            </label>
          )}

          {action === 'NOTIFY_WEBHOOK' && (
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Evento
              <Select value={eventType} onChange={(event) => setEventType(event.target.value)} className="mt-1">
                {WEBHOOK_EVENTS.map((item) => <option key={item} value={item}>{item}</option>)}
              </Select>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving || !name.trim()}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Guardar cambios' : 'Crear regla'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
