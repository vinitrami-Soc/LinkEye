// Accuracy corpus: the verdicts LinkEye must give for real UK websites and for common scam patterns. Each
// case is one route as the engine would see it (status codes and domain age), so the rules are checked
// against facts, not just code paths. Add a case whenever a real link gets a wrong verdict.
import { describe, expect, it } from 'vitest';
import type { FollowResult } from '../../server/follow.js';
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
  ] as const)('%s (%s)', (host, age, _why) => {
    expect(oneStop(host, age).level).toBe('scam');
  });
});

describe('in-between cases say Be careful, not Likely scam', () => {
  it.each([
    ['royalmail.zendesk.com', 6000, 'brand name on a support desk hosted elsewhere'],
    ['nationwidevehicles.co.uk', 6000, 'an unrelated company with a brand word in its name'],
    ['joes-bakery.example', 12, 'a brand-new small business'],
    ['barclaya.co.uk', 6000, 'one letter from a bank’s name'],
  ] as const)('%s (%s)', (host, age, _why) => {
    expect(oneStop(host, age).level).toBe('careful');
  });
});
