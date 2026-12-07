import type { Point, Rect } from '../schema/common/primitives';

export function rectsOverlap(a: Rect, b: Rect, padding = 0): boolean {
  return !(
    a.x + a.width + padding <= b.x ||
    b.x + b.width + padding <= a.x ||
    a.y + a.height + padding <= b.y ||
    b.y + b.height + padding <= a.y
  );
}

export function inflateRect(r: Rect, margin: number): Rect {
  return {
    x: r.x - margin,
    y: r.y - margin,
    width: r.width + margin * 2,
    height: r.height + margin * 2,
  };
}

export function clampRectToContainer(r: Rect, container: Rect, margin = 12): Rect {
  const maxX = Math.max(container.x + margin, container.x + container.width - r.width - margin);
  const maxY = Math.max(container.y + margin, container.y + container.height - r.height - margin);
  return {
    x: Math.round(Math.min(Math.max(r.x, container.x + margin), maxX)),
    y: Math.round(Math.min(Math.max(r.y, container.y + margin), maxY)),
    width: Math.round(r.width),
    height: Math.round(r.height),
  };
}

export function findNonOverlappingRect(
  desired: Rect,
  others: Rect[],
  container: Rect,
  gap = 24,
): Rect {
  const clamped = clampRectToContainer(desired, container, 16);
  const overlapsAny = (candidate: Rect): boolean =>
    others.some((o) => rectsOverlap(candidate, o, gap));

  if (!overlapsAny(clamped)) return clamped;

  const step = 28;
  for (let radius = 1; radius <= 16; radius += 1) {
    const offsets: Point[] = [
      { x: radius * step, y: 0 },
      { x: 0, y: radius * step },
      { x: -radius * step, y: 0 },
      { x: 0, y: -radius * step },
      { x: radius * step, y: radius * step },
      { x: -radius * step, y: radius * step },
      { x: radius * step, y: -radius * step },
      { x: -radius * step, y: -radius * step },
    ];
    for (const off of offsets) {
      const cand = clampRectToContainer(
        {
          x: clamped.x + off.x,
          y: clamped.y + off.y,
          width: clamped.width,
          height: clamped.height,
        },
        container,
        16,
      );
      if (!overlapsAny(cand)) return cand;
    }
  }

  return clamped;
}

export function segmentIntersectsRect(p1: Point, p2: Point, rect: Rect): boolean {
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);

  const rx1 = rect.x;
  const rx2 = rect.x + rect.width;
  const ry1 = rect.y;
  const ry2 = rect.y + rect.height;

  if (maxX <= rx1 || minX >= rx2 || maxY <= ry1 || minY >= ry2) {
    return false;
  }
  return true;
}

export function polylineBounds(points: Point[]): Rect {
  if (points.length === 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}
