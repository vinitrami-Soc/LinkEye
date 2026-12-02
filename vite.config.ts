import type { IncomingMessage } from 'node:http';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// `npm run dev` only: serves POST /api/inspect from api/inspect.ts, the same code Vercel runs, so the
// page works end to end on a laptop. Not part of any build.
function devApi(): Plugin {
  const body = (req: IncomingMessage) =>
    new Promise<string>((done, fail) => {
      let text = '';
      req.on('data', (chunk) => {
        text += chunk;
        if (text.length > 8192) req.destroy();
      });
      req.on('end', () => done(text));
      req.on('error', fail);
    });
  return {
    name: 'linkeye-dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/inspect', async (req, res) => {
        const api = await server.ssrLoadModule('/api/inspect.ts');
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
        headers.set('x-forwarded-for', req.socket.remoteAddress ?? 'local');
        const method = req.method ?? 'GET';
        const request = new Request('http://localhost/api/inspect', { method, headers, body: method === 'POST' ? await body(req) : undefined });
        const response: Response = await (method === 'POST' ? api.POST : api.GET)(request);
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await response.text());
      });
    },
  };
}

// The CSP LinkEye will ship with (see docs/THREAT-MODEL.md, Phase 1). The preview server sends it
// now so that any inline script or style, or any outside host, fails the end-to-end tests early.
export const csp = [
  "default-src 'none'",
  // 'wasm-unsafe-eval' lets the QR polyfill compile its WebAssembly; it does not allow JS eval.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  // The web app manifest and the share-target service worker (public/sw.js), both from LinkEye itself.
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export default defineConfig({
  plugins: [devApi()],
  build: {
    target: 'es2023',
    // A data: URI would break img-src and font-src 'self', so nothing is inlined.
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        about: resolve(import.meta.dirname, 'about/index.html'),
        privacy: resolve(import.meta.dirname, 'privacy/index.html'),
      },
    },
  },
  preview: {
    headers: { 'Content-Security-Policy': csp },
  },
});
