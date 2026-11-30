import test from 'node:test'
import assert from 'node:assert/strict'
import { raise, findingsFromRaise } from '../web/raise.js'

const menu = {
  headers: ['Item', 'Price'],
  kinds: ['name', 'money'],
  rows: [['Rolls', ''], ['Dragon Roll ★ (SPICY)', '$18'], ['Rainbow Roll (GF)', '$16'], ['Starters', ''], ['Miso Soup SOLD OUT', '$4.50']],
}

test('a menu section heading becomes the category of the items below it, not a product [raise-anything 5.2]', () => {
  const { records, found } = raise({ ...menu, target: 'products' })
  assert.deepEqual(records.map(r => r.name), ['Dragon Roll', 'Rainbow Roll', 'Miso Soup'])
  assert.deepEqual(records.map(r => r.category), ['Rolls', 'Rolls', 'Starters'])
  assert.equal(found.sections.length, 2)
  assert.ok(findingsFromRaise(found).some(f => f.key === 'sections' && f.count === 2))
})

test('a name-only row is still a record when nothing has a price, and for clients [raise-anything 5.2]', () => {
  const plain = { headers: ['Item', 'Price'], kinds: ['name', 'money'], rows: [['Gift card', ''], ['Voucher', '']] }
  assert.equal(raise({ ...plain, target: 'products' }).records.length, 2)
  const people = { headers: ['Name', 'Phone'], kinds: ['name', 'phone'], rows: [['Ann Lim', ''], ['Ben Tan', '9123 4567']] }
  assert.equal(raise({ ...people, target: 'clients' }).records.length, 2)
})
