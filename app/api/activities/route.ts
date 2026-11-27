import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { activityCreateSchema, createActivity, listActivities } from '@/services/crm'

const filtersSchema = z.object({
  contactId: z.string().min(1).optional(),
  companyId: z.string().min(1).optional(),
  dealId: z.string().min(1).optional(),
})

export const GET = withErrors(async (req: Request) => {
  const session = await requireUser()
  const url = new URL(req.url)
  const filters = filtersSchema.parse({
    contactId: url.searchParams.get('contactId') ?? undefined,
    companyId: url.searchParams.get('companyId') ?? undefined,
    dealId: url.searchParams.get('dealId') ?? undefined,
  })
  return apiOk(await listActivities(session.workspaceId, filters))
})

export const POST = withErrors(async (req: Request) => {
  const session = await requireUser()
  const input = await readJson(req, activityCreateSchema)
  const activity = await createActivity(session.workspaceId, session.userId, { ...input, type: input.type ?? 'NOTE' })
  return apiOk(activity, { status: 201 })
})
