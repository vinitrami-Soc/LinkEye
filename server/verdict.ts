// Turns a followed route into what the page shows: a verdict, reasons in plain words (biggest first) and
// every stop. Rules are the table in docs/SPEC.md. "Looks safe" is worded as "No red flags found".
import type { Flag, Hop, HopKind, Level, LinkResult } from '../src/model.js';
import { brandCheck, hostingPlatform, isIpHost, isShortener, registrable, riskyTld, scriptWarning } from './domain.js';
import type { FollowResult } from './follow.js';

const NOTES: Record<HopKind, string> = {
  start: 'Where the link starts.',
  shortener: 'A link shortener. It hides where the link is really going.',
  tracking: 'A tracking redirect. It records the click, then passes you on.',
  redirect: 'Sent you on to another address.',
  final: 'The page you would land on.',
};

const STOP_NOTES: Record<string, string> = {
  timeout: 'Didn’t answer in time.',
  blocked: 'Points into a private network. We didn’t follow it.',
  port: 'Uses an unusual port. We didn’t follow it.',
  unreachable: 'Couldn’t be reached.',
  'too-many-hops': 'Still redirecting after 10 stops.',
  tls: 'Its security certificate failed.',
  scheme: 'Isn’t a web address. We didn’t follow it.',
};

// How a stop reason reads inside a sentence ("We couldn’t follow this link to the end: …").
const STOP_REASONS: Record<string, string> = {
  timeout: 'the website didn’t answer in time',
  port: 'it uses an unusual port, so we didn’t follow it',
  unreachable: 'the website couldn’t be reached',
  'too-many-hops': 'it was still redirecting after 10 stops',
  tls: 'the website’s security certificate failed',
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function host(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '');
}

/** `listed`: the `href`s of stops that URLhaus lists as spreading malware right now. */
export function buildResult(input: URL, route: FollowResult, ageDays: number | null, listed: ReadonlySet<string> = new Set()): LinkResult {
  const last = route.hops.at(-1)!;
  const finalHost = host(last.url);
  const reached = route.stopped === null;
  const danger: string[] = [];
  const warn: string[] = [];

  const hops: Hop[] = route.hops.map((h, i) => {
    const isLast = i === route.hops.length - 1;
    const shortener = isShortener(host(h.url));
    const kind: HopKind = isLast && reached ? 'final' : shortener ? 'shortener' : i === 0 ? 'start' : 'redirect';
    const flags: Flag[] = [];
    if (listed.has(h.url.href)) flags.push({ severity: 'danger', text: 'On a public list of malware links' });
    if (shortener) flags.push({ severity: 'warn', text: 'Hides the real address' });
    if (isLast && route.stopped) flags.push({ severity: route.stopped === 'blocked' ? 'danger' : 'warn', text: STOP_NOTES[route.stopped]! });
    return {
      n: i + 1,
      host: host(h.url),
      domain: registrable(host(h.url)) ?? host(h.url),
      kind,
      status: h.status,
      note: isLast && route.stopped ? STOP_NOTES[route.stopped]! : NOTES[kind],
      flags,
    };
  });

  const domain = registrable(finalHost);
  const shown = domain ?? finalHost;
  const brand = brandCheck(finalHost);
  // Proof of a trick counts where the link starts (the address the message shows) as well as where it ends:
  // a scam address can bounce a checker on to a clean site.
  const startHost = host(input);
  const pretend = [finalHost, startHost]
    .map((h) => ({ site: registrable(h) ?? h, hit: brandCheck(h) }))
    .find(({ hit }) => hit?.kind === 'decoy' || hit?.kind === 'lookalike');
  const platform = hostingPlatform(finalHost);
  // Strong signs: one alone means Be careful; two together mean Likely scam (docs/SPEC.md).
  const strong: string[] = [];

  const malware = route.hops.some((h) => listed.has(h.url.href));
  if (malware) danger.push('URLhaus, a public list of links that spread malware, has this link on it and marks it as active.');
  if (route.stopped === 'blocked') danger.push('This link points into a private network, which a real website never does.');
  if (route.stopped === 'scheme') danger.push('The link tried to send you somewhere that isn’t a web page.');
  if (input.username || input.password) {
    danger.push(`Everything before the @ in this link is ignored. The real website is ${shown}.`);
  }
  if (isIpHost(finalHost) || isIpHost(startHost)) danger.push('The link goes to a bare number, not a named website.');
  if (pretend?.hit?.kind === 'decoy') {
    danger.push(`The address puts ${pretend.hit.brand}’s real address in front of a different website, ${pretend.site}. Scammers do this to fool a quick glance.`);
  }
  if (pretend?.hit?.kind === 'lookalike') danger.push(`${pretend.site} is spelled to look like ${pretend.hit.brand}, with letters swapped for look-alikes.`);

  if (brand?.kind === 'name') strong.push(`The address contains the name ${brand.brand}, but the website belongs to ${shown}.`);
  if (brand?.kind === 'typo') strong.push(`${shown} is one letter away from ${brand.brand}’s name.`);
  if (ageDays !== null && ageDays < 30) strong.push(`The website was registered ${plural(ageDays, 'day')} ago. Scam websites are usually brand new.`);
  if (platform) strong.push(`This website is on ${platform}, where anyone can make a site for free, so its age can’t be checked.`);
  const tld = riskyTld(finalHost);
  if (tld) strong.push(`The ending ${tld} is cheap and common in scam texts.`);

  // A few months old is normal for an honest new site, so on its own it is a fact (the counters show it), not a
  // warning. It joins the reasons only when something else is wrong. Under 30 days stays a strong sign above.
  const young = ageDays !== null && ageDays >= 30 && ageDays < 180 ? `The website is only ${plural(Math.max(1, Math.round(ageDays / 30)), 'month')} old.` : null;
  if (scriptWarning(finalHost) && brand?.kind !== 'lookalike') warn.push('The address uses letters from another alphabet that can look like English ones.');
  if (hops.some((h) => h.kind === 'shortener')) warn.push('A link shortener hid where the link was going.');
  if (route.hops.length > 3) warn.push(`The link bounced through ${route.hops.length} addresses before landing.`);
  // Only a page that was actually served counts: a 403 or 500 to our check is a refusal, not an unencrypted page.
  if (reached && last.url.protocol === 'http:' && last.status !== null && last.status < 400) warn.push('The last page isn’t encrypted.');
  const incomplete = route.stopped !== null && route.stopped !== 'blocked' && route.stopped !== 'scheme';
  if (incomplete) warn.push(`We couldn’t follow this link to the end: ${STOP_REASONS[route.stopped!]}.`);
  if (young && (danger.length || strong.length || warn.length)) warn.unshift(young);

  const escalated = strong.length >= 2;
  const level: Level = danger.length || escalated ? 'scam' : strong.length || warn.length ? 'careful' : 'safe';
  const ends = route.stopped ? `It got as far as ${shown}.` : `It ends up on ${shown}.`;
  const summary =
    level === 'safe'
      ? `No red flags found. ${ends}`
      : malware
        ? `This link is on a public list of links that spread malware. ${ends}`
        : pretend?.hit
          ? `This link pretends to be ${pretend.hit.brand}. ${ends}`
          : level === 'scam' && brand
            ? `This link uses the name ${brand.brand}, but the website isn’t ${brand.brand}’s. ${ends}`
            : level === 'scam'
              ? `This link has strong signs of a scam. ${ends}`
              : incomplete
                ? `We couldn’t finish checking this link. ${ends}`
                : `Something about this link looks off. ${ends}`;

  return {
    level,
    summary,
    reasons: [
      ...danger.map((text) => ({ severity: 'danger' as const, text })),
      ...strong.map((text) => ({ severity: escalated ? ('danger' as const) : ('warn' as const), text })),
      ...warn.map((text) => ({ severity: 'warn' as const, text })),
    ],
    hops,
    finalUrl: last.url.href,
    partial: incomplete,
    input: input.href,
    domain,
    ageDays,
    stopped: route.stopped,
  };
}
