import { FixedLoop } from "@aam/engine";
import { BASE_STATS, DT, GOLDEN, LAYOUT, MANGO_TYPES, NO_ITEMS, RivalBot, Simulation, stashValue, type Ev, type Input, type ItemKey, type Shot } from "@aam/game";
import { $, Hud, mangoUrl } from "./hud";
import { Controls } from "./input";
import { lang, num, pick, rankTitle, spice, t, type LineKey, type TKey } from "./lines.bn";
import type { Outfit } from "./models";
import { OUTFITS, POWERUPS, UPGRADES, itemCost, loadSave, price, statsFor, storeSave, type UpKey } from "./save";
import { Scene, type Target, type Who } from "./scene";
import { Sfx, type SfxName } from "./sfx";
import { Voice } from "./voice";
import "./style.css";
import { S } from "./view";

type Mode = "menu" | "play" | "paused" | "end";
type ShopFrom = "menu" | "end" | "play";
const RIVALS = ["রনি", "মুন্নি", "বল্টু"];
const sfx = new Sfx();
const voice = new Voice(sfx);
const save = loadSave();
const hud = new Hud(
  (key) => useItem(key),
  (key) => upgradeNow(key),
  (key) => buyNow(key),
  () => mode === "play" && sfx.play("offer"),
);
let scene: Scene;
let controls: Controls;
let sim: Simulation;
let bots: RivalBot[] = [];
let mode: Mode = "menu";
let shopFrom: ShopFrom | null = null;
let warned30 = false;
let lastTickSec = 99;
let daduTalk = 0;
let runEarned = 0; // taka made this run
let myStreak = 0; // full bundles in a row, to notice when it grows
// power-ups waiting to go to the game on its next tick
let target: Target | null = null; // what the gulti would hit
let pendingShot: Shot | null = null;
let pendingUse: Input["use"] = null;
const quiet = new Map<string, number>(); // "don't repeat this for a while" timers, in seconds
const mangoImgs = MANGO_TYPES.map((_, i) => Object.assign(new Image(), { src: mangoUrl(i) }));
const names = (): { dog: string; dadu: string; roof: string } => ({ dog: t("dog"), dadu: t("dadu"), roof: t("roof") });

/** True at most once every `secs` for a given key. */
function once(key: string, secs: number): boolean {
  const now = performance.now() / 1000;
  if ((quiet.get(key) ?? 0) > now) return false;
  quiet.set(key, now + secs);
  return true;
}

function newSim(play: boolean): void {
  sim = new Simulation(Date.now() & 0xffff, [t("you"), ...RIVALS], play ? statsFor(save) : BASE_STATS, play ? save.items : NO_ITEMS);
  const seed = Date.now() & 0xfff;
  // the rival kids get a little sharper every time you buy an upgrade, so the race stays close
  const sharper = play ? Math.min(0.3, 0.03 * Object.values(save.up).reduce((a, b) => a + b, 0)) : 0.2;
  bots = (play ? [1, 2, 3] : [0, 1, 2, 3]).map((id) => new RivalBot(id, seed + id * 31, 0.25 + id * 0.13 + sharper));
  warned30 = false;
  lastTickSec = 99;
  runEarned = 0;
  myStreak = 0;
  target = null;
  pendingShot = null;
  pendingUse = null;
  scene.reset(sim);
  hud.setCap(sim.kids[0].stats.cap);
}

function refreshMenu(): void {
  hud.applyText();
  $("optSpicy").textContent = `${t("spicy")} ${spice.on ? "🌶️" : "–"}`;
  $("optSpicy").classList.toggle("on", spice.on);
  $("optSound").textContent = `${t("sound")} ${sfx.on ? "🔊" : "🔇"}`;
  $("optSound").classList.toggle("on", sfx.on);
  $("optLang").textContent = t("lang");
  hud.mangoRow("book", save.book);
  hud.coins(save.coins);
  $("best").textContent = save.best ? `${t("best")}: ${num(save.best)}` : "";
}

function setMode(m: Mode): void {
  mode = m;
  shopFrom = null;
  $("menu").classList.toggle("hidden", m !== "menu");
  $("pauseScreen").classList.toggle("hidden", m !== "paused");
  $("info").classList.add("hidden");
  if (m === "paused") hud.endBoard(sim, sim.kids[0], "pauseBoard");
  $("end").classList.toggle("hidden", m !== "end");
  $("shop").classList.add("hidden");
  hud.show(m === "play" || m === "paused");
  controls.reset();
  if (m !== "play") voice.hush();
}

function startRun(): void {
  sfx.unlock();
  sfx.play("click");
  newSim(true);
  setMode("play");
  hud.coins(save.coins);
  sfx.music("calm");
  hud.popup(pick("pStart"), "good");
}

function toMenu(): void {
  sfx.music(null);
  newSim(false);
  refreshMenu();
  setMode("menu");
}

// ---------------------------------------------------------------- money, shop, power-ups
/** Opening the shop in the middle of a run freezes the run until you close it. */
function openShop(from: ShopFrom): void {
  sfx.unlock();
  sfx.play("click");
  if (from === "play") {
    mode = "paused";
    controls.reset();
  } else $(from).classList.add("hidden");
  shopFrom = from;
  $("shop").classList.remove("hidden");
  showShop();
}
function closeShop(): void {
  if (!shopFrom) return;
  const from = shopFrom;
  shopFrom = null;
  $("shop").classList.add("hidden");
  if (from === "play") setMode("play");
  else {
    $(from).classList.remove("hidden");
    refreshMenu();
  }
}
const inRun = (): boolean => mode === "play" || shopFrom === "play";
function afterBuy(): void {
  save.bought++;
  storeSave(save);
  sfx.play("buy");
  hud.coins(save.coins);
  if (shopFrom) showShop();
}
const showShop = (): void => hud.shop(save, buyUpgrade, (key) => void buyItem(key), wearLook);
/** Outfits: the first tap buys and puts it on; after that a tap puts it on or takes it off. */
function wearLook(key: Outfit): void {
  if (!save.looks.includes(key)) {
    const o = OUTFITS.find((x) => x.key === key)!;
    if (save.coins < o.cost) return;
    save.coins -= o.cost;
    save.looks.push(key);
    save.look = key;
    save.bought++;
    sfx.play("buy");
  } else {
    save.look = save.look === key ? "" : key;
    sfx.play("click");
  }
  storeSave(save);
  scene.setLook(save.look);
  hud.coins(save.coins);
  showShop();
}
/** Upgrades stay for ever, and work at once even in the middle of a run. */
function buyUpgrade(key: UpKey): boolean {
  const u = UPGRADES.find((x) => x.key === key)!;
  const cost = price(u, save.up[key]);
  if (save.up[key] >= u.max || save.coins < cost) return false;
  save.coins -= cost;
  save.up[key]++;
  if (inRun()) {
    sim.kids[0].stats = statsFor(save);
    hud.setCap(sim.kids[0].stats.cap);
  }
  afterBuy();
  return true;
}
/** An upgrade button on the play screen (or key 5-9): buy the next level on the spot, without stopping the game. */
function upgradeNow(key: UpKey): void {
  if (mode !== "play") return;
  const u = UPGRADES.find((x) => x.key === key)!;
  if (save.up[key] >= u.max) return;
  if (buyUpgrade(key)) {
    hud.bumpUp(key);
    hud.popup(`${u.icon} ${t(`up${key[0].toUpperCase()}${key.slice(1)}` as TKey)} ⬆`, "good");
    const me = sim.kids[0];
    scene.puff(me.x * S, 0.9, me.y * S, 16, "#ffe14d", { speed: 2, up: 3, size: 0.07, life: 0.7, grav: 2 });
  } else {
    sfx.play("nope");
    if (once("poor", 2)) hud.popup(pick("pPoor"), "bad");
  }
}
/** Power-ups go in the pocket; what is left at the end of a run is still there next time. */
function buyItem(key: ItemKey): boolean {
  const p = POWERUPS.find((x) => x.key === key)!;
  const cost = itemCost(p, mode === "play" && sim.hawkerNear(sim.kids[0])); // half price next to the hawker
  if (save.coins < cost) return false;
  save.coins -= cost;
  save.items[key] += p.pack;
  if (inRun()) sim.kids[0].items[key] += p.pack;
  afterBuy();
  return true;
}
/** A power-up button (or key 1-4): use it, or buy it if the pocket is empty. */
function useItem(key: ItemKey): void {
  if (mode !== "play") return;
  const me = sim.kids[0];
  if (me.items[key] <= 0) {
    if (buyItem(key)) {
      hud.bumpItem(key);
      if (once("bought", 2)) hud.popup(pick("pBuy"), "good");
    } else {
      sfx.play("nope");
      if (once("poor", 2)) hud.popup(pick("pPoor"), "bad");
    }
    return;
  }
  if (me.caught > 0 || me.stun > 0) return;
  if (key === "stones") {
    if (!target) {
      sfx.play("nope");
      if (once("noaim", 2)) hud.popup(pick("pNoAim"));
    } else if (me.shootCd === 0) pendingShot = { kind: target.kind, id: target.id };
  } else if (!(key === "dab" && me.boostT > 0)) pendingUse = key;
}
/** A button in the bag tray: buy one more, whatever is already in the pocket. The game keeps running. */
function buyNow(key: ItemKey): void {
  if (mode !== "play") return;
  if (buyItem(key)) {
    hud.bumpItem(key);
    if (once("bought", 2)) hud.popup(pick("pBuy"), "good");
  } else {
    sfx.play("nope");
    if (once("poor", 2)) hud.popup(pick("pPoor"), "bad");
  }
}
/** The pocket in the save follows the pocket in the game. */
function syncPocket(): void {
  save.items = { ...sim.kids[0].items };
  storeSave(save);
}

const DOOR = { x: LAYOUT.house.x + LAYOUT.house.w / 2, y: LAYOUT.house.y + LAYOUT.house.h };
/** Money that comes in during a run (a bundle brought home, a sale to the hawker) is in the pocket at once. */
function earn(value: number): void {
  save.coins += value;
  runEarned += value;
  storeSave(save);
  hud.coins(save.coins);
  hud.bump($("wallet"));
}
function say(who: Who, key: LineKey, shout = false): void {
  const line = pick(key);
  scene.say(who, line, shout);
  // out loud too, if there is a voice for this line (the menu's background game stays silent)
  if (mode !== "play") return;
  const p = who === "dadu" ? sim.dadu : who === "dog" ? sim.dog : who === "hawker" ? sim.hawker : who === "dadi" ? DOOR : sim.kids[who];
  voice.say(who, line, who === 0 ? 1 : Math.max(who === "dadu" || who === "dadi" ? 0.35 : 0, scene.near(sim, p.x, p.y)));
}

function onEvent(ev: Ev): void {
  scene.event(ev, sim);
  const playing = mode === "play";
  const mine = (id: number | string): boolean => playing && id === 0;
  const snd = (name: SfxName, vol = 1): void => void (playing && sfx.play(name, vol)); // the menu's background game stays silent
  const at = (id: number): number => (id === 0 ? 1 : scene.near(sim, sim.kids[id].x, sim.kids[id].y));
  switch (ev.k) {
    case "shake":
      snd("shake", mine(ev.kid) ? 0.9 : at(ev.kid) * 0.45);
      break;
    case "shoot":
      snd("twang", mine(ev.kid) ? 1 : at(ev.kid) * 0.5);
      if (mine(ev.kid)) syncPocket();
      break;
    case "hit": {
      const tr = sim.trees[ev.tree];
      snd("leaves", Math.max(mine(ev.kid) ? 0.7 : 0, scene.near(sim, tr.x, tr.y)));
      if (mine(ev.kid) && once("hit", 5)) hud.popup(pick("pHit"), "good");
      break;
    }
    case "miss":
      snd("whiff", Math.max(mine(ev.kid) ? 0.6 : 0, scene.near(sim, ev.x, ev.y) * 0.6));
      if (mine(ev.kid) && once("miss", 1.5)) hud.popup(pick("pMiss"), "bad");
      break;
    case "drop":
      snd("drop", scene.near(sim, ev.x, ev.y) * 0.7);
      break;
    case "pick":
      if (mine(ev.kid)) {
        snd("pick");
        if (ev.type === GOLDEN) (hud.popup(pick("pGoldenMine"), "good"), snd("golden"));
      }
      break;
    case "full":
      if (mine(ev.kid) && once("full", 5)) hud.popup(pick("pFull"));
      break;
    case "stash":
      if (mine(ev.kid)) {
        // mangoes in the basket are money, right away
        earn(ev.value);
        snd("stash");
        if (ev.streak > myStreak && ev.streak >= 2) (snd("streak"), hud.popup(pick("pStreak"), "good"));
        else if (ev.value >= 8) hud.popup(pick("pStash"), "good");
        myStreak = ev.streak;
      } else if (Math.random() < 0.4) say(ev.kid, "brag");
      break;
    case "steal":
      if (mine(ev.kid)) {
        snd("steal");
        if (once("isteal", 6)) hud.popup(pick("pSteal"), "good");
      } else {
        if (once(`thief${ev.kid}`, 4)) say(ev.kid, "thief");
        if (mine(ev.from) && once("robbed", 6)) (hud.popup(pick("pRobbed"), "bad"), snd("robbed"));
      }
      break;
    case "zap": {
      const push = ev.how === "push";
      snd("bonk", Math.max(mine(ev.by) ? 0.8 : 0, at(ev.kid)));
      say(ev.by, push ? "push" : "zap");
      setTimeout(() => say(ev.kid, "zapped"), 350);
      if (mine(ev.kid)) hud.popup(pick(push ? "pPushMe" : "pZapMe"), "bad");
      else if (mine(ev.by)) hud.popup(pick(push ? "pPush" : "pZap"), "good");
      break;
    }
    case "thief":
      if (mine(ev.owner)) {
        snd("honk", 0.6);
        if (once("thiefAlarm", 4)) hud.popup(pick("pThief"), "bad");
      }
      break;
    case "goose":
      snd("honk", Math.max(mine(ev.owner) ? 0.7 : 0, at(ev.kid)));
      say(ev.kid, "pecked");
      if (mine(ev.owner)) hud.popup(ev.back > 0 ? `${pick("pGooseBack")} +${num(ev.back)}` : pick("pGoose"), "good");
      else if (mine(ev.kid)) hud.popup(pick("pGooseMe"), "bad");
      break;
    case "roof": {
      const near = Math.max(0.35, scene.near(sim, sim.dadu.x, sim.dadu.y));
      snd(ev.potka ? "bang" : "clang", ev.potka ? Math.max(0.6, near) : near);
      if (sim.daduAwake) say("dadu", ev.potka ? "daduPotka" : "daduRoof", true);
      if (mine(ev.kid)) {
        if (ev.potka) hud.popup(pick(ev.fooled ? "pPotka" : sim.daduAwake ? "pPotkaMeh" : "pPotkaBad"), ev.fooled ? "good" : "bad");
        else hud.popup(pick(ev.fooled ? "pRoof" : "pRoofBad"), ev.fooled ? "good" : "bad");
      }
      break;
    }
    case "dogHit":
      snd("yelp", Math.max(0.3, scene.near(sim, sim.dog.x, sim.dog.y)));
      if (mine(ev.kid)) hud.popup(pick("pDogHit"), "good");
      break;
    case "daduHit":
      snd("bonk", 0.8);
      setTimeout(() => say("dadu", "daduOuch", true), 150);
      if (mine(ev.kid)) hud.popup(pick("pDaduHit"), "bad");
      break;
    case "dab":
      if (mine(ev.kid)) (snd("gulp"), hud.popup(pick("pDab"), "good"), syncPocket());
      break;
    case "potka":
      if (mine(ev.kid)) (snd("fuse"), syncPocket());
      break;
    case "peel":
      if (mine(ev.kid)) (snd("drop", 0.6), syncPocket());
      break;
    case "slip":
      if (ev.who === "dadu") {
        snd("slip", Math.max(0.5, scene.near(sim, sim.dadu.x, sim.dadu.y)));
        setTimeout(() => say("dadu", "daduSlip", true), 300);
        if (playing) hud.popup(pick("pSlipDadu"), "good");
      } else if (ev.who === "dog") {
        snd("yelp", Math.max(0.3, scene.near(sim, sim.dog.x, sim.dog.y)));
      } else {
        snd("slip", at(ev.who));
        say(ev.who, "slipped");
        if (mine(ev.who)) hud.popup(pick("pSlipMe"), "bad");
        else if (playing) hud.popup(pick("pSlip"), "good");
      }
      break;
    case "wake": {
      say("dadu", "daduWake", true);
      snd("wake");
      if (playing) (hud.popup(pick("pWake"), "bad"), sfx.music("chase"));
      const r = 1 + Math.floor(Math.random() * 3);
      setTimeout(() => say(r, "run"), 500);
      break;
    }
    case "level":
      if (ev.up) {
        say("dadu", ev.level >= 3 ? "daduLevel3" : "daduLevel2", true);
        snd("angrier");
        if (playing) hud.popup(pick(ev.level >= 3 ? "pLevel3" : "pLevel2"), "bad");
      } else {
        snd("calmer");
        if (playing) hud.popup(pick("pCool"), "good");
      }
      break;
    case "spot":
      say("dadu", "daduSpot", true);
      daduTalk = 0;
      if (mine(ev.kid)) (hud.popup(pick("pSpotted"), "bad"), snd("spot"));
      break;
    case "stormWarn":
      snd("thunder", 0.7);
      if (playing) hud.popup(pick("pStormWarn"), "bad");
      break;
    case "storm":
      if (ev.on) {
        snd("thunder");
        snd("wind");
        if (playing) hud.popup(pick("pStorm"), "good");
        if (sim.daduAwake) say("dadu", "daduStorm", true);
        const r = 1 + Math.floor(Math.random() * 3);
        setTimeout(() => say(r, "kidStorm"), 700);
      } else if (playing) hud.popup(pick("pStormEnd"));
      break;
    case "ripe":
      if (ev.tree >= 0 && playing) (hud.popup(pick("pRipe"), "good"), snd("ripe"));
      break;
    case "hawker":
      if (ev.on) {
        say("hawker", "hawkerCall", true);
        if (playing) hud.popup(pick("pHawker"), "good");
      }
      break;
    case "bell":
      snd("bell", Math.max(0.2, scene.near(sim, sim.hawker.x, sim.hawker.y)));
      if (Math.random() < 0.5) say("hawker", "hawkerCall");
      break;
    case "sold":
      say("hawker", "hawkerDeal");
      if (mine(ev.kid)) {
        earn(ev.value);
        snd("sold");
        hud.popup(pick("pSold"), "good");
      } else snd("sold", at(ev.kid) * 0.5);
      break;
    case "dadi":
      if (ev.on) {
        say("dadi", "dadiCall", true);
        snd("dadi", Math.max(0.3, scene.near(sim, DOOR.x, DOOR.y)));
        setTimeout(() => say("dadu", "daduLunch"), 1500);
        if (playing) hud.popup(pick("pDadi"), "good");
      } else {
        say("dadu", "daduBack", true);
        if (playing) hud.popup(pick("pDadiEnd"), "bad");
      }
      break;
    case "caught":
      if (ev.kid === 0) myStreak = 0;
      say("dadu", "daduCaught", true);
      setTimeout(() => say(ev.kid, "kidCaught"), 900);
      snd("caught", mine(ev.kid) ? 1 : at(ev.kid) * 0.6);
      if (mine(ev.kid)) hud.popup(pick("pCaught"), "bad");
      break;
    case "tired":
      say("dadu", "daduTired");
      if (playing && sim.dadu.target === 0) (hud.popup(pick("pSafe"), "good"), snd("safe"));
      break;
    case "edge":
      say("dadu", "daduEdge");
      if (mine(ev.kid)) (hud.popup(pick("pLost"), "good"), snd("safe"));
      break;
    case "lostHim":
      say("dadu", "daduLost");
      if (mine(ev.kid)) (hud.popup(pick("pLost"), "good"), snd("safe"));
      break;
    case "sleep":
      if (playing) (sfx.music("calm"), hud.popup(pick("pSleep"), "good"), snd("calmer"));
      break;
    case "sandal":
      snd("whiff", Math.max(0.3, scene.near(sim, sim.dadu.x, sim.dadu.y)));
      break;
    case "sandalHit":
      snd("bonk", at(ev.kid));
      say(ev.kid, "zapped");
      if (mine(ev.kid)) hud.popup(pick("pSandal"), "bad");
      break;
    case "bark":
      say("dog", "bark", true);
      snd("bark", Math.max(0.25, scene.near(sim, sim.dog.x, sim.dog.y)));
      break;
    case "bite":
      say(ev.kid, "bitten");
      snd("bonk", at(ev.kid));
      if (mine(ev.kid)) hud.popup(pick("pBite"), "bad");
      break;
    case "golden":
      if (playing) (hud.popup(pick("pGolden"), "good"), snd("golden"));
      break;
    case "hide":
      if (mine(ev.kid) && sim.daduAwake && once("hide", 8)) hud.popup(pick("pHide"));
      break;
    case "over":
      if (playing) finish();
      else newSim(false);
      break;
  }
}

function finish(): void {
  const me = sim.kids[0];
  const score = stashValue(me);
  const place = sim.ranking().indexOf(me);
  const bonus = score > 0 ? [15, 5, 0, 0][place] : 0; // a prize for coming first or second
  me.stash.forEach((n, i) => (save.book[i] += n));
  const record = score > save.best;
  if (record) save.best = score;
  save.coins += bonus;
  save.items = { ...me.items };
  save.runs++;
  storeSave(save);
  hud.popup(pick("pOver"));
  sfx.play("over");
  sfx.music(null);
  hud.show(false);
  mode = "end";
  shopFrom = null;
  $("shop").classList.add("hidden");
  controls.reset();
  setTimeout(() => {
    if (mode !== "end") return;
    $("rankTitle").textContent = rankTitle(place, score);
    hud.endBoard(sim, me);
    hud.mangoRow("haul", me.stash, false);
    $("earned").textContent = `${t("earned")}: +${num(runEarned + bonus)} ৳`;
    $("endStats").textContent = `${record ? t("newBest") + " · " : ""}${t("best")}: ${num(save.best)} · ${t("shaken")}: ${num(me.shaken)} · ${t("lost")}: ${num(me.lost)} · ${t("stolen")}: ${num(me.stolen)}`;
    hud.coins(save.coins);
    $("end").classList.remove("hidden");
  }, 1400);
}

/** A picture of your result to post or send to friends. */
async function share(): Promise<void> {
  const me = sim.kids[0];
  const score = stashValue(me);
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1080;
  const x = c.getContext("2d")!;
  const font = (px: number): string => `700 ${px}px "Hind Siliguri", sans-serif`;
  x.fillStyle = "#ffd53d";
  x.fillRect(0, 0, 1080, 1080);
  x.fillStyle = "#fff8e6";
  x.strokeStyle = "#2b1a0c";
  x.lineWidth = 12;
  x.beginPath();
  x.roundRect(60, 60, 960, 960, 60);
  x.fill();
  x.stroke();
  x.textAlign = "center";
  x.fillStyle = "#e2452c";
  x.font = font(150);
  x.fillText("আম চুরি", 540, 260);
  x.fillStyle = "#2b1a0c";
  x.font = font(84);
  x.fillText(rankTitle(sim.ranking().indexOf(me), score), 540, 420);
  x.font = font(210);
  x.fillStyle = "#e2452c";
  x.fillText(num(score), 540, 650);
  const kinds = me.stash.map((n, i) => [i, n]).filter(([, n]) => n > 0);
  const step = Math.min(130, 860 / Math.max(1, kinds.length));
  kinds.forEach(([i, n], j) => {
    const im = mangoImgs[i];
    const cx = 540 + (j - (kinds.length - 1) / 2) * step;
    if (im.complete && im.naturalWidth) x.drawImage(im, cx - 50, 720, 100, 100 * (im.naturalHeight / im.naturalWidth));
    x.fillStyle = "#2b1a0c";
    x.font = font(44);
    x.fillText(num(n), cx, 870);
  });
  x.font = font(46);
  x.fillStyle = "#2b1a0c";
  x.fillText(lang.en ? "Can you steal more?" : "তুই এর চেয়ে বেশি পারবি?", 540, 965);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  if (!blob) return;
  const file = new File([blob], "aam-churi.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: "আম চুরি" }).catch(() => undefined);
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "aam-churi.png";
    a.click();
  }
}

async function boot(): Promise<void> {
  await Promise.all([document.fonts.load('700 20px "Hind Siliguri"'), document.fonts.load('600 20px "Hind Siliguri"')]).catch(() => undefined);
  scene = new Scene($<HTMLCanvasElement>("game"), $("labels"));
  scene.setLook(save.look);
  controls = new Controls($("stick"), $("btnAct"), $("btnSprint"));
  newSim(false);
  refreshMenu();
  $("loading").classList.add("hidden");
  setMode("menu");

  $("play").onclick = startRun;
  $("again").onclick = startRun;
  $("share").onclick = () => void share();
  $("toMenu").onclick = toMenu;
  $("openShop").onclick = () => openShop("menu");
  $("endShop").onclick = () => openShop("end");
  $("wallet").onclick = () => mode === "play" && openShop("play");
  $("closeShop").onclick = closeShop;
  const info = (what: "how" | "book"): void => {
    sfx.unlock();
    sfx.play("click");
    $("infoTitle").textContent = t(what === "how" ? "howTitle" : "book");
    $("howBox").classList.toggle("hidden", what !== "how");
    $("book").classList.toggle("hidden", what !== "book");
    $("menu").classList.add("hidden");
    $("info").classList.remove("hidden");
  };
  $("openHow").onclick = () => info("how");
  $("openBook").onclick = () => info("book");
  $("openVoice").onclick = () => (location.href = `${import.meta.env.BASE_URL}record.html`);
  $("closeInfo").onclick = () => {
    $("info").classList.add("hidden");
    $("menu").classList.remove("hidden");
  };
  $("btnPause").onclick = () => mode === "play" && setMode("paused");
  $("resume").onclick = () => setMode("play");
  $("quit").onclick = toMenu;
  $("optSpicy").onclick = () => {
    spice.on = !spice.on;
    localStorage.setItem("aam.spicy", spice.on ? "1" : "0");
    refreshMenu();
  };
  $("optSound").onclick = () => {
    sfx.unlock();
    sfx.setOn(!sfx.on);
    refreshMenu();
  };
  $("optLang").onclick = () => {
    lang.en = !lang.en;
    localStorage.setItem("aam.lang", lang.en ? "en" : "bn");
    sim.kids[0].name = t("you");
    refreshMenu();
  };
  addEventListener("keydown", (e) => {
    if (e.repeat) return;
    if (e.code === "Escape" || e.code === "KeyP") {
      if (shopFrom) closeShop();
      else if (mode === "play") setMode("paused");
      else if (mode === "paused") setMode("play");
    } else if (e.code === "KeyB") {
      if (shopFrom) closeShop();
      else if (mode === "play") openShop("play");
    } else if (/^Digit[1-4]$/.test(e.code)) useItem(POWERUPS[+e.code[5] - 1].key);
    else if (/^Digit[5-9]$/.test(e.code)) upgradeNow(UPGRADES[+e.code[5] - 5].key);
    else if (e.code === "Enter" && !shopFrom && (mode === "menu" || (mode === "end" && !$("end").classList.contains("hidden")))) startRun();
  });
  document.addEventListener("visibilitychange", () => document.hidden && mode === "play" && setMode("paused"));

  const loop = new FixedLoop(
    DT,
    () => {
      if (mode === "paused" || mode === "end") return;
      const inputs: Input[] = [];
      if (mode === "play") {
        // the camera never turns: up on the stick is up on the screen (north)
        inputs[0] = { mx: controls.jx, my: controls.jy, sprint: controls.sprint, action: controls.act, tap: controls.takeTap(), shot: pendingShot, use: pendingUse };
        pendingShot = null;
        pendingUse = null;
      }
      for (const b of bots) inputs[b.id] = b.input(sim);
      sim.step(inputs);
      for (const ev of sim.drainEvents()) onEvent(ev);
      // dadu keeps shouting while he runs
      if (sim.dadu.state === "chase" && ++daduTalk > 200) (say("dadu", "daduChase", true), (daduTalk = 0));
      if (mode === "play") {
        const s = Math.ceil(sim.secondsLeft);
        if (s <= 30 && !warned30) ((warned30 = true), hud.popup(pick("pTime"), "bad"));
        if (s <= 10 && s !== lastTickSec) ((lastTickSec = s), sfx.play("tick"));
      }
    },
    (alpha, ft) => {
      const frozen = mode === "paused" || mode === "end";
      const playing = mode === "play";
      controls.poll();
      const me = sim.kids[0];
      // with stones in the pocket, a ring shows what the gulti would hit
      target = playing && me.items.stones > 0 ? scene.pickTarget(sim, target, names()) : null;
      scene.frame(sim, frozen ? 1 : alpha, frozen ? 0 : ft, { play: mode !== "menu", target, guard: mode !== "menu" ? save.up.goose : 0 });
      if (playing) {
        hud.update(sim, me, save);
        const d = sim.dadu;
        const hunted = d.state === "chase" && d.target === 0;
        hud.vignette(hunted ? Math.max(0.3, 1 - Math.hypot(d.x - me.x, d.y - me.y) / 520) : 0);
        // first-time hints
        let tip: string | null = null;
        if (save.runs < 2 && me.carry.length > 0 && runEarned === 0) tip = t("tipHome");
        else if (save.runs < 2 && me.shaken < 3 && me.carry.length === 0) tip = sim.context(me) === "shake" ? t("tipShake") : t("tipTree");
        else if (save.bought === 0 && save.coins >= price(UPGRADES[0], save.up.shake) && save.runs < 4) tip = t("tipBuy");
        hud.tip(tip);
      }
    },
  );
  loop.start();
  if (import.meta.env.DEV) Object.assign(window, { __aam: { get sim() { return sim; }, get mode() { return mode; }, get target() { return target; }, scene, controls, save, voice, startRun, useItem, MANGO_TYPES } });
  (window as unknown as { ready: boolean }).ready = true;
}

void boot();
