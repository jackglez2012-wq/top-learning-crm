import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { companyCreateSchema, createCompany, listCompanies } from '@/services/crm'

export const GET = withErrors(async (_req: Request) => {
  const session = await requireUser()
  return apiOk(await listCompanies(session.workspaceId))
})

export const POST = withErrors(async (req: Request) => {
  const session = await requireUser()
  const input = await readJson(req, companyCreateSchema)
  return apiOk(await createCompany(session.workspaceId, input), { status: 201 })
})
