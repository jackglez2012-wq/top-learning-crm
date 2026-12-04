import { z } from 'zod'
import { HttpError, readJson, withErrors } from '@/lib/api'
import { createSessionToken, hashPassword, setSessionCookie } from '@/lib/auth'
import { ROLES } from '@/lib/constants'
import { prisma } from '@/lib/db'
import { apiOk, slugify } from '@/lib/utils'

const registerSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(80),
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128),
  workspaceName: z
    .string()
    .trim()
    .min(2, 'El nombre del espacio de trabajo es obligatorio')
    .max(80),
})

/** Devuelve un slug único dentro del workspace global, añadiendo un sufijo si hace falta. */
async function uniqueWorkspaceSlug(name: string): Promise<string> {
  const base = slugify(name) || 'workspace'
  let slug = base
  let suffix = 2

  while (await prisma.workspace.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${suffix}`
    suffix += 1
  }

  return slug
}

export const POST = withErrors(async (request: Request) => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PUBLIC_REGISTRATION !== 'true') {
    throw new HttpError(403, 'El registro público está desactivado', 'REGISTRATION_DISABLED')
  }
  const { name, email, password, workspaceName } = await readJson(request, registerSchema)

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  })
  if (existingUser) {
    throw new HttpError(409, 'Ya existe una cuenta con ese correo electrónico', 'EMAIL_TAKEN')
  }

  const slug = await uniqueWorkspaceSlug(workspaceName)
  const passwordHash = await hashPassword(password)

  let userId: string
  let workspaceId: string
  let role: string

  try {
    const created = await prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: { name: workspaceName, slug },
      })
      const user = await tx.user.create({
        data: { name, email, passwordHash },
      })
      const membership = await tx.membership.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: ROLES[0],
        },
      })
      return { user, membership }
    })

    userId = created.user.id
    workspaceId = created.membership.workspaceId
    role = created.membership.role
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new HttpError(409, 'Ya existe una cuenta o espacio de trabajo con esos datos', 'CONFLICT')
    }
    throw error
  }

  const token = await createSessionToken({ userId, workspaceId, role })
  await setSessionCookie(token)

  return apiOk({ ok: true }, { status: 201 })
})
