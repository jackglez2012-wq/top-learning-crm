import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiError, apiOk } from '@/lib/utils'
import { deleteTask, getTask, taskUpdateSchema, updateTask } from '@/services/crm'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  const task = await getTask(session.workspaceId, id)
  if (!task) return apiError('NOT_FOUND', 'Tarea no encontrada', 404)
  return apiOk(task)
})

export const PATCH = withErrors(async (req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  const input = await readJson(req, taskUpdateSchema)
  return apiOk(await updateTask(session.workspaceId, id, input))
})

export const DELETE = withErrors(async (_req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  await deleteTask(session.workspaceId, id)
  return apiOk({ id })
})
