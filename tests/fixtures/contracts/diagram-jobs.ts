import { required } from '../shared/required';
import { JobId, OpenId } from "../../../src/core/schema/common/identity.ts";
import { ProjectDocument } from "../../../src/core/schema/project.ts";
import type { PlacementRequest, RoutingRequest, RoutePaths } from "../../../src/core/ports/geometry.ts";
import type { MeasurementRequest, TextMetrics } from "../../../src/core/ports/measurement.ts";
import type { SceneRequest, SceneSymbols, SymbolShape } from "../../../src/core/ports/scene.ts";
import { makeSharedProjectV1 } from "../shared/project-v1.ts";
// The fixture supplies only sample glyph geometry; production symbol profiles are separate assets.
const box: SymbolShape = {
    viewBox: { x: 0, y: 0, width: 1, height: 1 },
    paths: [{ d: "M0 0H1V1H0Z", paint: "fillAndStroke" }],
};
const arrow: SymbolShape = {
    viewBox: { x: -6, y: -3, width: 6, height: 6 },
    paths: [{ d: "M-6 -3L0 0L-6 3Z", paint: "fill" }],
};
const symbols: SceneSymbols = {
    nodes: { activity: box, process: box, external: box, store: box, uow: box, junction: box, referent: box },
    markers: { segment: arrow, dataFlow: arrow, precedence: arrow, relational: null, objectFlow: arrow },
};
export function makeDiagramJobs() {
    const raw = makeSharedProjectV1();
    const root = required(required(raw.models[0]).diagrams[0]);
    const node = required(root.nodes[0]).id;
    root.relations.push({
        kind: "segment", id: "feedback", network: "network-1", concept: "concept-brief",
        from: { id: "feedback-from", at: { node, side: "left" }, order: 1 },
        to: { id: "feedback-to", at: { node, side: "top" }, order: 0 },
    });
    // The saved waypoint inside the pinned box makes this relation unroutable.
    raw.presentation.relations.feedback = { waypoints: [{ x: 200, y: 145 }] };
    const frozenDoc = ProjectDocument.parse(raw);
    const model = required(frozenDoc.models[0]);
    const diagram = required(model.diagrams[0]);
    const activity = required(diagram.nodes[0]);
    if (activity.kind !== "activity")
        throw new Error("Expected an IDEF0 activity");
    const flow = required(diagram.relations[0]), loop = required(diagram.relations[1]);
    const scope = {
        openId: OpenId.parse("open-1"), projectId: frozenDoc.id,
        modelId: model.id, revision: frozenDoc.revision, diagramId: diagram.id,
    };
    const bounds = { x: 160, y: 120, width: 144, height: 76 };
    const placement: PlacementRequest = {
        job: { ...scope, task: "place", jobId: JobId.parse("place-1") },
        mode: "auto", diagram, currentBounds: { [activity.id]: bounds },
        measuredSizes: { [activity.id]: { width: 140, height: 50 } }, pinned: [activity.id],
        settings: { nodeGap: 24, layerGap: 48 }, seed: 17,
    };
    const routing: RoutingRequest = {
        job: { ...scope, task: "route", jobId: JobId.parse("route-1") },
        fixedBounds: placement.currentBounds,
        endpointPairs: [
            { relationId: flow.id, from: flow.from.id, to: flow.to.id, feedback: false },
            { relationId: loop.id, from: loop.from.id, to: loop.to.id, feedback: true },
        ],
        orderedAnchors: [
            { ...flow.from, point: { x: 160, y: 139 }, outward: "left" },
            { ...loop.from, point: { x: 160, y: 165 }, outward: "left" },
            { ...loop.to, point: { x: 220, y: 120 }, outward: "top" },
            { ...flow.to, point: { x: 800, y: 139 }, outward: "left" },
        ],
        obstacles: [{
                kind: "frame", subject: diagram.id, bounds: { x: 792, y: 0, width: 8, height: 600 },
                terminalEnds: [flow.to.id],
            }],
        waypoints: { [flow.id]: [{ x: 128, y: 139 }], [loop.id]: [{ x: 200, y: 145 }] },
        settings: { clearance: 8, bendPenalty: 10, feedbackLaneGap: 16 }, seed: 17,
    };
    const paths: RoutePaths = {
        [flow.id]: { ok: true, value: [
                { x: 160, y: 139 }, { x: 128, y: 139 }, { x: 128, y: 96 },
                { x: 760, y: 96 }, { x: 760, y: 139 }, { x: 800, y: 139 },
            ] },
        [loop.id]: { ok: false, error: { code: "unroutable", subjects: [loop.id, activity.id] } },
    };
    const measurement: MeasurementRequest = {
        job: placement.job, requestId: 1,
        spec: { text: activity.name, font: "inter-regular", textSize: 13, lineHeight: 18, maxWidth: 136 },
    };
    const metrics: TextMetrics = {
        width: 128, height: 18, lines: [{
                text: activity.name, baseline: { x: 0, y: 14 }, advance: 128,
                inkBounds: { x: -1, y: 3, width: 129, height: 14 },
            }],
    };
    const scene: SceneRequest = {
        job: { ...scope, task: "scene", jobId: JobId.parse("scene-1") }, frozenDoc,
        measurements: [{ spec: measurement.spec, metrics }], routes: paths, symbols,
    };
    return { placement, routing, paths, measurement, metrics, scene };
}
