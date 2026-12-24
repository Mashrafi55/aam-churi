// Turns a voice pack exported from the recording page into files the game ships with.
// usage: node tools/voicepack.mjs ~/Downloads/aam-voice-pack.json
// Needs ffmpeg. Each recording becomes packages/client/public/voice/<id>.mp3 (silence trimmed, loudness evened out)
// and is listed in voice.json as recorded by a person, so it wins over any computer-made clip for that line.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const file = process.argv[2];
if (!file) {
  console.error("usage: node tools/voicepack.mjs <aam-voice-pack.json>");
  process.exit(1);
}
const dir = fileURLToPath(new URL("../packages/client/public/voice/", import.meta.url));
const listPath = join(dir, "voice.json");
const list = existsSync(listPath) ? JSON.parse(readFileSync(listPath, "utf8")) : {};
list.clips ??= {};
list.lines ??= {};
const pack = JSON.parse(readFileSync(file, "utf8"));
const tmp = mkdtempSync(join(tmpdir(), "aam-voice-"));
let n = 0;
for (const c of pack.clips ?? []) {
  if (!/^[0-9a-f]{8}$/.test(c.id)) continue;
  const src = join(tmp, c.id);
  writeFileSync(src, Buffer.from(c.b64, "base64"));
  const trim = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse";
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", "44100", "-af", `${trim},loudnorm=I=-16:TP=-1.5`, "-b:a", "64k", join(dir, `${c.id}.mp3`)]);
  list.clips[c.id] = { f: `${c.id}.mp3`, by: "me" };
  n++;
  console.log(`${c.id}  ${c.text}`);
}
for (const [key, lines] of Object.entries(pack.lines ?? {})) list.lines[key] = [...new Set([...(list.lines[key] ?? []), ...lines])];
writeFileSync(listPath, JSON.stringify(list, null, 1) + "\n");
rmSync(tmp, { recursive: true, force: true });
console.log(`${n} recordings added to ${dir}`);
