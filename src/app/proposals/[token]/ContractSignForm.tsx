'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eraser, Loader2, PenLine, Plus, X } from 'lucide-react'
import { CONSENT_TEXT } from '@/lib/contracts/wording'

/** A finger/mouse signature box. Reports a PNG data URL, or null when empty. */
function SignaturePad({ onChange }: { onChange: (png: string | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const inked = useRef(false)

  useEffect(() => {
    const canvas = canvasRef.current!
    const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1))
    const { width, height } = canvas.getBoundingClientRect()
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    const ctx = canvas.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#0f2a4a'
  }, [])

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault()
    canvasRef.current!.setPointerCapture(e.pointerId)
    drawing.current = true
    const ctx = canvasRef.current!.getContext('2d')!
    const p = point(e)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(p.x + 0.1, p.y + 0.1)
    ctx.stroke()
    inked.current = true
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    e.preventDefault()
    const ctx = canvasRef.current!.getContext('2d')!
    const p = point(e)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  function up() {
    if (!drawing.current) return
    drawing.current = false
    onChange(inked.current ? canvasRef.current!.toDataURL('image/png') : null)
  }
  function clear() {
    const c = canvasRef.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    inked.current = false
    onChange(null)
  }

  return (
    <div className="space-y-1">
      <div className="relative rounded-lg border-2 border-dashed border-gray-300 bg-white">
        <canvas
          ref={canvasRef}
          className="block w-full h-36 touch-none cursor-crosshair"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          aria-label="Draw your signature"
        />
        <span className="pointer-events-none absolute left-3 bottom-2 text-xs text-gray-300 flex items-center gap-1">
          <PenLine size={12} /> Sign here
        </span>
      </div>
      <button type="button" onClick={clear} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800">
        <Eraser size={12} /> Clear
      </button>
    </div>
  )
}

interface Signer { name: string; png: string | null }

interface FormProps {
  signUrl: string
  ownerNames: string
  /** Defaults are the Contract's; a Change Order passes its own. */
  intro?: string
  buttonLabel?: string
  consentText?: string
  action?: string
  /** More fields sent with the signature (a Change Order sends the version the Homeowner read). */
  extra?: Record<string, unknown>
}

export function ContractSignForm({
  signUrl, ownerNames,
  intro = 'Please review the estimate and contract above. Signing accepts the estimate and the contract.',
  buttonLabel = 'Sign contract',
  consentText = CONSENT_TEXT,
  action = 'sign_contract',
  extra,
}: FormProps) {
  const router = useRouter()
  const [consent, setConsent] = useState(false)
  const [signers, setSigners] = useState<Signer[]>([{ name: '', png: null }])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const set = (i: number, patch: Partial<Signer>) =>
    setSigners(list => list.map((s, j) => (j === i ? { ...s, ...patch } : s)))

  const ready = consent && signers.every(s => s.name.trim() && s.png)

  async function sign() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(signUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...extra,
          action,
          consent,
          signers: signers.map(s => ({ name: s.name.trim(), signature_png: s.png })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-center text-sm text-gray-500">{intro}</p>

      {signers.map((s, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              {i === 0 ? 'Owner signature' : 'Second owner (optional)'}
            </p>
            {i > 0 && (
              <button type="button" onClick={() => setSigners(list => list.slice(0, 1))} className="text-gray-400 hover:text-gray-700" aria-label="Remove second owner">
                <X size={16} />
              </button>
            )}
          </div>
          <input
            value={s.name}
            onChange={e => set(i, { name: e.target.value })}
            className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-base text-gray-800 outline-none focus:border-[#0f2a4a] focus:ring-2 focus:ring-blue-100"
            placeholder={i === 0 && ownerNames ? `Full name (for example ${ownerNames.split(/ and |,|&/)[0].trim()})` : 'Full name'}
            autoComplete="name"
          />
          <SignaturePad onChange={png => set(i, { png })} />
        </div>
      ))}

      {signers.length === 1 && (
        <button
          type="button"
          onClick={() => setSigners(list => [...list, { name: '', png: null }])}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0f2a4a] hover:underline"
        >
          <Plus size={14} /> Add a second owner (optional)
        </button>
      )}

      <label className="flex items-start gap-3 rounded-xl bg-blue-50/60 border border-blue-100 px-4 py-3 cursor-pointer">
        <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#0f2a4a]" />
        <span className="text-sm text-gray-700">{consentText}</span>
      </label>

      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2 text-center">{error}</p>
      )}

      <button
        onClick={sign}
        disabled={!ready || busy}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-green-600 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-green-700 disabled:opacity-40"
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <PenLine size={18} />}
        {buttonLabel}
      </button>
    </div>
  )
}
