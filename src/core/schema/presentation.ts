import { z } from 'zod';
import {
  boundaryIdSchema,
  diagramIdSchema,
  endIdSchema,
  entityIdSchema,
  nodeIdSchema,
  relationIdSchema,
  vertexIdSchema,
} from './common/ids';
import { colorSchema, pointSchema, rectSchema } from './common/primitives';

export const nodePresentationSchema = z.object({
  bounds: rectSchema,
  pinned: z.boolean(),
});
export type NodePresentation = z.infer<typeof nodePresentationSchema>;

export const relationPresentationSchema = z.object({
  waypoints: z.array(pointSchema),
  labelAt: pointSchema.optional(),
  showSquiggle: z.boolean().optional(),
  squiggleAnchor: pointSchema.optional(),
});
export type RelationPresentation = z.infer<typeof relationPresentationSchema>;

export const stylePresentationSchema = z.object({
  fill: colorSchema.optional(),
  stroke: colorSchema.optional(),
  lineWidth: z.number().finite().positive().optional(),
  textSize: z.number().finite().positive().optional(),
  fontWeight: z.enum(['normal', 'bold']).optional(),
  fontStyle: z.enum(['normal', 'italic']).optional(),
});
export type StylePresentation = z.infer<typeof stylePresentationSchema>;

export const kitStatusSchema = z.enum([
  'WORKING',
  'DRAFT',
  'RECOMMENDED',
  'PUBLICATION',
]);
export type KitStatus = z.infer<typeof kitStatusSchema>;

export const kitNoteSchema = z.object({
  number: z.number().int().min(1).max(10),
  checked: z.boolean(),
});
export type KitNote = z.infer<typeof kitNoteSchema>;

export const kitFieldsSchema = z.object({
  usedAt: z.string(),
  author: z.string(),
  date: z.string(),
  rev: z.string(),
  project: z.string(),
  status: kitStatusSchema,
  notes: z.array(kitNoteSchema),
  nodeCode: z.string(),
  title: z.string(),
  number: z.string(),
});
export type KitFields = z.infer<typeof kitFieldsSchema>;

export const frameTemplateSchema = z.enum(['kit-ru', 'kit-en']);
export type FrameTemplate = z.infer<typeof frameTemplateSchema>;

export const pagePresentationSchema = z.object({
  bounds: rectSchema,
  showFrame: z.boolean(),
  frameTemplate: frameTemplateSchema.optional(),
  frame: kitFieldsSchema,
});
export type PagePresentation = z.infer<typeof pagePresentationSchema>;

export const presentationSchema = z.object({
  nodes: z.record(nodeIdSchema, nodePresentationSchema),
  anchors: z.record(z.union([boundaryIdSchema, vertexIdSchema]), pointSchema),
  endOffsets: z.record(endIdSchema, z.number().finite().min(0).max(1)),
  relations: z.record(relationIdSchema, relationPresentationSchema),
  styles: z.record(entityIdSchema, stylePresentationSchema),
  pages: z.record(diagramIdSchema, pagePresentationSchema),
});
export type Presentation = z.infer<typeof presentationSchema>;
