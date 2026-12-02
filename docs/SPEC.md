# LinkEye v1 spec

Phase 1. Written 2026-11-30. The final design is the Kinetic Type prototype (version 3), recorded in
`docs/DESIGN.md`. Safety rules live in `docs/THREAT-MODEL.md`; this file says what the product does.

## What v1 does

1. A visitor pastes a link or a whole message, picks a QR image (decoded on the phone), or, on Android with
   LinkEye installed, shares a text message to it from the share sheet (D-013).
2. The browser sends the text to `POST /api/inspect`.
3. The server finds up to 3 links, follows each one hop by hop without loading any page body, and checks
   every stop.
4. The page shows, per link: a verdict, the reasons, every stop, the real website highlighted, and what to
   do next.

One threat feed: URLhaus, for links that spread malware (`docs/DECISIONS.md` D-011). Not in v1: lists of
phishing pages, redirects made by page scripts or
`<meta refresh>` (only HTTP redirects are followed), accounts, history, browser extensions.

## API

`POST /api/inspect`

Request: `Content-Type: application/json`, body at most 4 KB:

```json
{ "text": "Royal Mail: pay the fee at https://rml-track.example/p/48213" }
```

`text` is 1 to 2,000 characters after trimming.

Success, `200`:

```json
{ "results": [LinkResult, ...], "more": 0, "checkedAt": "2026-12-01T13:08:00.000Z", "signs": ["…"] }
```

`results` holds up to 3 links in the order found, the worst verdict first. `more` counts the links found
beyond those 3. `checkedAt` is when the server ran the check; the page shows it in the visitor's own time
("Checked live at 13:08 on 1 December 2026"). `signs` lists signs in the message itself (below).

Errors (JSON body `{ "error": code }`, never echoing the input):

| Status | `error` | When |
|---|---|---|
| 400 | `invalid` | Body is not JSON, `text` missing, empty or too long |
| 400 | `no-link` | No link found in the text |
| 405 | `method` | Anything but `POST` |
| 413 | `too-large` | Body over 4 KB |
| 415 | `type` | `Content-Type` is not `application/json` |
| 429 | `rate` | Too many checks from one address (see limits) |
| 500 | `server` | Anything unexpected; details never leave the server |

Every response: `Cache-Control: no-store`, `Content-Type: application/json; charset=utf-8`,
`X-Content-Type-Options: nosniff`. No CORS headers, so other websites cannot read the answers.

### LinkResult

The shapes are the ones in `src/model.ts`, shared by the server and the page:

| Field | Meaning |
|---|---|
| `input` | The link as found in the text, after adding `https://` when it had no scheme |
| `level` | `safe` (shown as "Looks safe"), `careful` ("Be careful"), `scam` ("Likely scam") |
| `summary` | One plain sentence |
| `reasons` | Biggest first; each `{ severity: 'danger' \| 'warn', text }` |
| `hops` | Every stop: `n`, `host` (shown as is, punycode never decoded), `domain` (registrable domain), `kind` (`start`, `shortener`, `redirect`, `final`), `status` (HTTP code or null), `note`, `flags` |
| `finalUrl` | Where it ends, as text. Credentials removed |
| `domain` | Registrable domain of the last stop, or null when it is an IP address |
| `ageDays` | Days since the last stop's domain was registered, or null when unknown |
| `registered` | The day the registry says that domain was registered (`YYYY-MM-DD`), or null when unknown |
| `checks` | "What we checked": each `{ label, result, source, state }`, `state` one of `ok`, `info` (a fact, not a judgement), `warn`, `danger`, `unknown` (the check couldn't run) |
| `stopped` | Why following stopped early, if it did: `timeout`, `blocked`, `unreachable`, `too-many-hops`, `tls`, `scheme` |
| `partial` | True when some checks could not run |

## Following a link

- Only `http:` and `https:`, only ports 80 and 443. Anything else is reported, not followed.
- Every hop: parse, check the host and port, resolve DNS, check every address, connect only to a checked
  address (rules in `docs/THREAT-MODEL.md`).
- Request: `HEAD` first; if the server answers with any error (`400` or above), one `GET` whose body is
  never read (the socket closes once the headers arrive). Many sites refuse `HEAD` from bots. No cookies, no `Referer`, an honest user agent:
  `LinkEyeBot/1.0 (+https://linkeye.vinitrami.co.in/about/)`.
- Redirect codes 301, 302, 303, 307, 308 with a `Location` are followed; the location is resolved against
  the current URL and checked again from scratch.
- Limits: 10 hops, 4 s per hop, 8 s for the whole request (all links in parallel), response headers at
  most 16 KB.
- The page is never rendered, no script runs, and no body is stored or returned.

## Checks and verdict

Every reason is a fact LinkEye observed (an HTTP answer, the Public Suffix List, the registry's RDAP
record) stated in plain words. The verdict weighs them:

- **Likely scam:** any **proof** sign, or two or more **strong** signs together.
- **Be careful:** one strong sign, or any **warning**.
- **Looks safe:** none of them, worded "No red flags found", never as a promise.

The brand-address, look-alike and bare-IP checks look at both ends of the route: the address the message
shows and the last stop. A scam address can bounce a checker on to a clean site, so a trick in the address
you were sent counts even when the route ends somewhere harmless.

| Check | Kind | Reason (plain words) |
|---|---|---|
| URLhaus lists a stop on the route, exactly, as spreading malware right now (`url_status: online`) | proof | "URLhaus, a public list of links that spread malware, has this link on it and marks it as active." |
| A brand's real address written in front of another website (`royalmail.com.secure-login.example`) | proof | "The address puts Royal Mail’s real address in front of a different website, secure-login.example." |
| Letters from another alphabet or digit swaps spell a brand (`paypa1`, Cyrillic `а`) | proof | "paypa1.com is spelled to look like PayPal, with letters swapped for look-alikes." |
| `user@host` trick | proof | "Everything before the @ in this link is ignored. The real website is …" |
| The host is a bare IP address | proof | "The link goes to a bare number, not a named website." |
| Points into a private network (not followed) | proof | "This link points into a private network, which a real website never does." |
| Redirects to something that is not a web page | proof | "The link tried to send you somewhere that isn’t a web page." |
| A brand's name inside someone else's address (`evri-redelivery.com`, `royalmail.zendesk.com`) | strong | "The address contains the name Evri, but the website belongs to evri-redelivery.com." |
| One letter away from a brand name of 7 letters or more (`barclaya`) | strong | "barclaya.co.uk is one letter away from Barclays’s name." |
| Registered less than 30 days ago | strong | "The website was registered 2 days ago. Scam websites are usually brand new." |
| On a free hosting platform (Public Suffix List private section: `pages.dev`, `github.io`, …) | strong | "This website is on pages.dev, where anyone can make a site for free, so its age can’t be checked." |
| An ending common in scam texts (`.top`, `.xyz`, `.zip`, `.mov`, `.click`, `.icu`, `.cfd`, `.sbs`, `.buzz`, `.rest`) | strong | "The ending .xyz is cheap and common in scam texts." |
| Registered 30 to 180 days ago | context: a warning only next to another sign; alone it is a fact in the counters | "The website is only 3 months old." |
| Other alphabets in the address (not spelling a brand) | warning | "The address uses letters from another alphabet that can look like English ones." |
| A link shortener in the route | warning | "A link shortener hid where the link was going." |
| More than 3 hops | warning | "The link bounced through 5 addresses before landing." |
| Ends on a page served over plain `http:` (a 4xx or 5xx refusal is not a page) | warning | "The last page isn’t encrypted." |
| Could not finish (timeout, TLS error, no answer, unusual port, 10 hops) | warning, `partial: true` | "We couldn’t follow this link to the end: the website didn’t answer in time." |

Brands for these checks (plain text only, 34): Royal Mail, Evri, DPD, DHL, Parcelforce, Yodel, GOV.UK, HMRC,
DVLA, NHS, TV Licensing, Barclays, HSBC, Lloyds, NatWest, Santander, Halifax, Nationwide, Monzo, Starling,
Revolut, PayPal, Amazon, Apple, Microsoft, Netflix, TfL (and ULEZ), Dartford Crossing, Post Office, Tesco
(and Clubcard), Vodafone, EE, O2, BT (D-012). Names that are everyday words or places (Three, Sky, Dartford
alone) are left out because they would flag honest sites. A brand-address decoy names the brand whose real
address it copies most exactly (`tfl.gov.uk.…` is TfL, not HMRC). Each maps to the registrable domains it
really uses (for example Microsoft's `microsoftonline.com` sign-in), so its own sites never trigger a
warning. `tests/unit/corpus.test.ts` holds real UK websites that must look safe and scam patterns that
must be likely scams; any wrong verdict found later becomes a new case there.

What these checks cannot see: redirects made by page scripts or `<meta refresh>`, sites that show a clean
page to bots and a scam to phones, lists of phishing pages (URLhaus covers only malware links), and an older
URLhaus entry on a very busy host (its host answer holds the 100 newest links). The page and the About page
say so.

URLhaus is asked about each stop's host name, never the link, and only when `URLHAUS_AUTH_KEY` is set. If it
fails or is slow, the rest of the check stands and no URLhaus reason is given.

### What we checked

Every result lists the checks that ran, in this order, each with what it found and where the fact came
from, so "No red flags found" comes with its evidence. A check that couldn't run says so ("Not checked")
instead of passing quietly.

| Row | Source | States |
|---|---|---|
| Real website | Public Suffix List | `info` (with the hosting platform when there is one) |
| Registered | The registry's record (RDAP) | under 30 days `warn`; 30 to 180 days `info`; older `ok`; free hosting `warn`; unknown `unknown` |
| Malware list | URLhaus, asked during this check | listed `danger`; not listed `ok`; couldn't ask (no key, failure, slow) `unknown` |
| Brand names | LinkEye's brand list | decoy or look-alike `danger`; name or one-letter typo `warn`; else `ok` |
| Address | How the address is written | `@` trick or bare number `danger`; other alphabets or a scam-text ending `warn` |
| Route | Followed by LinkEye | private network or non-web `danger`; shortener, more than 3 stops or stopped early `warn` |
| Encryption | The website's own answer | https `ok`; a served plain-http page `warn`; a refusal or no last page `unknown` |

### Signs in the message

When the pasted text is a whole message, its words (with the links taken out) are read for five pressure
tricks found in UK scam texts: it rushes you ("within 24 hours", "final notice"), asks for a small payment
(under 100 in a currency, next to a word like fee, toll or unpaid), threatens ("suspended", "returned to
sender"), asks you to confirm or update details, or offers money you didn't expect ("tax rebate", "claim
your reward"). Each found kind is one plain sentence quoting the words. They are shown under "In the
message" and never change a link's verdict: an honest company's text can use the same words. The text is
read in memory and dropped, like the rest.

## Limits and abuse

- At most 3 links per request, 10 hops each.
- Rate limit: 20 checks per client address per 10 minutes, kept in each function instance's memory. This
  is best effort on serverless (instances do not share memory) and is recorded as a shortcut.
- The client address comes from Vercel's `x-forwarded-for` and is used only for the counter, never logged.

## The page

The Kinetic Type final design, built from `src/styles/tokens.css`, self-hosted fonts, no third-party hosts,
the CSP in `vite.config.ts`. The hero loupe and the route tunnel show the real result after a check.
Example data stays clearly marked "Example". Offline, the page says so and runs nothing.
