import { DADU, EVENTS, LAYOUT, MANGO_TYPES, SHAKE, TICKS, stashValue, type ItemKey, type Kid, type Simulation } from "@aam/game";
import { lang, num, pick, t, type TKey } from "./lines.bn";
import { MANGO_LOOK } from "./mango";
import type { Outfit } from "./models";
import { OUTFITS, POWERUPS, UPGRADES, itemCost, price, type Save, type UpKey } from "./save";
import { KID_COLORS } from "./view";

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
export const mangoUrl = (type: number): string => `${import.meta.env.BASE_URL}art/mango${type}.webp`;
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

const SLING =
  '<svg viewBox="0 0 32 32" width="32" height="32"><g fill="none" stroke-linecap="round"><path d="M16 29V18M16 18 8 6M16 18l8-12" stroke="#2b1a0c" stroke-width="8"/><path d="M16 29V18M16 18 8 6M16 18l8-12" stroke="#a9702f" stroke-width="4.5"/><path d="M8 6q8 12 16 0" stroke="#d6352a" stroke-width="2.4"/></g><circle cx="16" cy="12" r="3.2" fill="#8c8a86" stroke="#2b1a0c" stroke-width="1.5"/></svg>';
export const ITEM_ICON: Record<ItemKey, string> = { stones: SLING, dab: "🥥", potka: "🧨", peel: "🍌" };

export type ShopTab = "ups" | "items" | "looks";

/** The buttons, score, timer, mini-map and pop-up words: normal web elements on top of the 3D picture. */
export class Hud {
  private last = new Map<string, string>();
  private popT = 0;
  private bundle = $("bundle");
  private map = $<HTMLCanvasElement>("map").getContext("2d")!;
  private frame = 0;
  private itemEls = new Map<ItemKey, HTMLElement>();
  private buyEls = new Map<ItemKey, HTMLElement>();
  private upEls = new Map<UpKey, HTMLElement>();
  private offered = new Set<UpKey>();
  private trayT = 0;
  private sale = false; // standing next to the hawker
  private tab: ShopTab = "ups";

  /**
   * onItem: a power-up you own was tapped. onUp: an upgrade button was tapped. onBuy: something in the bag tray
   * was tapped. onOffer: an upgrade button has just appeared because you can now pay for it.
   */
  constructor(onItem: (key: ItemKey) => void, onUp: (key: UpKey) => void, onBuy: (key: ItemKey) => void, private onOffer: () => void) {
    // upgrades: a button shows up only while you can pay for it; one tap buys, the game keeps running
    $("ups").innerHTML = UPGRADES.map((u, i) => `<button class="up" data-up="${u.key}"><span class="ic">${u.icon}</span><b></b><i></i><u>${i + 5}</u></button>`).join("");
    $("ups").querySelectorAll<HTMLElement>(".up").forEach((el) => {
      const key = el.dataset.up as UpKey;
      this.upEls.set(key, el);
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        onUp(key);
      });
    });
    // power-ups: only the ones in your pocket are on screen. The bag opens a small tray to buy more.
    $("items").innerHTML =
      `<button class="item bag" id="bag"><span class="ic">🎒</span><b>+</b></button>` +
      POWERUPS.map((p, i) => `<button class="item" data-item="${p.key}"><span class="ic">${ITEM_ICON[p.key]}</span><b></b><u>${i + 1}</u></button>`).join("") +
      `<div class="tray" id="tray">${POWERUPS.map((p) => `<button class="buy" data-buy="${p.key}"><span class="ic">${ITEM_ICON[p.key]}</span><b></b></button>`).join("")}</div>`;
    $("items").querySelectorAll<HTMLElement>(".item[data-item]").forEach((el) => {
      const key = el.dataset.item as ItemKey;
      this.itemEls.set(key, el);
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        onItem(key);
      });
    });
    $("tray").querySelectorAll<HTMLElement>(".buy").forEach((el) => {
      const key = el.dataset.buy as ItemKey;
      this.buyEls.set(key, el);
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.trayT = performance.now() + 4000;
        onBuy(key);
      });
    });
    $("bag").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.tray(!$("tray").classList.contains("open"));
    });
    this.applyText();
  }

  /** Open or close the little buying tray next to the bag. It shuts by itself after a few seconds. */
  tray(open: boolean): void {
    $("tray").classList.toggle("open", open);
    $("bag").classList.toggle("on", open);
    this.trayT = open ? performance.now() + 4000 : 0;
  }

  /** Fill in every label in the current language. */
  applyText(): void {
    document.querySelectorAll<HTMLElement>("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t as TKey)));
    document.querySelectorAll<HTMLImageElement>("[data-mango]").forEach((el) => (el.src = mangoUrl(+el.dataset.mango!)));
    document.documentElement.lang = lang.en ? "en" : "bn";
    this.last.clear();
  }

  show(on: boolean): void {
    $("hud").classList.toggle("hidden", !on);
    if (!on) (this.tip(null), this.vignette(0), this.tray(false), this.offered.clear());
  }

  /** How many mangoes fit in the bundle this run. */
  setCap(n: number): void {
    this.bundle.innerHTML = "";
    for (let i = 0; i < n; i++) this.bundle.appendChild(document.createElement("i"));
    this.last.delete("bundle");
  }

  coins(n: number): void {
    document.querySelectorAll<HTMLElement>(".coins").forEach((el) => (el.textContent = `${num(n)} ৳`));
  }

  /** A little jump on something that just changed (the wallet, a power-up button). */
  bump(el: HTMLElement, cls = "bump"): void {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }
  bumpItem(key: ItemKey): void {
    this.bump(this.itemEls.get(key)!, "got");
  }
  bumpUp(key: UpKey): void {
    this.bump(this.upEls.get(key)!, "got");
  }

  private set(id: string, value: string, apply: (el: HTMLElement, v: string) => void): void {
    if (this.last.get(id) === value) return;
    this.last.set(id, value);
    apply($(id), value);
  }

  /** Big word in the middle of the screen. */
  popup(text: string, kind: "" | "good" | "bad" = ""): void {
    const now = performance.now();
    if (now - this.popT < 350) return; // don't let two words fight
    this.popT = now;
    const el = $("popup");
    el.className = "popup";
    el.textContent = text;
    void el.offsetWidth; // restart the animation
    el.className = `popup show ${kind}`;
  }

  tip(text: string | null): void {
    this.set("tip", text ?? "", (el, v) => {
      el.textContent = v;
      el.classList.toggle("hidden", !v);
    });
  }

  vignette(v: number): void {
    this.set("vignette", v.toFixed(1), (el, s) => (el.style.opacity = s));
  }

  update(sim: Simulation, me: Kid, save: Save): void {
    const coins = save.coins;
    const s = Math.ceil(sim.secondsLeft);
    this.set("timer", `${num(Math.floor(s / 60))}:${num(String(s % 60).padStart(2, "0"))}`, (el, v) => {
      el.textContent = v;
      el.classList.toggle("low", s <= 30);
    });
    this.set("myScore", num(stashValue(me)), (el, v) => (el.textContent = v));
    this.set("bundle", me.carry.join(","), () => {
      this.bundle.classList.toggle("full", me.carry.length >= me.stats.cap);
      Array.from(this.bundle.children).forEach((el, i) => ((el as HTMLElement).style.backgroundImage = i < me.carry.length ? `url(${mangoUrl(me.carry[i])})` : ""));
    });
    const lv = sim.daduAwake ? Math.max(1, sim.level) : 0;
    this.set("angerLabel", String(lv), (el, v) => {
      el.textContent = t(`heat${v}` as TKey);
      el.parentElement!.className = `anger panel l${v}`;
    });
    this.set("heat", String(Math.round(Math.min(1, sim.heat / 3) * 50)), (el, v) => (el.style.width = `${+v * 2}%`));
    // just your place, and the kid to beat (or the one chasing you when you are first)
    this.set("board", sim.ranking().map((k) => `${k.id}:${stashValue(k)}`).join(), (el) => {
      const rank = sim.ranking();
      const place = rank.indexOf(me);
      const other = rank[place === 0 ? 1 : place - 1];
      el.innerHTML = `<b class="pl">${place === 0 ? "👑" : ""}${num(place + 1)}<small>/${num(rank.length)}</small></b><i style="background:${KID_COLORS[other.id]}"></i><span>${other.name}</span><b>${num(stashValue(other))}</b>`;
    });
    // the big button says what it will do right here
    const ctx = sim.context(me);
    this.set("btnAct", ctx, (el, v) => {
      el.classList.toggle("shake", v === "shake");
      el.classList.toggle("push", v === "push");
      el.classList.toggle("none", v === "");
    });
    this.set("actLabel", ctx === "push" ? "push" : "shake", (el, v) => (el.textContent = t(v as TKey)));
    this.set("effort", String(Math.round(Math.min(1, me.effort / SHAKE.effort) * 40)), (el, v) => (el.style.strokeDashoffset = String(113.1 * (1 - +v / 40))));
    this.set("stam", `${Math.round(me.stamina * 40)}${me.winded}`, (el) => {
      el.style.strokeDashoffset = String(113.1 * (1 - me.stamina));
      el.closest("button")!.classList.toggle("winded", me.winded);
    });
    // what is going on right now, with the seconds left
    const evs: string[] = [];
    if (sim.storm.warn > 0) evs.push(`⛈️ ${t("evStormWarn")}`);
    if (sim.storm.left > 0) evs.push(`⛈️ ${t("evStorm")} ${num(Math.ceil(sim.storm.left / TICKS))}`);
    if (sim.hawker.state !== "away") evs.push(`🧺 ${t("evHawker")}`);
    if (sim.dadu.state === "lunch") evs.push(`🍚 ${t("evLunch")}`);
    this.set("events", evs.join("|"), (el, v) => (el.innerHTML = v ? v.split("|").map((x) => `<span>${x}</span>`).join("") : ""));
    this.set("streak", String(me.streak), (el, v) => {
      el.classList.toggle("hidden", v === "0");
      el.textContent = `🔥 +${num(Math.round(+v * EVENTS.streakStep * 100))}%`;
    });
    // next to the hawker everything in the bag is half price, and the bag opens by itself
    const sale = sim.hawkerNear(me);
    if (sale !== this.sale) {
      this.sale = sale;
      this.tray(sale);
      if (sale) this.popup(pick("pHawkerNear"), "good");
    }
    if (sale) this.trayT = performance.now() + 1200;
    // power-ups: how many you have, or what one costs
    for (const p of POWERUPS) {
      const n = me.items[p.key];
      const on = p.key === "dab" && me.boostT > 0;
      const cost = itemCost(p, sale);
      const state = `${n}:${coins < cost}:${on}:${sale}`;
      const el = this.itemEls.get(p.key)!;
      if (this.last.get(`item.${p.key}`) === state) continue;
      this.last.set(`item.${p.key}`, state);
      el.classList.toggle("own", n > 0 || on);
      el.classList.toggle("on", on);
      el.querySelector("b")!.textContent = num(n);
      const buy = this.buyEls.get(p.key)!;
      buy.classList.toggle("poor", coins < cost);
      buy.classList.toggle("sale", sale);
      buy.querySelector("b")!.textContent = `${num(cost)}৳`;
    }
    if (this.trayT && performance.now() > this.trayT) this.tray(false);
    // upgrades: the level you have, and what the next one costs (lit up when you can pay)
    // at most three at a time (the cheapest), so the corner never fills up
    const offer = UPGRADES.filter((u) => save.up[u.key] < u.max && coins >= price(u, save.up[u.key]))
      .sort((a, b) => price(a, save.up[a.key]) - price(b, save.up[b.key]))
      .slice(0, 3)
      .map((u) => u.key);
    let fresh = false;
    for (const u of UPGRADES) {
      const lv = save.up[u.key];
      const can = offer.includes(u.key);
      if (can && !this.offered.has(u.key)) fresh = true;
      if (can) this.offered.add(u.key);
      else this.offered.delete(u.key);
      const state = `${lv}:${can}`;
      if (this.last.get(`up.${u.key}`) === state) continue;
      this.last.set(`up.${u.key}`, state);
      const el = this.upEls.get(u.key)!;
      el.classList.toggle("can", can);
      el.querySelector("b")!.textContent = `${num(price(u, lv))}৳`;
      el.querySelector("i")!.textContent = lv > 0 ? num(lv) : "";
    }
    if (fresh) this.onOffer();
    if (this.frame++ % 2 === 0) this.drawMap(sim, me);
  }

  /** Round mini-map: you in the middle, north (the top of the screen) is up. */
  private drawMap(sim: Simulation, me: Kid): void {
    const x = this.map;
    const N = 220;
    const R = N / 2;
    const k = R / 640; // shows about 640 px of the para around you
    x.save();
    x.clearRect(0, 0, N, N);
    x.beginPath();
    x.arc(R, R, R, 0, 7);
    x.clip();
    x.fillStyle = "#5e9a3c";
    x.fillRect(0, 0, N, N);
    x.translate(R, R);
    x.scale(k, k);
    x.translate(-me.x, -me.y);
    x.fillStyle = "#86c052";
    x.fillRect(0, 0, LAYOUT.w, LAYOUT.h);
    const dot = (px: number, py: number, r: number, col: string, ring = ""): void => {
      x.fillStyle = col;
      x.beginPath();
      x.arc(px, py, r, 0, 7);
      x.fill();
      if (ring) ((x.strokeStyle = ring), (x.lineWidth = 10), x.stroke());
    };
    const p = LAYOUT.pond;
    x.fillStyle = "#49b3dc";
    x.beginPath();
    x.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, 7);
    x.fill();
    x.fillStyle = "#d9c08a";
    x.fillRect(LAYOUT.yard.x, LAYOUT.yard.y, LAYOUT.yard.w, LAYOUT.yard.h);
    x.strokeStyle = "#8a6a34";
    x.lineWidth = 12;
    x.strokeRect(LAYOUT.orchard.x, LAYOUT.orchard.y, LAYOUT.orchard.w, LAYOUT.orchard.h);
    x.fillStyle = "#9aa6ae";
    x.fillRect(LAYOUT.house.x, LAYOUT.house.y, LAYOUT.house.w, LAYOUT.house.h);
    for (const b of sim.bushes) dot(b.x, b.y, 24, "#3f8a34");
    for (const tr of sim.trees) {
      dot(tr.x, tr.y, 58, "#2f7a2c");
      if (tr.golden) dot(tr.x, tr.y, 34, "#ffd21e", "#2b1a0c");
      else if (tr.fruit > 0) dot(tr.x, tr.y, 22, MANGO_LOOK[tr.type].c);
    }
    for (const m of sim.mangoes) dot(m.x, m.y, 11, "#ffe14d");
    const d = sim.dadu;
    if (sim.daduAwake && d.state !== "scold" && d.state !== "pant" && d.state !== "wake" && d.state !== "slip") {
      const lv = Math.max(1, sim.level);
      x.fillStyle = d.state === "chase" ? "rgba(255,50,30,0.5)" : "rgba(255,225,60,0.5)";
      x.beginPath();
      x.moveTo(d.x, d.y);
      x.arc(d.x, d.y, DADU.sightRange[lv], d.dir - DADU.sightHalfAngle[lv], d.dir + DADU.sightHalfAngle[lv]);
      x.fill();
    }
    sim.kids.forEach((kid, i) => {
      x.fillStyle = KID_COLORS[i];
      x.fillRect(kid.home.x - 34, kid.home.y - 34, 68, 68);
      x.strokeStyle = i === 0 ? "#fff" : "#2b1a0c";
      x.lineWidth = 12;
      x.strokeRect(kid.home.x - 34, kid.home.y - 34, 68, 68);
    });
    dot(sim.dog.x, sim.dog.y, 17, "#c98a4b", "#2b1a0c");
    for (const kid of sim.kids) if (kid.id !== 0 && !kid.hidden) dot(kid.x, kid.y, 24, KID_COLORS[kid.id], "#2b1a0c");
    dot(sim.daduAwake ? d.x : LAYOUT.chouki.x, sim.daduAwake ? d.y : LAYOUT.chouki.y, 30, sim.daduAwake ? "#e2261c" : "#d8d4cc", "#2b1a0c");
    x.restore();
    // you: an arrow in the middle, pointing the way you face
    x.save();
    x.translate(R, R);
    x.rotate(me.dir + Math.PI / 2);
    x.fillStyle = KID_COLORS[0];
    x.strokeStyle = "#fff";
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(0, -11);
    x.lineTo(8, 8);
    x.lineTo(0, 4);
    x.lineTo(-8, 8);
    x.closePath();
    x.fill();
    x.stroke();
    x.restore();
  }

  /** Row of the seven mango kinds with a number under each (menu "mango book" and end-screen haul). */
  mangoRow(id: string, counts: number[], names = true): void {
    $(id).innerHTML = MANGO_TYPES.map((m, i) => `<div class="${counts[i] ? "" : "none"}"><img src="${mangoUrl(i)}" alt="" />${names ? (lang.en ? m.en : m.bn) : ""}<b>${counts[i] ? num(counts[i]) : "–"}</b></div>`).join("");
  }

  endBoard(sim: Simulation, me: Kid, id = "endBoard"): void {
    $(id).innerHTML = sim.ranking().map((k, i) => `<div class="${k.id === me.id ? "me" : ""}">${num(i + 1)}<i style="background:${KID_COLORS[k.id]}"></i>${k.name}<b>${num(stashValue(k))}</b></div>`).join("");
  }

  /** The shop: power-ups (used up) on top, upgrades (kept for ever) below. */
  shop(save: Save, onUp: (key: UpKey) => void, onItem: (key: ItemKey) => void, onLook: (key: Outfit) => void): void {
    const items = POWERUPS.map((p) => {
      const own = save.items[p.key];
      return `<div><span class="ic">${ITEM_ICON[p.key]}</span><div><div class="nm">${t(`it${cap(p.key)}` as TKey)}${p.pack > 1 ? ` ×${num(p.pack)}` : ""}</div><div class="ds">${t(`it${cap(p.key)}D` as TKey)}</div><div class="own">${own ? `${t("have")}: ${num(own)}` : ""}</div></div><button data-item="${p.key}" ${save.coins < p.cost ? "disabled" : ""}>${num(p.cost)} ৳</button></div>`;
    }).join("");
    const ups = UPGRADES.map((u) => {
      const lv = save.up[u.key];
      const full = lv >= u.max;
      const cost = price(u, lv);
      const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? "on" : ""}"></i>`).join("");
      return `<div><span class="ic">${u.icon}</span><div><div class="nm">${t(`up${cap(u.key)}` as TKey)}</div><div class="ds">${t(`up${cap(u.key)}D` as TKey)}</div><div class="pips">${pips}</div></div><button data-up="${u.key}" class="${full ? "done" : ""}" ${full || save.coins < cost ? "disabled" : ""}>${full ? t("full") : `${num(cost)} ৳`}</button></div>`;
    }).join("");
    const list = $("shopList");
    const scroll = list.closest(".screen")?.scrollTop ?? 0;
    const looks = OUTFITS.map((o) => {
      const own = save.looks.includes(o.key);
      const on = save.look === o.key;
      const label = on ? t("takeOff") : own ? t("wear") : `${num(o.cost)} ৳`;
      return `<div><span class="ic">${o.icon}</span><div><div class="nm">${t(`lk${cap(o.key)}` as TKey)}</div><div class="ds">${t(`lk${cap(o.key)}D` as TKey)}</div>${on ? `<div class="own">${t("wearing")}</div>` : ""}</div><button data-look="${o.key}" class="${on ? "done" : ""}" ${!own && save.coins < o.cost ? "disabled" : ""}>${label}</button></div>`;
    }).join("");
    const tabs: [ShopTab, TKey][] = [["ups", "tabUps"], ["items", "tabItems"], ["looks", "tabLooks"]];
    $("shopTabs").innerHTML = tabs.map(([k, label]) => `<button data-tab="${k}" class="${k === this.tab ? "on" : ""}">${t(label)}</button>`).join("");
    $("shopTabs").querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.onclick = () => {
      this.tab = b.dataset.tab as ShopTab;
      this.shop(save, onUp, onItem, onLook);
    }));
    list.innerHTML = this.tab === "ups" ? `<h3>${t("secUps")}</h3>${ups}` : this.tab === "items" ? `<h3>${t("secItems")}</h3>${items}` : `<h3>${t("secLooks")}</h3>${looks}`;
    list.querySelectorAll<HTMLButtonElement>("button[data-look]").forEach((b) => (b.onclick = () => onLook(b.dataset.look as Outfit)));
    list.querySelectorAll<HTMLButtonElement>("button[data-up]").forEach((b) => (b.onclick = () => onUp(b.dataset.up as UpKey)));
    list.querySelectorAll<HTMLButtonElement>("button[data-item]").forEach((b) => (b.onclick = () => onItem(b.dataset.item as ItemKey)));
    const scr = list.closest(".screen");
    if (scr) scr.scrollTop = scroll;
    this.coins(save.coins);
  }
}
