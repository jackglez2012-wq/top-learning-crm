import type { OverviewPoint, SeriesPoint } from '@/components/reports/overview-data'

/** Barras CSS: sin librerías de gráficos. */
export function ChannelChart({ points }: { points: OverviewPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.count))
  if (points.length === 0) return <p className="text-sm text-ink-muted">Sin conversaciones para mostrar.</p>
  return (
    <div className="space-y-2">
      {points.map((point) => (
        <div key={point.channel} className="grid grid-cols-[8rem_1fr_2rem] items-center gap-2 text-xs">
          <span className="truncate text-ink-soft">{point.label}</span>
          <div className="h-2 rounded-full bg-neutral-200">
            <div className="h-2 rounded-full bg-accent" style={{ width: `${Math.round((point.count / max) * 100)}%` }} />
          </div>
          <span className="text-right font-medium text-ink">{point.count}</span>
        </div>
      ))}
    </div>
  )
}

export function SeriesChart({ points }: { points: SeriesPoint[] }) {
  const max = Math.max(1, ...points.flatMap((point) => [point.conversations, point.messages]))
  return (
    <div className="flex h-40 items-end gap-2">
      {points.map((point) => (
        <div key={point.date} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${point.date}: ${point.conversations} conversaciones, ${point.messages} mensajes`}>
          <div className="flex w-full items-end justify-center gap-0.5" style={{ height: '100%' }}>
            <div className="w-1/3 rounded-t bg-ink" style={{ height: `${Math.round((point.conversations / max) * 100)}%` }} />
            <div className="w-1/3 rounded-t bg-accent" style={{ height: `${Math.round((point.messages / max) * 100)}%` }} />
          </div>
          <span className="text-[10px] text-ink-muted">{point.date.slice(5)}</span>
        </div>
      ))}
    </div>
  )
}
