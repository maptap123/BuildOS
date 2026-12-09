'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Target, DollarSign, Calendar, CheckSquare,
  FileText, Folder, Users, HardHat, BarChart3, TrendingUp,
  Clock, ShieldCheck, LogOut, Trash2, ChevronRight, ClipboardList, Palette, Gauge, LayoutTemplate, MessagesSquare, Mic,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { usePermissions } from '@/hooks/usePermissions'
import { useActiveJob } from '@/contexts/ActiveJobContext'
import { JobPickerSheet } from '@/components/jobs'
import { disablePush } from '@/lib/teamChat/pushClient'
import type { Job } from '@/types'

const SECTIONS = [
  {
    title: 'Management',
    items: [
      { key: 'chat',          label: 'Chat',           icon: MessagesSquare, href: '/chat',        description: 'Team messages with Fixer' },
      { key: 'meetings',      label: 'Meetings',       icon: Mic,          href: '/meetings',     description: 'Record a meeting, or upload one' },
      { key: 'owners',        label: 'Owners View',    icon: Gauge,        href: '/owners',       description: 'Live crew, every job’s margin' },
      { key: 'leads',         label: 'Leads',          icon: Target,       href: '/leads',        description: 'CRM pipeline' },
      { key: 'finance',       label: 'Finance',        icon: BarChart3,    href: '/finance',      description: 'Overview & reports' },
      { key: 'vendors',       label: 'Vendors',        icon: HardHat,      href: '/vendors',      description: 'Vendor directory' },
      { key: 'contacts',      label: 'Contacts',       icon: Users,        href: '/contacts',     description: 'Homeowner & sub directory' },
    ],
  },
  {
    title: 'Job Tools',
    items: [
      { key: 'budget',        label: 'Budget',         icon: DollarSign,   href: '/jobs?selectJob=budget',        description: 'Budget & cost control' },
      { key: 'profitability', label: 'Profitability',  icon: TrendingUp,   href: '/jobs?selectJob=profitability', description: 'Job profitability' },
      { key: 'estimates',     label: 'Estimates',      icon: ClipboardList,href: '/jobs?selectJob=estimates',     description: 'Estimate builder' },
      { key: 'selections',    label: 'Selections',     icon: Palette,      href: '/jobs?selectJob=selections',    description: 'Client picks & allowances' },
      { key: 'logs',          label: 'Daily Logs',     icon: FileText,     href: '/jobs?selectJob=logs',          description: 'Field logs & photos' },
      { key: 'schedule',      label: 'Schedule',       icon: Calendar,     href: '/jobs?selectJob=schedule',      description: 'Job timeline' },
      { key: 'tasks',         label: 'Tasks',          icon: CheckSquare,  href: '/tasks',                        description: 'My tasks across all jobs' },
      { key: 'documents',     label: 'Documents',      icon: Folder,       href: '/documents',                    description: 'File center' },
      { key: 'templates',     label: 'Templates',      icon: LayoutTemplate, href: '/templates',                  description: 'Job, lead & document templates' },
      { key: 'trash',         label: 'Trash',          icon: Trash2,       href: '/jobs/trash',                   description: 'Deleted jobs, restorable for 30 days' },
    ],
  },
  {
    title: 'Settings',
    items: [
      { key: 'admin',         label: 'Admin',          icon: ShieldCheck,  href: '/admin',        description: 'Users & permissions' },
      { key: 'time-clock',    label: 'Time Clock',     icon: Clock,        href: '/time-clock',   description: 'Clock in / out' },
    ],
  },
]

// These tools live under /jobs/[id]/…. Tapping one uses the persisted active
// job; with none set, it opens the all-jobs summary — or, for estimates (no
// cross-job view), the job picker with destination intent.
const JOB_SCOPED_TOOLS = new Set(['budget', 'profitability', 'estimates', 'selections', 'logs', 'schedule'])
const ALL_JOBS_ROUTES: Record<string, string> = {
  budget:        '/finance',
  profitability: '/finance',
  logs:          '/logs',
  schedule:      '/schedule',
}

export default function MorePage() {
  const router = useRouter()
  const { can, isAdmin, allows, seesMoney } = usePermissions()
  const { activeJobId, setActiveJob } = useActiveJob()
  const [pickerFor, setPickerFor] = useState<string | null>(null)

  const canManageOffice = allows('jobs', 'create') || allows('jobs', 'edit')
  const canViewBudget = seesMoney

  // Launch role gate: money/office screens are desktop territory. On mobile,
  // only office-level users (admin, or budget/finance view) ever see them —
  // crew get Today / Jobs / Log / Tasks / Clock and the field tools below.
  const isOfficeUser = seesMoney || can('finance', 'view')
  const OFFICE_ONLY = new Set(['budget', 'estimates', 'selections', 'finance', 'profitability', 'vendors', 'leads', 'templates'])

  function canUseItem(key: string): boolean {
    if (key === 'chat') return true
    if (key === 'owners') return can('owners', 'view') // not implied by admin
    if (key === 'meetings') return allows('meetings', 'view')
    if (OFFICE_ONLY.has(key) && !isOfficeUser && !(key === 'selections' && can('selections', 'view'))) return false
    if (key === 'time-clock') return allows('time_clock', 'view') || can('jobs', 'view')
    if (key === 'logs') return allows('logs', 'view')
    if (key === 'schedule') return allows('schedule', 'view')
    if (key === 'tasks') return allows('tasks', 'view')
    if (key === 'documents') return allows('documents', 'view')
    if (key === 'budget') return canViewBudget
    if (key === 'selections') return allows('selections', 'view')
    if (key === 'finance') return allows('finance', 'view') || canViewBudget
    if (key === 'profitability') return allows('profitability', 'view') || canViewBudget
    if (key === 'estimates') return allows('estimates', 'view') || canViewBudget
    if (key === 'leads') return allows('leads', 'view') || canManageOffice
    if (key === 'vendors') return allows('vendors', 'view') || canManageOffice
    if (key === 'contacts') return allows('contacts', 'view') || canManageOffice
    if (key === 'templates') return canManageOffice
    if (key === 'trash') return can('jobs', 'delete')
    if (key === 'admin') return isAdmin()
    return false
  }

  const visibleSections = SECTIONS
    .map(section => ({ ...section, items: section.items.filter(item => canUseItem(item.key)) }))
    .filter(section => section.items.length > 0)

  function openJobTool(tab: string) {
    if (activeJobId) {
      router.push(`/jobs/${activeJobId}/${tab}`)
    } else if (ALL_JOBS_ROUTES[tab]) {
      router.push(ALL_JOBS_ROUTES[tab])
    } else {
      setPickerFor(tab)
    }
  }

  function handlePickerSelect(job: Job) {
    setActiveJob({
      id: job.id,
      name: job.name,
      job_number: job.job_number ?? '',
      status: job.status,
      client_name: job.client_name ?? null,
    })
    const tab = pickerFor
    setPickerFor(null)
    if (tab) router.push(`/jobs/${job.id}/${tab}`)
  }

  async function signOut() {
    await disablePush()
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <div className="max-w-lg mx-auto pb-32">
      <h1 className="font-display text-2xl font-bold text-[#1b2b4a] mb-6 px-1">More</h1>

      <div className="space-y-6">
        {visibleSections.map(section => (
          <div key={section.title}>
            <p className="text-[10px] font-bold tracking-[0.15em] text-[#4d6a9a] uppercase px-1 mb-2">
              {section.title}
            </p>
            <div
              className="rounded-2xl overflow-hidden bg-white"
              style={{ border: '1px solid #e2ddd6', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
            >
              {section.items.map((item, idx) => {
                const rowClass = `flex items-center gap-4 px-4 py-3.5 transition-colors active:bg-[#f0ede8] hover:bg-[#f8f7f4] ${idx < section.items.length - 1 ? 'border-b border-[#e2ddd6]' : ''}`
                const rowContent = (
                  <>
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: 'linear-gradient(135deg, #1b2b4a, #2e4168)' }}
                    >
                      <item.icon size={17} className="text-[#d4a83c]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[#1b2b4a] text-sm">{item.label}</p>
                      <p className="text-xs text-[#4d6a9a]">{item.description}</p>
                    </div>
                    <ChevronRight size={16} className="text-[#4d6a9a] shrink-0" />
                  </>
                )

                if (JOB_SCOPED_TOOLS.has(item.key)) {
                  return (
                    <button
                      key={item.key}
                      onClick={() => openJobTool(item.key)}
                      className={`w-full text-left ${rowClass}`}
                    >
                      {rowContent}
                    </button>
                  )
                }

                return (
                  <Link key={item.key} href={item.href} className={rowClass}>
                    {rowContent}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}

        {/* Sign out */}
        <div>
          <div
            className="rounded-2xl overflow-hidden bg-white"
            style={{ border: '1px solid #e2ddd6', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
          >
            <button
              onClick={signOut}
              className="w-full flex items-center gap-4 px-4 py-3.5 text-left transition-colors active:bg-red-50 hover:bg-red-50"
            >
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-red-50">
                <LogOut size={17} className="text-red-500" />
              </div>
              <p className="font-semibold text-red-600 text-sm">Sign Out</p>
            </button>
          </div>
        </div>
      </div>

      {/* Job picker — opens when a job-scoped tool is tapped with no active job */}
      {pickerFor && (
        <JobPickerSheet
          onClose={() => setPickerFor(null)}
          currentJobId={activeJobId}
          onSelect={handlePickerSelect}
        />
      )}
    </div>
  )
}
