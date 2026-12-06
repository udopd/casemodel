'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { BrowserExportAdapter } from '@/adapters/export/browser-exporter';
import { downloadFileArtifact } from '@/adapters/files/browser-download';
import { LayoutWorkerClient } from '@/workers/layout-client';
import { createScenePreparation } from '@/application/workbench';
import { DomTextMeasurementAdapter } from '@/adapters/measurement/dom-text-measurement';
import {
  LocalStorageProjectRepository,
  TabWriterLock,
  browserActiveProjectSession,
  browserFileImportPort,
} from '@/adapters/persistence/local-storage-repository';
import { browserClockPort, browserIdGeneratorPort } from '@/adapters/runtime/browser-ports';
import { WorkbenchShell } from '@/components/workbench/WorkbenchShell';
import { formatDiagnosticMessageRu } from '@/i18n/ru';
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
  type ProjectId,
} from '@/core/schema';

function createBuiltInSampleDocument(): ProjectDocument {
  const projectId = projectIdSchema.parse('prj_demo_order');
  const modelId = modelIdSchema.parse('mdl_demo_order');
  const rootId = diagramIdSchema.parse('dgm_demo_root');
  const childId = diagramIdSchema.parse('dgm_demo_a0');
  const nodA0 = nodeIdSchema.parse('nod_demo_a0');
  const nodA1 = nodeIdSchema.parse('nod_demo_a1');
  const nodA2 = nodeIdSchema.parse('nod_demo_a2');
  const nodA3 = nodeIdSchema.parse('nod_demo_a3');
  const conOrder = conceptIdSchema.parse('con_demo_order');
  const conInvoice = conceptIdSchema.parse('con_demo_invoice');
  const conWrong = conceptIdSchema.parse('con_demo_wrong');
  const bndRootIn = boundaryIdSchema.parse('bnd_demo_root_in');
  const bndChildIn = boundaryIdSchema.parse('bnd_demo_child_in');
  const endParentIn = endIdSchema.parse('end_demo_parent_in');
  const netRoot = networkIdSchema.parse('net_demo_root');
  const netChild1 = networkIdSchema.parse('net_demo_c1');
  const netChild2 = networkIdSchema.parse('net_demo_c2');
  const netChildWrong = networkIdSchema.parse('net_demo_wrong');
  const timestamp = isoDateTimeSchema.parse('2026-11-27T12:00:00.000Z');

  return {
    format: 'casemodel.bpw',
    schemaVersion: 1,
    appVersion: '0.1.0',
    id: projectId,
    revision: 1,
    meta: { title: 'Обработка заказа клиента', createdAt: timestamp, updatedAt: timestamp },
    models: [
      {
        kind: 'process',
        id: modelId,
        title: 'Обработка заказа клиента',
        purpose: 'Учебная демонстрация IDEF0',
        viewpoint: 'Менеджер',
        author: 'Аналитик',
        root: rootId,
        dictionary: [
          { id: conOrder, kind: 'flow', name: 'Заказ клиента', definition: '', parts: [] },
          { id: conInvoice, kind: 'flow', name: 'Счёт на оплату', definition: '', parts: [] },
          { id: conWrong, kind: 'flow', name: 'Возврат (ошибка грани)', definition: '', parts: [] },
        ],
        diagrams: [
          {
            id: rootId,
            notation: 'IDEF0',
            title: 'Обработать заказ клиента',
            nodes: [{ id: nodA0, kind: 'activity', name: 'Обработать заказ клиента' }],
            boundaries: [{ id: bndRootIn, side: 'left', order: 1, concept: conOrder, origin: 'authored' }],
            networks: [{ id: netRoot, vertices: [] }],
            relations: [
              {
                id: relationIdSchema.parse('rel_demo_root'),
                kind: 'segment',
                network: netRoot,
                concept: conOrder,
                from: { id: endIdSchema.parse('end_demo_root_src'), at: { boundary: bndRootIn }, order: 1 },
                to: { id: endParentIn, at: { node: nodA0, side: 'left' }, order: 1 },
              },
            ],
          },
          {
            id: childId,
            notation: 'IDEF0',
            title: 'Обработать заказ клиента',
            nodes: [
              { id: nodA1, kind: 'activity', name: 'Проверить наличие' },
              { id: nodA2, kind: 'activity', name: 'Оформить счёт' },
              { id: nodA3, kind: 'activity', name: 'Передать на отгрузку' },
            ],
            boundaries: [{ id: bndChildIn, side: 'left', order: 1, concept: conOrder, origin: 'generated' }],
            networks: [
              { id: netChild1, vertices: [] },
              { id: netChild2, vertices: [] },
              { id: netChildWrong, vertices: [] },
            ],
            relations: [
              {
                id: relationIdSchema.parse('rel_demo_c1'),
                kind: 'segment',
                network: netChild1,
                concept: conOrder,
                from: { id: endIdSchema.parse('end_demo_c1_a'), at: { boundary: bndChildIn }, order: 1 },
                to: { id: endIdSchema.parse('end_demo_c1_b'), at: { node: nodA1, side: 'left' }, order: 1 },
              },
              {
                id: relationIdSchema.parse('rel_demo_c2'),
                kind: 'segment',
                network: netChild2,
                concept: conInvoice,
                from: { id: endIdSchema.parse('end_demo_c2_a'), at: { node: nodA1, side: 'right' }, order: 1 },
                to: { id: endIdSchema.parse('end_demo_c2_b'), at: { node: nodA2, side: 'left' }, order: 1 },
              },
              {
                id: relationIdSchema.parse('rel_demo_wrong'),
                kind: 'segment',
                network: netChildWrong,
                concept: conWrong,
                from: { id: endIdSchema.parse('end_demo_wrong_a'), at: { node: nodA2, side: 'left' }, order: 2 },
                to: { id: endIdSchema.parse('end_demo_wrong_b'), at: { node: nodA3, side: 'right' }, order: 1 },
              },
            ],
          },
        ],
        decompositions: [
          {
            id: decompositionIdSchema.parse('dec_demo_a0'),
            parentNode: nodA0,
            child: childId,
            policy: 'icom',
            bindings: [
              {
                id: bindingIdSchema.parse('bndg_demo_in'),
                role: 'I',
                order: 1,
                state: 'bound',
                parent: endParentIn,
                targets: [{ boundary: bndChildIn }],
              },
            ],
          },
        ],
      },
    ],
    presentation: {
      nodes: {
        [nodA0]: { bounds: { x: 400, y: 240, width: 220, height: 110 }, pinned: true },
        [nodA1]: { bounds: { x: 156, y: 120, width: 200, height: 96 }, pinned: true },
        [nodA2]: { bounds: { x: 420, y: 250, width: 200, height: 96 }, pinned: true },
        [nodA3]: { bounds: { x: 684, y: 380, width: 200, height: 96 }, pinned: true },
      },
      anchors: {
        [bndRootIn]: { x: 24, y: 295 },
        [bndChildIn]: { x: 24, y: 168 },
      },
      endOffsets: {},
      relations: {},
      styles: {},
      pages: {
        [rootId]: {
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
        [childId]: {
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

export function EditorEntry() {
  const writerId = useMemo(() => browserIdGeneratorPort.nextId('tab'), []);
  const repository = useMemo(() => new LocalStorageProjectRepository(undefined, writerId), [writerId]);
  const layout = useMemo(() => new LayoutWorkerClient(), []);
  useEffect(() => () => layout.dispose(), [layout]);
  const textMeasurementPort = useMemo(() => new DomTextMeasurementAdapter(), []);
  const prepareScene = useMemo(() => createScenePreparation(textMeasurementPort, layout, browserIdGeneratorPort), [layout, textMeasurementPort]);
  const acquireTabLock = useCallback(
    (projectId: ProjectId, onReadOnlyChange: (readOnly: boolean) => void) =>
      new TabWriterLock(projectId, writerId, onReadOnlyChange),
    [writerId],
  );

  return (
    <WorkbenchShell
      clock={browserClockPort}
      ids={browserIdGeneratorPort}
      repository={repository}
      fileImporter={browserFileImportPort}
      placementPort={layout}
      textMeasurementPort={textMeasurementPort}
      computePort={layout}
      createExporter={options => new BrowserExportAdapter({ ...options, formatDiagnostic: formatDiagnosticMessageRu }, prepareScene, browserIdGeneratorPort).exportSnapshot}
      acquireTabLock={acquireTabLock}
      activeProjectPointer={browserActiveProjectSession}
      onDownloadArtifact={downloadFileArtifact}
      sampleDocumentFactory={createBuiltInSampleDocument}
    />
  );
}
