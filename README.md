# আম চুরি (Aam Churi)

A phone-first 3D browser game about a Bangladeshi childhood memory: shaking mangoes out of dadu's orchard
while he naps.

- You see the para from above at a slant (a raised view, not straight down). The camera never turns: up on the
  stick is up on the screen.
- Stand at a trunk and hold the big button to shake the tree; tapping it fast is quicker still. Mangoes that land
  near you slide over and hop into your bundle. Pushing the stick always lets go, so you can run.
- Carry them to your basket. Mangoes in the basket are your score **and** your money (টাকা), paid at once.
- Spend money while you play, without stopping the game. The screen only shows what you can use:
  - Upgrades (kept for ever): strong hands, bigger gamcha, fast legs, long breath, basket guard. A yellow button
    pops up on the left only while you can pay for the next level; one tap buys it.
  - Power-ups (used up): gulti (5 stones, aims itself), coconut water (10 s of speed), firecracker (dadu runs
    to his tin roof, even mid-chase), banana peel (dadu slips). Only the ones in your pocket are on screen; the
    🎒 bag opens a small tray to buy more.
  - The wallet button (or B) opens the full shop (upgrades, power-ups, outfits); that one pauses the run.
- The basket guard has four levels: a goose that pecks thieves and brings back what they took, an angry goose
  that also throws them out, two geese (lifting takes longer), and a swan king nobody can steal from.
- Your basket is a wide tray: the pile grows with what you have, and a tag shows what each kid's basket is worth.
- Orchard mangoes make dadu angrier. Level 1 he wakes and patrols (the fan on the ground shows where he looks),
  level 2 he is faster and the dog hunts, level 3 he throws his sandal. Leave him alone and he cools down and
  sleeps again. The two trees outside the fence are free.
- Hide in bushes. Near a rival who is carrying mangoes (or raiding your basket) the big button becomes a shove.
- A run is 3 minutes. First and second place get a small prize.
- Things happen during a run:
  - **কালবৈশাখী (storm)**, once: a 3 s warning, then 8 s where every tree drops mangoes and dadu can hardly walk.
  - **পাকা গাছ (ripe tree)**: one orchard tree at a time glows for 20 s and its mangoes pay double.
  - **Streak**: each nearly full bundle brought home without being caught adds 10% to what bundles pay (up to 50%).
  - **ফেরিওয়ালা (hawker)**, twice: next to him power-ups are half price, and he buys the mangoes in your hands
    for 1.5 times their value.
  - **দাদির ডাক (dadi's call)**, once: dadi calls dadu in for lunch and he sees nothing for 10 s.
- Four kids (তুই, রনি, মুন্নি, বল্টু), each with their own look. Outfits (cap, lungi, sunglasses, Eid panjabi) are
  bought with mangoes and only change looks.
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
power-ups you own and the 🎒 bag, yellow buttons on the left = upgrades you can pay for.
Keyboard: WASD or arrows to move, Space to shake / shove, Shift to run, 1-4 for power-ups, 5-9 for upgrades,
B for the shop, Esc pauses.

`http://localhost:5174/viewer.html?pose=run` (also `idle`, `act`, `misc`, `sleep`, `slip`) shows the characters close up,
`?pose=visit` the hawker and dadi, `?looks=1` the outfits, and `?pose=mango` the seven mangoes.

## Layout

| Folder | What it is |
| --- | --- |
| `packages/engine` | small shared engine: fixed-step loop, 2D maths, collisions (copied from the arena project) |
| `packages/game` | the rules, no drawing: `sim.ts` (kids, trees, shaking, power-ups, dadu, dog, basket guard, storm, ripe tree, hawker), `bots.ts` (rival kids), `nav.ts` (path-finding), `layout.json` (the map), **`tuning.ts` (every number worth tweaking)** |
| `packages/client` | what you see, drawn with three.js: `scene.ts` (camera, tree tops that fade when someone is behind them, effects), `world3d.ts` (ground, trees, house...), `models.ts` (characters and their poses), `mango.ts` (the seven mangoes, stalks, banana peel), `faces.ts` (drawn faces), `toon.ts` (cartoon shading + ink lines), `hud.ts`, `input.ts`, `save.ts` (money and shop), `sfx.ts`, `voice.ts` (spoken lines), `record.ts` (the recording page), `lines.bn.ts` (every Bangla line) |
| `tools` | `lines.mjs` (lists the spoken lines), `voicepack.mjs` (turns exported recordings into game files) |
| `art` | `make_layout.py` (the map), `make_music.py` (the two music loops), `make_voices.py` (computer-voice clips). `art/old-2d` holds the Blender scripts of the first top-down version; the game no longer uses them |

The rules work in "game px"; the 3D world is `px × 0.016` metres (`S` in `view.ts`).

## Tuning

Change numbers in `packages/game/src/tuning.ts`: how fast everybody runs, how long it takes to shake a mango loose,
how far mangoes slide to you, how much each mango angers dadu, how fast he cools down, how far he sees at each
level, how long power-ups last, the guard levels (`GUARD`), and when and how long each event runs (`EVENTS`). `npm test` prints how long dadu spends at each level and how a stand-in player
scores against the rival kids.

Prices, and what each upgrade does, are in `packages/client/src/save.ts`. Rival kids get a little sharper for
every upgrade you own (`newSim` in `main.ts`).

The camera is `VIEW` at the top of `packages/client/src/scene.ts`: `pitch` is how steeply it looks down
(0.92 is about 53 degrees; 1.57 would be straight down), `across` and `deep` are how many metres of ground fit
on the screen.

## Adding slang

All speech lives in `packages/client/src/lines.bn.ts`, grouped by event. Each group has a `spicy` list and
an optional `clean` list (used when the ঝাল switch is off). Add a string to a list and it shows up in game.

## Voices

A line is said out loud when there is a sound for it. The game looks for, in this order:

1. a recording made on this device (kept in the browser),
2. a recording shipped with the game (`packages/client/public/voice`, marked `"by": "me"` in `voice.json`),
3. a computer-made clip (`"by": "pc"`). These are a stand-in: flat, and short shouts are hard to make out.
   They can be switched off on the recording page.

**Recording page:** `http://localhost:5174/record.html` (the 🎙️ button on the menu). It lists every spoken line.
● records up to 5 seconds, 📁 takes a sound file, ▶ plays, ✕ deletes. You can add your own lines to any group.
A browser only allows the microphone on `localhost` or `https`, so on a phone that opened the game by wifi
address use 📁, or record on the computer.

**Ship your recordings to everyone:** press Export on the recording page, then

```
node tools/voicepack.mjs ~/Downloads/aam-voice-pack.json     # needs ffmpeg
```

That writes one small mp3 per line into `packages/client/public/voice` and adds your own lines to the game.

**Only your own sound.** Record yourself or friends, or use sound you have the right to use. Do not cut audio
out of films, TV or other people's videos: it belongs to them.

**Making the computer clips again** (after adding lines):

```
node tools/lines.mjs > art/out/spoken.json
HF_HOME=<model cache folder> <python with torch and transformers> art/make_voices.py
```

It never overwrites a recording made by a person.

## Rebuilding the map and music

```
python3 art/make_layout.py                                           # the map -> packages/game/src/layout.json
/mnt/Work/Projects/video-tools/venv/bin/python art/make_music.py     # the two music loops
```

All 3D models are built in code when the page loads, so there is nothing to render.

## Credits and licences

- Font: Hind Siliguri by Indian Type Foundry, SIL Open Font License 1.1.
- Computer voice: Meta's MMS text-to-speech model for Bangla (`facebook/mms-tts-ben`), licence CC-BY-NC 4.0.
  That means **no commercial use**: before the game earns money (ads, sales), replace or delete the `"pc"` clips.
- Everything else (models, map, music, sounds) is made by the code in this repository.

## Not done yet

- More hooks: daily tasks, a rank ladder, your own tree that earns while you are away, weekly leaderboard.
- Rival kids do not use power-ups or buy from the hawker (he does buy their mangoes).
- Real online players (the rules in `packages/game` are already separate from drawing, so they can run on a server).
- Voices recorded by people: the recording page is ready, the recordings are not made yet.
- Putting it online. The pages load the font from the site root (`/fonts`), so hosting it in a sub-folder needs
  that path changed.
- Not yet tried on a real phone. If one struggles, the game lowers its own resolution and then turns shadows off.
