import { z } from 'zod';
import { diagramIdSchema, entityIdSchema, modelIdSchema, type EntityId, type RelationId } from '../common/ids';
import {
  colorSchema,
  finiteNumberSchema,
  pointSchema,
  positiveNumberSchema,
  rectSchema,
  uintSchema,
  type By,
  type Point,
  type Result,
} from '../common/primitives';

export const geometryFaultCodeSchema = z.enum(['unmeasured', 'noSpace', 'unroutable']);
export type GeometryFaultCode = z.infer<typeof geometryFaultCodeSchema>;

export interface GeometryFault {
  readonly code: GeometryFaultCode;
  readonly subjects: EntityId[];
}

export type GeometryError =
  | GeometryFault
  | { readonly code: 'cancelled'; readonly subjects: EntityId[] };

export type RoutePaths = By<RelationId, Result<Point[], GeometryFault>>;

export const fontKeySchema = z.enum(['inter-regular', 'inter-semibold', 'plex-mono-regular']);
export type FontKey = z.infer<typeof fontKeySchema>;

export const resolvedStyleSchema = z.object({
  fill: colorSchema.nullable(),
  stroke: colorSchema.nullable(),
  lineWidth: finiteNumberSchema.refine((value) => value >= 0, {
    message: 'Expected nonnegative lineWidth',
  }),
  dash: z.array(positiveNumberSchema),
  textSize: positiveNumberSchema,
});
export type ResolvedStyle = z.infer<typeof resolvedStyleSchema>;

const primitiveBase = {
  subject: entityIdSchema.optional(),
  layer: z.enum(['diagram', 'frame']),
  style: resolvedStyleSchema,
};

export const primitiveSchema = z.discriminatedUnion('kind', [
  z.object({
    ...primitiveBase,
    kind: z.literal('rect'),
    bounds: rectSchema,
    radius: finiteNumberSchema.refine((value) => value >= 0, {
      message: 'Expected nonnegative radius',
    }),
  }),
  z.object({
    ...primitiveBase,
    kind: z.literal('path'),
    d: z.string(),
  }),
  z.object({
    ...primitiveBase,
    kind: z.literal('text'),
    baseline: pointSchema,
    text: z.string(),
    font: fontKeySchema,
    bounds: rectSchema,
  }),
]);
export type Primitive = z.infer<typeof primitiveSchema>;

export const drawingSceneSchema = z.object({
  diagramId: diagramIdSchema,
  revision: uintSchema,
  bounds: rectSchema,
  items: z.array(primitiveSchema),
});
export type DrawingScene = z.infer<typeof drawingSceneSchema>;

export const exportRequestSchema = z.discriminatedUnion('format', [
  z.object({
    format: z.literal('json'),
    scope: z.object({ kind: z.literal('project') }),
  }),
  z.object({
    format: z.literal('pdf'),
    scope: z.object({ kind: z.literal('model'), modelId: modelIdSchema }),
  }),
  z.object({
    format: z.enum(['png', 'svg']),
    scope: z.object({ kind: z.literal('diagram'), diagramId: diagramIdSchema }),
  }),
]);
export type ExportRequest = z.infer<typeof exportRequestSchema>;

export interface FileArtifact {
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly mimeType: 'application/json' | 'application/pdf' | 'image/png' | 'image/svg+xml';
}

export type ExportError =
  | { readonly code: 'geometry'; readonly cause: GeometryFault }
  | { readonly code: 'invalidScope' | 'checkFailed' | 'renderFailed' | 'io' | 'cancelled' };
