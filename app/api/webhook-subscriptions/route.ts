import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import {
  createWebhookSubscription,
  listWebhookSubscriptions,
  webhookSubscriptionCreateSchema,
} from '@/services/webhooks'

export const GET = withErrors(async (_request: Request) => {
  const session = await requireAdmin()
  return apiOk(await listWebhookSubscriptions(session.workspaceId))
})

/** Devuelve el secreto en claro SOLAMENTE en esta respuesta. */
export const POST = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const input = await readJson(request, webhookSubscriptionCreateSchema)
  const result = await createWebhookSubscription(session.workspaceId, { ...input, enabled: input.enabled ?? true })
  return apiOk({ ...result.subscription, secret: result.secret }, { status: 201 })
})
