import { z } from 'zod'
import { withErrors, readJson } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiError, apiOk } from '@/lib/utils'
import { chatWithAssistant, conversationAiAction, improveText } from '@/lib/ai/assistant'
import type { SuggestionKind } from '@/lib/ai/prompts'

export const runtime = 'nodejs'
export const maxDuration = 60

const assistantSchema = z.object({
  action: z.enum(['chat', 'suggest-reply', 'summarize', 'classify', 'improve-text']).default('chat'),
  message: z.string().trim().min(1).max(2000).optional(),
  text: z.string().trim().min(1).max(4000).optional(),
  conversationId: z.string().min(1).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(2000),
      }),
    )
    .max(10)
    .optional(),
})

const ACTION_KIND: Record<string, Exclude<SuggestionKind, 'IMPROVE'>> = {
  'suggest-reply': 'REPLY',
  summarize: 'SUMMARY',
  classify: 'CLASSIFICATION',
}

/** IA síncrona (estilo Chatwoot Captain): chatbot interno y acciones sobre la conversación/borrador. */
export const POST = withErrors(async (request: Request) => {
  const session = await requireUser()
  const input = await readJson(request, assistantSchema)

  if (input.action === 'chat') {
    if (!input.message) return apiError('BAD_REQUEST', 'Escribe un mensaje para el asistente', 400)
    const result = await chatWithAssistant({
      workspaceId: session.workspaceId,
      message: input.message,
      history: input.history,
    })
    return apiOk({ action: input.action, answer: result.answer, provider: result.provider, model: result.model, enabled: result.enabled })
  }

  if (input.action === 'improve-text') {
    if (!input.text) return apiError('BAD_REQUEST', 'Escribe el texto que quieres mejorar', 400)
    const result = await improveText({ workspaceId: session.workspaceId, text: input.text })
    return apiOk({ action: input.action, answer: result.answer, provider: result.provider, model: result.model, enabled: result.enabled })
  }

  // Acciones sobre una conversación
  if (!input.conversationId) return apiError('BAD_REQUEST', 'Falta conversationId', 400)
  const kind = ACTION_KIND[input.action as string] as Exclude<SuggestionKind, 'IMPROVE'> | undefined
  if (!kind) return apiError('BAD_REQUEST', 'Acción no válida', 400)
  try {
    const result = await conversationAiAction({
      workspaceId: session.workspaceId,
      conversationId: input.conversationId,
      kind,
    })

    const suggestion = await prisma.aiSuggestion.create({
      data: {
        workspaceId: session.workspaceId,
        conversationId: input.conversationId,
        kind: result.kind,
        content: result.answer.slice(0, 4000),
        model: `${result.provider}:${result.model}`,
        status: 'READY',
      },
      select: { id: true },
    })

    return apiOk({
      action: input.action,
      answer: result.answer,
      provider: result.provider,
      model: result.model,
      enabled: result.enabled,
      kind: result.kind,
      suggestionId: suggestion.id,
    })
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_FOUND') {
      return apiError('NOT_FOUND', 'Conversación no encontrada', 404)
    }
    throw error
  }
})
