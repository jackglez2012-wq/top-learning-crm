import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'

export interface ResourceCardProps {
  icon: LucideIcon
  title: string
  tagline: string
  description: string
  badge?: string
  children?: ReactNode
}

/** Tarjeta minimalista para recursos que no son canales (n8n, API, Webhooks). */
export function ResourceCard({
  icon: Icon,
  title,
  tagline,
  description,
  badge,
  children,
}: ResourceCardProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="rounded-lg bg-accent-soft p-2 text-accent">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <CardTitle className="truncate">{title}</CardTitle>
            <p className="text-xs text-ink-muted">{tagline}</p>
          </div>
        </div>
        {badge && <Badge tone="blue">{badge}</Badge>}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <p className="text-sm leading-relaxed text-ink-soft">{description}</p>
        {children && <div className="mt-auto space-y-3">{children}</div>}
      </CardContent>
    </Card>
  )
}
