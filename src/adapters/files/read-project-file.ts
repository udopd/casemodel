import { err, ok, type Result } from '../../core/ports/result';
import type { OpenFileError } from '../../core/schema/persistence/repository';

export async function readProjectFile(file: File, maxBytes: number): Promise<Result<Uint8Array, OpenFileError>> {
  if (file.size > maxBytes) return err('tooLarge');
  try {
    return ok(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return err('invalidStructure');
  }
}
