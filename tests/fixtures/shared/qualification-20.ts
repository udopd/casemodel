import { createWorkbenchStore } from '@/store/workbench-store';
import type { ClockPort, IdGeneratorPort } from '@/core/ports';
import {
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  relationIdSchema,
  type Action,
  type DiagramId,
  type NodeId,
  type ProjectDocument,
} from '@/core/schema';
import { createNewProject } from '@/application/workbench';

/**
 * Builds a deterministic 20-diagram multi-notation BPwin qualification model (IDEF0 + DFD + IDEF3).
 */
export function createQualification20DiagramProject(): ProjectDocument {
  let idSeq = 0;
  let ts = 0;
  const clock: ClockPort = {
    nowIso: () =>
      `2026-11-30T10:${String(Math.floor(ts / 60)).padStart(2, '0')}:${String(ts++ % 60).padStart(2, '0')}.000Z`,
  };
  const ids: IdGeneratorPort = {
    nextId: (prefix) => `${prefix}_q_${++idSeq}`,
  };

  const initial = createNewProject(
    { clock, ids },
    {
      title: 'Квалификационная модель ПУЛЬС (20 диаграмм)',
      contextActivityName: 'Управление разработкой программного продукта',
      author: 'Кирилл Жигалов',
      frameDateLabel: '30.11.2026',
    },
  );
  const store = createWorkbenchStore(initial, 'open_qual_20', ids);
  const run = (action: Action) => {
    const res = store.getState().dispatchAction(action, clock, ids);
    if (!res.ok) throw new Error(`Qualification action ${action.kind} failed: ${res.error.code}`);
  };

  const a0NodeId = store.getState().document.models[0]!.diagrams[0]!.nodes[0]!.id;

  // Root IDEF0 decomposition (A0 -> 6 child activities)
  const dA0 = diagramIdSchema.parse(ids.nextId('dgm'));
  run({
    kind: 'decompose',
    parentNode: a0NodeId,
    decomposition: decompositionIdSchema.parse(ids.nextId('dec')),
    child: dA0,
    title: 'Жизненный цикл продукта',
    policy: 'icom',
  });

  const level1Nodes: NodeId[] = [];
  for (let i = 0; i < 6; i += 1) {
    const nId = nodeIdSchema.parse(ids.nextId('nod'));
    level1Nodes.push(nId);
    run({
      kind: 'createNode',
      diagram: dA0,
      node: { id: nId, kind: 'activity', name: `Направление ${i + 1}` },
      bounds: { x: 84 + i * 136, y: 120 + i * 64, width: 164, height: 80 },
      newConcepts: [],
    });
  }

  const connectIdef0 = (
    dgm: DiagramId,
    fromNode: NodeId,
    toNode: NodeId,
    sideTo: 'left' | 'top',
    label: string,
  ) => {
    const cid = conceptIdSchema.parse(ids.nextId('con'));
    const netId = networkIdSchema.parse(ids.nextId('net'));
    run({
      kind: 'connect',
      diagram: dgm,
      newConcepts: [
        { id: cid, kind: 'flow', name: label, definition: `Определение: ${label}`, parts: [] },
      ],
      newNetworks: [{ id: netId, vertices: [] }],
      relation: {
        id: relationIdSchema.parse(ids.nextId('rel')),
        kind: 'segment',
        network: netId,
        concept: cid,
        from: {
          id: endIdSchema.parse(ids.nextId('end')),
          at: { node: fromNode, side: 'right' },
          order: 1,
        },
        to: {
          id: endIdSchema.parse(ids.nextId('end')),
          at: { node: toNode, side: sideTo },
          order: 1,
        },
      },
    });
  };

  for (let i = 0; i < 5; i += 1) {
    connectIdef0(dA0, level1Nodes[i]!, level1Nodes[i + 1]!, 'left', `Поток A${i + 1}->A${i + 2}`);
  }
  connectIdef0(dA0, level1Nodes[3]!, level1Nodes[1]!, 'top', 'Обратная связь метрик');

  // Add 18 more diagrams (6 IDEF0 + 6 DFD + 6 IDEF3 = 2 + 18 = 20 total diagrams)
  for (let i = 0; i < 6; i += 1) {
    const childId = diagramIdSchema.parse(ids.nextId('dgm'));
    run({
      kind: 'decompose',
      parentNode: level1Nodes[i]!,
      decomposition: decompositionIdSchema.parse(ids.nextId('dec')),
      child: childId,
      title: `Детализация IDEF0 A${i + 1}`,
      policy: 'icom',
    });

    const subNodes: NodeId[] = [];
    for (let j = 0; j < 3; j += 1) {
      const snId = nodeIdSchema.parse(ids.nextId('nod'));
      subNodes.push(snId);
      run({
        kind: 'createNode',
        diagram: childId,
        node: { id: snId, kind: 'activity', name: `Подработа A${i + 1}${j + 1}` },
        bounds: { x: 110 + j * 230, y: 140 + j * 110, width: 170, height: 84 },
        newConcepts: [],
      });
    }
    connectIdef0(childId, subNodes[0]!, subNodes[1]!, 'left', `Данные ${i + 1}.1`);
    connectIdef0(childId, subNodes[1]!, subNodes[2]!, 'left', `Данные ${i + 1}.2`);

    const dfdId = diagramIdSchema.parse(ids.nextId('dgm'));
    run({
      kind: 'decompose',
      parentNode: subNodes[0]!,
      decomposition: decompositionIdSchema.parse(ids.nextId('dec')),
      child: dfdId,
      title: `Потоки данных A${i + 1}1`,
      policy: 'toDfd',
    });

    const extCon = conceptIdSchema.parse(ids.nextId('con'));
    const storeCon = conceptIdSchema.parse(ids.nextId('con'));
    const flow1 = conceptIdSchema.parse(ids.nextId('con'));
    const flow2 = conceptIdSchema.parse(ids.nextId('con'));
    const extN = nodeIdSchema.parse(ids.nextId('nod'));
    const procN = nodeIdSchema.parse(ids.nextId('nod'));
    const storeN = nodeIdSchema.parse(ids.nextId('nod'));

    run({
      kind: 'createNode',
      diagram: dfdId,
      node: { id: extN, kind: 'external', concept: extCon },
      bounds: { x: 96, y: 150, width: 168, height: 74 },
      newConcepts: [{ id: extCon, kind: 'external', name: `Клиент ${i + 1}`, definition: '' }],
    });
    run({
      kind: 'createNode',
      diagram: dfdId,
      node: { id: procN, kind: 'process', name: `Обработка ${i + 1}` },
      bounds: { x: 340, y: 150, width: 186, height: 86 },
      newConcepts: [],
    });
    run({
      kind: 'createNode',
      diagram: dfdId,
      node: { id: storeN, kind: 'store', concept: storeCon },
      bounds: { x: 610, y: 156, width: 192, height: 74 },
      newConcepts: [{ id: storeCon, kind: 'store', name: `Журнал ${i + 1}`, definition: '' }],
    });
    run({
      kind: 'connect',
      diagram: dfdId,
      newConcepts: [{ id: flow1, kind: 'flow', name: `Запрос ${i + 1}`, definition: '', parts: [] }],
      newNetworks: [],
      relation: {
        id: relationIdSchema.parse(ids.nextId('rel')),
        kind: 'dataFlow',
        concept: flow1,
        from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: extN, side: 'right' }, order: 1 },
        to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: procN, side: 'left' }, order: 1 },
      },
    });
    run({
      kind: 'connect',
      diagram: dfdId,
      newConcepts: [{ id: flow2, kind: 'flow', name: `Запись ${i + 1}`, definition: '', parts: [] }],
      newNetworks: [],
      relation: {
        id: relationIdSchema.parse(ids.nextId('rel')),
        kind: 'dataFlow',
        concept: flow2,
        from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: procN, side: 'right' }, order: 1 },
        to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: storeN, side: 'left' }, order: 1 },
      },
    });

    const i3Id = diagramIdSchema.parse(ids.nextId('dgm'));
    run({
      kind: 'decompose',
      parentNode: subNodes[1]!,
      decomposition: decompositionIdSchema.parse(ids.nextId('dec')),
      child: i3Id,
      title: `Сценарий A${i + 1}2`,
      policy: 'toIdef3',
    });

    const u1 = nodeIdSchema.parse(ids.nextId('nod'));
    const j1 = nodeIdSchema.parse(ids.nextId('nod'));
    const u2 = nodeIdSchema.parse(ids.nextId('nod'));
    const u3 = nodeIdSchema.parse(ids.nextId('nod'));
    run({
      kind: 'createNode',
      diagram: i3Id,
      node: { id: u1, kind: 'uow', name: `Старт ${i + 1}`, context: `A${i + 1}.1`, elaboration: '' },
      bounds: { x: 96, y: 180, width: 170, height: 84 },
      newConcepts: [],
    });
    run({
      kind: 'createNode',
      diagram: i3Id,
      node: { id: j1, kind: 'junction', op: 'andAsync', intent: 'out' },
      bounds: { x: 320, y: 196, width: 42, height: 48 },
      newConcepts: [],
    });
    run({
      kind: 'createNode',
      diagram: i3Id,
      node: { id: u2, kind: 'uow', name: `Ветвь А ${i + 1}`, context: `A${i + 1}.2`, elaboration: '' },
      bounds: { x: 430, y: 130, width: 170, height: 84 },
      newConcepts: [],
    });
    run({
      kind: 'createNode',
      diagram: i3Id,
      node: { id: u3, kind: 'uow', name: `Ветвь Б ${i + 1}`, context: `A${i + 1}.3`, elaboration: '' },
      bounds: { x: 430, y: 260, width: 170, height: 84 },
      newConcepts: [],
    });
    run({
      kind: 'connect',
      diagram: i3Id,
      newConcepts: [],
      newNetworks: [],
      relation: {
        id: relationIdSchema.parse(ids.nextId('rel')),
        kind: 'precedence',
        label: 'Старт',
        from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: u1, side: 'right' }, order: 1 },
        to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: j1, side: 'left' }, order: 1 },
      },
    });
    run({
      kind: 'connect',
      diagram: i3Id,
      newConcepts: [],
      newNetworks: [],
      relation: {
        id: relationIdSchema.parse(ids.nextId('rel')),
        kind: 'precedence',
        label: 'Поток А',
        from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: j1, side: 'right' }, order: 1 },
        to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: u2, side: 'left' }, order: 1 },
      },
    });
    run({
      kind: 'connect',
      diagram: i3Id,
      newConcepts: [],
      newNetworks: [],
      relation: {
        id: relationIdSchema.parse(ids.nextId('rel')),
        kind: 'objectFlow',
        label: 'Поток Б',
        from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: j1, side: 'right' }, order: 2 },
        to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: u3, side: 'left' }, order: 1 },
      },
    });
  }

  return store.getState().document;
}
