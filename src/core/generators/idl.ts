import { createDefaultPagePresentation, KIT_DIAGRAM_RECT } from '../layout/kit-frame';
import { defaultNodeSize } from '../layout/placement';
import type { IdGeneratorPort } from '../ports/jobs';
import {
  bindingIdSchema,
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  modelIdSchema,
  networkIdSchema,
  nodeIdSchema,
  projectIdSchema,
  relationIdSchema,
  type DiagramId,
  type NodeId,
} from '../schema/common/ids';
import type { Side } from '../schema/common/primitives';
import { deriveDisplayCodes } from '../schema/process/display-codes';
import type { Diagram } from '../schema/process/diagram';
import type { ProjectDocument } from '../schema/project';
import { APP_VERSION } from '../engine/factory';

function q(s: string): string {
  return `'${s.replaceAll("'", "''")}'`;
}

export function exportProjectToIdl(doc: ProjectDocument): string {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const lines: string[] = [
    'KIT;',
    `AUTHOR ${q(model.author)};`,
    `MODEL ${q(model.title)};`,
    `PURPOSE ${q(model.purpose)};`,
    `VIEWPOINT ${q(model.viewpoint)};`,
  ];

  const conceptNames = new Map(model.dictionary.map((c) => [c.id, c.name]));

  for (const diag of model.diagrams) {
    if (diag.notation !== 'IDEF0' && diag.notation !== 'FEO') continue;
    const dCode = codes.diagramCodes[diag.id] ?? diag.title;
    lines.push(`DIAGRAM GRAPHIC ${dCode};`);
    lines.push(`  NOTATION ${q(diag.notation)};`);
    lines.push(`  TITLE ${q(diag.title)};`);

    diag.nodes.forEach((n, idx) => {
      if (n.kind !== 'activity') return;
      const boxNo = idx + 1;
      const nCode = codes.nodeCodes[n.id] ?? `A${boxNo}`;
      const b = doc.presentation.nodes[n.id]?.bounds;
      lines.push(`  BOX ${boxNo};`);
      lines.push(`    NAME ${q(n.name)};`);
      lines.push(`    NUMBER ${q(nCode)};`);
      if (n.definition) lines.push(`    DEFINITION ${q(n.definition)};`);
      if (b) lines.push(`    BOUNDS ${b.x} ${b.y} ${b.width} ${b.height};`);
      lines.push('  ENDBOX;');
    });

    for (const rel of diag.relations) {
      if (rel.kind !== 'segment') continue;
      const label = conceptNames.get(rel.concept) ?? '';
      const fromStr =
        'node' in rel.from.at
          ? `BOX ${diag.nodes.findIndex((n) => n.id === (rel.from.at as { node: NodeId }).node) + 1} ${rel.from.at.side.toUpperCase()}`
          : 'boundary' in rel.from.at
            ? `BORDER ${(diag.boundaries.find((b) => b.id === (rel.from.at as { boundary: string }).boundary)?.side ?? 'left').toUpperCase()}`
            : 'VERTEX';
      const toStr =
        'node' in rel.to.at
          ? `BOX ${diag.nodes.findIndex((n) => n.id === (rel.to.at as { node: NodeId }).node) + 1} ${rel.to.at.side.toUpperCase()}`
          : 'boundary' in rel.to.at
            ? `BORDER ${(diag.boundaries.find((b) => b.id === (rel.to.at as { boundary: string }).boundary)?.side ?? 'right').toUpperCase()}`
            : 'VERTEX';
      lines.push(`  ARROWSEG ${q(label)} FROM ${fromStr} TO ${toStr};`);
    }

    lines.push('ENDDIAGRAM;');
  }

  lines.push('ENDMODEL;');
  return lines.join('\n');
}

function unquote(raw: string): string {
  const t = raw.trim();
  if (t.startsWith("'") && t.endsWith("'") && t.length >= 2) {
    return t.slice(1, -1).replaceAll("''", "'");
  }
  return t;
}

export function importIdlToProject(
  idlText: string,
  ids: IdGeneratorPort,
  nowIso: string,
): ProjectDocument | null {
  if (!idlText.includes('MODEL') && !idlText.includes('DIAGRAM')) {
    return null;
  }

  const titleMatch = /MODEL\s+('(?:''|[^'])*');/i.exec(idlText);
  const authorMatch = /AUTHOR\s+('(?:''|[^'])*');/i.exec(idlText);
  const purposeMatch = /PURPOSE\s+('(?:''|[^'])*');/i.exec(idlText);
  const viewpointMatch = /VIEWPOINT\s+('(?:''|[^'])*');/i.exec(idlText);

  const modelTitle = titleMatch ? unquote(titleMatch[1]!) : 'Imported IDL Model';
  const author = authorMatch ? unquote(authorMatch[1]!) : 'Analyst';
  const purpose = purposeMatch ? unquote(purposeMatch[1]!) : '';
  const viewpoint = viewpointMatch ? unquote(viewpointMatch[1]!) : '';

  const diagBlocks = [...idlText.matchAll(/DIAGRAM\s+GRAPHIC\s+([^;\s]+);([\s\S]*?)ENDDIAGRAM;/gi)];
  if (diagBlocks.length === 0) return null;

  const projId = projectIdSchema.parse(ids.nextId('proj'));
  const modelId = modelIdSchema.parse(ids.nextId('mdl'));
  const diagrams: Diagram[] = [];
  const decompositions: ProjectDocument['models'][0]['decompositions'] = [];
  const dictionary: ProjectDocument['models'][0]['dictionary'] = [];
  const conceptByName = new Map<string, ReturnType<typeof conceptIdSchema.parse>>();
  const nodePres: ProjectDocument['presentation']['nodes'] = {};
  const anchorsPres: ProjectDocument['presentation']['anchors'] = {};
  const pagesPres: ProjectDocument['presentation']['pages'] = {};
  const diagByCode = new Map<string, DiagramId>();
  const actByCode = new Map<string, NodeId>();

  const getOrMakeFlowConcept = (name: string) => {
    const key = name.trim() || 'Flow';
    const existing = conceptByName.get(key);
    if (existing) return existing;
    const cid = conceptIdSchema.parse(ids.nextId('con'));
    dictionary.push({ id: cid, kind: 'flow', name: key, definition: '', parts: [] });
    conceptByName.set(key, cid);
    return cid;
  };

  for (const match of diagBlocks) {
    const code = match[1]!.trim();
    const body = match[2]!;
    const diagId = diagramIdSchema.parse(ids.nextId('diag'));
    diagByCode.set(code, diagId);

    const dTitleM = /TITLE\s+('(?:''|[^'])*');/i.exec(body);
    const dNotM = /NOTATION\s+('(?:''|[^'])*');/i.exec(body);
    const diagTitle = dTitleM ? unquote(dTitleM[1]!) : code;
    const rawNot = dNotM ? unquote(dNotM[1]!) : '';
    const diagNotation: Diagram['notation'] =
      rawNot === 'FEO' || /F\d+$/i.test(code) ? 'FEO' : 'IDEF0';

    const nodes: Diagram['nodes'] = [];
    const boxMatches = [...body.matchAll(/BOX\s+(\d+);([\s\S]*?)ENDBOX;/gi)];
    boxMatches.forEach((bm, idx) => {
      const boxBody = bm[2]!;
      const nNameM = /NAME\s+('(?:''|[^'])*');/i.exec(boxBody);
      const nNumM = /NUMBER\s+('(?:''|[^'])*');/i.exec(boxBody);
      const nDefM = /DEFINITION\s+('(?:''|[^'])*');/i.exec(boxBody);
      const nBoundsM = /BOUNDS\s+(-?\d+)\s+(-?\d+)\s+(\d+)\s+(\d+);/i.exec(boxBody);

      const nId = nodeIdSchema.parse(ids.nextId('node'));
      const nName = nNameM ? unquote(nNameM[1]!) : `Box ${idx + 1}`;
      const nCode = nNumM ? unquote(nNumM[1]!) : code === 'A-0' ? 'A0' : `${code}${idx + 1}`;
      actByCode.set(nCode, nId);

      nodes.push({
        id: nId,
        kind: 'activity',
        name: nName,
        definition: nDefM ? unquote(nDefM[1]!) : undefined,
      });

      if (nBoundsM) {
        nodePres[nId] = {
          bounds: {
            x: Number(nBoundsM[1]),
            y: Number(nBoundsM[2]),
            width: Math.max(80, Number(nBoundsM[3])),
            height: Math.max(50, Number(nBoundsM[4])),
          },
          pinned: false,
        };
      } else {
        const sz = defaultNodeSize('activity', code === 'A-0');
        nodePres[nId] = {
          bounds: {
            x: KIT_DIAGRAM_RECT.x + 140 + idx * 240,
            y: KIT_DIAGRAM_RECT.y + 120 + idx * 140,
            width: sz.width,
            height: sz.height,
          },
          pinned: false,
        };
      }
    });

    if (nodes.length === 0) {
      const fallbackId = nodeIdSchema.parse(ids.nextId('node'));
      nodes.push({ id: fallbackId, kind: 'activity', name: diagTitle });
      nodePres[fallbackId] = {
        bounds: { x: 480, y: 320, width: 200, height: 120 },
        pinned: false,
      };
    }

    const boundaries: Diagram['boundaries'] = [];
    const networks: Diagram['networks'] = [];
    const relations: Diagram['relations'] = [];

    const arrowMatches = [
      ...body.matchAll(
        /ARROWSEG\s+('(?:''|[^'])*')\s+FROM\s+(BOX\s+\d+\s+[A-Z]+|BORDER\s+[A-Z]+)\s+TO\s+(BOX\s+\d+\s+[A-Z]+|BORDER\s+[A-Z]+);/gi,
      ),
    ];
    for (const am of arrowMatches) {
      const cid = getOrMakeFlowConcept(unquote(am[1]!));
      const netId = networkIdSchema.parse(ids.nextId('net'));
      networks.push({ id: netId, vertices: [] });

      const parseEp = (spec: string, isSource: boolean) => {
        const boxM = /^BOX\s+(\d+)\s+(LEFT|TOP|RIGHT|BOTTOM)$/i.exec(spec.trim());
        if (boxM) {
          const idx = Math.max(0, Number(boxM[1]) - 1);
          const node = nodes[idx] ?? nodes[0]!;
          return { node: node.id, side: boxM[2]!.toLowerCase() as Side };
        }
        const brdM = /^BORDER\s+(LEFT|TOP|RIGHT|BOTTOM)$/i.exec(spec.trim());
        const side = (brdM ? brdM[1]!.toLowerCase() : isSource ? 'left' : 'right') as Side;
        const bId = boundaryIdSchema.parse(ids.nextId('bnd'));
        boundaries.push({
          id: bId,
          side,
          order: boundaries.filter((b) => b.side === side).length,
          concept: cid,
          origin: 'authored',
        });
        anchorsPres[bId] = {
          x: side === 'left' ? KIT_DIAGRAM_RECT.x : side === 'right' ? KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width : 600,
          y: side === 'top' ? KIT_DIAGRAM_RECT.y : side === 'bottom' ? KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height : 400,
        };
        return { boundary: bId };
      };

      relations.push({
        id: relationIdSchema.parse(ids.nextId('rel')),
        kind: 'segment',
        network: netId,
        concept: cid,
        from: { id: endIdSchema.parse(ids.nextId('end')), at: parseEp(am[2]!, true), order: 0 },
        to: { id: endIdSchema.parse(ids.nextId('end')), at: parseEp(am[3]!, false), order: 0 },
      });
    }

    diagrams.push({
      id: diagId,
      notation: diagNotation,
      title: diagTitle,
      nodes,
      relations,
      boundaries,
      networks,
    });
    pagesPres[diagId] = createDefaultPagePresentation(
      diagTitle,
      code,
      author,
      nowIso.slice(0, 10),
      modelTitle,
      true,
      'kit-en',
    );
  }

  const rootId = diagByCode.get('A-0') ?? diagrams[0]!.id;
  for (const [code, diagId] of diagByCode.entries()) {
    const diagObj = diagrams.find((d) => d.id === diagId);
    if (diagId === rootId || diagObj?.notation === 'FEO') continue;
    const parentAct = actByCode.get(code);
    if (parentAct) {
      decompositions.push({
        id: decompositionIdSchema.parse(ids.nextId('dec')),
        parentNode: parentAct,
        child: diagId,
        policy: 'icom',
        bindings: [],
      });
    }
  }

  // Ensure every non-root IDEF0 diagram has a parent decomposition if codes differed
  const linked = new Set(decompositions.map((d) => d.child));
  const rootAct = diagrams.find((d) => d.id === rootId)?.nodes[0];
  for (const d of diagrams) {
    if (
      d.notation === 'IDEF0' &&
      d.id !== rootId &&
      !linked.has(d.id) &&
      rootAct &&
      !decompositions.some((x) => x.parentNode === rootAct.id)
    ) {
      decompositions.push({
        id: decompositionIdSchema.parse(ids.nextId('dec')),
        parentNode: rootAct.id,
        child: d.id,
        policy: 'icom',
        bindings: [],
      });
    }
  }

  // Keep bindingIdSchema import referenced for typed parity
  void bindingIdSchema;

  return {
    format: 'casemodel.bpw',
    schemaVersion: 1,
    appVersion: APP_VERSION,
    id: projId,
    revision: 0,
    meta: { title: modelTitle, createdAt: nowIso, updatedAt: nowIso },
    models: [
      {
        kind: 'process',
        id: modelId,
        title: modelTitle,
        purpose,
        viewpoint,
        author,
        root: rootId,
        diagrams,
        decompositions,
        dictionary,
      },
    ],
    presentation: {
      nodes: nodePres,
      anchors: anchorsPres,
      endOffsets: {},
      relations: {},
      styles: {},
      pages: pagesPres,
    },
  };
}
