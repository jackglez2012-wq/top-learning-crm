import { withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { markConversationRead } from '@/services/conversations'

type RouteContext = { params: Promise<{ id: string }> }

export const POST = withErrors(async (_req: Request, ctx: RouteContext) => {
  const session = await requireUser()
  const { id } = await ctx.params
  const result = await markConversationRead(session.workspaceId, id)
  return apiOk(result)
})
