'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Button, Input, Modal, Textarea } from '@/components/ui'
import { apiSend, errorMessage } from './client-api'
import { type CompanyListItem } from './types'

interface CompanyFormProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  company?: CompanyListItem | null
}

export function CompanyForm({ open, onClose, onSaved, company }: CompanyFormProps) {
  const [name, setName] = useState('')
  const [domain, setDomain] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName(company?.name ?? '')
    setDomain(company?.domain ?? '')
    setEmail(company?.email ?? '')
    setPhone(company?.phone ?? '')
    setAddress(company?.address ?? '')
    setNotes(company?.notes ?? '')
    setError('')
  }, [company, open])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiSend(company ? `/api/companies/${company.id}` : '/api/companies', company ? 'PATCH' : 'POST', {
        name,
        domain: domain || null,
        email: email || null,
        phone: phone || null,
        address: address || null,
        notes: notes || null,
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
    <Modal open={open} onClose={onClose} title={company ? 'Editar empresa' : 'Nueva empresa'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="company-name" className="mb-1 block text-sm font-medium text-ink-soft">
            Nombre
          </label>
          <Input id="company-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la empresa" required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="company-domain" className="mb-1 block text-sm font-medium text-ink-soft">
              Dominio
            </label>
            <Input id="company-domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="ejemplo.com" />
          </div>
          <div>
            <label htmlFor="company-phone" className="mb-1 block text-sm font-medium text-ink-soft">
              Teléfono
            </label>
            <Input id="company-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+52 55 1234 5678" />
          </div>
        </div>
        <div>
          <label htmlFor="company-email" className="mb-1 block text-sm font-medium text-ink-soft">
            Correo electrónico
          </label>
          <Input id="company-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="contacto@ejemplo.com" />
        </div>
        <div>
          <label htmlFor="company-address" className="mb-1 block text-sm font-medium text-ink-soft">
            Dirección
          </label>
          <Input id="company-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Ciudad, país" />
        </div>
        <div>
          <label htmlFor="company-notes" className="mb-1 block text-sm font-medium text-ink-soft">
            Notas
          </label>
          <Textarea id="company-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Información adicional" />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Guardando…' : company ? 'Guardar cambios' : 'Crear empresa'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
