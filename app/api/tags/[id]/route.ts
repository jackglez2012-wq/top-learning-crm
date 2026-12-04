import { z } from 'zod'
import { HttpError, readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiOk } from '@/lib/utils'
import { deleteTag } from '@/services/crm'

type Context = { params: Promise<{ id: string }> }

const tagUpdateSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(60).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color no válido')
    .optional(),
})

export const PATCH = withErrors(async (request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const input = await readJson(request, tagUpdateSchema)

  const existing = await prisma.tag.findFirst({
    where: { id, workspaceId: session.workspaceId },
    select: { id: true },
  })
  if (!existing) throw new HttpError(404, 'Etiqueta no encontrada', 'NOT_FOUND')

  if (input.name) {
    const duplicate = await prisma.tag.findFirst({
      where: { workspaceId: session.workspaceId, name: input.name, id: { not: id } },
      select: { id: true },
    })
    if (duplicate) throw new HttpError(409, 'Ya existe una etiqueta con ese nombre', 'CONFLICT')
  }

  const tag = await prisma.tag.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
    },
    include: { _count: { select: { contacts: true, conversations: true } } },
  })
  return apiOk(tag)
})

export const DELETE = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  await deleteTag(session.workspaceId, id)
  return apiOk({ id })
})
