# TASKLIST: Start Parallel Development

Design and rules are in [the architecture baseline](docs/ARCHITECTURE.md), [the Phase 1 contracts](docs/CONTRACTS.md) and [AGENTS.md](AGENTS.md).

## Minimum Shared Preparation

- [x] S0 — Architecture, AGENTS.md and 12 scoped skills are in place.
- [x] S1 — Bootstrap Next.js/React, strict TypeScript, static export, dependencies and layer directories; enforce import boundaries and Russian UI conventions.
- [x] S2 design — Agree v1 identity, ownership, document shape, command/history, check, repository, geometry and scene contracts in `docs/CONTRACTS.md`.
- [x] S2 implementation — Encode the agreed Zod schemas, structural checks, TypeScript contracts and ports. Add the small shared v1 fixture described in the contract handoff.
- [x] S3 — Run typecheck, lint, build, a focused contract unit test and a static-page E2E smoke test through the five required npm commands. No complete modeling workflow is required yet.
- [x] S4 design — Reserve disjoint paths, outcomes, dependencies and acceptance criteria in the [ownership table](docs/CONTRACTS.md#3-ownership-and-integration). The integrator owns common schemas, ports, dependencies and wiring.
- [x] S4 parallel-work gate — Confirm S1, executable S2 and S3 on the actual checkout before releasing the streams.

Do not wait for working persistence, Undo/Redo, decomposition, the router, a complete editor, exports or CI/CD before splitting feature work. Develop them against the agreed interfaces. Keep the full quality gates for integrated features and releases.

## Resume

- Continue from branch `allfusion-bpwin` at baseline commit `6177040`. The branch implements IDEF0, DFD, IDEF3 PFDD and OSTN, FEO, node trees, exposition diagrams, organization charts, model diagnostics, local persistence, reporting, and diagram import and export.
- Added standalone IDEF0, DFD, and IDEF3 process model roots (alongside hybrid decomposition), native BPwin 4.1 PMXML IDEF0 import (`native-xml.ts`, `native-pmxml.ts`), CASEMODEL/BPwin desktop chrome and native toolbar glyphs, ModelMart offline connection notice and toolbar, canvas shortcut context menu, and high-magnification sheet scrollbars.
- Added modern Figma-style UX ergonomics: layout-independent (`event.code`) single-key tool shortcuts (`V`, `R`, `A`/`L`, `T`, `S`, `E`, `D`, `J`, `F`, `I`, `U`, `O`, `K`), live 60fps feedback with live edge re-routing during node/anchor drag, `NodeResizer` resize, arrow label drag, and orthogonal segment drag (1 atomic Undo entry on release), plus `Ctrl+Z`/`Ctrl+Shift+Z`/`Ctrl+Y`, `Ctrl+X/C/V/D/A`, `Ctrl+O`, zoom/fit/grid shortcuts, arrow nudging, `Space`-pan, `Shift+Drag` marquee selection, and a `Shift+?`/`F1` shortcuts reference dialog.
- Verified startup and workbench flows include creating, opening, and reopening local projects across IDEF0/DFD/IDEF3 roots, keyboard navigation in menus, Model Explorer, and canvas context menus, viewport-constrained draggable dialogs, selecting/fitting/scrolling diagram zoom, restoring/maximizing/reopening MDI windows, live direct manipulation with atomic undo/redo, and interactive KIT frame notes. Export renderers still use their previous KIT frame layout.
- Verification on the current changes passed after final code edits with `npm run typecheck`, `npm run lint` (`--max-warnings=0` + `check-boundaries.mjs`), `npm run test:unit` (8 files, 23 tests), `npm run build` (static `out/`), and `npm run test:e2e` (18 Chromium scenarios against `out/`). No full BPwin parity is claimed; native ModelMart server connectivity remains outside the local-first architecture.
- The approved workbench snapshot is recorded on `allfusion-bpwin`. Check Git status and actual files on resume.

Update checked items and the resume notes after each work session. Mark only verified work complete. Keep detailed requirements in the architecture and scoped skills. Starting parallel agents requires the user's instruction.
