# Part 4: Scan a paper form, tasks

Refers to `SPEC.md`. Order in each batch: failing tests (`test`), code (`feat`), documents (`docs`). Status is kept in PROGRESS.md.

## Batch 4.0: The scan check      Modules: web, e2e, docs

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-4.0.1 | test | Commit 8e0b526: scenarios and failing tests T-SCN-001 to T-SCN-006 | F-SCN-06 |
| K-4.0.2 | feat | Commit 54189f0: the scan check page, the closed frame, the policies, `fetch-opencv.mjs`, the CI steps (D-55, D-72) | F-SCN-06 |
| K-4.0.3 | docs | SPEC.md, this folder, D-72, SECURITY.md, LIFECYCLE.md, PROGRESS.md | F-SCN-06 |
| K-4.0.4 | check | The owner ran the scan check on an iPhone 16 Pro Max on 2 January 2027: nine runs, no crash | F-SCN-06 |

## Batch 4.1: The scan      Modules: core, web, server, e2e, docs

One branch, `part-4-scan`.

| Task | Type | Description | F-IDs |
|---|---|---|---|
| K-4.1.1 | test | The test forms and the failing tests T-SCN-001 to T-SCN-019, T-SUG-003 and T-SUG-004. The tests of the scan check page that ask the same of the new page are rewritten for it | F-SCN-01 to F-SCN-09, F-SUG-02 |
| K-4.1.2 | feat | The rules, the review, the page, the policies of the server, "Let the browser fill this in". The scan check page is removed | F-SCN-01 to F-SCN-09, F-SUG-02 |
| K-4.1.3 | docs | SPEC.md, this folder, D-73 to D-75, SECURITY.md, UIUX.md, RUNNING.md, LIFECYCLE.md, PROGRESS.md | F-SCN-01 to F-SCN-09 |
| K-4.1.4 | check | The owner scans a paper form on an iPhone (open) | F-SCN-07 to F-SCN-09 |
