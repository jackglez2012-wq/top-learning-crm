'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, Loader2, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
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
} from '@/components/ui'
import { adminFetch } from './api'

interface Tag {
  id: string
  name: string
  color: string
  _count: { conversations: number; contacts: number }
}

const PRESETS = ['#0866FF', '#0052CC', '#14233C', '#64748B', '#D92D40', '#F97316', '#10B981', '#8B5CF6']

export function TagsManager() {
  const [tags, setTags] = useState<Tag[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [editing, setEditing] = useState<Tag | null>(null)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState('#0866FF')

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setTags(await adminFetch<Tag[]>('/api/tags'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las etiquetas')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  function openCreate() {
    setEditing(null)
    setName('')
    setColor('#0866FF')
    setOpen(true)
  }

  function openEdit(tag: Tag) {
    setEditing(tag)
    setName(tag.name)
    setColor(tag.color)
    setOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (editing) {
        await adminFetch(`/api/tags/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name, color }),
        })
      } else {
        await adminFetch('/api/tags', {
          method: 'POST',
          body: JSON.stringify({ name, color }),
        })
      }
      setOpen(false)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la etiqueta')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(tag: Tag) {
    if (!window.confirm(`¿Eliminar la etiqueta "${tag.name}"? Se quitará de conversaciones y contactos.`)) return
    setBusy(true)
    setError(null)
    try {
      await adminFetch(`/api/tags/${tag.id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la etiqueta')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Etiquetas"
        description="Clasifica conversaciones y contactos con colores."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Nueva etiqueta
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
          <CardTitle>Catálogo de etiquetas</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando etiquetas…
            </div>
          ) : tags.length === 0 ? (
            <EmptyState
              icon={<Tags className="h-5 w-5" />}
              title="Todavía no hay etiquetas"
              description="Crea una para ordenar tus conversaciones y contactos."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs uppercase tracking-wide text-ink-muted">
                    <th className="py-2 pr-4 font-medium">Nombre</th>
                    <th className="py-2 pr-4 font-medium">Color</th>
                    <th className="py-2 pr-4 font-medium">Conversaciones</th>
                    <th className="py-2 pr-4 font-medium">Contactos</th>
                    <th className="py-2 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {tags.map((tag) => (
                    <tr key={tag.id} className="border-b border-neutral-100 last:border-0">
                      <td className="py-3 pr-4 font-medium text-ink">{tag.name}</td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="inline-block h-4 w-4 rounded border border-neutral-200"
                            style={{ backgroundColor: tag.color }}
                          />
                          <code className="text-xs text-ink-muted">{tag.color}</code>
                        </span>
                      </td>
                      <td className="py-3 pr-4"><Badge tone="blue">{tag._count.conversations}</Badge></td>
                      <td className="py-3 pr-4"><Badge>{tag._count.contacts}</Badge></td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => openEdit(tag)}>
                            <Pencil className="h-3.5 w-3.5" /> Editar
                          </Button>
                          <Button size="sm" variant="danger" disabled={busy} onClick={() => void handleDelete(tag)}>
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar etiqueta' : 'Nueva etiqueta'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Nombre
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Urgente"
              required
              className="mt-1"
            />
          </label>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Color</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-label={`Color ${preset}`}
                  onClick={() => setColor(preset)}
                  className={`h-7 w-7 rounded-lg border-2 transition-transform hover:scale-105 ${
                    color.toLowerCase() === preset.toLowerCase() ? 'border-ink' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: preset }}
                />
              ))}
              <Input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="h-8 w-12 cursor-pointer p-1"
                aria-label="Color personalizado"
              />
              <code className="text-xs text-ink-muted">{color}</code>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Guardar cambios' : 'Crear etiqueta'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
