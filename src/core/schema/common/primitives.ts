import { z } from 'zod';

export const uintSchema = z
  .number()
  .int()
  .refine((value) => value >= 0 && Number.isSafeInteger(value), {
    message: 'Expected nonnegative safe integer',
  });
export type UInt = z.infer<typeof uintSchema>;

export const isoDateTimeSchema = z
  .string()
  .min(1)
  .refine((value) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(value), {
    message: 'Expected ISO-8601 timestamp',
  });
export type ISODateTime = z.infer<typeof isoDateTimeSchema>;

export const finiteNumberSchema = z.number().refine(Number.isFinite, {
  message: 'Expected finite number',
});

export const positiveNumberSchema = z
  .number()
  .refine((value) => Number.isFinite(value) && value > 0, {
    message: 'Expected positive finite number',
  });

export const unitFractionSchema = z
  .number()
  .refine((value) => Number.isFinite(value) && value >= 0 && value <= 1, {
    message: 'Expected finite fraction in [0, 1]',
  });

export const colorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, {
  message: 'Expected hex RGB color (#RRGGBB)',
});
export type Color = z.infer<typeof colorSchema>;

export const pointSchema = z.object({
  x: finiteNumberSchema,
  y: finiteNumberSchema,
});
export type Point = z.infer<typeof pointSchema>;

export const rectSchema = z.object({
  x: finiteNumberSchema,
  y: finiteNumberSchema,
  width: positiveNumberSchema,
  height: positiveNumberSchema,
});
export type Rect = z.infer<typeof rectSchema>;

export type By<K extends string, V> = Partial<Record<K, V>>;

export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}
