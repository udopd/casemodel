'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useReactFlow,
  useUpdateNodeInternals,
  type Connection,
  type EdgeTypes,
  type NodeChange,
  type NodeMouseHandler,
  type NodeTypes,
  type OnMoveEnd,
  type OnNodeDrag,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { computeAbcRollup } from '../../core/engine/abc-rollup';
import { findNonOverlappingRect } from '../../core/layout/bounds';
import {
  KIT_DIAGRAM_RECT,
  KIT_PAGE_HEIGHT,
  KIT_PAGE_WIDTH,
  KIT_SIDE_MARGIN,
} from '../../core/layout/kit-frame';
import { computeNodeTreeEntries, defaultNodeSize } from '../../core/layout/placement';
import { computeCrossingHops, routeDiagramRelations } from '../../core/layout/router';
import {
  asEntityId,
  boundaryIdSchema,
  conceptIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  relationIdSchema,
  vertexIdSchema,
  type BoundaryId,
  type ConceptId,
  type DiagramId,
  type EndId,
  type EntityId,
  type NodeId,
  type RelationId,
  type VertexId,
} from '../../core/schema/common/ids';
import type { Point, Rect, Side } from '../../core/schema/common/primitives';
import { deriveDisplayCodes } from '../../core/schema/process/display-codes';
import type { Boundary, Endpoint, Node, Relation } from '../../core/schema/process/diagram';
import { formatEditError } from '../../i18n/catalog';
import type { ActivityPropertyTab, ArrowPropertyTab } from '../../store/workbench-store';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../bpwin/WorkbenchContext';
import { ArrowDrawOverlay } from './ArrowDrawOverlay';
import { findArrowSnapTarget, type SnapTarget } from './arrow-snap';
import { CanvasContextMenu, type CanvasMenuCommand } from './CanvasContextMenu';
import { CanvasInteractionContext, type CanvasInteractionCallbacks } from './CanvasInteractionContext';
import { CANVAS_SCROLLBAR_SIZE, CanvasScrollbars } from './CanvasScrollbars';
import styles from './canvas.module.css';
import { BpwinEdgeView, type BpwinFlowEdge } from './edges/BpwinEdge';
import { KitFrameOverlay } from './KitFrameOverlay';
import { BpwinNodeView, type BpwinFlowNode } from './nodes/BpwinNodes';
import { SwimLaneOverlay } from './SwimLaneOverlay';

const nodeTypes: NodeTypes = {
  bpwinNode: BpwinNodeView,
};

const edgeTypes: EdgeTypes = {
  bpwinEdge: BpwinEdgeView,
};

type MenuTarget = { nodeId: NodeId } | { relationId: RelationId } | { boundaryId: BoundaryId };
type DiagramMenu = { point: Point; target: MenuTarget | null; invoker: HTMLElement | SVGElement | null };

function parseSideFromHandle(handleId: string | null | undefined, fallback: Side): Side {
  if (!handleId) return fallback;
  const part = handleId.split('-')[0];
  if (part === 'left' || part === 'top' || part === 'right' || part === 'bottom') {
    return part;
  }
  return fallback;
}

function clampBoundaryPoint(side: Side, pt: Point): Point {
  const x = Math.round(pt.x);
  const y = Math.round(pt.y);
  switch (side) {
    case 'left':
      return {
        x: KIT_DIAGRAM_RECT.x,
        y: Math.min(Math.max(y, KIT_DIAGRAM_RECT.y + 20), KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height - 20),
      };
    case 'right':
      return {
        x: KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width,
        y: Math.min(Math.max(y, KIT_DIAGRAM_RECT.y + 20), KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height - 20),
      };
    case 'top':
      return {
        x: Math.min(Math.max(x, KIT_DIAGRAM_RECT.x + 20), KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width - 20),
        y: KIT_DIAGRAM_RECT.y,
      };
    case 'bottom':
      return {
        x: Math.min(Math.max(x, KIT_DIAGRAM_RECT.x + 20), KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width - 20),
        y: KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height,
      };
  }
}

interface CanvasInnerProps {
  diagramId: DiagramId;
}

function BpwinCanvasInner({ diagramId }: CanvasInnerProps) {
  const { store, ids } = useWorkbenchRuntime();
  const doc = useWorkbenchSelector((s) => s.doc);
  const locale = useWorkbenchSelector((s) => s.locale);
  const activeTool = useWorkbenchSelector((s) => s.activeTool);
  const showGrid = useWorkbenchSelector((s) => s.showGrid);
  const snapToGrid = useWorkbenchSelector((s) => s.snapToGrid);
  const showSquiggles = useWorkbenchSelector((s) => s.showSquiggles);
  const showIcomCodes = useWorkbenchSelector((s) => s.showIcomCodes);
  const showCrossingHops = useWorkbenchSelector((s) => s.showCrossingHops);
  const showAbcOverlay = useWorkbenchSelector((s) => s.showAbcOverlay);
  const inlineEditingNodeId = useWorkbenchSelector((s) => s.inlineEditingNodeId);
  const validationState = useWorkbenchSelector((s) => s.validationState);
  const cachedRoutes = useWorkbenchSelector((s) => s.routesByDiagram[diagramId]);
  const selection = useWorkbenchSelector((s) => s.selection);
  const focusRequest = useWorkbenchSelector((s) => s.focusRequest);

  const rf = useReactFlow();
  const updateNodeInternals = useUpdateNodeInternals();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const fittedViewport = useRef<{ x: number; y: number; zoom: number } | null>(null);
  const dragStartClientRef = useRef<{ x: number; y: number } | null>(null);
  const isMarqueeRef = useRef(false);
  const marqueeSelectedRef = useRef<Set<string>>(new Set());
  const [liveNodeBounds, setLiveNodeBounds] = useState<Record<NodeId, Rect> | null>(null);
  const [liveAnchors, setLiveAnchors] = useState<Record<BoundaryId | VertexId, Point> | null>(null);
  const [spacePanning, setSpacePanning] = useState(false);
  const [cursorFlow, setCursorFlow] = useState<Point | null>(null);
  const [hoverSnap, setHoverSnap] = useState<SnapTarget | null>(null);
  const [pendingStartState, setPendingStartState] = useState<{
    diagramId: DiagramId;
    tool: string;
    snap: SnapTarget;
  } | null>(null);
  const [inlineArrowRename, setInlineArrowRename] = useState<{
    diagramId: DiagramId;
    relationId: RelationId;
    conceptId: ConceptId | null;
    isLinkLabel: boolean;
    screenPos: Point;
    value: string;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<DiagramMenu | null>(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const model = doc.models[0];
  const diagram = model.diagrams.find((d) => d.id === diagramId);
  const diagramNotation = diagram?.notation;

  const isArrowDrawTool =
    activeTool === 'arrow' ||
    activeTool === 'dataFlow' ||
    activeTool === 'dataFlowBidirectional' ||
    activeTool === 'precedence' ||
    activeTool === 'objectFlow' ||
    activeTool === 'relational' ||
    activeTool === 'stateTransition' ||
    activeTool === 'orgLink';

  const pendingStart =
    pendingStartState &&
    pendingStartState.diagramId === diagramId &&
    pendingStartState.tool === activeTool
      ? pendingStartState.snap
      : null;

  const activeInlineRename =
    inlineArrowRename && inlineArrowRename.diagramId === diagramId ? inlineArrowRename : null;

  const codes = useMemo(() => deriveDisplayCodes(model), [model]);
  const decompByNode = useMemo(() => {
    const m = new Map<NodeId, DiagramId>();
    for (const dec of model.decompositions) m.set(dec.parentNode, dec.child);
    return m;
  }, [model.decompositions]);

  const conceptNames = useMemo(() => {
    const m = new Map<ConceptId, string>();
    for (const c of model.dictionary) m.set(c.id, c.name);
    return m;
  }, [model.dictionary]);

  const diagIssues = useMemo(() => {
    const errs = new Set<EntityId>();
    const warns = new Set<EntityId>();
    if (validationState.status === 'errors' || validationState.status === 'warnings') {
      for (const iss of validationState.issues) {
        if (iss.diagramId !== diagramId) continue;
        if (iss.severity === 'error') {
          errs.add(iss.subject);
          iss.related.forEach((r) => errs.add(r));
        } else {
          warns.add(iss.subject);
          iss.related.forEach((r) => warns.add(r));
        }
      }
    }
    return { errs, warns };
  }, [diagramId, validationState]);

  const effectivePresentation = useMemo(() => {
    if (!liveNodeBounds && !liveAnchors) return doc.presentation;
    const nextNodes = { ...doc.presentation.nodes };
    if (liveNodeBounds) {
      for (const [id, rect] of Object.entries(liveNodeBounds) as [NodeId, Rect][]) {
        const prev = nextNodes[id];
        nextNodes[id] = { bounds: rect, pinned: prev?.pinned ?? false };
      }
    }
    return {
      ...doc.presentation,
      nodes: nextNodes,
      anchors: liveAnchors ? { ...doc.presentation.anchors, ...liveAnchors } : doc.presentation.anchors,
    };
  }, [doc.presentation, liveAnchors, liveNodeBounds]);

  const routes = useMemo(() => {
    if (!diagram) return {};
    if (!liveNodeBounds && !liveAnchors && cachedRoutes && cachedRoutes.revision === doc.revision) {
      return cachedRoutes.routes;
    }
    return routeDiagramRelations(diagram, effectivePresentation);
  }, [cachedRoutes, diagram, doc.revision, effectivePresentation, liveAnchors, liveNodeBounds]);

  const crossingHops = useMemo(() => computeCrossingHops(routes), [routes]);
  const abcRollup = useMemo(
    () => (showAbcOverlay ? computeAbcRollup(model) : null),
    [model, showAbcOverlay],
  );
  const roleMap = useMemo(
    () => new Map((model.roles ?? []).map((r) => [r.id, r.name])),
    [model.roles],
  );

  const selectedSet = useMemo(() => {
    if (!selection || selection.diagramId !== diagramId) return new Set<string>();
    return new Set<string>(selection.ids);
  }, [diagramId, selection]);

  const { flowNodes, flowEdges } = useMemo(() => {
    if (!diagram) return { flowNodes: [] as BpwinFlowNode[], flowEdges: [] as BpwinFlowEdge[] };

    if (diagram.notation === 'NODE_TREE') {
      const rootNodeId =
        diagram.nodeTreeConfig?.rootNodeId ??
        model.diagrams.find((d) => d.id === model.root)?.nodes[0]?.id;
      if (!rootNodeId) return { flowNodes: [], flowEdges: [] };
      const entries = computeNodeTreeEntries(
        model,
        rootNodeId,
        diagram.nodeTreeConfig?.maxDepth ?? 4,
        diagram.nodeTreeConfig?.style ?? 'tree',
        codes.nodeCodes,
      );
      const nodes: BpwinFlowNode[] = entries.map((e) => ({
        id: `nt_${e.nodeId}`,
        type: 'bpwinNode',
        position: { x: e.bounds.x, y: e.bounds.y },
        width: e.bounds.width,
        height: e.bounds.height,
        draggable: false,
        selectable: true,
        data: {
          entityKind: 'nodeTreeItem',
          label: e.name,
          code: e.code,
          decomposed: Boolean(e.targetDiagramId),
        },
      }));
      const byId = new Map(entries.map((e) => [e.nodeId, e]));
      const edges: BpwinFlowEdge[] = [];
      for (const e of entries) {
        if (!e.parentId) continue;
        const p = byId.get(e.parentId);
        if (!p) continue;
        const pts: Point[] =
          diagram.nodeTreeConfig?.style === 'bullet'
            ? [
                { x: p.bounds.x + 14, y: p.bounds.y + p.bounds.height },
                { x: p.bounds.x + 14, y: e.bounds.y + e.bounds.height / 2 },
                { x: e.bounds.x, y: e.bounds.y + e.bounds.height / 2 },
              ]
            : [
                { x: p.bounds.x + p.bounds.width / 2, y: p.bounds.y + p.bounds.height },
                {
                  x: p.bounds.x + p.bounds.width / 2,
                  y: Math.round((p.bounds.y + p.bounds.height + e.bounds.y) / 2),
                },
                {
                  x: e.bounds.x + e.bounds.width / 2,
                  y: Math.round((p.bounds.y + p.bounds.height + e.bounds.y) / 2),
                },
                { x: e.bounds.x + e.bounds.width / 2, y: e.bounds.y },
              ];
        edges.push({
          id: `nt_edge_${e.nodeId}`,
          type: 'bpwinEdge',
          source: `nt_${e.parentId}`,
          target: `nt_${e.nodeId}`,
          data: {
            diagramId,
            relationId: relationIdSchema.parse(`nt_${e.nodeId}`),
            relationKind: 'relational',
            label: '',
            routedPoints: pts,
          },
        });
      }
      return { flowNodes: nodes, flowEdges: edges };
    }

    const nodes: BpwinFlowNode[] = [];
    let activityOrdinal = diagram.id === model.root ? 0 : 1;

    for (const n of diagram.nodes) {
      const localNumber = n.kind === 'activity' ? String(activityOrdinal++) : undefined;
      const bounds = effectivePresentation.nodes[n.id]?.bounds;
      if (!bounds) continue;
      const st = effectivePresentation.styles[n.id];
      const label =
        n.kind === 'external' || n.kind === 'store'
          ? conceptNames.get(n.concept) ?? ''
          : n.kind === 'note'
            ? n.text
            : n.kind === 'junction'
              ? n.op
              : n.name;

      nodes.push({
        id: n.id,
        type: 'bpwinNode',
        position: { x: bounds.x, y: bounds.y },
        width: bounds.width,
        height: bounds.height,
        selected: selectedSet.has(n.id),
        data: {
          diagramId,
          nodeId: n.id,
          entityKind: n.kind,
          label,
          code: codes.nodeCodes[n.id] ?? '',
          localNumber,
          subLabel: n.kind === 'uow' ? n.context : undefined,
          decomposed: decompByNode.has(n.id),
          duplicate: Boolean(codes.duplicateConceptNodes[n.id]),
          dfdStyle: diagram.dfdStyle ?? 'ganeSarson',
          junctionOp: n.kind === 'junction' ? n.op : undefined,
          junctionIntent: n.kind === 'junction' ? n.intent : undefined,
          referentType: n.kind === 'referent' ? n.referentType ?? 'uow' : undefined,
          unresolved: n.kind === 'referent' && 'unresolved' in n.target,
          hasError: diagIssues.errs.has(asEntityId(n.id)),
          hasWarning: diagIssues.warns.has(asEntityId(n.id)),
          fill: st?.fill,
          stroke: st?.stroke,
          lineWidth: st?.lineWidth,
          textSize: st?.textSize,
          fontWeight: st?.fontWeight,
          fontStyle: st?.fontStyle,
          abcCostLabel:
            abcRollup && abcRollup.byNode[n.id]
              ? `${abcRollup.byNode[n.id]!.rolledTotalCost.toFixed(0)} ${abcRollup.currency}`
              : undefined,
          roleLabel:
            'roleId' in n && n.roleId && (!diagram.swimLaneRoleIds || diagram.swimLaneRoleIds.length === 0)
              ? roleMap.get(n.roleId)
              : undefined,
          isInlineEditing: inlineEditingNodeId === n.id,
        },
      });
    }

    // Add Branch/Join vertices
    for (const net of diagram.networks) {
      for (const v of net.vertices) {
        const pt = effectivePresentation.anchors[v.id];
        if (!pt) continue;
        nodes.push({
          id: v.id,
          type: 'bpwinNode',
          position: { x: pt.x - 6, y: pt.y - 6 },
          width: 12,
          height: 12,
          selected: selectedSet.has(v.id),
          data: {
            entityKind: 'vertex',
            label: v.kind,
            code: '',
            vertexKind: v.kind,
            hasError: diagIssues.errs.has(asEntityId(v.id)),
            hasWarning: diagIssues.warns.has(asEntityId(v.id)),
          },
        });
      }
    }

    // Add Boundary anchors
    for (const b of diagram.boundaries) {
      const pt = effectivePresentation.anchors[b.id];
      if (!pt) continue;
      nodes.push({
        id: b.id,
        type: 'bpwinNode',
        position: { x: pt.x - 12, y: pt.y - 9 },
        width: 24,
        height: 18,
        selected: selectedSet.has(b.id),
        data: {
          entityKind: 'boundary',
          label: conceptNames.get(b.concept) ?? '',
          code: codes.boundaryIcomCodes[b.id] ?? '',
          boundarySide: b.side,
          tunnelAbove: Boolean(b.tunnelAbove),
          showIcomCode: showIcomCodes,
          hasError: diagIssues.errs.has(asEntityId(b.id)),
          hasWarning: diagIssues.warns.has(asEntityId(b.id)),
        },
      });
    }

    const endpointToFlowId = (ep: Endpoint): { id: string; handle?: string } => {
      if ('node' in ep) return { id: ep.node, handle: ep.side };
      if ('boundary' in ep) {
        const b = diagram.boundaries.find((x) => x.id === ep.boundary);
        return { id: ep.boundary, handle: b?.side ?? 'left' };
      }
      return { id: ep.vertex, handle: 'left' };
    };

    const edges: BpwinFlowEdge[] = diagram.relations.map((rel) => {
      const fromInfo = endpointToFlowId(rel.from.at);
      const toInfo = endpointToFlowId(rel.to.at);
      const label =
        rel.kind === 'segment' || rel.kind === 'dataFlow'
          ? conceptNames.get(rel.concept) ?? ''
          : rel.label;
      const routeRes = routes[rel.id];
      const relPres = effectivePresentation.relations[rel.id];
      const st = effectivePresentation.styles[rel.id];

      return {
        id: rel.id,
        type: 'bpwinEdge',
        source: fromInfo.id,
        target: toInfo.id,
        sourceHandle: fromInfo.handle ?? 'right',
        targetHandle: toInfo.handle ?? 'left',
        selected: selectedSet.has(rel.id),
        data: {
          diagramId,
          relationId: rel.id,
          relationKind: rel.kind,
          label,
          routedPoints: routeRes && routeRes.ok ? routeRes.value : undefined,
          crossingHops: crossingHops[rel.id],
          showCrossingHops,
          labelAt: relPres?.labelAt,
          showSquiggle: relPres?.showSquiggle,
          squiggleEnabledGlobally: showSquiggles,
          tunnelFrom: Boolean(rel.from.tunnelBelow),
          tunnelTo: Boolean(rel.to.tunnelBelow),
          arrowHead: rel.kind === 'dataFlow' ? rel.arrowHead ?? 'single' : undefined,
          hasError: diagIssues.errs.has(asEntityId(rel.id)),
          hasWarning: diagIssues.warns.has(asEntityId(rel.id)),
          stroke: st?.stroke,
          lineWidth: st?.lineWidth,
        },
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [
    abcRollup,
    codes,
    conceptNames,
    crossingHops,
    decompByNode,
    diagIssues,
    diagram,
    diagramId,
    effectivePresentation,
    inlineEditingNodeId,
    model,
    roleMap,
    routes,
    selectedSet,
    showCrossingHops,
    showIcomCodes,
    showSquiggles,
  ]);

  const syncActiveZoom = useCallback(() => {
    const zoomPercent = Math.round(rf.getZoom() * 100);
    const current = store.getState();
    if (current.activeWindowId === diagramId && current.zoomPercent !== zoomPercent) {
      current.setZoomPercent(zoomPercent);
    }
  }, [diagramId, rf, store]);

  const fitPage = useCallback(() => {
    const pane = wrapperRef.current;
    if (!pane || !diagramNotation || diagramNotation === 'TEXT_ONLY') return;
    if (diagramNotation === 'NODE_TREE') {
      void rf.fitView({ padding: 0.08 }).then(syncActiveZoom);
      return;
    }
    // Leave room for boundary labels while aligning the page to the upper left.
    const zoom = Math.max(0.25, Math.min(2,
      (pane.clientWidth - CANVAS_SCROLLBAR_SIZE) / KIT_PAGE_WIDTH,
      (pane.clientHeight - CANVAS_SCROLLBAR_SIZE) / KIT_PAGE_HEIGHT,
    ));
    const viewport = { x: -Math.max(0, KIT_SIDE_MARGIN * zoom - 12), y: 0, zoom };
    fittedViewport.current = viewport;
    void rf.setViewport(viewport).then(syncActiveZoom);
  }, [diagramNotation, rf, syncActiveZoom]);

  useEffect(() => {
    const raf = requestAnimationFrame(fitPage);
    const pane = wrapperRef.current;
    const observer = new ResizeObserver(() => {
      const fitted = fittedViewport.current;
      if (!fitted) return;
      const current = rf.getViewport();
      if (Math.abs(current.zoom - fitted.zoom) < 0.0001 &&
          Math.abs(current.x - fitted.x) < 1 && Math.abs(current.y - fitted.y) < 1) {
        fitPage();
      }
    });
    if (pane) observer.observe(pane);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      fittedViewport.current = null;
    };
  }, [diagramId, fitPage, rf]);

  // Space-hold temporary Hand (pan) tool & Escape key behavior
  useEffect(() => {
    const onSpaceDown = (ev: KeyboardEvent) => {
      if (ev.code !== 'Space' || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const state = store.getState();
      if (state.activeWindowId !== diagramId || state.activeDialog || state.inlineEditingNodeId) return;
      const target = ev.target as HTMLElement | null;
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.tagName === 'BUTTON' ||
        target?.isContentEditable ||
        target?.closest('[role="menu"], [role="menubar"], [role="tree"], [role="tablist"]')
      ) {
        return;
      }
      ev.preventDefault();
      setSpacePanning(true);
    };
    const onSpaceUp = (ev: KeyboardEvent) => {
      if (ev.code === 'Space') setSpacePanning(false);
    };
    const onWindowBlur = () => setSpacePanning(false);
    window.addEventListener('keydown', onSpaceDown);
    window.addEventListener('keyup', onSpaceUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onSpaceDown);
      window.removeEventListener('keyup', onSpaceUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [diagramId, store]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const state = store.getState();
      if (ev.key !== 'Escape' || ev.defaultPrevented || state.activeWindowId !== diagramId || state.activeDialog) return;
      if (activeInlineRename) {
        setInlineArrowRename(null);
        return;
      }
      if (pendingStart) {
        setPendingStartState(null);
        dragStartClientRef.current = null;
        return;
      }
      if (isArrowDrawTool || activeTool !== 'select') {
        store.getState().setActiveTool('select');
        return;
      }
      if (state.selection?.diagramId === diagramId && state.selection.ids.length > 0) {
        store.getState().setSelection(diagramId, []);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeInlineRename, activeTool, diagramId, isArrowDrawTool, pendingStart, store]);

  // Center on diagnostic subject when focusRequest fires
  useEffect(() => {
    if (!focusRequest || focusRequest.diagramId !== diagramId) return;
    const nodeBounds = doc.presentation.nodes[focusRequest.subjectId as NodeId]?.bounds;
    if (nodeBounds) {
      rf.setCenter(
        nodeBounds.x + nodeBounds.width / 2,
        nodeBounds.y + nodeBounds.height / 2,
        { zoom: 1, duration: 250 },
      );
    }
  }, [diagramId, doc.presentation.nodes, focusRequest, rf]);

  const handlePaneClick = useCallback(
    (ev: React.MouseEvent) => {
      setContextMenu(null);
      if (!diagram || spacePanning) return;
      if (activeTool === 'select' || activeTool === 'borderArrow') {
        store.getState().setSelection(diagramId, []);
        return;
      }

      const pos = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });

      if (activeTool === 'junction') {
        store.getState().setActiveDialog({
          kind: 'junctionSelect',
          diagramId,
          position: { x: Math.round(pos.x), y: Math.round(pos.y) },
        });
        return;
      }

      const createKind = ((): Node['kind'] | null => {
        switch (activeTool) {
          case 'activity':
            return diagram.notation === 'IDEF0' || diagram.notation === 'FEO' ? 'activity' : null;
          case 'process':
            return diagram.notation === 'DFD' ? 'process' : null;
          case 'external':
            return diagram.notation === 'DFD' ? 'external' : null;
          case 'store':
            return diagram.notation === 'DFD' ? 'store' : null;
          case 'uow':
            return diagram.notation === 'IDEF3' ? 'uow' : null;
          case 'referent':
            return diagram.notation === 'IDEF3' || diagram.notation === 'IDEF3_OSTN'
              ? 'referent'
              : null;
          case 'objectState':
            return diagram.notation === 'IDEF3_OSTN' ? 'objectState' : null;
          case 'orgUnit':
            return diagram.notation === 'ORG_CHART' ? 'orgUnit' : null;
          case 'note':
            return 'note';
          default:
            return null;
        }
      })();

      if (!createKind) return;

      const sz = defaultNodeSize(createKind);
      const others = diagram.nodes
        .map((n) => doc.presentation.nodes[n.id]?.bounds)
        .filter((r): r is Rect => Boolean(r));
      const desired: Rect = {
        x: Math.round(pos.x - sz.width / 2),
        y: Math.round(pos.y - sz.height / 2),
        width: sz.width,
        height: sz.height,
      };
      const placed = findNonOverlappingRect(desired, others, KIT_DIAGRAM_RECT, 18);
      const newNodeId = nodeIdSchema.parse(ids.nextId('node'));
      const newConcepts = [];
      let newNode: Node;

      if (createKind === 'external' || createKind === 'store') {
        const cId = conceptIdSchema.parse(ids.nextId('con'));
        const defaultName =
          createKind === 'external'
            ? locale === 'ru'
              ? 'Внешняя ссылка'
              : 'External Ref'
            : locale === 'ru'
              ? 'Хранилище данных'
              : 'Data Store';
        newConcepts.push({ id: cId, kind: createKind, name: defaultName, definition: '' });
        newNode = { id: newNodeId, kind: createKind, concept: cId };
      } else if (createKind === 'uow') {
        newNode = {
          id: newNodeId,
          kind: 'uow',
          name: locale === 'ru' ? 'Новая работа (UOW)' : 'New Unit of Work',
          context: '',
          elaboration: '',
        };
      } else if (createKind === 'referent') {
        newNode = {
          id: newNodeId,
          kind: 'referent',
          name: locale === 'ru' ? 'Референт' : 'Referent',
          referentType: 'uow',
          target: { diagram: diagramId },
        };
      } else if (createKind === 'objectState') {
        newNode = {
          id: newNodeId,
          kind: 'objectState',
          name: locale === 'ru' ? 'Новое состояние' : 'New State',
          stateCode: `S${diagram.nodes.filter((n) => n.kind === 'objectState').length + 1}`,
        };
      } else if (createKind === 'orgUnit') {
        newNode = {
          id: newNodeId,
          kind: 'orgUnit',
          name: locale === 'ru' ? 'Новое подразделение' : 'New Org Unit',
        };
      } else if (createKind === 'note') {
        newNode = {
          id: newNodeId,
          kind: 'note',
          text: locale === 'ru' ? 'Пояснение' : 'Annotation',
        };
      } else if (createKind === 'process') {
        newNode = {
          id: newNodeId,
          kind: 'process',
          name: locale === 'ru' ? 'Новый процесс' : 'New Process',
        };
      } else {
        newNode = {
          id: newNodeId,
          kind: 'activity',
          name: locale === 'ru' ? 'Новая работа' : 'New Activity',
        };
      }

      const createRes = store.getState().dispatchCommand({
        kind: 'createNode',
        diagram: diagramId,
        node: newNode,
        bounds: placed,
        newConcepts,
      });
      if (!createRes.ok) {
        store.getState().setLastError(formatEditError(createRes.error, locale));
        return;
      }
      store.getState().setSelection(diagramId, [asEntityId(newNodeId)]);
      store.getState().setActiveTool('select');
    },
    [activeTool, diagram, diagramId, doc.presentation.nodes, ids, locale, rf, spacePanning, store],
  );

  const handleConnect = useCallback(
    (conn: Connection) => {
      if (!diagram || !conn.source || !conn.target) return;

      const resolveFlowEndpoint = (
        flowId: string,
        handleId: string | null | undefined,
        fallbackSide: Side,
      ): Endpoint | null => {
        if (diagram.nodes.some((n) => n.id === flowId)) {
          return { node: flowId as NodeId, side: parseSideFromHandle(handleId, fallbackSide) };
        }
        if (diagram.boundaries.some((b) => b.id === flowId)) {
          return { boundary: flowId as BoundaryId };
        }
        if (diagram.networks.some((net) => net.vertices.some((v) => v.id === flowId))) {
          return { vertex: flowId as VertexId };
        }
        return null;
      };

      const fromEp = resolveFlowEndpoint(conn.source, conn.sourceHandle, 'right');
      const toEp = resolveFlowEndpoint(conn.target, conn.targetHandle, 'left');
      if (!fromEp || !toEp) return;

      const relId = relationIdSchema.parse(ids.nextId('rel'));
      const fromEndId = endIdSchema.parse(ids.nextId('end'));
      const toEndId = endIdSchema.parse(ids.nextId('end'));

      let connRes: ReturnType<ReturnType<typeof store.getState>['dispatchCommand']> = { ok: true };
      if (diagram.notation === 'IDEF0' || diagram.notation === 'FEO') {
        const cId = conceptIdSchema.parse(ids.nextId('con'));
        const netId = networkIdSchema.parse(ids.nextId('net'));
        const name = locale === 'ru' ? 'Новая стрелка' : 'New Arrow';
        const relation: Relation = {
          id: relId,
          kind: 'segment',
          network: netId,
          concept: cId,
          from: { id: fromEndId, at: fromEp, order: 0 },
          to: { id: toEndId, at: toEp, order: 0 },
        };
        connRes = store.getState().dispatchCommand({
          kind: 'connect',
          diagram: diagramId,
          relation,
          newConcepts: [{ id: cId, kind: 'flow', name, definition: '', parts: [] }],
          newNetworks: [{ id: netId, vertices: [] }],
        });
      } else if (diagram.notation === 'DFD') {
        const cId = conceptIdSchema.parse(ids.nextId('con'));
        const name = locale === 'ru' ? 'Поток данных' : 'Data Flow';
        connRes = store.getState().dispatchCommand({
          kind: 'connect',
          diagram: diagramId,
          relation: {
            id: relId,
            kind: 'dataFlow',
            concept: cId,
            arrowHead: 'single',
            from: { id: fromEndId, at: fromEp, order: 0 },
            to: { id: toEndId, at: toEp, order: 0 },
          },
          newConcepts: [{ id: cId, kind: 'flow', name, definition: '', parts: [] }],
          newNetworks: [],
        });
      } else if (diagram.notation === 'IDEF3' || diagram.notation === 'IDEF3_OSTN') {
        const linkKind: 'precedence' | 'relational' | 'objectFlow' | 'stateTransition' =
          diagram.notation === 'IDEF3_OSTN'
            ? activeTool === 'relational'
              ? 'relational'
              : 'stateTransition'
            : activeTool === 'relational'
              ? 'relational'
              : activeTool === 'objectFlow'
                ? 'objectFlow'
                : 'precedence';
        connRes = store.getState().dispatchCommand({
          kind: 'connect',
          diagram: diagramId,
          relation: {
            id: relId,
            kind: linkKind,
            label: '',
            from: { id: fromEndId, at: fromEp, order: 0 },
            to: { id: toEndId, at: toEp, order: 0 },
          },
          newConcepts: [],
          newNetworks: [],
        });
      }
      if (!connRes.ok) {
        store.getState().setLastError(formatEditError(connRes.error, locale));
        return;
      }
      store.getState().setSelection(diagramId, [asEntityId(relId)]);
    },
    [activeTool, diagram, diagramId, ids, locale, store],
  );

  const commitArrowFromSnaps = useCallback(
    (start: SnapTarget, end: SnapTarget) => {
      if (!diagram) return;
      if (
        start.kind === 'nodeSide' &&
        end.kind === 'nodeSide' &&
        start.nodeId === end.nodeId &&
        start.side === end.side
      ) {
        return;
      }
      if (start.kind === 'boundary' && end.kind === 'boundary' && start.boundaryId === end.boundaryId) {
        return;
      }
      if (start.kind === 'vertex' && end.kind === 'vertex' && start.vertexId === end.vertexId) {
        return;
      }
      if (start.kind === 'segment' && end.kind === 'segment') return;
      if (start.kind === 'border' && end.kind === 'border') return;

      const isChildIdef0 = diagram.notation === 'IDEF0' && diagram.id !== model.root;
      const borderOffsets: Record<Side, number> = {
        left: diagram.boundaries.filter((b) => b.side === 'left').length,
        top: diagram.boundaries.filter((b) => b.side === 'top').length,
        right: diagram.boundaries.filter((b) => b.side === 'right').length,
        bottom: diagram.boundaries.filter((b) => b.side === 'bottom').length,
      };

      const resolveSnapEndpoint = (
        snap: SnapTarget,
        conceptId: ConceptId,
      ): {
        ep: Endpoint;
        offset?: number;
        newBoundary?: { boundary: Boundary; anchor: Point };
      } | null => {
        if (snap.kind === 'nodeSide') {
          return { ep: { node: snap.nodeId, side: snap.side }, offset: snap.offset };
        }
        if (snap.kind === 'boundary') {
          return { ep: { boundary: snap.boundaryId } };
        }
        if (snap.kind === 'vertex') {
          return { ep: { vertex: snap.vertexId } };
        }
        if (snap.kind === 'border') {
          const bId = boundaryIdSchema.parse(ids.nextId('bnd'));
          const order = borderOffsets[snap.side];
          borderOffsets[snap.side] += 1;
          return {
            ep: { boundary: bId },
            newBoundary: {
              boundary: {
                id: bId,
                side: snap.side,
                order,
                concept: conceptId,
                origin: 'authored',
                ...(isChildIdef0 ? { tunnelAbove: true } : {}),
              },
              anchor: snap.point,
            },
          };
        }
        return null;
      };

      const showRenameAtMidpoint = (
        relationId: RelationId,
        conceptId: ConceptId | null,
        isLinkLabel: boolean,
        initialValue: string,
      ) => {
        const rect = wrapperRef.current?.getBoundingClientRect();
        const midFlow = {
          x: (start.point.x + end.point.x) / 2,
          y: (start.point.y + end.point.y) / 2,
        };
        const screenPt = rf.flowToScreenPosition(midFlow);
        setInlineArrowRename({
          diagramId,
          relationId,
          conceptId,
          isLinkLabel,
          screenPos: {
            x: Math.max(12, Math.min((rect?.width ?? 800) - 220, screenPt.x - (rect?.left ?? 0) - 90)),
            y: Math.max(12, Math.min((rect?.height ?? 500) - 70, screenPt.y - (rect?.top ?? 0) - 28)),
          },
          value: initialValue,
        });
      };

      // Case A: Branch from an existing IDEF0 segment
      if (start.kind === 'segment') {
        const trunk = diagram.relations.find((r) => r.id === start.relationId);
        if (!trunk || trunk.kind !== 'segment') return;
        const endResolved = resolveSnapEndpoint(end, trunk.concept);
        if (!endResolved) return;
        const newRelId = relationIdSchema.parse(ids.nextId('rel'));
        const newToEndId = endIdSchema.parse(ids.nextId('end'));
        const armToEndId = `${newToEndId}:c`.slice(0, 128) as EndId;
        const endOffsets: Record<EndId, number> = {};
        if (typeof endResolved.offset === 'number') {
          endOffsets[armToEndId] = endResolved.offset;
        }
        const res = store.getState().dispatchCommand({
          kind: 'splitSegment',
          diagram: diagramId,
          relation: trunk.id,
          vertexKind: 'branch',
          newVertexId: vertexIdSchema.parse(ids.nextId('vtx')),
          vertexPosition: start.point,
          newRelationId: newRelId,
          newFromEndId: endIdSchema.parse(ids.nextId('end')),
          newToEndId,
          newEnd: endResolved.ep,
          newBoundaries: endResolved.newBoundary ? [endResolved.newBoundary] : undefined,
          endOffsets,
        });
        if (!res.ok) {
          store.getState().setLastError(formatEditError(res.error, locale));
          return;
        }
        store.getState().setSelection(diagramId, [asEntityId(newRelId)]);
        showRenameAtMidpoint(newRelId, trunk.concept, false, conceptNames.get(trunk.concept) ?? '');
        return;
      }

      // Case B: Join onto an existing IDEF0 segment
      if (end.kind === 'segment') {
        const trunk = diagram.relations.find((r) => r.id === end.relationId);
        if (!trunk || trunk.kind !== 'segment') return;
        const startResolved = resolveSnapEndpoint(start, trunk.concept);
        if (!startResolved) return;
        const newRelId = relationIdSchema.parse(ids.nextId('rel'));
        const newFromEndId = endIdSchema.parse(ids.nextId('end'));
        const armFromEndId = `${newFromEndId}:c`.slice(0, 128) as EndId;
        const endOffsets: Record<EndId, number> = {};
        if (typeof startResolved.offset === 'number') {
          endOffsets[armFromEndId] = startResolved.offset;
        }
        const res = store.getState().dispatchCommand({
          kind: 'splitSegment',
          diagram: diagramId,
          relation: trunk.id,
          vertexKind: 'join',
          newVertexId: vertexIdSchema.parse(ids.nextId('vtx')),
          vertexPosition: end.point,
          newRelationId: newRelId,
          newFromEndId,
          newToEndId: endIdSchema.parse(ids.nextId('end')),
          newEnd: startResolved.ep,
          newBoundaries: startResolved.newBoundary ? [startResolved.newBoundary] : undefined,
          endOffsets,
        });
        if (!res.ok) {
          store.getState().setLastError(formatEditError(res.error, locale));
          return;
        }
        store.getState().setSelection(diagramId, [asEntityId(newRelId)]);
        showRenameAtMidpoint(newRelId, trunk.concept, false, conceptNames.get(trunk.concept) ?? '');
        return;
      }

      // Case C: Standard connect (Box↔Box, Border↔Box, Existing Boundary/Vertex↔Box)
      const relId = relationIdSchema.parse(ids.nextId('rel'));
      const fromEndId = endIdSchema.parse(ids.nextId('end'));
      const toEndId = endIdSchema.parse(ids.nextId('end'));
      const newConceptId = conceptIdSchema.parse(ids.nextId('con'));

      const startResolved = resolveSnapEndpoint(start, newConceptId);
      const endResolved = resolveSnapEndpoint(end, newConceptId);
      if (!startResolved || !endResolved) return;

      const newBoundaries = [startResolved.newBoundary, endResolved.newBoundary].filter(
        (x): x is { boundary: Boundary; anchor: Point } => Boolean(x),
      );
      const endOffsets: Record<EndId, number> = {};
      if (typeof startResolved.offset === 'number') endOffsets[fromEndId] = startResolved.offset;
      if (typeof endResolved.offset === 'number') endOffsets[toEndId] = endResolved.offset;

      if (diagram.notation === 'IDEF0' || diagram.notation === 'FEO') {
        const netId = networkIdSchema.parse(ids.nextId('net'));
        const defaultName = locale === 'ru' ? 'Новая стрелка' : 'New Arrow';
        const role: 'icom' | 'call' =
          start.kind === 'nodeSide' && start.side === 'bottom' && end.kind === 'border'
            ? 'call'
            : 'icom';
        const res = store.getState().dispatchCommand({
          kind: 'connect',
          diagram: diagramId,
          relation: {
            id: relId,
            kind: 'segment',
            network: netId,
            concept: newConceptId,
            role,
            from: { id: fromEndId, at: startResolved.ep, order: 0 },
            to: { id: toEndId, at: endResolved.ep, order: 0 },
          },
          newConcepts: [{ id: newConceptId, kind: 'flow', name: defaultName, definition: '', parts: [] }],
          newNetworks: [{ id: netId, vertices: [] }],
          newBoundaries,
          endOffsets,
        });
        if (!res.ok) {
          store.getState().setLastError(formatEditError(res.error, locale));
          return;
        }
        store.getState().setSelection(diagramId, [asEntityId(relId)]);
        showRenameAtMidpoint(relId, newConceptId, false, '');
        return;
      }

      if (diagram.notation === 'DFD') {
        const defaultName = locale === 'ru' ? 'Поток данных' : 'Data Flow';
        const res = store.getState().dispatchCommand({
          kind: 'connect',
          diagram: diagramId,
          relation: {
            id: relId,
            kind: 'dataFlow',
            concept: newConceptId,
            arrowHead: activeTool === 'dataFlowBidirectional' ? 'double' : 'single',
            from: { id: fromEndId, at: startResolved.ep, order: 0 },
            to: { id: toEndId, at: endResolved.ep, order: 0 },
          },
          newConcepts: [{ id: newConceptId, kind: 'flow', name: defaultName, definition: '', parts: [] }],
          newNetworks: [],
          newBoundaries,
          endOffsets,
        });
        if (!res.ok) {
          store.getState().setLastError(formatEditError(res.error, locale));
          return;
        }
        store.getState().setSelection(diagramId, [asEntityId(relId)]);
        showRenameAtMidpoint(relId, newConceptId, false, '');
        return;
      }

      if (diagram.notation === 'IDEF3' || diagram.notation === 'IDEF3_OSTN') {
        const linkKind: 'precedence' | 'relational' | 'objectFlow' | 'stateTransition' =
          diagram.notation === 'IDEF3_OSTN'
            ? activeTool === 'relational'
              ? 'relational'
              : 'stateTransition'
            : activeTool === 'relational'
              ? 'relational'
              : activeTool === 'objectFlow'
                ? 'objectFlow'
                : 'precedence';
        const res = store.getState().dispatchCommand({
          kind: 'connect',
          diagram: diagramId,
          relation: {
            id: relId,
            kind: linkKind,
            label: '',
            from: { id: fromEndId, at: startResolved.ep, order: 0 },
            to: { id: toEndId, at: endResolved.ep, order: 0 },
          },
          newConcepts: [],
          newNetworks: [],
          endOffsets,
        });
        if (!res.ok) {
          store.getState().setLastError(formatEditError(res.error, locale));
          return;
        }
        store.getState().setSelection(diagramId, [asEntityId(relId)]);
        showRenameAtMidpoint(relId, null, true, '');
        return;
      }

      if (diagram.notation === 'ORG_CHART') {
        const res = store.getState().dispatchCommand({
          kind: 'connect',
          diagram: diagramId,
          relation: {
            id: relId,
            kind: 'orgLink',
            label: '',
            from: { id: fromEndId, at: startResolved.ep, order: 0 },
            to: { id: toEndId, at: endResolved.ep, order: 0 },
          },
          newConcepts: [],
          newNetworks: [],
          endOffsets,
        });
        if (!res.ok) {
          store.getState().setLastError(formatEditError(res.error, locale));
          return;
        }
        store.getState().setSelection(diagramId, [asEntityId(relId)]);
        showRenameAtMidpoint(relId, null, true, '');
      }
    },
    [activeTool, conceptNames, diagram, diagramId, ids, locale, model.root, rf, store],
  );

  const applyLiveDraggedNodes = useCallback(
    (dragged: BpwinFlowNode[]) => {
      if (!diagram || diagram.notation === 'NODE_TREE' || dragged.length === 0) return;
      const nextNodes: Record<NodeId, Rect> = {};
      const nextAnchors: Record<BoundaryId | VertexId, Point> = {};
      let hasNodes = false;
      let hasAnchors = false;

      for (const item of dragged) {
        if (item.data.entityKind === 'boundary') {
          const bId = item.id as BoundaryId;
          const side = item.data.boundarySide ?? 'left';
          nextAnchors[bId] = clampBoundaryPoint(side, {
            x: item.position.x + 12,
            y: item.position.y + 9,
          });
          hasAnchors = true;
        } else if (item.data.entityKind === 'vertex') {
          const vId = item.id as VertexId;
          nextAnchors[vId] = {
            x: Math.round(item.position.x + 6),
            y: Math.round(item.position.y + 6),
          };
          hasAnchors = true;
        } else {
          const nId = item.id as NodeId;
          const prevBounds = doc.presentation.nodes[nId]?.bounds;
          if (!prevBounds) continue;
          nextNodes[nId] = {
            x: Math.round(item.position.x),
            y: Math.round(item.position.y),
            width: Math.round(item.width ?? prevBounds.width),
            height: Math.round(item.height ?? prevBounds.height),
          };
          hasNodes = true;
        }
      }

      if (hasNodes) {
        setLiveNodeBounds((prev) => ({ ...(prev ?? {}), ...nextNodes }));
      }
      if (hasAnchors) {
        setLiveAnchors((prev) => ({ ...(prev ?? {}), ...nextAnchors }));
      }
    },
    [diagram, doc.presentation.nodes],
  );

  const commitDraggedNodes = useCallback(
    (dragged: BpwinFlowNode[]) => {
      setLiveNodeBounds(null);
      setLiveAnchors(null);
      if (!diagram || diagram.notation === 'NODE_TREE' || dragged.length === 0) return;

      const nodeBounds: Record<NodeId, Rect> = {};
      const anchors: Record<BoundaryId | VertexId, Point> = {};
      let nodeCount = 0;
      let anchorCount = 0;

      for (const item of dragged) {
        if (item.data.entityKind === 'boundary') {
          const bId = item.id as BoundaryId;
          const side = item.data.boundarySide ?? 'left';
          anchors[bId] = clampBoundaryPoint(side, {
            x: item.position.x + 12,
            y: item.position.y + 9,
          });
          anchorCount += 1;
        } else if (item.data.entityKind === 'vertex') {
          const vId = item.id as VertexId;
          anchors[vId] = {
            x: Math.round(item.position.x + 6),
            y: Math.round(item.position.y + 6),
          };
          anchorCount += 1;
        } else {
          const nId = item.id as NodeId;
          const prevBounds = doc.presentation.nodes[nId]?.bounds;
          if (!prevBounds) continue;
          nodeBounds[nId] = {
            x: Math.round(item.position.x),
            y: Math.round(item.position.y),
            width: Math.round(item.width ?? prevBounds.width),
            height: Math.round(item.height ?? prevBounds.height),
          };
          nodeCount += 1;
        }
      }

      if (anchorCount > 0) {
        store.getState().dispatchCommand({
          kind: 'moveAnchors',
          diagram: diagramId,
          anchors,
        });
      }

      if (nodeCount > 0) {
        store.getState().dispatchCommand({
          kind: 'moveNodes',
          diagram: diagramId,
          bounds: nodeBounds,
          pinMoved: true,
        });

        // Auto-assign roleId when dropped inside a Swim Lane
        if (diagram.swimLaneRoleIds && diagram.swimLaneRoleIds.length > 0) {
          const laneH = KIT_DIAGRAM_RECT.height / diagram.swimLaneRoleIds.length;
          for (const [nId, nextRect] of Object.entries(nodeBounds) as [NodeId, Rect][]) {
            const centerY = nextRect.y + nextRect.height / 2;
            const laneIdx = Math.min(
              diagram.swimLaneRoleIds.length - 1,
              Math.max(0, Math.floor((centerY - KIT_DIAGRAM_RECT.y) / laneH)),
            );
            const targetRoleId = diagram.swimLaneRoleIds[laneIdx];
            const domainNode = diagram.nodes.find((dn) => dn.id === nId);
            const prevRoleId = domainNode && 'roleId' in domainNode ? domainNode.roleId : undefined;
            if (targetRoleId && targetRoleId !== prevRoleId) {
              store.getState().dispatchCommand({
                kind: 'updateNodeRole',
                diagram: diagramId,
                node: nId,
                roleId: targetRoleId,
              });
            }
          }
        }
      }
    },
    [diagram, diagramId, doc.presentation.nodes, store],
  );

  const handleNodeDrag: OnNodeDrag<BpwinFlowNode> = useCallback(
    (_ev, node, draggedNodes) => {
      applyLiveDraggedNodes(draggedNodes.length > 0 ? draggedNodes : [node]);
    },
    [applyLiveDraggedNodes],
  );

  const handleNodeDragStop: OnNodeDrag<BpwinFlowNode> = useCallback(
    (_ev, node, draggedNodes) => {
      commitDraggedNodes(draggedNodes.length > 0 ? draggedNodes : [node]);
    },
    [commitDraggedNodes],
  );

  const handleSelectionDrag = useCallback(
    (_ev: React.MouseEvent, draggedNodes: BpwinFlowNode[]) => {
      applyLiveDraggedNodes(draggedNodes);
    },
    [applyLiveDraggedNodes],
  );

  const handleSelectionDragStop = useCallback(
    (_ev: React.MouseEvent, draggedNodes: BpwinFlowNode[]) => {
      commitDraggedNodes(draggedNodes);
    },
    [commitDraggedNodes],
  );

  const handleNodesChange: OnNodesChange<BpwinFlowNode> = useCallback((changes) => {
    if (!isMarqueeRef.current) return;
    for (const ch of changes.getByType('select') as Extract<NodeChange<BpwinFlowNode>, { type: 'select' }>[]) {
      if (ch.selected) marqueeSelectedRef.current.add(ch.id);
      else marqueeSelectedRef.current.delete(ch.id);
    }
  }, []);

  const interactionCallbacks: CanvasInteractionCallbacks = useMemo(
    () => ({
      onNodeResize: (nodeId, rect) => {
        setLiveNodeBounds((prev) => ({ ...(prev ?? {}), [nodeId]: rect }));
      },
      onNodeResizeEnd: (nodeId, rect) => {
        setLiveNodeBounds(null);
        store.getState().dispatchCommand({
          kind: 'moveNodes',
          diagram: diagramId,
          bounds: { [nodeId]: rect },
          pinMoved: true,
        });
        updateNodeInternals(nodeId);
      },
    }),
    [diagramId, store, updateNodeInternals],
  );

  const handleNodeDoubleClick: NodeMouseHandler<BpwinFlowNode> = useCallback(
    (_ev, node) => {
      if (!diagram) return;
      if (diagram.notation === 'NODE_TREE') {
        const realNodeId = node.id.replace(/^nt_/, '') as NodeId;
        const targetChild = decompByNode.get(realNodeId);
        if (targetChild) {
          store.getState().openDiagramWindow(targetChild);
        }
        return;
      }
      if (node.data.entityKind === 'boundary' || node.data.entityKind === 'vertex') return;
      store.getState().setActiveDialog({
        kind: 'nodeProps',
        diagramId,
        nodeId: node.id as NodeId,
      });
    },
    [decompByNode, diagram, diagramId, store],
  );

  const handleBorderClick = useCallback(
    (side: Side, x: number, y: number) => {
      if (!diagram) return;
      if (diagram.notation === 'IDEF0' && diagram.id !== model.root) {
        store.getState().setActiveDialog({
          kind: 'borderPrompt',
          diagramId,
          side,
          x,
          y,
        });
        store.getState().setActiveTool('select');
        return;
      }
      const bId = boundaryIdSchema.parse(ids.nextId('bnd'));
      const cId = conceptIdSchema.parse(ids.nextId('con'));
      const name = locale === 'ru' ? 'Граничный поток' : 'Border Flow';
      store.getState().dispatchCommand({
        kind: 'createBoundary',
        diagram: diagramId,
        boundary: {
          id: bId,
          side,
          order: diagram.boundaries.filter((b) => b.side === side).length,
          concept: cId,
          origin: 'authored',
        },
        anchor: { x, y },
        newConcepts: [{ id: cId, kind: 'flow', name, definition: '', parts: [] }],
      });
      store.getState().setSelection(diagramId, [asEntityId(bId)]);
      store.getState().setActiveTool('select');
    },
    [diagram, diagramId, ids, locale, model.root, store],
  );

  const handleToggleNote = useCallback(
    (noteNum: number) => {
      const page = doc.presentation.pages[diagramId];
      const notes = page?.frame.notes ?? Array.from({ length: 10 }, (_, i) => ({ number: i + 1, checked: false }));
      const nextNotes = notes.map((n) =>
        n.number === noteNum ? { ...n, checked: !n.checked } : n,
      );
      store.getState().dispatchCommand({
        kind: 'updateDiagram',
        diagram: diagramId,
        patch: { frame: { notes: nextNotes } },
      });
    },
    [diagramId, doc.presentation.pages, store],
  );

  // Each MDI window owns its viewport. Only the active window drives the scale control.
  useEffect(() => store.subscribe((next, previous) => {
    if (next.activeWindowId !== diagramId) return;
    if (next.fitPageSequence !== previous.fitPageSequence) fitPage();
    const current = Math.round(rf.getZoom() * 100);
    if (previous.activeWindowId !== diagramId) {
      store.getState().setZoomPercent(current);
    } else if (next.zoomPercent !== previous.zoomPercent && next.zoomPercent !== current) {
      void rf.zoomTo(next.zoomPercent / 100);
    }
  }), [diagramId, fitPage, rf, store]);

  const handleMoveEnd: OnMoveEnd = useCallback(
    (_ev, viewport) => {
      if (store.getState().activeWindowId === diagramId) {
        store.getState().setZoomPercent(Math.round(viewport.zoom * 100));
      }
    },
    [diagramId, store],
  );

  const scrollBounds = useMemo(() => {
    let left = 0;
    let top = 0;
    let right = KIT_PAGE_WIDTH;
    let bottom = KIT_PAGE_HEIGHT;
    for (const node of flowNodes) {
      left = Math.min(left, node.position.x);
      top = Math.min(top, node.position.y);
      right = Math.max(right, node.position.x + (node.width ?? 0));
      bottom = Math.max(bottom, node.position.y + (node.height ?? 0));
    }
    return { x: left, y: top, width: right - left, height: bottom - top };
  }, [flowNodes]);

  if (!diagram) return null;

  const page = doc.presentation.pages[diagramId];
  const diagCode = codes.diagramCodes[diagramId] ?? '';

  if (diagram.notation === 'TEXT_ONLY') {
    return (
      <div
        data-testid={`canvas-${diagramId}`}
        className="w-full h-full bg-[#E5E7EB] overflow-auto p-4 flex items-start justify-center"
      >
        <div className="bg-white border-2 border-slate-800 w-full max-w-[960px] min-h-[540px] flex flex-col shadow">
          <div className="bg-[#ECE9D8] border-b border-slate-700 px-3 py-1.5 flex items-center justify-between text-xs font-semibold">
            <span>
              [{diagCode}] {diagram.title} — TEXT ONLY (Exposition)
            </span>
          </div>
          <textarea
            data-testid="text-only-editor"
            value={diagram.expositionText ?? ''}
            onChange={(e) =>
              store.getState().dispatchCommand({
                kind: 'updateExpositionText',
                diagram: diagramId,
                text: e.target.value,
              })
            }
            className="flex-1 p-4 text-sm leading-relaxed resize-none focus:outline-none"
          />
        </div>
      </div>
    );
  }

  const handleWrapperMouseMove = (ev: React.MouseEvent<HTMLDivElement>) => {
    if (!isArrowDrawTool || diagram.notation === 'NODE_TREE') {
      if (hoverSnap) setHoverSnap(null);
      return;
    }
    const flowPt = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
    setCursorFlow(flowPt);
    const snap = findArrowSnapTarget({
      flowPoint: flowPt,
      diagram,
      doc,
      routes,
      phase: pendingStart ? 'end' : 'start',
      locale,
      conceptNames,
    });
    setHoverSnap(snap);
  };

  const handleWrapperMouseDownCapture = (ev: React.MouseEvent<HTMLDivElement>) => {
    if (spacePanning || !isArrowDrawTool || diagram.notation === 'NODE_TREE' || ev.button !== 0) return;
    const targetEl = ev.target as HTMLElement | null;
    if (
      targetEl?.closest('[data-testid="inline-arrow-rename"]') ||
      targetEl?.closest('.react-flow__controls') ||
      targetEl?.closest('button') ||
      targetEl?.closest('input')
    ) {
      return;
    }
    setContextMenu(null);
    setInlineArrowRename(null);
    const flowPt = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
    setCursorFlow(flowPt);
    const snap = findArrowSnapTarget({
      flowPoint: flowPt,
      diagram,
      doc,
      routes,
      phase: pendingStart ? 'end' : 'start',
      locale,
      conceptNames,
    });
    if (!snap) return;
    ev.preventDefault();
    ev.stopPropagation();

    if (!pendingStart) {
      setPendingStartState({ diagramId, tool: activeTool, snap });
      dragStartClientRef.current = { x: ev.clientX, y: ev.clientY };
    } else {
      commitArrowFromSnaps(pendingStart, snap);
      setPendingStartState(null);
      dragStartClientRef.current = null;
    }
  };

  const handleWrapperMouseUpCapture = (ev: React.MouseEvent<HTMLDivElement>) => {
    if (spacePanning || !isArrowDrawTool || !pendingStart || !dragStartClientRef.current) return;
    const dist = Math.hypot(
      ev.clientX - dragStartClientRef.current.x,
      ev.clientY - dragStartClientRef.current.y,
    );
    dragStartClientRef.current = null;
    if (dist < 18) return;
    const flowPt = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
    const endSnap = findArrowSnapTarget({
      flowPoint: flowPt,
      diagram,
      doc,
      routes,
      phase: 'end',
      locale,
      conceptNames,
    });
    if (endSnap) {
      ev.preventDefault();
      ev.stopPropagation();
      commitArrowFromSnaps(pendingStart, endSnap);
      setPendingStartState(null);
    }
  };

  const commitInlineArrowName = () => {
    if (!activeInlineRename) return;
    const val = activeInlineRename.value.trim();
    if (val) {
      if (activeInlineRename.isLinkLabel) {
        store.getState().dispatchCommand({
          kind: 'updateRelation',
          diagram: diagramId,
          relation: activeInlineRename.relationId,
          patch: { label: val },
        });
      } else if (activeInlineRename.conceptId) {
        store.getState().dispatchCommand({
          kind: 'updateConcept',
          concept: activeInlineRename.conceptId,
          patch: { name: val },
        });
      }
    }
    setInlineArrowRename(null);
  };

  const targetFromElement = (element: Element): MenuTarget | null => {
    const edge = element.closest('[data-canvas-relation], .react-flow__edge[data-id]');
    const relationId = relationIdSchema.safeParse(edge?.getAttribute('data-canvas-relation') ?? edge?.getAttribute('data-id'));
    if (relationId.success && diagram.relations.some((relation) => relation.id === relationId.data)) {
      return { relationId: relationId.data };
    }

    const id = element.closest('.react-flow__node[data-id]')?.getAttribute('data-id');
    const nodeId = nodeIdSchema.safeParse(id);
    if (nodeId.success && diagram.nodes.some((node) => node.id === nodeId.data)) {
      return { nodeId: nodeId.data };
    }
    const boundaryId = boundaryIdSchema.safeParse(id);
    if (boundaryId.success && diagram.boundaries.some((boundary) => boundary.id === boundaryId.data)) {
      return { boundaryId: boundaryId.data };
    }
    return null;
  };

  const openContextMenu = (point: Point, from: Element) => {
    const target = targetFromElement(from);
    if (target) {
      const id = 'nodeId' in target ? target.nodeId
        : 'boundaryId' in target ? target.boundaryId : target.relationId;
      store.getState().setSelection(diagramId, [asEntityId(id)]);
    }
    const owner = from.closest('.react-flow__node, .react-flow__edge');
    const invoker = owner instanceof HTMLElement || owner instanceof SVGElement
      ? owner
      : wrapperRef.current;
    setContextMenu({ point, target, invoker });
  };

  const selectEntity = (entityId: EntityId, extend: boolean) => {
    const previous = store.getState().selection;
    const selected = extend && previous?.diagramId === diagramId ? previous.ids : [];
    store.getState().setSelection(
      diagramId,
      selected.includes(entityId) ? selected.filter((item) => item !== entityId) : [...selected, entityId],
    );
  };

  const isRu = locale === 'ru';
  const menuCommands: (CanvasMenuCommand | 'separator')[] = [];
  const target = contextMenu?.target;
  const addCommand = (id: string, ru: string, en: string, run: () => void, checked?: boolean) => {
    menuCommands.push({ id, label: isRu ? ru : en, run, checked });
  };
  const dispatch = store.getState().dispatchCommand;
  const openDialog = store.getState().setActiveDialog;

  if (contextMenu && target && 'nodeId' in target) {
    const { nodeId } = target;
    const node = diagram.nodes.find((item) => item.id === nodeId);
    const work = node?.kind === 'activity' || node?.kind === 'process' || node?.kind === 'uow';
    const properties = (initialTab?: ActivityPropertyTab) => () =>
      openDialog({ kind: 'nodeProps', diagramId, nodeId, initialTab });
    addCommand('name', 'Имя…', 'Name…', properties());
    if (work) addCommand('definition', 'Определение и примечание…', 'Definition/Note…', properties());
    addCommand('font', 'Шрифт…', 'Font…', properties('style'));
    addCommand('color', 'Цвет…', 'Color…', properties('style'));
    if (work) {
      addCommand('costs', 'Затраты…', 'Costs…', properties('abc'));
      addCommand('usage', 'Использование данных…', 'Data Usage…', properties('crud'));
      addCommand('udp', 'UDP…', 'UDP…', properties('udp'));
      if (model.roles?.length) addCommand('roles', 'Роли…', 'Roles…', properties());
      if (node?.kind === 'uow') addCommand('uow', 'Описание UOW…', 'UOW…', properties('elab'));
      menuCommands.push('separator');
      const childId = decompByNode.get(nodeId);
      if (childId) {
        addCommand('open-child', 'Перейти на дочернюю диаграмму', 'Go to Child Diagram',
          () => store.getState().openDiagramWindow(childId));
        addCommand('split-model', 'Разделить модель…', 'Split Model…', () => openDialog({ kind: 'splitMerge' }));
      } else {
        addCommand('decompose', 'Декомпозировать…', 'Decompose…', () => openDialog({ kind: 'decompose', nodeId }));
      }
      addCommand('merge-model', 'Объединить модели…', 'Merge Model…', () => openDialog({ kind: 'splitMerge' }));
    }
    menuCommands.push('separator');
    addCommand('delete', 'Удалить', 'Delete', () =>
      dispatch({ kind: 'deleteSelection', diagram: diagramId, targets: [{ node: nodeId }], descendants: 'cascade' }));
  } else if (contextMenu && target && 'boundaryId' in target) {
    const { boundaryId } = target;
    const boundary = diagram.boundaries.find((item) => item.id === boundaryId);
    addCommand('tunnel', 'Туннель', 'Tunnel', () =>
      dispatch({ kind: 'setTunnel', diagram: diagramId, target: { boundary: boundaryId }, tunneled: !boundary?.tunnelAbove }),
    Boolean(boundary?.tunnelAbove));
    addCommand('delete', 'Удалить границу', 'Delete Boundary', () =>
      dispatch({ kind: 'deleteSelection', diagram: diagramId, targets: [{ boundary: boundaryId }], descendants: 'cascade' }));
  } else if (contextMenu && target && 'relationId' in target) {
    const { relationId } = target;
    const relation = diagram.relations.find((item) => item.id === relationId);
    const isFlow = relation?.kind === 'segment' || relation?.kind === 'dataFlow';
    const properties = (initialTab?: ArrowPropertyTab) => () =>
      openDialog({ kind: 'relationProps', diagramId, relationId, initialTab });
    addCommand('name', 'Имя…', 'Name…', properties());
    if (isFlow) {
      addCommand('style', 'Стиль…', 'Style…', properties());
      addCommand('udp', 'UDP…', 'UDP…', properties('udp'));
      addCommand('arrow-data', 'Данные стрелки…', 'Arrow Data…', properties('entities'));
    }
    menuCommands.push('separator');
    const showSquiggle = Boolean(doc.presentation.relations[relationId]?.showSquiggle);
    addCommand('squiggle', 'Волнистая выноска', 'Squiggle', () =>
      dispatch({ kind: 'updateRelation', diagram: diagramId, relation: relationId, patch: { showSquiggle: !showSquiggle } }),
    showSquiggle);
    if (relation?.kind === 'segment') {
      addCommand('tunnel', 'Туннель стрелки…', 'Arrow Tunnel…', properties('tunnel'));
    }
    addCommand('delete', 'Удалить стрелку', 'Delete Arrow', () =>
      dispatch({ kind: 'deleteSelection', diagram: diagramId, targets: [{ relation: relationId }], descendants: 'cascade' }));
  } else if (contextMenu) {
    addCommand('zoom', 'Масштаб…', 'Zoom…', () => openDialog({ kind: 'zoom' }));
    addCommand('diagram', 'Свойства диаграммы…', 'Diagram Properties…', () => openDialog({ kind: 'diagramProps', diagramId }));
    addCommand('model', 'Свойства модели…', 'Model Properties…', () => openDialog({ kind: 'modelProps' }));
  }

  return (
    <div
      ref={wrapperRef}
      data-testid={`canvas-${diagramId}`}
      className={`${styles.sheet} ${
        spacePanning ? 'cursor-grab active:cursor-grabbing' : isArrowDrawTool ? 'cursor-crosshair' : ''
      }`}
      tabIndex={-1}
      onMouseMove={handleWrapperMouseMove}
      onMouseLeave={() => setHoverSnap(null)}
      onMouseDownCapture={handleWrapperMouseDownCapture}
      onMouseUpCapture={handleWrapperMouseUpCapture}
      onContextMenu={(ev) => {
        ev.preventDefault();
        if (activeInlineRename) {
          setInlineArrowRename(null);
          return;
        }
        if (pendingStart) {
          setPendingStartState(null);
          dragStartClientRef.current = null;
          return;
        }
        if (isArrowDrawTool) {
          store.getState().setActiveTool('select');
          return;
        }
        if (ev.target instanceof Element) openContextMenu({ x: ev.clientX, y: ev.clientY }, ev.target);
      }}
      onKeyDown={(ev) => {
        if (ev.defaultPrevented || isArrowDrawTool ||
            !(ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10')) ||
            !(ev.target instanceof Element) || ev.target.closest('input, textarea, select, [role=menu]')) return;
        ev.preventDefault();
        ev.stopPropagation();
        const anchor = ev.target.getBoundingClientRect();
        openContextMenu({ x: anchor.left, y: anchor.bottom }, ev.target);
      }}
    >
      {isArrowDrawTool && (
        <div
          data-testid="arrow-mode-hint"
          className="sr-only"
          role="status"
        >
          <span>
            {pendingStart
              ? locale === 'ru'
                ? `Начало: ${pendingStart.label} → кликните или перетяните к цели (ПКМ/Esc — отмена)`
                : `Start: ${pendingStart.label} → click or drag to target (RMB/Esc — cancel)`
              : locale === 'ru'
                ? 'Режим стрелки: наведите на край блока, границу рамки или стрелку (ПКМ/Esc — выход)'
                : 'Arrow tool: hover box side, KIT border, or arrow (RMB/Esc — exit)'}
          </span>
          {hoverSnap && <span>{hoverSnap.label}</span>}
        </div>
      )}

      {activeInlineRename && (
        <form
          data-testid="inline-arrow-rename"
          style={{
            position: 'absolute',
            left: activeInlineRename.screenPos.x,
            top: activeInlineRename.screenPos.y,
            zIndex: 35,
          }}
          className="bpwin-raised flex items-center gap-1 p-1"
          onSubmit={(ev) => {
            ev.preventDefault();
            commitInlineArrowName();
          }}
        >
          <input
            autoFocus
            data-testid="inline-arrow-name-input"
            value={activeInlineRename.value}
            onChange={(ev) =>
              setInlineArrowRename((prev) => (prev ? { ...prev, value: ev.target.value } : null))
            }
            onKeyDown={(ev) => {
              if (ev.key === 'Enter' && (ev.nativeEvent.isComposing || ev.nativeEvent.keyCode === 229)) {
                ev.preventDefault();
                return;
              }
              if (ev.key === 'Escape') {
                ev.stopPropagation();
                setInlineArrowRename(null);
              }
            }}
            placeholder={locale === 'ru' ? 'Имя стрелки (Enter)…' : 'Arrow name (Enter)…'}
            className="bpwin-sunken bg-white px-1.5 py-0.5 text-xs w-[170px] focus:outline-none"
          />
          <button type="submit" className="bpwin-btn px-1.5 py-0.5 text-[10px] font-semibold">
            {locale === 'ru' ? 'ОК' : 'OK'}
          </button>
        </form>
      )}

      <CanvasInteractionContext.Provider value={interactionCallbacks}>
      <ReactFlow
        style={{ width: `calc(100% - ${CANVAS_SCROLLBAR_SIZE}px)`, height: `calc(100% - ${CANVAS_SCROLLBAR_SIZE}px)` }}
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={!isArrowDrawTool && !spacePanning}
        panOnDrag={spacePanning ? [0, 1] : isArrowDrawTool ? [1] : [0, 1]}
        panOnScroll
        zoomOnScroll={false}
        zoomOnDoubleClick={false}
        elementsSelectable={!isArrowDrawTool && !spacePanning}
        selectionKeyCode="Shift"
        selectionMode={SelectionMode.Partial}
        snapToGrid={snapToGrid}
        snapGrid={[12, 12]}
        minZoom={0.25}
        maxZoom={2}
        defaultViewport={{ x: 0, y: 0, zoom: 0.7 }}
        onPaneClick={handlePaneClick}
        onConnect={handleConnect}
        onNodesChange={handleNodesChange}
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
        onSelectionDrag={handleSelectionDrag}
        onSelectionDragStop={handleSelectionDragStop}
        onSelectionStart={() => {
          isMarqueeRef.current = true;
          marqueeSelectedRef.current = new Set();
        }}
        onSelectionEnd={() => {
          isMarqueeRef.current = false;
          if (marqueeSelectedRef.current.size > 0) {
            store.getState().setSelection(
              diagramId,
              [...marqueeSelectedRef.current].map((id) => id as EntityId),
            );
          }
          marqueeSelectedRef.current = new Set();
        }}
        onNodeDoubleClick={handleNodeDoubleClick}
        onNodeClick={(ev, node) => {
          setContextMenu(null);
          if (diagram.notation === 'NODE_TREE' || isArrowDrawTool) return;
          if (activeTool === 'tunnel' && node.data.entityKind === 'boundary') {
            const b = diagram.boundaries.find((x) => x.id === node.id);
            store.getState().dispatchCommand({
              kind: 'setTunnel',
              diagram: diagramId,
              target: { boundary: node.id as BoundaryId },
              tunneled: !b?.tunnelAbove,
            });
            return;
          }
          selectEntity(asEntityId(node.id as NodeId), ev.shiftKey || ev.ctrlKey || ev.metaKey);
        }}
        onEdgeClick={(ev, edge) => {
          setContextMenu(null);
          if (diagram.notation === 'NODE_TREE' || isArrowDrawTool) return;
          const rId = edge.id as RelationId;
          if (activeTool === 'squiggle') {
            const curr = doc.presentation.relations[rId]?.showSquiggle ?? false;
            store.getState().dispatchCommand({
              kind: 'updateRelation',
              diagram: diagramId,
              relation: rId,
              patch: { showSquiggle: !curr },
            });
            return;
          }
          if (activeTool === 'tunnel') {
            const rel = diagram.relations.find((r) => r.id === rId);
            const routeRes = routes[rId];
            if (rel) {
              let useFrom = true;
              if (routeRes && routeRes.ok && routeRes.value.length >= 2) {
                const clickPt = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
                const pts = routeRes.value;
                const dStart = Math.hypot(clickPt.x - pts[0]!.x, clickPt.y - pts[0]!.y);
                const dEnd = Math.hypot(
                  clickPt.x - pts[pts.length - 1]!.x,
                  clickPt.y - pts[pts.length - 1]!.y,
                );
                useFrom = dStart <= dEnd;
              }
              const targetEnd = useFrom ? rel.from : rel.to;
              if ('boundary' in targetEnd.at) {
                const b = diagram.boundaries.find((x) => x.id === (targetEnd.at as { boundary: BoundaryId }).boundary);
                store.getState().dispatchCommand({
                  kind: 'setTunnel',
                  diagram: diagramId,
                  target: { boundary: (targetEnd.at as { boundary: BoundaryId }).boundary },
                  tunneled: !b?.tunnelAbove,
                });
              } else {
                store.getState().dispatchCommand({
                  kind: 'setTunnel',
                  diagram: diagramId,
                  target: { end: targetEnd.id },
                  tunneled: !targetEnd.tunnelBelow,
                });
              }
            }
            return;
          }
          selectEntity(asEntityId(rId), ev.shiftKey || ev.ctrlKey || ev.metaKey);
        }}
        onEdgeDoubleClick={(_ev, edge) => {
          if (diagram.notation === 'NODE_TREE') return;
          store.getState().setActiveDialog({
            kind: 'relationProps',
            diagramId,
            relationId: edge.id as RelationId,
          });
        }}
        onMoveEnd={handleMoveEnd}
      >
        <KitFrameOverlay
          diagram={diagram}
          diagCode={diagCode}
          modelTitle={model.title}
          modelAuthor={model.author}
          updatedAt={doc.meta.updatedAt}
          revision={doc.revision}
          page={page}
          borderToolActive={activeTool === 'borderArrow'}
          arrowToolActive={isArrowDrawTool}
          onBorderClick={handleBorderClick}
          onToggleNote={handleToggleNote}
        />
        <SwimLaneOverlay swimLaneRoleIds={diagram.swimLaneRoleIds} roles={model.roles} />
        <ArrowDrawOverlay
          active={isArrowDrawTool}
          cursorFlow={cursorFlow}
          hoverSnap={hoverSnap}
          pendingStart={pendingStart}
        />
        {showGrid && <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#CBD5E1" />}
      </ReactFlow>

      <CanvasScrollbars bounds={scrollBounds} locale={locale} />
      </CanvasInteractionContext.Provider>
      {contextMenu && menuCommands.length > 0 && (
        <CanvasContextMenu
          point={contextMenu.point}
          invoker={contextMenu.invoker}
          label={isRu ? 'Контекстное меню диаграммы' : 'Diagram context menu'}
          commands={menuCommands}
          onClose={closeContextMenu}
        />
      )}
    </div>
  );
}

export function BpwinDiagramCanvas({ diagramId }: { diagramId: DiagramId }) {
  return (
    <ReactFlowProvider>
      <BpwinCanvasInner diagramId={diagramId} />
    </ReactFlowProvider>
  );
}
