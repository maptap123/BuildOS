// How the Client's page (/c/<token>) is laid out, in the "App" look (#11, look C): a Home screen
// and the other tabs (Estimate only when there is one to show). The open tab lives in the link (?tab=…) so links and refresh keep it.
// Pure: what to show comes from customerView (view.ts); this only decides where it goes.

import type { AttentionItem, CustomerView } from './view'

export type CustomerTab = 'home' | 'proposal' | 'estimate' | 'documents' | 'updates'

const TABS: CustomerTab[] = ['home', 'proposal', 'estimate', 'documents', 'updates']

/** The open tab, from the link's ?tab=. Anything unknown opens Home. */
export function pickTab(param: string | string[] | undefined): CustomerTab {
  const value = Array.isArray(param) ? param[0] : param
  return TABS.find(t => t === value) ?? 'home'
}

/**
 * The Home photo: the first web image in a Proposal's page. Images baked into the page
 * (data: URIs) can be huge, so they don't count; no image means the plain navy hero.
 */
export function heroImageFrom(html: string | null | undefined): string | null {
  if (!html) return null
  for (const m of html.matchAll(/<img\b[^>]*?\bsrc\s*=\s*(["'])(.*?)\1/gi)) {
    if (/^https:\/\//i.test(m[2])) return m[2]
  }
  return null
}

const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n)
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The Proposal tab holds the Proposals; "Proposals" once there's more than one. */
const proposalLabel = (v: CustomerView) => (v.proposals.length > 1 ? 'Proposals' : 'Proposal')
const estimateLabel = (v: CustomerView) => (v.estimateTab.length > 1 ? 'Estimates' : 'Estimate')

/** The tab bar, in order. The Estimate tab is there only when there is an Estimate to show. */
export function tabsFor(v: CustomerView): { tab: CustomerTab; label: string }[] {
  const all: { tab: CustomerTab; label: string }[] = [
    { tab: 'home', label: 'Home' },
    { tab: 'proposal', label: proposalLabel(v) },
    ...(v.estimateTab.length ? [{ tab: 'estimate' as const, label: estimateLabel(v) }] : []),
    { tab: 'documents', label: 'Documents' },
    { tab: 'updates', label: 'Updates' },
  ]
  // Tabs the office turned off are gone; Home always stays.
  return all.filter(t => t.tab === 'home' || !v.hiddenTabs.includes(t.tab))
}

/** The tab to open: the one in the link, unless the office turned it off (then Home). */
export function openTab(param: string | string[] | undefined, v: CustomerView): CustomerTab {
  const tab = pickTab(param)
  return tab !== 'home' && v.hiddenTabs.includes(tab) ? 'home' : tab
}

export interface HomeTile { tab: CustomerTab; label: string; title: string; detail: string }

/** One tile per tab on Home: what's there, in a few words. */
export function homeTiles(v: CustomerView): HomeTile[] {
  const things = v.proposals.map(p => ({ title: p.name, detail: p.chosen ? 'Your choice' : 'Tap to read' }))
  const chosen = v.proposals.find(p => p.chosen)
  const proposal: HomeTile = {
    tab: 'proposal',
    label: proposalLabel(v),
    ...(things.length === 0
      ? { title: 'Coming soon', detail: 'We’re putting it together' }
      : things.length === 1
        ? things[0]
        : { title: `${things.length} options`, detail: chosen ? `You picked ${chosen.name}` : 'Compare them' }),
  }

  const estimate: HomeTile[] = v.estimateTab.length === 0 ? [] : [{
    tab: 'estimate',
    label: estimateLabel(v),
    ...(v.estimateTab.length === 1
      ? { title: v.estimateTab[0].estimate.title, detail: money(v.estimateTab[0].estimate.total) }
      : { title: `${v.estimateTab.length} estimates`, detail: 'Scope and totals' }),
  }]

  const cos = v.changeOrders.length ? plural(v.changeOrders.length, 'change order') : ''
  const media = [
    v.files.length ? plural(v.files.length, 'file') : '',
    v.photos.length ? plural(v.photos.length, 'photo') : '',
  ].filter(Boolean).join(' · ')
  const documents: HomeTile = {
    tab: 'documents',
    label: 'Documents',
    ...(v.contract
      ? { title: 'Contract', detail: [v.contract.status === 'signed' ? 'Signed' : 'Ready to sign', cos].filter(Boolean).join(' · ') }
      : cos
        ? { title: 'Change orders', detail: cos }
        : media
          ? { title: 'Files and photos', detail: media }
          : { title: 'Nothing yet', detail: 'Your contract will be here' }),
  }

  const updates: HomeTile = {
    tab: 'updates',
    label: 'Updates',
    ...(v.updates.length
      ? { title: plural(v.updates.length, 'update'), detail: `Latest ${shortDate(v.updates[0].posted_at)}` }
      : { title: 'None yet', detail: 'News and photos as work goes' }),
  }
  return [proposal, ...estimate, documents, updates].filter(t => !v.hiddenTabs.includes(t.tab as Exclude<CustomerTab, 'home'>))
}

/** A link to a tab of the same page. Home is the plain page link. */
export function tabHref(tab: CustomerTab): string {
  return tab === 'home' ? '?' : `?tab=${tab}`
}

/** Where a "Needs you" item goes: the Documents tab, at the Contract or Change Order to sign. */
export function attentionHref(a: AttentionItem): string {
  return `${tabHref('documents')}#${a.kind === 'sign_change_order' ? `co-${a.ref_id}` : 'contract'}`
}
