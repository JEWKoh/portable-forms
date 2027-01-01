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
| L-REQ-01 | must | Functional requirements, each with a scenario and a test | open | Requirements in `.kiro/specs/part-1-start-to-end/requirements.md` and scenarios in `features/forms.feature` exist. No test is written yet |
| L-REQ-02 | must | Non-functional requirements: security, privacy, accessibility, performance, reliability | done | `.kiro/specs/part-1-start-to-end/requirements.md` (NF-SEC, NF-A11Y, NF-PERF, NF-DATA, NF-API, NF-SUP). Privacy is open under L-SEC-06 |
| L-REQ-03 | must | The chain is checked by a script in CI | open | Only the two framework scripts run in `.github/workflows/ci.yml`. No script yet checks that each F-ID has a scenario and a test |
| L-DES-01 | must | Architecture: parts, boundaries, who may call whom, and the patterns in use with their reason | done | `.kiro/specs/part-1-start-to-end/design.md` (modules and boundaries), `DECISIONS.md` (patterns and reasons) |
| L-DES-02 |  | Data model, migrations, and how long data is kept | open | The data model is in `.kiro/specs/part-1-start-to-end/design.md`. Migrations and how long data is kept are not written yet |
| L-DES-03 |  | API contracts, error codes and versions | done | `openapi.yaml` and the error table in `SPEC.md` |
| L-DES-04 |  | Screens, all states (empty, loading, error, filled, long content) and design tokens | open | States are listed in `UIUX.md`. No screen exists yet and there are no design tokens |
| L-DES-05 | must | Threats and trust boundaries, each with a control | done | Threats and controls are in `SECURITY.md` |
| L-DES-06 | must | Decisions recorded with options and reason | done | D-01 to D-20 are in `DECISIONS.md` |
| L-DES-07 |  | User journeys for a product with screens: goal, steps, what can go wrong, and the test that walks each one | open | Journeys J-1 to J-10 are in `UIUX.md`. The end-to-end test for each does not exist yet |
| L-BLD-01 | must | Code standards enforced by lint and type check | done | `eslint.config.js` and `tsconfig.base.json` (strict). Set to run in `.github/workflows/ci.yml`, not yet run there |
| L-BLD-02 | must | Tests committed before the code they drive | open | No feature code exists yet. The rule starts with batch 1.2 |
| L-BLD-03 | must | Exact versions, a lock file and a clean install | done | `package-lock.json`, exact versions, `.npmrc` with save-exact. `npm ci` ran clean on Node 24 |
| L-BLD-04 |  | Every setting documented, no secret in the repository | open | No setting exists in code yet. Settings are planned in `.kiro/specs/part-1-start-to-end/design.md` |
| L-BLD-05 | must | Errors are handled, messages are safe, logs hold no personal data | open | No code handles errors yet. The rules are in `SECURITY.md` |
| L-TST-01 | must | Unit, contract and integration tests, with coverage limits enforced in CI | open | Not started |
| L-TST-02 | must | Functional end-to-end tests, one for each user journey | open | Not started |
| L-TST-03 | must | Technical end-to-end tests: restart, failure, rights, sizes, volume, upgrade, restore | open | Not started |
| L-TST-04 |  | Accessibility: automated checks on every screen, large text, keyboard or screen reader | open | Not started |
| L-TST-05 |  | Performance with a realistic large amount of data, with the measured numbers | open | Not started |
| L-TST-06 |  | Upgrade from the previous version keeps the data | open | Not started |
| L-TST-07 | must | A runbook for what cannot be automated, each check with its real result or "not run" | open | Not started |
| L-SEC-01 | must | Secret scan | open | Not started |
| L-SEC-02 | must | Vulnerability audit of the packages | open | Not started |
| L-SEC-03 | must | Licence audit of the packages | open | Not started |
| L-SEC-04 | must | Static analysis of the code | open | Not started |
| L-SEC-05 | must | Least privilege: permissions, roles, tokens and CI rights | open | Not started |
| L-SEC-06 |  | Personal data: what, why, how long, how to delete it, and the privacy policy | open | Not started |
| L-REV-01 | must | Senior review of each Part, with findings and what was fixed | open | Not started |
| L-REV-02 | must | The tests were proven able to fail | open | Not started |
| L-REV-03 |  | Design review of every screen, on a small size and in each theme | open | Not started |
| L-REV-04 |  | Junior review of the whole project by a fresh reader | open | Not started |
| L-REL-01 | must | Version numbers and a build that can be repeated | open | Not started |
| L-REL-02 | must | Release steps, who approves, and what must be set up first | open | Not started |
| L-REL-03 |  | Checks on the built package or the deployed site, not only on the source | open | Not started |
| L-REL-04 | must | What to do when a release is bad: stop, roll back or replace | open | Not started |
| L-REL-05 |  | A list of the packages inside the release (SBOM) | open | Not started |
| L-DOC-01 | must | README and repository description to the house standard | open | Not started |
| L-DOC-02 | must | Known limitations, honest and complete | open | Not started |
| L-DOC-03 | must | How to install, run, configure and test | open | Not started |
| L-DOC-04 |  | Licence, and notices for third-party work | open | Not started |
| L-OPS-01 | must | Dependency updates arrive by themselves and are tested | open | Not started |
| L-OPS-02 | must | A way to report a bug and a vulnerability | open | Not started |
| L-OPS-03 |  | Backup and restore, tried once | open | Not started |
| L-OPS-04 |  | How a failure in use is noticed: health check, logs or crash report | open | Not started |
