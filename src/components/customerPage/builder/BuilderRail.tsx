'use client'

import { ExternalLink } from 'lucide-react'
import type { Rail, RailTabKey } from '@/lib/customerPages/builderRail'
import type { Item } from '../types'
import { CopyCustomerLinkButton } from '../CopyCustomerLinkButton'

export type Selection = { tab: RailTabKey } | { itemId: string }

const isTab = (s: Selection, key: RailTabKey) => 'tab' in s && s.tab === key
const isItem = (s: Selection, id: string) => 'itemId' in s && s.itemId === id

/** The navy left rail: the Client's page tabs and their items, the Hidden list, Preview and Copy link. */
export function BuilderRail({ rail, selection, onSelect, clientName, firstName, link, path, linkEnabled }: {
  rail: Rail<Item>
  selection: Selection
  onSelect: (s: Selection) => void
  clientName: string
  firstName: string
  link: string
  path: string
  linkEnabled: boolean
}) {
  const row = 'w-full text-left px-3 py-2.5 rounded-lg text-sm flex justify-between gap-2 transition-colors'
  return (
    <aside className="bg-[#091b37] text-white px-4 py-5 flex flex-col gap-3 min-h-[640px]" data-testid="builder-rail">
      <div className="flex flex-col">
        <span className="text-xs text-[#b9c3d3]">Customer Page</span>
        <b className="text-[15px] truncate">{clientName || 'No client name yet'}</b>
      </div>

      <p className="mt-2 text-xs uppercase tracking-[1.5px] text-[#b9c3d3]">{firstName}’s tabs</p>
      <nav className="flex flex-col gap-1.5" aria-label="Customer Page tabs">
        {rail.tabs.map(t => (
          <div key={t.key} className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => onSelect({ tab: t.key })}
              aria-current={isTab(selection, t.key) ? 'true' : undefined}
              className={`${row} ${isTab(selection, t.key) ? 'bg-[#f2b900] text-[#091b37] font-bold' : 'bg-[#1c3157] hover:bg-[#24406e]'}`}
            >
              <span>{t.label}</span>
              {t.key !== 'home' && <span className={isTab(selection, t.key) ? '' : 'text-[#b9c3d3]'}>{t.items.length}</span>}
            </button>
            {t.items.map(i => (
              <button
                key={i.id}
                type="button"
                onClick={() => onSelect({ itemId: i.id })}
                aria-current={isItem(selection, i.id) ? 'true' : undefined}
                className={`ml-3 text-left px-3 py-1.5 rounded-md text-[13px] truncate ${isItem(selection, i.id) ? 'bg-[#f2b900] text-[#091b37] font-bold' : 'text-[#c9d1dd] hover:bg-[#1c3157]'}`}
              >
                {i.label}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <p className="mt-2 text-xs uppercase tracking-[1.5px] text-[#b9c3d3]">Hidden from {firstName}</p>
      <div className="flex flex-col gap-1.5" data-testid="builder-hidden">
        {rail.hidden.length === 0 && <p className="text-[13px] text-[#8a97ab]">Nothing hidden.</p>}
        {rail.hidden.map(i => (
          <button
            key={i.id}
            type="button"
            onClick={() => onSelect({ itemId: i.id })}
            aria-current={isItem(selection, i.id) ? 'true' : undefined}
            className={`text-left px-3 py-2 rounded-lg text-sm truncate border border-dashed ${isItem(selection, i.id) ? 'border-[#f2b900] text-white' : 'border-[#34496d] text-[#c9d1dd] hover:bg-[#1c3157]'}`}
          >
            {i.label}
          </button>
        ))}
      </div>

      <div className="mt-auto pt-4 flex flex-col gap-2">
        <a
          href={path}
          target="_blank"
          rel="noopener noreferrer"
          className="h-[42px] rounded-lg border border-[#34496d] text-white text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-[#1c3157]"
        >
          <ExternalLink size={14} /> Preview as {firstName}
        </a>
        {linkEnabled ? (
          <CopyCustomerLinkButton
            link={link}
            label="Copy link"
            className="h-[42px] rounded-lg bg-white text-[#091b37] text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#f2f4f7] disabled:opacity-60"
          />
        ) : (
          <p className="text-xs text-[#f2b900] text-center">The link is turned off.</p>
        )}
      </div>
    </aside>
  )
}
