import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { addMember, listTeamMembers, removeMember, teamMemberCreateSchema } from '@/services/teams'

type Context = { params: Promise<{ id: string }> }

const userIdSchema = z.object({ userId: z.string().min(1, 'Indica el usuario') })

export const GET = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  return apiOk(await listTeamMembers(session.workspaceId, id))
})

export const POST = withErrors(async (request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const input = await readJson(request, teamMemberCreateSchema)
  return apiOk(await addMember(session.workspaceId, id, input.userId, input.role ?? 'MEMBER'), { status: 201 })
})

export const DELETE = withErrors(async (request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const url = new URL(request.url)
  const { userId } = userIdSchema.parse({ userId: url.searchParams.get('userId') ?? '' })
  await removeMember(session.workspaceId, id, userId)
  return apiOk({ id, userId })
})
