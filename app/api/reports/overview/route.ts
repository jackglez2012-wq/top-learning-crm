import { withErrors } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { apiOk } from '@/lib/utils'
import { getOverviewData } from '@/components/reports/overview-data'

export const GET = withErrors(async (_request: Request) => {
  const session = await requireAdmin()
  return apiOk(await getOverviewData(session.workspaceId))
})
