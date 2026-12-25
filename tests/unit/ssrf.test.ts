// The SSRF suite: one test per row of the table in docs/THREAT-MODEL.md. Every test here must pass before
// any deploy. Nothing reaches the network: requests and DNS answers are faked, except S16, which proves a
// real request to localhost is refused by our lookup before a socket is opened.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { follow } from '../../server/follow.js';
import { BlockedError, checkUrl, guardedLookup, isPublicAddress, type Resolve } from '../../server/guard.js';
import { makeRequest, type Fetcher } from '../../server/request.js';

const never = new AbortController().signal;
const opts = (fetcher: Fetcher) => ({ fetcher, maxHops: 10, hopMs: 200, signal: never });

/** A fake web: maps a URL to a status and location, and records every request made. */
function fakeWeb(routes: Record<string, [number, string | null]>) {
  const calls: string[] = [];
  const fetcher: Fetcher = async (url) => {
    calls.push(url.href);
    const route = routes[url.href];
    if (!route) return { status: 200, location: null };
    return { status: route[0], location: route[1] };
  };
  return { calls, fetcher };
}

function lookupOnce(resolve: Resolve, host = 'example.com', all = true) {
  return new Promise<unknown>((done, fail) => {
    guardedLookup(resolve)(host, { all }, (err, address) => (err ? fail(err) : done(address)));
  });
}

describe('S1-S6, S12: addresses and URLs refused before any request', () => {
  const blocked = [
    'http://127.0.0.1/', // S1
    'http://2130706433/', // S2 decimal
    'http://0177.0.0.1/', // S2 octal
    'http://0x7f.0.0.1/', // S2 hex
    'http://127.1/', // S2 short form
    'http://169.254.169.254/latest/meta-data/', // S3
    'http://10.0.0.5/', // S4
    'http://172.16.0.1/',
    'http://192.168.1.1/',
    'http://100.64.0.1/',
    'http://0.0.0.0/',
    'http://[::1]/', // S5
    'http://[fe80::1]/',
    'http://[fd00::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[64:ff9b::a00:1]/',
    'http://[::]/',
    'http://localhost/', // S6
    'http://foo.localhost/',
    'http://printer.local/',
    'http://intranet/',
    'http://db.internal/',
    'http://router.home.arpa/',
  ];
  it.each(blocked)('%s is refused as an address', (href) => {
    expect(checkUrl(new URL(href))).toBe('address');
  });

  it.each(['http://example.com:8080/', 'https://example.com:22/'])('%s is refused for its port (S12)', (href) => {
    expect(checkUrl(new URL(href))).toBe('port');
  });

  it.each(['file:///etc/passwd', 'ftp://example.com/', 'gopher://example.com/', 'data:text/html,hi', 'javascript:alert(1)'])(
    '%s is refused for its scheme',
    (href) => {
      expect(checkUrl(new URL(href))).toBe('scheme');
    },
  );

  it.each(['https://example.com/', 'http://example.com:80/', 'https://example.com:443/', 'http://93.184.215.14/', 'http://[2606:4700::1111]/'])(
    '%s is allowed',
    (href) => {
      expect(checkUrl(new URL(href))).toBeNull();
    },
  );

  it('follow() makes no request at all for a blocked first hop', async () => {
    const web = fakeWeb({});
    const result = await follow(new URL('http://169.254.169.254/'), opts(web.fetcher));
    expect(result.stopped).toBe('blocked');
    expect(web.calls).toEqual([]);
  });

  it('follow() makes no request for a non-standard port', async () => {
    const web = fakeWeb({});
    const result = await follow(new URL('http://example.com:8080/'), opts(web.fetcher));
    expect(result.stopped).toBe('port');
    expect(web.calls).toEqual([]);
  });
});

describe('address ranges', () => {
  it.each([
    '0.1.2.3', '10.1.1.1', '100.100.0.1', '127.0.0.1', '169.254.169.254', '172.31.255.255', '192.0.0.8', '192.0.2.1',
    '192.88.99.1', '192.168.0.1', '198.18.0.1', '198.51.100.7', '203.0.113.9', '224.0.0.1', '240.0.0.1', '255.255.255.255',
    '::', '::1', '::ffff:10.0.0.1', '::ffff:8.8.8.8', '64:ff9b::8.8.8.8', '64:ff9b:1::1', 'fc00::1', 'fd12:3456::1',
    'fe80::1', 'fe80::1%eth0', 'fec0::1', 'ff02::1', '2001:db8::1', '2001::1', '2002:c000:201::1', '3fff::1', '100::1',
  ])('%s is not public', (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });

  it.each(['8.8.8.8', '1.1.1.1', '93.184.215.14', '2606:4700:4700::1111', '2a00:1450:4009:81f::200e'])('%s is public', (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it('anything that is not an IP address is not public', () => {
    expect(isPublicAddress('example.com')).toBe(false);
    expect(isPublicAddress('')).toBe(false);
  });
});

describe('S7-S9: DNS answers are checked at connect time', () => {
  it('S7: a name resolving to 10.0.0.1 is refused', async () => {
    await expect(lookupOnce(async () => [{ address: '10.0.0.1', family: 4 }])).rejects.toBeInstanceOf(BlockedError);
  });

  it('S8: one public and one private record is refused', async () => {
    const mixed: Resolve = async () => [
      { address: '93.184.215.14', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ];
    await expect(lookupOnce(mixed)).rejects.toBeInstanceOf(BlockedError);
  });

  it('S9: a name that turns private between two lookups is refused at connect time', async () => {
    let n = 0;
    const rebinding: Resolve = async () => (n++ === 0 ? [{ address: '93.184.215.14', family: 4 }] : [{ address: '127.0.0.1', family: 4 }]);
    await expect(lookupOnce(rebinding)).resolves.toEqual([{ address: '93.184.215.14', family: 4 }]);
    await expect(lookupOnce(rebinding)).rejects.toBeInstanceOf(BlockedError);
  });

  it('a public answer is handed on, in both lookup forms', async () => {
    const pub: Resolve = async () => [{ address: '93.184.215.14', family: 4 }];
    await expect(lookupOnce(pub, 'example.com', true)).resolves.toEqual([{ address: '93.184.215.14', family: 4 }]);
    await expect(lookupOnce(pub, 'example.com', false)).resolves.toBe('93.184.215.14');
  });

  it('an empty answer is an error, not a pass', async () => {
    await expect(lookupOnce(async () => [])).rejects.toThrow();
  });
});

describe('S10-S15: redirects, credentials, limits', () => {
  it('S10: a public hop redirecting to 127.0.0.1 is stopped at the second hop', async () => {
    const web = fakeWeb({ 'https://short.example/a': [302, 'http://127.0.0.1/admin'] });
    const result = await follow(new URL('https://short.example/a'), opts(web.fetcher));
    expect(result.stopped).toBe('blocked');
    expect(web.calls).toEqual(['https://short.example/a']);
    expect(result.hops.map((h) => h.url.href)).toEqual(['https://short.example/a', 'http://127.0.0.1/admin']);
  });

  it.each(['file:///etc/passwd', 'ftp://example.com/x', 'gopher://example.com/', 'data:text/html,x', 'javascript:alert(1)'])(
    'S11: a redirect to %s is stopped as scheme',
    async (target) => {
      const web = fakeWeb({ 'https://a.example/': [301, target] });
      const result = await follow(new URL('https://a.example/'), opts(web.fetcher));
      expect(result.stopped).toBe('scheme');
      expect(web.calls).toEqual(['https://a.example/']);
    },
  );

  it('S13: credentials are removed before the request', async () => {
    const web = fakeWeb({});
    await follow(new URL('http://user:pass@example.com/x'), opts(web.fetcher));
    expect(web.calls).toEqual(['http://example.com/x']);
  });

  it('S13: credentials in a redirect target are removed too', async () => {
    const web = fakeWeb({ 'https://a.example/': [302, 'https://bob:secret@b.example/'] });
    await follow(new URL('https://a.example/'), opts(web.fetcher));
    expect(web.calls).toEqual(['https://a.example/', 'https://b.example/']);
  });

  it('S14: 11 redirects in a row stop after 10 requests', async () => {
    const routes: Record<string, [number, string | null]> = {};
    for (let i = 0; i < 20; i++) routes[`https://hop${i}.example/`] = [302, `https://hop${i + 1}.example/`];
    const web = fakeWeb(routes);
    const result = await follow(new URL('https://hop0.example/'), opts(web.fetcher));
    expect(result.stopped).toBe('too-many-hops');
    expect(web.calls).toHaveLength(10);
  });

  it('S15: a hop that never answers times out quickly', async () => {
    const hanging: Fetcher = (_url, _method, signal) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    const started = Date.now();
    const result = await follow(new URL('https://slow.example/'), { fetcher: hanging, maxHops: 10, hopMs: 150, signal: never });
    expect(result.stopped).toBe('timeout');
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('S15: the overall deadline stops a chain even when each hop is quick', async () => {
    const deadline = AbortSignal.timeout(120);
    const slowChain: Fetcher = async (url) => {
      await new Promise((r) => setTimeout(r, 50));
      const n = Number(/hop(\d+)/.exec(url.hostname)?.[1] ?? 0);
      return { status: 302, location: `https://hop${n + 1}.example/` };
    };
    const result = await follow(new URL('https://hop0.example/'), { fetcher: slowChain, maxHops: 10, hopMs: 1000, signal: deadline });
    expect(result.stopped).toBe('timeout');
  });
});

describe('S18: a link hidden inside an address goes through the same guard', () => {
  it('a hidden private address is refused without a request', async () => {
    const asked: string[] = [];
    const r = await follow(new URL('https://www.google.com/url?q=http://169.254.169.254/latest/meta-data/'), {
      fetcher: async (url) => { asked.push(url.href); return { status: 200, location: null }; },
      maxHops: 10, hopMs: 500, signal: AbortSignal.timeout(2000),
    });
    expect(r.stopped).toBe('blocked');
    expect(asked).toEqual(['https://www.google.com/url?q=http://169.254.169.254/latest/meta-data/']);
  });

  it('hidden links inside hidden links still stop at the hop limit', async () => {
    let n = 0;
    const r = await follow(new URL('https://a.example/redirect?url=https%3A%2F%2Fb.example%2F'), {
      fetcher: async () => { n++; return { status: 200, location: null }; },
      maxHops: 3, hopMs: 500, signal: AbortSignal.timeout(2000),
    });
    expect(n).toBeLessThanOrEqual(3);
    expect(r.hops.length).toBeLessThanOrEqual(3);
  });
});

describe('S16-S17: the real request function', () => {
  it('S16: a real request to localhost is refused by our lookup, never ECONNREFUSED', async () => {
    const request = makeRequest(guardedLookup());
    await expect(request(new URL('http://localhost:80/'), 'HEAD', AbortSignal.timeout(3000))).rejects.toBeInstanceOf(BlockedError);
  });

  it('S16: a real request whose DNS answer is loopback is refused by our lookup before connecting', async () => {
    const request = makeRequest(guardedLookup(async () => [{ address: '127.0.0.1', family: 4 }]));
    await expect(request(new URL('http://rebind.example:80/'), 'GET', AbortSignal.timeout(3000))).rejects.toBeInstanceOf(BlockedError);
  });

  it('S17: only the headers are read; the body is never consumed', async () => {
    let bodyChunksSent = 0;
    let closedEarly = false;
    const server = createServer((_req, res) => {
      res.writeHead(302, { location: '/next' });
      res.flushHeaders();
      const timer = setInterval(() => {
        if (!res.write('x'.repeat(16_384))) return;
        bodyChunksSent++;
      }, 20);
      res.on('close', () => {
        clearInterval(timer);
        closedEarly = !res.writableEnded;
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;
    // Test-only lookup that allows loopback, so the real request code can talk to the local server.
    const loopback = ((_h: string, o: { all?: boolean }, cb: (e: Error | null, a: unknown, f?: number) => void) =>
      o.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4)) as never;
    const request = makeRequest(loopback);
    const answer = await request(new URL(`http://test.example:${port}/start`), 'GET', AbortSignal.timeout(3000));
    await new Promise((r) => setTimeout(r, 150));
    server.close();
    expect(answer).toEqual({ status: 302, location: '/next' });
    expect(closedEarly).toBe(true);
    expect(bodyChunksSent).toBeLessThan(5);
  });

  it.each([403, 404, 500])('HEAD answered with %i is retried once as GET (many sites refuse HEAD from bots)', async (code) => {
    const calls: string[] = [];
    const fetcher: Fetcher = async (_url, method) => {
      calls.push(method);
      return method === 'HEAD' ? { status: code, location: null } : { status: 301, location: 'https://b.example/' };
    };
    const result = await follow(new URL('https://a.example/'), { ...opts(fetcher), maxHops: 2 });
    expect(calls.slice(0, 2)).toEqual(['HEAD', 'GET']);
    expect(result.hops[0]?.status).toBe(301);
  });

  it('HEAD refused with 405 is retried once as GET', async () => {
    const calls: string[] = [];
    const fetcher: Fetcher = async (_url, method) => {
      calls.push(method);
      return method === 'HEAD' ? { status: 405, location: null } : { status: 200, location: null };
    };
    const result = await follow(new URL('https://a.example/'), opts(fetcher));
    expect(calls).toEqual(['HEAD', 'GET']);
    expect(result.hops.at(-1)?.status).toBe(200);
  });
});
