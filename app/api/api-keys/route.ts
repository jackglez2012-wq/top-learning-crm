import { z } from 'zod'
import { readJson, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { createApiKey } from '@/lib/api-auth'
import { API_KEY_SCOPES } from '@/lib/constants'
import { prisma } from '@/lib/db'
import { apiOk, safeJson } from '@/lib/utils'

const createSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
  scopes: z.array(z.enum(API_KEY_SCOPES)).min(1, 'Selecciona al menos un permiso').default(['read', 'write']),
})

export const GET = withErrors(async (_request: Request) => {
  const session = await requireAdmin()
  const keys = await prisma.apiKey.findMany({
    where: { workspaceId: session.workspaceId },
    select: {
      id: true,
      name: true,
      prefix: true,
      scopes: true,
      lastUsedAt: true,
      revokedAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  })
  return apiOk(keys.map((key) => ({ ...key, scopes: safeJson<string[]>(key.scopes, []) })))
})

/** El token en claro se devuelve únicamente aquí; en DB solo queda su hash. */
export const POST = withErrors(async (request: Request) => {
  const session = await requireAdmin()
  const input = await readJson(request, createSchema)
  const key = await createApiKey(session.workspaceId, input.name, input.scopes)
  return apiOk(key, { status: 201 })
})
