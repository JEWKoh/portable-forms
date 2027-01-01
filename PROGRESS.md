# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-01 |
| Done | Part 2 batches 2.1 to 2.6 and the hardening (D-37 to D-44). Typed text that starts like a placeholder keeps every letter (T-QST-014, D-44). Secret-scan job green on the pull request (L-SEC-01 done). CI was green on 939c4e1 |
| Now | Waits for CI on the pull request (phone use fixes, T-QST-014, D-44). Part 3A has not been started |
| Branch | fix-phone-use (from main 5cb5a47) |
| Next | Part 3: all other inputs (and more rows in the type change table) |
| Verified | Typecheck, lint, both builds, 1088 tests passed and 60 skipped, both check scripts, e2e in Chromium phone and desktop (127 passed, 7 skipped) with T-QST-014. T-QST-014 fails without the QuestionPanel.tsx change and passes with it. CI at 939c4e1: test, db-tests, e2e, secret-scan green |
| Not run | CI on the new commit, PostgreSQL and MongoDB tests (no container runtime here), e2e in WebKit (no WebKit browser here), restart.spec.ts (needs PostgreSQL), finger drag in WebKit, QR code with a camera, the iPhone check |
| Blocked by | none |

## Open findings

- Optional: drag with a finger has a jsdom test and Chromium e2e tests (T-MOV-011, T-MOV-012). WebKit is not covered, because Playwright cannot send a moving touch there. The Move and Up and Down buttons do the same
- Optional: "Show more" of the history and the web half of T-PERF-002 (redraws with sections) have no test in a browser or at scale
- Optional: the CSV is built in browser memory from all pages of responses. Only the limit of 10,000 responses bounds it
- Optional: two publishes at the same revision can overwrite `publishedAt` of the version (`previous-review.md`)
- Optional: `GET /api/forms` and the public form read and answer POST read stored answers up to `maxAnswers` to count them (round 2 of review.md, item 3). A count query in the store would fix it
- Optional: limit races (retry of an answer id during the over-limit delete, MongoDB order across processes), no counter of failed history writes on the device, unchecked e2e locators: see round 2 of review.md
- Optional: `device.ts` repeats the order of steps of the server routes
- Optional: carried from Part 1: no migration of data before D-21, no queue of unsent answers, the rate limit counts per client address, three smaller items in the Part 1 review
- Nit: `useCommands.ts` holds moves, sections, copy and settings. Split it when Part 3 adds a fourth kind of command
