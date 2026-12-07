import { describe, expect, it } from 'vitest';
import { BrowserExportAdapter } from '../../src/adapters/export/browser-exporter';
import { PureFileImportPort, WorkbenchService } from '../../src/application/workbench-service';
import { createEmptyBpwinProject } from '../../src/core/engine/factory';
import type { ProjectRepositoryPort } from '../../src/core/ports/repository';
import { err } from '../../src/core/ports/result';
import {
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  openIdSchema,
  relationIdSchema,
  vertexIdSchema,
} from '../../src/core/schema/common/ids';
import { deriveDisplayCodes } from '../../src/core/schema/process/display-codes';
import { checkModel } from '../../src/core/validators/check-model';

class SeqIds {
  private n = 0;
  nextId(prefix = 'id'): string {
    this.n += 1;
    return `${prefix}_${this.n}`;
  }
}

const dummyRepo: ProjectRepositoryPort = {
  list: async () => err('unavailable'),
  load: async () => err('unavailable'),
  recover: async () => err('unavailable'),
  save: async () => err('unavailable'),
  remove: async () => err('unavailable'),
};

function makeService() {
  const ids = new SeqIds();
  const clock = { nowIso: () => '2026-12-07T12:00:00.000Z' };
  const service = new WorkbenchService({
    ids,
    clock,
    repository: dummyRepo,
    exporter: new BrowserExportAdapter(),
    importer: new PureFileImportPort(),
  });
  return { ids, clock, service };
}

describe('Notations, ICOM inheritance, tunnels, branching, and hybrid decomposition', () => {
  it('reconciles ICOM boundary projections, tunnelAbove/Below, and orphan preservation', () => {
    const { ids, clock, service } = makeService();
    let doc = createEmptyBpwinProject({
      title: 'Test',
      author: 'A',
      purpose: 'P',
      viewpoint: 'V',
      rootActivityName: 'Root Act',
      nowIso: clock.nowIso(),
      ids,
    });
    const openId = openIdSchema.parse('open_1');
    const rootDiagId = doc.models[0].root;
    const a0Id = doc.models[0].diagrams[0]!.nodes[0]!.id;

    // Decompose A0 into IDEF0 with 3 activities
    const dec1 = decompositionIdSchema.parse('dec_1');
    const diagA0 = diagramIdSchema.parse('diag_a0');
    const a1 = nodeIdSchema.parse('node_a1');
    const a2 = nodeIdSchema.parse('node_a2');
    const a3 = nodeIdSchema.parse('node_a3');
    const res1 = service.executeAction(doc, openId, {
      kind: 'decompose',
      parentNode: a0Id,
      decomposition: dec1,
      child: diagA0,
      title: 'A0',
      policy: 'icom',
      initialNodes: [
        { node: { id: a1, kind: 'activity', name: 'A1' }, bounds: { x: 160, y: 180, width: 160, height: 90 } },
        { node: { id: a2, kind: 'activity', name: 'A2' }, bounds: { x: 460, y: 340, width: 160, height: 90 } },
        { node: { id: a3, kind: 'activity', name: 'A3' }, bounds: { x: 760, y: 500, width: 160, height: 90 } },
      ],
    });
    expect(res1.ok).toBe(true);
    if (!res1.ok || res1.value === 'unchanged') return;
    doc = res1.value.next;

    // Connect boundary arrow onto A0 on root diagram -> auto-projects boundary onto child diagA0!
    const bRoot = nodeIdSchema.parse('bnd_root_i');
    const cFlow = conceptIdSchema.parse('con_flow');
    const bndRes = service.executeAction(doc, openId, {
      kind: 'createBoundary',
      diagram: rootDiagId,
      boundary: { id: bRoot as never, side: 'left', order: 0, concept: cFlow, origin: 'authored' },
      anchor: { x: 28, y: 400 },
      newConcepts: [{ id: cFlow, kind: 'flow', name: 'Order', definition: '', parts: [] }],
    });
    expect(bndRes.ok).toBe(true);
    if (!bndRes.ok || bndRes.value === 'unchanged') return;
    doc = bndRes.value.next;

    const relRoot = relationIdSchema.parse('rel_root_in');
    const endToA0 = endIdSchema.parse('end_to_a0');
    const connRes = service.executeAction(doc, openId, {
      kind: 'connect',
      diagram: rootDiagId,
      relation: {
        id: relRoot,
        kind: 'segment',
        network: networkIdSchema.parse('net_r'),
        concept: cFlow,
        from: { id: endIdSchema.parse('end_from_b'), at: { boundary: bRoot as never }, order: 0 },
        to: { id: endToA0, at: { node: a0Id, side: 'left' }, order: 0 },
      },
      newConcepts: [],
      newNetworks: [{ id: networkIdSchema.parse('net_r'), vertices: [] }],
    });
    expect(connRes.ok).toBe(true);
    if (!connRes.ok || connRes.value === 'unchanged') return;
    doc = connRes.value.next;

    const childDiag = doc.models[0].diagrams.find((d) => d.id === diagA0)!;
    expect(childDiag.boundaries.length).toBe(1);
    const projBndId = childDiag.boundaries[0]!.id;

    // Connect child boundary to A1 (promotes boundary to 'authored')
    const connChild = service.executeAction(doc, openId, {
      kind: 'connect',
      diagram: diagA0,
      relation: {
        id: relationIdSchema.parse('rel_child_1'),
        kind: 'segment',
        network: networkIdSchema.parse('net_c1'),
        concept: cFlow,
        from: { id: endIdSchema.parse('end_cb_f'), at: { boundary: projBndId }, order: 0 },
        to: { id: endIdSchema.parse('end_cb_t'), at: { node: a1, side: 'left' }, order: 0 },
      },
      newConcepts: [],
      newNetworks: [{ id: networkIdSchema.parse('net_c1'), vertices: [] }],
    });
    expect(connChild.ok).toBe(true);
    if (!connChild.ok || connChild.value === 'unchanged') return;
    doc = connChild.value.next;

    // Split segment in diagA0 preserving outer end IDs!
    const splitRes = service.executeAction(doc, openId, {
      kind: 'splitSegment',
      diagram: diagA0,
      relation: relationIdSchema.parse('rel_child_1'),
      vertexKind: 'branch',
      newVertexId: vertexIdSchema.parse('vtx_1'),
      vertexPosition: { x: 100, y: 200 },
      newRelationId: relationIdSchema.parse('rel_child_arm'),
      newFromEndId: endIdSchema.parse('end_arm_f'),
      newToEndId: endIdSchema.parse('end_arm_t'),
      newEnd: { node: a2, side: 'left' },
    });
    expect(splitRes.ok).toBe(true);
    if (!splitRes.ok || splitRes.value === 'unchanged') return;
    doc = splitRes.value.next;

    const codes = deriveDisplayCodes(doc.models[0]);
    expect(codes.nodeCodes[a1]).toBe('A1');
    expect(codes.nodeCodes[a2]).toBe('A2');

    // Delete parent relation on root -> authored child boundary survives as orphan!
    const delParent = service.executeAction(doc, openId, {
      kind: 'deleteSelection',
      diagram: rootDiagId,
      targets: [{ relation: relRoot }],
      descendants: 'restrict',
    });
    expect(delParent.ok).toBe(true);
    if (!delParent.ok || delParent.value === 'unchanged') return;
    doc = delParent.value.next;

    const decAfter = doc.models[0].decompositions.find((d) => d.id === dec1)!;
    expect(decAfter.bindings[0]?.state).toBe('orphan');
    const issues = checkModel(doc);
    expect(issues.some((i) => i.ruleId === 'IDEF0-006')).toBe(true);
  });

  it('retains and diagnoses invalid DFD & IDEF3 relations', () => {
    const { ids, clock, service } = makeService();
    let doc = createEmptyBpwinProject({
      title: 'Hybrid',
      author: 'A',
      purpose: 'P',
      viewpoint: 'V',
      rootActivityName: 'Root',
      nowIso: clock.nowIso(),
      ids,
    });
    const openId = openIdSchema.parse('open_2');
    const a0Id = doc.models[0].diagrams[0]!.nodes[0]!.id;

    // Decompose A0 -> A1 (IDEF0) & A2
    const dec0 = decompositionIdSchema.parse('dec_0');
    const d0 = diagramIdSchema.parse('diag_0');
    const a1 = nodeIdSchema.parse('a1');
    const a2 = nodeIdSchema.parse('a2');
    doc = (service.executeAction(doc, openId, {
      kind: 'decompose',
      parentNode: a0Id,
      decomposition: dec0,
      child: d0,
      title: 'A0',
      policy: 'icom',
      initialNodes: [
        { node: { id: a1, kind: 'activity', name: 'A1' }, bounds: { x: 200, y: 200, width: 160, height: 90 } },
        { node: { id: a2, kind: 'activity', name: 'A2' }, bounds: { x: 500, y: 360, width: 160, height: 90 } },
      ],
    }) as { ok: true; value: { next: typeof doc } }).value.next;

    // A1 -> DFD with store-to-store direct flow (DFD-003)
    const dDfd = diagramIdSchema.parse('diag_dfd');
    const s1 = nodeIdSchema.parse('store_1');
    const s2 = nodeIdSchema.parse('store_2');
    const cStore1 = conceptIdSchema.parse('c_s1');
    const cStore2 = conceptIdSchema.parse('c_s2');
    const cFlow = conceptIdSchema.parse('c_f1');

    doc = (service.executeAction(doc, openId, {
      kind: 'decompose',
      parentNode: a1,
      decomposition: decompositionIdSchema.parse('dec_dfd'),
      child: dDfd,
      title: 'DFD',
      policy: 'toDfd',
    }) as { ok: true; value: { next: typeof doc } }).value.next;

    doc = (service.executeAction(doc, openId, {
      kind: 'createNode',
      diagram: dDfd,
      node: { id: s1, kind: 'store', concept: cStore1 },
      bounds: { x: 100, y: 200, width: 160, height: 64 },
      newConcepts: [{ id: cStore1, kind: 'store', name: 'S1', definition: '' }],
    }) as { ok: true; value: { next: typeof doc } }).value.next;

    doc = (service.executeAction(doc, openId, {
      kind: 'createNode',
      diagram: dDfd,
      node: { id: s2, kind: 'store', concept: cStore2 },
      bounds: { x: 400, y: 200, width: 160, height: 64 },
      newConcepts: [{ id: cStore2, kind: 'store', name: 'S2', definition: '' }],
    }) as { ok: true; value: { next: typeof doc } }).value.next;

    doc = (service.executeAction(doc, openId, {
      kind: 'connect',
      diagram: dDfd,
      relation: {
        id: relationIdSchema.parse('rel_s2s'),
        kind: 'dataFlow',
        concept: cFlow,
        from: { id: endIdSchema.parse('e1'), at: { node: s1, side: 'right' }, order: 0 },
        to: { id: endIdSchema.parse('e2'), at: { node: s2, side: 'left' }, order: 0 },
      },
      newConcepts: [{ id: cFlow, kind: 'flow', name: 'Bad Flow', definition: '', parts: [] }],
      newNetworks: [],
    }) as { ok: true; value: { next: typeof doc } }).value.next;

    // A2 -> IDEF3 with direct UOW branching (IDEF3-001) & relational link ignored
    const dI3 = diagramIdSchema.parse('diag_i3');
    const u1 = nodeIdSchema.parse('u1');
    const u2 = nodeIdSchema.parse('u2');
    const u3 = nodeIdSchema.parse('u3');
    doc = (service.executeAction(doc, openId, {
      kind: 'decompose',
      parentNode: a2,
      decomposition: decompositionIdSchema.parse('dec_i3'),
      child: dI3,
      title: 'IDEF3',
      policy: 'toIdef3',
      initialNodes: [
        { node: { id: u1, kind: 'uow', name: 'U1', context: '', elaboration: '' }, bounds: { x: 100, y: 200, width: 160, height: 90 } },
        { node: { id: u2, kind: 'uow', name: 'U2', context: '', elaboration: '' }, bounds: { x: 380, y: 120, width: 160, height: 90 } },
        { node: { id: u3, kind: 'uow', name: 'U3', context: '', elaboration: '' }, bounds: { x: 380, y: 300, width: 160, height: 90 } },
      ],
    }) as { ok: true; value: { next: typeof doc } }).value.next;

    doc = (service.executeAction(doc, openId, {
      kind: 'connect',
      diagram: dI3,
      relation: {
        id: relationIdSchema.parse('r_i3_1'),
        kind: 'precedence',
        label: '',
        from: { id: endIdSchema.parse('e3'), at: { node: u1, side: 'right' }, order: 0 },
        to: { id: endIdSchema.parse('e4'), at: { node: u2, side: 'left' }, order: 0 },
      },
      newConcepts: [],
      newNetworks: [],
    }) as { ok: true; value: { next: typeof doc } }).value.next;

    doc = (service.executeAction(doc, openId, {
      kind: 'connect',
      diagram: dI3,
      relation: {
        id: relationIdSchema.parse('r_i3_2'),
        kind: 'objectFlow',
        label: 'obj',
        from: { id: endIdSchema.parse('e5'), at: { node: u1, side: 'right' }, order: 1 },
        to: { id: endIdSchema.parse('e6'), at: { node: u3, side: 'left' }, order: 0 },
      },
      newConcepts: [],
      newNetworks: [],
    }) as { ok: true; value: { next: typeof doc } }).value.next;

    const issues = checkModel(doc);
    expect(issues.some((i) => i.ruleId === 'DFD-003')).toBe(true);
    expect(issues.some((i) => i.ruleId === 'IDEF3-001')).toBe(true);
  });
});
