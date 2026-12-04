import { requireAdmin } from '@/lib/auth'
import { AutomationsManager } from '@/components/admin/automations-manager'

export default async function AutomationsPage() {
  await requireAdmin()
  return <AutomationsManager />
}
