# LinkEye design

Phase 3, second pass. Checked 2026-11-29. Branch `design/frontend-foundation`.

## Design read

An optician's chart for links: plain words, a lens that shows the whole route, and a verdict you can read
without the colour.

Brief (inferred, not asked; the owner can redirect any of it):

- **Audience:** ordinary people in the UK checking a scam text on a phone, many of them over 45. Analysts
  and students are the second group.
- **Use:** paste a link, a whole message or a QR code, then read the route and the verdict.
- **Tone:** utilitarian. Calm, plain-spoken, precise.

Taste skill read: "a consumer safety tool (half landing page, half working instrument) for UK phone users
including older people, with a calm trust-first language, on native CSS and custom tokens." Dials:
variance 5, motion 3, density 4.

## How each design skill was used

The owner asked for nine named skills. Each one did the job it is built for. Where two skills disagreed,
Hallmark won (the owner's rule), and the outcome is listed under "Conflicts".

| Skill | What it did here |
|---|---|
| **Hallmark** | System, macrostructure (Workbench), tokens, the 58-gate slop test, final say on conflicts |
| **Taste** (`design-taste-frontend`) | Design read and dials. Flagged Fraunces, the tagline under the buttons and the empty right column |
| **Frontend Design** (Anthropic) | "Spend boldness in one place": made the address under the lens the signature. Hero opens on a live demo |
| **UX Designer** (szilu) | QR safety rules: show the registrable domain, mute the rest, show punycode. "One dominant element" |
| **UI UX Pro Max** | Design-system query for a security tool: confirmed the palette family and status colours, added "How it works" |
| **Theme Factory** | Custom theme "Optician's Lens" (`design/theme-opticians-lens.md`) for every non-CSS surface |
| **Transitions.dev** | Four transitions: example tabs slide, Copy label swap, result panel reveal, error shake |
| **Canvas Design** | Philosophy "Measured Sight" (`design/canvas-philosophy.md`) and the share image `public/og.png` |
| **App Store Screenshots** | Copy deck for the PWA install sheet (`design/install-screenshots.md`). Its editor runs in the PWA phase |
| **Web Artifacts** | One-file bundle of the real build, published as a private preview for the owner |

Also used: **humanizer** on all copy (no dashes, no rule-of-three filler), **AccessLint** for WCAG 2.2.

## System

| Choice | Pick | Why |
|---|---|---|
| Genre | editorial (Hallmark default) | The page is mostly reading: a verdict, reasons, a route |
| Macrostructure | Workbench | The tool is the page. The example panel is a real component, not a screenshot |
| Nav | N1a, wordmark and two links | There are exactly two other destinations (About, Privacy) |
| Footer | Ft2, one line under a rule | One honest sentence and three links |
| Theme | custom, tuned | The owner asked for an eye and lens motif |

Tokens live in `src/styles/tokens.css`. Every colour and font in the site references a token, and
`npm run contrast` fails if a pair drops below WCAG AA or a colour leaves the sRGB gamut.

### Layout

```
LinkEye                                                    About  Privacy
See where a link goes before you tap it.            (headline, full width)
Paste a link, a text or a QR code. ...              (20 words)
+--------------------------+   +----------------------------------------+
| Paste a link or the ...  |   | Example   [Likely scam|Be careful|Looks safe]
| [ textarea            ]  |   | Sample data, not a live check.         |
| help                     |   | (real result component)                |
| [Check] [Scan QR code]   |   |   It ends up at                        |
+--------------------------+   |   royalmail.com. secure-login.example  |
                               +----------------------------------------+
How LinkEye checks a link:   (1) Follow ---- (2) Inspect ---- (3) Explain
What the verdicts mean:      chart rows, one per verdict
```

On a phone the same order stacks in one column. The form column is sticky on wide screens. After a real
check the panel title changes to "Your result" and the example tabs step aside, so they can't be mistaken
for a filter on the result.

### Colour

Cool near-white paper, deep blue-black ink, one accent: lens teal `oklch(46% 0.09 228)`. Neutrals lean
toward the accent hue. Three verdict tones (green, amber, red), each an ink on a wash. Colour is never the
only signal: every verdict has its own outline (circle, triangle, octagon), its own words, and a
"Serious" or "Warning" prefix for screen readers. Dark mode follows the system setting.

Deviation, on purpose: Hallmark asks for accent chroma of 0.12 or more, but at this hue and lightness sRGB
stops at 0.092. The accent is 0.09 so the screen shows what the token says.

### Type

One family on purpose: **Atkinson Hyperlegible Next** (800 for headings, 400 for text) and **Atkinson
Hyperlegible Mono** for anything a machine wrote: hosts, addresses, HTTP codes, step numbers. The Braille
Institute designed Atkinson to keep easily confused letters apart (`l`, `1`, `I`, `O`, `0`), which is the
job of a site that spots lookalike addresses. Hallmark allows a single-family page when the font is the
design; Taste and Frontend Design both pushed away from the earlier Fraunces display serif. Five sizes
on the whole site. Self-hosted from Fontsource. Dropping Fraunces also removed about 146 KB of fonts.

### The signature: the address under the lens

The registrable domain (eTLD+1) is the part that says who runs a site. LinkEye sets it bold, in mono, with
a highlighter band behind its x-height in the verdict's wash colour. Everything before it is muted, because
anyone can write a brand name there. A plain sentence says it too: "The real website is
secure-login.example. Anything written before it is only a label, and anyone can put a brand name there."
On a phone the muted part sits on its own line so the real domain never breaks in two. The same split runs
through every stop in the trace. This follows Chromium's URL display rules, which the UX Designer skill
cites for QR safety.

### Motion

Automatic: the result panel reveals (12 px rise, cross-blur), stops in the trace settle in 60 ms apart, and
the current ring segment pulses while checking. On a person's action: the example tabs' pill slides, the
Copy link label swaps to "Copied", and an empty submit shakes the box. All of it stops with reduced motion.

The four transitions come from transitions.dev's free tier, adapted, with a comment on each block:

- Tabs: 44 px targets instead of 30 px, `aria-pressed` buttons, spacing on the 4 px scale.
- Easing: Hallmark's cubic-bezier tokens instead of the `ease-in-out` and `ease-out` keywords.
- Error shake: the message stays until the person edits the box. The original fades it after 3 seconds,
  which loses it for slow readers.

## States

Every state opens in the demo build at `/?demo=<name>` (`npm run build:demo`). Demo code is left out of the
production bundle, and a test checks that.

| State | `?demo=` | Notes |
|---|---|---|
| First visit | `empty` | The Likely scam example, with tabs for the other two |
| Invalid input | `invalid` | Message under the box turns into the error, box gets `aria-invalid` and a shake |
| Checking | `checking` | Ring plus "Step 3 of up to 10: host". Stays at least 600 ms so it never flashes |
| Looks safe | `safe` | The only state with "Open anyway" (new tab, `rel="noopener noreferrer"`, a warning) |
| Be careful | `careful` | Reasons ranked, biggest first |
| Likely scam | `scam` | The lens shows the decoy. Ends with what to do |
| Long chain | `long` | First two and last two stops, the middle folded behind "Show 5 more steps" |
| Several links | `multi` | Worst first, worst one open |
| QR result | `qr` | Says the image stayed on the device, and to check the sticker |
| Timeout | `timeout` | Shows the checks that didn't need the site |
| Blocked address | `blocked` | Private network address, not followed |
| Offline | `offline` | Banner at the top, plus the checks that ran on the phone |
| Server error | `server` | Says the problem is on LinkEye's side |
| Preview | `preview` | What a real submit shows until the engine exists |

## Safety rules the UI follows

- No `innerHTML`. All text goes in through text nodes (`src/dom.ts`).
- The destination is text, never a link. "Open anyway" appears only for a full Looks safe result and only
  for `http` or `https`.
- No inline scripts or styles in the page markup (the pill position is set through the CSSOM, which CSP
  allows). The preview server sends the planned CSP and the tests fail on any console error.
- No data: URIs in the site, no third-party hosts, no CDNs.

## Evidence (2026-11-29)

- `npm run typecheck` passes.
- `npm run contrast`: 24 text and UI pairs pass in light and dark; every colour is inside sRGB.
- `npm run test:e2e`: 149 passed. 140 photograph 14 states at 320, 375, 414, 768 and 1440 px in light and
  dark, failing on sideways scroll, wrapped clickable text, touch targets under 44 px, or console errors.
  The other 9 cover the example tabs, the lens split, Copy link and the clipboard, the empty-submit error
  and shake, the preview message, the skip link and focus ring, going offline, the folded long chain, and
  the hero above the fold at 1280 x 800.
- AccessLint (WCAG 2.2) on the live preview: 0 violations on the first visit, `multi`, `invalid`,
  `timeout` and About.
- Hallmark slop test: passes. Fixed along the way: tab spacing off the 4 px scale (gate 24), a
  `max-width` media query (mobile-first rule).
- Production build: 16.9 KB JS and 24.3 KB CSS before gzip (6.5 KB and 6.1 KB gzipped), plus two fonts.
- `npm audit`: 0 vulnerabilities.

## Conflicts between skills, and who won

| Conflict | Outcome |
|---|---|
| Taste bans Fraunces as a default; Hallmark allowed it | Switched to Atkinson, which both accept |
| Taste says never hand-draw SVG icons | Kept the verdict marks: simple geometric shapes, which Taste allows |
| Taste wants real images on landing pages | The page is a tool; a live result component is the visual |
| UI UX Pro Max suggested a bouncy "tactile" style | Rejected: its own anti-pattern list and Hallmark both ban it |
| UI UX Pro Max suggested Google-hosted fonts | Rejected: self-hosting and the CSP |
| Transitions.dev easing keywords and 30 px tabs | Hallmark tokens and 44 px targets |
| App Store Screenshots wants one accented word per headline | Rejected by Hallmark and Frontend Design; the lens band carries emphasis |
| Web Artifacts scaffolds a React app | The real build was bundled into one file instead of rewritten |

## Round three: four animated prototypes (2026-11-30)

The owner did not like the second pass and asked for three or four prototypes with animation, effects
and 3D on buttons, text and everything, using UI UX Pro Max and the other skills. Four were built, each a
full page with the same content (hero, checker, example result, route, how it works) so they compare
fairly. They are private artifacts for now; the owner picks one (or a mix) before any of it reaches
`src/`.

| # | Prototype | Idea | 3D and motion | Link |
|---|---|---|---|---|
| 1 | Glass Lens | An optician's magnifier at night | WebGL glass magnifier (three.js) that really refracts the address and settles on the real domain; 3D press buttons with light sweep; cards that tilt with a cursor glare; words flip up in 3D | [open](https://claude.ai/artifact/XikGTjXndBgMdTFyp8XRqZ) |
| 2 | Clay | Modelling clay, friendly | Clay eyeball whose pupil follows the pointer, blinks and squints at a scam; squishy clay buttons; hops as clay beads that pop in | [open](https://claude.ai/artifact/UMiKQSPK5QezSz5LgzzPew) |
| 3 | X-ray | A radiology reading room | Message as film on a 3D lightbox that leans toward the pointer; scan beam; grease-pencil ring drawn around the link; hops as X-ray films fanned in 3D | [open](https://claude.ai/artifact/PjtH8SxAoyj4QHDakkTkHT) |
| 4 | Kinetic Type | A printer's proof under a loupe | Giant extruded headline that widens on the width axis and leans with the pointer; draggable magnifier over the full address; scam-phrase marquee; verdict letters fall into place | [open](https://claude.ai/artifact/8xk7dNUJDSXiydEn7EQDTi) |

Comparison board with laptop and phone screenshots: [LinkEye prototypes](https://claude.ai/artifact/DRYUNsSge5MfrDsLahhm4t).

How the skills were used this round:

- **UI UX Pro Max:** style search for the four directions. Results used: Liquid Glass and Modern Dark
  Cinema (P1), Claymorphism (P2), Kinetic Typography and Kinetic Brutalism (P4). Its Cyberpunk and HUD
  results (neon cyan on black) were replaced by a radiology lightbox for P3: same "scanner" idea, without
  the neon-on-black look that the artifact design guidance lists as a machine-made trope.
- **Transitions.dev:** 18 staggered text reveal (a different version per prototype), 19 card tilt with
  cursor glare, 12 error shake, 31 matrix dot loader (P3), 04 label swap on Copy link (simplified).
- **Frontend Design and Taste:** one idea per page taken from a real object (lens, clay, lightbox, loupe),
  one large picture that carries it, committed colour.
- **Hallmark:** its calm, low-motion rule is overruled here by the owner's explicit request. Its other
  rules still held: no em dashes, 44 px targets, plain copy, colour never the only signal.
- **humanizer** for copy, **AccessLint** for WCAG 2.2.

Kept from the earlier passes in all four: the address under the lens (registrable domain bold and
highlighted, the rest muted), verdict shapes (octagon for scam), no clickable destination, "Sample data"
labels, a visible error for an empty submit, reduced-motion fallbacks.

Evidence (local, Chromium with SwiftShader WebGL, CDN routed to the identical npm file):

- Each prototype at 1440 x 900, 390 x 844, and 390 x 844 with reduced motion: no sideways scroll, no
  target under 44 px, no wrapped buttons, no console errors, empty submit marks the field, the check flow
  reaches "Your result", WebGL running in P1.
- AccessLint: 0 WCAG 2.2 violations on all four.
- Bugs found and fixed on the way: three.js transmission ignores transparent objects (the glass showed
  nothing until the address plane was made opaque); the real domain broke at its hyphen; the magnifier's
  zoom layer leaked sideways scroll; `transition-duration:.01ms` in the reduced-motion rule made
  `font-size` transition, so the loupe measured the wrong width (now `transition:none`).

Not checked: real phones, Safari and Firefox, WebGL performance on low-end Android.

Production notes, whichever is picked:

- The prototype sources live in the artifacts, not in this repo, because CLAUDE.md allows raw colours and
  fonts only in `src/styles/tokens.css`. The chosen one gets rebuilt on the tokens.
- P1 loads three.js 0.158.0 (the last release with a UMD build) from jsDelivr with an SRI hash, which the
  artifact host needs. Production must self-host it under the `'self'` CSP and should load it only when
  WebGL is available; the page already falls back to plain text without it. The UMD file is about 650 KB
  minified (157 KB gzipped); a tree-shaken module build would be smaller. Check the weight before choosing P1.
- P2, P3 and P4 are CSS and a little JS; no library.
- Fonts come from Google Fonts in the prototypes; production self-hosts from Fontsource as now.

### Owner's pick: Kinetic Type, version 2 (2026-11-30)

The owner chose Kinetic Type and asked to take it further. Version 2 replaced version 1 at the same link
([open](https://claude.ai/artifact/8xk7dNUJDSXiydEn7EQDTi); version 1 stays in the artifact's history).

What version 2 adds:

- **Headline that reacts:** letters rise and widen one by one on load (UI UX Pro Max "char stagger"
  preset, 18 ms apart), then lift, tilt and turn yellow as the cursor passes. The 3D extrusion swings
  away from the cursor like a moving light. On touch, a tap sends a wave through the letters.
  Changed 2026-12-02 (D-013): the letters used to widen on the font's width axis (62% to 125%), which
  re-wrapped the headline while it played and pushed the page down (Lighthouse layout shift 0.59). They now
  keep their final width from the first frame and widen with `scaleX`, so nothing below them moves. The
  magnifier also moves with `translate` instead of `left`.
- **Route tunnel:** a 3D stage where each stop flies at you from the distance over a moving floor grid.
  At the last stop the fake brand part ("royalmail.com.") tips over and turns to an outline, the real
  website gets the yellow highlighter, and a "Likely scam" stamp lands. It plays when first scrolled to,
  on every check, and from a Replay button. This is the address under the lens told as motion.
- **Magnifier:** the ring turns yellow and a "Real website in view" tag appears when the lens sits over
  the real domain; a faint colour fringe at the glass edge.
- **Buttons:** the Check button leans toward the pointer (magnetic, limited to this one focal button as
  UI UX Pro Max advises). Labels roll letter by letter on hover. The readable label stays one text node
  and the rolling letters are a hidden copy, so the accessible name matches what is shown.
- **Counters:** "3 stops", "2 days", "1 brand name" spin one full turn and land (transitions.dev 26,
  simplified).
- **Marquee:** two rows in opposite directions; scrolling faster makes them lean and speed up, then
  settle.
- **How it works:** the three words stretch from condensed to expanded as they scroll into view (CSS
  scroll-driven animation where supported, static elsewhere).
- **Printer's proof details:** registration marks and a colour bar on the hero at laptop width; a giant
  outlined "LinkEye" in the footer whose letters fill yellow under the cursor.
- **Checker:** the help line counts the links in pasted text ("Found 1 link in your text.").

Evidence: the local check passes at 1440 px, 390 px and 390 px with reduced motion (no sideways scroll,
no target under 44 px, no wrapped buttons, no console errors, check flow completes). Screenshots taken
mid-flight confirm the tunnel, the peel and the pointer reaction. AccessLint first found 3 serious
"label does not match visible text" errors on the letter-split buttons; after the fix above, 0 violations
on a fresh tab.

Open items for the real build: scroll-driven stretch needs a check in Safari and Firefox; the pointer
reaction and tunnel need a performance check on a low-end Android phone; everything moves to tokens.

### Final prototype, version 3 (2026-11-30)

The owner asked to remove the tunnel's floor grid, add a real header and footer and a scroll-to-top
button, and fill in How it works and the other sections a real site needs. Version 3 is at the same link
and is the candidate for sign-off before the backend.

- Tunnel: floor grid removed; the stops still fly in from the distance.
- Header: sticky, blue over the hero, then black with a yellow rule once you scroll. Laptop: How it
  works, Verdicts, Privacy, FAQ and a "Check a link" button. Phone: a Menu button (`aria-expanded`,
  Escape closes it and returns focus, picking a link closes it).
- Back to top: appears after one screen, its ring fills with scroll progress, and it moves focus to the
  headline.
- New sections: How it works with what each step checks; What the verdicts mean (circle, triangle,
  octagon, each with what to do); Privacy in four lines plus the GitHub link; Already tapped a scam
  link? (bank, password, 7726); Questions (five native `<details>`, animated where the browser supports
  it).
- Footer: tagline, Site, Trust and Contact columns (only `ramivinit@gmail.com`), the giant wordmark and
  the "second opinion, not a guarantee" line.
- The whole page now sits in one `main` landmark.

Evidence: local check passes at 1440 px, 390 px and 390 px with reduced motion; a click-through test
confirmed the menu, Escape, the FAQ link, the sticky header, the FAQ accordion and back to top; AccessLint
0 violations on a fresh tab. Bugs fixed on the way: the header button showed on phones and was too tall
on laptops (CSS order); the back-to-top button covered the last footer line.

Privacy and FAQ copy states the product rules from CLAUDE.md as promises. Each line must be checked
against the real backend before launch.

## Built into the app (2026-11-30)

The owner signed off version 3 ("exact esa front end chaiye"). It now lives in `index.html`,
`src/styles/tokens.css`, `src/styles/main.css` and `src/*.ts`, wired to `POST /api/inspect`:

- `src/kinetic.ts`: headline, rolling and magnetic buttons, marquee, counters, card tilt, header, menu,
  back to top. `src/loupe.ts`: the magnifier, which shows the real final address after a check.
- `src/result.ts`: draws a real result into the tunnel (one frame per stop, the label part falls away,
  the verdict stamp), the verdict, the counters (stops, website age, red flags), the address, every stop
  and the reasons. Several links get a chooser; errors get a plain notice with Try again.
- While the server works, the tunnel shows the checking state; when the answer arrives, the real route
  is replayed stop by stop. The example stays labelled "Example result" until a real check.
- Changes from the prototype, all required by the CSP or the token rule: no inline styles (classes and
  CSSOM instead), self-hosted fonts, colours from tokens, verdict colours for Be careful and Looks safe
  (the prototype only drew Likely scam), and About and Privacy pages in the same design.

Evidence: 48 Playwright tests (7 states x 4 widths, plus behaviour, plain pages and the QR path) pass
under the production CSP; AccessLint finds 0 violations on the home page, About and Privacy; 22 contrast
pairs pass.

### No sample result (owner, 2026-11-30)

The owner asked for the sample to go. The Royal Mail example result and the "Try a sample text" button are
removed; the result section stays hidden until a real check. The hero magnifier stays as the design's
picture, captioned "A typical scam address" (it is a made-up `.example` address), and shows the visitor's
own link after a check.

## Looking different from the owner's other sites

Aperture is dark, built around a camera, with red and blue accents. LinkEye is light, built around an
optician's chart, with one teal accent. The portfolio and PhishHawk did not resolve from the build
container, so the owner should compare those by eye.

## Shortcuts and open items

- `src/engine.ts` is a stub: a real submit says "Checking isn't switched on yet." The engine is Phase 2.
  The registrable domain will come from the Public Suffix List there; the samples carry it by hand.
- QR decoding is a stub with the same honest message.
- Font fallback metrics are not set yet. Check layout shift in Lighthouse.
- The timeout copy says "8 seconds"; it must match the resolver's real deadline.
- The privacy page describes the planned data flow. Re-check every sentence against the code before launch.
- `og:image` points at the production domain, so share previews only work after launch.
- Not done yet: PWA, share target and install screenshots (copy deck ready), Lighthouse, the `impeccable`
  and `web-design-guidelines` reviews.
