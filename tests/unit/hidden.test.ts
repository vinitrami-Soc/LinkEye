import { describe, expect, it } from 'vitest';
import { hiddenLink } from '../../server/hidden.js';

const SCAM = 'https://royalmail.com.secure-login.example/pay';
const wrap = (href: string) => hiddenLink(new URL(href))?.href ?? null;

// Found on the live site on 2026-12-25: the same scam link got "Likely scam" pasted bare and "Looks safe" when
// wrapped in each of these, because the check ended on google.com, facebook.com, youtube.com and so on.
describe('a link hidden inside another link is found', () => {
  const e = encodeURIComponent(SCAM);
  it.each([
    ['Google redirect notice', `https://www.google.com/url?q=${SCAM}&sa=D`, SCAM],
    ['Google AMP, https', 'https://www.google.com/amp/s/royalmail.com.secure-login.example/pay', SCAM],
    ['Google AMP without the s, http', 'https://www.google.co.uk/amp/royalmail.com.secure-login.example/pay', 'http://royalmail.com.secure-login.example/pay'],
    ['Google Meet redirect', `https://meet.google.com/linkredirect?authuser=0&dest=${e}`, SCAM],
    ['Facebook', `https://l.facebook.com/l.php?u=${e}&h=AT1`, SCAM],
    ['YouTube', `https://www.youtube.com/redirect?event=video&q=${e}`, SCAM],
    ['Outlook Safe Links', `https://eur01.safelinks.protection.outlook.com/?url=${e}&data=05`, SCAM],
    ['LinkedIn', `https://www.linkedin.com/redir/redirect?url=${e}`, SCAM],
    ['any open redirect', `https://shop.example/redirect.php?url=${e}`, SCAM],
    ['Bing, in base64', `https://www.bing.com/ck/a?!&&p=1&u=a1${Buffer.from(SCAM).toString('base64url')}&ntb=1`, SCAM],
    ['encoded twice', `https://shop.example/out?u=${encodeURIComponent(e)}`, SCAM],
  ])('%s', (_name, href, inner) => {
    expect(wrap(href)).toBe(inner);
  });
});

describe('ordinary addresses that mention another address are left alone', () => {
  it.each([
    ['a Google search for an address', `https://www.google.com/search?q=${encodeURIComponent(SCAM)}`],
    ['a sign-in page returning to the same site', 'https://accounts.google.com/signin?continue=https%3A%2F%2Fmail.google.com%2F'],
    ['an OAuth sign-in', 'https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=https%3A%2F%2Fapp.example%2Fcallback'],
    ['a share button', 'https://twitter.com/intent/tweet?url=https%3A%2F%2Fwww.bbc.co.uk%2Fnews'],
    ['a site pointing at itself', 'https://www.bbc.co.uk/redirect?url=https%3A%2F%2Fwww.bbc.co.uk%2Fnews'],
    ['a plain page', 'https://www.gov.uk/pay-dartford-crossing-charge'],
    ['a value that only starts like a link', 'https://shop.example/r?url=https'],
  ])('%s', (_name, href) => {
    expect(wrap(href)).toBeNull();
  });
});
