'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BrowserExportAdapter } from '../../adapters/export/browser-exporter';
import { BrowserFileDownloadAdapter } from '../../adapters/files/browser-download';
import { readProjectFile } from '../../adapters/files/read-project-file';
import { ElkPlacementAdapter } from '../../adapters/layout/elk-placement';
import { LocalStorageProjectRepository } from '../../adapters/persistence/local-storage-repository';
import { BrowserClock, BrowserIdGenerator } from '../../adapters/runtime/browser-ports';
import { PureFileImportPort, WorkbenchService } from '../../application/workbench-service';
import { importProjectBytes, MAX_PROJECT_FILE_BYTES } from '../../application/import-project';
import { BpwinWorkbench } from '../../components/bpwin/BpwinWorkbench';
import {
  WorkbenchProvider,
  type WorkbenchRuntime,
} from '../../components/bpwin/WorkbenchContext';
import { renderSceneToPngIsolated } from '../../components/export/ExportRenderer';
import { createDemoBpwinProject, createEmptyBpwinProject } from '../../core/engine/factory';
import type { ExportRequest } from '../../core/ports/export';
import type { DiagramId, ProjectId } from '../../core/schema/common/ids';
import { decodeProjectDocument } from '../../core/validators/structure';
import { formatOpenFileError, formatRepoError } from '../../i18n/catalog';
import { createWorkbenchStore } from '../../store/workbench-store';
import { LayoutWorkerClient } from '../../workers/layout-client';

export function EditorEntry() {
  const searchParams = useSearchParams();
  const projectParam = searchParams.get('project');
  const demoParam = searchParams.get('demo');
  const locale = searchParams.get('lang') === 'en' ? 'en' : 'ru';

  const [runtime] = useState(() => {
    const ids = new BrowserIdGenerator();
    const clock = new BrowserClock();
    const importer = new PureFileImportPort();
    const downloader = new BrowserFileDownloadAdapter();
    const placement = new ElkPlacementAdapter();
    const workerClient = new LayoutWorkerClient();
    const exporter = new BrowserExportAdapter({
      renderPngIsolated: (scene) => renderSceneToPngIsolated(scene),
    });

    let storeRef: ReturnType<typeof createWorkbenchStore> | null = null;

    const repository = new LocalStorageProjectRepository({
      onLockLost: (pid) => {
        const st = storeRef?.getState();
        if (st && st.doc.id === pid) {
          st.setReadOnlyMode(true);
        }
      },
    });

    const service = new WorkbenchService({
      ids,
      clock,
      repository,
      exporter,
      importer,
    });

    const initialDoc =
      demoParam === '1'
        ? createDemoBpwinProject(clock.nowIso(), ids, locale)
        : createEmptyBpwinProject({
            title: 'Новая модель BPwin',
            author: 'Аналитик',
            purpose: 'Описание и регламентация процесса',
            viewpoint: 'Руководитель проекта',
            rootActivityName: 'Основной процесс',
            nowIso: clock.nowIso(),
            ids,
          });

    const store = createWorkbenchStore({ initialDoc, service, ids, clock });
    store.getState().setLocale(locale);
    storeRef = store;

    return {
      ids,
      clock,
      repository,
      exporter,
      importer,
      downloader,
      placement,
      workerClient,
      service,
      store,
    };
  });

  const { store, service, repository, downloader, placement, workerClient, ids } = runtime;
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveInFlightRef = useRef(false);

  const triggerCheckModel = useCallback(async () => {
    const snap = store.getState();
    const openId = snap.openId;
    const rev = snap.doc.revision;
    const reply = await service.checkWholeModel(snap.doc, openId);
    if (!reply.result.ok) {
      store.getState().setValidationResult(openId, rev, {
        status: 'failed',
        revision: rev,
        reason: reply.result.error,
      });
      return;
    }
    const issues = reply.result.value.issues;
    const errCount = issues.filter((i) => i.severity === 'error').length;
    const nextState =
      errCount > 0
        ? ({ status: 'errors', revision: rev, issues } as const)
        : issues.length > 0
          ? ({ status: 'warnings', revision: rev, issues } as const)
          : ({ status: 'valid', revision: rev, issues: [] as [] } as const);
    store.getState().setValidationResult(openId, rev, nextState);
  }, [service, store]);

  const triggerSaveNow = useCallback(async () => {
    if (saveInFlightRef.current) return;
    const st = store.getState();
    if (st.readOnlyMode) return;
    saveInFlightRef.current = true;
    st.setSaveStatus({ state: 'saving' });
    const res = await repository.save(st.doc, st.storedRevision);
    saveInFlightRef.current = false;
    const current = store.getState();
    if (current.openId !== st.openId) return;
    if (res.ok) {
      current.setStoredRevision(res.value.revision);
      if (current.doc.revision !== res.value.revision) return;
      current.setSaveStatus({
        state: 'saved',
        revision: res.value.revision,
        at: runtime.clock.nowIso(),
      });
    } else {
      store.getState().setSaveStatus({ state: 'failed', error: res.error });
      store.getState().setLastError(formatRepoError(res.error, store.getState().locale));
    }
  }, [repository, runtime.clock, store]);

  const triggerExport = useCallback(
    async (request: ExportRequest) => {
      const st = store.getState();
      const reply = await service.exportProjectSnapshot(request, st.doc, st.openId);
      if (reply.result.ok) {
        downloader.download(reply.result.value);
      } else {
        st.setLastError(`Export error: ${reply.result.error.code}`);
      }
    },
    [downloader, service, store],
  );

  const triggerImportFile = useCallback(
    async (file: File) => {
      const { openId, doc } = store.getState();
      const bytes = await readProjectFile(file, MAX_PROJECT_FILE_BYTES);
      const res = bytes.ok ? await importProjectBytes(file.name, bytes.value, {
        ids, clock: runtime.clock, json: runtime.importer,
      }) : bytes;
      const st = store.getState();
      if (st.openId !== openId || st.doc.revision !== doc.revision) return;
      if (!res.ok) {
        st.setLastError(file.name.toLowerCase().endsWith('.bp1')
          ? (st.locale === 'ru'
            ? 'Не удалось прочитать этот файл .bp1. Попробуйте пересохранить его в BPwin 4.1 или экспортировать в XML/IDL.'
            : 'Could not read this .bp1 file. Try re-saving it in BPwin 4.1 or exporting to XML/IDL.')
          : formatOpenFileError(res.error, st.locale));
        return;
      }
      if (res.value.id === st.doc.id) {
        st.setActiveDialog({ kind: 'importConflict', imported: res.value });
        return;
      }
      const locked = await repository.acquireWriterLock?.(res.value.id);
      const current = store.getState();
      if (current.openId !== openId || current.doc.revision !== doc.revision) {
        if (locked) repository.releaseWriterLock(res.value.id);
        return;
      }
      st.setReadOnlyMode(locked === false);
      st.replaceProject(res.value, null);
    },
    [ids, repository, runtime.clock, runtime.importer, store],
  );

  const triggerRecover = useCallback(async () => {
    const st = store.getState();
    const rec = await repository.recover(st.doc.id);
    if (!rec.ok) {
      st.setLastError(formatRepoError(rec.error, st.locale));
      return;
    }
    const decoded = decodeProjectDocument(rec.value.raw);
    if (!decoded.ok) {
      st.setLastError(formatOpenFileError(decoded.error, st.locale));
      return;
    }
    st.replaceProject(decoded.value, rec.value.storedRevision);
  }, [repository, store]);

  const triggerAutoLayout = useCallback(
    async (diagramId: DiagramId) => {
      const st = store.getState();
      const diag = st.doc.models[0].diagrams.find((d) => d.id === diagramId);
      if (!diag) return;
      const bounds: Record<string, { x: number; y: number; width: number; height: number }> = {};
      const pins: Record<string, boolean> = {};
      for (const n of diag.nodes) {
        const np = st.doc.presentation.nodes[n.id];
        if (np) {
          bounds[n.id] = np.bounds;
          pins[n.id] = np.pinned;
        }
      }
      const reply = await placement.place(
        {
          openId: st.openId,
          projectId: st.doc.id,
          modelId: st.doc.models[0].id,
          revision: st.doc.revision,
          jobId: ids.nextId('job') as never,
          task: 'place',
          diagramId,
        },
        'auto',
        diag,
        bounds,
        {},
        pins,
        { horizontalGap: 72, verticalGap: 56, diagramPadding: 48 },
        1,
      );
      if (reply.result.ok) {
        store.getState().dispatchCommand({
          kind: 'applyAutoLayout',
          diagram: diagramId,
          bounds: reply.result.value,
        });
      }
    },
    [ids, placement, store],
  );

  const openProjectById = useCallback(
    async (id: ProjectId) => {
      const loaded = await repository.load(id);
      if (!loaded.ok) {
        store.getState().setLastError(formatRepoError(loaded.error, store.getState().locale));
        return;
      }
      const decoded = decodeProjectDocument(loaded.value.raw);
      if (!decoded.ok) {
        store.getState().setLastError(formatOpenFileError(decoded.error, store.getState().locale));
        return;
      }
      const locked = await repository.acquireWriterLock?.(id);
      store.getState().setReadOnlyMode(locked === false);
      store.getState().replaceProject(decoded.value, loaded.value.storedRevision);
    },
    [repository, store],
  );

  // Load requested ?project=ID on mount
  useEffect(() => {
    if (projectParam) {
      void openProjectById(projectParam as ProjectId);
    } else {
      const initialId = store.getState().doc.id;
      void repository.acquireWriterLock?.(initialId).then((okLock) => {
        if (!okLock) store.getState().setReadOnlyMode(true);
      });
    }
    return () => {
      workerClient.dispose();
    };
  }, [openProjectById, projectParam, repository, store, workerClient]);

  // Subscribe to document revision changes for validation, worker routing, and 500ms debounced autosave
  useEffect(() => {
    let prevOpenId = store.getState().openId;
    let prevRev = -1;
    let prevDiagId = store.getState().activeWindowId;

    const runDerived = () => {
      const st = store.getState();
      const rev = st.doc.revision;
      const diagId = st.activeWindowId;

      // A newly opened project may have the same revision as the initial document.
      const revChanged = st.openId !== prevOpenId || rev !== prevRev;
      if (revChanged) {
        prevOpenId = st.openId;
        prevRev = rev;
        void triggerCheckModel();

        if (!st.readOnlyMode && st.saveStatus.state === 'changed') {
          if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
          autosaveTimerRef.current = setTimeout(() => {
            void triggerSaveNow();
          }, 500);
        }
      }

      if (revChanged || diagId !== prevDiagId || !st.routesByDiagram[diagId]) {
        prevDiagId = diagId;
        const diag = st.doc.models[0].diagrams.find((d) => d.id === diagId);
        if (diag && diag.notation !== 'NODE_TREE') {
          void workerClient
            .routeDiagram(rev, diag, st.doc.presentation)
            .then((routes) => {
              store.getState().setDiagramRoutes(diagId, rev, routes);
            });
        }
      }
    };

    runDerived();
    const unsub = store.subscribe(() => {
      runDerived();
    });
    return () => {
      unsub();
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [store, triggerCheckModel, triggerSaveNow, workerClient]);

  const contextValue: WorkbenchRuntime = useMemo(
    () => ({
      store,
      ids,
      clock: runtime.clock,
      repository,
      placement,
      downloader,
      triggerExport,
      triggerSaveNow,
      triggerImportFile,
      triggerRecover,
      triggerAutoLayout,
      triggerCheckModel,
      openProjectById,
    }),
    [
      downloader,
      ids,
      openProjectById,
      placement,
      repository,
      runtime.clock,
      store,
      triggerAutoLayout,
      triggerCheckModel,
      triggerExport,
      triggerImportFile,
      triggerRecover,
      triggerSaveNow,
    ],
  );

  return (
    <WorkbenchProvider value={contextValue}>
      <BpwinWorkbench />
    </WorkbenchProvider>
  );
}
