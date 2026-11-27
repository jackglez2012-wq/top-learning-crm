'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Button, Input, Modal, Select, Textarea } from '@/components/ui'
import { TagBadge } from './tag-badge'
import { apiSend, errorMessage } from './client-api'
import { type ContactListItem, type Option, type TagDto } from './types'

interface ContactFormProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  companies: Option[]
  tags: TagDto[]
  contact?: ContactListItem | null
}

export function ContactForm({ open, onClose, onSaved, companies, tags, contact }: ContactFormProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [notes, setNotes] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName(contact?.name ?? '')
    setEmail(contact?.email ?? '')
    setPhone(contact?.phone ?? '')
    setCompanyId(contact?.companyId ?? '')
    setNotes(contact?.notes ?? '')
    setTagIds(contact?.tags.map(({ tag }) => tag.id) ?? [])
    setError('')
  }, [contact, open])

  function toggleTag(id: string) {
    setTagIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiSend(contact ? `/api/contacts/${contact.id}` : '/api/contacts', contact ? 'PATCH' : 'POST', {
        name,
        email: email || null,
        phone: phone || null,
        companyId: companyId || null,
        notes: notes || null,
        tagIds,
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
    <Modal open={open} onClose={onClose} title={contact ? 'Editar contacto' : 'Nuevo contacto'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="contact-name" className="mb-1 block text-sm font-medium text-ink-soft">
            Nombre
          </label>
          <Input id="contact-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del contacto" required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="contact-email" className="mb-1 block text-sm font-medium text-ink-soft">
              Correo electrónico
            </label>
            <Input id="contact-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@ejemplo.com" />
          </div>
          <div>
            <label htmlFor="contact-phone" className="mb-1 block text-sm font-medium text-ink-soft">
              Teléfono
            </label>
            <Input id="contact-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+52 55 1234 5678" />
          </div>
        </div>
        <div>
          <label htmlFor="contact-company" className="mb-1 block text-sm font-medium text-ink-soft">
            Empresa
          </label>
          <Select id="contact-company" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
            <option value="">Sin empresa</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </Select>
        </div>
        {tags.length > 0 ? (
          <div>
            <p className="mb-2 text-sm font-medium text-ink-soft">Etiquetas</p>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <label key={tag.id} className="cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={tagIds.includes(tag.id)}
                    onChange={() => toggleTag(tag.id)}
                  />
                  <span className={tagIds.includes(tag.id) ? 'rounded-full ring-2 ring-accent' : 'rounded-full'}>
                    <TagBadge tag={tag} />
                  </span>
                </label>
              ))}
            </div>
          </div>
        ) : null}
        <div>
          <label htmlFor="contact-notes" className="mb-1 block text-sm font-medium text-ink-soft">
            Notas
          </label>
          <Textarea id="contact-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Información adicional" />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Guardando…' : contact ? 'Guardar cambios' : 'Crear contacto'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
