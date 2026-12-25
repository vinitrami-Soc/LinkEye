// Follows a link one hop at a time. Redirects are never automatic: every Location is parsed again and goes
// back through checkUrl, and the connection itself goes through guardedLookup (THREAT-MODEL T1, T2).
import type { StopReason } from '../src/model.js';
import { passesOn, registrable } from './domain.js';
import { BlockedError, checkUrl } from './guard.js';
import { hiddenLink } from './hidden.js';
import type { Certificate, Fetcher, HopAnswer } from './request.js';

export interface RawHop {
  url: URL;
  /** HTTP status, or null when the hop was refused or did not answer. */
  status: number | null;
  /** The page did not send us to another website, but its address carries another link, which is the next hop. */
  hides?: boolean;
  cert?: Certificate | undefined;
}

export interface FollowResult {
  hops: RawHop[];
  stopped: StopReason | null;
}

export interface FollowOptions {
  fetcher: Fetcher;
  maxHops: number;
  hopMs: number;
  /** The overall deadline for the whole check. */
  signal: AbortSignal;
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const TLS_CODES = /^(ERR_TLS|ERR_SSL|CERT_|UNABLE_TO_|DEPTH_ZERO|SELF_SIGNED|ERR_OSSL|HOSTNAME_MISMATCH)/;

export function withoutCredentials(url: URL): URL {
  const clean = new URL(url.href);
  clean.username = '';
  clean.password = '';
  return clean;
}

function classify(err: unknown, signal: AbortSignal): StopReason {
  if (err instanceof BlockedError) return 'blocked';
  const e = err as { name?: string; code?: string; cause?: { code?: string } };
  if (signal.aborted || e?.name === 'AbortError' || e?.name === 'TimeoutError') return 'timeout';
  const code = e?.code ?? e?.cause?.code ?? '';
  if (TLS_CODES.test(code)) return 'tls';
  return 'unreachable';
}

function staysOn(url: URL, location: string): boolean {
  return URL.canParse(location, url.href) && registrable(new URL(location, url).hostname) === registrable(url.hostname);
}

export async function follow(start: URL, opts: FollowOptions): Promise<FollowResult> {
  const hops: RawHop[] = [];
  let url = withoutCredentials(start);
  for (let i = 0; i < opts.maxHops; i++) {
    const refusal = checkUrl(url);
    if (refusal) {
      hops.push({ url, status: null });
      return { hops, stopped: refusal === 'address' ? 'blocked' : refusal };
    }
    if (opts.signal.aborted) {
      hops.push({ url, status: null });
      return { hops, stopped: 'timeout' };
    }
    const hopSignal = AbortSignal.any([opts.signal, AbortSignal.timeout(opts.hopMs)]);
    let answer: HopAnswer;
    try {
      answer = await opts.fetcher(url, 'HEAD', hopSignal);
      // Many sites refuse or mishandle HEAD from bots; one GET (body never read) gives the real answer.
      if (answer.status >= 400) answer = await opts.fetcher(url, 'GET', hopSignal);
    } catch (err) {
      hops.push({ url, status: null });
      return { hops, stopped: classify(err, hopSignal) };
    }
    const moves = REDIRECTS.has(answer.status) && answer.location ? answer.location : null;
    // A well-known redirect page may send a checker round its own website (Facebook, to its login page) instead of
    // on to the link it carries, so staying on that website counts as not moving.
    const inner = !moves || (passesOn(url.hostname) && staysOn(url, moves)) ? hiddenLink(url) : null;
    if (inner) {
      hops.push({ url, status: answer.status, hides: true, cert: answer.cert });
      url = withoutCredentials(inner);
      continue;
    }
    hops.push({ url, status: answer.status, cert: answer.cert });
    if (!moves) return { hops, stopped: null };
    let next: URL;
    try {
      next = new URL(moves, url);
    } catch {
      return { hops, stopped: 'unreachable' };
    }
    url = next.protocol === 'http:' || next.protocol === 'https:' ? withoutCredentials(next) : next;
  }
  return { hops, stopped: 'too-many-hops' };
}
