import type { DiagramId, NodeId } from '../schema/common/ids';
import { deriveDisplayCodes } from '../schema/process/display-codes';
import type { Node } from '../schema/process/diagram';
import type { CostCenter, ProcessModel } from '../schema/process/document';

export interface NodeAbcRollup {
  nodeId: NodeId;
  diagramId: DiagramId;
  code: string;
  name: string;
  frequency: number;
  ownDuration: number;
  rolledDuration: number;
  ownCosts: Record<string, number>;
  rolledCosts: Record<string, number>;
  ownTotalCost: number;
  rolledTotalCost: number;
  isLeaf: boolean;
  overrideChildren: boolean;
}

export interface ModelAbcRollup {
  currency: string;
  durationUnit: 'sec' | 'min' | 'hour' | 'day';
  costCenters: CostCenter[];
  byNode: Record<NodeId, NodeAbcRollup>;
  rows: NodeAbcRollup[];
  totalModelCost: number;
  totalByCenter: Record<string, number>;
}

function getAbcSupportedNode(node: Node): Extract<Node, { kind: 'activity' | 'process' | 'uow' }> | null {
  if (node.kind === 'activity' || node.kind === 'process' || node.kind === 'uow') {
    return node;
  }
  return null;
}

export function computeAbcRollup(model: ProcessModel): ModelAbcRollup {
  const settings = model.abcSettings ?? { currency: 'RUB', durationUnit: 'min' as const };
  const costCenters = model.costCenters ?? [];
  const codes = deriveDisplayCodes(model);

  const diagramMap = new Map(model.diagrams.map((d) => [d.id, d]));
  const decompByNode = new Map(model.decompositions.map((dec) => [dec.parentNode, dec.child]));

  const byNode: Record<NodeId, NodeAbcRollup> = {};
  const rows: NodeAbcRollup[] = [];

  const computeNode = (
    node: Extract<Node, { kind: 'activity' | 'process' | 'uow' }>,
    diagramId: DiagramId,
    visited: Set<NodeId>,
  ): NodeAbcRollup => {
    if (byNode[node.id]) return byNode[node.id]!;
    if (visited.has(node.id)) {
      return {
        nodeId: node.id,
        diagramId,
        code: codes.nodeCodes[node.id] ?? '',
        name: node.name,
        frequency: 1,
        ownDuration: 0,
        rolledDuration: 0,
        ownCosts: {},
        rolledCosts: {},
        ownTotalCost: 0,
        rolledTotalCost: 0,
        isLeaf: true,
        overrideChildren: false,
      };
    }
    visited.add(node.id);

    const abc = node.abc ?? { frequency: 1, duration: 0, costs: {}, overrideChildren: false };
    const freq = abc.frequency >= 0 ? abc.frequency : 1;
    const ownCosts: Record<string, number> = { ...abc.costs };
    const ownTotalCost = Object.values(ownCosts).reduce((sum, v) => sum + v, 0);

    const childDiagId = decompByNode.get(node.id);
    const childDiag = childDiagId ? diagramMap.get(childDiagId) : undefined;
    const childWorkNodes = childDiag
      ? childDiag.nodes
          .map(getAbcSupportedNode)
          .filter((n): n is NonNullable<typeof n> => Boolean(n))
      : [];

    const isLeaf = childWorkNodes.length === 0;
    const overrideChildren = Boolean(abc.overrideChildren);

    let rolledDuration = abc.duration;
    const rolledCosts: Record<string, number> = {};

    if (isLeaf || overrideChildren) {
      for (const [ccId, val] of Object.entries(ownCosts)) {
        rolledCosts[ccId] = val * freq;
      }
      rolledDuration = abc.duration * freq;
    } else {
      let childDurSum = 0;
      for (const ch of childWorkNodes) {
        const chRoll = computeNode(ch, childDiag!.id, visited);
        childDurSum += chRoll.rolledDuration;
        for (const [ccId, val] of Object.entries(chRoll.rolledCosts)) {
          rolledCosts[ccId] = (rolledCosts[ccId] ?? 0) + val * freq;
        }
      }
      rolledDuration = childDurSum * freq;
    }

    const rolledTotalCost = Object.values(rolledCosts).reduce((sum, v) => sum + v, 0);

    const entry: NodeAbcRollup = {
      nodeId: node.id,
      diagramId,
      code: codes.nodeCodes[node.id] ?? '',
      name: node.name,
      frequency: freq,
      ownDuration: abc.duration,
      rolledDuration,
      ownCosts,
      rolledCosts,
      ownTotalCost,
      rolledTotalCost,
      isLeaf,
      overrideChildren,
    };
    byNode[node.id] = entry;
    return entry;
  };

  // Traverse in hierarchy order
  const walkDiagram = (diagId: DiagramId, seenDiags: Set<DiagramId>): void => {
    if (seenDiags.has(diagId)) return;
    seenDiags.add(diagId);
    const d = diagramMap.get(diagId);
    if (!d) return;
    for (const n of d.nodes) {
      const work = getAbcSupportedNode(n);
      if (!work) continue;
      const roll = computeNode(work, d.id, new Set());
      rows.push(roll);
      const childId = decompByNode.get(n.id);
      if (childId) walkDiagram(childId, seenDiags);
    }
  };
  walkDiagram(model.root, new Set());

  const rootDiag = diagramMap.get(model.root);
  const rootAct = rootDiag?.nodes.map(getAbcSupportedNode).find(Boolean);
  const rootRoll = rootAct ? byNode[rootAct.id] : undefined;

  const totalByCenter: Record<string, number> = {};
  if (rootRoll) {
    for (const [k, v] of Object.entries(rootRoll.rolledCosts)) {
      totalByCenter[k] = v;
    }
  }

  return {
    currency: settings.currency,
    durationUnit: settings.durationUnit,
    costCenters,
    byNode,
    rows,
    totalModelCost: rootRoll?.rolledTotalCost ?? 0,
    totalByCenter,
  };
}
