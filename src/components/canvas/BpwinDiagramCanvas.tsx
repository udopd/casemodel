'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
  type OnMoveEnd,
  type OnNodeDrag,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { computeAbcRollup } from '../../core/engine/abc-rollup';
import { findNonOverlappingRect } from '../../core/layout/bounds';
import {
  KIT_DIAGRAM_RECT,
  KIT_PAGE_HEIGHT,
  KIT_PAGE_WIDTH,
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
import { useWorkbenchRuntime, useWorkbenchSelector } from '../bpwin/WorkbenchContext';
import { ArrowDrawOverlay } from './ArrowDrawOverlay';
import { findArrowSnapTarget, type SnapTarget } from './arrow-snap';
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

function parseSideFromHandle(handleId: string | null | undefined, fallback: Side): Side {
  if (!handleId) return fallback;
  const part = handleId.split('-')[0];
  if (part === 'left' || part === 'top' || part === 'right' || part === 'bottom') {
    return part;
  }
  return fallback;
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
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const dragStartClientRef = useRef<{ x: number; y: number } | null>(null);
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
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    target: { nodeId: NodeId } | { relationId: RelationId } | { boundaryId: BoundaryId } | null;
  } | null>(null);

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

  const routes = useMemo(() => {
    if (!diagram) return {};
    if (cachedRoutes && cachedRoutes.revision === doc.revision) {
      return cachedRoutes.routes;
    }
    return routeDiagramRelations(diagram, doc.presentation);
  }, [cachedRoutes, diagram, doc.presentation, doc.revision]);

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

    for (const n of diagram.nodes) {
      const bounds = doc.presentation.nodes[n.id]?.bounds;
      if (!bounds) continue;
      const st = doc.presentation.styles[n.id];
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
        const pt = doc.presentation.anchors[v.id];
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
      const pt = doc.presentation.anchors[b.id];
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
      const relPres = doc.presentation.relations[rel.id];
      const st = doc.presentation.styles[rel.id];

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
    doc.presentation.anchors,
    doc.presentation.nodes,
    doc.presentation.relations,
    doc.presentation.styles,
    inlineEditingNodeId,
    model,
    roleMap,
    routes,
    selectedSet,
    showCrossingHops,
    showIcomCodes,
    showSquiggles,
  ]);

  // Fit full KIT page frame when diagram opens or switches notation
  useEffect(() => {
    if (!diagramNotation || diagramNotation === 'TEXT_ONLY') return;
    const raf = requestAnimationFrame(() => {
      if (diagramNotation === 'NODE_TREE') {
        void rf.fitView({ padding: 0.08 });
      } else {
        void rf.fitBounds(
          { x: 0, y: 0, width: KIT_PAGE_WIDTH, height: KIT_PAGE_HEIGHT },
          { padding: 0.04 },
        );
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [diagramId, diagramNotation, rf]);

  // Escape key behavior in Arrow mode
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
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
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeInlineRename, activeTool, isArrowDrawTool, pendingStart, store]);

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
      if (!diagram) return;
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
    [activeTool, diagram, diagramId, doc.presentation.nodes, ids, locale, rf, store],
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

  const handleNodeDragStop: OnNodeDrag<BpwinFlowNode> = useCallback(
    (_ev, node) => {
      if (!diagram || diagram.notation === 'NODE_TREE') return;
      if (node.data.entityKind === 'boundary' || node.data.entityKind === 'vertex') {
        const id = node.id as BoundaryId | VertexId;
        const offsetX = node.data.entityKind === 'boundary' ? 12 : 6;
        const offsetY = node.data.entityKind === 'boundary' ? 9 : 6;
        store.getState().dispatchCommand({
          kind: 'moveAnchors',
          diagram: diagramId,
          anchors: {
            [id]: {
              x: Math.round(node.position.x + offsetX),
              y: Math.round(node.position.y + offsetY),
            },
          },
        });
        return;
      }

      const prevBounds = doc.presentation.nodes[node.id as NodeId]?.bounds;
      if (!prevBounds) return;
      const nextRect: Rect = {
        x: Math.round(node.position.x),
        y: Math.round(node.position.y),
        width: Math.round(node.width ?? prevBounds.width),
        height: Math.round(node.height ?? prevBounds.height),
      };
      store.getState().dispatchCommand({
        kind: 'moveNodes',
        diagram: diagramId,
        bounds: { [node.id as NodeId]: nextRect },
        pinMoved: true,
      });

      // Auto-assign roleId when dropped inside a Swim Lane
      if (diagram.swimLaneRoleIds && diagram.swimLaneRoleIds.length > 0) {
        const centerY = nextRect.y + nextRect.height / 2;
        const laneH = KIT_DIAGRAM_RECT.height / diagram.swimLaneRoleIds.length;
        const laneIdx = Math.min(
          diagram.swimLaneRoleIds.length - 1,
          Math.max(0, Math.floor((centerY - KIT_DIAGRAM_RECT.y) / laneH)),
        );
        const targetRoleId = diagram.swimLaneRoleIds[laneIdx];
        if (targetRoleId) {
          store.getState().dispatchCommand({
            kind: 'updateNodeRole',
            diagram: diagramId,
            node: node.id as NodeId,
            roleId: targetRoleId,
          });
        }
      }
    },
    [diagram, diagramId, doc.presentation.nodes, store],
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

  const handleMoveEnd: OnMoveEnd = useCallback(
    (_ev, viewport) => {
      store.getState().setZoomPercent(Math.round(viewport.zoom * 100));
    },
    [store],
  );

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
    if (!isArrowDrawTool || diagram.notation === 'NODE_TREE' || ev.button !== 0) return;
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
    if (!isArrowDrawTool || !pendingStart || !dragStartClientRef.current) return;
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

  return (
    <div
      ref={wrapperRef}
      data-testid={`canvas-${diagramId}`}
      className={`relative w-full h-full bg-[#E5E7EB] ${isArrowDrawTool ? 'cursor-crosshair' : ''}`}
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
        }
      }}
    >
      {isArrowDrawTool && (
        <div
          data-testid="arrow-mode-hint"
          className="absolute top-2 left-2 z-30 bpwin-raised px-2 py-1 text-[11px] flex items-center gap-2"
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
          {pendingStart && (
            <button
              type="button"
              onClick={() => {
                setPendingStartState(null);
                dragStartClientRef.current = null;
              }}
              className="bpwin-btn px-1.5 py-0 text-[10px]"
            >
              {locale === 'ru' ? 'Сброс' : 'Reset'}
            </button>
          )}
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
          className="bpwin-raised p-1 flex items-center gap-1 shadow-md"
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
              if (ev.key === 'Escape') {
                ev.stopPropagation();
                setInlineArrowRename(null);
              }
            }}
            placeholder={locale === 'ru' ? 'Имя стрелки (Enter)…' : 'Arrow name (Enter)…'}
            className="bpwin-sunken bg-white px-1.5 py-0.5 text-xs w-[170px] focus:outline-none"
          />
          <button type="submit" className="bpwin-btn px-1.5 py-0.5 text-[10px] font-semibold">
            OK
          </button>
        </form>
      )}

      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        nodesDraggable={!isArrowDrawTool}
        panOnDrag={!isArrowDrawTool}
        elementsSelectable={!isArrowDrawTool}
        snapToGrid={snapToGrid}
        snapGrid={[12, 12]}
        minZoom={0.25}
        maxZoom={2}
        defaultViewport={{ x: 0, y: 0, zoom: 0.7 }}
        onPaneClick={handlePaneClick}
        onConnect={handleConnect}
        onNodeDragStop={handleNodeDragStop}
        onNodeDoubleClick={handleNodeDoubleClick}
        onNodeClick={(_ev, node) => {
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
          store.getState().setSelection(diagramId, [node.id as EntityId]);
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
          store.getState().setSelection(diagramId, [edge.id as EntityId]);
        }}
        onEdgeDoubleClick={(_ev, edge) => {
          if (diagram.notation === 'NODE_TREE') return;
          store.getState().setActiveDialog({
            kind: 'relationProps',
            diagramId,
            relationId: edge.id as RelationId,
          });
        }}
        onNodeContextMenu={(ev, node) => {
          ev.preventDefault();
          if (diagram.notation === 'NODE_TREE' || isArrowDrawTool) return;
          const rect = wrapperRef.current?.getBoundingClientRect();
          setContextMenu({
            x: ev.clientX - (rect?.left ?? 0),
            y: ev.clientY - (rect?.top ?? 0),
            target:
              node.data.entityKind === 'boundary'
                ? { boundaryId: node.id as BoundaryId }
                : { nodeId: node.id as NodeId },
          });
        }}
        onEdgeContextMenu={(ev, edge) => {
          ev.preventDefault();
          if (diagram.notation === 'NODE_TREE' || isArrowDrawTool) return;
          const rect = wrapperRef.current?.getBoundingClientRect();
          setContextMenu({
            x: ev.clientX - (rect?.left ?? 0),
            y: ev.clientY - (rect?.top ?? 0),
            target: { relationId: edge.id as RelationId },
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
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>

      {/* Classic BPwin Context Menu */}
      {contextMenu && contextMenu.target && (
        <div
          className="absolute z-40 bpwin-raised py-1 min-w-[190px] text-xs shadow-md"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={() => setContextMenu(null)}
        >
          {'nodeId' in contextMenu.target && (
            <>
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() =>
                  store.getState().setActiveDialog({
                    kind: 'nodeProps',
                    diagramId,
                    nodeId: (contextMenu.target as { nodeId: NodeId }).nodeId,
                  })
                }
              >
                {locale === 'ru' ? 'Свойства объекта…' : 'Properties…'}
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() =>
                  store.getState().setInlineEditingNodeId(
                    (contextMenu.target as { nodeId: NodeId }).nodeId,
                  )
                }
              >
                {locale === 'ru' ? 'Переименовать (F2)' : 'Inline Rename (F2)'}
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() =>
                  store.getState().setActiveDialog({
                    kind: 'decompose',
                    nodeId: (contextMenu.target as { nodeId: NodeId }).nodeId,
                  })
                }
              >
                {locale === 'ru' ? 'Декомпозировать…' : 'Decompose…'}
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white text-red-700"
                onClick={() =>
                  store.getState().dispatchCommand({
                    kind: 'deleteSelection',
                    diagram: diagramId,
                    targets: [{ node: (contextMenu.target as { nodeId: NodeId }).nodeId }],
                    descendants: 'cascade',
                  })
                }
              >
                {locale === 'ru' ? 'Удалить' : 'Delete'}
              </button>
            </>
          )}
          {'boundaryId' in contextMenu.target && (
            <>
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() => {
                  const bId = (contextMenu.target as { boundaryId: BoundaryId }).boundaryId;
                  const b = diagram.boundaries.find((x) => x.id === bId);
                  store.getState().dispatchCommand({
                    kind: 'setTunnel',
                    diagram: diagramId,
                    target: { boundary: bId },
                    tunneled: !b?.tunnelAbove,
                  });
                }}
              >
                {locale === 'ru' ? 'Переключить туннель ( )' : 'Toggle Tunnel ( )'}
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white text-red-700"
                onClick={() =>
                  store.getState().dispatchCommand({
                    kind: 'deleteSelection',
                    diagram: diagramId,
                    targets: [{ boundary: (contextMenu.target as { boundaryId: BoundaryId }).boundaryId }],
                    descendants: 'cascade',
                  })
                }
              >
                {locale === 'ru' ? 'Удалить границу' : 'Delete Boundary'}
              </button>
            </>
          )}
          {'relationId' in contextMenu.target && (
            <>
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() =>
                  store.getState().setActiveDialog({
                    kind: 'relationProps',
                    diagramId,
                    relationId: (contextMenu.target as { relationId: RelationId }).relationId,
                  })
                }
              >
                {locale === 'ru' ? 'Свойства стрелки…' : 'Arrow Properties…'}
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() => {
                  const rId = (contextMenu.target as { relationId: RelationId }).relationId;
                  const curr = doc.presentation.relations[rId]?.showSquiggle ?? false;
                  store.getState().dispatchCommand({
                    kind: 'updateRelation',
                    diagram: diagramId,
                    relation: rId,
                    patch: { showSquiggle: !curr },
                  });
                }}
              >
                {locale === 'ru' ? 'Волнистая выноска (Squiggle)' : 'Toggle Squiggle'}
              </button>
              {(diagram.notation === 'IDEF0' || diagram.notation === 'FEO') && (
                <button
                  type="button"
                  className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                  onClick={() => {
                    const rId = (contextMenu.target as { relationId: RelationId }).relationId;
                    const firstAct = diagram.nodes.find((n) => n.kind === 'activity');
                    if (!firstAct) return;
                    store.getState().dispatchCommand({
                      kind: 'splitSegment',
                      diagram: diagramId,
                      relation: rId,
                      vertexKind: 'branch',
                      newVertexId: vertexIdSchema.parse(ids.nextId('vtx')),
                      vertexPosition: { x: 480, y: 300 },
                      newRelationId: relationIdSchema.parse(ids.nextId('rel')),
                      newFromEndId: endIdSchema.parse(ids.nextId('end')),
                      newToEndId: endIdSchema.parse(ids.nextId('end')),
                      newEnd: { node: firstAct.id, side: 'left' },
                    });
                  }}
                >
                  {locale === 'ru' ? 'Разветвить сегмент (Branch)' : 'Split Segment (Branch)'}
                </button>
              )}
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white text-red-700"
                onClick={() =>
                  store.getState().dispatchCommand({
                    kind: 'deleteSelection',
                    diagram: diagramId,
                    targets: [{ relation: (contextMenu.target as { relationId: RelationId }).relationId }],
                    descendants: 'cascade',
                  })
                }
              >
                {locale === 'ru' ? 'Удалить стрелку' : 'Delete Arrow'}
              </button>
            </>
          )}
        </div>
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
