import { z } from 'zod'
import { withErrors, readJson } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiError, apiOk } from '@/lib/utils'
import { ROLES } from '@/lib/constants'

const patchSchema = z
  .object({
    role: z.enum(ROLES).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => value.role !== undefined || value.isActive !== undefined, {
    message: 'Indica role o isActive',
  })

type Context = { params: Promise<{ id: string }> }

async function findMembership(workspaceId: string, id: string) {
  return prisma.membership.findFirst({
    where: { id, workspaceId },
    select: { id: true, role: true, isActive: true, userId: true },
  })
}

async function wouldRemoveLastOwner(workspaceId: string, currentRole: string, nextRole: string | undefined, nextActive: boolean | undefined) {
  if (currentRole !== 'OWNER') return false
  if (nextRole === 'OWNER' && nextActive !== false) return false
  const owners = await prisma.membership.count({ where: { workspaceId, role: 'OWNER', isActive: true } })
  return owners <= 1
}

export const PATCH = withErrors(async (request: Request, context: Context) => {
  const session = await requireAdmin()
  const { id } = await context.params
  const input = await readJson(request, patchSchema)

  const existing = await findMembership(session.workspaceId, id)
  if (!existing) return apiError('NOT_FOUND', 'Miembro no encontrado', 404)
  if (await wouldRemoveLastOwner(session.workspaceId, existing.role, input.role, input.isActive)) {
    return apiError('LAST_OWNER', 'Debe existir al menos un propietario activo', 409)
  }

  const membership = await prisma.membership.update({
    where: { id },
    data: { role: input.role ?? existing.role, isActive: input.isActive ?? existing.isActive },
  })
  await prisma.auditLog.create({
    data: {
      workspaceId: session.workspaceId,
      actorId: session.userId,
      action: 'member.updated',
      targetType: 'Membership',
      targetId: id,
      metadata: { role: input.role ?? null, isActive: input.isActive ?? null },
    },
  })
  return apiOk(membership)
})

export const DELETE = withErrors(async (_request: Request, context: Context) => {
  const session = await requireAdmin()
  const { id } = await context.params

  const existing = await findMembership(session.workspaceId, id)
  if (!existing) return apiError('NOT_FOUND', 'Miembro no encontrado', 404)
  if (await wouldRemoveLastOwner(session.workspaceId, existing.role, undefined, false)) {
    return apiError('LAST_OWNER', 'Debe existir al menos un propietario activo', 409)
  }

  await prisma.membership.delete({ where: { id } })
  await prisma.auditLog.create({
    data: {
      workspaceId: session.workspaceId,
      actorId: session.userId,
      action: 'member.removed',
      targetType: 'Membership',
      targetId: id,
      metadata: {},
    },
  })
  return apiOk({ deleted: true })
})
