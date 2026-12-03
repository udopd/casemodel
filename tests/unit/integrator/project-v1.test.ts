import { required } from '../../fixtures/shared/required';
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { decodeProject } from "../../../src/core/schema/decode-project.ts";
import { ProjectDocument } from "../../../src/core/schema/project.ts";
import { validateStructure, type StructureIssue } from "../../../src/core/validators/structure.ts";
import { makeSharedProjectV1 } from "../../fixtures/shared/project-v1.ts";
function assertReferenceIssue(raw: unknown, code: StructureIssue["code"], subject: string) {
    assert.deepEqual(decodeProject(raw), {
        ok: false, error: { code: "invalidStructure", phase: "references", issue: { code, subject } },
    });
}
describe("portable project v1", () => {
    it("round trips identities, stable bindings, wrong-side relations and manual geometry", () => {
        const raw = makeSharedProjectV1();
        const decoded = decodeProject(raw);
        if (!decoded.ok)
            throw new Error("Expected a valid shared project");
        assert.deepEqual(decoded.value, raw);
        const serialized: unknown = JSON.parse(JSON.stringify(decoded.value));
        assert.deepEqual(decodeProject(serialized), decoded);
    });
    it("accepts an incomplete diagram and a semantically wrong left-side source", () => {
        const raw = makeSharedProjectV1();
        required(required(raw.models[0]).diagrams[1]).nodes = [];
        delete raw.presentation.nodes["activity-child"];
        const shaped = ProjectDocument.parse(raw);
        assert.deepEqual(validateStructure(shaped), { ok: true, value: undefined });
        assert.deepEqual(required(required(required(shaped.models[0]).diagrams[0]).relations[0]).from.at, {
            node: "activity-root", side: "left",
        });
    });
    it("preserves a DFD flow directly between two stores", () => {
        const raw = makeSharedProjectV1();
        const model = required(raw.models[0]);
        const child = required(model.diagrams[1]);
        const decomposition = required(model.decompositions[0]);
        child.notation = "DFD";
        model.dictionary.push({ kind: "store", id: "store-1", name: "", definition: "" });
        child.nodes = [
            { kind: "store", id: "activity-child", concept: "store-1" },
            { kind: "store", id: "store-child", concept: "store-1" },
        ];
        child.relations = [{
                kind: "dataFlow", id: "data-flow-1", concept: "concept-brief",
                from: { id: "data-from", at: { node: "activity-child", side: "bottom" }, order: 0 },
                to: { id: "data-to", at: { node: "store-child", side: "top" }, order: 0 },
            }];
        raw.presentation.nodes["store-child"] = {
            bounds: { x: 20, y: 150, width: 100, height: 80 }, pinned: false,
        };
        decomposition.policy = "toDfd";
        assert.deepEqual(decodeProject(raw), { ok: true, value: raw });
    });
    it("round trips direct IDEF3 branching without imposing notation rules", () => {
        const raw = makeSharedProjectV1();
        const model = required(raw.models[0]);
        const child = required(model.diagrams[1]);
        child.notation = "IDEF3";
        child.boundaries = [];
        child.nodes = ["activity-child", "uow-second", "uow-third"].map((id) => ({
            id, kind: "uow", name: id, context: "", elaboration: "",
        }));
        child.relations = ["uow-second", "uow-third"].map((id) => ({
            id: `link-${id}`, kind: "precedence", label: "",
            from: { id: `from-${id}`, at: { node: "activity-child", side: "right" }, order: 0 },
            to: { id: `to-${id}`, at: { node: id, side: "left" }, order: 0 },
        }));
        for (const id of ["uow-second", "uow-third"]) {
            raw.presentation.nodes[id] = {
                bounds: { x: 200, y: 100, width: 100, height: 60 }, pinned: false,
            };
        }
        raw.presentation.anchors = {};
        required(model.decompositions[0]).policy = "toIdef3";
        required(model.decompositions[0]).bindings = [{
                id: "binding-1", state: "pending", parent: "end-from", role: "I", order: 0, targets: [],
            }];
        const serialized: unknown = JSON.parse(JSON.stringify(raw));
        assert.deepEqual(decodeProject(serialized), { ok: true, value: raw });
    });
    it("rejects an endpoint referencing a missing node", () => {
        const raw = makeSharedProjectV1();
        required(required(required(raw.models[0]).diagrams[0]).relations[0]).from.at = { node: "missing", side: "left" };
        assertReferenceIssue(raw, "missingReference", "missing");
    });
    it("rejects an endpoint referencing a node outside its own diagram", () => {
        const raw = makeSharedProjectV1();
        required(required(required(raw.models[0]).diagrams[0]).relations[0]).from.at = { node: "activity-child", side: "left" };
        assertReferenceIssue(raw, "missingReference", "activity-child");
    });
    it("rejects duplicate IDs across kinds and duplicate IDs on the two ends of a relation", () => {
        const raw = makeSharedProjectV1();
        const relation = required(required(required(raw.models[0]).diagrams[0]).relations[0]);
        relation.id = raw.id;
        assertReferenceIssue(raw, "duplicateId", raw.id);
        relation.id = "segment-1";
        relation.to.id = relation.from.id;
        assertReferenceIssue(raw, "duplicateId", relation.from.id);
    });
    it("rejects ownership by the wrong notation or arrow network", () => {
        const raw = makeSharedProjectV1();
        const root = required(required(raw.models[0]).diagrams[0]), child = required(required(raw.models[0]).diagrams[1]);
        child.nodes[0] = { id: "activity-child", kind: "junction", op: "xor", intent: "out" };
        assertReferenceIssue(raw, "wrongOwner", "activity-child");
        child.nodes[0] = { id: "activity-child", kind: "activity", name: "" };
        root.networks.push({ id: "network-2", vertices: [{ id: "branch-1", kind: "branch" }] });
        required(root.relations[0]).to.at = { vertex: "branch-1" };
        assertReferenceIssue(raw, "wrongOwner", "branch-1");
    });
    it("rejects a detached diagram, a detached cycle, and a second parent", () => {
        const raw = makeSharedProjectV1();
        const model = required(raw.models[0]);
        const original = required(model.decompositions[0]);
        model.decompositions = [];
        assertReferenceIssue(raw, "invalidHierarchy", "diagram-child");
        model.decompositions.push({
            id: "decomposition-cycle", parentNode: "activity-child", child: "diagram-child", policy: "icom", bindings: [],
        });
        assertReferenceIssue(raw, "invalidHierarchy", "diagram-child");
        model.decompositions.unshift(original);
        assertReferenceIssue(raw, "invalidHierarchy", "decomposition-cycle");
    });
    it("rejects a cycle in declared concept composition", () => {
        const raw = makeSharedProjectV1();
        required(raw.models[0]).dictionary = [
            { id: "concept-brief", kind: "flow", name: "", definition: "", parts: ["concept-part"] },
            { id: "concept-part", kind: "flow", name: "", definition: "", parts: ["concept-brief"] },
        ];
        assertReferenceIssue(raw, "conceptCycle", "concept-brief");
        required(raw.models[0]).dictionary[1] = {
            id: "concept-part", kind: "flow", name: "", definition: "", parts: [],
        };
        assert.ok(decodeProject(raw).ok);
    });
    it("rejects a live binding with stale order or a target outside the child", () => {
        const raw = makeSharedProjectV1();
        const binding = required(required(required(raw.models[0]).decompositions[0]).bindings[0]);
        if (binding.state !== "bound")
            throw new Error("Expected a bound shared binding");
        binding.order = 1;
        assertReferenceIssue(raw, "invalidBinding", "binding-1");
        binding.order = 0;
        binding.targets = [{ boundary: "boundary-root" }];
        assertReferenceIssue(raw, "missingReference", "boundary-root");
    });
    it("rejects invalid geometry and foreign or missing presentation IDs", () => {
        const raw = makeSharedProjectV1();
        const box = raw.presentation.nodes["activity-root"];
        if (!box)
            throw new Error("Expected shared node bounds");
        box.bounds.width = 0;
        const invalidSize = decodeProject(raw);
        assert.equal(!invalidSize.ok && "phase" in invalidSize.error && invalidSize.error.phase, "shape");
        box.bounds.width = 10;
        raw.presentation.endOffsets["end-from"] = 1.01;
        const invalidOffset = decodeProject(raw);
        assert.equal(!invalidOffset.ok && "phase" in invalidOffset.error && invalidOffset.error.phase, "shape");
        raw.presentation.endOffsets = { "segment-1": 0.5 };
        assertReferenceIssue(raw, "wrongOwner", "segment-1");
        raw.presentation.endOffsets = { "missing-end": 0.5 };
        assertReferenceIssue(raw, "missingReference", "missing-end");
        raw.presentation.endOffsets = {};
        delete raw.presentation.nodes["activity-child"];
        assertReferenceIssue(raw, "missingBounds", "activity-child");
    });
    it("rejects unknown versions before validating the rest of the document", () => {
        assert.deepEqual(decodeProject({ format: "casemodel.bpw", schemaVersion: 2 }), {
            ok: false, error: { code: "unsupportedVersion" },
        });
        assert.deepEqual(decodeProject({ format: "foreign", schemaVersion: 2 }), {
            ok: false, error: { code: "unsupportedFormat" },
        });
    });
    it("preserves an explicitly unresolved referent and an orphan's former end", () => {
        const raw = makeSharedProjectV1();
        const model = required(raw.models[0]);
        const child = required(model.diagrams[1]);
        child.notation = "IDEF3";
        child.nodes = [{
                id: "activity-child", kind: "referent", name: "Ссылка", target: { unresolved: "deleted-node" },
            }];
        child.boundaries = [];
        raw.presentation.anchors = {};
        const decomposition = required(model.decompositions[0]);
        decomposition.policy = "toIdef3";
        decomposition.bindings = [{
                id: "binding-1", state: "orphan", formerEnd: "deleted-end", order: 0, role: "I",
                targets: [{ node: "activity-child" }],
            }];
        const serialized: unknown = JSON.parse(JSON.stringify(raw));
        assert.deepEqual(decodeProject(serialized), { ok: true, value: raw });
    });
    it("rejects projection-only fields in persisted records", () => {
        const raw = makeSharedProjectV1();
        const root = required(required(raw.models[0]).diagrams[0]);
        Object.assign(required(root.nodes[0]), { selected: true, position: { x: 0, y: 0 } });
        const result = decodeProject(raw);
        assert.equal(!result.ok && "phase" in result.error && result.error.phase, "shape");
    });
    it("round trips opaque IDs that also name inherited object properties", () => {
        const raw = makeSharedProjectV1();
        const relation = required(required(required(raw.models[0]).diagrams[0]).relations[0]);
        relation.from.id = "__proto__";
        required(required(raw.models[0]).decompositions[0]).bindings[0] = {
            id: "binding-1", state: "bound", parent: "__proto__", role: "I", order: 0,
            targets: [{ boundary: "boundary-child" }],
        };
        const key = "__proto__";
        raw.presentation.endOffsets = { [key]: 0.25 };
        const serialized: unknown = JSON.parse(JSON.stringify(raw));
        assert.deepEqual(decodeProject(serialized), { ok: true, value: raw });
    });
});
