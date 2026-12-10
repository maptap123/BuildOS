import { test } from 'vitest'
import assert from 'node:assert/strict'
import { parseAction } from './server'
import { mediaHeaders } from './media'

// Photos and files on the Customer Page (issue #18): what the office can ask to add.

test('a photo can be added from an upload or a Daily Log, with a caption', () => {
  assert.deepEqual(parseAction({ action: 'add_photo', source: 'upload', storage_path: 'page/1.jpg', caption: ' Before ' }),
    { action: 'add_photo', photo: { source: 'upload', storage_path: 'page/1.jpg' }, caption: 'Before', shown: false })
  assert.deepEqual(parseAction({ action: 'add_photo', source: 'log_photo', log_photo_id: 'lp1', shown: true }),
    { action: 'add_photo', photo: { source: 'log_photo', log_photo_id: 'lp1' }, caption: null, shown: true })
})

test('a file is added by its id in the Job folder', () => {
  assert.deepEqual(parseAction({ action: 'add_file', item_id: 'ABC!123' }),
    { action: 'add_file', item_id: 'ABC!123', caption: null, shown: false })
})

test('a photo or file the office did not say where to find is refused', () => {
  assert.equal(parseAction({ action: 'add_photo', source: 'upload' }), null)
  assert.equal(parseAction({ action: 'add_photo', source: 'somewhere', storage_path: 'x' }), null)
  assert.equal(parseAction({ action: 'add_file' }), null)
  assert.equal(parseAction({ action: 'add_file', item_id: '../../etc' }), null)
})

// --- Serving them to the Client ---

test('a PDF or photo opens in the browser; download asks for a download', () => {
  assert.match(mediaHeaders('Floor plan.pdf', 'application/pdf', false)['Content-Disposition'], /^inline;/)
  assert.match(mediaHeaders('Kitchen.jpg', 'image/jpeg', false)['Content-Disposition'], /^inline;/)
  assert.match(mediaHeaders('Floor plan.pdf', 'application/pdf', true)['Content-Disposition'], /^attachment;/)
})

test('a file that could run script on our site always downloads, never shown', () => {
  for (const type of ['image/svg+xml', 'text/html', 'application/xml']) {
    const h = mediaHeaders('plan.svg', type, false)
    assert.match(h['Content-Disposition'], /^attachment;/)
    assert.equal(h['Content-Type'], 'application/octet-stream')
    assert.match(h['Content-Security-Policy'], /sandbox/)
  }
})

test('a PDF is not sandboxed, so the browser can show it', () => {
  assert.equal(mediaHeaders('Spec.pdf', 'application/pdf', false)['Content-Security-Policy'], undefined)
})
