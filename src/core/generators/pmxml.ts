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
import { importNativePmxml } from './native-pmxml';

function escXml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function unescXml(s: string): string {
  return s
    .replaceAll('&apos;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function xmlAttr(tag: string, name: string, fallback = ''): string {
  const m = new RegExp(`\\b${name}="([^"]*)"`, 'i').exec(tag);
  return m ? unescXml(m[1]!) : fallback;
}

function xmlTagText(body: string, tag: string): string {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(body);
  return m ? unescXml(m[1]!.trim()) : '';
}

/**
 * Exports ProjectDocument to AllFusion Process Modeler PMXML format (aligned with Doc/PMXML.dtd).
 */
export function exportProjectToPmxml(doc: ProjectDocument): string {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const conceptNames = new Map(model.dictionary.map((c) => [c.id, c.name]));

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<PM FileVersion="4.1">',
    `  <PMModel id="${escXml(model.id)}" Name="${escXml(model.title)}">`,
    '    <PMModelProps>',
    `      <PMPurpose>${escXml(model.purpose)}</PMPurpose>`,
    `      <PMViewpoint>${escXml(model.viewpoint)}</PMViewpoint>`,
    `      <PMAuthor>${escXml(model.author)}</PMAuthor>`,
    `      <PMStatus>${escXml(model.status ?? 'WORKING')}</PMStatus>`,
    `      <PMScope>${escXml(model.scope ?? '')}</PMScope>`,
    `      <PMTimeFrame>${escXml(model.timeFrame ?? '')}</PMTimeFrame>`,
    `      <PMSource>${escXml(model.source ?? '')}</PMSource>`,
    `      <PMCurrencySymbol>${escXml(model.abcSettings?.currency ?? 'RUB')}</PMCurrencySymbol>`,
    `      <PMTimeUnit>${escXml(model.abcSettings?.durationUnit ?? 'min')}</PMTimeUnit>`,
    '    </PMModelProps>',
  ];

  if ((model.costCenters ?? []).length > 0) {
    lines.push('    <PMCostCenter_Groups>');
    for (const cc of model.costCenters ?? []) {
      lines.push(`      <PMCostCenter id="${escXml(cc.id)}" Name="${escXml(cc.name)}" Definition="${escXml(cc.definition)}"/>`);
    }
    lines.push('    </PMCostCenter_Groups>');
  }

  if ((model.roles ?? []).length > 0) {
    lines.push('    <PMRole_Groups>');
    for (const role of model.roles ?? []) {
      lines.push(`      <PMRole id="${escXml(role.id)}" Name="${escXml(role.name)}" GroupId="${escXml(role.groupId ?? '')}" Definition="${escXml(role.definition)}"/>`);
    }
    lines.push('    </PMRole_Groups>');
  }

  if ((model.entities ?? []).length > 0) {
    lines.push('    <PMERwinEntity_Groups>');
    for (const ent of model.entities ?? []) {
      lines.push(`      <PMERwinEntity id="${escXml(ent.id)}" Name="${escXml(ent.name)}" Definition="${escXml(ent.definition)}">`);
      for (const attr of ent.attributes ?? []) {
        lines.push(`        <PMAttribute id="${escXml(attr.id)}" Name="${escXml(attr.name)}" DataType="${escXml(attr.dataType ?? 'string')}" Definition="${escXml(attr.definition ?? '')}"/>`);
      }
      lines.push('      </PMERwinEntity>');
    }
    lines.push('    </PMERwinEntity_Groups>');
  }

  lines.push('    <PMDiagram_Groups>');
  for (const diag of diagramsRootFirst(model)) {
    const dCode = codes.diagramCodes[diag.id] ?? '';
    lines.push(
      `      <PMDiagram id="${escXml(diag.id)}" Name="${escXml(diag.title)}" Number="${escXml(dCode)}" Notation="${escXml(diag.notation)}" DfdStyle="${escXml(diag.dfdStyle ?? 'ganeSarson')}">`,
    );
    lines.push('        <PMActivity_Groups>');
    for (const n of diag.nodes) {
      const b = doc.presentation.nodes[n.id]?.bounds;
      const nName = 'name' in n ? n.name : n.kind === 'note' ? n.text : 'concept' in n ? conceptNames.get(n.concept) ?? '' : '';
      const extra =
        n.kind === 'junction'
          ? ` Op="${n.op}" Intent="${n.intent}"`
          : n.kind === 'referent'
            ? ` RefType="${n.referentType ?? 'uow'}"`
            : n.kind === 'objectState'
              ? ` StateCode="${escXml(n.stateCode)}"`
              : '';
      lines.push(
        `          <PMActivity id="${escXml(n.id)}" Kind="${escXml(n.kind)}" Number="${escXml(codes.nodeCodes[n.id] ?? '')}" Name="${escXml(nName)}"${extra} X="${b?.x ?? 100}" Y="${b?.y ?? 100}" W="${b?.width ?? 160}" H="${b?.height ?? 90}"/>`,
      );
    }
    lines.push('        </PMActivity_Groups>');
    lines.push('        <PMArrow_Groups>');
    for (const r of diag.relations) {
      const lbl =
        r.kind === 'segment' || r.kind === 'dataFlow'
          ? conceptNames.get(r.concept) ?? ''
          : r.label;
      const fromNode = 'node' in r.from.at ? r.from.at.node : '';
      const fromSide = 'node' in r.from.at ? r.from.at.side : 'right';
      const toNode = 'node' in r.to.at ? r.to.at.node : '';
      const toSide = 'node' in r.to.at ? r.to.at.side : 'left';
      lines.push(
        `          <PMArrow id="${escXml(r.id)}" Kind="${escXml(r.kind)}" Name="${escXml(lbl)}" FromNode="${escXml(fromNode)}" FromSide="${escXml(fromSide)}" ToNode="${escXml(toNode)}" ToSide="${escXml(toSide)}"/>`,
      );
    }
    lines.push('        </PMArrow_Groups>');
    lines.push('      </PMDiagram>');
  }
  lines.push('    </PMDiagram_Groups>');

  for (const dec of model.decompositions) {
    lines.push(
      `    <PMDecomposition ParentNode="${escXml(dec.parentNode)}" ChildDiagram="${escXml(dec.child)}" Policy="${dec.policy}"/>`,
    );
  }
  lines.push('  </PMModel>');
  lines.push('</PM>');
  return lines.join('\n');
}

/**
 * Imports PMXML XML document into a valid ProjectDocument.
 */
export function importPmxmlToProject(
  xmlText: string,
  ids: IdGeneratorPort,
  nowIso: string,
): ProjectDocument | null {
  if (/<ProcessModeler(?:\s|>)/u.test(xmlText)) {
    return importNativePmxml(xmlText, ids, nowIso, APP_VERSION);
  }
  const mdlM = /<PMModel\b([^>]*)>([\s\S]*?)<\/PMModel>/i.exec(xmlText);
  if (!mdlM) return null;
  const mdlAttrs = mdlM[1]!;
  const mdlBody = mdlM[2]!;

  const title = xmlAttr(mdlAttrs, 'Name') || 'Imported PMXML Model';
  const purpose = xmlTagText(mdlBody, 'PMPurpose');
  const viewpoint = xmlTagText(mdlBody, 'PMViewpoint');
  const author = xmlTagText(mdlBody, 'PMAuthor') || 'Analyst';
  const scope = xmlTagText(mdlBody, 'PMScope') || undefined;
  const timeFrame = xmlTagText(mdlBody, 'PMTimeFrame') || undefined;
  const source = xmlTagText(mdlBody, 'PMSource') || undefined;

  const diagMatches = [...mdlBody.matchAll(/<PMDiagram\b([^>]*)>([\s\S]*?)<\/PMDiagram>/gi)];
  if (diagMatches.length === 0) return null;

  const costCenters = [...mdlBody.matchAll(/<PMCostCenter\b([^>]*)\/>/gi)].map((m) => ({
    id: xmlAttr(m[1]!, 'id') || ids.nextId('cc'),
    name: xmlAttr(m[1]!, 'Name') || 'Cost Center',
    definition: xmlAttr(m[1]!, 'Definition'),
  }));

  const roles = [...mdlBody.matchAll(/<PMRole\b([^>]*)\/>/gi)].map((m) => ({
    id: xmlAttr(m[1]!, 'id') || ids.nextId('role'),
    name: xmlAttr(m[1]!, 'Name') || 'Role',
    groupId: xmlAttr(m[1]!, 'GroupId') || undefined,
    definition: xmlAttr(m[1]!, 'Definition'),
  }));

  const entities = [...mdlBody.matchAll(/<PMERwinEntity\b([^>]*)>([\s\S]*?)<\/PMERwinEntity>/gi)].map((m) => ({
    id: xmlAttr(m[1]!, 'id') || ids.nextId('ent'),
    name: xmlAttr(m[1]!, 'Name') || 'Entity',
    definition: xmlAttr(m[1]!, 'Definition'),
    attributes: [...m[2]!.matchAll(/<PMAttribute\b([^>]*)\/>/gi)].map((am) => ({
      id: xmlAttr(am[1]!, 'id') || ids.nextId('attr'),
      name: xmlAttr(am[1]!, 'Name') || 'Attribute',
      dataType: xmlAttr(am[1]!, 'DataType') || 'string',
      definition: xmlAttr(am[1]!, 'Definition'),
    })),
  }));

  const diagMap = new Map<string, DiagramId>();
  const nodeMap = new Map<string, NodeId>();
  const diagrams: Diagram[] = [];
  const dictionary: ProjectDocument['models'][0]['dictionary'] = [];
  const conceptByKey = new Map<string, ReturnType<typeof conceptIdSchema.parse>>();
  const nodePres: ProjectDocument['presentation']['nodes'] = {};
  const pagesPres: ProjectDocument['presentation']['pages'] = {};

  const getNamedConcept = (kind: 'flow' | 'external' | 'store', name: string) => {
    const key = `${kind}:${name || 'Item'}`;
    const ex = conceptByKey.get(key);
    if (ex) return ex;
    const cid = conceptIdSchema.parse(ids.nextId('con'));
    if (kind === 'flow') {
      dictionary.push({ id: cid, kind: 'flow', name: name || 'Flow', definition: '', parts: [] });
    } else {
      dictionary.push({ id: cid, kind, name: name || kind, definition: '' });
    }
    conceptByKey.set(key, cid);
    return cid;
  };

  for (const dm of diagMatches) {
    const da = dm[1]!;
    const db = dm[2]!;
    const oldDiagId = xmlAttr(da, 'id') || ids.nextId('diag');
    const diagId = diagramIdSchema.parse(ids.nextId('diag'));
    diagMap.set(oldDiagId, diagId);

    const notRaw = xmlAttr(da, 'Notation');
    const notation: Diagram['notation'] =
      notRaw === 'DFD' ||
      notRaw === 'IDEF3' ||
      notRaw === 'IDEF3_OSTN' ||
      notRaw === 'FEO' ||
      notRaw === 'NODE_TREE' ||
      notRaw === 'TEXT_ONLY' ||
      notRaw === 'ORG_CHART'
        ? notRaw
        : 'IDEF0';
    const dTitle = xmlAttr(da, 'Name', 'Diagram');
    const dfdStyle = xmlAttr(da, 'DfdStyle') === 'yourdon' ? 'yourdon' : undefined;

    const nodes: Diagram['nodes'] = [];
    for (const nm of db.matchAll(/<PMActivity\b([^>]*)\/>/gi)) {
      const na = nm[1]!;
      const oldN = xmlAttr(na, 'id') || ids.nextId('node');
      const nId = nodeIdSchema.parse(ids.nextId('node'));
      nodeMap.set(oldN, nId);
      const kind = xmlAttr(na, 'Kind');
      const name = xmlAttr(na, 'Name', 'Node');
      const x = Number(xmlAttr(na, 'X')) || 200;
      const y = Number(xmlAttr(na, 'Y')) || 200;
      const w = Math.max(40, Number(xmlAttr(na, 'W')) || 160);
      const h = Math.max(40, Number(xmlAttr(na, 'H')) || 90);

      if (kind === 'process') nodes.push({ id: nId, kind: 'process', name });
      else if (kind === 'external') nodes.push({ id: nId, kind: 'external', concept: getNamedConcept('external', name) });
      else if (kind === 'store') nodes.push({ id: nId, kind: 'store', concept: getNamedConcept('store', name) });
      else if (kind === 'uow') nodes.push({ id: nId, kind: 'uow', name, context: '', elaboration: '' });
      else if (kind === 'junction') {
        const opRaw = xmlAttr(na, 'Op');
        const op = opRaw === 'andSync' || opRaw === 'orAsync' || opRaw === 'orSync' || opRaw === 'xor' ? opRaw : 'andAsync';
        const intent = xmlAttr(na, 'Intent') === 'out' ? 'out' : 'in';
        nodes.push({ id: nId, kind: 'junction', op, intent });
      } else if (kind === 'referent') {
        const rtRaw = xmlAttr(na, 'RefType');
        const referentType = rtRaw === 'object' || rtRaw === 'goto' || rtRaw === 'elab' || rtRaw === 'call' ? rtRaw : 'uow';
        nodes.push({ id: nId, kind: 'referent', name, referentType, target: { unresolved: name } });
      } else if (kind === 'objectState') {
        nodes.push({ id: nId, kind: 'objectState', name, stateCode: xmlAttr(na, 'StateCode') || 'S1' });
      } else if (kind === 'orgUnit') {
        nodes.push({ id: nId, kind: 'orgUnit', name });
      } else if (kind === 'note') {
        nodes.push({ id: nId, kind: 'note', text: name });
      } else {
        nodes.push({ id: nId, kind: 'activity', name });
      }

      nodePres[nId] = { bounds: { x, y, width: w, height: h }, pinned: false };
    }

    const networks: Diagram['networks'] = [];
    const relations: Diagram['relations'] = [];
    for (const rm of db.matchAll(/<PMArrow\b([^>]*)\/>/gi)) {
      const ra = rm[1]!;
      const fromId = nodeMap.get(xmlAttr(ra, 'FromNode'));
      const toId = nodeMap.get(xmlAttr(ra, 'ToNode'));
      if (!fromId || !toId) continue;
      const fromSide = (xmlAttr(ra, 'FromSide') || 'right') as Side;
      const toSide = (xmlAttr(ra, 'ToSide') || 'left') as Side;
      const lbl = xmlAttr(ra, 'Name');
      const rKind = xmlAttr(ra, 'Kind');

      if (notation === 'IDEF0' || notation === 'FEO') {
        const netId = networkIdSchema.parse(ids.nextId('net'));
        networks.push({ id: netId, vertices: [] });
        relations.push({
          id: relationIdSchema.parse(ids.nextId('rel')),
          kind: 'segment',
          network: netId,
          concept: getNamedConcept('flow', lbl),
          from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: fromId, side: fromSide }, order: 0 },
          to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: toId, side: toSide }, order: 0 },
        });
      } else if (notation === 'DFD') {
        relations.push({
          id: relationIdSchema.parse(ids.nextId('rel')),
          kind: 'dataFlow',
          concept: getNamedConcept('flow', lbl),
          from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: fromId, side: fromSide }, order: 0 },
          to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: toId, side: toSide }, order: 0 },
        });
      } else if (notation === 'ORG_CHART') {
        relations.push({
          id: relationIdSchema.parse(ids.nextId('rel')),
          kind: 'orgLink',
          label: lbl,
          from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: fromId, side: fromSide }, order: 0 },
          to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: toId, side: toSide }, order: 0 },
        });
      } else if (notation === 'IDEF3' || notation === 'IDEF3_OSTN') {
        const lk = rKind === 'objectFlow' || rKind === 'relational' || rKind === 'stateTransition' ? rKind : 'precedence';
        relations.push({
          id: relationIdSchema.parse(ids.nextId('rel')),
          kind: lk,
          label: lbl,
          from: { id: endIdSchema.parse(ids.nextId('end')), at: { node: fromId, side: fromSide }, order: 0 },
          to: { id: endIdSchema.parse(ids.nextId('end')), at: { node: toId, side: toSide }, order: 0 },
        });
      }
    }

    diagrams.push({ id: diagId, notation, title: dTitle, dfdStyle, nodes, relations, boundaries: [], networks });
    pagesPres[diagId] = createDefaultPagePresentation(dTitle, '', author, nowIso.slice(0, 10), title);
  }

  const decompositions: ProjectDocument['models'][0]['decompositions'] = [];
  for (const decM of mdlBody.matchAll(/<PMDecomposition\b([^>]*)\/>/gi)) {
    const da = decM[1]!;
    const pNode = nodeMap.get(xmlAttr(da, 'ParentNode'));
    const cDiag = diagMap.get(xmlAttr(da, 'ChildDiagram'));
    if (!pNode || !cDiag) continue;
    const polRaw = xmlAttr(da, 'Policy');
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
        entities: entities.length > 0 ? entities : undefined,
        scope,
        timeFrame,
        source,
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
