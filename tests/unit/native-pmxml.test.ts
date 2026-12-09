import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importPmxmlToProject } from '../../src/core/generators/pmxml';
import { checkModel } from '../../src/core/validators/check-model';

const now = '2026-12-09T00:00:00Z';
const fields = (tag: string, values: Record<string, number>) =>
  Object.entries(values).map(([field, value]) => `<${tag} member_name="${field}">${value}</${tag}>`).join('');
const activity = (id: string, name: string) => `<PMActivity id="${id}">
  <PMActivityProps><Name>${name}</Name><PMBoxType>1</PMBoxType></PMActivityProps></PMActivity>`;
const box = (id: string, reference: string) => `<PMBox id="${id}"><PMBoxProps>
  <PMActivityRef>${reference}</PMActivityRef>
  ${fields('PMBoxCoordinates', { left: 150, top: 100, right: 350, bottom: 300 })}
  </PMBoxProps></PMBox>`;
const input = (id: string, top: string, node: string, concept: string) => `<PMArrowLabel id="${id}">
  <PMArrowLabelProps><PMArrowRef>${concept}</PMArrowRef>
  ${fields('PMTextBoundingBox', { left: 200, top: 40, right: 300, bottom: 65 })}
  </PMArrowLabelProps>
  <PMArrowSegment_Groups><PMArrowSegment id="${id}_segment"><PMArrowSegmentProps>
    <PMSourceConnectionRef>${top}</PMSourceConnectionRef><PMSinkConnectionRef>${node}</PMSinkConnectionRef>
    <PMVertices index="0">(250,20)</PMVertices><PMVertices index="1">(250,100)</PMVertices><PMVertices index="2">(0,2)</PMVertices>
    <PMLineWidth>1</PMLineWidth>
  </PMArrowSegmentProps></PMArrowSegment></PMArrowSegment_Groups>
  </PMArrowLabel>`;

function nativeDiagram(id: string, parent: string, boxId: string, actId: string, sourceBox = boxId) {
  const top = `${id}_top`;
  return `<PMDiagram id="${id}" Name="${id}"><PMDiagramProps>
    <PMMethodologyCode>0</PMMethodologyCode><PMParentDiagramRef>${parent}</PMParentDiagramRef>
    <PMDecompositionOfRef>${sourceBox}</PMDecompositionOfRef><PMTopRef>${top}</PMTopRef>
    ${fields('PMActiveAreaDimension', { x: 500, y: 400 })}
  </PMDiagramProps><PMBorder_Groups><PMBorder id="${top}"/></PMBorder_Groups>
  <PMBox_Groups>${box(boxId, actId)}</PMBox_Groups>
  <PMArrowLabel_Groups>${input(`${id}_label`, top, boxId, 'native_rule')}</PMArrowLabel_Groups>
  </PMDiagram>`;
}

const fixture = `<?xml version="1.0"?>
<ProcessModeler xmlns:PM="http://www.ca.com/ProcessModeler" FileVersion="4001">
  <PMModel id="native_model" Name="Пример">
    <PMModelProps><PMMethodologyCode>0</PMMethodologyCode><PMAuthor>Автор</PMAuthor></PMModelProps>
    <PMActivity_Groups>${activity('native_root', 'Вход &amp; обработка')}${activity('native_child', 'Проверка')}</PMActivity_Groups>
    <PMArrow_Groups><PMArrow id="native_rule" Name="Регламент"><PMArrowProps>
      <PMDefinitionString>Описание &#xA9;</PMDefinitionString></PMArrowProps></PMArrow></PMArrow_Groups>
    <PMDiagram_Groups>
      ${nativeDiagram('child', 'root', 'child_box', 'native_child', 'root_box')}
      ${nativeDiagram('root', 'root', 'root_box', 'native_root')}
    </PMDiagram_Groups>
  </PMModel>
</ProcessModeler>`;

function parse(source: string) {
  let sequence = 0;
  return importPmxmlToProject(source, { nextId: (prefix) => `${prefix}_import_${++sequence}` }, now);
}

describe('Native BPwin 4.1 PMXML', () => {
  it('resolves activity occurrences, paths, inherited ICOMs, and native identifiers', () => {
    const doc = parse(fixture);
    expect(doc?.meta.title).toBe('Пример');
    const model = doc?.models[0];
    expect(model?.root).toBe('root');
    expect(model?.diagrams[0]?.nodes[0]).toMatchObject({ name: 'Вход & обработка', id: 'root_box' });
    expect(model?.diagrams[1]?.relations[0]).toMatchObject({
      from: { at: { boundary: expect.any(String) } },
      to: { at: { node: 'child_box', side: 'top' } },
    });
    expect(model?.decompositions[0]).toMatchObject({
      parentNode: 'root_box',
      child: 'child',
      bindings: [{ state: 'bound', role: 'C', targets: [{ boundary: model?.diagrams[1]?.boundaries[0]?.id }] }],
    });
    expect(model?.dictionary[0]?.definition).toBe('Описание ©');
    if (!doc) throw new Error('Expected supported native PMXML');
    expect(checkModel(doc).map((issue) => issue.ruleId)).toEqual(['IDEF0-002']);
  });

  it('rejects unsafe XML entities, dangling references and unsupported methodology', () => {
    expect(parse(fixture.replace('<ProcessModeler', '<!DOCTYPE ProcessModeler [<!ENTITY leak SYSTEM "file:///data">]><ProcessModeler'))).toBeNull();
    expect(parse(fixture.replace('Вход &amp; обработка', '&unknown;'))).toBeNull();
    expect(parse(fixture.replace('<PMSinkConnectionRef>root_box', '<PMSinkConnectionRef>missing'))).toBeNull();
    expect(parse(fixture.replace('<PMMethodologyCode>0', '<PMMethodologyCode>1'))).toBeNull();
  });

  const installedSample = process.env.BPWIN_NATIVE_TEST_FILE;
  if (installedSample) {
    it('imports the installed Procmod sample exported by BPwin 4.1', () => {
      const doc = parse(readFileSync(installedSample, 'utf8'));
      expect(doc).not.toBeNull();
      const model = doc?.models[0];
      expect(model?.diagrams.map((diagram) => diagram.relations.length)).toEqual([3, 13]);
      expect(model?.diagrams.flatMap((diagram) => diagram.nodes)).toHaveLength(8);
      expect(model?.diagrams.flatMap((diagram) => diagram.networks.flatMap((network) => network.vertices))).toHaveLength(4);
      expect(model?.decompositions[0]?.bindings.filter((binding) => binding.state === 'bound')).toHaveLength(3);
    });
  }
});
