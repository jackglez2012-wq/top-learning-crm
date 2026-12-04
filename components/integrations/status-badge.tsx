import { Badge, StatusDot } from '@/components/ui'
import { STATUS_LABELS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { IntegrationDto } from '@/services/integrations'

/** Estados que la UI puede afirmar con seguridad. */
export type IntegrationDisplayStatus =
  | 'CONNECTED'
  | 'CONFIG_PENDING'
  | 'ERROR'
  | 'COMING_SOON'

const DISPLAY_LABELS: Record<IntegrationDisplayStatus, string> = {
  CONNECTED: 'Conectado',
  CONFIG_PENDING: 'Configuración pendiente',
  ERROR: 'Con error',
  COMING_SOON: 'Disponible próximamente',
}

/**
 * Nunca muestra "Conectado" si solo hay credenciales guardadas: hace falta una
 * verificación real (getMe/setWebhook) con healthCheckedAt persistido.
 */
export function effectiveStatus(integration: IntegrationDto | null): IntegrationDisplayStatus {
  if (!integration) return 'CONFIG_PENDING'
  if (integration.lastError) return 'ERROR'
  if (integration.status === 'CONNECTED' && integration.healthCheckedAt) return 'CONNECTED'
  if (!integration.configuredCredentials.length) return 'CONFIG_PENDING'
  return 'CONFIG_PENDING'
}

export interface StatusBadgeProps {
  status: string
  className?: string
}

/** Badge de estado del canal usando el StatusDot del design system. */
export function StatusBadge({ status, className }: StatusBadgeProps) {
  const tone =
    status === 'CONNECTED'
      ? 'green'
      : status === 'ERROR' || status === 'EXPIRED'
        ? 'red'
        : status === 'CONFIG_PENDING' || status === 'DEMO' || status === 'CONNECTING'
          ? 'orange'
          : 'neutral'
  const label = DISPLAY_LABELS[status as IntegrationDisplayStatus] ?? STATUS_LABELS[status] ?? status

  return (
    <Badge tone={tone} className={cn('gap-1.5', className)}>
      <StatusDot status={status} />
      {label}
    </Badge>
  )
}
