import { DealsBoard } from '@/components/crm/deals-board'
import { requireUser } from '@/lib/auth'
import {
  ensureDefaultPipeline,
  listCompanyOptions,
  listContactOptions,
  listDeals,
  listWorkspaceUsers,
} from '@/services/crm'

export default async function DealsPage() {
  const session = await requireUser()
  const [pipeline, deals, contacts, companies, users] = await Promise.all([
    ensureDefaultPipeline(session.workspaceId),
    listDeals(session.workspaceId),
    listContactOptions(session.workspaceId),
    listCompanyOptions(session.workspaceId),
    listWorkspaceUsers(session.workspaceId),
  ])

  return <DealsBoard initial={{ pipeline, stages: pipeline.stages, deals }} contacts={contacts} companies={companies} users={users} />
}
