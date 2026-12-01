import { describe, expect, it } from 'vitest';
import { ElkPlacementAdapter } from '@/adapters/layout/elk-placement';
import {
  DEFAULT_LAYOUT_SETTINGS,
  isPolylineOrthogonalAndClear,
  rectsOverlap,
  routeDiagramOrthogonal,
} from '@/core/layout/bounds';
import { computeDefaultAnchorsForDiagram } from '@/core/layout/placement';
import { jobIdSchema, openIdSchema, type Rect } from '@/core/schema';
import { checkWholeModel } from '@/core/validators/check-model';
import { createQualification20DiagramProject } from '../../fixtures/shared/qualification-20';

describe('orthogonal visibility router, ELK placement, and 20-diagram qualification', () => {
  it('routes all segments cleanly around staircase obstacles and feedback loops on 20 diagrams', async () => {
    const qualDoc = createQualification20DiagramProject();
    const model = qualDoc.models[0]!;
    expect(model.diagrams).toHaveLength(20);

    // LocalStorage byte budget verification (well within 5MB quota)
    const encodedBytes = new TextEncoder().encode(JSON.stringify(qualDoc)).byteLength;
    expect(encodedBytes).toBeLessThan(350_000);

    // Whole-model validation completes cleanly across all 20 diagrams
    const checkReply = checkWholeModel(
      {
        openId: openIdSchema.parse('open_q20'),
        projectId: qualDoc.id,
        modelId: model.id,
        revision: qualDoc.revision,
        jobId: jobIdSchema.parse('job_q20'),
        task: 'check',
      },
      qualDoc,
    );
    expect(checkReply.result.ok).toBe(true);

    // Every relation across all 20 diagrams routes strictly orthogonal and obstacle-free
    const openId = openIdSchema.parse('open_q20');
    for (const diagram of model.diagrams) {
      const nodeBounds = Object.fromEntries(
        diagram.nodes.map((n) => [n.id, qualDoc.presentation.nodes[n.id]?.bounds]),
      );
      const obstacles = Object.values(nodeBounds).filter((r): r is Rect => Boolean(r));
      const routeReply = routeDiagramOrthogonal(
        {
          openId,
          projectId: qualDoc.id,
          modelId: model.id,
          revision: qualDoc.revision,
          jobId: jobIdSchema.parse('job_route_q20'),
          task: 'route',
          diagramId: diagram.id,
        },
        diagram,
        nodeBounds,
        qualDoc.presentation.anchors,
        {},
      );
      expect(routeReply.result.ok).toBe(true);
      if (!routeReply.result.ok) continue;

      for (const rel of diagram.relations) {
        const res = routeReply.result.value[rel.id];
        expect(res?.ok).toBe(true);
        if (!res || !res.ok) continue;

        const allowed = [
          'node' in rel.from.at ? nodeBounds[rel.from.at.node] : undefined,
          'node' in rel.to.at ? nodeBounds[rel.to.at.node] : undefined,
        ].filter((r): r is Rect => Boolean(r));

        expect(isPolylineOrthogonalAndClear(res.value, obstacles, allowed)).toBe(true);
      }
    }

    // Exercise ELK auto-placement on a DFD diagram while keeping pinned node locked
    const elk = new ElkPlacementAdapter();
    const dfdDiagram = model.diagrams.find((d) => d.notation === 'DFD')!;
    const pinnedNode = dfdDiagram.nodes[0]!;
    const pinnedBounds: Rect = { x: 96, y: 150, width: 168, height: 74 };

    const elkReply = await elk.place(
      {
        openId,
        projectId: qualDoc.id,
        modelId: model.id,
        revision: qualDoc.revision,
        jobId: jobIdSchema.parse('job_elk_1'),
        task: 'place',
        diagramId: dfdDiagram.id,
      },
      'auto',
      dfdDiagram,
      { [pinnedNode.id]: pinnedBounds },
      {},
      { [pinnedNode.id]: true },
      DEFAULT_LAYOUT_SETTINGS,
      42,
    );

    expect(elkReply.result.ok).toBe(true);
    if (elkReply.result.ok) {
      expect(elkReply.result.value[pinnedNode.id]).toEqual(pinnedBounds);
      const allRects = Object.values(elkReply.result.value).filter((r): r is Rect => Boolean(r));
      for (let i = 0; i < allRects.length; i += 1) {
        for (let j = i + 1; j < allRects.length; j += 1) {
          expect(rectsOverlap(allRects[i]!, allRects[j]!)).toBe(false);
        }
      }
      const nextAnchors = computeDefaultAnchorsForDiagram(
        dfdDiagram,
        elkReply.result.value,
        qualDoc.presentation.anchors,
      );
      expect(nextAnchors).toBeDefined();
    }
  });
});
