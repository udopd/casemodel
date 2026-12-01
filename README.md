# CASEMODEL

A local-first web CASE workbench for IDEF0, DFD and IDEF3 process modeling, with an architectural path to ERwin-style data modeling.

The initial App Router shell defines the Russian editor entry at `/editor/`.

See [the architecture baseline](docs/ARCHITECTURE.md) for confirmed requirements, module boundaries, the domain model, diagnostics, persistence, exports, delivery stages and open technical decisions.

Use [TASKLIST.md](TASKLIST.md) to track the foundation required for parallel feature development and resume work across sessions.

The product interface is Russian. Source code and engineering documentation are English.

## Local verification

Use the Node.js version in `.nvmrc`. Install from the lockfile with `npm ci`. If the lockfile has yet to be generated, run `npm install` with registry access first and retain `package-lock.json`. Install Chromium with `npx playwright install chromium`.

```sh
npm run typecheck
npm run lint
npm run test:unit
npm run build
npm run test:e2e
git diff --check
```

Unit tests run once with Vitest in Node.js. The Playwright smoke test starts a loopback server from the production export in `out/`, opens `/editor/` directly, and checks the Russian heading and locally served Cyrillic Inter. Generate `out/` with the build command before running the smoke test.
