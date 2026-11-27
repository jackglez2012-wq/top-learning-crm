import { z } from 'zod'
import { withErrors, readJson } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiError, apiOk } from '@/lib/utils'
import { enqueueJob } from '@/lib/jobs/enqueue'
import { SUGGESTION_KINDS } from '@/lib/constants'

const suggestionRequestSchema = z.object({
  conversationId: z.string().min(1),
  kind: z.enum(SUGGESTION_KINDS).default('REPLY'),
})

/** La generación ocurre en un job: la request solo encola y responde rápido. */
export const POST = withErrors(async (request: Request) => {
  const session = await requireUser()
  const input = await readJson(request, suggestionRequestSchema)

  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversationId, workspaceId: session.workspaceId },
    select: { id: true },
  })
  if (!conversation) return apiError('NOT_FOUND', 'Conversación no encontrada', 404)

  const jobId = await enqueueJob({
    workspaceId: session.workspaceId,
    kind: 'AI_SUGGESTION',
    payload: { conversationId: conversation.id, kind: input.kind, requestedBy: session.userId },
    idempotencyKey: `ai:${conversation.id}:${input.kind}`,
  })

  return apiOk({ jobId, kind: input.kind }, { status: 202 })
})
