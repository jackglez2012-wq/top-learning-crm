import { requireAdmin } from '@/lib/auth'
import { ApiKeysManager } from '@/components/admin/api-keys-manager'

export default async function ApiKeysPage() {
  await requireAdmin()
  return <ApiKeysManager />
}
