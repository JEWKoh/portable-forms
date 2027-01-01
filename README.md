# Portable Forms

Design a form once, store it as JSON, and use it on the web and on a phone.

Status: Part 1 (start to end) is written. The seven Parts are listed in [SPEC.md](SPEC.md).

## Contents

1. [About](#about)
2. [Features](#features)
3. [Preview](#preview)
4. [Tech stack](#tech-stack)
5. [Project structure](#project-structure)
6. [Getting started](#getting-started)
7. [Usage](#usage)
8. [Configuration](#configuration)
9. [Tests](#tests)
10. [Security](#security)
11. [Known limitations](#known-limitations)
12. [License](#license)

## About

A person designs a form, publishes it and shares a link. Others fill it in on a phone or a computer. The designer reads the answers. The same rules run in the server and in the browser, so a form behaves the same in both ways of running it.

## Features

- A list of forms: create, edit, publish, close and delete. The editor saves by itself and always says whether everything is saved.
- Five inputs: short text, message box, email, choose one, choose several. Up to 100 questions, with undo.
- A question can be shown always, or only when an earlier answer is one of some choices, is none of them, or is given. Chains work. A hidden question is never required, sent or stored.
- Fill page: all mistakes show at once beside their questions. Typed text survives a mistake, a reload and a lost connection. Sending twice stores one answer.
- Answers newest first, with the question and option labels. One answer can be deleted.
- Two ways to run: a server with PostgreSQL or MongoDB, or on the device only, where forms and answers stay in the browser.
- Phone layout (a list of rows, a tap opens the question) and wide layout (list and question side by side). Everything works with the keyboard.

## Preview

There are no screenshots yet. The app opens on the list of forms. Press New form, give it a title, and the editor opens. Press Add question to pick an input. Publish shows the link to share.

The on-device version is meant to open at <https://jewkoh.github.io/portable-forms/>. That address works after the first merge to `main`, when the workflow publishes it.

## Tech stack

TypeScript 6 (strict), React 19 and Vite 8 for the web app, Fastify 5 for the server, `pg` and `mongodb` for storage, `@cfworker/json-schema` for answer checks, Vitest for unit and API tests, Playwright with axe for end-to-end and accessibility tests. Every package, version, licence and reason is in [DECISIONS.md](DECISIONS.md).

## Project structure

| Path | Holds |
|---|---|
| `packages/core` | Form format, conditions, input handlers, answer checks, editing commands, the store contract |
| `packages/server` | HTTP API, security checks, PostgreSQL and MongoDB stores, migrations |
| `packages/web` | The screens, in server mode and in device mode |
| `e2e` | Playwright tests |
| `openapi.yaml` | The API contract |
| `SPEC.md`, `UIUX.md`, `SECURITY.md`, `DECISIONS.md` | What is built, how it looks, how it is protected, and why |
| `.kiro/specs/part-1-start-to-end` | Requirements, design, tasks and review of Part 1 |

## Getting started

Node 24 or newer is needed (`.nvmrc` names 26).

```sh
npm ci
npm run build
npm start -w packages/server
```

Open <http://127.0.0.1:3000>. With no settings the data stays in memory and is gone when the server stops.

To keep data, migrate a database first, then start the server:

```sh
PF_DATABASE=postgres PF_POSTGRES_URL=<url> npm run migrate -w packages/server
PF_DATABASE=postgres PF_POSTGRES_URL=<url> npm start -w packages/server
```

The server refuses to start when the database is not on the step it needs.

## Usage

1. New form, title, Create form.
2. Add question, pick an input, write the label. Open a question to set help text, required, options and "Show this question".
3. Publish. Copy the link and share it. Publish changes sends later edits to the same link as a new version.
4. Respondents open the link, answer and press Send.
5. Answers (a link in the editor) lists them. Close form stops new answers.

On the device only, build the static site and serve `packages/web/dist` with any file server:

```sh
VITE_PF_MODE=device PF_BASE=/ npm run build -w @portable-forms/web
```

## Configuration

| Setting | Meaning | Default |
|---|---|---|
| `PF_DATABASE` | `memory`, `postgres` or `mongo` | `memory` |
| `PF_POSTGRES_URL`, `PF_MONGO_URL` | Connection string of the chosen database | none |
| `PF_HOST`, `PF_PORT` | Address to listen on | `127.0.0.1`, `3000` |
| `PF_ALLOW_NETWORK` | `1` allows a host that is not this computer | off |
| `PF_ALLOWED_HOSTS` | Extra host names a request may use, comma separated | none |
| `PF_WEB_DIR` | Folder of the built web files | `packages/web/dist` |
| `PF_BASE`, `VITE_PF_MODE` | Build time: site path, and `device` for the on-device build | `/`, server |

## Tests

```sh
npm run typecheck && npm run lint && npm test && npm run build
node scripts/check-lifecycle.mjs && node scripts/check-progress.mjs
npm audit --audit-level=high
```

The PostgreSQL and MongoDB tests run when `PF_TEST_POSTGRES_URL` and `PF_TEST_MONGO_URL` are set, and are skipped otherwise. End-to-end tests need browsers and a build first:

```sh
npx playwright install chromium webkit
npm run build && npm run e2e
```

## Security

There is no login. The server listens on this computer only and refuses requests with a foreign Host or Origin. Pages are served with a strict content security policy. Answers are checked for shape and characters before they reach the database. Details and the list of threats are in [SECURITY.md](SECURITY.md).

## Known limitations

- No login. Anyone who can reach the server can use it.
- On the device, data lives in one browser. Clearing site data deletes it. There is no export yet.
- The editor has no drag and drop and no change of input type yet.
- Only the five inputs above exist.

## License

MIT, see [LICENSE](LICENSE). Copyright 2026 JEWKoh.
