import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CompanyDetailView } from '@/components/crm/company-detail'
import { requireUser } from '@/lib/auth'
import { getCompany } from '@/services/crm'

interface Props {
  params: Promise<{ id: string }>
}

export default async function CompanyPage({ params }: Props) {
  const session = await requireUser()
  const { id } = await params
  const company = await getCompany(session.workspaceId, id)
  if (!company) notFound()

  return (
    <div className="space-y-4">
      <Link href="/companies" className="inline-block text-sm text-ink-muted hover:text-accent">
        ← Volver a empresas
      </Link>
      <CompanyDetailView company={company} />
    </div>
  )
}
