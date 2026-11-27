import { ContactsTable } from '@/components/crm/contacts-table'
import { requireUser } from '@/lib/auth'
import { listCompanyOptions, listContacts, listTags } from '@/services/crm'

export default async function ContactsPage() {
  const session = await requireUser()
  const [contacts, companies, tags] = await Promise.all([
    listContacts(session.workspaceId),
    listCompanyOptions(session.workspaceId),
    listTags(session.workspaceId),
  ])

  return <ContactsTable initialContacts={contacts} companies={companies} tags={tags} />
}
