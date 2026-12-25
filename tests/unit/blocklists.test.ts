import { describe, expect, it } from 'vitest';
import { makeBlockLookup } from '../../server/blocklists.js';

const signal = new AbortController().signal;
// Real answer shapes, recorded on 2026-12-25.
const CF_BLOCKED = { Status: 0, Answer: [{ name: 'bad.example', type: 1, TTL: 60, data: '0.0.0.0' }], Comment: ['EDE(16): Censored'] };
const CF_FINE = { Status: 0, Answer: [{ name: 'ok.example', type: 1, TTL: 5, data: '151.101.64.144' }] };
const CF_MISSING = { Status: 3, Authority: [{ name: '', type: 6, TTL: 86400, data: 'a.root-servers.net.' }] };
// Quad9's own refusal comes without the "recursion available" bit (0x80) that every looked-up answer carries.
const dns = (code: number, authority: number, lookedUp = !(code === 3 && authority === 0)) => Buffer.from([0, 0, 0x81, code | (lookedUp ? 0x80 : 0), 0, 1, 0, code ? 0 : 1, 0, authority, 0, 0]);

function fake(cf: unknown, q9: Buffer | Error) {
  const sent: string[] = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    sent.push(String(input));
    if (cf instanceof Error) throw cf;
    return cf instanceof Response ? cf : new Response(JSON.stringify(cf), { status: 200 });
  }) as typeof fetch;
  const ask = async (path: string) => {
    sent.push(path);
    if (q9 instanceof Error) throw q9;
    return q9;
  };
  return { sent, lookup: makeBlockLookup(fetchImpl, ask) };
}
const one = async (cf: unknown, q9: Buffer | Error, host = 'site.example') => (await fake(cf, q9).lookup([host], signal)).get(host);

describe('live lists of dangerous websites', () => {
  it('sends each service the website’s name and nothing else', async () => {
    const f = fake(CF_FINE, dns(0, 0));
    await f.lookup(['parcel.example', 'parcel.example'], signal);
    expect(f.sent).toHaveLength(2);
    expect(f.sent[0]).toBe('https://security.cloudflare-dns.com/dns-query?name=parcel.example&type=A');
    const question = Buffer.from(new URL(f.sent[1] ?? '', 'https://x.example').searchParams.get('dns') ?? '', 'base64url');
    expect(question.toString('latin1')).toContain('\x06parcel\x07example\x00');
  });

  it('tells blocked, fine and missing names apart', async () => {
    expect(await one(CF_BLOCKED, dns(3, 0))).toEqual({ by: ['Cloudflare', 'Quad9'], asked: ['Cloudflare', 'Quad9'] });
    expect(await one(CF_FINE, dns(0, 0))).toEqual({ by: [], asked: ['Cloudflare', 'Quad9'] });
    expect(await one(CF_MISSING, dns(3, 1))).toEqual({ by: [], asked: ['Cloudflare', 'Quad9'] });
  });

  it('a broken website that merely answers oddly is not called blocked', async () => {
    expect(await one(CF_MISSING, dns(3, 0, true))).toEqual({ by: [], asked: ['Cloudflare', 'Quad9'] });
  });

  it('a name written with its final dot is asked about without it', async () => {
    const f = fake(CF_FINE, dns(0, 0));
    await f.lookup(['parcel.example.'], signal);
    expect(Buffer.from(new URL(f.sent[1] ?? '', 'https://x.example').searchParams.get('dns') ?? '', 'base64url').subarray(12).toString('latin1')).toBe('\x06parcel\x07example\x00\x00\x01\x00\x01');
  });

  it('a service that fails was not asked, and the other still counts', async () => {
    expect(await one(new Error('down'), dns(3, 0))).toEqual({ by: ['Quad9'], asked: ['Quad9'] });
    expect(await one(new Response('busy', { status: 503 }), new Error('down'))).toEqual({ by: [], asked: [] });
    expect(await one({ Status: 2 }, dns(2, 0))).toEqual({ by: [], asked: [] });
    expect(await one('not an object', Buffer.from([1, 2]))).toEqual({ by: [], asked: [] });
  });

  it('never asks about a bare number', async () => {
    const f = fake(CF_FINE, dns(0, 0));
    expect((await f.lookup(['93.184.215.14', '[2606:4700::1111]'], signal)).size).toBe(0);
    expect(f.sent).toEqual([]);
  });

  it('gives up on a slow service instead of holding up the check', async () => {
    const hangs = ((_: unknown, init?: RequestInit) => new Promise((_r, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('late'))))) as typeof fetch;
    const t = Date.now();
    const lookup = makeBlockLookup(hangs, (_p, s) => new Promise((_r, reject) => s.addEventListener('abort', () => reject(new Error('late')))), 50);
    expect((await lookup(['slow.example'], signal)).get('slow.example')).toEqual({ by: [], asked: [] });
    expect(Date.now() - t).toBeLessThan(1000);
  });
});
