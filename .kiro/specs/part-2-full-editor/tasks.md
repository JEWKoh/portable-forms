# Part 2: Full editor, tasks

Refers to `SPEC.md`. One branch `part-2-full-editor` and one pull request hold the whole Part. Order inside a batch: scenarios, failing tests (`test` commit), code (`feat` commit), clean-up (`refactor`). A commit names its task like `feat(core): ... [K-2.1.4]`. Scopes: `docs`, `core`, `server`, `web`, `e2e`. Status is kept in PROGRESS.md, not here.

## Batch 2.0: Review, documents, scenarios      Modules: docs, core (one fix)

Covers: none new (carry-over fixes)
Depends on: Part 1 merged

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-2.0.1 | docs | Baseline, `previous-review.md`, README to name, one sentence and how to run | none | none |
| K-2.0.2 | test | Item ids must match the id pattern, `__proto__` keeps its frozen name | NF-SEC-10 | T-FMT-001 |
| K-2.0.3 | fix | Id pattern and `validateForm` refuse a leading double underscore | NF-SEC-10 | T-FMT-001 |
| K-2.0.4 | docs | requirements, design, tasks of Part 2, SPEC.md where more precise | all | none |
| K-2.0.5 | docs | Gherkin scenarios, six files | all | none |
| K-2.0.6 | docs | openapi.yaml (history, closesAt, maxAnswers, sections, format 2), UIUX journeys J-11 to J-17 | F-HIS, F-RST, F-CLS, F-SEC | none |
| K-2.0.7 | docs | DECISIONS D-22 to D-31, SECURITY threats | all | none |
| K-2.0.8 | docs | LIFECYCLE.md rows that the green CI run proves, PROGRESS.md | none | none |

## Batch 2.1: Core      Modules: core

Covers: F-SEC-01, F-SEC-02, F-CPY-01 (function), F-MOV-01, F-MOV-02, F-TYP-01..03, F-HIS-01..03, F-HIS-05 (diff), F-RST-01, F-RST-02, F-IMP-01..04, F-CSV-01, F-CLS-01, F-CLS-02, F-STO-03 (history collection)
Depends on: Batch 2.0

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-2.1.1 | test | Format 2, migration 1 to 2, sections, closesAt, maxAnswers, min and max choices | F-SEC-01, F-CLS-01, F-CLS-02, F-TYP-03 | T-FMT-002, T-SCT-001, T-SCT-002, T-CLS-006, T-TYP-003 |
| K-2.1.2 | feat | `format/` v2, section commands, limits in the answer schema | same | same |
| K-2.1.3 | test | `moveItem`, `possiblePlaces`, section delete and rename, `copyForm` | F-MOV-01, F-MOV-02, F-SEC-02, F-CPY-01 | T-MOV-001, T-MOV-002, T-MOV-005, T-MOV-006, T-SCT-003, T-CPY-001 |
| K-2.1.4 | feat | `editor/move.ts`, section commands, `copyForm` | same | same |
| K-2.1.5 | test | Type change table, losses, confirmation | F-TYP-01, F-TYP-02 | T-TYP-001, T-TYP-002, T-TYP-004 |
| K-2.1.6 | feat | `editor/typeChange.ts` | same | same |
| K-2.1.7 | test | History model: describe, diff, coalescing, retention, restore, generic recorder, `history` collection in the contract suite | F-HIS-01..03, F-HIS-05, F-RST-01, F-RST-02 | T-HIS-001, T-HIS-002, T-HIS-003, T-HIS-005, T-HIS-010, T-RST-001, T-RST-002 |
| K-2.1.8 | feat | `history/*`, collection `history` in the memory store | same | same |
| K-2.1.9 | test | Seeded generator, export, import, CSV, answer gate | F-IMP-01..04, F-CSV-01, F-CLS-01, F-CLS-02 | T-IMP-001..005, T-CSV-001..005, T-CLS-001, T-CLS-002, T-TEC-13, T-TEC-14, T-PERF-002 |
| K-2.1.10 | feat | `importExport.ts`, `csv.ts`, `answerGate.ts`, `testing/generate.ts` | same | same |
| K-2.1.11 | refactor | Split functions over 40 lines, exports in `index.ts`, coverage at or above 90 percent | none | none |

## Batch 2.2: Server, storage and device      Modules: server, web (backend folder only)

Covers: F-HIS-01, F-HIS-03, F-HIS-04, F-RST-01, F-CLS-01..03, F-CPY-01 (history entry), F-STO-05, NF-DATA-02, NF-API-02
Depends on: Batch 2.1

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-2.2.1 | test | History API, restore, gate in the answer route, delete removes history, openapi coverage | F-HIS-04, F-RST-01, F-CLS-01, F-CLS-02, NF-API-02 | T-HIS-004, T-HIS-006, T-HIS-009, T-RST-003, T-CLS-001..003, T-TEC-15, T-TEC-16 |
| K-2.2.2 | feat | Migration 0002 (both databases), stores, routes, gate, expected step 2 | same | same |
| K-2.2.3 | test | Device backend: IndexedDB bump, history, restore, gate, same results as the server | F-HIS-01, F-RST-01, F-CLS-01 | T-HIS-007, T-TEC-11, T-TEC-12 |
| K-2.2.4 | feat | `idb.ts`, `device.ts`, `http.ts`, `backend/types.ts` | same | same |

## Batch 2.3: Web      Modules: web

Covers: F-SEC-03, F-SEC-04, F-CPY-01, F-MOV-03..05, F-TYP-01..03, F-HIS-04..06, F-RST-01, F-PRV-01..03, F-IMP-01..02, F-CSV-01, F-QRC-01, F-CLS-03, F-A11Y-01
Depends on: Batch 2.2

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-2.3.1 | refactor | Split `Editor.tsx` into toolbar, list, panel, settings. No behaviour change, tests unchanged | none | existing |
| K-2.3.2 | test | `formpage/` from JSON alone, boundary test, Fill and preview on it | F-PRV-01..03 | T-PRV-001, T-PRV-002, T-PRV-003 |
| K-2.3.3 | feat | `formpage/`, `Fill.tsx` thin, preview | same | same |
| K-2.3.4 | test | Sections UI, copy, pick up and place, drag, type change dialog, focus inert | F-SEC-03, F-SEC-04, F-CPY-01, F-MOV-03..05, F-TYP-01..03, F-A11Y-01 | T-SCT-004, T-MOV-003, T-MOV-004, T-CPY-001, T-FOC-001 |
| K-2.3.5 | feat | Editor features above, styles | same | same |
| K-2.3.6 | test | History screens, import and export, CSV, QR, limits on the fill page | F-HIS-04..06, F-RST-01, F-IMP-01..04, F-CSV-01, F-QRC-01, F-CLS-03 | T-HIS-005, T-IMP-004, T-QRC-001, T-CLS-004 |
| K-2.3.7 | feat | History screen, import screen, Export CSV, `QrCode.tsx`, new package `uqr` (D-27) | same | same |

## Batch 2.4: End to end and close-out      Modules: e2e, docs

Covers: all, end to end
Depends on: Batch 2.3

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-2.4.1 | test | Playwright journeys J-11 to J-17, focus loop, axe on new screens, 720 px and focus rings | all | T-MOV-007..010, T-SCT-005, T-SCT-006, T-CPY-002, T-TYP-005, T-TYP-006, T-HIS-008, T-RST-004, T-IMP-006..008, T-CSV-006, T-QRC-002, T-CLS-005, T-CLS-007, T-FOC-002, T-FOC-003, T-LAY-003, T-LAY-004, T-A11Y-002, T-TEC-10, T-TEC-17 |
| K-2.4.2 | fix | Repairs that the first green run of these tests needs | as found | as found |
| K-2.4.3 | docs | `review.md` of Part 2, rules broken on purpose, LIFECYCLE.md, PROGRESS.md, this file | none | none |

K-2.4.1 and K-2.4.3 are written. The specs of K-2.4.1 were not run here (no browser can be installed), so K-2.4.2 waits for the first CI run of this branch. The result is kept in PROGRESS.md.

## Batch 2.6: Add question list and limits per question (add-on)      Modules: docs, core, web, server, e2e

Covers: F-ADD-01, F-ADD-02, F-LIM-01..05, F-TYP-04
Depends on: Batch 2.4

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-2.6.1 | docs | Rename to Single choice and Multiple choice, SPEC.md, UIUX.md, requirements, design, D-37 to D-41, openapi fields | all of the batch | none |
| K-2.6.2 | docs | Gherkin scenarios for the list, the limits and the type change | all of the batch | T-ADD-001..003, T-LIM-001..008 |
| K-2.6.3 | test | Failing tests: text limit rules, code point count, sentences, answer checker, type change, history words, export, `KINDS` completeness, list, fill page, Limits section | F-ADD-01, F-ADD-02, F-LIM-01..05, F-TYP-04 | T-ADD-001, T-ADD-002, T-LIM-001..007 |
| K-2.6.4 | feat | core: `textLimitProblem`, `codePoints`, `lengthProblem`, `setQuestionLimits`, type change losses, history words, export, validation | F-LIM-01..05, F-TYP-04 | T-LIM-001, T-LIM-002, T-LIM-004, T-LIM-006, T-LIM-007 |
| K-2.6.5 | feat | web: rename, `KINDS` with icon and help, Add question list, Limits section, fill hint and counter | F-ADD-01, F-ADD-02, F-LIM-01, F-LIM-02 | T-ADD-001, T-ADD-002, T-LIM-003, T-LIM-005 |
| K-2.6.6 | test | Playwright: list with axe, limits from editor to fill page, renamed words in the existing specs | F-ADD-01, F-LIM-01, F-LIM-02 | T-ADD-003, T-LIM-008 |
| K-2.6.7 | docs | PROGRESS.md, LIFECYCLE.md, the rows of this batch | none | none |

The specs of K-2.6.6 cannot be run here (no browser). The first CI run of the branch decides.

## Batch 2.7: Phone use fixes (add-on)      Modules: docs, core, web, e2e

Covers: F-MOV-04 R1, R6 to R8, F-FIL-07, F-QST-02 R5, F-FRM-04 R6, F-ANS-01, F-ANS-02, F-CLS-02, F-CSV-01 (words)
Depends on: Batch 2.6

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-2.7.1 | feat | Drag keeps the page still (list does not shrink, thin places, fixed bars), a drop counts 64 px above and below a place | F-MOV-04 | T-MOV-004, T-MOV-012 |
| K-2.7.2 | feat | Options in columns on the fill page | F-FIL-07 | T-FIL-009, T-LAY-005 |
| K-2.7.3 | feat | Placeholders for a new question and option, Publish names a question without a text | F-QST-02, F-FRM-04 | T-QST-013, T-FRM-013 |
| K-2.7.4 | feat | The designer reads "responses", a person who fills in reads "answer" (D-42) | F-ANS-01, F-ANS-02, F-CLS-02, F-CSV-01 | T-ANS-001, T-CSV-006, T-CLS-002 |
| K-2.7.6 | fix | Email rule of the HTML standard with an ending, Publish refuses a choice with fewer than 2 options with a text, mistakes under their fields, hostile text tests, licence check and secret scan in CI (D-43) | F-FRM-04 R7, F-FIL-02 R5 to R6, NF-SEC-11, NF-SUP-03 | T-FRM-014, T-INP-010, T-FIL-002, T-QST-013, T-SEC-010, T-SEC-011, T-A11Y-001 |
| K-2.7.5 | docs | Requirements, scenarios, design, D-42, SPEC.md, UIUX.md | all of the batch | none |

The Playwright specs of this batch (T-MOV-012, T-LAY-005, T-QST-013, T-FIL-002, T-SEC-010) run in the `e2e` job of CI. PROGRESS.md names what ran here.

## Rules that hold in every batch

- A test that fails for the named reason comes before the code. A test is never weakened, skipped or deleted, and CI is not edited to make a check pass.
- `openapi.yaml` is changed first and `packages/server/src/openapi.test.ts` stays in step. An operation that is marked `x-planned` in the contract is not yet served and is removed from that mark in the batch that serves it (K-2.2.2). The mark is a bridge for the documents-first order and is listed in PROGRESS.md until then.
- No screen shows the word "demo" or the words "Form Builder". No em dash in any written text.
