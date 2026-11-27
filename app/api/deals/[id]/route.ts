import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiError, apiOk } from '@/lib/utils'
import { dealUpdateSchema, deleteDeal, getDeal, moveDeal, updateDeal } from '@/services/crm'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  const deal = await getDeal(session.workspaceId, id)
  if (!deal) return apiError('NOT_FOUND', 'Negocio no encontrado', 404)
  return apiOk(deal)
})

export const PATCH = withErrors(async (req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  const input = await readJson(req, dealUpdateSchema)
  // Un PATCH que sólo cambia la etapa equivale a mover la tarjeta en el kanban.
  const keys = Object.keys(input)
  const deal =
    keys.length === 1 && typeof input.stageId === 'string'
      ? await moveDeal(session.workspaceId, id, input.stageId)
      : await updateDeal(session.workspaceId, id, input)
  return apiOk(deal)
})

export const DELETE = withErrors(async (_req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  await deleteDeal(session.workspaceId, id)
  return apiOk({ id })
})
