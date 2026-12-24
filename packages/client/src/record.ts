import { SPOKEN, addLines, lang, linesOf, num, ownLines, voiceId, type LineKey } from "./lines.bn";
import { delClip, ownClips, putClip, shippedClips, voiceUrl } from "./voice";

/**
 * The voice page: every line the characters say, with a button to record it in your own voice.
 * A recording stays in this browser and the game uses it at once. "Export" makes one file with all of them,
 * which tools/voicepack.mjs turns into files in public/voice/ so everybody who plays hears them.
 */
const L = (bn: string, en: string): string => (lang.en ? en : bn);
const MAX_SECONDS = 5;
const app = document.getElementById("app")!;
let own = new Map<string, Blob>();
let shipped: Record<string, { f: string; by: "pc" | "me" }> = {};
let live: { id: string; mr: MediaRecorder; timer: number } | null = null;
let mic: MediaStream | null = null;
const audio = new Audio();
// on a plain http address (a phone on the home wifi) browsers hide the microphone altogether
const canMic = !!(navigator as { mediaDevices?: MediaDevices }).mediaDevices;
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const flag = (key: string, on?: boolean): boolean => {
  if (on !== undefined) localStorage.setItem(key, on ? "1" : "0");
  return localStorage.getItem(key) !== "0";
};

function render(): void {
  const scroll = scrollY;
  const mine = own.size;
  const total = new Set(SPOKEN.flatMap((g) => linesOf(g.key).map(voiceId))).size;
  const custom = ownLines();
  app.innerHTML = `
    <div class="card">
      <h1>🎙 ${L("গলা রেকর্ড কর", "Record the voices")}</h1>
      <p>${L("নিচে খেলার সব কথা আছে। ● টিপ দিয়া নিজের গলায় ক (বন্ধুদের দিয়াও করাইতে পারস)। রেকর্ড করলেই খেলায় ওই গলা বাজব।", "Every line of the game is below. Tap ● and say it yourself (or get your friends to). The game uses your recording straight away.")}</p>
      <p class="note">${L("নিজের বা বন্ধুদের গলা দে। সিনেমা, নাটক বা অন্যের ভিডিওর অডিও কাইটা বসাইস না: ওইগুলা তাদের জিনিস, খেলা অনলাইনে দিলে নামায়া দিতে পারে। বিখ্যাত ডায়লগ নিজের গলায় কইলে কোনো সমস্যা নাই।", "Use your own voice or your friends'. Do not cut audio out of films, dramas or other people's videos: those belong to their makers and can get the game taken down once it is online. Saying a famous line in your own voice is fine.")}</p>
      ${canMic ? "" : `<p class="note">${L("এই ঠিকানায় সরাসরি মাইক চলে না (https লাগে)। 📁 টিপ দিয়া ফোনের রেকর্ডার থিকা নে, অথবা কম্পিউটারে localhost এ খোল।", "The microphone does not work on this address (it needs https). Tap 📁 to use your phone's recorder, or open the page on the computer at localhost.")}</p>`}
      <div class="bar">
        <a class="btn" href="./">← ${L("খেলায় ফিরা যা", "Back to the game")}</a>
        <button id="tVoice" class="${flag("aam.voice") ? "on" : ""}">${L("গলা", "Voices")}: ${flag("aam.voice") ? L("চালু", "on") : L("বন্ধ", "off")}</button>
        <button id="tPc" class="${flag("aam.voice.pc") ? "on" : ""}">${L("কম্পিউটারের গলা", "Computer voice")}: ${flag("aam.voice.pc") ? L("চালু", "on") : L("বন্ধ", "off")}</button>
        <button id="export" class="go" ${mine ? "" : "disabled"}>⬇ ${L("এক্সপোর্ট", "Export")}</button>
      </div>
      <p style="margin:10px 0 0;font-weight:700">${L("তোর রেকর্ড", "Your recordings")}: ${num(mine)} / ${num(total)}</p>
    </div>
    ${SPOKEN.map((g) => {
      const mineHere = custom[g.key] ?? [];
      return `<div class="card" data-key="${g.key}">
        <h2>${{ dadu: "👴", kid: "🧒", dadi: "👵", hawker: "🧺" }[g.who]} ${L(g.when[0], g.when[1])} <small>${{ dadu: L("দাদু কয়", "dadu says"), kid: L("পোলাপান কয়", "kids say"), dadi: L("দাদি কয়", "dadi says"), hawker: L("ফেরিওয়ালা কয়", "the hawker says") }[g.who]}</small></h2>
        ${linesOf(g.key).map((text) => {
          const id = voiceId(text);
          const has = own.has(id) ? "me" : shipped[id] ? shipped[id].by : "no";
          const chip = has === "me" ? L("মানুষের গলা", "recorded") : has === "pc" ? L("কম্পিউটার", "computer") : L("গলা নাই", "no voice");
          return `<div class="row" data-id="${id}">
            <span class="tx">${esc(text)}<i class="${has}">${chip}</i></span>
            <button class="rec ${live?.id === id ? "live" : ""}" data-a="rec" title="${L("রেকর্ড", "record")}">${live?.id === id ? "■" : "●"}</button>
            <label class="file" title="${L("ফাইল থিকা", "from a file")}">📁<input type="file" accept="audio/*" hidden data-a="file" /></label>
            <button data-a="play" ${has === "no" ? "disabled" : ""}>▶</button>
            <button data-a="del" ${own.has(id) || mineHere.includes(text) ? "" : "disabled"}>✕</button>
          </div>`;
        }).join("")}
        <form class="add"><input placeholder="${L("নতুন কথা লেখ (যেমন কোনো বিখ্যাত ডায়লগ)", "Add a line of your own")}" maxlength="60" /><button class="go">+</button></form>
      </div>`;
    }).join("")}`;
  scrollTo(0, scroll);
}

const textOf = (id: string): string => SPOKEN.flatMap((g) => linesOf(g.key)).find((s) => voiceId(s) === id) ?? "";

async function save(id: string, blob: Blob): Promise<void> {
  await putClip(id, blob);
  own.set(id, blob);
  render();
  play(id);
}

function play(id: string): void {
  const blob = own.get(id);
  audio.src = blob ? URL.createObjectURL(blob) : voiceUrl(shipped[id].f);
  void audio.play().catch(() => undefined);
}

async function record(id: string): Promise<void> {
  if (live) {
    const same = live.id === id;
    live.mr.stop();
    if (same) return;
  }
  if (!canMic) return alert(L("এইখানে মাইক চলে না। 📁 দিয়া ফাইল দে।", "No microphone here. Use 📁 to pick a file."));
  try {
    mic ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch {
    return alert(L("মাইকের অনুমতি লাগব।", "Microphone permission is needed."));
  }
  const mr = new MediaRecorder(mic);
  const chunks: Blob[] = [];
  mr.ondataavailable = (e) => chunks.push(e.data);
  mr.onstop = () => {
    clearTimeout(live?.timer);
    live = null;
    void save(id, new Blob(chunks, { type: mr.mimeType }));
  };
  live = { id, mr, timer: window.setTimeout(() => mr.state === "recording" && mr.stop(), MAX_SECONDS * 1000) };
  mr.start();
  render();
}

async function exportPack(): Promise<void> {
  const clips = [];
  for (const [id, blob] of own) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    clips.push({ id, text: textOf(id), mime: blob.type, b64: btoa(bin) });
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ lines: ownLines(), clips })], { type: "application/json" }));
  a.download = "aam-voice-pack.json";
  a.click();
}

app.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a], #tVoice, #tPc, #export");
  if (!el) return;
  if (el.id === "tVoice") return void (flag("aam.voice", !flag("aam.voice")), render());
  if (el.id === "tPc") return void (flag("aam.voice.pc", !flag("aam.voice.pc")), render());
  if (el.id === "export") return void exportPack();
  const row = el.closest<HTMLElement>(".row");
  const id = row?.dataset.id;
  if (!id) return;
  if (el.dataset.a === "rec") void record(id);
  else if (el.dataset.a === "play") play(id);
  else if (el.dataset.a === "del") {
    // take the recording away; a line you typed yourself goes too
    const key = row.closest<HTMLElement>(".card")!.dataset.key as LineKey;
    const text = textOf(id);
    const mine = ownLines();
    if (!own.has(id) && mine[key]?.includes(text)) {
      mine[key] = mine[key].filter((s) => s !== text);
      localStorage.setItem("aam.lines", JSON.stringify(mine));
      location.reload();
      return;
    }
    void delClip(id).then(() => (own.delete(id), render()));
  }
});
app.addEventListener("change", (e) => {
  const inp = e.target as HTMLInputElement;
  const id = inp.closest<HTMLElement>(".row")?.dataset.id;
  const file = inp.files?.[0];
  if (inp.dataset.a !== "file" || !id || !file) return;
  if (file.size > 3_000_000) return alert(L("ফাইল বেশি বড়। কয়েক সেকেন্ডের ছোট রেকর্ড দে।", "That file is too big. Use a short recording of a few seconds."));
  void save(id, file);
});
app.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const key = form.closest<HTMLElement>(".card")!.dataset.key!;
  const text = form.querySelector("input")!.value.trim();
  if (!text) return;
  const mine = ownLines();
  mine[key] = [...new Set([...(mine[key] ?? []), text])];
  localStorage.setItem("aam.lines", JSON.stringify(mine));
  addLines({ [key]: [text] });
  render();
});
addEventListener("pagehide", () => mic?.getTracks().forEach((t) => t.stop()));

void Promise.all([ownClips(), shippedClips()]).then(([o, s]) => {
  own = o;
  shipped = s;
  render();
  (window as unknown as { ready: boolean }).ready = true;
});
