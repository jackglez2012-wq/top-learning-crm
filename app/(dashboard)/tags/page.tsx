import { requireAdmin } from '@/lib/auth'
import { TagsManager } from '@/components/admin/tags-manager'

export default async function TagsPage() {
  await requireAdmin()
  return <TagsManager />
}
