import { expect, it } from "vitest";
import { RivalBot, Simulation, stashValue, type Input } from "../src";

// A stand-in for a human: a 4th bot playing kid 0 (full anger share), at three skill levels.
it("player-like runs", () => {
  for (const skill of [0.3, 0.6, 0.95]) {
    const levels = [0, 0, 0, 0];
    let score = 0, caught = 0, sandal = 0, n = 0, rivals = 0, wins = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const sim = new Simulation(seed * 7);
      const bots = [0, 1, 2, 3].map((id) => new RivalBot(id, seed * 40 + id, id === 0 ? skill : 0.25 + id * 0.13));
      while (!sim.over) {
        const inputs: Input[] = bots.map((b) => b.input(sim));
        sim.step(inputs);
        levels[sim.daduAwake ? Math.max(1, sim.level) : 0]++;
        for (const e of sim.drainEvents()) { if (e.k === "caught" && e.kid === 0) caught++; if (e.k === "sandalHit") sandal++; }
        n++;
      }
      score += stashValue(sim.kids[0]);
      rivals += Math.max(...sim.kids.slice(1).map(stashValue));
      if (sim.ranking()[0].id === 0) wins++;
    }
    console.log(`skill ${skill}: avg score ${Math.round(score / 5)} (best rival ${Math.round(rivals / 5)}, first in ${wins}/5), caught ${caught / 5}/run, sandal hits ${sandal / 5}/run, level time % ${levels.map((l) => Math.round((l / n) * 100))}`);
  }
  expect(true).toBe(true);
});
