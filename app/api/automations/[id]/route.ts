import { HttpError, readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { automationUpdateSchema, deleteAutomation, getAutomation, updateAutomation } from '@/services/automations'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const automation = await getAutomation(session.workspaceId, id)
  if (!automation) throw new HttpError(404, 'Regla no encontrada', 'NOT_FOUND')
  return apiOk(automation)
})

export const PATCH = withErrors(async (request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const input = await readJson(request, automationUpdateSchema)
  return apiOk(await updateAutomation(session.workspaceId, id, input))
})

export const DELETE = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  await deleteAutomation(session.workspaceId, id)
  return apiOk({ id })
})
