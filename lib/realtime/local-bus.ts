import { EventEmitter } from 'node:events'
import type { RealtimeBus } from './bus'
import type { RealtimeEvent } from './event-types'

/** EventEmitter en memoria: ideal para `next dev` (una sola instancia). */
class LocalEventBus implements RealtimeBus {
  private readonly emitter = new EventEmitter()

  constructor() {
    // Muchas pestañas escuchando el mismo workspace no deben emitir warnings.
    this.emitter.setMaxListeners(0)
  }

  async publish(workspaceId: string, event: RealtimeEvent): Promise<void> {
    this.emitter.emit(workspaceId, event)
  }

  subscribe(workspaceId: string, listener: (event: RealtimeEvent) => void): () => void {
    this.emitter.on(workspaceId, listener)
    return () => {
      this.emitter.off(workspaceId, listener)
    }
  }
}

export const localBus: RealtimeBus = new LocalEventBus()
