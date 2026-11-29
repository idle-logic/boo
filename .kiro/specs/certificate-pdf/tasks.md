# Implementation Plan: Certificate PDF

## Overview

Build the feature in two pure steps, then wire it in, then prove it. First the derivation (`pdfContent`) that turns a certificate into structured, testable text; then the hand-rolled single-page PDF writer and the public `certificatePdf`; then the `web/main.js` Seal_Line control with its blob saver and try/catch fallback; then the tagged tests and property tests over real `certify()` output. Each step builds on the one before it and ends wired into the download path already used for the JSON file. All source work is in `web/`; `site/` is produced by `tools/build-site.mjs` and is never hand-edited.

## Tasks

- [x] 1. Create the pure module and `pdfContent(certificate)` derivation
  - Create `web/certificate-pdf.js` as a pure ES module (no DOM, no network).
  - Implement `pdfContent(certificate)` returning the `PdfContent` object: `title`, `subject` from `certificate.subject`, `verdict` verbatim from `certificate.verdict`, `summary` as `${passed} of ${checks} checks passed`.
  - Build `checks[]` from `certificate.detail` in order, each `{ mark: 'PASS' | 'FAIL', name, detail, pass }` with `mark` from the `pass` boolean (PASS when true, FAIL when false), never both.
  - Build `sets[]` from `certificate.sets` in order, each `{ name, expected: count, arrived }`, copying the exact numeric values with no rounding or recomputation.
  - Build `money[]` including only the groups present in `certificate.money`: `prepaid` as group `'prepaid'`, `credit` as group `'store credit'`, each `{ group, expected, arrived }`; omit an absent group entirely (no zero or placeholder).
  - Set `seal` to `certificate.seal` character for character, `verify` to `node bin/boo.mjs verify <certificate.json>`.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 6.1, 6.3_

- [x] 2. Add the layout step with flat `lines[]` and `numbers[]`
  - [x] 2.1 Implement `layout(content)` and populate `lines` and `numbers`
    - Implement the non-exported `layout(content)` that turns `PdfContent` into a flat list of `{ x, y, size, text }` draw items in render order, wrapping the full seal across fixed-width `Courier` lines so no character is dropped or truncated with an ellipsis.
    - Set `content.lines` to be exactly the `text` of each draw item in order, so the structured output and the drawn output cannot drift; joining the seal lines reconstructs `certificate.seal` exactly.
    - Set `content.numbers` to every numeric figure placed on the page (set counts, money dollars, pass/checks summary values), each drawn from a certificate field and no other number introduced.
    - _Requirements: 4.4, 6.2, 6.6_

  - [x] 2.2 Write property test for seal fidelity
    - **Property 2: Seal fidelity** (seal reconstructed by joining the content seal lines equals `certificate.seal`, full length, no character added, removed, or altered)
    - **Validates: Requirements 6.2, 4.1, 4.4**

  - [x] 2.3 Write property test for no invented numbers
    - **Property 6: No invented numbers** (every value in `content.numbers` appears in the certificate's own numeric fields; no number is introduced that the certificate does not contain)
    - **Validates: Requirements 6.6, 6.1, 3.4**

- [x] 3. Implement the hand-rolled PDF writer and `certificatePdf(certificate)`
  - [x] 3.1 Implement `writePdf(items)` and export `certificatePdf`
    - Implement the non-exported `writePdf(items)` that emits the fixed five-object graph (Catalog, Pages, Page with MediaBox and Resources, Font with base-14 `Helvetica` and `Courier` not embedded, Contents stream of `BT`/`Td`/`Tj`/`ET` operators), followed by an xref table and trailer, returning a `Uint8Array` beginning with `%PDF-`.
    - Escape `(`, `)`, and `\` in every string written into the content stream so a subject or detail containing those characters cannot break the stream; restrict all drawn text to WinAnsi-available characters and render marks as the words `PASS` and `FAIL`.
    - Export `certificatePdf(certificate)` as `writePdf(layout(pdfContent(certificate)))`, producing the one-page PDF bytes entirely in-browser with no network request, no server route, and no third-party service.
    - _Requirements: 5.1, 5.2, 5.3, 2.3_

  - [x] 3.2 Write smoke and escaping tests for the writer
    - Assert `certificatePdf(certificate)` returns a non-empty `Uint8Array` whose first bytes are `%PDF-` and that contains the Catalog, Page, Font, and Contents markers (one representative certificate).
    - Assert a subject containing `(`, `)`, and `\` produces a content stream with those characters escaped.
    - _Requirements: 5.1, 5.2, 5.3_

- [x] 4. Wire the PDF control into `web/main.js` `issueCertificate()`
  - Add a `saveBlob(name, bytes, type)` helper sibling to the existing `saveFile()` that creates an object-URL `Blob` download, mirroring the JSON download path.
  - In `issueCertificate()`, render a `#cert-pdf` download control inside the existing `#seal` Seal_Line next to the `#cert-save` JSON control, offered for every sealed certificate whether `AT REST` or `STILL HAUNTED` and whether raised from a file or the Slotly demo.
  - Build the bytes once at wire time via `certificatePdf(certificate)` inside a try/catch; on success wire the control's click to `saveBlob('boo-certificate-<seal8>.pdf', bytes, 'application/pdf')`.
  - On any throw, log with `console.error` and remove the `#cert-pdf` control, leaving `#cert-save` wired and the JSON proof file still available; do not alter the JSON control. The feature adds no animation, so the control is offered under reduced motion too.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 5.4, 5.5_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Prove PDF-to-JSON fidelity with tagged and property tests
  - [x] 6.1 Build the fast-check certificate generator over real `certify()`
    - Create `tests/certificate-pdf.test.js` using `node:test` and `fast-check`, importing `certificatePdf` and `pdfContent` from `../web/certificate-pdf.js` and `certify` from `../web/certificate.js`.
    - Write a fast-check arbitrary that builds record sets (clients, packages, optionally services/products/staff/bookings) and runs the real `certify()` over an `expected`/`actual` pair, mixing matched and mismatched actuals so both `AT REST` and `STILL HAUNTED` certificates arise with genuine SHA-256 seals, real counts, and real money totals.
    - _Requirements: 7.6_

  - [x] 6.2 Write verdict fidelity property test, tagged `[certificate-pdf 6.3]`
    - **Property 1: Verdict fidelity** (`content.verdict === certificate.verdict`, value is one of `AT REST` or `STILL HAUNTED`)
    - Title must contain `[certificate-pdf 6.3]`.
    - **Validates: Requirements 6.3, 2.1**

  - [x] 6.3 Write count fidelity property test, tagged `[certificate-pdf 6.4]`
    - **Property 3: Count fidelity** (each `content.sets[i]` expected/arrived equals that set's `count`/`arrived`)
    - Title must contain `[certificate-pdf 6.4]`.
    - **Validates: Requirements 6.4, 3.1**

  - [x] 6.4 Write money fidelity property test, tagged `[certificate-pdf 6.5]`
    - **Property 4: Money fidelity** (each present money group's dollars match `certificate.money`; an absent group yields no row)
    - Title must contain `[certificate-pdf 6.5]`.
    - **Validates: Requirements 6.5, 3.2, 3.3, 3.5**

  - [x] 6.5 Write seal fidelity property test, tagged `[certificate-pdf 6.2]`
    - **Property 2: Seal fidelity** (seal reconstructed from `content` seal lines equals `certificate.seal`, full length)
    - Title must contain `[certificate-pdf 6.2]`.
    - **Validates: Requirements 6.2, 4.1, 4.4**

  - [x] 6.6 Write tick/cross agreement property test
    - **Property 5: Tick and cross agreement** (PASS count equals `certificate.passed`, FAIL count equals `certificate.checks - certificate.passed`, each check's mark matches its `pass` boolean, no check carries both)
    - **Validates: Requirements 2.4, 2.5, 2.3**

  - [x] 6.7 Write verify-command example test, tagged `[certificate-pdf 4.2]`
    - Over a generated certificate, assert `content.verify` and `content.lines` contain `node bin/boo.mjs verify <certificate.json>`.
    - Title must contain `[certificate-pdf 4.2]`.
    - **Validates: Requirements 4.2**

- [x] 7. Final checkpoint - Run the full suite
  - Run `node bin/boo.mjs coverage --list` to confirm every `[certificate-pdf ...]` tag resolves, then run `npm test` and ensure all unit and property tests pass. Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional test sub-tasks and can be skipped for a faster MVP, but the project quality bar requires a test for anything that reads, cleans, changes, or proves data, so they are expected here.
- Each task references specific requirements for traceability.
- All source changes are in `web/`; `site/` is regenerated by `tools/build-site.mjs` and must not be hand-edited.
- Property tests run a minimum of 100 iterations and are tagged with a comment `Feature: certificate-pdf, Property N: <text>`.
- Tagged acceptance tests name their criterion exactly in the title so `node bin/boo.mjs coverage` counts them.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.1"] },
    { "id": 3, "tasks": ["3.2", "4"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["6.2", "6.3", "6.4", "6.5", "6.6", "6.7"] },
    { "id": 7, "tasks": ["7"] }
  ]
}
```
