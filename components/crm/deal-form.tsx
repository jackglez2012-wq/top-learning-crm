'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Button, Input, Modal, Select, Textarea } from '@/components/ui'
import { DEAL_STATUSES } from '@/lib/constants'
import { apiSend, errorMessage } from './client-api'
import { fromDateInput, toDateInput } from './date-utils'
import { type DealCard, type Option, type StageDto, type UserOption } from './types'

interface DealFormProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  stages: StageDto[]
  contacts: Option[]
  companies: Option[]
  users: UserOption[]
  deal?: DealCard | null
}

export function DealForm({ open, onClose, onSaved, stages, contacts, companies, users, deal }: DealFormProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [stageId, setStageId] = useState('')
  const [contactId, setContactId] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [ownerId, setOwnerId] = useState('')
  const [status, setStatus] = useState<string>('OPEN')
  const [amount, setAmount] = useState('')
  const [expectedClose, setExpectedClose] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setTitle(deal?.title ?? '')
    setDescription(deal?.description ?? '')
    setStageId(deal?.stageId ?? stages[0]?.id ?? '')
    setContactId(deal?.contact?.id ?? '')
    setCompanyId(deal?.company?.id ?? '')
    setOwnerId(deal?.owner?.id ?? '')
    setStatus(deal?.status ?? 'OPEN')
    setAmount(deal?.amountCents != null ? (deal.amountCents / 100).toFixed(2) : '')
    setExpectedClose(toDateInput(deal?.expectedCloseAt))
    setError('')
  }, [deal, open, stages])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const amountCents = amount.trim() === '' ? null : Math.round(Number(amount) * 100)
    try {
      await apiSend(deal ? `/api/deals/${deal.id}` : '/api/deals', deal ? 'PATCH' : 'POST', {
        title,
        description: description || null,
        stageId: stageId || null,
        contactId: contactId || null,
        companyId: companyId || null,
        ownerId: ownerId || null,
        status,
        amountCents,
        currency: deal?.currency ?? 'MXN',
        expectedCloseAt: fromDateInput(expectedClose),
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
    <Modal open={open} onClose={onClose} title={deal ? 'Editar negocio' : 'Nuevo negocio'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="deal-title" className="mb-1 block text-sm font-medium text-ink-soft">
            Título
          </label>
          <Input id="deal-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nombre del negocio" required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="deal-stage" className="mb-1 block text-sm font-medium text-ink-soft">
              Etapa
            </label>
            <Select id="deal-stage" value={stageId} onChange={(e) => setStageId(e.target.value)} required>
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="deal-status" className="mb-1 block text-sm font-medium text-ink-soft">
              Estado
            </label>
            <Select id="deal-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {DEAL_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value === 'OPEN' ? 'Abierto' : value === 'WON' ? 'Ganado' : 'Perdido'}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="deal-amount" className="mb-1 block text-sm font-medium text-ink-soft">
              Importe (MXN)
            </label>
            <Input id="deal-amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          </div>
          <div>
            <label htmlFor="deal-close" className="mb-1 block text-sm font-medium text-ink-soft">
              Cierre previsto
            </label>
            <Input id="deal-close" type="date" value={expectedClose} onChange={(e) => setExpectedClose(e.target.value)} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="deal-contact" className="mb-1 block text-sm font-medium text-ink-soft">
              Contacto
            </label>
            <Select id="deal-contact" value={contactId} onChange={(e) => setContactId(e.target.value)}>
              <option value="">Ninguno</option>
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="deal-company" className="mb-1 block text-sm font-medium text-ink-soft">
              Empresa
            </label>
            <Select id="deal-company" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
              <option value="">Ninguna</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="deal-owner" className="mb-1 block text-sm font-medium text-ink-soft">
              Responsable
            </label>
            <Select id="deal-owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">Ninguno</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <label htmlFor="deal-description" className="mb-1 block text-sm font-medium text-ink-soft">
            Descripción
          </label>
          <Textarea id="deal-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalles del negocio" />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Guardando…' : deal ? 'Guardar cambios' : 'Crear negocio'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
