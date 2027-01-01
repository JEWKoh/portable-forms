import { describe, expect, it } from 'vitest';
import { deviceCsp, deviceCspPlugin } from './csp';

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>Portable Forms</title></head><body></body></html>';

function transform(mode: string | undefined): string {
  const plugin = deviceCspPlugin(mode);
  const hook = plugin.transformIndexHtml;
  if (typeof hook !== 'function') throw new Error('transformIndexHtml expected');
  return hook.call({} as never, PAGE, {} as never) as string;
}

describe('content security policy of the on-device build', () => {
  it('T-SEC-009: the device build gets a policy in a meta tag, first in the head, with the strict directives', () => {
    const html = transform('device');
    expect(html).toContain('<meta http-equiv="Content-Security-Policy" content="');
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<title>'));
    for (const directive of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"]) {
      expect(deviceCsp, directive).toContain(directive);
      expect(html).toContain(directive);
    }
    expect(html).not.toContain('unsafe-inline');
    expect(html).not.toContain('unsafe-eval');
  });

  it('T-SEC-009: a meta tag cannot carry frame-ancestors, so the device policy leaves it out', () => {
    expect(deviceCsp).not.toContain('frame-ancestors');
  });

  it('T-SEC-009: the server build keeps its page as it is, because the server sends the header', () => {
    expect(transform(undefined)).toBe(PAGE);
    expect(transform('server')).toBe(PAGE);
  });
});
