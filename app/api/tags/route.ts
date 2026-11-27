import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { createTag, deleteTag, listTags, tagCreateSchema } from '@/services/crm'

const idSchema = z.object({ id: z.string().min(1) })

export const GET = withErrors(async (_req: Request) => {
  const session = await requireUser()
  return apiOk(await listTags(session.workspaceId))
})

export const POST = withErrors(async (req: Request) => {
  const session = await requireUser()
  const input = await readJson(req, tagCreateSchema)
  return apiOk(await createTag(session.workspaceId, { ...input, color: input.color ?? '#F97316' }), { status: 201 })
})

/** DELETE /api/tags?id=<tagId> (el catálogo no expone una ruta [id]). */
export const DELETE = withErrors(async (req: Request) => {
  const session = await requireUser()
  const url = new URL(req.url)
  const { id } = idSchema.parse({ id: url.searchParams.get('id') ?? '' })
  await deleteTag(session.workspaceId, id)
  return apiOk({ id })
})
