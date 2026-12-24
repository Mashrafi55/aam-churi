import type { AABB, Vec2 } from "@aam/engine";
import raw from "./layout.json";

/** The map (made by art/make_layout.py) plus everything you can bump into. */
export const LAYOUT = raw;
export const MANGO_TYPES = raw.mangoes;
export const N_TYPES = MANGO_TYPES.length;
export const GOLDEN = N_TYPES - 1;

export interface Circle extends Vec2 {
  r: number;
}

const FENCE_T = 10; // fence thickness in px
export const BOXES: AABB[] = [
  { x: raw.house.x, y: raw.house.y, w: raw.house.w, h: raw.house.h },
  { x: raw.chouki.x - 60, y: raw.chouki.y - 30, w: 120, h: 56 },
  { x: raw.well.x - 30, y: raw.well.y - 30, w: 60, h: 60 },
  ...raw.fences.map((f) => (f.dir === "h" ? { x: f.x, y: f.y - FENCE_T / 2, w: raw.seg, h: FENCE_T } : { x: f.x - FENCE_T / 2, y: f.y, w: FENCE_T, h: raw.seg })),
];
export const CIRCLES: Circle[] = [
  ...raw.trees.map((t) => ({ x: t.x, y: t.y, r: 17 })),
  ...raw.haystacks.map((h) => ({ x: h.x, y: h.y, r: 78 })),
  ...raw.bananas.map((b) => ({ x: b.x, y: b.y, r: 11 })),
  ...raw.hideouts.map((h) => ({ x: h.x, y: h.y, r: 38 })),
];
/** Only the house hides people from each other. */
export const SIGHT_BLOCKERS: AABB[] = [BOXES[0]];

/** How deep a point is inside the pond (0 = outside). The pond is an ellipse. */
export function pondPush(p: Vec2, r: number): Vec2 | null {
  const { x, y, rx, ry } = raw.pond;
  const ex = (p.x - x) / (rx + r);
  const ey = (p.y - y) / (ry + r);
  const d = Math.hypot(ex, ey);
  if (d >= 1) return null;
  if (d < 1e-6) return { x: 0, y: ry + r };
  // move out along the line from the pond's middle
  return { x: (ex / d - ex) * (rx + r), y: (ey / d - ey) * (ry + r) };
}

/** Does the straight line a→b pass through a box? (Used for "can he see me".) */
export function segHitsBox(a: Vec2, b: Vec2, box: AABB): boolean {
  let t0 = 0;
  let t1 = 1;
  const d = { x: b.x - a.x, y: b.y - a.y };
  for (const ax of ["x", "y"] as const) {
    const lo = ax === "x" ? box.x : box.y;
    const hi = lo + (ax === "x" ? box.w : box.h);
    if (Math.abs(d[ax]) < 1e-9) {
      if (a[ax] < lo || a[ax] > hi) return false;
    } else {
      let u0 = (lo - a[ax]) / d[ax];
      let u1 = (hi - a[ax]) / d[ax];
      if (u0 > u1) [u0, u1] = [u1, u0];
      t0 = Math.max(t0, u0);
      t1 = Math.min(t1, u1);
      if (t0 > t1) return false;
    }
  }
  return true;
}

export const canSee = (a: Vec2, b: Vec2): boolean => !SIGHT_BLOCKERS.some((box) => segHitsBox(a, b, box));

export function inOrchard(p: Vec2, margin = 0): boolean {
  const o = raw.orchard;
  return p.x > o.x - margin && p.x < o.x + o.w + margin && p.y > o.y - margin && p.y < o.y + o.h + margin;
}
