import { withErrors, readJson } from '@/lib/api'
import { requireAdmin, requireUser } from '@/lib/auth'
import { apiError, apiOk } from '@/lib/utils'
import { collectionUpdateSchema, deleteCollection, getCollection, updateCollection } from '@/services/help'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_request: Request, context: Context) => {
  const session = await requireUser()
  const { id } = await context.params
  const collection = await getCollection(session.workspaceId, id)
  if (!collection) return apiError('NOT_FOUND', 'Colección no encontrada', 404)
  return apiOk(collection)
})

export const PATCH = withErrors(async (request: Request, context: Context) => {
  const session = await requireAdmin()
  const { id } = await context.params
  const input = await readJson(request, collectionUpdateSchema)
  const collection = await updateCollection(session.workspaceId, id, input)
  return apiOk(collection)
})

export const DELETE = withErrors(async (_request: Request, context: Context) => {
  const session = await requireAdmin()
  const { id } = await context.params
  await deleteCollection(session.workspaceId, id)
  return apiOk({ deleted: true })
})
