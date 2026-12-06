import { describe, expect, it, vi } from 'vitest';
import { DomTextMeasurementAdapter } from '@/adapters/measurement/dom-text-measurement';
import { buildAutoLayoutActionForDiagram, createScenePreparation } from '@/application/workbench';
import type { ExportError, ExportRequest, ExportSnapshot, FileArtifact } from '@/core/ports/export';
import type { PlacementPort, PlacementReply, PlacementRequest } from '@/core/ports/geometry';
import { matchesJob, type DiagramJob, type JobReply, type ModelJob } from '@/core/ports/jobs';
import {
  diagramIdSchema, err, jobIdSchema, modelIdSchema, ok, openIdSchema, projectIdSchema,
} from '@/core/schema';
import { createWorkbenchStore } from '@/store/workbench-store';
import { measurementDouble, routingDouble, testIds, testSnapshot } from '../../fixtures/contracts/diagram-drivers';
import { createSharedSampleProject } from '../../fixtures/shared/sample-project';
import type { CheckModel } from '@/core/ports/check';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

const clock = { nowIso: () => '2026-12-02T12:00:00.000Z' };

describe('workbench driver job acceptance', () => {
  it('ignores mismatched and superseded worker checks and publishes failures without certifying the model', async () => {
    const doc = createSharedSampleProject();
    const ids = testIds();
    const store = createWorkbenchStore(doc, 'open_driver', ids);
    const pending: Array<{ job: Parameters<CheckModel>[0]; result: ReturnType<typeof deferred<ReturnType<CheckModel>>> }> = [];
    store.getState().setComputePort({ checkModel(job) {
      const result = deferred<ReturnType<CheckModel>>();
      pending.push({ job, result });
      return result.promise;
    } }, ids);
    const unchecked = store.getState().validation;
    const wrong = pending[0]!;
    wrong.result.resolve({ job: { ...wrong.job, projectId: projectIdSchema.parse('wrong_project') }, result: ok({ coverage: 'wholeModel', issues: [] }) });
    await Promise.resolve();
    expect(store.getState().validation).toBe(unchecked);
    store.getState().revalidateModel(ids);
    store.getState().revalidateModel(ids);
    const old = pending[1]!;
    old.result.resolve({ job: old.job, result: ok({ coverage: 'wholeModel', issues: [] }) });
    await Promise.resolve();
    expect(store.getState().validation.checkedRevision).toBeNull();
    const current = pending[2]!;
    current.result.resolve({ job: current.job, result: err('failed') });
    await vi.waitFor(() => expect(store.getState().validation).not.toBe(unchecked));
    expect(store.getState().validation.state).toBe('failed');
    store.getState().setComputePort({ checkModel: async () => { throw new Error('Worker failed'); } }, ids);
    await Promise.resolve();
    await Promise.resolve();
    expect(store.getState().validation.state).toBe('failed');
    store.getState().setComputePort(null);
  });

  it('drops stale or mismatched placement successes, errors and cancellations at the same revision', async () => {
    const doc = createSharedSampleProject();
    const ids = testIds();
    const store = createWorkbenchStore(doc, 'open_driver', ids);
    const pending: Array<{ request: PlacementRequest; result: ReturnType<typeof deferred<PlacementReply>> }> = [];
    const port: PlacementPort = { place(request) {
      const result = deferred<PlacementReply>();
      pending.push({ request, result });
      return result.promise;
    } };
    const layout = () => store.getState().runAutoLayout(port, measurementDouble, clock, ids);
    const first = layout();
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    const second = layout();
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    const [old, current] = pending;
    old!.result.resolve({ job: old!.request.job, result: err({ code: 'noSpace', subjects: [] }) });
    expect(await first).toBeNull();
    current!.result.resolve({ job: { ...current!.request.job, diagramId: diagramIdSchema.parse('wrong_diagram') },
      result: err({ code: 'cancelled', subjects: [] }) });
    expect(await second).toBeNull();

    const third = layout();
    await vi.waitFor(() => expect(pending).toHaveLength(3));
    const beforeReplace = pending[2]!;
    store.getState().replaceProject(doc, ids.nextId('open'), ids);
    beforeReplace.result.resolve({ job: beforeReplace.request.job, result: ok({}) });
    expect(await third).toBeNull();
    expect(store.getState().document).toBe(doc);
  });

  it('returns a tagged font error when the bundled face is unavailable', async () => {
    const doc = createSharedSampleProject();
    const job = { ...testSnapshot(doc), task: 'place' as const, diagramId: doc.models[0]!.root };
    const reply = await new DomTextMeasurementAdapter().measure({
      job, requestId: 6,
      spec: { text: 'Строка\n\nВторая строка', font: 'inter-regular', textSize: 12, lineHeight: 14, maxWidth: null },
    });
    expect(reply).toEqual({ job, requestId: 6, result: err({ code: 'fontUnavailable', font: 'inter-regular' }) });
  });

  it('rejects a mismatched measurement before a placement port can see it', async () => {
    const doc = createSharedSampleProject();
    const job = { ...testSnapshot(doc), task: 'place' as const, diagramId: doc.models[0]!.root };
    const place = vi.fn<PlacementPort['place']>();
    const result = await buildAutoLayoutActionForDiagram(doc, job, { place }, {
      async measure(request) {
        return { job: request.job, requestId: request.requestId + 1, result: err({ code: 'failed' }) };
      },
    }, () => true);
    expect(result).toMatchObject({ ok: false, error: { code: 'cancelled' } });
    expect(place).not.toHaveBeenCalled();
  });

  it('rejects a mismatched routing failure before starting scene measurements', async () => {
    const doc = createSharedSampleProject();
    const job = { ...testSnapshot(doc), task: 'export' as const };
    const measure = vi.fn(measurementDouble.measure);
    const prepare = createScenePreparation({ measure }, {
      async route(request) {
        return { job: { ...request.job, jobId: jobIdSchema.parse('wrong_job') }, result: err({ code: 'unroutable', subjects: [] }) };
      },
    }, testIds());
    expect(await prepare(doc, job, doc.models[0]!.root, () => true))
      .toMatchObject({ ok: false, error: { code: 'cancelled' } });
    expect(measure).not.toHaveBeenCalled();
    expect(await createScenePreparation({ measure }, routingDouble, testIds())(doc, job, doc.models[0]!.root, () => false))
      .toMatchObject({ ok: false, error: { code: 'cancelled' } });
  });

  it('exports a frozen revision through edits and drops superseded exports and replies with any wrong identity field', async () => {
    const doc = createSharedSampleProject();
    const ids = testIds();
    const store = createWorkbenchStore(doc, 'open_driver', ids);
    const request = { format: 'svg', scope: { kind: 'diagram', diagramId: doc.models[0]!.root } } as const;
    const ready = deferred<void>();
    const artifact: FileArtifact = { filename: 'diagram.svg', bytes: Uint8Array.of(42), mimeType: 'image/svg+xml' };
    const delayed: ExportSnapshot = async <J extends DiagramJob<'export'> | ModelJob<'export'>>(
      _request: ExportRequest, snapshot: typeof doc, job: J,
    ): Promise<JobReply<FileArtifact, ExportError, J>> => {
      await ready.promise;
      expect(snapshot.revision).toBe(doc.revision);
      expect(snapshot.meta.title).toBe(doc.meta.title);
      expect(snapshot).not.toBe(doc);
      expect(Object.isFrozen(snapshot.models[0]!.diagrams[0]!.nodes[0])).toBe(true);
      return { job, result: ok(artifact) };
    };
    const first = store.getState().exportSnapshot(() => delayed, request, ids);
    store.getState().renameProject('Новая редакция', clock, ids);
    ready.resolve();
    expect(await first).toEqual(ok(artifact));

    const stale = deferred<void>();
    const slow: ExportSnapshot = async <J extends DiagramJob<'export'> | ModelJob<'export'>>(
      _request: ExportRequest, _snapshot: typeof doc, job: J,
    ): Promise<JobReply<FileArtifact, ExportError, J>> => {
      await stale.promise;
      return { job, result: err({ code: 'renderFailed' as const }) };
    };
    let stillCurrent: (() => boolean) | undefined;
    const old = store.getState().exportSnapshot(current => { stillCurrent = current; return slow; }, request, ids);
    const changes = [
      { openId: openIdSchema.parse('wrong_open') }, { projectId: projectIdSchema.parse('wrong_project') },
      { modelId: modelIdSchema.parse('wrong_model') }, { revision: 999 },
      { jobId: jobIdSchema.parse('wrong_job') }, { diagramId: diagramIdSchema.parse('wrong_diagram') },
    ];
    for (const change of changes) {
      const mismatched: ExportSnapshot = async <J extends DiagramJob<'export'> | ModelJob<'export'>>(
        _request: ExportRequest, _snapshot: typeof doc, job: J,
      ): Promise<JobReply<FileArtifact, ExportError, J>> => ({ job: Object.assign({}, job, change), result: ok(artifact) });
      expect(await store.getState().exportSnapshot(() => mismatched, request, ids)).toBeNull();
    }
    expect(stillCurrent?.()).toBe(false);
    stale.resolve();
    expect(await old).toBeNull();
    expect(matchesJob({ ...testSnapshot(doc), task: 'export', diagramId: request.scope.diagramId },
      { ...testSnapshot(doc), task: 'scene', diagramId: request.scope.diagramId })).toBe(false);
  });
});
