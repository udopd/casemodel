import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BrowserExportAdapter } from '@/adapters/export/browser-exporter';
import { openImportedBytes } from '@/application/workbench';
import { buildDrawingScene, sceneTextSpecs, sceneToPortableSvg } from '@/core/generators/scene';
import { BPWIN_SYMBOLS } from '@/core/generators/symbols';
import { diagramRoutingRequest, routeDiagramOrthogonal } from '@/core/layout/bounds';
import { diagramIdSchema } from '@/core/schema';
import { prepareTestScene, testIds, testSnapshot, textMetrics } from '../../fixtures/contracts/diagram-drivers';
import { createSharedSampleProject } from '../../fixtures/shared/sample-project';

const loadFontBytes = async (asset: string) => new Uint8Array(await fs.readFile(path.join('public', asset)));

describe('portable measurements, symbols and SVG/JSON exports', () => {
  it('requires full text measurements and uses their line baselines and symbol geometry', () => {
    const doc = createSharedSampleProject();
    const diagramId = doc.models[0]!.root;
    const diagram = doc.models[0]!.diagrams.find(d => d.id === diagramId)!;
    const node = diagram.nodes[0]!;
    if (node.kind !== 'activity') throw new Error('Fixture context node');
    node.name = 'Текст <метка>\n\nПродолжение';
    const job = { ...testSnapshot(doc), task: 'scene' as const, diagramId };
    const routeReply = routeDiagramOrthogonal(diagramRoutingRequest({ ...job, task: 'route' }, doc, diagram));
    if (!routeReply.result.ok) throw new Error('Fixture routes');
    const custom = { ...BPWIN_SYMBOLS, markers: { ...BPWIN_SYMBOLS.markers, segment: null },
      nodes: { ...BPWIN_SYMBOLS.nodes, activity: {
      ...BPWIN_SYMBOLS.nodes.activity, paths: [{ d: 'M 0 0 L 10 0 L 0 10 Z', paint: 'stroke' as const }],
    } } };
    const inputs = { job, frozenDoc: doc, routes: routeReply.result.value, symbols: custom };
    expect(buildDrawingScene({ ...inputs, measurements: [] }).result).toMatchObject({ ok: false, error: { code: 'unmeasured' } });
    const specs = sceneTextSpecs(inputs);
    if (!specs.ok) throw new Error('Fixture scene specs');
    const measurements = specs.value.map(spec => ({ spec, metrics: textMetrics(spec) }));
    const result = buildDrawingScene({ ...inputs, measurements }).result;
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    const svg = sceneToPortableSvg(result.value);
    expect(svg).toContain('Текст &lt;метка&gt;');
    expect(svg).not.toContain('foreignObject');
    const labels = result.value.items.flatMap(item =>
      item.kind === 'text' && item.subject === node.id && ['Текст <метка>', 'Продолжение'].includes(item.text) ? [item] : []);
    expect(labels).toHaveLength(2);
    expect(labels[1]!.baseline.y - labels[0]!.baseline.y).toBe(28);
    expect(labels[0]!.bounds.x).toBe(labels[0]!.baseline.x - 2);
    expect(result.value.items).toContainEqual(expect.objectContaining({ subject: node.id, d: custom.nodes.activity.paths[0]!.d,
      transform: expect.any(Array), style: expect.objectContaining({ fill: null }) }));
    const relations = new Set<string>(diagram.relations.map(relation => relation.id));
    expect(result.value.items.some(item => item.kind === 'path' && item.subject
      && relations.has(item.subject) && item.transform)).toBe(false);
  });

  it('validates export scopes and preserves portable JSON including a notation-invalid relation', async () => {
    const doc = createSharedSampleProject();
    const model = doc.models[0]!;
    const diagramId = model.diagrams[1]!.id;
    const job = { ...testSnapshot(doc), task: 'export' as const };
    const exporter = new BrowserExportAdapter({ loadFontBytes }, prepareTestScene, testIds()).exportSnapshot;
    const svgRequest = { format: 'svg', scope: { kind: 'diagram', diagramId } } as const;
    expect((await exporter(svgRequest, doc, { ...job, diagramId: model.root })).result)
      .toEqual({ ok: false, error: { code: 'invalidScope' } });
    const missingId = diagramIdSchema.parse('diagram_missing');
    expect((await exporter({ format: 'svg', scope: { kind: 'diagram', diagramId: missingId } }, doc, { ...job, diagramId: missingId })).result)
      .toEqual({ ok: false, error: { code: 'invalidScope' } });
    const svg = (await exporter(svgRequest, doc, { ...job, diagramId })).result;
    if (!svg.ok) throw new Error(JSON.stringify(svg.error));
    expect(svg.value).toMatchObject({ mimeType: 'image/svg+xml', filename: expect.stringMatching(/\.svg$/) });
    const body = new TextDecoder().decode(svg.value.bytes);
    expect(body).toContain('data:font/woff2;base64,');
    expect(body).toContain('Проверить наличие товара');
    expect(body).not.toContain('foreignObject');

    const json = (await exporter({ format: 'json', scope: { kind: 'project' } }, doc, job)).result;
    if (!json.ok) throw new Error(JSON.stringify(json.error));
    expect(json.value).toMatchObject({ mimeType: 'application/json', filename: expect.stringMatching(/\.bpw\.json$/) });
    expect(openImportedBytes(json.value.bytes)).toEqual({ ok: true, value: doc });
  });
});
