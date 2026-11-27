import type { RealtimeBus } from './bus'
import type { RealtimeEvent } from './event-types'

/**
 * Upstash Redis pub/sub via REST. La API REST de Upstash permite PUBLICAR
 * (`POST /publish/{canal}/{mensaje}`) pero no mantener suscripciones push; por
 * eso `subscribe()` es no-op y `/api/stream` sondea OutboxEvent cada pocos
 * segundos para entregar eventos entre instancias. El outbox es la garantía;
 * Redis solo reduce la latencia cuando ambas conexiones caen en la misma
 * instancia.
 */
const channel = (workspaceId: string) => `conversa:events:${workspaceId}`

class RedisEventBus implements RealtimeBus {
  async publish(workspaceId: string, event: RealtimeEvent): Promise<void> {
    const url = process.env.UPSTASH_REDIS_REST_URL
    const token = process.env.UPSTASH_REDIS_REST_TOKEN
    if (!url || !token) return
    const endpoint = `${url.replace(/\/$/, '')}/publish/${encodeURIComponent(channel(workspaceId))}/${encodeURIComponent(JSON.stringify(event))}`
    try {
      await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(4000),
        cache: 'no-store',
      })
    } catch {
      // El evento ya está en OutboxEvent: se entregará por polling.
    }
  }

  subscribe(_workspaceId: string, _listener: (event: RealtimeEvent) => void): () => void {
    return () => undefined
  }
}

export const redisBus: RealtimeBus = new RedisEventBus()
