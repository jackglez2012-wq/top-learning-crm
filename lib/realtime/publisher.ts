import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { getBus } from './bus'
import type { RealtimeEvent } from './event-types'

export interface PublishOptions {
  /**
   * Si el productor ya insertó el OutboxEvent dentro de su transacción, pasa su
   * id aquí: publishEvent solo publica en el bus (outbox pattern, sin doble insert).
   */
  eventId?: string
}

function toJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue
}

/**
 * Inserta el OutboxEvent (salvo que se pase `eventId`) y lo publica en el bus.
 * Si el bus falla, el evento queda en DB y `/api/stream` lo recupera por polling.
 */
export async function publishEvent(
  workspaceId: string,
  type: string,
  payload: Record<string, unknown>,
  options: PublishOptions = {},
): Promise<RealtimeEvent> {
  let id = options.eventId
  if (!id) {
    const row = await prisma.outboxEvent.create({
      data: { workspaceId, type, payload: toJson(payload) },
    })
    id = row.id
  }

  const event: RealtimeEvent = {
    id,
    workspaceId,
    type,
    payload,
    createdAt: new Date().toISOString(),
  }

  try {
    await getBus().publish(workspaceId, event)
  } catch {
    // El outbox es la fuente de verdad: no romper la request por un fallo del bus.
  }
  return event
}
