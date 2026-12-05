import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canManageJobTrash, listTrashedJobs } from '@/lib/jobs/trashList'
import { JobTrashClient } from '@/components/jobs/JobTrashClient'

export const dynamic = 'force-dynamic'

export default async function JobTrashPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  if (!(await canManageJobTrash(admin, user.id))) {
    return (
      <div className="max-w-lg mx-auto py-12 text-center">
        <h1 className="font-display text-xl font-bold text-navy-900">Trash</h1>
        <p className="text-sm text-gray-500 mt-2">Only people who can delete jobs can open the trash.</p>
      </div>
    )
  }

  const jobs = await listTrashedJobs(admin)
  return <JobTrashClient initialJobs={jobs} />
}
