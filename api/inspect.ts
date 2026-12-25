// The one Vercel Function: POST /api/inspect on the Node.js runtime. Wiring only; the logic is in server/.
import { makeBlockLookup } from '../server/blocklists.js';
import { guardedLookup } from '../server/guard.js';
import { handleInspect } from '../server/handler.js';
import type { Deps } from '../server/inspect.js';
import { makeLimiter } from '../server/ratelimit.js';
import { makeAgeLookup } from '../server/rdap.js';
import { makeRequest } from '../server/request.js';
import { makeUrlhausLookup } from '../server/urlhaus.js';

const deps: Deps = {
  fetcher: makeRequest(guardedLookup()),
  age: makeAgeLookup(),
  listed: makeUrlhausLookup(process.env.URLHAUS_AUTH_KEY),
  blocked: makeBlockLookup(),
  maxHops: 10,
  hopMs: 4000,
  totalMs: 8000,
};

const limiter = makeLimiter();

export function POST(request: Request): Promise<Response> {
  return handleInspect(request, deps, limiter);
}

export function GET(request: Request): Promise<Response> {
  return handleInspect(request, deps, limiter);
}
