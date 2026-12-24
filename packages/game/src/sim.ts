import { resolveCircleVsBoxes, rng, type Vec2 } from "@aam/engine";
import { Walker, reachable } from "./nav";
import { DADU, DOG, DT, EVENTS, GUARD, GULTI, HEAT, ITEMS, KID, PUSH, RUN_SECONDS, SHAKE, TICKS } from "./tuning";
import { BOXES, CIRCLES, GOLDEN, LAYOUT, MANGO_TYPES, N_TYPES, canSee, inOrchard, pondPush } from "./world";

/** The whole game, with no drawing in it: the same code can later run on a server for online play. */

/** What a kid is good at; upgrades from the shop change these. */
export interface Stats {
  speed: number; // multiplier
  cap: number; // mangoes carried
  stamina: number; // multiplier on sprint time
  shake: number; // multiplier on shaking strength
  guard: number; // level of the guard at the basket, 0 = none (see GUARD in tuning.ts)
}
export const BASE_STATS: Stats = { speed: 1, cap: KID.baseCap, stamina: 1, shake: 1, guard: 0 };

/** Power-ups in the pocket: gulti stones, coconut water, firecrackers, banana peels. */
export type ItemKey = "stones" | "dab" | "potka" | "peel";
export type Items = Record<ItemKey, number>;
export const NO_ITEMS: Items = { stones: 0, dab: 0, potka: 0, peel: 0 };

/** What a gulti stone is aimed at (the game picks it for you: no aiming skill needed). */
export interface Shot {
  kind: "tree" | "kid" | "dog" | "dadu" | "roof";
  id: number; // tree index or kid id (ignored for the others)
}
export interface Input {
  mx: number; // -1..1, world directions
  my: number;
  sprint: boolean;
  action: boolean; // the big button is down: keep shaking the tree you stand at
  tap: boolean; // the big button went down this tick: one hard shake, or a shove if a rival is right here
  shot: Shot | null; // fire the gulti (needs a stone)
  use: "dab" | "potka" | "peel" | null; // use a power-up
}
export const NO_INPUT: Input = { mx: 0, my: 0, sprint: false, action: false, tap: false, shot: null, use: null };

export interface Kid extends Vec2 {
  id: number;
  name: string;
  px: number; // position one tick ago (for smooth drawing)
  py: number;
  dir: number; // facing angle, 0 = east, PI/2 = south
  moving: boolean;
  sprinting: boolean;
  shaking: boolean; // hands on a trunk right now
  effort: number; // shake progress towards the next mango
  grip: number; // ticks the hands stay on the trunk after the last press
  pushCd: number;
  boostT: number; // ticks of coconut-water speed left
  items: Items;
  carry: number[]; // mango types in the bundle
  stash: number[]; // how many of each type are safe at home
  stamina: number; // 0..1
  winded: boolean;
  caught: number; // ticks left doing kan dhora
  stun: number; // ticks left stumbling
  safe: number; // ticks left during which nobody can catch you
  hidden: boolean; // inside a bush
  shootCd: number;
  stealT: number;
  gooseT: number; // how long this kid has been in a guarded hideout
  swag: number[]; // what this kid has lifted from the basket it is standing at (goes back if the guard pecks)
  kx: number; // knock-back speed
  ky: number;
  home: Vec2;
  stats: Stats;
  streak: number; // nearly full bundles brought home in a row without being caught (each one makes bundles pay more)
  bonus: number; // points earned on top of the mangoes in the basket: streaks, ripe mangoes, sales to the hawker
  pending: number; // bonus riding in the bundle (ripe mangoes): banked at home, lost if dadu catches you
  lost: number; // mangoes dadu took away
  stolen: number; // mangoes taken from other hideouts
  shaken: number; // mangoes shaken or shot down
}

export interface Tree extends Vec2 {
  type: number;
  look: number;
  fruit: number;
  max: number;
  regrow: number;
  wobble: number; // ticks since it was last hit
  golden: boolean;
  outside: boolean;
}

export interface Mango extends Vec2 {
  id: number;
  type: number;
  age: number;
  sx: number; // where it started falling from
  sy: number;
  sz: number;
  tree: number; // the tree it fell from (-1 = dropped by a kid) and which of its mangoes it was
  slot: number;
  ripe: boolean; // came off the ripe tree: pays double
}

export interface Peel extends Vec2 {
  id: number;
  by: number;
}

/** A stone (or dadu's sandal) in the air. */
export interface Stone {
  id: number;
  by: number; // kid id, or -1 for dadu's sandal
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  tz: number; // target height in px
  t: number;
  dur: number;
  shot: Shot;
  potka: boolean; // a firecracker, not a stone
}

export type DaduState = "sleep" | "wake" | "patrol" | "look" | "chase" | "search" | "shout" | "scold" | "pant" | "return" | "ouch" | "slip" | "lunch";
/** The hawker who walks through the para with half-price power-ups. */
export interface Hawker extends Vec2 {
  px: number;
  py: number;
  dir: number;
  state: "away" | "walk" | "stand" | "leave";
  t: number;
  visit: number; // which of his visits this is
}
export interface Dadu extends Vec2 {
  px: number;
  py: number;
  dir: number;
  state: DaduState;
  t: number; // ticks in this state
  target: number; // kid id or -1
  seen: Vec2; // where he last saw / heard something
  chaseT: number;
  lostT: number;
  wp: number; // next patrol point
  sandalT: number;
  lookT: number; // ticks spent sweeping his eyes left and right
  lookDir: number; // the way he faced when the sweep began
}
export interface Dog extends Vec2 {
  px: number;
  py: number;
  dir: number;
  state: "sleep" | "bark" | "chase" | "return";
  t: number;
  target: number;
  rest: number;
}

export type Ev =
  | { k: "shake"; kid: number; tree: number }
  | { k: "drop"; x: number; y: number; type: number }
  | { k: "pick"; kid: number; type: number; ripe: boolean }
  | { k: "full"; kid: number }
  | { k: "stash"; kid: number; n: number; value: number; bonus: number; streak: number } // value includes the bonus
  | { k: "stormWarn" }
  | { k: "storm"; on: boolean }
  | { k: "ripe"; tree: number } // -1 = the ripe tree is over
  | { k: "hawker"; on: boolean }
  | { k: "bell" }
  | { k: "sold"; kid: number; n: number; value: number }
  | { k: "dadi"; on: boolean }
  | { k: "steal"; kid: number; from: number; type: number }
  | { k: "zap"; kid: number; by: number; how: "push" | "stone" }
  | { k: "goose"; kid: number; owner: number; back: number } // the guard pecked a thief; `back` mangoes went home
  | { k: "thief"; kid: number; owner: number } // somebody has stepped into a guarded basket ring
  | { k: "shoot"; kid: number }
  | { k: "hit"; kid: number; tree: number }
  | { k: "miss"; kid: number; x: number; y: number; z: number }
  | { k: "roof"; kid: number; fooled: boolean; potka: boolean }
  | { k: "dogHit"; kid: number }
  | { k: "daduHit"; kid: number }
  | { k: "dab"; kid: number }
  | { k: "potka"; kid: number }
  | { k: "peel"; kid: number }
  | { k: "slip"; who: number | "dadu" | "dog" }
  | { k: "wake" }
  | { k: "level"; level: number; up: boolean }
  | { k: "spot"; kid: number }
  | { k: "caught"; kid: number; lost: number }
  | { k: "tired" }
  | { k: "lostHim"; kid: number }
  | { k: "edge"; kid: number } // the kid got off dadu's land: he stops at the edge and shouts
  | { k: "sleep" }
  | { k: "sandal" }
  | { k: "sandalHit"; kid: number }
  | { k: "bark" }
  | { k: "bite"; kid: number }
  | { k: "golden"; tree: number }
  | { k: "hide"; kid: number }
  | { k: "over" };

/** A kid's score: the mangoes in the basket plus bonus points. */
export const stashValue = (k: Kid): number => k.stash.reduce((s, n, t) => s + n * MANGO_TYPES[t].value, 0) + k.bonus;
export const stashCount = (k: Kid): number => k.stash.reduce((s, n) => s + n, 0);
/** Height of the hanging mangoes / the roof ridge, in px (the 3D view uses the same numbers). */
export const FRUIT_Z = 155; // how high the mangoes hang, in px
export const ROOF_Z = 150;
export const roofPoint = (): Vec2 => ({ x: LAYOUT.house.x + LAYOUT.house.w / 2, y: LAYOUT.house.y + LAYOUT.house.h * 0.75 });

const angleDiff = (a: number, b: number): number => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export class Simulation {
  tick = 0;
  over = false;
  heat = 0; // dadu's temper, 0..3.2
  kids: Kid[] = [];
  trees: Tree[] = [];
  mangoes: Mango[] = [];
  stones: Stone[] = [];
  peels: Peel[] = [];
  dadu: Dadu;
  dog: Dog;
  hawker: Hawker = { x: -200, y: -200, px: -200, py: -200, dir: 0, state: "away", t: 0, visit: 0 };
  /** The storm: ticks of warning left, then ticks of storm left. */
  storm = { warn: 0, left: 0 };
  /** Which tree is ripe right now (-1 = none), and for how many more ticks. */
  ripe = -1;
  ripeT = 0;
  readonly bushes = LAYOUT.bushes;
  readonly patrol: Vec2[]; // dadu's round through the orchard
  private events: Ev[] = [];
  private rand: () => number;
  private nextId = 1;
  private daduWalk = new Walker();
  private dogWalk = new Walker();
  private goldenAt = 50 * TICKS;
  private calm = 0; // ticks since anything last annoyed dadu
  private roofT = -9999;
  private hawkerWalk = new Walker();
  private stormAt = 0;
  private dadiAt = 0;
  private nextRipe = EVENTS.ripeFirst * TICKS;
  private lunchDoor = reachable({ x: LAYOUT.house.x + LAYOUT.house.w / 2, y: LAYOUT.house.y + LAYOUT.house.h + 44 });
  private bed = reachable({ x: LAYOUT.chouki.x, y: LAYOUT.chouki.y + 44 }); // where dadu stands to get into bed

  constructor(seed = 1, names = ["তুই", "রনি", "মুন্নি", "বল্টু"], playerStats: Stats = BASE_STATS, playerItems: Items = NO_ITEMS) {
    this.rand = rng(seed);
    const er = rng(seed * 7 + 3); // its own dice, so adding events did not reshuffle everything else
    this.stormAt = Math.round((EVENTS.stormFrom + er() * (EVENTS.stormTo - EVENTS.stormFrom)) * TICKS);
    this.dadiAt = Math.round((EVENTS.dadiFrom + er() * (EVENTS.dadiTo - EVENTS.dadiFrom)) * TICKS);
    LAYOUT.hideouts.forEach((h, id) => {
      const x = h.x;
      const y = h.y + 62;
      this.kids.push({
        id, name: names[id], x, y, px: x, py: y, dir: Math.PI / 2, moving: false, sprinting: false, shaking: false, effort: 0, grip: 0, pushCd: 0, boostT: 0,
        items: id === 0 ? { ...playerItems } : { ...NO_ITEMS }, carry: [], stash: new Array(N_TYPES).fill(0),
        stamina: 1, winded: false, caught: 0, stun: 0, safe: 0, hidden: false, shootCd: 0, stealT: 0, gooseT: 0, swag: [], kx: 0, ky: 0, home: { x: h.x, y: h.y },
        stats: id === 0 ? { ...playerStats } : { ...BASE_STATS }, streak: 0, bonus: 0, pending: 0, lost: 0, stolen: 0, shaken: 0,
      });
    });
    this.trees = LAYOUT.trees.map((t) => {
      const outside = !inOrchard(t);
      const max = outside ? 4 : Math.max(3, 6 - Math.ceil(t.type / 2));
      return { x: t.x, y: t.y, type: t.type, look: t.look, fruit: max, max, regrow: 0, wobble: 99, golden: false, outside };
    });
    const c = LAYOUT.chouki;
    this.dadu = { x: c.x, y: c.y, px: c.x, py: c.y, dir: Math.PI / 2, state: "sleep", t: 0, target: -1, seen: { x: c.x, y: c.y }, chaseT: 0, lostT: 0, wp: 0, sandalT: 0, lookT: 0, lookDir: 0 };
    const d = LAYOUT.dog;
    this.dog = { x: d.x, y: d.y, px: d.x, py: d.y, dir: 0.8, state: "sleep", t: 0, target: -1, rest: 0 };
    // patrol round: a point in front of every orchard tree, in order around the middle of the orchard
    const o = LAYOUT.orchard;
    const mid = { x: o.x + o.w / 2, y: o.y + o.h * 0.6 };
    this.patrol = this.trees
      .filter((t) => !t.outside)
      .map((t) => reachable({ x: t.x + (t.x < mid.x ? 55 : -55), y: t.y + 60 }))
      .sort((a, b) => Math.atan2(a.y - mid.y, a.x - mid.x) - Math.atan2(b.y - mid.y, b.x - mid.x));
  }

  get secondsLeft(): number {
    return Math.max(0, RUN_SECONDS - this.tick / TICKS);
  }
  /** 0 = asleep, 1..3 = how angry. */
  get level(): number {
    return Math.min(3, Math.floor(this.heat));
  }
  get daduAwake(): boolean {
    return this.dadu.state !== "sleep";
  }

  drainEvents(): Ev[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Kids sorted best first. */
  ranking(): Kid[] {
    return [...this.kids].sort((a, b) => stashValue(b) - stashValue(a) || a.id - b.id);
  }

  step(inputs: readonly Input[]): void {
    if (this.over) return;
    this.tick++;
    for (const k of this.kids) this.stepKid(k, inputs[k.id] ?? NO_INPUT);
    this.stepStones();
    this.stepPeels();
    this.stepTrees();
    this.stepWeather();
    this.stepHawker();
    for (const m of this.mangoes) m.age++;
    this.stepHeat();
    this.stepDadu();
    this.stepDog();
    if (this.tick >= RUN_SECONDS * TICKS) {
      this.over = true;
      this.events.push({ k: "over" });
    }
  }

  // ------------------------------------------------------------------ kids
  private collide(p: Vec2, r: number): void {
    for (let pass = 0; pass < 2; pass++) {
      resolveCircleVsBoxes(p, r, BOXES);
      for (const c of CIRCLES) {
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        const d = Math.hypot(dx, dy);
        if (d < c.r + r && d > 1e-6) {
          p.x = c.x + (dx / d) * (c.r + r);
          p.y = c.y + (dy / d) * (c.r + r);
        }
      }
      const push = pondPush(p, r);
      if (push) {
        p.x += push.x;
        p.y += push.y;
      }
    }
    p.x = Math.max(r + 20, Math.min(LAYOUT.w - r - 20, p.x));
    p.y = Math.max(r + 20, Math.min(LAYOUT.h - r - 20, p.y));
  }

  private dropNear(x: number, y: number, type: number, rMin: number, rMax: number, sx: number, sy: number, sz: number, tree = -1, slot = 0, ripe = false): void {
    // mangoes shaken off a tree land on its near (south) side, where the camera can see them
    const a = tree >= 0 ? Math.PI / 2 + (this.rand() * 2 - 1) * SHAKE.dropArc : this.rand() * Math.PI * 2;
    const r = rMin + this.rand() * (rMax - rMin);
    const p = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
    this.collide(p, 9);
    this.mangoes.push({ id: this.nextId++, x: p.x, y: p.y, type, age: 0, sx, sy, sz, tree, slot, ripe });
    this.events.push({ k: "drop", x: p.x, y: p.y, type });
  }

  /** One mango comes off this tree (the golden one first). `share` scales how much it angers dadu. */
  private dropFrom(ti: number, k: Kid): void {
    const t = this.trees[ti];
    let type = t.type;
    let slot = 6;
    if (t.golden) (t.golden = false), (type = GOLDEN);
    else slot = --t.fruit;
    this.dropNear(t.x, t.y, type, 44, 104, t.x, t.y, FRUIT_Z, ti, slot, ti === this.ripe);
    t.wobble = 0;
    k.shaken++;
    if (!t.outside) this.anger((HEAT.perMango + HEAT.perRareStep * Math.min(type, 5)) * (k.id === 0 ? 1 : HEAT.botShare), t);
  }

  /** The tree this kid could shake right now (-1 = none). */
  shakeTree(k: Kid): number {
    let best = -1;
    let bestD = SHAKE.range;
    this.trees.forEach((t, i) => {
      const d = Math.hypot(t.x - k.x, t.y - k.y);
      if (d < bestD && (t.fruit > 0 || t.golden)) (bestD = d), (best = i);
    });
    return best;
  }

  /** The rival this kid could shove right now: somebody loaded with mangoes, or anybody raiding our basket. */
  pushTarget(k: Kid): Kid | null {
    for (const o of this.kids) {
      if (o === k || o.caught > 0 || o.stun > 0 || o.safe > 0 || Math.hypot(o.x - k.x, o.y - k.y) > PUSH.range) continue;
      if (o.carry.length > 0 || Math.hypot(o.x - k.home.x, o.y - k.home.y) < KID.homeRadius + 30) return o;
    }
    return null;
  }

  /** What the big button would do for this kid right now. */
  context(k: Kid): "" | "shake" | "push" {
    if (k.caught > 0 || k.stun > 0) return "";
    if (k.pushCd === 0 && this.pushTarget(k)) return "push";
    return this.shakeTree(k) >= 0 ? "shake" : "";
  }

  /** The kid loses up to n carried mangoes; they land on the ground around them. */
  private spill(k: Kid, n: number): void {
    const before = k.carry.length;
    for (let i = 0; i < n && k.carry.length; i++) this.dropNear(k.x, k.y, k.carry.pop()!, 30, 64, k.x, k.y, 40);
    if (before) k.pending = Math.round((k.pending * k.carry.length) / before); // the ripe bonus goes with what was dropped
  }

  private knock(k: Kid, fromX: number, fromY: number, ticks: number, speed: number): void {
    const d = Math.hypot(k.x - fromX, k.y - fromY) || 1;
    k.stun = ticks;
    k.kx = ((k.x - fromX) / d) * speed;
    k.ky = ((k.y - fromY) / d) * speed;
  }

  private stepKid(k: Kid, inp: Input): void {
    k.px = k.x;
    k.py = k.y;
    if (k.safe > 0) k.safe--;
    if (k.shootCd > 0) k.shootCd--;
    if (k.pushCd > 0) k.pushCd--;
    if (k.boostT > 0) k.boostT--;
    k.moving = false;
    k.sprinting = false;
    k.shaking = false;
    const press = inp.tap;
    const held = inp.action || inp.tap;
    if (k.caught > 0) {
      if (--k.caught === 0) k.safe = 150;
      return;
    }
    if (k.stun > 0) {
      k.stun--;
      k.x += k.kx * DT;
      k.y += k.ky * DT;
      k.kx *= 0.9;
      k.ky *= 0.9;
      this.collide(k, KID.radius);
      return;
    }
    let mx = inp.mx;
    let my = inp.my;
    const l = Math.hypot(mx, my);
    if (l > 1) (mx /= l), (my /= l);

    // ---- the big button: shove a rival who is right here, otherwise shake the tree
    const victim = k.pushCd === 0 ? this.pushTarget(k) : null;
    const ti = this.shakeTree(k);
    if (press && victim) {
      k.pushCd = PUSH.cooldownTicks;
      k.dir = Math.atan2(victim.y - k.y, victim.x - k.x);
      this.knock(victim, k.x, k.y, PUSH.stunTicks, 300);
      this.spill(victim, PUSH.spill);
      this.events.push({ k: "zap", kid: victim.id, by: k.id, how: "push" });
    } else if (ti >= 0) {
      if (l > 0.5) k.grip = 0; // pushing the stick lets go of the trunk: running away always wins
      else if (held) k.grip = SHAKE.gripTicks;
      else if (k.grip > 0) k.grip--;
      if (k.grip > 0) {
        const t = this.trees[ti];
        k.shaking = true;
        k.dir = Math.atan2(t.y - k.y, t.x - k.x);
        // holding shakes steadily; every fresh tap is an extra hard shove
        if (held) k.effort += k.stats.shake * (SHAKE.hold + (press ? SHAKE.tap : 0));
        if (press || (held && this.tick % 15 === 0)) {
          t.wobble = 0;
          this.events.push({ k: "shake", kid: k.id, tree: ti });
        }
        if (k.effort >= SHAKE.effort) {
          k.effort -= SHAKE.effort;
          this.dropFrom(ti, k);
        }
      }
    } else k.grip = 0;
    if (!k.shaking) k.effort = Math.max(0, k.effort - 0.5);

    // ---- moving (not while holding a trunk)
    k.moving = l > 0.12 && !k.shaking;
    if (k.stamina <= 0) k.winded = true;
    if (k.stamina > 0.35) k.winded = false;
    const boost = k.boostT > 0;
    k.sprinting = inp.sprint && k.moving && !k.winded;
    k.stamina = boost ? 1 : Math.max(0, Math.min(1, k.stamina + (k.sprinting ? -DT / (KID.sprintSeconds * k.stats.stamina) : DT / KID.restSeconds)));
    if (k.moving) {
      const speed = KID.speed * k.stats.speed * (1 - KID.slowPerMango * k.carry.length) * (k.sprinting ? KID.sprint : 1) * (boost ? ITEMS.dabSpeed : 1);
      k.x += mx * speed * DT;
      k.y += my * speed * DT;
      k.dir = Math.atan2(my, mx);
      this.collide(k, KID.radius);
    }
    const wasHidden = k.hidden;
    k.hidden = this.bushes.some((b) => Math.hypot(b.x - k.x, b.y - k.y) < 34);
    if (k.hidden && !wasHidden) this.events.push({ k: "hide", kid: k.id });

    // mangoes lying close by slide over to the kid, then hop into the bundle
    for (let i = this.mangoes.length - 1; i >= 0; i--) {
      const m = this.mangoes[i];
      if (m.age < KID.dropTicks) continue;
      const d = Math.hypot(m.x - k.x, m.y - k.y);
      if (d > KID.magnetRadius) continue;
      if (k.carry.length >= k.stats.cap) {
        if (d < KID.pickRadius && this.tick % 90 === 0) this.events.push({ k: "full", kid: k.id });
        continue;
      }
      if (d > KID.pickRadius) {
        const step = Math.min(KID.magnetSpeed, d - KID.pickRadius + 1);
        m.x += ((k.x - m.x) / d) * step;
        m.y += ((k.y - m.y) / d) * step;
        continue;
      }
      k.carry.push(m.type);
      if (m.ripe) k.pending += Math.round(MANGO_TYPES[m.type].value * EVENTS.ripeBonus);
      this.mangoes.splice(i, 1);
      this.events.push({ k: "pick", kid: k.id, type: m.type, ripe: m.ripe });
    }
    // home: everything in the bundle becomes safe
    if (k.carry.length && Math.hypot(k.x - k.home.x, k.y - k.home.y) < KID.homeRadius) {
      let value = 0;
      for (const t of k.carry) (k.stash[t]++, (value += MANGO_TYPES[t].value));
      // a streak makes the bundle pay more; ripe mangoes pay their extra; a nearly full bundle adds to the streak
      const bonus = Math.round(value * EVENTS.streakStep * k.streak) + k.pending;
      k.bonus += bonus;
      if (k.carry.length >= Math.max(3, k.stats.cap - 1)) k.streak = Math.min(EVENTS.streakMax, k.streak + 1);
      this.events.push({ k: "stash", kid: k.id, n: k.carry.length, value: value + bonus, bonus, streak: k.streak });
      k.pending = 0;
      k.carry = [];
    }
    // standing in somebody else's basket ring: lift their mangoes one by one (unless their goose gets you first)
    const owner = this.kids.find((o) => o !== k && Math.hypot(k.x - o.home.x, k.y - o.home.y) < KID.homeRadius);
    const guard = owner ? Math.min(GUARD.max, owner.stats.guard) : 0;
    if (owner && guard > 0 && ++k.gooseT === 1) this.events.push({ k: "thief", kid: k.id, owner: owner.id });
    if (owner && guard > 0 && k.gooseT >= GUARD.peckTicks[guard]) {
      // the peck: whatever was lifted on this visit goes back in the basket
      let back = 0;
      for (const t of k.swag) {
        const i = k.carry.lastIndexOf(t);
        if (i < 0) continue;
        k.carry.splice(i, 1);
        owner.stash[t]++;
        k.stolen--;
        back++;
      }
      k.swag = [];
      k.gooseT = 0;
      k.stealT = 0;
      this.knock(k, owner.home.x, owner.home.y, GUARD.stun[guard], GUARD.shove[guard]);
      this.events.push({ k: "goose", kid: k.id, owner: owner.id, back });
    } else if (owner && guard < GUARD.sealed && stashCount(owner) > 0 && k.carry.length < k.stats.cap) {
      if (++k.stealT >= KID.stealTicks * GUARD.liftSlow[guard]) {
        k.stealT = 0;
        let t = N_TYPES - 1;
        while (owner.stash[t] === 0) t--;
        owner.stash[t]--;
        k.carry.push(t);
        k.swag.push(t);
        k.stolen++;
        this.events.push({ k: "steal", kid: k.id, from: owner.id, type: t });
      }
    } else k.stealT = 0;
    if (!owner) {
      k.gooseT = 0;
      if (k.swag.length) k.swag = [];
    }

    // ---- power-ups
    if (inp.shot && k.shootCd === 0 && k.items.stones > 0) this.shoot(k, inp.shot);
    if (inp.use === "dab" && k.items.dab > 0 && k.boostT === 0) {
      k.items.dab--;
      k.boostT = ITEMS.dabSeconds * TICKS;
      this.events.push({ k: "dab", kid: k.id });
    } else if (inp.use === "peel" && k.items.peel > 0) {
      k.items.peel--;
      this.peels.push({ id: this.nextId++, x: k.x - Math.cos(k.dir) * 30, y: k.y - Math.sin(k.dir) * 30, by: k.id });
      if (this.peels.length > 6) this.peels.shift();
      this.events.push({ k: "peel", kid: k.id });
    } else if (inp.use === "potka" && k.items.potka > 0) {
      // a firecracker lobbed onto the tin roof, from anywhere
      k.items.potka--;
      const p = roofPoint();
      const dist = Math.hypot(p.x - k.x, p.y - k.y);
      this.stones.push({ id: this.nextId++, by: k.id, sx: k.x, sy: k.y, tx: p.x, ty: p.y, tz: ROOF_Z, t: 0, dur: Math.max(14, Math.min(55, Math.round(dist / GULTI.stoneSpeed))), shot: { kind: "roof", id: 0 }, potka: true });
      this.events.push({ k: "potka", kid: k.id });
    }
  }

  /** Where a shot at this target lands (null if the target makes no sense). */
  targetPoint(shot: Shot): (Vec2 & { z: number }) | null {
    switch (shot.kind) {
      case "tree": {
        const t = this.trees[shot.id];
        return t && (t.fruit > 0 || t.golden) ? { x: t.x, y: t.y + 70, z: FRUIT_Z } : null; // the mangoes hang on the near side
      }
      case "kid": {
        const o = this.kids[shot.id];
        return o && o.caught === 0 ? { x: o.x, y: o.y, z: 45 } : null;
      }
      case "dog":
        return { x: this.dog.x, y: this.dog.y, z: 22 };
      case "dadu":
        return this.daduAwake ? { x: this.dadu.x, y: this.dadu.y, z: 70 } : { x: LAYOUT.chouki.x, y: LAYOUT.chouki.y, z: 45 };
      case "roof":
        return { ...roofPoint(), z: ROOF_Z };
    }
  }

  private shoot(k: Kid, shot: Shot): void {
    const p = this.targetPoint(shot);
    if (!p || (shot.kind === "kid" && shot.id === k.id)) return;
    const dist = Math.hypot(p.x - k.x, p.y - k.y);
    if (dist > GULTI.range * 1.1) return;
    k.items.stones--;
    k.shootCd = GULTI.cooldownTicks;
    k.dir = Math.atan2(p.y - k.y, p.x - k.x);
    this.stones.push({ id: this.nextId++, by: k.id, sx: k.x, sy: k.y, tx: p.x, ty: p.y, tz: p.z, t: 0, dur: Math.max(8, Math.round(dist / GULTI.stoneSpeed)), shot, potka: false });
    this.events.push({ k: "shoot", kid: k.id });
  }

  private stepStones(): void {
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const s = this.stones[i];
      if (++s.t < s.dur) continue;
      this.stones.splice(i, 1);
      if (s.by === -1) this.landSandal(s);
      else this.landStone(s, this.kids[s.by]);
    }
  }

  private landStone(s: Stone, k: Kid): void {
    const { shot } = s;
    const share = k.id === 0 ? 1 : HEAT.botShare;
    const miss = (): void => void this.events.push({ k: "miss", kid: k.id, x: s.tx, y: s.ty, z: s.tz });
    switch (shot.kind) {
      case "tree": {
        const t = this.trees[shot.id];
        if (t.fruit <= 0 && !t.golden) {
          miss();
          break;
        }
        this.dropFrom(shot.id, k);
        this.events.push({ k: "hit", kid: k.id, tree: shot.id });
        break;
      }
      case "kid": {
        const o = this.kids[shot.id];
        if (o.caught > 0 || o.safe > 0 || Math.hypot(o.x - s.tx, o.y - s.ty) > 80) {
          miss();
          break;
        }
        this.knock(o, k.x, k.y, 40, 260);
        this.spill(o, 2);
        this.events.push({ k: "zap", kid: o.id, by: k.id, how: "stone" });
        break;
      }
      case "dog": {
        const g = this.dog;
        if (Math.hypot(g.x - s.tx, g.y - s.ty) > 80) {
          miss();
          break;
        }
        g.state = "return";
        g.t = 0;
        g.rest = 8 * TICKS;
        this.anger(HEAT.hitDog * share);
        this.events.push({ k: "dogHit", kid: k.id });
        break;
      }
      case "dadu": {
        const d = this.dadu;
        if (Math.hypot((this.daduAwake ? d.x : LAYOUT.chouki.x) - s.tx, (this.daduAwake ? d.y : LAYOUT.chouki.y) - s.ty) > 80) {
          miss();
          break;
        }
        this.heat = Math.max(this.heat, 1); // that wakes anybody
        this.anger(HEAT.hitDadu);
        d.seen = { x: k.x, y: k.y };
        if (this.daduAwake && d.state !== "scold" && d.state !== "slip") (d.state = "ouch"), (d.t = 0), (d.target = k.id);
        this.events.push({ k: "daduHit", kid: k.id });
        break;
      }
      case "roof": {
        const d = this.dadu;
        const fresh = this.tick - this.roofT > DADU.roofCooldownSeconds * TICKS;
        const idle = d.state === "patrol" || d.state === "look" || d.state === "search" || d.state === "return";
        let fooled = false;
        if (!this.daduAwake) this.anger((s.potka ? HEAT.potkaAsleep : HEAT.roofAsleep) * share);
        else if ((idle && (fresh || s.potka)) || (s.potka && d.state === "chase")) {
          // he drops whatever he was doing and goes to look at his roof
          fooled = true;
          this.toLook({ x: s.tx, y: LAYOUT.house.y + LAYOUT.house.h + 46 });
        } else if (!s.potka) this.anger(HEAT.roofAgain * share);
        this.roofT = this.tick;
        this.events.push({ k: "roof", kid: k.id, fooled, potka: s.potka });
        break;
      }
    }
  }

  private landSandal(s: Stone): void {
    for (const k of this.kids) {
      if (k.caught > 0 || k.safe > 0 || Math.hypot(k.x - s.tx, k.y - s.ty) > DADU.sandalRadius) continue;
      this.knock(k, s.sx, s.sy, 45, 240);
      this.spill(k, 2);
      this.events.push({ k: "sandalHit", kid: k.id });
      return;
    }
  }

  /** Banana peels: the first to step on one goes flying. The kid who dropped it is safe. */
  private stepPeels(): void {
    for (let i = this.peels.length - 1; i >= 0; i--) {
      const p = this.peels[i];
      const on = (o: Vec2): boolean => Math.hypot(o.x - p.x, o.y - p.y) < ITEMS.peelRadius;
      const d = this.dadu;
      const g = this.dog;
      let who: number | "dadu" | "dog" | null = null;
      if ((d.state === "patrol" || d.state === "chase" || d.state === "search" || d.state === "return" || d.state === "look") && on(d)) {
        who = "dadu";
        d.state = "slip";
        d.t = 0;
        d.target = -1;
        this.anger(HEAT.slip);
      } else if ((g.state === "chase" || g.state === "return") && on(g)) {
        who = "dog";
        g.state = "return";
        g.t = 0;
        g.rest = 6 * TICKS;
      } else {
        const k = this.kids.find((o) => o.id !== p.by && o.caught === 0 && o.stun === 0 && o.moving && on(o));
        if (k) {
          who = k.id;
          this.knock(k, k.px, k.py, 60, 120);
          this.spill(k, 2);
        }
      }
      if (who !== null) {
        this.peels.splice(i, 1);
        this.events.push({ k: "slip", who });
      }
    }
  }

  private stepTrees(): void {
    for (const t of this.trees) {
      if (t.wobble < 99) t.wobble++;
      if (this.storm.left > 0) t.regrow += EVENTS.stormRegrow - 1;
      if (t.fruit < t.max && ++t.regrow >= (SHAKE.regrowSeconds + t.type * SHAKE.regrowPerKind) * TICKS) {
        t.regrow = 0;
        t.fruit++;
      }
    }
    if (this.tick === this.goldenAt) {
      const inside = this.trees.filter((x) => !x.outside);
      const pick = inside[Math.floor(this.rand() * inside.length)];
      pick.golden = true;
      this.events.push({ k: "golden", tree: this.trees.indexOf(pick) });
    }
  }

  // ------------------------------------------------------------------ dadu's temper
  /** Something annoyed dadu. `where` = what he heard (he may go and look). */
  private anger(amount: number, where?: Vec2): void {
    const before = this.level;
    this.heat = Math.min(HEAT.max, this.heat + amount);
    this.calm = 0;
    if (this.level > before && before > 0) this.events.push({ k: "level", level: this.level, up: true });
    const d = this.dadu;
    if (where && d.state === "patrol" && Math.hypot(where.x - d.x, where.y - d.y) < 420) this.toLook({ x: where.x, y: where.y + 50 });
  }

  private stepHeat(): void {
    const d = this.dadu;
    this.calm++;
    const busy = d.state === "chase" || d.state === "scold" || d.state === "ouch" || d.state === "slip";
    if (this.calm > HEAT.calmSeconds * TICKS && !busy && this.heat > 0) {
      const before = this.level;
      this.heat = Math.max(0, this.heat - HEAT.coolPerSecond * DT);
      if (this.level < before && this.level > 0) this.events.push({ k: "level", level: this.level, up: false });
    }
  }

  // ------------------------------------------------------------------ dadu
  private visible(from: Vec2, k: Kid, range: number): boolean {
    return k.caught === 0 && k.safe === 0 && !k.hidden && Math.hypot(k.x - from.x, k.y - from.y) < range && canSee(from, k);
  }

  /** Can dadu see this kid right now? He sees in a cone in front of him, and anybody who almost touches him. */
  daduSees(k: Kid): boolean {
    const d = this.dadu;
    const lv = Math.max(1, this.level);
    if (!inOrchard(k, 230)) return false;
    const dist = Math.hypot(k.x - d.x, k.y - d.y);
    if (dist < DADU.touchRange) return this.visible(d, k, DADU.touchRange);
    if (!this.visible(d, k, DADU.sightRange[lv])) return false;
    return Math.abs(angleDiff(Math.atan2(k.y - d.y, k.x - d.x), d.dir)) < DADU.sightHalfAngle[lv];
  }

  private spotted(): Kid | null {
    let best: Kid | null = null;
    let bestD = Infinity;
    for (const k of this.kids) {
      if (!this.daduSees(k)) continue;
      const dist = Math.hypot(k.x - this.dadu.x, k.y - this.dadu.y) - k.carry.length * 12; // he prefers kids with full bundles
      if (dist < bestD) (bestD = dist), (best = k);
    }
    return best;
  }

  private startChase(k: Kid): void {
    const d = this.dadu;
    if (d.state !== "chase") {
      this.anger(HEAT.seen);
      this.events.push({ k: "spot", kid: k.id });
      d.sandalT = 0;
      this.daduWalk.reset();
    }
    d.state = "chase";
    d.t = 0;
    d.lostT = 0;
    d.target = k.id;
    d.seen = { x: k.x, y: k.y };
  }

  /**
   * One step along the route to `goal`. Never steps past the point it is heading for (that used to make
   * dadu run on the spot). Returns how far the reachable end of the route still is.
   */
  private walk(a: Dadu | Dog | Hawker, w: Walker, goal: Vec2, speed: number): number {
    const to = w.next(a, goal);
    const dx = to.x - a.x;
    const dy = to.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01) {
      const step = Math.min(speed * DT, dist);
      a.x += (dx / dist) * step;
      a.y += (dy / dist) * step;
      this.face(a, Math.atan2(dy, dx));
    }
    return Math.hypot(w.end.x - a.x, w.end.y - a.y);
  }

  /** Turn towards an angle, but only so fast: his eyes sweep round instead of snapping. */
  private face(a: Dadu | Dog | Hawker, want: number): void {
    const d = angleDiff(want, a.dir);
    a.dir = angleDiff(a.dir + Math.max(-DADU.turnPerTick, Math.min(DADU.turnPerTick, d)), 0);
  }

  /** Stop and look around, here or after walking to `at`. */
  private toLook(at?: Vec2): void {
    const d = this.dadu;
    d.state = "look";
    d.t = 0;
    d.lookT = 0;
    d.lostT = 0;
    d.target = -1;
    d.seen = at ? reachable(at) : { x: d.x, y: d.y };
    this.daduWalk.reset();
  }

  private toPatrol(): void {
    const d = this.dadu;
    d.state = "patrol";
    d.t = 0;
    d.target = -1;
    this.daduWalk.reset();
    // carry on from the nearest point of his round
    let best = 0;
    this.patrol.forEach((p, i) => {
      if (Math.hypot(p.x - d.x, p.y - d.y) < Math.hypot(this.patrol[best].x - d.x, this.patrol[best].y - d.y)) best = i;
    });
    d.wp = best;
  }

  private stepDadu(): void {
    const d = this.dadu;
    d.px = d.x;
    d.py = d.y;
    d.t++;
    const lv = Math.max(1, this.level);
    const slow = this.storm.left > 0 ? EVENTS.stormDaduSlow : 1; // he can hardly walk against the wind
    const bed = this.bed;
    switch (d.state) {
      case "sleep": {
        // running right next to the bed is a bad idea
        for (const k of this.kids) if (k.sprinting && Math.hypot(k.x - LAYOUT.chouki.x, k.y - LAYOUT.chouki.y) < 80) this.anger(0.5 * DT);
        if (this.heat >= 1) {
          d.state = "wake";
          d.t = 0;
          d.x = bed.x;
          d.y = bed.y;
          d.px = d.x;
          d.py = d.y;
          d.chaseT = 0;
          this.events.push({ k: "wake" });
          if (this.dog.state === "sleep") (this.dog.state = "bark"), (this.dog.t = 0), (this.dog.rest = 0);
        }
        break;
      }
      case "wake": {
        if (d.t >= 50) this.toPatrol();
        break;
      }
      case "patrol": {
        const k = this.spotted();
        if (k) {
          this.startChase(k);
          break;
        }
        if (this.heat < HEAT.sleepBelow) {
          d.state = "return";
          d.t = 0;
          break;
        }
        const p = this.patrol[d.wp];
        // dadi calls him in for lunch
        if (this.tick >= this.dadiAt && this.dadiAt > 0) {
          this.dadiAt = 0;
          d.state = "lunch";
          d.t = 0;
          d.lookT = 0;
          d.target = -1;
          this.daduWalk.reset();
          this.events.push({ k: "dadi", on: true });
          break;
        }
        if (this.walk(d, this.daduWalk, p, DADU.patrolSpeed[lv] * slow) < 26 || this.daduWalk.stuck) {
          d.wp = (d.wp + 1) % this.patrol.length;
          this.toLook(); // stop and look around at every tree
        }
        break;
      }
      case "look": {
        const k = this.spotted();
        if (k) {
          this.startChase(k);
          break;
        }
        // first walk to where the noise came from (if anywhere), then sweep his eyes left and right
        const far = d.lookT === 0 && d.t < 6 * TICKS && !this.daduWalk.stuck && Math.hypot(d.seen.x - d.x, d.seen.y - d.y) > 30;
        if (far && this.walk(d, this.daduWalk, d.seen, DADU.patrolSpeed[lv] * 1.25) > 24) break;
        if (d.lookT === 0) d.lookDir = d.dir;
        d.lookT++;
        d.dir = d.lookDir + Math.sin(d.lookT * 0.06) * 1.15;
        if (d.lookT > (d.t > 110 ? 60 : 105)) this.toPatrol();
        break;
      }
      case "slip": {
        if (d.t >= ITEMS.slipSeconds * TICKS) {
          d.chaseT = 0;
          this.toLook();
        }
        break;
      }
      case "ouch": {
        if (d.t >= 40) {
          const k = this.kids[d.target];
          if (k && this.visible(d, k, 520)) this.startChase(k);
          else this.toLook();
        }
        break;
      }
      case "chase": {
        d.chaseT++;
        const k = this.kids[d.target];
        const inView = !!k && this.visible(d, k, 560);
        const sees = inView && inOrchard(k, DADU.leash);
        if (sees) {
          d.lostT = 0;
          d.seen = { x: k.x, y: k.y };
        } else d.lostT++;
        if (!k || k.caught > 0) {
          d.state = "search";
          d.t = 0;
          break;
        }
        if (inView && !sees) {
          // the kid is off his land: he runs to the edge, stops there and shouts after them
          const o = LAYOUT.orchard;
          const m = DADU.leash - 70;
          const edge = { x: Math.max(o.x - m, Math.min(o.x + o.w + m, k.x)), y: Math.max(o.y - m, Math.min(o.y + o.h + m, k.y)) };
          if (this.walk(d, this.daduWalk, edge, DADU.chaseSpeed[lv] * slow) < 14 || d.lostT > 1.5 * TICKS || this.daduWalk.stuck) {
            d.state = "shout";
            d.t = 0;
            this.events.push({ k: "edge", kid: k.id });
          }
          break;
        }
        // lost sight: run to where he last saw the kid, then stop and look around (no running on the spot)
        if (!sees) {
          if (this.walk(d, this.daduWalk, d.seen, DADU.chaseSpeed[lv] * slow) < 22 || d.lostT > DADU.lostSeconds * TICKS || this.daduWalk.stuck) {
            this.events.push({ k: "lostHim", kid: k.id });
            this.toLook();
          }
          break;
        }
        this.walk(d, this.daduWalk, k, DADU.chaseSpeed[lv] * slow);
        if (Math.hypot(k.x - d.x, k.y - d.y) < DADU.catchRange) {
          k.caught = DADU.caughtTicks;
          k.streak = 0;
          k.pending = 0;
          k.lost += k.carry.length;
          this.events.push({ k: "caught", kid: k.id, lost: k.carry.length });
          k.carry = [];
          d.state = "scold";
          d.t = 0;
          d.dir = Math.atan2(k.y - d.y, k.x - d.x);
          break;
        }
        if (this.daduWalk.stuck) {
          // he can see the kid but cannot get there
          this.events.push({ k: "lostHim", kid: k.id });
          this.toLook();
          break;
        }
        // at the top level he throws his sandal at whoever he is chasing
        if (this.level >= 3 && ++d.sandalT > DADU.sandalEverySeconds * TICKS) {
          const dist = Math.hypot(k.x - d.x, k.y - d.y);
          if (dist > 110 && dist < 430) {
            d.sandalT = 0;
            const dur = Math.max(14, Math.round(dist / DADU.sandalSpeed));
            // aim where the kid will be if they keep running straight; turning dodges it
            const tx = k.x + (k.x - k.px) * dur * 0.8;
            const ty = k.y + (k.y - k.py) * dur * 0.8;
            this.stones.push({ id: this.nextId++, by: -1, sx: d.x, sy: d.y, tx, ty, tz: 30, t: 0, dur, shot: { kind: "kid", id: k.id }, potka: false });
            this.events.push({ k: "sandal" });
          }
        }
        if (d.chaseT > DADU.chaseSeconds * TICKS) {
          d.state = "pant";
          d.t = 0;
          this.events.push({ k: "tired" });
        }
        break;
      }
      case "search": {
        const k = this.spotted();
        if (k && d.t > 20) this.startChase(k);
        else if (this.walk(d, this.daduWalk, d.seen, DADU.patrolSpeed[lv] * 1.2) < 24 || d.t > 5 * TICKS || this.daduWalk.stuck) this.toLook();
        break;
      }
      case "lunch": {
        // walks to the door, goes in to eat (he sees nothing), then comes back out
        if (d.lookT === 0 && d.t < 12 * TICKS && !this.daduWalk.stuck && this.walk(d, this.daduWalk, this.lunchDoor, DADU.patrolSpeed[1] * 1.3) > 14) break;
        d.dir = -Math.PI / 2;
        if (++d.lookT >= EVENTS.dadiSeconds * TICKS) {
          d.chaseT = 0;
          this.events.push({ k: "dadi", on: false });
          this.toPatrol();
        }
        break;
      }
      case "shout": {
        // standing at the edge of his land, shaking his stick at the kid who got away
        const k = this.kids[d.target];
        if (k) this.face(d, Math.atan2(k.y - d.y, k.x - d.x));
        if (d.t >= DADU.shoutTicks) {
          d.chaseT = Math.max(0, d.chaseT - 3 * TICKS);
          this.toPatrol();
        }
        break;
      }
      case "scold": {
        if (d.t >= DADU.caughtTicks) {
          d.chaseT = 0;
          this.toPatrol();
        }
        break;
      }
      case "pant": {
        if (d.t >= 3.5 * TICKS) {
          d.chaseT = 0;
          this.toPatrol();
        }
        break;
      }
      case "return": {
        const k = this.spotted();
        if (k) {
          this.startChase(k);
          break;
        }
        if (this.heat >= 1.3) {
          this.toPatrol();
          break;
        }
        if (this.walk(d, this.daduWalk, bed, DADU.patrolSpeed[1]) < 16 || this.daduWalk.stuck) {
          d.state = "sleep";
          d.t = 0;
          d.x = LAYOUT.chouki.x;
          d.y = LAYOUT.chouki.y;
          d.chaseT = 0;
          this.heat = Math.min(this.heat, 0.45);
          this.events.push({ k: "sleep" });
        }
        break;
      }
    }
  }

  // ------------------------------------------------------------------ storm and ripe tree
  private stepWeather(): void {
    const st = this.storm;
    if (this.tick === this.stormAt - EVENTS.stormWarnSeconds * TICKS) {
      st.warn = EVENTS.stormWarnSeconds * TICKS;
      this.events.push({ k: "stormWarn" });
    }
    if (st.warn > 0 && --st.warn === 0) {
      st.left = EVENTS.stormSeconds * TICKS;
      this.events.push({ k: "storm", on: true });
    }
    if (st.left > 0) {
      // the wind takes a mango off every tree in turn; nobody shook it, so dadu blames nobody
      this.trees.forEach((t, i) => {
        if ((this.tick + i * 23) % EVENTS.stormDropTicks !== 0 || t.fruit <= 0) return;
        const slot = --t.fruit;
        this.dropNear(t.x, t.y, t.type, 50, 150, t.x, t.y, FRUIT_Z, i, slot, i === this.ripe);
        t.wobble = 0;
      });
      if (--st.left === 0) this.events.push({ k: "storm", on: false });
    }
    if (this.ripe >= 0 && --this.ripeT <= 0) {
      this.ripe = -1;
      this.events.push({ k: "ripe", tree: -1 });
    }
    if (this.ripe < 0 && this.tick >= this.nextRipe) {
      const ok = this.trees.map((t, i) => (!t.outside && t.fruit > 0 && !t.golden ? i : -1)).filter((i) => i >= 0);
      this.nextRipe = this.tick + EVENTS.ripeEvery * TICKS;
      if (ok.length) {
        this.ripe = ok[Math.floor(this.rand() * ok.length)];
        this.ripeT = EVENTS.ripeSeconds * TICKS;
        this.events.push({ k: "ripe", tree: this.ripe });
      }
    }
  }

  // ------------------------------------------------------------------ hawker
  /** Where the hawker comes in, stands and goes out, for each of his visits. */
  private static readonly ROUTES: [Vec2, Vec2, Vec2][] = [
    [{ x: 30, y: 1500 }, { x: 700, y: 1490 }, { x: 1970, y: 1720 }],
    [{ x: 1970, y: 480 }, { x: 1480, y: 470 }, { x: 30, y: 520 }],
  ];
  /** Is this kid close enough to the hawker to deal with him? */
  hawkerNear(k: Vec2): boolean {
    const h = this.hawker;
    return h.state !== "away" && Math.hypot(k.x - h.x, k.y - h.y) < EVENTS.hawkerRange;
  }
  private stepHawker(): void {
    const h = this.hawker;
    h.px = h.x;
    h.py = h.y;
    const route = Simulation.ROUTES[h.visit % Simulation.ROUTES.length];
    if (h.state === "away") {
      if (h.visit < EVENTS.hawkerAt.length && this.tick === EVENTS.hawkerAt[h.visit] * TICKS) {
        h.x = h.px = route[0].x;
        h.y = h.py = route[0].y;
        h.state = "walk";
        h.t = 0;
        this.hawkerWalk.reset();
        this.events.push({ k: "hawker", on: true });
      }
      return;
    }
    h.t++;
    if (h.t % 150 === 1) this.events.push({ k: "bell" });
    if (h.state === "walk") {
      if (this.walk(h, this.hawkerWalk, route[1], EVENTS.hawkerSpeed) < 12 || this.hawkerWalk.stuck) (h.state = "stand"), (h.t = 0);
    } else if (h.state === "stand") {
      if (h.t >= EVENTS.hawkerStaySeconds * TICKS) (h.state = "leave"), this.hawkerWalk.reset();
    } else if (this.walk(h, this.hawkerWalk, route[2], EVENTS.hawkerSpeed) < 16 || this.hawkerWalk.stuck) {
      h.state = "away";
      h.visit++;
      h.x = h.y = -200;
      this.events.push({ k: "hawker", on: false });
      return;
    }
    // he buys whatever a kid is carrying, for more than it is worth at home
    for (const k of this.kids) {
      if (!k.carry.length || k.caught > 0 || k.stun > 0 || !this.hawkerNear(k)) continue;
      const value = Math.round(k.carry.reduce((s, t) => s + MANGO_TYPES[t].value, 0) * EVENTS.hawkerSell) + k.pending;
      k.bonus += value;
      this.events.push({ k: "sold", kid: k.id, n: k.carry.length, value });
      k.carry = [];
      k.pending = 0;
      k.swag = [];
    }
  }

  // ------------------------------------------------------------------ dog
  private stepDog(): void {
    const g = this.dog;
    g.px = g.x;
    g.py = g.y;
    g.t++;
    const spot = LAYOUT.dog;
    const nearest = (range: number): Kid | null => {
      let best: Kid | null = null;
      for (const k of this.kids) {
        if (!this.visible(g, k, range) || !inOrchard(k, 120)) continue;
        if (!best || Math.hypot(k.x - g.x, k.y - g.y) < Math.hypot(best.x - g.x, best.y - g.y)) best = k;
      }
      return best;
    };
    switch (g.state) {
      case "sleep": {
        if (g.rest > 0) {
          g.rest--;
          break;
        }
        // from level 2 dadu lets it loose: it goes looking for kids by itself
        if (this.level >= 2 && this.daduAwake && nearest(DOG.huntRange)) (g.state = "bark"), (g.t = 0);
        for (const k of this.kids) {
          if (!k.hidden && Math.hypot(k.x - g.x, k.y - g.y) < (k.sprinting ? DOG.wakeRangeSprint : DOG.wakeRange)) (g.state = "bark"), (g.t = 0);
        }
        break;
      }
      case "bark": {
        if (g.t === 1) {
          this.events.push({ k: "bark" });
          if (!this.daduAwake) this.anger(0.25);
        }
        if (g.t >= 32) {
          const k = nearest(this.level >= 2 ? DOG.huntRange : 420);
          if (k) (g.state = "chase"), (g.target = k.id);
          else g.state = "return";
          this.dogWalk.reset();
          g.t = 0;
        }
        break;
      }
      case "chase": {
        const k = this.kids[g.target];
        if (!this.visible(g, k, 540) || Math.hypot(k.x - spot.x, k.y - spot.y) > DOG.leash || g.t > 7 * TICKS) {
          g.state = "return";
          g.t = 0;
          g.rest = 3 * TICKS;
          break;
        }
        this.walk(g, this.dogWalk, k, DOG.speed);
        if (this.dogWalk.stuck) {
          g.state = "return";
          g.t = 0;
          g.rest = 3 * TICKS;
          this.dogWalk.reset();
          break;
        }
        if (Math.hypot(k.x - g.x, k.y - g.y) < DOG.biteRange) {
          this.knock(k, g.x, g.y, 40, 200);
          this.spill(k, 2);
          this.events.push({ k: "bite", kid: k.id });
          g.state = "return";
          g.t = 0;
          g.rest = 5 * TICKS;
        }
        break;
      }
      case "return": {
        if (this.walk(g, this.dogWalk, spot, DOG.speed * 0.6) < 14 || this.dogWalk.stuck) {
          g.state = "sleep";
          g.rest = Math.max(g.rest, 2 * TICKS);
          g.dir = 0.8;
        }
        break;
      }
    }
  }
}
