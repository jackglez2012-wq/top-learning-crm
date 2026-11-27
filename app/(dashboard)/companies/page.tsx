import { CompaniesTable } from '@/components/crm/companies-table'
import { requireUser } from '@/lib/auth'
import { listCompanies } from '@/services/crm'

export default async function CompaniesPage() {
  const session = await requireUser()
  const companies = await listCompanies(session.workspaceId)
  return <CompaniesTable initialCompanies={companies} />
}
