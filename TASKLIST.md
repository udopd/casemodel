# TASKLIST: Start Parallel Development

Design and rules are in [the architecture baseline](docs/ARCHITECTURE.md), [the Phase 1 contracts](docs/CONTRACTS.md) and [AGENTS.md](AGENTS.md).

## Minimum Shared Preparation

- [x] S0 — Architecture, AGENTS.md and 12 scoped skills are in place.
- [ ] S1 — Bootstrap Next.js/React, strict TypeScript, static export, dependencies and layer directories; enforce import boundaries and Russian UI conventions.
- [x] S2 design — Agree v1 identity, ownership, document shape, command/history, check, repository, geometry and scene contracts in `docs/CONTRACTS.md`.
- [ ] S2 implementation — Encode the agreed Zod schemas, structural checks, TypeScript contracts and ports. Add the small shared v1 fixture described in the contract handoff.
- [ ] S3 — Run typecheck, lint, build, a focused contract unit test and a static-page E2E smoke test through the five required npm commands. No complete modeling workflow is required yet.
- [x] S4 design — Reserve disjoint paths, outcomes, dependencies and acceptance criteria in the [ownership table](docs/CONTRACTS.md#3-ownership-and-integration). The integrator owns common schemas, ports, dependencies and wiring.
- [ ] S4 parallel-work gate — Confirm S1, executable S2 and S3 on the actual checkout before releasing the streams.

Do not wait for working persistence, Undo/Redo, decomposition, the router, a complete editor, exports or CI/CD before splitting feature work. Develop them against the agreed interfaces. Keep the full quality gates for integrated features and releases.

## Resume

- The `dev` checkout contains the v1 Zod schema, pure decoder, structural validation, agreed port contracts, and the shared fixture in `tests/fixtures/shared/project-v1.ts`. The fixture preserves a live binding, a wrong-side segment, and manual presentation.
- Complete the S2 contract decisions before releasing dependent streams. Specify the shared shapes for placement sizes, pins, settings and seed, routing endpoint pairs, ordered anchors, obstacles, settings and seed, and scene measurements and symbols. Specify the measurement request, reply and failure behavior. The existing placement, routing and scene signatures require explicit type parameters for these inputs.
- On Node.js 24.18.0, all 37 unit tests, the pure-layer TypeScript check, and `git diff --check` passed. The npm registry returned `EACCES`. The lockfile remains missing, project-wide typecheck reported missing dependencies, ESLint and Next.js were unavailable, and Playwright stopped before navigation because `out/editor/index.html` was missing.
- Resume with npm registry access, install the pinned toolchain and retain `package-lock.json`, then run all five checks with the production build before Playwright and verify the bundled Cyrillic font. The parallel gate stays open until S1, the remaining S2 contracts, and S3 pass.
- Git changes require review and explicit commit approval. Recheck status on resume.

Update checked items and these five resume lines after each work session. Mark only verified work complete. Do not expand this file into a full implementation backlog; detailed requirements stay in the architecture and scoped skills. Starting parallel agents requires the user's instruction.
