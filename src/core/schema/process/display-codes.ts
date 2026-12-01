import type { DiagramId, NodeId } from '../common/ids';
import type {
  BindingRole,
  Boundary,
  Diagram,
  End,
  ProcessModel,
  Side,
} from './document';

export interface DerivedDiagramCodes {
  readonly diagramCodes: ReadonlyMap<DiagramId, string>;
  readonly nodeCodes: ReadonlyMap<NodeId, string>;
  readonly boxNumbers: ReadonlyMap<NodeId, string>;
  readonly duplicateActorNodes: ReadonlySet<NodeId>;
  readonly icomLabels: ReadonlyMap<string, string>;
}

const SIDE_TO_ICOM: Record<Side, BindingRole> = {
  left: 'I',
  top: 'C',
  right: 'O',
  bottom: 'M',
};

/**
 * Derives human-readable IDEF0/DFD/IDEF3 display codes from hierarchy and explicit array order.
 */
export function deriveDisplayCodes(model: ProcessModel): DerivedDiagramCodes {
  const diagramCodes = new Map<DiagramId, string>();
  const nodeCodes = new Map<NodeId, string>();
  const boxNumbers = new Map<NodeId, string>();
  const duplicateActorNodes = new Set<NodeId>();
  const icomLabels = new Map<string, string>();

  const diagramById = new Map(model.diagrams.map((d) => [d.id, d]));
  const decByParentNode = new Map(model.decompositions.map((d) => [d.parentNode, d]));

  function visitDiagram(diagram: Diagram, parentPrefix: string | null): void {
    const isRoot = diagram.id === model.root;
    if (isRoot) {
      diagramCodes.set(diagram.id, 'A-0');
    } else if (parentPrefix !== null) {
      diagramCodes.set(diagram.id, parentPrefix);
    }

    let idef0Index = 0;
    let processIndex = 0;
    let externalIndex = 0;
    let storeIndex = 0;
    let uowIndex = 0;
    let junctionIndex = 0;
    let referentIndex = 0;

    const actorConceptCounts = new Map<string, number>();
    for (const node of diagram.nodes) {
      if (node.kind === 'external' || node.kind === 'store') {
        actorConceptCounts.set(node.concept, (actorConceptCounts.get(node.concept) ?? 0) + 1);
      }
    }

    diagram.nodes.forEach((node) => {
      let nodeCode: string;
      let boxNumber: string;

      if (diagram.notation === 'IDEF0') {
        idef0Index += 1;
        if (isRoot && idef0Index === 1) {
          nodeCode = 'A0';
          boxNumber = '0';
        } else {
          const base = parentPrefix === null || parentPrefix === 'A0' ? 'A' : parentPrefix;
          nodeCode = `${base}${idef0Index}`;
          boxNumber = String(idef0Index);
        }
      } else if (diagram.notation === 'DFD') {
        if (node.kind === 'external') {
          externalIndex += 1;
          nodeCode = `E${externalIndex}`;
          boxNumber = String(externalIndex);
          if ((actorConceptCounts.get(node.concept) ?? 0) > 1) {
            duplicateActorNodes.add(node.id);
          }
        } else if (node.kind === 'store') {
          storeIndex += 1;
          nodeCode = `D${storeIndex}`;
          boxNumber = String(storeIndex);
          if ((actorConceptCounts.get(node.concept) ?? 0) > 1) {
            duplicateActorNodes.add(node.id);
          }
        } else {
          processIndex += 1;
          nodeCode = String(processIndex);
          boxNumber = nodeCode;
        }
      } else {
        if (node.kind === 'junction') {
          junctionIndex += 1;
          nodeCode = `J${junctionIndex}`;
          boxNumber = nodeCode;
        } else if (node.kind === 'referent') {
          referentIndex += 1;
          nodeCode = `R${referentIndex}`;
          boxNumber = nodeCode;
        } else {
          uowIndex += 1;
          nodeCode = String(uowIndex);
          boxNumber = nodeCode;
        }
      }

      nodeCodes.set(node.id, nodeCode);
      boxNumbers.set(node.id, boxNumber);

      const childDec = decByParentNode.get(node.id);
      if (childDec) {
        const childDiagram = diagramById.get(childDec.child);
        if (childDiagram) {
          visitDiagram(childDiagram, nodeCode);
        }
      }
    });

    if (diagram.notation === 'IDEF0') {
      for (const node of diagram.nodes) {
        const grouped = new Map<Side, End[]>([
          ['left', []],
          ['top', []],
          ['right', []],
          ['bottom', []],
        ]);
        for (const rel of diagram.relations) {
          if ('node' in rel.from.at && rel.from.at.node === node.id) {
            grouped.get(rel.from.at.side)?.push(rel.from);
          }
          if ('node' in rel.to.at && rel.to.at.node === node.id) {
            grouped.get(rel.to.at.side)?.push(rel.to);
          }
        }
        for (const [side, ends] of grouped.entries()) {
          const sorted = [...ends].sort((a, b) =>
            a.order !== b.order ? a.order - b.order : a.id.localeCompare(b.id),
          );
          const role = SIDE_TO_ICOM[side];
          sorted.forEach((end, idx) => {
            icomLabels.set(end.id, `${role}${idx + 1}`);
          });
        }
      }

      const boundariesBySide = new Map<Side, Boundary[]>([
        ['left', []],
        ['top', []],
        ['right', []],
        ['bottom', []],
      ]);
      for (const boundary of diagram.boundaries) {
        boundariesBySide.get(boundary.side)?.push(boundary);
      }
      for (const [side, list] of boundariesBySide.entries()) {
        const sorted = [...list].sort((a, b) =>
          a.order !== b.order ? a.order - b.order : a.id.localeCompare(b.id),
        );
        const role = SIDE_TO_ICOM[side];
        sorted.forEach((boundary, idx) => {
          icomLabels.set(boundary.id, `${role}${idx + 1}`);
        });
      }
    }
  }

  const rootDiagram = diagramById.get(model.root);
  if (rootDiagram) {
    visitDiagram(rootDiagram, null);
  }

  return {
    diagramCodes,
    nodeCodes,
    boxNumbers,
    duplicateActorNodes,
    icomLabels,
  };
}
