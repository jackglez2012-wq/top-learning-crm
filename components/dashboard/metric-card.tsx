import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui'

export interface MetricCardProps {
  label: string
  value: number
  detail: string
  icon: LucideIcon
}

export function MetricCard({ label, value, detail, icon: Icon }: MetricCardProps) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-ink-muted">{label}</p>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <Icon aria-hidden="true" className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-navy">{value}</p>
      <p className="mt-1 text-[11px] text-ink-muted">{detail}</p>
    </Card>
  )
}
