# Design Document

## Overview

This feature adds a one-page, human-readable PDF next to the existing JSON download for every sealed Boo certificate. The PDF is a view, never a source: the certificate JSON stays the single source of truth, and the PDF shows only values the certificate already holds (verdict, each check with a mark, record counts, money totals, the full seal, the subject, and the verify command).

The work splits into two parts that match the project's tech rule (pure logic in its own module, `main.js` only wires controls):

- **`web/certificate-pdf.js`** is a new pure ES module. It exposes `pdfContent(certificate)`, which turns a `Certificate` object into the structured text that goes onto the page, and `certificatePdf(certificate)`, which builds the PDF bytes from that content with a small hand-rolled single-page PDF writer. Pure means no DOM and no network; it runs identically in the browser and under `node:test`.
- **`web/main.js`**, in `issueCertificate()`, adds a PDF download control inside the existing Seal_Line (element id `seal`) next to the JSON control (`cert-save`), wired to `certificatePdf()` and the file saver. If PDF generation throws, the JSON control is left untouched and still works.

The module lives under `web/` because `tools/build-site.mjs` copies the whole `web/` tree into `site/`; a file placed at `web/certificate-pdf.js` is picked up by the build automatically and lands at `site/certificate-pdf.js` with no change to the build script.

### Scope and non-goals

- No new server route and no call to any existing route (`/api/read`, `/api/chat`, `/api/think-about`, `/api/ask`). Gemini is not involved.
- No new dependency. The PDF is written by hand using only PDF base-14 built-in fonts, so nothing is bundled or fetched.
- The PDF reproduces certificate values verbatim. It computes no new numbers and rounds nothing.

## Architecture

The feature has one pure module and one wiring point. The browser builds the PDF locally and hands bytes to the same download path already used for the JSON file.

```mermaid
flowchart TD
  A["issueCertificate() in web/main.js"] -->|certify()| B["certificate (JSON, single source of truth)"]
  B --> C["Seal_Line #seal"]
  C --> D["JSON control #cert-save -> saveFile(... application/json)"]
  C --> E["PDF control #cert-pdf"]
  E -->|click| F["certificatePdf(certificate) in web/certificate-pdf.js"]
  F --> G["pdfContent(certificate): structured lines"]
  G --> H["writePdf(content): PDF bytes (Uint8Array)"]
  H --> I["saveBlob(name, bytes, 'application/pdf')"]
  F -.->|throws| J["catch: log, leave #cert-save working"]
```

The two public functions have a clean dependency direction: `certificatePdf` calls `pdfContent` then the writer. Tests drive `pdfContent` directly and never touch the DOM or page geometry.

```mermaid
flowchart LR
  P["pdfContent(certificate)"] --> Q["{ sections: [...], lines: [...], marks, numbers }"]
  Q --> R["writePdf(content)"]
  R --> S["Uint8Array PDF bytes"]
  C2["certificatePdf(certificate)"] --> P
  C2 --> R
```

### Why in the browser with no server

Requirement 5 forbids a network request, a new or existing server route, and any paid or hosted service. The certificate is already in memory in the browser when the Seal_Line renders, and a single-page text PDF is small enough to assemble locally. Building it in the browser keeps all data on the machine and adds no endpoint or cost.

## Components and Interfaces

### `web/certificate-pdf.js` (new, pure)

```js
/**
 * The text content placed onto the one-page PDF, derived solely from the certificate.
 * Pure: no DOM, no network. Tests read this instead of parsing page geometry.
 * @param {Certificate} certificate
 * @returns {PdfContent}
 */
export function pdfContent(certificate)

/**
 * The one-page PDF as bytes, built from pdfContent(certificate).
 * @param {Certificate} certificate
 * @returns {Uint8Array}
 */
export function certificatePdf(certificate)
```

`PdfContent` is a plain object a test can assert on without rendering:

```js
{
  title: 'Boo certificate',
  subject: string,            // certificate.subject
  verdict: string,            // certificate.verdict, verbatim
  summary: string,            // `${passed} of ${checks} checks passed`
  checks: [                   // one per certificate.detail entry, in order
    { mark: 'PASS' | 'FAIL', name: string, detail: string, pass: boolean }
  ],
  sets: [                     // one per named set in certificate.sets, in order
    { name: string, expected: number, arrived: number }
  ],
  money: [                    // only groups present in certificate.money
    { group: 'prepaid' | 'store credit', expected: number, arrived: number }
  ],
  seal: string,               // certificate.seal, full, character for character
  verify: 'node bin/boo.mjs verify <certificate.json>',
  lines: string[],            // every text line placed on the page, in render order
  numbers: number[]           // every numeric figure placed on the page (for the no-invented-numbers property)
}
```

Two helper shapes inside the module (not exported, named here for the design):

- `layout(content)` turns `PdfContent` into a flat list of `{ x, y, size, text }` draw items, wrapping the seal across lines so no character is dropped (Req 4.4). `content.lines` is exactly the `text` of these items in order, so the structured output and the drawn output cannot drift.
- `writePdf(items)` is the hand-rolled PDF writer. It emits the fixed object graph (see Data Models), escapes `(`, `)`, `\` in every string, and returns a `Uint8Array`.

`certificatePdf(certificate)` is `writePdf(layout(pdfContent(certificate)))`.

### `web/main.js` wiring

In `issueCertificate()`, after the certificate is sealed, the Seal_Line gains a second control. The current line ends with:

```js
el.innerHTML = `... <button type="button" class="h-link" id="cert-save">Certificate</button>`
$('cert-save').addEventListener('click', () => saveFile('boo-certificate-...json', ..., 'application/json'))
```

It becomes (both controls inside the same `#seal` line, Req 1.5):

```js
el.innerHTML = `<b ...>${certificate.verdict}</b> ${certificate.passed}/${certificate.checks} · sealed <code>${certificate.seal.slice(0, 10)}</code> <button type="button" class="h-link" id="cert-save">Certificate</button> <button type="button" class="h-link" id="cert-pdf">PDF</button>`
const seal8 = certificate.seal.slice(0, 8)
$('cert-save').addEventListener('click', () => saveFile(`boo-certificate-${seal8}.json`, JSON.stringify(certificate, null, 2), 'application/json'))
try {
  const bytes = certificatePdf(certificate)
  $('cert-pdf').addEventListener('click', () => saveBlob(`boo-certificate-${seal8}.pdf`, bytes, 'application/pdf'))
} catch (err) {
  console.error('PDF unavailable, JSON download still works', err)
  $('cert-pdf')?.remove()
}
```

A button that cannot work is not rendered (project `decide-dont-ask` rule): on failure the PDF control is removed and the JSON control is left intact (Req 5.4). Building the bytes once at wire time surfaces any error immediately so the control is only offered when it will work.

`saveFile()` only accepts a string, so a blob-friendly sibling is added next to it:

```js
function saveBlob(name, bytes, type) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([bytes], { type }))
  a.download = name
  a.click()
}
```

This mirrors the existing `saveFile()` helper and keeps the download path identical to the JSON one.

### Interaction

```mermaid
sequenceDiagram
  participant U as Person
  participant M as main.js
  participant P as certificate-pdf.js
  participant B as Browser download
  M->>P: certificatePdf(certificate) at wire time
  P-->>M: Uint8Array (or throws -> remove #cert-pdf)
  U->>M: click #cert-pdf
  M->>B: saveBlob(boo-certificate-<seal8>.pdf, bytes, application/pdf)
  B-->>U: file saved locally
```

## Data Models

### Certificate (input, from `web/certificate.js`)

The module consumes the sealed object produced by `certify()`. The fields used here (confirmed against `site/certificate.js` and `certificates/fittrack-members.json`):

- `subject: string`
- `verdict: 'AT REST' | 'STILL HAUNTED'`
- `passed: number`, `checks: number`
- `sets: { [name]: { count: number, arrived: number, sha256, missing, extra } }`
- `money: { prepaid?: { expected, arrived }, credit?: { expected, arrived } }` (either group may be absent)
- `detail: { check: string, pass: boolean, detail: string }[]`
- `seal: string` (64-hex SHA-256)

### PDF object graph (output of the writer)

A one-page PDF is a short, fixed set of objects. The writer emits exactly these, in order, then a cross-reference table and trailer:

| Obj | Type | Purpose |
| --- | --- | --- |
| 1 | Catalog | Root, points to Pages |
| 2 | Pages | One kid: the page |
| 3 | Page | Letter/A4 MediaBox, references Font and Contents |
| 4 | Font | Type1 base-14 `Helvetica` (and `Courier` for seal/command), no embedding |
| 5 | Contents | Stream of `BT ... Td ... Tj ... ET` text operators |

```mermaid
flowchart TD
  Cat["1 Catalog"] --> Pgs["2 Pages"]
  Pgs --> Pg["3 Page (MediaBox, Resources)"]
  Pg --> Fnt["4 Font: Helvetica + Courier (base-14, not embedded)"]
  Pg --> Cnt["5 Contents: BT/Td/Tj/ET text stream"]
```

Base-14 fonts (`Helvetica`, `Courier`) are guaranteed present in every PDF reader and require no font file, so the writer bundles and fetches nothing. The seal and verify command use `Courier` (monospace) so every character is distinct; body text uses `Helvetica`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system, essentially a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Verdict fidelity

For all generated Certificates, the verdict placed in the PDF content equals `certificate.verdict`, and that value is one of `AT REST` or `STILL HAUNTED`.

**Validates: Requirements 6.3, 2.1**

### Property 2: Seal fidelity

For all generated Certificates, the seal reconstructed from the PDF content (joining its seal lines in order) equals `certificate.seal` exactly, with full length preserved and no character added, removed, or altered.

**Validates: Requirements 6.2, 4.1, 4.4**

### Property 3: Count fidelity

For all generated Certificates and every named set in `certificate.sets`, the expected and arrived counts placed in the PDF content equal that set's `count` and `arrived`.

**Validates: Requirements 6.4, 3.1**

### Property 4: Money fidelity

For all generated Certificates, for each money group present in `certificate.money`, the expected and arrived dollars placed in the PDF content equal that group's `expected` and `arrived`; and a money group absent from `certificate.money` contributes no figure to the PDF content.

**Validates: Requirements 6.5, 3.2, 3.3, 3.5**

### Property 5: Tick and cross agreement

For all generated Certificates, the number of `PASS` marks in the PDF content equals `certificate.passed`, the number of `FAIL` marks equals `certificate.checks - certificate.passed`, each check's mark matches its `pass` boolean, and no check carries both marks.

**Validates: Requirements 2.4, 2.5, 2.3**

### Property 6: No invented numbers

For all generated Certificates, every numeric figure placed in the PDF content is drawn from a field of the Certificate; the PDF content introduces no number that the Certificate does not contain.

**Validates: Requirements 6.6, 6.1, 3.4**

## Error Handling

- **PDF generation fails** (Req 5.4): `issueCertificate()` builds the bytes inside `try/catch`. On any throw it logs with `console.error` and removes the `#cert-pdf` control, leaving `#cert-save` (JSON) wired and working. The person always keeps the proof file.
- **Absent money group** (Req 3.5): `pdfContent` includes a money row only when the group exists in `certificate.money`. No zero or placeholder is emitted for an absent group.
- **PDF string content**: all text drawn into the stream is escaped for `(`, `)`, and `\` before emission, so a subject or detail containing those characters cannot break the content stream.
- **Glyph safety**: marks and all body text use only characters present in the base-14 WinAnsi set (see Design Decisions); no glyph outside that set is placed on the page.
- **Reduced motion** (Req 5.5): producing the file does not depend on animation, so the control is offered and the PDF produced regardless of the reduced-motion setting. No animation code is added by this feature.

## Testing Strategy

Tests use the repository's existing tooling: `node:test` and `fast-check`, run under `npm test`. The test file is `tests/certificate-pdf.test.js`, consistent with the `tests/` layout, and imports the pure module from `../web/certificate-pdf.js` and `certify` from `../web/certificate.js` (the same import style as `tests/proof.test.js`).

### Input generation

A fast-check arbitrary builds record sets (clients with name, phone, vip, credit; packages with client, left, of, paid; optionally services, products, staff, bookings), then runs the **real** `certify()` over an `expected`/`actual` pair. Mixing matched and mismatched actuals yields both `AT REST` and `STILL HAUNTED` certificates with genuine SHA-256 seals, real counts, and real money totals. Tests assert on `pdfContent(certificate)`, never on page geometry. `certificatePdf(certificate)` is exercised in at least one example test to confirm it returns non-empty bytes beginning with `%PDF-`.

### Property test configuration

Each property test runs a minimum of 100 iterations and is tagged with a comment referencing its design property, in the format **Feature: certificate-pdf, Property N: <text>**.

### Correctness property to test mapping

| Property | Test focus | Requirements |
| --- | --- | --- |
| 1 Verdict fidelity | `content.verdict === certificate.verdict`, value in the two-string set | 6.3, 2.1 |
| 2 Seal fidelity | seal reconstructed from content lines equals `certificate.seal`, same length | 6.2, 4.1, 4.4 |
| 3 Count fidelity | each `content.sets[i]` expected/arrived equals the set's `count`/`arrived` | 6.4, 3.1 |
| 4 Money fidelity | present groups match; absent group yields no row | 6.5, 3.2, 3.3, 3.5 |
| 5 Tick/cross agreement | PASS count = `passed`, FAIL count = `checks - passed`, per-check mark matches `pass` | 2.4, 2.5, 2.3 |
| 6 No invented numbers | every value in `content.numbers` appears in the certificate's own numeric fields | 6.6, 6.1, 3.4 |

### Tagged acceptance tests (Req 7)

These are the five tests named in the requirements. They may be the property tests above carrying the tag, or focused tests, but each title must name its criterion exactly so `node bin/boo.mjs coverage` counts it.

| Tag | What it proves | Backed by |
| --- | --- | --- |
| `[certificate-pdf 6.3]` | verdict in PDF content equals `certificate.verdict` | Property 1 |
| `[certificate-pdf 6.4]` | per-set expected/arrived equal the certificate's `count`/`arrived` | Property 3 |
| `[certificate-pdf 6.5]` | prepaid and store credit dollars equal the certificate's `money` values | Property 4 |
| `[certificate-pdf 6.2]` | seal in PDF content equals `certificate.seal` | Property 2 |
| `[certificate-pdf 4.2]` | the verify command text appears in the PDF content | example test over a generated certificate |

### Example and smoke tests

- `certificatePdf(certificate)` returns a `Uint8Array` whose first bytes are `%PDF-` and that contains the Catalog, Page, Font, and Contents markers (one representative certificate).
- Escaping: a subject containing `(`, `)`, and `\` produces a stream with those characters escaped (example test).
- Verify command presence (`[certificate-pdf 4.2]`): `content.verify` and `content.lines` contain `node bin/boo.mjs verify <certificate.json>`.

Property-based testing applies here because `pdfContent` is a pure function with input/output behavior over a large generated input space (count fidelity, money fidelity, and mark agreement vary meaningfully with the records). The byte writer itself is covered by example and smoke tests rather than properties, since its output is a fixed-shape document best checked by structural markers.

## Design Decisions

### Hand-rolled PDF writer vs a library

The writer is a small pure module rather than a dependency (such as pdf-lib or jsPDF). Rationale:

- A one-page text-only PDF is a well-defined, small format: five objects (Catalog, Pages, Page, Font, Contents), a text stream of `BT/Td/Tj/ET` operators, an xref table, and a trailer. The code to emit it is short and fully testable under `node:test`.
- The project rules forbid new secrets and favor a lean public repo; adding a browser PDF library (tens to hundreds of KB) for a single static page is disproportionate, and some libraries pull fonts or rely on APIs we do not need.
- Only base-14 built-in fonts (`Helvetica`, `Courier`) are used, so nothing is embedded, bundled, or fetched. This satisfies Req 5.1 to 5.3 (no network, no route, no hosted service) directly.

Trade-off: a hand-rolled writer supports only simple text layout, not rich typography or Unicode beyond WinAnsi. That is acceptable because the certificate is plain ASCII text and the page is a fixed one-page report.

### Tick and cross glyph choice

The literal check and cross glyphs (U+2713, U+2717) are not in the Helvetica WinAnsi encoding used by base-14 fonts, so they cannot be drawn reliably without embedding a font. The decision is to render the marks as the words **`PASS`** and **`FAIL`**, which are pure ASCII, unambiguous to a reader, and safe in every base-14 font. All other body text is likewise restricted to WinAnsi-available characters, and no em or en dashes are used anywhere in the document text (public-repo and voice rules). The structured `checks[i].mark` field is `'PASS'` or `'FAIL'`, so tests assert on the words, not glyphs.

### Pure module and testability boundary

`pdfContent(certificate)` returns the exact displayed text (and a flat `numbers` list) so tests can assert fidelity without parsing PDF page geometry; this is what the requirements' correctness properties ask for. `layout()` derives `content.lines` as the precise text of each draw item, so the structured output and the bytes cannot drift: a test that trusts `content` is trusting what the writer draws. `certificatePdf` is the only function that touches bytes, and `web/main.js` is the only code that touches the DOM and the download, keeping pure logic in its own module per the tech rule.

### Full seal preservation

The 64-character seal is long for a single line. `layout()` wraps it across lines in fixed-width chunks using `Courier`, preserving every character in order (Req 4.4); it is never shortened to `seal.slice(0, 10)` as the on-screen Seal_Line does. Property 2 reconstructs the seal by joining the wrapped lines and checks it equals `certificate.seal` exactly.

### Module location and build

The module is placed at `web/certificate-pdf.js`. `tools/build-site.mjs` copies the entire `web/` tree into `site/` (`cpSync('web', 'site', ...)`), so the new file is picked up by the build with no change to the build script and ships as `site/certificate-pdf.js`. Tests import it from `../web/certificate-pdf.js`, matching how `tests/proof.test.js` imports `../web/certificate.js`.
