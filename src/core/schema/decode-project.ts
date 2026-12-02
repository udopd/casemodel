import { z } from "zod";
import type { Result } from "../ports/result.ts";
import { validateStructure, type StructureIssue } from "../validators/structure.ts";
import { UInt } from "./common/primitives.ts";
import { PROJECT_FORMAT, ProjectDocument, SCHEMA_VERSION } from "./project.ts";

const Format = z.object({ format: z.literal(PROJECT_FORMAT) });
const Version = z.object({ schemaVersion: UInt });

export type DecodeError =
  | { code: "unsupportedFormat" | "unsupportedVersion" }
  | { code: "invalidStructure"; phase: "shape"; paths: PropertyKey[][] }
  | { code: "invalidStructure"; phase: "references"; issue: StructureIssue };

export function decodeProject(raw: unknown): Result<ProjectDocument, DecodeError> {
  if (!Format.safeParse(raw).success) return { ok: false, error: { code: "unsupportedFormat" } };
  const version = Version.safeParse(raw);
  if (!version.success || version.data.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, error: { code: "unsupportedVersion" } };
  }

  const parsed = ProjectDocument.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: { code: "invalidStructure", phase: "shape", paths: parsed.error.issues.map(({ path }) => path) },
    };
  }

  const structure = validateStructure(parsed.data);
  if (!structure.ok) {
    return { ok: false, error: { code: "invalidStructure", phase: "references", issue: structure.error } };
  }
  return { ok: true, value: parsed.data };
}
