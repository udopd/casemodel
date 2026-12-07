import type { ProjectDocument } from '../project';

export type MigrationResult =
  | { ok: true; value: unknown }
  | { ok: false; error: 'unsupportedFormat' | 'unsupportedVersion' };

export function migrateToLatest(raw: unknown): MigrationResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'unsupportedFormat' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'casemodel.bpw') {
    return { ok: false, error: 'unsupportedFormat' };
  }
  if (
    typeof obj.schemaVersion !== 'number' ||
    !Number.isInteger(obj.schemaVersion) ||
    obj.schemaVersion !== 1
  ) {
    return { ok: false, error: 'unsupportedVersion' };
  }
  return { ok: true, value: structuredClone(raw) as ProjectDocument };
}
