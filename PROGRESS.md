# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-02 |
| Done | Parts 1 to 3 and the scan check of Part 4 (pull request #10, merged at 4c7ee4f) and the Part 4 scan pull request #11 is merged (b845458). The owner ran it nine times on an iPhone 16 Pro Max without a crash |
| Now | Branch part-5-wizards: format 4, the Wizard and now batch 3 are built: the declaration Page, the Page to check answers, information text and the closing Page (D-96 to D-100). Load as you scroll and the editor screens are next |
| Branch | part-5-wizards |
| Next | Part 5 batch 4: layout choice and load as you scroll (F-LYT, F-LOD), then the editor screens (also for these parts), toolbar, panel, country and half stars. The owner still decides the rows of D-66 that stay as built (D-78 removes only the count of mistakes) |
| Verified | At dab02b6: typecheck, lint, build with and without PF_SCAN=1, device build, npm test (2384 passed, 64 skipped, 123 files passed, 2 skipped), lifecycle, progress and licences checks, audit (0 vulnerabilities) |
| Not run | The Chromium and WebKit browser tests with PF_SCAN=1 and the new tests of batch 3 in `e2e/tests/wizards.spec.ts` (no browser in the sandbox, CI runs them), PostgreSQL and MongoDB tests, gitleaks, a scan of real paper, the owner's iPhone check |
| Blocked by | none |

## Open findings

- Optional: drag with a finger has a jsdom test and Chromium e2e tests (T-MOV-011, T-MOV-012). WebKit is not covered, because Playwright cannot send a moving touch there. The Move and Up and Down buttons do the same
- Optional: "Show more" of the history and the web half of T-PERF-002 (redraws with sections) have no test in a browser or at scale
- Optional: the CSV is built in browser memory from all pages of responses. Only the limit of 10,000 responses bounds it. Also, `device.ts` repeats the order of steps of the server routes
- Optional: `GET /api/forms` and the public form read and answer POST read stored answers up to `maxAnswers` to count them (round 2 of review.md, item 3). A count query in the store would fix it
- Optional: limit races (retry of an answer id during the over-limit delete, MongoDB order across processes), no counter of failed history writes on the device, unchecked e2e locators: see round 2 of review.md
- Optional: carried from Part 1: no migration of data before D-21, no queue of unsent answers, the rate limit counts per client address, two publishes at one revision can overwrite `publishedAt`, see the Part 1 review
- Optional: the range of a number and the length of a phone number are checked by code, not by the JSON Schema (`x-min`, `x-max`, D-45, D-51). The server is looser than the page for a shared calling code (+1, +44).
- Optional: the overview reads every response page by page each time the Answers screen opens, and a finger cannot drag a ranking in every browser (the buttons do the same). The calendar has English names only for its buttons, and month and weekday names follow the language of the browser
- Optional: when Part 5 block B is built, check that the toolbar (F-TLB-01) fits one line at 320 px with 44 px targets, and decide which actions are form actions and which are question actions (F-TLB-02, D-70)
- Required: scan of a dense paper form. On 2 January 2027 the owner scanned one with an iPhone 16 Pro Max. The paper was not cut out, and 55 of the 63 questions found needed a check. It is fixed in a later change, not here
