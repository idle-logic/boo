# Requirements Document

## Introduction

Every sealed Boo certificate is a JSON file that proves a switch is done: nothing lost, every record and every dollar accounted for. Today a person can download that JSON next to the seal line, but JSON is hard for most people to read. This feature adds a one-page, human-readable PDF offered next to the existing JSON download for every sealed certificate.

The PDF is a view, not a source. The certificate JSON stays the single source of truth. The PDF shows only what the JSON already contains: the verdict (AT REST or STILL HAUNTED), each check with a tick or a cross, the record counts (expected versus arrived), the money totals (prepaid and store credit), the seal (SHA-256), and the exact command a person can run to verify the certificate themselves. The PDF is built entirely in the browser with no new server call and no paid or third-party hosted service, and it displays the seal exactly as the JSON holds it so that what a reader sees and what the file proves are one and the same.

## Glossary

- **Certificate**: The sealed JSON object produced by `certify()` in `site/certificate.js`, of type `boo/certificate`. Holds `verdict`, `passed`, `checks`, `sets`, `money`, `detail`, `seal`, and other fields (see `certificates/fittrack-members.json`).
- **Verdict**: The field `certificate.verdict`, which is exactly one of the strings `AT REST` or `STILL HAUNTED`.
- **Check**: An entry in `certificate.detail`, each of shape `{ check, pass, detail }`, where `pass` is a boolean.
- **Record_Counts**: For each named set in `certificate.sets`, the pair `{ count, arrived }`, called expected and arrived.
- **Money_Totals**: The field `certificate.money`, holding `prepaid: { expected, arrived }` and `credit: { expected, arrived }` when present.
- **Seal**: The SHA-256 string in `certificate.seal`.
- **Verify_Command**: The command text `node bin/boo.mjs verify <certificate.json>`, the way the repository verifies a certificate's seal (see `bin/boo.mjs`).
- **PDF_Builder**: The pure module that turns a Certificate object into a one-page PDF document, runnable in the browser and in Node.
- **PDF_Document**: The one-page PDF produced by the PDF_Builder from a single Certificate.
- **Seal_Line**: The existing line in `site/main.js` `issueCertificate()` (element id `seal`) that shows the verdict, the pass count, the shortened seal, and the JSON download control (element id `cert-save`).
- **Tick**: A visual mark shown for a check whose `pass` is `true`.
- **Cross**: A visual mark shown for a check whose `pass` is `false`.

## Requirements

### Requirement 1: Offer the PDF next to the JSON download

**User Story:** As a salon owner who just finished a switch, I want a readable PDF offered right beside the certificate file, so that I can open and read the proof without understanding JSON.

#### Acceptance Criteria

1. WHEN the Seal_Line is rendered for a sealed Certificate, THE PDF_Builder feature SHALL render a PDF download control next to the existing JSON download control (element id `cert-save`).
2. WHEN a person activates the PDF download control, THE PDF_Builder feature SHALL generate the PDF_Document in the browser and start a download of that PDF_Document.
3. THE PDF_Builder feature SHALL offer the PDF download control for every sealed Certificate, whether the Certificate verdict is `AT REST` or `STILL HAUNTED`.
4. WHERE the Certificate was produced by a raised file rather than the Slotly demo, THE PDF_Builder feature SHALL offer the PDF download control on the same terms as for the demo Certificate.
5. THE PDF download control SHALL sit inside the Seal_Line alongside the JSON download control so that the control is in reach without a separate panel.

### Requirement 2: Show the verdict and every check in the PDF

**User Story:** As a person reading the proof, I want the overall verdict and a tick or cross for each check, so that I can see at a glance what passed and what did not.

#### Acceptance Criteria

1. THE PDF_Document SHALL display the Verdict text exactly as held in `certificate.verdict`, which is one of `AT REST` or `STILL HAUNTED`.
2. THE PDF_Document SHALL display the pass summary as `passed` out of `checks`, using the values from `certificate.passed` and `certificate.checks`.
3. FOR each Check in `certificate.detail`, THE PDF_Document SHALL display one line showing the check name, its detail text, and a Tick when `pass` is `true` or a Cross when `pass` is `false`.
4. THE PDF_Document SHALL display a Tick for every Check whose `pass` is `true` and a Cross for every Check whose `pass` is `false`, with no Check shown as both.
5. THE PDF_Document SHALL display the count of Checks whose mark is a Tick equal to `certificate.passed`.

### Requirement 3: Show record counts and money totals in the PDF

**User Story:** As a person reading the proof, I want the record counts and money totals, so that I can confirm nothing and no dollar went missing.

#### Acceptance Criteria

1. FOR each named set in `certificate.sets`, THE PDF_Document SHALL display the set name, the expected count from `count`, and the arrived count from `arrived`.
2. WHERE `certificate.money.prepaid` is present, THE PDF_Document SHALL display the prepaid expected dollars from `prepaid.expected` and the prepaid arrived dollars from `prepaid.arrived`.
3. WHERE `certificate.money.credit` is present, THE PDF_Document SHALL display the store credit expected dollars from `credit.expected` and the store credit arrived dollars from `credit.arrived`.
4. THE PDF_Document SHALL display every count and dollar figure using the exact numeric value held in the Certificate, without rounding, scaling, or recomputation.
5. WHERE a money group is absent from `certificate.money`, THE PDF_Document SHALL omit that money group rather than display a zero or placeholder figure.

### Requirement 4: Show the seal and the verify command in the PDF

**User Story:** As a person who wants to trust the proof later, I want the full seal and the exact command to check it, so that I can verify the certificate myself.

#### Acceptance Criteria

1. THE PDF_Document SHALL display the Seal as the full SHA-256 string held in `certificate.seal`, character for character.
2. THE PDF_Document SHALL display the Verify_Command text `node bin/boo.mjs verify <certificate.json>` so that a reader can run the repository's own verification.
3. THE PDF_Document SHALL display the Certificate subject from `certificate.subject`.
4. THE PDF_Document SHALL present the Seal in a form that preserves every character, so that no character of the Seal is truncated with an ellipsis or dropped.

### Requirement 5: Build the PDF in the browser with no server call and no paid service

**User Story:** As the project owner, I want the PDF made entirely in the browser, so that no data leaves the machine, no new endpoint is added, and no cost is incurred.

#### Acceptance Criteria

1. WHEN the PDF_Document is generated, THE PDF_Builder SHALL build the PDF_Document using only in-browser code without issuing any network request.
2. THE PDF_Builder feature SHALL add no new server route and SHALL call no existing server route to generate the PDF_Document.
3. THE PDF_Builder feature SHALL depend on no paid service and no third-party hosted service to generate the PDF_Document.
4. IF the PDF_Document cannot be generated, THEN THE PDF_Builder feature SHALL keep the existing JSON download control working so that the proof file remains available.
5. WHERE a person has reduced motion enabled, THE PDF_Builder feature SHALL still offer and produce the PDF_Document, since producing the file does not depend on animation.

### Requirement 6: The PDF matches the certificate JSON

**User Story:** As a person checking the proof, I want the PDF to agree with the JSON exactly, so that what I read and what the file proves are the same thing.

#### Acceptance Criteria

1. THE PDF_Builder SHALL derive the Verdict, the Checks, the Record_Counts, the Money_Totals, and the Seal shown in the PDF_Document solely from the Certificate object passed in.
2. THE PDF_Builder SHALL display the Seal in the PDF_Document equal to `certificate.seal` with no character added, removed, or altered.
3. THE PDF_Builder SHALL display the Verdict in the PDF_Document equal to `certificate.verdict`.
4. FOR each named set, THE PDF_Builder SHALL display expected and arrived counts in the PDF_Document equal to the `count` and `arrived` values of that set in the Certificate.
5. WHERE a money group is present, THE PDF_Builder SHALL display expected and arrived dollars in the PDF_Document equal to the `expected` and `arrived` values of that group in the Certificate.
6. THE PDF_Builder SHALL introduce no number into the PDF_Document that is absent from the Certificate.

### Requirement 7: Tagged tests prove the PDF matches the JSON

**User Story:** As the project owner, I want tests that prove the PDF reflects the JSON, so that a change that lets the PDF drift from the proof is caught.

#### Acceptance Criteria

1. THE certificate-pdf test suite SHALL include a test, tagged `[certificate-pdf 6.3]`, proving the Verdict shown in the PDF_Document equals `certificate.verdict`.
2. THE certificate-pdf test suite SHALL include a test, tagged `[certificate-pdf 6.4]`, proving the expected and arrived counts shown for each set in the PDF_Document equal the `count` and `arrived` values in the Certificate.
3. THE certificate-pdf test suite SHALL include a test, tagged `[certificate-pdf 6.5]`, proving the prepaid and store credit dollars shown in the PDF_Document equal the `money` values in the Certificate.
4. THE certificate-pdf test suite SHALL include a test, tagged `[certificate-pdf 6.2]`, proving the Seal shown in the PDF_Document equals `certificate.seal`.
5. THE certificate-pdf test suite SHALL include a test, tagged `[certificate-pdf 4.2]`, proving the Verify_Command text appears in the PDF_Document.
6. WHEN a tagged test runs under `npm test`, THE certificate-pdf test suite SHALL use the node:test and fast-check tooling already used in the repository.

## Correctness Properties

These properties drive the property-based tests. For each, the input is an arbitrary Certificate produced by `certify()` over generated record sets (so the Seal is a real SHA-256 over the canonical body, and counts and money follow from the records). The PDF_Builder is expected to expose the displayed values in a form a test can read without parsing rendered page geometry (for example, a pure function that returns the text content placed into the PDF_Document).

1. **Verdict fidelity (Req 6.3, 2.1):** For all generated Certificates, the Verdict text placed in the PDF_Document equals `certificate.verdict`, and that value is one of `AT REST` or `STILL HAUNTED`.
2. **Seal fidelity (Req 6.2, 4.1, 4.4):** For all generated Certificates, the Seal text placed in the PDF_Document equals `certificate.seal` exactly, with full length preserved.
3. **Count fidelity (Req 6.4, 3.1):** For all generated Certificates and every named set, the expected and arrived counts placed in the PDF_Document equal that set's `count` and `arrived`.
4. **Money fidelity (Req 6.5, 3.2, 3.3):** For all generated Certificates, for each present money group, the expected and arrived dollars placed in the PDF_Document equal that group's `expected` and `arrived`; and an absent money group contributes no figure.
5. **Tick/cross agreement (Req 2.4, 2.5):** For all generated Certificates, the number of Ticks placed in the PDF_Document equals `certificate.passed`, the number of Crosses equals `certificate.checks - certificate.passed`, and each Check's mark matches its `pass` boolean.
6. **No invented numbers (Req 6.6):** For all generated Certificates, every numeric figure placed in the PDF_Document is drawn from a field of the Certificate; the PDF_Builder adds no number that the Certificate does not contain.
