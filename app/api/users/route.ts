import { z } from 'zod'
import { withErrors, readJson } from '@/lib/api'
import { hashPassword, requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiError, apiOk } from '@/lib/utils'
import { ROLES } from '@/lib/constants'

const inviteSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100).optional(),
  role: z.enum(ROLES).default('AGENT'),
})

/** Lista usuarios del workspace (para asignaciones) e invita uno nuevo. */
export const GET = withErrors(async (_request: Request) => {
  const session = await requireAdmin()
  const memberships = await prisma.membership.findMany({
    where: { workspaceId: session.workspaceId },
    include: {
      user: { select: { id: true, name: true, email: true, isActive: true, createdAt: true } },
    },
    orderBy: { createdAt: 'asc' },
  })
  return apiOk(memberships.map((membership) => ({ ...membership.user, membershipId: membership.id, role: membership.role, membershipActive: membership.isActive })))
})

export const POST = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const input = await readJson(request, inviteSchema)

  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } })
  if (existing) return apiError('EMAIL_IN_USE', 'Ya existe un usuario con ese correo', 409)

  // No hay proveedor de email en el MVP: se crea con contraseña temporal.
  const passwordHash = await hashPassword(input.password ?? 'Cambiar123!')
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      memberships: {
        create: { workspaceId: session.workspaceId, role: input.role },
      },
    },
    select: { id: true, name: true, email: true, createdAt: true },
  })
  await prisma.auditLog.create({
    data: {
      workspaceId: session.workspaceId,
      actorId: session.userId,
      action: 'member.invited',
      targetType: 'User',
      targetId: user.id,
      metadata: { role: input.role },
    },
  })
  return apiOk(user, { status: 201 })
})
