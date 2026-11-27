import { requireAdmin } from '@/lib/auth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { MetricCards } from '@/components/reports/metric-cards'
import { ChannelChart, SeriesChart } from '@/components/reports/channel-chart'
import { getOverviewData } from '@/components/reports/overview-data'
import { formatDate, formatMoney } from '@/lib/utils'

export default async function ReportsPage() {
  const session = await requireAdmin()
  const data = await getOverviewData(session.workspaceId)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Reportes</h1>
          <p className="mt-1 text-sm text-ink-muted">Generado el {formatDate(data.generatedAt, true)}</p>
        </div>
        <div className="flex gap-2">
          <a href="/api/reports/export?type=conversations" className="rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800">
            Exportar conversaciones (CSV)
          </a>
          <a href="/api/reports/export?type=deals" className="rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium text-ink hover:bg-neutral-100">
            Exportar negocios (CSV)
          </a>
        </div>
      </div>

      <MetricCards data={data} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Conversaciones por canal</CardTitle></CardHeader>
          <CardContent><ChannelChart points={data.byChannel} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Conversaciones por estado</CardTitle></CardHeader>
          <CardContent>
            {data.byStatus.length === 0 ? (
              <p className="text-sm text-ink-muted">Sin datos.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 text-xs uppercase text-ink-muted">
                  <tr><th className="py-2">Estado</th><th className="py-2 text-right">Total</th></tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {data.byStatus.map((row) => (
                    <tr key={row.channel}>
                      <td className="py-2 text-ink-soft">{row.label}</td>
                      <td className="py-2 text-right font-medium text-ink">{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Últimos 7 días</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <SeriesChart points={data.series} />
          <div className="flex gap-4 text-xs text-ink-muted">
            <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-ink" />Conversaciones</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-accent" />Mensajes</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-200 text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2">Fecha</th>
                  <th className="py-2 text-right">Conversaciones</th>
                  <th className="py-2 text-right">Mensajes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {data.series.map((point) => (
                  <tr key={point.date}>
                    <td className="py-2 text-ink-soft">{point.date}</td>
                    <td className="py-2 text-right text-ink">{point.conversations}</td>
                    <td className="py-2 text-right text-ink">{point.messages}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Resumen comercial</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-3">
            <div><dt className="text-xs uppercase text-ink-muted">Negocios abiertos</dt><dd className="mt-1 text-xl font-semibold text-ink">{data.totals.dealsOpen}</dd></div>
            <div><dt className="text-xs uppercase text-ink-muted">Negocios ganados</dt><dd className="mt-1 text-xl font-semibold text-ink">{data.totals.dealsWon}</dd></div>
            <div><dt className="text-xs uppercase text-ink-muted">Valor ganado</dt><dd className="mt-1 text-xl font-semibold text-accent">{formatMoney(data.totals.wonAmountCents)}</dd></div>
          </dl>
        </CardContent>
      </Card>
    </div>
  )
}
