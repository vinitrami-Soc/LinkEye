import { describe, expect, it } from 'vitest';
import { brandCheck, hostingPlatform, icannDomain, isShortener, registrable, riskyTld, scriptWarning } from '../../server/domain.js';

describe('registrable domain', () => {
  it('finds who really runs the site', () => {
    expect(registrable('royalmail.com.secure-login.example')).toBe('secure-login.example');
    expect(registrable('www.hmrc.gov.uk')).toBe('hmrc.gov.uk');
    expect(registrable('track.royalmail.com')).toBe('royalmail.com');
  });

  it('treats hosting platforms as separate sites, but asks the registry about the platform', () => {
    expect(registrable('evri-parcel.pages.dev')).toBe('evri-parcel.pages.dev');
    expect(icannDomain('evri-parcel.pages.dev')).toBe('pages.dev');
    expect(hostingPlatform('evri-parcel.pages.dev')).toBe('pages.dev');
    expect(hostingPlatform('www.royalmail.com')).toBeNull();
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
    expect(brandCheck('evri-redelivery.com')).toEqual({ brand: 'Evri', kind: 'name' });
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
  });

  it('names cheap endings common in scam texts', () => {
    expect(riskyTld('parcel-help.top')).toBe('.top');
    expect(riskyTld('royalmail.com')).toBeNull();
  });
});
