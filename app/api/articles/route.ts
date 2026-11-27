import { withErrors, readJson } from '@/lib/api'
import { requireAdmin, requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { articleCreateSchema, createArticle, listArticles } from '@/services/help'

export const GET = withErrors(async (request: Request) => {
  const session = await requireUser()
  const params = new URL(request.url).searchParams
  const articles = await listArticles(session.workspaceId, {
    status: params.get('status') ?? undefined,
    q: params.get('q') ?? params.get('search') ?? undefined,
    collectionId: params.get('collectionId') ?? undefined,
    locale: params.get('locale') ?? undefined,
  })
  return apiOk(articles)
})

export const POST = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const input = await readJson(request, articleCreateSchema)
  const article = await createArticle(session.workspaceId, session.userId, {
    ...input,
    status: input.status ?? 'DRAFT',
    locale: input.locale ?? 'es',
  })
  return apiOk(article, { status: 201 })
})
