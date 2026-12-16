import { z } from 'zod';
import {
  bindingIdSchema,
  boundaryIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  nodeIdSchema,
} from '../common/ids';
import { uintSchema } from '../common/primitives';

export const decompositionPolicySchema = z.enum([
  'icom',
  'toDfd',
  'toIdef3',
  'balance',
  'scenario',
]);
export type DecompositionPolicy = z.infer<typeof decompositionPolicySchema>;

export const bindingRoleSchema = z.enum(['I', 'C', 'O', 'M', 'in', 'out']);
export type BindingRole = z.infer<typeof bindingRoleSchema>;

export const bindingTargetSchema = z.union([
  z.object({ boundary: boundaryIdSchema }),
  z.object({ node: nodeIdSchema }),
]);
export type Target = z.infer<typeof bindingTargetSchema>;

const bindingBase = {
  id: bindingIdSchema,
  role: bindingRoleSchema,
  order: uintSchema,
};

export const boundaryBindingSchema = z.discriminatedUnion('state', [
  z.object({
    ...bindingBase,
    state: z.literal('bound'),
    parent: endIdSchema,
    targets: z.array(bindingTargetSchema).min(1),
  }),
  z.object({
    ...bindingBase,
    state: z.literal('pending'),
    parent: endIdSchema,
    targets: z.array(bindingTargetSchema),
  }),
  z.object({
    ...bindingBase,
    state: z.literal('excluded'),
    parent: endIdSchema,
    reason: z.string(),
  }),
  z.object({
    ...bindingBase,
    state: z.literal('orphan'),
    formerEnd: z.string().min(1),
    targets: z.array(bindingTargetSchema),
  }),
]);
export type BoundaryBinding = z.infer<typeof boundaryBindingSchema>;

export const decompositionSchema = z.object({
  id: decompositionIdSchema,
  parentNode: nodeIdSchema,
  child: diagramIdSchema,
  policy: decompositionPolicySchema,
  bindings: z.array(boundaryBindingSchema),
});
export type Decomposition = z.infer<typeof decompositionSchema>;

/** Keep same-notation semantics while allowing hybrid child diagrams. */
export function childPolicies(kind: string): DecompositionPolicy[] {
  switch (kind) {
    case 'activity': return ['icom', 'toDfd', 'toIdef3'];
    case 'process': return ['balance', 'icom', 'toIdef3'];
    case 'uow': return ['scenario', 'icom', 'toDfd'];
    default: return [];
  }
}
