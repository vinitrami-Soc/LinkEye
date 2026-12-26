<p align="center">
  <a href="https://linkeye.vinitrami.co.in">
    <img src="docs/readme/hero.png" width="100%" alt="LinkEye. See where a link goes before you tap it. An electric blue page with the headline in giant white letters; below it a magnifier over a scam address shows that the real website is secure-login.example, and beside it a box to paste a link or a whole message, with Check link and Scan QR code buttons.">
  </a>
</p>

<p align="center">
  <b>Paste a link, a scam text or a QR code. LinkEye follows every hop without opening the page,<br>
  shows the website that really runs it, and tells you in plain English if it looks like a scam.</b><br>
  Free, private and open source. Made for the scam texts people in the UK get every day.
</p>

<p align="center">
  <a href="https://github.com/VinitRami/LinkEye/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/VinitRami/LinkEye/actions/workflows/ci.yml/badge.svg"></a>
  <a href="CHANGELOG.md"><img alt="Version" src="https://img.shields.io/github/v/tag/VinitRami/LinkEye?label=version"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/license-MIT-green"></a>
  <img alt="TypeScript, strict" src="https://img.shields.io/badge/TypeScript-strict-blue">
  <img alt="Node.js 24" src="https://img.shields.io/badge/node-24.x-green">
  <a href="docs/THREAT-MODEL.md"><img alt="SSRF suite, 18 cases" src="https://img.shields.io/badge/SSRF-18--case%20suite-red"></a>
  <img alt="WCAG 2.2 AA" src="https://img.shields.io/badge/WCAG-2.2%20AA-blueviolet">
  <img alt="Stores nothing" src="https://img.shields.io/badge/stores-nothing-success">
</p>

<p align="center">
  <a href="https://linkeye.vinitrami.co.in"><b>Check a link</b></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#what-the-verdicts-mean">Verdicts</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="docs/THREAT-MODEL.md">Threat model</a> ·
  <a href="SECURITY.md">Report a vulnerability</a>
</p>

<br>

<h2 align="center">A scam text, read for you.</h2>

<p align="center">
  "Your parcel is waiting. Pay the £1.45 redelivery fee." The link goes through a shortener and a tracking hop<br>
  and lands on an address like <code>royalmail.com.secure-login.example</code>, which belongs to <code>secure-login.example</code>, not Royal Mail.<br>
  <b>LinkEye walks that route for you and points at the part of the address that matters.</b>
</p>

<p align="center">
  <img src="docs/readme/result.png" width="100%" alt="A result. The route tunnel shows the last stop: the label royalmail.com tipped over as an outline, and the real website, secure-login.example, on a yellow highlighter, with a red Likely scam stamp. Below, the verdict Likely scam in giant red letters, the summary This link pretends to be Royal Mail, a black What to do now panel with four numbered steps, and three counters: 3 stops before the page, 2 days since the website was registered, 1 red flag. The hosts in this picture are made-up .example addresses.">
</p>

<br>

## How it works

1. **Follow.** The server asks the link where it leads, one stop at a time, up to 10 stops. It sends a `HEAD`
   (or a `GET` whose body is never read) and stops at the headers. The page never opens on your phone, no
   script runs, no cookie is sent.
2. **Inspect.** Every stop is checked against facts: what the server answered, who really owns the address
   (the Public Suffix List), when the domain was registered (the registry's RDAP record), whether a brand's
   name or real address is being borrowed, look-alike letters, links hidden inside other links, shorteners,
   hosting where anyone can publish, and three live lists of dangerous websites (Cloudflare 1.1.1.2, Quad9 and
   URLhaus).
3. **Explain.** You get a verdict, what to do now, the reasons in plain words with the biggest first, every stop on the
   way, and the real website highlighted. "Copy link" is always there; "Open anyway" only for a link with
   no red flags.

## What the verdicts mean

| Verdict | When | What to do |
|---|---|---|
| **Likely scam** | Proof of a trick (a brand's real address written in front of another website, letters swapped for look-alikes, an `@` trick, a bare IP address, a link into a private network), or two strong signs together, such as a bank's name on a website registered last week, or a website both Cloudflare and Quad9 block | Don't tap it. Delete the message, or forward a scam text to 7726 |
| **Be careful** | One strong sign or a smaller one: a website one live list blocks, a brand's name inside someone else's address, a misspelling of a brand's address, a brand-new website, hosting where anyone can publish, an ending scams favour, a shortener, an unencrypted page, a site that didn't answer | Don't enter details. Open the company's own app or type its address yourself |
| **Looks safe** | No red flags found. That is not a promise: new scam sites appear every day | Still never share a password or card details just because a message asked |

The full rule table is in [`docs/SPEC.md`](docs/SPEC.md). [`tests/unit/corpus.test.ts`](tests/unit/corpus.test.ts)
holds real UK websites that must look safe and scam patterns that must come out as likely scams.

A message with no link works too: LinkEye reads the words for tricks such as "Hi mum, this is my new number" and
says what to do.

**Measured, not guessed:** on 8,289 real phishing sites the rules had never seen, the address alone earned a warning
88% of the time. On 6,508 popular `.uk` websites it was wrongly doubted 0.23% of the time. Method and limits:
[`docs/ACCURACY.md`](docs/ACCURACY.md).

## Privacy

- **We don't keep what you paste.** It is used for the check and dropped. Nothing is stored, logged or sent to
  analytics, and there are no cookies.
- **The page never opens on your phone.** Only LinkEye's server talks to the websites on the route.
- **The registry only hears the domain name**, never the full link, when LinkEye looks up a website's age.
- **QR codes are read on your phone.** The picture never leaves it; only the link inside is checked.

The full notice: [`privacy/index.html`](privacy/index.html).

## Built to be safe

A server that fetches any address someone types is a classic route into private networks (SSRF). LinkEye
follows the [OWASP SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html):

- Only `http` and `https`, only ports 80 and 443, every redirect parsed and checked again from scratch.
- Every DNS answer is checked at connect time, so a name cannot switch to a private address between the
  check and the connection (DNS rebinding).
- Private, loopback, link-local, metadata and special ranges refused for IPv4 and IPv6, odd spellings like
  `http://2130706433/` included.
- Headers only, 10 hops, 4 s per hop, 8 s per check, 3 links per request, a rate limit, no CORS.
- The page: a strict Content-Security-Policy, no `innerHTML`, every address shown as text.

All of it is in [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md), with an 18-case SSRF test suite that must pass
before any deploy.

## What it can't see

Redirects made by a page's own scripts, scam sites that show a clean page to bots, and a new scam on an
ordinary-looking name that no list knows yet. So LinkEye never says a link is safe: it says it found no red flags.

<p align="center">
  <img src="docs/readme/phone.png" width="320" alt="LinkEye on a phone: the same blue page, with the headline over four lines, the magnifier, and the Menu button in the header.">
</p>

## Run it locally

You need Node.js 24.

```bash
npm ci
npm run dev        # the site and POST /api/inspect, on http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript, strict, no emit |
| `npm run lint` | Biome |
| `npm test` | Unit tests, the accuracy corpus and the SSRF suite (no network) |
| `npm run test:ssrf` | The SSRF suite alone |
| `npm run contrast` | WCAG contrast and sRGB gamut for every colour token |
| `npm run build` | Production build to `dist/` |
| `npm run test:e2e` | Builds, serves with the production CSP and runs Playwright |
| `npm run og` | Builds and renders `public/og.png` and the pictures in this README |

## Project layout

```
.
├── index.html, about/, privacy/   the site (Vite, plain TypeScript, no framework)
├── src/                           page code; styles/tokens.css holds every colour and font
├── api/inspect.ts                 the one Vercel Function: POST /api/inspect
├── server/                        the engine: SSRF guard, follower, domain checks, RDAP, verdict
├── tests/unit/                    unit tests, accuracy corpus, SSRF suite (Vitest)
├── tests/e2e/                     browser tests (Playwright)
├── docs/                          spec, threat model, decisions, design record, research
└── vercel.json                    production security headers
```

## Deploy

LinkEye runs on Vercel's free Hobby plan: a static site plus one Node.js function. Import the repository in
Vercel (framework preset Vite, output `dist`, Node.js 24) and it deploys on every push to `main`. No
environment variables are needed.

## Licence and contact

MIT, see [`LICENSE`](LICENSE). Made by Vinit Rami. Questions: [ramivinit@gmail.com](mailto:ramivinit@gmail.com).
To report a security issue, see [`SECURITY.md`](SECURITY.md).
