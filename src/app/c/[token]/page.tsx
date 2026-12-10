import type { Metadata } from 'next'
import type { CSSProperties, ReactNode } from 'react'
import { Cormorant_Garamond, DM_Sans } from 'next/font/google'
import { ArrowLeft, CheckCircle2, ChevronRight, Download, ExternalLink, FileText, XCircle } from 'lucide-react'
import type { CustomerView, MediaRef } from '@/lib/customerPages/view'
import { EstimateCard, heroFromPieces, piecesSummary, ProposalPieces } from '@/components/customerPage/ProposalPieces'
import { attentionHref, heroImageFrom, homeTiles, openTab, tabHref, tabsFor, type CustomerTab } from '@/lib/customerPages/layout'
import { publicCustomerPage } from '@/lib/customerPages/public'
import { recordView } from '@/lib/customerPages/server'
import { getStaffViewer } from '@/lib/proposalPages/staff'
import { buildSnapshot } from '@/lib/contracts/server'
import { ContractSection } from '@/app/proposals/[token]/ContractSection'
import { ChangeOrderSection } from '@/components/changeOrders/ChangeOrderSection'
import { changeOrderDisplay } from '@/lib/changeOrders/server'

// The Customer Page: the one private link a Homeowner keeps for their project (GLOSSARY.md).
// No login (docs/adr/0001-customers-never-log-in.md). Shows only what the office has shown.
// Look C, "The App" (#11): a Home screen and a bottom tab bar on a phone; on a computer the tabs
// run across a top bar and the page uses the width. The open tab is in the link.

export const metadata: Metadata = {
  title: 'Your project · JDC Remodeling',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

// JDC's brand, for this page only (the rest of BuildOS keeps its own look).
const display = Cormorant_Garamond({ weight: '600', subsets: ['latin'], display: 'swap', variable: '--font-cp-display' })
const body = DM_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-cp-body' })
const headingFont: CSSProperties = { fontFamily: 'var(--font-cp-display), Georgia, serif' }
const PHONE = '(812) 637-2684'
const PHONE_HREF = 'tel:+18126372684'

const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n)
const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })

const itemHref = (tab: CustomerTab, id: string) => `${tabHref(tab)}&item=${encodeURIComponent(id)}`

function TabTitle({ children }: { children: ReactNode }) {
  return <h1 className="m-0 text-[30px] leading-tight text-[#091b37] md:text-[40px]" style={headingFont}>{children}</h1>
}

function ChosenBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4cc] px-2.5 py-0.5 text-xs font-bold text-[#5c4600]">
      <CheckCircle2 size={12} /> Your choice
    </span>
  )
}

function Unavailable() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-10 max-w-md w-full text-center">
        <XCircle size={56} className="mx-auto mb-4 text-gray-300" />
        <h1 className="text-xl font-semibold text-gray-700 mb-2">This page isn’t available</h1>
        <p className="text-gray-500 text-sm">The link may have changed. Please call JDC Remodeling at {PHONE} for a new one.</p>
      </div>
    </div>
  )
}

function HomeTab({ view, title, greeting, hero }: { view: CustomerView; title: string; greeting: string | null; hero: string | null }) {
  const tiles = homeTiles(view)
  return (
    <>
      <div className="relative h-[290px] overflow-hidden bg-[#091b37] md:h-[440px]">
        {hero && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={hero} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <span className="absolute left-4 top-4 rounded-2xl bg-white/95 p-1.5 shadow-sm md:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/jdc-logo.png" alt="JDC Remodeling" width={60} height={60} className="block h-[60px] w-[60px] object-contain" />
        </span>
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-[#091b37]/[0.86] px-5 py-4 text-white md:px-10 md:py-7">
          {greeting && <p className="text-[13px] text-[#c9d1dd] md:text-base">{greeting}</p>}
          <h1 className="m-0 text-[30px] leading-[1.05] md:text-[48px]" style={headingFont}>{title}</h1>
        </div>
      </div>

      <div className="flex flex-col gap-3.5 px-4 py-[18px] md:px-10 md:py-8">
        {view.attention.length > 0 && (
          <section aria-label="Needs your attention" className="flex flex-col gap-2.5">
            {view.attention.map(a => (
              <a
                key={a.ref_id ?? a.kind}
                href={attentionHref(a)}
                className="flex items-center gap-3 rounded-[14px] bg-[#fff4cc] p-4 text-[#091b37] no-underline"
              >
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className="text-xs font-bold uppercase text-[#5c4600]">Needs you</span>
                  <span className="text-[17px] font-bold">{a.text}</span>
                </span>
                <span className="rounded-[10px] bg-[#091b37] px-3.5 py-2.5 text-sm font-bold text-white">Sign</span>
              </a>
            ))}
          </section>
        )}

        <div className={`grid grid-cols-2 gap-2.5 md:gap-4 ${tiles.length >= 4 ? 'md:grid-cols-5' : 'md:grid-cols-4'}`}>
          {tiles.map(t => (
            <a key={t.tab} href={tabHref(t.tab)} className="flex flex-col gap-1 rounded-[14px] border border-[#e3e6eb] bg-white p-3.5 text-[#091b37] no-underline hover:border-[#f2b900] md:p-5">
              <span className="text-xs text-[#465462]">{t.label}</span>
              <span className="text-base font-bold leading-snug">{t.title}</span>
              <span className="text-[13px] text-[#465462]">{t.detail}</span>
            </a>
          ))}
          <a href={PHONE_HREF} className="flex flex-col gap-1 rounded-[14px] border border-[#e3e6eb] bg-white p-3.5 text-[#091b37] no-underline hover:border-[#f2b900] md:p-5">
            <span className="text-xs text-[#465462]">Your team</span>
            <span className="text-base font-bold leading-snug">JDC Remodeling</span>
            <span className="text-[13px] text-[#465462]">{PHONE}</span>
          </a>
        </div>

        <p className="pt-2 text-center text-xs text-[#465462]">Keep this link: it’s your project page. No password needed.</p>
      </div>
    </>
  )
}

/** A tab's body: full width on a phone, a readable column on a computer. */
function TabBody({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-4xl flex-col gap-3.5 px-4 py-5 md:px-10 md:py-10">{children}</div>
}

/** Several things to read on one tab: a list to pick from (two across on a computer). */
function OptionList({ title, things }: { title: string; things: { href: string; name: string; chosen: boolean; detail: string }[] }) {
  return (
    <TabBody>
      <TabTitle>{title}</TabTitle>
      <p className="text-sm text-[#465462]">Tap one to read it.</p>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4">
        {things.map(t => (
          <a key={t.href} href={t.href} className="flex items-center gap-3 rounded-[14px] border border-[#e3e6eb] bg-white p-4 text-[#091b37] no-underline hover:border-[#f2b900] md:p-5">
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[17px] font-bold">{t.name}</span>
                {t.chosen && <ChosenBadge />}
              </span>
              <span className="text-[13px] text-[#465462]">{t.detail}</span>
            </span>
            <ChevronRight size={20} className="shrink-0 text-[#465462]" />
          </a>
        ))}
      </div>
    </TabBody>
  )
}

function ProposalTab({ view, item }: { view: CustomerView; item: string | null }) {
  // In the order the office dragged them into (issue #16).
  const things = view.proposals
  if (!things.length) {
    return (
      <TabBody>
        <TabTitle>Your proposal</TabTitle>
        <p className="text-sm leading-relaxed text-[#465462]">We’re putting your proposal together. It will show up here as soon as it’s ready.</p>
      </TabBody>
    )
  }

  const open = things.length === 1 ? things[0] : things.find(t => t.id === item)
  if (!open) {
    return (
      <OptionList title="Your options" things={things.map(t => ({
        href: itemHref('proposal', t.id), name: t.name, chosen: t.chosen, detail: piecesSummary(t.pieces),
      }))} />
    )
  }

  return (
    <TabBody>
      {things.length > 1 && (
        <a href={tabHref('proposal')} className="inline-flex items-center gap-1 text-sm font-medium text-[#465462] no-underline">
          <ArrowLeft size={15} /> All options
        </a>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <TabTitle>{open.name}</TabTitle>
        {open.chosen && <ChosenBadge />}
      </div>
      {open.pieces ? (
        // Built from pieces in the builder (issue #19): drawn here, in the page's own look.
        <ProposalPieces pieces={open.pieces} headingFont={headingFont} />
      ) : (
        <>
          {/* Old-style Proposals (written as their own page) keep their own look and comment layer. */}
          <div className="overflow-hidden rounded-[14px] border border-[#e3e6eb]">
            <iframe src={`/p/${open.public_token}?embed=1`} title={open.name} className="block h-[75vh] w-full border-0" loading="lazy" />
          </div>
          <div className="flex items-center justify-between gap-3 text-xs text-[#465462]">
            <span>Questions? Tap any part of the proposal to leave us a comment.</span>
            <a href={`/p/${open.public_token}?embed=1`} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 font-medium text-[#091b37]">
              Full screen <ExternalLink size={13} />
            </a>
          </div>
        </>
      )}
    </TabBody>
  )
}

/** The Estimates the office shows, and the Contract's: scope by Phase, no line prices, one total. */
function EstimateTab({ view, item }: { view: CustomerView; item: string | null }) {
  const things = view.estimateTab
  if (!things.length) {
    return (
      <TabBody>
        <TabTitle>Your estimate</TabTitle>
        <p className="text-sm leading-relaxed text-[#465462]">Your estimate will show up here as soon as it’s ready.</p>
      </TabBody>
    )
  }
  const open = things.length === 1 ? things[0] : things.find(t => t.estimate.id === item)
  if (!open) {
    return (
      <OptionList title="Your estimates" things={things.map(t => ({
        href: itemHref('estimate', t.estimate.id), name: t.estimate.title, chosen: false,
        detail: [money(t.estimate.total), t.forContract ? 'In your contract' : ''].filter(Boolean).join(' · '),
      }))} />
    )
  }
  return (
    <TabBody>
      {things.length > 1 && (
        <a href={tabHref('estimate')} className="inline-flex items-center gap-1 text-sm font-medium text-[#465462] no-underline">
          <ArrowLeft size={15} /> All estimates
        </a>
      )}
      <TabTitle>{open.estimate.title}</TabTitle>
      {open.forContract && <p className="text-sm text-[#465462]">This is the estimate your contract is based on.</p>}
      <EstimateCard estimate={open.estimate} />
    </TabBody>
  )
}

export default async function CustomerPage({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ tab?: string | string[]; item?: string | string[] }>
}) {
  const { token } = await params
  const query = await searchParams
  const item = typeof query.item === 'string' ? query.item : null
  const p = await publicCustomerPage(token)
  if (!p) return <Unavailable />
  const { admin, page, loaded, view } = p
  // A tab the office turned off opens Home instead.
  const tab: CustomerTab = openTab(query.tab, view)

  const staff = await getStaffViewer()
  if (!staff) await recordView(admin, page)

  // The header: the Lead's, or for a Job created without a Lead, the Job's.
  const { data: lead } = page.lead_id
    ? await admin.from('leads').select('title, client_name, address').eq('id', page.lead_id).maybeSingle()
    : page.job_id
      ? await admin.from('jobs').select('title:name, client_name, address:site_address').eq('id', page.job_id).maybeSingle()
      : { data: null }
  const title = lead?.title ?? 'Your project'
  const firstName = lead?.client_name?.trim().split(/\s+/)[0]

  // Home's photo: the one the office picked, else the first shown Proposal's first image, else plain navy.
  let hero: string | null = view.homePhoto ? `/api/public/customer-pages/${token}/media/${view.homePhoto.id}` : null
  if (!hero && tab === 'home' && view.proposals.length) {
    const first = view.proposals[0]
    if (first.pieces) hero = heroFromPieces(first.pieces)
    else {
      const { data } = await admin.from('proposal_pages').select('html').eq('id', first.id).maybeSingle()
      hero = heroImageFrom(data?.html)
    }
  }

  const contractRow = view.contract ? loaded.contracts.find(c => c.id === view.contract!.id) ?? null : null
  const contractClauses = tab === 'documents' && contractRow
    ? contractRow.status === 'signed' && contractRow.wording_snapshot
      ? contractRow.wording_snapshot.clauses
      : buildSnapshot(contractRow.estimate, contractRow).clauses
    : []

  const changeOrders = tab === 'documents'
    ? await Promise.all(view.changeOrders.map(async ref => {
      const row = loaded.changeOrders.find(c => c.id === ref.id)!
      return { coId: ref.id, ...(await changeOrderDisplay(admin, row)) }
    }))
    : []

  const photosFor = (updateId: string) => loaded.photos.filter(ph => ph.update_id === updateId)
  const photoSrc = (id: string) => `/api/public/customer-pages/${token}/photos/${id}`
  const mediaSrc = (id: string) => `/api/public/customer-pages/${token}/media/${id}`

  const tabs = tabsFor(view)
  return (
    <div className={`${display.variable} ${body.variable} min-h-screen bg-[#eef0f3] text-[#091b37]`} style={{ fontFamily: 'var(--font-cp-body), system-ui, sans-serif' }}>
      {/* On a computer: the tabs run across the top. */}
      <header className="sticky top-0 z-10 hidden bg-[#091b37] md:block">
        <div className="mx-auto flex h-[76px] max-w-6xl items-center gap-5 px-8">
          <a href={tabHref('home')} className="flex min-w-0 items-center gap-3 no-underline">
            <span className="shrink-0 rounded-xl bg-white p-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/jdc-logo.png" alt="JDC Remodeling" width={44} height={44} className="block h-11 w-11 object-contain" />
            </span>
            <span className="truncate text-xl text-white" style={headingFont}>{title}</span>
          </a>
          <nav aria-label="Your project" className="ml-auto flex h-full shrink-0 items-stretch">
            {tabs.map(t => {
              const active = t.tab === tab
              return (
                <a
                  key={t.tab}
                  href={tabHref(t.tab)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center border-b-[3px] px-4 text-[15px] font-medium no-underline ${active ? 'border-[#f2b900] text-white' : 'border-transparent text-[#c9d1dd] hover:text-white'}`}
                >
                  {t.label}
                </a>
              )
            })}
          </nav>
          <a href={PHONE_HREF} className="hidden shrink-0 rounded-[10px] border border-[#f2b900] px-3.5 py-2 text-sm font-bold text-[#f2b900] no-underline hover:bg-[#f2b900] hover:text-[#091b37] lg:inline-block">{PHONE}</a>
        </div>
      </header>

      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col bg-white pb-[84px] md:min-h-[calc(100vh-76px)] md:max-w-6xl md:pb-0 md:shadow-sm">

        {staff && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-800">
            You’re viewing this as JDC staff ({staff.name}). This visit isn’t counted as the customer opening it.
          </div>
        )}

        {tab !== 'home' && (
          <div className="flex items-center gap-2 bg-[#091b37] px-4 py-2.5 text-xs md:hidden">
            <span className="font-bold uppercase tracking-[0.16em] text-[#f2b900]">JDC</span>
            <span className="truncate text-[#c9d1dd]">{title}</span>
          </div>
        )}

        <main className="flex-1">
          {tab === 'home' && <HomeTab view={view} title={title} greeting={firstName ? `Hi ${firstName}` : null} hero={hero} />}

          {tab === 'proposal' && <ProposalTab view={view} item={item} />}

          {tab === 'estimate' && <EstimateTab view={view} item={item} />}

          {tab === 'documents' && (
            <TabBody>
              <TabTitle>Documents</TabTitle>
              {!view.documents.length && (
                <p className="text-sm leading-relaxed text-[#465462]">Your contract and any change orders will be here, ready to read and sign, with plans and other files for your project.</p>
              )}

              {/* In the order the office put them in (issue #16). */}
              {view.documents.map((d, n) => {
                if (d.kind === 'photo') {
                  // A run of photos side by side: the first of the run draws them all.
                  if (view.documents[n - 1]?.kind === 'photo') return null
                  const run: MediaRef[] = []
                  for (let k = n; view.documents[k]?.kind === 'photo'; k++) run.push((view.documents[k] as { photo: MediaRef }).photo)
                  return (
                    <div key={`ph-${d.photo.id}`} className={`grid gap-2 md:gap-3 ${run.length > 1 ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-1'}`}>
                      {run.map(ph => (
                        <figure key={ph.id} className="m-0 overflow-hidden rounded-[14px] border border-[#e3e6eb]">
                          <a href={mediaSrc(ph.id)} target="_blank" rel="noopener noreferrer" className="block bg-[#f6f7f9]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={mediaSrc(ph.id)} alt={ph.caption ?? 'Project photo'} loading="lazy" className={`block w-full object-cover ${run.length > 1 ? 'aspect-square' : 'max-h-[320px] md:max-h-[520px]'}`} />
                          </a>
                          {ph.caption && <figcaption className="px-3 py-2 text-[13px] text-[#2b3644]">{ph.caption}</figcaption>}
                        </figure>
                      ))}
                    </div>
                  )
                }
                if (d.kind === 'file') {
                  return (
                    <div key={`f-${d.file.id}`} className="flex items-center gap-3 rounded-[14px] border border-[#e3e6eb] p-3.5">
                      <FileText size={22} className="shrink-0 text-[#b08600]" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[15px] font-bold">{d.file.caption || d.file.name}</span>
                        {d.file.caption && <span className="truncate text-xs text-[#465462]">{d.file.name}</span>}
                      </span>
                      <a href={mediaSrc(d.file.id)} target="_blank" rel="noopener noreferrer" className="rounded-[10px] bg-[#091b37] px-3 py-2 text-sm font-bold text-white no-underline">View</a>
                      <a href={`${mediaSrc(d.file.id)}?download=1`} aria-label={`Download ${d.file.name}`} className="rounded-[10px] border border-[#c3cad6] p-2 text-[#091b37]">
                        <Download size={16} />
                      </a>
                    </div>
                  )
                }
                if (d.kind === 'contract') {
                  if (!contractRow) return null
                  return (
                    <section key="contract" id="contract" className="scroll-mt-24 space-y-2">
                      <ContractSection
                        token={contractRow.estimate?.public_token ?? ''}
                        title="Construction Contract Proposal"
                        clauses={contractClauses}
                        payments={contractRow.payments}
                        ownerNames={contractRow.owner_names}
                        jdcSignerName={contractRow.jdc_signer_name}
                        signed={contractRow.status === 'signed' && contractRow.signed_at
                          ? { names: (contractRow.signers ?? []).map(s => s.name).join(' and '), at: contractRow.signed_at }
                          : null}
                        signUrl={`/api/public/customer-pages/${token}/contract`}
                        pdfUrl={`/api/public/customer-pages/${token}/contract-pdf`}
                      />
                    </section>
                  )
                }
                const co = changeOrders.find(c => c.coId === d.changeOrder.id)
                if (!co) return null
                const { coId, ...rest } = co
                const firstCo = view.documents.findIndex(x => x.kind === 'change_order') === n
                return (
                  <section key={coId} className="space-y-3.5">
                    {firstCo && <h2 className="pt-2 text-xl" style={headingFont}>{changeOrders.length > 1 ? 'Change orders' : 'Change order'}</h2>}
                    <ChangeOrderSection
                      id={`co-${coId}`}
                      {...rest}
                      signUrl={`/api/public/customer-pages/${token}/change-orders/${coId}`}
                      pdfUrl={`/api/public/customer-pages/${token}/change-orders/${coId}/pdf`}
                    />
                  </section>
                )
              })}
            </TabBody>
          )}

          {tab === 'updates' && (
            <TabBody>
              <TabTitle>Updates</TabTitle>
              {!view.updates.length && (
                <p className="text-sm leading-relaxed text-[#465462]">Once work starts, we’ll post news and photos here.</p>
              )}
              {view.updates.map(u => {
                const [first, ...rest] = photosFor(u.id)
                return (
                  <article key={u.id} className="overflow-hidden rounded-[14px] border border-[#e3e6eb]">
                    {first && (
                      <a href={photoSrc(first.id)} target="_blank" rel="noopener noreferrer" className="block bg-[#f6f7f9]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photoSrc(first.id)} alt="Project photo" loading="lazy" className="block h-[220px] w-full object-cover md:h-[380px]" />
                      </a>
                    )}
                    <div className="flex flex-col gap-2 p-3.5">
                      <span className="text-xs text-[#465462]">{longDate(u.posted_at)}</span>
                      {u.body && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[#2b3644]">{u.body}</p>}
                      {rest.length > 0 && (
                        <div className="grid grid-cols-3 gap-1.5 md:grid-cols-5">
                          {rest.map(ph => (
                            <a key={ph.id} href={photoSrc(ph.id)} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-[#f6f7f9]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={photoSrc(ph.id)} alt="Project photo" loading="lazy" className="h-full w-full object-cover" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                )
              })}
            </TabBody>
          )}
        </main>

        <footer className="px-4 pb-4 text-center text-xs text-[#465462] md:py-8">
          Questions? Call JDC Remodeling at <a href={PHONE_HREF} className="underline">{PHONE}</a>.
        </footer>
      </div>

      {/* On a phone: the tab bar along the bottom. */}
      <nav aria-label="Your project" className="fixed inset-x-0 bottom-0 z-10 border-t border-[#e3e6eb] bg-white md:hidden">
        <div className="mx-auto grid max-w-2xl px-1 pb-[max(env(safe-area-inset-bottom),12px)] pt-1.5" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map(t => {
            const active = t.tab === tab
            return (
              <a
                key={t.tab}
                href={tabHref(t.tab)}
                aria-current={active ? 'page' : undefined}
                className={`flex h-[52px] flex-col items-center justify-center gap-1 text-xs font-medium no-underline ${active ? 'text-[#091b37]' : 'text-[#465462]'}`}
              >
                <span className={`h-1 w-[22px] rounded-sm ${active ? 'bg-[#f2b900]' : 'bg-transparent'}`} />
                {t.label}
              </a>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
