import { z } from 'zod'
import { HttpError, readJson, withErrors } from '@/lib/api'
import { createSessionToken, setSessionCookie, verifyPassword } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiOk } from '@/lib/utils'

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
})

export const POST = withErrors(async (request: Request) => {
  const { email, password } = await readJson(request, loginSchema)

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || !user.isActive) {
    throw new HttpError(401, 'Correo o contraseña incorrectos', 'INVALID_CREDENTIALS')
  }

  const validPassword = await verifyPassword(password, user.passwordHash)
  if (!validPassword) {
    throw new HttpError(401, 'Correo o contraseña incorrectos', 'INVALID_CREDENTIALS')
  }

  const membership = await prisma.membership.findFirst({
    where: { userId: user.id, isActive: true },
    orderBy: { createdAt: 'asc' },
  })
  if (!membership) {
    throw new HttpError(403, 'El usuario no tiene un espacio de trabajo activo', 'NO_WORKSPACE')
  }

  const token = await createSessionToken({
    userId: user.id,
    workspaceId: membership.workspaceId,
    role: membership.role,
  })
  await setSessionCookie(token)

  return apiOk({ ok: true })
})
