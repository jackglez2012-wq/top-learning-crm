import { withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { testWebhookSubscription } from '@/services/webhooks'

type Context = { params: Promise<{ id: string }> }

/** Encola un evento `conversation.updated` de prueba firmado hacia la suscripción. */
export const POST = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  return apiOk(await testWebhookSubscription(session.workspaceId, id), { status: 202 })
})
