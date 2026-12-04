import { withErrors } from '@/lib/api'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiOk } from '@/lib/utils'

/**
 * Opciones para los selectores de la bandeja. Se expone aquí para que un agente
 * (no administrador) también pueda ver equipos y compañeros del workspace.
 */
export const GET = withErrors(async () => {
  const session = await requireUser()
  const [teams, agents] = await Promise.all([
    prisma.team.findMany({
      where: { workspaceId: session.workspaceId },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.user.findMany({
      where: {
        isActive: true,
        memberships: { some: { workspaceId: session.workspaceId, isActive: true } },
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
  ])
  return apiOk({ teams, agents })
})
