import { describe, expect, it } from 'vitest';
import { brandCheck, icannDomain, isShortener, openHost, ownSite, registrable, riskyTld, scriptWarning, serverName, sharedDomain } from '../../server/domain.js';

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
    expect(brandCheck('barclaya.co.uk')).toEqual({ brand: 'Barclays', kind: 'typo' });
  });

  it('leaves the brands’ own websites alone', () => {
    for (const host of [
      'www.royalmail.com', 'www.royalmailgroup.com', 'www.evri.com', 'www.hmrc.gov.uk', 'www.paypal.com', 'www.paypalobjects.com',
      'www.barclays.co.uk', 'www.nhs.uk', 'login.microsoftonline.com', 'contoso.sharepoint.com', 'www.amazon-adsystem.com',
      'www.apple-cloudkit.com', 'hsbcnet.com', 'www.natwestgroup.com',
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

describe('small checks', () => {
  it('knows link shorteners', () => {
    expect(isShortener('bit.ly')).toBe(true);
    expect(isShortener('www.tinyurl.com')).toBe(true);
    expect(isShortener('example.com')).toBe(false);
  });

  it('warns about punycode and mixed alphabets', () => {
    expect(scriptWarning('xn--pypal-4ve.com')).toBe(true);
    expect(scriptWarning('www.example.com')).toBe(false);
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
