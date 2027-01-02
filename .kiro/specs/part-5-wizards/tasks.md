# Part 5: Long forms and wizards, tasks

Refers to `SPEC.md`. Order in each batch: failing tests (`test`), code (`feat`), documents (`docs`). Status is kept in PROGRESS.md. One branch, `part-5-wizards`.

## Batch 5.0: Documents and scenarios      Modules: docs

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-5.0.1 | docs | `requirements.md`, `design.md`, this file, `features/wizards.feature`, D-76 to D-87. Baseline: 2078 passed, 60 skipped, 106 files passed, 2 skipped | every F-ID of Part 5 |

## Batch 5.1: Format 4 and the tree      Modules: core, server, docs

Status: done (K-5.1.1 and K-5.1.2). Decisions D-88 to D-90. No database step is needed (D-90).

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-5.1.1 | test | Format 4 and its migration, `level`, the table of parents, limits of 20 Pages and 10 Stages, import refusals, `layout`, conditions on containers | F-FMT-01 to F-FMT-04, F-CND-09, F-LYT-01 |
| K-5.1.2 | feat | Types, migration, validation, limits, conditions, server limits, `openapi.yaml` | F-FMT-01 to F-FMT-04, F-CND-09 |

## Batch 5.2: Editor commands and the Wizard steps      Modules: core

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-5.2.1 | test | Add, rename, copy, move, delete Pages and Stages, change of layout both ways, split by Sections, the 50 Sections refusal, `wizard.ts` steps and counts, same response in every layout | F-EDT-01 to F-EDT-03, F-WIZ-01 to F-WIZ-03, F-TST-01 |
| K-5.2.2 | feat | `layout.ts`, `pages.ts`, `wizard.ts` | same |

## Batch 5.3: The fill page      Modules: web, server, e2e

Status: in part. Done: Wizard, Stages, saved progress, conditions on containers, the line of mistakes (D-91 to D-95, `wizard.ts` in core), and the declaration Page, the Page to check answers, information text and the closing Page (F-DCL-01, F-RVW-01, F-INF-01, D-96 to D-100, in core, server, web and `e2e/tests/wizards.spec.ts`). Open: load as you scroll, the timing of F-TST-02 and the attack tests on each layout.

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-5.3.1 | test | Wizard, saved progress, line of mistakes, load as you scroll, print, keyboard, one response, the review Page, the closing Page, a real click | F-LYT-02, F-LOD-01 to F-LOD-05, F-WIZ-01 to F-WIZ-05, F-STG-01, F-MSG-01, F-MSG-02, F-RVW-01, F-INF-01, F-TST-02 to F-TST-04 |
| K-5.3.2 | feat | The screens and the storage of progress | same |

## Batch 5.4: Designer screens      Modules: web, e2e

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-5.4.1 | test | Layout choice, the suggestion from 30 questions, Pages and Stages in the outline, Preview in the layout, declaration, information text, closing text | F-LYT-01, F-LYT-03, F-EDT-01 to F-EDT-04, F-DCL-01, F-INF-01 |
| K-5.4.2 | feat | The editor screens | same |

## Batch 5.5: Toolbar and icons      Modules: web, e2e, docs

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-5.5.1 | test | One line at 320 px, targets of 44 px, a name for each icon alone, the new names in every screen and test, More | F-TLB-01 to F-TLB-05 |
| K-5.5.2 | feat | `Icon.tsx`, the toolbar, the renames. UIUX.md gets the icon list | F-TLB-01 to F-TLB-05 |

## Batch 5.6: Inputs panel and the + places      Modules: web, e2e

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-5.6.1 | test | Drop into each kind of place, + at each place, Undo, keyboard only, 320 px, axe | F-PAL-01 to F-PAL-04 |
| K-5.6.2 | feat | The panel, the places, the + | F-PAL-01 to F-PAL-04 |

## Batch 5.7: Country and half stars      Modules: core, web, server, e2e, docs

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-5.7.1 | test | Country without the code, half stars: switch, taps, keys, server, CSV, overview, a form of format 3 | F-ADR-01, F-RAT-01 to F-RAT-05 |
| K-5.7.2 | feat | The country field, `halfStars` | same |
| K-5.7.3 | docs | SPEC.md, UIUX.md, SECURITY.md, LIFECYCLE.md, RUNNING.md, PROGRESS.md, this folder. The owner's check of the phone (open) | every F-ID of Part 5 |
