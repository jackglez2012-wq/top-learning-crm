import Link from 'next/link'
import { ArrowUpRight, Inbox } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, EmptyState, StatusDot } from '@/components/ui'
import { CHANNEL_MAP, STATUS_LABELS } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import type { DashboardRecentItem } from './types'

export interface RecentActivityProps {
  items: DashboardRecentItem[]
}

export function RecentActivity({ items }: RecentActivityProps) {
  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div>
          <CardTitle>Actividad reciente</CardTitle>
          <p className="text-xs text-ink-muted">Últimas conversaciones de tu espacio de trabajo.</p>
        </div>
        <Link
          href="/inbox"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-accent transition-colors duration-150 hover:bg-accent-soft hover:text-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Ir a la bandeja
          <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </CardHeader>
      <CardContent className="px-0 py-0">
        {items.length === 0 ? (
          <EmptyState
            icon={<Inbox className="h-5 w-5" aria-hidden="true" />}
            title="Todavía no hay actividad"
            description="Las conversaciones aparecerán aquí en cuanto llegue el primer mensaje."
            className="m-5 border-0 py-10"
          />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((item) => {
              const channel = CHANNEL_MAP[item.channel]?.label ?? item.channel.replace(/_/g, ' ')
              return (
                <li key={item.id}>
                  <Link
                    href="/inbox"
                    className="flex items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-bone focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                  >
                    <StatusDot status={item.status} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {item.subject || 'Conversación sin asunto'}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {item.contactName} · {channel}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-medium text-ink-soft">
                        {STATUS_LABELS[item.status] ?? item.status}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {formatDate(item.lastMessageAt, true)}
                      </p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
