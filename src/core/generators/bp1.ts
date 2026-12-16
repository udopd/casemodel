import { createDefaultPagePresentation, KIT_DIAGRAM_RECT } from '../layout/kit-frame';
import { routeDiagramRelations } from '../layout/router';
import type { IdGeneratorPort } from '../ports/jobs';
import {
  asEntityId,
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  modelIdSchema,
  networkIdSchema,
  vertexIdSchema,
  nodeIdSchema,
  projectIdSchema,
  relationIdSchema,
  type ConceptId,
  type DiagramId,
  type NodeId,
} from '../schema/common/ids';
import type { Point, Rect, Side } from '../schema/common/primitives';
import { deriveDisplayCodes, diagramsRootFirst } from '../schema/process/display-codes';
import type { Boundary, Diagram, Node, Notation, Relation } from '../schema/process/diagram';
import type { ProcessModel } from '../schema/process/document';
import { projectDocumentSchema, type ProjectDocument } from '../schema/project';
import { APP_VERSION } from '../engine/factory';
import {
  createBp1DiagPostGuidsTemplate,
  createBp1DiagPreStringsTemplate,
  createBp1ModelHeaderTemplate,
  createBp1PaletteAndFontsTemplate,
  createBp1PostStringsTemplate,
} from './bp1-template';

export const BP1_MAGIC = 'BPwin';
export const BP1_FORMAT_VERSION = 77; // 0x004d (AllFusion BPwin 4.1)

const MODEL_STRING_SLOTS = 77;
const LEGACY_PALETTE_AND_FONTS_SIZE = 1281;
const DIAG_NOTES_SLOTS = 10;
const DIAG_NOTE_EMPTY_SIZE = 30;
const BP_ACTIVE_LEFT = 30;
const BP_ACTIVE_TOP = 25;
const BP_ACTIVE_WIDTH = 1240;
const BP_ACTIVE_HEIGHT = 620;

// Standard Windows-1251 0x80..0xFF Unicode mapping
const CP1251_HIGH: string[] = [
  '\u0402', '\u0403', '\u201A', '\u0453', '\u201E', '\u2026', '\u2020', '\u2021',
  '\u20AC', '\u2030', '\u0409', '\u2039', '\u040A', '\u040C', '\u040B', '\u040F',
  '\u0452', '\u2018', '\u2019', '\u201C', '\u201D', '\u2022', '\u2013', '\u2014',
  '\uFFFD', '\u2122', '\u0459', '\u203A', '\u045A', '\u045C', '\u045B', '\u045F',
  '\u00A0', '\u040E', '\u045E', '\u0408', '\u00A4', '\u0490', '\u00A6', '\u00A7',
  '\u0401', '\u00A9', '\u0404', '\u00AB', '\u00AC', '\u00AD', '\u00AE', '\u0407',
  '\u00B0', '\u00B1', '\u0406', '\u0456', '\u0491', '\u00B5', '\u00B6', '\u00B7',
  '\u0451', '\u2116', '\u0454', '\u00BB', '\u0458', '\u0405', '\u0455', '\u0457',
  '\u0410', '\u0411', '\u0412', '\u0413', '\u0414', '\u0415', '\u0416', '\u0417',
  '\u0418', '\u0419', '\u041A', '\u041B', '\u041C', '\u041D', '\u041E', '\u041F',
  '\u0420', '\u0421', '\u0422', '\u0423', '\u0424', '\u0425', '\u0426', '\u0427',
  '\u0428', '\u0429', '\u042A', '\u042B', '\u042C', '\u042D', '\u042E', '\u042F',
  '\u0430', '\u0431', '\u0432', '\u0433', '\u0434', '\u0435', '\u0436', '\u0437',
  '\u0438', '\u0439', '\u043A', '\u043B', '\u043C', '\u043D', '\u043E', '\u043F',
  '\u0440', '\u0441', '\u0442', '\u0443', '\u0444', '\u0445', '\u0446', '\u0447',
  '\u0448', '\u0449', '\u044A', '\u044B', '\u044C', '\u044D', '\u044E', '\u044F',
];

const UNICODE_TO_CP1251 = new Map<number, number>();
for (let i = 0; i < CP1251_HIGH.length; i += 1) {
  const cp = CP1251_HIGH[i]!.charCodeAt(0);
  if (cp !== 0xfffd) {
    UNICODE_TO_CP1251.set(cp, 0x80 + i);
  }
}

export function encodeWin1251(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      out[i] = code;
    } else {
      out[i] = UNICODE_TO_CP1251.get(code) ?? 0x3f;
    }
  }
  return out;
}

export function decodeWin1251(bytes: Uint8Array): string {
  const chars: string[] = [];
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i]!;
    if (b < 0x80) {
      chars.push(String.fromCharCode(b));
    } else {
      chars.push(CP1251_HIGH[b - 0x80] ?? '?');
    }
  }
  return chars.join('');
}

function makeGuid(seed: string): Uint8Array {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x243f6a88;
  let h4 = 0xb7e15162;
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
    h3 = Math.imul(h3 ^ (ch * 31), 0xc2b2ae35);
    h4 = Math.imul(h4 ^ (ch + 0x9e), 0x27d4eb2f);
  }
  const guid = new Uint8Array(16);
  const view = new DataView(guid.buffer);
  view.setUint32(0, h1 >>> 0, true);
  view.setUint32(4, h2 >>> 0, true);
  view.setUint32(8, h3 >>> 0, true);
  view.setUint32(12, h4 >>> 0, true);
  guid[6] = (guid[6]! & 0x0f) | 0x40;
  guid[8] = (guid[8]! & 0x3f) | 0x80;
  return guid;
}

function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return { year: 2026, month: 1, day: 1 };
  const year = Math.max(1980, Math.min(2099, Number(m[1])));
  const month = Math.max(1, Math.min(12, Number(m[2])));
  const day = Math.max(1, Math.min(31, Number(m[3])));
  return { year, month, day };
}

function normalizeCrLf(s: string): string {
  return s.replace(/\r?\n/g, '\r\n');
}

class ByteWriter {
  private buf = new Uint8Array(16384);
  private pos = 0;

  private ensure(extra: number): void {
    if (this.pos + extra <= this.buf.length) return;
    let nextLen = this.buf.length;
    while (nextLen < this.pos + extra) nextLen *= 2;
    const grown = new Uint8Array(nextLen);
    grown.set(this.buf.subarray(0, this.pos));
    this.buf = grown;
  }

  writeU8(v: number): void {
    this.ensure(1);
    this.buf[this.pos++] = v & 0xff;
  }

  writeU16(v: number): void {
    this.ensure(2);
    const view = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 2);
    view.setUint16(0, v & 0xffff, true);
    this.pos += 2;
  }

  writeI16(v: number): void {
    this.ensure(2);
    const view = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 2);
    view.setInt16(0, v, true);
    this.pos += 2;
  }

  writeU32(v: number): void {
    this.ensure(4);
    const view = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 4);
    view.setUint32(0, v >>> 0, true);
    this.pos += 4;
  }

  writeI32(v: number): void {
    this.ensure(4);
    const view = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 4);
    view.setInt32(0, v | 0, true);
    this.pos += 4;
  }

  writeF64(v: number): void {
    this.ensure(8);
    const view = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 8);
    view.setFloat64(0, v, true);
    this.pos += 8;
  }

  writeBytes(bytes: Uint8Array): void {
    this.ensure(bytes.length);
    this.buf.set(bytes, this.pos);
    this.pos += bytes.length;
  }

  writeZeros(count: number): void {
    this.ensure(count);
    this.pos += count;
  }

  writeGuid20(seed: string): void {
    this.writeBytes(makeGuid(seed));
    this.writeU32(0);
  }

  writeLenStr(text: string): void {
    const encoded = encodeWin1251(normalizeCrLf(text));
    this.writeU32(encoded.length + 1);
    this.writeBytes(encoded);
    this.writeU8(0);
  }

  writeModelSlotStr(text: string): void {
    if (!text) {
      this.writeU32(0);
      return;
    }
    this.writeLenStr(text);
  }

  finish(): Uint8Array {
    return this.buf.slice(0, this.pos);
  }
}

class ByteReader {
  private pos = 0;
  private view: DataView;

  constructor(private readonly buf: Uint8Array) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  get offset(): number {
    return this.pos;
  }

  get remaining(): number {
    return this.buf.length - this.pos;
  }

  peekU8(rel = 0): number {
    this.assertAvailable(rel + 1);
    return this.buf[this.pos + rel]!;
  }

  readU8(): number {
    this.assertAvailable(1);
    return this.buf[this.pos++]!;
  }

  readU16(): number {
    this.assertAvailable(2);
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }

  readI16(): number {
    this.assertAvailable(2);
    const v = this.view.getInt16(this.pos, true);
    this.pos += 2;
    return v;
  }

  readU32(): number {
    this.assertAvailable(4);
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }

  readI32(): number {
    this.assertAvailable(4);
    const v = this.view.getInt32(this.pos, true);
    this.pos += 4;
    return v;
  }

  readF64(): number {
    this.assertAvailable(8);
    const v = this.view.getFloat64(this.pos, true);
    this.pos += 8;
    return v;
  }

  readBytes(len: number): Uint8Array {
    this.assertAvailable(len);
    const slice = this.buf.subarray(this.pos, this.pos + len);
    this.pos += len;
    return slice;
  }

  skip(len: number): void {
    this.assertAvailable(len);
    this.pos += len;
  }

  readLenStr(): string {
    const len = this.readU32();
    if (len === 0) return '';
    this.assertAvailable(len);
    const raw = this.buf.subarray(this.pos, this.pos + len - 1);
    this.pos += len;
    return decodeWin1251(raw).replace(/\r\n/g, '\n');
  }

  private assertAvailable(need: number): void {
    if (need < 0 || this.pos + need > this.buf.length) {
      throw new Error(`Unexpected EOF at ${this.pos} (needed ${need}, len ${this.buf.length})`);
    }
  }
}

export interface ParsedBp1Activity {
  index: number;
  used: boolean;
  flags: number;
  duration: number;
  frequency: number;
  boxType: number;
  parentActIdx: number;
  siblingOrNum: number;
  parentDiagIdx: number;
  name: string;
  definition: string;
  note: string;
  source: string;
  status: string;
}

export interface ParsedBp1Arrow {
  index: number;
  used: boolean;
  flags: number;
  name: string;
  definition: string;
  note: string;
  status: string;
}

export interface ParsedBp1Box {
  index: number;
  boxIdx: number;
  fontIdx: number;
  actIdx: number;
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

export interface ParsedBp1Segment {
  axis: 'h' | 'v';
  coord: number;
  a1: number;
  a2: number;
  arrInstIdx: number;
  t1: number;
  t2: number;
  b1: number;
  b2: number;
  flags: number;
  lineStyle: number;
}

export interface ParsedBp1ArrowInstance {
  index: number;
  labelIdx: number;
}

export interface ParsedBp1Label {
  index: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  modelArrowIdx: number;
  arrInstIdx: number;
  orient: number;
  used: boolean;
}

export interface ParsedBp1Diagram {
  index: number;
  flags: number;
  status: string;
  nodeCode: string;
  isDecomp: number;
  parentActIdx: number;
  parentDiagIdx: number;
  notationType: number;
  boxes: ParsedBp1Box[];
  hSegs: ParsedBp1Segment[];
  vSegs: ParsedBp1Segment[];
  arrowInstances: ParsedBp1ArrowInstance[];
  labels: ParsedBp1Label[];
}

export interface ParsedBp1Model {
  formatVersion: number;
  title: string;
  project: string;
  viewpoint: string;
  purpose: string;
  status: string;
  nodePrefix: string;
  durationUnit: string;
  activities: ParsedBp1Activity[];
  arrows: ParsedBp1Arrow[];
  diagrams: ParsedBp1Diagram[];
  bytesConsumed: number;
}

function durationUnitToBp1(unit: 'sec' | 'min' | 'hour' | 'day' | undefined): string {
  switch (unit) {
    case 'sec':
      return 'Seconds';
    case 'min':
      return 'Minutes';
    case 'hour':
      return 'Hours';
    case 'day':
    default:
      return 'Days';
  }
}

function bp1ToDurationUnit(unit: string): 'sec' | 'min' | 'hour' | 'day' {
  const low = unit.toLowerCase();
  if (low.startsWith('sec')) return 'sec';
  if (low.startsWith('min')) return 'min';
  if (low.startsWith('h')) return 'hour';
  return 'day';
}

function bpwinNodeCodeToSlashDots(code: string, notation: Notation, dIdx: number): string {
  if (dIdx === 0 || code === 'A-0' || code === 'A-0D' || code === '0I3') return '0';
  if (code === 'A0' || code === 'A0D') return '0.0';
  if (code.startsWith('A') && code.length > 1) {
    const body = code.slice(1).replace(/D$/, '');
    const dotted = body.includes('.') ? body : body.split('').join('.');
    return notation === 'IDEF3' ? `A.${dotted}` : `0.0.${dotted}`;
  }
  return code || '0';
}

function nodeToBpwinBoxType(node: Node, diagramNotation: Notation): { boxType: number; flags: number } {
  switch (node.kind) {
    case 'activity':
      return { boxType: 1, flags: 0x81 };
    case 'process':
      return { boxType: 2, flags: 0x81 };
    case 'uow':
      return { boxType: 3, flags: 0x81 };
    case 'store':
      return { boxType: 4, flags: 0x01 };
    case 'external':
      return { boxType: 5, flags: 0x01 };
    case 'referent':
      return { boxType: 6, flags: 0x01 };
    case 'junction':
      return { boxType: node.op === 'xor' ? 11 : 7, flags: 0x01 };
    case 'objectState':
    case 'orgUnit':
    case 'note':
    default:
      return {
        boxType: diagramNotation === 'DFD' ? 2 : diagramNotation === 'IDEF3' ? 3 : 1,
        flags: 0x01,
      };
  }
}

function scaleRectToBp(rect: Rect): { x1: number; y1: number; x2: number; y2: number } {
  const snap5 = (n: number) => Math.round(n / 5) * 5;
  const rawX1 = BP_ACTIVE_LEFT + ((rect.x - KIT_DIAGRAM_RECT.x) / KIT_DIAGRAM_RECT.width) * BP_ACTIVE_WIDTH;
  const rawY1 = BP_ACTIVE_TOP + ((rect.y - KIT_DIAGRAM_RECT.y) / KIT_DIAGRAM_RECT.height) * BP_ACTIVE_HEIGHT;
  const rawW = Math.max(40, (rect.width / KIT_DIAGRAM_RECT.width) * BP_ACTIVE_WIDTH);
  const rawH = Math.max(30, (rect.height / KIT_DIAGRAM_RECT.height) * BP_ACTIVE_HEIGHT);
  const x1 = snap5(rawX1);
  const y1 = snap5(rawY1);
  const x2 = x1 + Math.max(40, snap5(rawW));
  const y2 = y1 + Math.max(30, snap5(rawH));
  return { x1, y1, x2, y2 };
}

function scalePointToBp(p: Point): Point {
  const rawX = BP_ACTIVE_LEFT + ((p.x - KIT_DIAGRAM_RECT.x) / KIT_DIAGRAM_RECT.width) * BP_ACTIVE_WIDTH;
  const rawY = BP_ACTIVE_TOP + ((p.y - KIT_DIAGRAM_RECT.y) / KIT_DIAGRAM_RECT.height) * BP_ACTIVE_HEIGHT;
  return {
    x: Math.round(rawX / 5) * 5,
    y: Math.round(rawY / 5) * 5,
  };
}

function snapBoxAttachment(
  pt: Point,
  boxRect: { x1: number; y1: number; x2: number; y2: number },
  side: Side,
): Point {
  switch (side) {
    case 'left':
      return { x: boxRect.x1, y: pt.y };
    case 'right':
      return { x: boxRect.x2, y: pt.y };
    case 'top':
      return { x: pt.x, y: boxRect.y1 };
    case 'bottom':
      return { x: pt.x, y: boxRect.y2 };
  }
}

function normalizeOrthogonalPoints(raw: Point[]): Point[] {
  if (raw.length < 2) return raw;
  const ortho: Point[] = [raw[0]!];
  for (let i = 1; i < raw.length; i += 1) {
    const prev = ortho[ortho.length - 1]!;
    const curr = raw[i]!;
    if (prev.x !== curr.x && prev.y !== curr.y) {
      ortho.push({ x: curr.x, y: prev.y });
    }
    ortho.push(curr);
  }
  const clean: Point[] = [];
  for (const pt of ortho) {
    const last = clean[clean.length - 1];
    if (last && last.x === pt.x && last.y === pt.y) continue;
    clean.push(pt);
    while (clean.length >= 3) {
      const a = clean[clean.length - 3]!;
      const b = clean[clean.length - 2]!;
      const c = clean[clean.length - 1]!;
      if ((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) {
        clean.splice(clean.length - 2, 1);
      } else {
        break;
      }
    }
  }
  return clean;
}

function writeRgb(writer: ByteWriter, hexColor?: string): void {
  if (hexColor && /^#[0-9a-fA-F]{6}$/.test(hexColor)) {
    const r = Number.parseInt(hexColor.slice(1, 3), 16);
    const g = Number.parseInt(hexColor.slice(3, 5), 16);
    const b = Number.parseInt(hexColor.slice(5, 7), 16);
    writer.writeU8(r);
    writer.writeU8(g);
    writer.writeU8(b);
  } else {
    writer.writeU8(0xff);
    writer.writeU8(0xff);
    writer.writeU8(0xff);
  }
}

interface ExportActivityEntry {
  nodeId: NodeId;
  diagIdx: number;
  flags: number;
  boxType: number;
  duration: number;
  frequency: number;
  parentActIdx: number;
  usesParentAct: boolean;
  siblingOrNum: number;
  parentDiagIdx: number;
  fill?: string;
  name: string;
  definition: string;
  status: string;
}

interface ExportArrowEntry {
  key: string;
  name: string;
  definition: string;
  status: string;
}

interface ExportDiagramSegment {
  axis: 'h' | 'v';
  coord: number;
  a1: number;
  a2: number;
  arrInstIdx: number;
  t1: number;
  t2: number;
  b1: number;
  b2: number;
  flags: number;
  lineStyle: number;
}

interface ExportDiagramLabel {
  left: number;
  top: number;
  right: number;
  bottom: number;
  sx1: number;
  sy1: number;
  sx2: number;
  sy2: number;
  modelArrowIdx: number;
  arrInstIdx: number;
  orient: number;
  used: boolean;
}

/**
 * Exports a ProjectDocument to native AllFusion BPwin 4.1 binary `.bp1` format (version 77 / 0x004d).
 */
export function exportProjectToBp1(doc: ProjectDocument): Uint8Array {
  const original = originalBp1(doc);
  if (original) return original;
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const conceptMap = new Map(model.dictionary.map((c) => [c.id, c]));
  const status = model.status ?? 'WORKING';

  const ordered = diagramsRootFirst(model);
  const supported = ordered.filter(
    (d) => d.notation === 'IDEF0' || d.notation === 'DFD' || d.notation === 'IDEF3',
  );
  const diagramsToExport = supported.length > 0 ? supported : ordered.slice(0, 1);

  const diagIdxById = new Map<DiagramId, number>();
  diagramsToExport.forEach((d, idx) => diagIdxById.set(d.id, idx));

  const parentByChildDiag = new Map<DiagramId, NodeId>();
  const diagOwnerByNode = new Map<NodeId, DiagramId>();
  for (const d of diagramsToExport) {
    for (const n of d.nodes) diagOwnerByNode.set(n.id, d.id);
  }
  for (const dec of model.decompositions) {
    if (diagIdxById.has(dec.child)) {
      parentByChildDiag.set(dec.child, dec.parentNode);
    }
  }

  // 1. Collect all model activities in diagram order
  const activities: ExportActivityEntry[] = [];
  const actIdxByNodeId = new Map<NodeId, number>();

  diagramsToExport.forEach((d, dIdx) => {
    const parentNodeId = parentByChildDiag.get(d.id);
    let lastIdef0ActIdx = -1;
    let storeCount = 0;
    let extCount = 0;
    let juncCount = 0;

    for (const n of d.nodes) {
      if (n.kind === 'note') continue;
      const { boxType, flags } = nodeToBpwinBoxType(n, d.notation);
      const name =
        'name' in n
          ? n.name
          : 'concept' in n
            ? (conceptMap.get(n.concept)?.name ?? '')
            : n.kind === 'junction'
              ? ''
              : '';
      const definition =
        'definition' in n && n.definition
          ? n.definition
          : 'concept' in n
            ? (conceptMap.get(n.concept)?.definition ?? '')
            : n.kind === 'uow'
              ? n.elaboration
              : '';
      const abc = 'abc' in n ? n.abc : undefined;
      const style = doc.presentation.styles[asEntityId(n.id)];

      const idx = activities.length;
      actIdxByNodeId.set(n.id, idx);

      let parentActIdx = 0;
      let usesParentAct = false;
      let siblingOrNum = -1;
      let parentDiagIdx = 0;

      if (boxType === 1) {
        if (dIdx === 0 && lastIdef0ActIdx === -1) {
          parentActIdx = 0;
          siblingOrNum = -1;
          parentDiagIdx = -1;
        } else {
          parentActIdx = parentNodeId ? (actIdxByNodeId.get(parentNodeId) ?? 0) : 0;
          usesParentAct = Boolean(parentNodeId);
          siblingOrNum = lastIdef0ActIdx;
          parentDiagIdx = 0;
        }
        lastIdef0ActIdx = idx;
      } else if (boxType === 2) {
        parentActIdx = parentNodeId ? (actIdxByNodeId.get(parentNodeId) ?? 0) : 0;
        usesParentAct = Boolean(parentNodeId);
        siblingOrNum = 0;
        parentDiagIdx = 0;
      } else if (boxType === 3) {
        parentActIdx = 0;
        siblingOrNum = 0;
        parentDiagIdx = 0;
      } else if (boxType === 4) {
        storeCount += 1;
        parentActIdx = -1;
        siblingOrNum = storeCount;
        parentDiagIdx = 0;
      } else if (boxType === 5) {
        extCount += 1;
        parentActIdx = -1;
        siblingOrNum = extCount;
        parentDiagIdx = 0;
      } else if (boxType === 7 || boxType === 11) {
        juncCount += 1;
        parentActIdx = 0;
        siblingOrNum = juncCount;
        parentDiagIdx = 0;
      } else {
        parentActIdx = -1;
        siblingOrNum = -1;
        parentDiagIdx = 0;
      }

      activities.push({
        nodeId: n.id,
        diagIdx: dIdx,
        flags,
        boxType,
        duration: abc?.duration ?? 0,
        frequency: abc?.frequency ?? 1,
        parentActIdx,
        usesParentAct,
        siblingOrNum,
        parentDiagIdx,
        fill: style?.fill,
        name,
        definition,
        status,
      });
    }
  });

  // Resolve parentActIdx cleanly when parent diagram appeared in a different position
  for (const act of activities) {
    if (!act.usesParentAct) continue;
    const ownerDiag = diagramsToExport[act.diagIdx];
    const parentNodeId = ownerDiag ? parentByChildDiag.get(ownerDiag.id) : undefined;
    if (parentNodeId) {
      act.parentActIdx = actIdxByNodeId.get(parentNodeId) ?? 0;
    }
  }

  // 2. Collect model arrows (flow concepts + unique IDEF3 link labels)
  const arrows: ExportArrowEntry[] = [];
  const arrowIdxByKey = new Map<string, number>();

  for (const c of model.dictionary) {
    if (c.kind === 'flow') {
      const idx = arrows.length;
      arrowIdxByKey.set(`concept:${c.id}`, idx);
      arrows.push({
        key: `concept:${c.id}`,
        name: c.name || `Unnamed Arrow / ${idx}`,
        definition: c.definition,
        status,
      });
    }
  }
  for (const d of diagramsToExport) {
    for (const rel of d.relations) {
      if ('concept' in rel) {
        if (!arrowIdxByKey.has(`concept:${rel.concept}`)) {
          const c = conceptMap.get(rel.concept);
          const idx = arrows.length;
          arrowIdxByKey.set(`concept:${rel.concept}`, idx);
          arrows.push({
            key: `concept:${rel.concept}`,
            name: c?.name || `Unnamed Arrow / ${idx}`,
            definition: c?.definition ?? '',
            status,
          });
        }
      } else {
        const lbl = rel.label.trim();
        const key = `label:${lbl || rel.kind}`;
        if (!arrowIdxByKey.has(key)) {
          const idx = arrows.length;
          arrowIdxByKey.set(key, idx);
          arrows.push({
            key,
            name: lbl || `Link / ${idx}`,
            definition: '',
            status,
          });
        }
      }
    }
  }

  // 3. Serialize header & tables
  const writer = new ByteWriter();
  const created = parseIsoDate(doc.meta.createdAt);
  const updated = parseIsoDate(doc.meta.updatedAt);

  const modelHdr = createBp1ModelHeaderTemplate();
  const hdrView = new DataView(modelHdr.buffer, modelHdr.byteOffset, modelHdr.byteLength);
  modelHdr.set(makeGuid(`model:${model.id}`), 0x001c);
  hdrView.setUint16(0x0040, created.year, true);
  modelHdr[0x0042] = created.month;
  modelHdr[0x0043] = created.day;
  hdrView.setUint16(0x0044, updated.year, true);
  modelHdr[0x0046] = updated.month;
  modelHdr[0x0047] = updated.day;
  hdrView.setUint32(0x00c8, 0, true); // nextAttrId
  hdrView.setUint32(0x00d8, 0, true); // dataUsageUsed
  hdrView.setUint32(0x00dc, 0, true); // dataUsageCap
  const arrCap = Math.max(1, arrows.length);
  hdrView.setUint32(0x00fc, activities.length, true); // actUsed
  hdrView.setUint32(0x0100, activities.length, true); // actCap
  hdrView.setUint32(0x0104, arrows.length, true); // arrUsed
  hdrView.setUint32(0x0108, arrCap, true); // arrCap
  hdrView.setUint32(0x010c, diagramsToExport.length, true); // diagram count
  hdrView.setUint32(0x0110, diagramsToExport.length + 1, true); // includes an empty slot
  hdrView.setUint32(0x0114, 7, true); // fontUsed
  hdrView.setUint32(0x0118, 7, true); // fontCap
  hdrView.setUint32(0x011c, 0, true); // extraUsed
  hdrView.setUint32(0x0120, 10, true); // extraCap -> writes 10 empty slots
  hdrView.setUint32(0x0124, 0, true); // entity count
  hdrView.setUint32(0x0128, 1, true); // entity pool with one empty slot
  hdrView.setUint32(0x012c, 0, true); // attrUsed
  hdrView.setUint32(0x0130, 0, true); // attrCap
  writer.writeBytes(modelHdr);

  // 77 model string slots
  const modelStrings: string[] = new Array<string>(MODEL_STRING_SLOTS).fill('');
  modelStrings[0] = '';
  modelStrings[1] = model.title || 'BPwin Model';
  modelStrings[2] = model.author || 'Model';
  modelStrings[3] = model.viewpoint ? `viewpoint:\r\n${model.viewpoint}` : 'viewpoint:';
  modelStrings[4] = model.purpose ? `purpose:\r\n${model.purpose}` : 'purpose:';
  modelStrings[5] = status || 'WORKING';
  modelStrings[6] = 'A';
  modelStrings[7] = durationUnitToBp1(model.abcSettings?.durationUnit);
  modelStrings[8] = `\u0004${model.abcSettings?.currency || 'руб.'}5555555${model.abcSettings?.currency || 'руб.'}`;
  for (let i = 0; i < MODEL_STRING_SLOTS; i += 1) {
    writer.writeModelSlotStr(modelStrings[i] ?? '');
  }

  // Post-strings envelope (patch pre-activity GUID at +0x0483)
  const postStrings = createBp1PostStringsTemplate();
  postStrings.set(makeGuid(`preact:${model.id}`), 0x0483);
  writer.writeBytes(postStrings);

  // Activities
  for (let i = 0; i < activities.length; i += 1) {
    const act = activities[i]!;
    const hasName = act.name.length > 0;
    const hasDef = act.definition.length > 0;
    const hasStat = act.status.length > 0;
    writer.writeU32(act.flags);
    writer.writeF64(act.duration);
    writer.writeF64(act.frequency);
    writer.writeF64(0);
    writer.writeU8(0); // +0x1c
    writer.writeU32(hasName ? 1 : 0); // +0x1d pName
    writer.writeU32(hasDef ? 1 : 0); // +0x21 pDef
    writer.writeU32(0); // +0x25 pNote
    writer.writeU32(0); // +0x29 pSource
    writer.writeU32(hasStat ? 1 : 0); // +0x2d pStatus
    writer.writeI32(act.parentActIdx); // +0x31
    writer.writeI32(act.siblingOrNum); // +0x35
    writer.writeI32(0); // +0x39
    writer.writeI32(0); // +0x3d
    writer.writeI32(act.parentDiagIdx); // +0x41
    writer.writeI32(0); // +0x45
    writer.writeI32(0); // +0x49
    writeRgb(writer, act.fill); // +0x4d..0x4f
    writer.writeU8(0); // +0x50
    writer.writeU8(act.boxType); // +0x51
    writer.writeU32(1); // +0x52 pGuid
    writer.writeGuid20(`act:${act.nodeId}:${i}`);
    if (hasName) writer.writeLenStr(act.name);
    if (hasDef) writer.writeLenStr(act.definition);
    if (hasStat) writer.writeLenStr(act.status);
  }

  // Arrows
  for (let i = 0; i < arrows.length; i += 1) {
    const arr = arrows[i]!;
    const hasName = arr.name.length > 0;
    const hasDef = arr.definition.length > 0;
    const hasStat = arr.status.length > 0;
    writer.writeU32(1); // +0x00 flags
    writer.writeZeros(5); // +0x04..+0x08
    writer.writeU32(hasName ? 1 : 0); // +0x09 pName
    writer.writeU32(hasDef ? 1 : 0); // +0x0d pDef
    writer.writeU32(0); // +0x11 pNote
    writer.writeU32(hasStat ? 1 : 0); // +0x15 pStatus
    writer.writeI32(0); // +0x19
    writer.writeU16(0xffff); // +0x1d
    writer.writeU32(1); // +0x1f pGuid
    writer.writeGuid20(`arr:${arr.key}:${i}`);
    if (hasName) writer.writeLenStr(arr.name);
    if (hasDef) writer.writeLenStr(arr.definition);
    if (hasStat) writer.writeLenStr(arr.status);
  }
  if (arrCap > arrows.length) {
    writer.writeZeros(arrCap - arrows.length);
  }

  // ExtraPool (0/10) -> 10 empty 1-byte slots
  writer.writeZeros(10);

  writer.writeU8(0); // empty entity

  // Palette + 7 Cyrillic fonts
  writer.writeBytes(createBp1PaletteAndFontsTemplate());

  // 4. Write each Diagram
  diagramsToExport.forEach((d, dIdx) => {
    const diagBoxes: {
      boxIdx: number;
      fontIdx: number;
      actIdx: number;
      rect: { x1: number; y1: number; x2: number; y2: number };
      fill?: string;
      seed: string;
    }[] = [];
    const boxRectByNodeId = new Map<NodeId, { x1: number; y1: number; x2: number; y2: number }>();

    const primaryKinds = new Set<Node['kind']>(['activity', 'process', 'uow']);
    let primaryCount = 0;
    let fallbackOffset = 0;

    for (const n of d.nodes) {
      if (n.kind === 'note') continue;
      const actIdx = actIdxByNodeId.get(n.id);
      if (actIdx === undefined) continue;
      const bounds = doc.presentation.nodes[n.id]?.bounds ?? {
        x: KIT_DIAGRAM_RECT.x + 80 + (fallbackOffset % 4) * 220,
        y: KIT_DIAGRAM_RECT.y + 80 + Math.floor(fallbackOffset / 4) * 160,
        width: 180,
        height: 100,
      };
      fallbackOffset += 1;
      const scaled = scaleRectToBp(bounds);
      boxRectByNodeId.set(n.id, scaled);
      if (primaryKinds.has(n.kind)) primaryCount += 1;

      diagBoxes.push({
        boxIdx: diagBoxes.length,
        fontIdx: dIdx === 0 ? 6 : 4,
        actIdx,
        rect: scaled,
        fill: doc.presentation.styles[asEntityId(n.id)]?.fill,
        seed: `box:${d.id}:${n.id}`,
      });
    }

    const routes = routeDiagramRelations(d, doc.presentation);
    const hSegs: ExportDiagramSegment[] = [];
    const vSegs: ExportDiagramSegment[] = [];
    const arrowInsts: { seed: string; labelIdx: number; idx: number }[] = [];
    const labels: ExportDiagramLabel[] = [];
    const branchLabels = new Map<string, number>();

    d.relations.forEach((rel, relIdx) => {
      const mKey = 'concept' in rel ? `concept:${rel.concept}` : `label:${rel.label.trim() || rel.kind}`;
      const modelArrowIdx = arrowIdxByKey.get(mKey) ?? 0;
      const arrInstIdx = arrowInsts.length;
      const instEntry = {
        seed: `ai:${d.id}:${rel.id}`,
        labelIdx: -1,
        idx: arrInstIdx,
      };
      arrowInsts.push(instEntry);

      const routeRes = routes[rel.id];
      const rawPts = routeRes && routeRes.ok && routeRes.value.length >= 2
        ? routeRes.value
        : [{ x: KIT_DIAGRAM_RECT.x + 60, y: KIT_DIAGRAM_RECT.y + 120 + relIdx * 24 },
          { x: KIT_DIAGRAM_RECT.x + 360, y: KIT_DIAGRAM_RECT.y + 120 + relIdx * 24 }];

      const scaledPts = rawPts.map((pt, pIdx) => {
        const bp = scalePointToBp(pt);
        if (pIdx === 0 && 'node' in rel.from.at) {
          const rect = boxRectByNodeId.get(rel.from.at.node);
          if (rect) return snapBoxAttachment(bp, rect, rel.from.at.side);
        }
        if (pIdx === rawPts.length - 1 && 'node' in rel.to.at) {
          const rect = boxRectByNodeId.get(rel.to.at.node);
          if (rect) return snapBoxAttachment(bp, rect, rel.to.at.side);
        }
        return bp;
      });
      const pts = normalizeOrthogonalPoints(scaledPts);
      const isDoubleHead = rel.kind === 'dataFlow' && rel.arrowHead === 'double';
      const lineStyle = isDoubleHead ? 0x03 : 0x01;

      for (let si = 0; si < pts.length - 1; si += 1) {
        const p1 = pts[si]!;
        const p2 = pts[si + 1]!;
        const isFirst = si === 0;
        const isLast = si === pts.length - 2;

        let t1 = 0;
        let b1 = -1;
        if (isFirst) {
          if ('node' in rel.from.at) {
            t1 = 2000;
            b1 = actIdxByNodeId.get(rel.from.at.node) ?? -1;
          } else if ('boundary' in rel.from.at) {
            t1 = 5000;
          } else if ('vertex' in rel.from.at) {
            t1 = -1;
          }
        }

        let t2 = 0;
        let b2 = -1;
        if (isLast) {
          if ('node' in rel.to.at) {
            t2 = 2000;
            b2 = actIdxByNodeId.get(rel.to.at.node) ?? -1;
          } else if ('boundary' in rel.to.at) {
            t2 = 5000;
          } else if ('vertex' in rel.to.at) {
            t2 = -1;
          }
        }

        let flags = 0x01;
        if (t1 === 5000) flags |= 0x20;
        if (t2 === 5000) flags |= 0x40;

        if (Math.abs(p1.y - p2.y) <= Math.abs(p1.x - p2.x)) {
          hSegs.push({
            axis: 'h',
            coord: p1.y,
            a1: p1.x,
            a2: p2.x,
            arrInstIdx,
            t1,
            t2,
            b1,
            b2,
            flags,
            lineStyle,
          });
        } else {
          vSegs.push({
            axis: 'v',
            coord: p1.x,
            a1: p1.y,
            a2: p2.y,
            arrInstIdx,
            t1,
            t2,
            b1,
            b2,
            flags,
            lineStyle,
          });
        }
      }

      const arrName = arrows[modelArrowIdx]?.name ?? '';
      if (arrName && pts.length >= 2) {
        const branchKey = rel.kind === 'segment' && ('vertex' in rel.from.at || 'vertex' in rel.to.at)
          ? `${rel.network}:${modelArrowIdx}`
          : undefined;
        const sharedLabel = branchKey === undefined ? undefined : branchLabels.get(branchKey);
        if (sharedLabel !== undefined) {
          instEntry.labelIdx = sharedLabel;
          return;
        }
        const midSeg = Math.floor((pts.length - 1) / 2);
        const s1 = pts[midSeg]!;
        const s2 = pts[midSeg + 1]!;
        const isHoriz = Math.abs(s1.y - s2.y) <= Math.abs(s1.x - s2.x);
        const customLbl = doc.presentation.relations[rel.id]?.labelAt;
        const center = customLbl
          ? scalePointToBp(customLbl)
          : {
              x: Math.round((s1.x + s2.x) / 2),
              y: Math.round((s1.y + s2.y) / 2) - 16,
            };
        const width = Math.max(48, Math.min(200, arrName.length * 6 + 12));
        instEntry.labelIdx = labels.length;
        if (branchKey !== undefined) branchLabels.set(branchKey, instEntry.labelIdx);
        labels.push({
          left: center.x - Math.round(width / 2),
          top: center.y - 8,
          right: center.x + Math.round(width / 2),
          bottom: center.y + 8,
          sx1: center.x,
          sy1: center.y + 8,
          sx2: Math.round((s1.x + s2.x) / 2),
          sy2: Math.round((s1.y + s2.y) / 2),
          modelArrowIdx,
          arrInstIdx,
          orient: isHoriz ? 1 : 2,
          used: true,
        });
      }
    });

    const dCodeRaw = codes.diagramCodes[d.id] ?? (dIdx === 0 ? 'A-0' : `A${dIdx}`);
    const bpwinCode = bpwinNodeCodeToSlashDots(dCodeRaw, d.notation, dIdx);
    const parentNodeId = parentByChildDiag.get(d.id);
    const parentDiagId = parentNodeId ? diagOwnerByNode.get(parentNodeId) : undefined;
    const notationType = d.notation === 'DFD' ? 1 : d.notation === 'IDEF3' ? 2 : 0;

    // Pre-strings header (74B)
    const preStr = createBp1DiagPreStringsTemplate();
    const preView = new DataView(preStr.buffer, preStr.byteOffset, preStr.byteLength);
    preStr[0x00] = 0x21 | (dIdx === 0 ? 0x10 : 0);
    preView.setUint16(0x01, created.year, true);
    preStr[0x03] = created.month;
    preStr[0x04] = created.day;
    preView.setUint16(0x09, updated.year, true);
    preStr[0x0b] = updated.month;
    preStr[0x0c] = updated.day;
    preView.setUint32(0x25, 1, true); // pStatus
    preView.setUint32(0x29, 0, true);
    preView.setUint32(0x2d, 1, true); // pNode
    preView.setUint32(0x31, 0, true);
    preView.setUint16(0x35, 100, true);
    preView.setUint16(0x37, diagBoxes.length, true);
    preView.setInt32(0x39, dIdx === 0 ? 0 : 1, true);
    preView.setInt32(0x3d, 0, true);
    preView.setInt32(0x41, parentNodeId ? (actIdxByNodeId.get(parentNodeId) ?? 0) : 0, true);
    preView.setInt32(0x45, parentDiagId ? (diagIdxById.get(parentDiagId) ?? 0) : 0, true);
    preStr[0x49] = notationType;
    writer.writeBytes(preStr);

    // Diagram status + node code strings
    writer.writeLenStr(status);
    writer.writeLenStr(bpwinCode);

    // 4 zero bytes + 5 border/diagram GUID blocks
    writer.writeU32(0);
    for (let g = 0; g < 5; g += 1) {
      writer.writeU32(1);
      writer.writeGuid20(`diag:${d.id}:border:${g}`);
    }

    // Post-GUIDs header (199B)
    const hSegCap = Math.max(10, hSegs.length);
    const vSegCap = Math.max(10, vSegs.length);
    const arrInstCap = Math.max(10, arrowInsts.length);
    const lblCap = Math.max(10, labels.length);
    const postGuids = createBp1DiagPostGuidsTemplate();
    const pgView = new DataView(postGuids.buffer, postGuids.byteOffset, postGuids.byteLength);
    pgView.setUint32(0x30 + 0, primaryCount, true);
    pgView.setUint32(0x30 + 4, arrowInsts.length, true);
    pgView.setUint32(0x30 + 8, arrInstCap, true);
    pgView.setUint32(0x30 + 12, hSegs.length, true);
    pgView.setUint32(0x30 + 16, hSegCap, true);
    pgView.setUint32(0x30 + 20, vSegs.length, true);
    pgView.setUint32(0x30 + 24, vSegCap, true);
    pgView.setUint32(0x30 + 28, 0, true);
    pgView.setUint32(0x30 + 32, DIAG_NOTES_SLOTS, true);
    pgView.setUint32(0x30 + 36, labels.length, true);
    pgView.setUint32(0x30 + 40, lblCap, true);
    pgView.setUint32(0x30 + 44, diagBoxes.length, true);
    pgView.setUint32(0x30 + 48, diagBoxes.length, true);
    pgView.setInt32(0x30 + 0x6c, dIdx === 0 ? 0 : 4, true);
    pgView.setInt32(0x30 + 0x70, dIdx === 0 ? 1 : 5, true);
    pgView.setInt32(0x30 + 0x74, 100, true);
    writer.writeBytes(postGuids);

    // Boxes (66B each)
    for (const box of diagBoxes) {
      writer.writeU32(1); // pGuid
      writer.writeGuid20(box.seed); // 20B
      writer.writeI32(box.boxIdx);
      writer.writeI32(box.fontIdx);
      writer.writeI32(box.actIdx);
      writer.writeI32(box.rect.x1);
      writer.writeI32(box.rect.x2);
      writer.writeI32(box.rect.y1);
      writer.writeI32(box.rect.y2);
      writeRgb(writer, box.fill);
      writer.writeU8(0x01);
      writer.writeZeros(10);
    }

    // HSegs (40B each)
    for (const s of hSegs) {
      writer.writeI32(s.coord);
      writer.writeI32(s.a1);
      writer.writeI32(s.a2);
      writer.writeI32(0);
      writer.writeI32(s.arrInstIdx);
      writer.writeI32(s.t1);
      writer.writeI32(s.t2);
      writer.writeI32(s.b1);
      writer.writeI32(s.b2);
      writer.writeU8(0);
      writer.writeU8(0);
      writer.writeU8(s.flags);
      writer.writeU8(s.lineStyle);
    }
    if (hSegCap > hSegs.length) {
      writer.writeZeros((hSegCap - hSegs.length) * 40);
    }

    // VSegs (40B each)
    for (const s of vSegs) {
      writer.writeI32(s.coord);
      writer.writeI32(s.a1);
      writer.writeI32(s.a2);
      writer.writeI32(0);
      writer.writeI32(s.arrInstIdx);
      writer.writeI32(s.t1);
      writer.writeI32(s.t2);
      writer.writeI32(s.b1);
      writer.writeI32(s.b2);
      writer.writeU8(0);
      writer.writeU8(0);
      writer.writeU8(s.flags);
      writer.writeU8(s.lineStyle);
    }
    if (vSegCap > vSegs.length) {
      writer.writeZeros((vSegCap - vSegs.length) * 40);
    }

    // Arrow Instances (43B each, 23B per empty slot)
    for (const ai of arrowInsts) {
      writer.writeU32(1); // pGuid1
      writer.writeGuid20(ai.seed);
      writer.writeU32(0); // pGuid2
      writer.writeU32(0); // pGuid3
      writer.writeI32(ai.labelIdx);
      writer.writeI32(-1);
      writer.writeU8(0x00);
      writer.writeU8(0x01);
      writer.writeU8(0x01);
    }
    if (arrInstCap > arrowInsts.length) {
      writer.writeZeros((arrInstCap - arrowInsts.length) * 23);
    }

    // Labels (75B each, 55B per empty slot)
    for (let li = 0; li < labels.length; li += 1) {
      const lbl = labels[li]!;
      writer.writeI32(lbl.left);
      writer.writeI32(lbl.top);
      writer.writeI32(lbl.right);
      writer.writeI32(lbl.bottom);
      writer.writeU32(1); // pGuid
      writer.writeGuid20(`lbl:${d.id}:${li}`);
      writer.writeI32(4); // fontIdx = Arial Narrow 8pt
      writer.writeI32(lbl.sx1);
      writer.writeI32(lbl.sy1);
      writer.writeI32(lbl.sx2);
      writer.writeI32(lbl.sy2);
      writer.writeI32(lbl.modelArrowIdx);
      writer.writeI32(lbl.arrInstIdx);
      writer.writeU8(0); // hasSquiggle
      writer.writeU8(lbl.orient);
      writer.writeU8(lbl.used ? 1 : 0);
      writer.writeU8(0);
      writer.writeU8(0xff);
      writer.writeU8(0xff);
      writer.writeU8(0xff);
    }
    if (lblCap > labels.length) {
      writer.writeZeros((lblCap - labels.length) * 55);
    }

    // Empty Notes (10 * 30B)
    writer.writeZeros(DIAG_NOTES_SLOTS * DIAG_NOTE_EMPTY_SIZE);
  });

  // The last slot in the diagram pool is unused.
  writer.writeU8(0);
  return writer.finish();
}

// Only reuse an original binary after reconstructing and comparing its content.
// The optional source may have come from JSON, so never trust a revision alone.
function originalBp1(doc: ProjectDocument): Uint8Array | undefined {
  const source = doc.bp1Source;
  if (!source || source.hex.length % 2) return;
  const bytes = new Uint8Array(source.hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(source.hex.slice(2 * i, 2 * i + 2), 16);
  }
  try {
    let index = 0;
    const original = projectFromBytes(bytes, { nextId: () => source.ids[index++] ?? '' }, doc.meta.createdAt);
    if (!original || index !== source.ids.length) return;
    const reference = projectDocumentSchema.parse(original);
    const current = projectDocumentSchema.parse(doc);
    if (JSON.stringify(reference.presentation) !== JSON.stringify(current.presentation)) return;
    const before = reference.models[0];
    const after = current.models[0];
    const title = before.title;
    before.title = after.title;
    if (JSON.stringify(before) !== JSON.stringify(after)) return;
    if (title === after.title) return bytes;

    // The second length-prefixed model string is the title in both envelopes.
    const view = new DataView(bytes.buffer);
    const offset = 592 + view.getUint32(588, true);
    const writer = new ByteWriter();
    writer.writeBytes(bytes.subarray(0, offset));
    writer.writeModelSlotStr(after.title);
    writer.writeBytes(bytes.subarray(offset + 4 + view.getUint32(offset, true)));
    return writer.finish();
  } catch {
    return;
  }
}

function skipBp1Guid(reader: ByteReader): void {
  if (reader.readU32() !== 0) reader.skip(20);
}

function skipBp1ModelTables(
  reader: ByteReader,
  entityCap: number,
  attributeCap: number,
  dataUsageCap: number,
  fontCap: number,
  compact: boolean,
): void {
  for (let index = 0; index < entityCap; index += 1) {
    if (reader.readU8() === 0) continue;
    skipBp1Guid(reader);
    skipBp1Guid(reader);
    const stringFlags = [reader.readU32(), reader.readU32(), reader.readU32()];
    reader.skip(2);
    for (const flag of stringFlags) {
      if (flag !== 0 && flag !== 0xffffffff) reader.readLenStr();
    }
  }

  for (let index = 0; index < attributeCap; index += 1) {
    if (reader.readU8() === 0) continue;
    skipBp1Guid(reader);
    const stringFlags = [reader.readU32(), reader.readU32(), reader.readU32()];
    reader.skip(10);
    for (const flag of stringFlags) {
      if (flag !== 0 && flag !== 0xffffffff) reader.readLenStr();
    }
    skipBp1Guid(reader);
  }

  for (let index = 0; index < dataUsageCap; index += 1) {
    reader.skip(13);
    skipBp1Guid(reader);
  }

  // Compact files have only one named profile link.
  for (let index = 0; index < 2; index += 1) {
    reader.skip(14);
    skipBp1Guid(reader);
  }
  for (let index = 0; index < (compact ? 1 : 2); index += 1) {
    skipBp1Guid(reader);
    if (reader.readU32() !== 0) reader.readLenStr();
  }

  reader.skip(82); // palette settings and colors
  for (let index = 0; index < 17; index += 1) skipBp1Guid(reader);
  for (let index = 0; index < fontCap; index += 1) {
    if (reader.readU8() === 0) continue;
    skipBp1Guid(reader);
    reader.skip(68); // font identifier, LOGFONT and point size
  }
}

/**
 * Parses a native AllFusion BPwin 4.1 `.bp1` binary file into structured tables and diagrams.
 */
export function parseBp1(bytes: Uint8Array): ParsedBp1Model | null {
  try {
    if (bytes.length < 0x04f6) return null;
    const reader = new ByteReader(bytes);
    const magic = decodeWin1251(reader.readBytes(6));
    if (magic !== `${BP1_MAGIC}\0`) return null;
    const formatVersion = reader.readU16();
    if (formatVersion !== BP1_FORMAT_VERSION) return null;

    // Header counts from fixed positions inside the 588-byte PMModel header
    const hdrView = new DataView(bytes.buffer, bytes.byteOffset, 588);
    const dataUsageCap = hdrView.getUint32(0x00dc, true);
    const actUsed = hdrView.getUint32(0x00fc, true);
    const actCap = hdrView.getUint32(0x0100, true);
    const arrUsed = hdrView.getUint32(0x0104, true);
    const arrCap = hdrView.getUint32(0x0108, true);
    const nativeDiagramCap = hdrView.getUint32(0x0110, true);
    const fontCap = hdrView.getUint32(0x0118, true);
    const extraCap = hdrView.getUint32(0x0120, true);
    const extraUsed = hdrView.getUint32(0x011c, true);
    const entityCap = hdrView.getUint32(0x0128, true);
    const legacyExport = nativeDiagramCap === 0;
    const diagCap = legacyExport ? entityCap : nativeDiagramCap;
    const attrCap = hdrView.getUint32(0x0130, true);

    reader.skip(588 - 8);

    const modelStrings: string[] = [];
    for (let i = 0; i < MODEL_STRING_SLOTS; i += 1) {
      modelStrings.push(reader.readLenStr());
    }

    const title = modelStrings[1] ?? '';
    // The compact envelope omits both grid strings and stores author before status.
    const bitmap = reader.offset + 12;
    const compact = decodeWin1251(bytes.subarray(bitmap + 4, bitmap + 19)) === 'Default Bitmap\0';
    const project = modelStrings[compact ? 3 : 2] ?? '';
    const viewpoint = compact ? '' : modelStrings[3] ?? '';
    const purpose = compact ? '' : modelStrings[4] ?? '';
    const status = modelStrings[compact ? 4 : 5] || 'WORKING';
    const nodePrefix = modelStrings[6] || 'A';
    const durationUnit = modelStrings[7] || 'Days';

    if (!compact) {
      reader.skip(8);
      reader.readLenStr();
      reader.readLenStr();
    }
    reader.skip(12);
    const bmpLabel = reader.readLenStr();
    if (bmpLabel !== 'Default Bitmap') return null;
    const bm0 = reader.readU8();
    const bm1 = reader.readU8();
    if (bm0 !== 0x42 || bm1 !== 0x4d) return null;
    const bmpSize = reader.readU32();
    reader.skip(bmpSize - 6);
    reader.skip(41);

    // Parse Activities (used + unused 1-byte slots, preserving capacity iteration)
    const activities: ParsedBp1Activity[] = [];
    let parsedAct = 0;
    for (let i = 0; i < actCap; i += 1) {
      if (parsedAct >= actUsed || reader.peekU8(0) === 0x00) {
        if (reader.peekU8(0) === 0x00 && parsedAct < actUsed) {
          // Unused slot mid-array is 1 byte (0x00); active activity flags are non-zero (0x01/0x81)
          reader.skip(1);
          continue;
        }
        if (parsedAct >= actUsed) {
          reader.skip(1);
          continue;
        }
      }
      const flags = reader.readU32();
      const duration = reader.readF64();
      const frequency = reader.readF64();
      reader.readF64();
      reader.readU8();
      const pName = reader.readU32();
      const pDef = reader.readU32();
      const pNote = reader.readU32();
      const pSrc = reader.readU32();
      const pStat = reader.readU32();
      const parentActIdx = reader.readI32();
      const siblingOrNum = reader.readI32();
      reader.skip(8);
      const parentDiagIdx = reader.readI32();
      reader.skip(12);
      const boxType = reader.readU8();
      const pGuid = reader.readU32();
      if (pGuid !== 0) reader.skip(20);
      const name = pName !== 0 ? reader.readLenStr() : '';
      const definition = pDef !== 0 ? reader.readLenStr() : '';
      const note = pNote !== 0 ? reader.readLenStr() : '';
      const source = pSrc !== 0 ? reader.readLenStr() : '';
      const actStatus = pStat !== 0 ? reader.readLenStr() : '';
      parsedAct += 1;
      activities.push({
        index: i,
        used: true,
        flags,
        duration,
        frequency,
        boxType,
        parentActIdx,
        siblingOrNum,
        parentDiagIdx,
        name,
        definition,
        note,
        source,
        status: actStatus,
      });
    }

    // Parse Arrows
    const arrows: ParsedBp1Arrow[] = [];
    let parsedArr = 0;
    for (let i = 0; i < arrCap; i += 1) {
      if (parsedArr >= arrUsed || reader.peekU8(0) === 0x00) {
        reader.skip(1);
        continue;
      }
      const flags = reader.readU32();
      reader.skip(5);
      const pName = reader.readU32();
      const pDef = reader.readU32();
      const pNote = reader.readU32();
      const pStat = reader.readU32();
      reader.readI32();
      reader.readU16();
      const pGuid = reader.readU32();
      if (pGuid !== 0) reader.skip(20);
      const name = pName !== 0 ? reader.readLenStr() : '';
      const definition = pDef !== 0 ? reader.readLenStr() : '';
      const note = pNote !== 0 ? reader.readLenStr() : '';
      const arrStatus = pStat !== 0 ? reader.readLenStr() : '';
      parsedArr += 1;
      arrows.push({
        index: i,
        used: true,
        flags,
        name,
        definition,
        note,
        status: arrStatus,
      });
    }

    if (parsedAct !== actUsed || parsedArr !== arrUsed) return null;

    // Extra pool unused slots (e.g. 10 - 0 = 10 zero bytes)
    if (extraCap > extraUsed) {
      reader.skip(extraCap - extraUsed);
    }

    if (legacyExport) {
      reader.skip(LEGACY_PALETTE_AND_FONTS_SIZE);
    } else {
      skipBp1ModelTables(reader, entityCap, attrCap, dataUsageCap, fontCap, compact);
    }

    // Diagrams
    const diagrams: ParsedBp1Diagram[] = [];
    for (let d = 0; d < diagCap; d += 1) {
      const flags = reader.readU8();
      if (flags === 0) continue;
      reader.skip(0x25 - 1);
      const pStatus = reader.readU32();
      const p8 = reader.readU32();
      const pNode = reader.readU32();
      const p10 = reader.readU32();
      reader.readU16();
      reader.readU16();
      const isDecomp = reader.readI32();
      reader.readI32();
      const parentActIdx = reader.readI32();
      const parentDiagIdx = reader.readI32();
      const notationType = reader.readU8();
      const diagStatus = pStatus !== 0 ? reader.readLenStr() : '';
      if (p8 !== 0) reader.readLenStr();
      const nodeCode = pNode !== 0 ? reader.readLenStr() : '';
      if (p10 !== 0) reader.readLenStr();

      reader.skip(4);
      for (let g = 0; g < 5; g += 1) {
        const pg = reader.readU32();
        if (pg !== 0) reader.skip(20);
      }
      reader.skip(0x30);

      reader.readU32(); // c0
      reader.readU32(); // arrUsed
      const arrCap = reader.readU32();
      const hUsed = reader.readU32();
      const hSegCap = reader.readU32();
      const vUsed = reader.readU32();
      const vSegCap = reader.readU32();
      reader.readU32(); // noteUsed
      const noteCap = reader.readU32();
      reader.readU32(); // lblUsed
      const lblCap = reader.readU32();
      reader.readU32(); // boxUsed
      const boxCap = reader.readU32();
      if (hUsed > hSegCap || vUsed > vSegCap) return null;
      reader.skip(0x97 - 52);

      const boxes: ParsedBp1Box[] = [];
      for (let i = 0; i < boxCap; i += 1) {
        const pg = reader.readU32();
        if (pg !== 0) reader.skip(20);
        const boxIdx = reader.readI32();
        const fontIdx = reader.readI32();
        const actIdx = reader.readI32();
        const x1 = reader.readI32();
        const x2 = reader.readI32();
        const y1 = reader.readI32();
        const y2 = reader.readI32();
        reader.skip(14);
        if (x2 > x1 && y2 > y1) {
          boxes.push({ index: i, boxIdx, fontIdx, actIdx, x1, x2, y1, y2 });
        }
      }

      const hSegs: ParsedBp1Segment[] = [];
      for (let i = 0; i < hSegCap; i += 1) {
        const coord = reader.readI32();
        const a1 = reader.readI32();
        const a2 = reader.readI32();
        reader.readI32();
        const arrInstIdx = reader.readI32();
        const t1 = reader.readI32();
        const t2 = reader.readI32();
        const b1 = reader.readI32();
        const b2 = reader.readI32();
        reader.readU16();
        const sFlags = reader.readU8();
        const lineStyle = reader.readU8();
        if (i < hUsed) {
          hSegs.push({ axis: 'h', coord, a1, a2, arrInstIdx, t1, t2, b1, b2, flags: sFlags, lineStyle });
        }
      }

      const vSegs: ParsedBp1Segment[] = [];
      for (let i = 0; i < vSegCap; i += 1) {
        const coord = reader.readI32();
        const a1 = reader.readI32();
        const a2 = reader.readI32();
        reader.readI32();
        const arrInstIdx = reader.readI32();
        const t1 = reader.readI32();
        const t2 = reader.readI32();
        const b1 = reader.readI32();
        const b2 = reader.readI32();
        reader.readU16();
        const sFlags = reader.readU8();
        const lineStyle = reader.readU8();
        if (i < vUsed) {
          vSegs.push({ axis: 'v', coord, a1, a2, arrInstIdx, t1, t2, b1, b2, flags: sFlags, lineStyle });
        }
      }

      const arrowInstances: ParsedBp1ArrowInstance[] = [];
      for (let i = 0; i < arrCap; i += 1) {
        for (let k = 0; k < 3; k += 1) {
          const pg = reader.readU32();
          if (pg !== 0) reader.skip(20);
        }
        const labelIdx = reader.readI32();
        reader.skip(6);
        const active = reader.readU8();
        if (active !== 0) {
          arrowInstances.push({ index: i, labelIdx });
        }
      }

      const labels: ParsedBp1Label[] = [];
      for (let i = 0; i < lblCap; i += 1) {
        const left = reader.readI32();
        const top = reader.readI32();
        const right = reader.readI32();
        const bottom = reader.readI32();
        const pg = reader.readU32();
        if (pg !== 0) reader.skip(20);
        reader.skip(20); // fontIdx + squig
        const modelArrowIdx = reader.readI32();
        const arrInstIdx = reader.readI32();
        reader.readU8();
        const orient = reader.readU8();
        const used = reader.readU8() !== 0;
        reader.skip(4);
        if (used) {
          labels.push({ index: i, left, top, right, bottom, modelArrowIdx, arrInstIdx, orient, used });
        }
      }

      for (let i = 0; i < noteCap; i += 1) {
        const pg = reader.readU32();
        if (pg !== 0) reader.skip(20);
        reader.skip(26);
      }

      diagrams.push({
        index: d,
        flags,
        status: diagStatus,
        nodeCode,
        isDecomp,
        parentActIdx,
        parentDiagIdx,
        notationType,
        boxes,
        hSegs,
        vSegs,
        arrowInstances,
        labels,
      });
    }

    if (legacyExport && reader.remaining >= 1) {
      reader.readU8(); // trailing 0x00 byte
    }

    if (reader.remaining !== 0) return null;
    return {
      formatVersion,
      title,
      project,
      viewpoint,
      purpose,
      status,
      nodePrefix,
      durationUnit,
      activities,
      arrows,
      diagrams,
      bytesConsumed: reader.offset,
    };
  } catch {
    return null;
  }
}

function pointOf(s: ParsedBp1Segment, start: boolean): Point {
  const a = start ? s.a1 : s.a2;
  return s.axis === 'h' ? { x: a, y: s.coord } : { x: s.coord, y: a };
}

function unscalePoint(pt: Point): Point {
  return {
    x: KIT_DIAGRAM_RECT.x + (pt.x - BP_ACTIVE_LEFT) / BP_ACTIVE_WIDTH * KIT_DIAGRAM_RECT.width,
    y: KIT_DIAGRAM_RECT.y + (pt.y - BP_ACTIVE_TOP) / BP_ACTIVE_HEIGHT * KIT_DIAGRAM_RECT.height,
  };
}

function pointKey(pt: Point): string {
  return pt.x + ',' + pt.y;
}

// Horizontal and vertical pools are separate. Only directed endpoints of the
// same arrow instance form bends. A crossing alone never creates a vertex.
function readPaths(pd: ParsedBp1Diagram, notation: Notation) {
  const groups = new Map<number, ParsedBp1Segment[]>();
  for (const s of [...pd.hSegs, ...pd.vSegs]) {
    const list = groups.get(s.arrInstIdx) ?? [];
    list.push(s);
    groups.set(s.arrInstIdx, list);
  }
  const paths = [];
  for (const ai of pd.arrowInstances) {
    const group = groups.get(ai.index);
    if (!group) continue;
    const starts = new Map<string, ParsedBp1Segment[]>();
    for (const s of group) {
      const key = pointKey(pointOf(s, true));
      const list = starts.get(key) ?? [];
      list.push(s);
      starts.set(key, list);
    }
    const ends = new Set(group.map(s => pointKey(pointOf(s, false))));
    let next: ParsedBp1Segment | undefined = group.find(s => s.b1 >= 0 || (s.flags & 32) || !ends.has(pointKey(pointOf(s, true)))) ?? group[0];
    const segs: ParsedBp1Segment[] = [];
    while (next) {
      const list = starts.get(pointKey(pointOf(next, true)))!;
      list.splice(list.indexOf(next), 1);
      segs.push(next);
      next = starts.get(pointKey(pointOf(next, false)))?.[0];
    }
    if (segs.length !== group.length) throw new Error('Disconnected BPwin segments');
    const first = segs[0]!;
    const last = segs[segs.length - 1]!;
    const source = first.b1 < 0 && !(first.flags & 32) ? pointKey(pointOf(first, true)) : undefined;
    const target = last.b2 < 0 && !(last.flags & 64) ? pointKey(pointOf(last, false)) : undefined;
    paths.push({ ai, segs, source, target });
  }
  if (notation !== 'DFD') return paths;

  // DFD has no vertex records. Expand shared trunks into complete data flows.
  const flows = [];
  const pending = paths.filter(p => !p.source);
  let budget = 4 * (pd.hSegs.length + pd.vSegs.length);
  while (pending.length) {
    const path = pending.pop()!;
    if (!path.target) flows.push(path);
    else {
      const arms = paths.filter(p => p.source === path.target);
      if (!arms.length) throw new Error('Missing BPwin data flow arm');
      for (const arm of arms) {
        budget -= path.segs.length + arm.segs.length;
        if (budget < 0) throw new Error('Excessive BPwin flow expansion');
        pending.push({ ...arm, source: undefined, segs: [...path.segs, ...arm.segs] });
      }
    }
  }
  return flows;
}

function unscaleRectFromBp(box: ParsedBp1Box): Rect {
  const x = Math.round(KIT_DIAGRAM_RECT.x + ((box.x1 - BP_ACTIVE_LEFT) / BP_ACTIVE_WIDTH) * KIT_DIAGRAM_RECT.width);
  const y = Math.round(KIT_DIAGRAM_RECT.y + ((box.y1 - BP_ACTIVE_TOP) / BP_ACTIVE_HEIGHT) * KIT_DIAGRAM_RECT.height);
  const w = Math.max(1, Math.round(((box.x2 - box.x1) / BP_ACTIVE_WIDTH) * KIT_DIAGRAM_RECT.width));
  const h = Math.max(1, Math.round(((box.y2 - box.y1) / BP_ACTIVE_HEIGHT) * KIT_DIAGRAM_RECT.height));
  return {
    x,
    y,
    width: w,
    height: h,
  };
}

function inferAttachmentSide(box: ParsedBp1Box, pt: Point): Side {
  const dLeft = Math.abs(pt.x - box.x1);
  const dRight = Math.abs(pt.x - box.x2);
  const dTop = Math.abs(pt.y - box.y1);
  const dBot = Math.abs(pt.y - box.y2);
  const minD = Math.min(dLeft, dRight, dTop, dBot);
  if (minD === dTop) return 'top';
  if (minD === dBot) return 'bottom';
  if (minD === dRight) return 'right';
  return 'left';
}

function inferBoundarySide(pt: Point, axis: 'h' | 'v'): Side {
  if (axis === 'h') {
    return pt.x > 650 ? 'right' : 'left';
  }
  return pt.y > 350 ? 'bottom' : 'top';
}

function bpNotation(notationType: number): Notation {
  if (notationType === 1) return 'DFD';
  if (notationType === 2) return 'IDEF3';
  return 'IDEF0';
}

function cleanBpwinName(raw: string, fallback: string): string {
  const first = raw.trim();
  if (!first) return fallback;
  return first.replace(/\n-{3,}\n/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Imports a parsed native AllFusion BPwin 4.1 `.bp1` binary into a ProjectDocument.
 */
export function importBp1ToProject(
  bytes: Uint8Array,
  ids: IdGeneratorPort,
  nowIso: string,
): ProjectDocument | null {
  const sequence: string[] = [];
  const project = projectFromBytes(bytes, {
    nextId(prefix) {
      const id = ids.nextId(prefix);
      sequence.push(id);
      return id;
    },
  }, nowIso);
  // Bound the additional storage cost in local-first projects.
  if (project && bytes.length <= 1_048_576 && sequence.length <= 100_000) {
    let hex = '';
    for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
    project.bp1Source = { hex, ids: sequence };
  }
  return project;
}

function projectFromBytes(bytes: Uint8Array, ids: IdGeneratorPort, nowIso: string): ProjectDocument | null {
  const parsed = parseBp1(bytes);
  if (!parsed || parsed.diagrams.length === 0) return null;

  const projectId = projectIdSchema.parse(ids.nextId('proj'));
  const modelId = modelIdSchema.parse(ids.nextId('mdl'));
  const statusUpper = parsed.status.toUpperCase();
  const validStatus =
    statusUpper === 'DRAFT' || statusUpper === 'RECOMMENDED' || statusUpper === 'PUBLICATION'
      ? statusUpper
      : 'WORKING';

  const activities = new Map(parsed.activities.map(a => [a.index, a]));
  const arrows = new Map(parsed.arrows.map(a => [a.index, a]));
  const nodeIdsByActIdx = new Map<number, NodeId>();
  const diagIds = parsed.diagrams.map(() => diagramIdSchema.parse(ids.nextId('diag')));
  const dictionary: ProcessModel['dictionary'] = [];
  const conceptIdByArrIdx = new Map<number, ConceptId>();
  const storeConceptByName = new Map<string, ConceptId>();
  const extConceptByName = new Map<string, ConceptId>();

  const presNodes: ProjectDocument['presentation']['nodes'] = {};
  const presPages: ProjectDocument['presentation']['pages'] = {};
  const presAnchors: ProjectDocument['presentation']['anchors'] = {};
  const endOffsets: ProjectDocument['presentation']['endOffsets'] = {};
  const presRelations: ProjectDocument['presentation']['relations'] = {};
  const diagrams: Diagram[] = [];
  const decompositions: ProcessModel['decompositions'] = [];

  for (let i = 0; i < parsed.arrows.length; i += 1) {
    const arr = parsed.arrows[i]!;
    const cid = conceptIdSchema.parse(ids.nextId('conc'));
    conceptIdByArrIdx.set(arr.index, cid);
    dictionary.push({
      id: cid,
      kind: 'flow',
      name: arr.name,
      definition: arr.definition,
      parts: [],
    });
  }

  for (let dIdx = 0; dIdx < parsed.diagrams.length; dIdx += 1) {
    const pd = parsed.diagrams[dIdx]!;
    const diagId = diagIds[dIdx]!;
    const notation = bpNotation(pd.notationType);
    const nodes: Node[] = [];
    const boxByActIdx = new Map<number, ParsedBp1Box>();

    for (const box of pd.boxes) {
      if (boxByActIdx.has(box.actIdx)) continue;
      boxByActIdx.set(box.actIdx, box);
      const act = activities.get(box.actIdx);
      const nodeId = nodeIdSchema.parse(ids.nextId('node'));
      nodeIdsByActIdx.set(box.actIdx, nodeId);

      const rawName = act?.name ?? '';
      const cleanName = cleanBpwinName(rawName, `Блок ${box.boxIdx + 1}`);
      const abc = act && (act.duration > 0 || act.frequency !== 1)
        ? { frequency: act.frequency, duration: act.duration, costs: {} }
        : undefined;

      let node: Node;
      if (act?.boxType === 4) {
        const key = cleanName;
        let cid = storeConceptByName.get(key);
        if (!cid) {
          cid = conceptIdSchema.parse(ids.nextId('conc'));
          storeConceptByName.set(key, cid);
          dictionary.push({ id: cid, kind: 'store', name: key, definition: act.definition, });
        }
        node = { id: nodeId, kind: 'store', concept: cid };
      } else if (act?.boxType === 5) {
        const key = cleanName;
        let cid = extConceptByName.get(key);
        if (!cid) {
          cid = conceptIdSchema.parse(ids.nextId('conc'));
          extConceptByName.set(key, cid);
          dictionary.push({ id: cid, kind: 'external', name: key, definition: act.definition });
        }
        node = { id: nodeId, kind: 'external', concept: cid };
      } else if (act?.boxType === 6) {
        node = { id: nodeId, kind: 'referent', name: cleanName, referentType: 'uow', target: { unresolved: cleanName } };
      } else if (act && (act.boxType === 7 || act.boxType === 11)) {
        node = { id: nodeId, kind: 'junction', op: act.boxType === 11 ? 'xor' : 'andAsync', intent: 'out' };
      } else if (notation === 'DFD' || act?.boxType === 2) {
        node = { id: nodeId, kind: 'process', name: cleanName, definition: act?.definition, abc };
      } else if (notation === 'IDEF3' || act?.boxType === 3) {
        node = { id: nodeId, kind: 'uow', name: cleanName, context: '', elaboration: act?.definition ?? '', abc };
      } else {
        node = { id: nodeId, kind: 'activity', name: cleanName, definition: act?.definition, abc };
      }
      nodes.push(node);
      presNodes[nodeId] = { bounds: unscaleRectFromBp(box), pinned: false };
    }

    const boundaries: Boundary[] = [];
    const relations: Relation[] = [];
    const networks: Diagram['networks'] = [];

    const paths = readPaths(pd, notation);
    const vertices = new Map<string, Diagram['networks'][number]['vertices'][number]>();
    const owners = new Map<string, Diagram['networks'][number]>();
    const labels = new Map(pd.labels.map(l => [l.index, l]));
    const unnamed = new Map<number, ConceptId>();
    for (const { ai, segs, source, target } of paths) {
      const labelEntry = labels.get(ai.labelIdx);
      const mArrIdx = labelEntry?.modelArrowIdx ?? -1;
      let cid = conceptIdByArrIdx.get(mArrIdx);
      if (!cid && notation !== 'IDEF3') {
        const key = ai.labelIdx < 0 ? -1 - ai.index : ai.labelIdx;
        cid = unnamed.get(key);
        if (!cid) {
          cid = conceptIdSchema.parse(ids.nextId('conc'));
          unnamed.set(key, cid);
          dictionary.push({ id: cid, kind: 'flow', name: '', definition: '', parts: [] });
        }
      }
      const first = segs[0]!;
      const last = segs[segs.length - 1]!;
      const pStart = pointOf(first, true);
      const pEnd = pointOf(last, false);
      const makeEndpoint = (act: number, pt: Point, axis: 'h' | 'v', key?: string): Relation['from']['at'] => {
        if (act >= 0) {
          const box = boxByActIdx.get(act);
          const node = nodeIdsByActIdx.get(act);
          if (!box || !node) throw new Error('Unknown BPwin box');
          return { node, side: inferAttachmentSide(box, pt) };
        }
        if (key && notation === 'IDEF0') {
          let vertex = vertices.get(key);
          if (!vertex) {
            vertex = {
              id: vertexIdSchema.parse(ids.nextId('vtx')),
              kind: paths.filter(p => p.source === key).length > 1 ? 'branch' : 'join',
            };
            vertices.set(key, vertex);
            presAnchors[vertex.id] = unscalePoint(pt);
          }
          return { vertex: vertex.id };
        }
        if (!cid) throw new Error('Missing BPwin endpoint');
        const id = boundaryIdSchema.parse(ids.nextId('bnd'));
        boundaries.push({ id, side: inferBoundarySide(pt, axis), order: boundaries.length, concept: cid, origin: 'authored' });
        presAnchors[id] = unscalePoint(pt);
        return { boundary: id };
      };

      const fromAt = makeEndpoint(first.b1, pStart, first.axis, source);
      const toAt = makeEndpoint(last.b2, pEnd, last.axis, target);
      const relId = relationIdSchema.parse(ids.nextId('rel'));
      const fromEnd = { id: endIdSchema.parse(ids.nextId('end')), at: fromAt, order: 0 };
      const toEnd = { id: endIdSchema.parse(ids.nextId('end')), at: toAt, order: 0 };

      for (const [end, boxId, point] of [[fromEnd, first.b1, pStart], [toEnd, last.b2, pEnd]] as const) {
        const box = boxByActIdx.get(boxId);
        if (!box || !('node' in end.at)) continue;
        const fraction = end.at.side === 'left' || end.at.side === 'right'
          ? (point.y - box.y1) / (box.y2 - box.y1)
          : (point.x - box.x1) / (box.x2 - box.x1);
        endOffsets[end.id] = Math.max(0, Math.min(1, fraction));
      }

      if (notation === 'DFD') {
        relations.push({
          id: relId,
          kind: 'dataFlow',
          from: fromEnd,
          to: toEnd,
          concept: cid!,
          arrowHead: segs.some((s) => s.lineStyle === 0x03) ? 'double' : 'single',
        });
      } else if (notation === 'IDEF3') {
        const lblText = arrows.get(mArrIdx)?.name ?? '';
        relations.push({
          id: relId,
          kind: 'precedence',
          from: fromEnd,
          to: toEnd,
          label: lblText,
        });
      } else {
        const a = source ? owners.get(source) : undefined;
        const b = target ? owners.get(target) : undefined;
        const net: Diagram['networks'][number] = a ?? b ?? { id: networkIdSchema.parse(ids.nextId('net')), vertices: [] };
        if (!a && !b) networks.push(net);
        if (a && b && a !== b) {
          a.vertices.push(...b.vertices);
          for (const [key, owner] of owners) if (owner === b) owners.set(key, a);
          for (const r of relations) if (r.kind === 'segment' && r.network === b.id) r.network = a.id;
          networks.splice(networks.indexOf(b), 1);
        }
        for (const key of [source, target]) {
          if (!key || owners.has(key)) continue;
          owners.set(key, net);
          net.vertices.push(vertices.get(key)!);
        }
        const netId = net.id;
        relations.push({
          id: relId,
          kind: 'segment',
          from: fromEnd,
          to: toEnd,
          network: netId,
          concept: cid!,
        });
      }

      const waypoints = segs.slice(1).map(s => unscalePoint(pointOf(s, true)));
      const labelAt = labelEntry && labelEntry.arrInstIdx === ai.index
        ? unscalePoint({ x: (labelEntry.left + labelEntry.right) / 2, y: (labelEntry.top + labelEntry.bottom) / 2 })
        : undefined;
      presRelations[relId] = { waypoints, labelAt };
    }
    for (const node of nodes) {
      if (node.kind !== 'junction') continue;
      const incoming = relations.filter(r => 'node' in r.to.at && r.to.at.node === node.id).length;
      if (incoming > 1) node.intent = 'in';
    }

    const diagTitle = dIdx === 0
      ? (parsed.title || 'Контекст')
      : (cleanBpwinName(activities.get(pd.parentActIdx)?.name ?? '', `Диаграмма ${pd.nodeCode || dIdx + 1}`));

    diagrams.push({
      id: diagId,
      title: diagTitle,
      notation,
      nodes,
      relations,
      boundaries,
      networks,
      ...(notation === 'DFD' ? { dfdStyle: 'ganeSarson' as const } : {}),
    });

    presPages[diagId] = createDefaultPagePresentation(
      diagTitle,
      pd.nodeCode === '0' ? 'A-0' : `A${pd.nodeCode.replace(/^0\.?/, '').replaceAll('.', '')}`,
      parsed.project,
      nowIso.slice(0, 10),
      parsed.title,
      true,
      'kit-ru',
    );

    if (dIdx > 0 && pd.isDecomp > 0) {
      const parentNode = nodeIdsByActIdx.get(pd.parentActIdx);
      if (parentNode) {
        decompositions.push({
          id: decompositionIdSchema.parse(ids.nextId('dec')),
          parentNode,
          child: diagId,
          policy: notation === 'DFD'
            ? (activities.get(pd.parentActIdx)?.boxType === 2 ? 'balance' : 'toDfd')
            : notation === 'IDEF3'
              ? (activities.get(pd.parentActIdx)?.boxType === 3 ? 'scenario' : 'toIdef3')
              : 'icom',
          bindings: [],
        });
      }
    }
  }

  const rootDiagId = diagIds[0]!;

  return {
    format: 'casemodel.bpw',
    schemaVersion: 1,
    appVersion: APP_VERSION,
    id: projectId,
    revision: 0,
    meta: {
      title: parsed.title || 'Импортированная модель BPwin',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    models: [
      {
        kind: 'process',
        id: modelId,
        title: parsed.title || 'BPwin Model',
        purpose: parsed.purpose.replace(/^purpose:\s*/i, ''),
        viewpoint: parsed.viewpoint.replace(/^viewpoint:\s*/i, ''),
        author: parsed.project,
        root: rootDiagId,
        diagrams,
        decompositions,
        dictionary,
        abcSettings: {
          currency: 'руб.',
          durationUnit: bp1ToDurationUnit(parsed.durationUnit),
        },
        status: validStatus,
      },
    ],
    presentation: {
      nodes: presNodes,
      anchors: presAnchors,
      endOffsets,
      relations: presRelations,
      styles: {},
      pages: presPages,
    },
  };
}
