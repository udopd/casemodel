import type {
  BoundaryId,
  ConceptId,
  DiagramId,
  EndId,
  NodeId,
} from '../common/ids';
import type { Side } from '../common/primitives';
import type { ProcessModel } from './document';
import type { Diagram, End, RootNotation } from './diagram';

export interface DerivedDisplayCodes {
  diagramCodes: Record<DiagramId, string>;
  nodeCodes: Record<NodeId, string>;
  icomCodes: Record<EndId, string>;
  boundaryIcomCodes: Record<BoundaryId, string>;
  duplicateConceptNodes: Record<NodeId, boolean>;
}

const SIDE_PREFIX: Record<Side, 'I' | 'C' | 'O' | 'M'> = {
  left: 'I',
  top: 'C',
  right: 'O',
  bottom: 'M',
};

export const ROOT_DIAGRAM_CODES: Record<RootNotation, string> = {
  IDEF0: 'A-0',
  DFD: 'A-0D',
  IDEF3: '0I3',
};

export function diagramsRootFirst(model: ProcessModel): Diagram[] {
  const root = model.diagrams.find((diagram) => diagram.id === model.root);
  return root ? [root, ...model.diagrams.filter((diagram) => diagram.id !== root.id)] : model.diagrams;
}

function sortEndsForIcom(ends: End[]): End[] {
  return [...ends].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.id.localeCompare(b.id);
  });
}

export function deriveDisplayCodes(model: ProcessModel): DerivedDisplayCodes {
  const diagramCodes: Record<DiagramId, string> = {};
  const nodeCodes: Record<NodeId, string> = {};
  const icomCodes: Record<EndId, string> = {};
  const boundaryIcomCodes: Record<BoundaryId, string> = {};
  const duplicateConceptNodes: Record<NodeId, boolean> = {};

  const diagramMap = new Map<DiagramId, Diagram>();
  for (const d of model.diagrams) {
    diagramMap.set(d.id, d);
  }

  const decompByParentNode = new Map<NodeId, DiagramId>();
  const decompByChildDiagram = new Map<DiagramId, NodeId>();
  for (const dec of model.decompositions) {
    decompByParentNode.set(dec.parentNode, dec.child);
    decompByChildDiagram.set(dec.child, dec.parentNode);
  }

  // Track duplicate External / Store occurrences per diagram
  for (const d of model.diagrams) {
    const conceptCounts = new Map<ConceptId, number>();
    for (const n of d.nodes) {
      if (n.kind === 'external' || n.kind === 'store') {
        conceptCounts.set(n.concept, (conceptCounts.get(n.concept) ?? 0) + 1);
      }
    }
    for (const n of d.nodes) {
      if (n.kind === 'external' || n.kind === 'store') {
        if ((conceptCounts.get(n.concept) ?? 0) > 1) {
          duplicateConceptNodes[n.id] = true;
        }
      }
    }
  }

  const root = diagramMap.get(model.root);
  if (root) {
    const rootCode = root.notation === 'IDEF0' || root.notation === 'DFD' || root.notation === 'IDEF3'
      ? ROOT_DIAGRAM_CODES[root.notation]
      : root.title;
    diagramCodes[root.id] = rootCode;

    const visited = new Set<DiagramId>([root.id]);

    const traverse = (diagramId: DiagramId, prefix: string): void => {
      const d = diagramMap.get(diagramId);
      if (!d) return;

      let actIdx = 0;
      let procIdx = 0;
      let extIdx = 0;
      let storeIdx = 0;
      let uowIdx = 0;
      let juncIdx = 0;
      let refIdx = 0;
      let stateIdx = 0;

      for (const n of d.nodes) {
        if (n.kind === 'activity') {
          actIdx += 1;
          const code =
            diagramId === root.id
              ? actIdx === 1
                ? 'A0'
                : `A${actIdx - 1}`
              : prefix === 'A0'
                ? `A${actIdx}`
                : `${prefix}${actIdx}`;
          nodeCodes[n.id] = code;

          const childId = decompByParentNode.get(n.id);
          if (childId && !visited.has(childId)) {
            visited.add(childId);
            const childDiag = diagramMap.get(childId);
            if (childDiag) {
              diagramCodes[childId] = code;
              traverse(childId, code);
            }
          }
        } else if (n.kind === 'process') {
          procIdx += 1;
          const isDfdRoot = diagramId === root.id && root.notation === 'DFD';
          nodeCodes[n.id] = isDfdRoot ? String(procIdx - 1) : `${prefix}.${procIdx}`;
          const childId = decompByParentNode.get(n.id);
          if (childId && !visited.has(childId)) {
            visited.add(childId);
            const childDiag = diagramMap.get(childId);
            if (childDiag) {
              const childCode = isDfdRoot ? `A${procIdx - 1}D` : `${prefix}.${procIdx}`;
              diagramCodes[childId] = childCode;
              traverse(childId, childCode);
            }
          }
        } else if (n.kind === 'external') {
          extIdx += 1;
          nodeCodes[n.id] = `E${extIdx}`;
        } else if (n.kind === 'store') {
          storeIdx += 1;
          nodeCodes[n.id] = `D${storeIdx}`;
        } else if (n.kind === 'uow') {
          uowIdx += 1;
          const code = `${uowIdx}`;
          nodeCodes[n.id] = code;
          const childId = decompByParentNode.get(n.id);
          if (childId && !visited.has(childId)) {
            visited.add(childId);
            const childDiag = diagramMap.get(childId);
            if (childDiag) {
              const parentCode = diagramCodes[diagramId] ?? 'A0';
              diagramCodes[childId] = `${parentCode}.${uowIdx}`;
              traverse(childId, `${parentCode}.${uowIdx}`);
            }
          }
        } else if (n.kind === 'junction') {
          juncIdx += 1;
          nodeCodes[n.id] = `J${juncIdx}`;
        } else if (n.kind === 'referent') {
          refIdx += 1;
          nodeCodes[n.id] = `R${refIdx}`;
        } else if (n.kind === 'objectState') {
          stateIdx += 1;
          nodeCodes[n.id] = n.stateCode || `S${stateIdx}`;
        } else if (n.kind === 'note') {
          nodeCodes[n.id] = '';
        }
      }
    };

    traverse(root.id, root.notation === 'IDEF0' ? 'A0' : rootCode);
  }

  // Assign FEO, Node Tree, TEXT_ONLY, and ORG_CHART diagram codes
  const feoCounters = new Map<DiagramId, number>();
  let ntCount = 0;
  let expCount = 0;
  let orgCount = 0;
  for (const d of model.diagrams) {
    if (d.notation === 'FEO') {
      const srcCode = d.sourceDiagramId ? diagramCodes[d.sourceDiagramId] ?? 'A0' : 'A0';
      const srcKey = d.sourceDiagramId ?? model.root;
      const nextIdx = (feoCounters.get(srcKey) ?? 0) + 1;
      feoCounters.set(srcKey, nextIdx);
      diagramCodes[d.id] = `${srcCode}F${nextIdx}`;
    } else if (d.notation === 'NODE_TREE') {
      ntCount += 1;
      diagramCodes[d.id] = `NT${ntCount}`;
    } else if (d.notation === 'TEXT_ONLY') {
      expCount += 1;
      diagramCodes[d.id] = `EXP${expCount}`;
    } else if (d.notation === 'ORG_CHART') {
      orgCount += 1;
      diagramCodes[d.id] = `ORG${orgCount}`;
      let oIdx = 0;
      for (const n of d.nodes) {
        if (n.kind === 'orgUnit') {
          oIdx += 1;
          nodeCodes[n.id] = `O${oIdx}`;
        }
      }
    } else if (!diagramCodes[d.id]) {
      diagramCodes[d.id] = d.title || 'A?';
    }
  }

  // Compute node-end ICOM codes on every diagram
  for (const d of model.diagrams) {
    const endsByNodeSide = new Map<string, End[]>();
    for (const rel of d.relations) {
      for (const end of [rel.from, rel.to]) {
        if ('node' in end.at) {
          const key = `${end.at.node}::${end.at.side}`;
          const list = endsByNodeSide.get(key) ?? [];
          list.push(end);
          endsByNodeSide.set(key, list);
        }
      }
    }
    for (const [key, ends] of endsByNodeSide.entries()) {
      const side = key.split('::')[1] as Side;
      const prefix = SIDE_PREFIX[side];
      const sorted = sortEndsForIcom(ends);
      sorted.forEach((end, i) => {
        icomCodes[end.id] = `${prefix}${i + 1}`;
      });
    }

    // Boundary ICOM codes: group by side, sort by (order, id)
    const boundariesBySide = new Map<Side, typeof d.boundaries>();
    for (const b of d.boundaries) {
      const list = boundariesBySide.get(b.side) ?? [];
      list.push(b);
      boundariesBySide.set(b.side, list);
    }
    for (const [side, list] of boundariesBySide.entries()) {
      const sorted = [...list].sort((a, b) =>
        a.order !== b.order ? a.order - b.order : a.id.localeCompare(b.id),
      );
      const prefix = SIDE_PREFIX[side];
      sorted.forEach((b, i) => {
        boundaryIcomCodes[b.id] = `${prefix}${i + 1}`;
      });
    }
  }

  // Override child boundary ICOM codes with parent incidence rank when bound
  for (const dec of model.decompositions) {
    for (const binding of dec.bindings) {
      if (binding.state === 'bound' || binding.state === 'pending') {
        const parentCode = icomCodes[binding.parent];
        if (parentCode) {
          for (const target of binding.targets) {
            if ('boundary' in target) {
              boundaryIcomCodes[target.boundary] = parentCode;
            }
          }
        }
      }
    }
  }

  return {
    diagramCodes,
    nodeCodes,
    icomCodes,
    boundaryIcomCodes,
    duplicateConceptNodes,
  };
}
