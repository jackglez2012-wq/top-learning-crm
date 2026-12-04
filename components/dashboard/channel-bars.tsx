import { Card, CardContent, CardHeader, CardTitle, EmptyState } from '@/components/ui'
import { CHANNEL_MAP } from '@/lib/constants'

export interface ChannelBarsProps {
  byChannel: Record<string, number>
}

export function ChannelBars({ byChannel }: ChannelBarsProps) {
  const channels = Object.entries(byChannel).sort((a, b) => b[1] - a[1])
  const max = Math.max(1, ...channels.map(([, count]) => count))

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Conversaciones por canal</CardTitle>
        <p className="text-xs text-ink-muted">Distribución de la actividad registrada.</p>
      </CardHeader>
      <CardContent>
        {channels.length === 0 ? (
          <EmptyState
            title="Sin datos por canal"
            description="Cuando lleguen conversaciones verás aquí su distribución."
            className="border-0 py-8"
          />
        ) : (
          <ul className="space-y-3.5">
            {channels.map(([channel, count]) => {
              const label = CHANNEL_MAP[channel]?.label ?? channel.replace(/_/g, ' ')
              const width = Math.max(3, Math.round((count / max) * 100))
              return (
                <li key={channel}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className="truncate font-medium text-ink-soft">{label}</span>
                    <span className="shrink-0 tabular-nums text-ink-muted">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-bone">
                    <div
                      className="h-2 rounded-full bg-accent transition-[width] duration-150"
                      style={{ width: `${width}%` }}
                      role="img"
                      aria-label={`${label}: ${count} conversaciones`}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
