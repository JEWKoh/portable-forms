# SECURITY.md

## Standards and level

- Web: OWASP ASVS 5.0, level 1 as the target. Items about login, sessions and accounts are not applicable because the project has no login (D-14).
- API: OWASP API Security Top 10, as far as they apply without authentication: strict schemas, size limits, rate limits, no excess data.
- A passing automated check is not a proof of conformance, so the project does not claim compliance.

## What is protected

Forms (not secret, but the designer's work) and answers (may hold personal data such as names and emails). No passwords or card numbers are asked for. The server keeps no other personal data.

## Trust boundaries

1. Browser to server (HTTP). Everything that arrives is untrusted.
2. Server to database. Only the server has the connection string, from the environment.
3. Browser to browser storage (device mode). Same origin only. Other scripts on the page are out of the model, so the page has a strict CSP.
4. Build to deploy. CI builds from the repository and pins every action by commit.
5. The scan page to the frame of OpenCV (only when built with `PF_SCAN=1`, D-55, D-74). The frame is closed: `sandbox="allow-scripts"` only, and its own policy starts from `default-src 'none'`. The page gives it pixels and takes back two pictures, a list of shapes and three values about the picture. `scan.html` is the only page with `'wasm-unsafe-eval'` in its policy.

## Threats and controls

| Threat | Control | Test |
|---|---|---|
| Another website or a DNS rebinding page talks to the local server | Host and Origin must match the listening address or the allow-list, else E_HOST_FORBIDDEN (D-14) | NF-SEC-01 |
| The server is exposed to a network by accident | Loopback by default. A network address needs `PF_ALLOW_NETWORK=1` and prints a warning | NF-SEC-06 |
| Script injection through a label or an answer | React escapes text. No `dangerouslySetInnerHTML`. CSP: `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, no inline script, no eval. The server sends it as a header. The on-device build on GitHub Pages carries the same policy in a meta tag, without `frame-ancestors`, which a meta tag ignores | NF-SEC-02 |
| Text that looks like code (`<script>`, `'); DROP TABLE`, `{"$gt":""}`, `=HYPERLINK(...)`) in a title, question, help text, option, section title or answer | Check when it comes in, store it unchanged, show it only as text, and never put it into HTML, SQL, a database operator, a link or a spreadsheet formula (D-43). `5 < 7` and `O'Neil` are valid text and stay unchanged. Each place makes the text safe for itself | NF-SEC-11, T-SEC-010, T-SEC-011 |
| A web address such as `javascript:`, `data:` or `file:` is stored and later becomes a link | Only `http` and `https` with a domain are accepted by the same rule in the browser, on the server and in the JSON Schema. The address is shown as text on every screen and is never made a link (F-INP-02, D-45). A unit, a label, an option or a phone or a number with markup is text too | NF-SEC-11, T-URL-001, T-SEC-010 |
| Text in a date, time, slider or ranking that is not a value (`<script>`, `javascript:`, `{"$gt":""}`, `__proto__`, NUL) | Each of the seven other inputs takes one text or a list of texts (`isShape`), refuses anything else with a 4xx before a rule runs, checks the text by a fixed pattern and by code, and stores only a value that passed. A ranking holds only option values of its question. Labels and options with markup are shown as text (D-49) | NF-SEC-11, T-SEC-010, T-SEC-011 |
| A number or a phone that a spreadsheet would run as a formula (`=1+1`, `-5`, `+65...`) | The CSV guard puts a single quote before such a cell (D-30, D-47) | T-CSV-007 |
| A phone number or an address (personal data) is read by someone who should not, or leaves the device or server | Phone and address answers are stored only as answers, with the same rights as every answer. They are never written to logs (NF-SEC-05), never sent to another service (no address search, no number lookup, no check that a number is in use), and the overview of the responses shows only how many were given. The CSV and the responses screen show them as text. Example content in tests and scenarios is invented | NF-SEC-05, T-ADR-003, T-OVW-001 |
| An address of the wrong shape (a string, a list, a number or an object with an unknown name such as `$where` or `__proto__`, or a very long text in one part) causes a server error or fills the store | The address handler accepts only a plain object with the five fixed names, each part a text with its own fixed most length, and refuses everything else with a 4xx before a store call. An object sent for another input is refused by that input's own shape check. The same code runs in the browser, on the server and in the JSON Schema (`additionalProperties: false`, `maxLength` per part) | NF-SEC-03, NF-SEC-11, T-SEC-011, T-ADR-001 |
| Text of a phone or an address part that is code (`<script>`, `javascript:`, `{"$gt":""}`) or starts a formula in a spreadsheet (`+6561234567`, `=1+1`) | A phone is refused unless it matches `^\+[0-9]{7,15}$` after its separators are removed. An address part is text, stored unchanged and shown only as text. Each CSV cell, also each address column, gets the guard (D-30, D-47) | T-SEC-010, T-CSV-007 |
| `libphonenumber-js` brings a known weakness or a wrong length rule | The version is exact and has no dependencies. `npm audit --audit-level=high` and the licence check run in CI. A wrong or old length rule can only wrongly refuse or accept a length, never change what is stored (D-51) | NF-SUP-02, T-PHC-001 |
| Injection into the database | Only parameterised statements in PostgreSQL. Documents are stored as JSON values. Mongo filters are built from ids checked as strings, never from request objects | NF-SEC-03 |
| A value of the wrong shape (an object instead of text) causes a server error | Shape check against the version's schema before any store call (D-16). An object such as `{"$gt":""}`, a list, a number or a key such as `$where` or `__proto__` is refused with a 4xx and nothing is stored | NF-SEC-03, NF-SEC-11, T-SEC-011 |
| NUL or lone surrogate characters, which PostgreSQL refuses in JSON | Refused with E_BAD_REQUEST before the database | NF-SEC-03 |
| Huge bodies, many questions, many options | Body limit 256 KiB, 100 questions, 50 options per question, label 200 characters, answer text 5000 characters. E_BODY_TOO_LARGE or E_LIMIT | NF-SEC-04 |
| A client floods the answer endpoint | Per-client rate limit in memory. E_RATE_LIMITED | NF-SEC-04 |
| A hidden question is answered by a crafted request | The schema of the version ties answers to conditions. E_HIDDEN_ANSWER | F-CND-03 |
| Answers in logs | Requests are logged by method, route pattern, status and time only. Bodies and query values are never logged | NF-SEC-05 |
| Error details leak | One problem shape. E_INTERNAL says nothing more. Stack traces stay off the wire | NF-SEC-05 |
| Clickjacking, sniffing | `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` | NF-SEC-02 |
| A JSON file brings script or markup in a label, help text or title | The file is data. Its texts are shown through React as text, never as HTML, a link or a style. No `innerHTML`. The CSP stays as it is. The preview is the form page in read-only mode | NF-SEC-07, T-IMP-004 |
| A JSON file is huge or deeply nested to exhaust memory | The size is checked in bytes before `JSON.parse` (256 KiB, the body limit). Then the limits of 100 questions, 50 sections and 50 options apply | NF-SEC-07, T-IMP-002, T-TEC-13 |
| A JSON file has the key `__proto__` or an item id such as `__proto__` that changes an object instead of adding a key | The key is refused anywhere in the file with its place. Every item id must match the id pattern, which refuses a leading double underscore, so no code writes a computed key that can reach a prototype. Found in the review of Part 1 (`.kiro/specs/part-2-full-editor/previous-review.md`) | NF-SEC-07, NF-SEC-10, T-FMT-001, T-IMP-004 |
| The error message of a JSON parser or a refusal repeats text of the file | Every reason is a fixed sentence. The message of the parser is never shown, and no reason holds file text | NF-SEC-07, T-IMP-002 |
| A file of a newer format is cut to the fields this version knows, and the rest is lost | A newer format is refused with E_FORMAT_TOO_NEW and nothing is stored (D-03) | F-IMP-03 |
| A CSV cell starts a formula in a spreadsheet (`=HYPERLINK(...)`, `+`, `-`, `@`, tab, carriage return) | A single quote is put in front of such a cell. RFC 4180 quoting for commas, quotes and line breaks. Header names are data names and cannot start with those characters | NF-SEC-08, T-CSV-003 |
| History grows without a bound and fills the database or the browser | All publish entries and 50 other entries per form, each at most one form (256 KiB, the body limit). A coalescing window of 10 minutes keeps a typing session to one entry. Deleting a form deletes its history | NF-SEC-09, T-HIS-003, T-TEC-14 |
| The history screen shows a state that was private to an earlier answer or holds a secret | Forms hold no answers and no secret. A snapshot is a form. The history holds no person, because there is no login | F-HIS-03 |
| A restore brings back a data name or option value that was published for another question, so old answers change meaning | The restore gives frozen names and values back and takes a free name when one is frozen for another question. Versions and answers are never written by a restore | F-RST-02, T-RST-002, T-TEC-15 |
| More answers than the limit arrive at once, or after the closing date | The gate runs before the write and the count again after it. An answer over the limit is deleted and refused. The rate limit of the answer route stays | F-CLS-02, T-CLS-003 |
| The QR code shows a link other than the one that is copied, or makes markup from text | The matrix is made from the same link text that Copy link copies. The code is drawn as SVG elements by React, with no `innerHTML`, image or style attribute | F-QRC-01, T-QRC-001 |
| A new package brings a known weakness | `uqr` is exact, MIT, has no dependencies, and `npm audit --audit-level=high` runs in CI (D-27) | NF-SUP-02 |
| An email address with a typing mistake is accepted and a mail is lost | The rule of the HTML standard, with no dot at either end or doubled before the @ and a domain ending of 2 or more letters, checked on the page, the server and the device (F-FIL-02 R6). The address is text, so it is never made into a link | T-INP-010 |
| Code of others runs in the scan page (OpenCV.js, tesseract.js, PDF.js) | SHA-256 of the OpenCV release zip and of `opencv.js`, checked in `scripts/fetch-opencv.mjs`, and that of `opencv.js` again in `packages/web/src/scan/plugin.ts` at build. Exact versions and the lock file. Every file is served by us under `scan/`, with nothing from another server. OpenCV needs eval, so it runs in a closed frame (iframe `sandbox="allow-scripts"`, own policy `default-src 'none'`), with no network, no storage and no way to the page | T-SCN-001, T-SCN-003, T-SCN-006 |
| A hostile picture or PDF on the scan page | At most 20 MB for each file, 50 megapixels, 10 pages, and a longest side of 2,200 pixels. A PDF is known by its first five bytes. Nothing is sent, and the pictures are only in memory. Only the name of the running step is kept, in `sessionStorage` (key `pf-scan`), and removed at the end. Words from the paper are shown as text only, and the form passes the same checks as a form from a file | T-SCN-001, T-SCN-004, T-SCN-005, T-SCN-013 |
| The frame of OpenCV sends a message that tricks the page | Only the kinds `ready`, `page` and `failed` are taken, from the frame window only. Pictures must be pictures of at most 2,400 pixels, shapes at most 5,000 of five known kinds with numbers inside that size, and nothing else of the message is kept. A failure gives a fixed sentence (`readMessage` in `packages/web/src/scan/prepare.ts`) | T-SCN-002 |
| WebAssembly or eval is allowed on a page where it is not needed | `'wasm-unsafe-eval'` is in the policy of `scan.html` only, and with the server also in that of its worker. `index.html` keeps the strict policy. No page of the app has `unsafe-eval`. Only the frame has it, it starts from `default-src 'none'`, and only our own page may show it (`scanCsp` in `packages/web/src/csp.ts`, `policyFor` in `packages/server/src/guards.ts`) | T-SCN-006 |
| A form lets the browser fill in something secret, such as a card number | The purpose of a short text is one of ten fixed words about the person. Words for cards and passwords are refused (F-SUG-02) | T-SUG-003 |
| A mark in an information text (`{{id}}`) or the closing words carries markup or script (`<img onerror>`, `</p><script>`) through an answer | The mark is replaced by the answer as a string in core (`fillMarks`) and drawn as React text, never as HTML. An answer is not read for marks again. The closing words and the words of an information text are text with line breaks kept by CSS. The review lists answers as text the same way (D-96, D-97, D-99) | T-INF-001 |
| A response holds a key for an information text, or skips "I agree" of a declaration Page, and the page was changed to allow it | The server checks every response against the published version: an information text has no data name, so its key is refused as unknown, and a required "I agree" must be present. The wording and the closing text are frozen with the version, so a change of the draft after publishing changes nothing that is shown or checked (D-84, D-98) | T-DCL-001, T-INF-001 |
| Vulnerable or hostile packages | Exact versions, lock file, `npm audit --audit-level=high` in CI, no `@fastify/static`, no Ajv at runtime | NF-SUP-01 |
| Tampered build pipeline | Workflow permissions `contents: read`. Pages rights only on the deploy job. Actions pinned by commit | NF-SUP-01 |
| Secrets in the repository | None are needed. Database test credentials exist only for throwaway service containers in the workflow. The job `secret-scan` in `.github/workflows/ci.yml` runs gitleaks over the whole history, with the action pinned by commit. `.gitleaksignore` names one finding, an invented text in a test (D-43) | NF-SUP-01, NF-SUP-03 |
| A package with a licence that does not allow this use | `node scripts/check-licences.mjs` runs in CI over every package of the lock file, also the indirect ones. MPL-2.0 is allowed only for tools that are not shipped (D-43) | NF-SUP-03 |

## Not covered in Part 2

Authentication and authorisation (no login), encryption at rest (the database owner decides), backup (L-OPS-03, open), privacy policy (L-SEC-06, open).

## Reporting

Report a vulnerability privately through the repository's security advisory page ("Report a vulnerability" under the Security tab). Do not open a public issue for it.
