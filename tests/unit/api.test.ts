import { describe, expect, it } from 'vitest';
import { handleInspect } from '../../server/handler.js';
import type { Deps } from '../../server/inspect.js';
import { makeLimiter } from '../../server/ratelimit.js';

const deps: Deps = {
  fetcher: async (url) => (url.hostname === 'bit.ly' ? { status: 301, location: 'https://www.wikipedia.org/' } : { status: 200, location: null }),
  age: async () => ({ days: 9000, date: '2002-02-28' }),
  listed: async () => ({ links: new Set(), reports: new Map() }),
  blocked: async () => new Map(),
  maxHops: 10,
  hopMs: 500,
  totalMs: 2000,
};

const post = (body: string, headers: Record<string, string> = { 'content-type': 'application/json' }) =>
  new Request('https://linkeye.test/api/inspect', { method: 'POST', body, headers: { 'x-forwarded-for': '203.0.113.5', ...headers } });

describe('POST /api/inspect', () => {
  it('checks the links in a text and answers with results', async () => {
    const res = await handleInspect(post(JSON.stringify({ text: 'See https://bit.ly/x and https://www.gov.uk/' })), deps, makeLimiter());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results).toHaveLength(2);
    expect(body.results[0].level).toBe('careful');
    expect(body.more).toBe(0);
    expect(Date.now() - Date.parse(body.checkedAt)).toBeLessThan(60_000);
    const gov = body.results.find((r: { domain: string }) => r.domain === 'www.gov.uk');
    expect(gov.registered).toBe('2002-02-28');
    expect(gov.checks.find((c: { label: string }) => c.label === 'Registered').result).toBe('28 February 2002, 24 years ago');
  });

  it('never asks a registry for the age of a site on a hosting platform', async () => {
    const asked: string[] = [];
    const spy: Deps = { ...deps, age: async (domain) => { asked.push(domain); return { days: 9000, date: '2002-02-28' }; } };
    const body = await (await handleInspect(post(JSON.stringify({ text: 'https://evri-parcel.pages.dev/ and https://www.gov.uk/' })), spy, makeLimiter())).json();
    expect(asked).toEqual(['www.gov.uk']);
    expect(asked).not.toContain('pages.dev');
    expect(body.results.find((r: { finalUrl: string }) => r.finalUrl.includes('pages.dev')).ageDays).toBeNull();
  });

  it('asks URLhaus about every stop, and a stop on its list makes the link a likely scam', async () => {
    const asked: string[] = [];
    const spy: Deps = { ...deps, listed: async (urls) => { asked.push(...urls.map((u) => u.href)); return { links: new Set(urls.filter((u) => u.hostname === 'www.wikipedia.org').map((u) => u.href)), reports: new Map() }; } };
    const body = await (await handleInspect(post(JSON.stringify({ text: 'https://bit.ly/x' })), spy, makeLimiter())).json();
    expect(asked).toEqual(['https://bit.ly/x', 'https://www.wikipedia.org/']);
    expect(body.results[0].level).toBe('scam');
  });

  it('never sends a private address or a non-web address to URLhaus', async () => {
    const asked: string[] = [];
    const spy: Deps = { ...deps, listed: async (urls) => { asked.push(...urls.map((u) => u.href)); return { links: new Set(), reports: new Map() }; } };
    await handleInspect(post(JSON.stringify({ text: 'http://10.0.0.1/admin and http://intranet.internal/' })), spy, makeLimiter());
    expect(asked).toEqual([]);
  });

  it('asks the registry about the last website when the link then leaves the web', async () => {
    const asked: string[] = [];
    const spy: Deps = {
      ...deps,
      fetcher: async (url) => (url.hostname === 'a.example' ? { status: 302, location: 'tel:+447700900123' } : { status: 200, location: null }),
      age: async (domain) => { asked.push(domain); return { days: 9000, date: '2002-02-28' }; },
    };
    const body = await (await handleInspect(post(JSON.stringify({ text: 'https://a.example/' })), spy, makeLimiter())).json();
    expect(asked).toEqual(['a.example']);
    expect(body.results[0].ageDays).toBe(9000);
  });

  // A page that carries another link is still the page the visitor lands on. Only well-known redirect pages, which
  // exist to pass people on, are seen through; otherwise a scam could add ?url=https://www.royalmail.com and pass.
  describe('a page that carries another link', () => {
    const check = async (link: string, ages: Record<string, number>) => {
      const spy: Deps = { ...deps, fetcher: async () => ({ status: 200, location: null }), age: async (d) => (ages[d] === undefined ? null : { days: ages[d], date: '2002-02-28' }) };
      return (await (await handleInspect(post(JSON.stringify({ text: link })), spy, makeLimiter())).json()).results[0];
    };
    const real = encodeURIComponent('https://www.royalmail.com/');
    const fake = encodeURIComponent('https://royalmail.com.secure-login.example/pay');

    it('a brand-new page can’t borrow a real address to look safe', async () => {
      const r = await check(`https://pay-parcel.example/go?url=${real}`, { 'pay-parcel.example': 3, 'royalmail.com': 11000 });
      expect(r.level).toBe('careful');
      expect(r.domain).toBe('pay-parcel.example');
      expect(r.ageDays).toBe(3);
      expect(r.summary).not.toContain('Royal Mail');
    });

    it('an ordinary page is named as the end, not the address it carries', async () => {
      const r = await check(`https://old-shop.example/go?url=${real}`, { 'old-shop.example': 5000, 'royalmail.com': 11000 });
      expect(r.summary).toBe('No red flags found. It ends up on old-shop.example.');
    });

    it('a scam carried by an ordinary page still wins', async () => {
      const r = await check(`https://old-shop.example/go?url=${fake}`, { 'old-shop.example': 5000 });
      expect(r.level).toBe('scam');
      expect(r.domain).toBe('secure-login.example');
    });

    it('a well-known redirect page is seen through', async () => {
      const r = await check(`https://www.google.com/url?q=${real}`, { 'google.com': 10000, 'royalmail.com': 11000 });
      expect(r.summary).toBe('No red flags found. It ends up on royalmail.com, Royal Mail’s own website.');
    });
  });

  it('asks how old the first website is when the link moves on, but not for shorteners or redirect pages', async () => {
    const run = async (link: string) => {
      const asked: string[] = [];
      const spy: Deps = {
        ...deps,
        fetcher: async (url) => (url.hostname.endsWith('evri.com') || url.hostname.endsWith('google.com') ? { status: 200, location: null } : { status: 302, location: 'https://www.evri.com/' }),
        age: async (domain) => { asked.push(domain); return { days: domain === 'evri.com' ? 9000 : 2, date: '2026-12-23' }; },
      };
      const body = await (await handleInspect(post(JSON.stringify({ text: link })), spy, makeLimiter())).json();
      return { asked: asked.sort(), level: body.results[0].level, ageDays: body.results[0].ageDays };
    };
    expect(await run('https://quiet-garden.example/x')).toEqual({ asked: ['evri.com', 'quiet-garden.example'], level: 'careful', ageDays: 9000 });
    expect((await run('https://bit.ly/x')).asked).toEqual(['evri.com']);
    expect((await run('https://www.google.com/url?q=https%3A%2F%2Fwww.evri.com%2F')).asked).toEqual(['evri.com']);
  });

  it('a URLhaus failure leaves the rest of the check standing', async () => {
    const broken: Deps = { ...deps, listed: async () => { throw new Error('urlhaus down'); } };
    const res = await handleInspect(post(JSON.stringify({ text: 'https://www.gov.uk/' })), broken, makeLimiter());
    expect(res.status).toBe(200);
    expect((await res.json()).results[0].level).toBe('safe');
  });

  it('lists the signs in the message itself, apart from its links', async () => {
    const text = 'Royal Mail: your parcel is on hold. Pay the £1.45 fee within 24 hours: https://www.gov.uk/';
    const body = await (await handleInspect(post(JSON.stringify({ text })), deps, makeLimiter())).json();
    expect(body.signs).toEqual([
      'It rushes you: “within 24 hours”. Scams push you to act before you think.',
      'It asks for a small payment (£1.45). A tiny fee is a common way to get your card details.',
    ]);
    expect(body.results[0].level).toBe('safe');
  });

  it('answers 429 with a code only once an address has used its checks', async () => {
    const limiter = makeLimiter(1);
    expect((await handleInspect(post(JSON.stringify({ text: 'https://www.gov.uk/' })), deps, limiter)).status).toBe(200);
    const res = await handleInspect(post(JSON.stringify({ text: 'https://www.gov.uk/' })), deps, limiter);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate' });
  });

  it('reads a scam message that has no link, and claims no verdict', async () => {
    const res = await handleInspect(post(JSON.stringify({ text: 'Hi mum, my phone broke, this is my new number. Text me on WhatsApp' })), deps, makeLimiter());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results).toEqual([]);
    expect(body.signs).toHaveLength(1);
    expect(body.next).toEqual([
      'Don’t reply, and don’t call a number from the message.',
      'Call the person or company on a number you already have.',
      'Forward a scam text to 7726. It’s free in the UK, and helps phone networks block the sender. Then delete it.',
      'Already sent money or a code? Call your bank now: dial 159, or the number on your card.',
    ]);
    const plain = await handleInspect(post(JSON.stringify({ text: 'See you at 6 then' })), deps, makeLimiter());
    expect(plain.status).toBe(400);
    expect(await plain.json()).toEqual({ error: 'no-link' });
  });

  it('asks the live lists for the name of every stop, never a private one, and survives their failure', async () => {
    const asked: string[] = [];
    const spy: Deps = { ...deps, blocked: async (hosts) => { asked.push(...hosts); return new Map(hosts.map((h) => [h, { by: h === 'www.wikipedia.org' ? ['Cloudflare', 'Quad9'] : [], asked: ['Cloudflare', 'Quad9'] }])); } };
    const body = await (await handleInspect(post(JSON.stringify({ text: 'https://bit.ly/x and http://10.0.0.1/' })), spy, makeLimiter())).json();
    expect(asked).toEqual(['bit.ly', 'www.wikipedia.org']);
    expect(body.results.every((r: { level: string }) => r.level === 'scam')).toBe(true);
    const down: Deps = { ...deps, blocked: async () => { throw new Error('down'); } };
    const ok = await (await handleInspect(post(JSON.stringify({ text: 'https://www.gov.uk/' })), down, makeLimiter())).json();
    expect(ok.results[0].level).toBe('safe');
  });

  it('sends no-store, nosniff and no CORS headers', async () => {
    const res = await handleInspect(post(JSON.stringify({ text: 'https://www.gov.uk/' })), deps, makeLimiter());
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('checks 3 links at most and counts the rest', async () => {
    const text = ['a', 'b', 'c', 'd', 'e'].map((x) => `https://${x}.example/`).join(' ');
    const body = await (await handleInspect(post(JSON.stringify({ text })), deps, makeLimiter())).json();
    expect(body.results).toHaveLength(3);
    expect(body.more).toBe(2);
  });

  it.each([
    ['GET', 405, 'method'],
    ['PUT', 405, 'method'],
  ])('%s is refused', async (method, status, error) => {
    const res = await handleInspect(new Request('https://linkeye.test/api/inspect', { method }), deps, makeLimiter());
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error });
  });

  it('refuses the wrong content type, big bodies, bad JSON, empty text and text without links', async () => {
    const limiter = makeLimiter();
    const cases: [Request, number, string][] = [
      [post('text=hi', { 'content-type': 'application/x-www-form-urlencoded' }), 415, 'type'],
      [post(JSON.stringify({ text: 'x'.repeat(5000) })), 413, 'too-large'],
      [post('{not json'), 400, 'invalid'],
      [post(JSON.stringify({ text: '   ' })), 400, 'invalid'],
      [post(JSON.stringify({ text: 42 })), 400, 'invalid'],
      [post(JSON.stringify({ text: 'y'.repeat(2001) })), 400, 'invalid'],
      [post(JSON.stringify({ text: 'call us back about your parcel' })), 400, 'no-link'],
    ];
    for (const [req, status, error] of cases) {
      const res = await handleInspect(req, deps, limiter);
      expect(res.status, error).toBe(status);
      expect(await res.json()).toEqual({ error });
    }
  });

  it('never echoes what was sent in an error', async () => {
    const res = await handleInspect(post(JSON.stringify({ text: 'secret-marker-123 with no link' })), deps, makeLimiter());
    expect(await res.text()).not.toContain('secret-marker-123');
  });

  it('rate-limits one address and leaves others alone', async () => {
    const limiter = makeLimiter(2, 60_000);
    const body = JSON.stringify({ text: 'https://www.gov.uk/' });
    expect((await handleInspect(post(body), deps, limiter)).status).toBe(200);
    expect((await handleInspect(post(body), deps, limiter)).status).toBe(200);
    const third = await handleInspect(post(body), deps, limiter);
    expect(third.status).toBe(429);
    expect(await third.json()).toEqual({ error: 'rate' });
    const other = post(body, { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.9' });
    expect((await handleInspect(other, deps, limiter)).status).toBe(200);
  });

  it('answers 500 without details when something unexpected breaks', async () => {
    const broken: Deps = { ...deps, fetcher: async () => { throw new TypeError('kaboom at /srv/secret/path'); } };
    const res = await handleInspect(post(JSON.stringify({ text: 'https://a.example/' })), { ...broken, age: async () => { throw new Error('x'); } }, makeLimiter());
    // a failing hop is part of a normal answer (stopped: unreachable), not a crash
    expect(res.status).toBe(200);
    const crashing = null as unknown as Deps;
    const res2 = await handleInspect(post(JSON.stringify({ text: 'https://a.example/' })), crashing, makeLimiter());
    expect(res2.status).toBe(500);
    expect(await res2.text()).toBe('{"error":"server"}');
  });
});
