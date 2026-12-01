import { describe, expect, it } from 'vitest';
import { exportDiagramSvgArtifact, exportProjectJsonArtifact } from '@/application/workbench';
import { buildDrawingScene, sceneToPortableSvg } from '@/core/generators/scene';
import { routeDiagramOrthogonal } from '@/core/layout/bounds';
import type { IdGeneratorPort } from '@/core/ports';
import { jobIdSchema, openIdSchema } from '@/core/schema';
import { createSharedSampleProject } from '../../fixtures/shared/sample-project';

const TEST_IDS: IdGeneratorPort = {
  nextId: (prefix) => `${prefix}_svg_1`,
};

describe('orthogonal routing, scene building, and portable SVG/JSON exports', () => {
  it('routes diagram relations deterministically and produces portable Cyrillic SVG without foreignObject', () => {
    const sample = createSharedSampleProject();
    const childDiagram = sample.models[0]!.diagrams[1]!;

    const boundsMap = Object.fromEntries(
      Object.entries(sample.presentation.nodes).map(([k, v]) => [k, v?.bounds]),
    );
    const routeReply = routeDiagramOrthogonal(
      {
        openId: openIdSchema.parse('open_svg'),
        projectId: sample.id,
        modelId: sample.models[0]!.id,
        revision: sample.revision,
        jobId: jobIdSchema.parse('job_r1'),
        task: 'route',
        diagramId: childDiagram.id,
      },
      childDiagram,
      boundsMap,
      sample.presentation.anchors,
      {},
    );

    expect(routeReply.result.ok).toBe(true);
    if (!routeReply.result.ok) return;

    for (const rel of childDiagram.relations) {
      const route = routeReply.result.value[rel.id];
      expect(route?.ok).toBe(true);
      if (route && route.ok) {
        expect(route.value.length).toBeGreaterThanOrEqual(2);
        // Orthogonal check: every consecutive segment shares X or Y
        for (let i = 0; i < route.value.length - 1; i += 1) {
          const a = route.value[i]!;
          const b = route.value[i + 1]!;
          expect(Math.abs(a.x - b.x) < 0.01 || Math.abs(a.y - b.y) < 0.01).toBe(true);
        }
      }
    }

    const sceneReply = buildDrawingScene(
      {
        openId: openIdSchema.parse('open_svg'),
        projectId: sample.id,
        modelId: sample.models[0]!.id,
        revision: sample.revision,
        jobId: jobIdSchema.parse('job_s1'),
        task: 'scene',
        diagramId: childDiagram.id,
      },
      sample,
      childDiagram.id,
      {},
      routeReply.result.value,
      { profile: 'bpwin-ru' },
    );

    expect(sceneReply.result.ok).toBe(true);
    if (!sceneReply.result.ok) return;

    const svg = sceneToPortableSvg(sceneReply.result.value);
    expect(svg).toContain('<svg ');
    expect(svg).toContain('Проверить наличие товара');
    expect(svg).not.toContain('foreignObject');
    expect(svg).not.toContain('http://fonts');
    expect(svg).not.toContain('https://fonts');

    const svgArtifact = exportDiagramSvgArtifact(sample, childDiagram.id, 'open_svg', TEST_IDS);
    expect(svgArtifact.ok).toBe(true);
    if (svgArtifact.ok) {
      expect(svgArtifact.value.filename.endsWith('.svg')).toBe(true);
      expect(svgArtifact.value.mimeType).toBe('image/svg+xml');
    }

    const jsonArtifact = exportProjectJsonArtifact(sample);
    expect(jsonArtifact.filename.endsWith('.bpw.json')).toBe(true);
    expect(jsonArtifact.mimeType).toBe('application/json');
  });
});
