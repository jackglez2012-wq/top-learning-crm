/**
 * Autenticación máquina-a-máquina para la API del CRM y para n8n.
 * La clave completa se muestra UNA SOLA VEZ; en DB se guarda solo su hash SHA-256.
 */
import { createHash, randomBytes } from 'node:crypto'
import { prisma } from '@/lib/db'
import { HttpError } from '@/lib/api'
import { safeJson } from '@/lib/utils'

export interface ApiPrincipal {
  workspaceId: string
  scopes: string[]
  keyId: string
  name: string
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Genera una clave con formato cw_live_<prefijo>_<secreto>. */
export function buildApiKey(): { token: string; prefix: string; hash: string } {
  const prefix = randomBytes(3).toString('hex')
  const secret = randomBytes(24).toString('base64url')
  const token = `cw_live_${prefix}_${secret}`
  return { token, prefix, hash: hashToken(token) }
}

export async function createApiKey(
  workspaceId: string,
  name: string,
  scopes: string[] = ['read', 'write'],
) {
  const { token, prefix, hash } = buildApiKey()
  const key = await prisma.apiKey.create({
    data: { workspaceId, name, prefix, keyHash: hash, scopes },
  })
  return { id: key.id, name: key.name, prefix: key.prefix, scopes, token }
}

/** Devuelve el principal de una API key, o null si no hay cabecera. Lanza 401/403 si es inválida. */
export async function optionalApiKey(request: Request): Promise<ApiPrincipal | null> {
  const header = request.headers.get('authorization')
  if (!header) return null
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  if (!match) throw new HttpError(401, 'Autorización Bearer requerida', 'UNAUTHORIZED')
  const token = match[1]
  if (!token.startsWith('cw_live_')) throw new HttpError(401, 'API key no válida', 'UNAUTHORIZED')

  const key = await prisma.apiKey.findUnique({ where: { keyHash: hashToken(token) } })
  if (!key || key.revokedAt) throw new HttpError(401, 'API key revocada o inexistente', 'UNAUTHORIZED')

  const scopes = safeJson<string[]>(key.scopes, [])
  void prisma.apiKey
    .update({ where: { id: key.id }, data: { lastUsedAt: new Date() } })
    .catch(() => undefined)

  return { workspaceId: key.workspaceId, scopes, keyId: key.id, name: key.name }
}

export async function requireApiKey(request: Request, scope?: string): Promise<ApiPrincipal> {
  const principal = await optionalApiKey(request)
  if (!principal) throw new HttpError(401, 'API key requerida', 'UNAUTHORIZED')
  if (scope && !principal.scopes.includes(scope) && !principal.scopes.includes('write')) {
    throw new HttpError(403, 'La API key no tiene el permiso requerido', 'FORBIDDEN')
  }
  return principal
}
