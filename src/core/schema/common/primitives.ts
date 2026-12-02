import { z } from "zod";

export const UInt = z.int().nonnegative();

const Coordinate = z.number().finite();
const Dimension = Coordinate.positive();

export const Point = z.object({
  x: Coordinate,
  y: Coordinate,
});

export const Rect = Point.extend({
  width: Dimension,
  height: Dimension,
});

export type UInt = z.infer<typeof UInt>;
export type Point = z.infer<typeof Point>;
export type Rect = z.infer<typeof Rect>;

// Compatibility names for the workbench; all consumers share the same schemas.
export const uintSchema = UInt;
export const pointSchema = Point;
export const rectSchema = Rect;
export { ISODateTime as isoDateTimeSchema } from './identity';
export type { ISODateTime } from './identity';
export const finiteNumberSchema = z.number().finite();
export const positiveNumberSchema = finiteNumberSchema.positive();
export const unitFractionSchema = finiteNumberSchema.min(0).max(1);
export const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);
export type Color = z.infer<typeof colorSchema>;
export type By<K extends string, V> = Partial<Record<K, V>>;
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
export function ok<T>(value: T): Result<T, never> { return { ok: true, value }; }
export function err<E>(error: E): Result<never, E> { return { ok: false, error }; }
