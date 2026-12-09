import { createDefaultPagePresentation, createRootPagePresentation } from '../layout/kit-frame';
import type { IdGeneratorPort } from '../ports/jobs';
import {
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
import { deriveDisplayCodes, diagramsRootFirst } from '../schema/process/display-codes';
import type { Diagram } from '../schema/process/diagram';
import type { ProjectDocument } from '../schema/project';
import { APP_VERSION } from '../engine/factory';

function esc(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function unesc(s: string): string {
  return s
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function attr(tag: string, name: string, fallback = ''): string {
  const m = new RegExp(`${name}="([^"]*)"`, 'i').exec(tag);
  return m ? unesc(m[1]!) : fallback;
}

export function exportProjectToBpx(doc: ProjectDocument): string {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const conceptNames = new Map(model.dictionary.map((c) => [c.id, c.name]));

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<BPwinModel format="casemodel.bpx" version="1" title="${esc(model.title)}" author="${esc(model.author)}" purpose="${esc(model.purpose)}" viewpoint="${esc(model.viewpoint)}">`,
  ];

  for (const cc of model.costCenters ?? []) {
    lines.push(`  <CostCenter id="${esc(cc.id)}" name="${esc(cc.name)}" definition="${esc(cc.definition)}"/>`);
  }
  for (const role of model.roles ?? []) {
    lines.push(`  <Role id="${esc(role.id)}" name="${esc(role.name)}" definition="${esc(role.definition)}"/>`);
  }
  for (const diag of diagramsRootFirst(model)) {
    const code = codes.diagramCodes[diag.id] ?? '';
    lines.push(`  <Diagram id="${esc(diag.id)}" code="${esc(code)}" notation="${esc(diag.notation)}" title="${esc(diag.title)}">`);
    for (const n of diag.nodes) {
      const b = doc.presentation.nodes[n.id]?.bounds;
      const nName = 'name' in n ? n.name : n.kind === 'note' ? n.text : 'concept' in n ? conceptNames.get(n.concept) ?? '' : '';
      const extra =
        n.kind === 'junction'
          ? ` op="${n.op}" intent="${n.intent}"`
          : n.kind === 'referent'
            ? ` refType="${n.referentType ?? 'uow'}"`
            : '';
      lines.push(
        `    <Node id="${esc(n.id)}" kind="${esc(n.kind)}" code="${esc(codes.nodeCodes[n.id] ?? '')}" name="${esc(nName)}"${extra} x="${b?.x ?? 100}" y="${b?.y ?? 100}" w="${b?.width ?? 160}" h="${b?.height ?? 90}"/>`,
      );
    }
    for (const r of diag.relations) {
      const lbl =
        r.kind === 'segment' || r.kind === 'dataFlow'
          ? conceptNames.get(r.concept) ?? ''
          : r.label;
      const fromNode = 'node' in r.from.at ? r.from.at.node : '';
      const fromSide = 'node' in r.from.at ? r.from.at.side : 'left';
      const toNode = 'node' in r.to.at ? r.to.at.node : '';
      const toSide = 'node' in r.to.at ? r.to.at.side : 'right';
      lines.push(
        `    <Relation id="${esc(r.id)}" kind="${esc(r.kind)}" label="${esc(lbl)}" fromNode="${esc(fromNode)}" fromSide="${fromSide}" toNode="${esc(toNode)}" toSide="${toSide}"/>`,
      );
    }
    lines.push('  </Diagram>');
  }

  for (const dec of model.decompositions) {
    lines.push(`  <Decomposition parentNode="${esc(dec.parentNode)}" childDiagram="${esc(dec.child)}" policy="${dec.policy}"/>`);
  }
  lines.push('</BPwinModel>');
  return lines.join('\n');
}

export function importBpxToProject(
  xmlText: string,
  ids: IdGeneratorPort,
  nowIso: string,
): ProjectDocument | null {
  const rootM = /<BPwinModel\b([^>]*)>/i.exec(xmlText);
  if (!rootM) return null;
  const rootAttrs = rootM[1]!;
  const title = attr(rootAttrs, 'title') || 'Imported BPX';
  const author = attr(rootAttrs, 'author') || 'Analyst';
  const purpose = attr(rootAttrs, 'purpose');
  const viewpoint = attr(rootAttrs, 'viewpoint');

  const diagMatches = [...xmlText.matchAll(/<Diagram\b([^>]*)>([\s\S]*?)<\/Diagram>/gi)];
  if (diagMatches.length === 0) return null;

  const diagMap = new Map<string, DiagramId>();
  const nodeMap = new Map<string, NodeId>();
  const diagrams: Diagram[] = [];
  const dictionary: ProjectDocument['models'][0]['dictionary'] = [];
  const conceptByName = new Map<string, ReturnType<typeof conceptIdSchema.parse>>();
  const nodePres: ProjectDocument['presentation']['nodes'] = {};
  const pagesPres: ProjectDocument['presentation']['pages'] = {};

  const costCenters: NonNullable<ProjectDocument['models'][0]['costCenters']> = [];
  for (const ccm of xmlText.matchAll(/<CostCenter\b([^>]*)\/>/gi)) {
    const ca = ccm[1]!;
    costCenters.push({
      id: attr(ca, 'id') || ids.nextId('cc'),
      name: attr(ca, 'name') || 'Cost Center',
      definition: attr(ca, 'definition'),
    });
  }
  const roles: NonNullable<ProjectDocument['models'][0]['roles']> = [];
  for (const rm of xmlText.matchAll(/<Role\b([^>]*)\/>/gi)) {
    const ra = rm[1]!;
    roles.push({
      id: attr(ra, 'id') || ids.nextId('role'),
      name: attr(ra, 'name') || 'Role',
      definition: attr(ra, 'definition'),
    });
  }

  const getNamedConcept = (kind: 'flow' | 'external' | 'store', name: string) => {
    const key = `${kind}:${name || 'Item'}`;
    const ex = conceptByName.get(key);
    if (ex) return ex;
    const cid = conceptIdSchema.parse(ids.nextId('con'));
    if (kind === 'flow') {
      dictionary.push({ id: cid, kind: 'flow', name: name || 'Flow', definition: '', parts: [] });
    } else {
      dictionary.push({ id: cid, kind, name: name || kind, definition: '' });
    }
    conceptByName.set(key, cid);
    return cid;
  };
  const getFlow = (name: string) => getNamedConcept('flow', name);

  for (const dm of diagMatches) {
    const dAttrs = dm[1]!;
    const dBody = dm[2]!;
    const oldDiagId = attr(dAttrs, 'id') || ids.nextId('diag');
    const diagId = diagramIdSchema.parse(ids.nextId('diag'));
    diagMap.set(oldDiagId, diagId);

    const notationRaw = attr(dAttrs, 'notation');
    const notation: Diagram['notation'] =
      notationRaw === 'DFD' ||
      notationRaw === 'IDEF3' ||
      notationRaw === 'IDEF3_OSTN' ||
      notationRaw === 'FEO' ||
      notationRaw === 'NODE_TREE' ||
      notationRaw === 'TEXT_ONLY'
        ? notationRaw
        : 'IDEF0';
    const dTitle = attr(dAttrs, 'title', 'Diagram');

    const nodes: Diagram['nodes'] = [];
    for (const nm of dBody.matchAll(/<Node\b([^>]*)\/>/gi)) {
      const na = nm[1]!;
      const oldN = attr(na, 'id') || ids.nextId('node');
      const nId = nodeIdSchema.parse(ids.nextId('node'));
      nodeMap.set(oldN, nId);
      const kind = attr(na, 'kind');
      const name = attr(na, 'name', 'Node');
      const x = Number(attr(na, 'x')) || 200;
      const y = Number(attr(na, 'y')) || 200;
      const w = Math.max(40, Number(attr(na, 'w')) || 160);
      const h = Math.max(40, Number(attr(na, 'h')) || 90);

      if (kind === 'process') nodes.push({ id: nId, kind: 'process', name });
      else if (kind === 'external') nodes.push({ id: nId, kind: 'external', concept: getNamedConcept('external', name) });
      else if (kind === 'store') nodes.push({ id: nId, kind: 'store', concept: getNamedConcept('store', name) });
      else if (kind === 'uow') nodes.push({ id: nId, kind: 'uow', name, context: '', elaboration: '' });
      else if (kind === 'junction') {
        const opRaw = attr(na, 'op');
        const op =
          opRaw === 'andSync' || opRaw === 'orAsync' || opRaw === 'orSync' || opRaw === 'xor'
            ? opRaw
            : 'andAsync';
        const intent = attr(na, 'intent') === 'out' ? 'out' : 'in';
        nodes.push({ id: nId, kind: 'junction', op, intent });
      } else if (kind === 'referent') {
        const rtRaw = attr(na, 'refType');
        const referentType =
          rtRaw === 'object' || rtRaw === 'goto' || rtRaw === 'elab' || rtRaw === 'call'
            ? rtRaw
            : 'uow';
        nodes.push({ id: nId, kind: 'referent', name, referentType, target: { unresolved: name } });
      } else if (kind === 'objectState') nodes.push({ id: nId, kind: 'objectState', name, stateCode: attr(na, 'code') || 'S1' });
      else if (kind === 'note') nodes.push({ id: nId, kind: 'note', text: name });
      else nodes.push({ id: nId, kind: 'activity', name });

      nodePres[nId] = { bounds: { x, y, width: w, height: h }, pinned: false };
    }

    const networks: Diagram['networks'] = [];
    const relations: Diagram['relations'] = [];
    for (const rm of dBody.matchAll(/<Relation\b([^>]*)\/>/gi)) {
      const ra = rm[1]!;
      const fromId = nodeMap.get(attr(ra, 'fromNode'));
      const toId = nodeMap.get(attr(ra, 'toNode'));
      if (!fromId || !toId) continue;
      const fromSide = (attr(ra, 'fromSide') || 'right') as Side;
      const toSide = (attr(ra, 'toSide') || 'left') as Side;
      const lbl = attr(ra, 'label');
      const rKind = attr(ra, 'kind');

      if (notation === 'IDEF0' || notation === 'FEO') {
        const netId = networkIdSchema.parse(ids.nextId('net'));
        networks.push({ id: netId, vertices: [] });
        relations.push({
          id: relationIdSchema.parse(ids.nextId('rel')),
          kind: 'segment',
          network: netId,
          concept: getFlow(lbl),
          from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: fromId, side: fromSide }, order: 0 },
          to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: toId, side: toSide }, order: 0 },
        });
      } else if (notation === 'DFD') {
        relations.push({
          id: relationIdSchema.parse(ids.nextId('rel')),
          kind: 'dataFlow',
          concept: getFlow(lbl),
          from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: fromId, side: fromSide }, order: 0 },
          to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: toId, side: toSide }, order: 0 },
        });
      } else if (notation === 'IDEF3' || notation === 'IDEF3_OSTN') {
        const lk =
          rKind === 'objectFlow' || rKind === 'relational' || rKind === 'stateTransition'
            ? rKind
            : 'precedence';
        relations.push({
          id: relationIdSchema.parse(ids.nextId('rel')),
          kind: lk,
          label: lbl,
          from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: fromId, side: fromSide }, order: 0 },
          to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: toId, side: toSide }, order: 0 },
        });
      }
    }

    diagrams.push({ id: diagId, notation, title: dTitle, nodes, relations, boundaries: [], networks });
    pagesPres[diagId] = createDefaultPagePresentation(dTitle, '', author, nowIso.slice(0, 10), title);
  }

  const decompositions: ProjectDocument['models'][0]['decompositions'] = [];
  for (const decM of xmlText.matchAll(/<Decomposition\b([^>]*)\/>/gi)) {
    const da = decM[1]!;
    const pNode = nodeMap.get(attr(da, 'parentNode'));
    const cDiag = diagMap.get(attr(da, 'childDiagram'));
    if (!pNode || !cDiag) continue;
    const polRaw = attr(da, 'policy');
    const policy =
      polRaw === 'toDfd' || polRaw === 'toIdef3' || polRaw === 'balance' || polRaw === 'scenario'
        ? polRaw
        : 'icom';
    decompositions.push({
      id: decompositionIdSchema.parse(ids.nextId('dec')),
      parentNode: pNode,
      child: cDiag,
      policy,
      bindings: [],
    });
  }

  const root = diagrams[0]!;
  if (root.notation === 'DFD' || root.notation === 'IDEF3') {
    pagesPres[root.id] = createRootPagePresentation(root.notation, root.title, author, nowIso.slice(0, 10), title);
  }

  return {
    format: 'casemodel.bpw',
    schemaVersion: 1,
    appVersion: APP_VERSION,
    id: projectIdSchema.parse(ids.nextId('proj')),
    revision: 0,
    meta: { title, createdAt: nowIso, updatedAt: nowIso },
    models: [
      {
        kind: 'process',
        id: modelIdSchema.parse(ids.nextId('mdl')),
        title,
        purpose,
        viewpoint,
        author,
        root: root.id,
        diagrams,
        decompositions,
        dictionary,
        costCenters: costCenters.length > 0 ? costCenters : undefined,
        roles: roles.length > 0 ? roles : undefined,
      },
    ],
    presentation: {
      nodes: nodePres,
      anchors: {},
      endOffsets: {},
      relations: {},
      styles: {},
      pages: pagesPres,
    },
  };
}
