/**
 * Estimate money
 * ==============
 * The one place an Estimate line's cost, markup and price are worked out, and the one place
 * they are added up. Every screen, printout, Fixer tool and server total goes through here,
 * so a rule changed here changes everywhere at once.
 *
 *   cost      = quantity × unit cost      (unit cost = labor + material + sub when split)
 *   markup    = cost × markup %
 *   price     = cost + markup             (what the Client pays)
 *   margin %  = markup ÷ price
 *
 * Callers pass rows as they come from the database: numbers may be text, blank or missing,
 * and those count as zero rather than turning a total into NaN. Nothing is rounded here;
 * round when displaying or storing.
 */
import { lineUnitCost, toCost } from './costBreakdown'

type Amount = number | string | null | undefined

/** The fields pricing reads. Extra fields on the row are ignored. */
export interface PricedLine {
  quantity: Amount
  unit_cost: Amount
  markup_pct: Amount
  labor_cost?: Amount
  material_cost?: Amount
  sub_cost?: Amount
}

export interface LinePrice {
  cost: number
  markup: number
  price: number
  /** The marked-up price of one unit: what the Client sees as "unit price". */
  unitPrice: number
}

export interface EstimateTotals {
  cost: number
  markup: number
  price: number
  /** Markup as a percent of price; 0 for an empty Estimate. */
  marginPct: number
}

const num = (v: Amount): number => toCost(v) ?? 0

export function priceLine(line: PricedLine): LinePrice {
  const unitCost = lineUnitCost({
    unit_cost: num(line.unit_cost),
    labor_cost: toCost(line.labor_cost),
    material_cost: toCost(line.material_cost),
    sub_cost: toCost(line.sub_cost),
  })
  const rate = num(line.markup_pct) / 100
  const cost = num(line.quantity) * unitCost
  const markup = cost * rate
  return { cost, markup, price: cost + markup, unitPrice: unitCost * (1 + rate) }
}

/** Totals for any set of lines: a whole Estimate, one Phase, or the Client-visible lines. */
export function priceEstimate(lines: readonly PricedLine[]): EstimateTotals {
  let cost = 0
  let markup = 0
  for (const line of lines) {
    const p = priceLine(line)
    cost += p.cost
    markup += p.markup
  }
  const price = cost + markup
  return { cost, markup, price, marginPct: price > 0 ? (markup / price) * 100 : 0 }
}
