/**
 * Everything the characters shout, grouped by what just happened.
 * Each group has a spicy list (everyday para gali) and a clean list (used when the ঝাল switch is off).
 * To add a line, add one string to a list. pick() never repeats the line it gave last time.
 */
interface Group {
  spicy: string[];
  clean?: string[]; // when missing, the spicy list is already clean
}

const LINES = {
  daduWake: {
    spicy: ["কেডা রে গাছে?!", "ওই! কে রে আমার বাগানে?", "আমার আম! আমার আম!", "হারামজাদারা আবার আইছে!"],
    clean: ["কেডা রে গাছে?!", "ওই! কে রে আমার বাগানে?", "আমার আম! আমার আম!", "বান্দরগুলা আবার আইছে!"],
  },
  daduChase: {
    spicy: ["ওই হারামজাদা! দাঁড়া!", "দাঁড়া বদমাইশ!", "শয়তানের বাচ্চা, আজকে তোর একদিন কি আমার একদিন!", "তোর বাপরে কইয়া দিমু!", "বান্দরের দল!", "ঠ্যাং ভাইঙ্গা দিমু!", "চোরের বাচ্চা চোর!", "ধর ধর ধর!"],
    clean: ["ওই! দাঁড়া!", "দাঁড়া দুষ্টু পোলা!", "আজকে তোর একদিন কি আমার একদিন!", "তোর বাপরে কইয়া দিমু!", "বান্দরের দল!", "ধর ধর ধর!"],
  },
  daduCaught: { spicy: ["কান ধর!", "কান ধইরা উঠবস কর!", "আর করবি? বল, আর করবি?", "আম খাওয়ার শখ মিটাইতাছি!", "মাইরের উপর ওষুধ নাই!", "আমার লগে ফাইজলামি করস?"] },
  kidCaught: { spicy: ["আর করমু না দাদু!", "মাফ কইরা দেন দাদু!", "আমি না দাদু, ওরা করছে!", "ও মাগো!", "কেউ আমারে মাইরালা!"] },
  daduTired: { spicy: ["উফ্... হাঁপায়া গেলাম...", "বুড়া হইয়া গেছি রে...", "কালকে দেইখা নিমু!"] },
  daduSpot: { spicy: ["ওই! ওই যে!", "দেখছি তোরে!", "পাইছি! দাঁড়া!", "আহো ভাতিজা, আহো!", "খেলা হবে!"] },
  daduEdge: {
    spicy: ["আর আইলে ঠ্যাং ভাইঙ্গা দিমু!", "পলাইলি? কালকে দেইখা নিমু!", "তোর বাপের কাছে যামু আজকেই!", "হারামজাদা! আবার আইস, দেখামু মজা!", "আমার বাগানের ধারেকাছে আইবি না!"],
    clean: ["আর আইলে খবর আছে!", "পলাইলি? কালকে দেইখা নিমু!", "তোর বাপের কাছে যামু আজকেই!", "আবার আইস, দেখামু মজা!", "আমার বাগানের ধারেকাছে আইবি না!"],
  },
  daduLost: { spicy: ["কই গেল বান্দরটা?", "পলাইছে! ধুর!", "লুকায়া লাভ নাই!"] },
  daduLevel2: { spicy: ["এইবার ছাড়ুম না!", "কালু! ধর ওগো!", "আমার বাগান খালি কইরা দিল!"] },
  daduLevel3: { spicy: ["চটি দিয়া পিটামু!", "আজকে কাউরে ছাড়ুম না!", "হারামজাদার দল! চটি খা!"], clean: ["চটি দিয়া পিটামু!", "আজকে কাউরে ছাড়ুম না!", "বান্দরের দল! চটি খা!"] },
  daduOuch: { spicy: ["আহ্! কোন হারামজাদা ঢিল মারল?!", "মাথা ফাটায়া দিল রে!", "ওরে শয়তান!"], clean: ["আহ্! কে ঢিল মারল?!", "মাথা ফাটায়া দিল রে!", "ওরে দুষ্টু!"] },
  daduRoof: { spicy: ["চালে কেডা রে?!", "টিনের চালে ঢিল মারে কেডা?"] },
  daduSleepy: { spicy: ["যাহ্... একটু ঘুমাই...", "হাঁপায়া গেছি... ঘুমাই..."] },
  daduSlip: { spicy: ["ও মা গো! কোমর গেল!", "আছাড় খাইলাম রে!", "কলার খোসা ফেলছে কোন হারামজাদা?!"], clean: ["ও মা গো! কোমর গেল!", "আছাড় খাইলাম রে!", "কলার খোসা ফেলছে কেডা?!"] },
  daduPotka: { spicy: ["চালে বোমা মারল কেডা?!", "ইয়া আল্লাহ! কীসের আওয়াজ?!", "আমার টিনের চাল!"] },
  push: { spicy: ["সর শালা!", "ভাগ এইখান থিকা!", "এই গাছ আমার!"], clean: ["সর!", "ভাগ এইখান থিকা!", "এই গাছ আমার!"] },
  slipped: { spicy: ["ও মা গো! আছাড়!", "খোসা ফেলছে কেডা রে?!"] },
  zap: { spicy: ["খা ঢিল!", "নে শালা!", "তোর আম আমার!"], clean: ["খা ঢিল!", "এই নে!", "তোর আম আমার!"] },
  zapped: { spicy: ["ও মা গো!", "ওই! আমার আম!", "কেডা মারল রে?!", "দাঁড়া, দেইখা নিমু!", "কী একটা অবস্থা!"] },
  goose: { spicy: ["প্যাঁক! প্যাঁক!"] },
  pecked: { spicy: ["ও মা! হাঁস!", "ঠোকর দিল রে!"] },
  thief: { spicy: ["তোর আম আমার!", "হে হে হে!", "ধন্যবাদ মামা!", "চুরির উপর বাটপারি!"] },
  run: { spicy: ["মামা পালা!", "খাইছে রে! দাদু উঠছে!", "ভাগ ভাগ ভাগ!", "দৌড় দে!", "মুরুব্বি! মুরুব্বি! উঁহু হু হু!"] },
  brag: { spicy: ["জোস!", "সেই!", "আজকে আম পার্টি!", "প্যারা নাই!", "এই মনে করেন ভাল্লাগে, খুশিতে, ঠ্যালায়!", "প্যারা নাই, চিল!"] },
  bitten: { spicy: ["ও মাগো! কুত্তা!", "আমার প্যান্ট!", "ছাড় ছাড়!"] },
  bark: { spicy: ["ঘেউ ঘেউ!", "ঘেউ!"] },
  // big words in the middle of the screen (things that happen to you)
  pStart: { spicy: ["যা! গাছ ঝাঁকা!"] },
  pWake: { spicy: ["দাদু উইঠা গেছে!"] },
  pCaught: { spicy: ["ধরা খাইছস!", "কট!"], clean: ["ধরা পড়ছিস!", "কট!"] },
  pStash: { spicy: ["জোস!", "সেই!", "অস্থির!", "ফাটায়া দিছস!"] },
  pGolden: { spicy: ["সোনার আম ধরছে!"] },
  pGoldenMine: { spicy: ["সোনার আম! অস্থির!"] },
  pFull: { spicy: ["গামছা ভরা! বাড়ি যা!"] },
  pRobbed: { spicy: ["তোর আম চুরি হইতাছে!"] },
  pHit: { spicy: ["লাগছে!", "টুপ!", "এক ঢিলে আম!"] },
  pMiss: { spicy: ["ফসকাইছে!", "ধুর বাল!", "হয় নাই!"], clean: ["ফসকাইছে!", "ধুর!", "হয় নাই!"] },
  pPushMe: { spicy: ["ধাক্কা খাইছস!"], clean: ["ধাক্কা খাইলি!"] },
  pPush: { spicy: ["দে ধাক্কা!", "সর!"] },
  pSlipDadu: { spicy: ["দাদু চিৎপটাং!", "ধপাস! দাদু শেষ!"] },
  pSlipMe: { spicy: ["আছাড় খাইছস!"], clean: ["আছাড় খাইলি!"] },
  pSlip: { spicy: ["ধপাস! হে হে!"] },
  pDab: { spicy: ["ডাবের পানি! উড়াল দে!"] },
  pPotka: { spicy: ["ধুম! দাদু চালের দিকে দৌড়!"] },
  pPotkaBad: { spicy: ["ধুম! দাদুর ঘুম শেষ!"] },
  pPotkaMeh: { spicy: ["ধুম! দাদু পাত্তা দিল না"] },
  pBuy: { spicy: ["কিনছস!", "পকেটে ভরছস!"], clean: ["কিনলি!", "পকেটে ভরলি!"] },
  pPoor: { spicy: ["টাকা নাই! আম আন!", "ফকির! আগে আম আন!"], clean: ["টাকা নাই! আম আন!"] },
  pLevel2: { spicy: ["দাদু খেইপা গেছে!"] },
  pLevel3: { spicy: ["দাদু আগুন! চটি সাবধান!"] },
  pCool: { spicy: ["দাদু একটু ঠান্ডা"] },
  pSleep: { spicy: ["দাদু আবার ঘুমাইছে"] },
  pRoof: { spicy: ["ঠং! দাদু চালের দিকে গেছে"] },
  pRoofBad: { spicy: ["ঠং! দাদু আরও খেপছে!"] },
  pSandal: { spicy: ["চটি খাইছস!"], clean: ["চটি খাইলি!"] },
  pHide: { spicy: ["চুপ! লুকায়া থাক"] },
  pZapMe: { spicy: ["ঢিল খাইছস!"], clean: ["ঢিল খাইলি!"] },
  pZap: { spicy: ["দে ঢিল!"] },
  pGooseMe: { spicy: ["হাঁসে ঠোকরাইছে!"] },
  pGoose: { spicy: ["তোর হাঁস চোর খেদাইছে!", "হাঁসে দিছে ঠোকর!"] },
  pGooseBack: { spicy: ["চোরের মাল ফেরত!", "আম ফিরা আইছে!"] },
  pThief: { spicy: ["চোর! চোর! তোর ঝুড়িতে!", "ওই! তোর ঝুড়িতে চোর!"] },
  // ---- things that happen during a run
  dadiCall: { spicy: ["ওগো শুনছো! ভাত বাড়ছি, খাইতে আহো!", "কই গেলা? ভাত ঠান্ডা হইয়া যাইতাছে!", "আম পাহারা পরে দিও, আগে খাইয়া যাও!"] },
  daduLunch: { spicy: ["আইতাছি! আইতাছি!", "খাড়াও, আইতাছি!", "ইলিশ রানছো নি?"] },
  daduBack: { spicy: ["পেট ভরছে! এইবার দেখি কোন বান্দর আছে!", "খাইয়া শক্তি হইছে! কই তোরা?"] },
  daduStorm: { spicy: ["ইয়া আল্লাহ! ঝড়!", "আমার লুঙ্গি উইড়া গেল!", "আমার আম সব পইড়া যাইতাছে!"] },
  kidStorm: { spicy: ["ঝড় আইছে! আম কুড়া!", "কালবৈশাখী! আম পড়তাছে!", "আম বৃষ্টি! আম বৃষ্টি!"] },
  hawkerCall: { spicy: ["এই চানাচুর! ঝালমুড়ি! আচার!", "লাগবো নি ডাব? ঢিল? পটকা? অর্ধেক দাম!", "আম থাকলে দে, ভালো দাম দিমু!"] },
  hawkerDeal: { spicy: ["নে, খাঁটি মাল!", "দাম কমাইয়া দিলাম!", "ভালো আম! নে টাকা!"] },
  pStormWarn: { spicy: ["আকাশ কালো! কালবৈশাখী আইতাছে!"] },
  pStorm: { spicy: ["ঝড়! আম পড়তাছে, কুড়া!"] },
  pStormEnd: { spicy: ["ঝড় থামছে"] },
  pRipe: { spicy: ["পাকা গাছ! দাম ডবল!"] },
  pHawker: { spicy: ["ফেরিওয়ালা আইছে!"] },
  pHawkerNear: { spicy: ["অর্ধেক দাম! কিন্না ল!"] },
  pSold: { spicy: ["বেচা শেষ! নগদ টাকা!"] },
  pDadi: { spicy: ["দাদি ডাকতাছে! দাদু খাইতে গেল!"] },
  pDadiEnd: { spicy: ["দাদু খাইয়া ফিরছে! সাবধান!"] },
  pStreak: { spicy: ["টানা ভরা গামছা! দাম বাড়ছে!", "জমছে! দাম বাড়ছে!"] },
  pSpotted: { spicy: ["দেইখা ফেলছে! পালা!"] },
  pLost: { spicy: ["হারায়া ফেলছে! বাঁইচা গেছস"], clean: ["হারায়া ফেলছে! বাঁইচা গেলি"] },
  pNoAim: { spicy: ["সামনে কিছু নাই"] },
  pDaduHit: { spicy: ["দাদুরে ঢিল?! সাহস কত!"] },
  pDogHit: { spicy: ["কুত্তা ভাগছে!"], clean: ["কুকুর ভাগছে!"] },
  pSteal: { spicy: ["চুরির উপর বাটপারি!"] },
  pSafe: { spicy: ["প্যারা নাই!", "বাঁইচা গেছস!"], clean: ["প্যারা নাই!", "বাঁইচা গেলি!"] },
  pBite: { spicy: ["কুত্তায় ধরছে!"], clean: ["কুকুরে ধরছে!"] },
  pTime: { spicy: ["আর ৩০ সেকেন্ড!"] },
  pOver: { spicy: ["খেলা শেষ!"] },
} satisfies Record<string, Group>;

export type LineKey = keyof typeof LINES;
const last = new Map<string, string>();
export const spice = { on: localStorage.getItem("aam.spicy") !== "0" };

/**
 * The lines that are said out loud (the rest are big words on the screen), with who says them and when.
 * The recording page lists exactly these.
 */
export const SPOKEN: { key: LineKey; who: "dadu" | "kid" | "dadi" | "hawker"; when: [string, string] }[] = [
  { key: "daduWake", who: "dadu", when: ["দাদু জাগলে", "Dadu wakes up"] },
  { key: "daduSpot", who: "dadu", when: ["দাদু কাউরে দেখলে", "Dadu spots a kid"] },
  { key: "daduChase", who: "dadu", when: ["দাদু তাড়া করলে", "Dadu is chasing"] },
  { key: "daduCaught", who: "dadu", when: ["দাদু ধরলে", "Dadu catches a kid"] },
  { key: "daduEdge", who: "dadu", when: ["চোর বাগান ছাইড়া পলাইলে", "The kid gets off his land"] },
  { key: "daduLost", who: "dadu", when: ["দাদু হারায়া ফেললে", "Dadu loses the kid"] },
  { key: "daduTired", who: "dadu", when: ["দাদু হাঁপাইলে", "Dadu is out of breath"] },
  { key: "daduLevel2", who: "dadu", when: ["দাদু খেপলে", "Dadu gets angry"] },
  { key: "daduLevel3", who: "dadu", when: ["দাদু আগুন হইলে", "Dadu is furious"] },
  { key: "daduOuch", who: "dadu", when: ["দাদুর গায়ে ঢিল লাগলে", "A stone hits dadu"] },
  { key: "daduRoof", who: "dadu", when: ["চালে ঢিল পড়লে", "A stone lands on the roof"] },
  { key: "daduPotka", who: "dadu", when: ["চালে পটকা ফুটলে", "A firecracker goes off on the roof"] },
  { key: "daduSlip", who: "dadu", when: ["দাদু আছাড় খাইলে", "Dadu slips"] },
  { key: "kidCaught", who: "kid", when: ["ধরা খাইলে", "A kid is caught"] },
  { key: "run", who: "kid", when: ["দাদু জাগলে পোলাপান", "Kids when dadu wakes"] },
  { key: "brag", who: "kid", when: ["আম ঘরে তুললে", "A kid brings mangoes home"] },
  { key: "thief", who: "kid", when: ["অন্যের ঝুড়ি থিকা চুরি করলে", "Stealing from a basket"] },
  { key: "push", who: "kid", when: ["ধাক্কা দিলে", "Shoving somebody"] },
  { key: "zap", who: "kid", when: ["ঢিল মারলে", "Hitting somebody with a stone"] },
  { key: "zapped", who: "kid", when: ["মাইর খাইলে", "Getting hit"] },
  { key: "pecked", who: "kid", when: ["হাঁসে ঠোকরাইলে", "Pecked by the goose"] },
  { key: "bitten", who: "kid", when: ["কুত্তায় ধরলে", "Bitten by the dog"] },
  { key: "slipped", who: "kid", when: ["খোসায় আছাড় খাইলে", "Slipping on a peel"] },
  { key: "kidStorm", who: "kid", when: ["ঝড় উঠলে পোলাপান", "Kids when the storm hits"] },
  { key: "daduStorm", who: "dadu", when: ["ঝড় উঠলে দাদু", "Dadu when the storm hits"] },
  { key: "dadiCall", who: "dadi", when: ["দাদি ভাত খাইতে ডাকলে", "Dadi calls dadu to lunch"] },
  { key: "daduLunch", who: "dadu", when: ["দাদু খাইতে যাওয়ার সময়", "Dadu goes to eat"] },
  { key: "daduBack", who: "dadu", when: ["দাদু খাইয়া ফিরলে", "Dadu is back from lunch"] },
  { key: "hawkerCall", who: "hawker", when: ["ফেরিওয়ালা হাঁক দিলে", "The hawker calls out"] },
  { key: "hawkerDeal", who: "hawker", when: ["ফেরিওয়ালার লগে লেনদেন হইলে", "A deal with the hawker"] },
];

/** A short fixed name for a line, made from its text: the sound file for it is called this. */
export function voiceId(text: string): string {
  let h = 0x811c9dc5;
  for (const ch of new TextEncoder().encode(text.trim())) h = Math.imul(h ^ ch, 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Lines you added yourself on the recording page (kept in this browser), plus any that came with a voice pack. */
const extra: Partial<Record<LineKey, string[]>> = {};
export function addLines(more: Record<string, string[]>): void {
  for (const [k, list] of Object.entries(more)) {
    if (!(k in LINES) || !Array.isArray(list)) continue;
    const key = k as LineKey;
    extra[key] = [...new Set([...(extra[key] ?? []), ...list.filter((s) => typeof s === "string" && s.trim())])];
  }
}
export const ownLines = (): Record<string, string[]> => {
  try {
    return JSON.parse(localStorage.getItem("aam.lines") ?? "{}") ?? {};
  } catch {
    return {};
  }
};
addLines(ownLines());
/** Every line of a group: built in (spicy and clean) and added. */
export function linesOf(key: LineKey): string[] {
  const g: Group = LINES[key];
  return [...new Set([...g.spicy, ...(g.clean ?? []), ...(extra[key] ?? [])])];
}

export function pick(key: LineKey): string {
  const g: Group = LINES[key];
  const list = [...(spice.on ? g.spicy : (g.clean ?? g.spicy)), ...(extra[key] ?? [])];
  let s = list[Math.floor(Math.random() * list.length)];
  if (list.length > 1) while (s === last.get(key)) s = list[Math.floor(Math.random() * list.length)];
  last.set(key, s);
  return s;
}

/** Title on the end screen, from your place (0 = first) and score. */
export function rankTitle(place: number, score: number): string {
  if (score === 0) return "ভদ্র পোলা";
  if (place === 0) return score >= 80 ? "আম চোরের সর্দার" : "পাড়ার ত্রাস";
  return ["", "পাকা চোর", "ছিঁচকে চোর", "নতুন চোর"][place];
}

/** UI labels in Bangla and English. */
const T = {
  tagline: ["দাদু ঘুমায়, আম ডাকে।", "Dadu is asleep. The mangoes are calling."],
  play: ["খেলা শুরু", "Play"],
  how1: ["গাছের গোড়ায় দাঁড়ায়া ঝাঁকা টিপ। যত জোরে টিপবি, তত আম পড়ে।", "Stand at a trunk and tap Shake. The faster you tap, the more mangoes fall."],
  how2: ["বাগানের আম নিলে দাদু খেপে: জাগে, টহল দেয়, শেষে চটি ছোড়ে। ছাইড়া দিলে আবার ঘুমায়।", "Orchard mangoes anger dadu: he wakes, patrols, then throws his sandal. Leave him and he sleeps again."],
  how3: ["ঝুড়িতে আনলেই টাকা। টাকা হইলে বামে হলুদ বোতাম আসে, টিপ দিলে শক্তি বাড়ে। ডানের 🎒 ব্যাগে গুলতি-ডাব-পটকা কিন। সব থাইকা যায়।", "Mangoes in your basket are money. When you can pay for an upgrade a yellow button pops up on the left: tap it. The 🎒 bag on the right sells the gulti, coconut water and firecrackers. Everything stays."],
  howTitle: ["কেমনে খেলে?", "How to play"],
  voices: ["🎙 গলা", "🎙 Voices"],
  tabUps: ["উন্নতি", "Upgrades"],
  tabItems: ["পকেটের জিনিস", "Power-ups"],
  tabLooks: ["সাজ", "Outfits"],
  how4: ["চোখ খোলা রাখ: পাকা গাছের আমে ডবল দাম, কালবৈশাখীতে সব গাছ থিকা আম পড়ে, ফেরিওয়ালার কাছে অর্ধেক দামে মাল আর হাতের আম বেশি দামে বেচা যায়, দাদি ডাকলে দাদু খাইতে যায়। ধরা না খাইয়া টানা ভরা গামছা আনলে দাম বাড়ে 🔥", "Keep your eyes open: the ripe tree pays double, the storm shakes every tree, the hawker sells at half price and pays extra for the mangoes in your hands, and when dadi calls, dadu goes to eat. Full bundles in a row without getting caught pay more 🔥"],
  ripeTag: ["পাকা ×২", "Ripe ×2"],
  evStormWarn: ["ঝড় আইতাছে", "Storm coming"],
  evStorm: ["ঝড়", "Storm"],
  evHawker: ["ফেরিওয়ালা", "Hawker"],
  evLunch: ["দাদু খাইতাছে", "Dadu is eating"],
  secLooks: ["সাজপোশাক · একবার কিনলে সবসময় তোর", "Outfits · buy once, yours for ever"],
  wear: ["পর", "Wear"],
  takeOff: ["খুল", "Take off"],
  wearing: ["পরা আছে", "wearing"],
  lkCap: ["ক্রিকেট ক্যাপ", "Cricket cap"],
  lkCapD: ["রোদে খেলার সবুজ ক্যাপ", "The green cap for playing in the sun"],
  lkLungi: ["লুঙ্গি আর স্যান্ডো গেঞ্জি", "Lungi and sando genji"],
  lkLungiD: ["গরমের দিনের আসল পোশাক", "The real thing for a hot day"],
  lkShades: ["কালা চশমা", "Sunglasses"],
  lkShadesD: ["পাড়ার বড় ভাই ভাব", "Big-brother-of-the-para look"],
  lkPanjabi: ["ঈদের পাঞ্জাবি", "Eid panjabi"],
  lkPanjabiD: ["পাঞ্জাবি, পায়জামা, টুপি। আম চুরি তবু চলবে", "Panjabi, pajama and tupi. The mango stealing goes on"],
  spicy: ["ঝাল", "Spicy"],
  sound: ["শব্দ", "Sound"],
  lang: ["English", "বাংলা"],
  paused: ["একটু থাম", "Paused"],
  resume: ["আবার চল", "Resume"],
  quit: ["বাদ দে", "Quit"],
  over: ["খেলা শেষ!", "Time's up!"],
  again: ["আবার", "Again"],
  share: ["ছবি শেয়ার", "Share"],
  menu: ["মেনু", "Menu"],
  sprint: ["দৌড়", "Run"],
  shake: ["ঝাঁকা", "Shake"],
  push: ["ধাক্কা", "Shove"],
  heat0: ["দাদু ঘুমায় 😴", "Dadu sleeps 😴"],
  heat1: ["দাদু জাগছে!", "Dadu is up!"],
  heat2: ["দাদু খেপছে!!", "Dadu is angry!!"],
  heat3: ["দাদু আগুন!!!", "Dadu is furious!!!"],
  best: ["সেরা স্কোর", "Best"],
  book: ["আমের খাতা", "Mango book"],
  lost: ["দাদু নিছে", "Dadu took"],
  stolen: ["চুরি করছস", "You stole"],
  shaken: ["আম পাড়ছস", "Shaken down"],
  you: ["তুই", "You"],
  newBest: ["নতুন রেকর্ড!", "New best!"],
  shop: ["দোকান", "Shop"],
  youHave: ["তোর আছে", "You have"],
  taka: ["টাকা", "taka"],
  earned: ["কামাই", "Earned"],
  back: ["ফিরা যা", "Back"],
  full: ["ফুল", "Max"],
  dog: ["কুত্তা", "Dog"],
  dadu: ["দাদু", "Dadu"],
  roof: ["টিনের চাল", "Tin roof"],
  tipTree: ["আম গাছের গোড়ায় যা 🌳", "Walk up to a mango tree 🌳"],
  tipShake: ["ঝাঁকা টিপ! টিপ! টিপ!", "Tap Shake! Tap! Tap!"],
  tipBuy: ["টাকা হইছে! বামের হলুদ বোতামে টিপ দে, শক্তি বাড়ব 💪", "You have money! Tap the yellow button on the left to upgrade 💪"],
  secItems: ["পকেটের জিনিস · খরচ হয়", "Power-ups · used up"],
  secUps: ["পাকা উন্নতি · সবসময় থাকে", "Upgrades · kept for ever"],
  have: ["আছে", "have"],
  itStones: ["গুলতি", "Gulti"],
  itStonesD: ["৫টা গুলি। দূর থিকা আম পাড়, চোরের হাত থিকা আম ফালা, কুত্তা খেদা", "5 stones. Knock mangoes down from far away, make rivals drop theirs, scare the dog"],
  itDab: ["ডাবের পানি", "Coconut water"],
  itDabD: ["১০ সেকেন্ড হাওয়ার বেগে দৌড়, হাঁপাস না", "10 seconds of running like the wind, no tiring"],
  itPotka: ["পটকা", "Firecracker"],
  itPotkaD: ["টিনের চালে ফুটে। দাদু তাড়া ছাইড়া দেখতে দৌড়ায়", "Bangs on the tin roof. Dadu drops the chase and runs to look"],
  itPeel: ["কলার খোসা", "Banana peel"],
  itPeelD: ["পিছনে ফেল। দাদু পা দিলেই চিৎপটাং", "Drop it behind you. Dadu steps on it and goes flying"],
  tipHome: ["আম লইয়া ঝুড়িতে যা 🏠", "Carry the mangoes to your basket 🏠"],
  upShake: ["শক্ত হাত", "Strong hands"],
  upShakeD: ["গাছ জোরে ঝাঁকাস, আম তাড়াতাড়ি পড়ে", "Shake harder, mangoes fall faster"],
  upGamcha: ["বড় গামছা", "Bigger gamcha"],
  upGamchaD: ["আরও একটা আম বেশি ধরে", "Carry one more mango"],
  upLegs: ["জোর পা", "Fast legs"],
  upLegsD: ["একটু জোরে দৌড়াস", "Run a little faster"],
  upDom: ["লম্বা দম", "Long breath"],
  upDomD: ["বেশিক্ষণ দৌড়াইতে পারস", "Sprint for longer"],
  upGoose: ["পাহারাদার হাঁস", "Guard goose"],
  upGooseD: ["চোরকে ঠোকর দেয়, আম ফেরত আনে। ১: হাঁস · ২: রাগী হাঁস · ৩: দুইটা হাঁস · ৪: রাজহাঁস, কেউ কিছু নিতে পারে না", "Pecks thieves and brings the mangoes back. 1: goose · 2: angry goose · 3: two geese · 4: swan king, nobody can take anything"],
  keys: ["WASD = হাঁটা · Space = ঝাঁকা, ধাক্কা · Shift = দৌড় · 1-4 = জিনিস · 5-9 = শক্তি বাড়া · B = দোকান", "WASD = move · Space = shake, shove · Shift = run · 1-4 = power-ups · 5-9 = upgrades · B = shop"],
} as const;
export type TKey = keyof typeof T;
export const lang = { en: localStorage.getItem("aam.lang") === "en" };
export const t = (k: TKey): string => T[k][lang.en ? 1 : 0];

const DIGITS = "০১২৩৪৫৬৭৮৯";
/** Numbers in Bangla digits (or plain when English is on). */
export const num = (n: number | string): string => (lang.en ? String(n) : String(n).replace(/\d/g, (d) => DIGITS[+d]));
