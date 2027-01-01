# Part 3: All other inputs without files, tasks

Refers to `SPEC.md`. One branch `part-3a-simple-inputs` and one pull request hold the whole Part. The branch keeps its name although it holds 3A and 3B. Order inside a batch: scenarios, failing tests (`test`), code (`feat`), clean-up (`refactor`). Status is kept in PROGRESS.md. Batches 3.0 to 3.5 are done: the simple inputs (3A) and the other inputs with the overview (3B). Batch 3.6 adds the phone with a country and the address to the same branch. Batch 3.6 is done (K-3.6.1 to K-3.6.7). The label suggestion of SPEC.md Part 4 ("Mobile", "Address") is left to Part 4.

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

## Batch 3.6: Phone with a country and address      Modules: docs, core, server, web, e2e

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-3.6.1 | docs | Baseline (`npm run check` green), SPEC.md, UIUX.md, D-51, D-52, SECURITY.md, `openapi.yaml`, requirements, design, tasks, scenarios in `features/inputs-simple.feature` and `features/inputs-address.feature` | F-INP-15, F-INP-16 |
| K-3.6.2 | test | Phone handler tables with the package, pattern `^\+[0-9]{7,15}$`, the address handler for both kinds, schema equality, the widened answer type | F-INP-01, F-INP-15, F-INP-16 |
| K-3.6.3 | feat | `libphonenumber-js` in core, phone and address handlers, `country` and `addressKind` in the format, type change rows, history words, JSON file, CSV columns, conditions, overview, server size limits | F-INP-15, F-INP-16, F-TYP-04, F-CSV-02 |
| K-3.6.4 | test | Web: country field, number paste, address groups, Limits fields, Add question rows, Answers screen | F-INP-15, F-INP-16, F-ADD-03 |
| K-3.6.5 | feat | Web code for the tests of K-3.6.4 | same |
| K-3.6.6 | test | e2e in both modes with axe, T-SEC-010 and T-SEC-011 for both inputs, three rules broken on purpose | F-ATK-01 |
| K-3.6.7 | docs | LIFECYCLE and PROGRESS, web size growth (script +138,240 bytes raw, +35,324 gzip; style sheet +316 raw, +65 gzip) | none |

## Batch 3.7: Mistakes when a field is left      Modules: docs, core, web, e2e

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-3.7.1 | docs | SPEC.md, UIUX.md, D-53, requirements, design, scenarios in `features/questions.feature` | F-QST-09 |
| K-3.7.2 | test | Failing tests: core `unfinishedFields`, panel and Editor tests, e2e T-QST-015 to T-QST-020; T-QST-013 reaches the unfinished question by a reload | F-QST-09 |
| K-3.7.3 | feat | `unfinishedFields` in core, `visited` in `Editor.tsx`, marks and the reserved place in `QuestionPanel.tsx`, Back that waits, rows | F-QST-09 |
| K-3.7.4 | docs | PROGRESS.md | none |
