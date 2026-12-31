import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';

import {sha256} from './build-identity.ts';
declare const __AURORA_CLIENT_HASHES__:Record<string,string>;

/** Fixed product routes and build assets only; never resolves a client-supplied filesystem path. */
export function serveProductUi(request: IncomingMessage, response: ServerResponse,token=''): boolean {
  if (request.method !== 'GET') return false;
  const path = request.url?.split('?', 1)[0] ?? '';
  const isPage = path === '/' || path === '/assistant' || path === '/settings' || path === '/help' || path === '/knowledge' || path === '/starmap' || path === '/goals' || path === '/mail' || path === '/cases' || path === '/tasks' || /^\/(cases|projects|tasks)\/[0-9a-f-]{36}$/u.test(path);
  const asset = path === '/assets/app.js' ? ['app.js', 'text/javascript; charset=utf-8']
    : path === '/assets/app.css' ? ['app.css', 'text/css; charset=utf-8']
      : isPage ? ['index.html', 'text/html; charset=utf-8'] : undefined;
  if (!asset) return false;
  try {
    const bytes = readFileSync(new URL(`../../dist/client/${asset[0]}`, import.meta.url));
    // A running built Host must not serve a later rebuild from the same directory.
    if(typeof __AURORA_CLIENT_HASHES__!=='undefined'&&sha256(bytes)!==__AURORA_CLIENT_HASHES__[asset[0]!])
      throw Error('Client build changed');
    response.writeHead(200, { 'Content-Type': asset[1]!, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
    });
    response.end(isPage&&token?bytes.toString().replace('<head>','<head><meta name="aurora-generation" content="'+token+'">'):bytes);
  } catch {
    response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ contract: 'aurora.error/1', error: { code: 'UI_UNAVAILABLE', message: 'The product build is not available.' } }));
  }
  return true;
}
