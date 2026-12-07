import type { NodeId } from '../schema/common/ids';
import type { Rect } from '../schema/common/primitives';
import type { Diagram, Node } from '../schema/process/diagram';
import type { ProcessModel } from '../schema/process/document';
import { KIT_DIAGRAM_RECT } from './kit-frame';

export function defaultNodeSize(kind: Node['kind'], isContextRoot = false): {
  width: number;
  height: number;
} {
  if (isContextRoot && kind === 'activity') {
    return { width: 220, height: 132 };
  }
  switch (kind) {
    case 'activity':
      return { width: 168, height: 96 };
    case 'process':
      return { width: 158, height: 96 };
    case 'external':
      return { width: 146, height: 82 };
    case 'store':
      return { width: 170, height: 64 };
    case 'uow':
      return { width: 170, height: 94 };
    case 'junction':
      return { width: 42, height: 54 };
    case 'referent':
      return { width: 152, height: 76 };
    case 'objectState':
      return { width: 164, height: 76 };
    case 'note':
      return { width: 180, height: 70 };
    case 'orgUnit':
      return { width: 164, height: 68 };
  }
}

export function computeIdef0StaircaseBounds(
  diagram: Diagram,
  isRoot: boolean,
  currentBounds: Record<NodeId, Rect>,
  pins: Record<NodeId, boolean>,
): Record<NodeId, Rect> {
  const result: Record<NodeId, Rect> = {};
  const activities = diagram.nodes.filter((n) => n.kind === 'activity');
  const otherNodes = diagram.nodes.filter((n) => n.kind !== 'activity');

  if (isRoot && activities.length === 1 && activities[0]) {
    const act = activities[0];
    if (pins[act.id] && currentBounds[act.id]) {
      result[act.id] = currentBounds[act.id]!;
    } else {
      const sz = defaultNodeSize('activity', true);
      result[act.id] = {
        x: Math.round(KIT_DIAGRAM_RECT.x + (KIT_DIAGRAM_RECT.width - sz.width) / 2),
        y: Math.round(KIT_DIAGRAM_RECT.y + (KIT_DIAGRAM_RECT.height - sz.height) / 2),
        width: sz.width,
        height: sz.height,
      };
    }
  } else {
    const n = Math.max(1, activities.length);
    const padX = 140;
    const padY = 82;
    const availW = KIT_DIAGRAM_RECT.width - padX * 2;
    const availH = KIT_DIAGRAM_RECT.height - padY * 2;
    const sz = defaultNodeSize('activity', false);

    activities.forEach((act, i) => {
      if (pins[act.id] && currentBounds[act.id]) {
        result[act.id] = currentBounds[act.id]!;
        return;
      }
      const frac = n === 1 ? 0.5 : i / (n - 1);
      const x = Math.round(KIT_DIAGRAM_RECT.x + padX + (availW - sz.width) * frac);
      const y = Math.round(KIT_DIAGRAM_RECT.y + padY + (availH - sz.height) * frac);
      result[act.id] = { x, y, width: sz.width, height: sz.height };
    });
  }

  for (const n of otherNodes) {
    if (currentBounds[n.id]) {
      result[n.id] = currentBounds[n.id]!;
    } else {
      const sz = defaultNodeSize(n.kind);
      result[n.id] = {
        x: KIT_DIAGRAM_RECT.x + 80,
        y: KIT_DIAGRAM_RECT.y + 80,
        width: sz.width,
        height: sz.height,
      };
    }
  }

  return result;
}

export interface NodeTreeEntry {
  nodeId: NodeId;
  code: string;
  name: string;
  depth: number;
  parentId: NodeId | null;
  targetDiagramId?: Diagram['id'];
  bounds: Rect;
}

export function computeNodeTreeEntries(
  model: ProcessModel,
  rootNodeId: NodeId,
  maxDepth: number,
  style: 'tree' | 'bullet',
  nodeCodes: Record<NodeId, string>,
): NodeTreeEntry[] {
  const decompByNode = new Map<NodeId, Diagram['id']>();
  for (const dec of model.decompositions) {
    decompByNode.set(dec.parentNode, dec.child);
  }
  const diagramMap = new Map<Diagram['id'], Diagram>();
  for (const d of model.diagrams) diagramMap.set(d.id, d);

  let rootName = 'A0';
  for (const d of model.diagrams) {
    const found = d.nodes.find((n) => n.id === rootNodeId);
    if (found && 'name' in found) {
      rootName = found.name;
      break;
    }
  }

  interface TreeItem {
    nodeId: NodeId;
    code: string;
    name: string;
    depth: number;
    parentId: NodeId | null;
    targetDiagramId?: Diagram['id'];
    children: TreeItem[];
    subtreeLeaves: number;
  }

  const build = (
    nodeId: NodeId,
    name: string,
    depth: number,
    parentId: NodeId | null,
  ): TreeItem => {
    const childDiagId = decompByNode.get(nodeId);
    const childDiag = childDiagId ? diagramMap.get(childDiagId) : undefined;
    const children: TreeItem[] = [];
    if (childDiag && depth < maxDepth) {
      for (const cn of childDiag.nodes) {
        if (cn.kind === 'activity' || cn.kind === 'process' || cn.kind === 'uow') {
          children.push(build(cn.id, cn.name, depth + 1, nodeId));
        }
      }
    }
    const subtreeLeaves =
      children.length === 0
        ? 1
        : children.reduce((acc, c) => acc + c.subtreeLeaves, 0);
    return {
      nodeId,
      code: nodeCodes[nodeId] ?? '',
      name,
      depth,
      parentId,
      targetDiagramId: childDiagId,
      children,
      subtreeLeaves,
    };
  };

  const rootItem = build(rootNodeId, rootName, 0, null);
  const out: NodeTreeEntry[] = [];

  if (style === 'bullet') {
    let row = 0;
    const walkBullet = (item: TreeItem): void => {
      const boxW = 240;
      const boxH = 44;
      const x = KIT_DIAGRAM_RECT.x + 60 + item.depth * 56;
      const y = KIT_DIAGRAM_RECT.y + 36 + row * 58;
      row += 1;
      out.push({
        nodeId: item.nodeId,
        code: item.code,
        name: item.name,
        depth: item.depth,
        parentId: item.parentId,
        targetDiagramId: item.targetDiagramId,
        bounds: { x, y, width: boxW, height: boxH },
      });
      for (const ch of item.children) walkBullet(ch);
    };
    walkBullet(rootItem);
    return out;
  }

  // Top-down tree layout
  const boxW = 148;
  const boxH = 64;
  const hGap = 24;
  const vGap = 62;
  const totalLeaves = rootItem.subtreeLeaves;
  const totalWidth = totalLeaves * boxW + Math.max(0, totalLeaves - 1) * hGap;
  const startX =
    KIT_DIAGRAM_RECT.x +
    Math.max(24, Math.round((KIT_DIAGRAM_RECT.width - totalWidth) / 2));

  let leafCursor = 0;
  const assignPos = (item: TreeItem): { centerX: number } => {
    const y = KIT_DIAGRAM_RECT.y + 42 + item.depth * (boxH + vGap);
    if (item.children.length === 0) {
      const x = startX + leafCursor * (boxW + hGap);
      leafCursor += 1;
      out.push({
        nodeId: item.nodeId,
        code: item.code,
        name: item.name,
        depth: item.depth,
        parentId: item.parentId,
        targetDiagramId: item.targetDiagramId,
        bounds: { x, y, width: boxW, height: boxH },
      });
      return { centerX: x + boxW / 2 };
    }
    const childCenters = item.children.map((ch) => assignPos(ch).centerX);
    const minC = Math.min(...childCenters);
    const maxC = Math.max(...childCenters);
    const centerX = Math.round((minC + maxC) / 2);
    out.push({
      nodeId: item.nodeId,
      code: item.code,
      name: item.name,
      depth: item.depth,
      parentId: item.parentId,
      targetDiagramId: item.targetDiagramId,
      bounds: { x: Math.round(centerX - boxW / 2), y, width: boxW, height: boxH },
    });
    return { centerX };
  };
  assignPos(rootItem);
  return out;
}
