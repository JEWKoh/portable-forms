# Part 3: All other inputs without files, tasks

Refers to `SPEC.md`. One branch `part-3a-simple-inputs` and one pull request hold the whole Part. The branch keeps its name although it holds 3A and 3B. Order inside a batch: scenarios, failing tests (`test`), code (`feat`), clean-up (`refactor`). Status is kept in PROGRESS.md. Batches 3.0 to 3.5 are done: the simple inputs (3A) and the other inputs with the overview (3B).

## Batch 3.0: Baseline, review, documents, scenarios      Modules: docs

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-3.0.1 | docs | Baseline (1088 tests passed, 60 skipped), review of Part 2, open findings | none |
| K-3.0.2 | docs | SPEC.md Part 3, Part 2 texts for the split counter | F-LIM-07 |
| K-3.0.3 | docs | requirements, design, tasks | all |
| K-3.0.4 | docs | Scenarios in `features/inputs-simple.feature` and `features/inputs-more.feature` | all |

## Batch 3.1: Simple inputs in core and server      Modules: core, server

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-3.1.1 | test | Handler tables for phone, url, number, yesNo, dropdown, rating, agree, and schema equality | F-INP-01 to 07 |
| K-3.1.2 | feat | Handlers, `INPUT_TYPES`, format 3, limits, JSON Schema, type change rows, suggestion, history words, JSON file, CSV, conditions | F-INP-01 to 07, F-SUG-01, F-TYP-04 |
| K-3.1.3 | feat | `openapi.yaml`, server tests, T-SEC-011 for the new inputs | F-ATK-01 |

## Batch 3.2: Simple inputs in the web      Modules: web, e2e

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-3.2.1 | test | Counter split, new kinds, fields, Limits | F-LIM-07, F-LIM-08, F-ADD-03 |
| K-3.2.2 | feat | Counter split, `kinds.tsx` rows, fill controls, number reading, Limits fields, suggestion | same |
| K-3.2.3 | test | e2e of the simple inputs, T-SEC-010, axe | F-ATK-01 |

## Batch 3.3: Other inputs in core and server      Modules: core, server

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-3.3.1 | test | Handler tables for slider, range slider, date, date range, time, datetime, ranking | F-INP-08 to 14 |
| K-3.3.2 | feat | Handlers and the same wiring as K-3.1.2, exact decimal helper, date helpers | F-INP-08 to 14 |
| K-3.3.3 | feat | `overviewOf`, `openapi.yaml`, server tests | F-OVW-01 |

## Batch 3.4: Other inputs in the web      Modules: web, e2e

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-3.4.1 | test | Controls, calendar, ranking by buttons and drag | F-INP-08 to 14 |
| K-3.4.2 | feat | Controls, calendar, ranking, the Answers overview | same, F-OVW-01 |
| K-3.4.3 | test | e2e and axe of the other inputs, attack tests | F-ATK-01 |

## Batch 3.5: Close      Modules: docs

| Task | Type | Description |
|---|---|---|
| K-3.5.1 | docs | DECISIONS D-45 on, SECURITY threats, LIFECYCLE rows, UIUX, PROGRESS |
| K-3.5.2 | test | Three rules broken on purpose, a test fails, restored |
