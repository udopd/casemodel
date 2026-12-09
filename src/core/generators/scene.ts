import {
  KIT_DIAGRAM_RECT,
  KIT_FOOTER_HEIGHT,
  KIT_HEADER_HEIGHT,
  KIT_MINI_CONTEXT_RECT,
  KIT_PAGE_BOUNDS,
  KIT_SIDE_MARGIN,
} from '../layout/kit-frame';
import { computeNodeTreeEntries } from '../layout/placement';
import {
  closestPointOnPolyline,
  computeCrossingHops,
  computeSquigglePath,
  findBestLabelPosition,
  polylineToSvgPathWithHops,
  routeDiagramRelations,
} from '../layout/router';
import type { TextSize } from '../ports/measurement';
import type { RoutePaths } from '../ports/geometry';
import {
  asEntityId,
  type ConceptId,
  type DiagramId,
  type NodeId,
} from '../schema/common/ids';
import type { Point, Rect, Side } from '../schema/common/primitives';
import type { DrawingScene, Primitive, ResolvedStyle } from '../schema/geometry/scene';
import { deriveDisplayCodes } from '../schema/process/display-codes';
import type { Diagram, Node } from '../schema/process/diagram';
import type { ProjectDocument } from '../schema/project';

const BLACK_STROKE: ResolvedStyle = {
  fill: null,
  stroke: '#111827',
  lineWidth: 1.5,
  dash: [],
  textSize: 12,
};

const BOX_FILL: ResolvedStyle = {
  fill: '#FFFFFF',
  stroke: '#111827',
  lineWidth: 1.6,
  dash: [],
  textSize: 12,
};

const TEXT_DARK: ResolvedStyle = {
  fill: '#111827',
  stroke: null,
  lineWidth: 0,
  dash: [],
  textSize: 12,
};

const TEXT_MUTED: ResolvedStyle = {
  fill: '#475569',
  stroke: null,
  lineWidth: 0,
  dash: [],
  textSize: 10,
};

function wrapTextLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= maxChars) {
      line = `${line} ${w}`;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function addCenteredText(
  items: Primitive[],
  rect: Rect,
  text: string,
  textSize: number,
  font: 'inter-regular' | 'inter-semibold' | 'plex-mono-regular' = 'inter-regular',
  subject?: Primitive['subject'],
): void {
  const maxChars = Math.max(8, Math.floor((rect.width - 14) / (textSize * 0.56)));
  const lines = wrapTextLines(text, maxChars).slice(0, 4);
  const lineH = textSize * 1.28;
  const totalH = lines.length * lineH;
  const startY = rect.y + (rect.height - totalH) / 2 + textSize;
  lines.forEach((ln, idx) => {
    items.push({
      kind: 'text',
      layer: 'diagram',
      subject,
      style: { ...TEXT_DARK, textSize },
      baseline: { x: rect.x + rect.width / 2, y: Math.round(startY + idx * lineH) },
      text: ln,
      font,
      bounds: { x: rect.x + 6, y: Math.round(startY + idx * lineH - textSize), width: rect.width - 12, height: lineH },
      align: 'center',
    });
  });
}

function buildArrowheadPath(
  tip: Point,
  prev: Point,
  size = 9,
  offsetBack = 0,
): string {
  const dx = tip.x - prev.x;
  const dy = tip.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return '';
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const tx = tip.x - ux * offsetBack;
  const ty = tip.y - uy * offsetBack;
  const bx = tx - ux * size;
  const by = ty - uy * size;
  const half = size * 0.48;
  return `M ${Math.round(tx)} ${Math.round(ty)} L ${Math.round(bx + px * half)} ${Math.round(by + py * half)} L ${Math.round(bx - px * half)} ${Math.round(by - py * half)} Z`;
}

function buildTunnelParens(pt: Point, side: Side | undefined): Primitive[] {
  const offset = 10;
  let tx = pt.x;
  let ty = pt.y;
  if (side === 'left') tx -= offset;
  else if (side === 'right') tx += offset;
  else if (side === 'top') ty -= offset;
  else if (side === 'bottom') ty += offset;
  return [
    {
      kind: 'text',
      layer: 'diagram',
      style: { ...TEXT_DARK, textSize: 13, fontWeight: 'bold' },
      baseline: { x: tx, y: ty + 4 },
      text: '( )',
      font: 'plex-mono-regular',
      bounds: { x: tx - 12, y: ty - 10, width: 24, height: 18 },
      align: 'center',
    },
  ];
}

function buildKitFramePrimitives(
  doc: ProjectDocument,
  diagram: Diagram,
  diagCode: string,
  pageBounds: Rect,
): Primitive[] {
  const model = doc.models[0];
  const page = doc.presentation.pages[diagram.id];
  if (page && !page.showFrame) return [];

  const isEn = (page?.frameTemplate ?? 'kit-ru') === 'kit-en';
  const f = page?.frame;
  const items: Primitive[] = [];
  const x = KIT_SIDE_MARGIN;
  const y = 12;
  const w = pageBounds.width - KIT_SIDE_MARGIN * 2;
  const h = pageBounds.height - 24;
  const headerBottom = KIT_HEADER_HEIGHT;
  const footerTop = pageBounds.height - KIT_FOOTER_HEIGHT;

  // Outer KIT border
  items.push({
    kind: 'rect',
    layer: 'frame',
    style: { fill: '#FFFFFF', stroke: '#1E293B', lineWidth: 1.5, dash: [], textSize: 10 },
    bounds: { x, y, width: w, height: h },
    radius: 0,
  });

  // Header divider & grid
  const c1 = x + 150;
  const c2 = x + 360;
  const c3 = x + w - 260;
  const c4 = x + w - 130;
  const midHeaderY = y + 42;

  items.push({
    kind: 'path',
    layer: 'frame',
    style: { fill: null, stroke: '#1E293B', lineWidth: 1, dash: [], textSize: 10 },
    d: [
      `M ${x} ${headerBottom} L ${x + w} ${headerBottom}`,
      `M ${x} ${midHeaderY} L ${c3} ${midHeaderY}`,
      `M ${c1} ${y} L ${c1} ${headerBottom}`,
      `M ${c2} ${y} L ${c2} ${headerBottom}`,
      `M ${c3} ${y} L ${c3} ${headerBottom}`,
      `M ${c4} ${y} L ${c4} ${headerBottom}`,
      `M ${x} ${footerTop} L ${x + w} ${footerTop}`,
    ].join(' '),
  });

  const lbl = (tx: number, ty: number, text: string, bold = false, size = 10): void => {
    items.push({
      kind: 'text',
      layer: 'frame',
      style: { ...TEXT_MUTED, fill: bold ? '#0F172A' : '#475569', textSize: size, fontWeight: bold ? 'bold' : 'normal' },
      baseline: { x: tx, y: ty },
      text,
      font: bold ? 'inter-semibold' : 'inter-regular',
      bounds: { x: tx, y: ty - size, width: 220, height: size + 4 },
      align: 'left',
    });
  };

  lbl(x + 6, y + 14, isEn ? 'USED AT:' : 'ИСПОЛЬЗУЕТСЯ В:');
  lbl(x + 6, y + 32, f?.usedAt || '-', true, 11);
  lbl(c1 + 6, y + 14, isEn ? 'AUTHOR:' : 'АВТОР:');
  lbl(c1 + 6, y + 32, f?.author || model.author || '-', true, 11);
  lbl(c2 + 6, y + 14, isEn ? 'PROJECT:' : 'ПРОЕКТ:');
  lbl(c2 + 6, y + 32, f?.project || model.title, true, 11);
  lbl(x + 6, midHeaderY + 14, isEn ? 'DATE / REV:' : 'ДАТА / РЕВ.:');
  lbl(x + 6, midHeaderY + 32, `${f?.date || doc.meta.updatedAt.slice(0, 10)} / ${f?.rev || doc.revision}`, true, 10);
  lbl(c1 + 6, midHeaderY + 14, isEn ? 'STATUS:' : 'СТАТУС:');
  lbl(c1 + 6, midHeaderY + 32, f?.status || 'WORKING', true, 10);
  lbl(c2 + 6, midHeaderY + 14, isEn ? 'NOTES: 1 2 3 4 5 6 7 8 9 10' : 'ПРИМЕЧАНИЯ: 1 2 3 4 5 6 7 8 9 10');

  // Notes checkboxes
  const noteCount = 10;
  for (let i = 0; i < noteCount; i += 1) {
    const nx = c2 + 8 + i * 24;
    const ny = midHeaderY + 20;
    const checked = f?.notes[i]?.checked ?? false;
    items.push({
      kind: 'rect',
      layer: 'frame',
      style: { fill: checked ? '#1E293B' : '#FFFFFF', stroke: '#475569', lineWidth: 1, dash: [], textSize: 9 },
      bounds: { x: nx, y: ny, width: 16, height: 14 },
      radius: 1,
    });
    items.push({
      kind: 'text',
      layer: 'frame',
      style: { fill: checked ? '#FFFFFF' : '#0F172A', stroke: null, lineWidth: 0, dash: [], textSize: 9 },
      baseline: { x: nx + 8, y: ny + 10 },
      text: `${i + 1}`,
      font: 'plex-mono-regular',
      bounds: { x: nx, y: ny, width: 16, height: 14 },
      align: 'center',
    });
  }

  lbl(c3 + 6, y + 16, isEn ? 'READER' : 'ЧИТАТЕЛЬ');
  lbl(c4 + 6, y + 16, isEn ? 'DATE' : 'ДАТА');

  // Footer: NODE | TITLE | NUMBER | MINI CONTEXT
  const f1 = x + 150;
  const f2 = KIT_MINI_CONTEXT_RECT.x - 130;
  const f3 = KIT_MINI_CONTEXT_RECT.x - 12;

  items.push({
    kind: 'path',
    layer: 'frame',
    style: { fill: null, stroke: '#1E293B', lineWidth: 1, dash: [], textSize: 10 },
    d: [
      `M ${f1} ${footerTop} L ${f1} ${y + h}`,
      `M ${f2} ${footerTop} L ${f2} ${y + h}`,
      `M ${f3} ${footerTop} L ${f3} ${y + h}`,
    ].join(' '),
  });

  lbl(x + 6, footerTop + 16, isEn ? 'NODE:' : 'УЗЕЛ:');
  lbl(x + 6, footerTop + 42, f?.nodeCode || diagCode, true, 14);
  lbl(f1 + 8, footerTop + 16, isEn ? 'TITLE:' : 'НАЗВАНИЕ:');
  lbl(f1 + 8, footerTop + 42, diagram.title || f?.title || '', true, 13);
  lbl(f2 + 8, footerTop + 16, isEn ? 'NUMBER:' : 'НОМЕР:');
  const number = model.root === diagram.id && diagram.notation !== 'IDEF0'
    ? f?.number ?? diagCode
    : f?.number || diagCode;
  lbl(f2 + 8, footerTop + 42, number, true, 13);

  // Mini context box
  items.push({
    kind: 'rect',
    layer: 'frame',
    style: { fill: '#F8FAFC', stroke: '#64748B', lineWidth: 1, dash: [], textSize: 9 },
    bounds: KIT_MINI_CONTEXT_RECT,
    radius: 0,
  });
  for (let i = 0; i < 3; i += 1) {
    const bx = KIT_MINI_CONTEXT_RECT.x + 12 + i * 32;
    const by = KIT_MINI_CONTEXT_RECT.y + 10 + i * 14;
    items.push({
      kind: 'rect',
      layer: 'frame',
      style: {
        fill: i === 1 ? '#CBD5E1' : '#FFFFFF',
        stroke: '#334155',
        lineWidth: 1,
        dash: [],
        textSize: 8,
      },
      bounds: { x: bx, y: by, width: 22, height: 12 },
      radius: 0,
    });
  }

  return items;
}

export function buildDrawingScene(
  doc: ProjectDocument,
  diagramId: DiagramId,
  _measurements?: Record<string, TextSize>,
  providedRoutes?: RoutePaths,
): DrawingScene {
  const model = doc.models[0];
  const diagram = model.diagrams.find((d) => d.id === diagramId);
  const pageBounds = doc.presentation.pages[diagramId]?.bounds ?? KIT_PAGE_BOUNDS;
  if (!diagram) {
    return { diagramId, revision: doc.revision, bounds: pageBounds, items: [] };
  }

  const codes = deriveDisplayCodes(model);
  const diagCode = codes.diagramCodes[diagram.id] ?? '';
  const items: Primitive[] = [];

  // 1. KIT Frame
  items.push(...buildKitFramePrimitives(doc, diagram, diagCode, pageBounds));

  const conceptMap = new Map<ConceptId, string>();
  for (const c of model.dictionary) conceptMap.set(c.id, c.name);

  // Node Tree diagrams synthesize nodes/edges dynamically from hierarchy
  if (diagram.notation === 'NODE_TREE') {
    const cfg = diagram.nodeTreeConfig ?? {
      rootNodeId: model.diagrams.find((d) => d.id === model.root)?.nodes[0]?.id ?? ('' as NodeId),
      maxDepth: 4,
      style: 'tree' as const,
    };
    const entries = computeNodeTreeEntries(
      model,
      cfg.rootNodeId,
      cfg.maxDepth,
      cfg.style,
      codes.nodeCodes,
    );
    const byId = new Map(entries.map((e) => [e.nodeId, e]));
    for (const e of entries) {
      if (e.parentId) {
        const p = byId.get(e.parentId);
        if (p) {
          const d =
            cfg.style === 'bullet'
              ? `M ${p.bounds.x + 14} ${p.bounds.y + p.bounds.height} L ${p.bounds.x + 14} ${e.bounds.y + e.bounds.height / 2} L ${e.bounds.x} ${e.bounds.y + e.bounds.height / 2}`
              : `M ${p.bounds.x + p.bounds.width / 2} ${p.bounds.y + p.bounds.height} L ${p.bounds.x + p.bounds.width / 2} ${Math.round((p.bounds.y + p.bounds.height + e.bounds.y) / 2)} L ${e.bounds.x + e.bounds.width / 2} ${Math.round((p.bounds.y + p.bounds.height + e.bounds.y) / 2)} L ${e.bounds.x + e.bounds.width / 2} ${e.bounds.y}`;
          items.push({
            kind: 'path',
            layer: 'diagram',
            style: BLACK_STROKE,
            d,
          });
        }
      }
    }
    for (const e of entries) {
      items.push({
        kind: 'rect',
        layer: 'diagram',
        subject: asEntityId(e.nodeId),
        style: BOX_FILL,
        bounds: e.bounds,
        radius: 0,
      });
      addCenteredText(items, e.bounds, `${e.code} ${e.name}`.trim(), 11, 'inter-regular', asEntityId(e.nodeId));
    }
    return { diagramId, revision: doc.revision, bounds: pageBounds, items };
  }

  // TEXT_ONLY Exposition diagrams
  if (diagram.notation === 'TEXT_ONLY') {
    const lines = (diagram.expositionText ?? '').split(/\r?\n/);
    const startY = KIT_DIAGRAM_RECT.y + 42;
    lines.forEach((ln, idx) => {
      items.push({
        kind: 'text',
        layer: 'diagram',
        style: { ...TEXT_DARK, textSize: 13 },
        baseline: { x: KIT_DIAGRAM_RECT.x + 36, y: startY + idx * 22 },
        text: ln,
        font: 'inter-regular',
        bounds: { x: KIT_DIAGRAM_RECT.x + 36, y: startY + idx * 22 - 13, width: KIT_DIAGRAM_RECT.width - 72, height: 20 },
        align: 'left',
      });
    });
    return { diagramId, revision: doc.revision, bounds: pageBounds, items };
  }

  // Swim Lanes horizontal bands
  if (diagram.swimLaneRoleIds && diagram.swimLaneRoleIds.length > 0) {
    const roleMap = new Map((model.roles ?? []).map((r) => [r.id, r.name]));
    const count = diagram.swimLaneRoleIds.length;
    const laneH = KIT_DIAGRAM_RECT.height / count;
    diagram.swimLaneRoleIds.forEach((rId, idx) => {
      const ly = Math.round(KIT_DIAGRAM_RECT.y + idx * laneH);
      items.push({
        kind: 'rect',
        layer: 'frame',
        style: { fill: idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF', stroke: '#94A3B8', lineWidth: 1, dash: [], textSize: 11 },
        bounds: { x: KIT_DIAGRAM_RECT.x, y: ly, width: KIT_DIAGRAM_RECT.width, height: Math.round(laneH) },
        radius: 0,
      });
      items.push({
        kind: 'rect',
        layer: 'frame',
        style: { fill: '#E2E8F0', stroke: '#94A3B8', lineWidth: 1, dash: [], textSize: 11 },
        bounds: { x: KIT_DIAGRAM_RECT.x, y: ly, width: 32, height: Math.round(laneH) },
        radius: 0,
      });
      items.push({
        kind: 'text',
        layer: 'frame',
        style: { ...TEXT_DARK, textSize: 10, fontWeight: 'bold' },
        baseline: { x: KIT_DIAGRAM_RECT.x + 38, y: ly + 16 },
        text: roleMap.get(rId) ?? rId,
        font: 'inter-semibold',
        bounds: { x: KIT_DIAGRAM_RECT.x + 38, y: ly + 4, width: 180, height: 16 },
        align: 'left',
      });
    });
  }

  const decompNodeIds = new Set(model.decompositions.map((d) => d.parentNode));
  const occupiedForLabels: Rect[] = [];

  // 2. Render Nodes
  for (const node of diagram.nodes) {
    const bounds = doc.presentation.nodes[node.id]?.bounds;
    if (!bounds) continue;
    occupiedForLabels.push(bounds);
    const st = doc.presentation.styles[node.id];
    const fill = st?.fill ?? (node.kind === 'note' ? '#FEFCE8' : '#FFFFFF');
    const stroke = st?.stroke ?? '#111827';
    const lw = st?.lineWidth ?? 1.6;
    const nodeStyle: ResolvedStyle = { fill, stroke, lineWidth: lw, dash: [], textSize: st?.textSize ?? 12 };
    const code = codes.nodeCodes[node.id] ?? '';
    const sub = asEntityId(node.id);

    if (node.kind === 'activity') {
      items.push({ kind: 'rect', layer: 'diagram', subject: sub, style: nodeStyle, bounds, radius: 0 });
      addCenteredText(items, bounds, node.name, nodeStyle.textSize, 'inter-regular', sub);
      if (code) {
        items.push({
          kind: 'text',
          layer: 'diagram',
          subject: sub,
          style: { ...TEXT_DARK, textSize: 10 },
          baseline: { x: bounds.x + bounds.width - 8, y: bounds.y + bounds.height - 6 },
          text: code,
          font: 'plex-mono-regular',
          bounds: { x: bounds.x + bounds.width - 42, y: bounds.y + bounds.height - 16, width: 36, height: 12 },
          align: 'right',
        });
      }
      if (decompNodeIds.has(node.id)) {
        // BPwin diagonal corner mark indicating decomposition
        items.push({
          kind: 'path',
          layer: 'diagram',
          subject: sub,
          style: { ...BLACK_STROKE, lineWidth: 1.2 },
          d: `M ${bounds.x + bounds.width - 14} ${bounds.y} L ${bounds.x + bounds.width} ${bounds.y + 14}`,
        });
      }
    } else if (node.kind === 'process') {
      const isYourdon = diagram.dfdStyle === 'yourdon';
      items.push({
        kind: 'rect',
        layer: 'diagram',
        subject: sub,
        style: nodeStyle,
        bounds,
        radius: isYourdon ? Math.round(Math.min(bounds.width, bounds.height) / 2) : 14,
      });
      if (!isYourdon) {
        items.push({
          kind: 'path',
          layer: 'diagram',
          subject: sub,
          style: { fill: null, stroke, lineWidth: 1.1, dash: [], textSize: 11 },
          d: `M ${bounds.x} ${bounds.y + 22} L ${bounds.x + bounds.width} ${bounds.y + 22}`,
        });
        items.push({
          kind: 'text',
          layer: 'diagram',
          subject: sub,
          style: { ...TEXT_DARK, textSize: 10 },
          baseline: { x: bounds.x + 10, y: bounds.y + 15 },
          text: code || '1',
          font: 'plex-mono-regular',
          bounds: { x: bounds.x + 6, y: bounds.y + 4, width: 40, height: 14 },
          align: 'left',
        });
      }
      addCenteredText(
        items,
        isYourdon
          ? bounds
          : { x: bounds.x, y: bounds.y + 22, width: bounds.width, height: bounds.height - 22 },
        node.name,
        nodeStyle.textSize,
        'inter-regular',
        sub,
      );
    } else if (node.kind === 'external') {
      // Shaded Gane & Sarson external entity
      items.push({
        kind: 'rect',
        layer: 'diagram',
        subject: sub,
        style: { fill: '#CBD5E1', stroke, lineWidth: 1.2, dash: [], textSize: 12 },
        bounds: { x: bounds.x + 5, y: bounds.y + 5, width: bounds.width, height: bounds.height },
        radius: 0,
      });
      items.push({ kind: 'rect', layer: 'diagram', subject: sub, style: nodeStyle, bounds, radius: 0 });
      if (codes.duplicateConceptNodes[node.id]) {
        items.push({
          kind: 'path',
          layer: 'diagram',
          subject: sub,
          style: { fill: null, stroke, lineWidth: 1.2, dash: [], textSize: 10 },
          d: `M ${bounds.x} ${bounds.y + 14} L ${bounds.x + 14} ${bounds.y}`,
        });
      }
      addCenteredText(items, bounds, conceptMap.get(node.concept) ?? '', nodeStyle.textSize, 'inter-regular', sub);
    } else if (node.kind === 'store') {
      const isYourdon = diagram.dfdStyle === 'yourdon';
      if (isYourdon) {
        items.push({
          kind: 'rect',
          layer: 'diagram',
          subject: sub,
          style: { fill, stroke: null, lineWidth: 0, dash: [], textSize: 12 },
          bounds,
          radius: 0,
        });
        items.push({
          kind: 'path',
          layer: 'diagram',
          subject: sub,
          style: { fill: null, stroke, lineWidth: lw, dash: [], textSize: 12 },
          d: `M ${bounds.x} ${bounds.y} L ${bounds.x + bounds.width} ${bounds.y} M ${bounds.x} ${bounds.y + bounds.height} L ${bounds.x + bounds.width} ${bounds.y + bounds.height}`,
        });
        addCenteredText(items, bounds, conceptMap.get(node.concept) ?? '', nodeStyle.textSize, 'inter-regular', sub);
      } else {
        // Open-right Gane & Sarson Data Store
        const idW = 36;
        items.push({
          kind: 'rect',
          layer: 'diagram',
          subject: sub,
          style: { fill, stroke: null, lineWidth: 0, dash: [], textSize: 12 },
          bounds,
          radius: 0,
        });
        items.push({
          kind: 'path',
          layer: 'diagram',
          subject: sub,
          style: { fill: null, stroke, lineWidth: lw, dash: [], textSize: 12 },
          d: [
            `M ${bounds.x + bounds.width} ${bounds.y} L ${bounds.x} ${bounds.y} L ${bounds.x} ${bounds.y + bounds.height} L ${bounds.x + bounds.width} ${bounds.y + bounds.height}`,
            `M ${bounds.x + idW} ${bounds.y} L ${bounds.x + idW} ${bounds.y + bounds.height}`,
          ].join(' '),
        });
        if (codes.duplicateConceptNodes[node.id]) {
          items.push({
            kind: 'path',
            layer: 'diagram',
            subject: sub,
            style: { fill: null, stroke, lineWidth: 1.2, dash: [], textSize: 10 },
            d: `M ${bounds.x + idW + 12} ${bounds.y} L ${bounds.x + idW} ${bounds.y + 12}`,
          });
        }
        items.push({
          kind: 'text',
          layer: 'diagram',
          subject: sub,
          style: { ...TEXT_DARK, textSize: 11 },
          baseline: { x: bounds.x + idW / 2, y: bounds.y + bounds.height / 2 + 4 },
          text: code || 'D1',
          font: 'plex-mono-regular',
          bounds: { x: bounds.x, y: bounds.y + 4, width: idW, height: bounds.height - 8 },
          align: 'center',
        });
        addCenteredText(
          items,
          { x: bounds.x + idW, y: bounds.y, width: bounds.width - idW, height: bounds.height },
          conceptMap.get(node.concept) ?? '',
          nodeStyle.textSize,
          'inter-regular',
          sub,
        );
      }
    } else if (node.kind === 'uow') {
      items.push({ kind: 'rect', layer: 'diagram', subject: sub, style: nodeStyle, bounds, radius: 6 });
      items.push({
        kind: 'path',
        layer: 'diagram',
        subject: sub,
        style: { fill: null, stroke, lineWidth: 1.1, dash: [], textSize: 10 },
        d: [
          `M ${bounds.x} ${bounds.y + bounds.height - 22} L ${bounds.x + bounds.width} ${bounds.y + bounds.height - 22}`,
          `M ${bounds.x + 48} ${bounds.y + bounds.height - 22} L ${bounds.x + 48} ${bounds.y + bounds.height}`,
        ].join(' '),
      });
      addCenteredText(
        items,
        { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height - 22 },
        node.name,
        nodeStyle.textSize,
        'inter-regular',
        sub,
      );
      items.push({
        kind: 'text',
        layer: 'diagram',
        subject: sub,
        style: { ...TEXT_DARK, textSize: 10 },
        baseline: { x: bounds.x + 24, y: bounds.y + bounds.height - 7 },
        text: code || '1',
        font: 'plex-mono-regular',
        bounds: { x: bounds.x + 4, y: bounds.y + bounds.height - 20, width: 40, height: 16 },
        align: 'center',
      });
      items.push({
        kind: 'text',
        layer: 'diagram',
        subject: sub,
        style: { ...TEXT_MUTED, textSize: 10 },
        baseline: { x: bounds.x + 54, y: bounds.y + bounds.height - 7 },
        text: node.context,
        font: 'inter-regular',
        bounds: { x: bounds.x + 50, y: bounds.y + bounds.height - 20, width: bounds.width - 54, height: 16 },
        align: 'left',
      });
    } else if (node.kind === 'junction') {
      items.push({ kind: 'rect', layer: 'diagram', subject: sub, style: nodeStyle, bounds, radius: 2 });
      const isSync = node.op === 'andSync' || node.op === 'orSync';
      const barX = bounds.x + 8;
      const barPaths = isSync
        ? `M ${barX} ${bounds.y} L ${barX} ${bounds.y + bounds.height} M ${barX + 4} ${bounds.y} L ${barX + 4} ${bounds.y + bounds.height}`
        : `M ${barX} ${bounds.y} L ${barX} ${bounds.y + bounds.height}`;
      items.push({
        kind: 'path',
        layer: 'diagram',
        subject: sub,
        style: { fill: null, stroke, lineWidth: 1.2, dash: [], textSize: 10 },
        d: barPaths,
      });
      const glyph = node.op.startsWith('and') ? '&' : node.op.startsWith('or') ? 'O' : 'X';
      items.push({
        kind: 'text',
        layer: 'diagram',
        subject: sub,
        style: { ...TEXT_DARK, textSize: 16, fontWeight: 'bold' },
        baseline: { x: bounds.x + bounds.width / 2 + 4, y: bounds.y + bounds.height / 2 + 6 },
        text: glyph,
        font: 'plex-mono-regular',
        bounds,
        align: 'center',
      });
    } else if (node.kind === 'referent') {
      items.push({ kind: 'rect', layer: 'diagram', subject: sub, style: nodeStyle, bounds, radius: 0 });
      items.push({
        kind: 'path',
        layer: 'diagram',
        subject: sub,
        style: { fill: null, stroke, lineWidth: 1.4, dash: [], textSize: 10 },
        d: `M ${bounds.x + 8} ${bounds.y} L ${bounds.x + 8} ${bounds.y + bounds.height}`,
      });
      addCenteredText(
        items,
        { x: bounds.x + 8, y: bounds.y, width: bounds.width - 8, height: bounds.height },
        node.name,
        nodeStyle.textSize,
        'inter-regular',
        sub,
      );
    } else if (node.kind === 'objectState') {
      items.push({
        kind: 'rect',
        layer: 'diagram',
        subject: sub,
        style: nodeStyle,
        bounds,
        radius: Math.round(bounds.height / 2),
      });
      addCenteredText(items, bounds, `${node.stateCode ? `${node.stateCode}: ` : ''}${node.name}`, nodeStyle.textSize, 'inter-regular', sub);
    } else if (node.kind === 'note') {
      items.push({
        kind: 'rect',
        layer: 'diagram',
        subject: sub,
        style: { ...nodeStyle, stroke: '#94A3B8', dash: [4, 3], lineWidth: 1 },
        bounds,
        radius: 2,
      });
      addCenteredText(items, bounds, node.text, 11, 'inter-regular', sub);
    } else if (node.kind === 'orgUnit') {
      items.push({
        kind: 'rect',
        layer: 'diagram',
        subject: sub,
        style: { fill: '#CBD5E1', stroke: null, lineWidth: 0, dash: [], textSize: 11 },
        bounds: { x: bounds.x + 4, y: bounds.y + 4, width: bounds.width, height: bounds.height },
        radius: 2,
      });
      items.push({ kind: 'rect', layer: 'diagram', subject: sub, style: nodeStyle, bounds, radius: 2 });
      addCenteredText(items, bounds, node.name, nodeStyle.textSize, 'inter-semibold', sub);
      if (code) {
        items.push({
          kind: 'text',
          layer: 'diagram',
          subject: sub,
          style: { ...TEXT_MUTED, textSize: 9.5 },
          baseline: { x: bounds.x + 6, y: bounds.y + 13 },
          text: code,
          font: 'plex-mono-regular',
          bounds: { x: bounds.x + 4, y: bounds.y + 3, width: 32, height: 12 },
          align: 'left',
        });
      }
    }
  }

  // 3. Render Branch/Join vertices
  for (const net of diagram.networks) {
    for (const v of net.vertices) {
      const p = doc.presentation.anchors[v.id];
      if (!p) continue;
      items.push({
        kind: 'rect',
        layer: 'diagram',
        subject: asEntityId(v.id),
        style: { fill: '#111827', stroke: '#111827', lineWidth: 1, dash: [], textSize: 10 },
        bounds: { x: p.x - 3, y: p.y - 3, width: 6, height: 6 },
        radius: 3,
      });
    }
  }

  // 4. Render Boundaries (ICOM codes + tunnel parentheses)
  for (const b of diagram.boundaries) {
    const p = doc.presentation.anchors[b.id];
    if (!p) continue;
    const icom = codes.boundaryIcomCodes[b.id];
    if (icom && diagram.notation === 'IDEF0') {
      const ox = b.side === 'left' ? 14 : b.side === 'right' ? -14 : 0;
      const oy = b.side === 'top' ? 14 : b.side === 'bottom' ? -8 : -6;
      items.push({
        kind: 'text',
        layer: 'diagram',
        subject: asEntityId(b.id),
        style: { ...TEXT_MUTED, textSize: 10 },
        baseline: { x: p.x + ox, y: p.y + oy },
        text: icom,
        font: 'plex-mono-regular',
        bounds: { x: p.x + ox - 14, y: p.y + oy - 10, width: 28, height: 14 },
        align: 'center',
      });
    }
    if (b.tunnelAbove) {
      items.push(...buildTunnelParens(p, b.side));
    }
  }

  // 5. Render Relations + Crossing Hops + Arrowheads + Labels + Squiggles
  const routes = providedRoutes ?? routeDiagramRelations(diagram, doc.presentation);
  const crossingHops = computeCrossingHops(routes);
  for (const rel of diagram.relations) {
    const res = routes[rel.id];
    if (!res || !res.ok || res.value.length < 2) continue;
    const pts = res.value;
    const st = doc.presentation.styles[rel.id];
    const stroke = st?.stroke ?? '#111827';
    const lw = st?.lineWidth ?? 1.4;
    const isDashed = rel.kind === 'relational';
    const d = polylineToSvgPathWithHops(pts, crossingHops[rel.id]);

    items.push({
      kind: 'path',
      layer: 'diagram',
      subject: asEntityId(rel.id),
      style: { fill: null, stroke, lineWidth: lw, dash: isDashed ? [6, 4] : [], textSize: 11 },
      d,
    });

    // Arrowheads
    const tip = pts[pts.length - 1]!;
    const prev = pts[pts.length - 2]!;
    const isBidirectional = rel.kind === 'dataFlow' && rel.arrowHead === 'double';
    const isDoubleForward = rel.kind === 'objectFlow';

    if (rel.kind !== 'relational' && rel.kind !== 'orgLink') {
      const head1 = buildArrowheadPath(tip, prev, 9, 0);
      if (head1) {
        items.push({
          kind: 'path',
          layer: 'diagram',
          subject: asEntityId(rel.id),
          style: { fill: stroke, stroke, lineWidth: 1, dash: [], textSize: 10 },
          d: head1,
        });
      }
      if (isDoubleForward) {
        const head2 = buildArrowheadPath(tip, prev, 9, 8);
        if (head2) {
          items.push({
            kind: 'path',
            layer: 'diagram',
            subject: asEntityId(rel.id),
            style: { fill: stroke, stroke, lineWidth: 1, dash: [], textSize: 10 },
            d: head2,
          });
        }
      }
      if (isBidirectional) {
        const startTip = pts[0]!;
        const startNext = pts[1]!;
        const backHead = buildArrowheadPath(startTip, startNext, 9, 0);
        if (backHead) {
          items.push({
            kind: 'path',
            layer: 'diagram',
            subject: asEntityId(rel.id),
            style: { fill: stroke, stroke, lineWidth: 1, dash: [], textSize: 10 },
            d: backHead,
          });
        }
      }
    }

    // Tunnel parentheses on node ends
    if ('node' in rel.from.at && rel.from.tunnelBelow) {
      items.push(...buildTunnelParens(pts[0]!, rel.from.at.side));
    }
    if ('node' in rel.to.at && rel.to.tunnelBelow) {
      items.push(...buildTunnelParens(tip, rel.to.at.side));
    }

    // Label + Squiggle
    const labelText =
      rel.kind === 'segment' || rel.kind === 'dataFlow'
        ? conceptMap.get(rel.concept) ?? ''
        : rel.label;
    if (labelText.trim().length > 0) {
      const relPres = doc.presentation.relations[rel.id];
      const lblW = Math.min(180, Math.max(48, labelText.length * 6.8 + 10));
      const lblH = 18;
      const labelPos =
        relPres?.labelAt ?? findBestLabelPosition(pts, lblW, lblH, occupiedForLabels);

      if (relPres?.showSquiggle) {
        const anchorPt = relPres.squiggleAnchor ?? closestPointOnPolyline(pts, labelPos);
        const squiggleD = computeSquigglePath(anchorPt, labelPos);
        if (squiggleD) {
          items.push({
            kind: 'path',
            layer: 'diagram',
            subject: asEntityId(rel.id),
            style: { fill: null, stroke: '#475569', lineWidth: 1, dash: [], textSize: 10 },
            d: squiggleD,
          });
        }
      }

      items.push({
        kind: 'rect',
        layer: 'diagram',
        subject: asEntityId(rel.id),
        style: { fill: '#FFFFFF', stroke: null, lineWidth: 0, dash: [], textSize: 11 },
        bounds: {
          x: Math.round(labelPos.x - lblW / 2),
          y: Math.round(labelPos.y - lblH / 2),
          width: Math.round(lblW),
          height: lblH,
        },
        radius: 2,
      });
      items.push({
        kind: 'text',
        layer: 'diagram',
        subject: asEntityId(rel.id),
        style: { ...TEXT_DARK, textSize: 11 },
        baseline: { x: Math.round(labelPos.x), y: Math.round(labelPos.y + 4) },
        text: labelText,
        font: 'inter-regular',
        bounds: {
          x: Math.round(labelPos.x - lblW / 2),
          y: Math.round(labelPos.y - lblH / 2),
          width: Math.round(lblW),
          height: lblH,
        },
        align: 'center',
      });
    }
  }

  return {
    diagramId,
    revision: doc.revision,
    bounds: pageBounds,
    items,
  };
}

export type { Node };
