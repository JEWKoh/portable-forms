# Portable Forms

Design a form once, store it as JSON, and use it on the web and on a phone.

## How to run

Node 24 or newer is needed.

```sh
npm ci
npm run build
npm start -w packages/server
```

Open <http://127.0.0.1:3000>. Data stays in memory until a database is set up. Databases, settings, the on-device version and tests are in [RUNNING.md](RUNNING.md).
