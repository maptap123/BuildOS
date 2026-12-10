'use client'

import { useState, useCallback, Fragment, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Plus,
  Save,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronRight,
  FileText,
  ClipboardList,
  Printer,
  ExternalLink,
  Send,
  CheckCircle2,
  X,
  Layers,
  Settings2,
  Sparkles,
  Lock,
  Unlock,
  TrendingUp,
} from 'lucide-react'
import { CostCatalogSearch } from './CostCatalogSearch'
import { EstimateLineRow, EstimateLineCard } from './EstimateLineRow'
import { EstimateTotals } from './EstimateTotals'
import { EstimateFixerPanel } from './EstimateFixerPanel'
import { DeleteEstimateButton } from './DeleteEstimateButton'
import { ContractPanel } from './ContractPanel'
import { AddToCustomerPageButton } from './AddToCustomerPageButton'
import { comparePhases, divisionPhase, UNASSIGNED_PHASE } from '@/lib/estimates/divisions'
import type { Lead, Estimate, EstimateLine, CostCatalogItem, EstimateStatus } from '@/types'
import {
  resolveProposalDisplay,
  DEFAULT_PROPOSAL_DISPLAY,
  DEFAULT_TERMS,
  type ProposalDisplay,
} from '@/lib/estimates/proposalDisplay'
import { priceEstimate } from '@/lib/estimates/totals'

interface Permissions {
  can_create: boolean
  can_edit: boolean
  can_delete: boolean
}

interface Props {
  lead: Lead
  initialEstimates: Estimate[]
  initialLines: EstimateLine[]
  permissions: Permissions
}

const STATUS_STYLES: Record<EstimateStatus, string> = {
  draft:    'bg-gray-100 text-gray-600',
  sent:     'bg-blue-50 text-blue-700',
  approved: 'bg-green-50 text-green-700',
  rejected: 'bg-red-50 text-red-700',
  voided:   'bg-gray-50 text-gray-400',
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)

/**
 * Lines under their cost code division, divisions in cost book order — 01 Plans and
 * Permits down to 25 Clean-Up, then Unassigned. The map is rebuilt sorted rather than
 * left in row order: lines arrive by sort_order, so a division Fixer priced in two
 * passes would otherwise show up as two separate headers.
 */
function groupByPhase(lines: EstimateLine[]): Map<string, EstimateLine[]> {
  const map = new Map<string, EstimateLine[]>()
  for (const l of lines) {
    const key = l.phase?.trim() || UNASSIGNED_PHASE
    const arr = map.get(key) ?? []
    arr.push(l)
    map.set(key, arr)
  }
  return new Map([...map.entries()].sort((a, b) => comparePhases(a[0], b[0])))
}

// ── Assembly definitions ───────────────────────────────────────────────────
interface AssemblyLine {
  description: string
  /** Cost book division number. The phase label is derived from it, same as every other line. */
  division: string
  uom: string
  quantity: number
  unit_cost: number
  markup_pct: number
}

interface Assembly {
  id: string
  name: string
  description: string
  lines: AssemblyLine[]
}

const ASSEMBLIES: Assembly[] = [
  {
    id: 'bathroom-remodel',
    name: 'Standard Bathroom Remodel',
    description: 'Demo, tile work, fixture install, plumbing rough',
    lines: [
      { description: 'Demolition & Disposal', division: '02', uom: 'EA', quantity: 1, unit_cost: 850, markup_pct: 15 },
      { description: 'Tile Work — Floor & Shower Surround', division: '23', uom: 'SF', quantity: 80, unit_cost: 12, markup_pct: 20 },
      { description: 'Fixture Installation (toilet, vanity, shower)', division: '14', uom: 'EA', quantity: 1, unit_cost: 1200, markup_pct: 15 },
      { description: 'Plumbing Rough-In', division: '14', uom: 'HR', quantity: 8, unit_cost: 95, markup_pct: 15 },
    ],
  },
  {
    id: 'interior-door',
    name: 'Interior Door Install',
    description: 'Pre-hung door with hardware and labor',
    lines: [
      { description: 'Pre-Hung Interior Door + Hardware', division: '20', uom: 'EA', quantity: 1, unit_cost: 185, markup_pct: 20 },
      { description: 'Door Installation Labor', division: '20', uom: 'HR', quantity: 2, unit_cost: 75, markup_pct: 15 },
    ],
  },
  {
    id: 'deck-200',
    name: 'Deck Construction — 200 sqft',
    description: 'Framing, decking boards, and finish work',
    lines: [
      { description: 'Deck Framing — Posts, Beams, Joists', division: '10', uom: 'SF', quantity: 200, unit_cost: 8, markup_pct: 15 },
      { description: 'Composite Decking Boards', division: '10', uom: 'SF', quantity: 200, unit_cost: 14, markup_pct: 20 },
      { description: 'Railing, Trim & Finish', division: '10', uom: 'LF', quantity: 60, unit_cost: 35, markup_pct: 20 },
    ],
  },
  {
    id: 'kitchen-cabinets',
    name: 'Kitchen Cabinet Install',
    description: 'Semi-custom cabinets and installation labor',
    lines: [
      { description: 'Semi-Custom Kitchen Cabinets', division: '21', uom: 'EA', quantity: 1, unit_cost: 4500, markup_pct: 20 },
      { description: 'Cabinet Installation Labor', division: '21', uom: 'HR', quantity: 16, unit_cost: 75, markup_pct: 15 },
    ],
  },
  {
    id: 'exterior-paint',
    name: 'Exterior Paint — 2000 sqft',
    description: 'Two-coat exterior paint system with labor',
    lines: [
      { description: 'Exterior Paint & Primer Materials', division: '24', uom: 'SF', quantity: 2000, unit_cost: 0.85, markup_pct: 20 },
      { description: 'Exterior Painting Labor', division: '24', uom: 'HR', quantity: 40, unit_cost: 60, markup_pct: 15 },
    ],
  },
]

/**
 * Starting points for the proposal display toggles. Each one is a complete
 * ProposalDisplay, so picking a preset resets every option rather than layering
 * on whatever was set before — the custom terms text is the one thing carried over.
 */
const PROPOSAL_PRESETS: { name: string; hint: string; display: ProposalDisplay }[] = [
  {
    name: 'Standard',
    hint: 'Numbered lines with code, qty and unit under each phase, and one grand total. No line prices.',
    display: DEFAULT_PROPOSAL_DISPLAY,
  },
  {
    name: 'Simple',
    hint: 'Item names and line totals only — no cost codes, quantities or unit prices.',
    display: {
      ...DEFAULT_PROPOSAL_DISPLAY,
      showCostCode: false,
      showQtyUnit: false,
      showUnitPrice: false,
      showLineTotal: true,
      showLineNumbers: false,
      showSummaryBar: false,
      showProposalMeta: false,
    },
  },
  {
    name: 'Total only',
    hint: 'Scope and a single price. No line items at all.',
    display: {
      ...DEFAULT_PROPOSAL_DISPLAY,
      mode: 'total_only',
      showProposalMeta: false,
      showTotalsBlock: false,
    },
  },
  {
    name: 'Contract',
    hint: 'Full itemized proposal with line numbers, terms and signature lines.',
    display: {
      ...DEFAULT_PROPOSAL_DISPLAY,
      showLineNumbers: true,
      showCostCode: true,
      showTerms: true,
      showSignature: true,
    },
  },
]

export function EstimateBuilderClient({
  lead,
  initialEstimates,
  initialLines,
  permissions,
}: Props) {
  const router = useRouter()

  const [estimates, setEstimates]             = useState<Estimate[]>(initialEstimates)
  const [activeEstimate, setActiveEstimate]   = useState<Estimate | null>(initialEstimates[0] ?? null)
  const [lines, setLines]                     = useState<EstimateLine[]>(initialLines)
  const [saving, setSaving]                   = useState(false)
  const [error, setError]                     = useState<string | null>(null)
  const [successMsg, setSuccessMsg]           = useState<string | null>(null)
  const [creating, setCreating]               = useState(false)
  // The left column is Fixer or the catalog, never both — they are two ways to do the
  // same job, and side by side neither got the room to be usable.
  const [leftTab, setLeftTab]                 = useState<'fixer' | 'catalog'>('catalog')
  const [fixerSeed, setFixerSeed]             = useState<string | null>(null)
  const [dirtyLines, setDirtyLines]           = useState<Set<string>>(new Set())
  const [collapsedPhases, setCollapsedPhases] = useState<Set<string>>(new Set())
  const [bulkMarkup, setBulkMarkup]           = useState('')

  // Scope state
  const [scopeText, setScopeText]             = useState<string>(initialEstimates[0]?.scope_text ?? '')
  const [scopeSaving, setScopeSaving]         = useState(false)

  // Proposal settings state
  const [showProposalSettings, setShowProposalSettings] = useState(false)
  const [proposalSettingsSaving, setProposalSettingsSaving] = useState(false)

  // Assembly modal
  const [showAssemblies, setShowAssemblies]   = useState(false)
  const [addingAssembly, setAddingAssembly]   = useState<string | null>(null)

  // Refs for stable autosave callback
  const linesRef          = useRef(lines)
  const dirtyLinesRef     = useRef(dirtyLines)
  const activeEstimateRef = useRef(activeEstimate)
  // Monotonically increasing token; a load only applies if its token equals the
  // current ref when the response arrives, preventing stale async loads.
  const loadSeqRef        = useRef(0)
  useEffect(() => { linesRef.current = lines },           [lines])
  useEffect(() => { dirtyLinesRef.current = dirtyLines }, [dirtyLines])
  useEffect(() => { activeEstimateRef.current = activeEstimate }, [activeEstimate])

  // Autosave — silently flush dirty lines 1.5 s after last change
  const saveLinesSilently = useCallback(async () => {
    if (!activeEstimateRef.current || dirtyLinesRef.current.size === 0) return
    const toSave = linesRef.current.filter(l => dirtyLinesRef.current.has(l.id))
    if (toSave.length === 0) return
    try {
      await Promise.all(
        toSave.map(l =>
          fetch(`/api/estimate-lines/${l.id}`, {
            method:  'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({
              description:   l.description,
              phase:         l.phase,
              cost_code:     l.cost_code,
              uom:           l.uom,
              quantity:      l.quantity,
              unit_cost:     l.unit_cost,
              labor_cost:    l.labor_cost,
              material_cost: l.material_cost,
              sub_cost:      l.sub_cost,
              markup_pct:    l.markup_pct,
              sort_order:    l.sort_order,
              notes:         l.notes,
              allowance:     l.allowance,
              internal_note: l.internal_note,
            }),
          })
        )
      )
      setDirtyLines(new Set())
    } catch {
      // silent — user can still manually save if needed
    }
  }, [])

  useEffect(() => {
    if (dirtyLines.size === 0) return
    const t = setTimeout(saveLinesSilently, 1500)
    return () => clearTimeout(t)
  }, [dirtyLines, saveLinesSilently])


  // Fixer's approved lines are written server-side, so the table has to be told.
  const reloadLines = useCallback(async () => {
    const est = activeEstimateRef.current
    if (!est) return
    const seq = loadSeqRef.current
    try {
      const res = await fetch(`/api/estimate-lines?estimate_id=${est.id}`)
      if (!res.ok) return
      const loaded: EstimateLine[] = await res.json()
      if (loadSeqRef.current !== seq || activeEstimateRef.current?.id !== est.id) return
      setLines(loaded)
      setDirtyLines(new Set())
    } catch {
      // Leave what is on screen; the next edit or save will reconcile.
    }
  }, [])

  // ── Load lines with stale-response protection ──────────────────
  async function loadLinesFor(est: Estimate, seq: number) {
    try {
      const res = await fetch(`/api/estimate-lines?estimate_id=${est.id}`)
      // Discard if another load started while this one was in flight
      if (loadSeqRef.current !== seq) return
      if (!res.ok) throw new Error('Failed to load lines')
      const loaded: EstimateLine[] = await res.json()
      if (loadSeqRef.current !== seq || activeEstimateRef.current?.id !== est.id) return
      setLines(loaded)
      setDirtyLines(new Set())
    } catch (e) {
      if (loadSeqRef.current !== seq) return
      setError(e instanceof Error ? e.message : 'Failed to load estimate lines')
    }
  }

  // ── Delete estimate ────────────────────────────────────────────
  function handleEstimateDeleted(deletedId: string) {
    const remaining = estimates.filter(e => e.id !== deletedId)
    setEstimates(remaining)
    if (activeEstimateRef.current?.id === deletedId) {
      ++loadSeqRef.current
      const next = remaining[0] ?? null
      // Sync the ref immediately so autosave does not flush lines for a deleted estimate
      activeEstimateRef.current = next
      // Clear dirty refs right away to stop any queued autosave for deleted lines
      dirtyLinesRef.current = new Set()
      setActiveEstimate(next)
      setLines([])
      setDirtyLines(new Set())
      setScopeText(next?.scope_text ?? '')
      if (next) {
        const seq = ++loadSeqRef.current
        loadLinesFor(next, seq)
      }
    }
  }

  // ── Create a new estimate ──────────────────────────────────────
  async function createEstimate() {
    setCreating(true)
    setError(null)
    try {
      const res = await fetch('/api/estimates', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ lead_id: lead.id }),
      })
      if (!res.ok) {
        const b = await res.json().catch(() => ({}))
        throw new Error(b.error ?? 'Failed to create estimate')
      }
      const est: Estimate = await res.json()
      ++loadSeqRef.current
      activeEstimateRef.current = est
      dirtyLinesRef.current = new Set()
      setEstimates(prev => [est, ...prev])
      setActiveEstimate(est)
      setLines([])
      setDirtyLines(new Set())
      setScopeText(est.scope_text ?? '')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error')
    } finally {
      setCreating(false)
    }
  }

  // ── Switch active estimate ─────────────────────────────────────
  async function switchEstimate(est: Estimate) {
    // Sync the ref immediately so autosave uses the new estimate even if the
    // React state update is batched — prevents writing to the previous estimate.
    activeEstimateRef.current = est
    dirtyLinesRef.current = new Set()
    linesRef.current = []
    setLines([])
    setDirtyLines(new Set())
    setActiveEstimate(est)
    setScopeText(est.scope_text ?? '')
    setError(null)
    const seq = ++loadSeqRef.current
    await loadLinesFor(est, seq)
  }

  // ── Add line from cost catalog ─────────────────────────────────
  async function addCatalogItem(item: CostCatalogItem) {
    if (!activeEstimate) return
    setError(null)
    try {
      const res = await fetch('/api/estimate-lines', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          estimate_id:  activeEstimate.id,
          lead_id:      lead.id,
          cost_item_id: item.id,
          description:  item.title,
          phase:        divisionPhase(item.division_num, item.cost_code, item.division_name),
          cost_code:    item.cost_code,
          uom:          item.uom,
          quantity:     1,
          // The cost book already splits every entry (unit_cost = labor + material
          // across all 5,388 rows), so carry the split rather than flattening it.
          unit_cost:    item.unit_cost,
          labor_cost:    item.labor_cost,
          material_cost: item.material_cost,
          markup_pct:   activeEstimate.markup_pct ?? 0,
          sort_order:   lines.length,
        }),
      })
      if (!res.ok) {
        const b = await res.json().catch(() => ({}))
        throw new Error(b.error ?? 'Failed to add line')
      }
      const newLine: EstimateLine = await res.json()
      setLines(prev => [...prev, newLine])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add item')
    }
  }

  // ── Add blank line manually ────────────────────────────────────
  async function addBlankLine() {
    if (!activeEstimate) return
    setError(null)
    try {
      const res = await fetch('/api/estimate-lines', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          estimate_id: activeEstimate.id,
          lead_id:     lead.id,
          description: 'New line item',
          quantity:    1,
          unit_cost:   0,
          markup_pct:  activeEstimate.markup_pct ?? 0,
          sort_order:  lines.length,
        }),
      })
      if (!res.ok) {
        const b = await res.json().catch(() => ({}))
        throw new Error(b.error ?? 'Failed to add line')
      }
      const newLine: EstimateLine = await res.json()
      setLines(prev => [...prev, newLine])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add line')
    }
  }

  // ── Add assembly ───────────────────────────────────────────────
  async function addAssembly(assembly: Assembly) {
    if (!activeEstimate) return
    setAddingAssembly(assembly.id)
    setError(null)
    try {
      const results = await Promise.all(
        assembly.lines.map((al, i) =>
          fetch('/api/estimate-lines', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({
              estimate_id: activeEstimate.id,
              lead_id:     lead.id,
              description: al.description,
              phase:       divisionPhase(al.division),
              uom:         al.uom,
              quantity:    al.quantity,
              unit_cost:   al.unit_cost,
              markup_pct:  al.markup_pct,
              sort_order:  lines.length + i,
              source:      'assembly',
            }),
          }).then(async r => {
              if (!r.ok) throw new Error(`Line POST failed: ${r.status}`)
              return r.json() as Promise<EstimateLine>
            })
        )
      )
      setLines(prev => [...prev, ...results])
      setShowAssemblies(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add assembly')
    } finally {
      setAddingAssembly(null)
    }
  }

  // ── Local field change (queues dirty) ─────────────────────────
  const handleLineChange = useCallback(
    (id: string, field: keyof EstimateLine, value: string | number | boolean) => {
      setLines(prev =>
        prev.map(l => l.id === id ? { ...l, [field]: value } : l)
      )
      // client_visible is persisted immediately in EstimateLineRow, no need to queue
      if (field !== 'client_visible') {
        setDirtyLines(prev => new Set(prev).add(id))
      }
    },
    []
  )

  // ── Set markup on every line at once ───────────────────────────
  // Lines go through the normal dirty/autosave path; the estimate's own markup_pct is
  // updated too so lines added afterwards pick up the same number.
  async function applyMarkupToAll() {
    if (!activeEstimate) return
    const pct = Number(bulkMarkup)
    if (bulkMarkup.trim() === '' || !Number.isFinite(pct) || pct < 0) {
      setError('Enter a markup of 0% or more')
      return
    }
    setError(null)
    setLines(prev => prev.map(l => ({ ...l, markup_pct: pct })))
    setDirtyLines(prev => {
      const s = new Set(prev)
      for (const l of lines) s.add(l.id)
      return s
    })
    setBulkMarkup('')
    try {
      await patchEstimate({ markup_pct: pct })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save default markup')
    }
  }

  // ── Delete line ────────────────────────────────────────────────
  async function deleteLine(id: string) {
    setError(null)
    try {
      const res = await fetch(`/api/estimate-lines?id=${id}`, { method: 'DELETE' })
      if (!res.ok && res.status !== 204) throw new Error('Failed to delete')
      setLines(prev => prev.filter(l => l.id !== id))
      setDirtyLines(prev => { const s = new Set(prev); s.delete(id); return s })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete line')
    }
  }

  // ── Save all dirty lines ───────────────────────────────────────
  async function saveEstimate() {
    if (!activeEstimate) return
    setSaving(true)
    setError(null)
    setSuccessMsg(null)
    try {
      const toSave = lines.filter(l => dirtyLines.has(l.id))
      await Promise.all(
        toSave.map(l =>
          fetch(`/api/estimate-lines/${l.id}`, {
            method:  'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({
              description:   l.description,
              phase:         l.phase,
              cost_code:     l.cost_code,
              uom:           l.uom,
              quantity:      l.quantity,
              unit_cost:     l.unit_cost,
              labor_cost:    l.labor_cost,
              material_cost: l.material_cost,
              sub_cost:      l.sub_cost,
              markup_pct:    l.markup_pct,
              sort_order:    l.sort_order,
              notes:         l.notes,
              allowance:     l.allowance,
              internal_note: l.internal_note,
            }),
          })
        )
      )
      setDirtyLines(new Set())
      setSuccessMsg('Estimate saved')
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  // ── Patch estimate header field ────────────────────────────────
  async function patchEstimate(updates: Partial<Estimate>) {
    if (!activeEstimate) return
    const res = await fetch(`/api/estimates/${activeEstimate.id}`, {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(updates),
    })
    const updated = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(updated.error ?? 'Failed to update estimate')
    setActiveEstimate(updated)
    setEstimates(prev => prev.map(est => est.id === updated.id ? updated : est))
    return updated as Estimate
  }

  // ── Save scope text ────────────────────────────────────────────
  async function saveScope() {
    if (!activeEstimate) return
    setScopeSaving(true)
    setError(null)
    try {
      await patchEstimate({ scope_text: scopeText || null } as Partial<Estimate>)
      setSuccessMsg('Scope saved')
      setTimeout(() => setSuccessMsg(null), 3000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save scope')
    } finally {
      setScopeSaving(false)
    }
  }

  // ── Confirm / unconfirm scope ──────────────────────────────────
  async function toggleScopeConfirmed() {
    if (!activeEstimate) return
    setScopeSaving(true)
    setError(null)
    try {
      await patchEstimate({ scope_confirmed: !activeEstimate.scope_confirmed } as Partial<Estimate>)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update scope confirmation')
    } finally {
      setScopeSaving(false)
    }
  }

  // ── Save proposal settings field ──────────────────────────────
  async function saveProposalSetting(field: keyof Estimate, value: boolean | string | null) {
    if (!activeEstimate) return
    setProposalSettingsSaving(true)
    try {
      await patchEstimate({ [field]: value } as Partial<Estimate>)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save proposal settings')
    } finally {
      setProposalSettingsSaving(false)
    }
  }

  // Merge a change into the resolved display config and persist the whole object,
  // so every field is explicit once the estimator touches the panel.
  async function saveProposalDisplay(patch: Partial<ProposalDisplay>) {
    if (!activeEstimate) return
    const next: ProposalDisplay = { ...resolveProposalDisplay(activeEstimate), ...patch }
    setProposalSettingsSaving(true)
    try {
      await patchEstimate({ proposal_display: next })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save proposal settings')
    } finally {
      setProposalSettingsSaving(false)
    }
  }

  async function markProposalSent() {
    if (!activeEstimate) return
    setSaving(true)
    setError(null)
    setSuccessMsg(null)
    try {
      await patchEstimate({ status: 'sent' })
      setSuccessMsg('Marked as sent. Nothing was emailed. To offer a contract, show it on the lead’s Customer Page instead.')
      setTimeout(() => setSuccessMsg(null), 12000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark proposal sent')
    } finally {
      setSaving(false)
    }
  }

  // ── Lock / unlock estimate ─────────────────────────────────────
  async function toggleLock() {
    if (!activeEstimate) return
    setSaving(true)
    setError(null)
    try {
      const nowLocked = !activeEstimate.is_locked
      await patchEstimate({
        is_locked: nowLocked,
        locked_at: nowLocked ? new Date().toISOString() : null,
        locked_by: nowLocked ? undefined : null,  // server fills locked_by via patchEstimate user context
      } as Partial<Estimate>)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update lock')
    } finally {
      setSaving(false)
    }
  }

  // ── Toggle phase collapse ──────────────────────────────────────
  function togglePhase(phase: string) {
    setCollapsedPhases(prev => {
      const s = new Set(prev)
      if (s.has(phase)) s.delete(phase); else s.add(phase)
      return s
    })
  }

  // ── Hand the estimate to Fixer ─────────────────────────────────
  // Fixer prices from JDC's own past estimates via its find_comparable_estimates
  // and add_estimate_lines tools, so the drafting happens in the assistant the
  // rest of the app uses rather than in a separate model behind this button.
  function askFixerToDraft() {
    if (!activeEstimate) return
    const scope = (scopeText ?? '').trim()
    setLeftTab('fixer')
    setFixerSeed(
      [
        scope
          ? `Draft an estimate for this scope: ${scope}`
          : 'Draft an estimate for this job. Ask me for the scope if you need it.',
        'Price it from comparable past JDC jobs.',
        'Tell me which jobs you priced from.',
      ].join('\n\n')
    )
  }

  const clearFixerSeed = useCallback(() => setFixerSeed(null), [])

  const groupedLines    = groupByPhase(lines)
  const {
    cost: totalBuilderCost, price: grandTotal, markup: totalProfit, marginPct,
  } = priceEstimate(lines)
  const hasDirty        = dirtyLines.size > 0

  // ─────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">

      {/* Header */}
      <div>
        <button
          onClick={() => router.push(`/leads/${lead.id}`)}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-navy-900 transition-colors mb-4"
        >
          <ArrowLeft size={15} />
          Back to Lead
        </button>
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3 md:gap-4">
          <div>
            <h1 className="font-display font-bold text-navy-900 text-2xl leading-tight">
              Estimate Builder
            </h1>
            <p className="text-sm text-gray-500 mt-1">{lead.title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:justify-end">
            {permissions.can_create && (
              <button
                onClick={createEstimate}
                disabled={creating}
                className="flex items-center gap-1.5 border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm font-medium px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
              >
                {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                New Estimate
              </button>
            )}
            {activeEstimate && hasDirty && (
              <button
                onClick={saveEstimate}
                disabled={saving}
                className="flex items-center gap-1.5 bg-gold-500 hover:bg-gold-600 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors shadow-sm"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {saving ? 'Saving…' : 'Save Estimate'}
              </button>
            )}
            {activeEstimate && !hasDirty && lines.length > 0 && (
              <button
                onClick={saveEstimate}
                disabled={saving}
                className="flex items-center gap-1.5 bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
              >
                <Save size={14} />
                Save
              </button>
            )}
            {activeEstimate && (
              <>
                <a
                  href={`/leads/${lead.id}/proposals/${activeEstimate.id}/print`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm font-medium px-3 py-2 rounded-lg transition-colors"
                >
                  <Printer size={14} />
                  Print / PDF
                </a>
                {activeEstimate.status === 'draft' && lines.length > 0 && permissions.can_edit && (
                  <button
                    onClick={markProposalSent}
                    disabled={saving}
                    className="flex items-center gap-1.5 border border-blue-200 text-blue-700 hover:bg-blue-50 text-sm font-medium px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    Mark as sent
                  </button>
                )}
                {activeEstimate.public_token && activeEstimate.status === 'sent' && (
                  <button
                    onClick={() => window.open(`/proposals/${activeEstimate.public_token}`, '_blank')}
                    className="flex items-center gap-1.5 border border-green-200 text-green-700 hover:bg-green-50 text-sm font-medium px-3 py-2 rounded-lg transition-colors"
                  >
                    <ExternalLink size={14} />
                    Client Link
                  </button>
                )}
                {permissions.can_edit && lines.length > 0 && (
                  <AddToCustomerPageButton
                    leadId={lead.id}
                    estimateId={activeEstimate.id}
                    refreshKey={`${activeEstimate.status}:${activeEstimate.updated_at}`}
                  />
                )}
                {permissions.can_edit && lines.length > 0 && (
                  <button
                    onClick={toggleLock}
                    disabled={saving}
                    title={activeEstimate.is_locked ? 'Unlock estimate to allow editing' : 'Lock estimate to prevent changes'}
                    className={`flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border transition-colors disabled:opacity-50 ${
                      activeEstimate.is_locked
                        ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                        : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    {activeEstimate.is_locked ? <Lock size={14} /> : <Unlock size={14} />}
                    {activeEstimate.is_locked ? 'Locked' : 'Lock'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
          <AlertCircle size={16} className="shrink-0" />
          {error}
        </div>
      )}
      {successMsg && (
        <div className="text-sm text-green-700 bg-green-50 border border-green-100 rounded-xl px-4 py-3">
          {successMsg}
        </div>
      )}

      {/* Estimate version tabs */}
      {estimates.length > 0 && (
        <div className="flex gap-1 flex-wrap items-center">
          {estimates.map(est => (
            <div key={est.id} className="flex items-center gap-0.5">
              <button
                onClick={() => switchEstimate(est)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeEstimate?.id === est.id
                    ? 'bg-navy-900 text-white'
                    : 'bg-white border border-gray-200 text-gray-500 hover:border-gray-300'
                }`}
              >
                <FileText size={11} />
                {est.title ?? `Estimate v${est.version}`}
                <span className={`text-[10px] px-1.5 py-0.5 rounded ${STATUS_STYLES[est.status as EstimateStatus]}`}>
                  {est.status}
                </span>
              </button>
              {permissions.can_delete && est.status === 'draft' && !est.is_locked && (
                <DeleteEstimateButton
                  estimate={est}
                  onDeleted={handleEstimateDeleted}
                  disabled={
                    est.id === activeEstimate?.id &&
                    (saving || scopeSaving || proposalSettingsSaving || creating || addingAssembly !== null || dirtyLines.size > 0)
                  }
                />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Profit summary bar */}
      {activeEstimate && lines.length > 0 && (
        <div className="bg-navy-900 rounded-xl px-4 md:px-6 py-4 flex flex-wrap items-center gap-3 md:gap-8">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold text-navy-400 uppercase tracking-wide mb-0.5">Builder Cost</p>
            <p className="text-lg md:text-xl font-bold text-white tabular-nums">{fmt(totalBuilderCost)}</p>
          </div>
          <span className="hidden md:inline text-navy-500 text-xl font-light select-none">+</span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold text-navy-400 uppercase tracking-wide mb-0.5">
              Profit <span className="text-gold-400">({marginPct.toFixed(1)}% margin)</span>
            </p>
            <p className="text-lg md:text-xl font-bold text-gold-400 tabular-nums">{fmt(totalProfit)}</p>
          </div>
          <span className="hidden md:inline text-navy-500 text-xl font-light select-none">=</span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold text-navy-400 uppercase tracking-wide mb-0.5">Client Total</p>
            <p className="text-xl md:text-2xl font-bold text-white tabular-nums">{fmt(grandTotal)}</p>
          </div>
          <div className="ml-auto hidden md:flex items-center gap-2">
            <TrendingUp size={14} className="text-navy-500" />
            <span className="text-xs text-navy-400">
              {lines.length} line{lines.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
      )}

      {/* Scope section */}
      {activeEstimate && (
        <div className="bg-white rounded-xl border border-border px-5 py-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-navy-800">Scope Notes</h3>
              {activeEstimate.status === 'sent' && !activeEstimate.scope_confirmed && (
                <span className="text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">
                  Scope not confirmed
                </span>
              )}
              {activeEstimate.scope_confirmed && (
                <span className="flex items-center gap-1 text-[10px] font-medium text-green-700">
                  <CheckCircle2 size={12} />
                  Confirmed
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {permissions.can_edit && (
                <>
                  <button
                    onClick={saveScope}
                    disabled={scopeSaving}
                    className="text-xs text-gray-500 hover:text-navy-800 font-medium transition-colors disabled:opacity-50"
                  >
                    {scopeSaving ? <Loader2 size={12} className="animate-spin inline" /> : 'Save'}
                  </button>
                  <button
                    onClick={toggleScopeConfirmed}
                    disabled={scopeSaving}
                    className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors disabled:opacity-50 ${
                      activeEstimate.scope_confirmed
                        ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                        : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <CheckCircle2 size={12} />
                    {activeEstimate.scope_confirmed ? 'Scope Confirmed' : 'Confirm Scope'}
                  </button>
                </>
              )}
            </div>
          </div>
          <textarea
            value={scopeText}
            onChange={e => setScopeText(e.target.value)}
            disabled={!permissions.can_edit}
            placeholder="Describe the scope of work for this estimate…"
            rows={3}
            className="w-full text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-gold-400 resize-none disabled:opacity-60"
          />
        </div>
      )}

      {/* Contract */}
      {activeEstimate && (
        <ContractPanel
          estimateId={activeEstimate.id}
          canEdit={permissions.can_edit}
          refreshKey={`${activeEstimate.status}:${activeEstimate.updated_at}:${lines.length}`}
        />
      )}

      {/* Proposal Settings */}
      {activeEstimate && permissions.can_edit && (
        <div className="bg-white rounded-xl border border-border px-5 py-4">
          <button
            onClick={() => setShowProposalSettings(v => !v)}
            className="flex items-center gap-2 w-full text-sm font-semibold text-navy-800 hover:text-navy-900 transition-colors"
          >
            {showProposalSettings ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <Settings2 size={14} className="text-gray-400" />
            Proposal Settings
            {proposalSettingsSaving && <Loader2 size={12} className="animate-spin ml-1 text-gray-400" />}
          </button>

          {showProposalSettings && (() => {
            const disp = resolveProposalDisplay(activeEstimate)
            const Toggle = ({
              checked, onChange, title, hint, disabled = false, indent = false,
            }: { checked: boolean; onChange: (v: boolean) => void; title: string; hint?: string; disabled?: boolean; indent?: boolean }) => (
              <label className={`flex items-center gap-3 ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'} ${indent ? 'ml-7' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={e => onChange(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300 text-navy-700 focus:ring-navy-500 shrink-0"
                />
                <div>
                  <p className="text-sm text-navy-800 font-medium">{title}</p>
                  {hint && <p className="text-xs text-gray-400">{hint}</p>}
                </div>
              </label>
            )
            return (
            <div className="mt-4 space-y-5">
              <p className="text-xs text-gray-400">These settings control what the client sees on both the printed proposal and the shared client link.</p>

              {/* Presets — a starting point for the toggles below, not a separate mode. */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Presets</p>
                <div className="flex flex-wrap gap-2">
                  {PROPOSAL_PRESETS.map(preset => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => saveProposalDisplay({ ...preset.display, termsText: disp.termsText })}
                      title={preset.hint}
                      className="text-xs font-semibold text-navy-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-lg px-3 py-1.5 transition-colors"
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-gray-400">Applies a full set of options below. Adjust anything afterwards.</p>
              </div>

              {/* What the client sees at all — itemized vs total only */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Proposal layout</p>
                <div className="flex flex-col gap-2">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="radio"
                      name="proposal-mode"
                      checked={disp.mode === 'itemized'}
                      onChange={() => saveProposalDisplay({ mode: 'itemized' })}
                      className="w-4 h-4 border-gray-300 text-navy-700 focus:ring-navy-500 shrink-0"
                    />
                    <div>
                      <p className="text-sm text-navy-800 font-medium">Itemized</p>
                      <p className="text-xs text-gray-400">Show line items (columns and phases configurable below)</p>
                    </div>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="radio"
                      name="proposal-mode"
                      checked={disp.mode === 'total_only'}
                      onChange={() => saveProposalDisplay({ mode: 'total_only' })}
                      className="w-4 h-4 border-gray-300 text-navy-700 focus:ring-navy-500 shrink-0"
                    />
                    <div>
                      <p className="text-sm text-navy-800 font-medium">Total only</p>
                      <p className="text-xs text-gray-400">Hide all line items and phases — client sees a single proposal total</p>
                    </div>
                  </label>
                </div>
              </div>

              {disp.mode === 'itemized' && (
                <>
                  {/* Columns the client sees */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Columns shown to client</p>
                    <div className="flex flex-col gap-2.5">
                      <Toggle checked={disp.showLineNumbers} onChange={v => saveProposalDisplay({ showLineNumbers: v })} title="Line numbers" hint="Numbers each item 1, 2, 3 down the proposal" />
                      <Toggle checked={disp.showItemTitle}   onChange={v => saveProposalDisplay({ showItemTitle: v })}   title="Item name" />
                      <Toggle checked={disp.showDescription} onChange={v => saveProposalDisplay({ showDescription: v })} title="Description / notes / allowance" />
                      <Toggle checked={disp.showCostCode}    onChange={v => saveProposalDisplay({ showCostCode: v })}    title="Cost code" />
                      <Toggle checked={disp.showQtyUnit}     onChange={v => saveProposalDisplay({ showQtyUnit: v })}     title="Quantity & unit" />
                      <Toggle checked={disp.showUnitPrice}   onChange={v => saveProposalDisplay({ showUnitPrice: v })}   title="Unit price" hint="Marked-up price per unit — not your cost" />
                      <Toggle checked={disp.showLineTotal}   onChange={v => saveProposalDisplay({ showLineTotal: v })}   title="Line total" />
                    </div>
                  </div>

                  {/* Phases (BuilderTrend "groups") */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Phases</p>
                    <div className="flex flex-col gap-2.5">
                      <Toggle checked={disp.showPhases} onChange={v => saveProposalDisplay({ showPhases: v })} title="Group lines by phase" hint="Show phase headers; unchecked shows a flat list" />
                      <Toggle checked={disp.showPhaseSubtotals} disabled={!disp.showPhases} indent onChange={v => saveProposalDisplay({ showPhaseSubtotals: v })} title="Show phase subtotals" />
                    </div>
                  </div>

                  {/* Advanced — normally hidden from clients */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide">Advanced — reveals your numbers</p>
                    <div className="flex flex-col gap-2.5 rounded-lg bg-amber-50/60 border border-amber-100 px-3 py-2.5">
                      <p className="text-xs text-amber-700">BuilderTrend never shows these to clients. Leave off unless you deliberately want the client to see them.</p>
                      <Toggle checked={disp.showUnitCost} onChange={v => saveProposalDisplay({ showUnitCost: v })} title="Show unit cost (your raw cost)" />
                      <Toggle checked={disp.showMarkup}   onChange={v => saveProposalDisplay({ showMarkup: v })}   title="Show markup %" />
                    </div>
                  </div>
                </>
              )}

              {/* Sections of the document — everything outside the line item table */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Sections on the proposal</p>
                <div className="flex flex-col gap-2.5">
                  <Toggle checked={disp.showLetterhead}   onChange={v => saveProposalDisplay({ showLetterhead: v })}   title="Letterhead" hint="JDC Construction masthead and PROPOSAL title" />
                  <Toggle checked={disp.showStatusBadge}  disabled={!disp.showLetterhead} indent onChange={v => saveProposalDisplay({ showStatusBadge: v })} title="Status badge" hint="Draft / sent / accepted pill" />
                  <Toggle checked={disp.showClientInfo}   onChange={v => saveProposalDisplay({ showClientInfo: v })}   title="Prepared For card" hint="Client name, email, phone" />
                  <Toggle checked={disp.showProjectInfo}  onChange={v => saveProposalDisplay({ showProjectInfo: v })}  title="Project card" hint="Project title, address, job type" />
                  <Toggle checked={disp.showProposalMeta} onChange={v => saveProposalDisplay({ showProposalMeta: v })} title="Proposal details card" hint="Dates and line item count" />
                  <Toggle checked={disp.showSummaryBar}   onChange={v => saveProposalDisplay({ showSummaryBar: v })}   title="Summary bar" hint="Subtotal / markup / total across the top" />
                  <Toggle checked={disp.showScope}        onChange={v => saveProposalDisplay({ showScope: v })}        title="Scope summary" hint="The scope of work block" />
                  <Toggle checked={disp.showNotes}        onChange={v => saveProposalDisplay({ showNotes: v })}        title="Notes" hint="The estimate notes block" />
                  <Toggle checked={disp.showHeaderText}   onChange={v => saveProposalDisplay({ showHeaderText: v })}   title="Header text" hint="The custom intro text below" />
                  <Toggle checked={disp.showFooterText}   onChange={v => saveProposalDisplay({ showFooterText: v })}   title="Footer text" hint="The custom closing text below" />
                  <Toggle checked={disp.showTotalsBlock}  onChange={v => saveProposalDisplay({ showTotalsBlock: v })}  title="Totals box" hint="The totals panel under the line items" />
                  <Toggle checked={disp.showGrandTotal}   onChange={v => saveProposalDisplay({ showGrandTotal: v })}   title="Grand total" hint="Off hides every proposal total — use for scope-only documents" />
                  <Toggle checked={disp.showPageFooter}   onChange={v => saveProposalDisplay({ showPageFooter: v })}   title="Page footer" hint="The small print line at the very bottom" />
                </div>
              </div>

              {/* Terms and signature — off by default, turned on per proposal */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Terms and signature</p>
                <div className="flex flex-col gap-2.5">
                  <Toggle checked={disp.showTerms}     onChange={v => saveProposalDisplay({ showTerms: v })}     title="Terms and acceptance" hint="Off by default" />
                  <Toggle checked={disp.showSignature} onChange={v => saveProposalDisplay({ showSignature: v })} title="Signature lines" hint="Off by default — signature, printed name, date" />
                </div>
                {disp.showTerms && (
                  <div className="space-y-1 pt-1">
                    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Terms text</label>
                    {/* Uncontrolled and saved on blur: every save rewrites the whole display
                        object, so saving per keystroke would race with itself. */}
                    <textarea
                      key={`terms-${activeEstimate.id}`}
                      defaultValue={disp.termsText ?? DEFAULT_TERMS.join('\n')}
                      onBlur={e => {
                        const next = e.target.value.trim()
                        const current = (disp.termsText ?? DEFAULT_TERMS.join('\n')).trim()
                        if (next === current) return
                        // Blank or unchanged-from-standard stores null, so the proposal keeps
                        // tracking the standard terms if they are ever revised.
                        saveProposalDisplay({ termsText: next && next !== DEFAULT_TERMS.join('\n') ? next : null })
                      }}
                      rows={5}
                      className="w-full text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-gold-400 resize-y"
                    />
                    <p className="text-xs text-gray-400">One bullet per line. Clear it to go back to the standard JDC terms.</p>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Header text</label>
                <textarea
                  value={activeEstimate.proposal_header_text ?? ''}
                  onChange={e => saveProposalSetting('proposal_header_text', e.target.value || null)}
                  placeholder="Optional text shown at the top of the client proposal…"
                  rows={2}
                  className="w-full text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-gold-400 resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Footer text</label>
                <textarea
                  value={activeEstimate.proposal_footer_text ?? ''}
                  onChange={e => saveProposalSetting('proposal_footer_text', e.target.value || null)}
                  placeholder="Optional text shown at the bottom of the client proposal…"
                  rows={2}
                  className="w-full text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-gold-400 resize-none"
                />
              </div>
            </div>
            )
          })()}
        </div>
      )}

      {/* No estimate yet */}
      {estimates.length === 0 && (
        <div className="bg-white rounded-xl border border-border flex flex-col items-center justify-center py-16 gap-3">
          <ClipboardList size={36} className="text-gray-200" />
          <p className="text-gray-400 text-sm">No estimates yet for this lead</p>
          {permissions.can_create && (
            <button
              onClick={createEstimate}
              disabled={creating}
              className="flex items-center gap-1.5 bg-gold-500 hover:bg-gold-600 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors mt-1"
            >
              {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Create First Estimate
            </button>
          )}
        </div>
      )}

      {/* Main estimate layout */}
      {activeEstimate && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* Left: Fixer and the cost catalog, one at a time. Totals stay put. */}
          <div className="lg:col-span-1 space-y-3">
            {activeEstimate.is_locked && (
              <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                <Lock size={13} className="shrink-0" />
                Estimate is locked. Unlock to make changes.
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
                <button
                  onClick={() => setLeftTab('fixer')}
                  className={`flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-md transition-colors ${
                    leftTab === 'fixer'
                      ? 'bg-white text-navy-900 shadow-sm'
                      : 'text-gray-500 hover:text-navy-700'
                  }`}
                >
                  <Sparkles size={12} />
                  Fixer
                </button>
                <button
                  onClick={() => setLeftTab('catalog')}
                  className={`text-xs font-medium px-2.5 py-1 rounded-md transition-colors ${
                    leftTab === 'catalog'
                      ? 'bg-white text-navy-900 shadow-sm'
                      : 'text-gray-500 hover:text-navy-700'
                  }`}
                >
                  Catalog
                </button>
              </div>
              <div className="flex items-center gap-2">
                {permissions.can_create && !activeEstimate.is_locked && (
                  <button
                    onClick={askFixerToDraft}
                    title="Fixer prices it from past JDC jobs"
                    className="flex items-center gap-1 text-xs text-purple-600 hover:text-purple-800 font-medium transition-colors"
                  >
                    <Sparkles size={12} />
                    Ask Fixer
                  </button>
                )}
                {permissions.can_create && !activeEstimate.is_locked && (
                  <button
                    onClick={() => setShowAssemblies(true)}
                    className="flex items-center gap-1 text-xs text-navy-600 hover:text-navy-800 font-medium transition-colors"
                  >
                    <Layers size={12} />
                    Assemblies
                  </button>
                )}
                {permissions.can_create && !activeEstimate.is_locked && (
                  <button
                    onClick={addBlankLine}
                    className="flex items-center gap-1 text-xs text-gold-600 hover:text-gold-700 font-medium transition-colors"
                  >
                    <Plus size={12} />
                    Blank line
                  </button>
                )}
              </div>
            </div>

            {leftTab === 'fixer' ? (
              <EstimateFixerPanel
                key={activeEstimate.id}
                estimateId={activeEstimate.id}
                scopeText={scopeText}
                canCreate={permissions.can_create}
                isLocked={activeEstimate.is_locked}
                seedDraft={fixerSeed}
                onSeedConsumed={clearFixerSeed}
                onLinesChanged={reloadLines}
              />
            ) : (
              <CostCatalogSearch onSelect={permissions.can_create && !activeEstimate.is_locked ? addCatalogItem : () => {}} />
            )}

            <EstimateTotals lines={lines} />
          </div>

          {/* Right: Line items table */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl border border-border overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-gray-100">
                <div>
                  <h2 className="font-display font-semibold text-navy-900 text-base">
                    {activeEstimate.title ?? `Estimate v${activeEstimate.version}`}
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {lines.length} line{lines.length !== 1 ? 's' : ''}
                    {lines.length > 0 && (
                      <> · cost {fmt(totalBuilderCost)} → price {fmt(grandTotal)}</>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {hasDirty && (
                    <span className="text-[10px] text-gray-400 font-medium bg-gray-100 px-2 py-1 rounded-full animate-pulse">
                      Saving…
                    </span>
                  )}
                  {permissions.can_edit && !activeEstimate.is_locked && lines.length > 0 && (
                    <form
                      onSubmit={e => { e.preventDefault(); applyMarkupToAll() }}
                      className="flex items-center gap-1"
                      title="Set the same markup on every line"
                    >
                      <label htmlFor="bulk-markup" className="text-xs text-gray-500 whitespace-nowrap">
                        Markup all
                      </label>
                      <div className="relative">
                        <input
                          id="bulk-markup"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          value={bulkMarkup}
                          onChange={e => setBulkMarkup(e.target.value)}
                          placeholder={String(activeEstimate.markup_pct ?? 0)}
                          className="w-16 text-right text-xs border border-gray-200 rounded-md pl-2 pr-5 py-1.5 focus:outline-none focus:ring-1 focus:ring-gold-400"
                        />
                        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">%</span>
                      </div>
                      <button
                        type="submit"
                        disabled={bulkMarkup.trim() === ''}
                        className="text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 disabled:opacity-40 px-2.5 py-1.5 rounded-md transition-colors"
                      >
                        Apply
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {lines.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-gray-400 text-sm gap-2">
                  <FileText size={28} className="text-gray-200" />
                  No line items yet
                  <p className="text-xs text-gray-300">Search the cost catalog on the left to add items</p>
                  {permissions.can_create && (
                    <div className="flex items-center gap-3 mt-2">
                      <button
                        onClick={addBlankLine}
                        className="text-gold-600 hover:text-gold-700 font-medium text-sm transition-colors"
                      >
                        Add a blank line →
                      </button>
                      <span className="text-gray-200">or</span>
                      <button
                        onClick={() => setShowAssemblies(true)}
                        className="flex items-center gap-1 text-navy-600 hover:text-navy-800 font-medium text-sm transition-colors"
                      >
                        <Layers size={14} />
                        Add assembly
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-[10px] text-gray-400 font-medium uppercase tracking-wide">
                        <th className="pl-3 pr-1 py-2.5 w-6" />
                        <th className="px-1 py-2.5 w-6" title="Client visibility" />
                        <th className="px-2 py-2.5 text-left">Description</th>
                        <th className="px-2 py-2.5 text-left w-28 hidden md:table-cell">Phase</th>
                        <th className="px-2 py-2.5 text-center w-16 hidden md:table-cell">UOM</th>
                        <th className="px-2 py-2.5 text-right w-20">Qty</th>
                        <th className="px-2 py-2.5 text-right w-24">Labor</th>
                        <th className="px-2 py-2.5 text-right w-24">Matl</th>
                        <th className="px-2 py-2.5 text-right w-24">Sub</th>
                        <th className="px-2 py-2.5 text-right w-28" title="Labor + material + sub">Unit Cost</th>
                        <th className="px-2 py-2.5 text-right w-28">Cost</th>
                        <th className="px-2 py-2.5 text-right w-20 hidden md:table-cell">Markup</th>
                        <th className="px-2 py-2.5 text-right w-28">Price</th>
                        <th className="pr-3 pl-1 py-2.5 w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from(groupedLines.entries()).map(([phase, phaseLines]) => {
                        const {
                          cost: phaseBuilderCost, price: phaseTotal, markup: phaseProfit,
                        } = priceEstimate(phaseLines)
                        const isCollapsed      = collapsedPhases.has(phase)
                        return (
                          <Fragment key={phase}>
                            <tr
                              className="bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                              onClick={() => togglePhase(phase)}
                            >
                              <td className="pl-3 pr-1 py-2">
                                {isCollapsed
                                  ? <ChevronRight size={12} className="text-gray-400" />
                                  : <ChevronDown  size={12} className="text-gray-400" />
                                }
                              </td>
                              <td colSpan={9} className="px-2 py-2">
                                <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                                  {phase}
                                </span>
                                <span className="text-[10px] text-gray-400 ml-2">
                                  {phaseLines.length} item{phaseLines.length !== 1 ? 's' : ''}
                                </span>
                              </td>
                              <td className="px-2 py-2 text-right">
                                <span className="text-[10px] text-gray-400 tabular-nums">{fmt(phaseBuilderCost)}</span>
                              </td>
                              <td className="px-2 py-2 text-right hidden md:table-cell">
                                <span className="text-[10px] text-gold-500 tabular-nums">+{fmt(phaseProfit)}</span>
                              </td>
                              <td className="px-2 py-2 text-right">
                                <span className="text-xs font-semibold text-navy-700 tabular-nums">
                                  {fmt(phaseTotal)}
                                </span>
                              </td>
                              <td className="pr-3 pl-1 py-2" />
                            </tr>

                            {!isCollapsed && phaseLines.map(line => (
                              <EstimateLineRow
                                key={line.id}
                                line={line}
                                canEdit={permissions.can_edit && !activeEstimate.is_locked}
                                canDelete={permissions.can_delete && !activeEstimate.is_locked}
                                onChange={handleLineChange}
                                onDelete={deleteLine}
                              />
                            ))}
                          </Fragment>
                        )
                      })}
                    </tbody>

                    <tfoot>
                      <tr className="border-t-2 border-gray-200 bg-gray-50">
                        <td colSpan={10} className="px-5 py-3 text-xs text-gray-500 font-medium uppercase tracking-wide">
                          Grand Total
                        </td>
                        <td className="px-2 py-3 text-right">
                          <span className="text-sm font-semibold text-gray-500 tabular-nums">{fmt(totalBuilderCost)}</span>
                        </td>
                        <td className="px-2 py-3 hidden md:table-cell" />
                        <td className="px-2 py-3 text-right">
                          <span className="font-bold text-navy-900 tabular-nums">{fmt(grandTotal)}</span>
                        </td>
                        <td className="pr-3 pl-1 py-3" />
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Mobile card list — no sideways scrolling */}
                <div className="md:hidden">
                  {Array.from(groupedLines.entries()).map(([phase, phaseLines]) => {
                    const phaseTotal  = priceEstimate(phaseLines).price
                    const isCollapsed = collapsedPhases.has(phase)
                    return (
                      <div key={phase}>
                        <button
                          onClick={() => togglePhase(phase)}
                          className="w-full flex items-center gap-2 bg-gray-50 hover:bg-gray-100 transition-colors px-4 py-2.5 border-y border-gray-100 text-left"
                        >
                          {isCollapsed
                            ? <ChevronRight size={12} className="text-gray-400 shrink-0" />
                            : <ChevronDown  size={12} className="text-gray-400 shrink-0" />
                          }
                          <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide truncate">
                            {phase}
                          </span>
                          <span className="text-[10px] text-gray-400 shrink-0">
                            {phaseLines.length} item{phaseLines.length !== 1 ? 's' : ''}
                          </span>
                          <span className="ml-auto text-xs font-semibold text-navy-700 tabular-nums shrink-0">
                            {fmt(phaseTotal)}
                          </span>
                        </button>

                        {!isCollapsed && (
                          <div className="divide-y divide-gray-50">
                            {phaseLines.map(line => (
                              <EstimateLineCard
                                key={line.id}
                                line={line}
                                canEdit={permissions.can_edit && !activeEstimate.is_locked}
                                canDelete={permissions.can_delete && !activeEstimate.is_locked}
                                onChange={handleLineChange}
                                onDelete={deleteLine}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}

                  <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-t-2 border-gray-200">
                    <span className="text-xs text-gray-500 font-medium uppercase tracking-wide">Grand Total</span>
                    <span className="text-xs text-gray-400 tabular-nums">cost {fmt(totalBuilderCost)}</span>
                    <span className="font-bold text-navy-900 tabular-nums">{fmt(grandTotal)}</span>
                  </div>
                </div>
                </>
              )}

              {/* Footer action bar */}
              {activeEstimate && (
                <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50">
                  {permissions.can_create && (
                    <button
                      onClick={addBlankLine}
                      className="flex items-center gap-1.5 text-xs text-gold-600 hover:text-gold-700 font-medium transition-colors"
                    >
                      <Plus size={12} />
                      Add blank line
                    </button>
                  )}
                  <div className="flex items-center gap-2 ml-auto">
                    {hasDirty && (
                      <button
                        onClick={saveEstimate}
                        disabled={saving}
                        className="flex items-center gap-1.5 bg-gold-500 hover:bg-gold-600 disabled:opacity-60 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
                      >
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                        {saving ? 'Saving…' : 'Save Estimate'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assemblies modal */}
      {showAssemblies && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div>
                <h2 className="font-display font-bold text-navy-900 text-lg">Add Assembly</h2>
                <p className="text-xs text-gray-400 mt-0.5">Add a preset group of line items at once</p>
              </div>
              <button
                onClick={() => setShowAssemblies(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <div className="overflow-y-auto p-6 space-y-3">
              {ASSEMBLIES.map(assembly => (
                <div
                  key={assembly.id}
                  className="flex items-start justify-between gap-4 p-4 rounded-xl border border-gray-200 hover:border-gold-300 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-navy-800 text-sm">{assembly.name}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{assembly.description}</p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {assembly.lines.map((al, i) => (
                        <span
                          key={i}
                          className="text-[10px] bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full"
                        >
                          {al.description}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <span className="text-[10px] text-gray-400 font-medium">
                      {assembly.lines.length} line{assembly.lines.length !== 1 ? 's' : ''}
                    </span>
                    <button
                      onClick={() => addAssembly(assembly)}
                      disabled={addingAssembly !== null}
                      className="flex items-center gap-1.5 bg-navy-900 hover:bg-navy-800 disabled:opacity-50 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
                    >
                      {addingAssembly === assembly.id ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Plus size={12} />
                      )}
                      Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
