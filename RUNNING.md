# Running Portable Forms

How to install, run, configure and test. The short version is in [README.md](README.md). What is built and what is not is in [SPEC.md](SPEC.md), including the known limitations.

## Install and run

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

## Use

1. New form, title, Create form.
2. Add question, pick an input, write the label. Open a question to set help text, required, options and "Show this question".
3. Publish. Copy the link and share it. Publish changes sends later edits to the same link as a new version.
4. Respondents open the link, answer and press Send.
5. Responses (a link in the editor, shown once the form was published) lists them. Close form stops new answers.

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
| `PF_SCAN` | Build time: `1` adds "From a scan". Run `node scripts/fetch-opencv.mjs` first, it fetches 136 MB once | off |

## Tests

```sh
npm run typecheck && npm run lint && npm test && npm run build && npm audit --audit-level=high
```

The PostgreSQL and MongoDB tests run when `PF_TEST_POSTGRES_URL` and `PF_TEST_MONGO_URL` are set, and are skipped otherwise. End-to-end tests need browsers and a build first:

```sh
npx playwright install chromium webkit
npm run build && npm run e2e
```

## Project structure

| Path | Holds |
|---|---|
| `packages/core` | Form format, conditions, input handlers, answer checks, editing commands, the store contract |
| `packages/server` | HTTP API, security checks, PostgreSQL and MongoDB stores, migrations |
| `packages/web` | The screens, in server mode and in device mode |
| `e2e` | Playwright tests |
| `openapi.yaml` | The API contract |
| `SPEC.md`, `UIUX.md`, `SECURITY.md`, `DECISIONS.md` | What is built, how it looks, how it is protected, and why |
| `.kiro/specs/part-1-start-to-end`, `.kiro/specs/part-2-full-editor` | Requirements, design, tasks and reviews of each Part |
