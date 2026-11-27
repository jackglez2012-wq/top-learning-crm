'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Button, EmptyState, Input, PageHeader, Select } from '@/components/ui'
import { formatDate, initials } from '@/lib/utils'
import { apiGet, apiSend, errorMessage } from './client-api'
import { ConfirmDialog } from './confirm-dialog'
import { ContactForm } from './contact-form'
import { TagBadge } from './tag-badge'
import { type ContactListItem, type Option, type TagDto } from './types'

interface ContactsTableProps {
  initialContacts: ContactListItem[]
  companies: Option[]
  tags: TagDto[]
}

export function ContactsTable({ initialContacts, companies, tags }: ContactsTableProps) {
  const [contacts, setContacts] = useState(initialContacts)
  const [search, setSearch] = useState('')
  const [tagId, setTagId] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ContactListItem | null>(null)
  const [deleting, setDeleting] = useState<ContactListItem | null>(null)
  const [error, setError] = useState('')

  async function reload() {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (tagId) params.set('tagId', tagId)
    const suffix = Array.from(params.keys()).length ? `?${params.toString()}` : ''
    setContacts(await apiGet<ContactListItem[]>(`/api/contacts${suffix}`))
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      reload().catch((caught) => setError(errorMessage(caught)))
    }, 200)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, tagId])

  async function handleDelete() {
    if (!deleting) return
    try {
      await apiSend(`/api/contacts/${deleting.id}`, 'DELETE')
      await reload()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contactos"
        description="Personas con las que interactúa tu equipo."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            Nuevo contacto
          </Button>
        }
      />

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="flex flex-wrap gap-3">
        <div className="w-full max-w-sm">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre, correo o teléfono…"
            aria-label="Buscar contactos"
          />
        </div>
        <div className="w-full max-w-xs">
          <Select value={tagId} onChange={(event) => setTagId(event.target.value)} aria-label="Filtrar por etiqueta">
            <option value="">Todas las etiquetas</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {contacts.length === 0 ? (
        <div className="rounded-lg border border-neutral-200 bg-white">
          <EmptyState title="No hay contactos" description="Crea tu primer contacto o ajusta los filtros de búsqueda." />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Correo</th>
                <th className="px-4 py-3 font-medium">Teléfono</th>
                <th className="px-4 py-3 font-medium">Empresa</th>
                <th className="px-4 py-3 font-medium">Etiquetas</th>
                <th className="px-4 py-3 font-medium">Alta</th>
                <th className="px-4 py-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {contacts.map((contact) => (
                <tr key={contact.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3">
                    <Link href={`/contacts/${contact.id}`} className="flex items-center gap-3 font-medium text-ink hover:text-accent">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-xs font-semibold text-ink-soft">
                        {initials(contact.name)}
                      </span>
                      {contact.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{contact.email ?? '—'}</td>
                  <td className="px-4 py-3 text-ink-soft">{contact.phone ?? '—'}</td>
                  <td className="px-4 py-3 text-ink-soft">{contact.company?.name ?? '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {contact.tags.length ? contact.tags.map(({ tag }) => <TagBadge key={tag.id} tag={tag} />) : '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-ink-muted">{formatDate(contact.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditing(contact)
                          setFormOpen(true)
                        }}
                      >
                        Editar
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeleting(contact)}>
                        Eliminar
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {formOpen ? (
        <ContactForm
          open={formOpen}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            reload().catch((caught) => setError(errorMessage(caught)))
          }}
          companies={companies}
          tags={tags}
          contact={editing}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar contacto"
        description={`¿Seguro que quieres eliminar a ${deleting?.name ?? 'este contacto'}? Sus conversaciones y negocios se conservarán.`}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
