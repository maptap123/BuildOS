// The Estimate builder's "Add to Customer Page" shortcut (issue #20): where one Estimate stands
// on its Lead's or Job's Customer Page. Nothing is added or shown until the office clicks.

export type EstimateOnPage =
  | { state: 'addable' }
  | { state: 'shown' | 'hidden'; itemId: string }
  | { state: 'unavailable' }

interface PageView {
  items: { id: string; kind: string; ref_id: string; shown: boolean }[]
  addable: { estimates?: { id: string }[] }
}

export function estimateOnPage(page: PageView, estimateId: string): EstimateOnPage {
  const item = page.items.find(i => i.kind === 'estimate' && i.ref_id === estimateId)
  if (item) return { state: item.shown ? 'shown' : 'hidden', itemId: item.id }
  if (page.addable.estimates?.some(e => e.id === estimateId)) return { state: 'addable' }
  return { state: 'unavailable' }
}
