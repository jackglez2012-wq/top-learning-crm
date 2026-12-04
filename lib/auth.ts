import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import bcrypt from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'
import { prisma } from '@/lib/db'
import { HttpError } from '@/lib/api'

const COOKIE_NAME = 'conversa_session'
const SESSION_MAX_AGE = 60 * 60 * 24 * 7

function secret() {
  const value = process.env.AUTH_SECRET
  if (!value && process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET es obligatorio en producción')
  }
  return new TextEncoder().encode(value || 'dev-only-secret-change-me')
}

export interface Session {
  userId: string
  workspaceId: string
  role: string
  user: { id: string; name: string; email: string }
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10)
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash)
}

export async function createSessionToken(payload: { userId: string; workspaceId: string; role: string }) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secret())
}

export async function setSessionCookie(token: string) {
  const jar = await cookies()
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
}

export async function clearSessionCookie() {
  const jar = await cookies()
  jar.delete(COOKIE_NAME)
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies()
  const token = jar.get(COOKIE_NAME)?.value
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret())
    if (!payload.userId || !payload.workspaceId) return null
    const membership = await prisma.membership.findFirst({
      where: { userId: payload.userId as string, workspaceId: payload.workspaceId as string, isActive: true },
      include: { user: true },
    })
    if (!membership || !membership.isActive || !membership.user.isActive) return null
    return {
      userId: membership.userId,
      workspaceId: membership.workspaceId,
      role: membership.role,
      user: { id: membership.user.id, name: membership.user.name, email: membership.user.email },
    }
  } catch {
    return null
  }
}

export async function requireUser(): Promise<Session> {
  const session = await getSession()
  if (!session) redirect('/login')
  return session
}

export async function requireAdmin(): Promise<Session> {
  const session = await requireUser()
  if (session.role !== 'OWNER' && session.role !== 'ADMIN') {
    throw new HttpError(403, 'No tienes permisos para esta acción', 'FORBIDDEN')
  }
  return session
}
