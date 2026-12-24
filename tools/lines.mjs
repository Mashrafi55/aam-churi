// Prints every spoken line of the game as JSON: [{ id, key, who, text }]. Used by art/make_voices.py.
// usage: node tools/lines.mjs > art/out/spoken.json
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

globalThis.localStorage = { getItem: () => null, setItem: () => undefined };
const entry = fileURLToPath(new URL("../packages/client/src/lines.bn.ts", import.meta.url));
const out = await build({ entryPoints: [entry], bundle: true, format: "esm", write: false, logLevel: "error" });
const mod = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const seen = new Set();
const list = [];
for (const g of mod.SPOKEN) {
  for (const text of mod.linesOf(g.key)) {
    const id = mod.voiceId(text);
    if (seen.has(id)) continue;
    seen.add(id);
    list.push({ id, key: g.key, who: g.who, text });
  }
}
console.log(JSON.stringify(list, null, 1));
