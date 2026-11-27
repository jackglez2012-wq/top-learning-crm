'use client'

import { useEffect } from 'react'

export interface StreamEvent {
  type: string
  payload: unknown
  id?: string
}

const NAMED_EVENTS = ['message.created', 'conversation.updated', 'message.updated', 'message.deleted', 'notification']

/**
 * EventSource con reconexión simple. Si el modo es `polling` o SSE falla de forma
 * persistente, cae a un sondeo cada 8 segundos. `onEvent` debe ser estable
 * (useCallback) para no reiniciar la conexión en cada render.
 */
export function useEventStream(onEvent: (event: StreamEvent) => void): void {
  useEffect(() => {
    let disposed = false
    let source: EventSource | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let pollTimer: ReturnType<typeof setInterval> | null = null
    let failures = 0

    const dispatch = (type: string, data: string, id?: string) => {
      if (disposed) return
      let payload: unknown
      try {
        payload = data ? JSON.parse(data) : {}
      } catch {
        payload = {}
      }
      onEvent({ type, payload, id })
    }

    const stopPolling = () => {
      if (pollTimer !== null) {
        clearInterval(pollTimer)
        pollTimer = null
      }
    }

    const startPolling = () => {
      if (disposed || pollTimer !== null) return
      pollTimer = setInterval(() => {
        if (disposed) return
        onEvent({ type: 'poll', payload: {} })
      }, 8000)
    }

    const connect = () => {
      if (disposed) return
      if (process.env.NEXT_PUBLIC_REALTIME_MODE === 'polling') {
        startPolling()
        return
      }

      try {
        source = new EventSource('/api/stream')
      } catch {
        startPolling()
        return
      }

      const messageHandler = (event: Event) => {
        const messageEvent = event as MessageEvent<string>
        failures = 0
        stopPolling()
        const type = messageEvent.type && messageEvent.type !== 'message' ? messageEvent.type : 'message'
        dispatch(type, messageEvent.data, messageEvent.lastEventId || undefined)
      }

      source.onmessage = messageHandler
      for (const type of NAMED_EVENTS) {
        source.addEventListener(type, messageHandler)
      }

      source.onopen = () => {
        failures = 0
        stopPolling()
      }

      source.onerror = () => {
        source?.close()
        source = null
        if (disposed) return
        failures += 1
        if (failures >= 2) startPolling()
        if (retryTimer !== null) clearTimeout(retryTimer)
        retryTimer = setTimeout(connect, Math.min(1000 * 2 ** failures, 15_000))
      }
    }

    connect()

    return () => {
      disposed = true
      stopPolling()
      if (retryTimer !== null) clearTimeout(retryTimer)
      source?.close()
      source = null
    }
  }, [onEvent])
}
