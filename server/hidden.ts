// A link hidden inside another link. Scammers wrap their address in a well-known website's redirect page
// (google.com/url?q=…, l.facebook.com/l.php?u=…, Outlook Safe Links). Many of those pages answer 200 with a
// notice instead of a redirect, so following redirects alone ends on the well-known website. Only the address
// is read here, never the page.
import { registrable } from './domain.js';

// Names redirect pages give the next address. Sign-in returns (redirect_uri, continue) are left out on purpose:
// the visitor lands on the sign-in page, not on that address.
const NAMES = new Set(['u', 'url', 'to', 'dest', 'destination', 'target', 'link', 'href', 'goto', 'redirect', 'redir', 'redirect_url', 'adurl']);
// "q" is also what every search box uses, so it counts only on a path that says it redirects.
const REDIRECT_PATH = /(^|[/_.-])(url|redir|redirect|link|out|away|goto|click)([/_.-]|$)/i;
const SHARE_PATH = /(^|\/)(intent|share|sharer|submit)([/_.-]|$)/i;

function decoded(value: string): string {
  try {
    // Encoded twice, or in base64 as Bing does ("a1" + base64 of the address; "aHR0c" is "http").
    if (/^https?%3a/i.test(value)) return decodeURIComponent(value);
    const b64 = /^(?:a1)?(aHR0c[\w+/=-]+)$/.exec(value)?.[1];
    return b64 ? Buffer.from(b64, 'base64url').toString('utf8') : value;
  } catch {
    return value;
  }
}

/** The address a page's own address carries inside it, when that address belongs to someone else. */
export function hiddenLink(url: URL): URL | null {
  const site = registrable(url.hostname);
  const candidates: string[] = [];
  // Google AMP: google.com/amp/s/host/path is https, google.com/amp/host/path is http.
  const amp = site?.startsWith('google.') ? /^\/amp\/(s\/)?(.+)$/.exec(url.pathname) : null;
  if (amp) candidates.push(`${amp[1] ? 'https' : 'http'}://${amp[2]}${url.search}`);
  if (!SHARE_PATH.test(url.pathname)) {
    for (const [name, value] of url.searchParams) {
      const n = name.toLowerCase();
      if (NAMES.has(n) || (n === 'q' && REDIRECT_PATH.test(url.pathname))) candidates.push(decoded(value.trim()));
    }
  }
  for (const c of candidates) {
    if (!/^https?:\/\//i.test(c) || !URL.canParse(c)) continue;
    const inner = new URL(c);
    if (registrable(inner.hostname) !== site) return inner;
  }
  return null;
}
