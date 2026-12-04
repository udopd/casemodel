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

- PR #1 was merged into `dev` at `a0578a1`. The S2 driver and qualification-fixture changes are now integrated in the main `dev` checkout. Both import paths use the canonical v1 document and structural validator. The user authorized a local commit, but this session cannot write `.git/index.lock` and permission escalation was rejected. Changes remain unstaged; resume by reviewing/staging the 39 intended files and creating `udopd__dev__integrate-s2-and-qualification-fixtures__0312` (refresh the date if committing later). No push is authorized.
- The workbench now uses S2 placement, routing, measurement, scene and export requests. Regressions cover full job identity, fixed pins, route coverage and endpoints, bundled-font failures, scene inputs, export scope, frozen snapshots and cancellation. See the [integration map](docs/CONTRACTS.md#workbench-integration-status).
- Verified on Node.js 24.18.0 on 2026-12-03: typecheck, lint, 96 unit tests, static build, 11 Chromium E2E scenarios and `git diff --check` passed. E2E used production `out/` and Chromium 1255; the Windows test-server process needed stopping after all scenarios passed to finish teardown. Review fixed blank raster captures caused by cloned offscreen CSS insets and IDEF3 junction outlines that did not reach their route anchors. Regressions check PNG content at double resolution and junction bounds in both qualification variants.
- Added reproducible baseline and draft game-development models, each with 20 diagrams (15 IDEF0, 3 DFD, 2 IDEF3), canonical round-trip checks and scene preparation for every diagram. Scene integration uses real routing and measurement doubles; browser performance and text fidelity remain separate qualification work. The editor's React Flow projection consumes checked route batches and retains its existing rendering.
- Next: complete notation/KIT reference-fixture review and browser qualification of both 20-diagram models, then packaged-image and deployment/rollback checks. No separate notation-review result was present in the integrated work. Independent streams may continue under the ownership table; shared contracts and composition files still require integrator coordination. This is not release acceptance.

Update checked items and these five resume lines after each work session. Mark only verified work complete. Do not expand this file into a full implementation backlog; detailed requirements stay in the architecture and scoped skills. Starting parallel agents requires the user's instruction.
