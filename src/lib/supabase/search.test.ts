import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { ilikeAny } from './search'

describe('ilikeAny (text search across columns)', () => {
  test('matches the text anywhere in every column', () => {
    assert.equal(ilikeAny(['name', 'city'], 'bry'), 'name.ilike.%bry%,city.ilike.%bry%')
  })

  test('characters that would break the filter or act as wildcards become "anything here"', () => {
    assert.equal(ilikeAny(['site_address'], '12 Main St, Apt (B)'), 'site_address.ilike.%12 Main St%Apt%B%')
    assert.equal(ilikeAny(['name'], '50%_off*"\\'), 'name.ilike.%50%off%')
  })

  test('blank text filters nothing', () => {
    assert.equal(ilikeAny(['name'], '   '), null)
    assert.equal(ilikeAny(['name'], ',,'), null)
  })
})
