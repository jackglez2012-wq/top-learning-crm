'use client'

import { useState } from 'react'
import { Badge, Button, Card, CardContent, EmptyState, PageHeader, Select } from '@/components/ui'
import { STATUS_LABELS } from '@/lib/constants'
import { formatDate, formatMoney } from '@/lib/utils'
import { apiGet, apiSend, errorMessage } from './client-api'
import { ConfirmDialog } from './confirm-dialog'
import { DealForm } from './deal-form'
import { type DealCard, type DealsPayload, type Option, type UserOption } from './types'

interface DealsBoardProps {
  initial: DealsPayload
  contacts: Option[]
  companies: Option[]
  users: UserOption[]
}

export function DealsBoard({ initial, contacts, companies, users }: DealsBoardProps) {
  const [board, setBoard] = useState(initial)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<DealCard | null>(null)
  const [deleting, setDeleting] = useState<DealCard | null>(null)
  const [movingId, setMovingId] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function reload() {
    setBoard(await apiGet<DealsPayload>('/api/deals'))
  }

  async function handleMove(deal: DealCard, stageId: string) {
    if (stageId === deal.stageId) return
    setMovingId(deal.id)
    try {
      const updated = await apiSend<DealCard>(`/api/deals/${deal.id}`, 'PATCH', { stageId })
      setBoard((current) => ({
        ...current,
        deals: current.deals.map((item) => (item.id === updated.id ? updated : item)),
      }))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setMovingId(null)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    try {
      await apiSend(`/api/deals/${deleting.id}`, 'DELETE')
      setBoard((current) => ({ ...current, deals: current.deals.filter((item) => item.id !== deleting.id) }))
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Negocios"
        description={`Pipeline ${board.pipeline.name} · arrastra o usa el selector para mover entre etapas.`}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            Nuevo negocio
          </Button>
        }
      />

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p> : null}

      {board.stages.length === 0 ? (
        <div className="rounded-lg border border-neutral-200 bg-white">
          <EmptyState title="Sin etapas" description="Crea un pipeline con etapas para empezar a trabajar tus negocios." />
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-3">
          {board.stages.map((stage) => {
            const items = board.deals.filter((deal) => deal.stageId === stage.id)
            const total = items.reduce((sum, deal) => sum + (deal.amountCents ?? 0), 0)
            return (
              <section key={stage.id} className="w-72 shrink-0 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-medium text-ink">{stage.name}</h2>
                    <p className="text-xs text-ink-muted">{formatMoney(total)} en {items.length} {items.length === 1 ? 'negocio' : 'negocios'}</p>
                  </div>
                  <Badge tone="neutral">{items.length}</Badge>
                </div>

                <div className="space-y-3">
                  {items.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-neutral-200 bg-white px-3 py-6 text-center text-xs text-ink-muted">
                      Sin negocios en esta etapa
                    </p>
                  ) : (
                    items.map((deal) => (
                      <Card key={deal.id} className="border-neutral-200">
                        <CardContent className="space-y-3 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-ink">{deal.title}</p>
                            <Badge tone={deal.status === 'WON' ? 'green' : deal.status === 'LOST' ? 'red' : 'orange'}>
                              {STATUS_LABELS[deal.status] ?? deal.status}
                            </Badge>
                          </div>
                          <p className="text-lg font-semibold text-ink">{formatMoney(deal.amountCents, deal.currency)}</p>
                          <p className="text-xs text-ink-muted">
                            {[deal.contact?.name, deal.company?.name, deal.owner?.name].filter(Boolean).join(' · ') || 'Sin contacto'}
                          </p>
                          {deal.expectedCloseAt ? (
                            <p className="text-xs text-ink-muted">Cierre: {formatDate(deal.expectedCloseAt)}</p>
                          ) : null}
                          <Select
                            value={deal.stageId}
                            disabled={movingId === deal.id}
                            onChange={(event) => {
                              handleMove(deal, event.target.value).catch((caught) => setError(errorMessage(caught)))
                            }}
                            aria-label={`Mover ${deal.title} de etapa`}
                          >
                            {board.stages.map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.name}
                              </option>
                            ))}
                          </Select>
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditing(deal)
                                setFormOpen(true)
                              }}
                            >
                              Editar
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setDeleting(deal)}>
                              Eliminar
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <DealForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          reload().catch((caught) => setError(errorMessage(caught)))
        }}
        stages={board.stages}
        contacts={contacts}
        companies={companies}
        users={users}
        deal={editing}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar negocio"
        description={`¿Seguro que quieres eliminar ${deleting?.title ?? 'este negocio'}?`}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
