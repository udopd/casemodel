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
