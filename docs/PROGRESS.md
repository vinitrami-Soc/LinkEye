# Progress log

## 2026-11-29: Phase 0, step 1 (setup and plugin vetting)

Done:
- Local repo created at `/home/user/linkeye` on `main`, commit identity `ramivinit@gmail.com`.
- `.gitignore` (with `.env*`), MIT `LICENSE`, `CLAUDE.md` written.
- Vetted 7 plugin candidates by reading their code. Results in `docs/DECISIONS.md` (D-001).
- Found the real "Elephant-Goldfish Model": `google/elephant-goldfish-model`. It is a spec-and-review
  workflow, not a memory plugin.

Owner decisions (2026-11-29): Unslop none for now; Agent Reach rejected; AccessLint, security-guidance
and claude-security installed.

Installed (local scope), with proof in `docs/DECISIONS.md`:
- `claude-code-setup` 1.0.0-0fbfda5a91f4, identical to the vetted copy.
- `egm` 0.1.1, folder-linked to the vetted clone. Needs a durable pin in Phase 2.
- `security-guidance` 2.0.21-0fbfda5a91f4, identical to the vetted copy.
- `claude-security` 0.13.1, verbatim copy, `live_view=false` (read back and confirmed).
- `accesslint` 0.10.3 with the MCP pinned to `@accesslint/mcp@0.11.1` (one-line change from vetted).
- None of these are active until a new session starts.

Blocked:
- `GH_TOKEN` in this container is invalid and the GitHub API is blocked, so the GitHub repo
  `vinitrami-Soc/linkeye` cannot be created or pushed to from here yet. Needs the owner (see D-002).

## 2026-11-29: GitHub, then Phase 3 design (first pass)

The owner said: push to GitHub if possible, otherwise start the front-end design. Both are done.

- `main` is on GitHub (`vinitrami-Soc/LinkEye`), 3 commits, pushed with no force.
- Branch `design/frontend-foundation`: Vite + TypeScript scaffold, the full design system and every UI
  state from the brief, built from sample data. See `docs/DESIGN.md`.
- Evidence: 22 contrast pairs pass in light and dark; 147 Playwright tests pass (14 states x 5 widths x
  2 colour schemes, plus 7 behaviour tests); AccessLint finds 0 WCAG 2.2 violations on 7 pages; Hallmark
  slop test passes after fixes; `npm audit` finds 0 vulnerabilities.
- Order changed on the owner's word: design ran before Phase 0 research and Phases 1 and 2. A real
  submit says checking isn't switched on yet, instead of faking a verdict.

## 2026-11-29: Design pass two, with the owner's nine design skills

The owner asked for nine named skills to be used properly. Four were missing; all four were found, vetted
and pinned (D-004). Every skill was then used for its own job (table in `docs/DESIGN.md`).

What changed in the UI:
- Display font: Fraunces out, Atkinson Hyperlegible Next 800 in (one family plus mono). About 146 KB less.
- New signature: the address under the lens. Registrable domain bold and highlighted, decoy part muted,
  with a plain sentence naming the real website. Runs through every stop in the trace too.
- First visit shows a real example result with tabs (Likely scam / Be careful / Looks safe) instead of an
  empty box. The tagline under the buttons is gone.
- New "How LinkEye checks a link" route section.
- Four transitions.dev motions: tabs slide, Copy label swap, panel reveal, error shake.
- New assets: theme `design/theme-opticians-lens.md`, share image `public/og.png`, install-screenshot copy
  deck, private preview artifact for the owner.

Evidence: contrast 24 pairs pass in both schemes; 149 Playwright tests pass; AccessLint 0 violations on 5
pages; `npm audit` 0 vulnerabilities.

## 2026-11-30: Round three, four animated prototypes

The owner did not like pass two and asked for 3 or 4 prototypes with animation, effects and 3D. Built
four as private artifacts (Glass Lens with WebGL, Clay, X-ray, Kinetic Type) plus a comparison board.
Details, links, skills used and evidence are in `docs/DESIGN.md` under "Round three".

Evidence: all four pass the local check at 1440 px, 390 px and 390 px with reduced motion (no sideways
scroll, targets of 44 px or more, no console errors, check flow works); AccessLint 0 violations on all
four. Not tested on real phones or in Safari and Firefox.

Owner picked Kinetic Type and asked for more. Version 2 is live at the same link: reacting headline,
3D route tunnel where the fake brand name falls away, magnetic and rolling buttons, spinning counters,
scroll-reactive marquee. Local check passes at all three sizes; AccessLint 0 after fixing 3 serious
label errors it found. Details in `docs/DESIGN.md`.

Version 3, the final prototype, at the same link: tunnel grid removed, sticky header with a phone menu,
back-to-top button, How it works filled in, plus Verdicts, Privacy, Already tapped, Questions and a full
footer. Local check, click-through test and AccessLint (0) all pass.

Owner signed off version 3 and asked for the backend, with exactly this front end.

## 2026-11-30: Phases 0 to 2, and the final design built in

Branch `feat/engine`.

- Phase 0: `docs/RESEARCH.md` (Vercel Hobby limits, Node 26 default with 24 pinned, OWASP SSRF, PSL,
  RDAP, threat-feed terms, QR and share-target support, competitor scan).
- Phase 1: `docs/SPEC.md` (API contract, limits, verdict rules) and `docs/THREAT-MODEL.md` (every rule
  with its test).
- Phase 2: the engine in `server/` and `api/inspect.ts`, written test-first: SSRF guard with a
  connect-time DNS check, headers-only requests, manual redirects, registrable domain, brand and
  look-alike checks, domain age over RDAP, verdict, rate limit. CI workflow with actions pinned by commit.
- The final Kinetic Type design rebuilt in `index.html` and `src/` on tokens, wired to the API, with the
  QR decoder self-hosted; About and Privacy rewritten in the same design and checked against the code.

Evidence: 139 unit tests pass (17-case SSRF suite, four guard mutants all caught); 48 Playwright tests
pass under the production CSP, including a real QR picture decoded in the browser with no request leaving
the site; AccessLint 0 violations on three pages; 22 contrast pairs pass; typecheck and lint clean;
`npm audit` 0 vulnerabilities.

Incident: an unrelated package named `biome` ran once through a bare `npx` call. Read, cleaned up, and
recorded in `docs/DECISIONS.md` (D-006) with a rule to stop it happening again.

Not done yet:
- No deploy: needs the owner's yes and Vercel set-up (CLAUDE.md: ask once before the first production
  deploy). The engine has not yet run against the real internet: this container cannot reach outside
  hosts, so every network answer in the tests is faked.
- Owner decisions: URLhaus key, Google Web Risk billing (`docs/RESEARCH.md`).
- PWA and share target, Lighthouse, a real-phone check, `ponytail-review` on the PR.

Review fixes (ponytail-review findings 1 to 3) are in, each bug with a regression test that failed first.
Running the dev server against the real engine found three wording slips for stopped links; fixed and
tested. Real-engine run here: a metadata address is blocked as Likely scam, an unusual port and an
unreachable site come back as Be careful, text without a link gets the field error. A clickable test
preview (sample answers made by the real verdict code, no server) was published for the owner.

## 2026-11-30: No samples, and checking the verdicts against real websites

The owner asked to remove the sample and to make sure every link gets correct, fact-checked details.

- Sample result and sample button removed; the result appears only after a real check.
- A probe of the engine on real hosts found wrong verdicts: Microsoft's real sign-in
  (`login.microsoftonline.com`), `royalmailgroup.com`, `amazon-adsystem.com` and `apple-cloudkit.com`
  came out as Likely scam; `revolt.tv`, `cloud.com` and `floyds.com` as look-alikes; and a site on
  `pages.dev` showed the platform's age as its own.
- Fixed: brands now list their real domains; Likely scam needs proof of a trick or two strong signs
  together; the one-letter rule only covers brand names of 7 letters or more; sites on hosting platforms
  get "age can't be checked" instead of a wrong age; a HEAD answered with an error is asked again with GET.
- New `tests/unit/corpus.test.ts`: 32 real UK websites that must look safe, 11 scam patterns that must be
  likely scams, 4 in-between cases.

Evidence: 196 unit tests pass (SSRF suite included); 50 Playwright tests pass; the race test was
re-checked by removing its fix (fails) and restoring it (passes).

Still not verified: real links on the live internet (this container has no DNS). That is the first thing
to run on the preview deploy.

Next:
- Owner: say yes to the first preview deploy and do the Vercel and DNS steps; then run the real-link check.
- Owner: look at the screenshots and the PR. Compare with the portfolio and PhishHawk, which the build
  container could not load.
- Phase 0 step 2: research current state (Vercel Hobby limits, Node LTS, OWASP SSRF, UTS #39, RDAP,
  URLhaus and Web Risk terms, Web Share Target).
- Phase 0 step 3: competitor scan into `docs/RESEARCH.md`.

## 2026-11-30: New home on GitHub, and v1.0.0

Done:
- The repository moved to `VinitRami/LinkEye`, because Vercel is linked to the `VinitRami` GitHub account
  and a GitHub transfer could not be finished. History copied unchanged (see D-008). The old
  `vinitrami-Soc/LinkEye` is read-only from now on and can be archived by the owner.
- Site links, `CLAUDE.md` and the docs point at the new repository.
- Added `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` and `CHANGELOG.md`.
- A new share image (`public/og.png`) and README pictures (`docs/readme/`), rendered from the built site
  with `npm run og`.
- Tag `v1.0.0`: not pushed. GitHub refused tag and repository-settings writes from the cloud session,
  so the owner creates the release, the About box, the topics and the social preview by hand.

## 2026-11-30: First deploy, checked against the real internet

The owner imported `VinitRami/LinkEye` into Vercel: `https://link-eye-rosy.vercel.app/`.

Checked live from this session (requests to the deploy only; the resolver on Vercel did the fetching):
- Every security header from `vercel.json` is served: CSP, nosniff, no-referrer, Permissions-Policy, COOP,
  HSTS.
- 11 real addresses came out as expected, each check in about a second: gov.uk, royalmail.com, nhs.uk,
  bbc.co.uk (two redirects), login.microsoftonline.com, hsbc.co.uk, amazon.co.uk, paypal.com, evri.com and
  apple.com look safe, with real registration ages from RDAP; `bit.ly/` is Be careful for the shortener.
- The SSRF guard holds on Vercel: the metadata address, `localhost` and `2130706433` are refused without a
  request.
- A brand decoy and a look-alike on reserved `.example` addresses are Likely scam.

Bug found: `http://1.1.1.1/verify` came out as Looks safe. The bare-IP, brand-address and look-alike checks
looked only at the last stop, so a scam address that bounces a checker on to a clean site passed. Fixed
test-first: those checks now look at the address the message shows as well (`docs/SPEC.md`). Four new
tests, three of which failed before the fix; 200 unit tests and the 99 SSRF tests pass.

Not checked yet: live phishing links from a public feed; the custom domain.

## 2026-11-30: README result picture matches the real verdict

The README's `docs/readme/result.png` came from a hand-written example that marked the domain age as a red
flag, so it showed "2 red flags". LinkEye's real verdict code gives that route 1 red flag (the brand
address) and two warnings. `scripts/render-og.mjs` now builds its example with the real `buildResult`, so
the pictures can't drift from what the site says. `npm run og` re-rendered only `result.png`; the other
three pictures came out byte for byte the same.

## 2026-12-01: Two false alarms found on the live site, fixed

The owner checked their own sites (vinitrami.co.in, linkeye, phishhawk, aperture): every one came back
"Be careful" with one reason, "The website is only 1 month old." The registry (RDAP) says vinitrami.co.in
was registered 42 days ago, so the fact was right but the verdict was not: a few months old is normal for an
honest new site. A live run of big UK sites found a second one: `http://tesco.com` answered our check with a
403 on plain http and was called "not encrypted", although no page was served.

- A domain 30 to 180 days old is now context: it joins the reasons only next to another sign, and on its own
  the age is shown in the counters. Under 30 days is still a strong sign.
- "The last page isn't encrypted" now needs a page that was actually served (status under 400).
- New tests: the owner's five sites at 42 days old look safe; the Tesco 403 case looks safe; guard tests
  keep the age warning next to a shortener and the http warning for a real http page. Both bugs' tests
  failed before the fix.

Checked at the same time and found correct: big UK sites reached over `http://` (Nationwide, YouTube,
GOV.UK, HSBC, Amazon) take 3 same-site hops and look safe. `intelpulse.vinitrami.co.in` did not answer from
Vercel (unreachable), which is reported as it is.

## 2026-12-01: URLhaus added (D-011)

The owner made an abuse.ch account. LinkEye now asks URLhaus about each stop on the route and calls a
link a likely scam when URLhaus lists that exact link as spreading malware right now.

- `server/urlhaus.ts` sends only host names; the exact match happens on our server. Wired in
  `api/inspect.ts` from `URLHAUS_AUTH_KEY`; it runs alongside the domain-age lookup, inside the same 8 s.
- Tests first (they failed before the code): only the host is sent, with the `Auth-Key` header; only
  `online` entries count; one call per host; no key means no call; every failure means "not checked";
  private and non-web stops are never sent; a URLhaus failure leaves the check standing.
- Live call from this session, real API, host names only: an online link on github.com was found;
  github.com's home page, example.com (offline test entry) and linkeye.vinitrami.co.in were not. Three
  hosts took 1.09 s.
- About, Privacy, the FAQ, README and SPEC now say what URLhaus covers (malware, not phishing) and what is
  sent (host names only).

## 2026-12-01: "What we checked", message signs and more brands (D-012)

- Brands: 8 added (TfL/ULEZ, Dartford Crossing, Post Office, Tesco/Clubcard, Vodafone, EE, O2, BT). Ten
  new scam patterns failed before the change; 13 real and honest addresses (including dartford.gov.uk and
  start-ups.example) stay safe. Fixed: a decoy of `tfl.gov.uk` read as HMRC.
- "What we checked": seven rows per result with source and state; registration day from RDAP; URLhaus
  "not checked" kept apart from "not listed"; check time shown in the visitor's time.
- Message signs: five kinds, links taken out first, never part of the verdict.
- Fixed in review: a link that ends on `tel:` or another non-web address said "It got as far as ." with
  no name; it now names, and ages, the last website it reached.
- Tests: unit 261 (was 223), SSRF 99, e2e 51 (one new test for both blocks), build OK, contrast OK, lint
  23 old warnings. Screenshots at 390 and 1280 px looked right; AccessLint on localhost found nothing in the new
  blocks.

## 2026-12-02: Installable, Android share target, Lighthouse 100 on mobile (D-013)

- Lighthouse 13.6.0, mobile, local production build with the production CSP:

  | Page | Before (Perf / A11y / BP / SEO) | After |
  |---|---|---|
  | Home | 78 / 100 / 100 / 91 (layout shift 0.592) | 100 / 100 / 100 / 100 (layout shift 0) |
  | About | 99 / 100 / 100 / 91 | 100 / 100 / 100 / 100 |
  | Privacy | 100 / 100 / 100 / 91 | 100 / 100 / 100 / 100 |

  Layout shift measured in Chromium at 320, 390, 412, 768 and 1440 px: 0.000 on every page after the fixes.
- Installable: Chromium reports no installability errors; the service worker controls the page; no console
  errors. New e2e tests: the manifest and its icons, and a POST share that is checked and leaves nothing behind.
- Still open before launch: the owner's real-phone checklist below, and Lighthouse on the live site after this
  deploys.

### Real-phone checklist (owner, before launch)

Android, Chrome:
1. Open https://linkeye.vinitrami.co.in. The headline animates and nothing below it jumps.
2. Paste `Royal Mail: pay the £1.45 fee within 24 hours https://bit.ly/x`, tap Check. The route plays, the
   verdict shows, "In the message" lists two signs and "What we checked" lists seven rows.
3. Tap Copy link, then paste somewhere: the address is copied.
4. QR: tap the QR button and pick a photo of a QR code. It reads on the phone and checks the link.
5. Chrome menu, Install app (or Add to home screen). The LinkEye icon (blue, white ring, yellow dot) appears.
6. In Messages, long-press a text with a link, Share, pick LinkEye. LinkEye opens and checks that text.
7. With LinkEye open, turn on aeroplane mode: a banner says you're offline. (Opening the installed app
   while offline shows Chrome's own offline page: LinkEye needs the network to check anything.)

iPhone, Safari: steps 1 to 4, then Share, Add to Home Screen (the icon appears; sharing into LinkEye is not
possible on iPhone, which the FAQ says).

Report anything that looks wrong with a screenshot.

## 2026-12-03: Real phones passed; pre-launch audit

- The owner ran the real-phone checklist above on their phones and reported everything working
  (2026-12-03). With Lighthouse and the share target already verified live, the three launch conditions
  are met.
- Lighthouse on the live site after PR 10 (mobile): about and privacy 100 in all four categories; home 100
  in two runs of three (one run 97, total blocking time varies with the test machine's CPU). Layout shift 0.
  A share POST on the live site was answered by the service worker (`fromServiceWorker`), never by Vercel.
- `ponytail-audit` before launch: healthy, nothing blocking. Fixed here: a test for the rate limiter and
  for the 429 answer; the RDAP bootstrap list is now downloaded once even when three links are checked at
  once on a fresh instance (and a failed download is retried); the unused "tracking" stop type is removed.
  Left as it is, by the owner's choice: 20 checks per address in 10 minutes. Phones behind one shared
  mobile-network address (carrier-grade NAT) share that allowance.

## 2026-12-03: SEO fixes

From an SEO audit of the live build (SearchFit checklist, Lighthouse 12.8): no canonical or og:url on any page, no
sitemap, no structured data, About and Privacy without a link preview, no 404 page, and short About/Privacy titles.

- Each page: canonical and og:url to its own address, og:site_name; About and Privacy get the full Open Graph and
  Twitter set (same og.png). Titles 41-48 characters, descriptions 101-153.
- `public/sitemap.xml` with the three pages; `robots.txt` names it.
- Home: WebSite JSON-LD with the maker. A data block, so the CSP is unchanged and nothing runs.
- `404.html` built by Vite (Vercel serves it for unknown addresses), `noindex`, same header and footer.
- Footer: "Made by Vinit Rami" links to www.vinitrami.co.in.
- `tests/unit/seo.test.ts` (13 tests) holds all of it. typecheck, lint, 278 unit tests, contrast, build and 53 e2e
  tests pass.

## 2026-12-25: Accuracy, measured on real addresses (D-014)

- Found on the live site: a scam link wrapped in Google, Facebook, YouTube, Outlook or LinkedIn looked safe (6 of 6);
  `www.vehicle-tax.service.gov.uk` was called free hosting; `delfi.ee` was "using the name EE"; a dead shortener looked
  safe.
- Rules rewritten on 17,738 phishing hosts and scored on 8,289 others: "Likely scam" 0.88% to 6.07%, any warning 85.87%
  to 88.30%. False warnings on popular `.uk` sites 1.14% to 0.23%, on Chrome's top 100,000 2.33% to 1.26%.
- Reviewing the new rules as an attacker found two holes before release (a real address added to a scam link; a scam that
  bounces checkers to the real site). Both closed, each with tests.
- Checks: unit 349, SSRF 101, e2e 53, contrast and build pass; lint has the 23 old warnings. Worst-case parsing 3 ms.

## 2026-12-25: Live phishing lists, what to do now, messages without a link (D-015)

- The accuracy PR (#13) is live. Re-checked there: 5 of 6 wrapped scam links are now "Likely scam". Facebook still came
  back "Looks safe", because it sends a server without a login to its own login page. Fixed here, with the recorded
  answer as a test. `delfi.ee`, `halifax-intermediaries.co.uk` and `royalmail.com` look safe; a dead `is.gd` link says
  be careful.
- Every stop is checked against Cloudflare 1.1.1.2 and Quad9 during the check. On 187 live phishing sites up to 2 days
  old, "Likely scam" went from 4.3% to 73.3% and any warning from 82.9% to 96.8%; 2 of 1,094 honest sites got a
  "Be careful". Limits of that number are in `docs/ACCURACY.md`.
- "What to do now" under every verdict; a message with no link gets its signs and steps instead of an error; three new
  message signs. `tldts` 7.6.6 for the newer Public Suffix List: the accuracy numbers did not move.
- Review found two more faults, both fixed with tests: an empty result after a message then plain text, and "couldn't
  check" said of a bare number that has no name to ask about.
- Checks: unit 371, SSRF 101, e2e 60, contrast and build pass; lint has the 23 old warnings.
- Quad9 from Vercel itself: checked on the live site after the release. It answers, and blocks its own test address.

## 2026-12-25: "What we checked" says something about this link

- The owner said the report's answers were blank. On the live site BBC, GitHub and Flipkart got six of eight lines word
  for word the same, because a clean check only said that nothing was found.
- Each line now names the website and what is known about it, from answers the server already received: the registrar
  (RDAP), malware links ever recorded on the host (URLhaus), the ending, the last answer, and the certificate's issuer
  and last day. Nothing new is sent anywhere. The verdict rules did not change, and the accuracy numbers did not move.
- https is now a fact (blue), not "No problem found" (green): scam websites have certificates too.
- Fixed on the way: an address with look-alike letters was told "no mixed alphabets" on the Address line; a malware
  answer about other hosts only was read as an answer about this one. Both have tests.
- Ponytail review: no new dependency, option or request; the layout is untouched.
- Checks: unit 378, SSRF 101, e2e 60, contrast and build pass; lint has the 23 old warnings. The certificate was read
  over a real TLS connection to a local server; an untrusted one is still refused.

## 2026-12-26: The form no longer leaks the pasted text

- PR 16 is live. Checked there on six real websites: every line names the site, with the real registrar and the real
  certificate; scam links inside Google, Facebook and Instagram links are still "Likely scam".
- Found during that check: with the page's script blocked, "Check link" sent the form by itself and put the pasted text
  in the address (`/?input=...`), so in the browser's history and possibly the host's request logs. It had been so
  since 2026-11-29, and a tap on a slow phone before the script arrived did the same.
- Fix: the box has no `name` and the form is `method="dialog"`. The new e2e test failed before it and passes after. The
  Android share was already safe (a POST that stays on the phone). Tested in Chromium only.
- Ponytail review: two attributes, one test; no new code.
- Checks: unit 378, SSRF 101, e2e 61, contrast and build pass; lint has the 23 old warnings.

## 2026-12-26: Misspelled brand addresses no longer look safe

- PR 17 is live and checked there: with the page's script blocked, "Check link" sends nothing and the text stays.
- The owner found `paypak.com` and `amazom.com` called "Looks safe" while Edge blocked the first, and asked for three
  passes: build, balance, attack (after Brahma, Vishnu and Mahesh).
- Build: misspellings, glued and dashed names, more look-alike letters, 30 more brands. Of the 25 addresses in the
  article the owner sent, 13 looked safe before and 1 does now (`company-executive.com`, which copies no brand).
- Balance: rules written on one half of the real lists, scored once on the other. The first version made about 240 new
  false alarms on 500,000 popular sites; the final one 70, some of them impostors.
- Attack: 29,116 fakes made from the brand list (47% caught before, 93% now), 650,000 random texts without a crash, and
  slow-input tests. It found the worst fault of the day: `аmazon.com` with a Cyrillic first letter was checked as
  `mazon.com`. Fixed with tests, with the other holes in D-016.
- Caught in review: `gmail.hu` and `walmartrewards.ca` had been listed as the brands' own without proof; removed.
- Caught in the second review, by the session that opens the PR: a long name full of "webmail" took seconds, and doubled
  with each one. My speed test had only tried single labels of 63 letters. Fixed, with a test that took 6.2 s before.
- Ponytail review: no new dependency, request or option; the page is untouched.
- Checks: unit 418, SSRF 101, e2e 61, contrast and build pass; `npm audit` finds nothing; lint has 22 old warnings.
