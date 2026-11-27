import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ContactDetailView } from '@/components/crm/contact-detail'
import { requireUser } from '@/lib/auth'
import { getContact, listCompanies, listTags } from '@/services/crm'

interface Props {
  params: Promise<{ id: string }>
}

export default async function ContactPage({ params }: Props) {
  const session = await requireUser()
  const { id } = await params
  const [contact, companies, tags] = await Promise.all([
    getContact(session.workspaceId, id),
    listCompanies(session.workspaceId),
    listTags(session.workspaceId),
  ])
  if (!contact) notFound()

  return (
    <div className="space-y-4">
      <Link href="/contacts" className="inline-block text-sm text-ink-muted hover:text-accent">
        ← Volver a contactos
      </Link>
      <ContactDetailView
        contact={contact}
        companies={companies.map((company) => ({ id: company.id, name: company.name }))}
        tags={tags}
      />
    </div>
  )
}
