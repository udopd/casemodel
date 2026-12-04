import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js';
import { fillPlacementBounds, fitsPlacement, fixedPlacementBounds, staircaseProposals, topologicalProposals } from '@/core/layout/placement';
import type { PlacementPort, PlacementReply, PlacementRequest } from '@/core/ports/geometry';
import { err, ok, type Point } from '@/core/schema';

export class ElkPlacementAdapter implements PlacementPort {
  private readonly elk = new ELK();

  async place(request: PlacementRequest): Promise<PlacementReply> {
    const { job, diagram, measuredSizes, pinned, settings, seed, mode } = request;
    const missing = diagram.nodes.filter(({ id }) => {
      const size = measuredSizes[id];
      return !Object.hasOwn(measuredSizes, id) || !size || ![size.width, size.height].every(value => Number.isFinite(value) && value > 0);
    });
    if (missing.length) return { job, result: err({ code: 'unmeasured', subjects: missing.map(node => node.id) }) };

    const fixed = fixedPlacementBounds(request);
    const noSpace = () => ({ job, result: err({ code: 'noSpace', subjects: diagram.nodes.map(node => node.id) }) } satisfies PlacementReply);
    if (job.diagramId !== diagram.id || pinned.some(id => !fixed[id])
      || ![settings.nodeGap, settings.layerGap].every(value => Number.isFinite(value) && value >= 0)
      || !Number.isSafeInteger(seed) || seed < 0) return noSpace();
    for (const { id } of diagram.nodes) {
      const rect = fixed[id];
      const size = measuredSizes[id]!;
      if (rect && (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
        || rect.width < size.width || rect.height < size.height)) return noSpace();
    }

    let proposals = diagram.notation === 'IDEF0' ? staircaseProposals(request) : topologicalProposals(request);
    if (mode === 'auto' && diagram.notation !== 'IDEF0' && diagram.nodes.length) {
      try {
        const children: ElkNode[] = diagram.nodes.map(({ id }) => ({ id, ...measuredSizes[id]! }));
        const edges: ElkExtendedEdge[] = diagram.relations.flatMap(rel =>
          'node' in rel.from.at && 'node' in rel.to.at
            ? [{ id: rel.id, sources: [rel.from.at.node], targets: [rel.to.at.node] }] : []);
        const graph = await this.elk.layout({
          id: diagram.id,
          children,
          edges,
          layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': 'RIGHT',
            'elk.randomSeed': String(seed),
            'elk.spacing.nodeNode': String(settings.nodeGap),
            'elk.layered.spacing.nodeNodeBetweenLayers': String(settings.layerGap),
            'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
            'elk.padding': '[top=118,left=96,bottom=72,right=96]',
          },
        });
        const positions = new Map<string, Point>();
        for (const child of graph.children ?? []) {
          if (child.x !== undefined && child.y !== undefined && Number.isFinite(child.x) && Number.isFinite(child.y)) {
            positions.set(child.id, { x: child.x, y: child.y });
          }
        }
        if (positions.size === children.length) proposals = positions;
      } catch {
        // Keep deterministic placement available if ELK cannot propose coordinates.
      }
    }

    const bounds = fillPlacementBounds(request, proposals);
    return fitsPlacement(request, bounds) ? { job, result: ok(bounds) } : noSpace();
  }
}
