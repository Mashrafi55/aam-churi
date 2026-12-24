import { expect, it } from "vitest";
import { RivalBot, Simulation, type Input } from "../src";

/**
 * Dadu used to "run on the spot": after losing sight of a kid he stepped over the last place he saw them and
 * back again every tick, or stood pushing against a spot he could not reach. This plays whole games with four
 * bot kids and checks he never does that again.
 */
const WALKING = new Set(["patrol", "chase", "search", "return"]);

export function daduReport(games: number): { walking: number; stuck: number; flips: number; shouts: number; caught: number } {
  const r = { walking: 0, stuck: 0, flips: 0, shouts: 0, caught: 0 };
  for (let seed = 1; seed <= games; seed++) {
    const sim = new Simulation(seed * 13);
    const bots = [0, 1, 2, 3].map((id) => new RivalBot(id, seed * 31 + id, 0.3 + id * 0.15));
    const trail: number[] = []; // how far he moved in each of the last 40 ticks
    let since = 0; // ticks in a row in a walking state
    let lastMove: number | null = null;
    while (!sim.over) {
      const inputs: Input[] = bots.map((b) => b.input(sim));
      sim.step(inputs);
      for (const e of sim.drainEvents()) {
        if (e.k === "edge") r.shouts++;
        if (e.k === "caught") r.caught++;
      }
      const d = sim.dadu;
      if (!WALKING.has(d.state)) {
        since = 0;
        trail.length = 0;
        lastMove = null;
        continue;
      }
      r.walking++;
      since++;
      const mx = d.x - d.px;
      const my = d.y - d.py;
      trail.push(Math.hypot(mx, my));
      if (trail.length > 40) trail.shift();
      // stuck = supposed to be walking for 40 ticks and his feet covered less than 12 px in all that time
      if (since >= 40 && trail.reduce((a, b) => a + b, 0) < 12) r.stuck++;
      if (Math.hypot(mx, my) > 0.5) {
        const a = Math.atan2(my, mx);
        if (lastMove !== null) {
          let turn = Math.abs(a - lastMove) % (Math.PI * 2);
          if (turn > Math.PI) turn = Math.PI * 2 - turn;
          if (turn > 2.4) r.flips++; // more than about 137 degrees from one tick to the next
        }
        lastMove = a;
      } else lastMove = null;
    }
  }
  return r;
}

it("dadu never runs on the spot", () => {
  const r = daduReport(Number(process.env.DADU_GAMES ?? 12));
  console.log(`dadu report: ${r.walking} walking ticks, ${r.stuck} stuck, ${r.flips} about-turns, ${r.shouts} shouts at the edge, ${r.caught} kids caught`);
  expect(r.walking).toBeGreaterThan(5000); // he did get up and walk
  expect(r.stuck).toBe(0);
  expect(r.flips).toBeLessThan(r.walking * 0.002);
  expect(r.caught).toBeGreaterThan(0); // and he can still catch somebody
});
