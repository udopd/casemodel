# Game development qualification fixtures

Both fixtures use the canonical CASEMODEL portable document v1. The context diagram A-0 contains one A0 activity. Its lifecycle decomposition covers planning, production, testing, release preparation, and support. The deepest branches reach four decomposition steps from the context.

| Notation | Diagrams | Examples |
| --- | ---: | --- |
| IDEF0 | 15 | Lifecycle, technical production, quality checks, packaging and patching |
| DFD | 3 | Market research, nested source verification and support telemetry |
| IDEF3 | 2 | Release preparation and the nested storefront scenario |

Inherited boundaries follow stable end IDs and reuse dictionary concepts. The baseline includes parent and child tunnel markers, an explicit production branch and join, an AND split and merge in the release scenario, a referent to packaging, pinned bounds, a manual route and a Cyrillic KIT frame. The draft changes the source side of the QA sequence, adds a market store-to-store flow, and adds direct execution flow from a release UOW that already has a successor. Both files are structurally importable and have distinct project IDs. The extra IDEF3 link creates a direct branch at the source and a direct merge at the destination, so the validator can report both endpoints.

## Regenerate and verify

Run from the repository root with the repository's Node.js 24 runtime and installed dependencies.

```sh
node tests/fixtures/qualification/generate.mjs
npm run test:unit -- tests/unit/qualification
```

The generator validates both documents through the canonical decoder before writing UTF-8 JSON. The tests compare generated JSON with each checked-in artifact byte for byte and verify a full decode round trip.

The scene integration tests prepare all 20 diagrams in both variants through the S2 scene pipeline and real orthogonal router, with deterministic text measurement doubles. They verify unchanged source documents, complete scene preparation, and junction outlines matching committed node bounds. These checks do not establish browser text fidelity or performance.

## Browser qualification to run separately

- Import both files from the production editor. Record import/open behavior and time to the first usable diagram. Compare diagnostics and check that each intentional violation can be opened from the model-wide status panel.
- Navigate across all 20 diagrams, including the deepest DFD and IDEF3 children. Check node codes, bindings, both tunnel markers, the branch/join, the referent and the Cyrillic frame. Record navigation and interaction timings.
- Move and rename activities, edit descriptions and route waypoints, and undo/redo. Check pinned geometry, dictionary label propagation, history behavior and current-revision validation. Record interaction and retained history memory.
- Save, reload and reopen each project. Compare IDs, binding targets, manual layout and draft links. Record serialized size, two-slot storage headroom, and save/reload times.
- Export JSON, PNG, SVG and PDF. Reimport JSON and inspect the render and report for full framing, legible Cyrillic, diagram order, and draft diagnostics. Record export duration and memory separately.

Use the browser, device and build details alongside observations. The fixture generator, size and round-trip checks provide no browser responsiveness measurement.
