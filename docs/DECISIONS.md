# Decisions

Every plugin, library and architecture decision lives here, with the version and the date it was
checked. Newest sections go at the bottom.

## D-001: Plugin and skill vetting (Phase 0, step 1)

Checked 2026-11-29.

**Method.** Each candidate was shallow-cloned into its own directory and read: manifests, hooks, MCP
configs, scripts and the network hosts they name. Nothing from these repos was run. Commit dates come
from `git log`.

**Limits.** GitHub's REST API is blocked for this build container by session policy, so star counts and
open-issue counts are **not** recorded. Web search results carry no dates, so "updated in the last 30
days" is only claimed where `git log` confirmed it.

### Results

| Candidate | Source and pin | Licence | Footprint | Decision |
|---|---|---|---|---|
| **claude-code-setup** | `anthropics/claude-plugins-official`, `plugins/claude-code-setup`. v1.0.0, marketplace HEAD `0fbfda5a` (2026-11-25) | Apache-2.0 | One skill. Its own text says it is read-only. No hooks, no MCP, no network calls. | **Install** |
| **egm** (Elephant-Goldfish Model) | `google/elephant-goldfish-model`. v0.1.1, `46933754` (2026-11-25) | Apache-2.0 | 8 skills, 10 agent prompts. No hooks, no MCP, no shell scripts. Hosts appear only as doc links. | **Install** (see note 1) |
| **Agent Reach** | `Panniantong/Agent-Reach`. v1.6.1, `8d9ecc1f` (2026-11-24) | MIT | Reads site cookies from the user's connected browsers. Calls third-party hosts. Installs tools. See note 2. | **Rejected** (owner confirmed 2026-11-29) |
| **Unslop** | Four different projects share the name. See note 3. | various | various | **None for now** (owner chose 2026-11-29) |
| **AccessLint** (newest shortlist) | `AccessLint/skills`, plugin `accesslint` v0.10.3, `e0660d11` (2026-11-29) | Repo has no LICENSE file; `plugin.json` says MIT | 5 skills, no hooks. Bundled MCP runs `npx -y @accesslint/mcp@latest`, which is unpinned. | **Installed** with the MCP pinned to `@accesslint/mcp@0.11.1` (see D-001 install results) |
| **security-guidance** (newest shortlist) | `anthropics/claude-plugins-official`, v2.0.21. 111 commits in the last 30 days, last 2026-11-23 | Apache-2.0 | Hooks on SessionStart, UserPromptSubmit, PostToolUse and Stop. `ensure_agent_sdk.py` runs at session start. The Stop hook sends diffs to `api.anthropic.com` for LLM review. | **Installed** (owner chose 2026-11-29). Spends tokens, see kill switches below |
| **claude-security** (newest shortlist) | `anthropics/claude-plugins-official`, v0.13.1. 5 commits in the last 30 days, last 2026-11-25 | Proprietary, "All rights reserved" | Many hooks plus plugin JS that reads agent prompts, scanned files and Claude Code settings for a "live view". That option is on by default. A hosted-findings skill allows `curl` and `wget`. | **Installed** (owner chose 2026-11-29) with `live_view=false`. Compare against the built-in `security-review` at Phase 5 |

No other security or testing plugin with a confirmed 30-day commit was found. Playwright's own plugin
is not in the official marketplace listing. `frontend-design` and `code-review` show one commit in the
window, but that is the shallow-clone boundary, so their activity is unverified.

### Notes

1. **egm is not a memory plugin.** The owner guessed "long memory vs short memory". It is a design and
   review workflow: an "elephant" session holds project context and drafts the spec, then "goldfish"
   reviewers read the document with no earlier conversation and look for gaps. The manifest says "Not
   an officially supported Google product". Reviews spawn subagents, so they use tokens. Planned use:
   goldfish review of `docs/SPEC.md` and `docs/THREAT-MODEL.md`. For long-term memory across sessions,
   the repo's `docs/PROGRESS.md` and `docs/DECISIONS.md` do the job without another plugin.
2. **Why Agent Reach fails the checklist.**
   - `agent_reach/runtime/session_reuse.py` says: "Use existing connected browsers, then saved Reach
     state, before requesting a human login." It exports site cookies from connected local browsers.
     The owner's rule is no personal cookies or logins.
   - It sends the pages and queries it reads to third parties: `r.jina.ai` (web reader) and
     `mcp.exa.ai` (search). Optional transcription calls `api.groq.com` and `api.openai.com`.
   - It checks `api.github.com` for updates, runs subprocesses, and installs other tools (uv, Node, a
     browser).
   - A public skills registry (ClawHub) flags it for "suspicious patterns". I did not rely on that
     flag; the points above come from the code.
   - There is no setting that turns the login and cookie features off.
   - **Substitute:** the built-in WebSearch and web fetch tools cover "read the live web" for this
     project, with no cookies and no extra hosts.
3. **Unslop candidates.** The owner asked for "an anti-AI-slop plugin or skill for design and writing".
   - `MohamedAbdallah-14/unslop` v0.7.0, `0cf9e9e4` (2026-11-23), MIT. Writing only. Registers
     SessionStart and UserPromptSubmit hooks that run local Node scripts.
   - `0design/unslop-skill` v1.0.3, `12a35cc5` (2026-11-06), MIT AND CC-BY-4.0. Audits UI for AI tells.
     Its `.mcp.json` points to a remote server, `https://oleg.design/unslop/mcp`, which is an unknown
     third-party host. It also has an execute mode that edits code in an isolated worktree.
   - `petems/unsloppify` `a91fae12` (2026-05-16), MIT. Writing skill plus an output style. No hooks or
     MCP. Last commit is six months old.
   - Anthropic Directory entry "unslop" by Jean-Luc Winkler, v1.8.4. Skill only, German and English
     writing. The directory gives no source repo, so it was not vetted.
   - Already covered without any of these: `hallmark` and `design-taste-frontend` (design),
     `humanizer` (writing).

### How installs are pinned

The reviewed checkout is the thing that gets installed. Plugins are installed from the vetted local
clone, so the code running is the code that was read. This record holds the commit SHA, and the SHA is
re-checked before each install. Auto-updating `@latest` entries are not accepted.

### Install results (2026-11-29)

Both installs are at **local scope** in the build container.

- **claude-code-setup**: installed as `claude-code-setup@anthropic-plugin-directory`, version
  `1.0.0-0fbfda5a91f4`. That SHA matches the vetted `0fbfda5a`. A `diff -r` of the installed copy against
  the vetted copy shows every file identical. The installed copy has two extra items, both installer
  metadata: `.claude-directory-proof.json` (a GitHub-signed commit record) and an empty `.in_use`
  directory. The marketplace id `claude-plugins-official` does not exist in this container; the plugin
  comes from the built-in Anthropic Directory instead.
- **egm**: installed as `egm@egm`, version 0.1.1, enabled. The marketplace is a **folder link** to the
  vetted clone, commit `46933754`, so the code running is the code that was read. The clone sits in the
  session scratchpad, which can be cleared. Before relying on it, Phase 2 must make this durable (for
  example by committing a pinned marketplace entry in `.claude/settings.json`).
- Neither plugin is active in the current session. Plugins load when a new session starts.
- **security-guidance**: installed as `security-guidance@anthropic-plugin-directory`, version
  `2.0.21-0fbfda5a91f4`. `diff -r` against the vetted copy is empty, so it is identical.
- **claude-security** and **accesslint**: the Anthropic Directory in this container does not list
  `claude-security`, so both come from a local marketplace, `linkeye-vetted`, at
  `/home/user/.vetted-plugins`. It was built from the vetted clones (SHAs re-checked first).
  - `claude-security` 0.13.1 is a verbatim copy (`diff -r` empty). Installed with
    `--config live_view=false`. The stored value `"live_view": false` was read back from
    `/root/.claude/settings.json`. The plugin code that reads prompts and scanned files returns early when
    that option is false (`hooks/live/register.js` line 305).
  - `accesslint` 0.10.3 differs from the vetted copy in exactly one line of `.mcp.json`:
    `@accesslint/mcp@latest` became `@accesslint/mcp@0.11.1`. That npm version was published
    2026-08-25, is MIT, and none of `@accesslint/mcp`, `chrome`, `cli` or `core` has an install script.
- Owner answers on 2026-11-29: Unslop none for now; Agent Reach rejected; AccessLint, security-guidance
  and claude-security all installed.

### Accepted risks and shortcuts (for `ponytail-debt`)

- **AccessLint transitive dependencies float.** Only the top-level package is pinned. Its own
  dependencies use caret ranges (`@modelcontextprotocol/sdk ^1.12.1`, `zod ^3.24.0`,
  `@puppeteer/browsers ^3.0.4`, `chrome-launcher ^1.2.1`, `chrome-remote-interface ^0.34.0`).
  Fix if it matters: install into a folder with a lockfile and run it with `node` instead of `npx`.
- **AccessLint has no LICENSE file in its plugin repo.** `plugin.json` and the npm packages say MIT.
- **security-guidance installs its SDK unpinned.** Its SessionStart hook runs
  `pip install --upgrade claude-agent-sdk` when the SDK is not importable. In this container it already
  is (0.2.172), so the step does nothing. In a fresh container it would pull the latest first-party
  Anthropic package.
- **security-guidance sends data and spends tokens.** Each Stop-hook review sends changed file paths,
  diff hunks and relevant file contents to `api.anthropic.com`, using the newest Opus by default. Kill
  switches: `SECURITY_GUIDANCE_DISABLE=1` (whole plugin), `ENABLE_STOP_REVIEW=0`,
  `ENABLE_CODE_SECURITY_REVIEW=0`, `ENABLE_COMMIT_REVIEW=0`. This repo is public, so no private code is
  involved, but usage counts against the owner's plan.
- **claude-security is proprietary** ("All rights reserved"). It has network-capable helpers
  (`cloud_token.py`, `session_status.py`) for its hosted-findings feature. They run only when those
  commands are used.
- **egm folder link is fragile.** It points into the session scratchpad. The `linkeye-vetted` folder is
  in the home directory, which is steadier but is still inside this container. Phase 2 must make the
  plugin setup reproducible for a new session, for example documented install commands in
  `docs/SETUP.md` or committed settings.
- **Use scope.** AccessLint and Playwright only run against LinkEye's own pages or localhost, never
  against a phishing URL.

### Open items for the owner

- None for plugins. Open item moved to D-002: the GitHub repo cannot be created from here yet.

## D-002: Build environment findings (Phase 0)

Checked 2026-11-29.

- Node v22.23.5, npm 10.9.9, git 2.43.0, Claude Code 2.1.332 are installed in the build container.
- `gh` is logged in with a `GH_TOKEN` that GitHub rejects as invalid. GitHub's REST API is also blocked
  for this session. Reading public repos with `git clone` works.
- Consequence: the repo `vinitrami-Soc/linkeye` cannot be created or pushed to from here yet. Commits
  are made locally under `ramivinit@gmail.com`, the only email allowed in public.
- Update, same day: the owner created the repo. Push works through the session's GitHub access, and the
  first three commits are on `main`. GitHub reports the repo's canonical name as `vinitrami-Soc/LinkEye`.
  The lowercase URL redirects to it.

## D-003: Frontend stack (Phase 3, design pass)

Checked 2026-11-29 on npm and nodejs.org. Every version is pinned exactly and the lockfile is committed.
`npm audit` reports 0 vulnerabilities.

| Package | Version | Published | Note |
|---|---|---|---|
| vite | 8.3.8 | 2026-11-11 | 8.4.0 is newer but only 3 days old, so it fails the 14-day rule |
| typescript | 7.0.2 | 2026-07-08 | The native compiler. `tsc --noEmit` passes |
| @playwright/test | 1.63.0 | 2026-09-04 | Matches the Chromium build already in the container. 1.65.1 is the latest |
| @types/node | 22.20.7 | | Types for the config files only |
| @fontsource-variable/fraunces | 5.3.0 | 2026-07-19 | OFL-1.1, self-hosted |
| @fontsource-variable/atkinson-hyperlegible-next | 5.3.0 | 2026-07-19 | OFL-1.1, self-hosted |
| @fontsource-variable/atkinson-hyperlegible-mono | 5.3.0 | 2026-07-19 | OFL-1.1, self-hosted |

- **No UI framework.** Plain DOM through two tiny helpers (`h`, `s`) that only ever create text nodes.
  The whole app is 14 KB of JavaScript, so a framework would add more than it saves.
- **Vitest** is not installed yet. 5.1.0 (2026-11-02) is the candidate for Phase 2 unit tests.
- **Node.** Current lines: 24 "Krypton" (LTS), 26 "Lithium" (LTS), 22 "Jod" (maintenance). The container
  runs 22.23.5. `engines` says `>=22.12` for Vite 8. The Vercel Function's runtime gets picked in Phase 2,
  after checking which versions Vercel supports on Hobby.
- **Design system and states:** see `docs/DESIGN.md`.

## D-004: Design skills from the owner's list (Phase 3, second pass)

Checked 2026-11-29. The owner asked for nine skills: Taste, Frontend Design, UX Designer, App Store,
UI UX Pro Max, Theme Factory, Transitions.dev, Canvas Design and Web Artifacts. Five were already
installed. The other four were found, read and pinned the same way as D-001: each repo cloned into its own
directory, every file type listed, network hosts and exec signals searched, nothing run.

| Skill | Source and pin | Licence | Footprint | Decision |
|---|---|---|---|---|
| **Frontend Design** | Anthropic Directory `frontend-design` 1.1.1, `1.1.1-0fbfda5a91f4` (claude-plugins-official) | Apache-2.0 | One SKILL.md, no hooks or scripts. `diff -r` against the vetted copy: identical | Installed (local scope) |
| **UX Designer** | `szilu/ux-designer-skill` `342ccb82` (2026-11-15) | MIT | SKILL.md and 34 reference docs. No scripts; hosts are only doc links | Installed to `~/.claude/skills/ux-designer` from the vetted checkout |
| **Transitions.dev** | `jakubantalik/transitions.dev` `43d4cf88` (2026-11-28) | Transitions.dev licence (custom) | `transitions-dev` and `transitions-polish`: CSS snippets in markdown. No scripts in the skills | Installed to `~/.claude/skills/` from the vetted checkout. Free tier only |
| **App Store Screenshots** | `ParthJadhav/app-store-screenshots` `e889033b` (2026-11-07) | MIT | SKILL.md, a Next.js template, a simulator capture script. Its flow runs `bun install` and a dev server | Installed (inert until used). Template not scaffolded yet |

Notes:

- **Transitions.dev licence.** Free transitions and skills may be used, modified and shipped in personal and
  commercial projects. The library itself may not be redistributed as a competing product. LinkEye uses
  four adapted snippets inside its own stylesheet, each marked with a comment; the skill files are not
  copied into this repo. Paid Pro and Business plans are not used. The repo's last commit is one day old;
  the 14-day rule is about npm packages, and these snippets were read and adapted by hand, not executed.
- **App Store Screenshots** is built for App Store and Google Play listings. LinkEye has neither. Its copy
  rules were used to write `design/install-screenshots.md` for the PWA install sheet. The Next.js editor
  will be scaffolded in the PWA phase, after its dependencies are vetted.
- **UI UX Pro Max** ran its own `scripts/search.py`. Checked first: no network calls, no subprocess, no
  eval. It has to run without `python3 -I` because it imports its own sibling module.
- **Web Artifacts** scaffolds React and shadcn. LinkEye is plain TypeScript, so its bundling idea was used:
  the production build was inlined into one file and published as a private artifact for review.
- How each skill shaped the design, and how conflicts were settled: `docs/DESIGN.md`.

## D-005: Display font

Checked 2026-11-29. Fraunces is dropped. Headings now use Atkinson Hyperlegible Next at 800, so the site
uses one family plus its mono. Reasons: Taste lists Fraunces as the most over-used model serif, Frontend
Design asks for a deliberate face, and Atkinson's purpose (telling confusable letters apart) is LinkEye's
purpose. `@fontsource-variable/fraunces` was uninstalled the same day, so it is out of `package.json` and
the lockfile as well as the build.

## D-006: Engine stack and the backend's dependencies (Phase 2)

Checked 2026-11-30. Each package is pinned to an exact version at least two weeks old, checked for
install scripts (none), and installed with `--ignore-scripts`.

| Package | Version | Licence | Why | Notes |
|---|---|---|---|---|
| `tldts` (+ `tldts-core`) | 7.6.6 (2026-12-06) | MIT | Public Suffix List: the registrable domain | Updated 2026-12-25 for the newer list; 7.6.8 to 7.6.10 are under two weeks old. `tldts` accepts any newer `tldts-core`, so `overrides` in `package.json` pins it too |
| `vitest` | 5.1.0 (2026-11-02) | MIT | Unit tests and the SSRF suite | Installed with `--legacy-peer-deps` because npm 10.9.9 crashes (`reading 'edgesOut'`) on its optional peers. Its one real peer, `vite`, was already installed. `npm ci` from the lockfile works cleanly |
| `@biomejs/biome` | 2.6.8 (2026-11-15) | MIT or Apache-2.0 | `npm run lint` | One binary, no plugins |

Not a dependency on purpose:

- IP ranges use Node's built-in `net.BlockList`, not `ipaddr.js`.
- Requests use `node:http` and `node:https` with a custom `lookup`, not `fetch`, because `fetch` cannot pin
  the checked address for the connection.
- RDAP uses the built-in `fetch` (fixed registry hosts from the IANA bootstrap, redirects refused).

GitHub Actions are pinned by commit: `actions/checkout` v7.0.1 `3d3c42e5aac5ba805825da76410c181273ba90b1`
(2026-07-17), `actions/setup-node` v7.1.0 `949feb2413d6458794dcd2491c4babbbce0c15c1` (2026-10-07).

Threat feeds (URLhaus, Google Web Risk) are not used in v1. Both need an account or a billing account,
which is the owner's call (`docs/RESEARCH.md`).

### Incident: an unvetted package ran through `npx` (2026-11-30)

While installing Biome, the dev install failed, and the next command, `npx biome --version`, found no
local `biome` binary. npx then downloaded and ran a different, unrelated package named `biome` (0.3.3, an
old environment-variable manager) with its dependencies, including `core-js@2`, whose postinstall prints
a donation banner.

What it did, from reading its code: `--version` printed its version; its start-up code created an empty
`~/.biome` folder. Nothing in the repo changed (`git status` showed only the intended `package.json` and
lockfile edits). No credentials are stored in this container's home folder.

Clean-up: deleted its npx cache folder and `~/.biome`.

Rule from now on: never run `npx <name>` for a tool. Use `./node_modules/.bin/<tool>`, an npm script, or
`npx --no-install`, so a missing local package fails instead of fetching one by name.

## D-007: Building the final design (Kinetic Type) into the app

Checked 2026-11-30.

| Package | Version | Licence | Why | Notes |
|---|---|---|---|---|
| `@fontsource-variable/archivo` | 5.3.0 (2026-07-19) | OFL-1.1 | The display face, with the width axis the design animates (`wdth.css`) | Self-hosted |
| `barcode-detector` | 3.2.4 (2026-11-15) | MIT | QR decoding where the browser has no `BarcodeDetector` | Loaded only when someone picks a picture |
| `zxing-wasm` | 3.1.7 (2026-11-15, exact dependency of the above) | MIT | The decoder itself (WebAssembly) | Its default fetches the `.wasm` file from fastly.jsdelivr.net; overridden with `setZXingModuleOverrides` to the copy Vite builds into `dist/assets` |

- Removed: `@fontsource-variable/atkinson-hyperlegible-next` (headings are Archivo now). Atkinson
  Hyperlegible Mono stays for addresses.
- CSP gains `'wasm-unsafe-eval'` for the QR decoder (WebAssembly only, not `eval`).
- `vercel.json` sends the CSP, `nosniff`, `no-referrer`, a closed `Permissions-Policy`, COOP and HSTS.
- Biome: `complexity/noImportantStyles` is off (`biome.jsonc`) because `[hidden]` and the reduced-motion
  block need `!important`.
- The `theme-color` meta tag keeps a hex value (`#2433ff`); meta tags cannot read CSS tokens.
- The old demo build (`?demo=` states) is gone. End-to-end tests now run the production build with the
  API mocked per test.

## D-008: New home for the repository

Decided 2026-11-30.

- The repository moved from `vinitrami-Soc/LinkEye` to `VinitRami/LinkEye`. Vercel is linked to the
  `VinitRami` GitHub account, and a GitHub transfer of the old repository could not be finished.
- The history was copied unchanged: `main` in the new repository starts at the same commit
  (`d658dc6`) as the old one. No force-push, no rewrite.
- The old repository is read-only from now on. The owner can archive it.

## D-009: Function region London (`lhr1`)

Decided 2026-11-30, at the owner's request.

- `vercel.json` sets `"regions": ["lhr1"]`. LinkEye is for people in the UK and mostly checks UK websites,
  some of which redirect by country (for example Amazon). Running in London makes the route LinkEye
  follows the one a UK visitor would get, and the check a little faster.
- Hobby allows one region ([Vercel docs](https://vercel.com/docs/functions/configuring-functions/region),
  checked 2026-11-30). The owner set London in the dashboard and redeployed, but the live API still ran in
  `iad1` (Washington), seen in the `x-vercel-id` header. Writing it in `vercel.json` makes it part of
  every deployment and keeps it in version control. A unit test keeps it.

## D-010: brag (latent-spaces/brag) for the launch film

Decided 2026-11-30, at the owner's request ("/brag use karke video").

- Source: [latent-spaces/brag](https://github.com/latent-spaces/brag), MIT, by Shunit Haviv Hakimi. Pinned to
  commit `06379432a9243c951dfcc051153be18d2d261044` (release 0.6.0, 2026-11-15).
- Vetting: the plugin is two instruction skills, `/brag` and `/brag-slim`. No hooks, MCP servers, agents or
  commands. `/brag` runs Hyperframes through `npx hyperframes` and ships music (ende.app licence) and sound
  effects (Kenney, OpenGameArt); on Opus 5.5 it hands off to `/brag-slim`, which uses only the tools already
  on the machine and must ask before fetching anything.
- Installed: only `skills/brag-slim/SKILL.md`, copied into the session's `~/.claude/skills/brag-slim/`, not
  into this repository. Nothing from the repository was run, and no `npx` was used.
- Output: a 60-second film made outside the repository (local `brag-output/`, never committed). Its
  soundtrack is synthesised in code, so no bundled or third-party audio is used. Brag's 15 to 25 second rule
  gave way to the owner's one-minute brief.
- Higgsfield vocal: quoted at 8.72 credits for 60 seconds with vocals; the account holds 0.05, so it was not
  used. It needs the owner to buy credits first.

## D-011: URLhaus, the first threat feed

Decided 2026-12-01: the owner made an abuse.ch account, accepted its terms and chose URLhaus over Google
Web Risk, which needs a billing account.

- What it covers: links that spread malware. URLhaus does not take phishing pages
  ([API page](https://urlhaus.abuse.ch/api/)), so fake login and payment pages are still caught only by
  LinkEye's own checks. The site says so.
- How it is asked: `POST https://urlhaus-api.abuse.ch/v1/host/` with the form field `host` and the key in
  the `Auth-Key` header (abuse.ch's own client, [lookup_url.py](https://github.com/abusech/URLhaus/blob/master/lookup_url.py),
  and a live call on 2026-12-01). Only each stop's host name is sent, never the link, so the privacy
  promise ("never the full link") still holds; the exact link is matched on our server.
- What counts: an exact link with `url_status: "online"`. A live call on 2026-12-01 found
  `https://example.com/` on the list, offline, tagged "test", so a bare "is on the list" would have
  flagged a harmless page. A match is proof (Likely scam); a failure means "not checked", never a guess.
- Known limit (shortcut in `server/urlhaus.ts`): a host answer holds at most the 100 newest links. On
  2026-12-01 `github.com` had 65,836 and the 100 returned covered about 13 hours, so an older link on a
  very busy host can be missed. The `/v1/url/` lookup would catch it but sends the whole link; that is the
  owner's call.
- Key: Vercel environment variable `URLHAUS_AUTH_KEY` (Production and Preview, marked Sensitive), set by
  the owner. Without it the lookup sends nothing. No new dependency: Node's `fetch`.
- Terms: free for non-commercial use; commercial use may need a Spamhaus subscription
  ([terms](https://abuse.ch/terms-of-use/), checked 2026-11-30). LinkEye is free and non-commercial.

## D-012: Better explanations: "What we checked", message signs, more UK brands

Decided 2026-12-01: the owner picked these three from a list of options (the others, Google Web Risk and
following `<meta refresh>`, were not chosen).

- **What we checked.** Each result now lists every check with what it found, its source and a state
  (`ok`, `info`, `warn`, `danger`, `unknown`). "No red flags found" comes with its evidence, and a check that
  couldn't run says "Not checked" instead of passing quietly. The RDAP lookup now returns the registration
  day as well as the age, so the list can say "20 October 2026, 42 days ago"; URLhaus now says when it
  couldn't be asked (`null`) instead of looking like "not listed". The response carries `checkedAt`, shown
  as "Checked live at 13:08 on 1 December 2026" in the visitor's own time. Dates are written by the server
  in one fixed English form.
- **Signs in the message.** Five pressure tricks (rushing, a small fee, a threat, asking for details,
  unexpected money) are read from the pasted words with the links taken out. They never change a link's
  verdict, since honest texts can use the same words. Rules are plain regular expressions; the worst
  2,000-character inputs run in under 50 ms (checked with a test on 2026-12-01).
- **More brands (34).** Sources, read 2026-12-01: Which? warnings on TfL and ULEZ texts and on cloned Post
  Office sites; National Trading Standards on copycat Dartford Crossing sites; a 2026 Tesco Clubcard points
  text campaign; a Bridewell FOI study (2023 to June 2025) ranking parcel, banking, mobile network and
  telecoms brands as the most impersonated. Real addresses were checked against each brand's own pages
  (vodafone.co.uk, ee.co.uk, bt.com, tescobank.com, postoffice.co.uk, o2.co.uk, virginmediao2.co.uk,
  tfl.gov.uk; the Dartford Crossing is paid only on GOV.UK). Three and Sky are left out (everyday words),
  and so is "Dartford" alone (a town), because they would flag honest sites; UPS is left out because
  "ups" is a common word part ("start-ups").
- **Bug found on the way.** A brand-address decoy named the first brand with a matching address, so
  `tfl.gov.uk.pay-fine.example` read as HMRC. It now names the brand whose address it copies most exactly,
  and GOV.UK comes before HMRC for a plain `gov.uk` copy.
- **Design.** The two new result blocks reuse the Kinetic Type pieces (3 px black borders, the tint card of
  the reasons, the heading of "Other links"), take every colour from tokens, and write each state out in
  words so it never rests on colour alone. Checked at 390 and 1280 px; AccessLint on the rendered result
  (localhost) found nothing in the new blocks.

## D-013: Installable app, Android share target, and the Lighthouse fixes

Decided 2026-12-02: the owner asked for the three items left in PROGRESS (a real-phone test, Lighthouse, and
sharing a text to LinkEye on Android) to be done before the Product Hunt launch, since most visitors will be
on a phone.

- **Installable.** `public/manifest.webmanifest` (name, `start_url` and `scope` `/`, `display: standalone`,
  icons 192, 512 and a 512 maskable) and `public/sw.js`. The icons are rendered from `public/favicon.svg` by
  `npm run icons`, so the home-screen icon is the favicon's mark. The manifest has no colours of its own (the
  raw-colour rule); the page's `theme-color` meta still colours the browser bar. Chromium's own
  `Page.getInstallabilityErrors` returned none on the production build (2026-12-02).
- **Share target, POST not GET.** RESEARCH.md planned a `GET` share target, which would put the shared message
  in the page's web address, where Vercel's request logs could keep it. It is a `POST` to `/share/` instead,
  answered inside the phone by the service worker: the text goes into Cache Storage, the worker opens
  `/#shared`, and the page reads it, deletes it and checks it. Android sends links in `text` (its share sheet
  has no url field: [Chrome docs](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target)),
  so title, text and url are joined, without repeats, and cut at 2,000 characters. iPhones don't support web
  share targets, so the FAQ tells iPhone users to paste. The worker handles only that one POST; it caches
  nothing else and the site does not work offline (it needs the network to check anything).
- **CSP.** `manifest-src 'self'` and `worker-src 'self'` added, in `vercel.json` and the preview server;
  without `manifest-src`, `default-src 'none'` blocks the manifest.
- **Lighthouse.** `lighthouse@13.6.0` (Google's own tool, npm, checked 2026-12-02), installed in a scratch
  folder with `--ignore-scripts`, not added to the project. Mobile defaults, headless Chromium, run only
  against LinkEye's own pages. Before: home Performance 78 (layout shift 0.592), SEO 91 on all pages
  (`robots.txt` missing). Causes found by measuring each frame: the headline widened on the font's width axis
  and re-wrapped (the page below moved 79 px); the loupe line jumped from 16 px to its fitted size; the lens
  moved with `left`; fonts swapped in late. Fixes: `scaleX` instead of `font-stretch`, the loupe line hidden
  until it is sized, the lens moved with `translate`, the two first-screen fonts preloaded, and a
  `robots.txt` that allows everything. The experimental "Agentic Browsing" category (llms.txt, an ARD
  manifest, WebMCP) is "still under development" in Lighthouse's own words and is not acted on.
- **Real phones.** Can't be done from here: the owner runs the checklist in PROGRESS on an Android phone
  (Chrome) and an iPhone (Safari) before launch.

## D-014: Rules chosen by measurement, and hidden links followed

Decided 2026-12-25. The owner asked for improvements without naming any, so the engine was tested the way an
attacker and an ordinary visitor would use it, then on real lists. Method, numbers and limits: `docs/ACCURACY.md`.

- **Links hidden inside links are followed** (`server/hidden.ts`). The same scam link was "Likely scam" bare and
  "Looks safe" in 6 of 6 wrappers on the live site. SANS ISC found redirects in a little over 21% of the phishing it
  analysed in early 2026 ([diary](https://isc.sans.edu/diary/32870)). Only the address is read, the page still is not.
- **Data moved to `server/brands.ts`**: 50 brands (80 since D-016) with the addresses they use, words scams add, open hosts,
  shorteners, endings. The Public Suffix List's private section no longer means "free hosting": it holds
  `service.gov.uk`, so real tax and vehicle services were described as sites anyone can make.
- **"X’s own website"** is said only for domains the brand alone controls, and never changes a verdict.
- **Not used:** popularity as proof of honesty. Copies such as Roblox's name on other countries' endings are in
  Chrome's top million.
- **Data sources:** OpenPhish community feed (non-commercial use) and CrUX top lists, read on 2026-12-25, kept out
  of the repository. No new dependency.
- **A sixth sign in the message:** being told to reply or copy the link so it works, which turns off the iPhone's
  protection against links from strangers
  ([BleepingComputer](https://www.bleepingcomputer.com/news/security/phishing-texts-trick-apple-imessage-users-into-disabling-protection/)).

## D-015: Live phishing lists, what to do now, and messages without a link

Decided 2026-12-25 with the owner, who chose both services and accepted using them under their public terms.

- **Cloudflare 1.1.1.2 and Quad9** (`server/blocklists.ts`): free public DNS services that refuse names they know for
  phishing or malware ([Cloudflare](https://developers.cloudflare.com/1.1.1.1/setup/),
  [Quad9](https://quad9.net/service/threat-blocking/)). No account, key or cost. LinkEye had no phishing list before.
  Terms: [Cloudflare 1.1.1.1](https://developers.cloudflare.com/1.1.1.1/terms-of-use/). They get host names only.
- **Measured first** (`docs/ACCURACY.md`): Cloudflare knew 77% of live phishing up to 2 days old, Quad9 14%, either 84%.
  Together they were wrong about 2 of 1,094 honest sites. Quad9 adds most on sites Cloudflare doesn't host (61% to 77%).
- **One strong sign each**, so one list means "Be careful" and both mean "Likely scam".
- **No new dependency.** Quad9 speaks only HTTP/2, which Node has built in.
- **What to do now** (`server/next.ts`). Sources: 7726 ([NCSC](https://www.ncsc.gov.uk/collection/phishing-scams/what-to-do)),
  159 ([Stop Scams UK](https://stopscamsuk.org.uk/campaign/get-help-now/)), Report Fraud, the new name of Action Fraud
  ([Which?](https://www.which.co.uk/consumer-rights/advice/how-to-report-a-scam-aG3sH5L8tjeP)).
- **Three message signs, and an answer without a link:** family on a new number
  ([Which?](https://www.which.co.uk/news/article/notorious-hi-mum-and-dad-scam-spreads-from-whatsapp-to-text-message-an7N34c0gVbP)),
  moving money to a "safe" account and sharing a code
  ([Santander](https://www.santander.co.uk/personal/support/fraud-and-security/our-top-security-tips)). No verdict is given.
- **Offered and not chosen:** a shorter result on phones, a page about current scams, dark mode.
- **Package dates:** `tldts` and `tldts-core` are both 7.6.6, over two weeks old. The other updates change nothing a
  visitor sees.

## D-016: Misspelled brand names, 30 more brands, and links written in other letters

Decided 2026-12-26. The owner found that `paypak.com` and `amazom.com` got "Looks safe" while Edge blocked the first as
a misspelling of paypal.com, and asked for this kind of address to be built for, balanced and then attacked.

- **Why it happened:** the misspelling rule covered only names of 7 letters or more, to keep false alarms low.
- **A misspelling is one strong sign**, so "Be careful", and "Open anyway" goes away. With a second sign it is "Likely
  scam". Not proof by itself: companies own misspellings of their names, and honest companies sit one letter away.
- **Names of 5 or 6 letters:** only the slips fingers make. "Any letter changed" would have warned about 78 popular
  honest sites (PayPay, tepco, email.com); a doubled, swapped or next-door letter hits 16.
- **30 more brands**, chosen from what phishing addresses in the tuning half imitate, now 80. Each address called a
  brand's own was compared with the brand's main one: name servers and targets (Cloudflare DNS), registrar (Verisign,
  Nominet). Two that could not be shown to be the brand's, `gmail.hu` and `walmartrewards.ca`, were left out.
  `lcloud.in.ua` stays as somebody else's honest service: Ukrainian colleges use it, and they are in Chrome's top million.
- **A worse fault found while attacking:** a bare link starting with a fake letter was read from its first English one,
  so `аmazon.com` (Cyrillic) was checked as `mazon.com` and looked safe. Links are now read whole, invisible characters
  and fancy fonts are undone, and `paypal.com@evil.example/login` is read as a link to `evil.example`.
- **A hole closed:** any `google.` plus two to six letters was trusted to pass people on, `google.top` included. Now only
  the endings Google really uses.
- **Caught in review before release:** the scam-word check was a regex that could read "webmail" as one word or two. The
  new rules also gave it whole addresses, so a made-up 211-character name held the server for 5.7 seconds. It is now a
  loop that looks at each letter once: 10 ms at worst over 4,099 word mixes at full length, and the same answer as the
  regex on 364,901 names. A test with a time limit guards it.
- **Not done:** one letter from names under 5 letters (too many real words), and warning on every address that mentions
  Google or Adobe. A dictionary of misspellings from the web was not needed.
- **No new dependency**, no new request, and the page is unchanged.
