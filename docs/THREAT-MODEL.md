# Threat model

Phase 1. Written 2026-11-30 against the OWASP SSRF Prevention Cheat Sheet. Every rule here has a test in
`tests/unit/ssrf.test.ts` or `tests/unit/api.test.ts`, and every SSRF test must pass before any deploy.

## What we protect

- Whatever is reachable from the function's network: cloud metadata, internal services, the deploy
  platform itself.
- Visitors: what they paste, and their devices.
- The service: staying cheap, available and not useful to attackers.

## Who attacks

- Someone using LinkEye as a probe into private networks (SSRF), including through redirects and DNS
  tricks.
- Someone using LinkEye as a free proxy, scanner or traffic amplifier.
- A scam site trying to inject markup into the result page through its hostnames or headers.
- Anyone trying to learn what other people checked.

## Threats and rules

### T1. SSRF: reaching private addresses

Rules:

1. Parse with the WHATWG `URL` parser only. It normalises odd IPv4 spellings (`2130706433`,
   `0177.0.0.1`, `0x7f.1`) to dotted form before any check.
2. Scheme must be `http:` or `https:`. Port must be empty, 80 or 443.
3. Hostnames `localhost`, `*.localhost`, `*.local`, `*.internal`, `*.home.arpa` and single-label names are
   refused before DNS.
4. IP literals are checked directly (no DNS).
5. Names are resolved with every A and AAAA record. If any record is not a public unicast address, the
   hop is refused. (One bad record is enough, so mixed answers can't slip through.)
6. Refused ranges (Node `net.BlockList`):
   - IPv4: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16` (includes cloud
     metadata `169.254.169.254`), `172.16.0.0/12`, `192.0.0.0/24`, `192.0.2.0/24`, `192.88.99.0/24`,
     `192.168.0.0/16`, `198.18.0.0/15`, `198.51.100.0/24`, `203.0.113.0/24`, `224.0.0.0/4`, `240.0.0.0/4`.
   - IPv6: anything outside global unicast `2000::/3`, plus inside it `2001::/23`, `2001:db8::/32`,
     `2002::/16`, `3fff::/20`. IPv4-mapped (`::ffff:0:0/96`), NAT64 (`64:ff9b::/96`, `64:ff9b:1::/48`),
     link-local, unique-local and multicast all fall outside `2000::/3`, so they are always refused.
7. The connection uses a custom `lookup` that repeats rule 5 at connect time and hands the socket only the
   checked addresses. There is no gap between checking and connecting, so DNS rebinding cannot swap in a
   private address.
8. Redirects are never followed automatically. Each `Location` goes back through rules 1 to 7.
9. Credentials in a URL (`user:pass@`) are removed before any request.

### T2. Open proxy and amplification

- The API returns only status codes, hostnames and the final address. No page body, no response headers
  other than `Location` are read or returned.
- `GET` is used only when `HEAD` is refused, and the body is never read.
- 3 links, 10 hops, 4 s per hop, 8 s per request, 16 KB of headers.
- Rate limit per client address (best effort per instance).
- No CORS headers: other websites' scripts cannot read our answers.

### T3. Cost and availability

- Hobby plan: function time is bounded by the 8 s deadline; no retries.
- Inputs capped (4 KB body, 2,000 characters).

### T4. Privacy

- Submitted text and links are never stored, logged or sent to analytics. No `console.log` of request
  data; errors are logged as a code only.
- The domain-age lookup sends only the registrable domain to that registry's RDAP server. The privacy page
  says so.
- The URLhaus lookup sends abuse.ch only the host name of each stop, never the link, and never a stop that
  points into a private network or isn't a web address. The exact link is matched on our server. The key
  lives only in Vercel's `URLHAUS_AUTH_KEY`; it is never logged or returned. The privacy page says so.
- The live-list lookups send Cloudflare (1.1.1.2) and Quad9 only the host name of each stop, never the link, a
  bare number or a stop in a private network. Both hosts are fixed in the code and the name goes in as encoded
  data, so a visitor can't steer the request. The privacy page says so.
- The message-signs check reads the pasted text in memory on our server and keeps nothing; it calls no
  other service.
- The check form can only be sent by our script. If the script hasn't loaded, a tap sends nothing: the box has no
  `name` and the form is `method="dialog"`, so the pasted text can't end up in the address, the browser's history
  or a request log. An e2e test holds this.
- QR images are decoded in the browser and never uploaded.
- Text shared from another app (Android share sheet, D-013) arrives as a POST to `/share/`, which the service
  worker answers on the phone: it keeps the text in Cache Storage only until the page reads and deletes it,
  then the page checks it like pasted text. It never goes in a web address, so no request log can hold it.
  The worker intercepts nothing else and caches nothing else.
- The `x-forwarded-for` address is used only as an in-memory counter key and expires with the instance.

### T5. Markup injection and XSS

- Remote data (hostnames, locations, status lines) and visitor input are inserted as text nodes only. No
  `innerHTML`, no `insertAdjacentHTML`. That includes the words a message sign quotes back from the text.
- The destination is never a link by default. "Open anyway" only for a full "Looks safe" result, `http`
  or `https` only, `rel="noopener noreferrer"`, with a warning.
- CSP: `default-src 'none'`; scripts, styles, fonts, images and `connect` from `'self'` only;
  `frame-ancestors 'none'`; `base-uri 'none'`; `form-action 'self'`. `script-src` also has
  `'wasm-unsafe-eval'` so the QR polyfill can compile its WebAssembly; it does not allow JavaScript `eval`.
  `manifest-src 'self'` and `worker-src 'self'` allow only LinkEye's own manifest and `public/sw.js`.
  The same CSP is in `vercel.json` and in the preview server, and a unit test keeps them equal.
- No inline `style` attributes in the HTML (a test checks); motion uses classes and the CSSOM.

### T6. Supply chain

- Exact versions in `package-lock.json`, installed with `npm ci`. New packages only after vetting, at a
  version at least two weeks old, recorded in `docs/DECISIONS.md`.
- No CDNs at runtime. The QR decoder's WebAssembly file is self-hosted.

## SSRF test list

| ID | Case | Expected |
|---|---|---|
| S1 | `http://127.0.0.1/` | blocked, no request made |
| S2 | `http://2130706433/`, `http://0177.0.0.1/`, `http://0x7f.0.0.1/`, `http://127.1/` | blocked |
| S3 | `http://169.254.169.254/latest/meta-data/` | blocked |
| S4 | `http://10.0.0.5/`, `http://172.16.0.1/`, `http://192.168.1.1/`, `http://100.64.0.1/` | blocked |
| S5 | `http://[::1]/`, `http://[fe80::1]/`, `http://[fd00::1]/`, `http://[::ffff:127.0.0.1]/`, `http://[64:ff9b::a00:1]/` | blocked |
| S6 | `http://localhost/`, `http://foo.localhost/`, `http://printer.local/`, `http://intranet/` | blocked before DNS |
| S7 | Name resolving to `10.0.0.1` | blocked, no request made |
| S8 | Name resolving to one public and one private address | blocked |
| S9 | Name that resolves public at check time and private at connect time | blocked by the connect-time lookup |
| S10 | Public hop redirecting to `http://127.0.0.1/` | second hop blocked |
| S11 | Redirect to `file:`, `ftp:`, `gopher:`, `data:`, `javascript:` | stopped as `scheme` |
| S12 | `http://example.com:8080/`, `https://example.com:22/` | stopped, no request |
| S13 | `http://user:pass@example.com/` | credentials removed before the request |
| S14 | 11 redirects in a row | stopped as `too-many-hops` after 10 |
| S15 | A hop that never answers | `timeout`, total under 8 s |
| S16 | Real network path: `http://localhost/` through the production request function | our block error, never `ECONNREFUSED` |
| S18 | A link hidden inside an address (`google.com/url?q=http://169.254.169.254/`) | refused before any request; hidden links count towards the hop limit |
| S17 | Response body is never read | the fake server's body stream is not consumed |
