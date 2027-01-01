# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-01 |
| Done | Part 2 batches 2.1 to 2.6: sections, move, type change, history, import and export, CSV, QR code, closing date, answer limit, Add question list, Single and Multiple choice names, limits per question (D-37 to D-41). CI run 53142343026 was green for the commits up to 7491a95 only |
| Now | Waits for the CI run of the new commits (batch 2.6) on pull request 2. The new and changed e2e specs (T-LAY-003, T-FOC-003, T-A11Y-002 and limits.spec.ts) were edited after run 53142343026 and have not run in a browser. Then the pull request can be merged |
| Branch | part-2-full-editor |
| Next | Part 3: all other inputs (and more rows in the type change table) |
| Verified | Typecheck, lint, both builds, 1074 tests passed and 60 skipped (the 60 are PostgreSQL and MongoDB tests, run by CI), both check scripts at b630d85. Later commits change documents only |
| Not run | T-LAY-003, T-FOC-003, T-A11Y-002 in their edited form and the new Playwright specs of batch 2.6 (no browser here), CI after 7491a95, drag with a finger, QR code with a camera, the iPhone check |
| Blocked by | none |

## Open findings

- Optional: drag with a finger (hold of 400 ms) has a jsdom test only. The Move and Up and Down buttons do the same
- Optional: "Show more" of the history and the web half of T-PERF-002 (redraws with sections) have no test in a browser or at scale
- Optional: the CSV is built in browser memory from all pages of answers. Only the limit of 10,000 answers bounds it
- Optional: two publishes at the same revision can overwrite `publishedAt` of the version (`previous-review.md`)
- Optional: `GET /api/forms` and the public form read and answer POST read stored answers up to `maxAnswers` to count them (round 2 of review.md, item 3). A count query in the store would fix it
- Optional: limit races (retry of an answer id during the over-limit delete, MongoDB order across processes), no counter of failed history writes on the device, unchecked e2e locators: see round 2 of review.md
- Optional: `device.ts` repeats the order of steps of the server routes
- Optional: carried from Part 1: no migration of data before D-21, no queue of unsent answers, the rate limit counts per client address, three smaller items in the Part 1 review
- Nit: `useCommands.ts` holds moves, sections, copy and settings. Split it when Part 3 adds a fourth kind of command
