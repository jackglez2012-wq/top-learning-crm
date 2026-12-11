/**
 * Funciones de IA estilo Chatwoot Captain, síncronas y bajo demanda:
 * - chatbot interno del CRM (responde con contexto del workspace + help center)
 * - sugerir respuesta / resumir / clasificar una conversación
 * - mejorar el texto que el agente está escribiendo
 * Siempre degradan al proveedor local si la IA externa falla.
 */
import { prisma } from '@/lib/db'
import { getAiProvider, KeywordProvider, resolveAiConfig, type AiProviderSetting } from '@/lib/ai/provider'
import { buildSuggestionPrompt, type SuggestionKind } from '@/lib/ai/prompts'
import { searchKnowledge } from '@/lib/ai/rag'

export interface AssistantResult {
  answer: string
  provider: string
  model: string
  enabled: boolean
}

export interface ChatMessageInput {
  role: 'user' | 'assistant'
  content: string
}

async function getSetting(workspaceId: string): Promise<AiProviderSetting | null> {
  const setting = await prisma.aiSetting.findUnique({ where: { workspaceId } })
  if (!setting) return null
  return { enabled: setting.enabled, provider: setting.provider, model: setting.model, features: setting.features }
}

async function generateWithFallback(args: {
  workspaceId: string
  prompt: string
  system: string
  maxTokens?: number
  fallbackText?: string
}): Promise<AssistantResult> {
  const setting = await getSetting(args.workspaceId)
  const config = resolveAiConfig(setting)
  const provider = getAiProvider(setting)

  try {
    const answer = await provider.generate(args.prompt, {
      system: args.system,
      workspaceId: args.workspaceId,
      maxTokens: args.maxTokens ?? 800,
      temperature: 0.4,
    })
    if (answer.trim()) {
      return { answer: answer.trim(), provider: provider.name, model: config.model, enabled: config.enabled }
    }
  } catch {
    // Cae al fallback local: la demo nunca debe romperse por la IA externa.
  }

  if (args.fallbackText !== undefined) {
    return { answer: args.fallbackText, provider: 'keyword', model: config.model, enabled: config.enabled }
  }
  const local = new KeywordProvider()
  const answer = await local.generate(args.prompt, { workspaceId: args.workspaceId })
  return { answer, provider: 'keyword', model: config.model, enabled: config.enabled }
}

export async function getWorkspaceContext(workspaceId: string): Promise<string> {
  const [contacts, open, pending, resolved, dealsOpen, recent, articles] = await Promise.all([
    prisma.contact.count({ where: { workspaceId } }),
    prisma.conversation.count({ where: { workspaceId, status: 'OPEN' } }),
    prisma.conversation.count({ where: { workspaceId, status: 'PENDING' } }),
    prisma.conversation.count({ where: { workspaceId, status: 'RESOLVED' } }),
    prisma.deal.count({ where: { workspaceId, status: 'OPEN' } }),
    prisma.conversation.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: {
        subject: true,
        status: true,
        priority: true,
        contact: { select: { name: true } },
        integration: { select: { channel: true } },
      },
    }),
    prisma.article.findMany({
      where: { workspaceId, status: 'PUBLISHED' },
      select: { title: true },
      take: 10,
    }),
  ])

  const recentText = recent
    .map((c) => `- ${c.contact.name} (${c.integration.channel}, ${c.status}${c.subject ? `, "${c.subject}"` : ''})`)
    .join('\n')

  return [
    `Contactos: ${contacts}`,
    `Conversaciones abiertas: ${open}, pendientes: ${pending}, resueltas: ${resolved}`,
    `Negocios abiertos en pipeline: ${dealsOpen}`,
    'Conversaciones recientes:',
    recentText || '(sin conversaciones todavía)',
    'Artículos del centro de ayuda:',
    articles.map((a) => `- ${a.title}`).join('\n') || '(sin artículos)',
  ].join('\n')
}

/** Chatbot interno del CRM: responde preguntas del equipo con contexto real. */
export async function chatWithAssistant(args: {
  workspaceId: string
  message: string
  history?: ChatMessageInput[]
}): Promise<AssistantResult> {
  const [context, hits] = await Promise.all([
    getWorkspaceContext(args.workspaceId),
    searchKnowledge(args.workspaceId, args.message, 4).catch(() => []),
  ])

  const knowledge = hits
    .map((hit, index) => `[${index + 1}] ${hit.articleTitle}: ${hit.content.slice(0, 400)}`)
    .join('\n')

  const system = [
    'Eres el asistente IA interno de Top Learning CRM (inspirado en Chatwoot Captain).',
    'Ayudas al equipo a usar el CRM: bandeja, contactos, pipeline, equipos, etiquetas, automatizaciones, integraciones (Telegram, WhatsApp, n8n) y centro de ayuda.',
    'Responde en español, breve y accionable. Usa los datos del workspace cuando pregunten por cantidades o estado.',
    'No inventes datos que no estén en el contexto. Si falta información, dilo y sugiere el siguiente paso.',
    '',
    'Contexto del workspace:',
    context,
    '',
    'Base de conocimiento:',
    knowledge || '(sin fragmentos relevantes)',
  ].join('\n')

  const historyText = (args.history ?? [])
    .slice(-6)
    .map((item) => `${item.role === 'user' ? 'Agente' : 'Asistente'}: ${item.content.slice(0, 600)}`)
    .join('\n')

  const prompt = [historyText, `Agente: ${args.message}`, '', 'Tu respuesta:'].filter(Boolean).join('\n')

  return generateWithFallback({ workspaceId: args.workspaceId, prompt, system, maxTokens: 900 })
}

/** Sugerir respuesta / resumir / clasificar / etiquetas / sentimiento de una conversación. */
export async function conversationAiAction(args: {
  workspaceId: string
  conversationId: string
  kind: Exclude<SuggestionKind, 'IMPROVE'>
}): Promise<AssistantResult & { kind: SuggestionKind }> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: args.conversationId, workspaceId: args.workspaceId },
    include: { integration: { select: { channel: true } } },
  })
  if (!conversation) throw new Error('NOT_FOUND')

  const messagesDesc = await prisma.message.findMany({
    where: { conversationId: args.conversationId, isInternal: false },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { direction: true, body: true },
  })
  const lastBody = messagesDesc[0]?.body ?? conversation.subject ?? ''
  const hits = await searchKnowledge(args.workspaceId, lastBody, 4).catch(() => [])

  const { system, prompt } = buildSuggestionPrompt({
    kind: args.kind,
    conversation: {
      subject: conversation.subject,
      status: conversation.status,
      channel: conversation.integration?.channel,
    },
    messages: messagesDesc.reverse(),
    knowledge: hits.map((hit) => ({ title: hit.articleTitle, content: hit.content })),
  })

  const result = await generateWithFallback({
    workspaceId: args.workspaceId,
    prompt,
    system,
    maxTokens: 800,
  })
  return { ...result, kind: args.kind }
}

/** Mejora ortografía y tono del borrador del agente (sin enviarlo). */
export async function improveText(args: { workspaceId: string; text: string }): Promise<AssistantResult> {
  const system =
    'Eres un asistente de redacción para agentes de soporte. Mejora el texto: corrige ortografía y puntuación, hazlo cordial, claro y breve, en español. Conserva el significado y los datos (nombres, fechas, precios). Devuelve solo el texto mejorado, sin comillas ni explicaciones.'
  return generateWithFallback({
    workspaceId: args.workspaceId,
    prompt: args.text,
    system,
    maxTokens: 700,
    fallbackText: args.text,
  })
}
