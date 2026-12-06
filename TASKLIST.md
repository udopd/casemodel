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

- [x] S2 driver integration - Connect the existing workbench to the portable geometry, measurement, scene and export ports and verify the integrated workflow.

## Resume

- PR #1 and S2 driver integration are on dev at 1a832f1. PR #2 combines kirilliusy eb0a2d1 with that baseline. Conflict resolution preserves portable S2 geometry, measurements, scenes, frozen exports, and both qualification fixtures; Workbench* interfaces remain removed. Check the PR on GitHub for its current merge status.
- Integrated the BPwin menus, toolbar, dialogs, node tree, copy/paste, direct manipulation, dictionary tools, recent projects, persistence fixes and container hardening. Incremental routing uses S2 requests; worker checks use the canonical whole-model contract with complete identity checks, supersession and failure handling. KIT constants and manual end/label positions are shared with scene generation. Project replacement clears document history atomically.
- Verified the combined snapshot on Node.js 24.18.0 on 2026-12-04: typecheck, lint, 103 unit tests, static build and 20 Chromium E2E scenarios passed. E2E ran against production out/ with Chromium 1255 and two workers; Windows teardown required stopping only the test server after all scenarios passed. Git no-index whitespace checks against the PR head and conflict-marker checks passed. Local Docker verification is unavailable because Docker Engine is not running. CI passed all application gates on 2026-12-06 and exposed a container startup failure. The runtime and smoke test now mount only /tmp, preserving Nginx log symlinks; CI retains startup logs before cleanup. Container acceptance requires the follow-up CI result.
- Preserved both reproducible 20-diagram game-development fixtures and their route/scene regression checks. Browser acceptance additionally covers the existing shared 20-diagram fixture, invalid imports, semantic drafts, quota failures, copy/overwrite, direct editing, BPwin dialogs and exports. These checks are not a full responsiveness or visual-fidelity qualification of both game-development variants.
- Next: complete notation/KIT reference-fixture review, browser qualification of both game-development models, and packaged-image/deployment/rollback acceptance. The parity matrix records implemented capabilities, not certification against every reference rule. Coordinate common schemas, ports and composition files through the integrator.

Update these resume lines after each work session. Mark only verified work complete. Starting parallel agents requires the user's instruction.
