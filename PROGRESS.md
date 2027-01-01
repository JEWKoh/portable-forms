# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-01 |
| Done | Part 1 merged (CI run 53130212022 green). Part 2 batch 2.0: review of Part 1, requirements, design, tasks, scenarios, openapi, UIUX, DECISIONS D-22 to D-32, SECURITY, one Critical fix |
| Now | Part 2 on branch part-2-full-editor. Documents and the review fix are done, no Part 2 feature code exists yet. Next batch is 2.1 Core |
| Branch | part-2-full-editor |
| Next | Batch 2.1 core (format 2, move, type change, history, import, CSV, answer gate), then server and device, web, end to end |
| Verified | Typecheck, lint, 458 tests passed and 51 skipped, both check scripts at dfc6818. Later commits change documents only |
| Not run | Playwright (browsers cannot be downloaded here), PostgreSQL and MongoDB tests (no database can start here), CI of this branch, the iPhone check of the Pages address |
| Blocked by | none |

## Open findings

- Required: layout at 720 px and focus rings are unchecked in a real browser (batch 2.4). Axe and the 44 px buttons passed in CI for Part 1
- Required: the history operations in openapi.yaml carry `x-planned` and are not served. Batch 2.2 removes the mark, see `tasks.md`
- Optional: no migration of data stored before D-21 (Part 1 was unreleased). Recreate such forms and answers
- Optional: answers are not queued for automatic sending when the connection returns
- Optional: the rate limit counts per client address, so one proxy means one shared counter
- Optional: two publishes at the same revision can overwrite `publishedAt` of the version, see `.kiro/specs/part-2-full-editor/previous-review.md`
- Optional: `GET /api/forms` reads all answers of each listed form to count them (250 store calls for 25 forms of 10,000 answers)
- Optional: `device.ts` repeats the order of steps of the server routes. Part 2 puts history and the answer gate in core for both
- Nit: `Editor.tsx` has 425 lines. It is split first in batch 2.3 (K-2.3.1)
- Optional: three smaller Part 1 items (CSS tests guard rules only, T-E2E-07 needs two undos, one shared dist folder) are in `.kiro/specs/part-1-start-to-end/review.md`
