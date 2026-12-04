import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { MESSAGE_ORIGINS } from '@/lib/constants'
import { apiOk } from '@/lib/utils'
import { createOutboundMessage, listMessages } from '@/services/messages'

const postSchema = z.object({
  body: z.string().trim().min(1, 'Escribe un mensaje').max(5000),
  isInternal: z.boolean().default(false),
  origin: z.enum(MESSAGE_ORIGINS).default('HUMAN'),
})

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(100),
  cursor: z.coerce.number().int().min(0).default(0),
})

type RouteContext = { params: Promise<{ id: string }> }

export const GET = withErrors(async (req: Request, ctx: RouteContext) => {
  const session = await requireUser()
  const { id } = await ctx.params

  const raw: Record<string, string> = {}
  for (const [key, value] of new URL(req.url).searchParams) {
    if (value !== '') raw[key] = value
  }
  const query = querySchema.parse(raw)

  const result = await listMessages({
    workspaceId: session.workspaceId,
    conversationId: id,
    ...query,
  })
  return apiOk(result)
})

export const POST = withErrors(async (req: Request, ctx: RouteContext) => {
  const session = await requireUser()
  const { id } = await ctx.params
  const body = await readJson(req, postSchema)

  const message = await createOutboundMessage({
    workspaceId: session.workspaceId,
    conversationId: id,
    senderId: session.userId,
    body: body.body,
    isInternal: body.isInternal ?? false,
    origin: body.origin,
  })
  return apiOk(message)
})
