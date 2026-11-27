import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { MESSAGE_STATUSES } from '@/lib/constants'
import { apiOk } from '@/lib/utils'
import { deleteMessage, updateMessage } from '@/services/messages'

const patchSchema = z.object({
  status: z.enum(MESSAGE_STATUSES).optional(),
  error: z.string().max(1000).nullable().optional(),
})

type RouteContext = { params: Promise<{ id: string }> }

export const PATCH = withErrors(async (req: Request, ctx: RouteContext) => {
  const session = await requireAdmin()
  const { id } = await ctx.params
  const body = await readJson(req, patchSchema)
  const message = await updateMessage({
    workspaceId: session.workspaceId,
    id,
    ...body,
  })
  return apiOk(message)
})

export const DELETE = withErrors(async (_req: Request, ctx: RouteContext) => {
  const session = await requireAdmin()
  const { id } = await ctx.params
  const result = await deleteMessage(session.workspaceId, id)
  return apiOk(result)
})
