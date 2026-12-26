import { describe, expect, it } from 'vitest';
import type { FollowResult, RawHop } from '../../server/follow.js';
import { buildResult } from '../../server/verdict.js';
import type { Malware } from '../../server/urlhaus.js';

/** URLhaus answered, and has nothing on this link. */
const clean: Malware = { links: new Set(), reports: new Map() };
const hop = (href: string, status: number | null): RawHop => ({ url: new URL(href), status });
const route = (hops: RawHop[], stopped: FollowResult['stopped'] = null): FollowResult => ({ hops, stopped });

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
    expect(r.summary).toBe('This link pretends to be Royal Mail. It ends up on royalmail.com, Royal Mail’s own website.');
    expect(r.reasons[0]?.text).toContain('in front of a different website, parcel-fee.example.');
  });

  it('a misspelling that opens the real site is a warning that says why it may be harmless', () => {
    const r = buildResult(new URL('https://paypak.example/'), route([hop('https://paypak.example/', 301), hop('https://www.paypal.com/', 200)]), 10000);
    expect(r.level).toBe('careful');
    expect(r.summary).toBe('This address is almost PayPal’s, but not quite. It ends up on paypal.com, PayPal’s own website.');
    const said = r.reasons.map((x) => x.text).join(' ');
    expect(said).toContain('The link starts at paypak.example, which is spelled almost like paypal.com, PayPal’s real address.');
    expect(said).toContain('Companies buy misspellings of their own name and do this, but scam pages do it too, to look innocent when they are checked.');
  });

  it('a look-alike address you were sent is a likely scam, even when it bounces to the real site', () => {
    const r = buildResult(
      new URL('https://xn--pypal-4ve.example/login'),
      route([hop('https://xn--pypal-4ve.example/login', 302), hop('https://www.paypal.com/', 200)]),
      10000,
    );
    expect(r.level).toBe('scam');
    expect(r.summary).toBe('This link pretends to be PayPal. It ends up on paypal.com, PayPal’s own website.');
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
    expect(r.summary).toBe('No red flags found. It ends up on www.gov.uk, an official UK government address.');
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
    const r = buildResult(new URL('https://a.example/x'), route([hop('https://a.example/x', 302), hop('tel:+447700900123', null)], 'scheme'), 4000, { listed: clean });
    expect(r.level).toBe('scam');
    expect(r.summary).toBe('This link has strong signs of a scam. It got as far as a.example.');
    expect(r.domain).toBe('a.example');
    expect(r.checks?.[0]?.result).toBe('a.example');
    expect(r.finalUrl).toBe('tel:+447700900123');
  });

  // Scam pages often send a checker on to the real website ("cloaking"), so where the link starts counts too.
  describe('a link that starts somewhere else and ends on the real website', () => {
    const bounce = (start: string, startAge: number | null) =>
      buildResult(new URL(`https://${start}/x`), route([hop(`https://${start}/x`, 302), hop('https://www.evri.com/', 200)]), 9000, { listed: clean, startAgeDays: startAge });

    it('a scam-shaped start is a reason to be careful, and says why', () => {
      const r = bounce('evri-redelivery.example', 4000);
      expect(r.level).toBe('careful');
      expect(r.reasons.map((x) => x.text)).toEqual([
        'The link starts at evri-redelivery.example, which uses the name Evri but isn’t Evri’s.',
        'It then moved us on to evri.com. Scam pages do this to look innocent when they are checked.',
      ]);
    });

    it('a brand-new start with a borrowed name is a likely scam', () => {
      expect(bounce('evri-redelivery.example', 2).level).toBe('scam');
    });

    it('a brand-new start alone is a reason to be careful', () => {
      const r = bounce('quiet-garden.example', 2);
      expect(r.level).toBe('careful');
      expect(r.reasons[0]?.text).toBe('The link starts at quiet-garden.example, a website registered 2 days ago.');
    });

    it('shorteners, mailing services and old websites that pass people on are fine', () => {
      expect(bounce('click.mailer.example', 4000).level).toBe('safe');
      expect(bounce('click.mailer.example', null).level).toBe('safe');
      expect(bounce('email.evri.com', null).level).toBe('safe');
    });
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
      { listed: { links: new Set(['http://drop.example/app.apk']), reports: new Map() } },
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
    expect(r.reasons.map((x) => x.text)).toContain('This website is on pages.dev, where anyone can put up a page in minutes, so its age can’t be checked.');
    expect(r.level).toBe('scam');
  });
});

// The "What we checked" list: every check that ran, what it found and where the fact came from.
describe('what we checked', () => {
  const state = (r: ReturnType<typeof buildResult>, label: string) => r.checks?.find((c) => c.label === label);

  it('an honest site lists every check, each with its source', () => {
    const r = buildResult(new URL('https://linkeye.vinitrami.co.in/'), route([{ ...hop('https://linkeye.vinitrami.co.in/', 200), cert: { issuer: 'Let’s Encrypt', until: '2027-03-14' } }]), 42, {
      registered: '2026-10-20',
      registrar: 'Example Registrar Ltd',
      listed: { links: new Set(), reports: new Map([['linkeye.vinitrami.co.in', 0]]) },
      blocks: new Map([['linkeye.vinitrami.co.in', { by: [], asked: ['Cloudflare', 'Quad9'] }]]),
    });
    expect(r.registered).toBe('2026-10-20');
    expect(r.checks).toEqual([
      { label: 'Real website', result: 'vinitrami.co.in', source: 'Public Suffix List', state: 'info' },
      { label: 'Registered', result: '20 October 2026, 42 days ago, through Example Registrar Ltd', source: 'The registry’s record (RDAP)', state: 'info' },
      { label: 'Malware list', result: 'No malware reports for linkeye.vinitrami.co.in', source: 'URLhaus (abuse.ch), asked during this check', state: 'ok' },
      { label: 'Phishing lists', result: 'Neither Cloudflare nor Quad9 blocks linkeye.vinitrami.co.in', source: 'Cloudflare 1.1.1.2 and Quad9, asked during this check', state: 'ok' },
      { label: 'Brand names', result: 'No borrowed name or look-alike in linkeye.vinitrami.co.in, checked against 80 brands', source: 'LinkEye’s brand list', state: 'ok' },
      { label: 'Address', result: 'Ends in .co.in, not on our list of scam-text endings. No hidden @, bare number or mixed alphabets', source: 'How the address is written', state: 'ok' },
      { label: 'Route', result: '1 stop: linkeye.vinitrami.co.in answered directly (200 OK), no link shortener', source: 'Followed by LinkEye, one stop at a time', state: 'ok' },
      { label: 'Encryption', result: 'Uses https, with a certificate from Let’s Encrypt, valid until 14 March 2027', source: 'The website’s own answer', state: 'info' },
    ]);
  });

  it('the Royal Mail sample marks each problem where it was found', () => {
    const r = buildResult(
      new URL('https://bit.ly/rm48213'),
      route([hop('https://bit.ly/rm48213', 301), hop('https://go.parcel-track.example/x', 302), hop('https://royalmail.com.secure-login.example/pay', 200)]),
      2,
      { registered: '2026-11-29', listed: clean },
    );
    expect(state(r, 'Brand names')).toMatchObject({ result: 'Pretends to be Royal Mail', state: 'danger' });
    expect(state(r, 'Registered')).toMatchObject({ result: '29 November 2026, 2 days ago', state: 'warn' });
    expect(state(r, 'Route')).toMatchObject({ result: '3 stops: bit.ly to royalmail.com.secure-login.example (200 OK), through a link shortener', state: 'warn' });
  });

  it('says plainly when a check could not run', () => {
    const r = buildResult(new URL('https://slow.example/'), route([hop('https://slow.example/', null)], 'timeout'), null, { listed: null });
    expect(state(r, 'Malware list')).toMatchObject({ result: 'Couldn’t check this time', state: 'unknown' });
    expect(state(r, 'Registered')).toMatchObject({ result: 'Unknown: the registry didn’t say', state: 'unknown' });
    expect(state(r, 'Encryption')).toMatchObject({ result: 'We didn’t reach the last page', state: 'unknown' });
    expect(state(r, 'Route')).toMatchObject({ result: 'Stopped at slow.example after 1 stop: the website didn’t answer in time', state: 'warn' });
  });

  it('a link URLhaus lists is a red flag on the malware row', () => {
    const r = buildResult(new URL('http://drop.example/a.apk'), route([hop('http://drop.example/a.apk', 200)]), 4000, { listed: { links: new Set(['http://drop.example/a.apk']), reports: new Map() } });
    expect(state(r, 'Malware list')).toMatchObject({ result: 'On the list as active right now', state: 'danger' });
  });

  it('free hosting, an old domain, a refusal over http and address tricks each read as what they are', () => {
    const pages = buildResult(new URL('https://evri-parcel.pages.dev/'), route([hop('https://evri-parcel.pages.dev/', 200)]), null);
    expect(state(pages, 'Registered')).toMatchObject({ result: 'Can’t be checked: anyone can put up a page on pages.dev', state: 'warn' });
    expect(state(pages, 'Real website')).toMatchObject({ result: 'evri-parcel.pages.dev, on pages.dev' });
    const old = buildResult(new URL('https://www.gov.uk/'), route([hop('https://www.gov.uk/', 200)]), 9000, { registered: '2002-02-28' });
    expect(state(old, 'Registered')).toMatchObject({ result: '28 February 2002, 24 years ago', state: 'ok' });
    const tesco = buildResult(new URL('http://tesco.com/'), route([hop('http://tesco.com/', 403)]), 11669);
    expect(state(tesco, 'Encryption')).toMatchObject({ result: 'No page was shown: the website refused our check', state: 'unknown' });
    const trick = buildResult(new URL('https://royalmail.com@pay-fee.top/'), route([hop('https://pay-fee.top/', 200)]), 3);
    expect(state(trick, 'Address')).toMatchObject({ result: 'Hides the real website behind an @; ends in .top, common on scam websites', state: 'danger' });
  });

  it('says so when a website really is the brand’s own, and when a shared domain keeps no public record', () => {
    const real = buildResult(new URL('https://www.royalmail.com/track'), route([hop('https://www.royalmail.com/track', 200)]), 11402, { listed: clean });
    expect(real.summary).toBe('No red flags found. It ends up on royalmail.com, Royal Mail’s own website.');
    expect(state(real, 'Brand names')).toMatchObject({ result: 'This is Royal Mail’s own website', state: 'ok' });
    const slow = buildResult(new URL('https://www.dhl.com/'), route([hop('https://www.dhl.com/', null)], 'timeout'), 10000);
    expect(slow.summary).toBe('We couldn’t finish checking this link. It got as far as dhl.com, DHL’s own website.');
    const tax = buildResult(new URL('https://www.tax.service.gov.uk/'), route([hop('https://www.tax.service.gov.uk/', 200)]), null, { listed: clean });
    expect(tax.level).toBe('safe');
    expect(state(tax, 'Registered')).toMatchObject({ result: 'No public record: service.gov.uk doesn’t list its websites one by one', state: 'unknown' });
    // Anyone can write on these, so the address alone never vouches for the page.
    const page = buildResult(new URL('https://www.facebook.com/x'), route([hop('https://www.facebook.com/x', 200)]), 9000, { listed: clean });
    expect(state(page, 'Brand names')?.result).toContain('No borrowed name');
  });

  // Three honest sites used to get six word-for-word identical answers, which told the reader nothing.
  it('two honest sites never get the same answer, beyond the facts they share', () => {
    const rows = (h: string) =>
      buildResult(new URL(`https://${h}/`), route([hop(`https://${h}/`, 200)]), 9000, {
        listed: { links: new Set(), reports: new Map([[h, 0]]) },
        blocks: new Map([[h, { by: [], asked: ['Cloudflare', 'Quad9'] }]]),
      }).checks?.map((c) => c.result) ?? [];
    const [a, b] = [rows('www.bbc.co.uk'), rows('github.com')];
    expect(a.filter((x, i) => x === b[i])).toEqual(['24 years ago', 'The last page uses https']);
  });

  it('names a host with malware reports as a fact, without changing the verdict', () => {
    const at = (n: number) => buildResult(new URL('https://bit.ly/a'), route([hop('https://bit.ly/a', 301), hop('https://files.example/a', 200)]), 9000, { listed: { links: new Set(), reports: new Map([['bit.ly', 0], ['files.example', n]]) } });
    expect(state(at(65836), 'Malware list')).toMatchObject({ result: 'This exact link isn’t listed as active. 65,836 malware links recorded on files.example over time', state: 'info' });
    expect(state(at(1), 'Malware list')?.result).toContain('1 malware link recorded');
    expect(state(at(0), 'Malware list')).toMatchObject({ result: 'No malware reports for bit.ly or files.example', state: 'ok' });
    expect(at(65836).level).toBe(at(0).level);
    // An answer about other hosts only is not an answer about this one.
    const other = buildResult(new URL('https://files.example/a'), route([hop('https://files.example/a', 200)]), 9000, { listed: { links: new Set(['http://drop.example/a']), reports: new Map([['drop.example', 1]]) } });
    expect(state(other, 'Malware list')).toMatchObject({ result: 'Couldn’t check this time', state: 'unknown' });
  });

  it('says how the route went, and what an old website’s ending is', () => {
    const same = buildResult(new URL('http://shop.example/'), route([hop('http://shop.example/', 301), hop('https://shop.example/', 404)]), 9000, { listed: clean });
    expect(state(same, 'Route')?.result).toBe('2 stops: all on shop.example (404 Not Found), no link shortener');
    const old = buildResult(new URL('https://shop.top/'), route([hop('https://shop.top/', 200)]), 9000, { listed: clean });
    expect(state(old, 'Address')).toMatchObject({ result: 'Ends in .top. No hidden @, bare number or mixed alphabets', state: 'ok' });
    // аpple.com with a Cyrillic а: the brand row says who it imitates, and this row must not call the letters plain.
    const fake = buildResult(new URL('https://xn--pple-43d.com/'), route([hop('https://xn--pple-43d.com/', 200)]), 9000, { listed: clean });
    expect(state(fake, 'Address')).toMatchObject({ result: 'Mixes letters from other alphabets', state: 'warn' });
  });

  it('says when the last website refused the check, since it may send people on', () => {
    const r = buildResult(new URL('https://shop.example/x'), route([hop('https://shop.example/x', 403)]), 5000, { listed: clean });
    expect(r.level).toBe('safe');
    expect(state(r, 'Route')).toMatchObject({ result: '1 stop, no link shortener. shop.example refused our check (403), so we can’t tell whether it sends people on', state: 'info' });
  });

  it('a shortener that shows no destination is not called safe', () => {
    const r = buildResult(new URL('https://is.gd/abc'), route([hop('https://is.gd/abc', 200)]), 6000, { listed: clean });
    expect(r.level).toBe('careful');
    expect(r.reasons[0]?.text).toBe('This link shortener didn’t show where the link goes, so we can’t check the real website.');
    expect(state(r, 'Route')).toMatchObject({ result: '1 stop: is.gd answered directly (200 OK), ending at a link shortener', state: 'warn' });
    expect(buildResult(new URL('https://bitly.com/'), route([hop('https://bitly.com/', 200)]), 6000).level).toBe('safe');
  });

  it('an email address after the # and a computer’s number as a name are strong signs', () => {
    const mail = buildResult(new URL('https://files.example/doc#sam%40shop.example'), route([hop('https://files.example/doc', 200)]), 3000);
    expect(mail.reasons.map((x) => x.text)).toEqual(['The link carries an email address at the end. Fake sign-in pages use it to fill in your name.']);
    expect(() => buildResult(new URL('https://files.example/doc#100%'), route([hop('https://files.example/doc', 200)]), 3000)).not.toThrow();
    const ip = buildResult(new URL('https://pay-124-198-132-135.example/'), route([hop('https://pay-124-198-132-135.example/', 200)]), 3000);
    expect(ip.level).toBe('careful');
    expect(state(ip, 'Address')).toMatchObject({ state: 'warn' });
  });
});

describe('live phishing lists', () => {
  const both = ['Cloudflare', 'Quad9'];
  const check = (host: string, by: string[], age: number | null, asked = both) =>
    buildResult(new URL(`https://${host}/`), route([hop(`https://${host}/`, 200)]), age, { listed: clean, blocks: new Map([[host, { by, asked }]]) });
  const row = (r: ReturnType<typeof buildResult>) => r.checks?.find((c) => c.label === 'Phishing lists');

  it('one list alone is a reason to be careful: about 1 honest website in 500 is on one by mistake', () => {
    const r = check('kitchen-shop.example', ['Cloudflare'], 6000);
    expect(r.level).toBe('careful');
    expect(r.reasons.map((x) => x.text)).toEqual(['Cloudflare blocks kitchen-shop.example as dangerous, on a live list of phishing and malware websites.']);
    expect(r.summary).toBe('A live list of dangerous websites blocks this link. It ends up on kitchen-shop.example.');
    expect(row(r)).toMatchObject({ result: 'Blocked by Cloudflare', state: 'warn' });
  });

  it('two lists, or one list and another strong sign, make a likely scam', () => {
    const two = check('quiet-garden.example', both, 6000);
    expect(two.level).toBe('scam');
    expect(row(two)).toMatchObject({ result: 'Blocked by Cloudflare and Quad9', state: 'danger' });
    expect(check('quiet-garden.pages.dev', ['Cloudflare'], null).level).toBe('scam');
    expect(check('quiet-garden.example', ['Quad9'], 4).level).toBe('scam');
  });

  it('a blocked stop on the way counts, and is named', () => {
    const r = buildResult(new URL('https://bad.example/x'), route([hop('https://bad.example/x', 302), hop('https://www.bbc.co.uk/', 200)]), 9000, {
      listed: clean,
      blocks: new Map([['bad.example', { by: both, asked: both }], ['www.bbc.co.uk', { by: [], asked: both }]]),
    });
    expect(r.level).toBe('scam');
    expect(r.reasons[0]?.text).toContain('Cloudflare blocks bad.example');
  });

  it('says which list could not be asked', () => {
    expect(row(check('shop.example', [], 6000, ['Quad9']))).toMatchObject({ result: 'Quad9 doesn’t block shop.example. Couldn’t ask Cloudflare', state: 'ok' });
    expect(row(check('shop.example', [], 6000, []))).toMatchObject({ result: 'Couldn’t check this time', state: 'unknown' });
    const number = buildResult(new URL('http://93.184.215.14/'), route([hop('http://93.184.215.14/', 200)]), null, { listed: clean, blocks: new Map() });
    expect(row(number)).toMatchObject({ result: 'Not asked: a bare number has no name to look up', state: 'unknown' });
  });
});

describe('what to do now', () => {
  const next = (link: string, hops: ReturnType<typeof hop>[], age: number | null, stopped: FollowResult['stopped'] = null) => buildResult(new URL(link), route(hops, stopped), age, { listed: clean }).next;

  it('a scam: don’t open it, reach the real company, report it, and call the bank if it is too late', () => {
    expect(next('https://royalmail.com.secure-login.example/', [hop('https://royalmail.com.secure-login.example/', 200)], 2)).toEqual([
      'Don’t open it, and don’t reply.',
      'Expecting something from Royal Mail? Use its app if you have it, or type royalmail.com yourself.',
      'Forward a scam text to 7726. It’s free in the UK, and helps phone networks block the sender. Then delete it.',
      'Already typed in card or bank details? Call your bank now: dial 159, or the number on your card.',
    ]);
  });

  it('names the address a person should type, for every brand', () => {
    expect(next('https://hmrc-refund.example/', [hop('https://hmrc-refund.example/', 200)], 2)?.[1]).toBe('Expecting something from HMRC? Use its app if you have it, or type gov.uk yourself.');
    expect(next('https://facebooklogin.example/', [hop('https://facebooklogin.example/', 200)], 2)?.[1]).toBe('Expecting something from Facebook? Use its app if you have it, or type facebook.com yourself.');
    expect(next('https://pay-fee.top/', [hop('https://pay-fee.top/', 200)], 3)?.[1]).toBe('Expecting something from this company? Use its app if you have it, or type its address yourself.');
  });

  it('be careful, and looks safe, get their own steps', () => {
    expect(next('https://slow.example/', [hop('https://slow.example/', null)], null, 'timeout')).toEqual([
      'Don’t type a password, a card number or a code on this website.',
      'Expecting something from this company? Use its app if you have it, or type its address yourself.',
      'Try the check again in a few minutes: the website may only have been busy.',
    ]);
    expect(next('https://www.royalmail.com/', [hop('https://www.royalmail.com/', 200)], 11000)).toEqual([
      'Ask yourself if you were expecting this message.',
      'Stop if the page asks for a password, a card number or a code you didn’t expect.',
    ]);
  });
});
