/** Tipos del bus de tiempo real y del stream SSE. */

export const REALTIME_EVENT_TYPES = [
  'message.created',
  'message.updated',
  'conversation.updated',
  'notification',
] as const

export type RealtimeEventType = (typeof REALTIME_EVENT_TYPES)[number]

export interface RealtimeEvent {
  /** id del OutboxEvent: permite al cliente reanudar y deduplicar. */
  id: string
  workspaceId: string
  type: string
  payload: Record<string, unknown>
  createdAt: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Valida mensajes que llegan del bus (datos no confiables). */
export function parseRealtimeEvent(value: unknown): RealtimeEvent | null {
  if (!isRecord(value)) return null
  const { id, workspaceId, type, payload, createdAt } = value
  if (
    typeof id !== 'string' ||
    typeof workspaceId !== 'string' ||
    typeof type !== 'string' ||
    !isRecord(payload)
  ) {
    return null
  }
  return {
    id,
    workspaceId,
    type,
    payload,
    createdAt: typeof createdAt === 'string' ? createdAt : new Date().toISOString(),
  }
}
