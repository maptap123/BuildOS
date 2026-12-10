import { Fragment, type CSSProperties } from 'react'
import { Check, FileText, X } from 'lucide-react'
import type { EstimateView, PieceView } from '@/lib/customerPages/view'

// The Client's view of a Proposal built from pieces (issue #19), in look C ("The App").
// Everything here comes from customerView: files are the Proposal's own, the Estimate has no prices
// but its one total. Server-rendered: no script on the Client's page.

const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n)
const qty = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n)

/**
 * An Estimate in the Client layout: cost code, description, quantity and unit under each Phase,
 * then one total. The view (customerView) has already taken every line and Phase price out.
 */
export function EstimateCard({ estimate }: { estimate: EstimateView }) {
  // A running number across the whole Estimate, not restarted per Phase.
  const starts = estimate.phases.map((_, pi) => estimate.phases.slice(0, pi).reduce((sum, ph) => sum + ph.lines.length, 0))
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-[#e3e6eb]">
        {estimate.phases.map((phase, pi) => (
          <Fragment key={phase.name}>
            <div className={`bg-[#f6f7f9] px-3.5 py-2.5 text-[13px] font-bold ${pi ? 'border-t border-[#e3e6eb]' : ''}`}>{phase.name}</div>
            {phase.lines.map((line, i) => {
              const meta = [line.cost_code, `${qty(line.quantity)} ${line.unit}`.trim()].filter(Boolean).join(' · ')
              return (
                <div key={`${phase.name}-${i}`} className="flex gap-2 border-t border-[#eef0f3] px-3.5 py-2.5 text-[13px]">
                  <span className="w-6 shrink-0 tabular-nums text-[#465462]">{starts[pi] + i + 1}.</span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p>{line.description}</p>
                    {line.notes && <p className="whitespace-pre-wrap text-xs text-[#465462]">{line.notes}</p>}
                    {meta && <p className="text-[#465462]">{meta}</p>}
                  </div>
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
      <div className="flex items-baseline justify-between px-0.5">
        <span className="text-sm">Total</span>
        <span className="text-2xl font-bold tabular-nums">{money(estimate.total)}</span>
      </div>
    </div>
  )
}

function FileLink({ url, label }: { url: string; label: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-[14px] border border-[#e3e6eb] bg-white p-3.5 text-[#091b37] no-underline hover:border-[#f2b900]">
      <FileText size={20} className="shrink-0 text-[#465462]" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
    </a>
  )
}

function PieceTitle({ children, headingFont }: { children: string; headingFont: CSSProperties }) {
  return children ? <h2 className="m-0 text-[22px] leading-tight text-[#091b37]" style={headingFont}>{children}</h2> : null
}

/** The pieces of one Proposal, top to bottom in the office's order. */
export function ProposalPieces({ pieces, headingFont }: { pieces: PieceView[]; headingFont: CSSProperties }) {
  if (!pieces.length) {
    return <p className="text-sm leading-relaxed text-[#465462]">We’re still putting this proposal together.</p>
  }
  return (
    <div className="flex flex-col gap-6" data-testid="proposal-pieces">
      {pieces.map((p, n) => {
        switch (p.type) {
          case 'intro':
            return (
              <section key={n} className="flex flex-col gap-2">
                {p.title && <h2 className="m-0 text-[26px] leading-tight text-[#091b37] md:text-[32px]" style={headingFont}>{p.title}</h2>}
                {p.text && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[#2b3644] md:text-[17px]">{p.text}</p>}
              </section>
            )
          case 'notes':
            return (
              <section key={n} className="flex flex-col gap-2 rounded-[14px] bg-[#f6f7f9] p-4">
                <PieceTitle headingFont={headingFont}>{p.title || 'Notes'}</PieceTitle>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#2b3644]">{p.text}</p>
              </section>
            )
          case 'gallery': {
            const [first, ...rest] = p.photos
            return (
              <section key={n} className="flex flex-col gap-2">
                <PieceTitle headingFont={headingFont}>{p.title}</PieceTitle>
                {first && (
                  <a href={first.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[14px] bg-[#f6f7f9]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={first.url} alt={first.caption ?? 'Render'} loading="lazy" className="block max-h-[420px] w-full object-cover md:max-h-[560px]" />
                  </a>
                )}
                {first?.caption && <p className="text-xs text-[#465462]">{first.caption}</p>}
                {rest.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5 md:grid-cols-4 md:gap-2">
                    {rest.map((ph, i) => (
                      <a key={i} href={ph.url} target="_blank" rel="noopener noreferrer" title={ph.caption ?? undefined} className="block aspect-square overflow-hidden rounded-lg bg-[#f6f7f9]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={ph.url} alt={ph.caption ?? 'Render'} loading="lazy" className="h-full w-full object-cover" />
                      </a>
                    ))}
                  </div>
                )}
                {/* A PDF of renderings in a gallery opens as a file. */}
                {p.files.map((f, i) => <FileLink key={`f${i}`} url={f.url} label={f.caption || f.name} />)}
              </section>
            )
          }
          case 'video':
            return (
              <section key={n} className="flex flex-col gap-2">
                <PieceTitle headingFont={headingFont}>{p.title}</PieceTitle>
                <video src={p.url} controls playsInline preload="metadata" className="block w-full rounded-[14px] bg-black" />
                {p.caption && <p className="text-xs text-[#465462]">{p.caption}</p>}
              </section>
            )
          case 'floor_plans':
            return (
              <section key={n} className="flex flex-col gap-2">
                <PieceTitle headingFont={headingFont}>{p.title || 'Floor plans'}</PieceTitle>
                {p.files.map((f, i) => f.image ? (
                  <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[14px] border border-[#e3e6eb] bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.url} alt={f.caption ?? f.name} loading="lazy" className="block w-full object-contain" />
                    {f.caption && <span className="block px-3 py-2 text-xs text-[#465462]">{f.caption}</span>}
                  </a>
                ) : (
                  <FileLink key={i} url={f.url} label={f.caption || f.name} />
                ))}
              </section>
            )
          case 'estimate':
            return (
              <section key={n} className="flex flex-col gap-2">
                <PieceTitle headingFont={headingFont}>The estimate</PieceTitle>
                <EstimateCard estimate={p.estimate} />
              </section>
            )
          case 'included':
            return (
              <section key={n} className="grid gap-3 sm:grid-cols-2">
                {p.included.length > 0 && (
                  <div className="rounded-[14px] border border-[#e3e6eb] p-4">
                    <h3 className="m-0 mb-2 text-sm font-bold">Included</h3>
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
                      {p.included.map((t, i) => <li key={i} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-[#b08600]" />{t}</li>)}
                    </ul>
                  </div>
                )}
                {p.not_included.length > 0 && (
                  <div className="rounded-[14px] border border-[#e3e6eb] p-4">
                    <h3 className="m-0 mb-2 text-sm font-bold">Not included</h3>
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-[#465462]">
                      {p.not_included.map((t, i) => <li key={i} className="flex gap-2"><X size={16} className="mt-0.5 shrink-0" />{t}</li>)}
                    </ul>
                  </div>
                )}
              </section>
            )
        }
      })}
    </div>
  )
}

/** Home's photo from a piece-built Proposal: its first gallery photo. */
export function heroFromPieces(pieces: PieceView[] | null): string | null {
  for (const p of pieces ?? []) if (p.type === 'gallery' && p.photos.length) return p.photos[0].url
  return null
}

/** A one-line summary for the options list: the Estimate's total when it has one. */
export function piecesSummary(pieces: PieceView[] | null): string {
  const e = pieces?.find(p => p.type === 'estimate')
  return e && e.type === 'estimate' ? money(e.estimate.total) : 'Proposal'
}
