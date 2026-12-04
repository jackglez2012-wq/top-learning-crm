import { withErrors } from '@/lib/api'
import { apiError, apiOk } from '@/lib/utils'
import { processJobs } from '@/lib/jobs/process'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

function authorized(request: Request): boolean {
  if (process.env.NODE_ENV !== 'production') return true
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const header = request.headers.get('authorization')
  return header === `Bearer ${secret}`
}

async function handle(request: Request) {
  if (!authorized(request)) return apiError('UNAUTHORIZED', 'Token de cron inválido', 401)
  const processed = await processJobs(20)
  return apiOk({ processed })
}

export const GET = withErrors(handle)
export const POST = withErrors(handle)
