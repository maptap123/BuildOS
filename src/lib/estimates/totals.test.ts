import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { priceEstimate, priceLine } from './totals'

describe('priceLine', () => {
  test('cost is quantity times unit cost, price adds the markup', () => {
    assert.deepEqual(priceLine({ quantity: 10, unit_cost: 25, markup_pct: 50 }), {
      cost: 250, markup: 125, price: 375, unitPrice: 37.5,
    })
  })

  test('the labor + material + sub split wins over a stored unit cost', () => {
    const p = priceLine({ quantity: 2, unit_cost: 999, markup_pct: 0, labor_cost: 10, material_cost: 5, sub_cost: null })
    assert.equal(p.cost, 30)
  })

  test('a line with no split uses its unit cost', () => {
    const p = priceLine({ quantity: 2, unit_cost: 40, markup_pct: 0, labor_cost: null, material_cost: null, sub_cost: null })
    assert.equal(p.cost, 80)
  })

  test('numbers stored as text are read as numbers', () => {
    assert.equal(priceLine({ quantity: '3', unit_cost: '10.5', markup_pct: '20' }).price, 37.8)
  })

  test('blank or missing fields count as zero instead of breaking the total', () => {
    assert.deepEqual(priceLine({ quantity: null, unit_cost: 10, markup_pct: 50 }), { cost: 0, markup: 0, price: 0, unitPrice: 15 })
    assert.equal(priceLine({ quantity: 1, unit_cost: '', markup_pct: undefined }).price, 0)
    assert.equal(priceLine({ quantity: 2, unit_cost: 10, markup_pct: null }).price, 20)
  })
})

describe('priceEstimate', () => {
  test('adds up cost, markup and price, and gives the margin on price', () => {
    const t = priceEstimate([
      { quantity: 1, unit_cost: 100, markup_pct: 50 },
      { quantity: 2, unit_cost: 50, markup_pct: 0 },
    ])
    assert.deepEqual(t, { cost: 200, markup: 50, price: 250, marginPct: 20 })
  })

  test('an empty estimate is all zeros, margin included', () => {
    assert.deepEqual(priceEstimate([]), { cost: 0, markup: 0, price: 0, marginPct: 0 })
  })
})
