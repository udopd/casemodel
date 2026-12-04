import { describe, expect, it } from 'vitest';
import { makeQualificationProject } from '../../fixtures/qualification/model';
import { prepareTestScene, testSnapshot } from '../../fixtures/contracts/diagram-drivers';
import { BPWIN_SYMBOLS } from '@/core/generators/symbols';

describe('qualification fixture and S2 scene integration', () => {
  it.each(['baseline', 'draft'] as const)('prepares all 20 %s diagrams without losing geometry', async variant => {
    const doc = makeQualificationProject(variant);
    const before = JSON.stringify(doc);
    const failures: unknown[] = [];
    for (const diagram of doc.models[0]!.diagrams) {
      const result = await prepareTestScene(doc, { ...testSnapshot(doc), task: 'export' }, diagram.id, () => true);
      if (!result.ok) failures.push({ diagram: diagram.id, error: result.error });
      else {
        expect(result.value.diagramId).toBe(diagram.id);
        expect(result.value.revision).toBe(doc.revision);
        expect(result.value.items.length).toBeGreaterThan(0);
        for (const node of diagram.nodes.filter(node => node.kind === 'junction')) {
          const outline = result.value.items.find(item => item.subject === node.id && item.kind === 'path' && item.transform);
          if (!outline || outline.kind !== 'path' || !outline.transform) throw new Error('Missing junction outline');
          const [sx, , , sy, x, y] = outline.transform;
          const viewBox = BPWIN_SYMBOLS.nodes.junction.viewBox;
          expect({ x: x + sx * viewBox.x, y: y + sy * viewBox.y,
            width: sx * viewBox.width, height: sy * viewBox.height }).toEqual(doc.presentation.nodes[node.id]!.bounds);
        }
      }
    }
    expect(failures).toEqual([]);
    expect(JSON.stringify(doc)).toBe(before);
  });
});
