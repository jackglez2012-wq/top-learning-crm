import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { createDeal, dealCreateSchema, ensureDefaultPipeline, listDeals } from '@/services/crm'

export const GET = withErrors(async (_req: Request) => {
  const session = await requireUser()
  const pipeline = await ensureDefaultPipeline(session.workspaceId)
  const deals = await listDeals(session.workspaceId)
  return apiOk({ pipeline, stages: pipeline.stages, deals })
})

export const POST = withErrors(async (req: Request) => {
  const session = await requireUser()
  const input = await readJson(req, dealCreateSchema)
  const deal = await createDeal(session.workspaceId, { ...input, status: input.status ?? 'OPEN', currency: input.currency ?? 'MXN' })
  return apiOk(deal, { status: 201 })
})
