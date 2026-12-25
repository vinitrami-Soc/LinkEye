// One request to one hop. Reads the status line, the Location header and who issued the certificate, then closes the
// socket: the body is never read (THREAT-MODEL T2). No cookies, no Referer, an honest user agent.
import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import { TLSSocket } from 'node:tls';

export const USER_AGENT = 'LinkEyeBot/1.0 (+https://linkeye.vinitrami.co.in/about/)';

/** Who issued a website's certificate, and the last day it is valid (YYYY-MM-DD, UTC). */
export interface Certificate {
  issuer: string;
  until: string;
}

export interface HopAnswer {
  status: number;
  location: string | null;
  cert?: Certificate | undefined;
}

export function certificate(peer: { issuer?: { O?: unknown }; valid_to?: string }): Certificate | undefined {
  const issuer = peer.issuer?.O;
  const until = Date.parse(peer.valid_to ?? '');
  return typeof issuer === 'string' && issuer && !Number.isNaN(until) ? { issuer, until: new Date(until).toISOString().slice(0, 10) } : undefined;
}

export type Fetcher = (url: URL, method: 'HEAD' | 'GET', signal: AbortSignal) => Promise<HopAnswer>;

export function makeRequest(lookup: LookupFunction): Fetcher {
  return (url, method, signal) =>
    new Promise<HopAnswer>((resolve, reject) => {
      const client = url.protocol === 'https:' ? https : http;
      const req = client.request(
        url,
        {
          method,
          lookup,
          signal,
          agent: false,
          maxHeaderSize: 16_384,
          headers: { 'user-agent': USER_AGENT, accept: '*/*', 'accept-encoding': 'identity' },
        },
        (res) => {
          const location = res.headers.location;
          // Node has already checked it (name, dates, issuer): a bad one never gets this far.
          const cert = res.socket instanceof TLSSocket ? certificate(res.socket.getPeerCertificate()) : undefined;
          resolve({ status: res.statusCode ?? 0, location: typeof location === 'string' ? location : null, cert });
          res.destroy();
        },
      );
      req.on('error', reject);
      req.end();
    });
}
