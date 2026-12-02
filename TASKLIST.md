# TASKLIST: Start Parallel Development

Design and rules are in [the architecture baseline](docs/ARCHITECTURE.md), [the Phase 1 contracts](docs/CONTRACTS.md) and [AGENTS.md](AGENTS.md).

## Minimum Shared Preparation

- [x] S0 — Architecture, AGENTS.md and 12 scoped skills are in place.
- [x] S1 - Bootstrap Next.js/React, strict TypeScript, static export, dependencies and layer directories; enforce import boundaries and Russian UI conventions.
- [x] S2 design — Agree v1 identity, ownership, document shape, command/history, check, repository, geometry and scene contracts in `docs/CONTRACTS.md`.
- [x] S2 implementation - Encode the agreed Zod schemas, structural checks, TypeScript contracts and ports. Add the small shared v1 fixture described in the contract handoff.
- [x] S3 - Run typecheck, lint, build, a focused contract unit test and a static-page E2E smoke test through the five required npm commands. No complete modeling workflow is required yet.
- [x] S4 design — Reserve disjoint paths, outcomes, dependencies and acceptance criteria in the [ownership table](docs/CONTRACTS.md#3-ownership-and-integration). The integrator owns common schemas, ports, dependencies and wiring.
- [x] S4 parallel-work gate - Confirm S1, executable S2 and S3 on the actual checkout before releasing the streams.

Do not wait for working persistence, Undo/Redo, decomposition, the router, a complete editor, exports or CI/CD before splitting feature work. Develop them against the agreed interfaces. Keep the full quality gates for integrated features and releases.

## Resume

- PR #1 integrates `kirilliusy` at `7740cc7` with `dev` at `c5a346b`. Both decoders share the portable v1 schema and structural checks. The shared fixture, wrong-side arrows, opaque IDs, zero-width strokes and optional KIT template are covered by regressions.
- The portable S2 geometry, scene, measurement, job and export contracts are complete. Existing `Workbench*` drivers still need adaptation before feature acceptance; use the portable ports for new streams. Shared composition files are reserved for the integrator in `docs/CONTRACTS.md`; other streams use the ownership table.
- Integration verification on Node.js 24.18.0: typecheck (including pure layers), lint, 78 unit tests, static build and 11 Chromium E2E tests passed; `git diff --check` passed. Dependencies installed from the lockfile with `npm ci --ignore-scripts --no-audit --no-fund`. E2E used Chromium 1255 and production `out/`, including bundled Cyrillic fonts. This restricted Windows session required stopping its test-server process after the tests so Playwright teardown could finish with exit code 0.
- The foundation gate permits independent feature work, not a release. Remaining qualification includes portable-driver integration, representative 20-diagram coverage, notation/frame reference fixtures, packaged-image checks and deployment/rollback. CI now targets `dev` as well as `main`; remote CI results must be checked separately.
- Integration was verified on 2026-12-02 in an isolated checkout to preserve the original working changes. The user authorized merging PR #1. Recheck GitHub refs and checks before publication/merge; do not overwrite the original checkout's uncommitted TASKLIST.md.

Update checked items and these five resume lines after each work session. Mark only verified work complete. Do not expand this file into a full implementation backlog; detailed requirements stay in the architecture and scoped skills. Starting parallel agents requires the user's instruction.
