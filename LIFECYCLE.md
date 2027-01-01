# LIFECYCLE.md

Framework 3.0.0. Profile: web, API. Checked by `scripts/check-lifecycle.mjs`.

- **done** needs proof that can be opened: a file path in backticks, a T-ID that exists in a test, or a link to a run.
- **not needed** needs the reason in one line. A "must" item can never be "not needed".
- **open** says what is missing today. It makes no promise.

| ID | Must | Item | Status | Proof or reason |
|---|---|---|---|---|
| L-PLAN-01 | must | The problem, the users, what is in scope and what is out | done | Problem, users and scope are in `SPEC.md` |
| L-PLAN-02 | must | Parts in order, smallest useful version first, each with a completion list | done | `SPEC.md` lists seven Parts in order, Part 1 with its completion rule |
| L-PLAN-03 |  | Risks, assumptions and outside rules (store, law, platform), each with a source and the date it was read | open | Risks and outside rules (GitHub Pages, WebKit on iPhone) are not yet written with sources and dates |
| L-REQ-01 | must | Functional requirements, each with a scenario and a test | done | Every F-ID has scenarios in `features/forms.feature` and the other files in `features`, and a test: for example T-FIL-001, T-FRM-002, T-STO-003. The PostgreSQL, MongoDB and e2e tests ran green in the `db-tests` and `e2e` jobs of https://github.com/JEWKoh/portable-forms/actions/runs/53130212022 (not locally: no database or browser here). The manual check of the Pages address on an iPhone is not run |
| L-REQ-02 | must | Non-functional requirements: security, privacy, accessibility, performance, reliability | done | `.kiro/specs/part-1-start-to-end/requirements.md` (NF-SEC, NF-A11Y, NF-PERF, NF-DATA, NF-API, NF-SUP). Privacy is open under L-SEC-06 |
| L-REQ-03 | must | The chain is checked by a script in CI | open | Only the two check scripts run in `.github/workflows/ci.yml`. No script yet checks that each F-ID has a scenario and a test |
| L-DES-01 | must | Architecture: parts, boundaries, who may call whom, and the patterns in use with their reason | done | `.kiro/specs/part-1-start-to-end/design.md` (modules and boundaries), `DECISIONS.md` (patterns and reasons) |
| L-DES-02 |  | Data model, migrations, and how long data is kept | open | Data model is in `.kiro/specs/part-1-start-to-end/design.md` and the first step is `packages/server/migrations/postgres/0001-create-tables.sql`. How long data is kept is not written |
| L-DES-03 |  | API contracts, error codes and versions | done | `openapi.yaml` and the error table in `SPEC.md` |
| L-DES-04 |  | Screens, all states (empty, loading, error, filled, long content) and design tokens | open | States are in `UIUX.md` and drawn in `packages/web/src/screens/Editor.tsx`. There is no design token document, and layout and contrast were never looked at in a real browser |
| L-DES-05 | must | Threats and trust boundaries, each with a control | done | Threats and controls are in `SECURITY.md` |
| L-DES-06 | must | Decisions recorded with options and reason | done | D-01 to D-32 are in `DECISIONS.md` |
| L-DES-07 |  | User journeys for a product with screens: goal, steps, what can go wrong, and the test that walks each one | open | Journeys J-1 to J-10 in `UIUX.md` each have a Playwright test (T-E2E-01, T-FIL-001, T-STO-002 and others in `e2e/tests`) that ran green in the `e2e` job of https://github.com/JEWKoh/portable-forms/actions/runs/53130212022. Journeys J-11 to J-17 of Part 2 are written and have no test yet. Mark done when they have |
| L-BLD-01 | must | Code standards enforced by lint and type check | done | `eslint.config.js` (typed rules) and `tsconfig.base.json` (strict). Typecheck and lint ran clean locally on Node 24 and in the job `test` of the green CI run at f9e519d: https://github.com/JEWKoh/portable-forms/actions/runs/53130212022 |
| L-BLD-02 | must | Tests committed before the code they drive | done | Each batch K-1.2 to K-1.5.1 has its `test` commit before its `feat` commit, see `.kiro/specs/part-1-start-to-end/tasks.md`. Exception: some type fixes of test files came inside later commits |
| L-BLD-03 | must | Exact versions, a lock file and a clean install | done | `package-lock.json`, exact versions, `.npmrc` with save-exact. `npm ci` ran clean on Node 24 |
| L-BLD-04 |  | Every setting documented, no secret in the repository | done | Settings are in the table of `RUNNING.md` and are read in `packages/server/src/config.ts`. No secret is in the repository (manual search). CI database passwords belong to throwaway service containers |
| L-BLD-05 | must | Errors are handled, messages are safe, logs hold no personal data | done | Problem bodies are fixed sentences in `packages/server/src/problem.ts`. T-SEC-007 checks that a server error shows no detail and the log holds no answer text |
| L-TST-01 | must | Unit, contract and integration tests, with coverage limits enforced in CI | open | Unit, contract and API tests exist (for example T-STO-003, T-API-001). The 90 percent limit is set in `packages/core/vitest.config.ts` but CI runs the root `npm test`, which does not enforce it |
| L-TST-02 | must | Functional end-to-end tests, one for each user journey | open | J-1 to J-10 have one Playwright test each (T-E2E-01 to T-E2E-09, T-FIL-001 to T-FIL-004, T-STO-002), green in Chromium and WebKit at phone and desktop size in the `e2e` job of https://github.com/JEWKoh/portable-forms/actions/runs/53130212022. Not run locally: browsers cannot be downloaded here. J-11 to J-17 of Part 2 have no test yet |
| L-TST-03 | must | Technical end-to-end tests: restart, failure, rights, sizes, volume, upgrade, restore | open | Restart, wrong step, foreign Host, CSP and keyboard tests (T-TEC-01 to T-TEC-05) ran green in the `e2e` job of https://github.com/JEWKoh/portable-forms/actions/runs/53130212022. Sizes, volume, upgrade and restore are not covered yet. They are planned in `.kiro/specs/part-2-full-editor/design.md` (technical tests) |
| L-TST-04 |  | Accessibility: automated checks on every screen, large text, keyboard or screen reader | open | An axe check of every screen and state (T-A11Y-001 in `e2e/tests/a11y.spec.ts`) ran green in the `e2e` job of https://github.com/JEWKoh/portable-forms/actions/runs/53130212022. Large text (200 percent) is not tested, so the row stays open |
| L-TST-05 |  | Performance with a realistic large amount of data, with the measured numbers | open | T-PERF-001 counts redraws on 100 questions. No time was measured with a large amount of data |
| L-TST-06 |  | Upgrade from the previous version keeps the data | open | Only the format steps are tested (T-STO-004). There is no earlier release to upgrade from yet |
| L-TST-07 | must | A runbook for what cannot be automated, each check with its real result or "not run" | open | The manual check of the Pages address on an iPhone is in `.kiro/specs/part-1-start-to-end/design.md`. There is no runbook file and the check has not been run |
| L-SEC-01 | must | Secret scan | open | Only a manual search for secrets was made. No scanner runs in CI |
| L-SEC-02 | must | Vulnerability audit of the packages | done | `npm audit --audit-level=high` runs in `.github/workflows/ci.yml` and found 0 vulnerabilities locally |
| L-SEC-03 | must | Licence audit of the packages | open | Direct packages and their licences are in `DECISIONS.md`. Licences of indirect packages are not audited |
| L-SEC-04 | must | Static analysis of the code | open | Only lint runs (`eslint.config.js`). No security scanner such as CodeQL runs |
| L-SEC-05 | must | Least privilege: permissions, roles, tokens and CI rights | done | `.github/workflows/ci.yml` gives read access by default and write access only to the pages job. The server listens on loopback by default (T-SEC-008) |
| L-SEC-06 |  | Personal data: what, why, how long, how to delete it, and the privacy policy | open | Answers may hold names and emails and can be deleted one by one (T-ANS-003). How long they are kept and a privacy text are not written |
| L-REV-01 | must | Senior review of each Part, with findings and what was fixed | done | `.kiro/specs/part-1-start-to-end/review.md` holds the findings on five axes and what was fixed |
| L-REV-02 | must | The tests were proven able to fail | done | Three important rules were broken on purpose and a test failed each time: `.kiro/specs/part-1-start-to-end/review.md` |
| L-REV-03 |  | Design review of every screen, on a small size and in each theme | open | Not started |
| L-REV-04 |  | Junior review of the whole project by a fresh reader | open | Not started |
| L-REL-01 | must | Version numbers and a build that can be repeated | open | Versions are exact and `package-lock.json` is committed, but every package is 0.0.0 and there is no release or tag |
| L-REL-02 | must | Release steps, who approves, and what must be set up first | open | Not started. The Pages deploy runs on a merge to main (`.github/workflows/ci.yml`), but nobody has set down who approves |
| L-REL-03 |  | Checks on the built package or the deployed site, not only on the source | open | Not started. The built site is checked only by the e2e tests, which ran against the build in https://github.com/JEWKoh/portable-forms/actions/runs/53130212022. The deployed Pages address is not checked |
| L-REL-04 | must | What to do when a release is bad: stop, roll back or replace | open | Not started |
| L-REL-05 |  | A list of the packages inside the release (SBOM) | open | Not started |
| L-DOC-01 | must | README and repository description to the house standard | open | `README.md` is short on purpose until the last Part (name, one sentence, how to run). The full standard and the GitHub repository description are not done |
| L-DOC-02 | must | Known limitations, honest and complete | done | The section Known limitations of Part 2 in `SPEC.md`. `README.md` keeps only the name, one sentence and how to run until the last Part |
| L-DOC-03 | must | How to install, run, configure and test | done | Install, run, configure and test are in `RUNNING.md`, and the short way to run is in `README.md` |
| L-DOC-04 |  | Licence, and notices for third-party work | done | `LICENSE` (MIT). Licences of the packages are in `DECISIONS.md` |
| L-OPS-01 | must | Dependency updates arrive by themselves and are tested | open | No dependency update tool is set up. There is no dependabot file |
| L-OPS-02 | must | A way to report a bug and a vulnerability | open | The route for a private report is written in `SECURITY.md`. That the advisory page is switched on in GitHub is not checked |
| L-OPS-03 |  | Backup and restore, tried once | open | Not started. No backup or restore was tried |
| L-OPS-04 |  | How a failure in use is noticed: health check, logs or crash report | done | The route /api/health is in `openapi.yaml` and is tested in T-SEC-008. Logs hold no answer text (T-SEC-007) |
