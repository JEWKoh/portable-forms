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

What lost: Ajv at runtime (D-09), `@fastify/static` (D-13), `idb` (D-18), Express, an ORM, a state library, a router library (a small hash router is enough for Part 1), a CSS framework. Packages that a later batch adds are added to this table in that batch.

### D-21: Frozen names and option values
- Decided: the form holds `frozenNames` (question id to its data name and its option values). Publishing writes it. The store owns it like `publishedVersion`, and a client cannot change it. It is not part of the copy of the form inside a version. A name that was ever published belongs to that question id for good, so a new question with the same label gets the next free name (`mail_2`), and a deleted question that returns with another name is refused. Until its first publish, a question's data name follows its label, also when the question was added after the form was published. Each option has a `value` made from its label like a data name (it may start with a digit), unique in its question, frozen at publish and never reused in that question. Answers and answer schemas use values. Conditions keep option ids. The format version stays 1 (Part 1 is not released yet). A condition of "is none of" is hidden until the earlier question has an answer. There is no migration of stored data from before D-21: forms and answers made before it must be recreated, and a published form without `frozenNames` is not protected. The editor drops its Undo steps when Publish succeeds, so Undo cannot bring back a name from before the publish.
- Options: compare with every stored version on each save (slow, grows with versions, answers could still change meaning); answers keyed by option id (a label change of a never published option cannot matter, but the answers are hard to read outside the program); answers keyed by label (a label change breaks old answers); "none of" shown without an answer (a form shows a follow-up question for a question nobody answered).
- Why: correctness (answers keep their meaning, a name is never reused), then smaller change (one small record instead of a scan of all versions).
