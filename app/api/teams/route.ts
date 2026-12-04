import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { createTeam, listTeams, teamCreateSchema } from '@/services/teams'

export const GET = withErrors(async (_request: Request) => {
  const session = await requireAdmin()
  return apiOk(await listTeams(session.workspaceId))
})

export const POST = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const input = await readJson(request, teamCreateSchema)
  return apiOk(await createTeam(session.workspaceId, input.name, input.description ?? undefined), { status: 201 })
})
