import { migrateAndParseDocumentShape, type EnvelopeHeaderError } from '../schema/migrations';
import type { EntityId, EndId } from "../schema/common/identity.ts";
import type { BoundaryBinding, Decomposition, Target } from "../schema/process/decomposition.ts";
import type { Diagram, End, Node, Relation, Side } from "../schema/process/diagram.ts";
import type { ProcessModel, ProjectDocument } from "../schema/project.ts";
import type { Result } from "../ports/result.ts";

export type StructureIssue = {
  code:
    | "duplicateId" | "missingReference" | "wrongOwner" | "conceptCycle"
    | "invalidModelCount" | "invalidHierarchy" | "invalidBinding" | "missingBounds";
  subject: string;
};

const nodeKinds: Record<Diagram["notation"], readonly Node["kind"][]> = {
  IDEF0: ["activity"],
  DFD: ["process", "external", "store"],
  IDEF3: ["uow", "junction", "referent"],
};
const relationKinds: Record<Diagram["notation"], readonly Relation["kind"][]> = {
  IDEF0: ["segment"],
  DFD: ["dataFlow"],
  IDEF3: ["precedence", "relational", "objectFlow"],
};
const childNotations: Record<Decomposition["policy"], Diagram["notation"]> = {
  icom: "IDEF0", toDfd: "DFD", toIdef3: "IDEF3", balance: "DFD", scenario: "IDEF3",
};
const parentKinds: Record<Decomposition["policy"], Node["kind"]> = {
  icom: "activity", toDfd: "activity", toIdef3: "activity", balance: "process", scenario: "uow",
};
const icomRoles: Record<Side, BoundaryBinding["role"]> = {
  left: "I", top: "C", right: "O", bottom: "M",
};

function* ownedIds(document: ProjectDocument): Generator<EntityId> {
  yield document.id;
  for (const model of document.models) {
    yield model.id;
    for (const concept of model.dictionary) yield concept.id;
    for (const decomposition of model.decompositions) {
      yield decomposition.id;
      for (const binding of decomposition.bindings) yield binding.id;
    }
    for (const diagram of model.diagrams) {
      yield diagram.id;
      for (const node of diagram.nodes) yield node.id;
      for (const relation of diagram.relations) {
        yield relation.id;
        yield relation.from.id;
        yield relation.to.id;
      }
      for (const boundary of diagram.boundaries) yield boundary.id;
      for (const network of diagram.networks) {
        yield network.id;
        for (const vertex of network.vertices) yield vertex.id;
      }
    }
  }
}

function byId<T extends { id: string }>(entries: readonly T[]) {
  return new Map<string, T>(entries.map((entry) => [entry.id, entry]));
}

function indexDiagram(diagram: Diagram) {
  const vertexNetworks = new Map<string, string>();
  const ends = new Map<string, { end: End; direction: "from" | "to" }>();
  for (const network of diagram.networks) {
    for (const vertex of network.vertices) vertexNetworks.set(vertex.id, network.id);
  }
  for (const { from, to } of diagram.relations) {
    ends.set(from.id, { end: from, direction: "from" });
    ends.set(to.id, { end: to, direction: "to" });
  }
  return {
    diagram,
    nodes: byId(diagram.nodes),
    boundaries: byId(diagram.boundaries),
    networks: byId(diagram.networks),
    vertexNetworks,
    ends,
  };
}

type DiagramIndex = ReturnType<typeof indexDiagram>;

function indexModel(model: ProcessModel) {
  const nodes = new Map<string, { node: Node; owner: DiagramIndex }>();
  const diagrams = new Map<string, DiagramIndex>();
  for (const diagram of model.diagrams) {
    const owner = indexDiagram(diagram);
    diagrams.set(diagram.id, owner);
    for (const node of diagram.nodes) nodes.set(node.id, { node, owner });
  }
  return { nodes, diagrams, concepts: byId(model.dictionary) };
}

type ModelIndex = ReturnType<typeof indexModel>;

function checkDictionary(index: ModelIndex): StructureIssue | undefined {
  const incoming = new Map<string, number>();
  for (const id of index.concepts.keys()) incoming.set(id, 0);

  for (const concept of index.concepts.values()) {
    if (concept.kind !== "flow") continue;
    for (const part of concept.parts) {
      const referenced = index.concepts.get(part);
      if (!referenced) return { code: "missingReference", subject: part };
      if (referenced.kind !== "flow") return { code: "wrongOwner", subject: part };
      incoming.set(part, (incoming.get(part) ?? 0) + 1);
    }
  }

  const ready = [...index.concepts.values()].filter(({ id }) => incoming.get(id) === 0);
  for (const concept of ready) {
    incoming.delete(concept.id);
    if (concept.kind !== "flow") continue;
    for (const part of concept.parts) {
      const remaining = (incoming.get(part) ?? 0) - 1;
      incoming.set(part, remaining);
      const referenced = index.concepts.get(part);
      if (remaining === 0 && referenced) ready.push(referenced);
    }
  }

  for (const id of incoming.keys()) return { code: "conceptCycle", subject: id };
}

function checkConcept(
  index: ModelIndex,
  id: string,
  kind: "flow" | "external" | "store",
): StructureIssue | undefined {
  const concept = index.concepts.get(id);
  if (!concept) return { code: "missingReference", subject: id };
  if (concept.kind !== kind) return { code: "wrongOwner", subject: id };
}

function checkEnd(
  owner: DiagramIndex, relation: Relation, end: End,
): StructureIssue | undefined {
  const { at } = end;
  if (end.tunnelBelow && !(owner.diagram.notation === "IDEF0" && "node" in at)) {
    return { code: "wrongOwner", subject: end.id };
  }
  if ("node" in at) {
    if (!owner.nodes.has(at.node)) return { code: "missingReference", subject: at.node };
  } else if ("boundary" in at) {
    if (!owner.boundaries.has(at.boundary)) return { code: "missingReference", subject: at.boundary };
  } else {
    const network = owner.vertexNetworks.get(at.vertex);
    if (!network) return { code: "missingReference", subject: at.vertex };
    if (relation.kind !== "segment" || relation.network !== network) {
      return { code: "wrongOwner", subject: at.vertex };
    }
  }
}

function checkDiagram(index: ModelIndex, owner: DiagramIndex, isRoot: boolean): StructureIssue | undefined {
  const { diagram } = owner;
  const { notation } = diagram;
  if (notation !== "IDEF0" && diagram.networks.length > 0) {
    return { code: "wrongOwner", subject: diagram.id };
  }
  if (notation === "IDEF3" && diagram.boundaries.length > 0) {
    return { code: "wrongOwner", subject: diagram.id };
  }

  for (const node of diagram.nodes) {
    if (!nodeKinds[notation].includes(node.kind)) return { code: "wrongOwner", subject: node.id };
    if (node.kind === "store" || node.kind === "external") {
      const issue = checkConcept(index, node.concept, node.kind);
      if (issue) return issue;
    }
    if (node.kind === "referent") {
      if ("node" in node.target && !index.nodes.has(node.target.node)) {
        return { code: "missingReference", subject: node.target.node };
      }
      if ("diagram" in node.target && !index.diagrams.has(node.target.diagram)) {
        return { code: "missingReference", subject: node.target.diagram };
      }
    }
  }

  for (const boundary of diagram.boundaries) {
    if (boundary.tunnelAbove && (notation !== "IDEF0" || isRoot)) {
      return { code: "wrongOwner", subject: boundary.id };
    }
    const issue = checkConcept(index, boundary.concept, "flow");
    if (issue) return issue;
  }

  for (const relation of diagram.relations) {
    if (!relationKinds[notation].includes(relation.kind)) {
      return { code: "wrongOwner", subject: relation.id };
    }
    if (relation.kind === "segment" && !owner.networks.has(relation.network)) {
      return { code: "missingReference", subject: relation.network };
    }
    if ("concept" in relation) {
      const issue = checkConcept(index, relation.concept, "flow");
      if (issue) return issue;
    }
    const issue = checkEnd(owner, relation, relation.from) ?? checkEnd(owner, relation, relation.to);
    if (issue) return issue;
  }
}

function checkTarget(
  child: DiagramIndex, policy: Decomposition["policy"], target: Target,
): StructureIssue | undefined {
  if ("boundary" in target) {
    if (!child.boundaries.has(target.boundary)) return { code: "missingReference", subject: target.boundary };
    if (policy === "scenario" || policy === "toIdef3") {
      return { code: "wrongOwner", subject: target.boundary };
    }
    return;
  }

  const node = child.nodes.get(target.node);
  if (!node) return { code: "missingReference", subject: target.node };
  if (policy !== "toIdef3" && !(policy === "toDfd" && (node.kind === "external" || node.kind === "store"))) {
    return { code: "wrongOwner", subject: target.node };
  }
}

function checkBindings(
  decomposition: Decomposition, parent: DiagramIndex, child: DiagramIndex,
): StructureIssue | undefined {
  const usedEnds = new Set<EndId>();
  for (const binding of decomposition.bindings) {
    if (binding.state !== "orphan") {
      const incidence = parent.ends.get(binding.parent);
      if (!incidence) return { code: "missingReference", subject: binding.parent };
      const { end, direction } = incidence;
      if (!("node" in end.at) || end.at.node !== decomposition.parentNode) {
        return { code: "wrongOwner", subject: binding.parent };
      }
      const role = parent.diagram.notation === "IDEF0"
        ? icomRoles[end.at.side]
        : direction === "to" ? "in" : "out";
      if (
        decomposition.policy === "scenario" ||
        usedEnds.has(end.id) ||
        binding.role !== role ||
        binding.order !== end.order
      ) {
        return { code: "invalidBinding", subject: binding.id };
      }
      usedEnds.add(end.id);
    }

    if ("targets" in binding) {
      for (const target of binding.targets) {
        const issue = checkTarget(child, decomposition.policy, target);
        if (issue) return issue;
      }
    }
  }
}

function checkHierarchy(
  model: ProcessModel, index: ModelIndex,
): StructureIssue | undefined {
  const root = index.diagrams.get(model.root);
  if (!root) return { code: "missingReference", subject: model.root };
  if (root.diagram.notation !== "IDEF0") return { code: "wrongOwner", subject: model.root };

  const decomposed = new Set<string>();
  const incoming = new Set<string>();
  const children = new Map<string, string[]>();
  for (const decomposition of model.decompositions) {
    const parent = index.nodes.get(decomposition.parentNode);
    if (!parent) return { code: "missingReference", subject: decomposition.parentNode };
    const child = index.diagrams.get(decomposition.child);
    if (!child) return { code: "missingReference", subject: decomposition.child };
    if (
      parent.node.kind !== parentKinds[decomposition.policy] ||
      child.diagram.notation !== childNotations[decomposition.policy]
    ) {
      return { code: "wrongOwner", subject: decomposition.id };
    }
    if (
      decomposition.child === model.root ||
      decomposed.has(decomposition.parentNode) ||
      incoming.has(decomposition.child)
    ) {
      return { code: "invalidHierarchy", subject: decomposition.id };
    }

    decomposed.add(decomposition.parentNode);
    incoming.add(decomposition.child);
    const siblings = children.get(parent.owner.diagram.id) ?? [];
    siblings.push(decomposition.child);
    children.set(parent.owner.diagram.id, siblings);

    const issue = checkBindings(decomposition, parent.owner, child);
    if (issue) return issue;
  }

  // With exactly one parent per non-root diagram, any unreachable component is
  // either detached or cyclic. Walking only from the root cannot enter a cycle.
  const reachable = new Set<string>();
  const remaining: string[] = [model.root];
  while (remaining.length > 0) {
    const diagram = remaining.pop();
    if (diagram === undefined) break;
    reachable.add(diagram);
    for (const child of children.get(diagram) ?? []) remaining.push(child);
  }
  for (const id of index.diagrams.keys()) {
    if (!reachable.has(id)) return { code: "invalidHierarchy", subject: id };
  }
}

function checkPresentation(
  presentation: ProjectDocument["presentation"], index: ModelIndex, ids: ReadonlySet<string>,
): StructureIssue | undefined {
  const anchors = new Set<string>();
  const ends = new Set<string>();
  const relations = new Set<string>();
  for (const owner of index.diagrams.values()) {
    for (const id of owner.boundaries.keys()) anchors.add(id);
    for (const id of owner.vertexNetworks.keys()) anchors.add(id);
    for (const id of owner.ends.keys()) ends.add(id);
    for (const relation of owner.diagram.relations) relations.add(relation.id);
  }

  const maps: [readonly string[], { has(id: string): boolean }][] = [
    [Object.keys(presentation.nodes), index.nodes],
    [Object.keys(presentation.anchors), anchors],
    [Object.keys(presentation.endOffsets), ends],
    [Object.keys(presentation.relations), relations],
    [Object.keys(presentation.styles), ids],
    [Object.keys(presentation.pages), index.diagrams],
  ];
  for (const [keys, owners] of maps) {
    for (const id of keys) {
      if (!owners.has(id)) return { code: ids.has(id) ? "wrongOwner" : "missingReference", subject: id };
    }
  }

  for (const id of index.nodes.keys()) {
    if (!Object.hasOwn(presentation.nodes, id)) return { code: "missingBounds", subject: id };
  }
}

export function validateStructure(document: ProjectDocument): Result<void, StructureIssue> {
  if (document.models.length !== 1) {
    return { ok: false, error: { code: "invalidModelCount", subject: document.id } };
  }

  const ids = new Set<string>();
  for (const id of ownedIds(document)) {
    if (ids.has(id)) return { ok: false, error: { code: "duplicateId", subject: id } };
    ids.add(id);
  }

  const [model] = document.models;
  if (!model) return { ok: false, error: { code: "invalidModelCount", subject: document.id } };
  const index = indexModel(model);
  const dictionaryIssue = checkDictionary(index);
  if (dictionaryIssue) return { ok: false, error: dictionaryIssue };
  for (const owner of index.diagrams.values()) {
    const issue = checkDiagram(index, owner, owner.diagram.id === model.root);
    if (issue) return { ok: false, error: issue };
  }

  const issue = checkHierarchy(model, index) ?? checkPresentation(document.presentation, index, ids);
  return issue ? { ok: false, error: issue } : { ok: true, value: undefined };
}

/** Workbench decoder uses the same shape and reference gate as portable imports. */
export function decodeProjectDocument(raw: unknown): Result<ProjectDocument, EnvelopeHeaderError> {
  const shape = migrateAndParseDocumentShape(raw);
  if (!shape.ok) return shape;
  const checked = validateStructure(shape.value);
  return checked.ok ? { ok: true, value: shape.value } : { ok: false, error: 'invalidStructure' };
}
