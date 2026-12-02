import {
  bindingIdSchema,
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  isoDateTimeSchema,
  modelIdSchema,
  networkIdSchema,
  nodeIdSchema,
  projectIdSchema,
  relationIdSchema,
  type ProjectDocument,
} from '@/core/schema';

export function createSharedSampleProject(): ProjectDocument {
  const projectId = projectIdSchema.parse('prj_shared_sample');
  const modelId = modelIdSchema.parse('mdl_order_processing');

  const rootDiagramId = diagramIdSchema.parse('dgm_a_minus_0');
  const childDiagramId = diagramIdSchema.parse('dgm_a0');

  const nodA0 = nodeIdSchema.parse('nod_a0');
  const nodA1 = nodeIdSchema.parse('nod_a1');
  const nodA2 = nodeIdSchema.parse('nod_a2');
  const nodA3 = nodeIdSchema.parse('nod_a3');

  const conOrder = conceptIdSchema.parse('con_order');
  const conPolicy = conceptIdSchema.parse('con_policy');
  const conInvoice = conceptIdSchema.parse('con_invoice');
  const conCrm = conceptIdSchema.parse('con_crm');
  const conVerified = conceptIdSchema.parse('con_verified_order');
  const conPrepared = conceptIdSchema.parse('con_prepared_doc');

  const bndRootIn = boundaryIdSchema.parse('bnd_root_in');
  const bndRootCtrl = boundaryIdSchema.parse('bnd_root_ctrl');
  const bndRootOut = boundaryIdSchema.parse('bnd_root_out');
  const bndRootMech = boundaryIdSchema.parse('bnd_root_mech');

  const bndChildIn = boundaryIdSchema.parse('bnd_child_in');
  const bndChildCtrl = boundaryIdSchema.parse('bnd_child_ctrl');
  const bndChildOut = boundaryIdSchema.parse('bnd_child_out');
  const bndChildMech = boundaryIdSchema.parse('bnd_child_mech');

  const netRootIn = networkIdSchema.parse('net_root_in');
  const netRootCtrl = networkIdSchema.parse('net_root_ctrl');
  const netRootOut = networkIdSchema.parse('net_root_out');
  const netRootMech = networkIdSchema.parse('net_root_mech');

  const netChildIn = networkIdSchema.parse('net_child_in');
  const netChildCtrl = networkIdSchema.parse('net_child_ctrl');
  const netChildInternal = networkIdSchema.parse('net_child_internal');
  const netChildOut = networkIdSchema.parse('net_child_out');
  const netChildMech = networkIdSchema.parse('net_child_mech');
  const netChildWrong = networkIdSchema.parse('net_child_wrong');

  const endParentIn = endIdSchema.parse('end_a0_in_1');
  const endParentCtrl = endIdSchema.parse('end_a0_ctrl_1');
  const endParentOut = endIdSchema.parse('end_a0_out_1');
  const endParentMech = endIdSchema.parse('end_a0_mech_1');

  const relRootIn = relationIdSchema.parse('rel_root_in');
  const relRootCtrl = relationIdSchema.parse('rel_root_ctrl');
  const relRootOut = relationIdSchema.parse('rel_root_out');
  const relRootMech = relationIdSchema.parse('rel_root_mech');

  const relChildIn = relationIdSchema.parse('rel_child_in');
  const relChildCtrl = relationIdSchema.parse('rel_child_ctrl');
  const relChildInternal = relationIdSchema.parse('rel_child_internal');
  const relChildOut = relationIdSchema.parse('rel_child_out');
  const relChildMech = relationIdSchema.parse('rel_child_mech');
  const relChildWrongSide = relationIdSchema.parse('rel_child_wrong_side');

  const createdAt = isoDateTimeSchema.parse('2026-11-27T10:00:00.000Z');
  const updatedAt = isoDateTimeSchema.parse('2026-11-27T12:00:00.000Z');

  return {
    format: 'casemodel.bpw',
    schemaVersion: 1,
    appVersion: '0.1.0',
    id: projectId,
    revision: 4,
    meta: {
      title: 'Обработка заказа клиента',
      createdAt,
      updatedAt,
    },
    models: [
      {
        kind: 'process',
        id: modelId,
        title: 'Обработка заказа клиента',
        purpose: 'Продемонстрировать базовый цикл IDEF0 от контекста A-0 до детализации A0',
        viewpoint: 'Менеджер отдела продаж',
        author: 'Аналитик',
        root: rootDiagramId,
        dictionary: [
          {
            id: conOrder,
            kind: 'flow',
            name: 'Заказ клиента',
            definition: 'Заявка покупателя на поставку товара',
            parts: [],
          },
          {
            id: conPolicy,
            kind: 'flow',
            name: 'Регламент продаж',
            definition: 'Правила проверки и расчёта стоимости заказа',
            parts: [],
          },
          {
            id: conInvoice,
            kind: 'flow',
            name: 'Счёт и отгрузка',
            definition: 'Оформленный счёт и переданное задание на доставку',
            parts: [],
          },
          {
            id: conCrm,
            kind: 'flow',
            name: 'Менеджер и CRM',
            definition: 'Персонал и информационная система учёта',
            parts: [],
          },
          {
            id: conVerified,
            kind: 'flow',
            name: 'Проверенный заказ',
            definition: 'Заказ с подтверждённым остатком',
            parts: [],
          },
          {
            id: conPrepared,
            kind: 'flow',
            name: 'Уточнённый пакет документов',
            definition: 'Ошибочно проведённая обратная связь через левую грань для проверки диагностики',
            parts: [],
          },
        ],
        diagrams: [
          {
            id: rootDiagramId,
            notation: 'IDEF0',
            title: 'Обработать заказ клиента',
            nodes: [{ id: nodA0, kind: 'activity', name: 'Обработать заказ клиента' }],
            boundaries: [
              { id: bndRootIn, side: 'left', order: 1, concept: conOrder, origin: 'authored' },
              { id: bndRootCtrl, side: 'top', order: 1, concept: conPolicy, origin: 'authored' },
              { id: bndRootOut, side: 'right', order: 1, concept: conInvoice, origin: 'authored' },
              { id: bndRootMech, side: 'bottom', order: 1, concept: conCrm, origin: 'authored' },
            ],
            networks: [
              { id: netRootIn, vertices: [] },
              { id: netRootCtrl, vertices: [] },
              { id: netRootOut, vertices: [] },
              { id: netRootMech, vertices: [] },
            ],
            relations: [
              {
                id: relRootIn,
                kind: 'segment',
                network: netRootIn,
                concept: conOrder,
                from: { id: endIdSchema.parse('end_root_in_src'), at: { boundary: bndRootIn }, order: 1 },
                to: { id: endParentIn, at: { node: nodA0, side: 'left' }, order: 1 },
              },
              {
                id: relRootCtrl,
                kind: 'segment',
                network: netRootCtrl,
                concept: conPolicy,
                from: { id: endIdSchema.parse('end_root_ctrl_src'), at: { boundary: bndRootCtrl }, order: 1 },
                to: { id: endParentCtrl, at: { node: nodA0, side: 'top' }, order: 1 },
              },
              {
                id: relRootOut,
                kind: 'segment',
                network: netRootOut,
                concept: conInvoice,
                from: { id: endParentOut, at: { node: nodA0, side: 'right' }, order: 1 },
                to: { id: endIdSchema.parse('end_root_out_dst'), at: { boundary: bndRootOut }, order: 1 },
              },
              {
                id: relRootMech,
                kind: 'segment',
                network: netRootMech,
                concept: conCrm,
                from: { id: endIdSchema.parse('end_root_mech_src'), at: { boundary: bndRootMech }, order: 1 },
                to: { id: endParentMech, at: { node: nodA0, side: 'bottom' }, order: 1 },
              },
            ],
          },
          {
            id: childDiagramId,
            notation: 'IDEF0',
            title: 'Обработать заказ клиента',
            nodes: [
              { id: nodA1, kind: 'activity', name: 'Проверить наличие товара' },
              { id: nodA2, kind: 'activity', name: 'Оформить счёт' },
              { id: nodA3, kind: 'activity', name: 'Передать в доставку' },
            ],
            boundaries: [
              { id: bndChildIn, side: 'left', order: 1, concept: conOrder, origin: 'authored' },
              { id: bndChildCtrl, side: 'top', order: 1, concept: conPolicy, origin: 'authored' },
              { id: bndChildOut, side: 'right', order: 1, concept: conInvoice, origin: 'authored' },
              { id: bndChildMech, side: 'bottom', order: 1, concept: conCrm, origin: 'authored' },
            ],
            networks: [
              { id: netChildIn, vertices: [] },
              { id: netChildCtrl, vertices: [] },
              { id: netChildInternal, vertices: [] },
              { id: netChildOut, vertices: [] },
              { id: netChildMech, vertices: [] },
              { id: netChildWrong, vertices: [] },
            ],
            relations: [
              {
                id: relChildIn,
                kind: 'segment',
                network: netChildIn,
                concept: conOrder,
                from: { id: endIdSchema.parse('end_child_in_src'), at: { boundary: bndChildIn }, order: 1 },
                to: { id: endIdSchema.parse('end_a1_in'), at: { node: nodA1, side: 'left' }, order: 1 },
              },
              {
                id: relChildCtrl,
                kind: 'segment',
                network: netChildCtrl,
                concept: conPolicy,
                from: { id: endIdSchema.parse('end_child_ctrl_src'), at: { boundary: bndChildCtrl }, order: 1 },
                to: { id: endIdSchema.parse('end_a1_ctrl'), at: { node: nodA1, side: 'top' }, order: 1 },
              },
              {
                id: relChildInternal,
                kind: 'segment',
                network: netChildInternal,
                concept: conVerified,
                from: { id: endIdSchema.parse('end_a1_out'), at: { node: nodA1, side: 'right' }, order: 1 },
                to: { id: endIdSchema.parse('end_a2_in'), at: { node: nodA2, side: 'left' }, order: 1 },
              },
              {
                id: relChildOut,
                kind: 'segment',
                network: netChildOut,
                concept: conInvoice,
                from: { id: endIdSchema.parse('end_a2_out'), at: { node: nodA2, side: 'right' }, order: 1 },
                to: { id: endIdSchema.parse('end_child_out_dst'), at: { boundary: bndChildOut }, order: 1 },
              },
              {
                id: relChildMech,
                kind: 'segment',
                network: netChildMech,
                concept: conCrm,
                from: { id: endIdSchema.parse('end_child_mech_src'), at: { boundary: bndChildMech }, order: 1 },
                to: { id: endIdSchema.parse('end_a2_mech'), at: { node: nodA2, side: 'bottom' }, order: 1 },
              },
              {
                // Intentionally retained wrong-side IDEF0 segment: exits A2 via left and enters A3 via right
                id: relChildWrongSide,
                kind: 'segment',
                network: netChildWrong,
                concept: conPrepared,
                from: { id: endIdSchema.parse('end_a2_wrong_src'), at: { node: nodA2, side: 'left' }, order: 2 },
                to: { id: endIdSchema.parse('end_a3_wrong_dst'), at: { node: nodA3, side: 'right' }, order: 1 },
              },
            ],
          },
        ],
        decompositions: [
          {
            id: decompositionIdSchema.parse('dec_a0'),
            parentNode: nodA0,
            child: childDiagramId,
            policy: 'icom',
            bindings: [
              {
                id: bindingIdSchema.parse('bndg_in'),
                role: 'I',
                order: 1,
                state: 'bound',
                parent: endParentIn,
                targets: [{ boundary: bndChildIn }],
              },
              {
                id: bindingIdSchema.parse('bndg_ctrl'),
                role: 'C',
                order: 1,
                state: 'bound',
                parent: endParentCtrl,
                targets: [{ boundary: bndChildCtrl }],
              },
              {
                id: bindingIdSchema.parse('bndg_out'),
                role: 'O',
                order: 1,
                state: 'bound',
                parent: endParentOut,
                targets: [{ boundary: bndChildOut }],
              },
              {
                id: bindingIdSchema.parse('bndg_mech'),
                role: 'M',
                order: 1,
                state: 'bound',
                parent: endParentMech,
                targets: [{ boundary: bndChildMech }],
              },
            ],
          },
        ],
      },
    ],
    presentation: {
      nodes: {
        [nodA0]: { bounds: { x: 380, y: 240, width: 220, height: 110 }, pinned: true },
        [nodA1]: { bounds: { x: 140, y: 140, width: 200, height: 96 }, pinned: true },
        [nodA2]: { bounds: { x: 420, y: 280, width: 200, height: 96 }, pinned: true },
        [nodA3]: { bounds: { x: 700, y: 420, width: 200, height: 96 }, pinned: true },
      },
      anchors: {
        [bndRootIn]: { x: 60, y: 295 },
        [bndRootCtrl]: { x: 490, y: 80 },
        [bndRootOut]: { x: 920, y: 295 },
        [bndRootMech]: { x: 490, y: 520 },
        [bndChildIn]: { x: 40, y: 188 },
        [bndChildCtrl]: { x: 240, y: 60 },
        [bndChildOut]: { x: 960, y: 328 },
        [bndChildMech]: { x: 520, y: 560 },
      },
      endOffsets: {
        [endParentIn]: 0.5,
        [endParentCtrl]: 0.5,
        [endParentOut]: 0.5,
        [endParentMech]: 0.5,
      },
      relations: {
        [relChildInternal]: {
          waypoints: [
            { x: 380, y: 188 },
            { x: 380, y: 328 },
          ],
        },
      },
      styles: {},
      pages: {
        [rootDiagramId]: {
          bounds: { x: 0, y: 0, width: 1020, height: 640 },
          showFrame: true,
          frame: {
            usedAt: 'CASEMODEL',
            author: 'Аналитик',
            date: '27.11.2026',
            revision: '1',
            lifecycleStatus: 'working',
            notes: [],
            node: 'A-0',
            title: 'Обработка заказа клиента',
            number: 'A-0',
            template: 'ru',
          },
        },
        [childDiagramId]: {
          bounds: { x: 0, y: 0, width: 1020, height: 640 },
          showFrame: true,
          frame: {
            usedAt: 'A-0',
            author: 'Аналитик',
            date: '27.11.2026',
            revision: '1',
            lifecycleStatus: 'working',
            notes: [],
            node: 'A0',
            title: 'Обработать заказ клиента',
            number: 'A0',
            template: 'ru',
          },
        },
      },
    },
  };
}
