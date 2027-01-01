# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-01 |
| Done | Part 1 code: core, server with PostgreSQL and MongoDB stores, web in server and device mode, 96 Playwright tests, README, senior review, fixes for review v1, v2 and v3 |
| Now | Part 1 waits for the first green db-tests job and a webkit e2e run |
| Branch | part-1-start-to-end, PR #1 https://github.com/JEWKoh/portable-forms/pull/1 |
| Next | Part 2 full editor (first review Part 1 on five axes) |
| Verified | cdbe5f7 on Node 24: typecheck, lint, build, npm test (445 passed, 51 skipped), npm audit 0 vulnerabilities, both check scripts; Playwright chromium phone and desktop: 44 passed, 4 skipped (restart, no PF_TEST_POSTGRES_URL) |
| Not run | PostgreSQL and MongoDB tests (51 skipped), webkit e2e, restart e2e, CI itself, Node 26, T-STO-008 on an iPhone |
| Blocked by | none |

## Open findings

- Required: the e2e tests ran in chromium only (headless shell, locally). The first green e2e job with webkit is needed before merge
- Required: PostgreSQL and MongoDB stores never ran. The first green db-tests job is needed before merge
- Required: layout at 720 px and focus rings are unchecked in a real browser. Axe and the 44 px move buttons passed in chromium
- Optional: answers are not queued for automatic sending when the connection returns
- Optional: the rate limit counts per client address, so one proxy means one shared counter
- Optional: server and device builds share packages/web/dist, so the last build wins on a developer machine
- Nit: Editor.tsx has about 400 lines, split it in Part 2
