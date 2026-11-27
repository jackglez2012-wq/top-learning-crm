import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { CHANNEL_STATUSES } from '@/lib/constants'
import { apiOk } from '@/lib/utils'
import { deleteIntegration, getIntegration, updateIntegration } from '@/services/integrations'

interface RouteContext {
  params: Promise<{ id: string }>
}

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  identifier: z.string().trim().min(1).max(200).optional(),
  credentials: z.record(z.string()).optional(),
  config: z.record(z.unknown()).optional(),
  status: z.enum(CHANNEL_STATUSES).optional(),
})

export const GET = withErrors(async (_request: Request, { params }: RouteContext) => {
  const session = await requireAdmin()
  const { id } = await params
  return apiOk(await getIntegration(session.workspaceId, id))
})

export const PATCH = withErrors(async (request: Request, { params }: RouteContext) => {
  const session = await requireAdmin()
  const { id } = await params
  const patch = await readJson(request, patchSchema)
  return apiOk(await updateIntegration(session.workspaceId, id, patch))
})

export const DELETE = withErrors(async (_request: Request, { params }: RouteContext) => {
  const session = await requireAdmin()
  const { id } = await params
  await deleteIntegration(session.workspaceId, id)
  return apiOk({ deleted: true })
})
