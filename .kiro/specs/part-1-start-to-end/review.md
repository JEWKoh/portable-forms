# Part 1: Start to end, senior review

Scope: the whole branch `part-1-start-to-end` (core, server, web, e2e, documents). Read on 2027-01-01 by the author of the last batch, so this is a second look at one's own work and not an outside review. Findings are labelled Critical (blocks the merge), Required (fix before merge), Optional and Nit.

## What was run

Locally on Node 24: typecheck, lint, build (server and device mode), all vitest tests, `npm audit --audit-level=high`, the two check scripts. The e2e tests, PostgreSQL tests and MongoDB tests did not run here (no browsers, no databases). One e2e test without a browser (T-TEC-03) ran through Playwright and passed, which also proved that both web servers of `e2e/playwright.config.ts` start.

## Findings

### Correctness

- Required: the e2e tests were written without ever driving a browser, so selectors and timings can be wrong. Not fixable here. Action: the first CI run of the `e2e` job must be green before the merge, and failures are fixed in `fix` commits (K-1.5.2).
- Optional: after the first publish, the data name of every question is frozen, including a question added later and still called "Untitled question". The name is unique and valid, only not pretty. Fix in Part 2 by freezing per question.
- Optional: the answer queue is not stored. A lost connection keeps the typed values and the same answer id, so pressing Send again is safe, but nothing is sent by itself when the connection returns.
- Nit: the list cursor of the memory store is `<seq>:<id>` and of the database stores is their own opaque text. Callers treat it as opaque, so no harm.

### Readability

- Nit: `packages/web/src/screens/Editor.tsx` is about 400 lines and holds the focus handling, commands and layout. Split it when Part 2 adds more.
- Fixed (Required): the README had 133 lines and the limit is 120. It has 119 now.

### Architecture

- Optional: the server-mode build and the device-mode build both write to `packages/web/dist`, so the last build wins on a developer machine. The e2e config builds its own device copy into `e2e/.build/device` so it does not depend on the order.
- Optional: the e2e package now depends on `pg`, only to empty the test database before the restart tests. Recorded in `DECISIONS.md` (D-20).
- Fixed (Required): two lines of the documents matched the text of an outside source word for word (a Gherkin step used 18 times and one sentence of `SECURITY.md`). Both were reworded and a search of all tracked files for sentences of 45 characters or more from that source now finds only the supplied `LIFECYCLE.md`.

### Security

- Optional: the rate limit counts per `request.ip` and the server does not trust proxy headers. Behind one reverse proxy all respondents share one counter. Set `trustProxy` on purpose when a proxy is documented.
- Optional: no login (D-14). The loopback default and the Host and Origin check are the only guard, and the README says so.
- No Critical or Required finding: no `innerHTML`, no `eval`, database statements are parameterised and table names come from a fixed map, the CSP has no `unsafe-inline`, and no secret is in the tracked files (search for keys and password assignments found only throwaway CI credentials and test strings).

### Performance

- Optional: while a fill page shows mistakes, each key press checks the whole form. With 100 questions this is a few milliseconds, but it has not been measured (L-TST-05).
- Nit: the fill page redraws one field per key press (T-PERF-001 counts it).

### Not verified

- Required: layout at 719 and 720 px, focus rings, 44 px targets and text contrast are CSS by design only. axe and the layout tests in the e2e job are the first real check.
- Required: the PostgreSQL and MongoDB stores have never run, because no database is available here. The first `db-tests` job is the real check (T-STO-003, T-STO-006, T-STO-007, T-DATA-001).

## Rules broken on purpose (L-REV-02)

Each change was made alone, the named tests were run, then the file was restored with `git checkout` and the tree was clean again.

| Rule | Change | Result |
|---|---|---|
| A hidden question cannot be answered (F-CND-03) | `packages/core/src/answer.ts`: the refusal line made unreachable | T-CND-003 (core) and T-CND-004 (server API) failed |
| A stale revision is refused (F-FRM-03) | `packages/core/src/store/memory.ts`: the revision comparison removed | Two T-STO-003 tests failed (old revision, two writers) |
| Foreign Host is refused (NF-SEC-01) | `packages/server/src/guards.ts`: every host accepted | Two T-SEC-001 tests failed |

Earlier batches mutation-checked their own tests (about 16 mutations in core alone). The e2e tests were not mutation-checked because they cannot run here.

## Answer to review v1 (2027-01-01)

Each fix came after a test commit that failed for the named reason.

| Issue | Result |
|---|---|
| 1. No CSP in the device build | Fixed. `packages/web/src/csp.ts` adds the meta tag when `VITE_PF_MODE=device`, without `frame-ancestors`. A device build was made and its `index.html` checked. The server build has no tag. |
| 2. Replay after the form closed | Fixed on the server and on the device. A stored answer with the same id, version and content is returned with 200 before the closed check. Other content or a new id still gets `E_FORM_CLOSED`. |
| 3. Frozen data name on PUT | Fixed on the server and on the device through `frozenNameProblems` in the core. A changed name is `E_VALIDATION` with the path `items.<id>.dataName`. Removed and new questions are allowed. |
| 4. Answer id lost on reload | Fixed. The `{ id, key }` pair is kept in the draft storage under a second key and is removed with the draft after a successful send. Other values get a new id. |
| 5. Unverified stores and e2e | Not fixable here. No database or browser is available in this environment, so the PostgreSQL, MongoDB and Playwright tests still have not run. The first green `db-tests` and `e2e` jobs stay a condition for the merge. The meta tag check added to the device e2e test has not run either. |
| 6. Rate limit and retries | No code change. A test shows 20 retries of one answer at the default limit of 60 all pass. Retries count like other requests on purpose, so a client cannot bypass the limit by repeating. The shared counter behind a proxy stays an open Optional item. |
| 7. Orphan answer on delete | Fixed on the server and on the device. The delete removes the form first. The answer route checks for the form again after writing and removes its own answer when the form is gone. |
| 8. Outside source named, README process text | Fixed. The wording is neutral, the README status line and Preview section are gone (113 lines). |

## Answer to review v2 (2027-01-01)

Each fix came after a test commit that failed for the named reason.

| Issue | Result |
|---|---|
| 1. Delete cannot be retried | Fixed on the server and on the device. The form is still deleted first, so a late answer finds no form. A repeated `DELETE` on a missing form now sweeps the answers and versions that are left and returns 204. It returns `E_NOT_FOUND` only when nothing was left. Tests let `delete('answers', ...)` fail once and then repeat the request. `openapi.yaml` says so. |
| 2. Frozen name only against the latest version | Fixed. `frozenNameProblemsOf` in the core compares with every published version, and both backends use it. A question removed in version 2 and added again under another name is refused with `items.<id>.dataName`. | Replaced in review v3 (K-1.6.5): the store holds `frozenNames` and a save checks them, so no version is read and `frozenNameProblemsOf` is gone.
| 3. Device build under the meta policy unverified | Test added. The device journey records `securitypolicyviolation` events and console messages and expects none. It has not run, see issue 4. |
| 4. DB and e2e suites unrun | Not fixable here. No database or browser is available in this environment. One green `db-tests` and one green `e2e` job, including the two device assertions, stay a condition for the merge. |
