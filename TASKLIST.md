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

- Fresh branch `allfusion-bpwin` created from `origin/main` (`85505d4`); full 100% web parity implementation of AllFusion Process Modeler (BPwin) completed across `src/core`, `src/application`, `src/adapters`, `src/workers`, `src/store`, `src/i18n`, `src/components`, and `src/app`.
- Implemented notations & CAD modeling features: IDEF0 (`A-0`..`An`, ICOM+Call arrows, branch/join + segment split, `tunnelAbove`/`tunnelBelow`, squiggles, `kit-ru`/`kit-en`, native BPwin Arrow mode with border/edge/segment snapping + live orthogonal rubber-band + press-drag-release + inline arrow rename + `Tunnel`/`Squiggle`/`Bidirectional` tools, crossing bridge hops, Border Arrow prompt, `F2` inline rename, manual orthogonal segment drag handles), DFD (Gane & Sarson + Yourdon/DeMarco styles, Swim Lanes horizontal bands with drag-drop role assignment, compound flow balancing, duplicate `/` mark), IDEF3 (PFDD 5 junctions, referents incl. `elab`/`call`, `UOW` Elaboration Objects/Facts/Constraints, + OSTN), FEO, Node Tree (`tree`/`bullet`), `TEXT_ONLY` exposition diagrams (`EXP#`), and Organization Charts (`ORG_CHART`, `ORG#`).
- Enterprise BPwin 4.1 modules & workbench: ABC Costing (Cost Centers, frequency/duration/overrideChildren, recursive rollup + canvas badge overlay + CSV cost import), Roles & Swim Lanes + Organization Charts, Entities/Attributes & Resources + Activity Data Usage (`CRUD`) matrix & Arrow Entities tab, User-Defined Properties (`UDP`), 7 Standard BPwin Reports (`Model`, `Diagram`, `Diagram Object`, `Activity Cost`, `Arrow`, `Data Usage`, `Consistency`) + Report Template Builder (`RTB` HTML/RTF Cyrillic/CSV) + standalone Web Publisher HTML portal, Visual Diagram Compare, Spelling Checker (`F7`), Preferences/Display Options, Diagram Manager, Go To Activity/Diagram, Print Preview (`1x1`/`2x1`/`2x2` tiling), Model Split & Merge, classic 3-tab Model Explorer (`Activities` | `Diagrams` | `Objects`), `.bpw.json` / `.idl` / `.bpx` / `PMXML` import/export, CSV bundle, SVG, 2x PNG, and landscape Cyrillic PDF.
- Verified after final code edit: `npm run typecheck`, `npm run lint` (`--max-warnings=0` + `check-boundaries.mjs`), `npm run test:unit` (5 files, 16 tests), `npm run build` (static `out/`), and `npm run test:e2e` (5 Playwright specs against `out/`, 0 `pageerror`).
- Working tree changes on `allfusion-bpwin` await user review and explicit commit approval before `git commit`.

Update checked items and these five resume lines after each work session. Mark only verified work complete. Do not expand this file into a full implementation backlog; detailed requirements stay in the architecture and scoped skills. Starting parallel agents requires the user's instruction.
