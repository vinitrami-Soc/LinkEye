// What an address says about who runs the site: the registrable domain (Public Suffix List, via tldts),
// brand names, look-alike letters, other alphabets, shorteners, hosting platforms and cheap endings.
// Brand names appear here as plain text only (CLAUDE.md: no logos).
import { domainToUnicode } from 'node:url';
import { getDomain, parse } from 'tldts';
import { BRANDS, type Brand, EVERYDAY, LURES, OPEN_HOSTS, REDIRECT_SITES, RISKY_TLDS, SHORTENERS, SUBJECT_SITES } from './brands.js';

/** How many brands the name and look-alike checks watch, for the "What we checked" list. */
export const BRAND_COUNT = BRANDS.length;

// A small slice of Unicode UTS #39 confusables: letters that pass for Latin ones, and digit swaps.
const CONFUSABLE: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l', ԛ: 'q', ԝ: 'w',
  α: 'a', ο: 'o', ρ: 'p', ν: 'v', τ: 't', ι: 'i', κ: 'k', ε: 'e', '0': 'o', '1': 'l', '3': 'e', '5': 's',
};

function skeleton(label: string): string {
  // Accents come off first (natwést), then look-alike letters and digits are read as the letters they imitate.
  const plain = label.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  return [...plain].map((c) => CONFUSABLE[c] ?? c).join('').replace(/rn/g, 'm').replace(/vv/g, 'w');
}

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
  return domain !== null && (SHORTENERS.has(domain) || REDIRECT_SITES.has(domain) || /^google\.[a-z.]{2,6}$/.test(domain));
}

/**
 * True when a label could pass for English: it mixes English letters with Greek or Cyrillic ones, or is written
 * wholly in letters that look English. Ordinary words in another language can't be mistaken, so they pass.
 */
export function scriptWarning(host: string): boolean {
  return domainToUnicode(bare(host)).split('.').some((label) => {
    if (!/[\u0370-\u03ff\u0400-\u04ff]/.test(label)) return false;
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

const owns = (list: string[] | undefined, domain: string, suffix: string) => (list ?? []).filter((r) => domain === r || domain.endsWith(`.${r}`) || suffix === r);

function isReal(brand: Brand, domain: string, suffix: string): boolean {
  return owns(brand.real, domain, suffix).length > 0 || owns(brand.also, domain, suffix).length > 0;
}

/** "Royal Mail’s own website" when the address really is the brand's own, else null. */
export function ownSite(host: string): string | null {
  const info = parse(bare(host));
  const domain = info.domain;
  if (info.isIp || !domain) return null;
  const best = BRANDS.flatMap((brand) => owns(brand.real, domain, info.publicSuffix ?? '').map((r) => ({ brand, r }))).sort((a, b) => b.r.length - a.r.length)[0];
  return best ? (best.brand.own ?? `${best.brand.name}’s own website`) : null;
}

const LURE = new Set(LURES);
const LURE_RUN = new RegExp(`^(?:${LURES.join('|')})+$`);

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

export interface BrandHit {
  brand: string;
  /**
   * decoy: the brand's real address written in front of another website (royalmail.com.evil.example, or
   * royalmail.com-fee.example).
   * lookalike: letters from another alphabet, accents or digit swaps spell the brand (paypa1, pаypal).
   * lure: the brand's name with a word scams add (evri-redelivery.com, facebooklogin.example).
   * name: the brand's name inside someone else's address (royalmail.zendesk.com).
   * typo: one small slip from the brand's name (barclaya, whastapp).
   */
  kind: 'decoy' | 'lookalike' | 'lure' | 'name' | 'typo';
}

/** A brand named or imitated in an address the brand does not own. Strongest match first. */
export function brandCheck(host: string): BrandHit | null {
  const h = bare(host);
  const info = parse(h, { allowPrivateDomains: true });
  if (info.isIp || !info.domain) return null;
  const domain = info.domain;
  const suffix = parse(h).publicSuffix ?? '';
  const label = domainToUnicode(info.domainWithoutSuffix ?? '').toLowerCase();
  // The ending is not part of the name: .ee is Estonia, not EE.
  const body = domainToUnicode(h.slice(0, h.length - suffix.length - 1));
  const others = BRANDS.filter((b) => !isReal(b, domain, suffix));

  // The longest copied address names the brand: tfl.gov.uk is TfL's, though gov.uk is HMRC's too.
  const copied = others
    .flatMap((brand) => [...brand.real, ...(brand.also ?? [])].filter((r) => r.includes('.') && (`.${h}`.includes(`.${r}-`) || `.${h.slice(0, h.length - domain.length)}`.includes(`.${r}.`))).map((r) => ({ brand, r })))
    .sort((a, b) => b.r.length - a.r.length)[0];
  if (copied) return { brand: copied.brand.name, kind: 'decoy' };

  const sk = skeleton(label);
  for (const brand of others) {
    // The name must appear only once the letters are read as their look-alikes: "apple855" is not a disguise.
    if (brand.keys.some((k) => k.length >= 5 && sk.includes(k) && !label.includes(k))) return { brand: brand.name, kind: 'lookalike' };
  }
  if (SUBJECT_SITES.has(domain)) return null;

  // "netflix2024" names Netflix: digits at the ends come off longer words, while "o2" keeps its own.
  const parts = body.split(/[.\-_]/).filter(Boolean);
  const words = [...new Set([...parts, ...parts.map((w) => w.replace(/^\d+|\d+$/g, '')).filter((w) => w.length > 2)])];
  const lured = words.some((w) => LURE.has(w) || LURE_RUN.test(w));
  const named = others.flatMap((brand): BrandHit[] => {
    const joined = brand.keys.some((k) => words.some((w) => w.length > k.length && ((w.startsWith(k) && LURE_RUN.test(w.slice(k.length))) || (k.length > 2 && w.endsWith(k) && LURE_RUN.test(w.slice(0, -k.length))))));
    const word = brand.keys.some((k) => words.includes(k) || (k.includes('-') && body.includes(k)));
    const inside = !brand.common && brand.keys.some((k) => k.length >= 8 && body.includes(k));
    const paired = joined || (lured && (word || inside));
    if (paired && !brand.common) return [{ brand: brand.name, kind: 'lure' }];
    return paired || word && !brand.common || inside ? [{ brand: brand.name, kind: 'name' }] : [];
  });
  const hit = named.find((n) => n.kind === 'lure') ?? named[0];
  if (hit) return hit;

  // 7 letters or more: a slip in a shorter name is usually just another real word (floyds).
  for (const brand of others.filter((b) => !b.common)) {
    if (brand.keys.some((k) => k.length >= 7 && words.some((w) => nearly(skeleton(w), k)))) return { brand: brand.name, kind: 'typo' };
  }
  return null;
}
