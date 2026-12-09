import { describe, expect, it } from 'vitest';
import { applyEdit } from '../../src/core/engine/dispatch';
import { createEmptyBpwinProject, type RootNotation } from '../../src/core/engine/factory';
import { exportProjectToBpx, importBpxToProject } from '../../src/core/generators/bpx';
import { exportProjectToPmxml, importPmxmlToProject } from '../../src/core/generators/pmxml';
import { decompositionIdSchema, diagramIdSchema, openIdSchema } from '../../src/core/schema/common/ids';
import { deriveDisplayCodes } from '../../src/core/schema/process/display-codes';
import { checkModel } from '../../src/core/validators/check-model';
import { decodeProjectDocument } from '../../src/core/validators/structure';

const nowIso = '2026-12-08T09:00:00Z';

function sequenceIds() {
  let sequence = 0;
  return { nextId: (prefix = 'id') => `${prefix}_${++sequence}` };
}

function createProject(notation?: RootNotation) {
  return createEmptyBpwinProject({
    title: 'Workflow model',
    author: 'Author',
    purpose: 'Purpose',
    viewpoint: 'Viewpoint',
    rootActivityName: '',
    frameTemplate: 'kit-en',
    notation,
    ids: sequenceIds(),
    nowIso,
  });
}

describe('Standalone process model notations', () => {
  const examples = [
    { notation: 'DFD', kind: 'process', diagramCode: 'A-0D', nodeCode: '0', pageNode: 'A-0', policy: 'balance' },
    { notation: 'IDEF3', kind: 'uow', diagramCode: '0I3', nodeCode: '1', pageNode: '1', policy: 'scenario' },
  ] as const;

  it.each(examples)('creates, decomposes and reloads a $notation model', (example) => {
    const doc = createProject(example.notation);
    const model = doc.models[0];
    const root = model.diagrams[0]!;
    const node = root.nodes[0]!;
    expect(root.id).toBe(model.root);
    expect(root.notation).toBe(example.notation);
    expect(node).toMatchObject({ kind: example.kind, name: '' });
    expect(doc.presentation.pages[root.id]?.frame).toMatchObject({ nodeCode: example.pageNode, number: '' });
    const codes = deriveDisplayCodes(model);
    expect(codes.diagramCodes[root.id]).toBe(example.diagramCode);
    expect(codes.nodeCodes[node.id]).toBe(example.nodeCode);
    expect(checkModel(doc)).toEqual([]);

    const child = diagramIdSchema.parse('diag_child');
    const edit = applyEdit(doc, {
      base: { openId: openIdSchema.parse('open_root'), projectId: doc.id, modelId: model.id, revision: doc.revision },
      issuedAt: nowIso,
      action: {
        kind: 'decompose',
        parentNode: node.id,
        child,
        decomposition: decompositionIdSchema.parse('dec_child'),
        title: 'Child',
        policy: example.policy,
        initialNodes: [],
      },
      projections: [],
    });
    expect(edit.ok).toBe(true);
    if (!edit.ok || edit.value === 'unchanged') throw new Error('Expected a new child diagram');
    const updated = edit.value.next;
    expect(updated.models[0].diagrams.find((diagram) => diagram.id === child)?.notation).toBe(example.notation);
    expect(decodeProjectDocument(JSON.parse(JSON.stringify(updated)))).toEqual({ ok: true, value: updated });

    // Both XML formats identify the root by diagram order.
    updated.models[0].diagrams.reverse();
    const bpx = importBpxToProject(exportProjectToBpx(updated), sequenceIds(), nowIso);
    const pmxml = importPmxmlToProject(exportProjectToPmxml(updated), sequenceIds(), nowIso);
    for (const imported of [bpx, pmxml]) {
      expect(decodeProjectDocument(imported).ok).toBe(true);
      const importedModel = imported?.models[0];
      expect(importedModel?.diagrams.find((diagram) => diagram.id === importedModel.root)).toMatchObject({
        notation: example.notation,
        nodes: [{ kind: example.kind, name: '' }],
      });
      expect(importedModel?.decompositions[0]?.policy).toBe(example.policy);
    }
  });

  it('keeps IDEF0 as the default and rejects a supplemental notation as the root', () => {
    const doc = createProject();
    expect(doc.models[0].diagrams[0]?.notation).toBe('IDEF0');
    const root = doc.models[0].diagrams[0]!;
    root.notation = 'IDEF3_OSTN';
    root.nodes = [];
    doc.presentation.nodes = {};
    expect(decodeProjectDocument(doc)).toEqual({ ok: false, error: 'invalidStructure' });
  });
});
