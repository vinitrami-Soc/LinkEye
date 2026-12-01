// What an address says about who runs the site: the registrable domain (Public Suffix List, via tldts),
// brand names, look-alike letters, other alphabets, shorteners, hosting platforms and cheap endings.
// Brand names appear here as plain text only (CLAUDE.md: no logos).
import { domainToUnicode } from 'node:url';
import { getDomain, parse } from 'tldts';

interface Brand {
  name: string;
  /** Words that name the brand in an address. Names under 8 letters only match as a whole word. */
  keys: string[];
  /** Registrable domains (or public suffixes) the brand really uses. Never a warning on these. */
  real: string[];
}

const BRANDS: Brand[] = [
  { name: 'Royal Mail', keys: ['royalmail', 'royal-mail'], real: ['royalmail.com', 'royalmail.co.uk', 'royalmailgroup.com', 'parcelforce.com'] },
  { name: 'Evri', keys: ['evri', 'myhermes'], real: ['evri.com', 'myhermes.co.uk'] },
  { name: 'DPD', keys: ['dpd'], real: ['dpd.co.uk', 'dpd.com', 'dpdlocal.co.uk', 'dpdgroup.com'] },
  { name: 'DHL', keys: ['dhl'], real: ['dhl.com', 'dhl.co.uk', 'dhl.de', 'dhlparcel.co.uk'] },
  { name: 'Parcelforce', keys: ['parcelforce'], real: ['parcelforce.com', 'royalmail.com'] },
  { name: 'Yodel', keys: ['yodel'], real: ['yodel.co.uk'] },
  { name: 'GOV.UK', keys: ['govuk', 'gov-uk'], real: ['gov.uk'] },
  { name: 'HMRC', keys: ['hmrc'], real: ['gov.uk'] },
  { name: 'DVLA', keys: ['dvla'], real: ['gov.uk'] },
  { name: 'NHS', keys: ['nhs'], real: ['nhs.uk', 'nhs.net'] },
  { name: 'TV Licensing', keys: ['tvlicensing', 'tv-licensing', 'tvlicence'], real: ['tvlicensing.co.uk'] },
  { name: 'Barclays', keys: ['barclays'], real: ['barclays.co.uk', 'barclays.com', 'barclays.net', 'barclaycard.co.uk'] },
  { name: 'HSBC', keys: ['hsbc'], real: ['hsbc.co.uk', 'hsbc.com', 'hsbcnet.com', 'hsbc.uk'] },
  { name: 'Lloyds', keys: ['lloyds', 'lloydsbank'], real: ['lloydsbank.com', 'lloyds.com', 'lloydsbank.co.uk', 'lloydsbankinggroup.com'] },
  { name: 'NatWest', keys: ['natwest'], real: ['natwest.com', 'natwestgroup.com', 'natwest.co.uk'] },
  { name: 'Santander', keys: ['santander'], real: ['santander.co.uk', 'santander.com'] },
  { name: 'Halifax', keys: ['halifax'], real: ['halifax.co.uk', 'halifax-online.co.uk'] },
  { name: 'Nationwide', keys: ['nationwide'], real: ['nationwide.co.uk'] },
  { name: 'Monzo', keys: ['monzo'], real: ['monzo.com', 'monzo.me'] },
  { name: 'Starling', keys: ['starlingbank'], real: ['starlingbank.com'] },
  { name: 'Revolut', keys: ['revolut'], real: ['revolut.com', 'revolut.me'] },
  { name: 'PayPal', keys: ['paypal'], real: ['paypal.com', 'paypal.me', 'paypal.co.uk', 'paypalobjects.com', 'paypal-community.com'] },
  {
    name: 'Amazon',
    keys: ['amazon'],
    real: ['amazon.co.uk', 'amazon.com', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.ca', 'amazon.in', 'amazonaws.com', 'amazon-adsystem.com', 'media-amazon.com', 'ssl-images-amazon.com', 'amazon.jobs'],
  },
  { name: 'Apple', keys: ['apple', 'icloud'], real: ['apple.com', 'icloud.com', 'apple-cloudkit.com', 'mzstatic.com', 'icloud-content.com', 'apple.news'] },
  {
    name: 'Microsoft',
    keys: ['microsoft', 'outlook', 'office365'],
    real: ['microsoft.com', 'microsoftonline.com', 'live.com', 'outlook.com', 'office.com', 'office365.com', 'microsoft365.com', 'sharepoint.com', 'onmicrosoft.com', 'msn.com', 'bing.com', 'azure.com', 'xbox.com', 'skype.com'],
  },
  { name: 'Netflix', keys: ['netflix'], real: ['netflix.com', 'netflix.net'] },
  // Added 2026-12-01 (docs/DECISIONS.md D-012): road charges, the Post Office, Tesco and the big mobile and
  // broadband networks, all named in UK scam-text warnings. Names that are everyday words (Three, Sky) or
  // places (Dartford alone) are left out: they would flag honest sites.
  { name: 'TfL', keys: ['tfl', 'ulez'], real: ['tfl.gov.uk'] },
  { name: 'Dartford Crossing', keys: ['dartcharge', 'dart-charge', 'dartfordcrossing', 'dartford-crossing'], real: ['gov.uk'] },
  { name: 'Post Office', keys: ['postoffice', 'post-office'], real: ['postoffice.co.uk'] },
  { name: 'Tesco', keys: ['tesco', 'clubcard'], real: ['tesco.com', 'tescobank.com'] },
  { name: 'Vodafone', keys: ['vodafone'], real: ['vodafone.co.uk', 'vodafone.com'] },
  { name: 'EE', keys: ['ee'], real: ['ee.co.uk'] },
  { name: 'O2', keys: ['o2'], real: ['o2.co.uk', 'virginmediao2.co.uk'] },
  { name: 'BT', keys: ['bt'], real: ['bt.com'] },
];

/** How many brands the name and look-alike checks watch, for the "What we checked" list. */
export const BRAND_COUNT = BRANDS.length;

const SHORTENERS = new Set([
  'bit.ly', 'bitly.com', 'tinyurl.com', 't.co', 'ow.ly', 'is.gd', 'v.gd', 'cutt.ly', 'rb.gy', 'shorturl.at', 'tiny.cc',
  'rebrand.ly', 'buff.ly', 't.ly', 's.id', 'lnkd.in', 'bit.do', 'shorturl.com', 'qrco.de', 'tiny.one', 'urlz.fr', 'goo.su',
]);

const RISKY_TLDS = ['top', 'xyz', 'zip', 'mov', 'click', 'icu', 'cfd', 'sbs', 'buzz', 'rest'];

// A small slice of Unicode UTS #39 confusables: letters that pass for Latin ones, and digit swaps.
const CONFUSABLE: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l', ԛ: 'q', ԝ: 'w',
  α: 'a', ο: 'o', ρ: 'p', ν: 'v', τ: 't', ι: 'i', κ: 'k', ε: 'e', '0': 'o', '1': 'l', '3': 'e', '5': 's',
};

function skeleton(label: string): string {
  return [...label.toLowerCase()].map((c) => CONFUSABLE[c] ?? c).join('').replace(/rn/g, 'm').replace(/vv/g, 'w');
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

/** The platform's own domain when the site is one of many hosted on it (pages.dev, github.io), else null. */
export function hostingPlatform(host: string): string | null {
  const own = registrable(host);
  const platform = icannDomain(host);
  return own && platform && own !== platform ? platform : null;
}

export function isIpHost(host: string): boolean {
  return parse(bare(host)).isIp === true;
}

export function isShortener(host: string): boolean {
  const domain = registrable(host);
  return domain !== null && SHORTENERS.has(domain);
}

export function scriptWarning(host: string): boolean {
  const h = bare(host);
  if (h.split('.').some((label) => label.startsWith('xn--'))) return true;
  const text = domainToUnicode(h);
  return /[a-z]/i.test(text) && /[Ͱ-ϿЀ-ӿ]/.test(text);
}

export function riskyTld(host: string): string | null {
  const tld = bare(host).split('.').at(-1) ?? '';
  return RISKY_TLDS.includes(tld) ? `.${tld}` : null;
}

function isReal(brand: Brand, domain: string, suffix: string): boolean {
  return brand.real.some((r) => domain === r || domain.endsWith(`.${r}`) || suffix === r);
}

function words(text: string): string[] {
  return text.split(/[.\-_]/).filter(Boolean);
}

/** Exactly one letter swapped, same length (barclaya for barclays). Deletions are left out on purpose:
 *  they match too many unrelated real words (revolt, cloud, floyds). */
function oneSwap(a: string, b: string): boolean {
  if (a.length !== b.length || a === b) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  return diff === 1;
}

export interface BrandHit {
  brand: string;
  /**
   * decoy: the brand's real address written in front of another website (royalmail.com.evil.example).
   * lookalike: letters from another alphabet or digit swaps spell the brand (paypa1, pаypal).
   * name: the brand's name inside someone else's address (evri-redelivery.com, royalmail.zendesk.com).
   * typo: one letter different from the brand's name (barclaya).
   */
  kind: 'decoy' | 'lookalike' | 'name' | 'typo';
}

/** A brand named or imitated in an address the brand does not own. Strongest match first. */
export function brandCheck(host: string): BrandHit | null {
  const h = bare(host);
  const info = parse(h, { allowPrivateDomains: true });
  if (info.isIp || !info.domain) return null;
  const domain = info.domain;
  const suffix = parse(h).publicSuffix ?? '';
  const label = domainToUnicode(info.domainWithoutSuffix ?? '').toLowerCase();
  const hostText = domainToUnicode(h);
  const before = h.slice(0, h.length - domain.length);
  const others = BRANDS.filter((b) => !isReal(b, domain, suffix));

  // The longest copied address names the brand: tfl.gov.uk is TfL's, though gov.uk is HMRC's too.
  const copied = others
    .flatMap((brand) => brand.real.filter((r) => r.includes('.') && (before.startsWith(`${r}.`) || before.includes(`.${r}.`))).map((r) => ({ brand, r })))
    .sort((a, b) => b.r.length - a.r.length)[0];
  if (copied) return { brand: copied.brand.name, kind: 'decoy' };
  const sk = skeleton(label);
  for (const brand of others) {
    for (const key of brand.keys.filter((k) => k.length >= 5)) {
      if (label !== sk && (sk === key || sk.includes(key))) return { brand: brand.name, kind: 'lookalike' };
    }
  }
  for (const brand of others) {
    for (const key of brand.keys) {
      if (key.length >= 8 ? hostText.includes(key) : words(hostText).includes(key)) return { brand: brand.name, kind: 'name' };
    }
  }
  for (const brand of others) {
    // 7 letters or more: a one-letter change to a shorter name is usually just another real word (floyds).
    for (const key of brand.keys.filter((k) => k.length >= 7)) {
      if (words(sk).some((w) => oneSwap(w, key))) return { brand: brand.name, kind: 'typo' };
    }
  }
  return null;
}
