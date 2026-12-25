import { describe, expect, it } from 'vitest';
import { makeUrlhausLookup } from '../../server/urlhaus.js';

const API = 'https://urlhaus-api.abuse.ch/v1/host/';
const signal = new AbortController().signal;

type Entry = { url: string; url_status: string };

function fakeFetch(answers: Record<string, Entry[] | Response>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const host = new URLSearchParams(String(init?.body)).get('host') ?? '';
    const answer = answers[host];
    if (answer instanceof Response) return answer;
    const body = answer ? { query_status: 'ok', urls: answer } : { query_status: 'no_results' };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe('known malware links from URLhaus', () => {
  it('sends only the host name, never the link, with the Auth-Key header', async () => {
    const f = fakeFetch({});
    await makeUrlhausLookup('k3y', f.fetchImpl)([new URL('https://parcel.example/pay?ref=SECRET-123')], signal);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]?.url).toBe(API);
    expect(f.calls[0]?.init?.method).toBe('POST');
    expect(String(f.calls[0]?.init?.body)).toBe('host=parcel.example');
    expect(new Headers(f.calls[0]?.init?.headers).get('auth-key')).toBe('k3y');
    expect(JSON.stringify(f.calls)).not.toContain('SECRET');
  });

  it('finds a link that URLhaus lists as online, matched exactly', async () => {
    const f = fakeFetch({ 'drop.example': [{ url: 'http://DROP.example/app.apk', url_status: 'online' }] });
    const hit = new URL('http://drop.example/app.apk');
    const miss = new URL('http://drop.example/other.apk');
    expect(await makeUrlhausLookup('k', f.fetchImpl)([hit, miss], signal)).toEqual({ links: new Set([hit.href]), reports: new Map([['drop.example', 1]]) });
  });

  // Seen on the real list on 2026-12-01: https://example.com/ is listed, offline, tagged "test".
  it('ignores entries that are no longer online', async () => {
    const f = fakeFetch({ 'example.com': [{ url: 'https://example.com/', url_status: 'offline' }] });
    expect(await makeUrlhausLookup('k', f.fetchImpl)([new URL('https://example.com/')], signal)).toMatchObject({ links: new Set() });
  });

  it('asks once per host, however many stops share it', async () => {
    const f = fakeFetch({});
    await makeUrlhausLookup('k', f.fetchImpl)([new URL('https://a.example/1'), new URL('https://a.example/2'), new URL('https://b.example/')], signal);
    expect(f.calls.map((c) => String(c.init?.body)).sort()).toEqual(['host=a.example', 'host=b.example']);
  });

  it('without a key it sends nothing, and says it did not check', async () => {
    const f = fakeFetch({});
    expect(await makeUrlhausLookup(undefined, f.fetchImpl)([new URL('https://a.example/')], signal)).toBeNull();
    expect(f.calls).toHaveLength(0);
  });

  it('gives up on a slow answer instead of holding up the check', async () => {
    const hangs = ((_: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)))) as typeof fetch;
    const t = Date.now();
    expect(await makeUrlhausLookup('k', hangs, 50)([new URL('https://a.example/')], signal)).toBeNull();
    expect(Date.now() - t).toBeLessThan(1000);
  });

  it('any failure means not checked, never a guess', async () => {
    const u = new URL('https://a.example/');
    const cases: (typeof fetch)[] = [
      fakeFetch({ 'a.example': new Response('denied', { status: 401 }) }).fetchImpl,
      fakeFetch({ 'a.example': new Response('not json', { status: 200 }) }).fetchImpl,
      fakeFetch({ 'a.example': new Response(JSON.stringify({ urls: [{ url: 'https://a.example/', url_status: 'online', pad: 'x'.repeat(600_000) }] })) }).fetchImpl,
      (async () => {
        throw new TypeError('network down');
      }) as typeof fetch,
    ];
    for (const fetchImpl of cases) expect(await makeUrlhausLookup('k', fetchImpl)([u], signal)).toBeNull();
  });

  it('a listing found on one host still counts when another host could not be asked', async () => {
    const f = fakeFetch({ 'drop.example': [{ url: 'http://drop.example/app.apk', url_status: 'online' }], 'down.example': new Response('busy', { status: 503 }) });
    const hit = new URL('http://drop.example/app.apk');
    expect(await makeUrlhausLookup('k', f.fetchImpl)([new URL('https://down.example/'), hit], signal)).toMatchObject({ links: new Set([hit.href]) });
  });

  // The real answer for example.com on 2026-12-01: url_count "6" (a string), with only 2 entries sent.
  it('gives the number of malware links ever recorded on each host', async () => {
    const f = fakeFetch({ 'example.com': Response.json({ query_status: 'ok', url_count: '6', urls: [{ url: 'https://example.com/', url_status: 'offline' }] }) });
    const answer = await makeUrlhausLookup('k', f.fetchImpl)([new URL('https://example.com/'), new URL('https://www.bbc.co.uk/')], signal);
    expect(answer).toEqual({ links: new Set(), reports: new Map([['example.com', 6], ['www.bbc.co.uk', 0]]) });
  });
});
