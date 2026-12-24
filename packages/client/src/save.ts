import { BASE_STATS, EVENTS, NO_ITEMS, N_TYPES, type ItemKey, type Items, type Stats } from "@aam/game";
import type { Outfit } from "./models";

/** What the browser remembers between runs: money, upgrades, power-ups in the pocket, best score, the mango book. */
export type UpKey = "shake" | "gamcha" | "legs" | "dom" | "goose";
export interface Save {
  coins: number;
  best: number;
  runs: number;
  book: number[];
  up: Record<UpKey, number>;
  items: Items;
  bought: number; // how many times something was bought (for the first-time hints)
  looks: Outfit[]; // outfits you own
  look: Outfit; // the one you are wearing ("" = your own clothes)
}
/** Outfits: bought once, kept for ever, looks only. */
export const OUTFITS: { key: Exclude<Outfit, "">; cost: number; icon: string }[] = [
  { key: "cap", cost: 30, icon: "🧢" },
  { key: "lungi", cost: 45, icon: "🩳" },
  { key: "shades", cost: 60, icon: "🕶️" },
  { key: "panjabi", cost: 90, icon: "🌙" },
];
/** Upgrades stay for ever. */
export const UPGRADES: { key: UpKey; max: number; base: number; icon: string; prices?: number[] }[] = [
  { key: "shake", max: 8, base: 10, icon: "💪" },
  { key: "gamcha", max: 8, base: 12, icon: "🧺" },
  { key: "legs", max: 8, base: 15, icon: "👟" },
  { key: "dom", max: 5, base: 12, icon: "💨" },
  { key: "goose", max: 4, base: 25, icon: "🦢", prices: [25, 60, 120, 220] }, // the guard at your basket
];
/** Each level costs a bit under one and a half times the one before. */
export const price = (u: (typeof UPGRADES)[number], level: number): number => u.prices?.[Math.min(level, u.prices.length - 1)] ?? Math.round((u.base * Math.pow(1.45, level)) / 5) * 5;

/** Power-ups get used up. `pack` = how many you get for the price. */
export const POWERUPS: { key: ItemKey; cost: number; pack: number }[] = [
  { key: "stones", cost: 6, pack: 5 },
  { key: "dab", cost: 5, pack: 1 },
  { key: "potka", cost: 8, pack: 1 },
  { key: "peel", cost: 4, pack: 1 },
];

/** What a power-up costs right now: half price while you stand next to the hawker. */
export const itemCost = (p: { cost: number }, sale: boolean): number => (sale ? Math.ceil(p.cost * EVENTS.hawkerDiscount) : p.cost);

export function loadSave(): Save {
  const fresh: Save = { coins: 0, best: 0, runs: 0, book: new Array(N_TYPES).fill(0), up: { shake: 0, gamcha: 0, legs: 0, dom: 0, goose: 0 }, items: { ...NO_ITEMS }, bought: 0, looks: [], look: "" };
  try {
    const v = JSON.parse(localStorage.getItem("aam.save") ?? "null");
    if (v && typeof v === "object") {
      const book = Array.isArray(v.book) && v.book.length === N_TYPES ? v.book : fresh.book;
      const up = { ...fresh.up, ...(v.up ?? {}) };
      if (v.up?.gulti) up.shake = Math.max(up.shake, v.up.gulti); // the old "better gulti" upgrade became strong hands
      delete (up as Record<string, number>).gulti;
      const looks = (Array.isArray(v.looks) ? v.looks : []).filter((k: string) => OUTFITS.some((o) => o.key === k));
      return { ...fresh, ...v, book, up, items: { ...fresh.items, ...(v.items ?? {}) }, looks, look: looks.includes(v.look) ? v.look : "" };
    }
    // first run after the old top-down version: keep its best score and book
    fresh.best = +(localStorage.getItem("aam.best") ?? 0) || 0;
    const b = JSON.parse(localStorage.getItem("aam.book") ?? "null");
    if (Array.isArray(b) && b.length === N_TYPES) fresh.book = b;
  } catch {
    /* a broken save just starts fresh */
  }
  return fresh;
}
export const storeSave = (s: Save): void => localStorage.setItem("aam.save", JSON.stringify(s));

export const statsFor = (s: Save): Stats => ({ speed: 1 + 0.04 * s.up.legs, cap: BASE_STATS.cap + s.up.gamcha, stamina: 1 + 0.3 * s.up.dom, shake: 1 + 0.2 * s.up.shake, guard: Math.min(4, s.up.goose) });
