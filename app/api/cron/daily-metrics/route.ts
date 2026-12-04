import { withErrors } from '@/lib/api'
import { apiError, apiOk } from '@/lib/utils'
import { processJobs } from '@/lib/jobs/process'
import { enqueueJob } from '@/lib/jobs/enqueue'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function handle(request: Request) {
  if (process.env.NODE_ENV === 'production') {
    const secret = process.env.CRON_SECRET
    if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
      return apiError('UNAUTHORIZED', 'Token de cron inválido', 401)
    }
  }
  await enqueueJob({ kind: 'DAILY_METRICS', payload: {}, idempotencyKey: `daily:${new Date().toISOString().slice(0, 10)}` })
  const processed = await processJobs(20)
  return apiOk({ processed })
}

export const GET = withErrors(handle)
export const POST = withErrors(handle)
