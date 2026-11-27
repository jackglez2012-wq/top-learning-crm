import { withErrors } from '@/lib/api'
import { clearSessionCookie } from '@/lib/auth'
import { apiOk } from '@/lib/utils'

export const POST = withErrors(async (_request: Request) => {
  await clearSessionCookie()
  return apiOk({ ok: true })
})
