# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-02 |
| Done | Part 3 complete, 20 inputs. One look for all inputs and short mistakes of 5 to 12 words (D-68, code at faee9a5, documents and features after it). Slider with a grey thumb and numbers above the thumbs (D-67 corrected). Phone in one row |
| Now | Branch inputs-look: the new look is built and documented. The look ran in Chromium (phone and desktop). Waiting for WebKit, the iPhone check of the look, then review and CI |
| Branch | inputs-look |
| Next | Part 4. Form guidance of forms.md 3.1.0 applies from Part 4 (D-57 to D-66, SPEC.md). The open choices are D-62 and D-66 |
| Verified | At faee9a5: typecheck, lint, build, device build, npm test (2001 passed, 60 skipped database tests), check-lifecycle, check-progress, check-licences (294 packages). Chromium 151 e2e, phone and desktop: 207 passed, 7 skipped, 0 failed, with T-LOK-001 to 003 and T-RSL-003 on both |
| Not run | WebKit projects. The six restart tests (T-TEC-01, 02, 10 in both projects, need PF_TEST_POSTGRES_URL) and T-FOC-002 on desktop (phone only) were skipped. The iPhone check. PostgreSQL and MongoDB tests, CI, gitleaks, npm audit |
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
- Optional: the range of a number and the length of a phone number are checked by code, not by the JSON Schema (`x-min`, `x-max`, D-45, D-51). The server is looser than the page for a shared calling code (+1, +44). The label suggestion of Part 4 ("Mobile", "Address") is not built
- Optional: the overview reads every response page by page each time the Answers screen opens, and a finger cannot drag a ranking in every browser (the buttons do the same). The calendar has English names only for its buttons, and month and weekday names follow the language of the browser
