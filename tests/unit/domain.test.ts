import { describe, expect, it } from 'vitest';
import { BRANDS } from '../../server/brands.js';
import { belongsTo, brandCheck, icannDomain, isShortener, openHost, ownSite, passesOn, registrable, riskyTld, scriptWarning, serverName, sharedDomain } from '../../server/domain.js';

describe('registrable domain', () => {
  it('finds who really runs the site', () => {
    expect(registrable('royalmail.com.secure-login.example')).toBe('secure-login.example');
    expect(registrable('www.hmrc.gov.uk')).toBe('hmrc.gov.uk');
    expect(registrable('track.royalmail.com')).toBe('royalmail.com');
  });

  it('treats hosting platforms as separate sites, but asks the registry about the platform', () => {
    expect(registrable('evri-parcel.pages.dev')).toBe('evri-parcel.pages.dev');
    expect(icannDomain('evri-parcel.pages.dev')).toBe('pages.dev');
    expect(openHost('evri-parcel.pages.dev')).toBe('pages.dev');
    expect(openHost('www.royalmail.com')).toBeNull();
    expect(sharedDomain('evri-parcel.pages.dev')).toBe('pages.dev');
  });

  it('returns null for IP addresses', () => {
    expect(registrable('93.184.215.14')).toBeNull();
    expect(registrable('[2606:4700::1111]')).toBeNull();
  });
});

describe('brandCheck', () => {
  it('a brand’s real address put in front of another website is a decoy', () => {
    expect(brandCheck('royalmail.com.secure-login.example')).toEqual({ brand: 'Royal Mail', kind: 'decoy' });
    expect(brandCheck('www.paypal.com.verify-account.example')).toEqual({ brand: 'PayPal', kind: 'decoy' });
  });

  // Found while adding TfL: the first brand with a matching address won, so tfl.gov.uk read as HMRC (gov.uk).
  it('a decoy names the brand whose real address it copies most exactly', () => {
    expect(brandCheck('tfl.gov.uk.pay-fine.example')).toEqual({ brand: 'TfL', kind: 'decoy' });
    expect(brandCheck('www.gov.uk.claim-refund.example')).toEqual({ brand: 'GOV.UK', kind: 'decoy' });
  });

  it('letters from another alphabet or swapped digits are a look-alike', () => {
    expect(brandCheck('paypa1.com')).toEqual({ brand: 'PayPal', kind: 'lookalike' });
    expect(brandCheck('xn--pypal-4ve.com')).toEqual({ brand: 'PayPal', kind: 'lookalike' });
  });

  it('a brand name inside someone else’s address is only a name match', () => {
    expect(brandCheck('evri.someone.example')).toEqual({ brand: 'Evri', kind: 'name' });
    expect(brandCheck('evri-redelivery.com')).toEqual({ brand: 'Evri', kind: 'lure' });
    expect(brandCheck('royalmail.zendesk.com')).toEqual({ brand: 'Royal Mail', kind: 'name' });
  });

  it('one swapped letter is a typo match', () => {
    expect(brandCheck('barclaya.co.uk')).toEqual({ brand: 'Barclays', kind: 'typo', like: 'barclays.co.uk' });
  });

  // Every kind of squat in the 2026-12-26 report from the owner (paypak.com and amazom.com looked safe).
  it.each([
    ['paypak.example', 'PayPal', 'the key next door'],
    ['amazom.example', 'Amazon', 'the key next door'],
    ['gmial.example', 'Google', 'two letters swapped'],
    ['amzaon.example', 'Amazon', 'two letters swapped'],
    ['gogle.example', 'Google', 'a doubled letter typed once'],
    ['googgle.example', 'Google', 'a letter typed twice'],
    ['amazoon.example', 'Amazon', 'a letter typed twice'],
    ['robloxc.example', 'Roblox', 'two keys hit at once'],
    ['amazn.example', 'Amazon', 'a letter left out'],
    ['amazan.example', 'Amazon', 'a vowel for a vowel'],
    ['oaypal.example', 'PayPal', 'the first key next door'],
    ['roblovx.example', 'Roblox', 'any letter pushed into the middle'],
    ['ledgers.example', 'Ledger', 'a plural'],
    ['aple.example', 'Apple', 'a letter left out of five'],
    ['hsbcc.example', 'HSBC', 'a short name, a letter typed twice'],
    ['evir.example', 'Evri', 'a short name, two letters swapped'],
    ['bookiing.com', 'Booking.com', 'a name that runs into its ending'],
    ['linkdin.example', 'LinkedIn', 'a longer name, any slip'],
  ])('%s is a slip from %s: %s', (host, brand) => {
    expect(brandCheck(host)).toMatchObject({ brand, kind: 'typo' });
  });

  it('a slip names the address it comes closest to', () => {
    expect(['gmial.com', 'amazom.com', 'amazom.de', 'amazom.shop'].map((h) => brandCheck(h)?.like)).toEqual(['gmail.com', 'amazon.com', 'amazon.de', 'amazon.co.uk']);
  });

  it('a slip next to a scam word, joined or not, is marked as such', () => {
    for (const host of ['amazom-support.example', 'paypaklogin.example', 'paypak.verify-now.example', 'wwwpaypak.example']) {
      expect(brandCheck(host), host).toMatchObject({ kind: 'typo', lured: true });
    }
  });

  it('letters drawn alike are a look-alike: i for l, rn for m, digits, other alphabets, in any part of the name', () => {
    for (const host of ['paypai.example', 'paypai-login.example', 'arnazon.example', 'm1crosoft.example', '4mazon.example', 'we11sfargo.example', 'gооgle.example', 'pаypal.pay-now.example', 'аррӏе.example', 'faceḃook.example', 'ɡoogle.example', 'ոetflix.example', 'еbay.example', 'evrl.example', 'usp5.example', 'g0v.uk', 'appie.example', 'icioud.example', 'ama2on.example']) {
      expect(brandCheck(host)?.kind, host).toBe('lookalike');
    }
  });

  it('a name cut up with dashes, or glued to www or com, is still the name', () => {
    expect(brandCheck('face-book.com')).toEqual({ brand: 'Facebook', kind: 'name' });
    expect(brandCheck('goo.gle.example')).toEqual({ brand: 'Google', kind: 'name' });
    expect(brandCheck('google.top')).toEqual({ brand: 'Google', kind: 'name' });
    for (const host of ['www-gov.uk', 'pay.pal.example', 'pay-pal.example', 'pay-pal-login.example', 'wwwpaypal.example', 'paypal-com.example', 'amazoncom.example']) expect(brandCheck(host)?.kind, host).toBe('lure');
  });

  it('a short name’s neighbours that are real companies or words are left alone', () => {
    for (const host of ['paypay.ne.jp', 'www.email.com', 'mail.com', 'www.tepco.co.jp', 'appie.nl', 'www.lloyd.co.uk', 'www.amazone.de', 'goole.example', 'www.ucloud.cn', 'www.switch.com', 'www.telegraf.rs', 'monza.example', 'app1300.example', 't1cloud.com', 'erp.accessacloud.com', 'www.mycase.com', 'korpk.lcloud.in.ua', 'annex.example.edu', 'www.tresco.co.uk', 'app13.example.hr', 'www.tf1.fr', 'walmart.medallia.com', 'www.hotel-booking.com', 'www.instant-bookings.com', 'leger.example.com', 'gusti-leder.pl']) {
      expect(brandCheck(host), host).toBeNull();
    }
  });

  it('leaves the brands’ own websites alone', () => {
    for (const host of [
      'www.royalmail.com', 'www.royalmailgroup.com', 'www.evri.com', 'www.hmrc.gov.uk', 'www.paypal.com', 'www.paypalobjects.com',
      'www.barclays.co.uk', 'www.nhs.uk', 'login.microsoftonline.com', 'contoso.sharepoint.com', 'www.amazon-adsystem.com',
      'www.apple-cloudkit.com', 'hsbcnet.com', 'www.natwestgroup.com', 'www.google.co.uk', 'mail.google.com', 'www.linkedin.com', 'www.wellsfargo.com',
      'secure.chase.com', 'www.bankofamerica.com', 'www.airbnb.co.uk', 'fonts.googleapis.com', 'www.youtube.com', 'x.github.io', 'www.tiktok.com', 'youtu.be', 'tes.co', 'microsoft.github.io', 'sellercentral.amazon.com.be',
    ]) {
      expect(brandCheck(host), host).toBeNull();
    }
  });

  it('does not call unrelated real websites look-alikes', () => {
    for (const host of ['www.revolt.tv', 'www.cloud.com', 'floyds.com', 'sandhills.example', 'applesauce-recipes.example', 'www.outlookindia.com']) {
      expect(brandCheck(host), host).toBeNull();
    }
  });
});

// The attack a scammer would run: every slip of every long brand name, so a brand added later is covered too.
it('no brand name of 7 letters or more has a slip that gets past', () => {
  const missed: string[] = [];
  for (const k of BRANDS.flatMap((b) => b.keys).filter((x) => x.length > 6 && /^[a-z]+$/.test(x))) {
    for (let i = 1; i < k.length; i++) {
      const slips = [k.slice(0, i) + k.slice(i + 1), k.slice(0, i) + k[i] + k.slice(i), k.slice(0, i - 1) + k[i] + k[i - 1] + k.slice(i + 1)];
      missed.push(...slips.filter((w) => w !== k && !brandCheck(`${w}.com`)));
    }
  }
  // Real words and companies, left alone on purpose (EVERYDAY).
  expect(missed).toEqual(['revolt', 'clubcar', 'telstar']);
});

// Found in review on 2026-12-26: a regex could read each "webmail" as one word or as two, so every copy doubled the
// time, up to minutes for the longest address.
it('a long address full of scam words is read in no time', () => {
  const run = 'webmail'.repeat(7);
  const start = performance.now();
  brandCheck(`pay.pal${run}.${run}.${run}.${run}q.com`);
  expect(performance.now() - start).toBeLessThan(200);
});

describe('small checks', () => {
  // Before 2026-12-26 any google.<two to six letters> was trusted to pass people on, google.top included.
  it('trusts the redirect pages of the real Google only', () => {
    for (const host of ['www.google.com', 'www.google.co.uk', 'google.de']) expect(passesOn(host), host).toBe(true);
    for (const host of ['google.top', 'www.google.click']) expect(passesOn(host), host).toBe(false);
  });

  it('knows which addresses are a brand’s own', () => {
    expect(belongsTo('www.paypal.com', 'PayPal')).toBe(true);
    expect(belongsTo('paypak.example', 'PayPal')).toBe(false);
    expect(belongsTo('www.paypal.com', 'Amazon')).toBe(false);
  });

  it('knows link shorteners', () => {
    expect(isShortener('bit.ly')).toBe(true);
    expect(isShortener('www.tinyurl.com')).toBe(true);
    expect(isShortener('example.com')).toBe(false);
  });

  it('warns about punycode and mixed alphabets', () => {
    expect(scriptWarning('xn--pypal-4ve.com')).toBe(true);
    expect(scriptWarning('www.example.com')).toBe(false);
    expect(scriptWarning('exaմple.example')).toBe(true);
    // Written wholly in letters that look English, so it could pass for "coca".
    expect(scriptWarning('соса.example')).toBe(true);
    // Accents and ordinary words in another language can't be mistaken for an English address.
    for (const host of ['xn--mller-kva.de', 'президент.рф', 'παράδειγμα.example']) expect(scriptWarning(host), host).toBe(false);
  });

  it('knows a brand’s own website, and never vouches for pages anyone can write', () => {
    expect(ownSite('www.royalmail.com')).toBe('Royal Mail’s own website');
    expect(ownSite('www.vehicle-tax.service.gov.uk')).toBe('an official UK government address');
    expect(ownSite('tfl.gov.uk')).toBe('TfL’s own website');
    for (const host of ['contoso.sharepoint.com', 'www.paypal.me', 'x.s3.amazonaws.com', 'www.facebook.com', 'royalmail.com.evil.example', 'www.lloyds.com']) expect(ownSite(host), host).toBeNull();
  });

  it('calls only real open hosting open: government services and sold endings are shared, not open', () => {
    expect(openHost('www.vehicle-tax.service.gov.uk')).toBeNull();
    expect(sharedDomain('www.vehicle-tax.service.gov.uk')).toBe('service.gov.uk');
    expect(openHost('shop.uk.com')).toBeNull();
    expect(openHost('www.wordpress.com')).toBeNull();
    expect(openHost('x.s3.eu-west-1.amazonaws.com')).toBe('amazonaws.com');
  });

  it('spots a computer’s number or factory name used as a website name', () => {
    for (const host of ['verify-124-198-132-135.sslip.io', 'vmi3863863.contaboserver.net', 'a.192.0.2.7.nip.io']) expect(serverName(host), host).toBe(true);
    for (const host of ['www.bbc.co.uk', '1-2-3-go.example', '999-888-777-666.example', 'ns1.example.com']) expect(serverName(host), host).toBe(false);
  });

  it('names endings far more common on scam websites', () => {
    expect(riskyTld('parcel-help.top')).toBe('.top');
    expect(riskyTld('royalmail.com')).toBeNull();
  });
});
