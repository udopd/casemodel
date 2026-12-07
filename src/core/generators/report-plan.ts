import type { Diagnostic } from '../schema/common/diagnostics';
import type { ConceptId, DiagramId } from '../schema/common/ids';
import { deriveDisplayCodes } from '../schema/process/display-codes';
import type { Diagram } from '../schema/process/diagram';
import type { ProjectDocument } from '../schema/project';

export interface ReportNodeTreeRow {
  code: string;
  title: string;
  notation: Diagram['notation'];
  depth: number;
  diagramId: DiagramId;
}

export interface ReportDictionaryRow {
  conceptId: ConceptId;
  kind: 'flow' | 'external' | 'store';
  name: string;
  definition: string;
  occurrences: string[];
}

export interface ReportPlan {
  projectTitle: string;
  modelTitle: string;
  author: string;
  purpose: string;
  viewpoint: string;
  revision: number;
  nodeTree: ReportNodeTreeRow[];
  diagramOrder: { diagramId: DiagramId; code: string; title: string; notation: Diagram['notation'] }[];
  dictionary: ReportDictionaryRow[];
  diagnostics: Diagnostic[];
}

export function buildReportPlan(
  doc: ProjectDocument,
  diagnostics: Diagnostic[],
): ReportPlan {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const diagramMap = new Map(model.diagrams.map((d) => [d.id, d]));

  const nodeTree: ReportNodeTreeRow[] = [];
  const diagramOrder: ReportPlan['diagramOrder'] = [];
  const visited = new Set<DiagramId>();

  const walk = (diagramId: DiagramId, depth: number): void => {
    if (visited.has(diagramId)) return;
    visited.add(diagramId);
    const diag = diagramMap.get(diagramId);
    if (!diag) return;
    const code = codes.diagramCodes[diag.id] ?? '';
    nodeTree.push({
      code,
      title: diag.title,
      notation: diag.notation,
      depth,
      diagramId: diag.id,
    });
    diagramOrder.push({
      diagramId: diag.id,
      code,
      title: diag.title,
      notation: diag.notation,
    });
    for (const n of diag.nodes) {
      const dec = model.decompositions.find((x) => x.parentNode === n.id);
      if (dec) {
        walk(dec.child, depth + 1);
      }
    }
  };

  walk(model.root, 0);

  // Append FEO and NODE_TREE diagrams at the end of diagramOrder
  for (const d of model.diagrams) {
    if (!visited.has(d.id)) {
      diagramOrder.push({
        diagramId: d.id,
        code: codes.diagramCodes[d.id] ?? '',
        title: d.title,
        notation: d.notation,
      });
    }
  }

  // Deduplicate dictionary by semantic ConceptId and list occurrences
  const dictionary: ReportDictionaryRow[] = model.dictionary.map((c) => {
    const occs = new Set<string>();
    for (const d of model.diagrams) {
      const dCode = codes.diagramCodes[d.id] ?? d.title;
      for (const n of d.nodes) {
        if ((n.kind === 'external' || n.kind === 'store') && n.concept === c.id) {
          occs.add(`${dCode} (${codes.nodeCodes[n.id] ?? n.kind})`);
        }
      }
      for (const b of d.boundaries) {
        if (b.concept === c.id) {
          const bCode = codes.boundaryIcomCodes[b.id] ?? b.side;
          occs.add(`${dCode}:${bCode}${b.tunnelAbove ? ' (tunnel)' : ''}`);
        }
      }
      for (const r of d.relations) {
        if ((r.kind === 'segment' || r.kind === 'dataFlow') && r.concept === c.id) {
          occs.add(dCode);
        }
      }
    }
    return {
      conceptId: c.id,
      kind: c.kind,
      name: c.name,
      definition: c.definition,
      occurrences: Array.from(occs),
    };
  });

  return {
    projectTitle: doc.meta.title,
    modelTitle: model.title,
    author: model.author,
    purpose: model.purpose,
    viewpoint: model.viewpoint,
    revision: doc.revision,
    nodeTree,
    diagramOrder,
    dictionary,
    diagnostics,
  };
}
