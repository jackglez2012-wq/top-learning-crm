'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { STATUS_LABELS } from '@/lib/constants'
import { formatDate, formatMoney, initials } from '@/lib/utils'
import { apiSend, errorMessage } from './client-api'
import { ActivityTimeline } from './activity-timeline'
import { CompanyForm } from './company-form'
import { ConfirmDialog } from './confirm-dialog'
import { NoteForm } from './note-form'
import { TagBadge } from './tag-badge'
import { type ActivityItem, type CompanyDetail } from './types'

export function CompanyDetailView({ company }: { company: CompanyDetail }) {
  const router = useRouter()
  const [activities, setActivities] = useState<ActivityItem[]>(company.activities)
  const [noteOpen, setNoteOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    try {
      await apiSend(`/api/companies/${company.id}`, 'DELETE')
      router.push('/companies')
      router.refresh()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-neutral-200 text-lg font-semibold text-ink-soft">
            {initials(company.name)}
          </span>
          <div>
            <h1 className="text-2xl font-semibold text-ink">{company.name}</h1>
            <p className="text-sm text-ink-muted">
              {[company.domain, company.email, company.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setFormOpen(true)}>
            Editar
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleting(true)}>
            Eliminar
          </Button>
        </div>
      </div>

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Datos de la empresa</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              <DataRow label="Dominio" value={company.domain} />
              <DataRow label="Correo" value={company.email} />
              <DataRow label="Teléfono" value={company.phone} />
              <DataRow label="Dirección" value={company.address} />
              <DataRow label="Alta" value={formatDate(company.createdAt)} />
            </dl>
            {company.notes ? (
              <div className="mt-4 border-t border-neutral-100 pt-4">
                <p className="mb-1 text-xs uppercase tracking-wide text-ink-muted">Notas</p>
                <p className="whitespace-pre-wrap text-sm text-ink-soft">{company.notes}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Actividad</CardTitle>
              <Button variant="secondary" size="sm" onClick={() => setNoteOpen(true)}>
                Añadir nota
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <ActivityTimeline activities={activities} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contactos ({company.contacts.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {company.contacts.length === 0 ? (
              <p className="text-sm text-ink-muted">No hay contactos asociados a esta empresa.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {company.contacts.map((contact) => (
                  <li key={contact.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <Link href={`/contacts/${contact.id}`} className="font-medium text-ink hover:text-accent">
                      {contact.name}
                    </Link>
                    <div className="flex flex-wrap items-center gap-1">
                      {contact.tags.map(({ tag }) => (
                        <TagBadge key={tag.id} tag={tag} />
                      ))}
                      <span className="ml-2 text-xs text-ink-muted">{contact.email ?? ''}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Negocios ({company.deals.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {company.deals.length === 0 ? (
              <p className="text-sm text-ink-muted">No hay negocios asociados a esta empresa.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {company.deals.map((deal) => (
                  <li key={deal.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium text-ink">{deal.title}</p>
                      <p className="text-xs text-ink-muted">{deal.stage.name}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-ink-soft">{formatMoney(deal.amountCents, deal.currency)}</span>
                      <Badge tone={deal.status === 'WON' ? 'green' : deal.status === 'LOST' ? 'red' : 'orange'}>
                        {STATUS_LABELS[deal.status] ?? deal.status}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <CompanyForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => router.refresh()}
        company={company}
      />
      <NoteForm
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        companyId={company.id}
        onCreated={(activity) => setActivities((current) => [activity, ...current])}
      />
      <ConfirmDialog
        open={deleting}
        title="Eliminar empresa"
        description={`¿Seguro que quieres eliminar ${company.name}? Esta acción no se puede deshacer.`}
        onClose={() => setDeleting(false)}
        onConfirm={handleDelete}
      />
    </div>
  )
}

function DataRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-right text-ink-soft">{value || '—'}</dd>
    </div>
  )
}
