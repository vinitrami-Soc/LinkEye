# LinkEye: rules for Claude Code sessions

LinkEye is a website that shows where a link really goes before anyone clicks it. Paste a link, a scam
text or a QR screenshot, and it shows every redirect hop, the final landing and a plain-English verdict.
Owner: Vinit Rami. Public repo `VinitRami/LinkEye`, MIT. Target domain `linkeye.vinitrami.co.in`.

Work like a senior engineer who is also a security analyst. Plan first, keep the code small, test
everything, and treat every URL a visitor pastes as hostile.

## Hard rules (never break these)

- **Personal data.** The only contact detail allowed anywhere public is `ramivinit@gmail.com`. Never
  publish a phone number, date of birth, home address or any other email. This includes git author
  lines, commit trailers, README, docs, metadata and screenshots.
- **Secrets.** Never ask the owner to paste a key or token in chat. Use the secure credential form
  (`request_credential`) or say exactly where to add it in Vercel. Never commit secrets. `.env*` is
  git-ignored from the first commit.
- **Git.** No force-push, no history rewrites, no destructive commands. Work on a branch, open PRs, keep
  `main` deployable. Merge to `main` only when every check passes. Ask once before the first
  production deploy.
- **Infrastructure.** Do not change the domain's nameservers (they stay with Cloudflare). DNS records,
  the Vercel dashboard and GitHub settings are the owner's to change: give exact click-by-click steps
  and exact record values.
- **No trademark logos** in the repo or on the site. Brand names may appear as plain text in detection
  rules.
- **Untrusted downloads** (datasets, feeds, plugin repos) go in their own new directory. Run any Python
  that reads them with `python3 -I`. Read any script before running it.
- **Malicious URLs.** Never open phishing or malware URLs in a browser, Playwright included. The
  resolver may send HEAD or limited GET requests to them in tests; nothing else.
- **Paid services.** Do not spend money or credits (Higgsfield included) without asking first.
- **Honest reporting.** If a check fails or a step was skipped, say so and show the output. Do not say
  "done" without evidence (`superpowers:verification-before-completion`).
- **Plugins and skills.** Vet before installing (repo, owner, licence, last commit, manifest, hooks,
  network hosts, permissions). Pin to a version or commit SHA. Record the decision in
  `docs/DECISIONS.md`. If a named plugin has no exact match, stop and ask. Never substitute a look-alike.
  Agent Reach was rejected in vetting (it reuses browser cookies); do not install it. Unslop: none.
- **Audit tools.** AccessLint and Playwright run only against LinkEye's own pages or localhost. The
  `security-guidance` plugin sends diffs to `api.anthropic.com` and uses tokens; its kill switches are in
  `docs/DECISIONS.md`.

## Product rules

- It is a website, not a tool. No CLI, desktop app or installer. The only server code is one small
  Vercel Function, `POST /api/inspect`, on the Node.js runtime.
- Submitted URLs are never stored, logged or sent to analytics.
- Never make a destination clickable by default. "Copy link" always; "Open anyway" only for non-flagged
  links, with `rel="noopener noreferrer"` and a warning.
- Never claim certainty. "No red flags found" is not "safe".
- Escape every URL as text. Never use `innerHTML` with user or remote data.
- The redirect follower is an SSRF and open-proxy risk. Follow `docs/THREAT-MODEL.md` and the OWASP SSRF
  Prevention Cheat Sheet. Every SSRF test must pass before any deploy.

## Ponytail principle

Make every change the smallest one that fully solves the task. No speculative abstractions, no
"just in case" options. Run `ponytail-review` on every PR, `ponytail-audit` before launch and
`ponytail-debt` to list shortcuts.

## Workflow

Phases 0 to 7 are in the owner's session prompt: setup and research, spec, plan, design, build (TDD),
verify, launch, improve. Keep a short running log in `docs/PROGRESS.md`. After each phase send the owner
a brief summary with evidence. Reply to the owner in Hinglish, briefly. Code, docs and commit messages
stay in English.

Stop and ask the owner when: a named plugin cannot be found or fails vetting; something would cost
money or need a new account, key or terms acceptance; a DNS, Vercel or GitHub setting has to change;
research shows the architecture is unsafe or impossible on the Hobby plan; a v1 feature is added or
dropped.

## Commands

```
npm ci                # install exactly what the lockfile says
npm run dev           # local dev server; also serves POST /api/inspect from api/inspect.ts
npm run typecheck     # TypeScript, no emit
npm run lint          # Biome
npm test              # unit tests and the SSRF suite (Vitest, no network)
npm run test:ssrf     # the SSRF suite alone; must pass before any deploy
npm run contrast      # WCAG contrast and sRGB gamut for every colour token
npm run build         # production build to dist/
npm run preview       # serves dist/ with the production CSP on port 4173
npm run test:e2e      # builds, serves with the real CSP, runs Playwright with the API mocked
npm run og            # builds, then renders public/og.png and the README pictures in docs/readme/
npm run accuracy -- <phishing.txt> <crux.csv.gz>   # scores the address rules on real lists (docs/ACCURACY.md)
npm run icons         # renders the app icons in public/icons/ from public/favicon.svg
```

Screenshots land in `design/screenshots/` (git-ignored). The final design (Kinetic Type) is recorded in
`docs/DESIGN.md`. Every colour and font comes from `src/styles/tokens.css`; never write a raw colour or font
name anywhere else (the only exceptions are the `theme-color` meta tag and `public/favicon.svg`, which cannot
read CSS; `tests/unit/favicon.test.ts` keeps the favicon's colours equal to the tokens). The API
contract is `docs/SPEC.md`; the safety rules are `docs/THREAT-MODEL.md`.

Design skills: the owner wants Hallmark, Taste, Frontend Design, UX Designer, UI UX Pro Max, Theme
Factory, Transitions.dev, Canvas Design, App Store Screenshots and Web Artifacts used on UI work, each for
its own job. Hallmark wins on conflicts. `docs/DESIGN.md` records what each one decided.

## Where things are

- `docs/DECISIONS.md`: every plugin, library and architecture decision, with versions and dates checked
- `docs/RESEARCH.md`: current-state research and the competitor scan
- `docs/SPEC.md`, `docs/THREAT-MODEL.md`: what v1 does, and the safety rules with their tests
- `docs/ACCURACY.md`: how the rules score on real phishing and honest sites, and how to measure again
- `docs/PROGRESS.md`: running log
