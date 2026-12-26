// Finds links in pasted text: full http(s) URLs with any ending, and bare domains only when their ending
// is a real one (so "invoice.pdf" and "e.g." are not links).
import { parse } from 'tldts';

// Letters an address can be faked with, so аmazon.com is read whole and not as mazon.com. Scripts written without
// spaces between words (Chinese, Thai…) stay out: the word in front of a link is not part of it.
const L = '0-9\\p{Script=Latin}\\p{Script=Greek}\\p{Script=Cyrillic}\\p{Script=Armenian}';
const NAME = `(?:[${L}](?:[${L}-]*[${L}])?\\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)`;
const CANDIDATE = new RegExp(`https?:\\/\\/[^\\s<>"'\`]+|(?<![@${L}_.-])(?:[\\w.+-]+@(?=[^\\s@/]+\\/))?${NAME}(?![@${L}_-])(?::\\d{1,5})?(?:\\/[^\\s<>"'\`]*)?`, 'giu');
const TRAILING = /[.,;:!?'"’”]+$/;

function trimLink(raw: string): string {
  let link = raw.replace(TRAILING, '');
  // Drop closing brackets that have no opening partner inside the link: "(https://a.example/x)".
  while (/[)\]}]$/.test(link)) {
    const close = link.at(-1)!;
    const open = { ')': '(', ']': '[', '}': '{' }[close]!;
    if (link.split(open).length >= link.split(close).length) break;
    link = link.slice(0, -1).replace(TRAILING, '');
  }
  return link;
}

export function extractLinks(text: string): string[] {
  // Invisible characters go, letters in fancy fonts and full-width dots become plain ones, and evri[.]top is evri.top.
  const plain = text.replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '').normalize('NFKC').replace(/。|\[\.\]/g, '.');
  const found: string[] = [];
  for (const match of plain.matchAll(CANDIDATE)) {
    let link = trimLink(match[0]);
    if (!/^https?:\/\//i.test(link)) {
      const real = (l: string) => parse(l.replace(/\/.*/, '').replace(/.*@/, '')).isIcann;
      // A full stop with no space after it: "evri-fee.top.Reply Y".
      if (!real(link)) link = link.replace(/\.[A-Z][a-z]*$/, '');
      if (!real(link)) continue;
    }
    if (!found.includes(link)) found.push(link);
  }
  return found;
}

/** Parses a found link, adding https:// when it had no scheme. Null when it is not a usable URL. */
export function toUrl(raw: string): URL | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.hostname ? url : null;
  } catch {
    return null;
  }
}
