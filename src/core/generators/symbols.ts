import type { SceneSymbols, SymbolShape } from '@/core/ports/scene';

function outline(width: number, height: number, radius = 0): SymbolShape {
  const r = radius;
  return {
    viewBox: { x: 0, y: 0, width, height },
    paths: [{
      d: `M ${r} 0 L ${width - r} 0 Q ${width} 0 ${width} ${r} L ${width} ${height - r} Q ${width} ${height} ${width - r} ${height} L ${r} ${height} Q 0 ${height} 0 ${height - r} L 0 ${r} Q 0 0 ${r} 0 Z`,
      paint: 'fillAndStroke',
    }],
  };
}

const arrow: SymbolShape = {
  viewBox: { x: -7, y: -4, width: 7, height: 8 },
  paths: [{ d: 'M 0 0 L -7 -4 L -7 4 Z', paint: 'fillAndStroke' }],
};

export const BPWIN_SYMBOLS: SceneSymbols = {
  nodes: {
    activity: outline(186, 92, 1),
    process: outline(196, 88, 12),
    external: outline(168, 74),
    store: {
      viewBox: { x: 0, y: 0, width: 196, height: 74 },
      paths: [
        { d: 'M 0 0 L 196 0 L 196 74 L 0 74 Z', paint: 'fill' },
        { d: 'M 196 0 L 0 0 L 0 74 L 196 74', paint: 'stroke' },
      ],
    },
    uow: outline(196, 92, 1),
    junction: outline(34, 44, 3),
    referent: outline(176, 68, 1),
  },
  markers: {
    segment: arrow, dataFlow: arrow, precedence: arrow, relational: null,
    objectFlow: {
      viewBox: { x: -14, y: -4, width: 14, height: 8 },
      paths: [...arrow.paths, { d: 'M -7 0 L -14 -4 L -14 4 Z', paint: 'fillAndStroke' }],
    },
  },
};
