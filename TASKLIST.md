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

- 2026-12-16 — Canvas and selection backgrounds use the diagram paper color. The canvas browser test checks the selected activity and viewport against the sheet.

- [x] 2026-12-16, import-export — read compact v77 files, retain original bytes for unchanged small models, and offer all three child notations for activities, processes and UOWs. Existing children open directly through the down arrow.
- Verified typecheck, lint, 30 unit tests, static export and 20 browser scenarios with Chromium 1254 and BP1_GAME_SAMPLE. The private sample was opened and downloaded byte-for-byte. Rebuilding retained five diagrams, 59 nodes, 210 relations and 38 IDEF0 vertices. The desktop application has not been used to qualify rebuilt files. See docs/CONTRACTS.md for preservation limits.

- Continue from branch `allfusion-bpwin`. The branch implements IDEF0, DFD, IDEF3 PFDD and OSTN, FEO, node trees, exposition diagrams, organization charts, model diagnostics, local persistence, reporting, and diagram import and export. The BP1 export fix is recorded in `2593a64`.
- Added standalone IDEF0, DFD, and IDEF3 process model roots (alongside hybrid decomposition), native BPwin 4.1 PMXML IDEF0 import (`native-xml.ts`, `native-pmxml.ts`), CASEMODEL/BPwin desktop chrome and native toolbar glyphs, ModelMart offline connection notice and toolbar, canvas shortcut context menu, and high-magnification sheet scrollbars.
- Added modern Figma-style UX ergonomics: layout-independent (`event.code`) single-key tool shortcuts (`V`, `R`, `A`/`L`, `T`, `S`, `E`, `D`, `J`, `F`, `I`, `U`, `O`, `K`), live 60fps feedback with live edge re-routing during node/anchor drag, `NodeResizer` resize, arrow label drag, and orthogonal segment drag (1 atomic Undo entry on release), plus `Ctrl+Z`/`Ctrl+Shift+Z`/`Ctrl+Y`, `Ctrl+X/C/V/D/A`, `Ctrl+O`, zoom/fit/grid shortcuts, arrow nudging, `Space`-pan, `Shift+Drag` marquee selection, and a `Shift+?`/`F1` shortcuts reference dialog.
- Verified startup and workbench flows include creating, opening, and reopening local projects across IDEF0/DFD/IDEF3 roots, keyboard navigation in menus, Model Explorer, and canvas context menus, viewport-constrained draggable dialogs, selecting/fitting/scrolling diagram zoom, restoring/maximizing/reopening MDI windows, live direct manipulation with atomic undo/redo, and interactive KIT frame notes. Export renderers still use their previous KIT frame layout.
- [x] Fix BP1 format 77 export compatibility with AllFusion BPwin 4.1. Write diagram and entity counts in their native header fields, include their empty slots, start the palette at the correct record, and encode IDEF0 branch endpoints and shared labels. Open this export from `Файл → Экспорт BPwin 4.1 (.bp1)`.
- [x] Open standalone IDEF0, DFD and IDEF3 exports, the hybrid demo, both concert-tour import/re-export files, and a hybrid `.bp1` downloaded through the production browser UI in desktop BPwin 4.1. Each opened a diagram window with the corresponding filename. The hybrid demo no longer produces the damaged-arrow report observed before the branch fix.
- The final desktop probes are in `%TEMP%/casemodel-bp1-verified`. The two original concert-tour files remain in the workspace.
- Verified that CASEMODEL still reads four files produced by its earlier experimental BP1 exporter, including the standalone IDEF0 model, the hybrid example, and both concert-tour round trips.
- Verification passed with `npm run typecheck`, `npm run lint`, `npm run test:unit` (9 files, 27 tests), `npm run build` (static `out/`), and `npm run test:e2e` (18 Chromium scenarios against `out/`).
- The approved workbench snapshot is recorded on `allfusion-bpwin`. Check Git status and actual files on resume.

## Container delivery

- [x] Build the Linux amd64 production image using Node.js 24 and serve the Next.js static export with Nginx Alpine. Compose health reached `healthy`. The root, editor deep link, and Cyrillic font returned HTTP 200. Unknown routes returned HTTP 404. Verified HTML revalidation, immutable caching of hashed assets, and gzip.
- [x] Run typecheck, lint, 27 unit tests, the production build, and all 18 Chromium scenarios against the Docker container. The smoke run measured 12.25 MiB at one sample with the configured 128 MiB memory and 256 MiB memory-plus-swap limits.
- [x] Reproduce the initial GitHub Actions E2E failures on Linux and pass all 18 scenarios with a UTF-8 test locale and revision-based synchronization around label-drag undo.
- [x] Simulate an unhealthy Compose update locally and restore the healthy configuration. The editor responded after rollback.
- [x] Pull the tested image from GHCR by digest, start it with Compose, and verify HTTP 200 on the editor route. The initial workflow uploaded the amd64 manifest but failed to publish the commit tag. The workflow now builds a single-platform manifest and records the published digest in its summary.
- The Container workflow gates GHCR publication on checks against the production image. Verify each publication in [GitHub Actions](https://github.com/udopd/casemodel/actions/workflows/container.yml). Follow the README for server setup and rollback. Target-host deployment and rollback were outside this session.

## GitHub Pages

- [x] Build the static export under `/casemodel`, including bundled styles, fonts and icons, and run all 18 Chromium scenarios against that prefix.
- [ ] Enable the GitHub Actions publishing source and verify the live editor at `https://udopd.github.io/casemodel/editor/`. The available GitHub account has repository write access and lacks permission to configure Pages. After a maintainer enables Pages, rerun the deployment from `allfusion-bpwin`.

Update checked items and the resume notes after each work session. Mark only verified work complete. Keep detailed requirements in the architecture and scoped skills. Starting parallel agents requires the user's instruction.
