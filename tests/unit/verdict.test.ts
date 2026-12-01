import { describe, expect, it } from 'vitest';
import type { FollowResult } from '../../server/follow.js';
import { buildResult } from '../../server/verdict.js';

const hop = (href: string, status: number | null) => ({ url: new URL(href), status });
const route = (hops: { url: URL; status: number | null }[], stopped: FollowResult['stopped'] = null): FollowResult => ({ hops, stopped });

describe('verdict', () => {
  it('the Royal Mail sample is a likely scam, biggest reason first', () => {
    const r = buildResult(
      new URL('https://bit.ly/rm48213'),
      route([
        hop('https://bit.ly/rm48213', 301),
        hop('https://go.parcel-track.example/x', 302),
        hop('https://royalmail.com.secure-login.example/pay', 200),
      ]),
      2,
    );
    expect(r.level).toBe('scam');
    expect(r.summary).toBe('This link pretends to be Royal Mail. It ends up on secure-login.example.');
    expect(r.reasons[0]?.severity).toBe('danger');
    expect(r.reasons.map((x) => x.text).join(' ')).toContain('registered 2 days ago');
    expect(r.reasons.some((x) => x.text.includes('shortener'))).toBe(true);
    expect(r.hops.map((h) => h.kind)).toEqual(['shortener', 'redirect', 'final']);
    expect(r.hops[2]?.domain).toBe('secure-login.example');
    expect(r.domain).toBe('secure-login.example');
    expect(r.ageDays).toBe(2);
    expect(r.finalUrl).toBe('https://royalmail.com.secure-login.example/pay');
  });

  // Found on the live deploy: tricks were checked only where a link ended. A scam address can bounce a
  // checker on to a clean site, so the address the message shows must be checked too.
  it('a link that starts at a bare number is a likely scam, wherever it ends', () => {
    const r = buildResult(
      new URL('http://1.1.1.1/verify'),
      route([hop('http://1.1.1.1/verify', 301), hop('https://one.one.one.one/verify', 404)]),
      4212,
    );
    expect(r.level).toBe('scam');
    expect(r.reasons[0]?.text).toBe('The link goes to a bare number, not a named website.');
  });

  it('a brand decoy in the address you were sent is a likely scam, even when it bounces to the real site', () => {
    const r = buildResult(
      new URL('https://royalmail.com.parcel-fee.example/p'),
      route([hop('https://royalmail.com.parcel-fee.example/p', 302), hop('https://www.royalmail.com/', 200)]),
      11402,
    );
    expect(r.level).toBe('scam');
    expect(r.summary).toBe('This link pretends to be Royal Mail. It ends up on royalmail.com.');
    expect(r.reasons[0]?.text).toContain('in front of a different website, parcel-fee.example.');
  });

  it('a look-alike address you were sent is a likely scam, even when it bounces to the real site', () => {
    const r = buildResult(
      new URL('https://xn--pypal-4ve.example/login'),
      route([hop('https://xn--pypal-4ve.example/login', 302), hop('https://www.paypal.com/', 200)]),
      10000,
    );
    expect(r.level).toBe('scam');
    expect(r.summary).toBe('This link pretends to be PayPal. It ends up on paypal.com.');
    expect(r.reasons[0]?.text).toBe('xn--pypal-4ve.example is spelled to look like PayPal, with letters swapped for look-alikes.');
  });

  it("a brand's own redirect on to its own website still looks safe", () => {
    const r = buildResult(
      new URL('https://click.email.royalmail.com/x'),
      route([hop('https://click.email.royalmail.com/x', 302), hop('https://www.royalmail.com/', 200)]),
      11402,
    );
    expect(r.level).toBe('safe');
  });

  it('a plain old website with no red flags looks safe, worded without a promise', () => {
    const r = buildResult(new URL('https://www.gov.uk/'), route([hop('https://www.gov.uk/', 200)]), 9000);
    expect(r.level).toBe('safe');
    expect(r.reasons).toEqual([]);
    expect(r.summary).toBe('No red flags found. It ends up on www.gov.uk.');
  });

  it('a shortener on its own is a reason to be careful', () => {
    const r = buildResult(
      new URL('https://bit.ly/x'),
      route([hop('https://bit.ly/x', 301), hop('https://www.wikipedia.org/', 200)]),
      9000,
    );
    expect(r.level).toBe('careful');
    expect(r.reasons).toHaveLength(1);
  });

  // Found in review: a link that ends on tel: or another non-web address said "It got as far as ." with no name.
  it('a link that tries to leave the web names the last website it reached', () => {
    const r = buildResult(new URL('https://a.example/x'), route([hop('https://a.example/x', 302), hop('tel:+447700900123', null)], 'scheme'), 4000, { listed: new Set() });
    expect(r.level).toBe('scam');
    expect(r.summary).toBe('This link has strong signs of a scam. It got as far as a.example.');
    expect(r.domain).toBe('a.example');
    expect(r.checks?.[0]?.result).toBe('a.example');
    expect(r.finalUrl).toBe('tel:+447700900123');
  });

  it('a link into a private network is a likely scam', () => {
    const r = buildResult(new URL('http://10.0.0.1/'), route([hop('http://10.0.0.1/', null)], 'blocked'), null);
    expect(r.level).toBe('scam');
    expect(r.stopped).toBe('blocked');
    expect(r.summary).toBe('This link has strong signs of a scam. It got as far as 10.0.0.1.');
  });

  it('a site that never answers is careful and partial', () => {
    const r = buildResult(new URL('https://slow.example/'), route([hop('https://slow.example/', null)], 'timeout'), null);
    expect(r.level).toBe('careful');
    expect(r.partial).toBe(true);
    expect(r.reasons[0]?.text).toBe('We couldn’t follow this link to the end: the website didn’t answer in time.');
  });

  it('an unusual port reads as one plain sentence', () => {
    const r = buildResult(new URL('https://example.com:8080/'), route([hop('https://example.com:8080/', null)], 'port'), null);
    expect(r.reasons[0]?.text).toBe('We couldn’t follow this link to the end: it uses an unusual port, so we didn’t follow it.');
  });

  it('a user@host trick is a likely scam', () => {
    const r = buildResult(new URL('https://royalmail.com@evil.example/'), route([hop('https://evil.example/', 200)]), 9000);
    expect(r.level).toBe('scam');
  });

  it('a brand-new website on its own is a reason to be careful, not proof of a scam', () => {
    const r = buildResult(new URL('https://a.example/'), route([hop('https://a.example/', 200)]), 10);
    expect(r.level).toBe('careful');
    expect(r.reasons[0]?.text).toBe('The website was registered 10 days ago. Scam websites are usually brand new.');
  });

  // Found on the live site: the owner's own sites (a 42-day-old domain) all came back "Be careful" for age alone.
  it('a website a few months old, with nothing else wrong, gets no warning: its age is a fact, shown in the counters', () => {
    const r = buildResult(new URL('https://linkeye.vinitrami.co.in/'), route([hop('https://linkeye.vinitrami.co.in/', 200)]), 42);
    expect(r.level).toBe('safe');
    expect(r.reasons).toEqual([]);
    expect(r.ageDays).toBe(42);
  });

  it('a few months old still counts as a warning when something else is wrong', () => {
    const r = buildResult(new URL('https://bit.ly/x'), route([hop('https://bit.ly/x', 301), hop('https://shop.example/', 200)]), 90);
    expect(r.level).toBe('careful');
    expect(r.reasons.map((x) => x.text)).toEqual(['The website is only 3 months old.', 'A link shortener hid where the link was going.']);
  });

  // Found on the live site: http://tesco.com answered 403 to the check and was called "not encrypted".
  it('a website that refuses the check is not called unencrypted: no page was shown', () => {
    const r = buildResult(new URL('http://tesco.com/'), route([hop('http://tesco.com/', 403)]), 11669);
    expect(r.level).toBe('safe');
    expect(r.reasons).toEqual([]);
  });

  it('a page that really is served over plain http is still called unencrypted', () => {
    const r = buildResult(new URL('http://shop.example/'), route([hop('http://shop.example/', 200)]), 5000);
    expect(r.level).toBe('careful');
    expect(r.reasons.map((x) => x.text)).toEqual(['The last page isn’t encrypted.']);
  });

  it('a link URLhaus lists as spreading malware right now is a likely scam, and the stop says so', () => {
    const r = buildResult(
      new URL('https://bit.ly/apk'),
      route([hop('https://bit.ly/apk', 301), hop('http://drop.example/app.apk', 200)]),
      4000,
      { listed: new Set(['http://drop.example/app.apk']) },
    );
    expect(r.level).toBe('scam');
    expect(r.summary).toBe('This link is on a public list of links that spread malware. It ends up on drop.example.');
    expect(r.reasons[0]).toEqual({ severity: 'danger', text: 'URLhaus, a public list of links that spread malware, has this link on it and marks it as active.' });
    expect(r.hops[1]?.flags).toContainEqual({ severity: 'danger', text: 'On a public list of malware links' });
    expect(r.hops[0]?.flags).not.toContainEqual({ severity: 'danger', text: 'On a public list of malware links' });
  });

  it('two strong warning signs together make a likely scam', () => {
    expect(buildResult(new URL('https://pay-fee.top/'), route([hop('https://pay-fee.top/', 200)]), 3).level).toBe('scam');
    const evri = buildResult(new URL('https://evri-redelivery.example/'), route([hop('https://evri-redelivery.example/', 200)]), 5);
    expect(evri.level).toBe('scam');
    expect(evri.summary).toBe('This link uses the name Evri, but the website isn’t Evri’s. It ends up on evri-redelivery.example.');
  });

  it('a brand name on an old website is only a warning, and says plainly whose site it is', () => {
    const r = buildResult(new URL('https://royalmail.zendesk.com/'), route([hop('https://royalmail.zendesk.com/', 200)]), 6000);
    expect(r.level).toBe('careful');
    expect(r.reasons[0]?.text).toBe('The address contains the name Royal Mail, but the website belongs to zendesk.com.');
  });

  it('the real Microsoft sign-in page has no red flags', () => {
    const r = buildResult(new URL('https://login.microsoftonline.com/'), route([hop('https://login.microsoftonline.com/', 200)]), 9000);
    expect(r.level).toBe('safe');
  });

  it('a site on a free hosting platform says why its age is unknown', () => {
    const r = buildResult(new URL('https://evri-parcel.pages.dev/'), route([hop('https://evri-parcel.pages.dev/', 200)]), null);
    expect(r.ageDays).toBeNull();
    expect(r.reasons.map((x) => x.text)).toContain('This website is on pages.dev, where anyone can make a site for free, so its age can’t be checked.');
    expect(r.level).toBe('scam');
  });
});

// The "What we checked" list: every check that ran, what it found and where the fact came from.
describe('what we checked', () => {
  const state = (r: ReturnType<typeof buildResult>, label: string) => r.checks?.find((c) => c.label === label);

  it('an honest site lists every check, each with its source', () => {
    const r = buildResult(new URL('https://linkeye.vinitrami.co.in/'), route([hop('https://linkeye.vinitrami.co.in/', 200)]), 42, {
      registered: '2026-10-20',
      listed: new Set(),
    });
    expect(r.registered).toBe('2026-10-20');
    expect(r.checks).toEqual([
      { label: 'Real website', result: 'vinitrami.co.in', source: 'Public Suffix List', state: 'info' },
      { label: 'Registered', result: '20 October 2026, 42 days ago', source: 'The registry’s record (RDAP)', state: 'info' },
      { label: 'Malware list', result: 'Not on the list', source: 'URLhaus (abuse.ch), asked during this check', state: 'ok' },
      { label: 'Brand names', result: 'No borrowed name or look-alike of the 34 brands we watch', source: 'LinkEye’s brand list', state: 'ok' },
      { label: 'Address', result: 'No hidden @, bare number, mixed alphabets or scam-text ending', source: 'How the address is written', state: 'ok' },
      { label: 'Route', result: '1 stop, no link shortener', source: 'Followed by LinkEye, one stop at a time', state: 'ok' },
      { label: 'Encryption', result: 'The last page uses https', source: 'The website’s own answer', state: 'ok' },
    ]);
  });

  it('the Royal Mail sample marks each problem where it was found', () => {
    const r = buildResult(
      new URL('https://bit.ly/rm48213'),
      route([hop('https://bit.ly/rm48213', 301), hop('https://go.parcel-track.example/x', 302), hop('https://royalmail.com.secure-login.example/pay', 200)]),
      2,
      { registered: '2026-11-29', listed: new Set() },
    );
    expect(state(r, 'Brand names')).toMatchObject({ result: 'Pretends to be Royal Mail', state: 'danger' });
    expect(state(r, 'Registered')).toMatchObject({ result: '29 November 2026, 2 days ago', state: 'warn' });
    expect(state(r, 'Route')).toMatchObject({ result: '3 stops, through a link shortener', state: 'warn' });
  });

  it('says plainly when a check could not run', () => {
    const r = buildResult(new URL('https://slow.example/'), route([hop('https://slow.example/', null)], 'timeout'), null, { listed: null });
    expect(state(r, 'Malware list')).toMatchObject({ result: 'Couldn’t check this time', state: 'unknown' });
    expect(state(r, 'Registered')).toMatchObject({ result: 'Unknown: the registry didn’t say', state: 'unknown' });
    expect(state(r, 'Encryption')).toMatchObject({ result: 'We didn’t reach the last page', state: 'unknown' });
    expect(state(r, 'Route')).toMatchObject({ result: 'Stopped after 1 stop: the website didn’t answer in time', state: 'warn' });
  });

  it('a link URLhaus lists is a red flag on the malware row', () => {
    const r = buildResult(new URL('http://drop.example/a.apk'), route([hop('http://drop.example/a.apk', 200)]), 4000, { listed: new Set(['http://drop.example/a.apk']) });
    expect(state(r, 'Malware list')).toMatchObject({ result: 'On the list as active right now', state: 'danger' });
  });

  it('free hosting, an old domain, a refusal over http and address tricks each read as what they are', () => {
    const pages = buildResult(new URL('https://evri-parcel.pages.dev/'), route([hop('https://evri-parcel.pages.dev/', 200)]), null);
    expect(state(pages, 'Registered')).toMatchObject({ result: 'Can’t be checked: anyone can make a site on pages.dev for free', state: 'warn' });
    expect(state(pages, 'Real website')).toMatchObject({ result: 'evri-parcel.pages.dev, on pages.dev' });
    const old = buildResult(new URL('https://www.gov.uk/'), route([hop('https://www.gov.uk/', 200)]), 9000, { registered: '2002-02-28' });
    expect(state(old, 'Registered')).toMatchObject({ result: '28 February 2002, 24 years ago', state: 'ok' });
    const tesco = buildResult(new URL('http://tesco.com/'), route([hop('http://tesco.com/', 403)]), 11669);
    expect(state(tesco, 'Encryption')).toMatchObject({ result: 'No page was shown: the website refused our check', state: 'unknown' });
    const trick = buildResult(new URL('https://royalmail.com@pay-fee.top/'), route([hop('https://pay-fee.top/', 200)]), 3);
    expect(state(trick, 'Address')).toMatchObject({ result: 'Hides the real website behind an @; ends in .top, common in scam texts', state: 'danger' });
  });
});
