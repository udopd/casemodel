import { describe, expect, it } from 'vitest';
import { decodeProject } from '@/core/schema/decode-project';
import { decodeProjectDocument } from '@/core/validators/structure';
import { makeSharedProjectV1 } from '../../fixtures/shared/project-v1';
import { createSharedSampleProject } from '../../fixtures/shared/sample-project';
import { required } from '../../fixtures/shared/required';

describe('portable and workbench decoder integration', () => {
  it('opens the portable fixture without adding a KIT template or rejecting zero-width strokes', () => {
    const raw = makeSharedProjectV1();
    raw.presentation.styles['activity-root'] = { lineWidth: 0 };
    expect(decodeProjectDocument(raw)).toEqual({ ok: true, value: raw });
  });

  it('opens the workbench sample through the portable decoder', () => {
    const raw = createSharedSampleProject();
    expect(decodeProject(raw)).toEqual({ ok: true, value: raw });
  });

  it('retains opaque property-name IDs and wrong-side arrows through workbench import', () => {
    const raw = makeSharedProjectV1();
    const model = required(raw.models[0]);
    required(required(model.diagrams[0]).relations[0]).from.id = '__proto__';
    const binding = required(required(model.decompositions[0]).bindings[0]);
    if (binding.state === 'orphan') throw new Error('Expected a live fixture binding');
    binding.parent = '__proto__';
    raw.presentation.endOffsets = { ['__proto__']: 0.25 };
    const serialized: unknown = JSON.parse(JSON.stringify(raw));
    expect(decodeProjectDocument(serialized)).toEqual({ ok: true, value: raw });
  });

  it('rejects transient renderer state in either entry point', () => {
    const raw = { ...makeSharedProjectV1(), selected: true };
    expect(decodeProject(raw).ok).toBe(false);
    expect(decodeProjectDocument(raw)).toEqual({ ok: false, error: 'invalidStructure' });
  });
});
