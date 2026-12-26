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

A message with no link is read for scam signs only (below).

Live threat data: URLhaus, for links that spread malware (`docs/DECISIONS.md` D-011), and Cloudflare 1.1.1.2 and
Quad9, for websites known for phishing or malware (D-015). Not in v1: redirects made by page scripts or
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
A text with no link but with signs answers `200` with `results: []`, its `signs`, and `next`, what to do now.

Errors (JSON body `{ "error": code }`, never echoing the input):

| Status | `error` | When |
|---|---|---|
| 400 | `invalid` | Body is not JSON, `text` missing, empty or too long |
| 400 | `no-link` | No link found in the text, and no scam sign in its words |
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
| `hops` | Every stop: `n`, `host` (shown as is, punycode never decoded), `domain` (registrable domain), `kind` (`start`, `shortener`, `hides`, `redirect`, `final`), `status` (HTTP code or null), `note`, `flags` |
| `finalUrl` | Where it ends, as text. Credentials removed |
| `domain` | Registrable domain of the last stop, or null when it is an IP address |
| `ageDays` | Days since the last stop's domain was registered, or null when unknown |
| `registered` | The day the registry says that domain was registered (`YYYY-MM-DD`), or null when unknown |
| `checks` | "What we checked": each `{ label, result, source, state }`, `state` one of `ok`, `info` (a fact, not a judgement), `warn`, `danger`, `unknown` (the check couldn't run) |
| `stopped` | Why following stopped early, if it did: `timeout`, `blocked`, `unreachable`, `too-many-hops`, `tls`, `scheme` |
| `partial` | True when some checks could not run |
| `next` | "What to do now": 2 to 4 plain steps, most urgent first (`server/next.ts`) |

## Following a link

- Only `http:` and `https:`, only ports 80 and 443. Anything else is reported, not followed.
- Every hop: parse, check the host and port, resolve DNS, check every address, connect only to a checked
  address (rules in `docs/THREAT-MODEL.md`).
- Request: `HEAD` first; if the server answers with any error (`400` or above), one `GET` whose body is
  never read (the socket closes once the headers arrive). Many sites refuse `HEAD` from bots. No cookies, no `Referer`, an honest user agent:
  `LinkEyeBot/1.0 (+https://linkeye.vinitrami.co.in/about/)`.
- A page that doesn't redirect (or a well-known redirect page that only sends us round its own website, as Facebook
  does without a login) but carries another website's address inside its own (`google.com/url?q=…`,
  `google.com/amp/s/…`, `l.facebook.com/l.php?u=…`, Outlook Safe Links, Bing's base64, any `?url=…`) is a stop of
  kind `hides`, and the hidden link is the next stop (`server/hidden.ts`). It passes every rule above and counts
  towards the 10 hops. Searches, share buttons and sign-in returns are left alone.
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

A page of kind `hides` is itself judged as the end, and the worse answer is shown, unless it is a well-known redirect
page that exists to pass people on (`REDIRECT_SITES`): otherwise any scam could carry a real address and pass.

The brand-address, look-alike and bare-IP checks look at both ends of the route: the address the message
shows and the last stop. A scam address can bounce a checker on to a clean site, so a trick in the address
you were sent counts even when the route ends somewhere harmless.

| Check | Kind | Reason (plain words) |
|---|---|---|
| URLhaus lists a stop on the route, exactly, as spreading malware right now (`url_status: online`) | proof | "URLhaus, a public list of links that spread malware, has this link on it and marks it as active." |
| A brand's real address written in front of another website (`royalmail.com.secure-login.example`) | proof | "The address puts Royal Mail’s real address in front of a different website, secure-login.example." |
| Letters from another alphabet, digits or letters drawn alike spell a brand (`paypa1`, Cyrillic `а`, `rnicrosoft`, `paypaI`) | proof | "paypa1.com is spelled to look like PayPal, with letters swapped for look-alikes." |
| `user@host` trick | proof | "Everything before the @ in this link is ignored. The real website is …" |
| The host is a bare IP address | proof | "The link goes to a bare number, not a named website." |
| Points into a private network (not followed) | proof | "This link points into a private network, which a real website never does." |
| Redirects to something that is not a web page | proof | "The link tried to send you somewhere that isn’t a web page." |
| A brand's name inside someone else's address (`royalmail.zendesk.com`) | strong | "The address contains the name Royal Mail, but the website belongs to zendesk.com." |
| The same with a word scams add (`evri-redelivery.com`, `facebooklogin.…`, `mydpd.…`) | a second strong sign | "It pairs that name with a word scam addresses add, such as login, refund or delivery." |
| One slip from a brand's name (`paypak`, `amazom`, `whastapp`): see "Misspelled names" below | strong | "paypak.com is spelled almost like paypal.com, PayPal’s real address. Scammers register misspellings like this." |
| The same next to a word scams add (`amazom-support`, `paypaklogin`) | a second strong sign | "It pairs that name with a word scam addresses add, such as login, refund or delivery." |
| Cloudflare 1.1.1.2 or Quad9 refuses to look up a stop's name, right now | strong, one for each service | "Cloudflare blocks evri-redelivery.example as dangerous, on a live list of phishing and malware websites." |
| Registered less than 30 days ago | strong | "The website was registered 2 days ago. Scam websites are usually brand new." |
| On hosting where anyone can publish (`OPEN_HOSTS` in `server/brands.ts`: `pages.dev`, `github.io`, …) | strong | "This website is on pages.dev, where anyone can put up a page in minutes, so its age can’t be checked." |
| A computer's number or factory name as the address (`…-124-198-132-135.sslip.io`, `vmi3863863.…`) | strong | "The address is a computer’s number or factory name, not a name a real company would use." |
| An email address after the `#` | strong | "The link carries an email address at the end. Fake sign-in pages use it to fill in your name." |
| An ending at least four times as common in phishing (`.top`, `.click`, `.cfd`, `.sbs`, `.buzz`, `.help`, `.host`, `.homes`), on a website under a year old or of unknown age | strong | "The ending .top is far more common on scam websites than on honest ones." |
| The link starts at another website that borrows a brand's name, or is under 30 days old, and moves on (shorteners and redirect pages excepted) | strong, one for each | "The link starts at evri-redelivery.example, which uses the name Evri but isn’t Evri’s." A misspelling that opens the brand's own website says that companies buy such names too. |
| Registered 30 to 180 days ago | context: a warning only next to another sign; alone it is a fact in the counters | "The website is only 3 months old." |
| Letters of another alphabet that pass for English ones, or mixed with them (not spelling a brand; ordinary words in another language are fine) | warning | "The address uses letters from another alphabet that can look like English ones." |
| A link shortener in the route | warning | "A link shortener hid where the link was going." |
| Ends on a shortener that shows no destination | warning | "This link shortener didn’t show where the link goes, so we can’t check the real website." |
| A link hidden inside another website's address | context: a reason only next to another sign; where it leads decides | "The real link was hidden inside a link to google.com. Scammers do this so the address looks trustworthy." |
| More than 3 hops | warning | "The link bounced through 5 addresses before landing." |
| Ends on a page served over plain `http:` (a 4xx or 5xx refusal is not a page) | warning | "The last page isn’t encrypted." |
| Could not finish (timeout, TLS error, no answer, unusual port, 10 hops) | warning, `partial: true` | "We couldn’t follow this link to the end: the website didn’t answer in time." |

The 80 brands, the addresses they really use, the words scams add, open hosts, shorteners and endings are data in
`server/brands.ts`, plain text only. Everyday words, places and two-letter names (Nationwide, Halifax, Ledger, EE,
O2, BT) count only next to a word scams add. Names that many honest addresses mention (Google, YouTube, Adobe…:
`cited`) count next to such a word, or as a website's whole name (`google.top`). The ending is never part of a name (`.ee` is Estonia). A decoy names
the brand whose real address it copies most exactly (`tfl.gov.uk.…` is TfL, not HMRC), with a dot or a dash after
it (`royalmail.com-fee.…`). `tests/unit/corpus.test.ts` holds real websites that must look safe and scam patterns
that must be likely scams; any wrong verdict found later becomes a new case there. How the rules were chosen and
how well they do is in `docs/ACCURACY.md`.

**Misspelled names.** Any one slip (a letter changed, swapped, missing or added) counts in a name of 7 letters or more,
two in a name of 12 or more. One letter from a shorter name is often another company (PayPay, tepco, email), so there
only the slips fingers make count: a letter typed twice, two swapped, the key next door, one vowel for another, a
letter left out or pushed in after the first, a plural. In names of 4 letters (Evri, HSBC) only a doubled or swapped
letter counts, and in shorter ones none. Real words and companies that sit that close are listed in `EVERYDAY`. The
sentence names the closest real address (`gmial.com` is close to `gmail.com`, not `google.com`).

**Reading a pasted text.** A bare link is read whole in Latin, Greek, Cyrillic and Armenian letters, so a fake
`аmazon.com` is never checked as `mazon.com`. Invisible characters are dropped, letters in fancy fonts become plain
ones, `[.]` and `。` are dots, and `name@website/page` is a link to the website, as a browser reads it.

When the last stop is a brand's own website, the summary and the "Brand names" row say so ("royalmail.com, Royal
Mail’s own website"). Never for a domain where anyone can publish (Facebook, SharePoint, `paypal.me`), and it never
changes the verdict.

What these checks cannot see: redirects made by page scripts or `<meta refresh>`, sites that show a clean
page to bots and a scam to phones, a new scam on an ordinary-looking name that no list knows yet, and an older
URLhaus entry on a very busy host (its host answer holds the 100 newest links). The About page says so.

URLhaus is asked about each stop's host name, never the link, and only when `URLHAUS_AUTH_KEY` is set. If it
fails or is slow, the rest of the check stands and no URLhaus reason is given.

Cloudflare 1.1.1.2 and Quad9 are asked for the address of each stop's host name (`server/blocklists.ts`), never
the link, a bare number or a private stop. Cloudflare marks a refusal with the DNS error code 16, "Censored"
(RFC 8914); Quad9 answers "no such name" without the authority and the recursion bit that a real "no such name"
carries. One service alone was wrong about 2 of 1,094 honest websites, so each is one strong sign, never proof. A
service that fails or takes over 2.5 s is named in the "Phishing lists" row, and the rest of the check stands.

### What to do now

Every result has its own steps, under the verdict. A likely scam: don't open it or reply; how to reach the real
company (its own address from `server/brands.ts` when the link borrows a watched name); forward the text to 7726;
and call the bank on 159 if details were already typed in. The words are in `server/next.ts` and their sources in
D-015. No step holds a link.

### What we checked

Every result lists the checks that ran, in this order, each with what it found and where the fact came
from, so "No red flags found" comes with its evidence. A check that couldn't run says so ("Not checked")
instead of passing quietly. A clean answer names the address it is about and says what is known about it, so two
honest websites don't get the same list word for word.

| Row | Source | States |
|---|---|---|
| Real website | Public Suffix List | `info` (with the hosting platform when there is one) |
| Registered | The registry's record (RDAP): the day, and the registrar when the record names one | under 30 days `warn`; 30 to 180 days `info`; older `ok`; open hosting `warn`; unknown, or a shared domain with no public record, `unknown` |
| Malware list | URLhaus, asked during this check | listed `danger`; not listed, but malware links were recorded on a host on the way, `info` with how many; none ever recorded `ok`; couldn't ask (no key, failure, slow) `unknown` |
| Phishing lists | Cloudflare 1.1.1.2 and Quad9, asked during this check | both block it `danger`; one `warn`; none `ok`, naming any that couldn't be asked; neither could be asked `unknown` |
| Brand names | LinkEye's brand list | decoy or look-alike `danger`; name or misspelling `warn`; else `ok`, naming the brand when it is its own website |
| Address | How the address is written | `@` trick or bare number `danger`; other alphabets or a scam-text ending `warn`; else `ok`, naming the ending |
| Route | Followed by LinkEye: the first and last address, and the last answer | private network or non-web `danger`; shortener, more than 3 stops or stopped early `warn`; a hidden link, or a refusal (401, 403, 429, 503) that hides whether people are sent on, `info` |
| Encryption | The website's own answer | https `info`, with who issued the certificate and its last day (scam websites have certificates too, so it is a fact, not a good sign); a served plain-http page `warn`; a refusal or no last page `unknown` |

### Signs in the message

When the pasted text is a whole message, its words (with the links taken out) are read for nine tricks found in
UK scam texts: it says it's family on a new number ("Hi mum…"), tells you to move your money because it isn't
safe, asks you to send a code, rushes you ("within 24 hours", "final notice"), asks for a small payment (under
100 in a currency, next to a word like fee, toll or unpaid), threatens ("suspended", "returned to sender"), asks
you to confirm or update details, tells you how to switch the link back on ("reply Y, then reopen the text"), or
offers money you didn't expect ("tax rebate", "claim your reward"). Each found kind is one plain sentence
quoting the words. They are shown under "In the message" and never change a link's verdict: an honest company's
text can use the same words. The text is read in memory and dropped, like the rest. With no link in the text,
the signs and what to do are the whole answer: no verdict is given, and the page says honest messages can use
the same words.

## Limits and abuse

- At most 3 links per request, 10 hops each.
- Rate limit: 20 checks per client address per 10 minutes, kept in each function instance's memory. This
  is best effort on serverless (instances do not share memory) and is recorded as a shortcut.
- The client address comes from Vercel's `x-forwarded-for` and is used only for the counter, never logged.

## The page

The Kinetic Type final design, built from `src/styles/tokens.css`, self-hosted fonts, no third-party hosts,
the CSP in `vite.config.ts`. The hero loupe and the route tunnel show the real result after a check.
Example data stays clearly marked "Example". Offline, the page says so and runs nothing.
