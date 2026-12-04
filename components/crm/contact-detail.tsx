'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Tabs } from '@/components/ui'
import { STATUS_LABELS } from '@/lib/constants'
import { formatDate, formatMoney, initials } from '@/lib/utils'
import { apiSend, errorMessage } from './client-api'
import { ActivityTimeline } from './activity-timeline'
import { ConfirmDialog } from './confirm-dialog'
import { ContactForm } from './contact-form'
import { NoteForm } from './note-form'
import { TagBadge } from './tag-badge'
import { type ActivityItem, type ContactDetail, type Option, type TagDto } from './types'

type BadgeTone = 'neutral' | 'orange' | 'green' | 'red' | 'blue'
type Tab = 'resumen' | 'conversaciones' | 'actividad'

function toneFor(status: string): BadgeTone {
  if (status === 'WON' || status === 'DONE' || status === 'RESOLVED') return 'green'
  if (status === 'LOST' || status === 'CANCELLED') return 'red'
  if (status === 'OPEN' || status === 'IN_PROGRESS' || status === 'PENDING') return 'orange'
  return 'neutral'
}

interface ContactDetailProps {
  contact: ContactDetail
  companies: Option[]
  tags: TagDto[]
}

export function ContactDetailView({ contact, companies, tags }: ContactDetailProps) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('resumen')
  const [activities, setActivities] = useState<ActivityItem[]>(contact.activities)
  const [noteOpen, setNoteOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    try {
      await apiSend(`/api/contacts/${contact.id}`, 'DELETE')
      router.push('/contacts')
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
            {initials(contact.name)}
          </span>
          <div>
            <h1 className="text-2xl font-semibold text-ink">{contact.name}</h1>
            <p className="text-sm text-ink-muted">
              {[contact.email, contact.phone, contact.company?.name].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {contact.tags.map(({ tag }) => (
                <TagBadge key={tag.id} tag={tag} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/tasks?contactId=${encodeURIComponent(contact.id)}`}
            title={`Nueva tarea para ${contact.name}`}
            className="inline-flex h-8 max-w-[14rem] items-center justify-center truncate rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-ink hover:bg-neutral-50"
          >
            Nueva tarea · {contact.name}
          </Link>
          <Link
            href={`/deals?contactId=${encodeURIComponent(contact.id)}`}
            title={`Nuevo negocio con ${contact.name}`}
            className="inline-flex h-8 max-w-[14rem] items-center justify-center truncate rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-ink hover:bg-neutral-50"
          >
            Nuevo negocio · {contact.name}
          </Link>
          <Button variant="secondary" size="sm" onClick={() => setFormOpen(true)}>
            Editar
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleting(true)}>
            Eliminar
          </Button>
        </div>
      </div>

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p> : null}

      <Tabs
        items={[
          { id: 'resumen', label: 'Resumen' },
          { id: 'conversaciones', label: 'Conversaciones' },
          { id: 'actividad', label: 'Actividad' },
        ]}
        value={tab}
        onChange={(id) => setTab(id as Tab)}
      />

      {tab === 'resumen' ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Datos de contacto</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3 text-sm">
                <DataRow label="Correo" value={contact.email} />
                <DataRow label="Teléfono" value={contact.phone} />
                <DataRow label="Empresa" value={contact.company?.name ?? null} />
                <DataRow label="Última conexión" value={contact.lastSeenAt ? formatDate(contact.lastSeenAt, true) : null} />
                <DataRow label="Alta" value={formatDate(contact.createdAt)} />
              </dl>
              {contact.notes ? (
                <div className="mt-4 border-t border-neutral-100 pt-4">
                  <p className="mb-1 text-xs uppercase tracking-wide text-ink-muted">Notas</p>
                  <p className="whitespace-pre-wrap text-sm text-ink-soft">{contact.notes}</p>
                </div>
              ) : null}
              {contact.customAttributes && Object.keys(contact.customAttributes).length > 0 ? (
                <div className="mt-4 border-t border-neutral-100 pt-4">
                  <p className="mb-1 text-xs uppercase tracking-wide text-ink-muted">
                    Atributos personalizados
                  </p>
                  <dl className="space-y-1 text-sm">
                    {Object.entries(contact.customAttributes).map(([key, value]) => (
                      <div key={key} className="flex justify-between gap-4">
                        <dt className="text-ink-muted">{key}</dt>
                        <dd className="max-w-[60%] truncate text-right text-ink-soft" title={JSON.stringify(value)}>
                          {typeof value === 'object' ? JSON.stringify(value) : String(value ?? '—')}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Identificadores</CardTitle>
            </CardHeader>
            <CardContent>
              {contact.identifiers.length === 0 ? (
                <p className="text-sm text-ink-muted">Sin identificadores de canal.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {contact.identifiers.map((identifier) => (
                    <li key={identifier.id} className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-2 last:border-0">
                      <Badge tone="neutral">{identifier.channel}</Badge>
                      <span className="truncate text-ink-soft">{identifier.displayName ?? identifier.externalId}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-5">
                <Button variant="secondary" size="sm" onClick={() => setNoteOpen(true)}>
                  Añadir nota
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Negocios</CardTitle>
            </CardHeader>
            <CardContent>
              {contact.deals.length === 0 ? (
                <p className="text-sm text-ink-muted">Este contacto no tiene negocios asociados.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase text-ink-muted">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Negocio</th>
                        <th className="py-2 pr-4 font-medium">Etapa</th>
                        <th className="py-2 pr-4 font-medium">Importe</th>
                        <th className="py-2 font-medium">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {contact.deals.map((deal) => (
                        <tr key={deal.id}>
                          <td className="py-2 pr-4 font-medium text-ink">{deal.title}</td>
                          <td className="py-2 pr-4 text-ink-soft">{deal.stage.name}</td>
                          <td className="py-2 pr-4 text-ink-soft">{formatMoney(deal.amountCents, deal.currency)}</td>
                          <td className="py-2">
                            <Badge tone={toneFor(deal.status)}>{STATUS_LABELS[deal.status] ?? deal.status}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'conversaciones' ? (
        <Card>
          <CardHeader>
            <CardTitle>Últimas conversaciones</CardTitle>
          </CardHeader>
          <CardContent>
            {contact.conversations.length === 0 ? (
              <p className="text-sm text-ink-muted">Todavía no hay conversaciones con este contacto.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {contact.conversations.map((conversation) => (
                  <li key={conversation.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <Link
                        href={`/inbox?conversation=${encodeURIComponent(conversation.id)}`}
                        className="font-medium text-ink hover:text-accent"
                      >
                        {conversation.subject || 'Conversación sin asunto'}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {conversation.integration?.channel ?? 'Canal'} · {conversation.assignee?.name ?? 'Sin asignar'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone={toneFor(conversation.status)}>{STATUS_LABELS[conversation.status] ?? conversation.status}</Badge>
                      <span className="text-xs text-ink-muted">{formatDate(conversation.lastMessageAt, true)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'actividad' ? (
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
      ) : null}

      <ContactForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => router.refresh()}
        companies={companies}
        tags={tags}
        contact={contact}
      />
      <NoteForm
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        contactId={contact.id}
        onCreated={(activity) => setActivities((current) => [activity, ...current])}
      />
      <ConfirmDialog
        open={deleting}
        title="Eliminar contacto"
        description={`¿Seguro que quieres eliminar a ${contact.name}? Esta acción no se puede deshacer.`}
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
