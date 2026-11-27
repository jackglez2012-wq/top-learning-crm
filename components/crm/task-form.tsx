'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Button, Input, Modal, Select, Textarea } from '@/components/ui'
import { PRIORITIES, STATUS_LABELS, TASK_STATUSES } from '@/lib/constants'
import { apiSend, errorMessage } from './client-api'
import { fromDateTimeInput, toDateTimeInput } from './date-utils'
import { type Option, type TaskItem, type UserOption } from './types'

interface TaskFormProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  users: UserOption[]
  contacts: Option[]
  companies: Option[]
  deals: Option[]
  task?: TaskItem | null
}

export function TaskForm({ open, onClose, onSaved, users, contacts, companies, deals, task }: TaskFormProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState('TODO')
  const [priority, setPriority] = useState('NORMAL')
  const [dueAt, setDueAt] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [contactId, setContactId] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [dealId, setDealId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setTitle(task?.title ?? '')
    setDescription(task?.description ?? '')
    setStatus(task?.status ?? 'TODO')
    setPriority(task?.priority ?? 'NORMAL')
    setDueAt(toDateTimeInput(task?.dueAt))
    setAssigneeId(task?.assignee?.id ?? '')
    setContactId(task?.contact?.id ?? '')
    setCompanyId(task?.company?.id ?? '')
    setDealId(task?.deal?.id ?? '')
    setError('')
  }, [open, task])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiSend(task ? `/api/tasks/${task.id}` : '/api/tasks', task ? 'PATCH' : 'POST', {
        title,
        description: description || null,
        status,
        priority,
        dueAt: fromDateTimeInput(dueAt),
        assigneeId: assigneeId || null,
        contactId: contactId || null,
        companyId: companyId || null,
        dealId: dealId || null,
      })
      onSaved()
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={task ? 'Editar tarea' : 'Nueva tarea'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="task-title" className="mb-1 block text-sm font-medium text-ink-soft">
            Título
          </label>
          <Input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="¿Qué hay que hacer?" required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="task-status" className="mb-1 block text-sm font-medium text-ink-soft">
              Estado
            </label>
            <Select id="task-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {TASK_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value] ?? value}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="task-priority" className="mb-1 block text-sm font-medium text-ink-soft">
              Prioridad
            </label>
            <Select id="task-priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
              {PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value] ?? value}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <label htmlFor="task-due" className="mb-1 block text-sm font-medium text-ink-soft">
            Vencimiento
          </label>
          <Input id="task-due" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="task-assignee" className="mb-1 block text-sm font-medium text-ink-soft">
              Responsable
            </label>
            <Select id="task-assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Sin asignar</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="task-contact" className="mb-1 block text-sm font-medium text-ink-soft">
              Contacto
            </label>
            <Select id="task-contact" value={contactId} onChange={(e) => setContactId(e.target.value)}>
              <option value="">Ninguno</option>
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="task-company" className="mb-1 block text-sm font-medium text-ink-soft">
              Empresa
            </label>
            <Select id="task-company" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
              <option value="">Ninguna</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="task-deal" className="mb-1 block text-sm font-medium text-ink-soft">
              Negocio
            </label>
            <Select id="task-deal" value={dealId} onChange={(e) => setDealId(e.target.value)}>
              <option value="">Ninguno</option>
              {deals.map((deal) => (
                <option key={deal.id} value={deal.id}>
                  {deal.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <label htmlFor="task-description" className="mb-1 block text-sm font-medium text-ink-soft">
            Descripción
          </label>
          <Textarea id="task-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalles de la tarea" />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Guardando…' : task ? 'Guardar cambios' : 'Crear tarea'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
