import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiError, apiOk } from '@/lib/utils'
import { companyUpdateSchema, deleteCompany, getCompany, updateCompany } from '@/services/crm'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  const company = await getCompany(session.workspaceId, id)
  if (!company) return apiError('NOT_FOUND', 'Empresa no encontrada', 404)
  return apiOk(company)
})

export const PATCH = withErrors(async (req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  const input = await readJson(req, companyUpdateSchema)
  return apiOk(await updateCompany(session.workspaceId, id, input))
})

export const DELETE = withErrors(async (_req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  await deleteCompany(session.workspaceId, id)
  return apiOk({ id })
})
