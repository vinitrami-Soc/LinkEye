// Checks the links in a text: up to 3, in parallel, inside one overall deadline.
import type { InspectResponse, Level, LinkResult } from '../src/model.js';
import { hostingPlatform, icannDomain } from './domain.js';
import { follow } from './follow.js';
import { extractLinks, toUrl } from './links.js';
import type { Registration } from './rdap.js';
import { messageSigns } from './signs.js';
import type { Fetcher } from './request.js';
import { buildResult, lastWebStop } from './verdict.js';

export interface Deps {
  fetcher: Fetcher;
  age: (domain: string, signal: AbortSignal) => Promise<Registration | null>;
  /** The `href`s of these links that a list of known malware links has on it right now; null when it couldn't be checked. */
  listed: (urls: URL[], signal: AbortSignal) => Promise<Set<string> | null>;
  maxHops: number;
  hopMs: number;
  totalMs: number;
}

export const MAX_LINKS = 3;
const RANK: Record<Level, number> = { scam: 0, careful: 1, safe: 2 };

export class NoLinkError extends Error {}

async function inspectOne(start: URL, deps: Deps, signal: AbortSignal): Promise<LinkResult> {
  const route = await follow(start, { fetcher: deps.fetcher, maxHops: deps.maxHops, hopMs: deps.hopMs, signal });
  const last = lastWebStop(route);
  // A site on a hosting platform has no registration of its own: asking would return the platform's age.
  const host = last.url.hostname;
  const domain = route.stopped === 'blocked' || hostingPlatform(host) ? null : icannDomain(host);
  // A private address never leaves the server, and a stop that isn't a web address has no host to ask about.
  const web = route.hops
    .map((h) => h.url)
    .filter((u, i, all) => (u.protocol === 'http:' || u.protocol === 'https:') && !(route.stopped === 'blocked' && i === all.length - 1));
  const [registration, listed] = await Promise.all([
    domain && !signal.aborted ? deps.age(domain, signal).catch(() => null) : null,
    web.length && !signal.aborted ? deps.listed(web, signal).catch(() => null) : null,
  ]);
  return buildResult(start, route, registration?.days ?? null, { registered: registration?.date ?? null, listed });
}

export async function inspectText(text: string, deps: Deps): Promise<InspectResponse> {
  const urls = extractLinks(text)
    .map(toUrl)
    .filter((u): u is URL => u !== null);
  if (urls.length === 0) throw new NoLinkError();
  const picked = urls.slice(0, MAX_LINKS);
  const signal = AbortSignal.timeout(deps.totalMs);
  const results = await Promise.all(picked.map((u) => inspectOne(u, deps, signal)));
  results.sort((a, b) => RANK[a.level] - RANK[b.level]);
  return { results, more: urls.length - picked.length, checkedAt: new Date().toISOString(), signs: messageSigns(text) };
}
