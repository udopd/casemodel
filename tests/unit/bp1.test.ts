import { createBp1PaletteAndFontsTemplate } from '../../src/core/generators/bp1-template';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDemoBpwinProject, createEmptyBpwinProject } from '../../src/core/engine/factory';
import {
  BP1_FORMAT_VERSION,
  BP1_MAGIC,
  decodeWin1251,
  exportProjectToBp1,
  importBp1ToProject,
  parseBp1,
  encodeWin1251,
} from '../../src/core/generators/bp1';
import type { IdGeneratorPort } from '../../src/core/ports/jobs';
import { decodeProjectDocument } from '../../src/core/validators/structure';

function makeDeterministicIds(): IdGeneratorPort {
  let seq = 1;
  return {
    nextId: (prefix) => `${prefix}_${seq++}`,
  };
}

const NOW_ISO = '2026-12-09T12:00:00.000Z';

describe('Native BPwin 4.1 (.bp1) binary format', () => {
  it('encodes and decodes Windows-1251 Russian Cyrillic faithfully', () => {
    const sample = 'Администрирование концертного тура №1 — «Ёлка» (AS-IS)';
    const bytes = encodeWin1251(sample);
    expect(decodeWin1251(bytes)).toBe(sample);
  });

  it('exports empty IDEF0, DFD, and IDEF3 models with valid BPwin header and full byte round-trip', () => {
    for (const notation of ['IDEF0', 'DFD', 'IDEF3'] as const) {
      const doc = createEmptyBpwinProject({
        title: `Тест ${notation}`,
        author: 'Тестер',
        purpose: 'Проверка экспорта',
        viewpoint: 'Аналитик',
        rootActivityName: `Корень ${notation}`,
        notation,
        nowIso: NOW_ISO,
        ids: makeDeterministicIds(),
      });

      const bin = exportProjectToBp1(doc);
      expect(decodeWin1251(bin.subarray(0, 5))).toBe(BP1_MAGIC);
      expect(bin[5]).toBe(0);
      const header = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
      expect(header.getUint16(6, true)).toBe(BP1_FORMAT_VERSION);
      expect(header.getUint32(0x10c, true)).toBe(1); // active diagrams
      expect(header.getUint32(0x110, true)).toBe(2); // includes an unused diagram slot
      expect(header.getUint32(0x124, true)).toBe(0); // active ERwin entities
      expect(header.getUint32(0x128, true)).toBe(1); // includes one empty entity slot

      const parsed = parseBp1(bin);
      expect(parsed).not.toBeNull();
      expect(parsed?.bytesConsumed).toBe(bin.byteLength);
      expect(parsed?.title).toBe(`Тест ${notation}`);
      expect(parsed?.diagrams.length).toBe(1);
      expect(parsed?.diagrams[0]?.boxes.length).toBe(1);
      expect(parsed?.activities[0]?.name).toBe(`Корень ${notation}`);

      const reimported = importBp1ToProject(bin, makeDeterministicIds(), NOW_ISO);
      expect(reimported).not.toBeNull();
      const validated = decodeProjectDocument(reimported);
      expect(validated.ok).toBe(true);
      if (validated.ok) {
        expect(validated.value.models[0].diagrams[0]?.notation).toBe(notation);
        expect(validated.value.models[0].diagrams[0]?.nodes.length).toBe(1);
      }
    }
  });

  it('exports demo hybrid model (IDEF0 + DFD + IDEF3) and round-trips through parse and decode', () => {
    const demo = createDemoBpwinProject(NOW_ISO, makeDeterministicIds(), 'ru');
    const bin = exportProjectToBp1(demo);
    const parsed = parseBp1(bin);

    expect(parsed).not.toBeNull();
    expect(parsed?.bytesConsumed).toBe(bin.byteLength);
    expect(parsed?.diagrams.length).toBeGreaterThanOrEqual(4);
    expect(parsed?.diagrams[0]?.nodeCode).toBe('0');
    expect(parsed?.diagrams[1]?.nodeCode).toBe('0.0');
    expect(parsed?.activities.length).toBeGreaterThanOrEqual(10);
    expect(parsed?.arrows.length).toBeGreaterThan(0);

    for (const act of parsed?.activities ?? []) {
      expect(act.siblingOrNum).not.toBe(act.index);
    }
    const d1Idef0Boxes = parsed?.diagrams[1]?.boxes ?? [];
    for (let bi = 0; bi < d1Idef0Boxes.length; bi += 1) {
      const act = parsed?.activities[d1Idef0Boxes[bi]!.actIdx];
      expect(act?.siblingOrNum).toBe(bi === 0 ? -1 : d1Idef0Boxes[bi - 1]!.actIdx);
    }

    const totalH = parsed?.diagrams.reduce((acc, d) => acc + d.hSegs.length, 0) ?? 0;
    const totalV = parsed?.diagrams.reduce((acc, d) => acc + d.vSegs.length, 0) ?? 0;
    expect(totalH + totalV).toBeGreaterThan(0);

    const decomposition = parsed?.diagrams[1];
    const branchSegments = [...(decomposition?.hSegs ?? []), ...(decomposition?.vSegs ?? [])]
      .filter((segment) => segment.t1 === -1 || segment.t2 === -1);
    expect(branchSegments).toHaveLength(3);
    const sharedLabels = new Set(
      branchSegments.map((segment) => decomposition?.arrowInstances[segment.arrInstIdx]?.labelIdx),
    );
    expect([...sharedLabels]).toEqual([expect.any(Number)]);

    const reimported = importBp1ToProject(bin, makeDeterministicIds(), NOW_ISO);
    expect(reimported).not.toBeNull();
    const validated = decodeProjectDocument(reimported);
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.value.models[0].diagrams.length).toBe(parsed?.diagrams.length);
      expect(validated.value.models[0].decompositions.length).toBeGreaterThan(0);
    }
  });

  it('parses local BPwin 4.1 reference .bp1 files byte-for-byte when present', () => {
    const samples = ['Концертный тур.bp1', 'Жигалов_Концертный_тур_оформление.bp1'];
    for (const file of samples) {
      const fullPath = resolve(process.cwd(), file);
      if (!existsSync(fullPath)) continue;
      const bytes = new Uint8Array(readFileSync(fullPath));
      const parsed = parseBp1(bytes);
      expect(parsed).not.toBeNull();
      expect(parsed?.bytesConsumed).toBe(bytes.byteLength);
      expect(parsed?.diagrams.length).toBe(5);
      expect(parsed?.activities.length).toBe(63);
      expect(parsed?.arrows.length).toBe(97);

      const imported = importBp1ToProject(bytes, makeDeterministicIds(), NOW_ISO);
      expect(imported).not.toBeNull();
      const validated = decodeProjectDocument(imported);
      expect(validated.ok).toBe(true);
      if (validated.ok) {
        const reexported = exportProjectToBp1(validated.value);
        const reparsed = parseBp1(reexported);
        expect(reparsed).not.toBeNull();
        expect(reparsed?.bytesConsumed).toBe(reexported.byteLength);
        expect(reparsed?.diagrams.length).toBe(validated.value.models[0].diagrams.length);
      }
    }
  });
});

it('reads a compact header with one profile and rejects truncated pools', () => {
  const bin = Buffer.from(exportProjectToBp1(createDemoBpwinProject(NOW_ISO, makeDeterministicIds(), 'ru')));
  let end = 588;
  for (let i = 0; i < 77; i++) end += 4 + bin.readUInt32LE(end);
  const bitmap = bin.indexOf('Default Bitmap') - 4;
  const palette = bin.indexOf(createBp1PaletteAndFontsTemplate());
  expect(palette).toBeGreaterThan(bitmap);
  const compact = Buffer.concat([
    bin.subarray(0, end), bin.subarray(bitmap - 12, palette + 76), bin.subarray(palette + 116),
  ]);
  const doc = importBp1ToProject(compact, makeDeterministicIds(), NOW_ISO);
  expect(doc).toBeTruthy();
  expect(Buffer.from(exportProjectToBp1(doc!)).equals(compact)).toBe(true);
  expect(parseBp1(compact.subarray(0, -1))).toBeNull();
  expect(parseBp1(Buffer.concat([compact, Buffer.of(0)]))).toBeNull();
});

it('rebuilds edited BPwin nodes instead of returning stale original bytes', () => {
  const bin = exportProjectToBp1(createDemoBpwinProject(NOW_ISO, makeDeterministicIds(), 'ru'));
  const project = importBp1ToProject(bin, makeDeterministicIds(), NOW_ISO)!;
  const root = project.models[0].diagrams[0]!.nodes[0]!;
  if (root.kind !== 'activity') throw new Error('Expected an activity');
  root.name = 'Изменённое название';
  const exported = exportProjectToBp1(project);
  expect(parseBp1(exported)?.activities[0]?.name).toBe(root.name);
  expect(decodeProjectDocument(importBp1ToProject(exported, makeDeterministicIds(), NOW_ISO)).ok).toBe(true);
});

it.skipIf(!process.env.BP1_GAME_SAMPLE)('round-trips the local game development model', () => {
  const bytes = readFileSync(process.env.BP1_GAME_SAMPLE!);
  const result = decodeProjectDocument(importBp1ToProject(bytes, makeDeterministicIds(), NOW_ISO));
  if (!result.ok) throw new Error(result.error);
  const doc = result.value;
  expect(Buffer.from(exportProjectToBp1(doc)).equals(bytes)).toBe(true);
  const model = doc.models[0];
  expect(model.decompositions).toHaveLength(4);
  const counts = (project: typeof doc) => project.models[0].diagrams.map(d => [
    d.notation, d.nodes.length, d.relations.length, d.networks.flatMap(n => n.vertices).length,
  ]);
  expect(counts(doc)).toEqual([
    ['IDEF0', 1, 17, 0], ['IDEF0', 4, 67, 20], ['IDEF0', 4, 56, 18],
    ['DFD', 11, 27, 0], ['IDEF3', 39, 43, 0],
  ]);
  model.title = 'Новая игра';
  expect(parseBp1(exportProjectToBp1(doc))?.title).toBe(model.title);
  delete doc.bp1Source;
  const rebuilt = importBp1ToProject(exportProjectToBp1(doc), makeDeterministicIds(), NOW_ISO);
  expect(decodeProjectDocument(rebuilt).ok).toBe(true);
  expect(counts(rebuilt!)).toEqual(counts(doc));
});
