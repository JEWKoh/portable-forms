# Part 1: Start to end, tasks

Refers to `SPEC.md`. One pull request holds the whole Part. Inside a batch the order is: scenarios, failing tests (`test` commit), code (`feat` commit), clean-up (`refactor`). A commit scope is the module: `docs`, `core`, `server`, `web`, `e2e`, `ci`, `repo`.

## Batch 1.1: Documents, skeleton, CI      Modules: docs, repo, ci

Covers: none (no behaviour yet)
Depends on: none

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-1.1.1 | docs | SPEC.md and DECISIONS.md | all | none |
| K-1.1.2 | docs | UIUX.md and SECURITY.md | all | none |
| K-1.1.3 | docs | openapi.yaml | F-FRM-01..06, F-ANS-01..02, F-FIL-01..06 | none |
| K-1.1.4 | docs | requirements, design and tasks of Part 1 | all | all planned |
| K-1.1.5 | docs | Gherkin scenarios, one file per area | all | none |
| K-1.1.6 | chore | Workspaces, TypeScript, ESLint, Vitest, one trivial test per package | none | none |
| K-1.1.7 | ci | One workflow: check, db-tests, e2e, pages | NF-SUP-01, F-STO-06 | T-SUP-001 |
| K-1.1.8 | docs | LIFECYCLE.md and PROGRESS.md | none | none |

## Batch 1.2: Core      Modules: core

Covers: F-QST-01..07, F-CND-01..04, F-CND-07, F-FRM-04 (rules), F-STO-03 (memory store), F-STO-04
Depends on: Batch 1.1

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-1.2.1 | test | Format, conversion and editing commands with undo | F-QST-01..07, F-STO-04 | T-QST-001..009, T-STO-004 |
| K-1.2.2 | feat | Format, conversion, commands, undo, limits | F-QST-01..07, F-STO-04 | same |
| K-1.2.3 | test | Conditions, evaluation, hidden rules | F-CND-01..03, F-CND-06 | T-CND-001..003, T-CND-007 |
| K-1.2.4 | feat | Condition evaluation and broken-condition finder | F-CND-01..03, F-CND-06 | same |
| K-1.2.5 | test | Publish rules, data names, schema generation, answer check | F-FRM-04, F-CND-07 | T-FRM-010, T-CND-009, T-CND-010 |
| K-1.2.6 | feat | Publish function, schema, answer check with @cfworker/json-schema | F-FRM-04, F-CND-07 | same |
| K-1.2.7 | test | Store contract suite and memory store | F-STO-03 | T-STO-003, T-DATA-001 |
| K-1.2.8 | feat | Store contract types and memory store | F-STO-03 | same |

## Batch 1.3: Server and stores      Modules: server

Covers: F-FRM-01..06, F-FIL-01, F-FIL-04..06, F-ANS-01..02, F-CND-03, F-STO-01, F-STO-04, F-STO-05, NF-SEC-01..06, NF-API-01
Depends on: Batch 1.2

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-1.3.1 | test | API tests on the memory store: forms, publish, close, delete | F-FRM-01..06, F-QST-07 | T-FRM-001..009, T-QST-009 |
| K-1.3.2 | feat | Fastify app, forms endpoints, problem shape | same | same |
| K-1.3.3 | test | Public form, answers, hidden answers, versions, list, delete | F-FIL-01, F-FIL-04..06, F-ANS-01..02, F-CND-03 | T-FIL-005..008, T-CND-004, T-ANS-001..003 |
| K-1.3.4 | feat | Public and answer endpoints | same | same |
| K-1.3.5 | test | Security tests: host, origin, shape, NUL, size, rate, logs, headers, loopback | NF-SEC-01..06 | T-SEC-001..008 |
| K-1.3.6 | feat | Guards, limits, headers, memory file serving, settings | NF-SEC-01..06 | same |
| K-1.3.7 | test | OpenAPI response check and format refusal | NF-API-01, F-STO-04 | T-API-001, T-STO-005 |
| K-1.3.8 | feat | Make responses match the contract | NF-API-01, F-STO-04 | same |
| K-1.3.9 | test | Contract suite on PostgreSQL and MongoDB, migrate and start check | F-STO-01, F-STO-03, F-STO-05 | T-STO-001, T-STO-006, T-STO-007 |
| K-1.3.10 | feat | PostgreSQL store, MongoDB store, migrate command, step check | same | same |

## Batch 1.4: Web      Modules: web

Covers: F-FRM-01..06, F-QST-08, F-LAY-01, F-CND-04..06, F-FIL-01..03, F-ANS-01..02, F-STO-02, NF-PERF-01
Depends on: Batch 1.3 (API), Batch 1.2 (core)

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-1.4.1 | test | Autosave and save states | F-QST-08 | T-QST-010..012 |
| K-1.4.2 | feat | Store client (server and device modes), autosave hook | F-QST-08, F-STO-02 | same |
| K-1.4.3 | test | Editor cues and fill page behaviour | F-CND-04, F-CND-05, NF-PERF-01 | T-CND-005, T-CND-006, T-PERF-001 |
| K-1.4.4 | feat | Forms list, editor, question screen, layout by width | F-FRM-01..06, F-LAY-01, F-CND-05 | same |
| K-1.4.5 | feat | Fill page with all mistakes, kept input, repeat send | F-FIL-01..03, F-CND-04, NF-PERF-01 | same |
| K-1.4.6 | feat | Answers screen and delete | F-ANS-01..02 | none until 1.5 |

## Batch 1.5: End to end and release      Modules: e2e, docs, ci

Covers: journeys J-1..J-10, F-LAY-01, F-FIL-01..03, F-CND-06, F-STO-02, F-STO-06, NF-A11Y-01
Depends on: Batch 1.4

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-1.5.1 | test | Playwright journeys in Chromium and WebKit, phone and desktop, axe | F-LAY-01, F-FIL-01..03, F-CND-06, F-STO-02, NF-A11Y-01 | T-LAY-001..002, T-FIL-001..004, T-CND-008, T-STO-002, T-A11Y-001 |
| K-1.5.2 | fix | Fix what the e2e tests find | same | same |
| K-1.5.3 | docs | README to the house standard, LIFECYCLE.md and PROGRESS.md | none | none |
| K-1.5.4 | docs | Senior review of the Part, with three rules broken on purpose | all | none |

## Batch 1.6: Fixes after review v3      Modules: core, server, web, docs

Covers: F-FRM-04 R4..R5, F-QST-02 R2..R4, F-CND-01 R4
Depends on: Batch 1.5

| Task | Commit type | Description | F-IDs | T-IDs |
|---|---|---|---|---|
| K-1.6.1 | docs | Frozen names, option values and "none of" in SPEC, DECISIONS (D-21), openapi, specs and features | F-FRM-04, F-QST-02, F-CND-01 | none |
| K-1.6.2 | test | Failing tests in the core for the four findings | F-FRM-04, F-QST-02, F-CND-01 | T-QST-010..012, T-CND-011 |
| K-1.6.3 | fix | Core: frozenNames, option values, "none of" waits for an answer | same | same |
| K-1.6.4 | test | Failing tests for store-owned frozenNames on the server and the device, option values in answers and screens | F-FRM-04, F-QST-02 | T-FRM-004, T-ANS-001, T-FIL-001, T-API-001 |
| K-1.6.5 | fix | Server and device: the store owns frozenNames, a save checks them and reads no version, frozenNameProblemsOf removed | same | same |
| K-1.6.6 | docs | Phone layout rules in UIUX, tasks for this batch | F-FRM-01 | none |
| K-1.6.7 | test | Failing style and row tests for the phone layout, e2e tests that press Cancel, undo in two steps and use option values | F-FRM-01 | T-A11Y-001, T-E2E-07 |
| K-1.6.8 | fix | Phone layout: number and label on one line, tag never wraps, 44 px move buttons, one-line Copy link, space above Delete | same | same |
| K-1.6.9 | docs | PROGRESS.md: real date, PR #1, fixed findings removed | none | none |
