import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { P, addOutlineNormals, bake, cyl, tube, xf, type G } from "./toon";

/**
 * The seven mangoes. Each kind has its own shape and its own colours painted into the model:
 * a shoulder colour at the stem, a belly colour, a tip colour, a blush on one cheek and a small shine.
 */
export interface MangoLook {
  c: string; // one flat colour, for the mini-map and small effects
  r: number; // half its width, in metres (drawn bigger than life so it reads from far away)
  len: number; // how long it is compared with its width
  flat: number; // 1 = round like a ball, less = flatter
  lean: number; // how far the tip hooks to one side
  top: string;
  mid: string;
  bot: string;
  blush: string;
  blushAmt: number;
}
export const MANGO_LOOK: MangoLook[] = [
  // Guti: small, round, hard and green
  { c: "#7fbf3f", r: 0.07, len: 1.12, flat: 0.88, lean: 0.1, top: "#4a962c", mid: "#7dbd3c", bot: "#a9d657", blush: "#cfdc55", blushAmt: 0.3 },
  // Langra: stays green even when ripe, oval
  { c: "#a5cf4e", r: 0.082, len: 1.28, flat: 0.82, lean: 0.17, top: "#62a636", mid: "#a2cc4a", bot: "#d9e067", blush: "#e8e26a", blushAmt: 0.45 },
  // Fazli: big and long, pale green going yellow
  { c: "#d4d455", r: 0.088, len: 1.5, flat: 0.8, lean: 0.21, top: "#8fbb42", mid: "#d2d353", bot: "#f2de5e", blush: "#f4c648", blushAmt: 0.5 },
  // Himsagar: golden yellow with round shoulders
  { c: "#f6bf2e", r: 0.086, len: 1.22, flat: 0.85, lean: 0.14, top: "#f2a224", mid: "#fac633", bot: "#cdd551", blush: "#ee7f27", blushAmt: 0.6 },
  // Amrapali: small, deep orange with a red cheek
  { c: "#f28a35", r: 0.076, len: 1.34, flat: 0.82, lean: 0.2, top: "#e44e2b", mid: "#f6943a", bot: "#f8c644", blush: "#d6352a", blushAmt: 0.8 },
  // Haribhanga: very big and round, dark green with a yellow tip
  { c: "#5c9a36", r: 0.108, len: 1.1, flat: 0.9, lean: 0.1, top: "#3a7a2a", mid: "#5a9835", bot: "#cbd150", blush: "#94bb40", blushAmt: 0.35 },
  // the golden mango
  { c: "#ffd21e", r: 0.104, len: 1.3, flat: 0.84, lean: 0.18, top: "#ffae00", mid: "#ffd21e", bot: "#fff29a", blush: "#ff9200", blushAmt: 0.55 },
];
/** Distance from a mango's middle to its stem end. */
export const mangoHalf = (type: number): number => MANGO_LOOK[type].r * MANGO_LOOK[type].len;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** One mango, standing stem-up with its middle at the origin. */
export function mangoGeo(type: number): G {
  const L = MANGO_LOOK[type];
  let g: G = new THREE.SphereGeometry(1, 24, 18);
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  g = mergeVertices(g); // close the seam so the shading has no crease
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(L.top);
  const mid = new THREE.Color(L.mid);
  const bot = new THREE.Color(L.bot);
  const blush = new THREE.Color(L.blush);
  const shine = new THREE.Color("#fffdf0");
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  const cheek = new THREE.Vector3(0.75, 0.3, 0.6).normalize();
  const light = new THREE.Vector3(-0.42, 0.52, 0.74).normalize();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const v = pos.getY(i); // -1 at the tip .. 1 at the stem
    const z = pos.getZ(i);
    n.set(x, v, z);
    // paint
    if (v > 0) c.copy(mid).lerp(top, smooth(0.05, 0.9, v));
    else c.copy(mid).lerp(bot, smooth(0.05, 0.95, -v));
    c.lerp(blush, L.blushAmt * smooth(0.2, 0.95, n.dot(cheek)));
    c.lerp(shine, 0.75 * smooth(0.915, 0.965, n.dot(light)));
    col.set([c.r, c.g, c.b], i * 3);
    // shape: full shoulders, a narrower tip that hooks to one side, a small beak on the belly
    const f = v > 0 ? 1 + 0.1 * v - 0.06 * v * v : 1 - 0.2 * v * v;
    let px = x * f + L.lean * (v < 0 ? v * v : -0.3 * v * v);
    if (v < -0.3 && v > -0.9 && x > 0) px += 0.09 * Math.sin(((v + 0.9) / 0.6) * Math.PI) * x;
    // a dimple where the stem goes in
    const dip = v > 0.9 ? (v - 0.9) * 0.9 : 0;
    pos.setXYZ(i, px * L.r, (v - dip) * L.len * L.r, z * f * L.flat * L.r);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const nub = bake([P(cyl(0.009, 0.012, 0.035, { p: [-0.3 * L.lean * L.r, L.len * L.r * 0.93 + 0.01, 0] }, 7), "#5d4526")], false);
  return addOutlineNormals(mergeGeometries([g.toNonIndexed(), nub])!);
}

/** The stalk a mango hangs from (0.5 m long, hanging down from the origin) with a few long leaves at the top. */
export const STALK_LEN = 0.5;
export function stalkGeo(): G {
  const leaf = (rx: number, ry: number, len: number, col: string, col2: string): ReturnType<typeof P> => {
    // a long pointed blade, drooping
    const g = new THREE.SphereGeometry(1, 8, 6);
    xf(g, { s: [0.042, 0.007, len / 2], p: [0, 0, len / 2] });
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) - Math.pow(pos.getZ(i) / len, 2) * len * 0.5); // droop
    g.computeVertexNormals();
    xf(g, { r: [rx, ry, 0], p: [0, -0.01, 0] });
    return P(g, col, col2);
  };
  return bake([
    P(tube([[0, 0.05, 0], [0.012, -STALK_LEN * 0.45, 0.008], [0, -STALK_LEN, 0]], 0.011, 0.008, 5, 5), "#8a9a3e", "#6b5a2a"),
    leaf(0.5, 0.3, 0.24, "#2c6b26", "#4f9c35"),
    leaf(0.7, 2.5, 0.2, "#2f7029", "#58a637"),
    leaf(0.4, 4.4, 0.26, "#2a6626", "#4a9532"),
  ]);
}

/** A banana peel lying on the ground. */
export function peelGeo(): G {
  const parts = [P(cyl(0.012, 0.016, 0.05, { p: [0, 0.07, 0] }, 6), "#6b5a2a")];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const g = new THREE.SphereGeometry(1, 8, 6);
    xf(g, { s: [0.035, 0.012, 0.075], p: [0, 0, 0.075] });
    const pos = g.attributes.position;
    for (let j = 0; j < pos.count; j++) pos.setY(j, 0.06 - Math.pow(pos.getZ(j) / 0.15, 1.6) * 0.055);
    g.computeVertexNormals();
    xf(g, { r: [0, a, 0] });
    parts.push(P(g, "#f6d32d", "#fbe36a"));
  }
  return bake(parts);
}
