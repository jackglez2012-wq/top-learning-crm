'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Button, Input, Modal, Select, Textarea } from '@/components/ui'
import { TagBadge } from './tag-badge'
import { apiGet, apiSend, errorMessage } from './client-api'
import { type ContactListItem, type Option, type TagDto } from './types'

interface ContactFormProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  companies: Option[]
  tags: TagDto[]
  contact?: ContactListItem | null
}

interface DuplicateWarning {
  field: string
  names: string[]
}

function attributesToText(value: Record<string, unknown> | null | undefined): string {
  if (!value || Object.keys(value).length === 0) return '{}'
  return JSON.stringify(value, null, 2)
}

export function ContactForm({ open, onClose, onSaved, companies, tags, contact }: ContactFormProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [notes, setNotes] = useState('')
  const [customAttributesText, setCustomAttributesText] = useState('{}')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [duplicates, setDuplicates] = useState<DuplicateWarning[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName(contact?.name ?? '')
    setEmail(contact?.email ?? '')
    setPhone(contact?.phone ?? '')
    setCompanyId(contact?.companyId ?? '')
    setNotes(contact?.notes ?? '')
    setCustomAttributesText(attributesToText(contact?.customAttributes as Record<string, unknown> | null | undefined))
    setTagIds(contact?.tags.map(({ tag }) => tag.id) ?? [])
    setDuplicates([])
    setError('')
  }, [contact, open])

  // Aviso de posibles duplicados usando GET /api/contacts?duplicate=...
  useEffect(() => {
    if (!open) return
    const checks: Array<{ field: 'email' | 'phone'; label: string; value: string }> = []
    if (email.trim()) checks.push({ field: 'email', label: 'correo', value: email.trim() })
    if (phone.trim()) checks.push({ field: 'phone', label: 'teléfono', value: phone.trim() })
    if (checks.length === 0) {
      setDuplicates([])
      return
    }

    let cancelled = false
    const timer = setTimeout(() => {
      void (async () => {
        const results = await Promise.allSettled(
          checks.map(({ field, value }) => {
            const params = new URLSearchParams({ duplicate: field, value })
            if (contact?.id) params.set('excludeId', contact.id)
            return apiGet<ContactListItem[]>(`/api/contacts?${params.toString()}`)
          }),
        )
        if (cancelled) return
        const warnings: DuplicateWarning[] = []
        results.forEach((result, index) => {
          if (result.status !== 'fulfilled') return
          const names = result.value
            .filter((item) => item.possibleDuplicate)
            .map((item) => item.name)
          if (names.length > 0) {
            warnings.push({ field: checks[index].label, names })
          }
        })
        setDuplicates(warnings)
      })()
    }, 300)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, email, phone, contact?.id])

  function toggleTag(id: string) {
    setTagIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')

    let customAttributes: Record<string, unknown> = {}
    const rawAttributes = customAttributesText.trim()
    if (rawAttributes) {
      try {
        const parsed: unknown = JSON.parse(rawAttributes)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Debe ser un objeto JSON')
        }
        customAttributes = parsed as Record<string, unknown>
      } catch {
        setError('Atributos personalizados: escribe un objeto JSON válido (por ejemplo {"origen":"web"}).')
        setBusy(false)
        return
      }
    }

    try {
      await apiSend(contact ? `/api/contacts/${contact.id}` : '/api/contacts', contact ? 'PATCH' : 'POST', {
        name,
        email: email || null,
        phone: phone || null,
        companyId: companyId || null,
        notes: notes || null,
        customAttributes,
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

        {duplicates.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800" role="status">
            Posible duplicado por {duplicates.map((item) => item.field).join(' y ')}:{' '}
            {duplicates.map((item) => item.names.slice(0, 3).join(', ')).join(' · ')}
          </div>
        )}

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

        <div>
          <label htmlFor="contact-attributes" className="mb-1 block text-sm font-medium text-ink-soft">
            Atributos personalizados (JSON)
          </label>
          <Textarea
            id="contact-attributes"
            rows={4}
            value={customAttributesText}
            onChange={(e) => setCustomAttributesText(e.target.value)}
            className="font-mono text-xs"
            placeholder='{"origen":"web","plan":"pro"}'
          />
          <p className="mt-1 text-[11px] text-ink-muted">Debe ser un objeto JSON válido. Se guarda en la ficha del contacto.</p>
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
