# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-04 |
| Done | Part 3 complete, 20 inputs in core, server, web and device. Batch 3.6 added the phone with a searchable country (libphonenumber-js, stored as +E164) and the address (Singapore or any country) |
| Now | Part 3 is complete on this branch. Waiting for review and CI |
| Branch | part-3a-simple-inputs (holds all of Part 3, name kept on purpose) |
| Next | Part 4 |
| Verified | At 8f7cf38: `npm run check` green (1947 passed, 60 skipped). e2e Chromium, both modes, 173 passed, 1 skipped, axe included. Phone length check and address all-or-nothing broken on purpose, tests failed. Web size in D-51 |
| Not run | CI on the new commit, PostgreSQL and MongoDB tests (no container runtime), WebKit, restart.spec.ts, the iPhone check. Chromium here is build 1232, linked under the name Playwright 1.66.1 asks for |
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
- Optional: the range of a number and the length of a phone number are checked by code, not by the JSON Schema (`x-min`, `x-max`, D-45, D-51). The server is looser than the page for a shared calling code (+1, +44). The Part 4 label suggestion ("Mobile", "Address") is not built
- Optional: the overview reads every response page by page each time the Answers screen opens, and a finger cannot drag a ranking in every browser (the buttons do the same). The calendar has English names only for its buttons, and month and weekday names follow the language of the browser
