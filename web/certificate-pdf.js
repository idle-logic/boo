// A one-page, human-readable PDF of a Boo certificate, built next to the JSON proof.
// The certificate JSON stays the single source of truth; this module only shows what the
// certificate already holds. Pure: no DOM, no network. Runs the same in the browser and
// under node:test.
//
// pdfContent(certificate) turns the sealed certificate into the structured text placed on
// the page. Tests read this instead of parsing page geometry. The layout and byte writer
// (certificatePdf) are added in later steps.

/** The command a reader runs to verify the certificate's seal themselves. */
const VERIFY_COMMAND = 'node bin/boo.mjs verify <certificate.json>'

/** The money groups shown, in order, each mapped to the label on the page. */
const MONEY_GROUPS = [
  { key: 'prepaid', group: 'prepaid' },
  { key: 'credit', group: 'store credit' },
]

// Page geometry, in PDF points (US Letter, 612 x 792). These are layout constants, not
// certificate figures, so they live in x/y of the draw items and never in content.numbers.
const PAGE = { width: 612, height: 792 }
const MARGIN = 56 // left edge and bottom reach for text
const TOP = PAGE.height - MARGIN // first baseline from the top
const SIZE = { title: 20, heading: 13, body: 11, mono: 10 }
const LINE = { title: 30, heading: 22, body: 16, mono: 14, gap: 10 } // baseline-to-baseline step per kind

// The full 64-hex seal wraps across fixed-width Courier lines so every character is kept;
// it is never shortened with an ellipsis. 32 characters per line fits inside the margins.
const SEAL_CHUNK = 32

/**
 * The text content placed onto the one-page PDF, derived solely from the certificate.
 * @param {object} certificate - the sealed object from certify() in web/certificate.js
 * @returns {object} PdfContent
 */
export function pdfContent(certificate) {
  const checks = (certificate.detail ?? []).map(c => ({
    mark: c.pass ? 'PASS' : 'FAIL',
    name: c.check,
    detail: c.detail,
    pass: c.pass,
  }))

  const sets = Object.entries(certificate.sets ?? {}).map(([name, s]) => ({
    name,
    expected: s.count,
    arrived: s.arrived,
  }))

  const money = []
  for (const { key, group } of MONEY_GROUPS) {
    const g = certificate.money?.[key]
    if (g) money.push({ group, expected: g.expected, arrived: g.arrived })
  }

  const content = {
    title: 'Boo certificate',
    subject: certificate.subject,
    verdict: certificate.verdict,
    summary: `${certificate.passed} of ${certificate.checks} checks passed`,
    passed: certificate.passed,
    checks,
    checkCount: certificate.checks,
    sets,
    money,
    seal: certificate.seal,
    verify: VERIFY_COMMAND,
    lines: [],
    numbers: [],
  }
  layout(content)
  return content
}

/**
 * Turn PdfContent into a flat list of draw items in render order, and populate
 * content.lines and content.numbers from those items so the structured output and the
 * drawn output cannot drift.
 *
 * Each item is { x, y, size, text }: x and y are page coordinates in PDF points, size is
 * the font size. content.lines is exactly the text of each item in order. content.numbers
 * holds every numeric figure placed on the page (summary pass/checks, set counts, money
 * dollars), each taken straight from a certificate field and no other number introduced.
 *
 * The full seal wraps across fixed-width Courier lines so no character is dropped or
 * truncated; joining the seal lines back together reconstructs certificate.seal exactly.
 *
 * @param {object} content - the PdfContent object, mutated in place
 * @returns {{x:number,y:number,size:number,text:string}[]} the draw items in render order
 */
function layout(content) {
  const items = []
  const numbers = []
  let y = TOP
  // Font per item: Courier (monospace) for the seal and the verify command so every
  // character is distinct and copyable; Helvetica for everything else. The writer maps
  // these names to the base-14 fonts declared on the page.
  const put = (text, size, font = 'Helvetica') => {
    items.push({ x: MARGIN, y, size, text, font })
  }
  const step = n => {
    y -= n
  }

  // Title and subject.
  put(content.title, SIZE.title)
  step(LINE.title)
  put(content.subject, SIZE.body)
  step(LINE.body + LINE.gap)

  // Verdict and the pass summary. The summary's two figures are certificate fields.
  put(content.verdict, SIZE.heading)
  step(LINE.heading)
  put(content.summary, SIZE.body)
  numbers.push(content.passed, content.checkCount)
  step(LINE.body + LINE.gap)

  // Checks: one line each, the mark word kept as plain ASCII (PASS or FAIL).
  put('Checks', SIZE.heading)
  step(LINE.heading)
  for (const c of content.checks) {
    put(`${c.mark}  ${c.name} - ${c.detail}`, SIZE.body)
    step(LINE.body)
  }
  step(LINE.gap)

  // Record counts: expected and arrived come straight from each set.
  if (content.sets.length) {
    put('Records', SIZE.heading)
    step(LINE.heading)
    for (const s of content.sets) {
      put(`${s.name}: ${s.expected} expected, ${s.arrived} arrived`, SIZE.body)
      numbers.push(s.expected, s.arrived)
      step(LINE.body)
    }
    step(LINE.gap)
  }

  // Money totals: only groups the certificate holds, dollars verbatim.
  if (content.money.length) {
    put('Money', SIZE.heading)
    step(LINE.heading)
    for (const m of content.money) {
      put(`${m.group}: $${m.expected} expected, $${m.arrived} arrived`, SIZE.body)
      numbers.push(m.expected, m.arrived)
      step(LINE.body)
    }
    step(LINE.gap)
  }

  // Seal: the full 64-hex string wrapped across fixed-width Courier lines, every character
  // preserved. The chunk texts joined in order equal certificate.seal exactly.
  put('Seal (SHA-256)', SIZE.heading)
  step(LINE.heading)
  for (const chunk of chunkSeal(content.seal)) {
    put(chunk, SIZE.mono, 'Courier')
    step(LINE.mono)
  }
  step(LINE.gap)

  // Verify command, in monospace so a reader can copy it exactly.
  put('Verify this certificate yourself', SIZE.heading)
  step(LINE.heading)
  put(content.verify, SIZE.mono, 'Courier')

  content.lines = items.map(it => it.text)
  content.numbers = numbers
  return items
}

/** Split the seal into fixed-width chunks, preserving every character in order. */
function chunkSeal(seal) {
  const out = []
  for (let i = 0; i < seal.length; i += SEAL_CHUNK) out.push(seal.slice(i, i + SEAL_CHUNK))
  return out.length ? out : ['']
}

// Font names used on the page, mapped to resource names in the content stream.
// F1 is Helvetica (body), F2 is Courier (seal and verify command). Both are base-14
// built-in fonts: present in every reader, never embedded, bundled, or fetched.
const FONT_RES = { Helvetica: 'F1', Courier: 'F2' }

/**
 * Escape the three characters that are special inside a PDF literal string, so a subject
 * or detail containing a parenthesis or backslash cannot break the content stream.
 * Backslash first, so the escapes added for the parentheses are not escaped again.
 */
function escapePdfText(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

/**
 * Keep only characters the base-14 WinAnsi encoding can draw. Tabs and newlines become a
 * space; any code point above 0xFF (and C0 control characters) is dropped, so no glyph
 * outside the base-14 set is ever placed on the page. Marks are already the ASCII words
 * PASS and FAIL, so this never touches them.
 */
function winAnsi(text) {
  let out = ''
  for (const ch of String(text)) {
    const code = ch.codePointAt(0)
    if (ch === '\t' || ch === '\n' || ch === '\r') out += ' '
    else if (code >= 0x20 && code <= 0xff) out += ch
    // else: dropped (outside WinAnsi)
  }
  return out
}

/**
 * The hand-rolled single-page PDF writer. Emits the fixed five-object graph (Catalog,
 * Pages, Page with MediaBox and Resources, Font, Contents stream of BT/Td/Tj/ET text
 * operators), then a cross-reference table and trailer. Returns the bytes as a
 * Uint8Array beginning with %PDF-.
 *
 * Only base-14 built-in fonts are used (Helvetica and Courier), so nothing is embedded,
 * bundled, or fetched. Every string drawn into the stream is escaped and restricted to
 * WinAnsi-available characters.
 *
 * @param {{x:number,y:number,size:number,text:string,font?:string}[]} items - draw items
 * @returns {Uint8Array} the one-page PDF bytes
 */
function writePdf(items) {
  // Build the content stream: one BT/ET text block drawing each item at its absolute
  // position. Td takes absolute coordinates here because each block begins at the origin.
  let stream = ''
  for (const it of items) {
    const res = FONT_RES[it.font] ?? FONT_RES.Helvetica
    const text = escapePdfText(winAnsi(it.text))
    stream += `BT /${res} ${it.size} Tf ${it.x} ${it.y} Td (${text}) Tj ET\n`
  }

  // The five objects. The page's Resources declares both base-14 fonts: F1 points to the
  // Font object (obj 4, Helvetica); F2 is a direct Courier font dictionary. Both are
  // Type1 base-14, so neither is embedded.
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
      '/Resources << /Font << /F1 4 0 R /F2 << /Type /Font /Subtype /Type1 /BaseFont /Courier >> >> >> ' +
      '/Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${byteLength(stream)} >>\nstream\n${stream}endstream`,
  ]

  // Assemble the file, recording each object's byte offset for the xref table.
  const header = '%PDF-1.4\n'
  let body = header
  const offsets = []
  objects.forEach((obj, i) => {
    offsets.push(byteLength(body))
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`
  })

  // Cross-reference table: the free object 0, then one line per object, each a 10-digit
  // offset, a 5-digit generation, and an n, padded to the fixed 20-byte entry width.
  const xrefStart = byteLength(body)
  const count = objects.length + 1
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`
  for (const off of offsets) {
    xref += `${String(off).padStart(10, '0')} 00000 n \n`
  }

  const trailer =
    `trailer\n<< /Size ${count} /Root 1 0 R >>\n` + `startxref\n${xrefStart}\n%%EOF\n`

  return toBytes(body + xref + trailer)
}

/** Byte length of a string once UTF-8 encoded, so stream /Length and xref offsets agree. */
function byteLength(str) {
  return new TextEncoder().encode(str).length
}

/** Encode a string to the PDF byte array. */
function toBytes(str) {
  return new TextEncoder().encode(str)
}

/**
 * The one-page PDF as bytes, built from the certificate alone. Equals
 * writePdf(layout(pdfContent(certificate))): pdfContent derives the structured text,
 * layout turns it into positioned draw items, and writePdf emits the PDF bytes. Pure:
 * built entirely in the browser with no network request, no server route, and no
 * third-party service.
 *
 * @param {object} certificate - the sealed object from certify() in web/certificate.js
 * @returns {Uint8Array} the one-page PDF bytes, beginning with %PDF-
 */
export function certificatePdf(certificate) {
  return writePdf(layout(pdfContent(certificate)))
}
