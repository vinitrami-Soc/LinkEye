# Contributing

Thanks for helping. LinkEye is small on purpose: one static site and one Vercel Function.

## Before you start

- Read [`CLAUDE.md`](CLAUDE.md) for the house rules, [`docs/SPEC.md`](docs/SPEC.md) for what LinkEye does and
  [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md) for the safety rules.
- Open an issue first for anything bigger than a small fix.

## Making a change

1. Use Node.js 24 and run `npm ci`.
2. Write the test first. A wrong verdict on a real link becomes a case in `tests/unit/corpus.test.ts`.
3. Keep the change small. Colours and fonts come only from `src/styles/tokens.css`; never use `innerHTML`.
4. Before you open a pull request, all of these must pass:

```bash
npm run typecheck && npm run lint && npm test && npm run contrast && npm run build && npm run test:e2e
```

5. Never paste a live scam or malware link into an issue, a test or a commit. Use `.example` addresses. A
   test of free hosting needs a real shared domain: use an invented name on it (`quiet-garden.pages.dev`).

## Code of conduct

Be kind. See [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
