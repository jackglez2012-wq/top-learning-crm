import { requireAdmin } from '@/lib/auth'
import { TeamsManager } from '@/components/admin/teams-manager'

export default async function TeamsPage() {
  await requireAdmin()
  return <TeamsManager />
}
