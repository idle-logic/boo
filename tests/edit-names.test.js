import test from 'node:test'
import assert from 'node:assert/strict'
import { applyEdits, findByName } from '../web/edits.js'

const reading = () => ({
  clients: [
    { name: 'Elaira Piercing', vip: false, packages: [] },
    { name: 'Rachel Yeo', vip: false, packages: [] },
    { name: 'Rachel Chua', vip: false, packages: [] },
  ],
  services: [], staff: [], products: [], bookings: [], policies: {},
})

test('a change finds a client by first name when only one fits [clean-and-confirm 3.1]', () => {
  const read = reading()
  const r = applyEdits(read, [{ action: 'set', target: 'client', name: 'elaira', field: 'vip', value: true }])
  assert.deepEqual(r.failed, [])
  assert.equal(read.clients[0].vip, true)
})

test('when two clients fit, Boo asks which one and changes nobody [clean-and-confirm 3.2]', () => {
  const read = reading()
  const r = applyEdits(read, [{ action: 'set', target: 'client', name: 'Rachel', field: 'vip', value: true }])
  assert.match(r.failed[0], /Which client: Rachel Yeo or Rachel Chua\?/)
  assert.ok(read.clients.every(c => !c.vip))
})

test('a name that fits no one is refused, and short fragments never match [clean-and-confirm 3.2]', () => {
  assert.equal(findByName(reading().clients, 'Marcus'), null)
  assert.equal(findByName(reading().clients, 'el'), null)
})
