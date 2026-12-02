# CASEMODEL

A local-first web CASE workbench for IDEF0, DFD and IDEF3 process modeling, with an architectural path to ERwin-style data modeling.

Current stage: an integrated BPwin-style Russian workbench with IDEF0/DFD/IDEF3 editing, ELK placement, routing, local persistence and exports. The portable S2 contracts and the workbench share one document format. Adapting the existing geometry/export drivers to those ports and full feature/release qualification remain open (see [TASKLIST.md](TASKLIST.md) and [docs/CONTRACTS.md](docs/CONTRACTS.md)).

See [the architecture baseline](docs/ARCHITECTURE.md) for confirmed requirements, module boundaries, the domain model, diagnostics, persistence, exports, delivery stages and open technical decisions.

Use [TASKLIST.md](TASKLIST.md) to track the foundation required for parallel feature development and resume work across sessions.

The product interface is Russian. Source code and engineering documentation are English.

## Local verification

Use the Node.js 24 version in `.nvmrc`. Run `npm ci`, then `npx playwright install chromium` once. Run `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run build`, and `npm run test:e2e` in that order. E2E starts its own static server for `out/`; it does not reuse a development server. Cyrillic fonts are bundled and served from the same origin. CI runs these gates for pull requests and pushes to `dev` and `main`.
