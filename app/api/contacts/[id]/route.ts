import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiError, apiOk } from '@/lib/utils'
import { contactUpdateSchema, deleteContact, getContact, updateContact } from '@/services/crm'

type Context = { params: Promise<{ id: string }> }

export const GET = withErrors(async (_req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  const contact = await getContact(session.workspaceId, id)
  if (!contact) return apiError('NOT_FOUND', 'Contacto no encontrado', 404)
  return apiOk(contact)
})

export const PATCH = withErrors(async (req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  const input = await readJson(req, contactUpdateSchema)
  const contact = await updateContact(session.workspaceId, id, input)
  return apiOk(contact)
})

export const DELETE = withErrors(async (_req: Request, { params }: Context) => {
  const session = await requireUser()
  const { id } = await params
  await deleteContact(session.workspaceId, id)
  return apiOk({ id })
})
