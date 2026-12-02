import { describe, expect, it } from 'vitest';
import {
  deriveDisplayCodes,
  diagramIdSchema,
  jobIdSchema,
  openIdSchema,
  type ProjectDocument,
} from '@/core/schema';
import { checkWholeModel, summarizeModelValidation } from '@/core/validators/check-model';
import { decodeProjectDocument, validateStructure } from '@/core/validators/structure';
import { createSharedSampleProject } from '../../fixtures/shared/sample-project';

describe('S2 shared contracts, fixture, and structural validation', () => {
  it('validates the shared v1 fixture round-trip while retaining its wrong-side IDEF0 violation', () => {
    const sample = createSharedSampleProject();

    const jsonRoundTrip: unknown = JSON.parse(JSON.stringify(sample));
    const decoded = decodeProjectDocument(jsonRoundTrip);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.value).toEqual(sample);

    const model = decoded.value.models[0]!;
    const codes = deriveDisplayCodes(model);
    expect(codes.diagramCodes.get(model.root)).toBe('A-0');
    expect(codes.nodeCodes.get(model.diagrams[0]!.nodes[0]!.id)).toBe('A0');

    const checkReply = checkWholeModel(
      {
        openId: openIdSchema.parse('open_test_1'),
        projectId: decoded.value.id,
        modelId: model.id,
        revision: decoded.value.revision,
        jobId: jobIdSchema.parse('job_test_1'),
        task: 'check',
      },
      decoded.value,
    );

    expect(checkReply.result.ok).toBe(true);
    if (!checkReply.result.ok) return;

    const ruleIds = checkReply.result.value.issues.map((i) => i.ruleId);
    expect(ruleIds).toContain('IDEF0-003');
    expect(ruleIds).toContain('IDEF0-004');
  });

  it('rejects unsupported formats, future schema versions, missing refs, and hierarchy cycles', () => {
    const sample = createSharedSampleProject();

    expect(decodeProjectDocument({ format: 'legacy.bp1', schemaVersion: 1 })).toEqual({
      ok: false,
      error: 'unsupportedFormat',
    });
    expect(decodeProjectDocument({ format: 'casemodel.bpw', schemaVersion: 99 })).toEqual({
      ok: false,
      error: 'unsupportedVersion',
    });

    // Missing node reference in relation
    const brokenRef: ProjectDocument = JSON.parse(JSON.stringify(sample)) as ProjectDocument;
    brokenRef.models[0]!.diagrams[1]!.relations[0]!.to.at = {
      node: 'nod_does_not_exist' as ProjectDocument['models'][0]['diagrams'][0]['nodes'][0]['id'],
      side: 'left',
    };
    expect(validateStructure(brokenRef).ok).toBe(false);
    expect(decodeProjectDocument(brokenRef)).toEqual({ ok: false, error: 'invalidStructure' });

    // Hierarchy cycle: child decomposes back to root
    const cyclic: ProjectDocument = JSON.parse(JSON.stringify(sample)) as ProjectDocument;
    cyclic.models[0]!.decompositions[0]!.child = cyclic.models[0]!.root;
    expect(validateStructure(cyclic).ok).toBe(false);

    // Self-loop with duplicate EndId
    const selfLoopDupEnd: ProjectDocument = JSON.parse(JSON.stringify(sample)) as ProjectDocument;
    const rel = selfLoopDupEnd.models[0]!.diagrams[0]!.relations[0]!;
    rel.to.id = rel.from.id;
    expect(validateStructure(selfLoopDupEnd).ok).toBe(false);
  });

  it('enforces whole-model green status freshness strictly', () => {
    expect(summarizeModelValidation([], null, 1, false).state).toBe('checking');
    expect(summarizeModelValidation([], 1, 2, false).state).toBe('checking');
    expect(summarizeModelValidation([], 2, 2, false).state).toBe('valid');
    expect(summarizeModelValidation([], 2, 2, true).state).toBe('failed');

    const dgm = diagramIdSchema.parse('dgm_a0');
    expect(
      summarizeModelValidation(
        [
          {
            ruleId: 'DFD-004',
            severity: 'warning',
            diagramId: dgm,
            subject: dgm,
            related: [],
            messageKey: 'dfd.process.black-hole',
            params: { incoming: 1 },
          },
        ],
        2,
        2,
        false,
      ).state,
    ).toBe('warnings');
  });
});
