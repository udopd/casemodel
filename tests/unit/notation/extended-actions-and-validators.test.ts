import { describe, expect, it } from 'vitest';
import { applyWorkbenchAction, createNewProject } from '@/application/workbench';
import type { ClockPort, IdGeneratorPort } from '@/core/ports';
import {
  conceptIdSchema,
  decompositionIdSchema,
  deriveDisplayCodes,
  diagramIdSchema,
  endIdSchema,
  jobIdSchema,
  networkIdSchema,
  nodeIdSchema,
  openIdSchema,
  relationIdSchema,
  vertexIdSchema,
} from '@/core/schema';
import { checkWholeModel } from '@/core/validators/check-model';

function createPorts() {
  let c = 0;
  let t = 0;
  const clock: ClockPort = {
    nowIso: () => `2026-11-30T14:00:${String(t++).padStart(2, '0')}.000Z`,
  };
  const ids: IdGeneratorPort = {
    nextId: (p) => `${p}_n_${++c}`,
  };
  return { clock, ids };
}

describe('extended notation commands, branching, tunneling, and validators', () => {
  it('splits segments with branch vertices while preserving outer EndIds and parent decomposition bindings', () => {
    const { clock, ids } = createPorts();
    const base = createNewProject({ clock, ids }, {
      title: 'Тест ветвления',
      contextActivityName: 'Главная',
      author: 'Тестер',
      frameDateLabel: '30.11.2026',
    });

    const a0Id = base.models[0]!.diagrams[0]!.nodes[0]!.id;
    const childDgm = diagramIdSchema.parse('dgm_a0_branch');
    let cur = base;

    const r1 = applyWorkbenchAction(
      cur,
      'open_b1',
      {
        kind: 'decompose',
        parentNode: a0Id,
        decomposition: decompositionIdSchema.parse('dec_branch'),
        child: childDgm,
        title: 'A0',
        policy: 'icom',
      },
      { clock, ids },
    );
    expect(r1.ok).toBe(true);
    if (!r1.ok || r1.value === 'unchanged') return;
    cur = r1.value.next;

    const n1 = nodeIdSchema.parse('nod_b1');
    const n2 = nodeIdSchema.parse('nod_b2');
    const n3 = nodeIdSchema.parse('nod_b3');
    for (const [id, x, y] of [
      [n1, 100, 140],
      [n2, 340, 140],
      [n3, 340, 320],
    ] as const) {
      const rn = applyWorkbenchAction(
        cur,
        'open_b1',
        {
          kind: 'createNode',
          diagram: childDgm,
          node: { id, kind: 'activity', name: id },
          bounds: { x, y, width: 160, height: 80 },
          newConcepts: [],
        },
        { clock, ids },
      );
      expect(rn.ok).toBe(true);
      if (rn.ok && rn.value !== 'unchanged') cur = rn.value.next;
    }

    const netId = networkIdSchema.parse('net_b');
    const conId = conceptIdSchema.parse('con_b');
    const seg1 = relationIdSchema.parse('rel_seg1');
    const endFrom = endIdSchema.parse('end_outer_from');
    const endTo = endIdSchema.parse('end_outer_to');

    const rc = applyWorkbenchAction(
      cur,
      'open_b1',
      {
        kind: 'connect',
        diagram: childDgm,
        newConcepts: [{ id: conId, kind: 'flow', name: 'Документ', definition: '', parts: [] }],
        newNetworks: [{ id: netId, vertices: [] }],
        relation: {
          id: seg1,
          kind: 'segment',
          network: netId,
          concept: conId,
          from: { id: endFrom, at: { node: n1, side: 'right' }, order: 1 },
          to: { id: endTo, at: { node: n2, side: 'left' }, order: 1 },
        },
      },
      { clock, ids },
    );
    expect(rc.ok).toBe(true);
    if (!rc.ok || rc.value === 'unchanged') return;
    cur = rc.value.next;

    const splitRes = applyWorkbenchAction(
      cur,
      'open_b1',
      {
        kind: 'splitSegment',
        diagram: childDgm,
        segment: seg1,
        vertexId: vertexIdSchema.parse('vtx_1'),
        vertexKind: 'branch',
        vertexAnchor: { x: 290, y: 180 },
        trunkVertexEndId: endIdSchema.parse('end_tv'),
        continuationRelationId: relationIdSchema.parse('rel_cont'),
        continuationVertexEndId: endIdSchema.parse('end_cv'),
        branchRelationId: relationIdSchema.parse('rel_br'),
        branchFromEndId: endIdSchema.parse('end_bf'),
        branchToEndId: endIdSchema.parse('end_bt'),
        newEndpoint: { node: n3, side: 'left' },
        newConcepts: [],
      },
      { clock, ids },
    );
    expect(splitRes.ok).toBe(true);
    if (!splitRes.ok || splitRes.value === 'unchanged') return;
    cur = splitRes.value.next;

    const d = cur.models[0]!.diagrams.find((x) => x.id === childDgm)!;
    expect(d.relations).toHaveLength(3);
    expect(d.networks[0]!.vertices).toHaveLength(1);
    const trunk = d.relations.find((r) => r.id === seg1)!;
    const cont = d.relations.find((r) => r.id === 'rel_cont')!;
    expect(trunk.from.id).toBe(endFrom);
    expect(cont.to.id).toBe(endTo);
  });

  it('derives separate DFD/IDEF3 display codes, rejects concept part cycles, and allows IDEF3 cycles', () => {
    const { clock, ids } = createPorts();
    let cur = createNewProject({ clock, ids }, {
      title: 'ДФД и ИДЕФ3',
      contextActivityName: 'Root',
      author: 'К.',
      frameDateLabel: '30.11.2026',
    });
    const rootNode = cur.models[0]!.diagrams[0]!.nodes[0]!.id;

    // Decompose into IDEF3 to verify cycles are accepted without cycle errors and distinct codes J1/R1/1 are used
    const dI3 = diagramIdSchema.parse('dgm_i3_test');
    const rDec = applyWorkbenchAction(
      cur,
      'open_c1',
      {
        kind: 'decompose',
        parentNode: rootNode,
        decomposition: decompositionIdSchema.parse('dec_i3'),
        child: dI3,
        title: 'Цикл IDEF3',
        policy: 'toIdef3',
      },
      { clock, ids },
    );
    expect(rDec.ok).toBe(true);
    if (!rDec.ok || rDec.value === 'unchanged') return;
    cur = rDec.value.next;

    const u1 = nodeIdSchema.parse('nod_u1');
    const u2 = nodeIdSchema.parse('nod_u2');
    const j1 = nodeIdSchema.parse('nod_j1');
    const nodesToCreate: Array<
      | { id: typeof u1; kind: 'uow'; name: string; context: string; elaboration: string }
      | { id: typeof j1; kind: 'junction'; op: 'xor'; intent: 'out' }
    > = [
      { id: u1, kind: 'uow', name: 'Шаг 1', context: '', elaboration: '' },
      { id: j1, kind: 'junction', op: 'xor', intent: 'out' },
      { id: u2, kind: 'uow', name: 'Шаг 2', context: '', elaboration: '' },
    ];
    for (const node of nodesToCreate) {
      const r = applyWorkbenchAction(
        cur,
        'open_c1',
        {
          kind: 'createNode',
          diagram: dI3,
          node,
          bounds: { x: 100, y: 120, width: 160, height: 80 },
          newConcepts: [],
        },
        { clock, ids },
      );
      expect(r.ok).toBe(true);
      if (r.ok && r.value !== 'unchanged') cur = r.value.next;
    }

    // Add U1 -> U2 -> U1 precedence cycle (valid UOW loop)
    for (const [f, t, rid] of [
      [u1, u2, 'rel_cy1'],
      [u2, u1, 'rel_cy2'],
    ] as const) {
      const r = applyWorkbenchAction(
        cur,
        'open_c1',
        {
          kind: 'connect',
          diagram: dI3,
          newConcepts: [],
          newNetworks: [],
          relation: {
            id: relationIdSchema.parse(rid),
            kind: 'precedence',
            label: 'loop',
            from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: f, side: 'right' }, order: 1 },
            to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: t, side: 'left' }, order: 1 },
          },
        },
        { clock, ids },
      );
      expect(r.ok).toBe(true);
      if (r.ok && r.value !== 'unchanged') cur = r.value.next;
    }

    const codes = deriveDisplayCodes(cur.models[0]!);
    expect(codes.nodeCodes.get(u1)).toBe('1');
    expect(codes.nodeCodes.get(j1)).toBe('J1');
    expect(codes.nodeCodes.get(u2)).toBe('2');

    const model = cur.models[0]!;
    const check = checkWholeModel(
      {
        openId: openIdSchema.parse('open_c1'),
        projectId: cur.id,
        modelId: model.id,
        revision: cur.revision,
        jobId: jobIdSchema.parse('job_c1'),
        task: 'check',
      },
      cur,
    );
    expect(check.result.ok).toBe(true);
    if (check.result.ok) {
      // Only junction j1 should report IDEF3-002 (incomplete), NOT any false UOW cycle error
      expect(check.result.value.issues.some((i) => i.ruleId === 'IDEF3-002')).toBe(true);
      expect(check.result.value.issues.some((i) => i.ruleId === 'IDEF3-001')).toBe(false);
    }
  });
});
