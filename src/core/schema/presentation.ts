import { z } from "zod";
import { BoundaryId, DiagramId, EndId, EntityId, NodeId, RelationId, VertexId } from "./common/identity.ts";
import { Point, Rect } from "./common/primitives.ts";

export const Color = z.string().regex(/^#[0-9a-f]{6}$/i);
export const KitFields = z.strictObject({
  usedAt: z.string(),
  author: z.string(),
  date: z.string(),
  revision: z.string(),
  lifecycleStatus: z.string(),
  template: z.enum(["ru", "kit-en"]).optional(),
  notes: z.array(z.string()).max(10),
  node: z.string(),
  title: z.string(),
  number: z.string(),
});

function idMap<Key extends z.ZodType<string, string>, Value extends z.ZodType>(key: Key, value: Value) {
  // Zod's record parser drops "__proto__". An opaque ID may have that spelling.
  // Parse entries, then define own data properties with Object.fromEntries.
  return z.preprocess(
    (raw: Partial<Record<string, z.input<Value>>>) => {
      if (typeof raw !== "object" || raw === null) return null;
      const prototype: unknown = Object.getPrototypeOf(raw);
      return prototype === Object.prototype || prototype === null ? Object.entries(raw) : null;
    },
    z.array(z.tuple([key, value])),
  ).transform((entries): Partial<Record<z.output<Key>, z.output<Value>>> => Object.fromEntries(entries));
}

export const Presentation = z.strictObject({
  nodes: idMap(NodeId, z.strictObject({ bounds: Rect, pinned: z.boolean() })),
  anchors: idMap(z.union([BoundaryId, VertexId]), Point),
  endOffsets: idMap(EndId, z.number().min(0).max(1)),
  relations: idMap(RelationId, z.strictObject({
    waypoints: z.array(Point), labelAt: Point.optional(),
  })),
  styles: idMap(EntityId, z.strictObject({
    fill: Color.optional(),
    stroke: Color.optional(),
    lineWidth: z.number().nonnegative().optional(),
    textSize: z.number().positive().optional(),
  })),
  pages: idMap(DiagramId, z.strictObject({
    bounds: Rect, showFrame: z.boolean(), frame: KitFields,
  })),
});

export type Color = z.infer<typeof Color>;
export type KitFields = z.infer<typeof KitFields>;
export type Presentation = z.infer<typeof Presentation>;
