import { prisma } from '@/lib/db'
import { apiOk } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function GET() {
  let database = 'ok'
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch {
    database = 'error'
  }
  return apiOk({ status: database === 'ok' ? 'ok' : 'degraded', database, timestamp: new Date().toISOString() })
}
