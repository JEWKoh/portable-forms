# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-02 |
| Done | Parts 1 to 3 and the scan check of Part 4 (pull request #10, merged at 4c7ee4f). The owner ran it nine times on an iPhone 16 Pro Max without a crash |
| Now | Branch part-5-wizards: format 4 is done (batch 5.1). Filling in is built: Wizard, Stages saved on the device, conditions on Pages, Stages and Sections, the line "N answers need checking". Review, closing, load as you scroll and the editor are next |
| Branch | part-5-wizards |
| Next | Part 5: the Page to check answers, information text and closing Page, layout choice and load as you scroll, then the editor. The owner still decides the rows of D-66 that stay as built (D-78 removes only the count of mistakes) |
| Verified | At 639dd52: typecheck, lint, build with and without PF_SCAN=1, npm test (2078 passed, 60 skipped, 106 files passed, 2 skipped), licences (321 packages), audit (0 vulnerabilities), fetch-opencv. The lifecycle and progress checks are run before the docs commit |
| Not run | The Chromium and WebKit browser tests with PF_SCAN=1 (the sandbox has no browser and blocks its download; CI runs them), PostgreSQL and MongoDB tests, gitleaks, a scan of real paper, the owner's iPhone check |
| Blocked by | none |

## Open findings

- Optional: drag with a finger has a jsdom test and Chromium e2e tests (T-MOV-011, T-MOV-012). WebKit is not covered, because Playwright cannot send a moving touch there. The Move and Up and Down buttons do the same
- Optional: "Show more" of the history and the web half of T-PERF-002 (redraws with sections) have no test in a browser or at scale
- Optional: the CSV is built in browser memory from all pages of responses. Only the limit of 10,000 responses bounds it. Also, `device.ts` repeats the order of steps of the server routes
- Optional: two publishes at the same revision can overwrite `publishedAt` of the version (`previous-review.md`)
- Optional: `GET /api/forms` and the public form read and answer POST read stored answers up to `maxAnswers` to count them (round 2 of review.md, item 3). A count query in the store would fix it
- Optional: limit races (retry of an answer id during the over-limit delete, MongoDB order across processes), no counter of failed history writes on the device, unchecked e2e locators: see round 2 of review.md
- Optional: carried from Part 1: no migration of data before D-21, no queue of unsent answers, the rate limit counts per client address, three smaller items in the Part 1 review
- Optional: the range of a number and the length of a phone number are checked by code, not by the JSON Schema (`x-min`, `x-max`, D-45, D-51). The server is looser than the page for a shared calling code (+1, +44).
- Optional: the overview reads every response page by page each time the Answers screen opens, and a finger cannot drag a ranking in every browser (the buttons do the same). The calendar has English names only for its buttons, and month and weekday names follow the language of the browser
- Optional: when Part 5 block B is built, check that the toolbar (F-TLB-01) fits one line at 320 px with 44 px targets, and decide which actions are form actions and which are question actions (F-TLB-02, D-70)
