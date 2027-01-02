import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '@portable-forms/core';
import { ConfigError, defaultConfig, loadConfig, networkWarning } from './config.js';
import { call, createForm, formBody, makeApp, publish, question, spyStore } from './testing/app.js';

interface Problem {
  code: string;
  status: number;
  detail?: string;
  stack?: string;
}

const FORM = 'form-aaaa-0001';
const id = (n: number): string => `answer-${String(n).padStart(8, '0')}`;

describe('Host and Origin check', () => {
  it('T-SEC-001: a foreign Host gets 403 E_HOST_FORBIDDEN on every kind of route', async () => {
    const { app } = await makeApp();
    for (const host of ['evil.example', 'evil.example:3000', 'localhost.evil.example', '127.0.0.1.evil.example', '192.168.1.5', 'user@localhost', 'local host', 'localhost/evil']) {
      for (const [method, url] of [['GET', '/api/health'], ['GET', '/api/forms'], ['GET', '/'], ['GET', '/api/public/forms/form-aaaa-0001']] as const) {
        const r = await call(app, method, url, { headers: { host } });
        expect(r.status, `${host} ${url}`).toBe(403);
        expect(r.type).toContain('application/problem+json');
        expect(r.as<Problem>().code).toBe('E_HOST_FORBIDDEN');
      }
    }
  });

  it('T-SEC-001: the loopback names are accepted, with or without a port', async () => {
    const { app } = await makeApp();
    for (const host of ['localhost', 'localhost:3000', '127.0.0.1', '127.0.0.1:3000', '[::1]:3000', 'LOCALHOST:3000']) {
      const r = await call(app, 'GET', '/api/health', { headers: { host } });
      expect(r.status, host).toBe(200);
    }
  });

  it('T-SEC-001: a name from PF_ALLOWED_HOSTS is accepted, and an address only when the network is opened on purpose', async () => {
    const named = await makeApp({ config: { allowedHosts: ['forms.lan'] } });
    expect((await call(named.app, 'GET', '/api/health', { headers: { host: 'forms.lan:3000' } })).status).toBe(200);
    expect((await call(named.app, 'GET', '/api/health', { headers: { host: '192.168.1.5:3000' } })).status).toBe(403);
    const open = await makeApp({ config: { host: '0.0.0.0', allowNetwork: true } });
    expect((await call(open.app, 'GET', '/api/health', { headers: { host: '192.168.1.5:3000' } })).status).toBe(200);
    expect((await call(open.app, 'GET', '/api/health', { headers: { host: 'evil.example' } })).status).toBe(403);
  });

  it('T-SEC-002: an Origin from another site gets 403 E_HOST_FORBIDDEN on a write, and the store is not touched', async () => {
    const spy = spyStore(createMemoryStore());
    const { app } = await makeApp({ store: spy.store });
    for (const origin of ['https://evil.example', 'http://localhost:4000', 'null', 'http://localhost.evil.example:3000', 'not a url']) {
      const r = await call(app, 'POST', '/api/forms', { body: formBody(FORM), headers: { origin, host: 'localhost:3000' } });
      expect(r.status, origin).toBe(403);
      expect(r.as<Problem>().code).toBe('E_HOST_FORBIDDEN');
    }
    expect(spy.calls).toEqual([]);
  });

  it('T-SEC-002: the Origin of the page itself is accepted, a different name for the same machine is not', async () => {
    const { app } = await makeApp();
    const same = await call(app, 'POST', '/api/forms', { body: formBody(FORM), headers: { origin: 'http://localhost:3000', host: 'localhost:3000' } });
    expect(same.status).toBe(201);
    const other = await call(app, 'GET', '/api/forms', { headers: { origin: 'http://127.0.0.1:3000', host: 'localhost:3000' } });
    expect(other.status).toBe(403);
  });
});

describe('headers', () => {
  it('T-SEC-003: a page, an API answer and a problem carry the CSP and the other headers', async () => {
    const files = new Map([['/index.html', { body: Buffer.from('<!doctype html><title>x</title>'), type: 'text/html; charset=utf-8', cache: 'no-cache' }]]);
    const { app } = await makeApp({ files });
    const form = formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]);
    const created = await createForm(app, form);
    await publish(app, FORM, created.revision);
    const replies = [
      await call(app, 'GET', '/'),
      await call(app, 'GET', '/api/health'),
      await call(app, 'GET', '/api/forms/form-zzzz-0009'),
      await call(app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(1), version: 1, values: { name: 'Ann' } } }),
    ];
    for (const r of replies) {
      const csp = String(r.headers['content-security-policy']);
      for (const directive of ["default-src 'self'", "script-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'"]) expect(csp).toContain(directive);
      expect(csp).not.toContain('unsafe-inline');
      expect(csp).not.toContain('unsafe-eval');
      expect(r.headers['x-content-type-options']).toBe('nosniff');
      expect(r.headers['referrer-policy']).toBe('no-referrer');
      expect(r.headers['x-frame-options']).toBe('DENY');
    }
    expect(String(replies[1]?.headers['cache-control'])).toContain('no-store');
  });

  it('T-SCN-006: only the scan page and its reader may run WebAssembly, only the closed frame has eval, and only our own page may show it', async () => {
    const paths = ['/scan.html', '/scan/worker.min.js', '/scan/frame.html', '/scan/frame.js', '/scan/opencv.js', '/index.html'];
    const files = new Map(paths.map((p) => [p, { body: Buffer.from('x'), type: 'text/plain', cache: 'no-cache' }]));
    const { app } = await makeApp({ files });
    const of = async (path: string): Promise<{ csp: string; frame: unknown; corp: unknown }> => {
      const r = await call(app, 'GET', path);
      return { csp: String(r.headers['content-security-policy']), frame: r.headers['x-frame-options'], corp: r.headers['cross-origin-resource-policy'] };
    };
    const strict = await of('/index.html');
    expect(strict.csp).not.toContain('wasm');
    for (const path of ['/scan.html', '/scan/worker.min.js']) {
      const page = await of(path);
      expect(page.csp.replace(" 'wasm-unsafe-eval'", ''), path).toBe(strict.csp);
      expect(page.frame).toBe('DENY');
    }
    const frame = await of('/scan/frame.html');
    expect(frame.csp).toBe("default-src 'none'; connect-src data:; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; frame-ancestors 'self'");
    expect(frame.frame).toBe('SAMEORIGIN');
    // A frame without an origin can load these two files only when they say so. Both are public code.
    for (const path of ['/scan/opencv.js', '/scan/frame.js']) expect(await of(path)).toEqual({ ...strict, corp: 'cross-origin' });
    for (const path of ['/scan.html', '/scan/frame.html', '/scan/worker.min.js', '/index.html']) expect((await of(path)).corp, path).toBe('same-origin');
    // A question mark or capital letters do not open anything.
    expect((await of('/index.html?x=/scan/frame.html')).csp).toBe(strict.csp);
    expect((await of('/SCAN/frame.html')).csp).toBe(strict.csp);
  });
});

describe('what reaches the database', () => {
  const bodyText = (title: string, value: string): string => `{"formatVersion":1,"id":"${FORM}","revision":0,"title":"${title}","status":"draft","root":"root-00001","items":{"root-00001":{"id":"root-00001","kind":"container","children":[]}},"x":"${value}"}`;

  it('T-SEC-004: NUL and lone surrogates in a label or a key give E_BAD_REQUEST and no store call', async () => {
    const spy = spyStore(createMemoryStore());
    const { app } = await makeApp({ store: spy.store });
    const raws = [bodyText('a\\u0000b', 'x'), bodyText('a\\ud800b', 'x'), bodyText('ok', 'a\\udc00'), bodyText('ok', 'x').replace('"x":', '"k\\u0000":')];
    for (const raw of raws) {
      const r = await call(app, 'POST', '/api/forms', { raw });
      expect(r.status, raw).toBe(400);
      expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
    }
    expect(spy.calls).toEqual([]);
  });

  it('T-SEC-004: NUL in an answer gives E_BAD_REQUEST, and the answer is not stored', async () => {
    const { app, store } = await makeApp();
    const created = await createForm(app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]));
    await publish(app, FORM, created.revision);
    const r = await call(app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: `{"id":"${id(1)}","version":1,"values":{"name":"Ann\\u0000"}}` });
    expect(r.status).toBe(400);
    expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
    const lone = await call(app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: `{"id":"${id(1)}","version":1,"values":{"name":"\\ud83d"}}` });
    expect(lone.status).toBe(400);
    expect((await store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('T-SEC-011: an object, a list or a number in the place of a text is refused, so no database operator gets in', async () => {
    const { app, store } = await makeApp();
    const created = await createForm(app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' }), question('q-aaaa-0002', { type: 'email', dataName: 'mail' })]));
    await publish(app, FORM, created.revision);
    // Refused by a rule, not by a fault of the server.
    const refused = (status: number): boolean => status >= 400 && status < 500;
    const send = (body: unknown) => call(app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: JSON.stringify(body) });
    for (const value of [{ $gt: '' }, { $ne: null }, { $where: 'sleep(1000)' }, [{ $gt: '' }], ['a'], 1, true, { toString: 'x' }]) {
      for (const key of ['name', 'mail']) expect((await send({ id: id(1), version: 1, values: { [key]: value } })).status, JSON.stringify(value)).toSatisfy(refused);
      expect((await send({ id: value, version: 1, values: { name: 'Ann' } })).status, JSON.stringify(value)).toSatisfy(refused);
    }
    for (const key of ['$where', '__proto__', 'constructor', 'name.$gt', 'unknown']) expect((await send(JSON.parse(`{"id":"${id(1)}","version":1,"values":{"${key}":"x"}}`))).status, key).toSatisfy(refused);
    expect((await store.list('answers', { limit: 10 })).items).toEqual([]);
    for (const path of ['%7B%22$gt%22:%22%22%7D', "x'%20OR%20'1'='1", '$where', '..%2F..%2Fetc%2Fpasswd']) expect((await call(app, 'GET', `/api/forms/${path}`)).status, path).toSatisfy(refused);
  });

  it('T-SEC-011: text that looks like a command is stored letter by letter', async () => {
    const { app, store } = await makeApp();
    const created = await createForm(app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]));
    await publish(app, FORM, created.revision);
    const text = "Robert'); DROP TABLE pf_answers;-- <script>alert(1)</script> {\"$gt\":\"\"} 5 < 7 & \"ok\"";
    expect((await call(app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: JSON.stringify({ id: id(1), version: 1, values: { name: text } }) })).status).toBe(201);
    expect((await store.list('answers', { limit: 10 })).items[0]?.doc).toMatchObject({ values: { name: text } });
  });

  it('T-SEC-006: a body over 256 KiB gives 413 E_BODY_TOO_LARGE', async () => {
    const spy = spyStore(createMemoryStore());
    const { app } = await makeApp({ store: spy.store });
    const r = await call(app, 'POST', '/api/forms', { raw: JSON.stringify({ padding: 'x'.repeat(300 * 1024) }) });
    expect(r.status).toBe(413);
    expect(r.as<Problem>().code).toBe('E_BODY_TOO_LARGE');
    expect(spy.calls).toEqual([]);
  });

  it('T-SEC-006: a body that is not JSON gives 415 E_UNSUPPORTED_MEDIA, and broken JSON gives E_BAD_REQUEST', async () => {
    const { app } = await makeApp();
    const text = await call(app, 'POST', '/api/forms', { raw: 'hello', headers: { 'content-type': 'text/plain' } });
    expect(text.status).toBe(415);
    expect(text.as<Problem>().code).toBe('E_UNSUPPORTED_MEDIA');
    const form = await call(app, 'POST', '/api/forms', { raw: 'a=b', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(form.status).toBe(415);
    for (const raw of ['{', '', '{"a":1}}', '{"__proto__":{"x":1}}']) {
      const r = await call(app, 'POST', '/api/forms', { raw });
      expect(r.status, raw).toBe(400);
      expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
    }
    const none = await call(app, 'POST', '/api/forms');
    expect(none.status).toBe(400);
  });

  it('T-SEC-006: the 61st answer in a minute gets 429 E_RATE_LIMITED, and a new minute starts again', async () => {
    let time = new Date('2027-03-01T10:00:00.000Z').getTime();
    const { app, store } = await makeApp({ now: () => new Date(time) });
    const created = await createForm(app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]));
    await publish(app, FORM, created.revision);
    const post = (n: number) => call(app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(n), version: 1, values: { name: 'Ann' } } });
    for (let n = 1; n <= 60; n++) expect((await post(n)).status, `answer ${n}`).toBe(201);
    const limited = await post(61);
    expect(limited.status).toBe(429);
    expect(limited.as<Problem>().code).toBe('E_RATE_LIMITED');
    expect(limited.headers['retry-after']).toBeDefined();
    expect((await store.list('answers', { limit: 1000 })).items).toHaveLength(60);
    time += 61_000;
    expect((await post(61)).status).toBe(201);
  });

  it('T-SEC-006: twenty retries of one answer after a lost connection are not throttled at the default limit', async () => {
    const { app, store } = await makeApp();
    const created = await createForm(app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]));
    await publish(app, FORM, created.revision);
    const post = () => call(app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(1), version: 1, values: { name: 'Ann' } } });
    expect((await post()).status).toBe(201);
    for (let n = 1; n <= 20; n++) expect((await post()).status, `retry ${n}`).toBe(200);
    expect((await store.list('answers', { limit: 100 })).items).toHaveLength(1);
  });

  it('T-SEC-006: the form routes of the designer are not rate limited', async () => {
    const { app } = await makeApp({ config: { rateLimit: { max: 2, windowMs: 60_000 } } });
    for (let n = 0; n < 5; n++) expect((await call(app, 'GET', '/api/forms')).status).toBe(200);
  });
});

describe('errors and logs', () => {
  const SECRET = 'my-secret-passphrase-4711';

  it('T-SEC-007: a store that throws gives E_INTERNAL with no detail of the error, and the log has no message', async () => {
    const inner = createMemoryStore();
    const failing = spyStore(inner, () => new Error(`database said: value "${SECRET}" at /srv/db/secret.ts:12`));
    const { app, logs } = await makeApp({ store: failing.store });
    const r = await call(app, 'GET', `/api/forms/${FORM}?cursor=${SECRET}`);
    expect(r.status).toBe(500);
    expect(r.as<Problem>().code).toBe('E_INTERNAL');
    expect(r.text).not.toContain(SECRET);
    expect(r.text).not.toContain('secret.ts');
    expect(r.as<Problem>().stack).toBeUndefined();
    expect(logs.join('')).not.toContain(SECRET);
    expect(logs.join('')).not.toContain('secret.ts');
  });

  it('T-SEC-007: the text of an answer never appears in the log, in the URL or in the body', async () => {
    const { app, logs } = await makeApp();
    const created = await createForm(app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]));
    await publish(app, FORM, created.revision);
    await call(app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(1), version: 1, values: { name: SECRET } } });
    await call(app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(2), version: 1, values: { name: { evil: SECRET } } } });
    await call(app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: `{"id":"${id(3)}","values":"${SECRET}` });
    await call(app, 'GET', `/api/forms/${FORM}/answers?cursor=${SECRET}`);
    const log = logs.join('');
    expect(log).not.toContain(SECRET);
    const lines = logs.filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Record<string, unknown>);
    const requests = lines.filter((l) => l['msg'] === 'request');
    expect(requests.length).toBeGreaterThanOrEqual(4);
    expect(requests.some((l) => l['route'] === '/api/public/forms/:formId/answers' && l['method'] === 'POST' && l['status'] === 201)).toBe(true);
    for (const line of requests) expect(Object.keys(line).sort()).toEqual(['hostname', 'level', 'method', 'ms', 'msg', 'pid', 'reqId', 'route', 'status', 'time'].sort());
  });

  it('T-SEC-007: a forbidden Host is logged without the Host value', async () => {
    const { app, logs } = await makeApp();
    await call(app, 'GET', '/api/health', { headers: { host: 'attacker-chosen.example' } });
    expect(logs.join('')).not.toContain('attacker-chosen');
  });
});

describe('settings', () => {
  it('T-SEC-008: the default is this computer only, with no warning', () => {
    const config = loadConfig({});
    expect(config).toMatchObject({ host: '127.0.0.1', port: 3000, allowNetwork: false, database: 'memory' });
    expect(networkWarning(config)).toBeUndefined();
    expect(defaultConfig().host).toBe('127.0.0.1');
  });

  it('T-SEC-008: a network address is refused unless PF_ALLOW_NETWORK is set, and then a warning line is printed', () => {
    expect(() => loadConfig({ PF_HOST: '0.0.0.0' })).toThrow(ConfigError);
    expect(() => loadConfig({ PF_HOST: '192.168.1.5', PF_ALLOW_NETWORK: 'no' })).toThrow(/PF_ALLOW_NETWORK/);
    for (const yes of ['1', 'yes']) {
      const config = loadConfig({ PF_HOST: '0.0.0.0', PF_PORT: '8080', PF_ALLOW_NETWORK: yes });
      expect(config).toMatchObject({ host: '0.0.0.0', port: 8080, allowNetwork: true });
      expect(networkWarning(config)).toMatch(/^WARNING: listening on 0\.0\.0\.0:8080/);
    }
  });

  it('T-SEC-008: the network setting alone does not open anything, and loopback stays quiet', () => {
    const config = loadConfig({ PF_ALLOW_NETWORK: '1' });
    expect(config.host).toBe('127.0.0.1');
    expect(networkWarning(config)).toBeUndefined();
  });

  it('T-SEC-008: the database settings are checked at start', () => {
    expect(() => loadConfig({ PF_DATABASE: 'postgres' })).toThrow(/PF_POSTGRES_URL/);
    expect(() => loadConfig({ PF_DATABASE: 'mongo' })).toThrow(/PF_MONGO_URL/);
    expect(() => loadConfig({ PF_DATABASE: 'oracle' })).toThrow(/PF_DATABASE/);
    expect(() => loadConfig({ PF_PORT: '70000' })).toThrow(/PF_PORT/);
    expect(loadConfig({ PF_DATABASE: 'postgres', PF_POSTGRES_URL: 'postgres://u@h/d' }).postgresUrl).toBe('postgres://u@h/d');
    expect(loadConfig({ PF_ALLOWED_HOSTS: 'A.lan, b.lan' }).allowedHosts).toEqual(['a.lan', 'b.lan']);
  });
});

