'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Clock3, Inbox, MessageSquareText, RefreshCw, TrendingUp, Users } from 'lucide-react'
import { Button, Card, InlineNotice, PageHeader, Skeleton } from '@/components/ui'
import { ChannelBars } from './channel-bars'
import { MetricCard } from './metric-card'
import { RecentActivity } from './recent-activity'
import { parseOverview, type DashboardOverview } from './types'

type ViewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: DashboardOverview }

function readApiError(value: unknown): string | null {
  if (typeof value === 'object' && value !== null && 'error' in value) {
    const error = (value as { error?: unknown }).error
    if (typeof error === 'object' && error !== null && 'message' in error) {
      const message = (error as { message?: unknown }).message
      if (typeof message === 'string') return message
    }
  }
  return null
}

const inboxLinkClasses =
  'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white'

function LoadingState() {
  return (
    <div aria-busy="true" aria-label="Cargando resumen">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-7 rounded-lg" />
            </div>
            <Skeleton className="mt-4 h-7 w-12" />
            <Skeleton className="mt-2 h-2.5 w-24" />
          </Card>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <Skeleton className="h-4 w-40" />
          <div className="mt-5 space-y-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index}>
                <Skeleton className="mb-2 h-3 w-28" />
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <Skeleton className="h-4 w-36" />
          <div className="mt-5 space-y-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="h-2 w-2 shrink-0 rounded-full" />
                <Skeleton className="h-3 flex-1" />
                <Skeleton className="h-3 w-20" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

export function DashboardView() {
  const [state, setState] = useState<ViewState>({ status: 'loading' })

  const load = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const response = await fetch('/api/dashboard/overview', { cache: 'no-store' })
      const body: unknown = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(readApiError(body) ?? 'No se pudo cargar el resumen del panel.')
      }

      const envelope: Record<string, unknown> =
        typeof body === 'object' && body !== null
          ? (body as Record<string, unknown>)
          : {}
      const data = parseOverview(envelope.data)
      if (!data) {
        throw new Error('La respuesta del servidor no tiene el formato esperado.')
      }

      setState({ status: 'ready', data })
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim() !== ''
          ? error.message
          : 'No se pudo conectar con el servidor. Intenta de nuevo.'
      setState({ status: 'error', message })
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Un vistazo a la actividad de tu espacio de trabajo."
        actions={
          <Link href="/inbox" className={inboxLinkClasses}>
            <Inbox aria-hidden="true" className="h-4 w-4" />
            Ir a la bandeja
          </Link>
        }
      />

      {state.status === 'loading' && <LoadingState />}

      {state.status === 'error' && (
        <InlineNotice
          tone="error"
          title="No se pudo cargar el resumen"
          action={
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              Reintentar
            </Button>
          }
        >
          {state.message}
        </InlineNotice>
      )}

      {state.status === 'ready' && (
        <div className="space-y-4">
          {state.data.contacts === 0 &&
            state.data.conversationsOpen === 0 &&
            state.data.recent.length === 0 && (
              <InlineNotice tone="info" title="Aún no hay datos para mostrar">
                Las métricas se llenarán automáticamente cuando registres contactos y conversaciones.
              </InlineNotice>
            )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <MetricCard
              label="Contactos"
              value={state.data.contacts}
              detail="En tu base de datos"
              icon={Users}
            />
            <MetricCard
              label="Abiertas"
              value={state.data.conversationsOpen}
              detail="Requieren respuesta"
              icon={MessageSquareText}
            />
            <MetricCard
              label="Pendientes"
              value={state.data.conversationsPending}
              detail="En espera"
              icon={Clock3}
            />
            <MetricCard
              label="Resueltas"
              value={state.data.conversationsResolved}
              detail="Atendidas"
              icon={MessageSquareText}
            />
            <MetricCard
              label="Nuevos leads"
              value={state.data.newLeads}
              detail="Oportunidades abiertas"
              icon={TrendingUp}
            />
            <MetricCard
              label="Mensajes"
              value={state.data.messagesInbound + state.data.messagesOutbound}
              detail={`${state.data.messagesInbound} recibidos · ${state.data.messagesOutbound} enviados`}
              icon={MessageSquareText}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <ChannelBars byChannel={state.data.byChannel} />
            </div>
            <div className="lg:col-span-2">
              <RecentActivity items={state.data.recent} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
