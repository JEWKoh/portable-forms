# Part 2: review of Part 1

Scope: `main` at f9e519d, the merged result of Part 1 (core, server, web, e2e, documents). Read as a fresh reader at the start of Part 2, so this is a second look by the author of Part 2 and not an outside review. Labels: Critical (blocks work on Part 2), Required (fix in this branch before the Part is done), Optional, Nit. Earlier rounds are in `.kiro/specs/part-1-start-to-end/review.md`. This file lists only what is new or still open.

## What was run

Node 24.24.0, clean `npm ci`, then typecheck, lint, `npm test` (38 files passed, 2 skipped, 450 tests passed, 51 skipped), `node scripts/check-lifecycle.mjs` and `node scripts/check-progress.mjs`. The CI run at f9e519d ([run 53130212022](https://github.com/JEWKoh/portable-forms/actions/runs/53130212022)) had four green jobs: test, db-tests, e2e, pages.

Not run locally, and why:

| What | Result |
|---|---|
| Playwright browsers | Not run locally. `npx playwright install chromium webkit` failed: the download host answers 403 from this sandbox. The e2e job of CI is the check. |
| PostgreSQL tests | Not run locally. Try 1: the `embedded-postgres` npm package installed and unpacked, but PostgreSQL refuses to start as root and the sandbox cannot switch to another user (`setpriv` and `su` are refused). Try 2: no `postgres` binary and no `apt-get` exist. CI decides. |
| MongoDB tests | Not run locally. The download host of MongoDB answers 403 and there is no `mongod` binary. CI decides. |

A condition was turned around to see whether the tests notice: in `packages/server/src/routes/answers.ts` the closed-form refusal was made unreachable. T-FIL-007 and T-FIL-005 failed. The file was restored with `git checkout`.

## Findings

### Correctness

- **Required: an item id is never checked against the id pattern.** `validateForm` (`packages/core/src/format/validate.ts`, the loop over `items`) only checks that the id inside an item equals its key. Option ids are checked, question and container ids are not. The id `__proto__` is accepted, because JSON text makes it an own key. `publishForm` then writes `frozen[id] = entry` (`packages/core/src/publish.ts`, line 24), which on a key named `__proto__` sets the prototype of the record and not a key. Result, seen in a probe: a published form with a question id `__proto__` has `frozenNames: {}`, so its data name is never frozen and D-21 does not hold. The same write pattern exists in `editor/history.ts` (line 34, undo) and `format/migrate.ts` (line 46, format 0). Part 2 adds a file import, which makes an outside form the normal way in. Remedy: the id pattern refuses ids that start with two underscores, and `validateForm` applies the id pattern to every item key and every child. Tested first, see task K-2.0.2.
- Optional: two publishes at the same revision can run at once. The second finds the version of the first, takes it over (`store.replace('versions', ...)`) and then loses on the form revision. The version then holds the text of the second request, which differs only in `publishedAt`. The published form and its answers are not affected. Remedy when it matters: create the version only, and treat "exists" as a conflict whenever the form has not got the number.
- Optional (carried): no queue for answers that fail to send. The typed values and the answer id stay, and Send is pressed again.
- Nit (carried): the list cursor has a different text in each store. Callers treat it as opaque.

### Readability

- Nit: `packages/server/src/records.ts` has two doc comments on `deleteAllOfForm`. Remove the first.
- Nit (carried): `packages/web/src/screens/Editor.tsx` has 425 lines. Part 2 adds sections, move, type change and history. It is split in task K-2.3.1 before anything is added to it.

### Architecture

- Optional: `packages/web/src/backend/device.ts` (307 lines) repeats the order of steps of the server routes (publish, delete, answer checks). Only tests keep the two in step. Part 2 adds three more rules (history, closing date, answer limit), and a rule written twice drifts. Remedy, taken in the design: the order of steps of history recording, restore and the answer gate are core functions that both backends call (design section 8).
- Optional: `GET /api/forms` counts the answers of each listed form by reading all of them in pages of 1000. With 25 forms of 10,000 answers that is 250 store calls for one list request. The answer limit of Part 2 is capped at 10,000 so that its own check reads at most 10 pages. Remedy, not needed now: a count in the store contract (rejected for Part 2, it would change all four stores).
- Optional (carried): server-mode and device-mode builds share `packages/web/dist`. The last build wins on a developer machine.

### Security

- The Required finding above is also a security finding: an id that is a special key of an object.
- Optional (carried): the rate limit counts per client address, so one proxy means one shared counter. No login, so the loopback default and the Host and Origin check are the only guard (D-14).
- Looked at and found clean: no `innerHTML` or `eval`, statements are parameterised and table names come from a fixed map (`packages/server/src/stores/postgres.ts`), the CSP has no `unsafe-inline` (`packages/server/src/guards.ts`), static files are served from a map so no path leaves the folder (`packages/server/src/files.ts`), the body of a form is checked for unknown keys.

### Performance

- Optional (carried): while mistakes are shown, each key press checks the whole form. Not measured (L-TST-05). Part 2 adds a measured check: history recording and CSV of 10,000 answers are given a time in the technical tests.
- Nit: the list of forms counts answers per form (see Architecture).

## Fixed in this branch

| Finding | Fix | Commits |
|---|---|---|
| Item ids not checked, `__proto__` loses the frozen name | Id pattern refuses a leading double underscore, `validateForm` checks every item key and child | `test(core): item ids ... [K-2.0.2]` then `fix(core): ... [K-2.0.3]` |
| Second doc comment in `records.ts` | Removed in the same fix commit | `fix(server): ...` |

Everything else stays in `PROGRESS.md` under open findings.
