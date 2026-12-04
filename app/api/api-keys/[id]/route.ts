import { HttpError, withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiOk } from '@/lib/utils'

type Context = { params: Promise<{ id: string }> }

/** Revoca la clave (revokedAt); nunca la elimina para conservar el historial. */
export const DELETE = withErrors(async (_request: Request, { params }: Context) => {
  const session = await requireAdmin()
  const { id } = await params
  const result = await prisma.apiKey.updateMany({
    where: { id, workspaceId: session.workspaceId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  if (result.count === 0) throw new HttpError(404, 'Clave no encontrada o ya revocada', 'NOT_FOUND')
  return apiOk({ id, revoked: true })
})
