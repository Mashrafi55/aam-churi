# আম চুরি (Aam Churi)

A phone-first 3D browser game about a Bangladeshi childhood memory: shaking mangoes out of dadu's orchard
while he naps.

- You see the para from above at a slant (a raised view, not straight down). The camera never turns: up on the
  stick is up on the screen.
- Stand at a trunk and hold the big button to shake the tree; tapping it fast is quicker still. Mangoes that land
  near you slide over and hop into your bundle. Pushing the stick always lets go, so you can run.
- Carry them to your basket. Mangoes in the basket are your score **and** your money (টাকা), paid at once.
- Spend money while you play, without stopping the game:
  - Left side, upgrades (kept for ever): strong hands, bigger gamcha, fast legs, long breath, guard goose.
    A button turns yellow when you can pay for the next level; one tap buys it.
  - Right side, power-ups (used up): gulti (5 stones, aims itself), coconut water (10 s of speed), firecracker
    (dadu runs to his tin roof, even mid-chase), banana peel (dadu slips). With none left the button shows the
    price and a tap buys it.
  - The wallet button (or B) opens the full shop with descriptions; that one pauses the run.
- Orchard mangoes make dadu angrier. Level 1 he wakes and patrols (the fan on the ground shows where he looks),
  level 2 he is faster and the dog hunts, level 3 he throws his sandal. Leave him alone and he cools down and
  sleeps again. The two trees outside the fence are free.
- Hide in bushes. Near a rival who is carrying mangoes (or raiding your basket) the big button becomes a shove.
- A run is 3 minutes. First and second place get a small prize.
- Seven mango kinds, cheap to rare: Guti, Langra, Fazli, Himsagar, Amrapali, Haribhanga, and one golden mango per run.

## Run it

```
npm install
npm run dev        # http://localhost:5174  (also on your phone: http://<this computer's wifi address>:5174)
npm test           # rules of the game (Vitest)
npm run typecheck
npm run build      # production files in packages/client/dist
```

Touch: left thumb = joystick, big button = shake / shove, small button = run, square buttons on the right =
power-ups, square buttons on the left = upgrades.
Keyboard: WASD or arrows to move, Space to shake / shove, Shift to run, 1-4 for power-ups, 5-9 for upgrades,
B for the shop, Esc pauses.

`http://localhost:5174/viewer.html?pose=run` (also `idle`, `act`, `misc`, `sleep`, `slip`) shows the characters close up,
and `?pose=mango` shows the seven mangoes.

## Layout

| Folder | What it is |
| --- | --- |
| `packages/engine` | small shared engine: fixed-step loop, 2D maths, collisions (copied from the arena project) |
| `packages/game` | the rules, no drawing: `sim.ts` (kids, trees, shaking, power-ups, dadu, dog), `bots.ts` (rival kids), `nav.ts` (path-finding), `layout.json` (the map), **`tuning.ts` (every number worth tweaking)** |
| `packages/client` | what you see, drawn with three.js: `scene.ts` (camera, tree tops that fade when someone is behind them, effects), `world3d.ts` (ground, trees, house...), `models.ts` (characters and their poses), `mango.ts` (the seven mangoes, stalks, banana peel), `faces.ts` (drawn faces), `toon.ts` (cartoon shading + ink lines), `hud.ts`, `input.ts`, `save.ts` (money and shop), `sfx.ts`, `lines.bn.ts` (every Bangla line) |
| `art` | `make_layout.py` (the map), `make_music.py` (the two music loops). `art/old-2d` holds the Blender scripts of the first top-down version; the game no longer uses them |

The rules work in "game px"; the 3D world is `px × 0.016` metres (`S` in `view.ts`).

## Tuning

Change numbers in `packages/game/src/tuning.ts`: how fast everybody runs, how long it takes to shake a mango loose,
how far mangoes slide to you, how much each mango angers dadu, how fast he cools down, how far he sees at each
level, how long power-ups last. `npm test` prints how long dadu spends at each level and how a stand-in player
scores against the rival kids.

Prices, and what each upgrade does, are in `packages/client/src/save.ts`. Rival kids get a little sharper for
every upgrade you own (`newSim` in `main.ts`).

The camera is `VIEW` at the top of `packages/client/src/scene.ts`: `pitch` is how steeply it looks down
(0.92 is about 53 degrees; 1.57 would be straight down), `across` and `deep` are how many metres of ground fit
on the screen.

## Adding slang

All speech lives in `packages/client/src/lines.bn.ts`, grouped by event. Each group has a `spicy` list and
an optional `clean` list (used when the ঝাল switch is off). Add a string to a list and it shows up in game.

## Rebuilding the map and music

```
python3 art/make_layout.py                                           # the map -> packages/game/src/layout.json
/mnt/Work/Projects/video-tools/venv/bin/python art/make_music.py     # the two music loops
```

All 3D models are built in code when the page loads, so there is nothing to render.

## Not done yet

- More hooks: daily tasks, basket defences beyond the goose, unlockable kids, weekly leaderboard.
- Rival kids do not use power-ups.
- Real online players (the rules in `packages/game` are already separate from drawing, so they can run on a server).
- Recorded voice shouts.
- Not yet tried on a real phone. If one struggles, the game lowers its own resolution and then turns shadows off.
