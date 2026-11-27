import { withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { testIntegration } from '@/services/integrations'

interface RouteContext {
  params: Promise<{ id: string }>
}

/** Ejecuta healthCheck() del adapter y persiste status / lastError / healthCheckedAt. */
export const POST = withErrors(async (_request: Request, { params }: RouteContext) => {
  const session = await requireAdmin()
  const { id } = await params
  return apiOk(await testIntegration(session.workspaceId, id))
})
