import type {
  BindingId,
  BoundaryId,
  ConceptId,
  DecompositionId,
  DiagramId,
  EndId,
  EntityId,
  ModelId,
  NetworkId,
  NodeId,
  OpenId,
  ProjectId,
  RelationId,
  VertexId,
} from '../common/ids';
import type { ISODateTime, Point, Rect, Side, UInt } from '../common/primitives';
import type {
  FrameTemplate,
  KitFields,
  StylePresentation,
} from '../presentation';
import type {
  DecompositionPolicy,
  Target,
} from '../process/decomposition';
import type {
  ArrowNetwork,
  Boundary,
  Concept,
  DataUsageEntry,
  Endpoint,
  Node,
  NodeAbc,
  NodeTreeConfig,
  Relation,
  UdpValue,
  UowElaboration,
} from '../process/diagram';
import type {
  AbcSettings,
  CostCenter,
  DisplayOptions,
  EntityDef,
  ModelStatus,
  ResourceDef,
  Role,
  RoleGroup,
  UdpDefinition,
} from '../process/document';
import type { ProjectDocument } from '../project';

export type Snapshot = {
  openId: OpenId;
  projectId: ProjectId;
  modelId: ModelId;
  revision: UInt;
};

export type DeleteTarget =
  | { node: NodeId }
  | { relation: RelationId }
  | { boundary: BoundaryId }
  | { vertex: VertexId }
  | { decomposition: DecompositionId };

export type ProjectionIds = {
  decomposition: DecompositionId;
  parentEnd: EndId;
  binding?: BindingId;
  boundary?: BoundaryId;
};

export type Action =
  | {
      kind: 'createNode';
      diagram: DiagramId;
      node: Node;
      bounds: Rect;
      newConcepts: Concept[];
    }
  | {
      kind: 'connect';
      diagram: DiagramId;
      relation: Relation;
      newConcepts: Concept[];
      newNetworks: ArrowNetwork[];
      newBoundaries?: { boundary: Boundary; anchor: Point }[];
      endOffsets?: Record<EndId, number>;
    }
  | {
      kind: 'reconnect';
      diagram: DiagramId;
      end: EndId;
      at: Endpoint;
      order: UInt;
    }
  | {
      kind: 'moveNodes';
      diagram: DiagramId;
      bounds: Record<NodeId, Rect>;
      pinMoved?: boolean;
    }
  | {
      kind: 'decompose';
      parentNode: NodeId;
      decomposition: DecompositionId;
      child: DiagramId;
      title: string;
      policy: DecompositionPolicy;
      initialNodes?: { node: Node; bounds: Rect }[];
    }
  | {
      kind: 'deleteSelection';
      diagram: DiagramId;
      targets: DeleteTarget[];
      descendants: 'restrict' | 'cascade';
    }
  | {
      kind: 'deleteConcept';
      concept: ConceptId;
    }
  | {
      kind: 'updateNode';
      diagram: DiagramId;
      node: NodeId;
      patch: {
        name?: string;
        definition?: string;
        context?: string;
        elaboration?: string;
        op?: 'andAsync' | 'andSync' | 'orAsync' | 'orSync' | 'xor';
        intent?: 'in' | 'out';
        referentType?: 'uow' | 'object' | 'goto' | 'elab' | 'call';
        target?: { node: NodeId } | { diagram: DiagramId } | { unresolved: string };
        stateCode?: string;
        text?: string;
        concept?: ConceptId;
      };
    }
  | {
      kind: 'updateRelation';
      diagram: DiagramId;
      relation: RelationId;
      patch: {
        concept?: ConceptId;
        label?: string;
        role?: 'icom' | 'call';
        arrowHead?: 'single' | 'double';
        waypoints?: Point[];
        labelAt?: Point | null;
        showSquiggle?: boolean;
        squiggleAnchor?: Point | null;
      };
    }
  | {
      kind: 'createConcept';
      concept: Concept;
    }
  | {
      kind: 'updateConcept';
      concept: ConceptId;
      patch: {
        name?: string;
        definition?: string;
        parts?: ConceptId[];
      };
    }
  | {
      kind: 'updateDiagram';
      diagram: DiagramId;
      patch: {
        title?: string;
        showFrame?: boolean;
        frameTemplate?: FrameTemplate;
        frame?: Partial<KitFields>;
        nodeTreeConfig?: NodeTreeConfig;
      };
    }
  | {
      kind: 'updateModelMeta';
      patch: {
        projectTitle?: string;
        modelTitle?: string;
        purpose?: string;
        viewpoint?: string;
        author?: string;
      };
    }
  | {
      kind: 'splitSegment';
      diagram: DiagramId;
      relation: RelationId;
      vertexKind: 'branch' | 'join';
      newVertexId: VertexId;
      vertexPosition: Point;
      newRelationId: RelationId;
      newFromEndId: EndId;
      newToEndId: EndId;
      newEnd: Endpoint;
      newConcept?: ConceptId;
      newConcepts?: Concept[];
      newBoundaries?: { boundary: Boundary; anchor: Point }[];
      endOffsets?: Record<EndId, number>;
    }
  | {
      kind: 'joinNetworks';
      diagram: DiagramId;
      targetNetwork: NetworkId;
      sourceNetwork: NetworkId;
    }
  | {
      kind: 'setTunnel';
      diagram: DiagramId;
      target: { end: EndId } | { boundary: BoundaryId };
      tunneled: boolean;
    }
  | {
      kind: 'createBoundary';
      diagram: DiagramId;
      boundary: Boundary;
      anchor: Point;
      newConcepts: Concept[];
    }
  | {
      kind: 'updateBoundary';
      diagram: DiagramId;
      boundary: BoundaryId;
      patch: {
        side?: Side;
        order?: UInt;
        concept?: ConceptId;
        origin?: 'generated' | 'authored';
        anchor?: Point;
      };
    }
  | {
      kind: 'moveAnchors';
      diagram: DiagramId;
      anchors: Record<BoundaryId | VertexId, Point>;
      endOffsets?: Record<EndId, number>;
    }
  | {
      kind: 'reconcileBinding';
      decomposition: DecompositionId;
      binding: BindingId;
      decision:
        | { state: 'bound'; targets: Target[] }
        | { state: 'pending'; targets: Target[] }
        | { state: 'excluded'; reason: string };
    }
  | {
      kind: 'replaceDecomposition';
      parentNode: NodeId;
      newDecompositionId: DecompositionId;
      newChildId: DiagramId;
      title: string;
      policy: DecompositionPolicy;
    }
  | {
      kind: 'applyAutoLayout';
      diagram: DiagramId;
      bounds: Record<NodeId, Rect>;
    }
  | {
      kind: 'reorderNodes';
      diagram: DiagramId;
      order: NodeId[];
    }
  | {
      kind: 'createFeoDiagram';
      sourceDiagram: DiagramId;
      newDiagramId: DiagramId;
      title: string;
      nodeIdMap: Record<NodeId, NodeId>;
      relationIdMap: Record<RelationId, RelationId>;
      endIdMap: Record<EndId, EndId>;
      boundaryIdMap: Record<BoundaryId, BoundaryId>;
      networkIdMap: Record<NetworkId, NetworkId>;
      vertexIdMap: Record<VertexId, VertexId>;
    }
  | {
      kind: 'createNodeTreeDiagram';
      newDiagramId: DiagramId;
      title: string;
      config: NodeTreeConfig;
    }
  | {
      kind: 'updateStyle';
      target: EntityId;
      style: StylePresentation;
    }
  | {
      kind: 'pasteNodes';
      diagram: DiagramId;
      nodes: { node: Node; bounds: Rect }[];
      relations: Relation[];
      networks: ArrowNetwork[];
      newConcepts: Concept[];
    }
  | {
      kind: 'upsertCostCenter';
      costCenter: CostCenter;
    }
  | {
      kind: 'deleteCostCenter';
      id: string;
    }
  | {
      kind: 'updateAbcSettings';
      settings: AbcSettings;
    }
  | {
      kind: 'updateNodeAbc';
      diagram: DiagramId;
      node: NodeId;
      abc: NodeAbc;
    }
  | {
      kind: 'upsertRoleGroup';
      group: RoleGroup;
    }
  | {
      kind: 'upsertRole';
      role: Role;
    }
  | {
      kind: 'deleteRole';
      id: string;
    }
  | {
      kind: 'setDiagramSwimLanes';
      diagram: DiagramId;
      roleIds: string[];
    }
  | {
      kind: 'updateNodeRole';
      diagram: DiagramId;
      node: NodeId;
      roleId: string | null;
    }
  | {
      kind: 'upsertUdpDefinition';
      udp: UdpDefinition;
    }
  | {
      kind: 'deleteUdpDefinition';
      id: string;
    }
  | {
      kind: 'setEntityUdps';
      target:
        | { kind: 'model' }
        | { kind: 'node'; diagram: DiagramId; node: NodeId }
        | { kind: 'relation'; diagram: DiagramId; relation: RelationId }
        | { kind: 'concept'; concept: ConceptId };
      udps: Record<string, UdpValue>;
    }
  | {
      kind: 'updateUowElaboration';
      diagram: DiagramId;
      node: NodeId;
      details: UowElaboration;
    }
  | {
      kind: 'setDfdStyle';
      diagram: DiagramId;
      style: 'ganeSarson' | 'yourdon';
    }
  | {
      kind: 'createTextOnlyDiagram';
      newDiagramId: DiagramId;
      title: string;
      text: string;
    }
  | {
      kind: 'updateExpositionText';
      diagram: DiagramId;
      text: string;
    }
  | {
      kind: 'updateEndOffset';
      end: EndId;
      offset: number;
    }
  | {
      kind: 'mergeSubtreeModel';
      parentNode: NodeId;
      sourceDoc: ProjectDocument;
      decompositionId: DecompositionId;
      idPrefix: string;
    }
  | {
      kind: 'upsertEntity';
      entity: EntityDef;
    }
  | {
      kind: 'deleteEntity';
      entityId: string;
    }
  | {
      kind: 'upsertResource';
      resource: ResourceDef;
    }
  | {
      kind: 'deleteResource';
      resourceId: string;
    }
  | {
      kind: 'setNodeDataUsage';
      diagram: DiagramId;
      node: NodeId;
      dataUsage: DataUsageEntry[];
    }
  | {
      kind: 'setRelationEntities';
      diagram: DiagramId;
      relation: RelationId;
      entityIds: string[];
    }
  | {
      kind: 'createOrgChartDiagram';
      newDiagramId: DiagramId;
      title: string;
      units: {
        id: NodeId;
        name: string;
        roleId?: string;
        parentUnitId?: NodeId;
        linkId?: RelationId;
        fromEndId?: EndId;
        toEndId?: EndId;
        bounds: Rect;
      }[];
    }
  | {
      kind: 'updateModelExtendedMeta';
      patch: {
        status?: ModelStatus;
        scope?: string;
        timeFrame?: string;
        source?: string;
        displayOptions?: DisplayOptions;
      };
    }
  | {
      kind: 'importActivityCostsCsv';
      updates: {
        nodeId: NodeId;
        diagramId: DiagramId;
        costs: Record<string, number>;
        duration?: number;
        frequency?: number;
      }[];
    };

export type Edit = {
  base: Snapshot;
  action: Action;
  issuedAt: ISODateTime;
  projections: ProjectionIds[];
};

export type EditError =
  | { code: 'stale' | 'missing' | 'conflict' | 'invalidStructure' }
  | { code: 'inUse'; concept: ConceptId; referrers: EntityId[] };

export type Change = {
  next: ProjectDocument;
  touched: EntityId[];
  diagrams: DiagramId[];
};
