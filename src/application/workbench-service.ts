import { applyEdit } from '../core/engine/dispatch';
import { computeNeededProjections } from '../core/engine/reconcile';
import type { CheckPort, WholeModelCheckResult } from '../core/ports/check';
import type { ExportError, ExportPort, ExportRequest, FileArtifact } from '../core/ports/export';
import type { ClockPort, IdGeneratorPort, JobReply } from '../core/ports/jobs';
import type { FileImportPort, ProjectRepositoryPort } from '../core/ports/repository';
import { err, ok, type Result } from '../core/ports/result';
import type {
  Action,
  Change,
  Edit,
  EditError,
  ProjectionIds,
  Snapshot,
} from '../core/schema/commands/actions';
import {
  bindingIdSchema,
  boundaryIdSchema,
  jobIdSchema,
  type DiagramId,
  type EndId,
  type NodeId,
  type OpenId,
} from '../core/schema/common/ids';
import type { Job } from '../core/schema/geometry/scene';
import type { OpenFileError } from '../core/schema/persistence/repository';
import type { ProjectDocument } from '../core/schema/project';
import { decodeProjectDocument } from '../core/validators/structure';
import { checkModel } from '../core/validators/check-model';

export interface WorkbenchServicePorts {
  ids: IdGeneratorPort;
  clock: ClockPort;
  repository: ProjectRepositoryPort;
  exporter: ExportPort;
  importer: FileImportPort;
  checker?: CheckPort;
}

export class PureCheckPort implements CheckPort {
  async check(
    job: Job,
    frozenDoc: ProjectDocument,
  ): Promise<JobReply<WholeModelCheckResult, 'cancelled' | 'failed'>> {
    try {
      const issues = checkModel(frozenDoc);
      return {
        job,
        result: ok({ coverage: 'wholeModel', issues }),
      };
    } catch {
      return {
        job,
        result: err('failed'),
      };
    }
  }
}

export class PureFileImportPort implements FileImportPort {
  private readonly maxBytes: number;
  constructor(maxBytes = 10 * 1024 * 1024) {
    this.maxBytes = maxBytes;
  }

  async openFile(bytes: Uint8Array): Promise<Result<ProjectDocument, OpenFileError>> {
    if (bytes.byteLength > this.maxBytes) {
      return err('tooLarge');
    }
    let parsed: unknown;
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      parsed = JSON.parse(text);
    } catch {
      return err('invalidJson');
    }
    return decodeProjectDocument(parsed);
  }
}

export class WorkbenchService {
  private readonly ports: WorkbenchServicePorts;
  private readonly checker: CheckPort;

  constructor(ports: WorkbenchServicePorts) {
    this.ports = ports;
    this.checker = ports.checker ?? new PureCheckPort();
  }

  allocateProjectionsForAction(
    doc: ProjectDocument,
    action: Action,
  ): ProjectionIds[] {
    const model = doc.models[0];
    const allocations: ProjectionIds[] = [];

    if (action.kind === 'decompose') {
      const parentDiag = model.diagrams.find((d) =>
        d.nodes.some((n) => n.id === action.parentNode),
      );
      if (!parentDiag) return allocations;
      if (action.policy === 'scenario') return allocations;
      for (const rel of parentDiag.relations) {
        if (rel.kind !== 'segment' && rel.kind !== 'dataFlow') continue;
        for (const end of [rel.from, rel.to]) {
          if ('node' in end.at && end.at.node === action.parentNode && !end.tunnelBelow) {
            allocations.push({
              decomposition: action.decomposition,
              parentEnd: end.id,
              binding: bindingIdSchema.parse(this.ports.ids.nextId('bndg')),
              boundary:
                action.policy === 'icom' || action.policy === 'balance'
                  ? boundaryIdSchema.parse(this.ports.ids.nextId('bnd'))
                  : undefined,
            });
          }
        }
      }
      return allocations;
    }

    const diagId: DiagramId | undefined =
      'diagram' in action ? action.diagram : undefined;
    if (!diagId) return allocations;

    const candidates: { parentNode: NodeId; endId: EndId }[] = [];
    if (action.kind === 'connect') {
      for (const end of [action.relation.from, action.relation.to]) {
        if ('node' in end.at && !end.tunnelBelow) {
          candidates.push({ parentNode: end.at.node, endId: end.id });
        }
      }
    } else if (action.kind === 'reconnect' && 'node' in action.at) {
      candidates.push({ parentNode: action.at.node, endId: action.end });
    } else if (action.kind === 'splitSegment' && 'node' in action.newEnd) {
      const suffixEnd = `${action.newToEndId}:c` as EndId;
      const suffixFrom = `${action.newFromEndId}:c` as EndId;
      candidates.push({
        parentNode: action.newEnd.node,
        endId: action.vertexKind === 'branch' ? suffixEnd : suffixFrom,
      });
    } else if (action.kind === 'setTunnel' && !action.tunneled && 'end' in action.target) {
      const d = model.diagrams.find((x) => x.id === diagId);
      const targetEndId = action.target.end;
      if (d) {
        for (const r of d.relations) {
          if (r.from.id === targetEndId && 'node' in r.from.at) {
            candidates.push({ parentNode: r.from.at.node, endId: r.from.id });
          }
          if (r.to.id === targetEndId && 'node' in r.to.at) {
            candidates.push({ parentNode: r.to.at.node, endId: r.to.id });
          }
        }
      }
    }

    // Scan all diagrams so any pre-existing unbound parent ends also receive allocations.
    for (const diag of model.diagrams) {
      const needed = computeNeededProjections(
        model,
        diag.id,
        diag.id === diagId ? candidates : undefined,
      );
      for (const n of needed) {
        const alreadyExists = diag.relations.some(
          (r) =>
            (r.from.id === n.parentEnd && !r.from.tunnelBelow) ||
            (r.to.id === n.parentEnd && !r.to.tunnelBelow),
        );
        const isCand = diag.id === diagId && candidates.some((c) => c.endId === n.parentEnd);
        if (alreadyExists || isCand) {
          allocations.push({
            decomposition: n.decomposition,
            parentEnd: n.parentEnd,
            binding: bindingIdSchema.parse(this.ports.ids.nextId('bndg')),
            boundary: n.needsBoundary
              ? boundaryIdSchema.parse(this.ports.ids.nextId('bnd'))
              : undefined,
          });
        }
      }
    }

    return allocations;
  }

  executeAction(
    doc: ProjectDocument,
    openId: OpenId,
    action: Action,
  ): Result<Change | 'unchanged', EditError> {
    const model = doc.models[0];
    const base: Snapshot = {
      openId,
      projectId: doc.id,
      modelId: model.id,
      revision: doc.revision,
    };
    const projections = this.allocateProjectionsForAction(doc, action);
    const edit: Edit = {
      base,
      action,
      issuedAt: this.ports.clock.nowIso(),
      projections,
    };
    return applyEdit(doc, edit);
  }

  async checkWholeModel(
    doc: ProjectDocument,
    openId: OpenId,
  ): Promise<JobReply<WholeModelCheckResult, 'cancelled' | 'failed'>> {
    const model = doc.models[0];
    const job: Job = {
      openId,
      projectId: doc.id,
      modelId: model.id,
      revision: doc.revision,
      jobId: jobIdSchema.parse(this.ports.ids.nextId('job')),
      task: 'check',
    };
    return this.checker.check(job, doc);
  }

  async openImportedBytes(
    bytes: Uint8Array,
  ): Promise<Result<ProjectDocument, OpenFileError>> {
    return this.ports.importer.openFile(bytes);
  }

  async exportProjectSnapshot(
    request: ExportRequest,
    doc: ProjectDocument,
    openId: OpenId,
  ): Promise<JobReply<FileArtifact, ExportError>> {
    const model = doc.models[0];
    const job: Job = {
      openId,
      projectId: doc.id,
      modelId: model.id,
      revision: doc.revision,
      jobId: jobIdSchema.parse(this.ports.ids.nextId('job')),
      task: 'export',
      diagramId: request.scope.kind === 'diagram' ? request.scope.diagramId : undefined,
    };
    return this.ports.exporter.exportSnapshot(request, doc, job);
  }
}
