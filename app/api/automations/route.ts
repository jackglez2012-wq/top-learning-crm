import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { automationCreateSchema, createAutomation, listAutomations } from '@/services/automations'

export const GET = withErrors(async (_request: Request) => {
  const session = await requireAdmin()
  return apiOk(await listAutomations(session.workspaceId))
})

export const POST = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const input = await readJson(request, automationCreateSchema)
  return apiOk(
    await createAutomation(session.workspaceId, {
      ...input,
      enabled: input.enabled ?? true,
      trigger: input.trigger ?? 'MESSAGE_CREATED',
      conditions: input.conditions ?? {},
      config: input.config ?? {},
    }),
    { status: 201 },
  )
})
