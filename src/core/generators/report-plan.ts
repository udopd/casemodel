import {
  deriveDisplayCodes,
  type Concept,
  type Diagram,
  type DiagramId,
  type Diagnostic,
  type DrawingScene,
  type ModelId,
  type Notation,
  type ProcessModel,
  type ProjectDocument,
} from '@/core/schema';

export interface NodeTreeReportRow {
  readonly diagramId: DiagramId;
  readonly code: string;
  readonly depth: number;
  readonly notation: Notation;
  readonly title: string;
  readonly parentCode: string | null;
  readonly objectCount: number;
}

export interface DictionaryReportRow {
  readonly conceptId: string;
  readonly name: string;
  readonly kind: Concept['kind'];
  readonly definition: string;
  readonly partsNames: readonly string[];
  readonly diagramCodes: readonly string[];
  readonly icomRoles: readonly string[];
  readonly tunnelNotes: readonly string[];
}

export interface PdfReportPlan {
  readonly modelId: ModelId;
  readonly projectTitle: string;
  readonly purpose: string;
  readonly viewpoint: string;
  readonly author: string;
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly nodeTree: readonly NodeTreeReportRow[];
  readonly diagramPages: ReadonlyArray<{
    readonly diagramId: DiagramId;
    readonly code: string;
    readonly notation: Notation;
    readonly title: string;
    readonly scene: DrawingScene;
  }>;
  readonly dictionaryRows: readonly DictionaryReportRow[];
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * Collects depth-first diagram order starting from A-0 so PDF reports follow standard BPwin hierarchy.
 */
export function collectDepthFirstDiagrams(model: ProcessModel): Diagram[] {
  const diagramById = new Map(model.diagrams.map((d) => [d.id, d]));
  const decByParent = new Map(model.decompositions.map((d) => [d.parentNode, d]));
  const visited = new Set<DiagramId>();
  const ordered: Diagram[] = [];

  function visit(d: Diagram): void {
    if (visited.has(d.id)) return;
    visited.add(d.id);
    ordered.push(d);
    for (const node of d.nodes) {
      const dec = decByParent.get(node.id);
      if (dec) {
        const child = diagramById.get(dec.child);
        if (child) visit(child);
      }
    }
  }

  const root = diagramById.get(model.root);
  if (root) visit(root);
  for (const d of model.diagrams) {
    if (!visited.has(d.id)) ordered.push(d);
  }
  return ordered;
}

/**
 * Pure deterministic PDF report planner aggregating Node Tree, depth-first scenes,
 * deduplicated Concept Dictionary (with ICOM & tunnels), and optional Diagnostics appendix.
 */
export function buildPdfReportPlan(
  frozenDoc: ProjectDocument,
  modelId: ModelId,
  scenesByDiagram: ReadonlyMap<DiagramId, DrawingScene>,
  diagnostics: readonly Diagnostic[],
): PdfReportPlan | null {
  const model = frozenDoc.models.find((m) => m.id === modelId);
  if (!model) return null;

  const codes = deriveDisplayCodes(model);
  const conceptById = new Map(model.dictionary.map((c) => [c.id, c]));
  const orderedDiagrams = collectDepthFirstDiagrams(model);
  const decByChild = new Map(model.decompositions.map((d) => [d.child, d]));

  const depthByDiagram = new Map<DiagramId, number>();
  const parentCodeByDiagram = new Map<DiagramId, string | null>();
  depthByDiagram.set(model.root, 0);
  parentCodeByDiagram.set(model.root, null);

  for (const d of orderedDiagrams) {
    const parentDec = decByChild.get(d.id);
    if (!parentDec) continue;
    const parentDiagram = model.diagrams.find((pd) =>
      pd.nodes.some((n) => n.id === parentDec.parentNode),
    );
    const pDepth = parentDiagram ? (depthByDiagram.get(parentDiagram.id) ?? 0) : 0;
    depthByDiagram.set(d.id, pDepth + 1);
    parentCodeByDiagram.set(d.id, codes.nodeCodes.get(parentDec.parentNode) ?? null);
  }

  const nodeTree: NodeTreeReportRow[] = orderedDiagrams.map((d) => ({
    diagramId: d.id,
    code: codes.diagramCodes.get(d.id) ?? d.title,
    depth: depthByDiagram.get(d.id) ?? 0,
    notation: d.notation,
    title: d.title,
    parentCode: parentCodeByDiagram.get(d.id) ?? null,
    objectCount: d.nodes.length,
  }));

  const diagramPages: PdfReportPlan['diagramPages'][number][] = [];
  for (const d of orderedDiagrams) {
    const scene = scenesByDiagram.get(d.id);
    if (!scene) continue;
    diagramPages.push({
      diagramId: d.id,
      code: codes.diagramCodes.get(d.id) ?? d.title,
      notation: d.notation,
      title: d.title,
      scene,
    });
  }

  // Deduplicated Concept Dictionary
  const diagCodesByConcept = new Map<string, Set<string>>();
  const icomByConcept = new Map<string, Set<string>>();
  const tunnelsByConcept = new Map<string, Set<string>>();

  const ensureSets = (id: string) => {
    if (!diagCodesByConcept.has(id)) diagCodesByConcept.set(id, new Set());
    if (!icomByConcept.has(id)) icomByConcept.set(id, new Set());
    if (!tunnelsByConcept.has(id)) tunnelsByConcept.set(id, new Set());
  };

  for (const d of orderedDiagrams) {
    const dCode = codes.diagramCodes.get(d.id) ?? d.title;
    for (const node of d.nodes) {
      if (node.kind === 'external' || node.kind === 'store') {
        ensureSets(node.concept);
        diagCodesByConcept.get(node.concept)?.add(dCode);
      }
    }
    for (const boundary of d.boundaries) {
      ensureSets(boundary.concept);
      diagCodesByConcept.get(boundary.concept)?.add(dCode);
      const icom = codes.icomLabels.get(boundary.id);
      if (icom) icomByConcept.get(boundary.concept)?.add(`${dCode}:${icom}`);
      if (boundary.tunnelAbove) {
        tunnelsByConcept.get(boundary.concept)?.add(`${dCode}:туннель сверху`);
      }
    }
    for (const rel of d.relations) {
      if (rel.kind !== 'segment' && rel.kind !== 'dataFlow') continue;
      ensureSets(rel.concept);
      diagCodesByConcept.get(rel.concept)?.add(dCode);
      const fIcom = codes.icomLabels.get(rel.from.id);
      const tIcom = codes.icomLabels.get(rel.to.id);
      if (fIcom) icomByConcept.get(rel.concept)?.add(`${dCode}:${fIcom}`);
      if (tIcom) icomByConcept.get(rel.concept)?.add(`${dCode}:${tIcom}`);
      if (rel.from.tunnelBelow || rel.to.tunnelBelow) {
        tunnelsByConcept.get(rel.concept)?.add(`${dCode}:туннель снизу`);
      }
    }
  }

  const dictionaryRows: DictionaryReportRow[] = model.dictionary.map((c) => {
    const partsNames =
      c.kind === 'flow'
        ? c.parts.map((pid) => conceptById.get(pid)?.name ?? pid)
        : [];
    return {
      conceptId: c.id,
      name: c.name,
      kind: c.kind,
      definition: c.definition,
      partsNames,
      diagramCodes: [...(diagCodesByConcept.get(c.id) ?? [])],
      icomRoles: [...(icomByConcept.get(c.id) ?? [])],
      tunnelNotes: [...(tunnelsByConcept.get(c.id) ?? [])],
    };
  });

  return {
    modelId,
    projectTitle: model.title || frozenDoc.meta.title,
    purpose: model.purpose,
    viewpoint: model.viewpoint,
    author: model.author,
    revision: frozenDoc.revision,
    createdAt: frozenDoc.meta.createdAt,
    updatedAt: frozenDoc.meta.updatedAt,
    nodeTree,
    diagramPages,
    dictionaryRows,
    diagnostics,
  };
}
