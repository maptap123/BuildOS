import { test } from 'vitest'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { BUILDOS_GUIDE, guidedPages } from './guide'

const APP_DIR = join(__dirname, '..', '..', 'app')

/** Every page.tsx under src/app, as its URL pattern: route groups dropped, e.g. /jobs/[id]/budget. */
function appPages(dir = APP_DIR): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...appPages(full))
    else if (/^page\.(tsx|ts|jsx|js)$/.test(entry.name)) {
      const segments = relative(APP_DIR, dir).split(sep).filter(s => s && !/^\(.*\)$/.test(s))
      found.push('/' + segments.join('/'))
    }
  }
  return found
}

test('every BuildOS page has a guide entry (add one in src/lib/fixer/guide.ts)', () => {
  const guided = new Set(guidedPages())
  const missing = appPages().filter(p => !guided.has(p))
  assert.deepEqual(missing, [], `Pages with no guide entry: ${missing.join(', ')}`)
})

test('the guide names no page that does not exist', () => {
  const real = new Set(appPages())
  const stale = guidedPages().filter(p => !real.has(p))
  assert.deepEqual(stale, [], `Guide pages that are not in src/app: ${stale.join(', ')}`)
})

test('every feature says what it is and what Fixer can do there', () => {
  const ids = BUILDOS_GUIDE.features.map(f => f.id)
  assert.equal(new Set(ids).size, ids.length, 'feature ids are unique')
  for (const f of BUILDOS_GUIDE.features) {
    assert.ok(f.name.trim() && f.what.trim() && f.fixer.trim(), f.id)
  }
})

test('what\'s new is dated and newest first', () => {
  const dates = BUILDOS_GUIDE.whatsNew.map(n => n.date)
  for (const d of dates) assert.match(d, /^\d{4}-\d{2}-\d{2}$/)
  assert.deepEqual(dates, [...dates].sort().reverse())
})
