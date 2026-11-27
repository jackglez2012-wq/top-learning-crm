import { formatMoney } from '@/lib/utils'
import type { OverviewData } from '@/components/reports/overview-data'

function Metric({ label, value, detail, accent = false }: { label: string; value: string; detail?: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-ink-muted">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${accent ? 'text-accent' : 'text-ink'}`}>{value}</p>
      {detail && <p className="mt-1 text-xs text-ink-muted">{detail}</p>}
    </div>
  )
}

export function MetricCards({ data }: { data: OverviewData }) {
  const totals = data.totals
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Metric label="Conversaciones" value={String(totals.conversations)} detail="Totales del workspace" />
      <Metric label="Mensajes" value={String(totals.messages)} detail={`${totals.messagesInbound} entrantes · ${totals.messagesOutbound} salientes`} />
      <Metric label="Tasa de resolución" value={`${totals.resolutionRate}%`} detail={`${totals.resolved} resueltas o cerradas`} accent />
      <Metric label="Negocios abiertos" value={String(totals.dealsOpen)} detail={`${totals.dealsWon} ganados · ${formatMoney(totals.wonAmountCents)}`} />
      <Metric label="Tareas vencidas" value={String(totals.overdueTasks)} detail="Pendientes fuera de fecha" accent />
      <Metric label="Artículos publicados" value={String(totals.publishedArticles)} detail={`${totals.collections} colecciones`} />
    </div>
  )
}
