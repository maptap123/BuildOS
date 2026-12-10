import { test } from 'vitest'
import assert from 'node:assert/strict'
import { allowedLink, composeBody, unknownMentions } from './fixerPost'

const APP = 'https://build-os-eight.vercel.app'

test('only https links to the app or company SharePoint are allowed', () => {
  assert.ok(allowedLink('https://jdcremodeling.sharepoint.com/sites/Documents/Kinnett/plans.pdf', APP))
  assert.ok(allowedLink(`${APP}/api/documents/abc/download`, APP))
  assert.equal(allowedLink('http://jdcremodeling.sharepoint.com/x', APP), null)
  assert.equal(allowedLink('https://evil.com/x.pdf', APP), null)
  assert.equal(allowedLink('https://sharepoint.com.evil.com/x', APP), null)
  assert.equal(allowedLink('https://user:pw@jdcremodeling.sharepoint.com/x', APP), null)
  assert.equal(allowedLink('javascript:alert(1)', APP), null)
  assert.equal(allowedLink('not a url', APP), null)
})

test('files go under the text, one per line', () => {
  assert.equal(
    composeBody('  @Jason — Kinnett info  ', [{ label: 'Plans\n(6 sheets)', url: 'https://a.sharepoint.com/p.pdf' }]),
    '@Jason — Kinnett info\n\n📎 Plans (6 sheets): https://a.sharepoint.com/p.pdf',
  )
  assert.equal(composeBody('Hi', []), 'Hi')
})

test('an @name nobody in the chat has is caught', () => {
  const people = [{ id: '1', full_name: 'Jason Smith' }, { id: '2', full_name: 'Lisa Cox' }]
  assert.deepEqual(unknownMentions('@Jason see plans, @Fixer too', people), [])
  assert.deepEqual(unknownMentions('@Jason Smith and @lisa', people), [])
  assert.deepEqual(unknownMentions('@Evelyn can you check', people), ['Evelyn'])
  assert.deepEqual(unknownMentions('email jason@jdc.com', people), [])
})
