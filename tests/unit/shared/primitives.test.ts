import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { Point, Rect, UInt } from "../../../src/core/schema/common/primitives.ts";

const nonfinite = [NaN, Infinity, -Infinity];

describe("UInt", () => {
  for (const value of [0, 1, Number.MAX_SAFE_INTEGER]) {
    it(`accepts ${value}`, () => {
      assert.equal(UInt.parse(value), value);
    });
  }

  for (const value of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1, ...nonfinite]) {
    it(`rejects ${value}`, () => {
      assert.equal(UInt.safeParse(value).success, false);
    });
  }
});

describe("Point", () => {
  it("accepts signed finite coordinates", () => {
    const value = { x: -12.5, y: 0 };
    assert.deepEqual(Point.parse(value), value);
  });

  for (const value of nonfinite) {
    it(`rejects ${value} in either coordinate`, () => {
      assert.equal(Point.safeParse({ x: value, y: 0 }).success, false);
      assert.equal(Point.safeParse({ x: 0, y: value }).success, false);
    });
  }
});

describe("Rect", () => {
  const bounds = { x: -12.5, y: 0, width: 0.5, height: 10 };

  it("accepts finite coordinates and positive dimensions", () => {
    assert.deepEqual(Rect.parse(bounds), bounds);
  });

  for (const value of [0, -1, ...nonfinite]) {
    it(`rejects ${value} in either dimension`, () => {
      assert.equal(Rect.safeParse({ ...bounds, width: value }).success, false);
      assert.equal(Rect.safeParse({ ...bounds, height: value }).success, false);
    });
  }

  for (const value of nonfinite) {
    it(`rejects ${value} in either coordinate`, () => {
      assert.equal(Rect.safeParse({ ...bounds, x: value }).success, false);
      assert.equal(Rect.safeParse({ ...bounds, y: value }).success, false);
    });
  }
});
