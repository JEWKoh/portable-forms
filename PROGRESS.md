# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-01 |
| Done | Part 1 code: core, server with PostgreSQL and MongoDB stores, web in server and device mode, 96 Playwright tests, README, senior review, fixes for review v1, v2 and v3 |
| Now | Part 1 waits for the first green db-tests job and a webkit e2e run |
| Branch | part-1-start-to-end, PR #1 https://github.com/JEWKoh/portable-forms/pull/1 |
| Next | Part 2 full editor (first review Part 1 on five axes) |
| Verified | 13d78e8 on Node 24: typecheck, lint, build, npm test (450 passed, 51 skipped), npm audit 0 vulnerabilities, both check scripts. Playwright was last run at 9fbef60 (chromium phone and desktop: 44 passed, 4 skipped, restart, no PF_TEST_POSTGRES_URL) and not rerun for 13d78e8 |
| Not run | PostgreSQL and MongoDB tests (51 skipped), webkit e2e, restart e2e, CI itself, Node 26, T-STO-008 on an iPhone |
| Blocked by | none |

## Open findings

- Required: the e2e tests ran in chromium only (headless shell, locally). The first green e2e job with webkit is needed before merge
- Required: PostgreSQL and MongoDB stores never ran. The first green db-tests job is needed before merge
- Required: layout at 720 px and focus rings are unchecked in a real browser. Axe and the 44 px move buttons passed in chromium
- Optional: no migration of data stored before D-21 (Part 1 is unreleased), see D-21. Recreate such forms and answers
- Optional: the CSS tests in styles.test.ts only guard the rules. The phone layout is checked by the chromium e2e run
- Optional: T-E2E-07 needs two undos for add and label, because each is one history step. UIUX.md does not require one undo per gesture
- Optional: answers are not queued for automatic sending when the connection returns
- Optional: the rate limit counts per client address, so one proxy means one shared counter
- Optional: server and device builds share packages/web/dist, so the last build wins on a developer machine
- Nit: Editor.tsx has about 400 lines, split it in Part 2
