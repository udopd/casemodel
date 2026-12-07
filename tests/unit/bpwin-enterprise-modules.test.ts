import { describe, expect, it } from 'vitest';
import { computeAbcRollup } from '../../src/core/engine/abc-rollup';
import { applyEdit } from '../../src/core/engine/dispatch';
import { createDemoBpwinProject, createEmptyBpwinProject } from '../../src/core/engine/factory';
import { extractSubtreeAsProject } from '../../src/core/engine/split-merge';
import { exportProjectToBpx, importBpxToProject } from '../../src/core/generators/bpx';
import {
  compareModelsVisual,
  exportActivitiesCsv,
  exportArrowsCsv,
  exportDictionaryCsv,
  exportNodeTreeText,
  generateStandardBpwinReport,
  generateWebPublisherHtml,
  parseActivityCostsCsv,
  type StandardReportKind,
} from '../../src/core/generators/bpwin-reports';
import { exportProjectToIdl, importIdlToProject } from '../../src/core/generators/idl';
import { exportProjectToPmxml, importPmxmlToProject } from '../../src/core/generators/pmxml';
import {
  DEFAULT_RTB_CONFIG,
  generateRtbCsv,
  generateRtbHtml,
  generateRtbRtf,
} from '../../src/core/generators/rtb';
import { buildDrawingScene } from '../../src/core/generators/scene';
import {
  computeCrossingHops,
  polylineToSvgPathWithHops,
} from '../../src/core/layout/router';
import {
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  openIdSchema,
  relationIdSchema,
  vertexIdSchema,
  type ConceptId,
} from '../../src/core/schema/common/ids';
import { ok } from '../../src/core/ports/result';
import type { Action } from '../../src/core/schema/commands/actions';
import type { ProjectDocument } from '../../src/core/schema/project';
import { validateDfdDiagram } from '../../src/core/validators/notation/dfd';
import { checkModel } from '../../src/core/validators/check-model';
import { decodeProjectDocument } from '../../src/core/validators/structure';

class SeqIds {
  private n = 0;
  nextId(prefix = 'id'): string {
    this.n += 1;
    return `${prefix}_t${this.n}`;
  }
}

const NOW_ISO = '2026-12-07T12:00:00.000Z';

function execAction(doc: ProjectDocument, action: Action): ProjectDocument {
  const res = applyEdit(doc, {
    base: {
      openId: openIdSchema.parse('open_unit'),
      projectId: doc.id,
      modelId: doc.models[0].id,
      revision: doc.revision,
    },
    action,
    issuedAt: NOW_ISO,
    projections: [],
  });
  if (!res.ok) {
    throw new Error(`Command ${action.kind} failed: ${res.error.code}`);
  }
  return res.value === 'unchanged' ? doc : res.value.next;
}

describe('AllFusion Process Modeler Enterprise Parity Modules', () => {
  it('computes recursive ABC cost & duration rollup and supports overrideChildren', () => {
    const ids = new SeqIds();
    const doc = createDemoBpwinProject(NOW_ISO, ids, 'ru');
    const model = doc.models[0];

    const rollup = computeAbcRollup(model);
    expect(rollup.costCenters.length).toBeGreaterThanOrEqual(3);
    expect(rollup.totalModelCost).toBeGreaterThan(0);

    const a0Diag = model.diagrams.find(
      (d) => d.notation === 'IDEF0' && model.decompositions.some((dec) => dec.child === d.id),
    )!;
    const rootDiag = model.diagrams.find((d) => d.id === model.root)!;
    const rootNode = rootDiag.nodes.find((n) => n.kind === 'activity')!;
    const a1Node = a0Diag.nodes[0]!;

    expect(rollup.byNode[rootNode.id]?.isLeaf).toBe(false);
    expect(rollup.byNode[rootNode.id]?.rolledTotalCost).toBeGreaterThan(0);

    // Enable overrideChildren on root A0 and verify total uses A0's own cost
    const customNext = execAction(doc, {
      kind: 'updateNodeAbc',
      diagram: rootDiag.id,
      node: rootNode.id,
      abc: {
        frequency: 2,
        duration: 15,
        costs: { [rollup.costCenters[0]!.id]: 500 },
        overrideChildren: true,
      },
    });
    const overRollup = computeAbcRollup(customNext.models[0]);
    expect(overRollup.byNode[rootNode.id]?.rolledTotalCost).toBe(1000);
    expect(overRollup.byNode[rootNode.id]?.rolledDuration).toBe(30);
    expect(overRollup.byNode[a1Node.id]?.rolledTotalCost).toBe(rollup.byNode[a1Node.id]?.rolledTotalCost);
  });

  it('manages Roles, Swim Lanes, UDPs, and TEXT_ONLY exposition diagrams via commands', () => {
    const ids = new SeqIds();
    let doc = createDemoBpwinProject(NOW_ISO, ids, 'ru');

    const newRoleId = ids.nextId('role');
    doc = execAction(doc, {
      kind: 'upsertRole',
      role: { id: newRoleId, name: 'QA Engineer', definition: 'Quality verifier' },
    });

    const a1Dfd = doc.models[0].diagrams.find((d) => d.notation === 'DFD')!;
    const laneIds = [...(a1Dfd.swimLaneRoleIds ?? []), newRoleId];
    doc = execAction(doc, {
      kind: 'setDiagramSwimLanes',
      diagram: a1Dfd.id,
      roleIds: laneIds,
    });

    const udpId = ids.nextId('udp');
    doc = execAction(doc, {
      kind: 'upsertUdpDefinition',
      udp: { id: udpId, name: 'Criticality', target: 'activity', dataType: 'text', defaultValue: 'High' },
    });

    const rootNode = doc.models[0].diagrams.find((d) => d.id === doc.models[0].root)!.nodes[0]!;
    doc = execAction(doc, {
      kind: 'setEntityUdps',
      target: { kind: 'node', diagram: doc.models[0].root, node: rootNode.id },
      udps: { [udpId]: 'Critical' },
    });

    const textDiagId = diagramIdSchema.parse(ids.nextId('diag'));
    doc = execAction(doc, {
      kind: 'createTextOnlyDiagram',
      newDiagramId: textDiagId,
      title: 'Exposition Notes',
      text: 'Line 1\nLine 2',
    });

    const updatedModel = doc.models[0];
    expect(updatedModel.roles?.some((r) => r.id === newRoleId)).toBe(true);
    expect(updatedModel.diagrams.find((d) => d.id === a1Dfd.id)?.swimLaneRoleIds).toContain(newRoleId);
    expect(updatedModel.diagrams.find((d) => d.id === updatedModel.root)?.nodes[0]).toMatchObject({
      udps: { [udpId]: 'Critical' },
    });
    expect(updatedModel.diagrams.find((d) => d.id === textDiagId)?.notation).toBe('TEXT_ONLY');

    const scene = buildDrawingScene(doc, textDiagId);
    expect(scene.items.some((it) => it.kind === 'text' && it.text === 'Line 2')).toBe(true);
  });

  it('validates compound DFD parts balancing and renders Yourdon/DeMarco style + crossing hops', () => {
    const ids = new SeqIds();
    let doc = createDemoBpwinProject(NOW_ISO, ids, 'ru');
    const dfd = doc.models[0].diagrams.find((d) => d.notation === 'DFD')!;

    // Switch DFD style to Yourdon/DeMarco
    doc = execAction(doc, {
      kind: 'setDfdStyle',
      diagram: dfd.id,
      style: 'yourdon',
    });

    const yourdonScene = buildDrawingScene(doc, dfd.id);
    const firstProcessRect = yourdonScene.items.find(
      (it) => it.kind === 'rect' && it.layer === 'diagram' && it.radius > 14,
    );
    expect(firstProcessRect).toBeDefined();

    // Test compound DFD flow balancing: atomic `parts` on parent flow checked against bound child boundaries
    const updatedDfd = doc.models[0].diagrams.find((d) => d.id === dfd.id)!;
    const compId = conceptIdSchema.parse(ids.nextId('con'));
    const partA = conceptIdSchema.parse(ids.nextId('con'));
    const partB = conceptIdSchema.parse(ids.nextId('con'));
    doc.models[0].dictionary.push(
      { id: partA, kind: 'flow', name: 'Part A', definition: '', parts: [] },
      { id: partB, kind: 'flow', name: 'Part B', definition: '', parts: [] },
      { id: compId, kind: 'flow', name: 'Compound Flow', definition: '', parts: [partA, partB] },
    );
    const dec = doc.models[0].decompositions.find((d) => d.child === updatedDfd.id)!;
    dec.policy = 'balance';
    const parentDiag = doc.models[0].diagrams.find((d) => d.nodes.some((n) => n.id === dec.parentNode))!;
    const boundBinding = dec.bindings.find((b) => b.state === 'bound');
    expect(boundBinding).toBeDefined();
    if (boundBinding && boundBinding.state === 'bound') {
      const parentRel = parentDiag.relations.find(
        (r) =>
          (r.kind === 'dataFlow' || r.kind === 'segment') &&
          (r.from.id === boundBinding.parent || r.to.id === boundBinding.parent),
      );
      expect(parentRel).toBeDefined();
      if (parentRel && parentRel.kind === 'segment') {
        (parentRel as { concept: ConceptId }).concept = compId;
        const tBnd = boundBinding.targets.find((t): t is { boundary: typeof updatedDfd.boundaries[number]['id'] } => 'boundary' in t);
        const childBnd = tBnd ? updatedDfd.boundaries.find((x) => x.id === tBnd.boundary) : undefined;
        expect(childBnd).toBeDefined();
        if (childBnd) {
          // Only Part A is exposed -> missing Part B -> DFD-007 warning
          childBnd.concept = partA;
          const partialIssues = validateDfdDiagram(doc.models[0], updatedDfd);
          expect(partialIssues.some((i) => i.ruleId === 'DFD-007')).toBe(true);

          // Restoring Compound Flow (which expands to Part A + Part B) clears DFD-007
          childBnd.concept = compId;
          const balancedIssues = validateDfdDiagram(doc.models[0], updatedDfd);
          expect(balancedIssues.filter((i) => i.ruleId === 'DFD-007')).toHaveLength(0);
        }
      }
    }

    // Test crossing bridge hops
    const r1Id = relationIdSchema.parse('rel_h1');
    const r2Id = relationIdSchema.parse('rel_h2');
    const hops = computeCrossingHops({
      [r1Id]: ok([
        { x: 100, y: 200 },
        { x: 300, y: 200 },
      ]),
      [r2Id]: ok([
        { x: 200, y: 100 },
        { x: 200, y: 300 },
      ]),
    });
    expect(hops[r1Id]?.length).toBe(1);
    const svgPath = polylineToSvgPathWithHops(
      [
        { x: 100, y: 200 },
        { x: 300, y: 200 },
      ],
      hops[r1Id] ?? [],
    );
    expect(svgPath).toContain(' A ');
  });

  it('exports & imports FIPS 183 IDL and BPX XML, and generates HTML/RTF/CSV RTB reports', () => {
    const ids = new SeqIds();
    const doc = createDemoBpwinProject(NOW_ISO, ids, 'ru');

    // IDL round-trip
    const idlText = exportProjectToIdl(doc);
    expect(idlText).toContain('KIT;');
    expect(idlText).toContain('DIAGRAM GRAPHIC');
    const importedIdl = importIdlToProject(idlText, new SeqIds(), NOW_ISO);
    expect(importedIdl).not.toBeNull();
    expect(decodeProjectDocument(importedIdl).ok).toBe(true);
    expect(importedIdl!.models[0].diagrams.length).toBeGreaterThanOrEqual(2);

    // BPX XML round-trip
    const bpxText = exportProjectToBpx(doc);
    expect(bpxText).toContain('<BPwinModel');
    expect(bpxText).toContain('<CostCenter');
    const importedBpx = importBpxToProject(bpxText, new SeqIds(), NOW_ISO);
    expect(importedBpx).not.toBeNull();
    expect(decodeProjectDocument(importedBpx).ok).toBe(true);
    expect(importedBpx!.models[0].diagrams.length).toBe(doc.models[0].diagrams.length);

    // RTB HTML, RTF (with Cyrillic unicode escapes), and CSV
    const diags = checkModel(doc);
    const html = generateRtbHtml(doc, diags, DEFAULT_RTB_CONFIG, 'ru');
    expect(html).toContain('<h1>');
    expect(html).toContain('ABC');

    const rtf = generateRtbRtf(doc, diags, DEFAULT_RTB_CONFIG, 'ru');
    expect(rtf.startsWith('{\\rtf1')).toBe(true);
    expect(rtf).toMatch(/\\u\d+\?/);

    const csv = generateRtbCsv(doc);
    expect(csv).toContain('RolledCost');
    expect(csv.split('\n').length).toBeGreaterThan(2);
  });

  it('splits a subtree into an external project and merges it back cleanly', () => {
    const ids = new SeqIds();
    let doc = createDemoBpwinProject(NOW_ISO, ids, 'ru');
    const model = doc.models[0];

    const decA1 = model.decompositions.find((d) => {
      const childDiag = model.diagrams.find((cd) => cd.id === d.child);
      return childDiag?.notation === 'DFD';
    })!;

    const splitDoc = extractSubtreeAsProject(doc, decA1.parentNode, new SeqIds(), NOW_ISO);
    expect(splitDoc).not.toBeNull();
    expect(decodeProjectDocument(splitDoc).ok).toBe(true);
    expect(splitDoc!.models[0].diagrams.some((d) => d.notation === 'DFD')).toBe(true);

    // Add a new leaf activity on A0 and merge the extracted subtree into it
    const a0Diag = doc.models[0].diagrams.find(
      (d) => d.notation === 'IDEF0' && doc.models[0].decompositions.some((dec) => dec.child === d.id),
    )!;
    const leafId = nodeIdSchema.parse(ids.nextId('node'));
    doc = execAction(doc, {
      kind: 'createNode',
      diagram: a0Diag.id,
      node: { id: leafId, kind: 'activity', name: 'New Leaf Activity', definition: '' },
      bounds: { x: 760, y: 420, width: 140, height: 80 },
      newConcepts: [],
    });

    const diagCountBefore = doc.models[0].diagrams.length;
    const merged = execAction(doc, {
      kind: 'mergeSubtreeModel',
      parentNode: leafId,
      sourceDoc: splitDoc!,
      decompositionId: decompositionIdSchema.parse(ids.nextId('dec')),
      idPrefix: 'mrg',
    });
    expect(merged.models[0].decompositions.some((d) => d.parentNode === leafId)).toBe(true);
    expect(merged.models[0].diagrams.length).toBeGreaterThan(diagCountBefore);
    expect(decodeProjectDocument(merged).ok).toBe(true);
  });

  it('draws border-to-node, node-to-border, and branch-to-border arrows atomically with endOffsets', () => {
    const ids = new SeqIds();
    let doc = createEmptyBpwinProject({
      title: 'Arrow Test',
      author: 'Tester',
      purpose: 'Test',
      viewpoint: 'User',
      rootActivityName: 'Root Process',
      nowIso: NOW_ISO,
      ids,
    });
    const rootDiag = doc.models[0].diagrams[0]!;
    const a0Node = rootDiag.nodes[0]!;

    // 1. Draw Input border -> A0 left side atomically with offset 0.25
    const bInId = boundaryIdSchema.parse(ids.nextId('bnd'));
    const cInId = conceptIdSchema.parse(ids.nextId('con'));
    const relInId = relationIdSchema.parse(ids.nextId('rel'));
    const endFromId = endIdSchema.parse(ids.nextId('end'));
    const endToId = endIdSchema.parse(ids.nextId('end'));
    const netInId = networkIdSchema.parse(ids.nextId('net'));

    doc = execAction(doc, {
      kind: 'connect',
      diagram: rootDiag.id,
      relation: {
        id: relInId,
        kind: 'segment',
        network: netInId,
        concept: cInId,
        role: 'icom',
        from: { id: endFromId, at: { boundary: bInId }, order: 0 },
        to: { id: endToId, at: { node: a0Node.id, side: 'left' }, order: 0 },
      },
      newConcepts: [{ id: cInId, kind: 'flow', name: 'Material', definition: '', parts: [] }],
      newNetworks: [{ id: netInId, vertices: [] }],
      newBoundaries: [
        {
          boundary: { id: bInId, side: 'left', order: 0, concept: cInId, origin: 'authored' },
          anchor: { x: 28, y: 360 },
        },
      ],
      endOffsets: { [endToId]: 0.25 },
    });

    const diagAfterConnect = doc.models[0].diagrams[0]!;
    expect(diagAfterConnect.boundaries.some((b) => b.id === bInId)).toBe(true);
    expect(diagAfterConnect.relations.some((r) => r.id === relInId)).toBe(true);
    expect(doc.presentation.endOffsets[endToId]).toBe(0.25);

    // 2. Branch from Input segment onto a new Bottom border atomically via splitSegment
    const vtxId = vertexIdSchema.parse(ids.nextId('vtx'));
    const branchRelId = relationIdSchema.parse(ids.nextId('rel'));
    const branchFromId = endIdSchema.parse(ids.nextId('end'));
    const branchToId = endIdSchema.parse(ids.nextId('end'));
    const bOutId = boundaryIdSchema.parse(ids.nextId('bnd'));

    doc = execAction(doc, {
      kind: 'splitSegment',
      diagram: rootDiag.id,
      relation: relInId,
      vertexKind: 'branch',
      newVertexId: vtxId,
      vertexPosition: { x: 260, y: 360 },
      newRelationId: branchRelId,
      newFromEndId: branchFromId,
      newToEndId: branchToId,
      newEnd: { boundary: bOutId },
      newBoundaries: [
        {
          boundary: { id: bOutId, side: 'right', order: 0, concept: cInId, origin: 'authored' },
          anchor: { x: 1252, y: 480 },
        },
      ],
    });

    const diagAfterBranch = doc.models[0].diagrams[0]!;
    expect(diagAfterBranch.boundaries.some((b) => b.id === bOutId)).toBe(true);
    expect(diagAfterBranch.networks[0]?.vertices.some((v) => v.id === vtxId)).toBe(true);
    expect(decodeProjectDocument(doc).ok).toBe(true);
  });

  it('supports PMXML round-trip, Org Chart scene, CRUD Data Usage, 7 Standard Reports, Web Publisher, Visual Compare & Cost CSV import', () => {
    const ids = new SeqIds();
    let doc = createDemoBpwinProject(NOW_ISO, ids, 'ru');

    // PMXML export & import
    const pmxml = exportProjectToPmxml(doc);
    expect(pmxml).toContain('<PM FileVersion="4.1">');
    expect(pmxml).toContain('<PMERwinEntity_Groups>');
    const importedPmxml = importPmxmlToProject(pmxml, new SeqIds(), NOW_ISO);
    expect(importedPmxml).not.toBeNull();
    expect(decodeProjectDocument(importedPmxml).ok).toBe(true);
    expect(importedPmxml!.models[0].diagrams.length).toBe(doc.models[0].diagrams.length);

    // Organization Chart creation & scene
    const orgId = diagramIdSchema.parse(ids.nextId('diag'));
    const uHead = nodeIdSchema.parse(ids.nextId('node'));
    const uSub = nodeIdSchema.parse(ids.nextId('node'));
    doc = execAction(doc, {
      kind: 'createOrgChartDiagram',
      newDiagramId: orgId,
      title: 'Company Org',
      units: [
        { id: uHead, name: 'Director', bounds: { x: 480, y: 180, width: 170, height: 68 } },
        {
          id: uSub,
          name: 'Sales Dept',
          parentUnitId: uHead,
          linkId: relationIdSchema.parse(ids.nextId('rel')),
          fromEndId: endIdSchema.parse(ids.nextId('end')),
          toEndId: endIdSchema.parse(ids.nextId('end')),
          bounds: { x: 480, y: 340, width: 170, height: 68 },
        },
      ],
    });
    const orgScene = buildDrawingScene(doc, orgId);
    expect(orgScene.items.some((it) => it.kind === 'text' && it.text === 'Director')).toBe(true);

    // Entities, Resources, CRUD Data Usage, and all 7 Standard Reports + Web Publisher HTML
    doc = execAction(doc, {
      kind: 'upsertEntity',
      entity: { id: 'ent_inv', name: 'Invoice', definition: 'Billing doc', attributes: [{ id: 'a1', name: 'inv_no', dataType: 'varchar' }] },
    });
    doc = execAction(doc, {
      kind: 'upsertResource',
      resource: { id: 'res_db', name: 'SQL Cluster', unitCost: 100, definition: '' },
    });
    const diags = checkModel(doc);
    const reportKinds: StandardReportKind[] = [
      'model',
      'diagram',
      'diagramObject',
      'activityCost',
      'arrow',
      'dataUsage',
      'consistency',
    ];
    for (const k of reportKinds) {
      const html = generateStandardBpwinReport(doc, diags, k, 'ru');
      expect(html).toContain('<!DOCTYPE html>');
    }
    const wpHtml = generateWebPublisherHtml(doc, diags, 'ru');
    expect(wpHtml).toContain('<svg');
    expect(wpHtml).toContain('Company Org');

    // Visual Compare against baseline demo
    const baseline = createDemoBpwinProject(NOW_ISO, new SeqIds(), 'ru');
    const diffs = compareModelsVisual(doc, baseline);
    expect(diffs.length).toBeGreaterThan(0);

    // CSV exports & Cost CSV import
    expect(exportActivitiesCsv(doc)).toContain('Director');
    expect(exportArrowsCsv(doc)).toContain('DiagramCode');
    expect(exportDictionaryCsv(doc)).toContain('flow');
    expect(exportNodeTreeText(doc)).toContain('A-0');
    const updates = parseActivityCostsCsv('Code,Cost,Duration,Freq\nA1,777,12,2', doc.models[0]);
    expect(updates.length).toBe(1);
    doc = execAction(doc, { kind: 'importActivityCostsCsv', updates });
    const a1Node = doc.models[0].diagrams.find((d) => d.nodes.some((n) => n.id === updates[0]!.nodeId))!
      .nodes.find((n) => n.id === updates[0]!.nodeId)!;
    expect(a1Node.kind === 'activity' && a1Node.abc?.duration).toBe(12);
  });
});
