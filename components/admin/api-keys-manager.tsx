'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, Check, Copy, KeyRound, Loader2, Plus, Trash2 } from 'lucide-react'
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
import { API_KEY_SCOPES } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import { adminFetch } from './api'

interface ApiKey {
  id: string
  name: string
  prefix: string
  scopes: string[]
  lastUsedAt: string | null
  revokedAt: string | null
  createdAt: string
}

interface CreatedApiKey {
  id: string
  name: string
  prefix: string
  scopes: string[]
  token: string
}

export function ApiKeysManager() {
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<string[]>(['read', 'write'])
  const [createdToken, setCreatedToken] = useState<CreatedApiKey | null>(null)
  const [copied, setCopied] = useState(false)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setKeys(await adminFetch<ApiKey[]>('/api/api-keys'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las claves')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  function toggleScope(scope: string) {
    setScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope],
    )
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const created = await adminFetch<CreatedApiKey>('/api/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name, scopes }),
      })
      setCreatedToken(created)
      setCopied(false)
      setOpen(false)
      setName('')
      setScopes(['read', 'write'])
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la clave')
    } finally {
      setSaving(false)
    }
  }

  async function handleRevoke(item: ApiKey) {
    if (!window.confirm(`¿Revocar la clave "${item.name}"? Dejará de funcionar de inmediato.`)) return
    setBusyId(item.id)
    setError(null)
    try {
      await adminFetch(`/api/api-keys/${item.id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revocar la clave')
    } finally {
      setBusyId(null)
    }
  }

  async function copyToken() {
    if (!createdToken) return
    try {
      await navigator.clipboard.writeText(createdToken.token)
      setCopied(true)
    } catch {
      setError('No se pudo copiar; selecciona el token manualmente.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Claves API"
        description="Credenciales para integraciones y flujos de n8n."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Nueva clave
          </Button>
        }
      />

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {createdToken && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-green-800">
                Clave «{createdToken.name}» creada — cópiala ahora
              </p>
              <p className="mt-1 text-xs text-green-700">
                El token completo se muestra una sola vez. Guárdalo en un lugar seguro:
                en la base de datos solo queda su hash.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void copyToken()}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar token'}
            </Button>
          </div>
          <code className="mt-3 block break-all rounded border border-green-200 bg-white px-3 py-2 text-xs text-ink">
            {createdToken.token}
          </code>
          <button
            type="button"
            onClick={() => setCreatedToken(null)}
            className="mt-2 text-xs text-green-800 underline hover:no-underline"
          >
            Ya la copié, ocultar
          </button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Claves del workspace</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando claves…
            </div>
          ) : keys.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="h-5 w-5" />}
              title="Todavía no hay claves"
              description="Crea una para conectar tus flujos automatizados."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs uppercase tracking-wide text-ink-muted">
                    <th className="py-2 pr-4 font-medium">Nombre</th>
                    <th className="py-2 pr-4 font-medium">Prefijo</th>
                    <th className="py-2 pr-4 font-medium">Permisos</th>
                    <th className="py-2 pr-4 font-medium">Último uso</th>
                    <th className="py-2 pr-4 font-medium">Estado</th>
                    <th className="py-2 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((item) => (
                    <tr key={item.id} className="border-b border-neutral-100 last:border-0">
                      <td className="py-3 pr-4 font-medium text-ink">{item.name}</td>
                      <td className="py-3 pr-4">
                        <code className="rounded bg-neutral-100 px-2 py-1 text-xs text-ink-soft">
                          {item.prefix}•••
                        </code>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {item.scopes.length
                            ? item.scopes.map((scope) => <Badge key={scope}>{scope}</Badge>)
                            : <span className="text-ink-muted">—</span>}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-ink-muted">{formatDate(item.lastUsedAt, true)}</td>
                      <td className="py-3 pr-4">
                        <Badge tone={item.revokedAt ? 'red' : 'green'}>
                          {item.revokedAt ? `Revocada ${formatDate(item.revokedAt)}` : 'Activa'}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busyId === item.id || Boolean(item.revokedAt)}
                          onClick={() => void handleRevoke(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Revocar
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Nueva clave API">
        <form onSubmit={handleCreate} className="space-y-4">
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Nombre
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="n8n producción"
              required
              className="mt-1"
            />
          </label>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Permisos</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {API_KEY_SCOPES.map((scope) => (
                <label
                  key={scope}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs ${
                    scopes.includes(scope)
                      ? 'border-accent-border bg-accent-soft text-accent'
                      : 'border-neutral-200 text-ink-soft hover:border-accent'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={scopes.includes(scope)}
                    onChange={() => toggleScope(scope)}
                  />
                  {scope}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving || !name.trim() || scopes.length === 0}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Crear clave
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
