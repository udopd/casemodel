import { err, ok, type Result } from '../common/primitives';
import { projectDocumentSchema, type ProjectDocument } from '../process/document';

export const SUPPORTED_FORMAT_ID = 'casemodel.bpw' as const;
export const CURRENT_SCHEMA_VERSION = 1 as const;

export type EnvelopeHeaderError = 'unsupportedFormat' | 'unsupportedVersion' | 'invalidStructure';

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates the envelope header and runs pure v1 migrations on a copy if applicable.
 * Version 1 has no legacy migrations; unsupported formats or future versions fail safely.
 */
export function migrateAndParseDocumentShape(
  raw: unknown,
): Result<ProjectDocument, EnvelopeHeaderError> {
  if (!isPlainRecord(raw)) {
    return err('invalidStructure');
  }

  if (raw.format !== SUPPORTED_FORMAT_ID) {
    return err('unsupportedFormat');
  }

  const version = raw.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return err('unsupportedVersion');
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return err('unsupportedVersion');
  }

  const cloned: unknown = JSON.parse(JSON.stringify(raw));
  const parsed = projectDocumentSchema.safeParse(cloned);
  if (!parsed.success) {
    return err('invalidStructure');
  }

  return ok(parsed.data);
}
