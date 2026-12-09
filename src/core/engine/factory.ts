import { createDefaultPagePresentation, createRootPagePresentation, KIT_DIAGRAM_RECT } from '../layout/kit-frame';
import { defaultNodeSize } from '../layout/placement';
import type { IdGeneratorPort } from '../ports/jobs';
import {
  asEntityId,
  bindingIdSchema,
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  modelIdSchema,
  networkIdSchema,
  nodeIdSchema,
  projectIdSchema,
  relationIdSchema,
  vertexIdSchema,
} from '../schema/common/ids';
import type { Node, RootNotation } from '../schema/process/diagram';
import type { ProjectDocument } from '../schema/project';

export const APP_VERSION = '1.0.0-bpwin';
export type { RootNotation } from '../schema/process/diagram';

export interface CreateProjectOptions {
  title: string;
  author: string;
  purpose: string;
  viewpoint: string;
  rootActivityName: string;
  notation?: RootNotation;
  frameTemplate?: 'kit-ru' | 'kit-en';
  nowIso: string;
  ids: IdGeneratorPort;
}

export function createEmptyBpwinProject(opts: CreateProjectOptions): ProjectDocument {
  const projId = projectIdSchema.parse(opts.ids.nextId('proj'));
  const modelId = modelIdSchema.parse(opts.ids.nextId('mdl'));
  const rootId = diagramIdSchema.parse(opts.ids.nextId('diag'));
  const nodeId = nodeIdSchema.parse(opts.ids.nextId('node'));

  const notation = opts.notation ?? 'IDEF0';
  const frameTemplate = opts.frameTemplate ?? 'kit-ru';
  const namedNode = { id: nodeId, name: opts.rootActivityName };
  const rootNode: Node = notation === 'IDEF0'
    ? { ...namedNode, kind: 'activity', definition: opts.purpose }
    : notation === 'DFD'
      ? { ...namedNode, kind: 'process', definition: opts.purpose }
      : { ...namedNode, kind: 'uow', context: '', elaboration: '' };
  const size = notation === 'IDEF0'
    ? defaultNodeSize('activity', true)
    : { width: Math.round(KIT_DIAGRAM_RECT.width / 3), height: Math.round(KIT_DIAGRAM_RECT.height * 0.28) };
  const rootTitle = notation === 'IDEF3'
    ? (frameTemplate === 'kit-en' ? 'Context' : 'Контекст')
    : opts.rootActivityName;
  const rootPage = createRootPagePresentation(
    notation,
    rootTitle,
    opts.author,
    opts.nowIso.slice(0, 10),
    opts.title,
    frameTemplate,
  );

  return {
    format: 'casemodel.bpw',
    schemaVersion: 1,
    appVersion: APP_VERSION,
    id: projId,
    revision: 0,
    meta: {
      title: opts.title,
      createdAt: opts.nowIso,
      updatedAt: opts.nowIso,
    },
    models: [
      {
        kind: 'process',
        id: modelId,
        title: opts.title,
        purpose: opts.purpose,
        viewpoint: opts.viewpoint,
        author: opts.author,
        root: rootId,
        diagrams: [
          {
            id: rootId,
            title: rootTitle,
            notation,
            nodes: [rootNode],
            relations: [],
            boundaries: [],
            networks: [],
          },
        ],
        decompositions: [],
        dictionary: [],
      },
    ],
    presentation: {
      nodes: {
        [nodeId]: {
          bounds: {
            x: Math.round(KIT_DIAGRAM_RECT.x + (KIT_DIAGRAM_RECT.width - size.width) / 2),
            y: Math.round(KIT_DIAGRAM_RECT.y + (KIT_DIAGRAM_RECT.height - size.height) / 2),
            ...size,
          },
          pinned: false,
        },
      },
      anchors: {},
      endOffsets: {},
      relations: {},
      styles: {},
      pages: {
        [rootId]: rootPage,
      },
    },
  };
}

export function createDemoBpwinProject(
  nowIso: string,
  ids: IdGeneratorPort,
  locale: 'ru' | 'en' = 'ru',
): ProjectDocument {
  const isRu = locale === 'ru';
  const projId = projectIdSchema.parse(ids.nextId('proj'));
  const modelId = modelIdSchema.parse(ids.nextId('mdl'));
  const dRoot = diagramIdSchema.parse(ids.nextId('diag'));
  const dA0 = diagramIdSchema.parse(ids.nextId('diag'));
  const dA1Dfd = diagramIdSchema.parse(ids.nextId('diag'));
  const dA2Idef3 = diagramIdSchema.parse(ids.nextId('diag'));
  const dA3Ostn = diagramIdSchema.parse(ids.nextId('diag'));
  const dFeo = diagramIdSchema.parse(ids.nextId('diag'));
  const dNt = diagramIdSchema.parse(ids.nextId('diag'));
  const dExp = diagramIdSchema.parse(ids.nextId('diag'));

  const nA0 = nodeIdSchema.parse(ids.nextId('node'));
  const nA1 = nodeIdSchema.parse(ids.nextId('node'));
  const nA2 = nodeIdSchema.parse(ids.nextId('node'));
  const nA3 = nodeIdSchema.parse(ids.nextId('node'));

  const cOrder = conceptIdSchema.parse(ids.nextId('con'));
  const cRules = conceptIdSchema.parse(ids.nextId('con'));
  const cInvoice = conceptIdSchema.parse(ids.nextId('con'));
  const cStaff = conceptIdSchema.parse(ids.nextId('con'));
  const cValidated = conceptIdSchema.parse(ids.nextId('con'));
  const cPacked = conceptIdSchema.parse(ids.nextId('con'));
  const cCustomer = conceptIdSchema.parse(ids.nextId('con'));
  const cDbOrders = conceptIdSchema.parse(ids.nextId('con'));

  // Boundaries on A-0
  const bRootI1 = boundaryIdSchema.parse(ids.nextId('bnd'));
  const bRootC1 = boundaryIdSchema.parse(ids.nextId('bnd'));
  const bRootO1 = boundaryIdSchema.parse(ids.nextId('bnd'));
  const bRootM1 = boundaryIdSchema.parse(ids.nextId('bnd'));

  // Boundaries on A0
  const bA0I1 = boundaryIdSchema.parse(ids.nextId('bnd'));
  const bA0C1 = boundaryIdSchema.parse(ids.nextId('bnd'));
  const bA0O1 = boundaryIdSchema.parse(ids.nextId('bnd'));
  const bA0M1 = boundaryIdSchema.parse(ids.nextId('bnd'));
  const bA0Tunnel = boundaryIdSchema.parse(ids.nextId('bnd'));

  // Root ends & relations
  const netRoot1 = networkIdSchema.parse(ids.nextId('net'));
  const netRoot2 = networkIdSchema.parse(ids.nextId('net'));
  const netRoot3 = networkIdSchema.parse(ids.nextId('net'));
  const netRoot4 = networkIdSchema.parse(ids.nextId('net'));

  const eRootInTo = endIdSchema.parse(ids.nextId('end'));
  const eRootCtrlTo = endIdSchema.parse(ids.nextId('end'));
  const eRootOutFrom = endIdSchema.parse(ids.nextId('end'));
  const eRootMechTo = endIdSchema.parse(ids.nextId('end'));

  const rRootI = relationIdSchema.parse(ids.nextId('rel'));
  const rRootC = relationIdSchema.parse(ids.nextId('rel'));
  const rRootO = relationIdSchema.parse(ids.nextId('rel'));
  const rRootM = relationIdSchema.parse(ids.nextId('rel'));

  // A0 relations + branch vertex
  const netA0_1 = networkIdSchema.parse(ids.nextId('net'));
  const netA0_2 = networkIdSchema.parse(ids.nextId('net'));
  const netA0_3 = networkIdSchema.parse(ids.nextId('net'));
  const netA0_4 = networkIdSchema.parse(ids.nextId('net'));
  const vBranch = vertexIdSchema.parse(ids.nextId('vtx'));

  const rA0_1 = relationIdSchema.parse(ids.nextId('rel'));
  const rA0_2 = relationIdSchema.parse(ids.nextId('rel'));
  const rA0_3 = relationIdSchema.parse(ids.nextId('rel'));
  const rA0_4 = relationIdSchema.parse(ids.nextId('rel'));
  const rA0_5 = relationIdSchema.parse(ids.nextId('rel'));
  const rA0_6 = relationIdSchema.parse(ids.nextId('rel'));
  const rA0_7 = relationIdSchema.parse(ids.nextId('rel'));
  const rA0_8 = relationIdSchema.parse(ids.nextId('rel'));

  const eA1In = endIdSchema.parse(ids.nextId('end'));
  const eA1Ctrl = endIdSchema.parse(ids.nextId('end'));
  const eA1Out = endIdSchema.parse(ids.nextId('end'));
  const eA2In = endIdSchema.parse(ids.nextId('end'));
  const eA2Out = endIdSchema.parse(ids.nextId('end'));
  const eA2Mech = endIdSchema.parse(ids.nextId('end'));
  const eA3Ctrl = endIdSchema.parse(ids.nextId('end'));
  const eA3In = endIdSchema.parse(ids.nextId('end'));
  const eA3Out = endIdSchema.parse(ids.nextId('end'));

  // DFD nodes on A1
  const dExt = nodeIdSchema.parse(ids.nextId('node'));
  const dProc1 = nodeIdSchema.parse(ids.nextId('node'));
  const dProc2 = nodeIdSchema.parse(ids.nextId('node'));
  const dStore = nodeIdSchema.parse(ids.nextId('node'));
  const bDfdIn = boundaryIdSchema.parse(ids.nextId('bnd'));
  const bDfdOut = boundaryIdSchema.parse(ids.nextId('bnd'));
  const rDfd1 = relationIdSchema.parse(ids.nextId('rel'));
  const rDfd2 = relationIdSchema.parse(ids.nextId('rel'));
  const rDfd3 = relationIdSchema.parse(ids.nextId('rel'));
  const rDfd4 = relationIdSchema.parse(ids.nextId('rel'));
  const rDfd5 = relationIdSchema.parse(ids.nextId('rel'));

  // IDEF3 PFDD nodes on A2
  const uow1 = nodeIdSchema.parse(ids.nextId('node'));
  const jOut = nodeIdSchema.parse(ids.nextId('node'));
  const uow2 = nodeIdSchema.parse(ids.nextId('node'));
  const uow3 = nodeIdSchema.parse(ids.nextId('node'));
  const ref1 = nodeIdSchema.parse(ids.nextId('node'));
  const rI3_1 = relationIdSchema.parse(ids.nextId('rel'));
  const rI3_2 = relationIdSchema.parse(ids.nextId('rel'));
  const rI3_3 = relationIdSchema.parse(ids.nextId('rel'));
  const rI3_4 = relationIdSchema.parse(ids.nextId('rel'));

  // IDEF3 OSTN nodes on A3
  const st1 = nodeIdSchema.parse(ids.nextId('node'));
  const st2 = nodeIdSchema.parse(ids.nextId('node'));
  const st3 = nodeIdSchema.parse(ids.nextId('node'));
  const rOstn1 = relationIdSchema.parse(ids.nextId('rel'));
  const rOstn2 = relationIdSchema.parse(ids.nextId('rel'));

  // FEO copy nodes
  const feoA1 = nodeIdSchema.parse(ids.nextId('node'));
  const feoA2 = nodeIdSchema.parse(ids.nextId('node'));
  const feoNote = nodeIdSchema.parse(ids.nextId('node'));
  const netFeo = networkIdSchema.parse(ids.nextId('net'));
  const rFeo1 = relationIdSchema.parse(ids.nextId('rel'));

  const title = isRu
    ? 'Обработка заказов интернет-магазина'
    : 'E-Commerce Order Fulfillment';
  const rootName = isRu ? 'Обработать заказ клиента' : 'Fulfill Customer Order';
  const author = isRu ? 'Системный аналитик' : 'Systems Analyst';

  return {
    format: 'casemodel.bpw',
    schemaVersion: 1,
    appVersion: APP_VERSION,
    id: projId,
    revision: 0,
    meta: {
      title,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    models: [
      {
        kind: 'process',
        id: modelId,
        title,
        purpose: isRu
          ? 'Регламентация полного цикла обработки заказа от приёма до отгрузки'
          : 'Standardize end-to-end order intake through shipment',
        viewpoint: isRu ? 'Операционный директор' : 'Operations Director',
        author,
        root: dRoot,
        costCenters: [
          {
            id: 'cc_labor',
            name: isRu ? 'Оплата труда' : 'Direct Labor',
            definition: isRu ? 'Затраты рабочего времени операторов и менеджеров' : 'Staff labor hours',
          },
          {
            id: 'cc_it',
            name: isRu ? 'ИТ / WMS инфраструктура' : 'IT / WMS Overhead',
            definition: isRu ? 'Амортизация серверов и лицензий WMS' : 'WMS hosting and licenses',
          },
          {
            id: 'cc_logistics',
            name: isRu ? 'Логистика и упаковка' : 'Packaging & Logistics',
            definition: isRu ? 'Упаковочные материалы и курьерская доставка' : 'Boxes, labels, and delivery',
          },
        ],
        abcSettings: {
          currency: isRu ? 'RUB' : 'USD',
          durationUnit: 'min',
        },
        roleGroups: [
          { id: 'rg_ops', name: isRu ? 'Операционный блок' : 'Operations Division' },
        ],
        roles: [
          { id: 'role_manager', name: isRu ? 'Менеджер заказов' : 'Order Clerk', groupId: 'rg_ops', definition: '' },
          { id: 'role_warehouse', name: isRu ? 'Кладовщик WMS' : 'Warehouse Picker', groupId: 'rg_ops', definition: '' },
          { id: 'role_courier', name: isRu ? 'Служба доставки' : 'Courier Service', groupId: 'rg_ops', definition: '' },
        ],
        udpDefinitions: [
          {
            id: 'udp_sla',
            name: isRu ? 'Целевой SLA (мин)' : 'Target SLA (min)',
            target: 'activity',
            dataType: 'integer',
            defaultValue: '30',
          },
          {
            id: 'udp_critical',
            name: isRu ? 'Критичность' : 'Criticality',
            target: 'activity',
            dataType: 'list',
            listValues: ['Low', 'Medium', 'High'],
            defaultValue: 'Medium',
          },
        ],
        udps: {},
        status: 'WORKING',
        scope: isRu ? 'Интернет-магазин B2C' : 'B2C E-Commerce Storefront',
        timeFrame: isRu ? 'As-Is 2026' : 'As-Is 2026',
        source: 'CASEMODEL BPwin Demo',
        displayOptions: {
          showShadows: true,
          markUndecomposedDiagonal: true,
          showTunnels: true,
        },
        entities: [
          {
            id: 'ent_order',
            name: isRu ? 'Заказ (Order)' : 'Order',
            definition: isRu ? 'Заказ покупателя в системе ERP/WMS' : 'Customer order entity',
            attributes: [
              { id: 'attr_order_id', name: 'order_id', dataType: 'integer' },
              { id: 'attr_order_status', name: 'status', dataType: 'varchar' },
            ],
          },
          {
            id: 'ent_stock',
            name: isRu ? 'Товарный остаток (Stock)' : 'Inventory Stock',
            definition: isRu ? 'Остатки позиций на складе' : 'Warehouse SKU balances',
            attributes: [
              { id: 'attr_sku', name: 'sku_code', dataType: 'varchar' },
              { id: 'attr_qty', name: 'qty_available', dataType: 'integer' },
            ],
          },
        ],
        resources: [
          { id: 'res_wms', name: isRu ? 'Сервер WMS' : 'WMS Server', unitCost: 35, definition: '' },
          { id: 'res_scanner', name: isRu ? 'ТСД сканер' : 'Barcode Scanner', unitCost: 15, definition: '' },
        ],
        dictionary: [
          {
            id: cOrder,
            kind: 'flow',
            name: isRu ? 'Заказ клиента' : 'Customer Order',
            definition: isRu ? 'Входящая заявка покупателя' : 'Incoming purchase request',
            parts: [],
          },
          {
            id: cRules,
            kind: 'flow',
            name: isRu ? 'Регламент продаж' : 'Sales Policy',
            definition: isRu ? 'Правила проверки и скидок' : 'Validation and pricing rules',
            parts: [],
          },
          {
            id: cInvoice,
            kind: 'flow',
            name: isRu ? 'Отгруженный заказ и чек' : 'Shipped Order & Receipt',
            definition: isRu ? 'Выполненный заказ' : 'Completed shipment package',
            parts: [],
          },
          {
            id: cStaff,
            kind: 'flow',
            name: isRu ? 'Менеджер и WMS' : 'Order Clerk & WMS',
            definition: isRu ? 'Персонал и складская система' : 'Staff and warehouse software',
            parts: [],
          },
          {
            id: cValidated,
            kind: 'flow',
            name: isRu ? 'Подтверждённый заказ' : 'Validated Order',
            definition: '',
            parts: [],
          },
          {
            id: cPacked,
            kind: 'flow',
            name: isRu ? 'Собранная посылка' : 'Packed Parcel',
            definition: '',
            parts: [],
          },
          {
            id: cCustomer,
            kind: 'external',
            name: isRu ? 'Покупатель' : 'Customer',
            definition: '',
          },
          {
            id: cDbOrders,
            kind: 'store',
            name: isRu ? 'База заказов' : 'Orders DB',
            definition: '',
          },
        ],
        diagrams: [
          {
            id: dRoot,
            notation: 'IDEF0',
            title: rootName,
            nodes: [
              { id: nA0, kind: 'activity', name: rootName },
            ],
            boundaries: [
              { id: bRootI1, side: 'left', order: 0, concept: cOrder, origin: 'authored' },
              { id: bRootC1, side: 'top', order: 0, concept: cRules, origin: 'authored' },
              { id: bRootO1, side: 'right', order: 0, concept: cInvoice, origin: 'authored' },
              { id: bRootM1, side: 'bottom', order: 0, concept: cStaff, origin: 'authored' },
            ],
            networks: [
              { id: netRoot1, vertices: [] },
              { id: netRoot2, vertices: [] },
              { id: netRoot3, vertices: [] },
              { id: netRoot4, vertices: [] },
            ],
            relations: [
              {
                id: rRootI,
                kind: 'segment',
                network: netRoot1,
                concept: cOrder,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bRootI1 }, order: 0 },
                to: { id: eRootInTo, at: { node: nA0, side: 'left' }, order: 0 },
              },
              {
                id: rRootC,
                kind: 'segment',
                network: netRoot2,
                concept: cRules,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bRootC1 }, order: 0 },
                to: { id: eRootCtrlTo, at: { node: nA0, side: 'top' }, order: 0 },
              },
              {
                id: rRootO,
                kind: 'segment',
                network: netRoot3,
                concept: cInvoice,
                from: { id: eRootOutFrom, at: { node: nA0, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bRootO1 }, order: 0 },
              },
              {
                id: rRootM,
                kind: 'segment',
                network: netRoot4,
                concept: cStaff,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bRootM1 }, order: 0 },
                to: { id: eRootMechTo, at: { node: nA0, side: 'bottom' }, order: 0 },
              },
            ],
          },
          {
            id: dA0,
            notation: 'IDEF0',
            title: rootName,
            nodes: [
              {
                id: nA1,
                kind: 'activity',
                name: isRu ? 'Принять и проверить заказ' : 'Receive & Validate Order',
                roleId: 'role_manager',
                abc: { frequency: 1, duration: 8, costs: { cc_labor: 120, cc_it: 35 } },
                udps: { udp_sla: 10, udp_critical: 'High' },
                dataUsage: [
                  { entityId: 'ent_order', create: true, retrieve: true },
                  { entityId: 'ent_stock', retrieve: true },
                ],
              },
              {
                id: nA2,
                kind: 'activity',
                name: isRu ? 'Скомплектовать товар' : 'Pick & Pack Goods',
                roleId: 'role_warehouse',
                abc: { frequency: 1, duration: 15, costs: { cc_labor: 210, cc_logistics: 85 } },
                udps: { udp_sla: 20, udp_critical: 'Medium' },
                dataUsage: [
                  { entityId: 'ent_order', retrieve: true, update: true },
                  { entityId: 'ent_stock', retrieve: true, update: true },
                ],
              },
              {
                id: nA3,
                kind: 'activity',
                name: isRu ? 'Отгрузить и закрыть заказ' : 'Ship & Close Order',
                roleId: 'role_courier',
                abc: { frequency: 1, duration: 25, costs: { cc_labor: 90, cc_logistics: 340 } },
                udps: { udp_sla: 30, udp_critical: 'High' },
              },
            ],
            boundaries: [
              { id: bA0I1, side: 'left', order: 0, concept: cOrder, origin: 'generated' },
              { id: bA0C1, side: 'top', order: 0, concept: cRules, origin: 'generated' },
              { id: bA0O1, side: 'right', order: 0, concept: cInvoice, origin: 'generated' },
              { id: bA0M1, side: 'bottom', order: 0, concept: cStaff, origin: 'generated' },
              { id: bA0Tunnel, side: 'bottom', order: 1, concept: cStaff, origin: 'authored', tunnelAbove: true },
            ],
            networks: [
              { id: netA0_1, vertices: [] },
              { id: netA0_2, vertices: [{ id: vBranch, kind: 'branch' }] },
              { id: netA0_3, vertices: [] },
              { id: netA0_4, vertices: [] },
            ],
            relations: [
              {
                id: rA0_1,
                kind: 'segment',
                network: netA0_1,
                concept: cOrder,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bA0I1 }, order: 0 },
                to: { id: eA1In, at: { node: nA1, side: 'left' }, order: 0 },
              },
              {
                id: rA0_2,
                kind: 'segment',
                network: netA0_2,
                concept: cRules,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bA0C1 }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { vertex: vBranch }, order: 0 },
              },
              {
                id: rA0_3,
                kind: 'segment',
                network: netA0_2,
                concept: cRules,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { vertex: vBranch }, order: 0 },
                to: { id: eA1Ctrl, at: { node: nA1, side: 'top' }, order: 0 },
              },
              {
                id: rA0_4,
                kind: 'segment',
                network: netA0_2,
                concept: cRules,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { vertex: vBranch }, order: 1 },
                to: { id: eA3Ctrl, at: { node: nA3, side: 'top' }, order: 0 },
              },
              {
                id: rA0_5,
                kind: 'segment',
                network: netA0_3,
                concept: cValidated,
                from: { id: eA1Out, at: { node: nA1, side: 'right' }, order: 0 },
                to: { id: eA2In, at: { node: nA2, side: 'left' }, order: 0 },
              },
              {
                id: rA0_6,
                kind: 'segment',
                network: netA0_3,
                concept: cPacked,
                from: { id: eA2Out, at: { node: nA2, side: 'right' }, order: 0 },
                to: { id: eA3In, at: { node: nA3, side: 'left' }, order: 0 },
              },
              {
                id: rA0_7,
                kind: 'segment',
                network: netA0_4,
                concept: cInvoice,
                from: { id: eA3Out, at: { node: nA3, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bA0O1 }, order: 0 },
              },
              {
                id: rA0_8,
                kind: 'segment',
                network: netA0_1,
                concept: cStaff,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bA0M1 }, order: 0 },
                to: { id: eA2Mech, at: { node: nA2, side: 'bottom' }, order: 0 },
              },
            ],
          },
          {
            id: dA1Dfd,
            notation: 'DFD',
            title: isRu ? 'Потоки приёма заказа (DFD)' : 'Order Intake Data Flows (DFD)',
            dfdStyle: 'ganeSarson',
            swimLaneRoleIds: ['role_manager', 'role_warehouse'],
            nodes: [
              { id: dExt, kind: 'external', concept: cCustomer },
              {
                id: dProc1,
                kind: 'process',
                name: isRu ? 'Проверить наличие и оплату' : 'Verify Stock & Payment',
                roleId: 'role_manager',
                abc: { frequency: 1, duration: 4, costs: { cc_labor: 60, cc_it: 20 } },
              },
              {
                id: dProc2,
                kind: 'process',
                name: isRu ? 'Зарегистрировать заказ' : 'Register Order',
                roleId: 'role_warehouse',
                abc: { frequency: 1, duration: 4, costs: { cc_labor: 60, cc_it: 15 } },
              },
              { id: dStore, kind: 'store', concept: cDbOrders },
            ],
            boundaries: [
              { id: bDfdIn, side: 'left', order: 0, concept: cOrder, origin: 'authored' },
              { id: bDfdOut, side: 'right', order: 0, concept: cValidated, origin: 'authored' },
            ],
            networks: [],
            relations: [
              {
                id: rDfd1,
                kind: 'dataFlow',
                concept: cOrder,
                arrowHead: 'single',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dExt, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dProc1, side: 'left' }, order: 0 },
              },
              {
                id: rDfd2,
                kind: 'dataFlow',
                concept: cValidated,
                arrowHead: 'double',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dProc1, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dProc2, side: 'left' }, order: 0 },
              },
              {
                id: rDfd3,
                kind: 'dataFlow',
                concept: cValidated,
                arrowHead: 'single',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dProc2, side: 'bottom' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dStore, side: 'top' }, order: 0 },
              },
              {
                id: rDfd4,
                kind: 'dataFlow',
                concept: cValidated,
                arrowHead: 'single',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dProc2, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { boundary: bDfdOut }, order: 0 },
              },
              {
                id: rDfd5,
                kind: 'dataFlow',
                concept: cRules,
                arrowHead: 'single',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dStore, side: 'left' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: dProc1, side: 'bottom' }, order: 0 },
              },
            ],
          },
          {
            id: dA2Idef3,
            notation: 'IDEF3',
            title: isRu ? 'Сценарий комплектации (IDEF3)' : 'Picking Workflow (IDEF3)',
            nodes: [
              { id: uow1, kind: 'uow', name: isRu ? 'Получить лист подбора' : 'Get Pick List', context: 'WMS', elaboration: '' },
              { id: jOut, kind: 'junction', op: 'andAsync', intent: 'out' },
              { id: uow2, kind: 'uow', name: isRu ? 'Собрать позиции со стеллажа' : 'Pick Shelf Items', context: 'Склад A', elaboration: '' },
              { id: uow3, kind: 'uow', name: isRu ? 'Упаковать и взвесить' : 'Pack & Weigh', context: 'Станция 2', elaboration: '' },
              { id: ref1, kind: 'referent', name: isRu ? 'См. DFD приёма' : 'See Intake DFD', referentType: 'goto', target: { diagram: dA1Dfd } },
            ],
            boundaries: [],
            networks: [],
            relations: [
              {
                id: rI3_1,
                kind: 'precedence',
                label: '',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: uow1, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: jOut, side: 'left' }, order: 0 },
              },
              {
                id: rI3_2,
                kind: 'precedence',
                label: isRu ? 'параллельно' : 'parallel',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: jOut, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: uow2, side: 'left' }, order: 0 },
              },
              {
                id: rI3_3,
                kind: 'objectFlow',
                label: isRu ? 'тара' : 'box',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: jOut, side: 'bottom' }, order: 1 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: uow3, side: 'left' }, order: 0 },
              },
              {
                id: rI3_4,
                kind: 'relational',
                label: isRu ? 'ссылка' : 'ref',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: uow1, side: 'bottom' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: ref1, side: 'top' }, order: 0 },
              },
            ],
          },
          {
            id: dA3Ostn,
            notation: 'IDEF3_OSTN',
            title: isRu ? 'Состояния заказа (OSTN)' : 'Order State Transitions (OSTN)',
            nodes: [
              { id: st1, kind: 'objectState', name: isRu ? 'Заказ собран' : 'Order Packed', stateCode: 'S1' },
              { id: st2, kind: 'objectState', name: isRu ? 'Передан курьеру' : 'Handed to Courier', stateCode: 'S2' },
              { id: st3, kind: 'objectState', name: isRu ? 'Доставлен клиенту' : 'Delivered', stateCode: 'S3' },
            ],
            boundaries: [],
            networks: [],
            relations: [
              {
                id: rOstn1,
                kind: 'stateTransition',
                label: isRu ? 'акт приёма-передачи' : 'handover act',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: st1, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: st2, side: 'left' }, order: 0 },
              },
              {
                id: rOstn2,
                kind: 'stateTransition',
                label: isRu ? 'подпись клиента' : 'customer sign-off',
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: st2, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: st3, side: 'left' }, order: 0 },
              },
            ],
          },
          {
            id: dFeo,
            notation: 'FEO',
            title: isRu ? 'Пояснительная диаграмма FEO' : 'FEO Exposition View',
            sourceDiagramId: dA0,
            nodes: [
              { id: feoA1, kind: 'activity', name: isRu ? 'Приём заказа' : 'Order Intake' },
              { id: feoA2, kind: 'activity', name: isRu ? 'Экспресс-выдача' : 'Express Dispatch' },
              { id: feoNote, kind: 'note', text: isRu ? 'FEO: иллюстративный вид без проверки баланса ICOM' : 'FEO: exposition view isolated from model checks' },
            ],
            boundaries: [],
            networks: [{ id: netFeo, vertices: [] }],
            relations: [
              {
                id: rFeo1,
                kind: 'segment',
                network: netFeo,
                concept: cValidated,
                from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: feoA1, side: 'right' }, order: 0 },
                to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: feoA2, side: 'left' }, order: 0 },
              },
            ],
          },
          {
            id: dNt,
            notation: 'NODE_TREE',
            title: isRu ? 'Дерево узлов модели' : 'Model Node Tree',
            nodeTreeConfig: { rootNodeId: nA0, maxDepth: 4, style: 'tree' },
            nodes: [],
            boundaries: [],
            networks: [],
            relations: [],
          },
          {
            id: dExp,
            notation: 'TEXT_ONLY',
            title: isRu ? 'Пояснительная записка (Text-Only)' : 'Exposition Notes (Text-Only)',
            expositionText: isRu
              ? '1. Все заказы проходят обязательную проверку оплаты и остатков в WMS (A1).\n2. Комплектация выполняется по правилу FIFO с использованием сканеров штрихкодов (A2).\n3. Контроль SLA: суммарное время обработки до передачи курьеру не должно превышать 60 минут.'
              : '1. All orders undergo stock and payment verification in WMS (A1).\n2. Picking follows FIFO warehouse rules with barcode scanners (A2).\n3. SLA target: total processing before courier handoff must stay within 60 minutes.',
            nodes: [],
            boundaries: [],
            networks: [],
            relations: [],
          },
        ],
        decompositions: [
          {
            id: decompositionIdSchema.parse(ids.nextId('dec')),
            parentNode: nA0,
            child: dA0,
            policy: 'icom',
            bindings: [
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'I', order: 0, state: 'bound', parent: eRootInTo, targets: [{ boundary: bA0I1 }] },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'C', order: 0, state: 'bound', parent: eRootCtrlTo, targets: [{ boundary: bA0C1 }] },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'O', order: 0, state: 'bound', parent: eRootOutFrom, targets: [{ boundary: bA0O1 }] },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'M', order: 0, state: 'bound', parent: eRootMechTo, targets: [{ boundary: bA0M1 }] },
            ],
          },
          {
            id: decompositionIdSchema.parse(ids.nextId('dec')),
            parentNode: nA1,
            child: dA1Dfd,
            policy: 'toDfd',
            bindings: [
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'I', order: 0, state: 'bound', parent: eA1In, targets: [{ boundary: bDfdIn }] },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'C', order: 0, state: 'excluded', parent: eA1Ctrl, reason: 'Control policy' },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'O', order: 0, state: 'bound', parent: eA1Out, targets: [{ boundary: bDfdOut }] },
            ],
          },
          {
            id: decompositionIdSchema.parse(ids.nextId('dec')),
            parentNode: nA2,
            child: dA2Idef3,
            policy: 'toIdef3',
            bindings: [
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'I', order: 0, state: 'excluded', parent: eA2In, reason: 'IDEF3 process scenario' },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'O', order: 0, state: 'excluded', parent: eA2Out, reason: 'IDEF3 process scenario' },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'M', order: 0, state: 'excluded', parent: eA2Mech, reason: 'IDEF3 process scenario' },
            ],
          },
          {
            id: decompositionIdSchema.parse(ids.nextId('dec')),
            parentNode: nA3,
            child: dA3Ostn,
            policy: 'toIdef3',
            bindings: [
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'C', order: 0, state: 'excluded', parent: eA3Ctrl, reason: 'OSTN state view' },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'I', order: 0, state: 'excluded', parent: eA3In, reason: 'OSTN state view' },
              { id: bindingIdSchema.parse(ids.nextId('bndg')), role: 'O', order: 0, state: 'excluded', parent: eA3Out, reason: 'OSTN state view' },
            ],
          },
        ],
      },
    ],
    presentation: {
      nodes: {
        [nA0]: { bounds: { x: 520, y: 360, width: 220, height: 132 }, pinned: false },
        [nA1]: { bounds: { x: 220, y: 200, width: 176, height: 96 }, pinned: false },
        [nA2]: { bounds: { x: 540, y: 370, width: 176, height: 96 }, pinned: false },
        [nA3]: { bounds: { x: 860, y: 540, width: 176, height: 96 }, pinned: false },
        [dExt]: { bounds: { x: 140, y: 260, width: 148, height: 82 }, pinned: false },
        [dProc1]: { bounds: { x: 390, y: 250, width: 164, height: 96 }, pinned: false },
        [dProc2]: { bounds: { x: 670, y: 250, width: 164, height: 96 }, pinned: false },
        [dStore]: { bounds: { x: 666, y: 470, width: 172, height: 66 }, pinned: false },
        [uow1]: { bounds: { x: 170, y: 260, width: 170, height: 96 }, pinned: false },
        [jOut]: { bounds: { x: 430, y: 280, width: 42, height: 54 }, pinned: false },
        [uow2]: { bounds: { x: 600, y: 180, width: 176, height: 94 }, pinned: false },
        [uow3]: { bounds: { x: 600, y: 380, width: 176, height: 94 }, pinned: false },
        [ref1]: { bounds: { x: 178, y: 470, width: 156, height: 76 }, pinned: false },
        [st1]: { bounds: { x: 160, y: 340, width: 176, height: 80 }, pinned: false },
        [st2]: { bounds: { x: 520, y: 340, width: 176, height: 80 }, pinned: false },
        [st3]: { bounds: { x: 880, y: 340, width: 176, height: 80 }, pinned: false },
        [feoA1]: { bounds: { x: 260, y: 260, width: 176, height: 96 }, pinned: false },
        [feoA2]: { bounds: { x: 680, y: 400, width: 176, height: 96 }, pinned: false },
        [feoNote]: { bounds: { x: 240, y: 520, width: 320, height: 74 }, pinned: false },
      },
      anchors: {
        [bRootI1]: { x: 28, y: 426 },
        [bRootC1]: { x: 630, y: 96 },
        [bRootO1]: { x: 1252, y: 426 },
        [bRootM1]: { x: 630, y: 804 },
        [bA0I1]: { x: 28, y: 248 },
        [bA0C1]: { x: 630, y: 96 },
        [bA0O1]: { x: 1252, y: 588 },
        [bA0M1]: { x: 630, y: 804 },
        [bA0Tunnel]: { x: 940, y: 804 },
        [vBranch]: { x: 630, y: 160 },
        [bDfdIn]: { x: 28, y: 298 },
        [bDfdOut]: { x: 1252, y: 298 },
      },
      endOffsets: {},
      relations: {
        [rRootI]: {
          waypoints: [],
          labelAt: { x: 220, y: 360 },
          showSquiggle: true,
        },
      },
      styles: {},
      pages: {
        [dRoot]: createDefaultPagePresentation(rootName, 'A-0', author, nowIso.slice(0, 10), title, true, isRu ? 'kit-ru' : 'kit-en'),
        [dA0]: createDefaultPagePresentation(rootName, 'A0', author, nowIso.slice(0, 10), title, true, isRu ? 'kit-ru' : 'kit-en'),
        [dA1Dfd]: createDefaultPagePresentation(isRu ? 'Потоки приёма заказа' : 'Order Intake DFD', 'A1', author, nowIso.slice(0, 10), title, true, isRu ? 'kit-ru' : 'kit-en'),
        [dA2Idef3]: createDefaultPagePresentation(isRu ? 'Сценарий комплектации' : 'Picking Workflow', 'A2', author, nowIso.slice(0, 10), title, true, isRu ? 'kit-ru' : 'kit-en'),
        [dA3Ostn]: createDefaultPagePresentation(isRu ? 'Состояния заказа' : 'Order States', 'A3', author, nowIso.slice(0, 10), title, true, isRu ? 'kit-ru' : 'kit-en'),
        [dFeo]: createDefaultPagePresentation(isRu ? 'Пояснительная FEO' : 'FEO View', 'A0F1', author, nowIso.slice(0, 10), title, true, isRu ? 'kit-ru' : 'kit-en'),
        [dNt]: createDefaultPagePresentation(isRu ? 'Дерево узлов' : 'Node Tree', 'NT1', author, nowIso.slice(0, 10), title, true, isRu ? 'kit-ru' : 'kit-en'),
        [dExp]: createDefaultPagePresentation(isRu ? 'Пояснительная записка' : 'Exposition Notes', 'EXP1', author, nowIso.slice(0, 10), title, true, isRu ? 'kit-ru' : 'kit-en'),
      },
    },
  };
}

export type { asEntityId };
