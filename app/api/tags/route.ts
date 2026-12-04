import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireAdmin, requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { createTag, deleteTag, listTags, tagCreateSchema } from '@/services/crm'

const idSchema = z.object({ id: z.string().min(1) })

/** GET sigue abierto a cualquier usuario para que el inbox pueda filtrar por etiquetas. */
export const GET = withErrors(async (_req: Request) => {
  const session = await requireUser()
  return apiOk(await listTags(session.workspaceId))
})

export const POST = withErrors(async (req: Request) => {
  const session = await requireAdmin()
  const input = await readJson(req, tagCreateSchema)
  return apiOk(await createTag(session.workspaceId, { ...input, color: input.color ?? '#0866FF' }), { status: 201 })
})

/** DELETE /api/tags?id=<tagId> (se conserva además de /api/tags/[id]). */
export const DELETE = withErrors(async (req: Request) => {
  const session = await requireAdmin()
  const url = new URL(req.url)
  const { id } = idSchema.parse({ id: url.searchParams.get('id') ?? '' })
  await deleteTag(session.workspaceId, id)
  return apiOk({ id })
})
