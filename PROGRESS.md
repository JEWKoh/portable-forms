# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-01 |
| Done | Part 3 documents: SPEC.md (one Part 3, 19 inputs, split counter), .kiro/specs/part-3-inputs/, scenarios in features/inputs-simple.feature and inputs-more.feature. Review of Part 2 found no Critical or Required item |
| Now | Part 3 batch 3.1: failing tests and core handlers for the simple inputs. No input code is written yet |
| Branch | part-3a-simple-inputs (holds all of Part 3, name kept on purpose) |
| Next | Part 3 code (3.1 to 3.5), then Part 4 |
| Verified | Baseline at 993d79f, Part 3 documents added: typecheck, lint, builds, 1088 tests passed and 60 skipped, both check scripts. No e2e or CI run yet for Part 3 |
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
- Required: built in Part 3 (design.md section 6): `csv.ts` names `checkboxes` in shared code, the `pattern` message names an email, and `useCommands.ts` is split before a fourth kind of command is added
