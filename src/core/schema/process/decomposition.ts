import { z } from "zod";
import { BindingId, BoundaryId, DecompositionId, DiagramId, EndId, NodeId } from "../common/identity.ts";
import { UInt } from "../common/primitives.ts";

export const Target = z.union([
  z.strictObject({ boundary: BoundaryId }),
  z.strictObject({ node: NodeId }),
]);

const BindingEntry = z.strictObject({
  id: BindingId,
  role: z.enum(["I", "C", "O", "M", "in", "out"]),
  order: UInt,
});
const LiveBinding = BindingEntry.extend({ parent: EndId });

export const BoundaryBinding = z.discriminatedUnion("state", [
  LiveBinding.extend({ state: z.literal("bound"), targets: z.array(Target).min(1) }),
  LiveBinding.extend({ state: z.literal("pending"), targets: z.array(Target) }),
  LiveBinding.extend({ state: z.literal("excluded"), reason: z.string() }),
  BindingEntry.extend({
    state: z.literal("orphan"), formerEnd: z.string(), targets: z.array(Target),
  }),
]);

export const Decomposition = z.strictObject({
  id: DecompositionId,
  parentNode: NodeId,
  child: DiagramId,
  policy: z.enum(["icom", "toDfd", "toIdef3", "balance", "scenario"]),
  bindings: z.array(BoundaryBinding),
});

export type Target = z.infer<typeof Target>;
export type BoundaryBinding = z.infer<typeof BoundaryBinding>;
export type Decomposition = z.infer<typeof Decomposition>;
