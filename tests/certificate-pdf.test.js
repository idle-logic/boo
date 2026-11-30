// The human-readable PDF of a Boo certificate must agree with the JSON it comes from,
// character for character. These property tests drive pdfContent(certificate) over real
// certificates sealed by certify(), so the seal, counts and money are genuine.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
import { pdfContent } from '../web/certificate-pdf.js'
import { certify } from '../web/certificate.js'

// --------------------------------------------------------------------------- generators
//
// The formal fast-check certificate generator over the real certify() (task 6.1). It
// builds an expected record set across every kind certify() understands: clients and
// packages always, and services, products, staff and bookings optionally. It then builds
// an actual set that either copies expected exactly (AT REST) or drops and alters records
// so a count or a dollar no longer matches (STILL HAUNTED). The real certify() seals both,
// so the seal, counts and money totals the later fidelity tests read are all genuine.
//
// The fields match the KEYS in web/certificate.js exactly:
//   clients:  { name, phone, vip, credit }
//   packages: { client, left, of, paid }
//   bookings: { client, service, staff, date, time }
//   services: { name, price, minutes }
//   products: { name, price }
//   staff:    { name }
// The generator's output shape is { subject, expected, actual }, passed straight to
// certify(). It is module-level and reused by every fidelity property test (6.2 - 6.7).

const nameArb = fc.string({ minLength: 1, maxLength: 12 }).filter(s => s.trim().length > 0)

const clientArb = fc.record({
  name: nameArb,
  phone: fc.stringMatching(/^[0-9]{4} [0-9]{4}$/),
  vip: fc.boolean(),
  credit: fc.integer({ min: 0, max: 500 }),
})

const packageArb = clientName =>
  fc.record({
    client: clientName,
    left: fc.integer({ min: 0, max: 20 }),
    of: fc.integer({ min: 1, max: 20 }),
    paid: fc.integer({ min: 0, max: 1000 }),
  })

const serviceArb = fc.record({
  name: nameArb,
  price: fc.integer({ min: 0, max: 500 }),
  minutes: fc.integer({ min: 5, max: 240 }),
})

const productArb = fc.record({
  name: nameArb,
  price: fc.integer({ min: 0, max: 500 }),
})

const staffArb = fc.record({ name: nameArb })

const bookingArb = (clientName, serviceName, staffName) =>
  fc.record({
    client: clientName,
    service: serviceName,
    staff: staffName,
    date: fc.stringMatching(/^202[0-9]-[0-1][0-9]-[0-3][0-9]$/),
    time: fc.stringMatching(/^[0-2][0-9]:[0-5][0-9]$/),
  })

/**
 * Break an expected set into an actual set that no longer matches: drop a record where
 * one exists, else bump a dollar figure. Mutates a deep clone and returns it. This forces
 * at least one count or money check to fail, so certify() seals STILL HAUNTED.
 */
function breakSet(expected) {
  const actual = structuredClone(expected)
  // Try dropping a record from the first non-empty set, favouring sets whose count is
  // checked so the verdict genuinely flips.
  for (const key of ['bookings', 'packages', 'services', 'products', 'staff', 'clients']) {
    if (Array.isArray(actual[key]) && actual[key].length > 0) {
      // Dropping the last client would empty the set; keep at least one so clients stays
      // a present set and its money (store credit) still reconciles meaningfully.
      if (key === 'clients' && actual[key].length === 1) continue
      actual[key] = actual[key].slice(0, -1)
      return actual
    }
  }
  // Nothing droppable without emptying a set: change a dollar instead, so a money check
  // fails even though every count still matches.
  if (actual.clients?.length) {
    actual.clients = actual.clients.map((c, i) => (i === 0 ? { ...c, credit: c.credit + 1 } : c))
  } else if (actual.packages?.length) {
    actual.packages = actual.packages.map((p, i) => (i === 0 ? { ...p, paid: p.paid + 1 } : p))
  }
  return actual
}

/** A sealed certificate built by the real certify(), either AT REST or STILL HAUNTED. */
const certificateArb = fc
  .record({
    clients: fc.array(clientArb, { minLength: 1, maxLength: 5 }),
    services: fc.array(serviceArb, { minLength: 0, maxLength: 4 }),
    products: fc.array(productArb, { minLength: 0, maxLength: 4 }),
    staff: fc.array(staffArb, { minLength: 0, maxLength: 4 }),
    includeServices: fc.boolean(),
    includeProducts: fc.boolean(),
    includeStaff: fc.boolean(),
    includeBookings: fc.boolean(),
    break: fc.boolean(),
  })
  .chain(parts => {
    const clientNames = fc.constantFrom(...parts.clients.map(c => c.name))
    // Bookings reference existing clients, services and staff by name. When a set they
    // point at is absent we still fall back to a generated name so certify() can key them.
    const serviceNames = parts.services.length
      ? fc.constantFrom(...parts.services.map(s => s.name))
      : nameArb
    const staffNames = parts.staff.length ? fc.constantFrom(...parts.staff.map(s => s.name)) : nameArb
    return fc
      .record({
        packages: fc.array(packageArb(clientNames), { minLength: 0, maxLength: 4 }),
        bookings: fc.array(bookingArb(clientNames, serviceNames, staffNames), {
          minLength: 0,
          maxLength: 4,
        }),
      })
      .map(({ packages, bookings }) => {
        // clients and packages are always present. The other kinds are included only when
        // their include flag is set, so certify() runs over a real mix of subsets. An
        // absent kind is omitted entirely (never an empty array), matching how a real
        // migration omits a set it has no records for.
        const expected = { clients: parts.clients, packages }
        if (parts.includeServices) expected.services = parts.services
        if (parts.includeProducts) expected.products = parts.products
        if (parts.includeStaff) expected.staff = parts.staff
        if (parts.includeBookings) expected.bookings = bookings

        // STILL HAUNTED when we drop a record or change a dollar, AT REST when identical.
        const actual = parts.break ? breakSet(expected) : structuredClone(expected)
        return { subject: 'generated salon', expected, actual }
      })
  })

// --------------------------------------------------------------------------- seal helpers

/**
 * Reconstruct the seal from the PDF content lines: the consecutive fixed-width hex chunk
 * lines that follow the "Seal (SHA-256)" heading, joined in order. These are exactly the
 * Courier seal lines layout() places on the page.
 */
function sealFromLines(lines) {
  const headingAt = lines.findIndex(l => /^Seal \(SHA-256\)$/.test(l))
  assert.notEqual(headingAt, -1, 'the PDF content has a seal heading')
  const chunks = []
  for (let i = headingAt + 1; i < lines.length; i++) {
    if (/^[0-9a-f]+$/.test(lines[i])) chunks.push(lines[i])
    else break
  }
  return chunks.join('')
}

// --------------------------------------------------------------------------- property 2

// Feature: certificate-pdf, Property 2: Seal fidelity
// Validates: Requirements 6.2, 4.1, 4.4
//
// The seal on the page is the full SHA-256 string from certificate.seal (4.1), wrapped
// across lines so no character is dropped or truncated (4.4), and equal to the source
// character for character (6.2). Tag 7.4 merges here: requirement 7.4 asks only that a
// test tagged [certificate-pdf 6.2] exists proving seal fidelity, which this test is.
test('the seal reconstructed from the PDF content lines equals certificate.seal, every character kept [certificate-pdf 6.2] [certificate-pdf 4.1] [certificate-pdf 4.4] [certificate-pdf 7.4]', async () => {
  await fc.assert(
    fc.asyncProperty(certificateArb, async spec => {
      const certificate = await certify(spec)
      const content = pdfContent(certificate)
      // The structured seal field is the full source seal, unshortened (4.1).
      assert.equal(content.seal, certificate.seal)
      assert.equal(content.seal.length, certificate.seal.length)
      // No seal line is an ellipsis or a shortened form (4.4): every seal line is pure hex.
      const headingAt = content.lines.findIndex(l => /^Seal \(SHA-256\)$/.test(l))
      for (let i = headingAt + 1; i < content.lines.length && /^[0-9a-f]+$/.test(content.lines[i]); i++) {
        assert.ok(!content.lines[i].includes('...'), 'no seal line is truncated with an ellipsis')
      }
      const rebuilt = sealFromLines(content.lines)
      // Full length preserved: no character added, removed, or altered (6.2, 4.4).
      assert.equal(rebuilt.length, certificate.seal.length)
      assert.equal(rebuilt, certificate.seal)
    }),
    { numRuns: 200 },
  )
})

// --------------------------------------------------------------------------- property 6

// Feature: certificate-pdf, Property 6: No invented numbers
// Validates: Requirements 6.6, 6.1, 3.4
//
// Every number drawn on the page comes from the certificate itself. We build the set of
// numbers the certificate actually holds (its pass/checks totals, each set's count and
// arrived, each present money group's expected and arrived) and assert every value in
// content.numbers is a member. No figure is introduced that the certificate does not have
// (6.6), the figures are derived solely from the certificate passed in (6.1), and each is
// the exact value with no rounding or recomputation (3.4).
test('every number in the PDF content appears among the certificate own numeric fields [certificate-pdf 6.6] [certificate-pdf 6.1]', async () => {
  await fc.assert(
    fc.asyncProperty(certificateArb, async spec => {
      const certificate = await certify(spec)
      const content = pdfContent(certificate)

      const allowed = new Set()
      allowed.add(certificate.passed)
      allowed.add(certificate.checks)
      for (const s of Object.values(certificate.sets ?? {})) {
        allowed.add(s.count)
        allowed.add(s.arrived)
      }
      for (const g of Object.values(certificate.money ?? {})) {
        if (g) {
          allowed.add(g.expected)
          allowed.add(g.arrived)
        }
      }

      for (const n of content.numbers) {
        assert.ok(
          allowed.has(n),
          `number ${n} on the page is not one of the certificate's own figures`,
        )
      }
    }),
    { numRuns: 200 },
  )
})

// --------------------------------------------------------------------------- writer smoke and escaping
//
// These exercise certificatePdf(certificate), the only function that touches bytes. They
// are example/smoke tests (node:test), not properties: the byte writer emits a fixed-shape
// document best checked by structural markers and by the escaping of PDF string specials.

import { certificatePdf } from '../web/certificate-pdf.js'

/** Decode PDF bytes as a Latin-1 byte string so markers and operands can be matched. */
function asByteString(bytes) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return s
}

// A single representative certificate, sealed by the real certify(), reused by the writer
// tests below. One client, one package, exact copy, so it seals AT REST with genuine seal,
// counts and money.
const representativeSpec = {
  subject: 'Bright Salon',
  expected: {
    clients: [{ name: 'Ada', phone: '0400 000 000', vip: true, credit: 50 }],
    packages: [{ client: 'Ada', left: 3, of: 10, paid: 200 }],
  },
  actual: {
    clients: [{ name: 'Ada', phone: '0400 000 000', vip: true, credit: 50 }],
    packages: [{ client: 'Ada', left: 3, of: 10, paid: 200 }],
  },
}

// The writer builds the whole PDF in memory with no network of any kind: no fetch, so no
// new server route and no existing route is called (5.2), and no paid or third-party hosted
// service is reached (5.3). We replace global fetch with a spy that throws if touched, build
// the bytes, and confirm fetch was never called (5.1). The returned bytes are a complete,
// self-contained one-page PDF, so nothing is fetched or embedded.
test('certificatePdf builds the PDF with no network call and returns a self-contained one-page PDF [certificate-pdf 5.1] [certificate-pdf 5.2] [certificate-pdf 5.3]', async () => {
  const certificate = await certify(representativeSpec)

  let fetchCalls = 0
  const realFetch = globalThis.fetch
  globalThis.fetch = (...args) => {
    fetchCalls++
    throw new Error(`certificatePdf must not call fetch (called with ${JSON.stringify(args[0])})`)
  }
  let bytes
  try {
    bytes = certificatePdf(certificate)
  } finally {
    globalThis.fetch = realFetch
  }
  // No network request was issued to build the PDF (5.1, 5.2, 5.3).
  assert.equal(fetchCalls, 0, 'the PDF is built with no network request')

  // A non-empty Uint8Array whose first bytes decode to the PDF signature.
  assert.ok(bytes instanceof Uint8Array, 'the writer returns a Uint8Array')
  assert.ok(bytes.length > 0, 'the bytes are non-empty')
  assert.equal(asByteString(bytes.slice(0, 5)), '%PDF-', 'the file begins with the PDF signature')

  const pdf = asByteString(bytes)
  // Catalog, Page, Font, and the text-drawing content stream are all present.
  assert.ok(pdf.includes('/Type /Catalog'), 'the Catalog object is present')
  assert.ok(pdf.includes('/Type /Page'), 'the Page object is present')
  assert.ok(pdf.includes('/BaseFont'), 'a Font with a base font is present')
  assert.ok(pdf.includes('Tj'), 'the Contents text stream draws with Tj')
  // The fonts are base-14 built-ins, embedded nothing: no font file is bundled or fetched.
  assert.ok(pdf.includes('/BaseFont /Helvetica'), 'the body font is the base-14 Helvetica')
  assert.ok(pdf.includes('/BaseFont /Courier'), 'the mono font is the base-14 Courier')
  assert.ok(!pdf.includes('/FontFile'), 'no font program is embedded')
})

test('a subject containing ( ) and \\ is escaped in the PDF content stream', async () => {
  // A subject carrying every PDF string special. If these were not escaped they would
  // close or corrupt the literal string drawn into the content stream.
  const spec = { ...representativeSpec, subject: 'Mix (a) and b\\c' }
  const certificate = await certify(spec)
  const bytes = certificatePdf(certificate)
  const pdf = asByteString(bytes)

  // The subject is drawn as its own Tj operand. Find that operand and check the specials
  // inside it are backslash-escaped.
  const escaped = 'Mix \\(a\\) and b\\\\c'
  assert.ok(pdf.includes(`(${escaped}) Tj`), 'the subject specials are escaped inside the Tj operand')

  // The raw, unescaped specials from the subject do not appear inside a Tj string operand:
  // an unescaped "(a)" or a bare backslash followed by c would mean the escape was missed.
  assert.ok(!pdf.includes('(a) and'), 'no unescaped parentheses leak into the stream')
  assert.ok(!pdf.includes('b\\c'), 'no single unescaped backslash leaks into the stream')
})

// --------------------------------------------------------------------------- property 1

// Feature: certificate-pdf, Property 1: Verdict fidelity
// Validates: Requirements 6.3, 2.1
//
// The verdict placed in the PDF content is the certificate's own verdict, character for
// character, and is always one of the two sealed verdict strings. Driven over the real
// certify() mix so both AT REST and STILL HAUNTED verdicts occur. This is both the verdict
// display (2.1) and the verdict fidelity property (6.3); tag 7.1 merges here, since it asks
// only that a test tagged [certificate-pdf 6.3] proving verdict fidelity exists.
test('the PDF content verdict equals certificate.verdict and is one of the two verdicts [certificate-pdf 6.3] [certificate-pdf 2.1] [certificate-pdf 7.1]', async () => {
  await fc.assert(
    fc.asyncProperty(certificateArb, async spec => {
      const certificate = await certify(spec)
      const content = pdfContent(certificate)
      assert.equal(content.verdict, certificate.verdict)
      assert.ok(
        content.verdict === 'AT REST' || content.verdict === 'STILL HAUNTED',
        `verdict ${JSON.stringify(content.verdict)} is one of AT REST or STILL HAUNTED`,
      )
    }),
    { numRuns: 200 },
  )
})

// --------------------------------------------------------------------------- property 3

// Feature: certificate-pdf, Property 3: Count fidelity
// Validates: Requirements 6.4, 3.1
//
// Every set row on the page carries that set's own numbers. For each entry in
// content.sets we look up the matching certificate.sets entry by name and assert the
// drawn expected equals its count and the drawn arrived equals its arrived, copied with
// no rounding or recomputation. Driven over the real certify() mix so the counts are
// genuine across both AT REST and STILL HAUNTED certificates. This proves every named set
// shows its name, expected and arrived (3.1), copies the exact numeric value with no
// rounding (3.4), and matches the certificate (6.4). Tag 7.2 merges here, since it asks
// only that a test tagged [certificate-pdf 6.4] proving count fidelity exists.
test('each PDF content set expected/arrived equals that set count/arrived [certificate-pdf 6.4] [certificate-pdf 3.1] [certificate-pdf 3.4] [certificate-pdf 7.2]', async () => {
  await fc.assert(
    fc.asyncProperty(certificateArb, async spec => {
      const certificate = await certify(spec)
      const content = pdfContent(certificate)
      // Every named set on the certificate is shown as exactly one row (3.1).
      assert.equal(content.sets.length, Object.keys(certificate.sets ?? {}).length)
      for (const row of content.sets) {
        const source = certificate.sets[row.name]
        assert.ok(source, `set ${JSON.stringify(row.name)} exists on the certificate`)
        // The set is named and its expected/arrived are the exact source values (3.1, 3.4).
        assert.ok(typeof row.name === 'string' && row.name.length > 0, 'the set row carries its name')
        assert.equal(row.expected, source.count)
        assert.equal(row.arrived, source.arrived)
      }
    }),
    { numRuns: 200 },
  )
})

// --------------------------------------------------------------------------- property 4

// Feature: certificate-pdf, Property 4: Money fidelity
// Validates: Requirements 6.5, 3.2, 3.3, 3.5
//
// Each present money group's dollars on the page match the certificate, and an absent
// group yields no row. The mapping from certificate.money keys to the group label on the
// page is fixed: prepaid -> 'prepaid', credit -> 'store credit'. We check both directions:
// every content.money row corresponds to a present certificate group with matching
// expected/arrived, and every present certificate group appears as exactly one row. An
// absent group carries no row at all.
//
// The shared generator always includes clients and packages, so certify() always emits
// both money.credit and money.prepaid; the no-row-for-absent-group direction holds
// vacuously there but is still asserted. A direct certify() spec without packages below
// exercises the genuinely absent-prepaid case.
const MONEY_LABEL = { prepaid: 'prepaid', credit: 'store credit' }

// This proves prepaid dollars are shown from money.prepaid (3.2), store credit dollars from
// money.credit (3.3), an absent group is omitted with no zero or placeholder (3.5), and the
// present dollars match the certificate (6.5). Tag 7.3 merges here, since it asks only that
// a test tagged [certificate-pdf 6.5] proving money fidelity exists.
test('each present money group dollars match the certificate and an absent group yields no row [certificate-pdf 6.5] [certificate-pdf 3.2] [certificate-pdf 3.3] [certificate-pdf 3.4] [certificate-pdf 3.5] [certificate-pdf 7.3]', async () => {
  await fc.assert(
    fc.asyncProperty(certificateArb, async spec => {
      const certificate = await certify(spec)
      const content = pdfContent(certificate)

      // Which groups the certificate actually holds, and the label each should wear.
      const present = new Map()
      for (const key of ['prepaid', 'credit']) {
        const g = certificate.money?.[key]
        if (g) present.set(MONEY_LABEL[key], { expected: g.expected, arrived: g.arrived })
      }

      // Forward: every row corresponds to a present group with matching dollars, and no
      // two rows share a group label (exactly one row per group).
      const seen = new Set()
      for (const row of content.money) {
        const source = present.get(row.group)
        assert.ok(source, `money row ${JSON.stringify(row.group)} corresponds to a present group`)
        assert.ok(!seen.has(row.group), `money group ${JSON.stringify(row.group)} appears only once`)
        seen.add(row.group)
        assert.equal(row.expected, source.expected)
        assert.equal(row.arrived, source.arrived)
      }

      // Backward: every present group appears as exactly one row, and an absent group
      // (one not in present) contributes no row carrying its label.
      for (const label of present.keys()) {
        assert.ok(seen.has(label), `present money group ${JSON.stringify(label)} appears as a row`)
      }
      for (const label of Object.values(MONEY_LABEL)) {
        if (!present.has(label)) {
          assert.ok(
            !content.money.some(r => r.group === label),
            `absent money group ${JSON.stringify(label)} yields no row`,
          )
        }
      }
    }),
    { numRuns: 200 },
  )
})

test('a certificate without packages yields no prepaid money row [certificate-pdf 6.5]', async () => {
  // No packages means certify() emits no money.prepaid, so the page must carry no prepaid
  // row. Clients are present, so a store credit row is still expected and must match.
  const certificate = await certify({
    subject: 'credit only',
    expected: { clients: [{ name: 'Ada', phone: '0400 000 000', vip: false, credit: 75 }] },
    actual: { clients: [{ name: 'Ada', phone: '0400 000 000', vip: false, credit: 75 }] },
  })
  const content = pdfContent(certificate)

  assert.equal(certificate.money.prepaid, undefined, 'certify() emits no prepaid group here')
  assert.ok(
    !content.money.some(r => r.group === 'prepaid'),
    'no prepaid row appears for a certificate without packages',
  )
  const credit = content.money.find(r => r.group === 'store credit')
  assert.ok(credit, 'the present store credit group appears as a row')
  assert.equal(credit.expected, certificate.money.credit.expected)
  assert.equal(credit.arrived, certificate.money.credit.arrived)
})

// --------------------------------------------------------------------------- property 5

// Feature: certificate-pdf, Property 5: Tick and cross agreement
// Validates: Requirements 2.4, 2.5, 2.3
//
// The PASS and FAIL marks on the page agree with the certificate's own tally. Every detail
// entry is drawn as exactly one row, the number of PASS rows equals certificate.passed, the
// number of FAIL rows equals certificate.checks - certificate.passed, and each row's mark is
// PASS when its pass boolean is true and FAIL when false. A mark is always exactly one of the
// two strings, so no check can carry both. Driven over the real certify() mix so both AT REST
// (all pass) and STILL HAUNTED (some fail) certificates occur. This proves each check is one
// line carrying its name, detail and mark (2.3), a PASS for every true and a FAIL for every
// false with no check both (2.4), and the PASS tally equal to certificate.passed (2.5).
test('PDF content PASS/FAIL marks agree with certificate.passed and each check pass boolean [certificate-pdf 2.3] [certificate-pdf 2.4] [certificate-pdf 2.5]', async () => {
  await fc.assert(
    fc.asyncProperty(certificateArb, async spec => {
      const certificate = await certify(spec)
      const content = pdfContent(certificate)

      // Every check on the certificate is represented as exactly one drawn row, in order.
      assert.equal(content.checks.length, certificate.checks)

      let passCount = 0
      let failCount = 0
      for (let i = 0; i < content.checks.length; i++) {
        const row = content.checks[i]
        const source = certificate.detail[i]
        // The row shows this check's name, detail text and mark on one line (2.3).
        assert.equal(row.name, source.check)
        assert.equal(row.detail, source.detail)
        const line = content.lines.find(l => l.startsWith(`${row.mark}  ${row.name}`))
        assert.ok(line, 'the check is drawn as one line beginning with its mark and name')
        assert.ok(line.includes(String(row.detail)), 'the check line includes its detail text')
        // The mark is exactly one of PASS or FAIL, never both, never neither (2.4).
        assert.ok(row.mark === 'PASS' || row.mark === 'FAIL', `mark ${JSON.stringify(row.mark)} is PASS or FAIL`)
        // The mark matches the pass boolean: PASS when true, FAIL when false (2.4).
        assert.equal(row.mark, row.pass ? 'PASS' : 'FAIL')
        assert.equal(row.pass, source.pass)
        if (row.mark === 'PASS') passCount++
        else failCount++
      }

      // PASS tally equals certificate.passed; FAIL tally equals the remaining checks (2.5).
      assert.equal(passCount, certificate.passed)
      assert.equal(failCount, certificate.checks - certificate.passed)
    }),
    { numRuns: 200 },
  )
})

// --------------------------------------------------------------------------- verify command

// Feature: certificate-pdf
// Validates: Requirements 4.2
//
// The exact command a reader runs to check the seal themselves is both the structured
// `content.verify` field and one of the drawn `content.lines`, so what the file reports and
// what the page shows are the same text. An example test over one real generated certificate:
// the command is a fixed string, so a single representative certificate proves it. Tag 7.5
// merges here, since it asks only that a test tagged [certificate-pdf 4.2] showing the verify
// command appears exists.
test('the PDF content carries the verify command in both content.verify and content.lines [certificate-pdf 4.2] [certificate-pdf 7.5]', async () => {
  const [spec] = fc.sample(certificateArb, 1)
  const certificate = await certify(spec)
  const content = pdfContent(certificate)

  const command = 'node bin/boo.mjs verify <certificate.json>'
  assert.equal(content.verify, command)
  assert.ok(
    content.lines.includes(command),
    'the verify command appears verbatim among the drawn content lines',
  )
})

// --------------------------------------------------------------------------- summary and subject

// Feature: certificate-pdf
// Validates: Requirements 2.2
//
// The pass summary reads as `passed` out of `checks`, using the certificate's own passed and
// checks values and introducing no other number. We check the summary line is present in the
// drawn content and spells out both figures exactly. Driven over the real certify() mix so the
// two figures vary across AT REST (passed equals checks) and STILL HAUNTED (passed below checks).
test('the PDF content pass summary shows certificate.passed out of certificate.checks [certificate-pdf 2.2]', async () => {
  await fc.assert(
    fc.asyncProperty(certificateArb, async spec => {
      const certificate = await certify(spec)
      const content = pdfContent(certificate)
      const summary = `${certificate.passed} of ${certificate.checks} checks passed`
      assert.equal(content.summary, summary)
      assert.ok(content.lines.includes(summary), 'the pass summary is drawn on the page')
    }),
    { numRuns: 200 },
  )
})

// Feature: certificate-pdf
// Validates: Requirements 4.3
//
// The certificate subject is shown verbatim and drawn on the page. The subject is arbitrary
// text, so we feed a fixed subject carrying ordinary characters and confirm it is the content
// subject and one of the drawn lines.
test('the PDF content shows the certificate subject [certificate-pdf 4.3]', async () => {
  const certificate = await certify({ ...representativeSpec, subject: 'Bright Salon of Carlton' })
  const content = pdfContent(certificate)
  assert.equal(content.subject, 'Bright Salon of Carlton')
  assert.equal(content.subject, certificate.subject)
  assert.ok(content.lines.includes('Bright Salon of Carlton'), 'the subject is drawn on the page')
})

// Feature: certificate-pdf
// Validates: Requirements 7.6
//
// The suite runs under npm test using the repository's node:test and fast-check tooling. This
// marker test asserts those two tools are the ones in use: it is a node:test test, and it runs
// a tiny fast-check property, so a change that swapped the tooling would break it.
test('the certificate-pdf suite uses the node:test and fast-check tooling [certificate-pdf 7.6]', () => {
  assert.equal(typeof test, 'function', 'tests run under node:test')
  assert.equal(typeof fc.assert, 'function', 'properties run under fast-check')
  fc.assert(
    fc.property(fc.integer(), n => Number.isInteger(n)),
    { numRuns: 10 },
  )
})
