# PROGRESS.md

| Field | Value |
|---|---|
| Updated | 2027-01-01 |
| Done | Part 1 code: core, server with PostgreSQL and MongoDB stores, web in server and device mode, 96 Playwright tests (24 per project), README, senior review |
| Now | Part 1 awaiting review |
| Branch | part-1-start-to-end, no PR yet |
| Next | Part 2 full editor (first review Part 1 on five axes) |
| Verified | 6584529 on Node 24: npm ci, typecheck, lint, build, npm test (365 passed, 49 skipped), core coverage 97.7 percent (149 passed), npm audit 0, both framework scripts, T-TEC-03 through Playwright, e2e list 96 |
| Not run | PostgreSQL and MongoDB tests (49 skipped), e2e in browsers (install fails, cdn 403), CI itself, Node 26, T-STO-008 on an iPhone |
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
