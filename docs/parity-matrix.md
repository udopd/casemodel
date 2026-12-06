# BPwin / ERwin Capability Parity Matrix

This matrix records the current scope of **CASEMODEL** against AllFusion Process Modeler (BPwin) and deferred ERwin Data Modeler capabilities, per [ARCHITECTURE.md](./ARCHITECTURE.md) and [CONTRACTS.md](./CONTRACTS.md).

Implementation status below does not certify notation/KIT reference conformance, representative-model performance, or deployment/rollback readiness. Those acceptance checks remain tracked in TASKLIST.md.

## 1. Implemented BPwin Process Modeling Scope (`schemaVersion: 1`)

| Area | Capability | Status | Notes / Implementation |
| --- | --- | --- | --- |
| **IDEF0** | `A-0` context diagram root requirement & single context box | Implemented | Model always starts at `A-0`; root diagnostic `IDEF0-001` |
| **IDEF0** | Activity decomposition hierarchy (`A-0` -> `A0` -> `A1..A6` / `A11..`) | Implemented | Up to multi-level BPwin numbering via `deriveDisplayCodes` |
| **IDEF0** | ICOM roles (`left` Input, `top` Control, `right` Output, `bottom` Mechanism) & call role (`call` boundary) | Implemented | Retained even when notation-invalid; flagged via `IDEF0-003` / `IDEF0-004` |
| **IDEF0** | Branch & Join vertices (`branch` / `join`) and segment splitting | Implemented | Canvas context menu, Inspector panel, and `IDEF0-005` completeness check |
| **IDEF0** | Boundary tunneling (`tunnelAbove`, `tunnelBelow`) | Implemented | Parentheses glyphs on SVG/canvas; `tunnelAbove: true` detaches parent binding |
| **DFD** | Gane & Sarson symbols (Process rounded box, External shaded square with duplicate `/` corner mark, open-right Data Store with ID bar, single/double arrowheads) | Implemented | Child decomposition from IDEF0 via `toDfd` policy |
| **DFD** | Conservation & balance diagnostics (`DFD-001`..`DFD-007`) | Implemented | Illegal direct edges (`error`), black-hole / miracle / store balance (`warning`) |
| **IDEF3** | Units of Work (`uow`), Junctions (`andAsync`, `andSync`, `orAsync`, `orSync`, `xor`), Precedence / Relational / Object Flow links, Referents (`referent`) | Implemented | Child decomposition from IDEF0 via `toIdef3` policy; `IDEF3-001`..`003` |
| **Cross-Notation** | Automatic ICOM border arrow propagation & hybrid decomposition reconciliation | Implemented | `bound`, `pending`, `orphan`, `excluded` binding workflow + decomposition replace/delete |
| **Dictionary** | Shared project-wide flow/object dictionary with search & diagram occurrences | Implemented | Explorer dictionary tab + Inspector assignment |
| **KIT Frame** | Formal R 50.1.028-2001 / FIPS 183 border frame (RU & `kit-en`), `notes` 1–10 pills, lifecycle status, mini-context matrix | Implemented | Shared `src/core/layout/kit-frame.ts` constants across canvas & SVG/PDF |
| **Layout & Routing** | Orthogonal obstacle-avoiding A* router, ELK auto-placement preserving pinned nodes, manual waypoints & label drag, non-overlapping label placement | Implemented | `src/core/layout/bounds.ts`, `src/adapters/layout/elk-placement.ts`, Web Worker client |
| **Persistence** | Browser-local `LocalStorage` save/load, recovery snapshot fallback, multi-tab writer lease lock (`readOnlyMode`), quota handling | Implemented | `src/adapters/persistence/local-storage-repository.ts` |
| **Export & Reports** | `.bpw.json` portable envelope, standalone Cyrillic SVG, 2x PNG (`html-to-image`), multi-page landscape Cyrillic PDF (Node Tree + diagrams + dictionary + diagnostics appendix) | Implemented | `src/core/generators/scene.ts`, `src/adapters/export/browser-exporter.ts` |

## 2. Intentionally Excluded or Deferred Scope

| Area | Feature | Status | Rationale |
| --- | --- | --- | --- |
| **ERwin** | IDEF1X / IE entity-relationship diagrams, keys, normalization, DDL forward/reverse engineering | Deferred (separate phase) | `AGENTS.md` mandates completing BPwin process modeler before ERwin expansion |
| **IDEF0** | Swimlanes / FEO (For Exposition Only) standalone diagram variants | Deferred | Standard decomposition tree (`IDEF0`, `DFD`, `IDEF3`) prioritized for v1 |
| **IDEF3** | Object State Transition Network (OSTN) view | Deferred | Process Flow Description View (`uow`, junctions, referents) implemented |
| **Costing / Simulation** | Activity-Based Costing (ABC) rollups and discrete-event simulation | Deferred | Out of v1 core modeling scope |
| **Backend / Collaboration** | Server-side project storage, CRDT real-time multi-user sync, in-app LLM assistant | Explicitly excluded | Local-first offline browser architecture with zero model-data backend (`AGENTS.md`) |
