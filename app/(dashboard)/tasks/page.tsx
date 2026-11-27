import { TaskList } from '@/components/crm/task-list'
import { requireUser } from '@/lib/auth'
import {
  listCompanyOptions,
  listContactOptions,
  listDeals,
  listTasks,
  listWorkspaceUsers,
} from '@/services/crm'

export default async function TasksPage() {
  const session = await requireUser()
  const [tasks, users, contacts, companies, deals] = await Promise.all([
    listTasks(session.workspaceId),
    listWorkspaceUsers(session.workspaceId),
    listContactOptions(session.workspaceId),
    listCompanyOptions(session.workspaceId),
    listDeals(session.workspaceId),
  ])

  return (
    <TaskList
      initialTasks={tasks}
      users={users}
      contacts={contacts}
      companies={companies}
      deals={deals.map((deal) => ({ id: deal.id, name: deal.title }))}
    />
  )
}
