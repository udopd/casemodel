import { describe, expect, it } from 'vitest';
import { ElkPlacementAdapter } from '@/adapters/layout/elk-placement';
import {
  DEFAULT_LAYOUT_SETTINGS,
  allocateDiagramEndPoints,
  findBestLabelPosition,
  isPolylineOrthogonalAndClear,
  rectsOverlap,
  routeDiagramOrthogonal,
} from '@/core/layout/bounds';
import { KIT_DEFAULT_PAGE, KIT_FOOTER_HEIGHT, KIT_HEADER_HEIGHT } from '@/core/layout/kit-frame';
import { computeDefaultAnchorsForDiagram } from '@/core/layout/placement';
import {
  diagramIdSchema,
  endIdSchema,
  jobIdSchema,
  nodeIdSchema,
  openIdSchema,
  relationIdSchema,
  type Diagram,
  type Rect,
} from '@/core/schema';
import { checkWholeModel } from '@/core/validators/check-model';
import { LayoutWorkerClient } from '@/workers/layout-client';
import { isStaleWorkerReply } from '@/workers/layout.worker';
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

  it('clamps exterior feedback lanes inside KIT header/footer bounds and honors endOffsets', () => {
    const qualDoc = createQualification20DiagramProject();
    const model = qualDoc.models[0]!;
    const child = model.diagrams[1]!;
    const rel = child.relations[0]!;
    const openId = openIdSchema.parse('open_kit_clamp');

    const nodeBounds = Object.fromEntries(
      child.nodes.map((n) => [n.id, qualDoc.presentation.nodes[n.id]?.bounds]),
    );

    const routeReply = routeDiagramOrthogonal(
      {
        openId,
        projectId: qualDoc.id,
        modelId: model.id,
        revision: qualDoc.revision,
        jobId: jobIdSchema.parse('job_kit_clamp'),
        task: 'route',
        diagramId: child.id,
      },
      child,
      nodeBounds,
      qualDoc.presentation.anchors,
      {},
      DEFAULT_LAYOUT_SETTINGS.obstacleMargin,
      KIT_DEFAULT_PAGE,
      true,
    );
    expect(routeReply.result.ok).toBe(true);
    if (routeReply.result.ok) {
      for (const polyRes of Object.values(routeReply.result.value)) {
        if (!polyRes?.ok) continue;
        // Interior bends stay clear of header and footer areas
        for (const pt of polyRes.value.slice(1, -1)) {
          expect(pt.y).toBeGreaterThanOrEqual(KIT_HEADER_HEIGHT);
          expect(pt.y).toBeLessThanOrEqual(KIT_DEFAULT_PAGE.height - KIT_FOOTER_HEIGHT);
        }
      }
    }

    const basePts = allocateDiagramEndPoints(child, nodeBounds, qualDoc.presentation.anchors);
    const shiftedPts = allocateDiagramEndPoints(child, nodeBounds, qualDoc.presentation.anchors, {
      [rel.from.id]: 0.85,
    });
    const basePt = basePts.get(rel.from.id);
    const shiftedPt = shiftedPts.get(rel.from.id);
    if ('node' in rel.from.at && basePt && shiftedPt) {
      expect(shiftedPt.y !== basePt.y || shiftedPt.x !== basePt.x).toBe(true);
    }
  });

  it('avoids previously placed label boxes and returns unroutable fault when boxed in', () => {
    const linePts = [
      { x: 100, y: 200 },
      { x: 400, y: 200 },
    ];
    const first = findBestLabelPosition(linePts, []);
    const second = findBestLabelPosition(linePts, [], [first.bounds]);
    expect(rectsOverlap(first.bounds, second.bounds, 2)).toBe(false);

    // Surround destination box with thick overlapping blocker wall -> triggers unroutable fault
    const srcId = nodeIdSchema.parse('nod_src_box');
    const dstId = nodeIdSchema.parse('nod_dst_box');
    const wallId = nodeIdSchema.parse('nod_wall_box');
    const blockerTop = nodeIdSchema.parse('nod_blk_top');
    const blockerBot = nodeIdSchema.parse('nod_blk_bot');
    const blockerLeft = nodeIdSchema.parse('nod_blk_left');
    const relId = relationIdSchema.parse('rel_blocked');

    const blockedDiagram: Diagram = {
      id: diagramIdSchema.parse('dgm_blocked'),
      notation: 'IDEF0',
      title: 'Blocked',
      nodes: [
        { id: srcId, kind: 'activity', name: 'Src' },
        { id: dstId, kind: 'activity', name: 'Dst' },
        { id: wallId, kind: 'activity', name: 'Wall' },
        { id: blockerTop, kind: 'activity', name: 'Top' },
        { id: blockerBot, kind: 'activity', name: 'Bot' },
        { id: blockerLeft, kind: 'activity', name: 'Left' },
      ],
      boundaries: [],
      networks: [],
      relations: [
        {
          id: relId,
          kind: 'dataFlow',
          concept: 'con_x' as never,
          from: { id: endIdSchema.parse('end_src'), at: { node: srcId, side: 'right' }, order: 1 },
          to: { id: endIdSchema.parse('end_dst'), at: { node: dstId, side: 'left' }, order: 1 },
        },
      ],
    };

    const reply = routeDiagramOrthogonal(
      {
        openId: openIdSchema.parse('open_blk'),
        projectId: 'prj_blk' as never,
        modelId: 'mdl_blk' as never,
        revision: 1,
        jobId: jobIdSchema.parse('job_blk'),
        task: 'route',
        diagramId: blockedDiagram.id,
      },
      blockedDiagram,
      {
        [srcId]: { x: 80, y: 200, width: 100, height: 60 },
        [dstId]: { x: 400, y: 200, width: 100, height: 60 },
        // Enclose dst completely on top/bottom/left/right
        [wallId]: { x: 505, y: 120, width: 40, height: 240 },
        [blockerTop]: { x: 350, y: 120, width: 180, height: 70 },
        [blockerBot]: { x: 350, y: 270, width: 180, height: 70 },
        [blockerLeft]: { x: 360, y: 170, width: 35, height: 120 },
      },
      {},
      {},
    );

    expect(reply.result.ok).toBe(true);
    if (reply.result.ok) {
      const r = reply.result.value[relId];
      expect(r?.ok).toBe(false);
      if (r && !r.ok) {
        expect(r.error.code).toBe('unroutable');
      }
    }
  });

  it('executes LayoutWorkerClient same-thread fallback and detects stale worker replies', async () => {
    const qualDoc = createQualification20DiagramProject();
    const model = qualDoc.models[0]!;
    const client = new LayoutWorkerClient();
    const openId = openIdSchema.parse('open_worker_test');
    const checkJob = {
      openId,
      projectId: qualDoc.id,
      modelId: model.id,
      revision: qualDoc.revision,
      jobId: jobIdSchema.parse('job_worker_1'),
      task: 'check' as const,
    };

    const checkReply = await client.checkModel(checkJob, qualDoc);
    expect(checkReply.result.ok).toBe(true);
    expect(isStaleWorkerReply(qualDoc.revision, openId, checkReply)).toBe(false);
    expect(isStaleWorkerReply(qualDoc.revision + 1, openId, checkReply)).toBe(true);
    expect(isStaleWorkerReply(qualDoc.revision, 'open_other', checkReply)).toBe(true);

    const root = model.diagrams[0]!;
    const routeReply = await client.routeDiagram(
      { ...checkJob, jobId: jobIdSchema.parse('job_worker_route'), task: 'route', diagramId: root.id },
      root,
      Object.fromEntries(root.nodes.map((n) => [n.id, qualDoc.presentation.nodes[n.id]?.bounds])),
      qualDoc.presentation.anchors,
      {},
      KIT_DEFAULT_PAGE,
      true,
    );
    expect(routeReply.result.ok).toBe(true);
    client.dispose();
  });
});
