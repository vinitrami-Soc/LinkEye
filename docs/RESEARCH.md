# Research

Phase 0, steps 2 and 3. Checked 2026-11-30. Where a source could not confirm a fact today, it says so.

## Platform

| Question | Answer today | Consequence for LinkEye |
|---|---|---|
| Vercel Function limits on Hobby | Fluid compute: 300 s default and maximum duration, 2 GB memory ([limits](https://vercel.com/docs/functions/limitations), [changelog](https://vercel.com/changelog/higher-defaults-and-limits-for-vercel-functions-running-fluid-compute)). A third-party page still says 10 s; the official docs win | Our own budget is far tighter (8 s per check), so the plan fits Hobby. Hobby is for personal, non-commercial projects, which LinkEye is |
| Node.js on Vercel | 26.x is the default for new projects, 24.x and 22.x also available; 20.x deprecated from 2026-10-01 ([versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [26 LTS](https://vercel.com/changelog/node-js-26-lts-is-now-generally-available-on-vercel)) | Pin `engines.node` to `24.x` (LTS until 2028) so a deploy never jumps major version by itself. CI runs on 24 |
| Function shape | Files in `/api` on the Node.js runtime can export Web-standard handlers: `export async function POST(request: Request): Promise<Response>` ([Node.js runtime](https://vercel.com/docs/functions/runtimes/node-js), [functions API](https://vercel.com/docs/functions/functions-api-reference)) | One file, `api/inspect.ts`. The engine lives in `server/` and is unit-tested by calling the handler with a `Request`. Not confirmed from a Vite-specific page: that a Vite static build and `/api` deploy together. Check on the first preview deploy |

## Safety building blocks

| Topic | Finding | Decision |
|---|---|---|
| SSRF | OWASP SSRF Prevention Cheat Sheet: allow only `http`/`https`, validate the host after parsing, resolve DNS and check every address, pin the checked address for the connection, never follow redirects automatically, re-check each hop, block metadata and private ranges, mind IPv6 and odd IPv4 spellings, cap time and size | Implemented as written in `docs/THREAT-MODEL.md`. Node's built-in `net.BlockList` holds the ranges (no dependency). The connection uses a custom `lookup` that checks addresses at connect time, which also closes DNS rebinding |
| Registrable domain | The Public Suffix List decides where a site's real name starts. `tldts` (MIT, actively maintained, ships the list) | Pin `tldts@7.5.4` (2026-11-15; 7.6.4 came out today, too new to trust) |
| Domain age | RDAP is the standard registration-data protocol; IANA publishes a bootstrap file mapping TLDs to RDAP servers (`https://data.iana.org/rdap/dns.json`, RFC 9224). gTLD registries must run RDAP; ccTLDs vary | Look up the registrable domain only (never the full link), 3 s timeout, cache the bootstrap file in memory. Unknown age is shown as unknown, never guessed |
| Look-alike letters | Unicode UTS #39 defines confusables and mixed-script checks; the full table is large | v1: flag any `xn--` label, flag mixed scripts, and compare a small confusables skeleton (Cyrillic and Greek look-alikes, `0/o`, `1/l`, `rn/m`, `vv/w`) against a short list of UK brands. Recorded as a shortcut |
| Threat feeds: URLhaus | API calls now need a free personal Auth-Key from an abuse.ch account; commercial use may need a paid Spamhaus subscription ([API](https://urlhaus.abuse.ch/api/), [terms](https://abuse.ch/terms-of-use/)) | **Owner decision.** Needs a new account and key. Not in v1 until the owner says yes |
| Threat feeds: Google Web Risk | Lookup API free up to 100,000 calls a month, then $0.50 per 1,000 ([pricing](https://cloud.google.com/web-risk/pricing)); needs a Google Cloud project with billing. The Safe Browsing API's non-commercial terms could not be confirmed in today's search | **Owner decision.** Billing account means a possible cost. Not in v1 |

## Browser features

| Topic | Finding | Decision |
|---|---|---|
| QR decoding | `BarcodeDetector` is not Baseline: partial in Chromium, off or missing in Safari and Firefox ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API), [caniuse](https://caniuse.com/mdn-api_barcodedetector)) | Use the native API when present, else the `barcode-detector` polyfill (MIT, ZXing in WebAssembly), loaded only when someone picks an image. Pin `barcode-detector@3.2.4`. Its WebAssembly file must be self-hosted: by default it is fetched from a CDN, which the CSP and the privacy promise both forbid |
| Share to LinkEye | Web Share Target works only for installed web apps, in practice Chrome on Android; iOS Safari does not support it ([caniuse](https://caniuse.com/mdn-manifests_webapp_share_target), [Chrome docs](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target)) | Built 2026-12-02 with `POST`, not `GET`: a GET share puts the message in the web address, where request logs keep it (D-013). iPhone users paste or use the QR button |
| Fonts | `@fontsource-variable/archivo` 5.3.0 (OFL) ships the width axis the final design animates | Self-host it like the Atkinson fonts; no Google Fonts in production |

## Competitor scan

| Tool | What it does | Gap LinkEye fills |
|---|---|---|
| [Malwarebytes Scam Link Check](https://www.malwarebytes.com/blog/product/2026/10/is-this-link-safe-find-out-with-malwarebytes-scam-link-check) | Paste a link, get a phishing and malware verdict from their threat data | Verdict only; you don't see where the link goes or which part of the address is real |
| [ESET Link Checker](https://www.eset.com/uk/link-checker/) | Scans a URL for malware, phishing, fraud | Same: a verdict without the route or the reason in plain words |
| [F-Secure Text Message Checker](https://f-secure.com/en/text-message-checker) | Paste a whole text; beta | Closest idea. LinkEye adds the hop-by-hop route and the real-website highlight |
| Redirect checkers (many) | List every redirect hop and status code | Technical output, no verdict, no help for a non-expert |
| URL sandboxes such as urlscan.io | Load the page in a real browser and report what it does | Powerful for analysts, heavy for a phone user; scans may be visible to others depending on settings |
| Advice: [Which?](https://www.which.co.uk/consumer-rights/advice/how-to-spot-a-messaging-scam-at2fR9B2E85g), 7726 | Forward scam texts to 7726; screenshots to report@phishing.gov.uk | LinkEye links to this advice instead of copying it |

[Guardio's 2026 list](https://guard.io/blog/best-url-scanners) makes the same point we design around: scam pages can live for hours, so a clean result is never a guarantee.

**LinkEye's position:** the only one of these that shows the whole route and the real website in plain English for a phone user, stores nothing, never opens the page on your device, and reads QR codes on the phone.

## Decisions waiting for the owner

1. URLhaus: create a free abuse.ch account and key? (adds known-bad links; needs terms acceptance)
2. Google Web Risk: worth a billing account for 100,000 free lookups a month? (possible cost)

v1 ships without both. The verdict then rests on the route, the address, the domain age and the look-alike checks, and the copy never claims a link is on a blocklist.
