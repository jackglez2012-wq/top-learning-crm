/**
 * Procesador durable de trabajos. Lo usa /api/jobs/process (Vercel Cron, QStash)
 * y el worker local (scripts/worker.ts). Un job se reclama con un lease y se
 * reintenta con backoff exponencial antes de pasar a DEAD.
 */
import { prisma } from '@/lib/db'
import { getAdapter } from '@/channels/registry'
import { toSnapshot } from '@/services/integrations'
import { getAiProvider } from '@/lib/ai/provider'
import { buildSuggestionPrompt, PROMPT_VERSION, type SuggestionKind } from '@/lib/ai/prompts'
import { indexArticle, searchKnowledge } from '@/lib/ai/rag'
import { publishEvent } from '@/lib/realtime/publish'
import { deliverWebhook } from '@/services/n8n'

const WORKER_ID = `worker-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
const LEASE_MS = 5 * 60 * 1000

type Payload = Record<string, unknown>

function str(payload: Payload, key: string): string | undefined {
  const value = payload[key]
  return typeof value === 'string' ? value : undefined
}

async function claimJob(): Promise<string | null> {
  // Recuperar leases caducados.
  await prisma.job.updateMany({
    where: {
      status: 'PROCESSING',
      lockedAt: { lt: new Date(Date.now() - LEASE_MS) },
    },
    data: { status: 'PENDING', lockedAt: null, lockedBy: null },
  })

  const job = await prisma.job.findFirst({
    where: { status: 'PENDING', runAt: { lte: new Date() } },
    orderBy: { runAt: 'asc' },
    select: { id: true },
  })
  if (!job) return null

  const claimed = await prisma.job.updateMany({
    where: { id: job.id, status: 'PENDING' },
    data: { status: 'PROCESSING', lockedAt: new Date(), lockedBy: WORKER_ID },
  })
  return claimed.count === 1 ? job.id : null
}

async function sendMessageJob(payload: Payload): Promise<void> {
  const messageId = str(payload, 'messageId')
  if (!messageId) return
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    include: { conversation: true, integration: true },
  })
  if (!message || message.isInternal || !message.integration) return
  if (message.status === 'SENT' || message.status === 'DELIVERED' || message.status === 'READ') return

  // Comprobación final en servidor: si el operador pasó a modo humano mientras
  // n8n procesaba, la respuesta automática NO debe salir al cliente.
  const automated = ['AUTOMATION', 'API', 'BOT'].includes(message.origin)
  if (automated && message.conversation.mode === 'HUMAN') {
    await prisma.message.update({
      where: { id: message.id },
      data: { status: 'FAILED', error: 'Modo humano: respuesta automática cancelada' },
    })
    await publishEvent(message.workspaceId, 'message.updated', {
      messageId: message.id,
      conversationId: message.conversationId,
      status: 'FAILED',
    })
    return
  }

  const adapter = getAdapter(message.integration.channel)
  if (!adapter) throw new Error(`No hay adaptador para ${message.integration.channel}`)

  const result = await adapter.sendMessage(
    {
      to: message.conversation.externalId ?? '',
      text: message.body ?? undefined,
      metadata: { messageId: message.id },
    },
    await toSnapshot(message.integration),
  )

  await prisma.message.update({
    where: { id: message.id },
    data: {
      status: result.status === 'SENT' ? 'SENT' : 'QUEUED',
      externalId: result.externalMessageId.startsWith('demo-') ? null : result.externalMessageId,
    },
  })
  await publishEvent(message.workspaceId, 'message.updated', {
    messageId: message.id,
    conversationId: message.conversationId,
    status: result.status,
  })
}

async function aiSuggestionJob(job: { workspaceId: string | null; id: string }, payload: Payload): Promise<void> {
  const workspaceId = job.workspaceId
  const conversationId = str(payload, 'conversationId')
  if (!workspaceId || !conversationId) return

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, workspaceId },
    include: { integration: { select: { channel: true } } },
  })
  if (!conversation) return
  if (conversation.mode === 'HUMAN') return

  const messages = await prisma.message.findMany({
    where: { conversationId, isInternal: false },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { direction: true, body: true },
  })
  const lastBody = messages[0]?.body ?? conversation.subject ?? ''
  const hits = await searchKnowledge(workspaceId, lastBody, 4)
  const kind = (str(payload, 'kind') ?? 'REPLY') as SuggestionKind
  const { system, prompt } = buildSuggestionPrompt({
    kind,
    conversation: {
      subject: conversation.subject,
      status: conversation.status,
      channel: conversation.integration?.channel,
    },
    messages: messages.reverse(),
    knowledge: hits.map((hit) => ({ title: hit.articleTitle, content: hit.content })),
  })

  const setting = await prisma.aiSetting.findUnique({ where: { workspaceId } })
  const provider = getAiProvider(setting)
  const content = await provider.generate(prompt, {
    system,
    workspaceId,
    kind,
    maxTokens: 300,
    temperature: 0.3,
  })

  await prisma.aiSuggestion.create({
    data: {
      workspaceId,
      conversationId,
      messageId: str(payload, 'messageId') ?? null,
      kind,
      content: content.slice(0, 4000),
      model: `${provider.name}:${setting?.model ?? 'local'}`,
      status: 'READY',
    },
  })
  await publishEvent(workspaceId, 'suggestion.ready', { conversationId, kind })
}

async function dailyMetricsJob(workspaceId: string | null): Promise<void> {
  const workspaces = workspaceId
    ? await prisma.workspace.findMany({ where: { id: workspaceId }, select: { id: true } })
    : await prisma.workspace.findMany({ select: { id: true } })
  const start = new Date()
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000)
  const date = start.toISOString().slice(0, 10)

  for (const workspace of workspaces) {
    const [conversationsCreated, messagesInbound, messagesOutbound, resolvedCount, conversations] = await Promise.all([
      prisma.conversation.count({ where: { workspaceId: workspace.id, createdAt: { gte: start, lt: end } } }),
      prisma.message.count({ where: { workspaceId: workspace.id, direction: 'INBOUND', createdAt: { gte: start, lt: end } } }),
      prisma.message.count({ where: { workspaceId: workspace.id, direction: 'OUTBOUND', createdAt: { gte: start, lt: end } } }),
      prisma.conversation.count({ where: { workspaceId: workspace.id, resolvedAt: { gte: start, lt: end } } }),
      prisma.conversation.findMany({
        where: { workspaceId: workspace.id, createdAt: { gte: start, lt: end } },
        select: { integration: { select: { channel: true } } },
      }),
    ])
    const byChannel: Record<string, number> = {}
    for (const row of conversations) {
      const channel = row.integration.channel
      byChannel[channel] = (byChannel[channel] ?? 0) + 1
    }
    await prisma.dailyMetric.upsert({
      where: { workspaceId_date: { workspaceId: workspace.id, date } },
      update: { conversationsCreated, messagesInbound, messagesOutbound, resolvedCount, byChannel },
      create: { workspaceId: workspace.id, date, conversationsCreated, messagesInbound, messagesOutbound, resolvedCount, byChannel },
    })
  }
}

async function syncChannelJob(workspaceId: string | null, payload: Payload): Promise<void> {
  const integrationId = str(payload, 'integrationId')
  if (!workspaceId || !integrationId) return
  const integration = await prisma.channelIntegration.findFirst({ where: { id: integrationId, workspaceId } })
  if (!integration) return
  const adapter = getAdapter(integration.channel)
  if (!adapter?.healthCheck) return
  const result = await adapter.healthCheck(await toSnapshot(integration))
  await prisma.channelIntegration.update({
    where: { id: integration.id },
    data: {
      status: result.ok ? 'CONNECTED' : 'ERROR',
      lastError: result.ok ? null : (result.detail ?? 'Error desconocido').slice(0, 500),
      healthCheckedAt: new Date(),
      lastSyncedAt: new Date(),
    },
  })
}

async function execute(job: {
  id: string
  workspaceId: string | null
  kind: string
  payload: unknown
}): Promise<void> {
  const payload: Payload =
    job.payload !== null && typeof job.payload === 'object' && !Array.isArray(job.payload)
      ? (job.payload as Payload)
      : {}

  switch (job.kind) {
    case 'SEND_MESSAGE':
      await sendMessageJob(payload)
      break
    case 'AI_SUGGESTION':
      await aiSuggestionJob(job, payload)
      break
    case 'INDEX_ARTICLE': {
      const articleId = str(payload, 'articleId')
      if (articleId && job.workspaceId) await indexArticle(articleId, job.workspaceId)
      break
    }
    case 'DAILY_METRICS':
      await dailyMetricsJob(job.workspaceId)
      break
    case 'SYNC_CHANNEL':
      await syncChannelJob(job.workspaceId, payload)
      break
    case 'WEBHOOK_DELIVERY': {
      const deliveryId = str(payload, 'deliveryId')
      // deliverWebhook ya registra attempts/estado en WebhookDelivery.
      if (deliveryId) await deliverWebhook(deliveryId)
      break
    }
    default:
      throw new Error(`Tipo de job desconocido: ${job.kind}`)
  }
}

/** Procesa hasta `limit` trabajos. Devuelve cuántos terminaron correctamente. */
export async function processJobs(limit = 20): Promise<number> {
  let done = 0
  for (let index = 0; index < limit; index += 1) {
    const id = await claimJob()
    if (!id) break
    const job = await prisma.job.findUnique({ where: { id } })
    if (!job) break
    try {
      await execute(job)
      await prisma.job.update({
        where: { id },
        data: { status: 'SUCCEEDED', lockedAt: null, lockedBy: null, lastError: null },
      })
      done += 1
    } catch (error) {
      const attempts = job.attempts + 1
      const dead = attempts >= job.maxAttempts
      const delay = Math.min(2 ** attempts * 30_000, 24 * 60 * 60 * 1000)
      await prisma.job.update({
        where: { id },
        data: {
          status: dead ? 'DEAD' : 'PENDING',
          attempts,
          runAt: new Date(Date.now() + delay),
          lockedAt: null,
          lockedBy: null,
          lastError: (error instanceof Error ? error.message : 'Error desconocido').slice(0, 500),
        },
      })
    }
  }
  return done
}
