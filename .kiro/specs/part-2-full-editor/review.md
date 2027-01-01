# Part 2: review of the full editor

Scope: branch `part-2-full-editor`, batches 2.1 to 2.4 (core, server and device, web, end to end). Written by the author of the Part, so it is a second look and not an outside review. Labels: Critical (blocks the merge), Required (fix in this branch), Optional, Nit. The review of the Part 1 code that started this Part is in `previous-review.md`. Rounds of Part 1 are in `.kiro/specs/part-1-start-to-end/review.md`.

## What was run

Node 24.24.0, `npm run check` at the commit named in `PROGRESS.md`: typecheck, lint, both builds, `npm test` (69 files passed, 2 skipped; 906 tests passed, 60 skipped), `check-lifecycle.mjs` and `check-progress.mjs`. Core coverage (limit 90): statements 98.12, branches 94.38, functions 99.4, lines 99.49. `npm audit --audit-level=high` found no vulnerability.

Not run here, and why:

| What | Result |
|---|---|
| Playwright specs of batch 2.4 | Not run. `npx playwright install chromium` with `PLAYWRIGHT_DOWNLOAD_HOST` unset failed once (download failure), so it was not tried again. The specs are typechecked and linted and `playwright test --list` reads all of them. Whether they pass is decided by the `e2e` job in CI. |
| PostgreSQL and MongoDB tests | Not run. No database can start here. This covers migration 0002, the `history` contract, T-TEC-11, T-TEC-12 and T-TEC-10. CI decides. |
| Drag with a finger | Not run in a real browser. The hold of 400 ms is tested in jsdom only (T-MOV-004). The e2e specs drag with the mouse. |
| QR code read by a phone camera | Not run. The matrix is compared with a fixed one (T-QRC-001). |
| WebKit | Not run here. CI runs it. |

## Findings

### Correctness

- Fixed in this batch, Required: `e2e/tests/restart.spec.ts` dropped four tables, but step 2 adds `pf_history`. A second run against the same database would have failed at migration 0002 with "relation already exists". The list now names five tables. T-TEC-10 (history kept over a restart) was added to the same file.
- Fixed in this batch, Nit: `features/import-export.feature` named the place of a problem `items.<id>`. The core reports the bare item id and the screen shows it as it is. The scenario table now says the bare id.
- Optional: drag with a finger (hold 400 ms, then move) has no test in a real browser. If a mobile browser takes the gesture for a scroll, the Move button and Up and Down still do every move.
- Optional: the history list "Show more" button has a unit test only. No e2e spec makes more than 25 entries.
- Optional (carried from Part 1, still open): two publishes at the same revision can overwrite `publishedAt` of the version.

### Readability

- Nit, done: `Editor.tsx` went from 425 to 157 lines (K-2.3.1).
- Nit: `web/src/editor/useCommands.ts` returns 20 names and is the one place where moves, sections, copy and settings meet. It reads well today. Split it when a fourth kind of command comes in Part 3.
- Nit: the e2e journeys that run in both modes sit in `e2e/tests/journeys.ts` and are called from two spec files each. A change to a journey shows in both modes at once, which is the point.

### Architecture

- The rules stay in core: one move command (`moveItem`, D-23), one table of type changes (D-24), one `recordHistory` for server and device (D-26), one `answerGate` and one `answerPlace` (D-32), one `answersToCsv` (D-30). The web and the two backends call them and do not repeat them. Tests that compare the screen with the core after a move exist (T-MOV-003, T-MOV-005).
- `formpage/` has a boundary test (T-PRV-003). The fill page, the preview, the history entry and the import preview show a form the same way.
- The contract was extended in K-2.3 (`POST /api/forms?kind=copy&from=` and `?kind=import`). `openapi.yaml`, the server, both backends and the contract test moved together.
- Optional (carried): `device.ts` still repeats the order of steps of the server routes. Part 2 put history and the answer gate in core for both, which removed the largest repeated part.

### Security

- Critical found at the start of the Part and fixed (`previous-review.md`): a question id such as `__proto__` wrote into `Object.prototype`. The import (F-IMP-04) refuses `__proto__` at any depth, limits size before parsing and depth to 32, and never quotes the file in a reason. T-FMT-001, T-IMP-004 and T-IMP-007 (e2e) cover it.
- The CSV guard (D-30) puts a quote in front of `=`, `+`, `-`, `@`, tab and CR. T-CSV-003 (core) and T-CSV-006 (e2e, a real download) cover it.
- The QR code is drawn from React elements as one SVG path. No `innerHTML`, no inline style, no image file. T-TEC-17 checks the device build for CSP violations with the code and the downloads on the page.
- History routes keep the Host check and the body guards of the other routes (T-TEC-16). A failing history write is logged without content (D-25).
- Optional: the CSV is built in the browser from all pages of answers. A form with many thousands of answers builds one large string in memory. The limit of 10,000 answers per form (`maxAnswers`) is the only bound, and it is optional. T-TEC-14 measures the core part.

### Performance

- `recordHistory` reads the two newest entries and prunes by reading up to 20 pages of 1000 entries. With at most 50 other entries plus publish entries this is one page in practice. T-PERF-002 checks 100 questions.
- Optional: the web half of T-PERF-002 (counted redraws with sections) was not written. Rows are memoised and the existing T-PERF-001 still passes.
- Optional (carried): `GET /api/forms` reads all answers of each listed form to count them.

## Rules broken on purpose

Each rule was changed in the source, the whole suite was run, the failing tests were read, and the change was undone with `git checkout` (the tree was clean afterwards). Run on 2027-01-01 at the commit before this file.

| Rule broken | Change | What failed |
|---|---|---|
| The single move command (D-23): the index of a place counts before the item is taken out | `packages/core/src/editor/move.ts`, the index is lowered by one when the item moves down inside its own list | 14 tests in 7 files: T-MOV-001 (4), T-MOV-002 (2), T-MOV-006 (core and web), T-MOV-005 (web), T-QST-006, T-QST-007, T-QST-005, T-CND-007, T-CND-008 |
| The history window (D-25): entries replace each other for 10 minutes | `packages/core/src/history/types.ts`, `COALESCE_MS` from 600000 to 300000 | 7 tests in 3 files: T-HIS-002 (4, core), T-HIS-004 (server), T-HIS-007 (device, on IndexedDB and on memory) |
| The CSV formula guard (D-30): a cell that starts with `=` gets a quote | `packages/core/src/csv.ts`, `=` removed from `FORMULA_START` | 4 tests in 2 files: T-CSV-003 (3, core) and T-CSV-003 (web, export) |
| A fourth, on the hidden answer rule: an answer to a hidden question is refused | `packages/core/src/answer.ts`, the refusal switched off | 7 tests in 4 files: T-CND-003, T-CND-011 (2), T-IMP-005 (the seeded random forms), T-CND-004 (server, and device on two stores) |

The e2e specs were not part of these runs, because no browser can start here. The same rules are also covered by e2e specs that CI will run: T-MOV-007 and T-MOV-008 (order after a move), T-CSV-006 (guard in a real file), T-HIS-008 (words of entries).

## Open after this review

Kept in `PROGRESS.md`: the results of the e2e job of this branch (layout at 720 px, focus rings, axe on new screens), the carried Optional items, and the new Optional items above that the limit of ten lines allows.

## Round 2: the outside review of 2027-01-01

Nine issues were raised. Item 1 blocked the merge.

| # | Issue | Result |
|---|---|---|
| 1 | The first history entry of a form made before Part 2 was diffed against nothing, so its words said "2 questions added" and its Part 1 state was never kept | Fixed. `recordHistory` takes `before`, the form as stored before the write. When the form has no entry, that state is written first as a closed edit entry ("State before the history began", dated by the last save of the form), and the new entry is made against it. Server and device pass `before` on save, publish and restore. Tests T-HIS-011 (server, device on memory and on IndexedDB) were written first and failed (6 failures in the test commit); T-HIS-004 on a Part 1 form now expects two entries instead of one, because its old expectation was the defect. See D-36 |
| 2 | Prune read every entry of the form on every save | Fixed in part. Prune runs only when an entry was created, so a coalesced autosave (the common case) reads the two newest entries only. A save that starts a new entry still reads all entries. Listing without snapshots needs a change to the store interface, which Part 2 keeps at five methods (D-26). Left open as a known cost |
| 3 | The count of an answer limit reads up to `maxAnswers` answers on public paths, and the public GET has no rate limit | Not fixed. A count query needs a new method on the store interface and a change in the PostgreSQL and MongoDB stores that cannot be run here. It is bounded (10 pages of 1000 at the largest limit) and only forms that set a limit pay it. Listed in PROGRESS.md |
| 4 | Restore replaces the closing date and limit without saying so | Fixed in the words. The warning now reads "This replaces the draft, including its closing date and answer limit. Published versions and answers stay. You can go back from the history." The behaviour stays, because F-HIS-01 R3 puts both in the snapshot, and the restore can itself be undone from the history. UIUX.md, the web test and the e2e journey carry the new text |
| 5 | A retry of a refused answer can get 200 for an answer that is then deleted | Not fixed, not reproduced. The window is between the create and the delete of the loser. A fix needs a marker on the answer, which changes the stored shape. Listed |
| 6 | Mongo `seq` from a per-process clock | Not fixed. It needs two processes and a MongoDB, neither is available here. The contract test runs in CI |
| 7 | The device has no counter of failed history writes | Accepted. The browser has no log, and F-HIS-01 R5 asks for a count only where a log exists. Listed |
| 8 | `ID_PATTERN` no longer accepts ids that start with `__` | Not checked against stored data, because no data is here. Ids come from `newId`, which never makes one, and Part 1 forms built by the designer used the same generator. Listed |
| 9 | E2E specs not run | Unchanged. The CI `e2e` job decides. The changed warning text was updated in `e2e/tests/journeys.ts` |

Run at the fix commit: `npm run check` (typecheck, lint, both builds, 912 tests passed and 60 skipped, both check scripts) and `npm audit --audit-level=high` (0 vulnerabilities). Not run: Playwright, PostgreSQL, MongoDB.

