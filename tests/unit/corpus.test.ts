// Accuracy corpus: the verdicts LinkEye must give for real UK websites and for common scam patterns. Each
// case is one route as the engine would see it (status codes and domain age), so the rules are checked
// against facts, not just code paths. Add a case whenever a real link gets a wrong verdict.
import { describe, expect, it } from 'vitest';
import { type FollowResult, follow } from '../../server/follow.js';
import { buildResult } from '../../server/verdict.js';

const oneStop = (host: string, age: number | null) => {
  const url = new URL(`https://${host}/`);
  const route: FollowResult = { hops: [{ url, status: 200 }], stopped: null };
  return buildResult(url, route, age);
};

const REAL = [
  'www.gov.uk', 'www.royalmail.com', 'www.royalmailgroup.com', 'www.parcelforce.com', 'www.evri.com', 'www.dpd.co.uk', 'www.dhl.com',
  'www.nhs.uk', 'www.tvlicensing.co.uk', 'login.microsoftonline.com', 'outlook.live.com', 'www.office.com', 'contoso.sharepoint.com',
  'www.amazon.co.uk', 'www.paypal.com', 'www.barclays.co.uk', 'www.barclaycard.co.uk', 'www.hsbc.co.uk', 'www.natwest.com',
  'www.lloydsbank.com', 'www.santander.co.uk', 'www.halifax.co.uk', 'www.nationwide.co.uk', 'monzo.com', 'www.starlingbank.com',
  'www.revolut.com', 'www.netflix.com', 'www.apple.com', 'www.icloud.com', 'www.bbc.co.uk', 'www.tesco.com', 'www.wikipedia.org',
  // Brands added 2026-12-01 (D-012), each address checked against the brand's own pages.
  'tfl.gov.uk', 'www.postoffice.co.uk', 'corporate.postoffice.co.uk', 'www.tescobank.com', 'www.vodafone.co.uk', 'ee.co.uk', 'www.bt.com',
  'www.o2.co.uk', 'news.virginmediao2.co.uk',
  // A town and its businesses are not the toll crossing; a council site is not a scam.
  'dartford.gov.uk', 'www.dartford-plumbing.example', 'www.coffee-shop.example', 'www.start-ups.example',
  // Real sites the live rules got wrong before 2026-12-25 (docs/ACCURACY.md): government services called free
  // hosting, Estonia's .ee read as EE, accents and other languages called look-alikes, everyday words as brands.
  'www.vehicle-tax.service.gov.uk', 'www.tax.service.gov.uk', 'www.delfi.ee', 'xn--mller-kva.de', 'xn--d1abbgf6aiiy.xn--p1ai',
  'www.nationwidevehiclecontracts.co.uk', 'www.halifaxcourier.co.uk', 'www.halifax-intermediaries.co.uk', 'www.santanderforintermediaries.co.uk',
  'finance.yahoo.com', 'outlook.cloud.microsoft', 'home.barclays', 'www.amazon.nl', 'www.vodafone.de', 'roblox.fandom.com', 'abc.xyz',
];

describe('real UK websites (years old) look safe', () => {
  it.each(REAL)('%s', (host) => {
    const r = oneStop(host, 5000);
    expect(r.level, r.reasons.map((x) => x.text).join(' | ')).toBe('safe');
  });
});

// The owner's own sites, checked live on 2026-12-01: the registry says vinitrami.co.in is 42 days old.
describe('honest websites a few months old look safe', () => {
  it.each(['vinitrami.co.in', 'www.vinitrami.co.in', 'linkeye.vinitrami.co.in', 'phishhawk.vinitrami.co.in', 'aperture.vinitrami.co.in'])('%s', (host) => {
    const r = oneStop(host, 42);
    expect(r.level, r.reasons.map((x) => x.text).join(' | ')).toBe('safe');
  });
});

// The engine's own follow() with a fake network: every wrapper answers 200 with its notice page, as most real ones do.
describe('a scam link wrapped in a well-known website is still a likely scam', () => {
  const inner = encodeURIComponent('https://royalmail.com.secure-login.example/pay');
  it.each([
    `https://www.google.com/url?q=${inner}`,
    'https://www.google.com/amp/s/royalmail.com.secure-login.example/pay',
    `https://l.facebook.com/l.php?u=${inner}`,
    `https://www.youtube.com/redirect?q=${inner}`,
    `https://eur01.safelinks.protection.outlook.com/?url=${inner}`,
    `https://www.linkedin.com/redir/redirect?url=${inner}`,
  ])('%s', async (href) => {
    const start = new URL(href);
    const route = await follow(start, { fetcher: async () => ({ status: 200, location: null }), maxHops: 10, hopMs: 500, signal: AbortSignal.timeout(2000) });
    const r = buildResult(start, route, 3000, { listed: { links: new Set(), reports: new Map() } });
    expect(r.level).toBe('scam');
    expect(r.summary).toBe('This link pretends to be Royal Mail. It ends up on secure-login.example.');
    expect(r.domain).toBe('secure-login.example');
    expect(r.hops[0]?.kind).toBe('hides');
    expect(r.reasons.map((x) => x.text).join(' ')).toContain('hidden inside');
    expect(r.checks?.find((c) => c.label === 'Route')?.result).toMatch(/^2 stops: \S+ to royalmail\.com\.secure-login\.example \(200 OK\), one hidden inside a link to (google|facebook|youtube|outlook|linkedin)\.com$/);
  });

  // Recorded live on 2026-12-25: without a login, these send a checker round their own website, and the link is lost.
  it.each([
    [`https://l.facebook.com/l.php?u=${inner}`, 'https://www.facebook.com/login/?next=x'],
    [`https://l.instagram.com/?u=${inner}`, 'https://www.instagram.com/'],
  ])('%s, sent on to its own login page', async (href, login) => {
    const start = new URL(href);
    const fetcher = async (url: URL) => (url.href === start.href ? { status: 302, location: login } : { status: 200, location: null });
    const route = await follow(start, { fetcher, maxHops: 10, hopMs: 500, signal: AbortSignal.timeout(2000) });
    expect(route.hops.map((h) => [h.url.hostname, h.status, h.hides ?? false])).toEqual([[start.hostname, 302, true], ['royalmail.com.secure-login.example', 200, false]]);
    expect(buildResult(start, route, null, { listed: { links: new Set(), reports: new Map() } }).level).toBe('scam');
  });

  it('a redirect that really leaves is followed as it is, and an ordinary website may move people round itself', async () => {
    const chain = async (from: string, to: string) => {
      const fetcher = async (url: URL) => (url.href === from ? { status: 302, location: to } : { status: 200, location: null });
      return (await follow(new URL(from), { fetcher, maxHops: 10, hopMs: 500, signal: AbortSignal.timeout(2000) })).hops.map((h) => h.url.hostname);
    };
    expect(await chain(`https://www.google.com/url?q=${inner}`, 'https://www.bbc.co.uk/')).toEqual(['www.google.com', 'www.bbc.co.uk']);
    expect(await chain(`https://shop.example/go?url=${inner}`, 'https://shop.example/basket')).toEqual(['shop.example', 'shop.example']);
  });

  it('the same wrapper around an honest link still looks safe, with the route shown', async () => {
    const start = new URL('https://www.google.com/url?q=https%3A%2F%2Fwww.bbc.co.uk%2Fnews');
    const route = await follow(start, { fetcher: async () => ({ status: 200, location: null }), maxHops: 10, hopMs: 500, signal: AbortSignal.timeout(2000) });
    const r = buildResult(start, route, 9000, { listed: { links: new Set(), reports: new Map() } });
    expect(r.level).toBe('safe');
    expect(r.summary).toBe('No red flags found. It ends up on bbc.co.uk.');
    expect(r.hops.map((h) => h.host)).toEqual(['www.google.com', 'www.bbc.co.uk']);
  });
});

// Every address the breachsense.com article on phishing domains lists as an example (sent by the owner on 2026-12-26),
// on a website old enough to have no other sign. 13 of the 25 looked safe. Left out: company-executive.com, which
// names no company. The names end in .example here (CONTRIBUTING.md); the rules read them the same way.
describe('the example domains of a phishing guide never look safe', () => {
  it.each([
    ['scam', 'amaz0n.example paypa1.example we11sfargo.example аmazon.example micrоsoft.example facеbook.example'],
    ['scam', 'paypal.com.secure-verify.example amazon.com.order-status.example chase.com.account-alert.example microsoft.com.password-reset.example'],
    ['scam', 'paypal-verify.example amazon-prime-support.example microsoft365-login.example bankofamerica-secure.example'],
    ['careful', 'gogle.example amazn.example microsft.example googgle.example amazoon.example linkedinn.example amazom.example paypak.example gmial.example chase-security.example'],
  ])('%s: %s', (level, hosts) => {
    for (const host of hosts.split(' ')) expect(oneStop(host, 9000).level, host).toBe(level);
  });

  it('a misspelling says whose address it copies, and what to type instead', () => {
    const r = oneStop('paypak.example', 9000);
    expect(r.summary).toBe('This address is almost PayPal’s, but not quite. It ends up on paypak.example.');
    expect(r.reasons.map((x) => x.text)).toEqual(['paypak.example is spelled almost like paypal.com, PayPal’s real address. Scammers register misspellings like this.']);
    expect(r.next?.join(' ')).toContain('type paypal.com yourself');
  });
});

describe('common scam patterns are likely scams', () => {
  it.each([
    ['royalmail.com.secure-login.example', 5000, 'decoy: brand address in front of another site'],
    ['paypa1.com', 5000, 'look-alike digit'],
    ['xn--pypal-4ve.com', 5000, 'look-alike Cyrillic letter'],
    ['evri-redelivery.top', 400, 'brand name + cheap ending'],
    ['hmrc-refund.example', 3, 'brand name + brand new'],
    ['dvla-renew.xyz', 400, 'brand name + cheap ending'],
    ['natwest-secure.click', 400, 'brand name + cheap ending'],
    ['amazon-prime-renewal.example', 10, 'brand name + brand new'],
    ['royal-mail-fees.pages.dev', null, 'brand name + free hosting'],
    ['nhs-covid-pass.example', 2, 'brand name + brand new'],
    ['pay-parcel-fee.top', 4, 'brand new + cheap ending'],
    // Shapes taken from two months of real phishing addresses, on reserved .example names.
    ['royalmail.com-fee.example', 5000, 'the real address with a dash instead of a dot'],
    ['call.whatsapp.com-n8a2i.example', 5000, 'the same, further along the address'],
    ['www.gov.uk-refund.example', 5000, 'the same for gov.uk'],
    ['facebooklogin.example', 5000, 'brand and scam word joined'],
    ['mydpd.fxjhh.example', 5000, 'my + brand'],
    ['hmrcrefunduk.example', 5000, 'brand and two scam words joined'],
    ['netflix2026-billing.example', 5000, 'brand with a year and a scam word'],
    ['whastapp.example', 5, 'two letters swapped + brand new'],
    ['whtsapp-chat.pages.dev', null, 'a missing letter + open hosting'],
    ['natwést-bank.example', 5000, 'an accent on a brand'],
    ['ulez-penalty-pay.example', 6, 'TfL charge name + brand new'],
    ['tfl-fine.example', 6, 'TfL name + brand new'],
    ['dartcharge-unpaid.example', 3, 'Dartford Crossing charge name + brand new'],
    ['postoffice-redelivery.example', 5, 'Post Office name + brand new'],
    ['tesco-clubcard-points.example', 9, 'Tesco name + brand new'],
    ['vodafone-bill-refund.example', 4, 'Vodafone name + brand new'],
    ['ee-billing.example', 4, 'EE name + brand new'],
    ['o2-refund.example', 4, 'O2 name + brand new'],
    ['bt-payment.example', 4, 'BT name + brand new'],
    ['vodafome.co.uk', 4, 'one letter from Vodafone + brand new'],
  ] as const)('%s (%s)', (host, age, _why) => {
    expect(oneStop(host, age).level).toBe('scam');
  });
});

describe('in-between cases say Be careful, not Likely scam', () => {
  it.each([
    ['royalmail.zendesk.com', 6000, 'brand name on a support desk hosted elsewhere'],
    ['santander.insure-systems.example', 6000, 'a partner site with a bank’s name in front'],
    ['joes-bakery.example', 12, 'a brand-new small business'],
    ['barclaya.co.uk', 6000, 'one letter from a bank’s name'],
    ['roblox.com.et', 3000, 'a brand’s whole name on another country’s ending'],
  ] as const)('%s (%s)', (host, age, _why) => {
    expect(oneStop(host, age).level).toBe('careful');
  });
});
