import type { IdGeneratorPort } from '../../core/ports/jobs';
import type { DeleteTarget } from '../../core/schema/commands/actions';
import {
  asEntityId,
  nodeIdSchema,
  type BoundaryId,
  type NodeId,
  type RelationId,
} from '../../core/schema/common/ids';
import type { Rect } from '../../core/schema/common/primitives';
import type { Diagram, Node } from '../../core/schema/process/diagram';
import type { WorkbenchSlice } from '../../store/workbench-store';

function isNodeKindAllowedInDiagram(node: Node, diag: Diagram): boolean {
  if (diag.notation === 'IDEF0' || diag.notation === 'FEO') {
    return node.kind === 'activity' || node.kind === 'note';
  }
  if (diag.notation === 'DFD') {
    return (
      node.kind === 'process' ||
      node.kind === 'external' ||
      node.kind === 'store' ||
      node.kind === 'note'
    );
  }
  if (diag.notation === 'IDEF3') {
    return (
      node.kind === 'uow' ||
      node.kind === 'junction' ||
      node.kind === 'referent' ||
      node.kind === 'note'
    );
  }
  if (diag.notation === 'IDEF3_OSTN') {
    return (
      node.kind === 'objectState' ||
      node.kind === 'junction' ||
      node.kind === 'referent' ||
      node.kind === 'note'
    );
  }
  if (diag.notation === 'ORG_CHART') {
    return node.kind === 'orgUnit' || node.kind === 'note';
  }
  return false;
}

function collectSelectedNodes(st: WorkbenchSlice): { node: Node; bounds: Rect }[] {
  const sel = st.selection;
  const diag = st.doc.models[0].diagrams.find((d) => d.id === sel?.diagramId);
  if (!sel || !diag) return [];
  return diag.nodes
    .filter((n) => sel.ids.includes(asEntityId(n.id)))
    .map((n) => ({
      node: structuredClone(n),
      bounds: st.doc.presentation.nodes[n.id]?.bounds ?? {
        x: 160,
        y: 160,
        width: 168,
        height: 96,
      },
    }));
}

export function copySelectionToClipboard(st: WorkbenchSlice): number {
  const pickedNodes = collectSelectedNodes(st);
  if (pickedNodes.length > 0) {
    st.setClipboard({ nodes: pickedNodes, relations: [] });
  }
  return pickedNodes.length;
}

export function pasteClipboardNodes(
  st: WorkbenchSlice,
  ids: IdGeneratorPort,
  offset = 28,
): boolean {
  const clip = st.clipboard;
  if (!clip || clip.nodes.length === 0) return false;
  const diagId = st.activeWindowId;
  const diag = st.doc.models[0].diagrams.find((d) => d.id === diagId);
  if (!diag) return false;

  const items = clip.nodes
    .filter((item) => isNodeKindAllowedInDiagram(item.node, diag))
    .map((item) => ({
      node: {
        ...structuredClone(item.node),
        id: nodeIdSchema.parse(ids.nextId('node')),
      },
      bounds: {
        ...item.bounds,
        x: item.bounds.x + offset,
        y: item.bounds.y + offset,
      },
    }));
  if (items.length === 0) return false;

  const res = st.dispatchCommand({
    kind: 'pasteNodes',
    diagram: diagId,
    nodes: items,
    relations: [],
    networks: [],
    newConcepts: [],
  });
  if (!res.ok) return false;
  st.setSelection(
    diagId,
    items.map((item) => asEntityId(item.node.id)),
  );
  return true;
}

export function duplicateSelectedNodes(st: WorkbenchSlice, ids: IdGeneratorPort): boolean {
  const picked = collectSelectedNodes(st);
  if (picked.length === 0) return false;
  const diagId = st.activeWindowId;
  const diag = st.doc.models[0].diagrams.find((d) => d.id === diagId);
  if (!diag) return false;

  const items = picked
    .filter((item) => isNodeKindAllowedInDiagram(item.node, diag))
    .map((item) => ({
      node: {
        ...structuredClone(item.node),
        id: nodeIdSchema.parse(ids.nextId('node')),
      },
      bounds: {
        ...item.bounds,
        x: item.bounds.x + 28,
        y: item.bounds.y + 28,
      },
    }));
  if (items.length === 0) return false;

  const res = st.dispatchCommand({
    kind: 'pasteNodes',
    diagram: diagId,
    nodes: items,
    relations: [],
    networks: [],
    newConcepts: [],
  });
  if (!res.ok) return false;
  st.setSelection(
    diagId,
    items.map((item) => asEntityId(item.node.id)),
  );
  return true;
}

export function deleteCurrentSelection(st: WorkbenchSlice): boolean {
  const sel = st.selection;
  const diag = st.doc.models[0].diagrams.find((d) => d.id === sel?.diagramId);
  if (!sel || !diag || sel.ids.length === 0) return false;
  const targets: DeleteTarget[] = [];
  for (const id of sel.ids) {
    if (diag.nodes.some((n) => n.id === id)) targets.push({ node: id as NodeId });
    else if (diag.relations.some((r) => r.id === id)) targets.push({ relation: id as RelationId });
    else if (diag.boundaries.some((b) => b.id === id)) targets.push({ boundary: id as BoundaryId });
  }
  if (targets.length === 0) return false;
  const res = st.dispatchCommand({
    kind: 'deleteSelection',
    diagram: diag.id,
    targets,
    descendants: 'cascade',
  });
  if (!res.ok) return false;
  st.setSelection(diag.id, []);
  return true;
}

export function selectAllDiagramNodes(st: WorkbenchSlice): boolean {
  const diag = st.doc.models[0].diagrams.find((d) => d.id === st.activeWindowId);
  if (!diag || diag.notation === 'NODE_TREE' || diag.notation === 'TEXT_ONLY') return false;
  if (diag.nodes.length === 0) return false;
  st.setSelection(
    diag.id,
    diag.nodes.map((n) => asEntityId(n.id)),
  );
  return true;
}

export function nudgeSelectedNodes(st: WorkbenchSlice, dx: number, dy: number): boolean {
  const sel = st.selection;
  const diag = st.doc.models[0].diagrams.find((d) => d.id === sel?.diagramId);
  if (!sel || !diag || diag.id !== st.activeWindowId || diag.notation === 'NODE_TREE') {
    return false;
  }
  const bounds: Record<NodeId, Rect> = {};
  let count = 0;
  for (const id of sel.ids) {
    const node = diag.nodes.find((n) => n.id === id);
    if (!node) continue;
    const prev = st.doc.presentation.nodes[node.id]?.bounds;
    if (!prev) continue;
    bounds[node.id] = {
      ...prev,
      x: Math.round(prev.x + dx),
      y: Math.round(prev.y + dy),
    };
    count += 1;
  }
  if (count === 0) return false;
  const res = st.dispatchCommand({
    kind: 'moveNodes',
    diagram: diag.id,
    bounds,
    pinMoved: true,
  });
  return res.ok;
}
