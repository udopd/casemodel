import { describe, expect, it } from 'vitest';
import { allocateDiagramEndPoints, computeSideHandleFractions, diagramRoutingRequest, findBestLabelPosition, rectsOverlap, routeDiagramOrthogonal } from '@/core/layout/bounds';
import { KIT_FOOTER_HEIGHT, KIT_HEADER_HEIGHT } from '@/core/layout/kit-frame';
import { LayoutWorkerClient } from '@/workers/layout-client';
import { matchesJob } from '@/core/ports/jobs';
import { createSharedSampleProject } from '../../fixtures/shared/sample-project';
import { testSnapshot } from '../../fixtures/contracts/diagram-drivers';

describe('PR2 geometry with portable S2 requests', () => {
  it('shares manual handle offsets with route anchors and reserves canonical KIT bands', () => {
    const doc = createSharedSampleProject();
    const diagram = doc.models[0]!.diagrams.find(d => d.relations.some(r => 'node' in r.from.at))!;
    const end = diagram.relations.find(r => 'node' in r.from.at)!.from;
    if (!('node' in end.at)) throw new Error('Expected a node end');
    doc.presentation.endOffsets[end.id] = 0.85;
    const request = diagramRoutingRequest({ ...testSnapshot(doc), task: 'route', diagramId: diagram.id }, doc, diagram);
    const bounds = request.fixedBounds[end.at.node]!;
    const points = allocateDiagramEndPoints(diagram, request.fixedBounds, doc.presentation.anchors, doc.presentation.endOffsets);
    const fraction = computeSideHandleFractions(diagram, request.fixedBounds, doc.presentation.endOffsets).get(end.id)!;
    expect(request.orderedAnchors.find(a => a.id === end.id)?.point).toEqual(points.get(end.id));
    const point = points.get(end.id)!;
    expect(end.at.side === 'left' || end.at.side === 'right' ? (point.y - bounds.y) / bounds.height : (point.x - bounds.x) / bounds.width).toBeCloseTo(fraction);
    expect(fraction).toBeCloseTo(0.85);
    expect(request.obstacles.map(o => o.bounds.height)).toEqual([KIT_HEADER_HEIGHT, KIT_FOOTER_HEIGHT]);
  });

  it('moves successive labels away from each other and reports blocked routing', () => {
    const points = [{ x: 100, y: 200 }, { x: 400, y: 200 }];
    const first = findBestLabelPosition(points, []);
    const second = findBestLabelPosition(points, [], [first.bounds]);
    expect(rectsOverlap(first.bounds, second.bounds, 2)).toBe(false);
    const doc = createSharedSampleProject();
    const diagram = doc.models[0]!.diagrams.find(d => d.relations.length)!;
    const request = diagramRoutingRequest({ ...testSnapshot(doc), task: 'route', diagramId: diagram.id }, doc, diagram);
    const reply = routeDiagramOrthogonal({ ...request, obstacles: [{ kind: 'label', subject: diagram.id, terminalEnds: [], bounds: { x: -10000, y: -10000, width: 20000, height: 20000 } }] });
    expect(reply.result.ok).toBe(true);
    if (reply.result.ok) for (const route of Object.values(reply.result.value)) expect(route).toMatchObject({ ok: false, error: { code: 'unroutable' } });
  });

  it('runs checks and routing through the worker fallback with complete job identity', async () => {
    const doc = createSharedSampleProject();
    const client = new LayoutWorkerClient();
    const job = { ...testSnapshot(doc), task: 'check' as const };
    const checked = await client.checkModel(job, doc);
    expect(checked.result.ok).toBe(true);
    expect(matchesJob(job, checked.job)).toBe(true);
    const diagram = doc.models[0]!.diagrams[0]!;
    const request = diagramRoutingRequest({ ...job, task: 'route', diagramId: diagram.id }, doc, diagram);
    const routed = await client.route(request);
    expect(routed).toEqual(routeDiagramOrthogonal(request));
    client.dispose();
  });
});
