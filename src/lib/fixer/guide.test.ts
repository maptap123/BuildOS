import { test } from 'vitest'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { BUILDOS_GUIDE, guidedPages, inAppLinkIn } from './guide'
import { FIXER_TOOLS } from './tools'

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

test('no feature is still a seed entry from #22', () => {
  const seeds = BUILDOS_GUIDE.features.filter(f => (f as { seed?: boolean }).seed).map(f => f.id)
  assert.deepEqual(seeds, [], `Seed entries still to write: ${seeds.join(', ')}`)
})

test('every tool the guide names is a real Fixer tool', () => {
  const real = new Set(FIXER_TOOLS.map(t => t.name))
  for (const f of BUILDOS_GUIDE.features) {
    const named = f.fixer.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? []
    const unknown = named.filter(n => !real.has(n))
    assert.deepEqual(unknown, [], `${f.id} names tools that do not exist: ${unknown.join(', ')}`)
  }
})

test('Fixer can read every feature the Office team works in', () => {
  for (const id of ['leads', 'customer-page', 'proposals', 'contracts', 'change-orders', 'selections', 'templates', 'vendors', 'contacts', 'documents', 'time-clock', 'meetings']) {
    const f = BUILDOS_GUIDE.features.find(x => x.id === id)
    assert.ok(f, `no ${id} entry`)
    assert.match(f!.fixer, /\b[a-z]+_[a-z_]+\b/, `${id} names no tool`)
  }
})

test('a BuildOS link in Fixer\'s reply opens that in-app page', () => {
  assert.equal(inAppLinkIn('Here it is: https://buildos.app/jobs/3f2a-9c/budget.'), '/jobs/3f2a-9c/budget')
  assert.equal(inAppLinkIn('See https://x.vercel.app/meetings'), '/meetings')
  assert.equal(inAppLinkIn('Open (https://x.app/chat/abc-1)'), '/chat/abc-1')
  assert.equal(inAppLinkIn('https://x.app/leads/77/estimate'), '/leads/77/estimate')
  // Links meant for Homeowners, and pages BuildOS doesn't have, are not opened.
  assert.equal(inAppLinkIn('Their page: https://x.app/c/abcdefabcdefabcdefabcdef'), null)
  assert.equal(inAppLinkIn('https://x.app/nowhere/here'), null)
  assert.equal(inAppLinkIn('No link here'), null)
})
