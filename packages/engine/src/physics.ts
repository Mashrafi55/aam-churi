import { clamp, type Vec2 } from "./math";

/** Axis-aligned box (a rectangle that is never rotated). x,y = top-left corner. */
export interface AABB {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Circle vs box collision.
 * Returns the "push-out" vector: how far to move the circle so it no longer
 * overlaps the box. Returns null when they don't touch.
 *
 * Trick: find the point on the box closest to the circle's centre.
 * If that point is closer than the radius, we overlap.
 */
export function circleVsAabb(c: Vec2, r: number, b: AABB): Vec2 | null {
  const cx = clamp(c.x, b.x, b.x + b.w);
  const cy = clamp(c.y, b.y, b.y + b.h);
  const dx = c.x - cx;
  const dy = c.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;

  if (d2 > 1e-12) {
    // Centre is outside the box: push straight away from the closest point.
    const d = Math.sqrt(d2);
    return { x: (dx / d) * (r - d), y: (dy / d) * (r - d) };
  }

  // Centre is inside the box (fast move): push out through the nearest side.
  const left = c.x - b.x;
  const right = b.x + b.w - c.x;
  const top = c.y - b.y;
  const bottom = b.y + b.h - c.y;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: -(left + r), y: 0 };
  if (m === right) return { x: right + r, y: 0 };
  if (m === top) return { x: 0, y: -(top + r) };
  return { x: 0, y: bottom + r };
}

/**
 * Circle vs circle. Returns the push for circle A (circle B should get the
 * opposite push if both can move). Null when not touching.
 */
export function circleVsCircle(a: Vec2, ra: number, b: Vec2, rb: number): Vec2 | null {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const rr = ra + rb;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return null;
  const d = Math.sqrt(d2);
  if (d < 1e-9) return { x: rr, y: 0 }; // exactly on top of each other: pick a direction
  const pen = rr - d;
  return { x: (dx / d) * pen, y: (dy / d) * pen };
}

/**
 * Move a circle out of every box it overlaps. A few passes, because pushing
 * out of one wall can push you into another (corners).
 */
export function resolveCircleVsBoxes(pos: Vec2, r: number, boxes: readonly AABB[], passes = 3): boolean {
  let hit = false;
  for (let i = 0; i < passes; i++) {
    let moved = false;
    for (const b of boxes) {
      const push = circleVsAabb(pos, r, b);
      if (push) {
        pos.x += push.x;
        pos.y += push.y;
        moved = hit = true;
      }
    }
    if (!moved) break;
  }
  return hit;
}
