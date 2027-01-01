import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadFiles, type StaticFiles } from './files.js';
import { call, makeApp, type TestApp } from './testing/app.js';

const SECRET = 'top-secret-outside-the-folder';
let base: string;
let files: StaticFiles;
let t: TestApp;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'pf-files-'));
  const dist = join(base, 'dist');
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(join(dist, 'index.html'), '<!doctype html><html><head><title>Forms</title></head><body><div id="root"></div></body></html>');
  await writeFile(join(dist, 'assets', 'app-1a2b3c.js'), 'console.log("app");');
  await writeFile(join(dist, 'assets', 'app-1a2b3c.css'), 'body{margin:0}');
  await writeFile(join(dist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  await writeFile(join(base, 'secret.txt'), SECRET);
  await symlink(join(base, 'secret.txt'), join(dist, 'linked.txt'));
  files = await loadFiles(dist);
  t = await makeApp({ files });
});

afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

describe('built web files served from memory', () => {
  it('T-SEC-003: the files are read into a map at start, with their content type', () => {
    expect([...files.keys()].sort()).toEqual(['/assets/app-1a2b3c.css', '/assets/app-1a2b3c.js', '/favicon.svg', '/index.html']);
    expect(files.get('/assets/app-1a2b3c.js')?.type).toBe('text/javascript; charset=utf-8');
  });

  it('T-SEC-003: the root gives index.html, assets give their type and a long cache, html is not cached', async () => {
    const root = await call(t.app, 'GET', '/');
    expect(root.status).toBe(200);
    expect(root.type).toBe('text/html; charset=utf-8');
    expect(root.text).toContain('<div id="root">');
    expect(String(root.headers['cache-control'])).toContain('no-cache');
    const js = await call(t.app, 'GET', '/assets/app-1a2b3c.js');
    expect(js.type).toBe('text/javascript; charset=utf-8');
    expect(js.text).toBe('console.log("app");');
    expect(String(js.headers['cache-control'])).toContain('immutable');
    expect((await call(t.app, 'GET', '/assets/app-1a2b3c.css')).type).toBe('text/css; charset=utf-8');
    expect((await call(t.app, 'GET', '/favicon.svg')).type).toBe('image/svg+xml');
    const head = await call(t.app, 'HEAD', '/assets/app-1a2b3c.js');
    expect(head.status).toBe(200);
    expect(head.text).toBe('');
  });

  it('T-SEC-003: a page address without a file falls back to index.html, a missing file does not', async () => {
    for (const url of ['/forms/form-aaaa-0001', '/fill/form-aaaa-0001?x=1', '/a/b/c']) {
      const r = await call(t.app, 'GET', url);
      expect(r.status, url).toBe(200);
      expect(r.text).toContain('<div id="root">');
    }
    for (const url of ['/assets/missing.js', '/nothing.png']) {
      const r = await call(t.app, 'GET', url);
      expect(r.status, url).toBe(404);
      expect(r.type).toContain('application/problem+json');
    }
  });

  it('T-SEC-003: an unknown API path is a problem, never the page, and a write to a page address is refused', async () => {
    const api = await call(t.app, 'GET', '/api/nothing');
    expect(api.status).toBe(404);
    expect(api.type).toContain('application/problem+json');
    const post = await call(t.app, 'POST', '/forms/form-aaaa-0001', { body: {} });
    expect(post.status).toBe(404);
    expect(post.type).toContain('application/problem+json');
  });

  it('T-SEC-003: no path leaves the folder, because a path is only a key of the map', async () => {
    const tries = ['/../secret.txt', '/%2e%2e/secret.txt', '/assets/..%2f..%2fsecret.txt', '/assets/../../secret.txt', '/..%5csecret.txt', '/linked.txt', '/%00', '//etc/passwd', '/assets/%2e%2e/index.html/..', '/index.html%00.js'];
    for (const url of tries) {
      const r = await call(t.app, 'GET', url);
      expect(r.text, url).not.toContain(SECRET);
      expect([200, 400, 404], url).toContain(r.status);
    }
    expect(files.has('/linked.txt')).toBe(false);
  });

  it('T-SEC-001: the files are also behind the Host check', async () => {
    const r = await call(t.app, 'GET', '/', { headers: { host: 'evil.example' } });
    expect(r.status).toBe(403);
  });

  it('T-SEC-003: without built files the root is a problem, not a crash', async () => {
    const bare = await makeApp({ files: new Map() });
    const r = await call(bare.app, 'GET', '/');
    expect(r.status).toBe(404);
  });
});
