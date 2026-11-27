import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { addConversationTag, removeConversationTag } from '@/services/conversations'

const bodySchema = z.object({ tagId: z.string().min(1) })

type RouteContext = { params: Promise<{ id: string }> }

export const POST = withErrors(async (req: Request, ctx: RouteContext) => {
  const session = await requireUser()
  const { id } = await ctx.params
  const { tagId } = await readJson(req, bodySchema)
  const tag = await addConversationTag({
    workspaceId: session.workspaceId,
    conversationId: id,
    tagId,
  })
  return apiOk(tag)
})

export const DELETE = withErrors(async (req: Request, ctx: RouteContext) => {
  const session = await requireUser()
  const { id } = await ctx.params
  const { tagId } = await readJson(req, bodySchema)
  const tag = await removeConversationTag({
    workspaceId: session.workspaceId,
    conversationId: id,
    tagId,
  })
  return apiOk(tag)
})
