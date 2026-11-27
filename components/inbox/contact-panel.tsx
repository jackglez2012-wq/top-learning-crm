'use client'

import { Badge, Card, CardContent, CardHeader, EmptyState } from '@/components/ui'
import { CHANNEL_MAP } from '@/lib/constants'
import { cn, initials } from '@/lib/utils'
import type { ConversationView, TagOption } from './types'

interface ContactPanelProps {
  conversation: ConversationView | null
  tags: TagOption[]
  onToggleTag: (tagId: string) => Promise<void>
}

export function ContactPanel({ conversation, tags, onToggleTag }: ContactPanelProps) {
  if (!conversation) {
    return (
      <EmptyState
        className="h-full"
        title="Sin contacto seleccionado"
        description="Aquí verás los datos del contacto."
      />
    )
  }

  const { contact, integration } = conversation
  const channel = CHANNEL_MAP[integration.channel]
  const activeTagIds = conversation.tags.map((relation) => relation.tag.id)

  async function toggle(tagId: string) {
    try {
      await onToggleTag(tagId)
    } catch {
      // La bandeja ya muestra el error global; evitamos promises sin manejar.
    }
  }

  return (
    <Card className="h-full overflow-y-auto">
      <CardHeader className="items-center py-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-200 text-sm font-semibold text-ink-soft">
          {initials(contact.name)}
        </div>
        <p className="mt-2 text-sm font-semibold text-ink">{contact.name}</p>
        <p className="text-[11px] text-ink-muted">{contact.company?.name ?? 'Sin empresa'}</p>
      </CardHeader>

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
            <dt className="text-ink-muted">Canal</dt>
            <dd className="text-ink">{channel?.label ?? integration.name}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-ink-muted">Cuenta</dt>
            <dd className="truncate text-ink">{integration.name}</dd>
          </div>
        </dl>
      </CardContent>

      <CardContent className="border-b border-neutral-100 py-3">
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          Etiquetas
        </h4>
        <div className="flex flex-wrap gap-1.5">
          {tags.length === 0 && <span className="text-xs text-ink-muted">Sin etiquetas</span>}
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
                  className={cn('cursor-pointer', !active && 'hover:bg-neutral-200')}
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
          {contact.notes || 'Sin notas registradas.'}
        </p>
      </CardContent>

      <CardContent className="py-3">
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          Accesos rápidos
        </h4>
        <div className="space-y-1 text-xs">
          <a href={`/contacts/${contact.id}`} className="block rounded px-2 py-1.5 hover:bg-neutral-50 hover:text-accent">
            Ver ficha del contacto
          </a>
          <a href="/tasks" className="block rounded px-2 py-1.5 hover:bg-neutral-50 hover:text-accent">
            Crear tarea de seguimiento
          </a>
          <a href="/deals" className="block rounded px-2 py-1.5 hover:bg-neutral-50 hover:text-accent">
            Ver negocios relacionados
          </a>
        </div>
      </CardContent>
    </Card>
  )
}
