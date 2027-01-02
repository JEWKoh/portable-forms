import type { FastifyInstance } from 'fastify';
import { isLoopback, type ServerConfig } from './config.js';
import { HttpProblem } from './problem.js';

const HOST = /^(\[[0-9a-f:.]+\]|[a-z0-9][a-z0-9.-]*)(?::\d{1,5})?$/i;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const WILDCARD = new Set(['0.0.0.0', '::', '[::]']);

/** The address of a Host header, lower case and without the port. Undefined when it is not a plain host. */
function hostName(header: string | undefined): string | undefined {
  if (header === undefined) return undefined;
  const match = HOST.exec(header);
  return match?.[1]?.toLowerCase();
}

/** The host names this server answers to (D-14). */
function allowedName(config: ServerConfig): (name: string) => boolean {
  const names = new Set(['127.0.0.1', 'localhost', '[::1]', ...config.allowedHosts]);
  const host = config.host.toLowerCase();
  if (!WILDCARD.has(host)) names.add(host.includes(':') && !host.startsWith('[') ? `[${host}]` : host);
  // Opened to a network on purpose: the machine is reached by its address. A name still has to be listed, so rebinding does not work.
  const anyAddress = config.allowNetwork && !isLoopback(config.host) && WILDCARD.has(host);
  return (name) => names.has(name) || (anyAddress && (IPV4.test(name) || name.startsWith('[')));
}

/** Host and Origin must be this server's own (NF-SEC-01). First check of every request. */
export function registerHostCheck(app: FastifyInstance, config: ServerConfig): void {
  const allowed = allowedName(config);
  app.addHook('onRequest', (request, _reply, done) => {
    const header = request.headers.host;
    const name = hostName(header);
    const origin = request.headers.origin;
    let ok = name !== undefined && allowed(name);
    if (ok && origin !== undefined) {
      try {
        const url = new URL(origin);
        ok = (url.protocol === 'http:' || url.protocol === 'https:') && url.host.toLowerCase() === header?.toLowerCase();
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      done(new HttpProblem('E_HOST_FORBIDDEN', 'This address or origin is not allowed.'));
      return;
    }
    done();
  });
}

const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"].join('; ');

/** The scan page and its reader of text run WebAssembly. Nothing else is opened for them (D-55). */
const SCAN_CSP = CSP.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'");
/** OpenCV needs eval. It gets it only inside a closed frame that starts from nothing and that only our own page may show. */
const FRAME_CSP = "default-src 'none'; connect-src data:; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; frame-ancestors 'self'";
/** The closed frame has no origin, so a script for the same origin only would not reach it. Both files are public code. */
const FRAME_SCRIPTS = new Set(['/scan/opencv.js', '/scan/frame.js']);

function policyFor(path: string): string {
  if (path === '/scan/frame.html') return FRAME_CSP;
  return path === '/scan.html' || path === '/scan/worker.min.js' ? SCAN_CSP : CSP;
}

/** The headers of every reply (NF-SEC-02). */
export function registerHeaders(app: FastifyInstance): void {
  app.addHook('onSend', (request, reply, payload, done) => {
    const path = request.url.split('?')[0] ?? '/';
    void reply
      .header('content-security-policy', policyFor(path))
      .header('x-content-type-options', 'nosniff')
      .header('referrer-policy', 'no-referrer')
      .header('x-frame-options', path === '/scan/frame.html' ? 'SAMEORIGIN' : 'DENY')
      .header('cross-origin-resource-policy', FRAME_SCRIPTS.has(path) ? 'cross-origin' : 'same-origin')
      .header('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    if (request.url.startsWith('/api/')) void reply.header('cache-control', 'no-store');
    done(null, payload);
  });
}

interface Window {
  start: number;
  count: number;
}

/** A fixed window per client address, in memory, for the answer endpoint only (NF-SEC-04). */
export function registerRateLimit(app: FastifyInstance, config: ServerConfig, now: () => Date): void {
  const { max, windowMs } = config.rateLimit;
  const windows = new Map<string, Window>();
  app.addHook('preValidation', (request, reply, done) => {
    if (request.method !== 'POST' || request.routeOptions.url !== '/api/public/forms/:formId/answers') {
      done();
      return;
    }
    const time = now().getTime();
    if (windows.size > 1000) for (const [key, w] of windows) if (time - w.start >= windowMs) windows.delete(key);
    let w = windows.get(request.ip);
    if (!w || time - w.start >= windowMs) {
      w = { start: time, count: 0 };
      windows.set(request.ip, w);
    }
    w.count++;
    if (w.count > max) {
      void reply.header('retry-after', String(Math.max(1, Math.ceil((w.start + windowMs - time) / 1000))));
      done(new HttpProblem('E_RATE_LIMITED', 'Too many answers in a short time. Try again in a minute.'));
      return;
    }
    done();
  });
}
