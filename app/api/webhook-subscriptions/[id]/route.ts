import { HttpError, readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import {
  deleteWebhookSubscription,
  getWebhookSubscription,
  updateWebhookSubscription,
  webhookSubscriptionUpdateSchema,
} from '@/services/webhooks'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const subscription = await getWebhookSubscription(session.workspaceId, id)
  if (!subscription) throw new HttpError(404, 'Suscripción no encontrada', 'NOT_FOUND')
  return apiOk(subscription)
})

export const PATCH = withErrors(async (request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const input = await readJson(request, webhookSubscriptionUpdateSchema)
  return apiOk(await updateWebhookSubscription(session.workspaceId, id, input))
})

export const DELETE = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  await deleteWebhookSubscription(session.workspaceId, id)
  return apiOk({ id })
})
