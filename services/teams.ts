/** Equipos del workspace y sus miembros. Todas las consultas se filtran por workspaceId. */
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { HttpError } from '@/lib/api'
import { TEAM_ROLES } from '@/lib/constants'
import { prisma } from '@/lib/db'

export const teamCreateSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
  description: z.string().trim().max(500).nullish(),
})

export const teamUpdateSchema = teamCreateSchema.partial()

export const teamMemberCreateSchema = z.object({
  userId: z.string().min(1, 'Selecciona un usuario'),
  role: z.enum(TEAM_ROLES).default('MEMBER'),
})

export type TeamCreateInput = z.infer<typeof teamCreateSchema>
export type TeamUpdateInput = z.infer<typeof teamUpdateSchema>
export type TeamMemberCreateInput = z.infer<typeof teamMemberCreateSchema>

const teamInclude = Prisma.validator<Prisma.TeamInclude>()({
  members: {
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  },
  _count: { select: { conversations: true, integrations: true } },
})

export type TeamItem = Prisma.TeamGetPayload<{ include: typeof teamInclude }>

export type TeamMemberItem = {
  id: string
  userId: string
  role: string
  createdAt: Date
  user: { id: string; name: string; email: string }
}

function toMemberItem(member: {
  id: string
  userId: string
  role: string
  createdAt: Date
  user: { id: string; name: string; email: string }
}): TeamMemberItem {
  return member
}

async function assertTeam(workspaceId: string, id: string) {
  const team = await prisma.team.findFirst({ where: { id, workspaceId }, select: { id: true } })
  if (!team) throw new HttpError(404, 'Equipo no encontrado', 'NOT_FOUND')
  return team
}

export async function listTeams(workspaceId: string): Promise<TeamItem[]> {
  return prisma.team.findMany({
    where: { workspaceId },
    include: teamInclude,
    orderBy: { name: 'asc' },
  })
}

export async function getTeam(workspaceId: string, id: string): Promise<TeamItem | null> {
  return prisma.team.findFirst({ where: { id, workspaceId }, include: teamInclude })
}

export async function createTeam(workspaceId: string, name: string, description?: string): Promise<TeamItem> {
  const trimmed = name.trim()
  const existing = await prisma.team.findFirst({ where: { workspaceId, name: trimmed }, select: { id: true } })
  if (existing) throw new HttpError(409, 'Ya existe un equipo con ese nombre', 'CONFLICT')
  return prisma.team.create({
    data: { workspaceId, name: trimmed, description: description?.trim() || null },
    include: teamInclude,
  })
}

export async function updateTeam(
  workspaceId: string,
  id: string,
  input: TeamUpdateInput,
): Promise<TeamItem> {
  await assertTeam(workspaceId, id)
  if (input.name) {
    const duplicate = await prisma.team.findFirst({
      where: { workspaceId, name: input.name.trim(), id: { not: id } },
      select: { id: true },
    })
    if (duplicate) throw new HttpError(409, 'Ya existe un equipo con ese nombre', 'CONFLICT')
  }
  return prisma.team.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
    },
    include: teamInclude,
  })
}

export async function deleteTeam(workspaceId: string, id: string): Promise<void> {
  const result = await prisma.team.deleteMany({ where: { id, workspaceId } })
  if (result.count === 0) throw new HttpError(404, 'Equipo no encontrado', 'NOT_FOUND')
}

export async function listTeamMembers(workspaceId: string, teamId: string): Promise<TeamMemberItem[]> {
  await assertTeam(workspaceId, teamId)
  const members = await prisma.teamMember.findMany({
    where: { teamId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  })
  return members.map(toMemberItem)
}

/** Usuarios activos del workspace, para el selector de miembros. */
export async function listAvailableUsers(workspaceId: string) {
  return prisma.user.findMany({
    where: { isActive: true, memberships: { some: { workspaceId, isActive: true } } },
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' },
  })
}

export async function addMember(
  workspaceId: string,
  teamId: string,
  userId: string,
  role: TeamMemberCreateInput['role'],
): Promise<TeamMemberItem[]> {
  await assertTeam(workspaceId, teamId)
  const user = await prisma.user.findFirst({
    where: { id: userId, isActive: true, memberships: { some: { workspaceId, isActive: true } } },
    select: { id: true },
  })
  if (!user) throw new HttpError(400, 'El usuario no pertenece a este workspace', 'INVALID_REFERENCE')

  await prisma.teamMember.upsert({
    where: { teamId_userId: { teamId, userId } },
    create: { teamId, userId, role },
    update: { role },
  })
  return listTeamMembers(workspaceId, teamId)
}

export async function removeMember(workspaceId: string, teamId: string, userId: string): Promise<void> {
  await assertTeam(workspaceId, teamId)
  const result = await prisma.teamMember.deleteMany({ where: { teamId, userId } })
  if (result.count === 0) throw new HttpError(404, 'El usuario no es miembro de este equipo', 'NOT_FOUND')
}
