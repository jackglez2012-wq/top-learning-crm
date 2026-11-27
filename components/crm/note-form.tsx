'use client'

import { useState, type FormEvent } from 'react'
import { Button, Input, Modal, Textarea } from '@/components/ui'
import { apiSend, errorMessage } from './client-api'
import { type ActivityItem } from './types'

interface NoteFormProps {
  open: boolean
  onClose: () => void
  onCreated: (activity: ActivityItem) => void
  contactId?: string
  companyId?: string
  dealId?: string
}

export function NoteForm({ open, onClose, onCreated, contactId, companyId, dealId }: NoteFormProps) {
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const activity = await apiSend<ActivityItem>('/api/activities', 'POST', {
        type: 'NOTE',
        subject: subject || null,
        body,
        contactId: contactId ?? null,
        companyId: companyId ?? null,
        dealId: dealId ?? null,
      })
      onCreated(activity)
      setSubject('')
      setBody('')
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Añadir nota">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-soft" htmlFor="note-subject">
            Asunto (opcional)
          </label>
          <Input id="note-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Resumen de la nota" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-soft" htmlFor="note-body">
            Nota
          </label>
          <Textarea
            id="note-body"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Escribe lo que ocurrió…"
            required
          />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !body.trim()}>
            {busy ? 'Guardando…' : 'Guardar nota'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
