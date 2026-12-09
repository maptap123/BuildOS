import { redirect } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { ContactsClient } from '@/components/contacts'
import type { Contact } from '@/types'

export default async function ContactsPage() {
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  // Contacts' own flags govern; someone let in only through jobs create/edit gets their jobs flags.
  const canViewContacts = access.can('contacts', 'view')
  const permModule = canViewContacts ? 'contacts' : 'jobs'

  if (!canViewContacts && !access.can('jobs', 'create') && !access.can('jobs', 'edit')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view contacts.
      </div>
    )
  }

  const { data: contacts } = await admin
    .from('contacts')
    .select('*, jobs(name)')
    .order('full_name', { ascending: true })

  return (
    <ContactsClient
      initialContacts={(contacts ?? []) as Contact[]}
      permissions={{
        can_create: access.can(permModule, 'create'),
        can_edit:   access.can(permModule, 'edit'),
        can_delete: access.can(permModule, 'delete'),
      }}
    />
  )
}
