import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { createPipeline, ensureDefaultPipeline, pipelineCreateSchema } from '@/services/crm'

export const GET = withErrors(async (_req: Request) => {
  const session = await requireUser()
  const pipeline = await ensureDefaultPipeline(session.workspaceId)
  return apiOk(pipeline)
})

export const POST = withErrors(async (req: Request) => {
  const session = await requireUser()
  const input = await readJson(req, pipelineCreateSchema)
  const pipeline = await createPipeline(session.workspaceId, { ...input, name: input.name ?? 'Ventas' })
  return apiOk(pipeline, { status: 201 })
})
