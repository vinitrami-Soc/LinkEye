// What an address says about who runs the site: the registrable domain (Public Suffix List, via tldts),
// brand names, look-alike letters, other alphabets, shorteners, hosting platforms and cheap endings.
// Brand names appear here as plain text only (CLAUDE.md: no logos).
import { domainToUnicode } from 'node:url';
import { getDomain, parse } from 'tldts';
import { BRANDS, type Brand, COINED, EVERYDAY, LURES, OPEN_HOSTS, REDIRECT_SITES, RISKY_TLDS, SHORTENERS, SUBJECT_SITES } from './brands.js';

/** How many brands the name and look-alike checks watch, for the "What we checked" list. */
export const BRAND_COUNT = BRANDS.length;

// A slice of Unicode UTS #39 confusables: for each Latin letter, the letters and digits that pass for it.
const LOOKS_LIKE: Record<string, string> = {
  a: 'аαɑᴀ4', b: 'ьвβʙƅ8', c: 'сϲᴄ', d: 'ԁɗđᴅ', e: 'еεєҽɛᴇ3', f: 'ƒғϝ', g: 'ɡԍցɢ9', h: 'һհнħʜ', i: 'іιıɩɪ', j: 'јʝյ', k: 'кκқᴋ', l: 'ӏłɫʟ1', m: 'мᴍ',
  n: 'пոηɴ', o: 'оοօσөøᴏ0', p: 'рρᴘ', q: 'ԛգզ', r: 'гʀ', s: 'ѕꜱʂ5', t: 'тτŧᴛ7', u: 'սυцʋᴜ', v: 'ѵνᴠ', w: 'ԝωѡшᴡ', x: 'хχ', y: 'уүγʏ', z: 'ʐᴢ2',
};
const CONFUSABLE = new Map(Object.entries(LOOKS_LIKE).flatMap(([latin, others]) => [...others].map((c) => [c, latin] as const)));

function skeleton(label: string): string {
  // Accents come off first (natwést), then look-alike letters and digits are read as the letters they imitate.
  const plain = label.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  return [...plain].map((c) => CONFUSABLE.get(c) ?? c).join('').replace(/rn/g, 'm').replace(/vv/g, 'w');
}

/** Coarser: Latin letters drawn alike count as one (paypai, m1crosoft). Real words meet here too, so only whole names are compared. */
const fold = (label: string) => skeleton(label).replace(/i/g, 'l').replace(/cl/g, 'd').replace(/nn/g, 'm').replace(/q/g, 'g');

function bare(host: string): string {
  return host.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
}

/** Who really runs the site, counting hosting platforms (pages.dev, github.io) as separate owners. */
export function registrable(host: string): string | null {
  const h = bare(host);
  if (parse(h).isIp) return null;
  return getDomain(h, { allowPrivateDomains: true }) ?? h;
}

/** The domain a registry knows about, for the age lookup. */
export function icannDomain(host: string): string | null {
  const h = bare(host);
  if (parse(h).isIp) return null;
  return getDomain(h) ?? null;
}

/** The shared domain when the site is one of many under it (pages.dev, uk.com, service.gov.uk), else null. */
export function sharedDomain(host: string): string | null {
  const own = registrable(host);
  const shared = icannDomain(host);
  return own && shared && own !== shared ? shared : null;
}

/** The hosting service when the site is on one where anyone can put up a page in minutes, else null. */
export function openHost(host: string): string | null {
  const labels = bare(host).replace(/^www\./, '').split('.');
  for (let i = 1; i < labels.length - 1; i++) {
    const parent = labels.slice(i).join('.');
    if (OPEN_HOSTS.has(parent)) return parent;
  }
  return null;
}

export function isIpHost(host: string): boolean {
  return parse(bare(host)).isIp === true;
}

export function isShortener(host: string): boolean {
  const domain = registrable(host);
  return domain !== null && SHORTENERS.has(domain);
}

/** A shortener, or a well-known site's redirect page: it passes people on and says nothing about where to. */
export function passesOn(host: string): boolean {
  const domain = registrable(host);
  return domain !== null && (SHORTENERS.has(domain) || REDIRECT_SITES.has(domain));
}

/**
 * True when a label could pass for English: it mixes English letters with Greek, Cyrillic or Armenian ones, or is written
 * wholly in letters that look English. Ordinary words in another language can't be mistaken, so they pass.
 */
export function scriptWarning(host: string): boolean {
  return domainToUnicode(bare(host)).split('.').some((label) => {
    if (!/[\u0370-\u058f]/.test(label)) return false;
    return /[a-z]/i.test(label) || /^[\x20-\x7e]+$/.test(skeleton(label));
  });
}

/** A computer's number or factory name used as a website name (124-198-132-135.sslip.io, vmi3863863.…). */
export function serverName(host: string): boolean {
  const h = bare(host);
  if (/^(vmi?|srv|ns|cr|vps-?)\d{5,}\./.test(h)) return true;
  return [...h.matchAll(/(?<!\d)(\d{1,3})[-.](\d{1,3})[-.](\d{1,3})[-.](\d{1,3})(?!\d)/g)].some((m) => m.slice(1).every((n) => Number(n) < 256));
}

/** What the address ends in, as registries sell it: ".co.uk", ".top". */
export function ending(host: string): string {
  return `.${parse(bare(host)).publicSuffix ?? ''}`;
}

export function riskyTld(host: string): string | null {
  const tld = bare(host).split('.').at(-1) ?? '';
  return RISKY_TLDS.includes(tld) ? `.${tld}` : null;
}

const owns = (list: string[] | undefined, host: string, suffix: string) => (list ?? []).filter((r) => host === r || host.endsWith(`.${r}`) || suffix === r);

function isReal(brand: Brand, host: string, suffix: string): boolean {
  return owns(brand.real, host, suffix).length > 0 || owns(brand.also, host, suffix).length > 0;
}

/** The address to type to reach a brand: its main website. */
export function realSite(name: string): string {
  const brand = BRANDS.find((b) => b.name === name);
  return brand?.real[0] ?? brand?.also?.[0] ?? '';
}

/** True when the address is one the brand really uses. */
export function belongsTo(host: string, name: string): boolean {
  const h = bare(host);
  return BRANDS.some((b) => b.name === name && isReal(b, h, parse(h).publicSuffix ?? ''));
}

/** "Royal Mail’s own website" when the address really is the brand's own, else null. */
export function ownSite(host: string): string | null {
  const h = bare(host);
  const info = parse(h);
  if (info.isIp || !info.domain) return null;
  const best = BRANDS.flatMap((brand) => owns(brand.real, h, info.publicSuffix ?? '').map((r) => ({ brand, r }))).sort((a, b) => b.r.length - a.r.length)[0];
  return best ? (best.brand.own ?? `${best.brand.name}’s own website`) : null;
}

const LURE = new Set(LURES);
const LURE_SIZES = [...new Set(LURES.map((l) => l.length))];

/**
 * Where a word can be cut so that one side is nothing but scam words: before[i], the letters up to i; after[i], the
 * letters from i on. Each letter is looked at once. A regex such as (web|mail|webmail)+ tries every way to read a long
 * hostile name, which can hold the server for minutes.
 */
function lureCuts(w: string): { before: boolean[]; after: boolean[] } {
  const [before, after] = [new Array<boolean>(w.length + 1).fill(false), new Array<boolean>(w.length + 1).fill(false)];
  const lure = (i: number, size: number) => i + size <= w.length && LURE.has(w.slice(i, i + size));
  for (let i = 0; i < w.length; i++) {
    if (i === 0 || before[i]) for (const size of LURE_SIZES) if (lure(i, size)) before[i + size] = true;
  }
  for (let i = w.length - 1; i >= 0; i--) after[i] = LURE_SIZES.some((size) => lure(i, size) && (i + size === w.length || after[i + size]));
  return { before, after };
}

/** One small slip apart: a letter changed, swapped with its neighbour, missing or added. Long names allow two. */
function nearly(a: string, b: string): boolean {
  const max = b.length >= 12 ? 2 : 1;
  if (a === b || EVERYDAY.has(a) || Math.abs(a.length - b.length) > max) return false;
  const at = (row: number[], j: number) => row[j] ?? Number.POSITIVE_INFINITY;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let v = Math.min(at(last, j) + 1, at(row, j - 1) + 1, at(last, j - 1) + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, at(before, j - 2) + 1);
      row.push(v);
    }
    before = last;
    last = row;
  }
  return at(last, b.length) <= max;
}

const KEYED = new Map(BRANDS.flatMap((b) => b.keys.map((k) => [k, fold(k)] as const)));

const KEYS = new Map(['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].flatMap((row, y) => [...row].map((c, x) => [c, [x + y / 2, y] as const])));

/** The same key, or one touching it on a keyboard. */
function touching(a = '', b = ''): boolean {
  const [p, q] = [KEYS.get(a), KEYS.get(b)];
  return !!p && !!q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1;
}

/**
 * A misspelling of a brand's name. Any slip counts in a name of 7 letters or more. One letter from a shorter name is
 * often another company (PayPay, tepco, email), so there only the slips fingers make count.
 */
function misspells(w: string, k: string): boolean {
  if (k.length < 4 || !nearly(w, k)) return false;
  if (k.length > 6) return true;
  let i = 0;
  while (w[i] === k[i]) i++;
  // One letter too many: doubled, the key next door hit too, a plural, or any letter in the middle of a longer name.
  if (w.length > k.length) {
    return w[i] === w[i - 1] || (k.length > 4 && (touching(w[i], w[i - 1]) || touching(w[i], w[i + 1]) || w === `${k}s`)) || (k.length > 5 && i > 0 && i < k.length);
  }
  // One too few, but not the first (mail, cloud).
  if (w.length < k.length) return i > 0 && k.length > 4;
  if (w[i] === k[i + 1] && w[i + 1] === k[i]) return true;
  return k.length > 4 && (i > 0 || k.length > 5) && (touching(w[i], k[i]) || /^[aeiou]{2}$/.test(`${w[i]}${k[i]}`));
}

export interface BrandHit {
  brand: string;
  /**
   * decoy: the brand's real address written in front of another website (royalmail.com.evil.example, or
   * royalmail.com-fee.example).
   * lookalike: letters from another alphabet, accents or digit swaps spell the brand (paypa1, pаypal).
   * lure: the brand's name with a word scams add (evri-redelivery.com, facebooklogin.example).
   * name: the brand's name inside someone else's address (royalmail.zendesk.com).
   * typo: one small slip from the brand's name (barclaya, paypak).
   */
  kind: 'decoy' | 'lookalike' | 'lure' | 'name' | 'typo';
  /** The real address a typo comes closest to: gmail.com for gmial.com. */
  like?: string;
  /** A typo next to a word scams add (amazom-support). */
  lured?: true;
}

/** A brand named or imitated in an address the brand does not own. Strongest match first. */
export function brandCheck(host: string): BrandHit | null {
  const h = bare(host);
  const info = parse(h, { allowPrivateDomains: true });
  if (info.isIp || !info.domain) return null;
  const domain = info.domain;
  const suffix = parse(h).publicSuffix ?? '';
  // The ending is not part of the name: .ee is Estonia, not EE.
  const body = domainToUnicode(h.slice(0, h.length - suffix.length - 1)).toLowerCase().replace(/^www\./, '');
  const others = BRANDS.filter((b) => !isReal(b, h, suffix));

  // The longest copied address names the brand: tfl.gov.uk is TfL's, though gov.uk is HMRC's too.
  const copied = others
    .flatMap((brand) => [...brand.real, ...(brand.also ?? [])].filter((r) => r.includes('.') && (`.${h}`.includes(`.${r}-`) || `.${h.slice(0, h.length - domain.length)}`.includes(`.${r}.`))).map((r) => ({ brand, r })))
    .sort((a, b) => b.r.length - a.r.length)[0];
  if (copied) return { brand: copied.brand.name, kind: 'decoy' };

  // "netflix2024" names Netflix: digits at the ends come off longer words, while "o2" keeps its own.
  const split = (name: string) => {
    const parts = name.split(/[.\-_]/).filter(Boolean);
    return [...new Set([...parts, ...parts.map((w) => w.replace(/^\d+|\d+$/g, '')).filter((w) => w.length > 2)])];
  };
  const spelled = split(body);
  const label = domainToUnicode(info.domainWithoutSuffix ?? '').toLowerCase();
  // Some names run on into the ending: g0v.uk, bookiing.com. Only .uk is cut at dashes too (www-gov.uk): a
  // hotel-booking.com is a name of its own.
  const whole = `${label}${suffix.replace(/\./g, '')}`;
  const runOn = suffix === 'uk' ? split(whole) : [whole];
  // What is left of a word once the scam words glued to its ends come off: "paypaklogin" is "paypak".
  const cores = spelled
    .flatMap((w) => {
      const { before, after } = lureCuts(w);
      return after.flatMap((_, i) => [after[i] ? w.slice(0, i) : '', before[i] ? w.slice(i) : '']);
    })
    .filter((c) => c.length > 3);

  // The name must appear only once the letters are read as their look-alikes: "apple855" is not a disguise.
  const drawn = spelled.filter((w) => !/^\d|\d$/.test(w)).map(skeleton);
  const odd = [...spelled, ...cores, ...runOn].filter((w) => !EVERYDAY.has(w) && !KEYED.has(w));
  const folded = new Set(odd.map(fold));
  // Three letters meet real names more often (TF1 is not TfL), so there only letters from outside English count.
  const exact = new Set(odd.map((w) => (/[^\x20-\x7e]/.test(w) || w.length > 3 ? skeleton(w) : w)));
  const alike = others.find((b) =>
    b.keys.some((k) => !body.includes(k) && ((k.length > 2 && exact.has(k)) || (k.length > 3 && folded.has(KEYED.get(k) ?? k)) || (k.length > 5 && drawn.some((d) => d.includes(k))))),
  );
  if (alike) return { brand: alike.name, kind: 'lookalike' };
  if (SUBJECT_SITES.has(domain)) return null;

  // A name cut up with dashes or dots (pay-pal, pay.pal) is read whole too.
  const words = [...spelled, ...split(body.replace(/-/g, '')), body.replace(/[.-]/g, '')];
  const cuts = words.map((w) => ({ w, ...lureCuts(w) }));
  const lured = cuts.some((c) => c.after[0]);
  const named = others.flatMap((brand): BrandHit[] => {
    const joined = brand.keys.some((k) => cuts.some(({ w, before, after }) => (w.startsWith(k) && after[k.length]) || (k.length > 2 && w.endsWith(k) && before[w.length - k.length])));
    const word = brand.keys.some((k) => words.includes(k) || runOn.includes(k) || (k.includes('-') && body.includes(k)));
    const plain = !brand.common && !brand.cited;
    const inside = plain && brand.keys.some((k) => (k.length >= 8 || COINED.has(k)) && body.includes(k));
    const paired = joined || (lured && (word || inside));
    if (paired && plain) return [{ brand: brand.name, kind: 'lure' }];
    const alone = brand.cited && brand.keys.some((k) => k === label.replace(/-/g, '') || k === body.replace(/[.-]/g, ''));
    return paired || (word && plain) || inside || alone ? [{ brand: brand.name, kind: 'name' }] : [];
  });
  const hit = named.find((n) => n.kind === 'lure') ?? named[0];
  if (hit) return hit;

  // Digits are left as they are here: a digit swap and a slip together are too far from the name (app03).
  const read = (w: string) => (/\d/.test(w) ? w : skeleton(w));
  const glued = cores.map(read);
  const own = split(label);
  const slip = (list: string[], k: string) => list.some((w) => misspells(w, k));
  for (const { name, keys, real, also = [] } of others) {
    const close = keys.find((k) => slip(glued, k) || (lured && slip(spelled.map(read), k)));
    // A short name's slip counts in the website's own name; further along the address, only next to a scam word.
    const key = close ?? keys.find((k) => slip([...(k.length > 6 ? spelled : own), ...(k.length > 7 ? runOn : [])].map(read), k));
    if (!key) continue;
    const sites = [...real, ...also];
    const like = sites.find((r) => r === `${key}.${suffix}`) ?? sites.find((r) => r.startsWith(`${key}.`)) ?? sites[0];
    return { brand: name, kind: 'typo', like, ...(close && { lured: true as const }) };
  }
  return null;
}
