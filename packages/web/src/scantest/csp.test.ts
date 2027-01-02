import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deviceCsp, deviceCspPlugin, scanCsp } from '../csp';

const PAGE = '<!doctype html><html lang="en"><head><title>Portable Forms</title></head><body></body></html>';

function policyOf(path: string): string {
  const hook = deviceCspPlugin('device').transformIndexHtml;
  if (typeof hook !== 'function') throw new Error('transformIndexHtml expected');
  const html = hook.call({} as never, PAGE, { path } as never) as string;
  return /content="([^"]+)"/.exec(html)?.[1] ?? '';
}

describe('T-SCN-006: the policies of the scan check', () => {
  it('only the scan check may run WebAssembly, and no page of ours may use eval', () => {
    expect(policyOf('/index.html')).toBe(deviceCsp);
    expect(policyOf('/scan-test.html')).toBe(scanCsp);
    expect(scanCsp.replace(" 'wasm-unsafe-eval'", '')).toBe(deviceCsp);
    expect(scanCsp).not.toContain("'unsafe-eval'");
  });

  it('the frame of OpenCV starts from nothing and opens only its own scripts', () => {
    const html = readFileSync(new URL('./frame.html', import.meta.url), 'utf8');
    expect(/content="([^"]+)"/.exec(html)?.[1]).toBe("default-src 'none'; connect-src data:; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'");
  });
});
