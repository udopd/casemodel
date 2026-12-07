import { createDefaultPagePresentation, KIT_DIAGRAM_RECT } from '../layout/kit-frame';
import { defaultNodeSize } from '../layout/placement';
import type { IdGeneratorPort } from '../ports/jobs';
import {
  conceptIdSchema,
  diagramIdSchema,
  modelIdSchema,
  nodeIdSchema,
  projectIdSchema,
  type DiagramId,
  type NodeId,
} from '../schema/common/ids';
import type { Diagram } from '../schema/process/diagram';
import type { Decomposition } from '../schema/process/decomposition';
import type { ProjectDocument } from '../schema/project';
import { APP_VERSION } from './factory';

/**
 * Extracts an activity's child decomposition subtree into a standalone valid IDEF0 ProjectDocument
 * (BPwin "Model Split").
 */
export function extractSubtreeAsProject(
  doc: ProjectDocument,
  parentNodeId: NodeId,
  ids: IdGeneratorPort,
  nowIso: string,
): ProjectDocument | null {
  const model = doc.models[0];
  const parentDiag = model.diagrams.find((d) => d.nodes.some((n) => n.id === parentNodeId));
  const parentNode = parentDiag?.nodes.find((n) => n.id === parentNodeId);
  const dec = model.decompositions.find((d) => d.parentNode === parentNodeId);
  if (!parentDiag || !parentNode || !dec) return null;

  const subDiags: Diagram[] = [];
  const subDecomps: Decomposition[] = [];
  const usedConcepts = new Set<string>();
  const diagMap = new Map(model.diagrams.map((d) => [d.id, d]));

  const walk = (dId: DiagramId): void => {
    const d = diagMap.get(dId);
    if (!d) return;
    subDiags.push(structuredClone(d));
    for (const n of d.nodes) {
      if (n.kind === 'external' || n.kind === 'store') usedConcepts.add(n.concept);
      const childDec = model.decompositions.find((x) => x.parentNode === n.id);
      if (childDec) {
        subDecomps.push(structuredClone(childDec));
        walk(childDec.child);
      }
    }
    for (const b of d.boundaries) usedConcepts.add(b.concept);
    for (const r of d.relations) {
      if (r.kind === 'segment' || r.kind === 'dataFlow') usedConcepts.add(r.concept);
    }
  };
  walk(dec.child);

  const rootDiagId = diagramIdSchema.parse(ids.nextId('diag'));
  const rootActId = nodeIdSchema.parse(ids.nextId('node'));
  const rootName = 'name' in parentNode ? parentNode.name : 'Split Subtree';
  const sz = defaultNodeSize('activity', true);

  const rootDiag: Diagram = {
    id: rootDiagId,
    notation: 'IDEF0',
    title: rootName,
    nodes: [{ id: rootActId, kind: 'activity', name: rootName }],
    relations: [],
    boundaries: [],
    networks: [],
  };

  const rootChildDec: Decomposition = {
    id: dec.id,
    parentNode: rootActId,
    child: dec.child,
    policy: dec.policy,
    bindings: [],
  };

  // Clear bindings referencing old parent ends that aren't in the split root
  const nodesPres: ProjectDocument['presentation']['nodes'] = {
    [rootActId]: {
      bounds: {
        x: Math.round(KIT_DIAGRAM_RECT.x + (KIT_DIAGRAM_RECT.width - sz.width) / 2),
        y: Math.round(KIT_DIAGRAM_RECT.y + (KIT_DIAGRAM_RECT.height - sz.height) / 2),
        width: sz.width,
        height: sz.height,
      },
      pinned: false,
    },
  };
  for (const d of subDiags) {
    for (const n of d.nodes) {
      const p = doc.presentation.nodes[n.id];
      if (p) nodesPres[n.id] = structuredClone(p);
    }
  }

  const anchorsPres: ProjectDocument['presentation']['anchors'] = {};
  const pagesPres: ProjectDocument['presentation']['pages'] = {
    [rootDiagId]: createDefaultPagePresentation(
      rootName,
      'A-0',
      model.author,
      nowIso.slice(0, 10),
      rootName,
    ),
  };
  for (const d of subDiags) {
    for (const b of d.boundaries) {
      const a = doc.presentation.anchors[b.id];
      if (a) anchorsPres[b.id] = { ...a };
    }
    for (const net of d.networks) {
      for (const v of net.vertices) {
        const a = doc.presentation.anchors[v.id];
        if (a) anchorsPres[v.id] = { ...a };
      }
    }
    const pg = doc.presentation.pages[d.id];
    if (pg) pagesPres[d.id] = structuredClone(pg);
  }

  return {
    format: 'casemodel.bpw',
    schemaVersion: 1,
    appVersion: APP_VERSION,
    id: projectIdSchema.parse(ids.nextId('proj')),
    revision: 0,
    meta: {
      title: `${doc.meta.title} — ${rootName}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    models: [
      {
        kind: 'process',
        id: modelIdSchema.parse(ids.nextId('mdl')),
        title: rootName,
        purpose: model.purpose,
        viewpoint: model.viewpoint,
        author: model.author,
        root: rootDiagId,
        diagrams: [rootDiag, ...subDiags],
        decompositions: [rootChildDec, ...subDecomps],
        dictionary: model.dictionary
          .filter((c) => usedConcepts.has(c.id))
          .map((c) => structuredClone(c)),
        costCenters: model.costCenters ? structuredClone(model.costCenters) : undefined,
        abcSettings: model.abcSettings ? structuredClone(model.abcSettings) : undefined,
        roles: model.roles ? structuredClone(model.roles) : undefined,
        udpDefinitions: model.udpDefinitions ? structuredClone(model.udpDefinitions) : undefined,
      },
    ],
    presentation: {
      nodes: nodesPres,
      anchors: anchorsPres,
      endOffsets: {},
      relations: {},
      styles: {},
      pages: pagesPres,
    },
  };
}

export type { conceptIdSchema };
