import { Badge } from '@/components/ui'
import { formatDate, formatTime } from '@/lib/utils'
import { type ActivityItem } from './types'

const TYPE_LABELS: Record<string, string> = {
  NOTE: 'Nota',
  CALL: 'Llamada',
  EMAIL: 'Correo',
  MEETING: 'Reunión',
  STATUS_CHANGE: 'Cambio de estado',
}

export function ActivityTimeline({ activities }: { activities: ActivityItem[] }) {
  if (activities.length === 0) {
    return <p className="py-6 text-sm text-ink-muted">Todavía no hay actividad registrada.</p>
  }

  return (
    <ol className="relative space-y-5 border-l border-neutral-200 pl-5">
      {activities.map((activity) => (
        <li key={activity.id} className="relative">
          <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-accent" />
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{TYPE_LABELS[activity.type] ?? activity.type}</Badge>
            {activity.subject ? <span className="text-sm font-medium text-ink">{activity.subject}</span> : null}
          </div>
          {activity.body ? <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">{activity.body}</p> : null}
          <p className="mt-1 text-xs text-ink-muted">
            {formatDate(activity.occurredAt, true)} · {formatTime(activity.occurredAt)}
            {activity.actor ? ` · ${activity.actor.name}` : ''}
          </p>
        </li>
      ))}
    </ol>
  )
}
