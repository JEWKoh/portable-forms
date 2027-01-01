# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-01 |
| Done | Part 1 code: core, server with PostgreSQL and MongoDB stores, web in server and device mode, 96 Playwright tests, README, senior review, fixes for review v1, v2 and v3 |
| Now | Part 1 is green in CI at 7932a53. The CI job names changed to test, db-tests and e2e (one job, four Playwright projects), and SPEC.md describes versions and the Part 2 history. Waiting for the first CI run of these changes |
| Branch | part-1-start-to-end, PR #1 https://github.com/JEWKoh/portable-forms/pull/1 |
| Next | Part 2 full editor (first review Part 1 on five axes) |
| Verified | CI at 7932a53 was green: check (now test), db-tests with PostgreSQL and MongoDB, e2e in chromium and webkit, phone and desktop. Later commits change documents and ci.yml only |
| Not run | The renamed jobs (test, e2e as one job) in CI, Node 26, T-STO-008 on an iPhone, layout at 720 px and focus rings in a real browser |
| Blocked by | none |

## Open findings

- Required: layout at 720 px and focus rings are unchecked in a real browser. Axe and the 44 px move buttons passed in chromium
- Optional: no migration of data stored before D-21 (Part 1 is unreleased), see D-21. Recreate such forms and answers
- Optional: the CSS tests in styles.test.ts only guard the rules. The phone layout is checked by the chromium e2e run
- Optional: T-E2E-07 needs two undos for add and label, because each is one history step. UIUX.md does not require one undo per gesture
- Optional: answers are not queued for automatic sending when the connection returns
- Optional: the rate limit counts per client address, so one proxy means one shared counter
- Optional: server and device builds share packages/web/dist, so the last build wins on a developer machine
- Nit: Editor.tsx has about 400 lines, split it in Part 2
