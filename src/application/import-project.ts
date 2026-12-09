import { importBpxToProject } from '../core/generators/bpx';
import { importIdlToProject } from '../core/generators/idl';
import { importPmxmlToProject } from '../core/generators/pmxml';
import type { ClockPort, IdGeneratorPort } from '../core/ports/jobs';
import type { FileImportPort } from '../core/ports/repository';
import { err, type Result } from '../core/ports/result';
import type { OpenFileError } from '../core/schema/persistence/repository';
import type { ProjectDocument } from '../core/schema/project';
import { decodeProjectDocument } from '../core/validators/structure';

export const MAX_PROJECT_FILE_BYTES = 10 * 1024 * 1024;

export async function importProjectBytes(
  fileName: string,
  bytes: Uint8Array,
  ports: { ids: IdGeneratorPort; clock: ClockPort; json: FileImportPort },
): Promise<Result<ProjectDocument, OpenFileError>> {
  if (bytes.byteLength > MAX_PROJECT_FILE_BYTES) return err('tooLarge');
  const suffix = fileName.toLowerCase().split('.').pop();
  if (suffix === 'bp1') return err('unsupportedFormat');
  if (suffix !== 'idl' && suffix !== 'bpx' && suffix !== 'xml') {
    return ports.json.openFile(bytes);
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1251').decode(bytes);
  }
  const now = ports.clock.nowIso();
  try {
    const project = suffix === 'idl'
      ? importIdlToProject(text, ports.ids, now)
      : importPmxmlToProject(text, ports.ids, now) ?? importBpxToProject(text, ports.ids, now);
    return project ? decodeProjectDocument(project) : err('unsupportedFormat');
  } catch {
    return err('invalidStructure');
  }
}
