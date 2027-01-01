import { request } from 'node:http';
import { describe, expect, it } from 'vitest';
import { createMemoryBackend, StepError, type Backend } from './backend.js';
import { startServer } from './start.js';
import { testConfig } from './testing/app.js';

describe('starting the server', () => {
  it('T-STO-006: the server does not start on a database with the wrong step, and closes what it opened', async () => {
    let closed = false;
    const backend: Backend = { ...createMemoryBackend(), step: () => Promise.resolve(0), close: () => ((closed = true), Promise.resolve()) };
    await expect(startServer(testConfig({ port: 0 }), backend)).rejects.toThrow(StepError);
    expect(closed).toBe(true);
  });

  it('T-SEC-008: it listens on 127.0.0.1 by default and answers the health route with the step', async () => {
    const server = await startServer(testConfig({ port: 0, webDir: '/nonexistent-folder' }), createMemoryBackend());
    try {
      const address = server.app.server.address();
      expect(address).toMatchObject({ address: '127.0.0.1' });
      const port = typeof address === 'object' && address ? address.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ status: 'ok', step: 1 });
      // fetch does not let a program set Host, so this request is made with node:http.
      const foreign = await new Promise<number>((resolve, reject) => {
        const req = request({ host: '127.0.0.1', port, path: '/api/health', headers: { host: 'evil.example' } }, (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        });
        req.on('error', reject);
        req.end();
      });
      expect(foreign).toBe(403);
    } finally {
      await server.close();
    }
  });
});
