# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-02 |
| Done | Part 2 batches 2.1 to 2.4 are written: format 2, sections, move, type change, history, restore, import and export, CSV, QR code, closing date and answer limit, e2e specs, review.md with rules broken on purpose |
| Now | Part 2 on branch part-2-full-editor waits for the CI run of this branch (e2e and db-tests jobs). Repairs that the run needs are batch 2.4 task K-2.4.2. Then the pull request can be merged |
| Branch | part-2-full-editor |
| Next | Part 3: all other inputs (and more rows in the type change table) |
| Verified | Typecheck, lint, both builds, 912 tests passed and 60 skipped, audit (no high), both check scripts at ea4511b. Later commits change documents only |
| Not run | Playwright specs of batch 2.4 (no browser, one install try failed), PostgreSQL and MongoDB tests (migration 0002, T-TEC-10 to T-TEC-12), CI of this branch, drag with a finger, QR code with a camera, the iPhone check |
| Blocked by | none |

## Open findings

- Required: layout at 720 px (T-LAY-003), focus rings (T-FOC-003) and axe on the screens of Part 2 (T-A11Y-002) have e2e specs that were never run in a browser. Close when the CI e2e job is green, and fix what it finds
- Optional: drag with a finger (hold of 400 ms) has a jsdom test only. The Move and Up and Down buttons do the same
- Optional: "Show more" of the history and the web half of T-PERF-002 (redraws with sections) have no test in a browser or at scale
- Optional: the CSV is built in browser memory from all pages of answers. Only the limit of 10,000 answers bounds it
- Optional: two publishes at the same revision can overwrite `publishedAt` of the version (`previous-review.md`)
- Optional: `GET /api/forms` and the public form read and answer POST read stored answers up to `maxAnswers` to count them (round 2 of review.md, item 3). A count query in the store would fix it
- Optional: limit races (retry of an answer id during the over-limit delete, MongoDB order across processes), no counter of failed history writes on the device, unchecked e2e locators: see round 2 of review.md
- Optional: `device.ts` repeats the order of steps of the server routes
- Optional: carried from Part 1: no migration of data before D-21, no queue of unsent answers, the rate limit counts per client address, three smaller items in the Part 1 review
- Nit: `useCommands.ts` holds moves, sections, copy and settings. Split it when Part 3 adds a fourth kind of command
