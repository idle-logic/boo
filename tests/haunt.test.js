// Reading the salon's workarounds, using Gemini safely, and switching without loss.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
import { slotlyRecords, SERVICES, IDLE_CATEGORY } from '../web/data.js'
import { readWithRules, mergeReading, findingsFor, cleanName } from '../web/interpret.js'
import { idleRecords } from '../web/switch.js'
import { cleanReadRequest, cleanAskRequest } from '../src/agent/ai.js'

const old = slotlyRecords()
const read = readWithRules(old)
const truth = old.truth.clients

test('every workaround in the notes and names reads back to the real record [find-workarounds 1.1] [find-workarounds 1.2] [find-workarounds 1.3] [collect-old-app 1.3]', () => {
  assert.equal(read.clients.length, truth.length)
  read.clients.forEach((c, i) => {
    const t = truth[i]
    assert.equal(c.name, t.name)
    assert.equal(c.vip, t.vip, `${t.name} VIP`)
    assert.equal(c.credit, t.credit, `${t.name} credit`)
    assert.deepEqual(c.packages.map(p => [p.name, p.left, p.of, p.paid]), t.packages.map(p => [p.name, p.left, p.of, p.paid]), `${t.name} packages`)
  })
})

test('fake services, clean-up blocks, breaks and written rules all find their real meaning [find-workarounds 1.4] [find-workarounds 1.5] [find-workarounds 1.6]', () => {
  assert.equal(read.products.length, 8)
  assert.equal(read.services.length, SERVICES.length)
  for (const s of read.services) {
    const t = SERVICES.find(x => x.name === s.name)
    assert.equal(s.category, IDLE_CATEGORY[t.category], s.name)
    assert.equal(s.buffer, t.cleanup, `${s.name} clean-up`)
    assert.equal(s.deposit, t.deposit, `${s.name} deposit`)
  }
  assert.equal(read.bookings.length, old.truth.bookings.length)
  assert.equal(read.breaks.length, 4)
  assert.deepEqual(read.policies, { cancelHours: 24, cancelFee: 50, noShowFee: 100, lateMinutes: 15 })
  assert.deepEqual(read.sameStaff, [[2, 3]])
})

test('whatever Gemini says, nothing ungrounded in the original text gets through [find-workarounds 4.1]', () => {
  const answer = fc.record({
    customers: fc.array(fc.record({ i: fc.integer({ min: -2, max: 50 }), alert: fc.string(), credit: fc.integer({ min: -5, max: 500 }), packages: fc.array(fc.record({ left: fc.integer(), of: fc.integer(), paid: fc.integer() }), { maxLength: 2 }) }), { maxLength: 10 }),
    services: fc.array(fc.record({ i: fc.integer({ min: 0, max: 25 }), category: fc.string() }), { maxLength: 5 }),
    policies: fc.record({ cancelHours: fc.integer(), cancelFee: fc.integer(), noShowFee: fc.integer(), lateMinutes: fc.integer() }),
  })
  fc.assert(
    fc.property(answer, ai => {
      const out = mergeReading(old, read, ai)
      return (
        out.clients.every((c, i) => c.credit === read.clients[i].credit && JSON.stringify(c.packages) === JSON.stringify(read.clients[i].packages)) &&
        out.services.every(s => ['Cuts', 'Styling', 'Colour', 'Treatments', 'Brows'].includes(s.category)) &&
        Object.entries(out.policies).every(([k, v]) => v === read.policies[k] || old.terms.includes(String(v)) || (k === 'noShowFee' && v === 100))
      )
    }),
    { numRuns: 300 },
  )
})

test('the owner decides: merging, expiry, and what stays as a note [clean-and-confirm 1.3]', () => {
  const choices = Object.fromEntries(findingsFor(old, read).map(f => [f.key, f.value]))
  const r = idleRecords(read, choices)
  assert.equal(r.staff.length, 4)
  assert.ok(!r.bookings.some(b => b['Team member'] === 'Jas K.'))
  assert.ok(r.packages.every(p => p.Expires === '2027-11-26'))
  assert.equal(r.clients.reduce((a, c) => a + Number(c['Store credit'] || 0), 0), truth.reduce((a, c) => a + c.credit, 0))
  const kept = idleRecords(read, { ...choices, credit: false, merge: false, packages: '2027-05-26' })
  assert.equal(kept.staff.length, 5)
  assert.ok(kept.clients.every(c => !c['Store credit']))
  assert.ok(kept.clients.filter(c => c.Notes.includes('credit')).length >= 5)
  assert.ok(kept.packages.every(p => p.Expires === '2027-05-26'))
})

test('names lose the marks, never the person [find-workarounds 1.2]', () => {
  fc.assert(fc.property(fc.stringMatching(/^[A-Z][a-z]{1,8} [A-Z][a-z]{1,8}$/), n => cleanName(`${n} ★`) === n && cleanName(`${n} **VIP** (PPD ALLERGY)`) === n))
})

test('requests to the AI are cut down to size', () => {
  assert.equal(cleanReadRequest(null), null)
  const big = cleanReadRequest({ customers: Array.from({ length: 900 }, (_, i) => ({ i, name: 'x'.repeat(300), notes: 'y'.repeat(2000) })) })
  assert.equal(big.customers.length, 300)
  assert.ok(big.customers.every(c => c.name.length <= 80 && c.notes.length <= 400))
  assert.equal(cleanAskRequest({ question: '   ' , records: 'x' }), null)
})

test('rules set aside the notes they cannot read, and Gemini may only use numbers the note contains [find-workarounds 2.1] [find-workarounds 2.2] [find-workarounds 2.3] [raise-anything 3.2]', async () => {
  const { thinkAboutNotes } = await import('../web/ai.js')
  const unclear = read.clients.flatMap(c => (c.unclear ?? []).map(text => ({ src: c.src, text })))
  assert.ok(unclear.length >= 5, 'the odd notes are set aside for AI')
  const real = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({
    notes: [
      { i: 0, meaning: 'Owed two blowdries', kind: 'prepaid', sessions: 2, service: 'blowdry', amount: 0 },
      { i: 1, meaning: 'Invented a number', kind: 'credit', sessions: 0, amount: 999 },
      { i: 2, meaning: 'Not a kind we know', kind: 'refund' },
    ],
    plan: ['Check every balance'],
    model: 'test',
  }) })
  try {
    const out = await thinkAboutNotes({ unclear, needs: 'money', found: [] })
    assert.equal(out.notes.length, 2, 'unknown kinds are dropped')
    assert.equal(out.notes[0].kind, 'prepaid')
    assert.equal(out.notes[0].sessions, 2)
    assert.equal(out.notes[1].kind, 'note', 'a number not in the note turns it back into a plain note')
    assert.equal(out.notes[1].amount, 0)
    assert.deepEqual(out.plan, ['Check every balance'])
  } finally {
    globalThis.fetch = real
  }
})

test('changes from the chat are checked against the data before they apply [clean-and-confirm 3.1] [clean-and-confirm 3.2] [clean-and-confirm 3.3]', async () => {
  const { applyEdits, cleanEdits } = await import('../web/edits.js')
  const r = structuredClone(read)
  const client = r.bookings[0].client
  const out = applyEdits(r, cleanEdits([
    { action: 'set', target: 'client', name: client, field: 'name', value: 'Renamed Person' },
    { action: 'set', target: 'service', name: r.services[0].name, field: 'price', value: 260 },
    { action: 'set', target: 'service', name: r.services[0].name, field: 'price', value: 'free' },
    { action: 'set', target: 'client', name: 'Nobody Here', field: 'vip', value: true },
    { action: 'add', target: 'booking', name: 'Renamed Person', record: { date: '2026-12-09', time: '10:00', service: 'Made Up Service', staff: r.staff[0].name } },
    { action: 'add', target: 'client', record: { name: 'Test Person', phone: '9000 0000' } },
  ]))
  assert.equal(out.done.length, 3)
  assert.equal(out.failed.length, 3, 'a bad price, an unknown client and a booking for an unknown service are refused')
  assert.ok(r.bookings.some(b => b.client === 'Renamed Person'), 'a rename carries through to bookings')
  assert.ok(!r.bookings.some(b => b.client === client))
  assert.equal(r.services[0].price, 260)
  assert.ok(r.clients.some(c => c.name === 'Test Person'))
})

test('old habits in any data are read back to proper fields [seance-and-afterlife 3.2] [seance-and-afterlife 3.3] [seance-and-afterlife 3.5] [raise-anything 3.4]', async () => {
  const { fixClient, fixService, readName, readNotes } = await import('../web/habits.js')
  const fx = fixClient({ name: 'Mei Tan ★ (LATEX ALLERGY)', phone: '9123 4567 / 9876 5432', notes: 'credit $50 | 10x blowdry pkg, 2 used. pd $300', credit: '', alert: '' })
  assert.equal(fx.values.name, 'Mei Tan')
  assert.equal(fx.values.vip, 'Yes')
  assert.equal(fx.values.alert, 'Latex allergy')
  assert.equal(fx.values.credit, '50')
  assert.equal(fx.values.phone, '9123 4567')
  assert.deepEqual(fx.packages.map(p => [p.left, p.of, p.paid]), [['8', '10', '300']])
  assert.equal(fixClient({ name: 'Plain Person', phone: '1', notes: 'likes tea' }), null, 'nothing to fix means nothing changes')
  assert.equal(fixService({ name: 'RETAIL - Argan oil', price: '32' }).product.name, 'Argan oil')
  assert.deepEqual(readName('Sarah Lim *VIP* (DO NOT CALL)'), { name: 'Sarah Lim', vip: true, alert: '', flags: ['Do not call'] })
  const n = readNotes('owes $40 locker fee | gift card balance $60')
  assert.equal(n.credit, 60, 'money owed is not credit')
  assert.deepEqual(n.unclear, ['owes $40 locker fee'])
})

test('raise anything: a CSV round-trips and every row with a name comes out [raise-anything 1.1] [raise-anything 3.1] [raise-anything 3.3]', async () => {
  const { parseCsv, toCsv, guessKinds, raise } = await import('../web/raise.js')
  fc.assert(
    fc.property(fc.array(fc.array(fc.string({ minLength: 1, maxLength: 12 }).filter(s => s.trim() !== ''), { minLength: 3, maxLength: 3 }), { minLength: 1, maxLength: 20 }), rows => {
      assert.deepEqual(parseCsv(toCsv(rows)), rows)
    }),
  )
  const { readFileSync } = await import('node:fs')
  const [headers, ...rows] = parseCsv(readFileSync(new URL('../web/samples/fittrack-members.csv', import.meta.url), 'utf-8'))
  const kinds = guessKinds(headers, rows)
  assert.deepEqual(kinds.slice(0, 4), ['name', 'phone', 'email', 'note'])
  const out = raise({ headers, rows, kinds })
  assert.equal(out.records.length, rows.length)
  assert.ok(out.records.every(r => !/★|VIP|\(/.test(r.name)), 'names come out clean')
  const paid = out.records.flatMap(r => r.packages).reduce((a, p) => a + p.paid, 0)
  assert.equal(paid, 250 + 960 + 90 + 250 + 800, 'every prepaid dollar is found')
  const crossed = raise({ headers: ['Name', 'Phone'], rows: [['Wendy Tan', '9654 ~~2210~~ 2219']], kinds: ['name', 'phone'] })
  assert.equal(crossed.records[0].phone, '9654 2219', 'crossed out on paper is left out')
})

test('a column is corrected from the chat before the hunt [raise-anything 2.1]', async () => {
  const { correctColumn, kindFromLabel, columnEditFrom, guessKinds } = await import('../web/raise.js')
  const { cleanEdits } = await import('../web/edits.js')

  // The owner's words become column kinds; anything we don't know is refused.
  assert.equal(kindFromLabel('notes'), 'note')
  assert.equal(kindFromLabel('a note'), 'note')
  assert.equal(kindFromLabel('money'), 'money')
  assert.equal(kindFromLabel('phone number'), 'phone')
  assert.equal(kindFromLabel('astrology'), null)

  // A plain sentence is read into a column edit, so it works even when Gemini is busy.
  assert.deepEqual(columnEditFrom('The Plan column is notes'), { target: 'column', column: 'Plan', value: 'notes' })
  assert.deepEqual(columnEditFrom('map Balance to money'), { target: 'column', column: 'Balance', value: 'money' })
  assert.equal(columnEditFrom('how many clients are there?'), null, 'a question is not a column edit')
  assert.equal(columnEditFrom('The Plan column is a horoscope'), null, 'an unknown kind is not an edit')

  // The correction changes the mapping, matched by the column heading.
  const headers = ['Member', 'Plan', 'Mobile']
  const rows = [['Mei Tan', 'Gold 12 months', '9123 4567']]
  const table = { headers, rows, kinds: guessKinds(headers, rows) }
  const before = table.kinds[1]
  const said = correctColumn(table, 'Plan', 'notes')
  assert.ok(said.ok, said.no)
  assert.equal(table.kinds[1], 'note', 'the Plan column is a note now')
  assert.notEqual(table.kinds[1], before === 'note' ? 'x' : before)
  assert.equal(table.kinds[0], 'name', 'other columns are untouched')

  // Unknown columns and unknown kinds are refused, nothing changes.
  assert.ok(correctColumn(table, 'Nope', 'notes').no)
  assert.ok(correctColumn(table, 'Plan', 'horoscope').no)

  // cleanEdits keeps a column edit in the right shape and never trusts extra fields.
  const [col] = cleanEdits([{ target: 'column', column: 'Plan', value: 'notes', action: 'remove', record: { x: 1 } }])
  assert.deepEqual(col, { action: 'set', target: 'column', column: 'Plan', value: 'notes' })
  assert.equal(cleanEdits([{ target: 'column' }])[0].column, '', 'a column edit with no column is emptied, not crash')
})

test('when Gemini is unavailable, the unclear notes are kept for the owner to explain [find-workarounds 2.5]', async () => {
  const { thinkAboutNotes, callAi } = await import('../web/ai.js')
  // The rules set aside the notes no rule can read; these are what Boo must ask about.
  const unclear = read.clients.flatMap(c => (c.unclear ?? []).map(text => ({ src: c.src, text })))
  assert.ok(unclear.length >= 1, 'there are notes only the owner (or AI) can explain')

  const real = globalThis.fetch
  // A free tier that stays busy: every try is a 503, so callAi gives up and returns null.
  let tries = 0
  globalThis.fetch = async () => { tries++; return { ok: false, status: 503, json: async () => ({}) } }
  try {
    assert.equal(await callAi('/api/think-about', {}, { timeoutMs: 50 }), null, 'a busy server reads as null')
    const out = await thinkAboutNotes({ unclear, needs: 'money', found: [] })
    assert.equal(out, null, 'no AI reading: Boo must ask the owner instead of inventing a meaning')
    assert.ok(tries >= 2, 'it tried and then fell back, rather than stopping')
  } finally {
    globalThis.fetch = real
  }
})

test('the séance says the line is crackly and asks again when Gemini is busy [seance-and-afterlife 1.5]', async () => {
  const { seance, seanceReply, SEANCE_BUSY } = await import('../web/ai.js')
  const real = globalThis.fetch
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) })
  try {
    const out = await seance({ message: 'how many customers did you have?', history: [], records: '{}', found: [] })
    assert.equal(out, null, 'a busy server means the ghost got no reply')
    // The owner sees a crackly line that invites another try, never silence or an invented answer.
    assert.equal(seanceReply(out), SEANCE_BUSY)
    assert.match(seanceReply(out), /crackl/i)
    assert.match(seanceReply(out), /again/i)
  } finally {
    globalThis.fetch = real
  }
  // A real reply is used as-is, so the crackly line only shows when there is nothing to say.
  assert.equal(seanceReply({ reply: 'I had 42 regulars.' }), 'I had 42 regulars.')
})

test('reading customers slows for the first few, then reads the rest at a glance [collect-old-app 2.2]', async () => {
  const { readPace, SLOW_CUSTOMERS } = await import('../web/survey.js')
  // The first few take real cursor time so the owner can watch Boo work.
  for (let i = 0; i < SLOW_CUSTOMERS; i++) assert.ok(readPace(i) > 0, `customer ${i} is read slowly`)
  // Everyone after that is instant, so the whole phase stays short even with 42 customers.
  assert.equal(readPace(SLOW_CUSTOMERS), 0)
  assert.equal(readPace(41), 0)
  // The slow pace scales with the demo speed, and the fast pace stays instant.
  assert.ok(readPace(0, 2) > readPace(0, 1))
  assert.equal(readPace(10, 5), 0)
})

test('a missing screen is named as skipped, and the rest are still read [collect-old-app 1.4]', async () => {
  const { partsToRead, PARTS } = await import('../web/survey.js')
  // An old app with no Reports or Settings screen: Boo reads what is there and names the gaps.
  const present = new Set(['Customers', 'Services', 'Staff', 'Appointments'])
  const { read: got, skipped } = partsToRead(PARTS, part => present.has(part))
  assert.deepEqual(got, ['Customers', 'Services', 'Staff', 'Appointments'])
  assert.deepEqual(skipped, ['Reports', 'Settings'], 'the missing parts are named, not silently dropped')
  // Nothing stops the walk: every part is accounted for as either read or skipped.
  assert.equal(got.length + skipped.length, PARTS.length)
  // When every screen is there, nothing is skipped.
  assert.deepEqual(partsToRead(PARTS, () => true).skipped, [])
})
