'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** The Job's tabs, shown on its overview and its Customer Page (the other Job pages have their own nav). */
export function JobCustomerPageTabs({ jobId }: { jobId: string }) {
  const pathname = usePathname()
  const overviewHref = `/jobs/${jobId}`
  const customerPageHref = `/jobs/${jobId}/customer-page`
  if (pathname !== overviewHref && pathname !== customerPageHref) return null
  return (
    <div className="mb-4">
      <CustomerPageTabs
        overviewLabel="Job"
        overviewHref={overviewHref}
        customerPageHref={customerPageHref}
        active={pathname === customerPageHref ? 'customer-page' : 'overview'}
      />
    </div>
  )
}

/** The two tabs on a Lead or a Job page for the office team: the record itself and its Customer Page. */
export function CustomerPageTabs({ overviewLabel, overviewHref, customerPageHref, active }: {
  overviewLabel: string
  overviewHref: string
  customerPageHref: string
  active: 'overview' | 'customer-page'
}) {
  const tab = (on: boolean) =>
    `px-3 md:px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${on ? 'border-gold-500 text-navy-900' : 'border-transparent text-gray-500 hover:text-navy-900'}`
  return (
    <nav className="flex gap-1 border-b border-border" aria-label="Page sections">
      <Link href={overviewHref} className={tab(active === 'overview')} aria-current={active === 'overview' ? 'page' : undefined}>
        {overviewLabel}
      </Link>
      <Link href={customerPageHref} className={tab(active === 'customer-page')} aria-current={active === 'customer-page' ? 'page' : undefined} data-testid="customer-page-tab-link">
        Customer Page
      </Link>
    </nav>
  )
}
