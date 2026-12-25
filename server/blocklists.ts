// Live lists of dangerous websites. Cloudflare 1.1.1.2 and Quad9 are public DNS services that refuse to look up
// names they know are used for phishing or malware, so asking them for a name says whether it is on their list
// right now. They get a website's name only, never the link (THREAT-MODEL T4). No account, no key. How much they
// catch, and how often they are wrong, was measured on real sites (docs/ACCURACY.md).
import http2 from 'node:http2';
import { parse } from 'tldts';

/** The services that block a name, and those that answered at all. */
export interface Blocks {
  by: string[];
  asked: string[];
}

/** Sends one request path to Quad9, which speaks only HTTP/2 and the DNS wire format. */
export type Ask = (path: string, signal: AbortSignal) => Promise<Buffer>;

const askQuad9: Ask = (path, signal) =>
  new Promise((resolve, reject) => {
    const session = http2.connect('https://dns.quad9.net');
    const fail = (err: Error) => {
      session.destroy();
      reject(err);
    };
    session.on('error', fail);
    const req = session.request({ ':path': path, accept: 'application/dns-message' }, { signal });
    const chunks: Buffer[] = [];
    let status = 0;
    req.on('response', (headers) => {
      status = Number(headers[':status']);
    });
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('error', fail);
    req.on('close', () => {
      session.close();
      if (status === 200) resolve(Buffer.concat(chunks));
      else reject(new Error(`quad9 ${status}`));
    });
  });

/** A DNS question for a name's IPv4 address (RFC 1035), as RFC 8484 puts it in a URL. */
function question(host: string): string {
  const name = host.replace(/\.$/, '').split('.').flatMap((label) => [Buffer.from([label.length]), Buffer.from(label, 'latin1')]);
  return Buffer.concat([Buffer.from([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]), ...name, Buffer.from([0, 0, 1, 0, 1])]).toString('base64url');
}

export function makeBlockLookup(fetchImpl: typeof fetch = fetch, ask: Ask = askQuad9, timeoutMs = 2500) {
  // True: on the list. False: not on it. An error means the service couldn't be asked.
  const services: [string, (host: string, signal: AbortSignal) => Promise<boolean>][] = [
    ['Cloudflare', async (host, signal) => {
      const res = await fetchImpl(`https://security.cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, { headers: { accept: 'application/dns-json' }, signal, redirect: 'error' });
      if (!res.ok) throw new Error(`cloudflare ${res.status}`);
      const { Status, Comment } = (await res.json()) as { Status?: number; Comment?: string | string[] };
      if (Status !== 0 && Status !== 3) throw new Error(`cloudflare status ${Status}`);
      // RFC 8914 code 16, "Censored": the name was refused on purpose, not missing.
      return [Comment ?? []].flat().some((c) => c.startsWith('EDE(16)'));
    }],
    ['Quad9', async (host, signal) => {
      const answer = await ask(`/dns-query?dns=${question(host)}`, signal);
      const flags = answer.readUInt8(3);
      const code = flags & 15;
      if (code !== 0 && code !== 3) throw new Error(`quad9 code ${code}`);
      // A name that really doesn't exist was looked up (0x80) and comes with the authority that says so. A blocked
      // one has neither. Both are asked for, so a broken honest website is never called dangerous.
      return code === 3 && answer.readUInt16BE(8) === 0 && (flags & 0x80) === 0;
    }],
  ];

  return async function blocks(hosts: string[], signal: AbortSignal): Promise<Map<string, Blocks>> {
    const names = [...new Set(hosts)].filter((h) => !parse(h).isIp);
    const limit = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
    return new Map(
      await Promise.all(
        names.map(async (host) => {
          const answers = await Promise.all(services.map(async ([name, on]) => ({ name, blocked: await on(host, limit).catch(() => null) })));
          return [host, { by: answers.filter((a) => a.blocked).map((a) => a.name), asked: answers.filter((a) => a.blocked !== null).map((a) => a.name) }] as const;
        }),
      ),
    );
  };
}
