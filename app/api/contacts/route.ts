import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { contactCreateSchema, createContact, listContacts } from '@/services/crm'

const filtersSchema = z.object({
  search: z.string().trim().max(200).optional(),
  tagId: z.string().min(1).optional(),
  duplicate: z.enum(['email', 'phone']).optional(),
  value: z.string().trim().max(200).optional(),
  excludeId: z.string().min(1).optional(),
})

export const GET = withErrors(async (req: Request) => {
  const session = await requireUser()
  const url = new URL(req.url)
  const filters = filtersSchema.parse({
    search: url.searchParams.get('search') || undefined,
    tagId: url.searchParams.get('tagId') || undefined,
    duplicate: url.searchParams.get('duplicate') || undefined,
    value: url.searchParams.get('value') || undefined,
    excludeId: url.searchParams.get('excludeId') || undefined,
  })
  return apiOk(await listContacts(session.workspaceId, filters))
})

export const POST = withErrors(async (req: Request) => {
  const session = await requireUser()
  const input = await readJson(req, contactCreateSchema)
  const contact = await createContact(session.workspaceId, input)
  return apiOk(contact, { status: 201 })
})
