'use client'

import { useState } from 'react'
import { RefreshCw } from 'lucide-react'

/**
 * The live preview: the real Client page (/c/<token>) in a phone-sized frame, so it is exactly
 * what the Client sees, whatever that page looks like (#17 restyles it). It reloads after every
 * change. Staff visits are never counted as the Client opening it.
 */
export function BuilderPreview({ path, version, firstName, linkEnabled }: {
  path: string
  version: number
  firstName: string
  linkEnabled: boolean
}) {
  const [reloads, setReloads] = useState(0)
  return (
    <section className="p-5 flex flex-col items-center gap-3 border-b border-[#dde2ea]" data-testid="builder-preview">
      <div className="w-full flex items-center justify-between">
        <b className="text-[15px]">What {firstName} sees</b>
        <button
          type="button"
          onClick={() => setReloads(n => n + 1)}
          className="inline-flex items-center gap-1 text-xs text-[#465462] hover:text-[#091b37]"
        >
          <RefreshCw size={12} /> Reload
        </button>
      </div>
      {!linkEnabled && (
        <p className="w-full text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          The link is off, so {firstName} sees “This page isn’t available”.
        </p>
      )}
      <div className="rounded-[36px] bg-[#091b37] p-2.5 shadow-lg">
        <iframe
          key={`${path}-${version}-${reloads}`}
          src={path}
          title={`The Customer Page as ${firstName} sees it`}
          className="block w-[360px] h-[680px] rounded-[28px] bg-white border-0"
        />
      </div>
    </section>
  )
}
