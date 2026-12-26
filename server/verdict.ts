// Turns a followed route into what the page shows: a verdict, reasons in plain words (biggest first) and
// every stop. Rules are the table in docs/SPEC.md. "Looks safe" is worded as "No red flags found".
import { STATUS_CODES } from 'node:http';
import type { Check, CheckState, Flag, Hop, HopKind, Level, LinkResult } from '../src/model.js';
import { BRAND_COUNT, belongsTo, brandCheck, ending, isIpHost, isShortener, openHost, ownSite, passesOn, registrable, riskyTld, scriptWarning, serverName, sharedDomain } from './domain.js';
import type { Blocks } from './blocklists.js';
import type { FollowResult } from './follow.js';
import { nextSteps } from './next.js';
import type { Malware } from './urlhaus.js';

const NOTES: Record<HopKind, string> = {
  start: 'Where the link starts.',
  shortener: 'A link shortener. It hides where the link is really going.',
  hides: 'Holds another link inside its address. We followed that one too.',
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

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** 2026-10-20 as "20 October 2026": the same words for every visitor, whatever their browser's language. */
function day(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}

const ago = (days: number) => (days >= 365 ? `${plural(Math.floor(days / 365), 'year')} ago` : `${plural(days, 'day')} ago`);

/** What the server's lookups found, beyond the route itself. */
export interface Lookups {
  /** The day the registry says the last stop's domain was registered (YYYY-MM-DD), or null when unknown. */
  registered?: string | null;
  /** The company it was registered through, as the registry names it. */
  registrar?: string | null;
  /** Days since the first stop's domain was registered, when the link moved on to another website. */
  startAgeDays?: number | null;
  /** What URLhaus says about the stops and their hosts; null when it couldn't be checked. */
  listed?: Malware | null;
  /** What the live lists of dangerous websites said about each stop's name; null when they couldn't be asked. */
  blocks?: ReadonlyMap<string, Blocks> | null;
}

/** The live lists, in the order they are named to the reader. */
const LISTS = ['Cloudflare', 'Quad9'];

function host(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '');
}

/** The last stop that is a website: a link that ends on tel: or similar is judged by where it last was. */
export function lastWebStop(route: FollowResult): FollowResult['hops'][number] {
  return (route.stopped === 'scheme' && route.hops.at(-2)) || route.hops.at(-1)!;
}

export function buildResult(input: URL, route: FollowResult, ageDays: number | null, lookups: Lookups = {}): LinkResult {
  const last = route.hops.at(-1)!;
  const listed = lookups.listed?.links ?? new Set<string>();
  const finalHost = host(lastWebStop(route).url);
  const reached = route.stopped === null;
  const danger: string[] = [];
  const warn: string[] = [];

  const hops: Hop[] = route.hops.map((h, i) => {
    const isLast = i === route.hops.length - 1;
    const shortener = isShortener(host(h.url));
    const kind: HopKind = h.hides ? 'hides' : isLast && reached ? 'final' : shortener ? 'shortener' : i === 0 ? 'start' : 'redirect';
    const flags: Flag[] = [];
    if (listed.has(h.url.href)) flags.push({ severity: 'danger', text: 'On a public list of malware links' });
    if (shortener || h.hides) flags.push({ severity: 'warn', text: 'Hides the real address' });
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
  const platform = openHost(finalHost);
  const own = ownSite(finalHost);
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

  // One list is wrong about 1 honest website in 500 (docs/ACCURACY.md), so each list is one strong sign, not proof.
  const answers = route.hops.flatMap((h) => {
    const said = lookups.blocks?.get(h.url.hostname);
    return said ? [{ site: host(h.url), ...said }] : [];
  });
  const blockedBy = LISTS.filter((list) => answers.some((a) => a.by.includes(list)));
  const asked = LISTS.filter((list) => answers.length > 0 && answers.every((a) => a.asked.includes(list)));
  for (const list of blockedBy) {
    strong.push(`${list} blocks ${answers.find((a) => a.by.includes(list))?.site} as dangerous, on a live list of phishing and malware websites.`);
  }

  if (brand?.kind === 'name' || brand?.kind === 'lure') strong.push(`The address contains the name ${brand.brand}, but the website belongs to ${shown}.`);
  if (brand?.kind === 'typo') strong.push(`${finalHost.replace(/^www\./, '')} is spelled almost like ${brand.like}, ${brand.brand}’s real address. Scammers register misspellings like this.`);
  if (brand?.kind === 'lure' || brand?.lured) strong.push('It pairs that name with a word scam addresses add, such as login, refund or delivery.');
  if (ageDays !== null && ageDays < 30) strong.push(`The website was registered ${plural(ageDays, 'day')} ago. Scam websites are usually brand new.`);
  if (platform) strong.push(`This website is on ${platform}, where anyone can put up a page in minutes, so its age can’t be checked.`);
  if (serverName(finalHost)) strong.push('The address is a computer’s number or factory name, not a name a real company would use.');
  if (/@[\w-]+\.\w/.test(decodeURIComponent(input.hash.replace(/%(?![\da-f]{2})/gi, '%25')))) strong.push('The link carries an email address at the end. Fake sign-in pages use it to fill in your name.');
  // Scam sites are thrown away in weeks, so an ending says nothing about a website that has lasted a year.
  const tld = ageDays === null || ageDays < 365 ? riskyTld(finalHost) : null;
  if (tld) strong.push(`The ending ${tld} is far more common on scam websites than on honest ones.`);

  // Scam pages often send a checker on to the real website, so where the link starts counts too. Brands own spare
  // names that do the same, so without a brand-new start it is one sign, not proof.
  const startSite = registrable(startHost) ?? startHost;
  const moved = startSite !== registrable(host(last.url)) && !passesOn(startHost) && !pretend?.hit;
  const from = moved ? brandCheck(startHost) : null;
  if (moved) {
    const before = strong.length;
    const startAge = lookups.startAgeDays ?? null;
    const fresh = startAge !== null && startAge < 30;
    if (from?.kind === 'typo') strong.push(`The link starts at ${startSite}, which is spelled almost like ${from.like}, ${from.brand}’s real address.`);
    else if (from) strong.push(`The link starts at ${startSite}, which uses the name ${from.brand} but isn’t ${from.brand}’s.`);
    if (fresh) strong.push(`The link starts at ${startSite}, a website registered ${plural(startAge, 'day')} ago.`);
    const spare = from?.kind === 'typo' && !fresh && belongsTo(finalHost, from.brand) ? 'Companies buy misspellings of their own name and do this, but scam pages do it too,' : 'Scam pages do this';
    if (strong.length > before) warn.push(`It then moved us on to ${shown}. ${spare} to look innocent when they are checked.`);
  }

  // A few months old is normal for an honest new site, so on its own it is a fact (the counters show it), not a
  // warning. It joins the reasons only when something else is wrong. Under 30 days stays a strong sign above.
  const young = ageDays !== null && ageDays >= 30 && ageDays < 180 ? `The website is only ${plural(Math.max(1, Math.round(ageDays / 30)), 'month')} old.` : null;
  if (scriptWarning(finalHost) && brand?.kind !== 'lookalike') warn.push('The address uses letters from another alphabet that can look like English ones.');
  if (hops.some((h) => h.kind === 'shortener')) warn.push('A link shortener hid where the link was going.');
  const silent = reached && isShortener(finalHost) && last.url.pathname !== '/';
  if (silent) warn.push('This link shortener didn’t show where the link goes, so we can’t check the real website.');
  // A page that only held the next link is not a bounce, so it doesn't count here.
  const bounces = route.hops.filter((h) => !h.hides).length;
  if (bounces > 3) warn.push(`The link bounced through ${bounces} addresses before landing.`);
  // Only a page that was actually served counts: a 403 or 500 to our check is a refusal, not an unencrypted page.
  if (reached && last.url.protocol === 'http:' && last.status !== null && last.status < 400) warn.push('The last page isn’t encrypted.');
  const incomplete = route.stopped !== null && route.stopped !== 'blocked' && route.stopped !== 'scheme';
  if (incomplete) warn.push(`We couldn’t follow this link to the end: ${STOP_REASONS[route.stopped!]}.`);
  if (young && (danger.length || strong.length || warn.length)) warn.unshift(young);
  // Honest messages wrap links too, so where the hidden link goes decides; the wrapper is a reason only next to one.
  const wrapper = route.hops.find((h) => h.hides);
  const wrapped = wrapper ? registrable(host(wrapper.url)) ?? host(wrapper.url) : null;
  if (wrapped && (danger.length || strong.length || warn.length)) warn.push(`The real link was hidden inside a link to ${wrapped}. Scammers do this so the address looks trustworthy.`);

  const escalated = strong.length >= 2;
  const level: Level = danger.length || escalated ? 'scam' : strong.length || warn.length ? 'careful' : 'safe';
  const place = own ? `${shown}, ${own}` : shown;
  const ends = route.stopped ? `It got as far as ${place}.` : `It ends up on ${place}.`;
  const almost = [brand, from].find((b) => b?.kind === 'typo');
  const summary =
    level === 'safe'
      ? `No red flags found. ${ends}`
      : malware
        ? `This link is on a public list of links that spread malware. ${ends}`
        : pretend?.hit
          ? `This link pretends to be ${pretend.hit.brand}. ${ends}`
          : almost && !blockedBy.length
            ? `This address is almost ${almost.brand}’s, but not quite. ${ends}`
            : level === 'scam' && brand
              ? `This link uses the name ${brand.brand}, but the website isn’t ${brand.brand}’s. ${ends}`
              : blockedBy.length
                ? `${blockedBy.length > 1 ? 'Two live lists of dangerous websites block' : 'A live list of dangerous websites blocks'} this link. ${ends}`
                : level === 'scam'
                  ? `This link has strong signs of a scam. ${ends}`
                  : incomplete
                    ? `We couldn’t finish checking this link. ${ends}`
                    : `Something about this link looks off. ${ends}`;

  // The "What we checked" list: every check, what it found and where the fact came from (docs/SPEC.md).
  const row = (label: string, result: string, source: string, state: CheckState): Check => ({ label, result, source, state });
  const stops = plural(route.hops.length, 'stop');
  const tricks: [CheckState, string][] = [];
  if (input.username || input.password) tricks.push(['danger', 'hides the real website behind an @']);
  if (isIpHost(finalHost) || isIpHost(startHost)) tricks.push(['danger', 'a bare number, not a named website']);
  if (scriptWarning(finalHost)) tricks.push(['warn', 'mixes letters from other alphabets']);
  if (serverName(finalHost)) tricks.push(['warn', 'a computer’s number or factory name']);
  if (tld) tricks.push(['warn', `ends in ${tld}, common on scam websites`]);
  const trickText = tricks.map(([, t]) => t).join('; ');
  // These answers mean "not you", not "no page": a visitor's phone may be shown something else, or sent on.
  const refused = reached && last.status !== null && [401, 403, 429, 503].includes(last.status) ? `. ${host(last.url)} refused our check (${last.status}), so we can’t tell whether it sends people on` : '';
  // Each answer names what it is about, so a clean result says something about this link (docs/SPEC.md).
  const checkedNames = [...new Set(answers.map((a) => a.site))];
  const names = [...new Set(route.hops.map((h) => host(h.url)))];
  const either = (sites: string[]) => (sites.length > 2 ? `any of the ${sites.length} addresses on the way` : sites.join(' or '));
  const known = new Map(route.hops.flatMap((h) => {
    const n = lookups.listed?.reports.get(h.url.hostname);
    return n === undefined ? [] : [[host(h.url), n] as const];
  }));
  const [worst, reports] = [...known].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  const answer = last.status === null ? '' : ` (${[last.status, STATUS_CODES[last.status]].filter(Boolean).join(' ')})`;
  const path = names.length > 1 ? `${names[0]} to ${host(last.url)}${answer}` : route.hops.length > 1 ? `all on ${names[0]}${answer}` : `${names[0]} answered directly${answer}`;
  const via = wrapped ? `one hidden inside a link to ${wrapped}` : silent ? 'ending at a link shortener' : hops.some((h) => h.kind === 'shortener') ? 'through a link shortener' : 'no link shortener';
  const checks: Check[] = [
    row('Real website', platform ? `${shown}, on ${platform}` : shown, 'Public Suffix List', 'info'),
    route.stopped === 'blocked'
      ? row('Registered', 'Not asked: the link points into a private network', 'The registry’s record (RDAP)', 'unknown')
      : platform
        ? row('Registered', `Can’t be checked: anyone can put up a page on ${platform}`, 'The registry’s record (RDAP)', 'warn')
        : sharedDomain(finalHost)
          ? row('Registered', `No public record: ${sharedDomain(finalHost)} doesn’t list its websites one by one`, 'The registry’s record (RDAP)', 'unknown')
        : domain === null
          ? row('Registered', 'No record: a bare number isn’t registered', 'The registry’s record (RDAP)', 'unknown')
          : ageDays === null
            ? row('Registered', 'Unknown: the registry didn’t say', 'The registry’s record (RDAP)', 'unknown')
            : row('Registered', `${lookups.registered ? `${day(lookups.registered)}, ` : ''}${ago(ageDays)}${lookups.registrar ? `, through ${lookups.registrar}` : ''}`, 'The registry’s record (RDAP)', ageDays < 30 ? 'warn' : ageDays < 180 ? 'info' : 'ok'),
    malware
      ? row('Malware list', 'On the list as active right now', 'URLhaus (abuse.ch), asked during this check', 'danger')
      : known.size === 0
        ? row('Malware list', 'Couldn’t check this time', 'URLhaus (abuse.ch), asked during this check', 'unknown')
        : reports
          ? row('Malware list', `This exact link isn’t listed as active. ${reports.toLocaleString('en-GB')} malware link${reports === 1 ? '' : 's'} recorded on ${worst} over time`, 'URLhaus (abuse.ch), asked during this check', 'info')
          : row('Malware list', `No malware reports for ${either([...known.keys()])}`, 'URLhaus (abuse.ch), asked during this check', 'ok'),
    row(
      'Phishing lists',
      blockedBy.length
        ? `Blocked by ${blockedBy.join(' and ')}`
        : asked.length
          ? asked.length === LISTS.length
            ? `Neither ${LISTS.join(' nor ')} blocks ${either(checkedNames)}`
            : `${asked.join(' or ')} doesn’t block ${either(checkedNames)}. Couldn’t ask ${LISTS.filter((l) => !asked.includes(l)).join(' or ')}`
          : isIpHost(finalHost) && lookups.blocks
            ? 'Not asked: a bare number has no name to look up'
            : 'Couldn’t check this time',
      'Cloudflare 1.1.1.2 and Quad9, asked during this check',
      blockedBy.length > 1 ? 'danger' : blockedBy.length ? 'warn' : asked.length ? 'ok' : 'unknown',
    ),
    pretend?.hit
      ? row('Brand names', `Pretends to be ${pretend.hit.brand}`, 'LinkEye’s brand list', 'danger')
      : brand?.kind === 'name' || brand?.kind === 'lure'
        ? row('Brand names', `Uses the name ${brand.brand}, but the website is ${shown}`, 'LinkEye’s brand list', 'warn')
        : brand?.kind === 'typo'
          ? row('Brand names', `Spelled almost like ${brand.like}, ${brand.brand}’s real address`, 'LinkEye’s brand list', 'warn')
          : row('Brand names', own ? `This is ${own}` : `No borrowed name or look-alike in ${finalHost}, checked against ${BRAND_COUNT} brands`, 'LinkEye’s brand list', 'ok'),
    row(
      'Address',
      trickText ? trickText.charAt(0).toUpperCase() + trickText.slice(1) : `Ends in ${ending(finalHost)}${riskyTld(finalHost) ? '' : ', not on our list of scam-text endings'}. No hidden @, bare number or mixed alphabets`,
      'How the address is written',
      tricks.some(([s]) => s === 'danger') ? 'danger' : tricks.length ? 'warn' : 'ok',
    ),
    route.stopped === 'blocked'
      ? row('Route', 'Points into a private network, so we stopped', 'Followed by LinkEye, one stop at a time', 'danger')
      : route.stopped === 'scheme'
        ? row('Route', 'Tried to send you somewhere that isn’t a web page', 'Followed by LinkEye, one stop at a time', 'danger')
        : incomplete
          ? row('Route', `Stopped at ${host(last.url)} after ${stops}: ${STOP_REASONS[route.stopped ?? '']}`, 'Followed by LinkEye, one stop at a time', 'warn')
          : row(
              'Route',
              refused ? `${stops}, ${via}${refused}` : `${stops}: ${path}, ${via}`,
              'Followed by LinkEye, one stop at a time',
              hops.some((h) => h.kind === 'shortener') || bounces > 3 || silent ? 'warn' : wrapped || refused ? 'info' : 'ok',
            ),
    !reached
      ? row('Encryption', 'We didn’t reach the last page', 'The website’s own answer', 'unknown')
      : last.url.protocol === 'https:'
        ? row('Encryption', last.cert ? `Uses https, with a certificate from ${last.cert.issuer}, valid until ${day(last.cert.until)}` : 'The last page uses https', 'The website’s own answer', 'info')
        : last.status !== null && last.status < 400
          ? row('Encryption', 'The last page is plain http, not encrypted', 'The website’s own answer', 'warn')
          : row('Encryption', 'No page was shown: the website refused our check', 'The website’s own answer', 'unknown'),
  ];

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
    registered: lookups.registered ?? null,
    stopped: route.stopped,
    next: nextSteps(level, pretend?.hit?.brand ?? brand?.brand ?? brandCheck(startHost)?.brand ?? null, incomplete),
    checks,
  };
}
