import { z } from 'zod'
import { HttpError, readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { CONVERSATION_MODES, CONVERSATION_STATUSES, PRIORITIES } from '@/lib/constants'
import { apiOk } from '@/lib/utils'
import { getConversation, updateConversation } from '@/services/conversations'

const patchSchema = z.object({
  mode: z.enum(CONVERSATION_MODES).optional(),
  teamId: z.string().min(1).nullable().optional(),
  status: z.enum(CONVERSATION_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  assigneeId: z.string().min(1).nullable().optional(),
  subject: z.string().max(200).nullable().optional(),
})

type RouteContext = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_req: Request, ctx: RouteContext) => {
  const session = await requireUser()
  const { id } = await ctx.params
  const conversation = await getConversation(session.workspaceId, id)
  if (!conversation) throw new HttpError(404, 'Conversación no encontrada', 'NOT_FOUND')
  return apiOk(conversation)
})

export const PATCH = withErrors(async (req: Request, ctx: RouteContext) => {
  const session = await requireUser()
  const { id } = await ctx.params
  const body = await readJson(req, patchSchema)
  const conversation = await updateConversation({
    workspaceId: session.workspaceId,
    id,
    ...body,
  })
  return apiOk(conversation)
})
