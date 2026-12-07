import { z } from 'zod';

export const uintSchema = z.number().int().nonnegative().safe();
export type UInt = z.infer<typeof uintSchema>;

export const finiteNumberSchema = z.number().finite();

export const isoDateTimeSchema = z.string().min(1);
export type ISODateTime = z.infer<typeof isoDateTimeSchema>;

export const colorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
export type Color = z.infer<typeof colorSchema>;

export const pointSchema = z.object({
  x: finiteNumberSchema,
  y: finiteNumberSchema,
});
export type Point = z.infer<typeof pointSchema>;

export const rectSchema = z.object({
  x: finiteNumberSchema,
  y: finiteNumberSchema,
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});
export type Rect = z.infer<typeof rectSchema>;

export const sideSchema = z.enum(['left', 'top', 'right', 'bottom']);
export type Side = z.infer<typeof sideSchema>;

export const fontKeySchema = z.enum([
  'inter-regular',
  'inter-semibold',
  'plex-mono-regular',
]);
export type FontKey = z.infer<typeof fontKeySchema>;

export type Locale = 'ru' | 'en';
