import { z } from 'zod'
import { withErrors, readJson } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiError, apiOk } from '@/lib/utils'

const statusSchema = z.object({
  status: z.enum(['ACCEPTED', 'DISCARDED']),
})

type Context = { params: Promise<{ id: string }> }

export const PATCH = withErrors(async (request: Request, context: Context) => {
  const session = await requireUser()
  const { id } = await context.params
  const input = await readJson(request, statusSchema)

  const existing = await prisma.aiSuggestion.findFirst({
    where: { id, workspaceId: session.workspaceId },
    select: { id: true },
  })
  if (!existing) return apiError('NOT_FOUND', 'Sugerencia no encontrada', 404)

  const suggestion = await prisma.aiSuggestion.update({
    where: { id },
    data: { status: input.status },
  })
  await prisma.auditLog.create({
    data: {
      workspaceId: session.workspaceId,
      actorId: session.userId,
      action: 'ai.suggestion.status',
      targetType: 'AiSuggestion',
      targetId: id,
      metadata: { status: input.status },
    },
  })
  return apiOk(suggestion)
})
