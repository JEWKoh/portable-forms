# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-02 |
| Done | Part 3 documents, and batches 3.1 and 3.2: phone, web address, number, yes/no, dropdown, star rating and "I agree" in core, server, web and device, format 3, split counter, suggestion, type changes, Limits, attack tests. Carried items of the Part 2 review are fixed |
| Now | Part 3 batch 3.3: the other inputs (slider, range slider, date, date range, time, date and time, ranking) and the overview of answers per question |
| Branch | part-3a-simple-inputs (holds all of Part 3, name kept on purpose) |
| Next | Part 3 batches 3.3 to 3.5, then Part 4 |
| Verified | At 173e59b: `npm run check` green (1428 tests passed, 60 skipped). e2e in Chromium, phone and desktop, both modes: 145 passed, 1 skipped, axe included. Three rules broken on purpose, a test failed each time |
| Not run | CI on the new commit, PostgreSQL and MongoDB tests (no container runtime), WebKit (not installed), restart.spec.ts, the iPhone check. Chromium here is build 1232, linked under the name Playwright 1.66.1 asks for |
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
- Optional: the range of a number is checked by code and only annotated in the JSON Schema (`x-min`, `x-max`, D-45), so a client that uses the schema alone does not check it
