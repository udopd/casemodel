import { describe, expect, it } from 'vitest';
import { createDemoBpwinProject } from '../../src/core/engine/factory';
import { buildReportPlan } from '../../src/core/generators/report-plan';
import { buildDrawingScene } from '../../src/core/generators/scene';
import { renderSceneToSvg } from '../../src/core/generators/svg';
import { segmentIntersectsRect } from '../../src/core/layout/bounds';
import { computeSquigglePath, routeDiagramRelations } from '../../src/core/layout/router';
import { checkModel } from '../../src/core/validators/check-model';

class SeqIds {
  private n = 0;
  nextId(prefix = 'id'): string {
    this.n += 1;
    return `${prefix}_${this.n}`;
  }
}

describe('Orthogonal routing, squiggles, scene, SVG, and report plan', () => {
  it('routes diagram relations orthogonally without crossing node interiors', () => {
    const doc = createDemoBpwinProject('2026-12-07T12:00:00.000Z', new SeqIds(), 'ru');
    const diagA0 = doc.models[0].diagrams[1]!;
    const routes = routeDiagramRelations(diagA0, doc.presentation);

    for (const rel of diagA0.relations) {
      const r = routes[rel.id];
      expect(r?.ok).toBe(true);
      if (!r || !r.ok) continue;
      const pts = r.value;
      expect(pts.length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        // Must be orthogonal (horizontal or vertical)
        const isOrtho = Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5;
        expect(isOrtho).toBe(true);
        // Must not cross interior of intermediate nodes
        for (const n of diagA0.nodes) {
          const rect = doc.presentation.nodes[n.id]?.bounds;
          if (!rect) continue;
          const shrunk = { x: rect.x + 4, y: rect.y + 4, width: rect.width - 8, height: rect.height - 8 };
          const isEndpoint =
            ('node' in rel.from.at && rel.from.at.node === n.id) ||
            ('node' in rel.to.at && rel.to.at.node === n.id);
          if (!isEndpoint) {
            expect(segmentIntersectsRect(a, b, shrunk)).toBe(false);
          }
        }
      }
    }
  });

  it('generates wavy squiggle path and standalone portable Cyrillic SVG without foreignObject', () => {
    const sq = computeSquigglePath({ x: 100, y: 100 }, { x: 180, y: 140 });
    expect(sq).toContain('M 100 100 C');

    const doc = createDemoBpwinProject('2026-12-07T12:00:00.000Z', new SeqIds(), 'ru');
    const rootId = doc.models[0].root;
    const scene = buildDrawingScene(doc, rootId);
    const svg = renderSceneToSvg(scene);

    expect(svg).toContain('<svg');
    expect(svg).not.toContain('foreignObject');
    expect(svg).toContain('Обработать заказ клиента');

    // Also verify Node Tree & Report Plan ordering
    const issues = checkModel(doc);
    const plan = buildReportPlan(doc, issues);
    expect(plan.nodeTree[0]?.code).toBe('A-0');
    expect(plan.diagramOrder.length).toBe(8);
    expect(plan.dictionary.length).toBeGreaterThanOrEqual(6);
  });
});
