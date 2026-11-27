'use client'

import { useEffect, useState } from 'react'
import { Badge, Button, EmptyState, PageHeader, Select } from '@/components/ui'
import { STATUS_LABELS, TASK_STATUSES } from '@/lib/constants'
import { formatDate, formatTime } from '@/lib/utils'
import { apiGet, apiSend, errorMessage } from './client-api'
import { ConfirmDialog } from './confirm-dialog'
import { TaskForm } from './task-form'
import { type Option, type TaskItem, type UserOption } from './types'

type GroupId = 'overdue' | 'today' | 'upcoming' | 'none'

const GROUPS: { id: GroupId; label: string }[] = [
  { id: 'overdue', label: 'Vencidas' },
  { id: 'today', label: 'Hoy' },
  { id: 'upcoming', label: 'Próximas' },
  { id: 'none', label: 'Sin fecha' },
]

function groupOf(task: TaskItem): GroupId {
  if (!task.dueAt) return 'none'
  const due = new Date(task.dueAt).getTime()
  const now = Date.now()
  if (due < now && task.status !== 'DONE') return 'overdue'
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const tomorrowStart = new Date(todayStart)
  tomorrowStart.setDate(tomorrowStart.getDate() + 1)
  if (due < todayStart.getTime()) return 'none'
  if (due < tomorrowStart.getTime()) return 'today'
  return 'upcoming'
}

interface TaskListProps {
  initialTasks: TaskItem[]
  users: UserOption[]
  contacts: Option[]
  companies: Option[]
  deals: Option[]
}

export function TaskList({ initialTasks, users, contacts, companies, deals }: TaskListProps) {
  const [tasks, setTasks] = useState(initialTasks)
  const [status, setStatus] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [overdue, setOverdue] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TaskItem | null>(null)
  const [deleting, setDeleting] = useState<TaskItem | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (assigneeId) params.set('assigneeId', assigneeId)
    if (overdue) params.set('overdue', 'true')
    const suffix = Array.from(params.keys()).length ? `?${params.toString()}` : ''
    apiGet<TaskItem[]>(`/api/tasks${suffix}`)
      .then(setTasks)
      .catch((caught) => setError(errorMessage(caught)))
  }, [status, assigneeId, overdue])

  async function reload() {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (assigneeId) params.set('assigneeId', assigneeId)
    if (overdue) params.set('overdue', 'true')
    const suffix = Array.from(params.keys()).length ? `?${params.toString()}` : ''
    setTasks(await apiGet<TaskItem[]>(`/api/tasks${suffix}`))
  }

  async function toggleDone(task: TaskItem) {
    const next = task.status === 'DONE' ? 'TODO' : 'DONE'
    try {
      const updated = await apiSend<TaskItem>(`/api/tasks/${task.id}`, 'PATCH', { status: next })
      setTasks((current) =>
        overdue && updated.status === 'DONE'
          ? current.filter((item) => item.id !== updated.id)
          : current.map((item) => (item.id === updated.id ? updated : item)),
      )
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  async function handleDelete() {
    if (!deleting) return
    try {
      await apiSend(`/api/tasks/${deleting.id}`, 'DELETE')
      setTasks((current) => current.filter((item) => item.id !== deleting.id))
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tareas"
        description="Seguimiento de pendientes, vencimientos y responsables."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            Nueva tarea
          </Button>
        }
      />

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full max-w-xs">
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filtrar por estado">
            <option value="">Todos los estados</option>
            {TASK_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value] ?? value}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-full max-w-xs">
          <Select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} aria-label="Filtrar por responsable">
            <option value="">Todos los responsables</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" checked={overdue} onChange={(event) => setOverdue(event.target.checked)} />
          Solo vencidas
        </label>
      </div>

      {tasks.length === 0 ? (
        <div className="rounded-lg border border-neutral-200 bg-white">
          <EmptyState title="No hay tareas" description="Crea una tarea o cambia los filtros para ver más resultados." />
        </div>
      ) : (
        <div className="space-y-5">
          {GROUPS.map((group) => {
            const items = tasks.filter((task) => groupOf(task) === group.id)
            return (
              <section key={group.id}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-ink-soft">
                  {group.label}
                  <Badge tone={group.id === 'overdue' ? 'red' : 'neutral'}>{items.length}</Badge>
                </h2>
                <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
                  {items.length === 0 ? (
                    <p className="px-4 py-4 text-sm text-ink-muted">Nada por aquí.</p>
                  ) : (
                    <ul className="divide-y divide-neutral-100">
                      {items.map((task) => (
                        <li key={task.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-accent"
                            checked={task.status === 'DONE'}
                            onChange={() => {
                              toggleDone(task).catch((caught) => setError(errorMessage(caught)))
                            }}
                            aria-label={`Completar ${task.title}`}
                          />
                          <div className="min-w-[180px] flex-1">
                            <p className={`text-sm font-medium ${task.status === 'DONE' ? 'text-ink-muted line-through' : 'text-ink'}`}>
                              {task.title}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {[task.contact?.name, task.company?.name, task.deal?.title, task.assignee?.name]
                                .filter(Boolean)
                                .join(' · ') || 'Sin relación'}
                            </p>
                          </div>
                          {task.dueAt ? (
                            <span className="text-xs text-ink-muted">
                              {formatDate(task.dueAt, true)} {formatTime(task.dueAt)}
                            </span>
                          ) : null}
                          <Badge tone={task.status === 'DONE' ? 'green' : task.status === 'CANCELLED' ? 'red' : task.status === 'IN_PROGRESS' ? 'orange' : 'neutral'}>
                            {STATUS_LABELS[task.status] ?? task.status}
                          </Badge>
                          <Badge tone={task.priority === 'URGENT' ? 'red' : task.priority === 'HIGH' ? 'orange' : 'neutral'}>
                            {STATUS_LABELS[task.priority] ?? task.priority}
                          </Badge>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditing(task)
                                setFormOpen(true)
                              }}
                            >
                              Editar
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setDeleting(task)}>
                              Eliminar
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <TaskForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          reload().catch((caught) => setError(errorMessage(caught)))
        }}
        users={users}
        contacts={contacts}
        companies={companies}
        deals={deals}
        task={editing}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar tarea"
        description={`¿Seguro que quieres eliminar ${deleting?.title ?? 'esta tarea'}?`}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
