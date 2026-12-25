import { describe, expect, it } from 'vitest';
import { makeAgeLookup } from '../../server/rdap.js';

const bootstrap = { services: [[['com', 'net'], ['https://rdap.example-registry.test/v1/']], [['uk'], ['https://rdap.nominet.test/']]] };
const now = () => new Date('2026-11-30T12:00:00Z');

function fakeFetch(answers: Record<string, unknown>) {
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (!(url in answers)) return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(answers[url]), { status: 200, headers: { 'content-type': 'application/rdap+json' } });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const signal = new AbortController().signal;

describe('domain age from RDAP', () => {
  it('gives the registration date and the days since it', async () => {
    const f = fakeFetch({
      'https://data.iana.org/rdap/dns.json': bootstrap,
      'https://rdap.example-registry.test/v1/domain/secure-login.com': {
        events: [{ eventAction: 'last changed', eventDate: '2026-11-29T00:00:00Z' }, { eventAction: 'registration', eventDate: '2026-11-28T09:00:00Z' }],
        entities: [{ roles: ['abuse'] }, { roles: ['registrar'], vcardArray: ['vcard', [['version', {}, 'text', '4.0'], ['fn', {}, 'text', 'Example Registrar Ltd']]] }],
      },
    });
    expect(await makeAgeLookup(f.fetchImpl, now)('secure-login.com', signal)).toEqual({ days: 2, date: '2026-11-28', registrar: 'Example Registrar Ltd' });
  });

  it('a missing or badly formed registrar card never costs us the date', async () => {
    for (const entities of [undefined, null, [{ roles: ['registrar'] }], [{ roles: ['registrar'], vcardArray: ['vcard', 'broken'] }], [{ roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', '']]] }]]) {
      const f = fakeFetch({
        'https://data.iana.org/rdap/dns.json': bootstrap,
        'https://rdap.example-registry.test/v1/domain/a.com': { events: [{ eventAction: 'registration', eventDate: '2026-11-28T09:00:00Z' }], entities },
      });
      expect(await makeAgeLookup(f.fetchImpl, now)('a.com', signal)).toEqual({ days: 2, date: '2026-11-28' });
    }
  });

  // Found in the pre-launch audit: three links checked at once on a fresh instance each downloaded the list.
  it('fetches the bootstrap file once even when several lookups start together', async () => {
    const f = fakeFetch({
      'https://data.iana.org/rdap/dns.json': bootstrap,
      'https://rdap.example-registry.test/v1/domain/a.com': { events: [{ eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' }] },
    });
    const age = makeAgeLookup(f.fetchImpl, now);
    await Promise.all([age('a.com', signal), age('a.com', signal), age('a.com', signal)]);
    expect(f.calls.filter((c) => c.endsWith('dns.json'))).toHaveLength(1);
  });

  it('a failed bootstrap download is not kept: the next lookup tries again', async () => {
    let down = true;
    const f = fakeFetch({
      'https://data.iana.org/rdap/dns.json': bootstrap,
      'https://rdap.example-registry.test/v1/domain/a.com': { events: [{ eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' }] },
    });
    const flaky = (async (input: string | URL | Request, init?: RequestInit) => {
      if (down) {
        down = false;
        throw new Error('network down');
      }
      return f.fetchImpl(input, init);
    }) as typeof fetch;
    const age = makeAgeLookup(flaky, now);
    expect(await age('a.com', signal)).toBeNull();
    expect(await age('a.com', signal)).toEqual({ days: 2525, date: '2020-01-01' });
  });

  it('fetches the bootstrap file once and reuses it', async () => {
    const f = fakeFetch({
      'https://data.iana.org/rdap/dns.json': bootstrap,
      'https://rdap.example-registry.test/v1/domain/a.com': { events: [{ eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' }] },
      'https://rdap.example-registry.test/v1/domain/b.net': { events: [{ eventAction: 'registration', eventDate: '2026-11-01T00:00:00Z' }] },
    });
    const age = makeAgeLookup(f.fetchImpl, now);
    expect(await age('a.com', signal)).toEqual({ days: 2525, date: '2020-01-01' });
    expect(await age('b.net', signal)).toEqual({ days: 29, date: '2026-11-01' });
    expect(f.calls.filter((c) => c.endsWith('dns.json'))).toHaveLength(1);
  });

  it('returns null when the ending has no RDAP server, the server fails, or there is no registration date', async () => {
    const f = fakeFetch({
      'https://data.iana.org/rdap/dns.json': bootstrap,
      'https://rdap.example-registry.test/v1/domain/nodate.com': { events: [] },
    });
    const age = makeAgeLookup(f.fetchImpl, now);
    expect(await age('site.example', signal)).toBeNull();
    expect(await age('missing.com', signal)).toBeNull();
    expect(await age('nodate.com', signal)).toBeNull();
  });

  it('never throws, even when the network does', async () => {
    const broken = (async () => {
      throw new Error('network down');
    }) as typeof fetch;
    expect(await makeAgeLookup(broken, now)('a.com', signal)).toBeNull();
  });
});
