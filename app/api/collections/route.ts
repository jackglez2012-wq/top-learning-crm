import { withErrors, readJson } from '@/lib/api'
import { requireAdmin, requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { collectionCreateSchema, createCollection, listCollections } from '@/services/help'

export const GET = withErrors(async (_request: Request) => {
  const session = await requireUser()
  return apiOk(await listCollections(session.workspaceId))
})

export const POST = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const input = await readJson(request, collectionCreateSchema)
  const collection = await createCollection(session.workspaceId, { ...input, position: input.position ?? 0 })
  return apiOk(collection, { status: 201 })
})
