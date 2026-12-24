import { circleVsAabb, type Vec2 } from "@aam/engine";
import { BOXES, CIRCLES, LAYOUT, pondPush } from "./world";

/**
 * Path-finding for dadu, the dog and the rival kids.
 * The map is cut into small squares ("cells"). A cell is blocked when a walker standing in its middle
 * would touch a wall. A* ("A-star") then finds the shortest chain of free cells from start to goal:
 * it always expands the cell whose (steps so far + straight-line distance left) is smallest.
 */
const CELL = 20;
const R = 15; // walker radius used when marking cells
export const NW = Math.ceil(LAYOUT.w / CELL);
export const NH = Math.ceil(LAYOUT.h / CELL);
const blocked = new Uint8Array(NW * NH);
for (let cy = 0; cy < NH; cy++) {
  for (let cx = 0; cx < NW; cx++) {
    const p = { x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 };
    const hit = BOXES.some((b) => circleVsAabb(p, R, b)) || CIRCLES.some((c) => Math.hypot(p.x - c.x, p.y - c.y) < c.r + R) || pondPush(p, R) !== null;
    blocked[cy * NW + cx] = hit ? 1 : 0;
  }
}
const cellOf = (v: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor(v / CELL)));
const isBlocked = (cx: number, cy: number): boolean => cx < 0 || cy < 0 || cx >= NW || cy >= NH || blocked[cy * NW + cx] === 1;

/** Nearest free cell to a point (the point itself may be inside a tree trunk etc.). */
function freeCell(p: Vec2): number {
  const cx = cellOf(p.x, NW);
  const cy = cellOf(p.y, NH);
  if (!isBlocked(cx, cy)) return cy * NW + cx;
  for (let ring = 1; ring < 12; ring++) {
    let best = -1;
    let bestD = Infinity;
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring || isBlocked(cx + dx, cy + dy)) continue;
        const d = Math.hypot((cx + dx + 0.5) * CELL - p.x, (cy + dy + 0.5) * CELL - p.y);
        if (d < bestD) (bestD = d), (best = (cy + dy) * NW + cx + dx);
      }
    }
    if (best >= 0) return best;
  }
  return cy * NW + cx;
}

/** Can you walk straight from a to b without touching a blocked cell? */
export function clearLine(a: Vec2, b: Vec2): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 2));
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    if (isBlocked(cellOf(a.x + (b.x - a.x) * t, NW), cellOf(a.y + (b.y - a.y) * t, NH))) return false;
  }
  return true;
}

const g = new Float32Array(NW * NH);
const from = new Int32Array(NW * NH);
const stamp = new Uint32Array(NW * NH);
let run = 0;
const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
];

/** Shortest walkable route from a to b as a list of points (empty if a already sees b). */
export function findPath(a: Vec2, b: Vec2): Vec2[] {
  if (clearLine(a, b)) return [{ x: b.x, y: b.y }];
  const start = freeCell(a);
  const goal = freeCell(b);
  run++;
  const gx = goal % NW;
  const gy = Math.floor(goal / NW);
  // open list as a binary heap of [priority, cell]
  const heap: Array<[number, number]> = [[0, start]];
  g[start] = 0;
  from[start] = -1;
  stamp[start] = run;
  let found = false;
  while (heap.length) {
    const [, cur] = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    if (cur === goal) {
      found = true;
      break;
    }
    const cx = cur % NW;
    const cy = Math.floor(cur / NW);
    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (isBlocked(nx, ny)) continue;
      if (dx && dy && (isBlocked(cx + dx, cy) || isBlocked(cx, cy + dy))) continue; // no cutting corners
      const n = ny * NW + nx;
      const ng = g[cur] + cost;
      if (stamp[n] === run && ng >= g[n]) continue;
      stamp[n] = run;
      g[n] = ng;
      from[n] = cur;
      heap.push([ng + Math.hypot(nx - gx, ny - gy), n]);
      for (let i = heap.length - 1; i > 0;) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[i], heap[p]] = [heap[p], heap[i]];
        i = p;
      }
    }
  }
  if (!found) return [{ x: b.x, y: b.y }];
  const pts: Vec2[] = [];
  for (let c = goal; c !== -1 && c !== start; c = from[c]) pts.push({ x: ((c % NW) + 0.5) * CELL, y: (Math.floor(c / NW) + 0.5) * CELL });
  pts.reverse();
  if (clearLine(pts[pts.length - 1] ?? a, b)) pts.push({ x: b.x, y: b.y });
  return pts;
}

/** The point itself if a walker can stand there, otherwise the middle of the nearest free cell. */
export function reachable(p: Vec2): Vec2 {
  if (!isBlocked(cellOf(p.x, NW), cellOf(p.y, NH))) return { x: p.x, y: p.y };
  const c = freeCell(p);
  return { x: ((c % NW) + 0.5) * CELL, y: (Math.floor(c / NW) + 0.5) * CELL };
}

const LAST_STEP = 50; // a goal this close to the end of the route is walked to directly (it may hug a wall)

/** Remembers a route and tells a walker where to step next. Re-plans now and then (the goal may move). */
export class Walker {
  private path: Vec2[] = [];
  private age = 999;
  private goal: Vec2 = { x: 0, y: 0 };
  private live = false; // the last point of the route is the goal itself, so it follows the goal as it moves
  private anchor: Vec2 = { x: -999, y: -999 };
  private still = 0;
  /** Where the route really ends: the goal, or the nearest spot to it that can be reached. */
  end: Vec2 = { x: 0, y: 0 };

  /** True when the walker has been asked to walk for about two seconds and has gone nowhere. */
  get stuck(): boolean {
    return this.still >= 110;
  }

  /** Forget the route (call when the walker starts something new). */
  reset(): void {
    this.age = 999;
    this.still = 0;
    this.anchor = { x: -999, y: -999 };
  }

  /** Unit direction to walk from `pos` towards `goal` (for the kids, who are moved by their own input). */
  dir(pos: Vec2, goal: Vec2, replanEvery = 30): Vec2 {
    const t = this.next(pos, goal, replanEvery);
    const dx = t.x - pos.x;
    const dy = t.y - pos.y;
    const d = Math.hypot(dx, dy);
    return d > 1e-6 ? { x: dx / d, y: dy / d } : { x: 0, y: 0 };
  }

  /** The point to walk towards from `pos` to get to `goal`. */
  next(pos: Vec2, goal: Vec2, replanEvery = 30): Vec2 {
    // watchdog: no progress for a while means plan again; the caller checks `stuck` and gives up after that
    if (Math.hypot(pos.x - this.anchor.x, pos.y - this.anchor.y) > 8) {
      this.anchor = { x: pos.x, y: pos.y };
      this.still = 0;
    } else if (++this.still === 45) this.age = 999;

    const moved = Math.hypot(goal.x - this.goal.x, goal.y - this.goal.y);
    if (++this.age >= replanEvery || moved > 60 || !this.path.length) {
      this.path = findPath(pos, goal);
      if (!this.path.length) this.path = [reachable(goal)]; // already standing in the nearest free cell to it
      this.goal = { x: goal.x, y: goal.y };
      this.age = 0;
      const last = this.path[this.path.length - 1];
      this.live = last.x === goal.x && last.y === goal.y;
      if (!this.live && Math.hypot(goal.x - last.x, goal.y - last.y) < LAST_STEP) {
        this.path.push({ x: goal.x, y: goal.y });
        this.live = true;
      }
    }
    if (this.live) this.path[this.path.length - 1] = { x: goal.x, y: goal.y };
    // skip ahead to the furthest point we can walk to in a straight line
    let k = 0;
    for (let i = Math.min(this.path.length - 1, 7); i > 0; i--) {
      if (clearLine(pos, this.path[i])) {
        k = i;
        break;
      }
    }
    if (k) this.path.splice(0, k);
    while (this.path.length > 1 && Math.hypot(this.path[0].x - pos.x, this.path[0].y - pos.y) < 14) this.path.shift();
    this.end = this.path[this.path.length - 1];
    return this.path[0];
  }
}
