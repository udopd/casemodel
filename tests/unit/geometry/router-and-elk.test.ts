import { describe, expect, it } from 'vitest';
import { ElkPlacementAdapter } from '@/adapters/layout/elk-placement';
import { diagramRoutingRequest, isPolylineOrthogonalAndClear, routeDiagramOrthogonal } from '@/core/layout/bounds';
import { DEFAULT_PLACEMENT_SETTINGS, defaultNodeSize, fitsPlacement } from '@/core/layout/placement';
import { hasAnchoredRouteBatch, type PlacementRequest } from '@/core/ports/geometry';
import { boundaryIdSchema, endIdSchema, relationIdSchema, type Rect } from '@/core/schema';
import { testSnapshot } from '../../fixtures/contracts/diagram-drivers';
import { createQualification20DiagramProject } from '../../fixtures/shared/qualification-20';

describe('portable geometry drivers', () => {
  const doc = createQualification20DiagramProject();
  const model = doc.models[0]!;
  const base = testSnapshot(doc);

  it('routes the existing 20-diagram fixture with exact anchors, no interior crossings and unchanged bounds', () => {
    expect(model.diagrams).toHaveLength(20);
    expect(new TextEncoder().encode(JSON.stringify(doc)).byteLength).toBeLessThan(350_000);
    for (const diagram of model.diagrams) {
      const request = diagramRoutingRequest({ ...base, task: 'route', diagramId: diagram.id }, doc, diagram);
      const before = structuredClone(request);
      const result = routeDiagramOrthogonal(request).result;
      if (!result.ok) throw new Error(diagram.id);
      expect(hasAnchoredRouteBatch(request, result.value)).toBe(true);
      expect(request).toEqual(before);
      expect(routeDiagramOrthogonal(request).result).toEqual(result);
      const obstacles = Object.values(request.fixedBounds).filter((rect): rect is Rect => Boolean(rect));
      for (const relation of diagram.relations) {
        const route = result.value[relation.id];
        expect(route?.ok, relation.id).toBe(true);
        if (route?.ok) expect(isPolylineOrthogonalAndClear(route.value, obstacles), relation.id).toBe(true);
      }
    }
  });

  it('preserves fractional pinned rectangles exactly in both placement modes and reports missing or insufficient measurements', async () => {
    const adapter = new ElkPlacementAdapter();
    for (const notation of ['IDEF0', 'DFD', 'IDEF3']) {
      const diagram = model.diagrams.find(d => d.notation === notation && d.nodes.length > 1)!;
      const node = diagram.nodes[0]!;
      const fixed = { x: 96.25, y: 150.5, width: 260.75, height: 112.25 };
      const request: PlacementRequest = {
        job: { ...base, task: 'place', diagramId: diagram.id },
        diagram, mode: 'auto', currentBounds: { [node.id]: fixed },
        pinned: [node.id], measuredSizes: Object.fromEntries(diagram.nodes.map(n => [n.id, defaultNodeSize(n.kind)])),
        settings: DEFAULT_PLACEMENT_SETTINGS, seed: 42,
      };
      for (const mode of ['initial', 'auto'] as const) {
        const candidate = { ...request, mode, pinned: mode === 'initial' ? [] : request.pinned };
        const reply = await adapter.place(candidate);
        expect(reply.job).toEqual(request.job);
        if (!reply.result.ok) throw new Error(JSON.stringify(reply.result.error));
        expect(reply.result.value[node.id]).toEqual(fixed);
        expect(fitsPlacement(candidate, reply.result.value)).toBe(true);
      }
      expect((await adapter.place({ ...request, measuredSizes: {} })).result)
        .toMatchObject({ ok: false, error: { code: 'unmeasured' } });
      expect((await adapter.place({ ...request, currentBounds: { [node.id]: { ...fixed, width: 10 } } })).result)
        .toMatchObject({ ok: false, error: { code: 'noSpace' } });
    }
  });

  it('allows only named terminal stubs through reservations and leaves fixed bounds unchanged', () => {
    const from = endIdSchema.parse('end_reserved');
    const to = endIdSchema.parse('end_clear');
    const first = boundaryIdSchema.parse('bnd_reserved');
    const second = boundaryIdSchema.parse('bnd_clear');
    const relationId = relationIdSchema.parse('rel_reserved');
    const diagramId = model.root;
    const request = {
      job: { ...base, task: 'route' as const, diagramId },
      fixedBounds: {},
      endpointPairs: [{ relationId, from, to, feedback: false }],
      orderedAnchors: [
        { id: from, at: { boundary: first }, order: 0, point: { x: 5.5, y: 10.5 }, outward: 'right' as const },
        { id: to, at: { boundary: second }, order: 0, point: { x: 90.5, y: 10.5 }, outward: 'left' as const },
      ],
      obstacles: [{ kind: 'label' as const, subject: diagramId, bounds: { x: 0, y: 0, width: 30, height: 22 }, terminalEnds: [from] }],
      waypoints: {},
      settings: { clearance: 5, feedbackLaneGap: 10, bendPenalty: 25 },
      seed: 1,
    };
    const allowed = routeDiagramOrthogonal(request).result;
    expect(allowed).toMatchObject({ ok: true, value: { [relationId]: { ok: true } } });
    if (allowed.ok) expect(hasAnchoredRouteBatch(request, allowed.value)).toBe(true);
    const blocked = { ...request, obstacles: [{ ...request.obstacles[0]!, terminalEnds: [to] }] };
    expect(routeDiagramOrthogonal(blocked).result).toMatchObject({
      ok: true, value: { [relationId]: { ok: false, error: { code: 'unroutable' } } },
    });
  });

  it('checks route coverage and exact endpoints, honors waypoints and rejects waypoints inside obstacles', () => {
    const diagram = model.diagrams.find(d => d.relations.length && d.nodes.length > 1)!;
    const full = diagramRoutingRequest({ ...base, task: 'route', diagramId: diagram.id }, doc, diagram);
    const [pair] = full.endpointPairs;
    const id = pair!.relationId;
    const waypoint = { x: 1024.125, y: 701.5 };
    const request = { ...full, endpointPairs: [pair!], waypoints: { [id]: [waypoint] } };
    const reply = routeDiagramOrthogonal(request);
    if (!reply.result.ok) throw new Error(JSON.stringify(reply.result.error));
    const route = reply.result.value[id];
    if (!route?.ok) throw new Error(JSON.stringify(route));
    expect(route.value).toContainEqual(waypoint);
    expect(hasAnchoredRouteBatch(request, reply.result.value)).toBe(true);
    expect(hasAnchoredRouteBatch(request, {})).toBe(false);
    expect(hasAnchoredRouteBatch(request, { [id]: { ok: true, value: route.value.slice(1) } })).toBe(false);
    expect(hasAnchoredRouteBatch({ ...request, endpointPairs: [pair!, pair!] }, reply.result.value)).toBe(false);
    const bounds = Object.values(request.fixedBounds)[0]!;
    const blocked = routeDiagramOrthogonal({ ...request, waypoints: { [id]: [{ x: bounds.x + 1, y: bounds.y + 1 }] } });
    expect(blocked.result).toMatchObject({ ok: true, value: { [id]: { ok: false, error: { code: 'unroutable' } } } });
  });
});
