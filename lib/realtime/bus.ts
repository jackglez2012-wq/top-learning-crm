import type { RealtimeEvent } from './event-types'
import { localBus } from './local-bus'
import { redisBus } from './redis-bus'

/**
 * Bus detrás del cual se esconde la implementación (EventEmitter local o
 * Upstash REST). En Vercel multi-instancia el bus local no llega a otras
 * instancias: `/api/stream` hace polling de OutboxEvent como respaldo.
 */
export interface RealtimeBus {
  publish(workspaceId: string, event: RealtimeEvent): Promise<void>
  subscribe(workspaceId: string, listener: (event: RealtimeEvent) => void): () => void
}

function hasUpstash(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)
}

function createBus(): RealtimeBus {
  const provider = (process.env.REALTIME_PROVIDER ?? 'local').toLowerCase()
  return provider === 'redis' || (provider === 'auto' && hasUpstash()) ? redisBus : localBus
}

let cachedBus: RealtimeBus | undefined

export function getBus(): RealtimeBus {
  if (!cachedBus) cachedBus = createBus()
  return cachedBus
}

export { localBus, redisBus }
