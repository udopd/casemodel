import { KIT_DEFAULT_PAGE, KIT_FOOTER_HEIGHT, KIT_FOOTER_NODE_WIDTH, KIT_FOOTER_NUMBER_WIDTH, KIT_HEADER_CONTEXT_WIDTH, KIT_HEADER_HEIGHT, KIT_HEADER_READER_WIDTH, KIT_HEADER_STATUS_WIDTH, KIT_HEADER_USED_WIDTH, KIT_OUTER_MARGIN } from '@/core/layout/kit-frame';
import { findBestLabelPosition } from '@/core/layout/bounds';
import { hasCompleteRouteBatch, isOrthogonalPath, type GeometryFault } from '@/core/ports/geometry';
import type { MeasuredText, TextSpec } from '@/core/ports/measurement';
import type { DrawingScene, Primitive, ResolvedStyle, SceneReply, SceneRequest, SymbolShape } from '@/core/ports/scene';
import {
  deriveDisplayCodes,
  err,
  ok,
  type Diagram,
  type DiagramId,
  type Endpoint,
  type JunctionOp,
  type LifecycleStatus,
  type Node,
  type NodeId,
  type Point,
  type ProcessModel,
  type ProjectDocument,
  type Rect,
  type Result,
  type Side,
} from '@/core/schema';

const PAPER_BG: ResolvedStyle = {
  fill: '#FAF8F1',
  stroke: '#0F172A',
  lineWidth: 1.5,
  dash: [],
  textSize: 12,
};

const NODE_SHADOW: ResolvedStyle = {
  fill: '#CBD5E1',
  stroke: null,
  lineWidth: 0,
  dash: [],
  textSize: 12,
};

const NODE_STROKE: ResolvedStyle = {
  fill: '#FFFFFF',
  stroke: '#0F172A',
  lineWidth: 1.6,
  dash: [],
  textSize: 12,
};

const JUNCTION_STROKE: ResolvedStyle = {
  fill: '#FFFFFF',
  stroke: '#0F172A',
  lineWidth: 1.8,
  dash: [],
  textSize: 14,
};

const HEAVY_EDGE: ResolvedStyle = {
  fill: null,
  stroke: '#0F172A',
  lineWidth: 3.2,
  dash: [],
  textSize: 12,
};

const DIVIDER_LINE: ResolvedStyle = {
  fill: null,
  stroke: '#334155',
  lineWidth: 1.2,
  dash: [],
  textSize: 11,
};

const EDGE_SOLID: ResolvedStyle = {
  fill: null,
  stroke: '#1E293B',
  lineWidth: 1.5,
  dash: [],
  textSize: 11,
};

const EDGE_DASHED: ResolvedStyle = {
  fill: null,
  stroke: '#334155',
  lineWidth: 1.5,
  dash: [6, 4],
  textSize: 11,
};

const TUNNEL_ARC: ResolvedStyle = {
  fill: null,
  stroke: '#0F172A',
  lineWidth: 1.5,
  dash: [],
  textSize: 11,
};

const ORPHAN_BADGE: ResolvedStyle = {
  fill: '#FEF3C7',
  stroke: '#D97706',
  lineWidth: 1.2,
  dash: [],
  textSize: 11,
};

const TEXT_BODY: ResolvedStyle = {
  fill: '#0F172A',
  stroke: null,
  lineWidth: 0,
  dash: [],
  textSize: 12,
};

const TEXT_SUBTLE: ResolvedStyle = {
  fill: '#475569',
  stroke: null,
  lineWidth: 0,
  dash: [],
  textSize: 10,
};

const TEXT_CODE: ResolvedStyle = {
  fill: '#1E293B',
  stroke: null,
  lineWidth: 0,
  dash: [],
  textSize: 11,
};

const FRAME_BORDER: ResolvedStyle = {
  fill: null,
  stroke: '#1E293B',
  lineWidth: 1.2,
  dash: [],
  textSize: 11,
};

const FRAME_FILL_BLACK: ResolvedStyle = {
  fill: '#0F172A',
  stroke: '#0F172A',
  lineWidth: 1,
  dash: [],
  textSize: 10,
};

function pointsToRoundedSvgPath(points: readonly Point[], cornerRadius = 6): string {
  if (points.length === 0) return '';
  if (points.length === 2 || cornerRadius <= 0) {
    return points
      .map((pt, index) => `${index === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
      .join(' ');
  }

  const parts: string[] = [`M ${points[0]!.x} ${points[0]!.y}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    const next = points[i + 1]!;
    const len1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const len2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(cornerRadius, len1 * 0.4, len2 * 0.4);
    if (r < 2) {
      parts.push(`L ${curr.x} ${curr.y}`);
      continue;
    }
    const ax = curr.x - ((curr.x - prev.x) / len1) * r;
    const ay = curr.y - ((curr.y - prev.y) / len1) * r;
    const bx = curr.x + ((next.x - curr.x) / len2) * r;
    const by = curr.y + ((next.y - curr.y) / len2) * r;
    parts.push(`L ${ax} ${ay} Q ${curr.x} ${curr.y} ${bx} ${by}`);
  }
  const last = points[points.length - 1]!;
  parts.push(`L ${last.x} ${last.y}`);
  return parts.join(' ');
}

function buildTunnelParenthesesPaths(pt: Point, side: Side | null): [string, string] {
  // Draws curved tunnel parenthesis ( ) straddling the arrow near the box/page margin
  const r = 7;
  if (side === 'left' || side === 'right' || side === null) {
    const cx = Math.round(pt.x + (side === 'left' ? -6 : side === 'right' ? 6 : 0));
    const cy = Math.round(pt.y);
    return [
      `M ${cx - 3} ${cy - r} Q ${cx - 8} ${cy} ${cx - 3} ${cy + r}`,
      `M ${cx + 3} ${cy - r} Q ${cx + 8} ${cy} ${cx + 3} ${cy + r}`,
    ];
  }
  const cx = Math.round(pt.x);
  const cy = Math.round(pt.y + (side === 'top' ? -6 : 6));
  return [
    `M ${cx - r} ${cy - 3} Q ${cx} ${cy - 8} ${cx + r} ${cy - 3}`,
    `M ${cx - r} ${cy + 3} Q ${cx} ${cy + 8} ${cx + r} ${cy + 3}`,
  ];
}

export function nodeTitle(node: Node, diagram: Diagram, conceptNames: Map<string, string>): string {
  switch (node.kind) {
    case 'activity':
    case 'process':
    case 'uow':
    case 'referent':
      return node.name;
    case 'external':
    case 'store':
      return conceptNames.get(node.concept) ?? diagram.title;
    case 'junction':
      return junctionSymbolText(node.op);
  }
}

export function junctionSymbolText(op: JunctionOp): string {
  switch (op) {
    case 'andAsync':
    case 'andSync':
      return '&';
    case 'orAsync':
    case 'orSync':
      return 'O';
    case 'xor':
      return 'X';
  }
}

export function isSynchronousJunction(op: JunctionOp): boolean {
  return op === 'andSync' || op === 'orSync';
}

function emitKitFramePrimitives(
  items: Primitive[],
  pageBounds: Rect,
  model: ProcessModel,
  diagram: Diagram,
  diagramCode: string,
  frozenDoc: ProjectDocument,
  codes: ReturnType<typeof deriveDisplayCodes>,
): void {
  const page = frozenDoc.presentation.pages[diagram.id];
  const frame = page?.frame;
  const isEn = frame?.template === 'kit-en';
  const m = KIT_OUTER_MARGIN;
  const outerW = pageBounds.width - m * 2;
  const outerH = pageBounds.height - m * 2;
  const headerH = KIT_HEADER_HEIGHT;
  const footerH = KIT_FOOTER_HEIGHT;

  // Paper card & outer KIT frame
  items.push({
    layer: 'frame',
    kind: 'rect',
    bounds: { x: m, y: m, width: outerW, height: outerH },
    radius: 0,
    style: PAPER_BG,
  });

  // Header dividers (shared canonical KIT frame proportions)
  const xUsed = m + KIT_HEADER_USED_WIDTH;
  const xContext = m + outerW - KIT_HEADER_CONTEXT_WIDTH;
  const xReader = xContext - KIT_HEADER_READER_WIDTH;
  const xStatus = xReader - KIT_HEADER_STATUS_WIDTH;
  const headerBottom = m + headerH;

  items.push({
    layer: 'frame',
    kind: 'path',
    d: [
      `M ${m} ${headerBottom} L ${m + outerW} ${headerBottom}`,
      `M ${xUsed} ${m} L ${xUsed} ${headerBottom}`,
      `M ${xStatus} ${m} L ${xStatus} ${headerBottom}`,
      `M ${xReader} ${m} L ${xReader} ${headerBottom}`,
      `M ${xContext} ${m} L ${xContext} ${headerBottom}`,
    ].join(' '),
    style: FRAME_BORDER,
  });

  // Status 4 horizontal rows
  const rowH = headerH / 4;
  const statuses: LifecycleStatus[] = ['working', 'draft', 'recommended', 'publication'];
  const statusLabels: Record<LifecycleStatus, string> = isEn
    ? {
        working: 'WORKING',
        draft: 'DRAFT',
        recommended: 'RECOMMENDED',
        publication: 'PUBLICATION',
      }
    : {
        working: 'В РАБОТЕ',
        draft: 'ЧЕРНОВИК',
        recommended: 'РЕКОМЕНДОВАНА',
        publication: 'ПУБЛИКАЦИЯ',
      };

  const activeStatus = frame?.lifecycleStatus ?? 'working';
  statuses.forEach((st, idx) => {
    const ry = m + idx * rowH;
    if (idx > 0) {
      items.push({
        layer: 'frame',
        kind: 'path',
        d: `M ${xStatus} ${Math.round(ry)} L ${xContext} ${Math.round(ry)}`,
        style: DIVIDER_LINE,
      });
    }
    if (st === activeStatus) {
      items.push({
        layer: 'frame',
        kind: 'rect',
        bounds: { x: xStatus + 1, y: Math.round(ry) + 1, width: 14, height: Math.round(rowH) - 2 },
        radius: 0,
        style: FRAME_FILL_BLACK,
      });
    }
    items.push({
      layer: 'frame',
      kind: 'text',
      baseline: { x: xStatus + 18, y: Math.round(ry + rowH - 5) },
      text: statusLabels[st],
      font: 'inter-regular',
      bounds: { x: xStatus + 18, y: Math.round(ry + 2), width: 92, height: rowH - 2 },
      style: TEXT_SUBTLE,
    });
  });

  // Left USED AT cell
  items.push({
    layer: 'frame',
    kind: 'text',
    baseline: { x: m + 5, y: m + 14 },
    text: isEn ? 'USED AT:' : 'ИСПОЛЬЗ.:',
    font: 'inter-semibold',
    bounds: { x: m + 4, y: m + 2, width: 66, height: 14 },
    style: TEXT_SUBTLE,
  });
  if (frame?.usedAt) {
    items.push({
      layer: 'frame',
      kind: 'text',
      baseline: { x: m + 6, y: m + 34 },
      text: frame.usedAt,
      font: 'plex-mono-regular',
      bounds: { x: m + 4, y: m + 20, width: 66, height: 16 },
      style: TEXT_CODE,
    });
  }

  // AUTHOR / PROJECT / NOTES / DATE / REV
  const authorLabel = isEn ? 'AUTHOR' : 'АВТОР';
  const projectLabel = isEn ? 'PROJECT' : 'ПРОЕКТ';
  const notesPrefix = isEn ? 'NOTES:' : 'ПРИМ.:';
  const dateLabel = isEn ? 'DATE' : 'ДАТА';
  const revLabel = isEn ? 'REV' : 'РЕВ.';

  items.push(
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xUsed + 6, y: m + 16 },
      text: `${authorLabel}: ${frame?.author || model.author}`,
      font: 'inter-regular',
      bounds: { x: xUsed + 6, y: m + 4, width: 260, height: 15 },
      style: TEXT_SUBTLE,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xUsed + 6, y: m + 36 },
      text: `${projectLabel}: ${(model.title || frame?.title || '')}`,
      font: 'inter-regular',
      bounds: { x: xUsed + 6, y: m + 22, width: 320, height: 15 },
      style: TEXT_BODY,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xUsed + 6, y: headerBottom - 10 },
      text: notesPrefix,
      font: 'inter-regular',
      bounds: { x: xUsed + 6, y: headerBottom - 22, width: 48, height: 15 },
      style: TEXT_SUBTLE,
    },
  );

  for (let noteNum = 1; noteNum <= 10; noteNum += 1) {
    const noteX = xUsed + 56 + (noteNum - 1) * 16;
    const noteY = headerBottom - 21;
    const isActive = frame?.notes.includes(String(noteNum)) ?? false;
    if (isActive) {
      items.push({
        layer: 'frame',
        kind: 'rect',
        bounds: { x: noteX - 3, y: noteY - 1, width: 14, height: 13 },
        radius: 6,
        style: FRAME_FILL_BLACK,
      });
    }
    items.push({
      layer: 'frame',
      kind: 'text',
      baseline: { x: noteX, y: headerBottom - 10 },
      text: String(noteNum),
      font: 'plex-mono-regular',
      bounds: { x: noteX - 2, y: noteY, width: 13, height: 13 },
      style: isActive ? { ...TEXT_SUBTLE, fill: '#FFFFFF' } : TEXT_SUBTLE,
    });
  }

  items.push(
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xStatus - 118, y: m + 16 },
      text: `${dateLabel}: ${frame?.date || ''}`,
      font: 'plex-mono-regular',
      bounds: { x: xStatus - 120, y: m + 4, width: 114, height: 15 },
      style: TEXT_SUBTLE,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xStatus - 118, y: m + 36 },
      text: `${revLabel}: ${frame?.revision || String(frozenDoc.revision)}`,
      font: 'plex-mono-regular',
      bounds: { x: xStatus - 120, y: m + 22, width: 114, height: 15 },
      style: TEXT_SUBTLE,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xReader + 5, y: m + 14 },
      text: isEn ? 'READER' : 'ЧИТАТЕЛЬ',
      font: 'inter-regular',
      bounds: { x: xReader + 4, y: m + 2, width: 58, height: 14 },
      style: TEXT_SUBTLE,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xReader + 68, y: m + 14 },
      text: dateLabel,
      font: 'inter-regular',
      bounds: { x: xReader + 66, y: m + 2, width: 32, height: 14 },
      style: TEXT_SUBTLE,
    },
  );

  // CONTEXT miniature box top-right
  items.push({
    layer: 'frame',
    kind: 'text',
    baseline: { x: xContext + 5, y: m + 13 },
    text: isEn ? 'CONTEXT:' : 'КОНТЕКСТ:',
    font: 'inter-semibold',
    bounds: { x: xContext + 4, y: m + 2, width: 92, height: 14 },
    style: TEXT_SUBTLE,
  });

  const parentDec = model.decompositions.find((d) => d.child === diagram.id);
  const parentDiagram = parentDec
    ? model.diagrams.find((d) => d.nodes.some((n) => n.id === parentDec.parentNode))
    : undefined;

  if (!parentDec || !parentDiagram) {
    items.push({
      layer: 'frame',
      kind: 'text',
      baseline: { x: xContext + 34, y: m + 49 },
      text: isEn ? 'TOP' : 'ВЕРХ',
      font: 'inter-semibold',
      bounds: { x: xContext + 20, y: m + 34, width: 64, height: 20 },
      style: TEXT_BODY,
    });
  } else {
    const parentCode = codes.diagramCodes.get(parentDiagram.id) ?? 'A0';
    items.push({
      layer: 'frame',
      kind: 'text',
      baseline: { x: xContext + 5, y: headerBottom - 5 },
      text: parentCode,
      font: 'plex-mono-regular',
      bounds: { x: xContext + 4, y: headerBottom - 16, width: 40, height: 12 },
      style: TEXT_SUBTLE,
    });
    const miniCount = Math.min(6, parentDiagram.nodes.length);
    const boxW = miniCount === 1 ? 26 : 12;
    const boxH = miniCount === 1 ? 16 : 8;
    parentDiagram.nodes.slice(0, miniCount).forEach((pn, i) => {
      const mx =
        miniCount === 1
          ? xContext + 36
          : xContext + 10 + Math.round((i * 68) / Math.max(1, miniCount - 1));
      const my =
        miniCount === 1
          ? m + 30
          : m + 20 + Math.round((i * 28) / Math.max(1, miniCount - 1));
      const isSelectedParent = pn.id === parentDec.parentNode;
      items.push({
        layer: 'frame',
        kind: 'rect',
        bounds: { x: mx, y: my, width: boxW, height: boxH },
        radius: 0,
        style: isSelectedParent
          ? FRAME_FILL_BLACK
          : { fill: '#FFFFFF', stroke: '#0F172A', lineWidth: 1, dash: [], textSize: 10 },
      });
    });
  }

  // Footer box
  const footerTop = m + outerH - footerH;
  const xFooterTitle = m + KIT_FOOTER_NODE_WIDTH;
  const xFooterNum = m + outerW - KIT_FOOTER_NUMBER_WIDTH;
  items.push({
    layer: 'frame',
    kind: 'path',
    d: [
      `M ${m} ${footerTop} L ${m + outerW} ${footerTop}`,
      `M ${xFooterTitle} ${footerTop} L ${xFooterTitle} ${m + outerH}`,
      `M ${xFooterNum} ${footerTop} L ${xFooterNum} ${m + outerH}`,
    ].join(' '),
    style: FRAME_BORDER,
  });

  const titleStr = frame?.title || diagram.title;
  items.push(
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: m + 6, y: footerTop + 13 },
      text: isEn ? 'NODE:' : 'УЗЕЛ:',
      font: 'inter-semibold',
      bounds: { x: m + 4, y: footerTop + 2, width: 60, height: 14 },
      style: TEXT_SUBTLE,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: m + 54, y: footerTop + 29 },
      text: diagramCode,
      font: 'plex-mono-regular',
      bounds: { x: m + 48, y: footerTop + 14, width: 104, height: 18 },
      style: { ...TEXT_BODY, textSize: 13 },
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xFooterTitle + 6, y: footerTop + 13 },
      text: isEn ? 'TITLE:' : 'ЗАГОЛОВОК:',
      font: 'inter-semibold',
      bounds: { x: xFooterTitle + 4, y: footerTop + 2, width: 88, height: 14 },
      style: TEXT_SUBTLE,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xFooterTitle + 96, y: footerTop + 28 },
      text: titleStr,
      font: 'inter-semibold',
      bounds: { x: xFooterTitle + 92, y: footerTop + 12, width: xFooterNum - xFooterTitle - 96, height: 20 },
      style: TEXT_BODY,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xFooterNum + 6, y: footerTop + 13 },
      text: isEn ? 'NUMBER:' : 'НОМЕР:',
      font: 'inter-semibold',
      bounds: { x: xFooterNum + 4, y: footerTop + 2, width: 80, height: 14 },
      style: TEXT_SUBTLE,
    },
    {
      layer: 'frame',
      kind: 'text',
      baseline: { x: xFooterNum + 68, y: footerTop + 28 },
      text: frame?.number || diagramCode,
      font: 'plex-mono-regular',
      bounds: { x: xFooterNum + 64, y: footerTop + 12, width: 118, height: 18 },
      style: TEXT_CODE,
    },
  );

  // Purpose / Viewpoint notes on A-0 context page
  if (diagram.id === model.root && (model.purpose.trim() || model.viewpoint.trim())) {
    if (model.purpose.trim()) {
      items.push({
        layer: 'frame',
        kind: 'text',
        baseline: { x: m + 16, y: footerTop - 26 },
        text: `${isEn ? 'PURPOSE: ' : 'Цель: '}${model.purpose}`,
        font: 'inter-regular',
        bounds: { x: m + 16, y: footerTop - 38, width: 640, height: 14 },
        style: TEXT_SUBTLE,
      });
    }
    if (model.viewpoint.trim()) {
      items.push({
        layer: 'frame',
        kind: 'text',
        baseline: { x: m + 16, y: footerTop - 10 },
        text: `${isEn ? 'VIEWPOINT: ' : 'Точка зрения: '}${model.viewpoint}`,
        font: 'inter-regular',
        bounds: { x: m + 16, y: footerTop - 22, width: 520, height: 14 },
        style: TEXT_SUBTLE,
      });
    }
  }
}

function emitNodePrimitives(
  items: SceneDraftItem[],
  node: Node,
  bounds: Rect,
  label: string,
  code: string,
  isDecomposed: boolean,
  isDuplicateActor: boolean,
  nodeCodeMap: ReadonlyMap<NodeId, string>,
  diagramCodeMap: ReadonlyMap<DiagramId, string>,
  outline: SymbolShape,
): void {
  const { x, y, width, height } = bounds;

  if (node.kind === 'junction') {
    // The outline must meet the route anchors on the committed node rectangle.
    const jW = width;
    const jH = height;
    const jx = x;
    const jy = y;
    const sync = isSynchronousJunction(node.op);

    emitOutline(items, node, outline, { x: jx, y: jy, width: jW, height: jH }, JUNCTION_STROKE);

    const barPaths = sync
      ? `M ${jx + 5} ${jy + 4} L ${jx + 5} ${jy + jH - 4} M ${jx + 9} ${jy + 4} L ${jx + 9} ${jy + jH - 4}`
      : `M ${jx + 6} ${jy + 4} L ${jx + 6} ${jy + jH - 4}`;

    items.push({
      subject: node.id,
      layer: 'diagram',
      kind: 'path',
      d: barPaths,
      style: { ...JUNCTION_STROKE, fill: null },
    });

    items.push({
      subject: node.id,
      layer: 'diagram',
      kind: 'text',
      baseline: { x: jx + (sync ? 14 : 13), y: jy + Math.round(jH / 2) + 5 },
      text: junctionSymbolText(node.op),
      font: 'inter-semibold',
      bounds: { x: jx + 12, y: jy + 10, width: 18, height: 22 },
      style: { ...TEXT_BODY, textSize: 15 },
    });

    // J1 / J2 positioned outside bottom-right per BPwin convention
    if (code) {
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'text',
        baseline: { x: jx + jW + 4, y: jy + jH + 10 },
        text: code,
        font: 'plex-mono-regular',
        bounds: { x: jx + jW + 2, y: jy + jH - 2, width: 28, height: 14 },
        style: TEXT_CODE,
      });
    }
    return;
  }

  // Drop shadow on boxes matching BPwin paper style
  items.push({
    subject: node.id,
    layer: 'diagram',
    kind: 'rect',
    bounds: { x: x + 4, y: y + 4, width, height },
    radius: node.kind === 'process' ? 12 : 1,
    style: NODE_SHADOW,
  });

  emitOutline(items, node, outline, bounds, NODE_STROKE);
  if (node.kind === 'activity') {
    if (!isDecomposed) {
      // Top-left leaf corner diagonal mark
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'path',
        d: `M ${x} ${y + 12} L ${x + 12} ${y}`,
        style: DIVIDER_LINE,
      });
    }
  } else if (node.kind === 'process') {
    items.push({
      subject: node.id,
      layer: 'diagram',
      kind: 'path',
      d: `M ${x} ${y + 22} L ${x + width} ${y + 22}`,
      style: DIVIDER_LINE,
    });
    if (code) {
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'text',
        baseline: { x: x + width - 26, y: y + 15 },
        text: code,
        font: 'plex-mono-regular',
        bounds: { x: x + width - 34, y: y + 3, width: 28, height: 16 },
        style: TEXT_CODE,
      });
    }
  } else if (node.kind === 'external') {
    // Heavy top + left Gane & Sarson shadow border
    items.push({
      subject: node.id,
      layer: 'diagram',
      kind: 'path',
      d: `M ${x} ${y + height} L ${x} ${y} L ${x + width} ${y}`,
      style: HEAVY_EDGE,
    });
    if (isDuplicateActor) {
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'path',
        d: `M ${x + width - 14} ${y + height} L ${x + width} ${y + height - 14}`,
        style: DIVIDER_LINE,
      });
    }
    if (code) {
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'text',
        baseline: { x: x + 8, y: y + 16 },
        text: code,
        font: 'plex-mono-regular',
        bounds: { x: x + 6, y: y + 4, width: 28, height: 16 },
        style: TEXT_CODE,
      });
    }
  } else if (node.kind === 'store') {
    items.push({
      subject: node.id, layer: 'diagram', kind: 'path',
      d: `M ${x + 32} ${y} L ${x + 32} ${y + height}`, style: DIVIDER_LINE,
    });
    if (isDuplicateActor) {
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'path',
        d: `M ${x + 5} ${y} L ${x + 5} ${y + height}`,
        style: DIVIDER_LINE,
      });
    }
    if (code) {
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'text',
        baseline: { x: x + 7, y: y + Math.round(height / 2) + 4 },
        text: code,
        font: 'plex-mono-regular',
        bounds: { x: x + 4, y: y + Math.round(height / 2) - 8, width: 24, height: 16 },
        style: TEXT_CODE,
      });
    }
  } else if (node.kind === 'uow') {
    const footerY = y + height - 22;
    const splitX = x + 40;
    items.push({
      subject: node.id,
      layer: 'diagram',
      kind: 'path',
      d: `M ${x} ${footerY} L ${x + width} ${footerY} M ${splitX} ${footerY} L ${splitX} ${y + height}`,
      style: DIVIDER_LINE,
    });
    if (code) {
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'text',
        baseline: { x: x + 8, y: y + height - 6 },
        text: code,
        font: 'plex-mono-regular',
        bounds: { x: x + 4, y: footerY + 2, width: 32, height: 16 },
        style: TEXT_CODE,
      });
    }
    if (node.context) {
      items.push({
        subject: node.id,
        layer: 'diagram',
        kind: 'text',
        baseline: { x: splitX + 6, y: y + height - 6 },
        text: node.context,
        font: 'plex-mono-regular',
        bounds: { x: splitX + 4, y: footerY + 2, width: Math.max(20, width - 48), height: 16 },
        style: TEXT_SUBTLE,
      });
    }
  } else if (node.kind === 'referent') {
    const barY = y + height - 20;
    items.push({
      subject: node.id,
      layer: 'diagram',
      kind: 'path',
      d: `M ${x + 6} ${y} L ${x + 6} ${y + height} M ${x} ${barY} L ${x + width} ${barY}`,
      style: DIVIDER_LINE,
    });
    let targetLabel = '[?]';
    if ('node' in node.target) {
      targetLabel = `→ ${nodeCodeMap.get(node.target.node) ?? node.target.node}`;
    } else if ('diagram' in node.target) {
      targetLabel = `→ ${diagramCodeMap.get(node.target.diagram) ?? node.target.diagram}`;
    } else {
      targetLabel = `[?] ${node.target.unresolved}`;
    }
    items.push({
      subject: node.id,
      layer: 'diagram',
      kind: 'text',
      baseline: { x: x + 12, y: y + height - 5 },
      text: targetLabel,
      font: 'plex-mono-regular',
      bounds: { x: x + 10, y: barY + 2, width: width - 16, height: 14 },
      style: 'unresolved' in node.target ? { ...TEXT_SUBTLE, fill: '#B45309' } : TEXT_SUBTLE,
    });
  }

  // Wrapped body text inside shape
  const leftPad = node.kind === 'store' ? 40 : node.kind === 'referent' ? 14 : 10;
  const topOffset = node.kind === 'process' ? 36 : 16;
  const bottomReserve = node.kind === 'uow' || node.kind === 'referent' ? 24 : 20;
  const usableW = Math.max(28, width - leftPad - 10);
  items.push({
    subject: node.id,
    layer: 'diagram',
    kind: 'text',
    baseline: { x: x + leftPad, y: y + topOffset },
    text: label,
    font: 'inter-regular',
    bounds: { x: x + leftPad, y: y + topOffset, width: usableW, height: Math.max(20, height - topOffset - bottomReserve) },
    style: TEXT_BODY,
    wrap: usableW,
    centerVertically: true,
  });

  if (node.kind === 'activity' && code) {
    items.push({
      subject: node.id,
      layer: 'diagram',
      kind: 'text',
      baseline: { x: x + width - 32, y: y + height - 8 },
      text: code,
      font: 'plex-mono-regular',
      bounds: { x: x + width - 38, y: y + height - 20, width: 32, height: 14 },
      style: TEXT_CODE,
    });
  }
}

/**
 * Pure scene builder producing deterministic BPwin-authentic primitives for display & SVG/PNG/PDF export.
 */
type SceneDraftItem = Primitive & { extent?: Rect; wrap?: number; centerVertically?: boolean };
type SceneDraft = { bounds: Rect | null; items: SceneDraftItem[] };
type SceneInputs = Omit<SceneRequest, 'measurements'>;

function symbolStyle(style: ResolvedStyle, paint: SymbolShape['paths'][number]['paint']): ResolvedStyle {
  return { ...style, fill: paint === 'stroke' ? null : style.fill, stroke: paint === 'fill' ? null : style.stroke };
}

function emitOutline(items: SceneDraftItem[], node: Node, shape: SymbolShape, bounds: Rect, style: ResolvedStyle) {
  const sx = bounds.width / shape.viewBox.width;
  const sy = bounds.height / shape.viewBox.height;
  for (const { d, paint } of shape.paths) {
    items.push({
      subject: node.id, layer: 'diagram', kind: 'path', d, extent: bounds,
      transform: [sx, 0, 0, sy, bounds.x - shape.viewBox.x * sx, bounds.y - shape.viewBox.y * sy],
      style: symbolStyle(style, paint),
    });
  }
}

function draftScene({ job, frozenDoc, routes, symbols }: SceneInputs): SceneDraft | GeometryFault {
  const { diagramId } = job;
  const model = frozenDoc.models.find(candidate => candidate.id === job.modelId);
  const diagram = model?.diagrams.find(candidate => candidate.id === diagramId);
  if (!model || !diagram || job.projectId !== frozenDoc.id || job.revision !== frozenDoc.revision) {
    return { code: 'unroutable', subjects: [diagramId] };
  }
  if (!hasCompleteRouteBatch(diagram.relations.map(relation => ({ relationId: relation.id })), routes)) {
    return { code: 'unroutable', subjects: [diagramId] };
  }
  for (const relation of diagram.relations) {
    const route = routes[relation.id]!;
    if (!route.ok) return route.error;
    if (!isOrthogonalPath(route.value)) return { code: 'unroutable', subjects: [relation.id] };
  }
  const missing = diagram.nodes.filter(node => !frozenDoc.presentation.nodes[node.id]?.bounds);
  if (missing.length) return { code: 'unmeasured', subjects: missing.map(node => node.id) };

  const page = frozenDoc.presentation.pages[diagramId];
  const pageBounds: Rect = page?.bounds ?? KIT_DEFAULT_PAGE;
  const codes = deriveDisplayCodes(model);
  const diagramCode = codes.diagramCodes.get(diagram.id) ?? (page?.frame.node || 'A-0');
  const conceptNames = new Map(model.dictionary.map((c) => [c.id, c.name]));
  const decomposedNodeIds = new Set(model.decompositions.map((d) => d.parentNode));

  const parentDec = model.decompositions.find((d) => d.child === diagram.id);
  const unresolvedBoundaryIds = new Set<string>();
  if (parentDec) {
    for (const binding of parentDec.bindings) {
      if (binding.state === 'pending' || binding.state === 'orphan') {
        for (const t of binding.targets) {
          if ('boundary' in t) unresolvedBoundaryIds.add(t.boundary);
        }
      }
    }
  }

  const items: SceneDraftItem[] = [];

  if (page?.showFrame !== false) {
    emitKitFramePrimitives(items, pageBounds, model, diagram, diagramCode, frozenDoc, codes);
  }

  // Diagram nodes
  const nodeObstacles: Rect[] = [];
  for (const node of diagram.nodes) {
    const nodePres = frozenDoc.presentation.nodes[node.id];
    const bounds = nodePres!.bounds;
    nodeObstacles.push(bounds);
    const label = nodeTitle(node, diagram, conceptNames);
    const code = codes.nodeCodes.get(node.id) ?? '';
    emitNodePrimitives(
      items,
      node,
      bounds,
      label,
      code,
      decomposedNodeIds.has(node.id),
      codes.duplicateActorNodes.has(node.id),
      codes.nodeCodes,
      codes.diagramCodes,
      symbols.nodes[node.kind],
    );
  }

  // Boundary anchor badges & tunnel/unresolved notation
  for (const boundary of diagram.boundaries) {
    const pt = frozenDoc.presentation.anchors[boundary.id];
    if (!pt) continue;
    const icom = codes.icomLabels.get(boundary.id) ?? '';
    const isUnresolved = unresolvedBoundaryIds.has(boundary.id);

    if (boundary.tunnelAbove) {
      const [p1, p2] = buildTunnelParenthesesPaths(pt, boundary.side);
      items.push(
        { subject: boundary.id, layer: 'diagram', kind: 'path', d: p1, style: TUNNEL_ARC },
        { subject: boundary.id, layer: 'diagram', kind: 'path', d: p2, style: TUNNEL_ARC },
      );
    }

    const badgeText = isUnresolved ? `[${icom || '?'}]` : icom;
    if (badgeText) {
      const bx =
        boundary.side === 'left'
          ? Math.max(16, pt.x - 24)
          : boundary.side === 'right'
            ? Math.min(pageBounds.width - 40, pt.x + 6)
            : pt.x - 10;
      const by =
        boundary.side === 'top'
          ? pt.y - 12
          : boundary.side === 'bottom'
            ? pt.y + 14
            : pt.y + 4;

      if (isUnresolved) {
        items.push({
          subject: boundary.id,
          layer: 'diagram',
          kind: 'rect',
          bounds: { x: bx - 3, y: by - 11, width: 28, height: 14 },
          radius: 2,
          style: ORPHAN_BADGE,
        });
      }

      items.push({
        subject: boundary.id,
        layer: 'diagram',
        kind: 'text',
        baseline: { x: bx, y: by },
        text: badgeText,
        font: 'plex-mono-regular',
        bounds: { x: bx, y: by - 11, width: 32, height: 14 },
        style: TEXT_CODE,
      });
    }
  }

  // Split / Join vertex dots
  for (const net of diagram.networks) {
    for (const v of net.vertices) {
      const pt = frozenDoc.presentation.anchors[v.id];
      if (!pt) continue;
      items.push({
        subject: v.id,
        layer: 'diagram',
        kind: 'path',
        d: `M ${Math.round(pt.x - 3)} ${pt.y} a 3 3 0 1 0 6 0 a 3 3 0 1 0 -6 0`,
        style: { fill: '#0F172A', stroke: '#0F172A', lineWidth: 1, dash: [], textSize: 10 },
      });
    }
  }

  // Diagram routed relations
  const placedLabelBoxes: Rect[] = [];
  for (const rel of diagram.relations) {
    const route = routes[rel.id];
    if (!route || !route.ok || route.value.length < 2) continue;

    const pts = route.value;
    const style = rel.kind === 'relational' ? EDGE_DASHED : EDGE_SOLID;
    items.push({
      subject: rel.id,
      layer: 'diagram',
      kind: 'path',
      d: pointsToRoundedSvgPath(pts, 6),
      style,
    });

    const tip = pts.at(-1)!;
    const prev = pts.findLast(point => point.x !== tip.x || point.y !== tip.y);
    const marker = symbols.markers[rel.kind];
    if (prev && marker) {
      const dx = Math.sign(tip.x - prev.x);
      const dy = Math.sign(tip.y - prev.y);
      const { x, y, width, height } = marker.viewBox;
      const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([px, py]) =>
        ({ x: tip.x + dx * px! - dy * py!, y: tip.y + dy * px! + dx * py! }));
      const minX = Math.min(...corners.map(point => point.x));
      const minY = Math.min(...corners.map(point => point.y));
      const extent = { x: minX, y: minY, width: Math.max(...corners.map(point => point.x)) - minX,
        height: Math.max(...corners.map(point => point.y)) - minY };
      for (const { d, paint } of marker.paths) {
        items.push({
          subject: rel.id, layer: 'diagram', kind: 'path', d, extent,
          transform: [dx, dy, -dy, dx, tip.x, tip.y],
          style: symbolStyle({ ...style, fill: style.stroke }, paint),
        });
      }
    }

    // Tunnel parentheses on node ends
    for (const [end, pt] of [
      [rel.from, pts[0]!],
      [rel.to, tip],
    ] as const) {
      if (!end.tunnelBelow) continue;
      const side = endpointSide(end.at);
      const [t1, t2] = buildTunnelParenthesesPaths(pt, side);
      items.push(
        { subject: end.id, layer: 'diagram', kind: 'path', d: t1, style: TUNNEL_ARC },
        { subject: end.id, layer: 'diagram', kind: 'path', d: t2, style: TUNNEL_ARC },
      );
    }

    const label =
      rel.kind === 'segment' || rel.kind === 'dataFlow'
        ? (conceptNames.get(rel.concept) ?? '')
        : rel.label;
    if (label) {
      const manualLabelAt = frozenDoc.presentation.relations[rel.id]?.labelAt ?? null;
      const anchor = manualLabelAt ?? findBestLabelPosition(pts, nodeObstacles, placedLabelBoxes).anchor;
      placedLabelBoxes.push({
        x: anchor.x - 48,
        y: anchor.y - 12,
        width: 96,
        height: 18,
      });
      items.push({
        subject: rel.id,
        layer: 'diagram',
        kind: 'text',
        baseline: { x: Math.max(20, anchor.x - 42), y: anchor.y },
        text: label,
        font: 'inter-regular',
        bounds: { x: Math.max(20, anchor.x - 42), y: anchor.y - 12, width: 170, height: 15 },
        style: TEXT_CODE,
      });
    }
  }

  return { bounds: page?.showFrame !== false ? pageBounds : null, items };
}

function specFor(item: Extract<SceneDraftItem, { kind: 'text' }>): TextSpec {
  return { text: item.text, font: item.font, textSize: item.style.textSize,
    lineHeight: item.centerVertically ? 14 : item.style.textSize * 1.25,
    maxWidth: item.wrap ?? null };
}

export function textSpecKey(spec: TextSpec): string {
  return JSON.stringify([spec.text, spec.font, spec.textSize, spec.lineHeight, spec.maxWidth]);
}

export function sceneTextSpecs(request: SceneInputs): Result<TextSpec[], GeometryFault> {
  const draft = draftScene(request);
  if ('code' in draft) return err(draft);
  const specs = new Map<string, TextSpec>();
  for (const item of draft.items) {
    if (item.kind !== 'text') continue;
    const spec = specFor(item);
    specs.set(textSpecKey(spec), spec);
  }
  return ok([...specs.values()]);
}

function paintBounds(item: SceneDraftItem): Rect | null {
  if (item.kind !== 'path') return item.bounds;
  if (item.extent) return item.extent;
  if (item.d.includes(' a ')) {
    const [x = 0, y = 0, r = 0] = item.d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    return { x, y: y - r, width: 2 * r, height: 2 * r };
  }
  // Untransformed builder paths consist of absolute M/L/Q points, including control points.
  const values = (item.d.match(/-?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi) ?? []).map(Number);
  const xs = values.filter((_, index) => index % 2 === 0);
  const ys = values.filter((_, index) => index % 2 === 1);
  if (!xs.length || !ys.length) return null;
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function unionBounds(a: Rect | null, b: Rect, margin: number): Rect {
  const x = Math.min(a?.x ?? Infinity, b.x - margin);
  const y = Math.min(a?.y ?? Infinity, b.y - margin);
  const right = Math.max(a ? a.x + a.width : -Infinity, b.x + b.width + margin);
  const bottom = Math.max(a ? a.y + a.height : -Infinity, b.y + b.height + margin);
  return { x, y, width: right - x, height: bottom - y };
}

export function buildDrawingScene(request: SceneRequest): SceneReply {
  const { job } = request;
  const draft = draftScene(request);
  if ('code' in draft) return { job, result: err(draft) };
  const measurementBySpec = new Map<string, MeasuredText['metrics']>(
    request.measurements.map(({ spec, metrics }) => [textSpecKey(spec), metrics]),
  );
  const items: Primitive[] = [];
  let bounds = draft.bounds;
  for (const item of draft.items) {
    if (item.kind !== 'text') {
      const { extent, ...primitive } = item;
      void extent;
      items.push(primitive);
      const rect = paintBounds(item);
      if (rect) bounds = unionBounds(bounds, rect, item.style.stroke ? item.style.lineWidth / 2 : 0);
      continue;
    }
    const { wrap, centerVertically, ...primitive } = item;
    void wrap;
    const metrics = measurementBySpec.get(textSpecKey(specFor(item)));
    if (!metrics?.lines.length) {
      return { job, result: err({ code: 'unmeasured', subjects: [item.subject ?? job.diagramId] }) };
    }
    const x = item.baseline.x;
    const y = centerVertically
      ? item.bounds.y + Math.max(0, (item.bounds.height - metrics.height) / 2)
      : item.baseline.y - metrics.lines[0]!.baseline.y;
    for (const line of metrics.lines) {
      if (!line.inkBounds) continue;
      const ink = { ...line.inkBounds, x: x + line.inkBounds.x, y: y + line.inkBounds.y };
      items.push({ ...primitive, text: line.text, baseline: { x: x + line.baseline.x, y: y + line.baseline.y }, bounds: ink });
      bounds = unionBounds(bounds, ink, 0);
    }
  }
  return { job, result: ok({
    diagramId: job.diagramId, revision: job.revision,
    bounds: bounds ?? { x: 0, y: 0, width: 1, height: 1 }, items,
  }) };
}

function endpointSide(at: Endpoint): Side | null {
  if ('node' in at) return at.side;
  return null;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function resolveCssFont(fontKey: 'inter-regular' | 'inter-semibold' | 'plex-mono-regular'): {
  family: string;
  weight: number;
} {
  switch (fontKey) {
    case 'inter-regular':
      return { family: 'Inter', weight: 400 };
    case 'inter-semibold':
      return { family: 'Inter', weight: 600 };
    case 'plex-mono-regular':
      return { family: 'IBM Plex Mono', weight: 400 };
  }
}

/**
 * Serializes a pure DrawingScene to standalone portable SVG without foreignObject or external URLs.
 */
export function sceneToPortableSvg(scene: DrawingScene, fontCss = ''): string {
  const { x, y, width, height } = scene.bounds;
  const elements: string[] = [
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#FFFFFF" />`,
  ];

  for (const item of scene.items) {
    const fill = item.style.fill ?? 'none';
    const stroke = item.style.stroke ?? 'none';
    const strokeWidth = item.style.lineWidth;
    const dashAttr = item.style.dash.length > 0 ? ` stroke-dasharray="${item.style.dash.join(' ')}"` : '';

    if (item.kind === 'rect') {
      const rx = item.radius > 0 ? ` rx="${item.radius}" ry="${item.radius}"` : '';
      elements.push(
        `<rect x="${item.bounds.x}" y="${item.bounds.y}" width="${item.bounds.width}" height="${item.bounds.height}"${rx} fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${dashAttr} />`,
      );
    } else if (item.kind === 'path') {
      elements.push(
        `<path d="${escapeXml(item.d)}"${item.transform ? ` transform="matrix(${item.transform.join(' ')})" vector-effect="non-scaling-stroke"` : ''} fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dashAttr} />`,
      );
    } else {
      const { family, weight } = resolveCssFont(item.font);
      elements.push(
        `<text x="${item.baseline.x}" y="${item.baseline.y}" xml:space="preserve" fill="${fill}" font-family="${escapeXml(family)}" font-weight="${weight}" font-size="${item.style.textSize}">${escapeXml(item.text)}</text>`,
      );
    }
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}">`,
    ...(fontCss ? [`<style>${escapeXml(fontCss)}</style>`] : []),
    ...elements,
    `</svg>`,
  ].join('\n');
}
