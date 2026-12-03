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

- PR #1 integrated `kirilliusy` (`7740cc7`) with `dev` (`c5a346b` -> `ac1cdb6`): shared portable v1 schema, structural checks, and portable S2 geometry, scene, measurement, job and export contracts (`Workbench*` drivers retained as transitional aliases alongside portable ports; `tsconfig.pure.json` and `eslint --max-warnings=0` enforced).
- Phase 1 feature implementations & 4-phase workbench hardening on branch `kirilliusy`:
  - Core commands & notation: `splitSegment`, `updateNode`, `updateConcept`, `updateDiagram`, `updateModelMeta`, `setTunnel`, `createBoundary`/`updateBoundary`/`moveAnchors`, `reconcileBinding`, `applyAutoLayout`, `replaceDecomposition`, `updateRelation.labelAt`, `promoteBoundariesToAuthored`, atomic `decompose.initialNodes`, `createConcept`, `pasteNodes`, canonical `src/core/layout/kit-frame.ts`; notations IDEF0 (`IDEF0-001..006`), Gane & Sarson DFD (`DFD-001..007`), IDEF3 (`IDEF3-001..003`).
  - Geometry, worker & persistence: visibility-grid orthogonal A* router with corridor lanes outside KIT frame and collision-avoiding `findBestLabelPosition`, `AsyncComputePort` / `LayoutWorkerClient` with crash fallback and stale-reply guard, ELK `layered` adapter, 500 ms debounced LocalStorage autosave, fixed `replaceProject` zundo history clear & backup-slot recovery, and multi-tab `BroadcastChannel` writer lock.
  - Modernized BPwin 4.1 UX & UI: full 8-menu bar (`Файл`, `Правка`, `Вид`, `Диаграмма`, `Словарь`, `Модель`, `Инструменты`, `Справка`), grouped `StandardToolbar` (`src/components/workbench/bpwin/StandardToolbar.tsx`), expanded `ToolboxPalette`, interactive hierarchical `NodeTreeView`, `Ctrl+C`/`Ctrl+V` copy/paste, inline double-click rename, `NodeResizer`, draggable waypoints/labels, right-click menus, and accessible BPwin dialogs (`DecomposeWizardDialog` 0–8, `GoToActivityDialog` `Ctrl+G`, `DiagramManagerDialog`, `ZoomDialog`, `SelectJunctionTypeDialog`, `BorderArrowTunnelDialog`, `ConsistencyReportDialog`, `ModelPropertiesDialog`, `DiagramPropertiesDialog`, `DictionaryEditorDialog`, `ObjectPropertiesDialog`), plus landing `RecentProjectsCard` & import conflict copy/overwrite dialog.
  - Exports & delivery: portable vector SVG, 2x isolated PNG (`html-to-image`), multi-page landscape A4 Cyrillic PDF report (`jsPDF` + `DejaVuSans*.ttf`), unprivileged Docker + Nginx (`Dockerfile`, `deploy/nginx.conf`, `deploy/compose.yml`), `docs/parity-matrix.md`, `docs/notation-rules/README.md`, and CI workflows targeting `[main, dev]`.
- Merge verification scope: typecheck (including `tsconfig.pure.json`), lint (`--max-warnings=0` + layer boundaries), unit tests, Next.js static build, and Chromium Playwright E2E tests (`smoke.spec.ts`, `acceptance.spec.ts`, `bpwin-ux.spec.ts`, `editor.spec.ts`). Separate ERwin data-modeling phase and live cluster deployment/rollback verification remain open.

Update checked items and these five resume lines after each work session. Mark only verified work complete. Do not expand this file into a full implementation backlog; detailed requirements stay in the architecture and scoped skills. Starting parallel agents requires the user's instruction.
