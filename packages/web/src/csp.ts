import type { Plugin } from 'vite';

/**
 * The policy of the server (packages/server/src/guards.ts) without frame-ancestors, which a meta tag ignores.
 * GitHub Pages cannot set headers, so the on-device build carries the policy in the page itself (NF-SEC-02).
 */
export const deviceCsp = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"].join('; ');

/** The scan check also runs WebAssembly, for reading text. Nothing else is opened (D-55). */
export const scanCsp = deviceCsp.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'");

/** Adds the meta tag to the pages for the device build only. The server build gets its policy as a header. */
export function deviceCspPlugin(mode: string | undefined): Plugin {
  return {
    name: 'pf-device-csp',
    transformIndexHtml(html, page?: { path?: string }) {
      if (mode !== 'device') return html;
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${page?.path?.endsWith('/scan-test.html') ? scanCsp : deviceCsp}" />`);
    },
  };
}
