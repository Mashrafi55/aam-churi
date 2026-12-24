import { describe, expect, it } from "vitest";
import { BASE_STATS, EVENTS, GUARD, HEAT, KID, LAYOUT, NO_INPUT, NO_ITEMS, MANGO_TYPES, RivalBot, SHAKE, Simulation, TICKS, findPath, stashCount, stashValue, type Ev, type Input } from "../src";

const idle = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const only = (inp: Partial<Input>): Input[] => [{ ...NO_INPUT, ...inp }, NO_INPUT, NO_INPUT, NO_INPUT];
function put(sim: Simulation, id: number, x: number, y: number): void {
  const k = sim.kids[id];
  k.x = k.px = x;
  k.y = k.py = y;
}
function run(sim: Simulation, ticks: number, inputs: Input[] = idle): void {
  for (let i = 0; i < ticks; i++) sim.step(inputs);
}
const insideTree = (sim: Simulation): number => sim.trees.findIndex((t) => !t.outside && t.type === 1);
const withItems = (items: Partial<typeof NO_ITEMS>): Simulation => new Simulation(1, undefined, BASE_STATS, { ...NO_ITEMS, ...items });
const events = (sim: Simulation): string[] => sim.drainEvents().map((e) => e.k);

describe("aam churi rules", () => {
  it("holding the button at a trunk shakes mangoes down; walking over them picks them up", () => {
    const sim = new Simulation(1);
    const t = sim.trees[0];
    put(sim, 0, t.x, t.y + 40);
    const ticks = Math.ceil(SHAKE.effort / SHAKE.hold) + 2; // just long enough for one mango
    run(sim, ticks, only({ action: true }));
    expect(sim.kids[0].shaking).toBe(true);
    expect(t.fruit).toBe(t.max - 1);
    expect(sim.mangoes.length).toBe(1);
    expect(sim.mangoes[0].y).toBeGreaterThan(t.y - 60); // it lands on the near side of the tree
    put(sim, 0, t.x, t.y - 300);
    run(sim, 40);
    expect(sim.kids[0].carry.length).toBe(0);
    put(sim, 0, sim.mangoes[0].x + 30, sim.mangoes[0].y); // close is enough
    run(sim, 2);
    expect(sim.kids[0].carry.length).toBe(1);
  });

  it("tapping fast shakes much faster than holding, and far from a tree nothing happens", () => {
    const hold = new Simulation(1);
    const tap = new Simulation(1);
    const far = new Simulation(1);
    for (const s of [hold, tap]) put(s, 0, s.trees[0].x, s.trees[0].y + 40);
    put(far, 0, far.trees[0].x, far.trees[0].y + SHAKE.range + 30);
    for (let i = 0; i < 2 * TICKS; i++) {
      hold.step(only({ action: true }));
      tap.step(only({ action: i % 12 < 6, tap: i % 12 === 0 })); // 5 taps a second
      far.step(only({ action: true, tap: i % 12 === 0 }));
    }
    const dropped = (s: Simulation): number => s.trees[0].max - s.trees[0].fruit;
    expect(dropped(hold)).toBe(Math.floor((2 * TICKS * SHAKE.hold) / SHAKE.effort));
    expect(dropped(tap)).toBeGreaterThan(dropped(hold));
    expect(dropped(far)).toBe(0);
  });

  it("pushing the stick lets go of the trunk even with the button held", () => {
    const sim = new Simulation(1);
    const t = sim.trees[0];
    put(sim, 0, t.x, t.y + 40);
    run(sim, 20, only({ action: true }));
    expect(sim.kids[0].shaking).toBe(true);
    run(sim, 30, only({ action: true, my: 1 }));
    expect(sim.kids[0].shaking).toBe(false);
    expect(sim.kids[0].y).toBeGreaterThan(t.y + 80);
  });

  it("carrying mangoes makes you slower, and the bundle has a limit", () => {
    const a = new Simulation(1);
    const b = new Simulation(1);
    put(a, 0, 300, 1300);
    put(b, 0, 300, 1300);
    b.kids[0].carry = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60; i++) (a.step(only({ mx: 1 })), b.step(only({ mx: 1 })));
    expect(b.kids[0].x - 300).toBeLessThan((a.kids[0].x - 300) * 0.9);
    b.mangoes.push({ id: 99, x: b.kids[0].x, y: b.kids[0].y, type: 0, age: 100, sx: 0, sy: 0, sz: 0, tree: -1, slot: 0, ripe: false });
    b.step(idle);
    expect(b.kids[0].carry.length).toBe(BASE_STATS.cap);
  });

  it("only stashed mangoes score, and they are stashed at home", () => {
    const sim = new Simulation(1);
    const k = sim.kids[0];
    put(sim, 0, 700, 1500);
    k.carry = [0, 1, 5];
    sim.step(idle);
    expect(stashValue(k)).toBe(0);
    put(sim, 0, k.home.x, k.home.y + 60);
    sim.step(idle);
    expect(k.carry.length).toBe(0);
    expect(stashValue(k)).toBe(1 + 2 + 8);
  });

  it("orchard mangoes heat dadu up until he wakes and patrols; the free trees do not", () => {
    const sim = new Simulation(1);
    put(sim, 0, sim.trees[0].x, sim.trees[0].y + 40);
    run(sim, 4 * TICKS, only({ action: true }));
    expect(sim.trees[0].fruit).toBeLessThan(sim.trees[0].max - 1);
    expect(sim.heat).toBe(0);
    let woke = false;
    for (let ti = insideTree(sim); !woke && ti < sim.trees.length; ti++) {
      if (sim.trees[ti].outside) continue;
      put(sim, 0, sim.trees[ti].x, sim.trees[ti].y + 40);
      for (let i = 0; i < 6 * TICKS && !woke; i++) {
        sim.step(only({ action: true, tap: i % 10 === 0 }));
        woke = events(sim).includes("wake");
      }
    }
    expect(woke).toBe(true);
    run(sim, 80);
    expect(["patrol", "look", "chase"]).toContain(sim.dadu.state);
  });

  it("dadu cools down and goes back to sleep when left alone", () => {
    const sim = new Simulation(1);
    for (const k of sim.kids) put(sim, k.id, 100 + k.id * 40, 1900); // everybody far away
    sim.heat = 1.2;
    run(sim, 2);
    expect(sim.dadu.state).toBe("wake");
    run(sim, 60 * TICKS);
    expect(sim.dadu.state).toBe("sleep");
    expect(sim.heat).toBeLessThan(HEAT.sleepBelow);
  });

  it("a patrolling dadu who sees you chases, catches, and takes the bundle; a bush hides you", () => {
    const sim = new Simulation(1);
    sim.heat = 2;
    run(sim, 60);
    const d = sim.dadu;
    put(sim, 0, d.x + Math.cos(d.dir) * 150, d.y + Math.sin(d.dir) * 150);
    sim.kids[0].carry = [1, 1, 1];
    let caught = false;
    for (let i = 0; i < 20 * TICKS && !caught; i++) {
      sim.step(idle);
      for (const e of sim.drainEvents()) if (e.k === "caught" && e.kid === 0) caught = true;
    }
    expect(caught).toBe(true);
    expect(sim.kids[0].carry.length).toBe(0);
    // hidden kids are not seen
    const s2 = new Simulation(1);
    const bush = s2.bushes[0];
    put(s2, 0, bush.x, bush.y);
    s2.step(idle);
    s2.dadu.x = bush.x - 150;
    s2.dadu.y = bush.y;
    s2.dadu.dir = 0;
    s2.dadu.state = "patrol";
    s2.heat = 2;
    expect(s2.daduSees(s2.kids[0])).toBe(false);
  });

  it("standing in a rival basket steals; a shove makes the thief drop it", () => {
    const sim = new Simulation(1);
    const rival = sim.kids[1];
    rival.stash[2] = 3;
    put(sim, 1, 1000, 1700);
    put(sim, 0, rival.home.x, rival.home.y + 60);
    run(sim, 2 * KID.stealTicks + 4);
    expect(sim.kids[0].carry).toEqual([2, 2]);
    expect(stashCount(rival)).toBe(1);
    put(sim, 1, sim.kids[0].x + 30, sim.kids[0].y);
    expect(sim.context(sim.kids[1])).toBe("push");
    sim.step([NO_INPUT, { ...NO_INPUT, tap: true }, NO_INPUT, NO_INPUT]);
    expect(sim.kids[0].stun).toBeGreaterThan(0);
    expect(sim.kids[0].carry.length).toBe(0);
    expect(sim.context(sim.kids[1])).toBe(""); // cooling down: cannot shove again at once
  });

  it("the guard pecks a thief and the loot goes back; each level leaves less time; the top level lets nothing go", () => {
    const raid = (guard: number, stay: number): { kept: number; pecks: number; warned: boolean; left: number } => {
      const s = new Simulation(1, undefined, { ...BASE_STATS, guard });
      s.kids[0].stash[3] = 9;
      put(s, 0, 1000, 1700);
      for (const id of [2, 3]) put(s, id, 300 + id * 40, 1900);
      put(s, 1, s.kids[0].home.x, s.kids[0].home.y + 60);
      let pecks = 0;
      let warned = false;
      for (let i = 0; i < stay; i++) {
        s.step(idle);
        for (const e of s.drainEvents()) {
          if (e.k === "goose") pecks++;
          if (e.k === "thief") warned = true;
        }
      }
      return { kept: s.kids[1].carry.length, pecks, warned, left: stashCount(s.kids[0]) };
    };
    // no guard: a thief standing there just keeps lifting
    expect(raid(0, 50)).toMatchObject({ kept: 3, pecks: 0, warned: false, left: 6 });
    for (const lv of [1, 2, 3, 4]) {
      // staying past the peck: stunned, and everything is back in the basket
      const stayed = raid(lv, GUARD.peckTicks[lv] + 2);
      expect(stayed).toMatchObject({ kept: 0, pecks: 1, warned: true, left: 9 });
      // leaving one tick before the peck is the most a thief can ever get: less as the level goes up, nothing at the top
      const most = raid(lv, GUARD.peckTicks[lv] - 1);
      expect(most.pecks).toBe(0);
      expect(most.kept).toBe([0, 3, 1, 1, 0][lv]);
    }
  });

  it("the gulti needs stones, knocks a mango down from far away, and makes a rival drop mangoes", () => {
    const none = new Simulation(1);
    put(none, 0, none.trees[0].x, none.trees[0].y + 300);
    none.step(only({ shot: { kind: "tree", id: 0 } }));
    run(none, 60);
    expect(none.trees[0].fruit).toBe(none.trees[0].max);

    const sim = withItems({ stones: 2 });
    const t = sim.trees[0];
    put(sim, 0, t.x, t.y + 300);
    sim.step(only({ shot: { kind: "tree", id: 0 } }));
    run(sim, 60);
    expect(t.fruit).toBe(t.max - 1);
    expect(sim.kids[0].items.stones).toBe(1);
    put(sim, 1, sim.kids[0].x + 200, sim.kids[0].y);
    sim.kids[1].carry = [1, 1, 1];
    sim.step(only({ shot: { kind: "kid", id: 1 } }));
    run(sim, 20);
    expect(sim.kids[1].carry.length).toBe(1);
    expect(sim.kids[0].items.stones).toBe(0);
  });

  it("coconut water makes you fast for a while", () => {
    const a = new Simulation(1);
    const b = withItems({ dab: 1 });
    put(a, 0, 300, 1300);
    put(b, 0, 300, 1300);
    b.step(only({ use: "dab" }));
    a.step(idle);
    for (let i = 0; i < 60; i++) (a.step(only({ mx: 1 })), b.step(only({ mx: 1 })));
    expect(b.kids[0].x - 300).toBeGreaterThan((a.kids[0].x - 300) * 1.3);
    expect(b.kids[0].items.dab).toBe(0);
  });

  it("a firecracker on the tin roof pulls dadu off a chase; a stone only fools him when he is not chasing", () => {
    const sim = withItems({ potka: 1, stones: 1 });
    sim.heat = 1.5;
    run(sim, 70);
    for (const k of sim.kids) put(sim, k.id, 100 + k.id * 40, 1900);
    put(sim, 0, LAYOUT.house.x + 150, LAYOUT.house.y + 400);
    sim.dadu.state = "chase";
    sim.dadu.target = 0;
    sim.kids[0].safe = 600; // keep the test about the roof, not about being caught
    // he cannot see a safe kid, so give him a far-off "last seen" spot to keep running to while the stone flies
    sim.dadu.seen = { x: sim.dadu.x + (sim.dadu.x > LAYOUT.w / 2 ? -800 : 800), y: sim.dadu.y };
    sim.step(only({ shot: { kind: "roof", id: 0 } }));
    let roof: boolean[] = [];
    for (let i = 0; i < 70; i++) {
      sim.step(idle);
      for (const e of sim.drainEvents()) if (e.k === "roof") roof.push(e.fooled);
    }
    expect(roof).toEqual([false]);
    sim.dadu.state = "chase";
    sim.dadu.target = 0;
    sim.step(only({ use: "potka" }));
    roof = [];
    for (let i = 0; i < 70 && roof.length === 0; i++) {
      sim.step(idle);
      for (const e of sim.drainEvents()) if (e.k === "roof") roof.push(e.fooled);
    }
    expect(roof).toEqual([true]);
    expect(sim.dadu.state).toBe("look");
  });

  it("dadu slips on a banana peel; the kid who dropped it does not", () => {
    const sim = withItems({ peel: 1 });
    put(sim, 0, 700, 1500);
    sim.step(only({ use: "peel" }));
    expect(sim.peels.length).toBe(1);
    run(sim, 30, only({ mx: 1 }));
    run(sim, 30, only({ mx: -1 })); // walk back over my own peel
    expect(sim.peels.length).toBe(1);
    sim.heat = 1.5;
    run(sim, 70);
    const d = sim.dadu;
    d.state = "patrol";
    d.x = sim.peels[0].x;
    d.y = sim.peels[0].y;
    sim.kids[0].safe = 600;
    sim.step(idle);
    expect(d.state).toBe("slip");
    expect(sim.peels.length).toBe(0);
    run(sim, 4 * TICKS);
    expect(d.state).not.toBe("slip");
  });

  it("paths go around the fence", () => {
    const p = findPath({ x: 500, y: 1100 }, { x: 700, y: 1100 });
    expect(p.length).toBeGreaterThan(2);
  });

  // ---- things that happen during a run
  /** Park all four kids far from everything (bottom left corner), so nothing else happens. */
  const quiet = (seed = 1): Simulation => {
    const sim = new Simulation(seed);
    for (const k of sim.kids) put(sim, k.id, 60 + k.id * 40, 1960);
    return sim;
  };
  const runFor = (sim: Simulation, ticks: number, inputs: Input[] = idle): Ev[] => {
    const all: Ev[] = [];
    for (let i = 0; i < ticks; i++) (sim.step(inputs), all.push(...sim.drainEvents()));
    return all;
  };

  it("the storm comes once a run, with a warning; every tree drops mangoes and dadu blames nobody", () => {
    const sim = quiet();
    const evs = runFor(sim, (EVENTS.stormTo + EVENTS.stormSeconds + 2) * TICKS);
    const kinds = evs.map((e) => e.k);
    expect(kinds.filter((k) => k === "stormWarn").length).toBe(1);
    const warn = kinds.indexOf("stormWarn");
    const on = evs.findIndex((e) => e.k === "storm" && e.on);
    const off = evs.findIndex((e) => e.k === "storm" && !e.on);
    expect(warn).toBeGreaterThanOrEqual(0);
    expect(on).toBeGreaterThan(warn);
    expect(off).toBeGreaterThan(on);
    const drops = evs.slice(on, off).filter((e) => e.k === "drop").length;
    expect(drops).toBeGreaterThan(sim.trees.length * 3); // it really rains mangoes
    expect(sim.heat).toBe(0); // nobody shook anything
    expect(sim.storm.left).toBe(0);
  });

  it("one orchard tree at a time is ripe; its mangoes pay double once they are home", () => {
    const sim = quiet();
    const evs = runFor(sim, EVENTS.ripeFirst * TICKS + 2);
    const ripe = evs.find((e) => e.k === "ripe");
    expect(ripe && ripe.k === "ripe" && ripe.tree).toBe(sim.ripe);
    const t = sim.trees[sim.ripe];
    expect(t.outside).toBe(false);
    put(sim, 0, t.x, t.y + 40);
    runFor(sim, Math.ceil(SHAKE.effort / SHAKE.hold) + 2, only({ action: true }));
    expect(sim.mangoes[0].ripe).toBe(true);
    put(sim, 0, sim.mangoes[0].x, sim.mangoes[0].y + 20);
    runFor(sim, KID.dropTicks + 3);
    const worth = MANGO_TYPES[t.type].value;
    expect(sim.kids[0].carry).toEqual([t.type]);
    expect(sim.kids[0].pending).toBe(worth);
    put(sim, 0, sim.kids[0].home.x, sim.kids[0].home.y + 60);
    const home = runFor(sim, 2).find((e) => e.k === "stash");
    expect(home).toMatchObject({ value: worth * 2, bonus: worth });
    expect(stashValue(sim.kids[0])).toBe(worth * 2);
    // and it does not stay ripe for ever
    runFor(sim, EVENTS.ripeSeconds * TICKS);
    expect(sim.ripe).not.toBe(sim.trees.indexOf(t));
  });

  it("full bundles brought home build a streak that pays more; getting caught resets it", () => {
    const sim = quiet();
    const me = sim.kids[0];
    const bring = (n: number): Ev => {
      put(sim, 0, 60, 1960);
      sim.step(idle);
      me.carry = new Array(n).fill(1);
      put(sim, 0, me.home.x, me.home.y + 60);
      return runFor(sim, 2).find((e) => e.k === "stash")!;
    };
    const v = MANGO_TYPES[1].value * me.stats.cap;
    expect(bring(me.stats.cap)).toMatchObject({ value: v, bonus: 0, streak: 1 });
    expect(bring(me.stats.cap)).toMatchObject({ value: v + Math.round(v * EVENTS.streakStep), streak: 2 });
    expect(bring(1)).toMatchObject({ streak: 2 }); // a small bundle keeps the streak but does not grow it
    for (let i = 0; i < 6; i++) bring(me.stats.cap);
    expect(me.streak).toBe(EVENTS.streakMax);
    // dadu catches him
    sim.heat = 1.5;
    runFor(sim, 70);
    me.carry = [1, 1];
    put(sim, 0, sim.dadu.x + 20, sim.dadu.y);
    sim.dadu.state = "chase";
    sim.dadu.target = 0;
    const got = runFor(sim, 20).some((e) => e.k === "caught");
    expect(got).toBe(true);
    expect(me.streak).toBe(0);
  });

  it("the hawker walks in twice, buys what you carry for more, and is close enough for half-price deals", () => {
    const sim = quiet();
    const evs = runFor(sim, EVENTS.hawkerAt[0] * TICKS + 60);
    expect(evs.some((e) => e.k === "hawker" && e.on)).toBe(true);
    expect(evs.some((e) => e.k === "bell")).toBe(true);
    const h = sim.hawker;
    expect(h.state).toBe("walk");
    const me = sim.kids[0];
    expect(sim.hawkerNear(me)).toBe(false);
    me.carry = [3, 3];
    put(sim, 0, h.x + 30, h.y + 30);
    const sold = runFor(sim, 2).find((e) => e.k === "sold");
    const pay = Math.round(MANGO_TYPES[3].value * 2 * EVENTS.hawkerSell);
    expect(sold).toMatchObject({ kid: 0, n: 2, value: pay });
    expect(me.carry.length).toBe(0);
    expect(stashValue(me)).toBe(pay);
    expect(sim.hawkerNear(me)).toBe(true);
    // he stands a while, walks off, and comes back later
    put(sim, 0, 60, 1960);
    const rest = runFor(sim, (EVENTS.hawkerAt[1] - EVENTS.hawkerAt[0]) * TICKS);
    expect(rest.filter((e) => e.k === "hawker").map((e) => e.k === "hawker" && e.on)).toEqual([false, true]);
  });

  it("dadi calls dadu in for lunch: he goes to the door, sees nobody for a while, then patrols again", () => {
    const sim = quiet();
    runFor(sim, EVENTS.dadiTo * TICKS); // the call time has passed while he slept
    sim.heat = 2.2;
    const evs = runFor(sim, 8 * TICKS);
    expect(evs.some((e) => e.k === "dadi" && e.on)).toBe(true);
    expect(sim.dadu.state).toBe("lunch");
    // a kid right under his nose is not seen
    put(sim, 0, sim.dadu.x + 40, sim.dadu.y + 40);
    const during = runFor(sim, 4 * TICKS);
    expect(during.some((e) => e.k === "spot")).toBe(false);
    put(sim, 0, 60, 1960);
    const after = runFor(sim, (EVENTS.dadiSeconds + 14) * TICKS);
    expect(after.some((e) => e.k === "dadi" && !e.on)).toBe(true);
    expect(sim.dadu.state).not.toBe("lunch");
    // only once a run
    expect(runFor(sim, 20 * TICKS).some((e) => e.k === "dadi" && e.on)).toBe(false);
  });

  it("bots play whole runs, score, and dadu spends time at every level", () => {
    const totals = [0, 0, 0];
    const levels = [0, 0, 0, 0];
    let caught = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const sim = new Simulation(seed);
      const bots = [1, 2, 3].map((id) => new RivalBot(id, seed * 40 + id, 0.5));
      while (!sim.over) {
        sim.step([NO_INPUT, ...bots.map((b) => b.input(sim))]);
        levels[sim.daduAwake ? Math.max(1, sim.level) : 0]++;
        for (const e of sim.drainEvents()) if (e.k === "caught") caught++;
      }
      sim.kids.slice(1).forEach((k, i) => (totals[i] += stashValue(k)));
      for (const k of sim.kids) {
        expect(k.x).toBeGreaterThan(0);
        expect(k.x).toBeLessThan(LAYOUT.w);
      }
    }
    const sum = levels.reduce((a, b) => a + b, 0);
    console.log("avg bot scores", totals.map((t) => Math.round(t / 4)), "caught", caught, "time at level 0..3 %", levels.map((l) => Math.round((l / sum) * 100)));
    expect(Math.max(...totals) / 4).toBeGreaterThan(10);
  });
});
