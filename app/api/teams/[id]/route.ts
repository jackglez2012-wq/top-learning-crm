import { HttpError, readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { deleteTeam, getTeam, updateTeam, teamUpdateSchema } from '@/services/teams'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const team = await getTeam(session.workspaceId, id)
  if (!team) throw new HttpError(404, 'Equipo no encontrado', 'NOT_FOUND')
  return apiOk(team)
})

export const PATCH = withErrors(async (request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const input = await readJson(request, teamUpdateSchema)
  return apiOk(await updateTeam(session.workspaceId, id, input))
})

export const DELETE = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  await deleteTeam(session.workspaceId, id)
  return apiOk({ id })
})
