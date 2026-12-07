import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDemoBpwinProject } from '../../src/core/engine/factory';
import { checkModel } from '../../src/core/validators/check-model';
import { decodeProjectDocument } from '../../src/core/validators/structure';

class SeqIds {
  private n = 0;
  nextId(prefix = 'id'): string {
    this.n += 1;
    return `${prefix}_${this.n}`;
  }
}

describe('Schema, decoding, and structural integrity', () => {
  it('round-trips shared v1 fixture while retaining semantic errors', () => {
    const raw = JSON.parse(
      readFileSync(resolve(process.cwd(), 'tests/fixtures/shared/v1-sample.json'), 'utf8'),
    ) as unknown;

    const res = decodeProjectDocument(raw);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const issues = checkModel(res.value);
    expect(issues.some((i) => i.ruleId === 'IDEF0-003')).toBe(true);
    expect(issues.some((i) => i.ruleId === 'IDEF0-004')).toBe(true);
  });

  it('rejects unsupported future schema versions and corrupt references', () => {
    const raw = JSON.parse(
      readFileSync(resolve(process.cwd(), 'tests/fixtures/shared/v1-sample.json'), 'utf8'),
    ) as Record<string, unknown>;

    const future = { ...raw, schemaVersion: 99 };
    const futureRes = decodeProjectDocument(future);
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) expect(futureRes.error).toBe('unsupportedVersion');

    const corrupt = structuredClone(raw) as {
      models: { diagrams: { relations: { to: { at: { node: string } } }[] }[] }[];
    };
    corrupt.models[0]!.diagrams[0]!.relations[0]!.to.at.node = 'missing_node_xyz';
    const corruptRes = decodeProjectDocument(corrupt);
    expect(corruptRes.ok).toBe(false);
    if (!corruptRes.ok) expect(corruptRes.error).toBe('invalidStructure');
  });

  it('validates demo 8-diagram AllFusion BPwin showcase cleanly', () => {
    const demo = createDemoBpwinProject('2026-12-07T12:00:00.000Z', new SeqIds(), 'ru');
    const decoded = decodeProjectDocument(JSON.parse(JSON.stringify(demo)));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.value.models[0].diagrams.length).toBe(8);
    const issues = checkModel(decoded.value);
    expect(issues).toEqual([]);
  });
});
