# DECISIONS.md

Order of rules when they disagree: security, correctness, smaller change, lower cost, simplicity. An entry is never rewritten. A new entry replaces an old one and names it.

### D-01: Stack
- Decided: npm workspaces, TypeScript, React with Vite for the web, Node.js with Fastify for the server, PostgreSQL and MongoDB as the first two databases.
- Options: one package instead of workspaces (the core must be shared by server and browser without the server's dependencies); Express (slower, less schema support); SQLite instead of MongoDB (does not cover the NoSQL case).
- Why: correctness and smaller change. The core package is the same code in both modes. Cost: four workspaces to keep in step.

### D-02: REST with OpenAPI, written first
- Decided: a plain REST API described in `openapi.yaml` (3.1) before any server code. A test checks responses against it.
- Options: GraphQL (more tooling than this API needs); RPC (no standard description).
- Why: correctness. Other systems can call it. Cost: the file and the code must be kept equal, which the test enforces.

### D-03: Form format
- Decided: a form is a map of items by id. A container item holds an ordered list of ids. Moving a question moves one id and changes nothing else. The format has a number. Older formats are converted step by step on read. A newer format is refused with E_FORMAT_TOO_NEW and is never cut.
- Options: a nested tree (a move rewrites two parents and breaks ids); an array of questions (no room for sections in Part 2).
- Why: correctness. Conditions and moves stay small. Cost: one lookup per id.

### D-04: Own tables, one document per record
- Decided: three tables or collections, `pf_forms`, `pf_versions`, `pf_answers`. Each row holds one JSON document. No table or column per form. Nothing else in the database is touched. Each question has a data name made from its label. It never changes after the first publish, so other systems can rely on it.
- Options: a table per form (migrations at runtime, injection surface); mapping to existing tables (out of scope).
- Why: security and smaller change. Cost: no SQL queries on single answer fields.

### D-05: Smallest database interface
- Decided: a store needs only: read by id, create if absent, replace if the revision matches, delete, and list newest first with a cursor. One shared contract suite runs on every store: memory, browser storage, PostgreSQL, MongoDB.
- Options: a query builder or ORM (more surface, differs per database).
- Why: correctness and simplicity. Part 7 adds databases by passing the same suite.

### D-06: One rules package, one handler per input type
- Decided: `packages/core` holds the format, validation, conditions and schema generation. Server and browser import it. A new input type is a new handler in a registry.
- Options: rules twice (they drift); rules on the server only (device mode would have none).
- Why: correctness. Cost: the core must run in a browser and in Node, so it uses no Node API.

### D-07: Client-made ids and revisions
- Decided: the client makes the ids of forms and answers, so sending twice stores one. A change carries the revision it is based on. If another save came first, the second is told (E_CONFLICT).
- Options: server-made ids (a retry after a lost connection can double an answer); last write wins (silent loss).
- Why: correctness.

### D-08: Publishing freezes a version
- Decided: publish copies the form into `pf_versions` as version n. An answer keeps the version it began with. Who began with version 1 finishes version 1.
- Options: answers follow the live form (old answers would change meaning).
- Why: correctness.

### D-09: JSON Schema per version
- Decided: each version also yields a JSON Schema (draft 2020-12) of its answers, conditions included. Browser and server check the same rules with `@cfworker/json-schema`.
- Options: Ajv (compiles code with `new Function`, which a strict content security policy forbids); hand-written checks (two sources of truth).
- Why: security. Ajv stays out of runtime code.

### D-10: Numbered database steps
- Decided: database changes are numbered steps, run by a separate command. The server refuses to start when the database is on another step.
- Options: migrate on start (a second instance can race; the server needs schema rights).
- Why: security (least privilege) and correctness.

### D-11: One error shape
- Decided: errors are RFC 9457 `application/problem+json` with a fixed `code` (SPEC.md). No technical detail on screen. No answers in the log.
- Options: free-form messages.
- Why: security and correctness.

### D-12: Node versions
- Decided: CI and `.nvmrc` use Node 26. `engines` allows Node 24 and above, because the development sandbox has Node 24. Code uses only features present in both.
- Options: require 26 (blocks local runs); test a matrix of 24 and 26 (more CI time, the prompt says nothing more).
- Why: smaller change. Cost: a feature that only exists in 26 would pass nowhere locally. CI would catch the reverse.

### D-13: Built files are served from memory
- Decided: the server reads the few built web files at start and serves them from memory, with security headers. `@fastify/static` is not used.
- Options: `@fastify/static` (brings a package with known weaknesses).
- Why: security.

### D-14: No login, so loopback only
- Decided: the server listens on 127.0.0.1 by default and refuses a Host or Origin that is not its own (E_HOST_FORBIDDEN). Listening on a network address needs its own setting (`PF_ALLOW_NETWORK=1`) and prints a clear warning at start.
- Options: a shared password (out of scope, passwords are not an input of the project); open by default (anyone on the network could delete forms).
- Why: security.

### D-15: Order of ids
- Decided: PostgreSQL columns that hold ids use `collate "C"`. MongoDB orders by bytes already.
- Options: database default collation (order differs between the two and breaks the cursor).
- Why: correctness.

### D-16: Check the shape before the database
- Decided: every request body is checked for shape and for NUL and broken characters before a store is called. An answer that is an object instead of text gets E_VALIDATION, never a server error.
- Options: let the database refuse (PostgreSQL refuses NUL in JSON and the client sees a 500).
- Why: security and correctness.

### D-17: Redraw only the changed field
- Decided: each field of the fill page is its own component with its own state subscription. A key press redraws that field only.
- Options: one state for the page (every key press redraws every field in a long form).
- Why: correctness for long forms (NF-PERF-01).

### D-18: Browser storage
- Decided: device mode uses IndexedDB directly, with a small wrapper. No package.
- Options: `idb` or Dexie (a dependency for about 80 lines of code).
- Why: smaller change.

### D-19: Ajv only in tests
- Decided: Ajv validates generated schemas in tests as a second opinion. It is a dev dependency of `packages/core` only.
- Options: none at all (one implementation checks itself).
- Why: correctness.

### D-20: Packages

Every package has an exact version (`.npmrc` sets `save-exact=true`). Licences were read with `npm view <name>@<version> license` on 2027-01-01. Transitive licences are audited in L-SEC-03.

| Package | Version | Licence | Reason | Used in |
|---|---|---|---|---|
| typescript | 6.0.3 | Apache-2.0 | Strict types. typescript-eslint does not accept version 7 yet. | all |
| vitest | 5.1.2 | MIT | One test runner for all workspaces. | tests |
| eslint | 10.17.0 | MIT | Lint. | root |
| @eslint/js | 10.0.1 | MIT | Base rules of ESLint. | root |
| typescript-eslint | 8.79.0 | MIT | Type-aware lint rules. Accepts TypeScript below 6.1. | root |
| @types/node | 26.6.12 | MIT | Node types for server and tests. | server, tests |
| fastify | 5.12.10 | MIT | HTTP server with schema support. | server |
| pg | 8.23.1 | MIT | PostgreSQL client. The e2e tests use it only to empty the test database before the restart tests. | server, e2e |
| @types/pg | 8.23.1 | MIT | Types for pg. | server, e2e |
| mongodb | 8.0.0 | Apache-2.0 | MongoDB client, ships its own types. | server |
| @cfworker/json-schema | 4.6.0 | MIT | JSON Schema 2020-12 without code generation (D-09). The server tests use it to check responses against `openapi.yaml`. | core, server tests |
| ajv | 8.21.0 | MIT | Second opinion on schemas, tests only (D-19). | core tests |
| @vitest/coverage-v8 | 5.1.2 | MIT | Coverage numbers and limits (90 percent) for core. Same version as vitest, which it requires. | core tests |
| yaml | 2.9.1 | ISC | Reads `openapi.yaml` in the server tests, so responses are checked against the contract (T-API-001). Dev dependency, not shipped. | server tests |
| react | 19.3.1 | MIT | UI. | web |
| react-dom | 19.3.1 | MIT | UI in the browser. | web |
| @types/react | 19.3.4 | MIT | Types. | web |
| @types/react-dom | 19.3.0 | MIT | Types. | web |
| vite | 8.4.6 | MIT | Dev server and build of the web app. | web |
| @vitejs/plugin-react | 6.4.0 | MIT | JSX transform for Vite. | web |
| jsdom | 31.3.0 | MIT | A browser DOM for the component tests of the web app (Vitest environment). Dev dependency, not shipped. happy-dom was the other choice. jsdom follows the standards more closely, which matters for labels and focus. | web tests |
| fake-indexeddb | 6.2.9 | Apache-2.0 | An IndexedDB in memory, so the browser store runs the shared store contract in Node (D-18). Dev dependency, not shipped. | web tests |
| @playwright/test | 1.66.1 | Apache-2.0 | End-to-end tests in Chromium and WebKit. | e2e |
| @axe-core/playwright | 4.14.1 | MPL-2.0 | Accessibility checks in the e2e tests. The licence applies to changes of its own files only. It is a dev dependency and is not shipped. | e2e |
| uqr | 0.1.3 | MIT | QR code of the fill link (D-27). No dependencies, ships types. Only `encode` is used, and the web app draws the matrix as SVG elements. Read with `npm view uqr@0.1.3 license` on 2027-01-01 and again when it was installed. | web |
| tesseract.js | 7.0.0 | Apache-2.0 | Reads the words of a scan (F-SCN-08, D-55). It runs in a worker. Its program tesseract.js-core 7.0.0 (Apache-2.0) comes with it. Licences were read from the package.json of each installed package on 2027-01-02. | web |
| @tesseract.js-data/eng | 1.0.0 | MIT | English language data for tesseract.js, served from our own site so that nothing comes from another server. | web |
| pdfjs-dist | 6.5.438 | Apache-2.0 | Opens the pages of a PDF for the scan. Its standard fonts are not served, because a part of them has GPL-2.0. The fonts of the device are used instead. | web |
| OpenCV.js | 5.1.0 | Apache-2.0 | Straightens a scan and finds circles, squares, cells and lines. Not an npm package: `scripts/fetch-opencv.mjs` fetches it from the official release and checks it by SHA-256. It is not committed (D-72). | web |

What lost: Ajv at runtime (D-09), `@fastify/static` (D-13), `idb` (D-18), Express, an ORM, a state library, a router library (a small hash router is enough for Part 1), a CSS framework. Packages that a later batch adds are added to this table in that batch.

### D-21: Frozen names and option values
- Decided: the form holds `frozenNames` (question id to its data name and its option values). Publishing writes it. The store owns it like `publishedVersion`, and a client cannot change it. It is not part of the copy of the form inside a version. A name that was ever published belongs to that question id for good, so a new question with the same label gets the next free name (`mail_2`), and a deleted question that returns with another name is refused. Until its first publish, a question's data name follows its label, also when the question was added after the form was published. Each option has a `value` made from its label like a data name (it may start with a digit), unique in its question, frozen at publish and never reused in that question. Answers and answer schemas use values. Conditions keep option ids. The format version stays 1 (Part 1 is not released yet). A condition of "is none of" is hidden until the earlier question has an answer. There is no migration of stored data from before D-21: forms and answers made before it must be recreated, and a published form without `frozenNames` is not protected. The editor drops its Undo steps when Publish succeeds, so Undo cannot bring back a name from before the publish.
- Options: compare with every stored version on each save (slow, grows with versions, answers could still change meaning); answers keyed by option id (a label change of a never published option cannot matter, but the answers are hard to read outside the program); answers keyed by label (a label change breaks old answers); "none of" shown without an answer (a form shows a follow-up question for a question nobody answered).
- Why: correctness (answers keep their meaning, a name is never reused), then smaller change (one small record instead of a scan of all versions).

### D-22: Format version 2 is additive
- Decided: the format number becomes 2. The step from 1 to 2 only changes the number, because everything new is optional: `title` on a container (a section), `closesAt` and `maxAnswers` on the form, `minChoices` and `maxChoices` on a multiple choice question. A section is a child of the top container and holds questions only, at most 50 of them. Every item id matches the id pattern and never starts with two underscores. The open or closed state of a section is not in the form. A form of format 1 is valid as it is, and a version frozen under format 1 is read through the steps and never rewritten.
- Options: sections as a field of each question (a move of a section would touch every question, and an empty section could not exist); nested sections (a deeper tree, a harder move, and D-03 chose the flat map to avoid it); storing the open state (every tap would be a save and a history entry).
- Why: correctness and smaller change. Old forms and versions need no migration of stored data. Cost: the validator must check that sections do not nest, because the format alone allows a container in a container.

### D-23: One move command and one list of places
- Decided: `moveItem(form, id, { containerId, index })` in core is the only way to change the place of a question or a section. Drag and drop, pick up and place, and the up and down buttons call it. `possiblePlaces(form, id)` returns every place that `moveItem` accepts and that changes the form, and the screen lights exactly those. `moveQuestion` stays as a call of `moveItem` in the same container. A move is never refused because of a condition, and the editor names what now points forward.
- Options: one command per gesture (three code paths to keep equal); a library for drag and drop (a dependency, and touch support in WebKit is the risk it does not remove); refusing a move that breaks a condition (the designer could not reorder a form in two steps).
- Why: correctness. A place that is lit is a place that works, and a test proves it for generated forms.

### D-24: Type change is a table
- Decided: the allowed changes are rows of a table in core (from, to, what is lost). `changeType` refuses a pair outside the table and refuses a change with a loss unless the caller confirmed it. A loss is a setting or a rule that no longer protects future answers (limits on the number of choices, the 5000 character limit, the email check). The id, data name, options and condition stay. Part 3 adds rows.
- Options: any type to any type (an answer would change shape without warning); a rule per type in the UI (the table would exist twice).
- Why: correctness. Published versions and answers keep their meaning because a version holds its own copy.

### D-25: History model and retention
- Decided: an entry holds the time it started, the time of its last change, its kind, words that say what changed, and a snapshot of the form (without published version and frozen names). Saves less than 10 minutes after the last change of an open edit entry replace that entry. A publish entry and a restore entry are closed at once. All publish entries and the newest 50 other entries are kept, and older ones are deleted when a new entry is written. Compare is computed from two snapshots by one core function and has no route. The form is saved first, and a failed history write never fails the save.
- Options: a list of small patches (restore needs a replay, one lost patch breaks every later state); a snapshot on every save (hundreds of entries for one typing session); keeping everything (growth without a bound, see SECURITY.md); a background job for retention (a second moving part, and it must run in device mode too).
- Why: correctness and security (bounded growth). Cost: each entry holds a whole form, at most 256 KiB, so 50 other entries are at most about 12 MB per form in the worst case and a few hundred KB for a normal form.

### D-26: History storage
- Decided: a fourth collection `history`, stored in `pf_history` by numbered step 2 for both databases and in a fourth object store in the browser (database version 2, existing stores untouched). The store interface keeps its five methods. The server expects step 2, as D-10 says. One function in core, `recordHistory`, runs the steps for the server and for the device, so the two cannot drift.
- Options: history inside the form document (every save would rewrite it and the form would grow without a bound); a separate interface for history (a second contract suite).
- Why: correctness and smaller change. Forms made with Part 1 open with an empty history.

### D-27: QR code
- Decided: `uqr` 0.1.3, licence MIT, read with `npm view uqr@0.1.3 license` on 2027-01-01. It has no dependencies, ships types, and returns the matrix of modules for a text. About 79 KB unpacked, one function used. The web app draws the matrix as one SVG path with React elements. No `innerHTML`, no image file, no inline style, so the CSP of D-13 and the meta tag of the device build stay as they are. The package joined the table of D-20 in K-2.3.7.
- Options: `qrcode-generator` 2.0.4 (MIT, 555 KB unpacked, older API); `qrcode` 1.5.4 (MIT, many dependencies, draws to a canvas); an own encoder (about 300 lines to write and prove, kept as the fallback if `uqr` does not fit).
- Why: smaller change and security (no markup is made from text). Cost: a 0.x package, so the version is pinned and the test compares its matrix with a fixed one.

### D-28: The form page is one component with a fixed boundary
- Decided: `packages/web/src/formpage/` holds one component, `FormPage`, with the form JSON, optional first values, a read-only flag and a function that receives the answers. It imports only React, React DOM and the core package. A test reads every file of the folder and fails on any other import. The fill page wraps it (backend calls, answer id, saved draft). The preview, the history view and the import preview use it read-only.
- Options: a preview that renders the editor's own rows (two renderings of one form drift); the fill page as it is, with a backend prop (the history view would need a fake backend).
- Why: correctness and simplicity. A form from a file, from the history and from the server is shown the same way.

### D-29: Import, export and the random form generator
- Decided: `exportForm` writes the form without server fields in a fixed order, so equal forms give equal text. `parseImport` refuses by size first, then parses, then refuses the key `__proto__` anywhere, then converts the format, then runs the rules of a save. Its reasons are fixed sentences and hold no text of the file. The parser's own error message is never shown. A seeded generator of valid forms (a 32-bit PRNG of about 30 lines) drives a round trip test of 200 forms and a check of generated answers against the answer checker. No property-testing package.
- Options: `fast-check` (a dependency for one generator that must know this format anyway); showing the parser's message (it can quote the text of the file).
- Why: security and smaller change.

### D-30: CSV guard
- Decided: `answersToCsv` in core follows RFC 4180 (comma, CRLF, quotes doubled) and puts a single quote in front of any cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return. A UTF-8 byte order mark starts the file so that spreadsheets read non-ASCII text. Columns are `_id`, `_submitted_at`, `_version`, then the data names of the newest version, then names only older versions had. A data name cannot start with an underscore, so the first three never collide. The file is built in the browser from the pages of the normal answers route, so there is no new endpoint and device mode works the same.
- Options: a server route that streams the file (a second implementation for device mode, and the guard would exist twice); a package for CSV (more code than the rule needs).
- Why: security. The guard is the documented control for spreadsheet formula injection.

### D-31: What is behind an open question is inert
- Decided: on a phone, while a question covers the list, the list, the toolbar and the Delete form button carry the `inert` attribute. Focus returns to the opened row when the question closes. Pick-up mode and dialogs use the same wrapper.
- Options: `aria-hidden` (does not stop Tab); hiding with `display: none` (loses the scroll position of the list); a focus trap script (more code, and it can fail open).
- Why: correctness and accessibility. Cost: `inert` needs a current browser. Chromium and WebKit in the e2e job have it.

### D-32: Closing date and response limit belong to the live form
- Decided: `closesAt` and `maxAnswers` are read from the live form at the time of each answer, like `status`, and are not part of the copy inside a version. A change needs no new publish. One core function, `answerGate`, decides from the form, the time and the count, for the server and the device. The count is read again after the write. An answer that took a place over the limit is deleted and refused with E_LIMIT, the same way a form deleted in between is handled. The limit is at most 10,000, so a count reads at most 10 pages. A stored answer sent again is returned before the gate.
- Options: freezing both into the version (a designer who sees too many answers would have to publish again and start a new version); a counter in the form document (two writers on the form revision for every answer); a unique index on a place number (different in each store, so it would break the contract).
- Why: correctness. Cost: a tiny window where two answers arrive together, closed by the second count.

### D-33: Copy and import reach the history through one query on the create route
- Decided: `POST /api/forms` takes an optional `kind`. `?kind=copy&from=<form id>` writes the first history entry "Copied from <title of that form>", or neutral words when that form is gone. `?kind=import` writes "Opened from a file". Any other query, a repeated value, or `from` without `copy` is E_BAD_REQUEST and nothing is stored. The device backend takes the same argument (`createForm(form, origin)`). The form body is unchanged.
- Options: a field in the form (it would be stored and exported); two new routes (more surface for one word in an entry); the client writing the entry itself (the server is the only writer of history, D-26).
- Why: correctness and smaller change. `openapi.yaml`, the server, both backends and the contract test changed together. This fills the gap that D-25 left open: the kinds `copy` and `import` had no way to arrive.

### D-34: The last place of the response limit is decided by counting older responses
- Decided: after an answer is stored, `answerPlace` counts the answers that came before it. When there are already `maxAnswers` of them, the answer deletes itself and the reply is E_LIMIT. Two answers that arrive together for the last place end with one stored and one refused, also when both count at the same moment. This replaces the wording "the count is read again after the write, and the answer above the limit is deleted" in D-32. The rest of D-32 stands.
- Options: counting all answers after the write (two writers can both see the total over the limit and both delete themselves); a unique place number in the store (different in each store, so the contract would break).
- Why: correctness. A test sends 3 answers for the last place at once, 5 rounds, on the server and on the device.

### D-35: The editor has its own controls for sections
- Decided: the list has Add section and, for each section, Edit (rename, Delete section which keeps the questions, Delete section and its questions after a count is shown), and Up, Down and Move like a question. Open and closed sections and the section being edited are state of the screen and are not in the form, so they change no revision and no history entry.
- Options: only open and close, and sections made by import (a designer could not make a section in the editor); a separate screen for sections (one more place to keep in step with the list).
- Why: correctness of the journey. Part 2 promises sections, and nothing else in the list could make one.

### D-36: A form without history keeps its stored state first
- Decided: when a write (save, publish or restore) reaches a form that has no history entry, `recordHistory` first writes the stored form, as it was before the write, as a closed edit entry with the words "State before the history began", dated by the form's last save. The entry of the write is made against it. The server and the device pass the form they read before the write.
- Options: diffing against the form read before the write without keeping it (the words are right, but the Part 1 state is lost); a migration that writes one entry for every stored form (touches every form at upgrade and runs differently on two stores); a new entry kind (changes the contract for one label).
- Why: correctness. The history is the way back (F-RST-01), and the first edit of a form made before Part 2 would have been a one-way step. Cost: one extra entry on the first write of such a form. If the write of the change fails after the baseline, the next write finds the baseline and goes on.

### D-37: Text limits are `minLength` and `maxLength`, optional, capped by the type
- Decided: short text and message box may have `minLength` and `maxLength` (whole numbers from 1). Without `maxLength` the most is the cap of the type, 500 and 5000, and no setting may go above the cap. The fields are optional, so the format number stays 2 and a form made with Part 1 opens as before. Multiple choice keeps `minChoices` and `maxChoices` (D-22). The editor shows the cap as the most. Email has no limits: its 254 characters come from the address rule.
- Options: `min` and `max` for every type (ambiguous when Part 3 has numbers and dates); a new format step 3 (touches every stored form for nothing); no cap in the form and the cap only in the checker (the editor could not say what is allowed).
- Why: correctness and least change. Names follow JSON Schema, and choices already use `minChoices`. Cost: two more optional fields on the question.

### D-38: Characters are counted by Unicode code points, by one function of core
- Decided: `codePoints` and `lengthProblem` in core count the trimmed text by code points, so an emoji is one character. The browser counter, the fill page mistake, the server and the device all call them. JSON Schema counts UTF-16 units, so the text handlers check min and max themselves and leave the schema with the cap only. Typed and pasted text is never cut: the input has no `maxLength` attribute.
- Options: UTF-16 length (an emoji counts as 2 and a limit of 1 refuses it); grapheme clusters (`Intl.Segmenter`: differs between browsers and Node versions, so browser and server could disagree); the `maxlength` attribute (cuts pasted text).
- Why: correctness, and one count in both places. Cost: a combined emoji such as a family counts as several characters. It is the same everywhere.

### D-39: The picture and the help line of an input are columns of the table of inputs
- Decided: `KINDS` holds the name, the help line and the icon of each input, and a test fails when an input type of core has no row, icon or help line. The icons are inline SVG written in the project.
- Options: an icon package (a new dependency for five small drawings, and licence and audit cost); icons in a separate map (can be forgotten when an input is added); a picture file per input (more requests, and the CSP and the Pages build need care).
- Why: a later Part cannot add an input without them. Cost: five small components.

### D-40: The two choice inputs are called Single choice and Multiple choice
- Decided: the words "Choose one" and "Choose several" are replaced everywhere they name an input: documents, scenarios, screens, tests. The type names `radio` and `checkboxes` in the JSON stay. The mistake "Choose one of the options." becomes "Pick one of the options.", so that no text uses the old name. "Choose at least 2." and "Choose at most 3." stay: they tell a person what to do and do not name an input.
- Options: keep the old names (they read like instructions, not like names); rename the types in JSON (breaks every stored form).
- Why: clarity for the designer. Cost: a one-time edit of all texts and e2e locators.

### D-41: A type change drops the limits the new type lacks, after the notice
- Decided: the losses of a type change include limits: `minChoices` and `maxChoices` on the way to single choice (as before), and a `minLength` or `maxLength` above 500 on the way to short text. A limit that both types have and that fits stays. The change is confirmed first, and Undo restores the whole earlier form, so the limits come back.
- Options: keep a limit that the new type cannot use (it would show nowhere and be refused later); clamp it silently to 500 (the designer would not know the number changed).
- Why: correctness and no silent loss. Cost: one more loss kind.

### D-42: The designer reads "responses", the person who fills in reads "answers"
- Decided: every text that the designer reads says "response" for what one person sent: the button Responses (shown once the form was published), the page Responses, the count in the forms list ("3 responses"), the Response limit, the questions before deleting a response or a form, the messages of the editor and the history, and the CSV file name (`<title>-responses.csv`). "Answer" stays for one reply to one question, and in every text that a person filling in a form reads ("This form takes no more answers.", "Please check 3 answers before sending.", "Your answer was not sent."). The API paths and fields (`/answers`, `answerCount`, `maxAnswers`), the collection `answers`, the route `#/forms/<id>/answers` and the names in code keep "answer".
- Options: "answers" everywhere (a form with 30 questions has 30 answers in one submission, so "30 answers" and "1 answer" in the list disagree); "responses" everywhere, also for the person who fills in (a reply to one question is an answer, and "Your answer was not sent" is what people say); rename the API and the stores (breaks stored data and every client for a word).
- Why: clarity for each reader, at no cost to stored data. Cost: two words in the documents, and a test or a text must use the word of its reader.

### D-43: Check text when it comes in, store it unchanged, show it only as text. Licence check and secret scan in CI
- Decided: text is checked when it comes in (shape, size, NUL and lone surrogates, and for an email the address rule), stored unchanged, and shown only as text. It never goes into HTML, SQL, a database operator, a link or a spreadsheet formula. Signs such as `5 < 7`, `&` and `O'Neil` are valid text and stay as they are: nothing is escaped or cut on the way in, so the stored text is what the person wrote. Each place that uses the text makes it safe for that place: React shows it as text, PostgreSQL gets parameters, MongoDB filters are built from ids checked as strings, and the CSV prefixes a cell that could start a formula (F-CSV-01 R6). T-SEC-010 (browser, both modes) and T-SEC-011 (API) prove it. The email rule is the rule of the HTML standard, stricter in two points (no dot at either end or doubled before the @, and a domain ending of two letters or more), and a form published before keeps the rule it has. Publish refuses a question without a text and a choice with fewer than 2 options with a text, on the server and on the device, by the same function of core. `scripts/check-licences.mjs` fails CI when a package of `package-lock.json`, also an indirect one, has a licence outside MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause, BlueOak-1.0.0 and 0BSD. MPL-2.0 is allowed only for a tool that is not shipped (`dev` in the lock file), which holds for axe and Lightning CSS. CI has a job `secret-scan` that runs gitleaks over the whole history, with the action pinned to commit `e0c47f4f8be36e29cdc102c57e68cb5cbf0e8d1e`, which is the tag v3.0.0 and the same pin that JEWKoh/parking-log uses. `.gitleaksignore` names one finding, an invented text in `packages/server/src/security.test.ts` that shows a secret never reaches the log. Known limits. (1) Publish treats a label that is exactly `Option` and a number (`isUnnamedOption`, the Part 1 placeholder design) as unfilled, so a deliberately named "Option 2" is refused and shows blank in the editor. The rule stays as it is; the editor says so under the Options heading. Adding any character ("Option 2a", "Option two") passes. (2) `unfinished()` is not part of the live `findProblems` list: the Publish button stays available and the refusal names the questions and marks their fields (one rule for the server, the device and the editor, and the list stays a list of faults the designer can always act on). A choice with fewer than 2 options and no empty field sends focus to Add option. (3) `.gitleaksignore` names a commit, a file and a line, so a rewrite of history brings the finding back and the entry must be renewed. `gitleaks-action` needs no licence key while the repository belongs to a personal account (JEWKoh); a move to an organisation needs the `GITLEAKS_LICENSE` secret.
- Options: escape text on the way in (stores something else than was typed, and is wrong for every place but one); refuse texts that contain `<` or quotes (refuses `5 < 7` and O'Neil); allow-list of licences with no tool exception (fails on axe for a reason that does not reach a user); no secret scan (L-SEC-01 stays open); scan only the last commit (misses a secret in an older one).
- Why: correctness and security. One rule for every place is simple to check and loses nothing a person typed. Cost: each new place that uses text must make it safe for itself, and a test per place keeps that honest.

### D-44: An option named only "Option" and a number counts as empty, and the field shows what was typed
- Decided: `isUnnamedOption` in core (`/^Option \d+$/`, `packages/core/src/format/types.ts`) marks an option as unfilled, and `unfinished()` in `packages/core/src/publish.ts` counts such an option as empty, so Publish refuses it on the server and on the device. The editor shows an unfilled option as a placeholder, except while somebody types that very text: the field then shows it, and every letter stays (T-QST-014). The same holds for the question text "Untitled question". Typing only "Option 2" and leaving it still counts as empty for Publish. After a reload the field shows the placeholder again, because the editor remembers what was typed only while the question is open.
- Options: (1) keep the rule, show what was typed (chosen); (2) drop the rule, so that "Option 1" is a valid name and an untouched option passes Publish (a form could be published with "Option 1" and "Option 2" that nobody wrote); (3) store a flag per option that says "untouched" (changes the stored format and every stored form for one case).
- Why: the saved form holds only the option's text, so a typed "Option 1" and an untouched one look the same, and Publish must refuse the untouched one. Cost: nobody can name an option exactly "Option 1". "Option 1a" or "Option one" pass. The editor says so under the Options heading.

### D-45: Format 3 adds the simple inputs, with their settings as optional fields, and yes/no and a rating hold no options
- Decided: the format number becomes 3. The step from 2 to 3 only sets `formatVersion: 3`, because every addition is optional, so a form of format 2 stays valid as it is. A reader of format 2 refuses a form of format 3 with E_FORMAT_TOO_NEW. New types: `phone`, `url`, `number`, `yesNo`, `dropdown`, `rating`, `agree`. New optional fields of a question, each allowed on its own type only: `unit` (text of 1 to 20 characters) on `number`; `min` and `max` (decimal texts, the smallest not above the largest) on `number`; `decimals` (a whole number from 0 to 10) on `number`; `stars` (a whole number from 3 to 10, 5 when missing) on `rating`. A decimal is kept as text, so nothing is rounded as a binary number, and `packages/core/src/inputs/decimal.ts` compares them exactly. Stored answers: a phone as an optional `+` and 7 to 15 digits without the typed spaces, hyphens, dots and brackets; a web address as typed and trimmed; a number as decimal text with a dot; `yes` or `no`; the value of a dropdown option; a rating as a whole number text from `1` to the number of stars; `true` for a ticked "I agree" and no answer when it is not ticked. Answers stay `string | string[]`, so the stores and the contract do not change. Yes/no and a rating hold no options in the question. `optionsOf` in core gives their fixed answers (`yes` and `no`, or `1` to the number of stars, where the id is the value), so conditions, the type change and the overview use one way to read options. The JSON Schema of a handler says the shape (`pattern` for a phone, a web address and a number including its places, `enum` for the rest). A rule that a JSON Schema cannot say, the range of a number, is a `check` of the handler that runs in `validateAnswer`, the same code in the browser and on the server, and the schema only carries it as `x-min` and `x-max`. The message for a broken keyword comes from the handler (`message`), so a phone, an address and a rating never name an email. The editor suggests a control by the number of options: 2 yes/no, up to 7 single choice, more a dropdown. It only suggests, and a tap opens the change of type with the losses said first. A change from single choice or a dropdown to yes/no needs exactly two options, and the texts are replaced by Yes and No, with the conditions that point to the question following (first option to yes, second to no).
- Changed by D-51: the stored phone value and its check. A phone is stored with a required `+` and is checked for the length of its country. The rest of this decision stands.
- Options: a new format number per input (every step would be empty); stored options for yes/no and rating (a type change and a renamed option could then break the value `yes`); JSON numbers for `number` (binary rounding, and 1e5 would be valid); range rules as a regular expression (not possible for decimals); no suggestion (a designer with two options would never learn about yes/no).
- Why: correctness and one rule for the browser, the server and the JSON Schema. Cost: a rule of range lives in code and is only annotated in the schema, so a client that uses the schema alone does not check the range of a number. `x-min` and `x-max` are named in `openapi.yaml`.

### D-46: A number is read by the language of the browser, and a doubtful text is asked about
- Decided: what a person types into a number box is turned into the stored text (a dot, no group marks) on the fill page by `readNumber` in core (`packages/core/src/inputs/numberText.ts`), by the decimal separator of the language of the browser (`Intl.NumberFormat`, the dot when the language is unknown). `12,5` in German and `12.5` in English both give `12.5`. With both marks the last one is the decimal separator and the other one groups by three (`1,234.5`, `1.234,5`). A mark that is the group mark of the language and stands once between one to three digits and exactly three digits (`1,234` in English, `1.234` in German) is doubtful, and the page asks "Which number do you mean?" with the two readings as buttons (`1234` and `1.234`). Send waits for the answer (`Choose which number you mean.`). After a choice the box holds the number in the way the language writes it, so it is not doubtful again. Letters, `1e5`, two signs and a mark at either end are not numbers. The server never guesses: it takes only the plain form with a dot, so the same value is refused or accepted the same way everywhere after the conversion.
- Options: always a dot (a German keyboard and a habit of the language fight the field); `type="number"` of the browser (its rules and its text differ by browser, it drops what it cannot read, and it cannot ask); guess 1,234 by the language (a wrong guess changes the value by a factor of 1000 without a word).
- Why: correctness and respect for the language, at the cost of one extra tap for a doubtful text. Cost: the fill page needs the language (`locale` of `FormPage`, the browser language by default).

### D-47: The CSV guard keeps the quote before a negative number and before a phone number with a plus
- Decided: the guard of F-CSV-01 R6 (D-30) stays as it is. A cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a single quote in front, so a negative number is written `'-5` and a phone number `'+6561234567`, and a spreadsheet shows them as text. The CSV holds the text of the answer as the responses page shows it, one cell per question, and a list answer is joined with `; `. Whether a number column should stay numeric is a later choice.
- Changed by D-51: a phone number now always starts with `+`, so its CSV cell always gets the single quote. The guard itself does not change.
- Options: skip the guard for a cell that is a plain negative number (a cell such as `-1+1` needs the same care, and a rule that looks at the text is a place for an error); a separate number column type (more format for one case).
- Why: security first, a spreadsheet never runs a cell. Cost: a spreadsheet user sees a quote sign or needs a text-to-number step for negative numbers.

### D-48: The calendar is a month grid built in the project, and the time is the time box of the browser
- Decided: the date, date range and date and time inputs use a text box that always works and a button that opens a month grid drawn with React and the date functions of the platform (`packages/web/src/formpage/Calendar.tsx`, `calendarDays.ts`). The grid marks the typed day, a typed day moves it, a picked day fills the box, days outside the earliest and the latest are disabled, and the keys work (arrows, Home, End, Page Up and Page Down, Escape). Day arithmetic uses the UTC functions, so the time zone of the browser never shifts a day. The time input uses the native `<input type="time">`, which keeps HH:MM and knows 12 and 24 hours by language. No package is added.
- Options: a calendar package (another dependency to keep, a licence to check, and most carry their own styles that the CSP and the contrast rules would have to accept); the native `<input type="date">` alone (its typing differs by browser and language, it cannot show "typed beside the calendar", and a test in jsdom cannot drive it); a hand-built time picker (a native box is already keyboard and screen reader ready).
- Why: no new package, one behaviour in every browser, and a test in jsdom and in Chromium. Cost: about 200 lines of our own code for the grid, in English and in the month and weekday names of the browser language, with weeks that start on Monday.

### D-49: Values and settings of the other inputs stay in format 3, and a slider needs no settings
- Decided: the seven inputs slider, range slider, date, date range, time, date and time and ranking join format 3 without a new number, because every addition is optional and nothing of format 3 was released. New optional fields of a question: `step` (slider, range slider), `earliest` and `latest` (date and date range as days, time as HH:MM, date and time as a moment with Z or an offset). Stored values: a slider one decimal text, a range slider two decimal texts with the lower first, a date `YYYY-MM-DD`, a date range two days with the start first, a time `HH:MM`, a date and time `YYYY-MM-DDTHH:MM` with `Z` or `+08:00`, a ranking every option value once in order. A slider without settings runs from 0 to 100 in steps of 1. The settings of a slider, a range slider, a number, a rating, a phone and an address start open in the editor when the question is opened (F-LIM-01), because each is of little use without them. The `country` field (start country) is allowed on phone and address, and the old `addressKind` is read, ignored and not written. The largest must be a whole number of steps above the smallest, counted exactly with whole numbers (`isOnStep`). A real day is written as a JSON Schema `pattern` that knows month lengths and leap years, and the same rule is code in `days.ts`, so the schema and the handler agree (T-INP-001). The range, the step and earliest and latest are checked by the handler and only annotated in the schema (`x-min`, `x-max`, `x-step`, `x-earliest`, `x-latest`). Earliest and latest of a date and time compare the instant. The fill page composes the zone of the browser at that day and time. A ranking offers no condition rule but "given", because every answer holds every option.
- Options: format 4 (an empty step for no reason); JSON numbers (binary rounding); a calendar library for the leap-year rule; one shared "range" type (the values and the messages differ).
- Why: correctness and one rule for the browser, the server and the schema. Cost: a client that uses the schema alone does not check the range, step or limits (as for the number, D-45).

### D-50: A ranking starts "not ranked", moves by buttons and by dragging, and the overview counts every response
- Decided: a ranking lists the options in their order marked "Not ranked yet" until the person moves one or presses "Keep this order", so the starting order does not look like an answer. Each option has "Move up" and "Move down" buttons (44 px, keyboard, announced in a polite live region, focus kept on the button or passed to the other one at an end) and can be dragged with the mouse (HTML5 drag and drop). A finger uses the buttons, because the drag of the browser for touch is not the same everywhere. The Answers screen shows an overview above the list (`overviewOf` in core, `Overview.tsx` in the web): counts per option for choices, yes/no, dropdown, rating and agree, the smallest, largest and mean for numbers and sliders, and the number of answers for the rest. It reads every response, page by page, each with the form of its own version, after the list is shown. The mean is exact (whole numbers) and rounded to two more places than the values have.
- Options: start with the order as an answer (a person who agrees with the order never touched it, and the designer could not tell); pointer-event drag for touch as in the editor (more code for a second way to do what the buttons do); an overview of the loaded page only (it would change with each "Show more").
- Why: honest answers and an overview that is true. Cost: the overview reads all responses, which the limit of 10,000 bounds, and a finger cannot drag a ranking in every browser.


### D-51: A phone has a country field and is stored in international form, checked with libphonenumber-js
- Decided: the phone input (F-INP-01, F-INP-15) has a country field before the number field. The country field works like the dropdown with search of Part 3 (F-INP-05), with rows like "Singapore (+65)", found by name, ISO code and calling code, without flags. The number is checked by the possible lengths of the chosen country, with the package `libphonenumber-js` 1.13.19 (exact, `min` metadata, in `packages/core`), function `isPossiblePhoneNumber`. It is stored as one text in international form, for example `+6561234567`, and the JSON Schema and `openapi.yaml` carry `^\+[0-9]{7,15}$`, so a `+` is required. This replaces the phone rule of D-45 and D-47 (an optional `+`): typed spaces, hyphens, dots and brackets are still allowed and are not stored, and the CSV guard is unchanged, so the cell now always gets its quote. The designer sets a start country in the optional question field `country` (two capital letters, phone only, Singapore when missing). The format number stays 3, because the field is optional and nothing of format 3 was released. The country is not stored in the answer. The server therefore accepts a number that is possible for any country of its calling code, and the page checks the chosen country, so the page can be stricter for a country that shares its code with another (+44, +1). A number that starts with `+` or is pasted with a code sets the country on the page, and a shared code keeps the chosen country when the number fits. The `min` metadata has no example numbers, so the example in the message comes from `examples.mobile.json` of the same package (mobile examples, 4 KB), which gives 8123 4567 for Singapore. The number is never checked for being in use. The answer check of the server and the page (`validateAnswer`) has no country, so its sentence names none: `Enter a phone number with 7 to 15 digits and its country code, like +65 8123 4567.` The sentence of the chosen country (`Enter a phone number for Singapore, like 8123 4567.`) comes from `readPhone` and `phoneMessage` in core (`packages/core/src/inputs/phoneCountry.ts`), which the page calls while it reads the number field. The list of countries with names, codes and calling codes, the search (`findCountries`) and the start country (`DEFAULT_COUNTRY`) are in core too (`countries.ts`), so the page does not repeat any rule.
- Licence and size: the code is MIT and its metadata comes from Google's libphonenumber (Apache-2.0, file `LICENSE.Apache` of the package). Version 1.13.19 has no dependencies. `npm audit` showed no finding when it was installed in a clean folder. The `min` metadata is 84 KB raw and about 20 KB gzip. Measured with `npm run build` (files in `packages/web/dist/assets`, gzip by `gzip -c`) before this change and after the phone and address work in the web: the script grew from 450,632 to 588,872 bytes raw (+138,240) and from 137,204 to 172,528 bytes gzip (+35,324); the style sheet grew from 15,542 to 15,858 bytes raw (+316) and from 3,897 to 3,962 bytes gzip (+65). The script growth is the package code, the `min` metadata, the 4 KB example file, the country list and the new fill and designer controls.
- Options: own table of calling codes and lengths (a table to keep right for about 245 countries, and it goes out of date); `libphonenumber-js/max` or `/mobile` metadata (a larger bundle for a type check that the form does not need, since a phone is not checked for its kind or for being in use); store the country beside the number (two values in one answer, a wider contract, and the number alone is what a reader needs); keep the optional `+` (a number without a country cannot be told apart from a local number, and it cannot be dialled from another country).
- Why: correctness for the person who dials, a number that is the same everywhere, and length rules that a package keeps up to date. Cost: one package to keep, about 35 KB gzip more in the web script (172,528 bytes gzip against 137,204) and 65 bytes more in the style sheet, a page that can be stricter than the server for shared codes, and metadata that can go out of date between releases of the package.

### D-52: An address is one object with fixed parts built around its country, and no address is looked up
- Decided: the address input (F-INP-16) is the 20th input after Part 3 (23 in all after Part 6). Every address shows the searchable Country field of D-51 first. It starts with the Start country of the question or Singapore, in the optional question field `country` that the phone already has (now allowed on address too). The parts follow the country in the answer. Singapore has `lines` ("Block or house number and street", required), `unit` (optional), `building` (optional) and `postalCode` (6 digits, spaces ignored, required). Any other country has `lines` (one box of up to 5 lines, required) and `postalCode` (optional). When the person changes the country, typed `lines` and `postalCode` stay. `unit` and `building` come back when Singapore is chosen again, and they are dropped by `normalise` for another country, so they are not sent and not stored. An object that holds only the start country of the question is no answer, so a required question refuses it and a question that is not required stays empty. This replaces the rule that only country SG alone is no answer. Any further part or another country makes it an answer that must be complete. Required means every part that is needed for the country. Not required means no answer (empty or the start country alone) or a complete answer. The answer is one object with the fixed names `country` (2 capital letters, always present, a code of the list of D-51), `lines`, `unit`, `building` and `postalCode`, empty parts left out, a name outside the parts of the country refused, each part with a fixed most length (street 200, unit 20, building 100, address of another country 500 and 5 lines, postal code of another country 20). The JSON Schema says the same, as one of two shapes (Singapore, or another country). The type of an answer widens from `string | string[]` to also allow this object, so the stores, the CSV, the overview, the conditions, the import and export and the history read it by handler and not by type. A condition can only ask "is given". The responses screen shows the parts as text, one to a line, and the CSV has one column per part named `<data name>.<part>`, such as `home_address.postalCode` (a data name has no dot). A type change is only to the message box, with a notice that the parts become one text. No part of an address is looked up, suggested or called verified, and no third party is asked. The field `addressKind` (`sg` or `any`) of the first build is still accepted when a form is opened or sent, does nothing, and is no longer written: not by the editor, not in the JSON file, not by the history (no words for it) and not by the generator. The format number stays 3, because the fields are optional and nothing of format 3 was released. Details of the check (`packages/core/src/inputs/address.ts`): a known part that is empty is left out, but a name that is no part is kept even when empty and refused, so `{"$gt":""}` is not taken for an empty answer; a missing `country` is the start country of the question, or SG; each broken part is one problem of the answer check, with the part as its `rule` and the question as its path, and `addressProblems` gives the same sentences to the page for the field of each part; the CSV columns are in the order lines, unit, building, postalCode, country.
- Options: the two kinds chosen by the designer (the first build; a form for people of several countries needed two questions, and the designer had to guess the country); one free text box for every country (no postal code rule for Singapore); a postal code check by country rules (a table for every country to keep right); an address search service (a third party receives personal data, needs a key and a network, and a result can wrongly look verified); a list of texts in fixed order or separate questions for each part (worse to read, check and export).
- Why: the person who fills the form knows the country and the designer does not, so the country in the answer decides the parts, and a Singapore address keeps its stricter rule. The same country field as the phone means one control to learn and one code to keep. Cost: a wider answer type to handle in every place that reads answers, a CSV whose columns depend on the answers, a fixed set of parts that does not fit every country's habits (the other-country address has one free box for that), a page and a server that drop the unit and the building for another country, and an answer that holds the country even when the form only serves Singapore.

### D-53: A mistake of an open question shows when its field is left, and Back waits until the question is complete
- Decided: the editor checks a field when the person leaves it (F-QST-09). The mistake shows with the red edge and the sentence of Publish. Only a field that was left is marked, and the set of left fields (`visited` in `Editor.tsx`) is a state of the screen: not in the form, not saved, gone after a reload. An option or a question that is removed drops its entries, so Undo and redo bring it back without a message. Publish marks every field at once, as before. The rules stay in core: `unfinishedFields(question)` in `packages/core/src/publish.ts` names each missing field and its sentence, and `unfinished(form)` is built from it, so Publish, the server, the row in the list, the marks and Back read one check. Leaving the window does not count (the browser sends a blur, but the field is still the active element). A sentence has its place under the field from the start, always one line high whether a mistake is shown or not (T-QST-023), so nothing under it moves when it comes, goes, or the field is typed into or cleared, and it cannot move a button between mouse down and mouse up or finger down and finger up. "Back to the list" does not leave a question that has no text, an empty option, fewer than 2 options with a text or a refused limit. It shows every mistake and moves the focus to the first. "Delete question" is the way out of a question that is not wanted. It always works, and Undo brings the question back. Choosing another question in the wide list is allowed, and the row of the one left shows what is missing.
- Options: check while typing (red before the first word is finished, and a screen reader says it on every key); check only at Publish (the designer learns of an empty option an hour later, and the question is far away); let Back leave and only mark the row (an empty question then stays in the list and is forgotten); a dialog on Back ("Leave anyway?", one more step and a dialog to trap the focus); put the sentence in after the click (a timer, and a finger blurs a field at another moment than a mouse).
- Why: the mistake is shown when the person has finished with the field, close to where it is, and nothing is lost: the draft saves as before. Back waits because a question without a text would be frozen as `untitled_question` (D-04), and the designer chose that it cannot be forgotten in the list (decision of the owner). Cost: an empty gap under every empty field until it is filled, a Back that can say no (Delete is the other way), and a refused limit is still shown as it is typed (F-LIM-04), not on leaving.

### D-54: Long forms get a layout: one long page (load all or load as you scroll) or a wizard of pages and stages
- Decided: Part 5 adds a "Layout" choice (F-LYT-01). One long page stays the default and loads all questions. "Load as you scroll" draws whole sections, or 10 questions at a time, and only the drawing waits: the form is fetched once, and checks, conditions and Send use the whole form. A wizard shows one page at a time, and stages group pages and are saved when completed. Pages and stages are containers in the same item map, the format number becomes 4, and older forms become "One long page, load all". Responses, CSV and data names stay flat. Limits are 100 questions, 50 sections, 20 pages and 10 stages. The editor suggests a layout from 30 questions on and never changes it by itself.
- Options: paging the data from the server in pieces (checks and conditions would need the parts that are not loaded, and the server could not trust a step); a wizard only (short forms get Next and Back they do not need); stages as a separate list beside pages (two maps to keep in step, and the move command would need two rules); pages as a stored field on a question (a page could not hold a section or have a title and a condition).
- Why: correctness and a smaller change. One map and one move command keep every rule of Part 2, and the response is the same in every layout. Cost: a new format number and a conversion, a renderer that must show the same answers in three ways, and a change back to one long page that turns loose questions into a section and can hit the limit of 50 sections.

### D-55: A scan uses own rules on shapes and text, with no model that finds fields
- Decided: Part 4 does not use a model that finds fields. It straightens the picture, reads the text with tesseract.js 7.0.0, finds shapes with OpenCV.js 5.1.0 and chooses the input by own rules: small circle is single choice, small square is multiple choice, line, box, table cell or letter boxes is short text, tall box is a message box, and the label is the nearest text on the left or above. PDF pages come from pdfjs-dist. Everything is served by the app and checked by checksum in CI. OpenCV.js is taken only from the release zip of github.com/opencv/opencv, never from npm, and runs in a sandboxed iframe with its own rule, because it needs `unsafe-eval`. This replaces the model candidate in the earlier plan. If a real iPhone cannot run it, scanning is off on phones.
- Options: a field detection model with onnxruntime-web (a large download, a licence and weights to review, and a result that cannot be explained when it is wrong); a server that reads the scan (the paper form would leave the device); an LLM (excluded for the whole project); the npm packages `opencv.js` and `node-tesseract-ocr` (not the official build, and the second needs a program on the machine).
- Why: the device keeps the scan, every step can be tested and explained, and the review page corrects what the rules miss. Cost: rules that must be tuned and measured (by hand in GitHub Actions with Python), a download of several MB, a frame and a second page policy to keep, and no scan on a phone that fails the iPhone test.

### D-56: The security level of Part 8 is OWASP ASVS 5.0 level 2, stated line by line and never as "compliant"
- Decided: Part 8 checks the project against the chapters of OWASP ASVS 5.0 level 2 that fit. SECURITY.md gets one line per requirement: met with proof, not applicable with reason, or not met with risk. Login, sessions and accounts do not apply, because the project has none. Every control in the threat table names an existing test and is broken once to see it fail. The API proof is a Postman collection run by the official Postman CLI, never the npm package `newman`.
- Options: level 1 (too little for a place that keeps personal data such as phone numbers and addresses); level 3 (made for systems where a failure harms life or money, with requirements this project cannot show); a claim of "compliant" (no one audits it, so the word would promise more than the evidence); a scanner alone (it finds known patterns, not a missing control).
- Why: a level that fits the data, a list that a reader can check line by line, and no claim larger than the proof. Cost: a long SECURITY.md to keep, extra tests, and lines marked "not met" that are public.

### D-57: forms.md of framework 3.1.0 is used for fill screens and the designer from Part 4 on
- Decided: from Part 4 on, the screens people fill in and the designer follow forms.md of the framework. A note at the top of the section in SPEC.md and UIUX.md says so. Parts 1 to 3 stay as built.
- Options: apply it to all Parts (reopens built, tested and reviewed screens and their texts); apply it from Part 4 (chosen); do not adopt it (drops the checks and the review questions); move the whole project to the 3.1.0 scripts and the LIFECYCLE.md header in the same change (rejected here, it is a separate decision for the owner).
- Why: smaller change and correctness, because the built Parts have evidence and their own tests. Cost: two rule sets live in one project until the UI and UX step. D-66 lists the known differences.

### D-58: A required question keeps the word "(required)"; the same way in the whole form
- Decided: forms.md says the sources disagree: NN/g marks every required field, GOV.UK marks the optional ones with the word. Its own rule (ours) is to mark the smaller group, always with a word, the same in the whole form. The fill page already marks a required question with the word `(required)` (`packages/web/src/formpage/Field.tsx`) and the optional parts of an address with `optional` in their label. That stays, and new screens from Part 4 on use the same words. The choice is looked at again in the UI and UX step.
- Options: mark only the optional questions (changes every built fill page and its tests); a star only (fails the word rule); mark both groups (noise); mark the smaller group for each form (the same form would change its marking when the designer changes the questions).
- Why: smaller change and consistency, and the sources disagree. Cost: a form with few required questions marks more than needed. The review question "which question can go" is the better cure.

### D-59: A table on paper becomes one Section with a short text question for each cell
- Decided: a table found in a scan becomes a Section with the table heading as its title, and each cell is its own short text question. The review says how many questions it made.
- Options: a repeating list input where entries are added (forms.md names it as the fitting form, but it needs a new input, a format change and a Part of its own); one message box for the whole table (loses the columns); each cell a question (chosen).
- Why: smaller change, because the plan already maps a cell to short text. Cost: a wide table gives many questions, and the review shows the count. A repeating list stays a possible later input.

### D-60: Text for office use is not turned into questions
- Decided: text such as "for office use", "official use" or "internal use" and the boxes under it are listed under "Not used" with the reason "For office use: another person fills this on paper".
- Options: turn it into a Stage for another person (the project has no owners of Stages, and Stages are completed by the same person, D-54); turn it into questions and let the designer delete them; list it under "Not used" (chosen).
- Why: correctness, because the person who fills in would be asked what only the office knows. Cost: a form that really needs an office stage must add it by hand after Part 5.

### D-61: A scan marks a question as required only when the paper says so
- Decided: a star or the word "required" or "mandatory" near the label sets required, marked "Please check". Other questions are not required. The review shows how many questions are required.
- Options: all required, because paper forms usually expect everything (blocks people who lack an answer); none required (loses the rule of the paper); the star or word of the paper sets it and the review shows the count (chosen).
- Why: correctness, and the designer sees the decision. Cost: a star that is far from its label is missed, so the count line and the mark "Please check" are the safety.

### D-62: The designer may set what the browser fills in, suggested from the label
- Decided: a label such as "Name", "Email", "Phone", "Address" or "Birthday" makes the editor offer "Let the browser fill this in" for short text, with one purpose of WCAG 2.2 1.3.5. It is an optional setting of the question in format 3, additive as D-22 and D-49. Phone and address keep the tokens they have. The designer decides.
- Options: no setting (leaves "Name" and "Birthday" without autofill, against WCAG 2.2 1.3.5 for fields about the person); set it automatically from the label (a guess that the designer cannot see or undo); a setting suggested from the label (chosen); only for the scan (rejected, because the editor needs it as well).
- Why: correctness and accessibility. Cost: one optional field in format 3 and a list of tokens to keep. The setting is new work for Part 4 that the owner may drop.

### D-63: A form filled once shows mistakes on Next and Send; the edit screens check on leaving a visited field
- Decided: the moment depends on the kind of screen, as in forms.md ("ours"). A form that people fill in once shows mistakes on sending or on Next. An edit screen that is used often checks on leaving a field, only fields that were visited (D-53 stays). For both: a mistake goes away as soon as its answer is right, everything is checked again on sending and on the server, and a long page shows the count and a way to the first mistake. The scan review of Part 4 is a chosen exception (ours): it is used once, but it is an edit screen whose fields the designer corrects one by one, so it checks a visited field on leaving, as D-53. The cost is that a long scan review can show many marks at once, so the count of marks left stays visible. The fill page of Parts 1 to 3 is unchanged: it shows every mistake on Send already, and a screen reader hears how many there are.
- Options: check while typing (blames people who are not finished; tests and GOV.UK speak against it); check on leaving for the fill page (two studies with 77 and 90 people, measured, found the most mistakes left this way, and GOV.UK advises against it); only on sending for the editor (rejected by D-53).
- Why: correctness. The sources disagree, so the split follows how often the screen is used. Cost: two behaviours to explain. The fill page of Parts 1 to 3 has no visible count yet, and Part 5 adds it (F-MSG-01).

### D-64: After sending the person gets no reference number
- Decided: the closing Page says that it worked and what happens next, and shows no reference. The form is anonymous, there is no login and no screen where a person can look an answer up, so a reference would promise a lookup that does not exist (forms.md asks for one). The answer id is made by the client with a random UUID (D-07, `newId` in `packages/core/src/ids.ts`). It is not guessable, so showing it would not be a security risk, but it would still lead nowhere.
- Options: show the answer id; show a short code; show none (chosen).
- Why: correctness, because nothing should promise what the product does not do. Cost: a person cannot quote their answer to the designer. The closing text can say what to do. Decide again if a lookup is ever added.

### D-65: A person cannot correct or take back an answer after sending; the review Page is the check
- Decided: WCAG 2.2 3.3.4 asks that legal, financial or stored data can be checked, corrected or taken back. The check is the Page before sending (F-RVW-01). Correction and withdrawal after sending are not offered, because there is no account to prove whose answer it is. The designer can delete a response (J-7).
- Options: an edit link sent at the end (needs a secret link that the person must keep, stored as a token, and threat work in Part 8); a request to take the answer back, sent to the designer (there is no channel); nothing after sending (chosen).
- Why: security and smaller change. Cost: a wrong phone number stays until the designer deletes it, and a form with personal data should say how to ask the designer. SECURITY.md is not changed here. Part 8 reviews it.

### D-66: Differences of the built Parts 1 to 3 from forms.md are kept until the UI and UX step
- Decided: the differences listed as candidates in the UI and UX step of SPEC.md stay as built (the date typed as YYYY-MM-DD, the slider without a notice, no "I do not know" hint, no visible count of mistakes on the fill page, and the warnings about weak questions that publishing does not check yet). forms.md gives no label (measured, advised or ours) to these rows, only a source for some. The owner decides each in the UI and UX step.
- Options: change them in Part 4 (mixes new work with reopened Parts); change them now on their own (a new piece of work outside the asked scope); keep them and list them (chosen).
- Why: smaller change, because Parts 1 to 3 have tests and reviews. Cost: until then the date is typed in the ISO form, and a slider is offered where a number box may fit better.

### D-67: A slider and a range slider are one line with one or two thumbs
- Decided: the slider is one line (a track) with one thumb, and the range slider is the same line with two thumbs, the lower and the upper. The number stands in a box above its thumb and travels with it, and a tap opens the box for typing. From 10,000 on it is short (10K, 1.5M) until opened (12,345 stays whole, see T-SLD-003), and the two boxes of a range are named "From" and "To" and never cover each other. Before a value is set a dash stands in the box and not a number, the thumb is hollow, and a line under the track says how to answer with the value where the thumb stands: "Tap the circle for 0", or "Tap a circle for 0 to 100" for a range (T-SLD-004, T-RSL-004). One tap on the thumb, or Space on the keyboard, sets that value, and so do the keys that would leave the thumb where it stands. A screen reader hears "Not answered". Both ends of the scale stand under the line for everybody (T-SLD-005), and the step is for a screen reader only, an x with a name clears the answer, and dots show the steps when there are 12 or fewer. A press on the line, a drag with a mouse and a drag with a finger set the value in the steps of the designer, and the nearer thumb moves. The thumbs never cross. A finger that scrolls the page sets nothing. The number boxes stay, now above the thumbs, and the keyboard works on each thumb, so nothing needs dragging. This replaces two separate native range controls for the range slider (T-SLD-002, T-RSL-002). The finger drag is tested in Chromium only, and the iPhone check is the owner's (SPEC.md, Known limitations).
- Options: two native range inputs laid on each other (the thumbs could not be told apart by touch and the lower one could hide the upper); keep the first build with no thumb before an answer (a screen reader heard the same, the eye saw nothing to press); a hollow thumb with the words "Not answered yet" beside the line (built first); a grey thumb with the grey number of its end (built second, and it looked like the answer 0, so a person who meant 0 sent nothing); a library for the slider (a package to keep for a control of about 150 lines).
- Why: one line says the range is one scale, a dash and a hollow thumb say without colour that nothing has been chosen, and the code is ours. Cost: pointer and touch code to keep and a finger drag that WebKit tests cannot send.

### D-68: All inputs share one look, and a mistake is one short line
- Decided: the inputs get one look and the mistakes get a length. A mistake on the fill page has 5 to 12 words, says what to do, has no full stop, and stands in one small line on the right under its field, and the field has a thin red edge. An option of a choice is a card pressed as a whole, the chosen one blue with a thicker edge and a filled mark, and a group has no frame. The calendar button stands inside the date field and the calendar lies over the page. Start and end of a date range stand side by side where both fit. A phone is one row, calling code then number, and the open country search takes the whole row. A dropdown has an arrow inside, a ranking has quiet rows with arrows. Corners are 6 px, 10 px and 14 px (`--corner-s`, `--corner`, `--corner-l` in `packages/web/src/styles.css`). The slider is as in D-67. The old fill-page mistake sentences are gone, and the two number boxes of a range slider are now "From" and "To". The thumbs keep the names "Lower value slider" and "Upper value slider". Editor messages keep their full stop: the two Publish refusals in `publish.ts` ("Add at least 2 options.", "Question N needs at least 2 options."), the answer-shape messages in `answer.ts` and the editor command messages. Only the fill-page field mistakes follow the new rule.
- Options: keep the look of each input as it grew and only shorten the mistakes (the inputs stay unlike each other); a shared look with long mistakes that wrap (too long for a phone); one look and short mistakes (chosen). For the corners: one size for everything (small marks look too round); three sizes as variables (chosen).
- Why: the inputs looked unlike each other, and mistakes ran over two lines on a phone, so a person had to read more and the page jumped. Cost: every old mistake sentence changed, so tests, features and documents changed with it, and the look needs a browser check on a phone that was not run here (PROGRESS.md).

### D-69: Inputs are added by dragging from a panel on a wide screen and with + on every screen
- Decided: on a wide screen the inputs stand in a panel beside the form and are dragged to a place. On every screen a + between two questions, at the start and at the end, opens the Add question list and the new question lands there. "Add question" stays and adds at the end. It is the same move command and one step of Undo. This is not built now. F-PAL-01 to F-PAL-04 in SPEC.md say it, and Part 5 builds it.
- Options: only the Add question list (the place of the new question is always the end, and it has to be moved afterwards); only dragging (rejected).
- Why: correctness for every person. Dragging is hard on a phone and without a mouse, so the + is the way that always works, and the drag is the quick way on a wide screen. Cost: two ways to explain and test.

### D-70: One toolbar with icons, and words where an icon is not known by nearly everybody
- Decided: the actions of a form stand in one toolbar of one line. An icon stands alone only where nearly everybody knows it (Undo, Redo, Preview, Copy, Delete, Move up, Move down, More). Every other action has an icon and a word, Publish stays a word, and the save state stays as words. Some names change ("Closing and limit" becomes "Close automatically", "Close form" becomes "Close form now", "Save as file" becomes "Export form", "Open a file" becomes "Import form"). This is not built now. F-TLB-01 to F-TLB-05 in SPEC.md say it, the look rules are in UIUX.md (Look, Icons), and Part 5 builds it. The icons themselves are chosen then, and the choice and reason are written down then.
- Options: words only (the toolbar needs more than one line on a phone); icons only (a person has to guess what an icon does).
- Why: it fits one line on a phone, and nobody has to guess. Cost: the names of four actions change in the screens, documents and tests, and icons with a recorded free licence must be added.

### D-71: Half stars are a switch that is off, and a second tap gives the half
- Decided: a star rating has a switch "Allow half stars", off at first. With it on, a tap on a star gives the whole star, a second tap on the same star gives half a star less, and a third gives the whole star back. The arrow keys move by half a star. The answer is stored as text such as "3.5", the server takes halves only when the published version allows them, and the setting belongs to form format 4. This is not built now. F-RAT-01 to F-RAT-05 in SPEC.md say it, and Part 5 builds it.
- Options: whole stars only (no half answers); always halves (changes every existing rating); pressing the left half of a star (chosen for neither).
- Why: half a star is about 22 px wide, and a target here is at least 44 px. Cost: a second tap has to be found by the person, so a line under the question says it.

### D-72: The scan check is a page of its own, built only with PF_SCAN=1
- Decided: a page `scan-test.html` of the on-device build, built only when `PF_SCAN=1`. It shows whether a phone can scan, before the rest of Part 4 is built. OpenCV.js is fetched at build time by `scripts/fetch-opencv.mjs` and checked by SHA-256, and it is not committed, because it has 16 MB. The page follows D-55 (own rules for the scan): OpenCV runs in a closed frame, and the page has its own policy.
- Options: put it into the app; a page on another address.
- Why: the app does not grow, its policy stays as strict as it is, and only this page may run WebAssembly. Cost: each publish fetches 136 MB. A visitor of the scan check downloads about 24 MB before compression.

### D-73: A poor photo is named before the words are read, with limits from our own photos
- Decided: the page warns below a sharpness of 30 (0 to 100) and a lightness of 140 (0 to 255), and when the paper touches the edge of the picture. Our good photo has 60 and 221, our poor one 12 and 122. The person decides whether to go on.
- Options: read everything and let the review show the result (34 wrong questions from the poor photo, and work for the person); refuse a poor photo (the limits are not certain enough for that); warn (chosen).
- Why: taking the picture again costs seconds, correcting a wrong scan costs minutes. Cost: two numbers that come from only two photos made by a program, so they may have to change.

### D-74: The scan is a page of its own, for the device and for the server, and it is on for phones
- Decided: `scan.html` is built with `PF_SCAN=1` in both modes and linked from the list of forms. It replaces the scan check page of D-72. The server sends each page its own policy by its exact path. An iPhone 16 Pro Max ran the scan check nine times without a crash, so phones may scan.
- Options: a screen inside the app (then every screen could run WebAssembly); only on the device (then a form made with the server could not come from a scan); a page of its own (chosen).
- Why: security. `index.html` keeps the strict policy in both modes. Cost: two entries in the build, and a full page load between the scan and the editor.

### D-75: The rules are measured by the browser tests, not by Python in GitHub Actions
- Decided: each test form has the list of its questions, and a browser test in CI compares it with what the page finds. A limit for each form lets the test fail when a change makes it worse. Python only draws the forms, by hand. This replaces that line of D-55.
- Options: a Python job started by hand, as planned (it would measure a second copy of the program and not the one that people use); no limits (a change could make it worse without anybody seeing it); browser tests with limits (chosen).
- Why: correctness. Cost: about three minutes more in the `e2e` job.
