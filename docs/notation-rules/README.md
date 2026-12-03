# CASEMODEL Diagnostic & Notation Rules

CASEMODEL separates **structural validation** (performed on decode/dispatch by Zod schemas and `src/core/validators/structure.ts`, rejecting structural corruption) from **whole-model semantic validation** (performed asynchronously/deterministically by `src/core/validators/check-model.ts`, retaining notation-invalid drafts while surfacing diagnostics in Russian).

Green status (`valid`) is displayed **only** when `checkedRevision === currentRevision` and `issues.length === 0`.

## Rule Index

| Rule ID | Severity | Notation / Scope | `messageKey` | Condition | Source |
| --- | --- | --- | --- | --- | --- |
| `IDEF0-001` | `error` | IDEF0 (`A-0` root) | `idef0.root.context-box-count` | Root context diagram (`A-0`) does not contain exactly `1` box | [`src/core/validators/notation/idef0.ts`](../../src/core/validators/notation/idef0.ts) |
| `IDEF0-002` | `warning` | IDEF0 (non-root) | `idef0.diagram.box-count-range` | Decomposition diagram has fewer than `3` or more than `6` activity boxes | [`src/core/validators/notation/idef0.ts`](../../src/core/validators/notation/idef0.ts) |
| `IDEF0-003` | `error` | IDEF0 segment | `idef0.segment.invalid-source-side` | Segment originates from a box side other than `right` (Output) | [`src/core/validators/notation/idef0.ts`](../../src/core/validators/notation/idef0.ts) |
| `IDEF0-004` | `error` | IDEF0 segment | `idef0.segment.invalid-target-side` | Segment targets a box's `right` side (Outputs cannot enter a box's right edge) | [`src/core/validators/notation/idef0.ts`](../../src/core/validators/notation/idef0.ts) |
| `IDEF0-005` | `warning` | IDEF0 vertex | `idef0.vertex.incomplete` | A `branch` vertex lacks `>= 1` incoming or `>= 2` outgoing segments, or a `join` vertex lacks `>= 2` incoming or `>= 1` outgoing segments | [`src/core/validators/notation/idef0.ts`](../../src/core/validators/notation/idef0.ts) |
| `IDEF0-006` | `warning` | IDEF0 boundary | `idef0.boundary.missing-parent-counterpart` | Child IDEF0 boundary is neither `tunnelAbove: true` nor referenced by a parent decomposition binding | [`src/core/validators/notation/idef0.ts`](../../src/core/validators/notation/idef0.ts) |
| `DFD-001` | `error` | DFD flow | `dfd.flow.external-to-external` | Data flow directly connects two `external` entities without an intermediate process | [`src/core/validators/notation/dfd.ts`](../../src/core/validators/notation/dfd.ts) |
| `DFD-002` | `error` | DFD flow | `dfd.flow.store-to-store` | Data flow directly connects two `store` nodes without an intermediate process | [`src/core/validators/notation/dfd.ts`](../../src/core/validators/notation/dfd.ts) |
| `DFD-003` | `error` | DFD flow | `dfd.flow.external-store` | Data flow directly connects an `external` entity and a `store` | [`src/core/validators/notation/dfd.ts`](../../src/core/validators/notation/dfd.ts) |
| `DFD-004` | `warning` | DFD process | `dfd.process.black-hole` | Process has incoming flow(s) but zero outgoing flows | [`src/core/validators/notation/dfd.ts`](../../src/core/validators/notation/dfd.ts) |
| `DFD-005` | `warning` | DFD process | `dfd.process.miracle` | Process has outgoing flow(s) but zero incoming flows | [`src/core/validators/notation/dfd.ts`](../../src/core/validators/notation/dfd.ts) |
| `DFD-006` | `warning` | DFD data store | `dfd.store.unbalanced-io` | Data store is read-only (no incoming) or write-only (no outgoing) within the diagram | [`src/core/validators/notation/dfd.ts`](../../src/core/validators/notation/dfd.ts) |
| `DFD-007` | `warning` | DFD boundary | `dfd.balance.parent-mismatch` | Child DFD boundary lacks a corresponding non-`tunnelAbove` parent binding | [`src/core/validators/notation/dfd.ts`](../../src/core/validators/notation/dfd.ts) |
| `IDEF3-001` | `error` | IDEF3 UOW | `idef3.uow.direct-branch` | Single UOW box has multiple outgoing or multiple incoming temporal links directly without an intervening junction | [`src/core/validators/notation/idef3.ts`](../../src/core/validators/notation/idef3.ts) |
| `IDEF3-002` | `error` | IDEF3 junction | `idef3.junction.incomplete` | Junction has fan-in `< 1` or fan-out `< 1`, or sits outside valid fan-in/fan-out routing (must be `1 -> >=2` fan-out or `>=2 -> 1` fan-in) | [`src/core/validators/notation/idef3.ts`](../../src/core/validators/notation/idef3.ts) |
| `IDEF3-003` | `warning` | IDEF3 referent | `idef3.referent.unresolved` | Referent node carries an unresolved text target rather than a live model node or diagram link | [`src/core/validators/notation/idef3.ts`](../../src/core/validators/notation/idef3.ts) |
| `MODEL-001` | `warning` | Decomposition binding | `model.binding.pending` / `model.binding.orphan` | Parent flow binding is awaiting manual resolution (`pending`) or lost its target (`orphan`) | [`src/core/validators/check-model.ts`](../../src/core/validators/check-model.ts) |

## Normative References

- **IDEF0:** Р 50.1.028-2001 (Methodology for Functional Modeling IDEF0) / NIST FIPS PUB 183 — ICOM port conventions (`I` Left, `C` Top, `O` Right, `M` Bottom), 3–6 box decomposition heuristic, KIT title block, and tunnel parentheses.
- **DFD:** Gane & Sarson Data Flow Diagram rules — conservation laws forbidding direct External–External, External–Store, and Store–Store transfers without a Process transformation, plus level balancing with parent borders.
- **IDEF3:** KBSI Process Description Capture Method — Unit of Work (UOW) precedence/relational/object links, asynchronous/synchronous AND (`&`), OR (`O`), XOR (`X`) junctions, and Referents.
