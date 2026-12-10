'use client'

/**
 * The job list with its filters: statuses, tags, project manager, search, and the
 * user's saved default. Shared by the desktop job panel and the phone job picker, which
 * look different but filter the same way.
 */
import { useEffect, useState } from 'react'
import { useJobs } from '@/hooks/useJobs'
import { useJobFilterPrefs } from '@/hooks/useJobFilterPrefs'
import { matchesJobSearch, sameMembers, toggled } from '@/lib/jobs/listFilter'
import type { JobStatus } from '@/types'

export function useJobListFilters({ onDefaultsLoaded }: { onDefaultsLoaded?: (d: { tags: string[] }) => void } = {}) {
  const [search, setSearch] = useState('')
  const [statuses, setStatuses] = useState<JobStatus[]>(['active'])
  const [tags, setTags] = useState<string[]>([])
  const [manager, setManager] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const { defaultStatuses, defaultTags, saveDefault, loading: prefLoading } = useJobFilterPrefs()
  const { jobs, loading } = useJobs({
    statuses: statuses.length > 0 ? statuses : undefined,
    tags: tags.length > 0 ? tags : undefined,
    manager_id: manager,
  })

  // Start from the saved default once it has loaded.
  useEffect(() => {
    if (prefLoading) return
    setStatuses(defaultStatuses)
    setTags(defaultTags)
    onDefaultsLoaded?.({ tags: defaultTags })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefLoading])

  function changed<T>(set: (update: (prev: T) => T) => void) {
    return (update: (prev: T) => T) => { setSaved(false); set(update) }
  }
  const changeStatuses = changed(setStatuses)
  const changeTags = changed(setTags)
  const changeManager = changed(setManager)

  return {
    jobs: jobs.filter(j => matchesJobSearch(j, search)),
    loading,
    search, setSearch,
    statuses, tags, manager,
    toggleStatus: (s: JobStatus) => changeStatuses(prev => toggled(prev, s)),
    toggleTag: (t: string) => changeTags(prev => toggled(prev, t)),
    toggleManager: (id: string) => changeManager(prev => (prev === id ? null : id)),
    clearStatuses: () => changeStatuses(() => []),
    clearTagsAndManager: () => { changeTags(() => []); changeManager(() => null) },
    /** The current statuses and tags are the saved default (or were just saved). */
    saved,
    isCurrentDefault: sameMembers(statuses, defaultStatuses) && sameMembers(tags, defaultTags),
    saveAsDefault: async () => { await saveDefault(statuses, tags); setSaved(true) },
  }
}
