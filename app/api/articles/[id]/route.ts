import { withErrors, readJson } from '@/lib/api'
import { requireAdmin, requireUser } from '@/lib/auth'
import { apiError, apiOk } from '@/lib/utils'
import { articleUpdateSchema, deleteArticle, getArticle, updateArticle } from '@/services/help'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_request: Request, context: Context) => {
  const session = await requireUser()
  const { id } = await context.params
  const article = await getArticle(session.workspaceId, id)
  if (!article) return apiError('NOT_FOUND', 'Artículo no encontrado', 404)
  return apiOk(article)
})

export const PATCH = withErrors(async (request: Request, context: Context) => {
  const session = await requireAdmin()
  const { id } = await context.params
  const input = await readJson(request, articleUpdateSchema)
  const article = await updateArticle(session.workspaceId, id, input)
  return apiOk(article)
})

export const DELETE = withErrors(async (_request: Request, context: Context) => {
  const session = await requireAdmin()
  const { id } = await context.params
  await deleteArticle(session.workspaceId, id)
  return apiOk({ deleted: true })
})
