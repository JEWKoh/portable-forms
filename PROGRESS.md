# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-03 |
| Done | Part 1 code: core, server with PostgreSQL and MongoDB stores, web in server and device mode, 96 Playwright tests, README, senior review, fixes for review v1 and v2 |
| Now | Part 1 waits for the first green db-tests and e2e jobs |
| Branch | part-1-start-to-end, no PR yet |
| Next | Part 2 full editor (first review Part 1 on five axes) |
| Verified | 2f3f90c on Node 24: typecheck, lint, build, npm test (389 passed, 49 skipped), npm audit 0 vulnerabilities, both check scripts |
| Not run | PostgreSQL and MongoDB tests (49 skipped), e2e in browsers, CI itself, Node 26, T-STO-008 on an iPhone |
| Blocked by | none |

## Open findings

- Required: the e2e tests never drove a browser. The first green e2e job is needed before merge, and fixes go in K-1.5.2 commits
- Required: PostgreSQL and MongoDB stores never ran. The first green db-tests job is needed before merge
- Required: layout at 720 px, focus rings, 44 px targets and contrast are unchecked in a real browser (axe in the e2e job)
- Optional: data names of questions added after the first publish stay frozen at the default label's name
- Optional: answers are not queued for automatic sending when the connection returns
- Optional: the rate limit counts per client address, so one proxy means one shared counter
- Optional: server and device builds share packages/web/dist, so the last build wins on a developer machine
- Nit: Editor.tsx has about 400 lines, split it in Part 2
