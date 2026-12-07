'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { ExportRequest, FileDownloadPort } from '../../core/ports/export';
import type { PlacementPort } from '../../core/ports/geometry';
import type { ClockPort, IdGeneratorPort } from '../../core/ports/jobs';
import type { ProjectRepositoryPort } from '../../core/ports/repository';
import type { DiagramId } from '../../core/schema/common/ids';
import type { ProjectDocument } from '../../core/schema/project';
import type { WorkbenchSlice, WorkbenchStore } from '../../store/workbench-store';

export interface WorkbenchRuntime {
  store: WorkbenchStore;
  ids: IdGeneratorPort;
  clock: ClockPort;
  repository: ProjectRepositoryPort;
  placement: PlacementPort;
  downloader: FileDownloadPort;
  triggerExport: (request: ExportRequest) => Promise<void>;
  triggerSaveNow: () => Promise<void>;
  triggerImportFile: (file: File) => Promise<void>;
  triggerRecover: () => Promise<void>;
  triggerAutoLayout: (diagramId: DiagramId) => Promise<void>;
  triggerCheckModel: () => Promise<void>;
  openProjectById: (id: ProjectDocument['id']) => Promise<void>;
}

const WorkbenchCtx = createContext<WorkbenchRuntime | null>(null);

export const WorkbenchProvider = WorkbenchCtx.Provider;

export function useWorkbenchRuntime(): WorkbenchRuntime {
  const ctx = useContext(WorkbenchCtx);
  if (!ctx) {
    throw new Error('WorkbenchRuntime missing in React tree');
  }
  return ctx;
}

export function useWorkbenchSelector<T>(selector: (state: WorkbenchSlice) => T): T {
  const { store } = useWorkbenchRuntime();
  return useStore(store, selector);
}
