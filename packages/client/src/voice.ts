import { addLines, voiceId } from "./lines.bn";
import type { Sfx } from "./sfx";

/**
 * Spoken lines. A line has a voice when there is a sound file for it:
 *   1. one you recorded on this device (kept in the browser, see record.html), or
 *   2. one that ships with the game in public/voice/ (listed in voice.json).
 * Files are named after the line's text (voiceId), so changing a line's words means recording it again.
 */
type Speaker = number | "dadu" | "dog" | "hawker" | "dadi";
interface Clip {
  f: string; // file name inside voice/
  by: "pc" | "me"; // made by the computer voice, or recorded by a person
}

const DB_NAME = "aam-voice";
function db(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("clips");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
}
const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await db();
  return new Promise<T>((ok, bad) => {
    const r = f(d.transaction("clips", mode).objectStore("clips"));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
};
/** Your own recordings on this device: id -> sound. */
export async function ownClips(): Promise<Map<string, Blob>> {
  const out = new Map<string, Blob>();
  try {
    const keys = (await run("readonly", (s) => s.getAllKeys())) as string[];
    const vals = (await run("readonly", (s) => s.getAll())) as Blob[];
    keys.forEach((k, i) => out.set(k, vals[i]));
  } catch {
    /* private browsing etc.: just no recordings */
  }
  return out;
}
export const putClip = (id: string, blob: Blob): Promise<unknown> => run("readwrite", (s) => s.put(blob, id));
export const delClip = (id: string): Promise<unknown> => run("readwrite", (s) => s.delete(id));
export const voiceUrl = (file: string): string => `${import.meta.env.BASE_URL}voice/${file}`;
export async function shippedClips(): Promise<Record<string, Clip>> {
  try {
    const r = await fetch(voiceUrl("voice.json"), { cache: "no-cache" });
    const j = r.ok ? await r.json() : {};
    if (j.lines) addLines(j.lines);
    return j.clips ?? {};
  } catch {
    return {};
  }
}

/** Each kid talks a little higher or lower, so one computer voice gives four kids. */
const KID_RATE = [1.04, 0.95, 1.13, 0.88];

export class Voice {
  on = localStorage.getItem("aam.voice") !== "0";
  robot = localStorage.getItem("aam.voice.pc") !== "0"; // use the computer-made clips where nobody has recorded one
  private shipped: Record<string, Clip> = {};
  private own = new Map<string, Blob>();
  private ready = new Map<string, AudioBuffer>();
  private busy = new Set<string>();
  private talking = new Map<Speaker, { stop: () => void; until: number }>();

  constructor(private sfx: Sfx) {
    void shippedClips().then((c) => (this.shipped = c));
    void ownClips().then((c) => (this.own = c));
  }

  /** Does this line have a voice right now? "me" = a person recorded it, "pc" = computer voice. */
  kind(text: string): "me" | "pc" | null {
    const id = voiceId(text);
    if (this.own.has(id)) return "me";
    const c = this.shipped[id];
    return c && (c.by === "me" || this.robot) ? c.by : null;
  }

  /** Say a line if there is a sound for it. vol 0..1: far-away speakers are quieter. */
  say(who: Speaker, text: string, vol: number): void {
    if (!this.on || vol < 0.12) return;
    const kind = this.kind(text);
    if (!kind) return;
    const id = voiceId(text);
    const now = performance.now();
    // two voices at once is plenty: a quiet far-off kid does not talk over somebody else
    const live = [...this.talking.values()].filter((t) => t.until > now).length;
    if (live >= 2 || (live >= 1 && vol < 0.4 && !this.talking.has(who))) return;
    const buf = this.ready.get(id);
    if (buf) return this.start(who, buf, vol, kind);
    if (this.busy.has(id)) return;
    this.busy.add(id);
    const asked = now;
    void this.fetch(id)
      .then((b) => {
        if (!b) return;
        this.ready.set(id, b);
        if (this.ready.size > 48) this.ready.delete(this.ready.keys().next().value as string);
        if (performance.now() - asked < 400) this.start(who, b, vol, kind); // too late is worse than silent
      })
      .catch(() => undefined)
      .finally(() => this.busy.delete(id));
  }

  private async fetch(id: string): Promise<AudioBuffer | null> {
    const own = this.own.get(id);
    const data = own ? await own.arrayBuffer() : await fetch(voiceUrl(this.shipped[id].f)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()));
    return (await this.sfx.decode(data)) ?? null;
  }

  private start(who: Speaker, buf: AudioBuffer, vol: number, kind: "me" | "pc"): void {
    this.talking.get(who)?.stop();
    const rate = kind === "pc" && typeof who === "number" ? KID_RATE[who % 4] : 1;
    const stop = this.sfx.voice(buf, vol, rate);
    this.talking.set(who, { stop, until: performance.now() + (buf.duration / rate) * 1000 });
  }

  /** Stop everybody (pause, end of run). */
  hush(): void {
    for (const t of this.talking.values()) t.stop();
    this.talking.clear();
  }
}
