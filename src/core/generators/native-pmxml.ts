import { createDefaultPagePresentation, KIT_DIAGRAM_RECT } from '../layout/kit-frame';
import type { IdGeneratorPort } from '../ports/jobs';
import {
  asEntityId, bindingIdSchema, boundaryIdSchema, conceptIdSchema, decompositionIdSchema,
  diagramIdSchema, endIdSchema, modelIdSchema, networkIdSchema, nodeIdSchema,
  projectIdSchema, relationIdSchema, vertexIdSchema,
} from '../schema/common/ids';
import type { Point, Rect, Side } from '../schema/common/primitives';
import type { Decomposition } from '../schema/process/decomposition';
import type { ArrowConcept, Boundary, Diagram, End, Node, Relation } from '../schema/process/diagram';
import { modelStatusSchema } from '../schema/process/document';
import type { Presentation } from '../schema/presentation';
import type { ProjectDocument } from '../schema/project';
import { decodeProjectDocument } from '../validators/structure';
import { readXml, type XmlElement } from './native-xml';

type Segment = Extract<Relation, { kind: 'segment' }>;
type Box = { node: Node; bounds: Rect };
type DiagramData = { source: XmlElement; props: XmlElement; diagram: Diagram };

function assertNative(condition: unknown): asserts condition {
  if (!condition) throw new Error('Unsupported or invalid native PMXML');
}

function child(element: XmlElement, tag: string) {
  return element.children.find((item) => item.tag === tag);
}

function requiredChild(element: XmlElement, tag: string) {
  const found = child(element, tag);
  assertNative(found);
  return found;
}

function elems(element: XmlElement, tag: string) {
  return element.children.filter((item) => item.tag === tag);
}

function group(element: XmlElement, tag: string) {
  const container = child(element, `${tag}_Groups`);
  if (!container) return [];
  assertNative(container.children.every((item) => item.tag === tag));
  return container.children;
}

function contents(element: XmlElement, tag: string) {
  return child(element, tag)?.text ?? '';
}

function id(element: XmlElement) {
  const value = element.attrs.get('id');
  assertNative(value);
  return value;
}

function valueName(element: XmlElement, props: XmlElement) {
  return child(props, 'Name')?.text ?? element.attrs.get('Name') ?? '';
}

function lookup<T>(map: Map<string, T>, ref: string): T {
  const value = map.get(ref);
  assertNative(value !== undefined);
  return value;
}

function number(value: string) {
  assertNative(/^[-+]?[0-9]+(?:\.[0-9]+)?$/u.test(value));
  const result = Number(value);
  assertNative(Number.isFinite(result) && Math.abs(result) <= 1_000_000);
  return result;
}

function field(element: XmlElement, tag: string, key: string, attrs: string) {
  const result = elems(element, tag).find((item) => item.attrs.get(attrs) === key);
  assertNative(result);
  return number(result.text.trim());
}

function point(element: XmlElement, tag: string): Point {
  return { x: field(element, tag, 'x', 'member_name'), y: field(element, tag, 'y', 'member_name') };
}

function box(element: XmlElement, tag: string): Rect {
  const x = field(element, tag, 'left', 'member_name');
  const y = field(element, tag, 'top', 'member_name');
  const width = field(element, tag, 'right', 'member_name') - x;
  const height = field(element, tag, 'bottom', 'member_name') - y;
  assertNative(width >= 0 && height >= 0);
  return { x, y, width, height };
}

function nativeWaypoints(props: XmlElement): Point[] {
  const vertices = elems(props, 'PMVertices').map((item) => {
    const tuple = /^\((-?[0-9]+),\s*(-?[0-9]+)\)$/u.exec(item.text.trim());
    assertNative(tuple && tuple[1] && tuple[2]);
    return { index: number(item.attrs.get('index') ?? ''), x: number(tuple[1]), y: number(tuple[2]) };
  }).sort((a, b) => a.index - b.index);
  // Two coordinates start the path. Each additional leg has a control record with
  // x=0 and the direction in y. A direction record also terminates the path.
  const coordinates = vertices.filter((_, position) => position < 2 || position % 2 === 1);
  assertNative(vertices.length >= 3 && vertices.length % 2 === 1 &&
    vertices.every((member, index) => member.index === index &&
      (index < 2 || index % 2 === 1 || (member.x === 0 && member.y >= 0 && member.y <= 2))));
  return coordinates;
}

const SIDES = [
  ['left', 'PMLeftRef', 'I'],
  ['top', 'PMTopRef', 'C'],
  ['right', 'PMRightRef', 'O'],
  ['bottom', 'PMBottomRef', 'M'],
] as const;

function attachment(bounds: Rect, at: Point) {
  const closest = [
    { side: 'left', edgeDistance: Math.abs(at.x - bounds.x), offset: (at.y - bounds.y) / bounds.height },
    { side: 'top', edgeDistance: Math.abs(at.y - bounds.y), offset: (at.x - bounds.x) / bounds.width },
    { side: 'right', edgeDistance: Math.abs(at.x - bounds.x - bounds.width), offset: (at.y - bounds.y) / bounds.height },
    { side: 'bottom', edgeDistance: Math.abs(at.y - bounds.y - bounds.height), offset: (at.x - bounds.x) / bounds.width },
  ] as const;
  const chosen = [...closest].sort((a, b) => a.edgeDistance - b.edgeDistance)[0]!;
  assertNative(chosen.edgeDistance <= 2 && chosen.offset >= -0.02 && chosen.offset <= 1.02);
  return { side: chosen.side, offset: Math.min(1, Math.max(0, chosen.offset)) };
}

function tunnelFlag(props: XmlElement, tag: string) {
  const flag = contents(props, tag);
  assertNative(['', '0', '1'].includes(flag));
  return flag === '1';
}

function orderBoundary(anchors: Presentation['anchors'], a: Boundary, b: Boundary) {
  const axis = a.side === 'left' || a.side === 'right' ? 'y' : 'x';
  return anchors[a.id]![axis] - anchors[b.id]![axis];
}

function readNativeDiagram(
  info: DiagramData,
  activities: Map<string, XmlElement>,
  concepts: Map<string, ArrowConcept>,
  palette: Map<string, string>,
  presentation: Presentation,
  ids: IdGeneratorPort,
) {
  const { source, props, diagram } = info;
  assertNative(source.children.every((item) =>
    ['PMDiagramProps', 'PMBorder_Groups', 'PMTextBlock_Groups', 'PMBox_Groups',
      'PMArrowLabel_Groups', 'PMNode_Groups'].includes(item.tag)));
  assertNative(contents(props, 'PMMethodologyCode') === '0' && !contents(props, 'PMScenerio') &&
    ['', '0'].includes(contents(props, 'PMFEOFlag')) &&
    ['', '0'].includes(contents(props, 'PMSwimLaneRoleType')));

  const dimensions = point(props, 'PMActiveAreaDimension');
  assertNative(dimensions.x > 0 && dimensions.y > 0);
  const sx = KIT_DIAGRAM_RECT.width / dimensions.x;
  const sy = KIT_DIAGRAM_RECT.height / dimensions.y;
  const mapPoint = (native: Point): Point => ({
    x: KIT_DIAGRAM_RECT.x + native.x * sx,
    y: KIT_DIAGRAM_RECT.y + native.y * sy,
  });
  const mapRect = (native: Rect): Rect => ({
    ...mapPoint(native), width: native.width * sx, height: native.height * sy,
  });
  const boxes = new Map<string, Box>();
  const boxEntries = group(source, 'PMBox').map((entry) => ({
    entry, props: requiredChild(entry, 'PMBoxProps'),
  }));
  boxEntries.sort((a, b) => Number(contents(a.props, 'PMPersistentBoxNumber')) -
    Number(contents(b.props, 'PMPersistentBoxNumber')));

  for (const { entry, props: bp } of boxEntries) {
    const act = lookup(activities, contents(bp, 'PMActivityRef'));
    const ap = requiredChild(act, 'PMActivityProps');
    assertNative(contents(ap, 'PMBoxType') === '1' &&
      ['', '0'].includes(contents(bp, 'PMShapeId')));
    const bounds = box(bp, 'PMBoxCoordinates');
    assertNative(bounds.width > 0 && bounds.height > 0);
    const node: Node = {
      kind: 'activity', id: nodeIdSchema.parse(id(entry)), name: valueName(act, ap),
      definition: contents(ap, 'PMDefinitionString'),
    };
    const fillRef = contents(bp, 'PMBackgroundColorReference') || contents(ap, 'PMBackgroundColorReference');
    const fill = palette.get(fillRef);
    if (fill) presentation.styles[asEntityId(node.id)] = { fill };
    diagram.nodes.push(node);
    presentation.nodes[node.id] = { bounds: mapRect(bounds), pinned: false };
    boxes.set(id(entry), { node, bounds });
  }
  for (const entry of group(source, 'PMTextBlock')) {
    const tp = requiredChild(entry, 'PMTextBlockProps');
    const node = { kind: 'note', id: nodeIdSchema.parse(id(entry)), text: contents(tp, 'PMTextString') } as const;
    const bounds = box(tp, 'PMTextBoundingBox');
    assertNative(bounds.width > 0 && bounds.height > 0);
    diagram.nodes.push(node);
    presentation.nodes[node.id] = { bounds: mapRect(bounds), pinned: false };
  }

  const borders = new Map<string, Side>();
  for (const [side, tag] of SIDES) {
    const legacyId = contents(props, tag);
    if (legacyId) borders.set(legacyId, side);
  }
  assertNative(group(source, 'PMBorder').every((border) => borders.has(id(border))));
  const nativeVertices = new Map(group(source, 'PMNode').map((node) =>
    [id(node), point(requiredChild(node, 'PMNodeProps'), 'PMPointLocation')] as const));
  const vertexUsage = new Set<string>();

  for (const label of group(source, 'PMArrowLabel')) {
    const lp = requiredChild(label, 'PMArrowLabelProps');
    assertNative(!contents(lp, 'PMIsASwimLaneFlag') || contents(lp, 'PMIsASwimLaneFlag') === '0');
    const rawConcept = contents(lp, 'PMArrowRef');
    let concept = concepts.get(rawConcept);
    if (rawConcept) assertNative(concept);
    if (!concept) {
      concept = { id: conceptIdSchema.parse(ids.nextId('concept')), kind: 'flow', name: '', definition: '', parts: [] };
      concepts.set(id(label), concept);
    }

    const network = { id: networkIdSchema.parse(id(label)), vertices: [] } as Diagram['networks'][number];
    const vertices = new Map<string, { incoming: number; outgoing: number }>();
    const segments = group(label, 'PMArrowSegment').map((entry) => {
      const sp = requiredChild(entry, 'PMArrowSegmentProps');
      const from = contents(sp, 'PMSourceConnectionRef');
      const to = contents(sp, 'PMSinkConnectionRef');
      for (const [ref, direction] of [[from, 'outgoing'], [to, 'incoming']] as const) {
        if (!nativeVertices.has(ref)) continue;
        const counts = vertices.get(ref) ?? { incoming: 0, outgoing: 0 };
        counts[direction] += 1;
        vertices.set(ref, counts);
      }
      const points = nativeWaypoints(sp);
      return { sp, from, to, points, id: relationIdSchema.parse(id(entry)) };
    });
    for (const [ref, counts] of vertices) {
      assertNative(!vertexUsage.has(ref));
      vertexUsage.add(ref);
      const vertex = vertexIdSchema.parse(ref);
      network.vertices.push({ id: vertex, kind: counts.incoming > counts.outgoing ? 'join' : 'branch' });
      presentation.anchors[vertex] = mapPoint(lookup(nativeVertices, ref));
    }

    const addEnd = (ref: string, at: Point, tunnel: boolean): End => {
      const endId = endIdSchema.parse(ids.nextId('end'));
      const occurrence = boxes.get(ref);
      if (occurrence) {
        const { side, offset } = attachment(occurrence.bounds, at);
        presentation.endOffsets[endId] = offset;
        return { id: endId, order: 0, at: { node: occurrence.node.id, side }, tunnelBelow: tunnel || undefined };
      }
      const side = borders.get(ref);
      if (side) {
        const boundary = boundaryIdSchema.parse(ids.nextId('boundary'));
        const mapped = mapPoint(at);
        if (side === 'left' || side === 'right') mapped.x = KIT_DIAGRAM_RECT.x +
          (side === 'right' ? KIT_DIAGRAM_RECT.width : 0);
        else mapped.y = KIT_DIAGRAM_RECT.y + (side === 'bottom' ? KIT_DIAGRAM_RECT.height : 0);
        diagram.boundaries.push({ id: boundary, side, order: 0, concept: concept.id, origin: 'authored', tunnelAbove: tunnel || undefined });
        presentation.anchors[boundary] = mapped;
        return { id: endId, order: 0, at: { boundary } };
      }
      assertNative(vertices.has(ref) && !tunnel);
      return { id: endId, order: 0, at: { vertex: vertexIdSchema.parse(ref) } };
    };
    const labelBounds = box(lp, 'PMTextBoundingBox');
    const labelAt = labelBounds.width && labelBounds.height
      ? mapPoint({ x: labelBounds.x + labelBounds.width / 2, y: labelBounds.y + labelBounds.height / 2 })
      : undefined;
    let placedLabel = false;
    for (const seg of segments) {
      assertNative(['', '0'].includes(contents(seg.sp, 'PMArrowDrawingStyleFlag')));
      const from = addEnd(seg.from, seg.points[0]!, tunnelFlag(seg.sp, 'PMSourceTunnelStyleFlag'));
      const to = addEnd(seg.to, seg.points.at(-1)!, tunnelFlag(seg.sp, 'PMSinkTunnelStyleFlag'));
      const style = { lineWidth: number(contents(seg.sp, 'PMLineWidth') || '1') };
      assertNative(style.lineWidth > 0);
      presentation.styles[asEntityId(seg.id)] = style;
      const labelPosition: Point | undefined = placedLabel ? undefined : labelAt;
      placedLabel ||= Boolean(labelPosition);
      presentation.relations[seg.id] = {
        waypoints: seg.points.slice(1, -1).map(mapPoint),
        labelAt: labelPosition,
        showSquiggle: Boolean(labelPosition) && !['', '0'].includes(contents(lp, 'PMDrawSquiggleFlag')),
      };
      diagram.relations.push({
        id: seg.id, kind: 'segment', network: network.id, concept: concept.id, from, to,
        role: 'node' in from.at && from.at.side === 'bottom' ? 'call' : undefined,
      });
    }
    if (segments.length) diagram.networks.push(network);
  }
  assertNative(vertexUsage.size === nativeVertices.size);
  for (const [side] of SIDES) {
    diagram.boundaries.filter((boundary) => boundary.side === side)
      .sort((a, b) => orderBoundary(presentation.anchors, a, b))
      .forEach((boundary, index) => { boundary.order = index; });
  }
  assignEndOrders(diagram, presentation);
}

function assignEndOrders(diagram: Diagram, presentation: Presentation) {
  const ends = new Map<string, End[]>();
  for (const relation of diagram.relations) {
    for (const end of [relation.from, relation.to]) {
      if (!('node' in end.at)) continue;
      const key = `${end.at.node}:${end.at.side}`;
      const group = ends.get(key) ?? [];
      group.push(end);
      ends.set(key, group);
    }
  }
  for (const group of ends.values()) {
    group.sort((a, b) => presentation.endOffsets[a.id]! - presentation.endOffsets[b.id]!)
      .forEach((end, index) => { end.order = index; });
  }
}

function inheritNativeBoundaries(
  parent: Diagram,
  childDiagram: Diagram,
  parentNode: Node['id'],
  presentation: Presentation,
  ids: IdGeneratorPort,
): Decomposition['bindings'] {
  const bindings: Decomposition['bindings'] = [];
  const parentSegments = parent.relations.filter((relation): relation is Segment => relation.kind === 'segment');
  for (const [side, , role] of SIDES) {
    const incidences = parentSegments.flatMap((rel) =>
      [rel.from, rel.to]
        .filter((end) => 'node' in end.at && end.at.node === parentNode && end.at.side === side && !end.tunnelBelow)
        .map((end) => ({ end, concept: rel.concept })))
      .sort((a, b) => a.end.order - b.end.order);
    const candidates = childDiagram.boundaries.filter((boundary) => boundary.side === side && !boundary.tunnelAbove)
      .sort((a, b) => orderBoundary(presentation.anchors, a, b));
    for (const { end, concept } of incidences) {
      const index = candidates.findIndex((boundary) => boundary.concept === concept);
      const boundary = index < 0 ? undefined : candidates.splice(index, 1)[0];
      const bindingId = bindingIdSchema.parse(ids.nextId('binding'));
      if (boundary) {
        boundary.origin = 'generated';
        bindings.push({ id: bindingId, role, order: end.order, parent: end.id, state: 'bound', targets: [{ boundary: boundary.id }] });
      } else {
        bindings.push({ id: bindingId, role, order: end.order, parent: end.id, state: 'pending', targets: [] });
      }
    }
  }
  return bindings;
}

function readPalette(model: XmlElement) {
  const result = new Map<string, string>();
  const channel = (text: string) => {
    const value = number(text);
    assertNative(Number.isInteger(value) && value >= 0 && value <= 255);
    return value.toString(16).padStart(2, '0');
  };
  for (const palette of group(model, 'PMPalette')) {
    for (const color of group(palette, 'PMColor')) {
      const props = requiredChild(color, 'PMColorProps');
      const rgb = ['PMRedIntensity', 'PMGreenIntensity', 'PMBlueIntensity']
        .map((tag) => channel(contents(props, tag))).join('');
      result.set(id(color), `#${rgb}`);
    }
  }
  return result;
}

function readFrameDate(props: XmlElement, fallback: string) {
  const parts = elems(props, 'PMUserLastRevisionDate');
  const part = (key: string) => parts.find((value) => value.attrs.get('member_name') === key)?.text;
  const y = part('y');
  const m = part('m');
  const d = part('d');
  return y && m && d && /^\d{4}$/u.test(y) && /^\d{1,2}$/u.test(m) && /^\d{1,2}$/u.test(d) &&
    Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31
    ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    : fallback;
}

/** Imports the observed IDEF0 subset of BPwin 4.1's ProcessModeler interchange format. */
export function importNativePmxml(
  text: string,
  ids: IdGeneratorPort,
  nowIso: string,
  appVersion: string,
): ProjectDocument | null {
  const root = readXml(text);
  if (!root || root.tag !== 'ProcessModeler' || root.attrs.get('FileVersion') !== '4001') return null;
  try {
    assertNative(root.children.length === 1);
    const nativeModel = requiredChild(root, 'PMModel');
    const nativeProps = requiredChild(nativeModel, 'PMModelProps');
    assertNative(contents(nativeProps, 'PMMethodologyCode') === '0');
    assertNative(nativeModel.children.every((item) =>
      ['PMModelProps', 'PMPalette_Groups', 'PMFont_Groups', 'PMBitmap_Groups',
        'PMArrow_Groups', 'PMActivity_Groups', 'PMDiagram_Groups'].includes(item.tag)));
    const title = valueName(nativeModel, nativeProps);
    const author = contents(nativeProps, 'PMAuthor');
    const projectTitle = contents(nativeProps, 'PMProject') || title;
    const statuses = modelStatusSchema.safeParse(contents(nativeProps, 'PMStatusString'));
    const activities = new Map(group(nativeModel, 'PMActivity').map((entry) => [id(entry), entry]));
    const concepts = new Map(group(nativeModel, 'PMArrow').map((entry): [string, ArrowConcept] => {
      const props = requiredChild(entry, 'PMArrowProps');
      return [id(entry), {
        id: conceptIdSchema.parse(id(entry)), kind: 'flow', name: valueName(entry, props),
        definition: contents(props, 'PMDefinitionString'), parts: [],
      }];
    }));
    const nativeDiagrams: DiagramData[] = group(nativeModel, 'PMDiagram').map((source) => {
      const props = requiredChild(source, 'PMDiagramProps');
      return { source, props, diagram: {
        id: diagramIdSchema.parse(id(source)), notation: 'IDEF0', title: valueName(source, props),
        nodes: [], relations: [], boundaries: [], networks: [],
        cNumber: contents(props, 'PMCNumber') || undefined,
      } };
    });
    const roots = nativeDiagrams.filter(({ source, props }) => {
      const parent = contents(props, 'PMParentDiagramRef');
      return !parent || parent === '0' || parent === id(source);
    });
    assertNative(roots.length === 1);
    const rootDiagram = roots[0]!.diagram;
    const diagramMap = new Map(nativeDiagrams.map((entry) => [id(entry.source), entry.diagram]));
    assertNative(diagramMap.size === nativeDiagrams.length);
    const presentation: Presentation = { nodes: {}, anchors: {}, endOffsets: {}, relations: {}, styles: {}, pages: {} };
    const palette = readPalette(nativeModel);
    for (const info of nativeDiagrams) {
      readNativeDiagram(info, activities, concepts, palette, presentation, ids);
      const { props, diagram } = info;
      const showKit = contents(props, 'PMShowIDEF0KitFlag') || contents(nativeProps, 'PMShowIDEF0KitFlag');
      const page = createDefaultPagePresentation(
        diagram.title,
        diagram.id === rootDiagram.id ? 'A-0' : '',
        author,
        readFrameDate(props, nowIso.slice(0, 10)),
        projectTitle,
        showKit !== '0',
        'kit-en',
      );
      page.frame.usedAt = contents(props, 'PMUsedAtString');
      page.frame.number = contents(props, 'PMPageNumberString');
      const status = modelStatusSchema.safeParse(contents(props, 'PMStatusString'));
      if (status.success) page.frame.status = status.data;
      presentation.pages[diagram.id] = page;
    }
    const decompositions: Decomposition[] = [];
    for (const { diagram, props } of nativeDiagrams) {
      if (diagram.id === rootDiagram.id) continue;
      const parent = lookup(diagramMap, contents(props, 'PMParentDiagramRef'));
      const parentNode = nodeIdSchema.parse(contents(props, 'PMDecompositionOfRef'));
      assertNative(parent.nodes.some((node) => node.kind === 'activity' && node.id === parentNode));
      decompositions.push({
        id: decompositionIdSchema.parse(ids.nextId('decomposition')), parentNode,
        child: diagram.id, policy: 'icom',
        bindings: inheritNativeBoundaries(parent, diagram, parentNode, presentation, ids),
      });
    }
    const imported: ProjectDocument = {
      format: 'casemodel.bpw', schemaVersion: 1, appVersion,
      id: projectIdSchema.parse(ids.nextId('project')), revision: 0,
      meta: { title, createdAt: nowIso, updatedAt: nowIso },
      models: [{
        kind: 'process', id: modelIdSchema.parse(id(nativeModel)), title, author,
        root: rootDiagram.id,
        purpose: contents(nativeProps, 'PMPurpose'),
        viewpoint: contents(nativeProps, 'PMViewpoint'),
        scope: contents(nativeProps, 'PMScope') || undefined,
        timeFrame: contents(nativeProps, 'PMTimeFrame') || undefined,
        source: contents(nativeProps, 'PMSource') || undefined,
        status: statuses.success ? statuses.data : undefined,
        diagrams: [rootDiagram, ...nativeDiagrams.map((entry) => entry.diagram).filter((diagram) => diagram !== rootDiagram)],
        decompositions,
        dictionary: [...concepts.values()],
      }],
      presentation,
    };
    const parsed = decodeProjectDocument(imported);
    return parsed.ok ? parsed.value : null;
  } catch {
    return null;
  }
}
