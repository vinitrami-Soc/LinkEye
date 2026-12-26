import { describe, expect, it } from 'vitest';
import { extractLinks, toUrl } from '../../server/links.js';

describe('extractLinks', () => {
  it('finds the link in a scam text and drops trailing punctuation', () => {
    const text = 'Royal Mail: your parcel is waiting. Pay the £1.45 fee at https://rml-track.example/p/48213.';
    expect(extractLinks(text)).toEqual(['https://rml-track.example/p/48213']);
  });

  it('finds bare domains with a real ending, in order, without duplicates', () => {
    const text = 'Go to evri-redelivery.com/track now, or www.gov.uk. Again: evri-redelivery.com/track';
    expect(extractLinks(text)).toEqual(['evri-redelivery.com/track', 'www.gov.uk']);
  });

  it('ignores email addresses, file names and abbreviations', () => {
    expect(extractLinks('Write to help@bank.co.uk about invoice.pdf, e.g. today')).toEqual([]);
  });

  it('keeps brackets that belong to the link and drops the ones around it', () => {
    expect(extractLinks('(see https://en.example/wiki/A_(b))')).toEqual(['https://en.example/wiki/A_(b)']);
    expect(extractLinks('(https://a.example/x)')).toEqual(['https://a.example/x']);
  });

  it('accepts http and https links with any ending, but bare ones only with a real ending', () => {
    expect(extractLinks('http://secure-login.example/pay')).toEqual(['http://secure-login.example/pay']);
    expect(extractLinks('secure-login.example/pay')).toEqual([]);
  });

  it('returns nothing for plain text', () => {
    expect(extractLinks('Your parcel is waiting, call us back')).toEqual([]);
  });

  // Before 2026-12-26 the first ASCII letter started the link, so a fake аmazon.com was checked as mazon.com.
  it.each([
    ['аmazon.com', 'аmazon.com'],
    ['Pay at pаypal.com/pay now', 'pаypal.com/pay'],
    ['www.аpple.com/id', 'www.аpple.com/id'],
    ['münchen.de', 'münchen.de'],
  ])('a bare link in other letters is read whole: %s', (text, link) => {
    expect(extractLinks(text)).toEqual([link]);
  });

  it('sees through tricks that break a link up', () => {
    expect(extractLinks('pay\u200bpal-login.top')).toEqual(['paypal-login.top']);
    expect(extractLinks('ｐａｙｐａｌ-login.top')).toEqual(['paypal-login.top']);
    expect(extractLinks('paypal。login。top/x')).toEqual(['paypal.login.top/x']);
    expect(extractLinks('hxxps://evri-fee[.]top/pay')).toEqual(['evri-fee.top/pay']);
    expect(extractLinks('Pay at evri-fee.top.Reply Y to go on')).toEqual(['evri-fee.top']);
  });

  it('reads name@website/page as a link to the website, and leaves email addresses out', () => {
    expect(extractLinks('paypal.com@evil.example.com/login')).toEqual(['paypal.com@evil.example.com/login']);
    expect(toUrl('paypal.com@evil.example.com/login')?.hostname).toBe('evil.example.com');
    expect(extractLinks('Write to support.team@example.com or ask.us@example.co.uk')).toEqual([]);
  });

  it('does not swallow the words of a language written without spaces', () => {
    expect(extractLinks('请访问evri-fee.top')).toEqual(['evri-fee.top']);
  });
});

describe('toUrl', () => {
  it('adds https:// when there is no scheme', () => {
    expect(toUrl('evri-redelivery.com/track')?.href).toBe('https://evri-redelivery.com/track');
  });

  it('keeps an explicit scheme', () => {
    expect(toUrl('http://a.example/')?.href).toBe('http://a.example/');
  });

  it('returns null for something that is not a URL', () => {
    expect(toUrl('http://')).toBeNull();
  });
});
