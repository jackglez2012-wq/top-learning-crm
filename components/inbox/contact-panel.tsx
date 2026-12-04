'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Badge, Button, Card, CardContent, CardHeader, EmptyState } from '@/components/ui'
import { ContactForm } from '@/components/crm/contact-form'
import { CHANNEL_MAP, STATUS_LABELS } from '@/lib/constants'
import { cn, formatDate, initials } from '@/lib/utils'
import { apiFetch, errorMessage } from './api'
import { MODE_LABELS, relativeTime } from './format'
import type {
  ConversationListResult,
  ConversationView,
  InboxContactDetail,
  TagOption,
} from './types'

interface ContactPanelProps {
  conversation: ConversationView | null
  tags: TagOption[]
  onToggleTag: (tagId: string) => Promise<void>
  onContactUpdated?: () => void
}

interface HistoryItem {
  id: string
  subject: string | null
  status: string
  mode: string
  lastMessageAt: string
  channel: string
  assignee: string | null
}

function channelLabel(channel: string | null | undefined): string {
  if (!channel) return 'Canal desconocido'
  return CHANNEL_MAP[channel]?.label ?? channel
}

function PanelSkeleton() {
  return (
    <div className="space-y-4 p-4" aria-hidden="true">
      <div className="mx-auto h-12 w-12 animate-pulse rounded-full bg-neutral-100" />
      <div className="h-3 w-1/2 animate-pulse rounded bg-neutral-100" />
      <div className="space-y-2">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="h-2.5 w-full animate-pulse rounded bg-neutral-100" />
        ))}
      </div>
    </div>
  )
}

export function ContactPanel({
  conversation,
  tags,
  onToggleTag,
  onContactUpdated,
}: ContactPanelProps) {
  const contactId = conversation?.contact.id ?? null
  const [detail, setDetail] = useState<InboxContactDetail | null>(null)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!contactId) {
      setDetail(null)
      setHistory([])
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setHistoryError(null)

    void (async () => {
      const [detailResult, historyResult, companiesResult] = await Promise.allSettled([
        apiFetch<InboxContactDetail>(`/api/contacts/${contactId}`, { signal: controller.signal }),
        apiFetch<ConversationListResult>(
          `/api/conversations?contactId=${encodeURIComponent(contactId)}&limit=20`,
          { signal: controller.signal },
        ),
        apiFetch<Array<{ id: string; name: string }>>('/api/companies', {
          signal: controller.signal,
        }),
      ])
      if (controller.signal.aborted) return

      let loadedDetail: InboxContactDetail | null = null
      if (detailResult.status === 'fulfilled') {
        loadedDetail = detailResult.value
        setDetail(loadedDetail)
      } else {
        setError(errorMessage(detailResult.reason))
      }

      if (historyResult.status === 'fulfilled') {
        setHistory(
          historyResult.value.items.map((item) => ({
            id: item.id,
            subject: item.subject,
            status: item.status,
            mode: item.mode,
            lastMessageAt: item.lastMessageAt,
            channel: item.integration.channel,
            assignee: item.assignee?.name ?? null,
          })),
        )
      } else if (loadedDetail) {
        setHistoryError(errorMessage(historyResult.reason))
        setHistory(
          loadedDetail.conversations.map((item) => ({
            id: item.id,
            subject: item.subject,
            status: item.status,
            mode: item.mode,
            lastMessageAt: item.lastMessageAt,
            channel: item.integration?.channel ?? '',
            assignee: item.assignee?.name ?? null,
          })),
        )
      }

      if (companiesResult.status === 'fulfilled') setCompanies(companiesResult.value)
      setLoading(false)
    })()

    return () => controller.abort()
  }, [contactId, version])

  if (!conversation) {
    return (
      <EmptyState
        className="h-full"
        title="Sin contacto seleccionado"
        description="Aquí verás los datos del contacto."
      />
    )
  }

  const { contact } = conversation
  const activeTagIds = conversation.tags.map((relation) => relation.tag.id)
  const contactTags = detail?.tags ?? contact.tags
  const sourceChannel = detail?.identifiers[0]?.channel ?? conversation.integration.channel
  const deal = detail?.deals[0] ?? null
  const owner = deal?.owner?.name ?? conversation.assignee?.name ?? 'Sin asignar'

  async function toggle(tagId: string) {
    try {
      await onToggleTag(tagId)
    } catch {
      // La bandeja ya muestra el error global; evitamos promises sin manejar.
    }
  }

  const formContact = detail ?? {
    ...contact,
    companyId: contact.company?.id ?? null,
    lastSeenAt: null,
    createdAt: conversation.createdAt,
    customAttributes: contact.customAttributes,
  }
  const attributes = Object.entries(detail?.customAttributes ?? contact.customAttributes ?? {})

  return (
    <Card className="h-full overflow-y-auto">
      <CardHeader className="items-start gap-2 py-4">
        <div className="flex w-full items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-sm font-semibold text-ink-soft">
            {initials(contact.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{contact.name}</p>
            <p className="truncate text-[11px] text-ink-muted">
              {detail?.company?.name ?? contact.company?.name ?? 'Sin empresa'}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setFormOpen(true)}>
            Editar
          </Button>
        </div>
      </CardHeader>

      {loading && !detail ? (
        <PanelSkeleton />
      ) : (
        <>
          {error && (
            <CardContent className="border-b border-neutral-100 py-3">
              <div className="space-y-2">
                <p className="text-xs text-red-600">No se pudo cargar la ficha: {error}</p>
                <Button variant="secondary" size="sm" onClick={() => setVersion((value) => value + 1)}>
                  Reintentar
                </Button>
              </div>
            </CardContent>
          )}

          <CardContent className="border-b border-neutral-100 py-3">
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              Datos de contacto
            </h4>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Email</dt>
                <dd className="truncate text-ink">
                  {contact.email ? (
                    <a href={`mailto:${contact.email}`} className="hover:text-accent">
                      {contact.email}
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Teléfono</dt>
                <dd className="truncate text-ink">
                  {contact.phone ? (
                    <a href={`tel:${contact.phone}`} className="hover:text-accent">
                      {contact.phone}
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Canal de origen</dt>
                <dd className="text-ink">{channelLabel(sourceChannel)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Cuenta</dt>
                <dd className="truncate text-ink">{conversation.integration.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Responsable</dt>
                <dd className="truncate text-ink">{owner}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">Estado comercial</dt>
                <dd>
                  {deal ? (
                    <Badge tone={deal.status === 'WON' ? 'green' : deal.status === 'LOST' ? 'red' : 'orange'}>
                      {STATUS_LABELS[deal.status] ?? deal.status}
                    </Badge>
                  ) : (
                    <span className="text-ink">Sin negocio</span>
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>

          <CardContent className="border-b border-neutral-100 py-3">
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              Etiquetas
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {contactTags.length === 0 && <span className="text-xs text-ink-muted">Sin etiquetas</span>}
              {contactTags.map(({ tag }) => (
                <Badge key={tag.id} tone="neutral" className="px-1.5 py-0 text-[10px]">
                  {tag.name}
                </Badge>
              ))}
            </div>
            <p className="mb-1 mt-3 text-[10px] uppercase tracking-wide text-ink-muted">
              Etiquetas del hilo
            </p>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const active = activeTagIds.includes(tag.id)
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void toggle(tag.id)}
                    className="rounded-full"
                  >
                    <Badge
                      tone={active ? 'orange' : 'neutral'}
                      className={cn('cursor-pointer px-1.5 py-0 text-[10px]', !active && 'hover:bg-neutral-200')}
                    >
                      {tag.name}
                    </Badge>
                  </button>
                )
              })}
            </div>
          </CardContent>

          <CardContent className="border-b border-neutral-100 py-3">
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              Notas
            </h4>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-soft">
              {detail?.notes ?? contact.notes ?? 'Sin notas registradas.'}
            </p>
          </CardContent>

          <CardContent className="border-b border-neutral-100 py-3">
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              Atributos personalizados
            </h4>
            {attributes.length === 0 ? (
              <p className="text-xs text-ink-muted">Sin atributos registrados.</p>
            ) : (
              <dl className="space-y-1 text-xs">
                {attributes.map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-2">
                    <dt className="text-ink-muted">{key}</dt>
                    <dd className="max-w-[60%] truncate text-ink" title={JSON.stringify(value)}>
                      {typeof value === 'object' ? JSON.stringify(value) : String(value ?? '—')}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </CardContent>

          <CardContent className="border-b border-neutral-100 py-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Historial de conversaciones
              </h4>
              <span className="text-[10px] text-ink-muted">{history.length}</span>
            </div>
            {historyError && (
              <p className="mb-2 text-[11px] text-ink-muted">
                {historyError} · Se muestran las conversaciones disponibles.
              </p>
            )}
            {history.length === 0 ? (
              <p className="text-xs text-ink-muted">Este contacto no tiene conversaciones previas.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {history.map((item) => (
                  <li key={item.id} className="py-2">
                    <Link
                      href={`/inbox?conversation=${encodeURIComponent(item.id)}`}
                      className="flex items-center justify-between gap-2 text-xs hover:text-accent"
                    >
                      <span className="truncate font-medium text-ink">
                        {item.subject || 'Conversación sin asunto'}
                      </span>
                      <span className="shrink-0 text-[10px] text-ink-muted">
                        {relativeTime(item.lastMessageAt)}
                      </span>
                    </Link>
                    <div className="mt-1 flex items-center gap-1.5 text-[10px] text-ink-muted">
                      <span>{channelLabel(item.channel)}</span>
                      <span>·</span>
                      <span>{STATUS_LABELS[item.status] ?? item.status}</span>
                      {item.mode === 'HUMAN' && (
                        <span className="inline-flex items-center gap-1 text-accent">
                          · {MODE_LABELS.HUMAN}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>

          <CardContent className="py-3">
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              Accesos rápidos
            </h4>
            <div className="space-y-1 text-xs">
              <Link
                href={`/contacts/${contact.id}`}
                className="block rounded px-2 py-1.5 hover:bg-neutral-50 hover:text-accent"
              >
                Ver ficha del contacto
              </Link>
              <Link
                href={`/tasks?contactId=${encodeURIComponent(contact.id)}`}
                className="block rounded px-2 py-1.5 hover:bg-neutral-50 hover:text-accent"
              >
                Nueva tarea para {contact.name}
              </Link>
              <Link
                href={`/deals?contactId=${encodeURIComponent(contact.id)}`}
                className="block rounded px-2 py-1.5 hover:bg-neutral-50 hover:text-accent"
              >
                Nuevo negocio con {contact.name}
              </Link>
            </div>
            <p className="mt-3 text-[10px] text-ink-muted">
              Contacto dado de alta el {formatDate(detail?.createdAt ?? conversation.createdAt)}
            </p>
          </CardContent>
        </>
      )}

      <ContactForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setVersion((value) => value + 1)
          onContactUpdated?.()
        }}
        companies={companies}
        tags={tags}
        contact={formContact}
      />
    </Card>
  )
}
