import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { HttpProblem } from './problem.js';

export interface StaticFile {
  body: Buffer;
  type: string;
  cache: string;
}

/** The built web files by URL path, such as `/assets/app-1a2b3c.js`. They are read once, at start (D-13). */
export type StaticFiles = Map<string, StaticFile>;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function cacheFor(path: string): string {
  if (path.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  return 'no-cache';
}

/** Reads every regular file under `dir`. Links are not followed. A missing folder gives an empty map. */
export async function loadFiles(dir: string): Promise<StaticFiles> {
  const files: StaticFiles = new Map();
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true, recursive: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    const path = `/${relative(dir, full).split(sep).join('/')}`;
    files.set(path, { body: await readFile(full), type: TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream', cache: cacheFor(path) });
  }
  return files;
}

/**
 * Serves the map. A URL path is looked up as a key, and nothing else touches the disk, so no path can leave the folder.
 * An address without a file extension gets index.html, so the page router can take over.
 */
export function registerFiles(app: FastifyInstance, files: StaticFiles): void {
  app.get('/*', (request, reply) => {
    const raw = request.url.split('?')[0] ?? '/';
    if (raw === '/api' || raw.startsWith('/api/')) throw new HttpProblem('E_NOT_FOUND', 'There is nothing at this address.');
    let path: string;
    try {
      path = decodeURIComponent(raw);
    } catch {
      throw new HttpProblem('E_NOT_FOUND', 'There is nothing at this address.');
    }
    if (path === '/') path = '/index.html';
    let file = files.get(path);
    if (!file && extname(path) === '') file = files.get('/index.html');
    if (!file) throw new HttpProblem('E_NOT_FOUND', 'There is nothing at this address.');
    return reply.header('cache-control', file.cache).type(file.type).send(file.body);
  });
}
