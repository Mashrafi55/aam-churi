import { rng, type Vec2 } from "@aam/engine";
import { Walker } from "./nav";
import { NO_INPUT, type Input, type Kid, type Simulation, stashCount, stashValue } from "./sim";
import { GUARD, SHAKE } from "./tuning";
import { MANGO_TYPES } from "./world";

/**
 * A rival kid. It loops: pick a tree → shake mangoes down → gather what fell → run home.
 * Sometimes it raids the richest hideout instead. It runs for home when dadu or the dog is after it.
 */
export class RivalBot {
  private rand: () => number;
  private walker = new Walker();
  private plan: "idle" | "tree" | "gather" | "home" | "raid" = "idle";
  private wait = 0;
  private tree = -1;
  private spot: Vec2 = { x: 0, y: 0 };
  private victim = -1;
  private want = 3;
  private planT = 0;
  private nextTap = 0;
  private grudge = 0; // ticks until it may shove another kid again
  private lastPos: Vec2 = { x: 0, y: 0 };
  private stuck = 0;
  private nerve = 8; // on a raid: how many ticks before the guard's peck it runs (too few and it gets pecked)

  /** skill 0..1: higher = faster hands, greedier, quicker to decide */
  constructor(readonly id: number, seed: number, private skill = 0.5) {
    this.rand = rng(seed);
    this.wait = 60 + Math.floor(this.rand() * 120);
  }

  private choose(sim: Simulation, me: Kid): void {
    const r = this.rand;
    this.planT = 0;
    this.want = Math.min(me.stats.cap, 2 + Math.floor(r() * (2 + this.skill * 4)));
    if (sim.tick > 25 * 60 && r() < 0.2 + this.skill * 0.15) {
      let best = -1;
      let bestV = 5;
      for (const k of sim.kids) {
        if (k.id === me.id) continue;
        const v = stashValue(k) * (0.6 + r() * 0.8) * [1, 0.5, 0.35, 0.2, 0.06][Math.min(4, k.stats.guard)]; // a guard puts them off
        if (v > bestV) (bestV = v), (best = k.id);
      }
      if (best >= 0) {
        this.victim = best;
        this.plan = "raid";
        this.nerve = 3 + Math.floor(r() * (16 - this.skill * 6));
        return;
      }
    }
    let best = -1;
    let bestS = 0;
    const d = sim.dadu;
    sim.trees.forEach((t, i) => {
      if (t.fruit <= 0 && !t.golden) return;
      const dist = Math.hypot(t.x - me.x, t.y - me.y);
      let s = ((MANGO_TYPES[t.type].value + 1) * Math.min(t.fruit, this.want) + (t.golden ? 30 : 0)) / (dist + 500);
      if (i === sim.ripe) s *= 1.8; // the ripe tree pays double
      // an angry dadu makes the orchard a bad idea; the free trees outside look better then
      if (sim.daduAwake && !t.outside) s *= (Math.hypot(t.x - d.x, t.y - d.y) < 420 ? 0.1 : 0.45) / Math.max(1, sim.level) ** 2;
      s *= 0.6 + r() * 0.8;
      if (s > bestS) (bestS = s), (best = i);
    });
    if (best < 0) {
      this.plan = "idle";
      this.wait = 90;
      return;
    }
    this.tree = best;
    this.plan = "tree";
    // stand at the trunk, on the side it came from
    const t = sim.trees[best];
    const dist = Math.hypot(me.x - t.x, me.y - t.y) || 1;
    this.spot = { x: t.x + ((me.x - t.x) / dist) * 44, y: t.y + ((me.y - t.y) / dist) * 44 };
  }

  input(sim: Simulation): Input {
    const me = sim.kids[this.id];
    const out: Input = { ...NO_INPUT };
    if (me.caught > 0 || me.stun > 0) return out;
    this.planT++;
    if (this.grudge > 0) this.grudge--;
    const go = (goal: Vec2): number => {
      const d = this.walker.dir(me, goal, 24);
      out.mx = d.x;
      out.my = d.y;
      return Math.hypot(goal.x - me.x, goal.y - me.y);
    };
    const dadu = sim.dadu;
    const daduNear = Math.hypot(dadu.x - me.x, dadu.y - me.y);
    const hunted = (dadu.state === "chase" && (dadu.target === me.id || daduNear < 220)) || (sim.dog.state === "chase" && sim.dog.target === me.id);
    const spooked = sim.daduAwake && dadu.state !== "pant" && dadu.state !== "scold" && dadu.state !== "slip" && dadu.state !== "lunch" && daduNear < 250 && !me.hidden;
    if ((hunted || spooked) && this.plan !== "home" && (me.carry.length > 0 || hunted)) this.plan = "home";

    // somebody loaded with mangoes right here (or raiding my basket): give them a shove now and then
    if (this.grudge === 0 && me.pushCd === 0 && sim.pushTarget(me) && this.rand() < 0.03 + this.skill * 0.03) {
      out.tap = true;
      this.grudge = (7 + Math.floor(this.rand() * 8)) * 60;
      return out;
    }

    switch (this.plan) {
      case "idle":
        if (--this.wait <= 0) this.choose(sim, me);
        break;
      case "tree": {
        const t = sim.trees[this.tree];
        // in the storm mangoes are raining down: no need to shake, just grab
        const raining = sim.storm.left > 0 && sim.mangoes.some((m) => Math.hypot(m.x - me.x, m.y - me.y) < 260);
        if ((t.fruit <= 0 && !t.golden) || this.planT > 22 * 60 || raining) {
          this.plan = "gather"; // pick up whatever fell, then decide
          this.planT = 0;
          break;
        }
        const far = Math.hypot(t.x - me.x, t.y - me.y);
        if (far < SHAKE.range - 8 || go(this.spot) < 10) {
          out.mx = out.my = 0;
          out.action = true;
          // tapping speed depends on skill; never tap while a rival is in shoving range (that is decided above)
          if (sim.tick >= this.nextTap && !sim.pushTarget(me)) {
            out.tap = true;
            this.nextTap = sim.tick + 16 + Math.floor(this.rand() * (34 - this.skill * 18));
          }
          const lying = sim.mangoes.filter((m) => Math.hypot(m.x - t.x, m.y - t.y) < 130).length;
          if (lying + me.carry.length >= this.want) (this.plan = "gather"), (this.planT = 0);
        }
        break;
      }
      case "gather": {
        let best: Vec2 | null = null;
        let bestD = 260;
        for (const m of sim.mangoes) {
          const d = Math.hypot(m.x - me.x, m.y - me.y);
          if (d < bestD) (bestD = d), (best = m);
        }
        if (best && me.carry.length < me.stats.cap && this.planT < 9 * 60) go(best);
        else if (me.carry.length >= Math.min(this.want, 2) || this.planT > 60) this.plan = me.carry.length ? "home" : "idle";
        break;
      }
      case "raid": {
        const v = sim.kids[this.victim];
        // a guarded basket: grab what there is time for and get out before the peck (clumsier kids cut it too fine)
        const g = Math.min(GUARD.max, v.stats.guard);
        const scared = g > 0 && me.gooseT >= GUARD.peckTicks[g] - this.nerve;
        if (stashCount(v) === 0 || me.carry.length >= 4 || this.planT > 25 * 60 || scared) {
          this.plan = me.carry.length || scared ? "home" : "idle";
          this.wait = 30;
          break;
        }
        // with a guard about they stay at the edge of the ring, ready to run
        if (go({ x: v.home.x, y: v.home.y + (g > 0 ? 76 : 56) }) < (g > 0 ? 14 : 30)) out.mx = out.my = 0;
        break;
      }
      case "home": {
        out.sprint = hunted || (me.carry.length >= 4 && daduNear < 400 && sim.daduAwake);
        go({ x: me.home.x, y: me.home.y + 56 });
        if (me.carry.length === 0 && !hunted) {
          this.plan = "idle";
          this.wait = 110 + Math.floor(this.rand() * (360 - this.skill * 200)); // catch its breath at home
        }
        break;
      }
    }
    // not getting anywhere? think again
    if (this.planT % 60 === 0) {
      const moved = Math.hypot(me.x - this.lastPos.x, me.y - this.lastPos.y);
      this.lastPos = { x: me.x, y: me.y };
      this.stuck = moved < 8 && (out.mx !== 0 || out.my !== 0) ? this.stuck + 1 : 0;
      if (this.stuck >= 3) (this.plan = me.carry.length ? "home" : "idle"), (this.wait = 10), (this.stuck = 0);
    }
    return out;
  }
}
