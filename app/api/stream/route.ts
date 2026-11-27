import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { getBus } from '@/lib/realtime/bus'
import { parseRealtimeEvent, type RealtimeEvent } from '@/lib/realtime/event-types'
import type { Prisma } from '@prisma/client'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const HEARTBEAT_MS = 20_000
const POLL_MS = 3_000

function toPayload(value: Prisma.JsonValue): Record<string, unknown> {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

/** SSE del workspace: eventos del bus + respaldo por polling de OutboxEvent. */
export async function GET(request: Request) {
  const session = await requireUser()
  const sinceParam = new URL(request.url).searchParams.get('since')
  const parsedSince = sinceParam ? new Date(sinceParam) : null
  const since = parsedSince && !Number.isNaN(parsedSince.getTime()) ? parsedSince : new Date()

  const encoder = new TextEncoder()
  const emitted = new Set<string>()
  let closed = false
  let unsubscribe: (() => void) | undefined
  let heartbeat: ReturnType<typeof setInterval> | undefined
  let poller: ReturnType<typeof setInterval> | undefined
  let lastPoll = since
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | undefined

  const cleanup = () => {
    if (closed) return
    closed = true
    if (heartbeat) clearInterval(heartbeat)
    if (poller) clearInterval(poller)
    unsubscribe?.()
    try {
      controllerRef?.close()
    } catch {
      // Ya cerrado por el cliente.
    }
  }

  const write = (chunk: string) => {
    if (closed || !controllerRef) return
    try {
      controllerRef.enqueue(encoder.encode(chunk))
    } catch {
      cleanup()
    }
  }

  const send = (event: RealtimeEvent) => {
    if (closed || emitted.has(event.id)) return
    emitted.add(event.id)
    write(`id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controllerRef = controller
      write('retry: 3000\n\n')

      try {
        const rows = await prisma.outboxEvent.findMany({
          where: {
            workspaceId: session.workspaceId,
            ...(sinceParam ? { createdAt: { gt: since } } : {}),
          },
          orderBy: { createdAt: 'asc' },
          take: 100,
        })
        for (const row of rows) {
          send({
            id: row.id,
            workspaceId: row.workspaceId,
            type: row.type,
            payload: toPayload(row.payload),
            createdAt: row.createdAt.toISOString(),
          })
        }
      } catch {
        // Si la BD falla, el heartbeat mantiene la conexión hasta el siguiente poll.
      }

      unsubscribe = getBus().subscribe(session.workspaceId, (event) => {
        const parsed = parseRealtimeEvent(event)
        if (parsed && parsed.workspaceId === session.workspaceId) send(parsed)
      })

      heartbeat = setInterval(() => write(': ping\n\n'), HEARTBEAT_MS)

      // Respaldo multi-instancia: en Vercel cada función tiene su propio bus.
      poller = setInterval(async () => {
        try {
          const rows = await prisma.outboxEvent.findMany({
            where: { workspaceId: session.workspaceId, createdAt: { gt: lastPoll } },
            orderBy: { createdAt: 'asc' },
            take: 50,
          })
          lastPoll = new Date()
          for (const row of rows) {
            send({
              id: row.id,
              workspaceId: row.workspaceId,
              type: row.type,
              payload: toPayload(row.payload),
              createdAt: row.createdAt.toISOString(),
            })
          }
          if (rows.length) {
            await prisma.outboxEvent.updateMany({
              where: { id: { in: rows.map((row) => row.id) }, publishedAt: null },
              data: { publishedAt: new Date() },
            })
          }
        } catch {
          // Silencioso: el siguiente poll reintentará.
        }
      }, POLL_MS)
    },
    cancel() {
      cleanup()
    },
  })

  request.signal.addEventListener('abort', cleanup, { once: true })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
