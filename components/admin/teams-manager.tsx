'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, Loader2, Plus, Trash2, Users } from 'lucide-react'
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
} from '@/components/ui'
import { formatDate } from '@/lib/utils'
import { adminFetch } from './api'

interface UserOption {
  id: string
  name: string
  email: string
}

interface TeamMember {
  id: string
  userId: string
  role: string
  user: UserOption
}

interface Team {
  id: string
  name: string
  description: string | null
  createdAt: string
  members: TeamMember[]
  _count: { conversations: number; integrations: number }
}

export function TeamsManager() {
  const [teams, setTeams] = useState<Team[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')

  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null)
  const [members, setMembers] = useState<TeamMember[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [memberUserId, setMemberUserId] = useState('')
  const [memberRole, setMemberRole] = useState<'LEAD' | 'MEMBER'>('MEMBER')

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const [teamRows, userRows] = await Promise.all([
        adminFetch<Team[]>('/api/teams'),
        adminFetch<UserOption[]>('/api/users'),
      ])
      setTeams(teamRows)
      setUsers(userRows)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los equipos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function loadMembers(teamId: string) {
    setMembersLoading(true)
    try {
      setMembers(await adminFetch<TeamMember[]>(`/api/teams/${teamId}/members`))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los miembros')
    } finally {
      setMembersLoading(false)
    }
  }

  function openMembers(team: Team) {
    setSelectedTeam(team)
    setMemberUserId('')
    setMemberRole('MEMBER')
    void loadMembers(team.id)
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await adminFetch<Team>('/api/teams', {
        method: 'POST',
        body: JSON.stringify({ name, description: description || null }),
      })
      setCreateOpen(false)
      setName('')
      setDescription('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el equipo')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(team: Team) {
    if (!window.confirm(`¿Eliminar el equipo "${team.name}"? Esta acción no se puede deshacer.`)) return
    setBusy(true)
    setError(null)
    try {
      await adminFetch(`/api/teams/${team.id}`, { method: 'DELETE' })
      if (selectedTeam?.id === team.id) setSelectedTeam(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el equipo')
    } finally {
      setBusy(false)
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedTeam || !memberUserId) return
    setBusy(true)
    setError(null)
    try {
      setMembers(
        await adminFetch<TeamMember[]>(`/api/teams/${selectedTeam.id}/members`, {
          method: 'POST',
          body: JSON.stringify({ userId: memberUserId, role: memberRole }),
        }),
      )
      setMemberUserId('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo añadir el miembro')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemoveMember(member: TeamMember) {
    if (!selectedTeam) return
    if (!window.confirm(`¿Quitar a ${member.user.name} del equipo?`)) return
    setBusy(true)
    setError(null)
    try {
      await adminFetch(`/api/teams/${selectedTeam.id}/members?userId=${encodeURIComponent(member.userId)}`, {
        method: 'DELETE',
      })
      setMembers((current) => current.filter((item) => item.userId !== member.userId))
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo quitar el miembro')
    } finally {
      setBusy(false)
    }
  }

  const availableUsers = users.filter(
    (user) => !members.some((member) => member.userId === user.id),
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Equipos"
        description="Organiza a tu equipo por canales y conversaciones."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Nuevo equipo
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
          <CardTitle>Equipos del workspace</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando equipos…
            </div>
          ) : teams.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="Todavía no hay equipos"
              description="Crea el primero para asignar miembros y conversaciones."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs uppercase tracking-wide text-ink-muted">
                    <th className="py-2 pr-4 font-medium">Nombre</th>
                    <th className="py-2 pr-4 font-medium">Descripción</th>
                    <th className="py-2 pr-4 font-medium">Miembros</th>
                    <th className="py-2 pr-4 font-medium">Conversaciones</th>
                    <th className="py-2 pr-4 font-medium">Creado</th>
                    <th className="py-2 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {teams.map((team) => (
                    <tr key={team.id} className="border-b border-neutral-100 last:border-0">
                      <td className="py-3 pr-4 font-medium text-ink">{team.name}</td>
                      <td className="py-3 pr-4 text-ink-muted">{team.description || '—'}</td>
                      <td className="py-3 pr-4">
                        <Badge tone="blue">{team.members.length}</Badge>
                      </td>
                      <td className="py-3 pr-4 text-ink-soft">{team._count.conversations}</td>
                      <td className="py-3 pr-4 text-ink-muted">{formatDate(team.createdAt)}</td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => openMembers(team)}>
                            <Users className="h-3.5 w-3.5" /> Miembros
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busy}
                            onClick={() => void handleDelete(team)}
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Nuevo equipo">
        <form onSubmit={handleCreate} className="space-y-4">
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Nombre
            <Input
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Soporte"
              required
              className="mt-1"
            />
          </label>
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Descripción
            <Input
              name="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Equipo de atención al cliente"
              className="mt-1"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Crear equipo
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={selectedTeam !== null}
        onClose={() => setSelectedTeam(null)}
        title={`Miembros · ${selectedTeam?.name ?? ''}`}
      >
        <div className="space-y-5">
          <form onSubmit={handleAddMember} className="space-y-3">
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Usuario
              <Select
                value={memberUserId}
                onChange={(event) => setMemberUserId(event.target.value)}
                required
                className="mt-1"
              >
                <option value="">Selecciona un usuario</option>
                {availableUsers.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} · {user.email}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Rol
              <Select
                value={memberRole}
                onChange={(event) => setMemberRole(event.target.value as 'LEAD' | 'MEMBER')}
                className="mt-1"
              >
                <option value="MEMBER">Miembro</option>
                <option value="LEAD">Líder</option>
              </Select>
            </label>
            <Button type="submit" disabled={busy || !memberUserId}>
              Añadir miembro
            </Button>
          </form>

          {membersLoading ? (
            <div className="flex items-center gap-2 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando miembros…
            </div>
          ) : members.length === 0 ? (
            <EmptyState title="Sin miembros" description="Añade usuarios para trabajar en este equipo." />
          ) : (
            <ul className="divide-y divide-neutral-100">
              {members.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{member.user.name}</p>
                    <p className="truncate text-xs text-ink-muted">{member.user.email}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={member.role === 'LEAD' ? 'blue' : 'neutral'}>
                      {member.role === 'LEAD' ? 'Líder' : 'Miembro'}
                    </Badge>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() => void handleRemoveMember(member)}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Quitar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </div>
  )
}
