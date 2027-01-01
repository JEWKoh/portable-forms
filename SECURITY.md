# SECURITY.md

## Standards and level

- Web: OWASP ASVS 5.0, level 1 as the target. Items about login, sessions and accounts are not applicable because the project has no login (D-14).
- API: OWASP API Security Top 10, as far as they apply without authentication: strict schemas, size limits, rate limits, no excess data.
- A passing automated check is not a proof of conformance, so the project does not claim compliance.

## What is protected

Forms (not secret, but the designer's work) and answers (may hold personal data such as names and emails). No passwords or card numbers are asked for. The server keeps no other personal data.

## Trust boundaries

1. Browser to server (HTTP). Everything that arrives is untrusted.
2. Server to database. Only the server has the connection string, from the environment.
3. Browser to browser storage (device mode). Same origin only. Other scripts on the page are out of the model, so the page has a strict CSP.
4. Build to deploy. CI builds from the repository and pins every action by commit.

## Threats and controls

| Threat | Control | Test |
|---|---|---|
| Another website or a DNS rebinding page talks to the local server | Host and Origin must match the listening address or the allow-list, else E_HOST_FORBIDDEN (D-14) | NF-SEC-01 |
| The server is exposed to a network by accident | Loopback by default. A network address needs `PF_ALLOW_NETWORK=1` and prints a warning | NF-SEC-06 |
| Script injection through a label or an answer | React escapes text. No `dangerouslySetInnerHTML`. CSP: `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, no inline script, no eval. The server sends it as a header. The on-device build on GitHub Pages carries the same policy in a meta tag, without `frame-ancestors`, which a meta tag ignores | NF-SEC-02 |
| Injection into the database | Only parameterised statements in PostgreSQL. Documents are stored as JSON values. Mongo filters are built from ids checked as strings, never from request objects | NF-SEC-03 |
| A value of the wrong shape (an object instead of text) causes a server error | Shape check against the version's schema before any store call (D-16) | NF-SEC-03 |
| NUL or lone surrogate characters, which PostgreSQL refuses in JSON | Refused with E_BAD_REQUEST before the database | NF-SEC-03 |
| Huge bodies, many questions, many options | Body limit 256 KiB, 100 questions, 50 options per question, label 200 characters, answer text 5000 characters. E_BODY_TOO_LARGE or E_LIMIT | NF-SEC-04 |
| A client floods the answer endpoint | Per-client rate limit in memory. E_RATE_LIMITED | NF-SEC-04 |
| A hidden question is answered by a crafted request | The schema of the version ties answers to conditions. E_HIDDEN_ANSWER | F-CND-03 |
| Answers in logs | Requests are logged by method, route pattern, status and time only. Bodies and query values are never logged | NF-SEC-05 |
| Error details leak | One problem shape. E_INTERNAL says nothing more. Stack traces stay off the wire | NF-SEC-05 |
| Clickjacking, sniffing | `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` | NF-SEC-02 |
| Vulnerable or hostile packages | Exact versions, lock file, `npm audit --audit-level=high` in CI, no `@fastify/static`, no Ajv at runtime | NF-SUP-01 |
| Tampered build pipeline | Workflow permissions `contents: read`. Pages rights only on the deploy job. Actions pinned by commit | NF-SUP-01 |
| Secrets in the repository | None are needed. Database test credentials exist only for throwaway service containers in the workflow | NF-SUP-01 |

## Not covered in Part 1

Authentication and authorisation (no login), encryption at rest (the database owner decides), backup (L-OPS-03, open), privacy policy (L-SEC-06, open).

## Reporting

Report a vulnerability privately through the repository's security advisory page ("Report a vulnerability" under the Security tab). Do not open a public issue for it.
