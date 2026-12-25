// Checks the links in a text: up to 3, in parallel, inside one overall deadline.
import type { InspectResponse, Level, LinkResult } from '../src/model.js';
import type { Blocks } from './blocklists.js';
import { icannDomain, passesOn, registrable, sharedDomain } from './domain.js';
import { type FollowResult, follow } from './follow.js';
import { extractLinks, toUrl } from './links.js';
import { MESSAGE_STEPS } from './next.js';
import type { Registration } from './rdap.js';
import { messageSigns } from './signs.js';
import type { Fetcher } from './request.js';
import type { Malware } from './urlhaus.js';
import { buildResult, lastWebStop } from './verdict.js';

export interface Deps {
  fetcher: Fetcher;
  age: (domain: string, signal: AbortSignal) => Promise<Registration | null>;
  /** What a list of known malware links says about these links and their hosts; null when it couldn't be checked. */
  listed: (urls: URL[], signal: AbortSignal) => Promise<Malware | null>;
  /** Which live lists of dangerous websites block each of these names right now, and which could be asked. */
  blocked: (hosts: string[], signal: AbortSignal) => Promise<Map<string, Blocks>>;
  maxHops: number;
  hopMs: number;
  totalMs: number;
}

export const MAX_LINKS = 3;
const RANK: Record<Level, number> = { scam: 0, careful: 1, safe: 2 };

export class NoLinkError extends Error {}

async function inspectOne(start: URL, deps: Deps, signal: AbortSignal): Promise<LinkResult> {
  const route = await follow(start, { fetcher: deps.fetcher, maxHops: deps.maxHops, hopMs: deps.hopMs, signal });
  // A private address never leaves the server, and a stop that isn't a web address has no host to ask about.
  const web = route.hops
    .map((h) => h.url)
    .filter((u, i, all) => (u.protocol === 'http:' || u.protocol === 'https:') && !(route.stopped === 'blocked' && i === all.length - 1));
  const ask = web.length > 0 && !signal.aborted;
  const listed = ask ? deps.listed(web, signal).catch(() => null) : null;
  const blocks = ask ? deps.blocked(web.map((u) => u.hostname), signal).catch(() => null) : null;

  // Each registry is asked once, however many stops share a website. A site under a shared domain (pages.dev,
  // uk.com) has no registration of its own: asking would return the shared domain's age.
  const ages = new Map<string, Promise<Registration | null>>();
  const age = (host: string): Promise<Registration | null> => {
    const domain = sharedDomain(host) ? null : icannDomain(host);
    if (!domain || signal.aborted) return Promise.resolve(null);
    const known = ages.get(domain) ?? deps.age(domain, signal).catch(() => null);
    ages.set(domain, known);
    return known;
  };
  const judge = async (r: FollowResult): Promise<LinkResult> => {
    const last = lastWebStop(r).url.hostname;
    const moved = registrable(start.hostname) !== registrable(last) && !passesOn(start.hostname) && r.stopped !== 'blocked';
    const [end, begin] = await Promise.all([r.stopped === 'blocked' ? null : age(last), moved ? age(start.hostname) : null]);
    return buildResult(start, r, end?.days ?? null, { registered: end?.date ?? null, registrar: end?.registrar ?? null, startAgeDays: begin?.days ?? null, listed: await listed, blocks: await blocks });
  };

  // A page that only carries another link is still the page the visitor lands on, unless it exists to pass people
  // on (google.com/url). So it is judged as an end of its own, and the worse of the two answers is shown.
  const results = [await judge(route)];
  for (const [i, h] of [...route.hops.entries()].reverse()) {
    if (h.hides && !passesOn(h.url.hostname)) results.push(await judge({ hops: [...route.hops.slice(0, i), { url: h.url, status: h.status, cert: h.cert }], stopped: null }));
  }
  return results.reduce((best, r) => (RANK[r.level] <= RANK[best.level] ? r : best));
}

export async function inspectText(text: string, deps: Deps): Promise<InspectResponse> {
  const urls = extractLinks(text)
    .map(toUrl)
    .filter((u): u is URL => u !== null);
  const signs = messageSigns(text);
  const checkedAt = () => new Date().toISOString();
  if (urls.length === 0) {
    if (signs.length === 0) throw new NoLinkError();
    return { results: [], more: 0, checkedAt: checkedAt(), signs, next: MESSAGE_STEPS };
  }
  const picked = urls.slice(0, MAX_LINKS);
  const signal = AbortSignal.timeout(deps.totalMs);
  const results = await Promise.all(picked.map((u) => inspectOne(u, deps, signal)));
  results.sort((a, b) => RANK[a.level] - RANK[b.level]);
  return { results, more: urls.length - picked.length, checkedAt: checkedAt(), signs };
}
