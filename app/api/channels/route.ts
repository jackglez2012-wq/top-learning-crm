import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { CHANNEL_IDS } from '@/lib/constants'
import { apiOk } from '@/lib/utils'
import { createIntegration, listIntegrations } from '@/services/integrations'

const createSchema = z.object({
  channel: z.enum(CHANNEL_IDS),
  name: z.string().trim().min(1).max(80).optional(),
  identifier: z.string().trim().min(1).max(200),
  credentials: z.record(z.string()).optional(),
  config: z.record(z.unknown()).optional(),
})

export const GET = withErrors(async () => {
  const session = await requireAdmin()
  return apiOk(await listIntegrations(session.workspaceId))
})

export const POST = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const input = await readJson(request, createSchema)
  const created = await createIntegration(session.workspaceId, {
    ...input,
    name: input.name ?? '',
  })
  return apiOk(created, { status: 201 })
})
