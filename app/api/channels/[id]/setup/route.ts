import { withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { getSetupForIntegration } from '@/services/integrations'

interface RouteContext {
  params: Promise<{ id: string }>
}

/** Devuelve getSetupInfo(): URL de webhook con token, scopes, campos e instrucciones. */
export const GET = withErrors(async (_request: Request, { params }: RouteContext) => {
  const session = await requireAdmin()
  const { id } = await params
  return apiOk(await getSetupForIntegration(session.workspaceId, id))
})
