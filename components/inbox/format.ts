import { formatDate } from '@/lib/utils'

/** Fecha relativa en español, con fallback a fecha absoluta. */
export function relativeTime(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = typeof value === 'string' ? new Date(value) : value
  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000)
  if (minutes < 1) return 'ahora'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `hace ${days} d`
  return formatDate(date)
}

export function truncate(value: string | null | undefined, max = 90): string {
  if (!value) return 'Sin mensajes'
  const clean = value.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}

export const MESSAGE_STATUS_LABELS: Record<string, string> = {
  QUEUED: 'En cola',
  SENT: 'Enviado',
  DELIVERED: 'Entregado',
  READ: 'Leído',
  FAILED: 'Fallido',
}

export const MODE_LABELS: Record<string, string> = {
  AUTOMATIC: 'Automático',
  HUMAN: 'Humano',
}

export const ORIGIN_LABELS: Record<string, string> = {
  HUMAN: 'Humano',
  AGENT: 'Agente',
  AUTOMATION: 'Automatización',
  API: 'API',
  BOT: 'Bot',
}

export const SENDER_TYPE_LABELS: Record<string, string> = {
  CONTACT: 'Cliente',
  AGENT: 'Agente',
  BOT: 'Bot',
  SYSTEM: 'Sistema',
}
