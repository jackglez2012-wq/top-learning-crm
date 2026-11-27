'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select } from '@/components/ui'
import { ROLES } from '@/lib/constants'
import { formatDate } from '@/lib/utils'

interface Member {
  id: string
  name: string
  email: string
  isActive: boolean
  createdAt: string
  membershipId: string
  role: string
  membershipActive: boolean
}

export default function MembersPage() {
  const [members, setMembers] = useState<Member[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/users', { cache: 'no-store' })
      const payload = (await response.json()) as { data?: Member[]; error?: { message?: string } }
      if (!response.ok || !payload.data) throw new Error(payload.error?.message ?? 'No se pudo cargar la lista')
      setMembers(payload.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function update(membershipId: string, body: Record<string, unknown>) {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/memberships/${membershipId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = (await response.json()) as { error?: { message?: string } }
      if (!response.ok) throw new Error(payload.error?.message ?? 'No se pudo actualizar')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
    } finally {
      setBusy(false)
    }
  }

  async function remove(membershipId: string) {
    if (!window.confirm('¿Quitar este miembro del workspace?')) return
    setBusy(true)
    try {
      const response = await fetch(`/api/memberships/${membershipId}`, { method: 'DELETE' })
      const payload = (await response.json()) as { error?: { message?: string } }
      if (!response.ok) throw new Error(payload.error?.message ?? 'No se pudo quitar al miembro')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
    } finally {
      setBusy(false)
    }
  }

  async function invite(formData: FormData) {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: String(formData.get('name') ?? ''),
          email: String(formData.get('email') ?? ''),
          password: String(formData.get('password') ?? '') || undefined,
        }),
      })
      const payload = (await response.json()) as { error?: { message?: string } }
      if (!response.ok) throw new Error(payload.error?.message ?? 'No se pudo invitar al usuario')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/settings" className="text-sm text-ink-muted hover:text-accent">← Ajustes</Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">Miembros</h1>
        <p className="mt-1 text-sm text-ink-muted">Invita agentes, cambia roles y desactiva accesos.</p>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Card>
        <CardHeader><CardTitle>Invitar usuario</CardTitle></CardHeader>
        <CardContent>
          <form action={invite} className="grid gap-3 sm:grid-cols-4">
            <Input name="name" placeholder="Nombre" required />
            <Input name="email" type="email" placeholder="correo@ejemplo.com" required />
            <Input name="password" type="password" placeholder="Contraseña temporal (opcional)" minLength={8} />
            <Button type="submit" disabled={busy}>Invitar como agente</Button>
          </form>
          <p className="mt-2 text-xs text-ink-muted">Si no indicas contraseña se usa una temporal que el usuario debe cambiar.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Usuarios del workspace</CardTitle></CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <p className="text-sm text-ink-muted">Cargando miembros…</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 text-xs uppercase text-ink-muted">
                  <tr>
                    <th className="py-2 pr-3">Usuario</th>
                    <th className="py-2 pr-3">Rol</th>
                    <th className="py-2 pr-3">Estado</th>
                    <th className="py-2 pr-3">Alta</th>
                    <th className="py-2">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {members.map((member) => (
                    <tr key={member.membershipId}>
                      <td className="py-2 pr-3">
                        <p className="font-medium text-ink">{member.name}</p>
                        <p className="text-xs text-ink-muted">{member.email}</p>
                      </td>
                      <td className="py-2 pr-3">
                        <Select
                          value={member.role}
                          disabled={busy}
                          onChange={(event) => update(member.membershipId, { role: event.target.value })}
                        >
                          {ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                        </Select>
                      </td>
                      <td className="py-2 pr-3">
                        <Badge tone={member.membershipActive && member.isActive ? 'green' : 'neutral'}>
                          {member.membershipActive && member.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 text-ink-muted">{formatDate(member.createdAt)}</td>
                      <td className="py-2">
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="secondary" disabled={busy} onClick={() => update(member.membershipId, { isActive: !member.membershipActive })}>
                            {member.membershipActive ? 'Desactivar' : 'Activar'}
                          </Button>
                          <Button size="sm" variant="danger" disabled={busy} onClick={() => remove(member.membershipId)}>Quitar</Button>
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
    </div>
  )
}
