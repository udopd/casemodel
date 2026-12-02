import { required } from '../../fixtures/shared/required';
import { describe, expect, expectTypeOf, it } from "vitest";
import { DiagramId, JobId, ModelId, OpenId, ProjectId, RelationId } from "../../../src/core/schema/common/identity.ts";
import type { UInt } from "../../../src/core/schema/common/primitives.ts";
import { hasCompleteRouteBatch, type PlacementPort, type PlacementReply, type RoutingPort, type RoutingReply, } from "../../../src/core/ports/geometry.ts";
import { matchesJob, type DiagramJob, type Job } from "../../../src/core/ports/jobs.ts";
import { matchesMeasurement, type MeasurementPort, type MeasurementReply } from "../../../src/core/ports/measurement.ts";
import type { ProjectRepository } from "../../../src/core/ports/repository.ts";
import type { BuildScene, SceneReply } from "../../../src/core/ports/scene.ts";
import { makeDiagramJobs } from "../../fixtures/contracts/diagram-jobs.ts";
describe("diagram worker contracts", () => {
    it("transports the pinned placement proposal and its full scope", () => {
        const { placement } = makeDiagramJobs();
        const reply: PlacementReply = { job: placement.job, result: { ok: true, value: placement.currentBounds } };
        const wire = structuredClone({ placement, reply });
        expect(wire).toEqual({ placement, reply });
        expect(matchesJob(placement.job, wire.reply.job)).toBe(true);
        expect(wire.placement.diagram.id).toBe(wire.reply.job.diagramId);
        expectTypeOf<Awaited<ReturnType<PlacementPort["place"]>>["job"]>().toEqualTypeOf<DiagramJob<"place">>();
        expectTypeOf<Omit<typeof placement.job, "diagramId">>().not.toMatchTypeOf<typeof placement.job>();
        expectTypeOf<Parameters<ProjectRepository["remove"]>[1]>().toEqualTypeOf<UInt>();
    });
    it("preserves distinct ordered ends on one side, a terminal exemption and a per-relation fault", () => {
        const { routing, paths } = makeDiagramJobs();
        const reply: RoutingReply = { job: routing.job, result: { ok: true, value: paths } };
        const wire = structuredClone({ request: routing, reply });
        const flow = required(wire.request.endpointPairs[0]), feedback = required(wire.request.endpointPairs[1]);
        const first = required(wire.request.orderedAnchors[0]), second = required(wire.request.orderedAnchors[1]);
        expect(first.at).toEqual(second.at);
        expect([first.id, second.id]).toEqual([flow.from, feedback.from]);
        expect(first.id).not.toBe(second.id);
        expect(first.order).toBeLessThan(second.order);
        expect(first.point.y).toBeLessThan(second.point.y);
        expect(feedback.feedback).toBe(true);
        expect(required(wire.request.obstacles[0]).terminalEnds).toEqual([flow.to]);
        expect(wire.reply.job).toEqual(routing.job);
        if (!wire.reply.result.ok)
            throw new Error("Expected a completed route batch");
        const batch = wire.reply.result.value;
        expect(hasCompleteRouteBatch(wire.request.endpointPairs, batch)).toBe(true);
        const path = batch[flow.relationId];
        if (!path?.ok)
            throw new Error("Expected a routed relation");
        expect(path.value).toContainEqual(required(wire.request.waypoints[flow.relationId]?.[0]));
        expect(batch[feedback.relationId]).toMatchObject({ ok: false, error: { code: "unroutable" } });
        expectTypeOf<Awaited<ReturnType<RoutingPort["route"]>>["job"]>().toEqualTypeOf<DiagramJob<"route">>();
    });
    it("rejects incomplete, unexpected and duplicate IDs, including inherited map entries", () => {
        const { routing: { endpointPairs }, paths } = makeDiagramJobs();
        const flow = required(endpointPairs[0]), loop = required(endpointPairs[1]);
        expect(hasCompleteRouteBatch(endpointPairs, { [loop.relationId]: paths[loop.relationId] })).toBe(false);
        expect(hasCompleteRouteBatch([flow], paths)).toBe(false);
        expect(hasCompleteRouteBatch([flow, flow], paths)).toBe(false);
        const toStringPair = { ...flow, relationId: RelationId.parse("toString") };
        expect(hasCompleteRouteBatch([toStringPair], { [loop.relationId]: paths[loop.relationId] })).toBe(false);
        expect(hasCompleteRouteBatch([toStringPair], { [toStringPair.relationId]: paths[flow.relationId] })).toBe(true);
        expect(hasCompleteRouteBatch([], {})).toBe(true);
    });
    it("matches a cancellation only to its original job, checking every identity field", () => {
        const { routing: { job } } = makeDiagramJobs();
        const reply: RoutingReply = { job, result: { ok: false, error: { code: "cancelled", subjects: [] } } };
        const received = structuredClone(reply).job;
        expect(matchesJob(job, received)).toBe(true);
        const otherJobs: Job[] = [
            { ...job, openId: OpenId.parse("reopened") }, { ...job, projectId: ProjectId.parse("p2") },
            { ...job, modelId: ModelId.parse("m2") }, { ...job, revision: job.revision + 1 },
            { ...job, diagramId: DiagramId.parse("sibling") }, { ...job, task: "scene" },
            { ...job, jobId: JobId.parse("retry") },
        ];
        for (const other of otherJobs)
            expect(matchesJob(other, received)).toBe(false);
    });
    it("matches each measurement subrequest, including missing fonts, failure and cancellation", () => {
        const { measurement, metrics, scene } = makeDiagramJobs();
        const { job, requestId, spec } = measurement;
        const replies: MeasurementReply[] = [
            { job, requestId, result: { ok: true, value: metrics } },
            { job, requestId, result: { ok: false, error: { code: "fontUnavailable", font: spec.font } } },
            { job, requestId, result: { ok: false, error: { code: "failed" } } },
            { job, requestId, result: { ok: false, error: { code: "cancelled" } } },
        ];
        for (const reply of structuredClone(replies)) {
            expect(matchesMeasurement(measurement, reply)).toBe(true);
            expect(matchesMeasurement({ ...measurement, requestId: requestId + 1 }, reply)).toBe(false);
            expect(matchesMeasurement({ ...measurement, job: scene.job }, reply)).toBe(false);
        }
        expectTypeOf<Awaited<ReturnType<MeasurementPort["measure"]>>>().toEqualTypeOf<MeasurementReply>();
    });
    it("carries measured Cyrillic text, vector symbols and a scoped scene failure across the wire", () => {
        const { scene, measurement, metrics, routing } = makeDiagramJobs();
        const loop = required(routing.endpointPairs[1]);
        const reply: SceneReply = { job: scene.job, result: { ok: false, error: { code: "unroutable", subjects: [loop.relationId] } } };
        const wire = structuredClone({ scene, reply });
        expect(wire.scene.measurements).toEqual([{ spec: measurement.spec, metrics }]);
        expect(measurement.spec.text).toMatch(/\p{Script=Cyrillic}/u);
        expect(required(wire.scene.symbols.markers.segment?.paths[0]).d).toBe(required(scene.symbols.markers.segment?.paths[0]).d);
        expect(wire.scene.routes[loop.relationId]).toMatchObject({ ok: false, error: { code: "unroutable" } });
        expect(wire.reply.job).toEqual(scene.job);
        expectTypeOf<ReturnType<BuildScene>["job"]>().toEqualTypeOf<DiagramJob<"scene">>();
    });
});
