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
const TOP = PAGE.height - 150 // first text baseline, below the tombstone and title band
const SIZE = { title: 26, verdict: 30, heading: 13, body: 11, mono: 10 }
const LINE = { title: 30, verdict: 44, heading: 22, body: 16, mono: 14, gap: 10 } // baseline-to-baseline step per kind

// Boo's palette, as PDF RGB in the 0..1 range (from web/app.css). Purple for the title,
// headings and the tombstone; a deeper purple ink for the verdict; a soft lilac wash
// behind the seal box. These are presentation only and place no number on the page.
const PURPLE = [0x7c / 255, 0x5c / 255, 0xff / 255] // #7c5cff, Boo's accent
const DEEP = [0x5b / 255, 0x3f / 255, 0xe0 / 255] // #5b3fe0, deeper purple
const INK = [0x1d / 255, 0x18 / 255, 0x40 / 255] // #1d1840, dark heading ink
const BODY_INK = [0x29 / 255, 0x2f / 255, 0x45 / 255] // readable body grey
const LILAC = [0xec / 255, 0xe7 / 255, 0xff / 255] // #ece7ff, soft wash
const GREEN = [0x1f / 255, 0x8a / 255, 0x4c / 255] // AT REST verdict
const RED = [0xc2 / 255, 0x45 / 255, 0x2c / 255] // STILL HAUNTED verdict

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
    title: 'Certificate of Rest',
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
  // these names to the base-14 fonts declared on the page. color is Boo's palette applied
  // to the text, purely presentation; it never changes the text itself.
  const put = (text, size, { font = 'Helvetica', color = BODY_INK } = {}) => {
    const item = { x: MARGIN, y, size, text, font, color }
    items.push(item)
    return item
  }
  const step = n => {
    y -= n
  }

  // The title sits in the header band drawn by decorations above TOP; here we lay out the
  // body. Subject under the title band.
  put(content.subject, SIZE.body, { color: BODY_INK })
  step(LINE.body + LINE.gap)

  // Verdict, large and in its own colour (green at rest, red still haunted), with the pass
  // summary beneath. The summary's two figures are certificate fields.
  const verdictColor = content.verdict === 'AT REST' ? GREEN : RED
  const verdictItem = put(content.verdict, SIZE.verdict, { color: verdictColor })
  step(LINE.verdict)
  put(content.summary, SIZE.body, { color: BODY_INK })
  numbers.push(content.passed, content.checkCount)
  step(LINE.body + LINE.gap)

  // Checks: one line each, the mark word kept as plain ASCII (PASS or FAIL).
  put('Checks', SIZE.heading, { color: INK })
  step(LINE.heading)
  for (const c of content.checks) {
    put(`${c.mark}  ${c.name} - ${c.detail}`, SIZE.body, { color: BODY_INK })
    step(LINE.body)
  }
  step(LINE.gap)

  // Record counts: expected and arrived come straight from each set.
  if (content.sets.length) {
    put('Records', SIZE.heading, { color: INK })
    step(LINE.heading)
    for (const s of content.sets) {
      put(`${s.name}: ${s.expected} expected, ${s.arrived} arrived`, SIZE.body, { color: BODY_INK })
      numbers.push(s.expected, s.arrived)
      step(LINE.body)
    }
    step(LINE.gap)
  }

  // Money totals: only groups the certificate holds, dollars verbatim.
  if (content.money.length) {
    put('Money', SIZE.heading, { color: INK })
    step(LINE.heading)
    for (const m of content.money) {
      put(`${m.group}: $${m.expected} expected, $${m.arrived} arrived`, SIZE.body, { color: BODY_INK })
      numbers.push(m.expected, m.arrived)
      step(LINE.body)
    }
    step(LINE.gap)
  }

  // Seal: the full 64-hex string wrapped across fixed-width Courier lines, every character
  // preserved. The chunk texts joined in order equal certificate.seal exactly. The seal
  // lines sit inside a boxed, washed panel drawn by decorations.
  put('Seal (SHA-256)', SIZE.heading, { color: INK })
  step(LINE.heading)
  const sealTop = y + LINE.mono - 4 // top edge of the seal box, just above the first chunk
  for (const chunk of chunkSeal(content.seal)) {
    put(chunk, SIZE.mono, { font: 'Courier', color: DEEP })
    step(LINE.mono)
  }
  const sealBottom = y + LINE.mono - 8 // bottom edge of the seal box, below the last chunk
  step(LINE.gap)

  // Verify command, in monospace so a reader can copy it exactly.
  put('Verify this certificate yourself', SIZE.heading, { color: INK })
  step(LINE.heading)
  put(content.verify, SIZE.mono, { font: 'Courier', color: BODY_INK })

  content.lines = items.map(it => it.text)
  content.numbers = numbers
  content.decorations = decorate(content, { sealTop, sealBottom, verdictItem })
  content.items = items
  return items
}

/**
 * Build the vector decorations behind the text: the header band with a tombstone and the
 * "Certificate of Rest" title, a rule under the header, and a washed, outlined box around
 * the seal. These are shapes and the title text only; they carry no certificate number, so
 * the no-invented-numbers property is untouched. Returns a flat list the writer draws
 * before the body text, so text always sits on top.
 *
 * @param {object} content
 * @param {{sealTop:number, sealBottom:number, verdictItem:object}} marks - y positions from layout
 * @returns {object[]} decoration ops: { kind: 'rect'|'line'|'path'|'text', ... }
 */
function decorate(content, { sealTop, sealBottom }) {
  const d = []
  const left = MARGIN
  const right = PAGE.width - MARGIN
  const bandTop = PAGE.height - 48 // top of the header, below the top margin

  // Tombstone, drawn in Boo's purple with path operators: a rounded headstone with a small
  // ground line, sitting at the left of the header band. A certificate of rest, gently.
  const tx = left + 2 // tombstone left
  const tw = 46 // tombstone width
  const tTop = bandTop // top of the rounded arch
  const tBottom = bandTop - 74 // base of the stone
  const r = tw / 2
  // Stone body: up the left side, arch over the top, down the right side, across the base.
  d.push({
    kind: 'path',
    fill: PURPLE,
    ops: [
      ['m', tx, tBottom],
      ['l', tx, tTop - r],
      // left-to-right arch over the top as two bezier curves approximating a semicircle
      ['c', tx, tTop - r + r * 0.55, tx + r - r * 0.55, tTop, tx + r, tTop],
      ['c', tx + r + r * 0.55, tTop, tx + tw, tTop - r + r * 0.55, tx + tw, tTop - r],
      ['l', tx + tw, tBottom],
      ['h'],
    ],
  })
  // A pale "RIP" style cross cut into the stone, drawn as two thin lilac bars.
  const cx = tx + tw / 2
  const cyTop = tTop - 14
  d.push({ kind: 'line', stroke: LILAC, width: 3.5, x1: cx, y1: cyTop, x2: cx, y2: cyTop - 26 })
  d.push({ kind: 'line', stroke: LILAC, width: 3.5, x1: cx - 9, y1: cyTop - 9, x2: cx + 9, y2: cyTop - 9 })
  // A little ground mound under the stone.
  d.push({ kind: 'line', stroke: PURPLE, width: 2, x1: tx - 10, y1: tBottom, x2: tx + tw + 10, y2: tBottom })

  // Title and eyebrow to the right of the tombstone.
  const titleX = tx + tw + 22
  d.push({ kind: 'text', text: 'BOO', x: titleX, y: bandTop - 14, size: 11, font: 'Helvetica', color: PURPLE })
  d.push({ kind: 'text', text: 'Certificate of Rest', x: titleX, y: bandTop - 46, size: SIZE.title, font: 'Helvetica', color: INK })

  // A purple rule under the header band.
  d.push({ kind: 'line', stroke: PURPLE, width: 1.5, x1: left, y1: bandTop - 70, x2: right, y2: bandTop - 70 })

  // The seal box: a soft lilac wash with a purple outline around the wrapped seal lines, so
  // the proof's fingerprint reads as a sealed stamp.
  const boxTop = sealTop + 4
  const boxBottom = sealBottom - 2
  d.push({
    kind: 'rect',
    fill: LILAC,
    stroke: PURPLE,
    width: 1,
    x: left - 8,
    y: boxBottom,
    w: right - left + 16,
    h: boxTop - boxBottom,
  })

  return d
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
  // Characters the built-in font lacks get a plain stand-in instead of vanishing:
  // "Slotly → Idle" would otherwise print as "Slotly  Idle".
  const plain = String(text).replace(/\s*→\s*/g, ' to ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...')
  for (const ch of plain) {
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
function writePdf(items, decorations = []) {
  let stream = ''

  // Decorations first, so body text always sits on top of the shapes. Each op is a vector
  // shape (rectangle, line, filled path) or a piece of decoration text (the title and
  // eyebrow). Colours are Boo's palette; nothing here places a certificate number.
  for (const d of decorations) {
    if (d.kind === 'rect') {
      if (d.fill) stream += `${rgb(d.fill)} rg\n`
      if (d.stroke) stream += `${rgb(d.stroke)} RG\n${d.width ?? 1} w\n`
      const paint = d.fill && d.stroke ? 'B' : d.fill ? 'f' : 'S'
      stream += `${num(d.x)} ${num(d.y)} ${num(d.w)} ${num(d.h)} re ${paint}\n`
    } else if (d.kind === 'line') {
      stream += `${rgb(d.stroke)} RG\n${d.width ?? 1} w\n${num(d.x1)} ${num(d.y1)} m ${num(d.x2)} ${num(d.y2)} l S\n`
    } else if (d.kind === 'path') {
      if (d.fill) stream += `${rgb(d.fill)} rg\n`
      if (d.stroke) stream += `${rgb(d.stroke)} RG\n${d.width ?? 1} w\n`
      for (const op of d.ops) {
        const [cmd, ...xy] = op
        stream += xy.length ? `${xy.map(num).join(' ')} ${cmd}\n` : `${cmd}\n`
      }
      stream += `${d.fill && d.stroke ? 'B' : d.fill ? 'f' : 'S'}\n`
    } else if (d.kind === 'text') {
      const res = FONT_RES[d.font] ?? FONT_RES.Helvetica
      const text = escapePdfText(winAnsi(d.text))
      stream += `BT ${rgb(d.color ?? INK)} rg /${res} ${d.size} Tf ${num(d.x)} ${num(d.y)} Td (${text}) Tj ET\n`
    }
  }

  // Body text: one BT/ET block per item at its absolute position, in its own colour. Td
  // takes absolute coordinates here because each block begins at the origin.
  for (const it of items) {
    const res = FONT_RES[it.font] ?? FONT_RES.Helvetica
    const text = escapePdfText(winAnsi(it.text))
    stream += `BT ${rgb(it.color ?? BODY_INK)} rg /${res} ${it.size} Tf ${it.x} ${it.y} Td (${text}) Tj ET\n`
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

/** A PDF colour operand from a [r,g,b] triple in 0..1, trimmed to three decimals. */
function rgb([r, g, b]) {
  return `${num(r)} ${num(g)} ${num(b)}`
}

/** A compact PDF number: integers stay whole, others keep three decimals, no trailing junk. */
function num(n) {
  return Number.isInteger(n) ? String(n) : Number(n.toFixed(3)).toString()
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
  const content = pdfContent(certificate)
  return writePdf(content.items, content.decorations)
}
