import { rng } from "@aam/engine";
import { LAYOUT } from "@aam/game";
import * as THREE from "three";
import { P, VERT2, bake, ball, blob, box, canvasTex, cone, cyl, ghostly, made, toon, toonMat, tube, xf, type G, type Part } from "./toon";
import { KID_COLORS, S } from "./view";

/** Everything that stands still: the ground, mango trees, dadu's house, fences, pond, hideouts and the far background. */

const W = LAYOUT.w * S;
const H = LAYOUT.h * S;
export const SKY_TOP = "#4fa9ee";
export const SKY_LOW = "#d3ecf7";

function nearPath(x: number, y: number, d: number): boolean {
  for (const path of LAYOUT.paths) {
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, ay] = path[i];
      const [bx, by] = path[i + 1];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      if (Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) < d) return true;
    }
  }
  return false;
}
/** Bare ground (no grass tufts here)? */
function bare(x: number, y: number): boolean {
  const { yard, house, pond } = LAYOUT;
  if (x > yard.x - 10 && x < yard.x + yard.w + 10 && y > house.y - 20 && y < yard.y + yard.h + 10) return true;
  if (((x - pond.x) / (pond.rx + 30)) ** 2 + ((y - pond.y) / (pond.ry + 30)) ** 2 < 1) return true;
  if (LAYOUT.hideouts.some((h) => Math.hypot(h.x - x, h.y - y) < 95)) return true;
  if (LAYOUT.haystacks.some((h) => Math.hypot(h.x - x, h.y - y) < 95)) return true;
  return nearPath(x, y, 34);
}

// ------------------------------------------------------------------ ground
function buildGround(): THREE.Group {
  const g = new THREE.Group();
  const N = 2048;
  const k = N / LAYOUT.w;
  const r = rng(7);
  const paint = canvasTex(N, N, (x) => {
    x.fillStyle = "#7cb646";
    x.fillRect(0, 0, N, N);
    const spot = (cx: number, cy: number, rad: number, col: string): void => {
      const gr = x.createRadialGradient(cx, cy, rad * 0.15, cx, cy, rad);
      gr.addColorStop(0, col);
      gr.addColorStop(1, col.replace(/[\d.]+\)$/, "0)"));
      x.fillStyle = gr;
      x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    };
    for (let i = 0; i < 420; i++) spot(r() * N, r() * N, 40 + r() * 130, r() < 0.5 ? "rgba(150,205,90,0.35)" : "rgba(84,150,58,0.35)");
    // the orchard floor is shadier and scattered with dry leaves
    const o = LAYOUT.orchard;
    x.fillStyle = "rgba(70,120,50,0.28)";
    x.beginPath();
    x.roundRect(o.x * k, o.y * k, o.w * k, o.h * k, 40);
    x.fill();
    // packed-earth yard in front of the house
    const y = LAYOUT.yard;
    x.lineJoin = x.lineCap = "round";
    const dirt = (alpha: number, grow: number, col: string): void => {
      x.strokeStyle = x.fillStyle = col;
      x.globalAlpha = alpha;
      x.lineWidth = grow * k;
      x.beginPath();
      x.roundRect(y.x * k, (LAYOUT.house.y + 20) * k, y.w * k, (y.y + y.h - LAYOUT.house.y - 20) * k, 60 * k);
      x.fill();
      x.stroke();
      for (const path of LAYOUT.paths) {
        x.lineWidth = (38 + grow) * k;
        x.beginPath();
        path.forEach(([px, py], i) => (i ? x.lineTo(px * k, py * k) : x.moveTo(px * k, py * k)));
        x.stroke();
      }
      for (const h of LAYOUT.hideouts) (x.beginPath(), x.arc(h.x * k, h.y * k, (70 + grow / 2) * k, 0, 7), x.fill());
      for (const t of LAYOUT.trees) (x.beginPath(), x.arc(t.x * k, t.y * k, (22 + grow / 3) * k, 0, 7), x.fill());
      for (const h of LAYOUT.haystacks) (x.beginPath(), x.arc(h.x * k, h.y * k, (86 + grow / 2) * k, 0, 7), x.fill());
      x.globalAlpha = 1;
    };
    dirt(0.3, 40, "#a98a52");
    dirt(0.55, 18, "#c9a66a");
    dirt(1, 0, "#dcbc82");
    for (let i = 0; i < 900; i++) {
      // pebbles and dry leaves
      const px = r() * N;
      const py = r() * N;
      x.fillStyle = r() < 0.5 ? "rgba(120,90,50,0.35)" : "rgba(200,170,90,0.4)";
      x.beginPath();
      x.ellipse(px, py, 2 + r() * 4, 1.5 + r() * 2, r() * 3, 0, 7);
      x.fill();
    }
    // muddy bank round the pond
    const p = LAYOUT.pond;
    for (const [grow, col] of [[34, "rgba(120,100,60,0.5)"], [18, "#8f7a4a"]] as const) {
      x.fillStyle = col;
      x.beginPath();
      x.ellipse(p.x * k, p.y * k, (p.rx + grow) * k, (p.ry + grow) * k, 0, 0, 7);
      x.fill();
    }
  });
  const detail = canvasTex(128, 128, (x) => {
    x.fillStyle = "#ececec";
    x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 700; i++) {
      const v = 200 + Math.floor(r() * 55);
      x.strokeStyle = `rgb(${v},${v},${v})`;
      x.lineWidth = 1.5;
      const px = r() * 128;
      const py = r() * 128;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + (r() - 0.5) * 5, py - 3 - r() * 5);
      x.stroke();
    }
  }, true);
  detail.colorSpace = THREE.NoColorSpace;
  const mat = toonMat({ map: paint });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: detail };
    sh.fragmentShader = "uniform sampler2D uDetail;\n" + sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= texture2D(uDetail, vMapUv * 46.0).rgb * 1.08;");
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(W / 2, 0, H / 2);
  floor.receiveShadow = true;
  g.add(floor);
  // the fields beyond the para
  const fields = canvasTex(512, 512, (x) => {
    const cols = ["#8cc152", "#a4cf5a", "#c9d46a", "#79b548", "#b7cc58", "#93c75a"];
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        x.fillStyle = cols[Math.floor(r() * cols.length)];
        x.fillRect(i * 86, j * 86, 86, 86);
      }
    }
    x.strokeStyle = "#6d9a40";
    x.lineWidth = 5;
    for (let i = 0; i <= 6; i++) (x.strokeRect(i * 86, 0, 0, 512), x.strokeRect(0, i * 86, 512, 0));
  }, true);
  fields.repeat.set(5, 5);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), toonMat({ map: fields }));
  far.rotation.x = -Math.PI / 2;
  far.position.set(W / 2, -0.03, H / 2);
  g.add(far);
  return g;
}

// ------------------------------------------------------------------ grass and flowers
function buildGrass(): THREE.Object3D {
  const g = new THREE.Group();
  const r = rng(11);
  const blade = (rot: number, lean: number, h: number): G => {
    const b = new THREE.BufferGeometry();
    b.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.03, 0, 0, 0.03, 0, 0, lean, h, 0]), 3));
    b.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    return xf(b, { r: [0, rot, 0] });
  };
  const tuft = bake([P(blade(0, 0.05, 0.22), "#5a9a34", "#9bd05a"), P(blade(1.1, -0.06, 0.18), "#5a9a34", "#9bd05a"), P(blade(2.2, 0.03, 0.25), "#5a9a34", "#a8d862"), P(blade(3.4, -0.04, 0.16), "#5a9a34", "#9bd05a")], false);
  const n = 2600;
  const mesh = new THREE.InstancedMesh(tuft, VERT2, n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  let i = 0;
  while (i < n) {
    const x = r() * LAYOUT.w;
    const y = r() * LAYOUT.h;
    if (bare(x, y)) continue;
    const sc = 0.7 + r() * 0.9;
    m.compose(new THREE.Vector3(x * S, 0, y * S), q.setFromEuler(new THREE.Euler(0, r() * 6.3, 0)), new THREE.Vector3(sc, sc * (0.7 + r() * 0.7), sc));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.setHSL(0.26 + r() * 0.06, 0.55, 0.5 + r() * 0.2));
    i++;
  }
  g.add(mesh);
  const flower = bake([P(ball(0.035, { p: [0, 0.13, 0] }, 6), "#ffffff"), P(cyl(0.006, 0.006, 0.13, { p: [0, 0.065, 0] }, 4), "#9ad06a")], false);
  const fl = new THREE.InstancedMesh(flower, VERT2, 160);
  const cols = ["#ffffff", "#ffe14d", "#ff9ec4", "#ffb347"];
  for (let j = 0; j < 160; ) {
    const x = r() * LAYOUT.w;
    const y = r() * LAYOUT.h;
    if (bare(x, y)) continue;
    m.compose(new THREE.Vector3(x * S, 0, y * S), q.identity(), new THREE.Vector3(1, 0.8 + r() * 0.8, 1));
    fl.setMatrixAt(j, m);
    fl.setColorAt(j, col.set(cols[Math.floor(r() * cols.length)]));
    j++;
  }
  g.add(fl);
  return g;
}

// ------------------------------------------------------------------ mango trees
function lumpy(g: G, amount: number, seed: number): G {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    const n = Math.sin(x * 3.1 + seed) * Math.sin(y * 3.7 + seed * 1.7) * Math.sin(z * 2.9 + seed * 0.6);
    const k = 1 + (n * amount) / l;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  return g;
}

interface TreeGeo {
  trunk: G;
  canopy: G;
}
function treeGeo(look: number): TreeGeo {
  const r = rng(40 + look * 13);
  const bark = "#6f4a2a";
  const bark2 = "#94683c";
  const bend = look ? -0.1 : 0.08;
  const trunk: Part[] = [
    P(tube([[0, 0, 0], [bend * 0.5, 0.8, 0.03], [bend, 1.6, -0.02], [bend * 0.4, 2.3, 0.03], [0, 2.9, 0]], 0.3, 0.18, 9, 12), bark, bark2),
    P(cyl(0.29, 0.45, 0.4, { p: [0, 0.18, 0] }, 9), bark),
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r() * 0.8 + look;
    const len = 0.8 + r() * 0.3;
    trunk.push(P(tube([[0, 2.0 + i * 0.1, 0], [Math.cos(a) * len * 0.5, 2.55 + r() * 0.15, Math.sin(a) * len * 0.5], [Math.cos(a) * len, 2.95 + r() * 0.2, Math.sin(a) * len]], 0.12, 0.05, 6, 6), bark, bark2));
  }
  const leaf: [string, string][] = [
    ["#2f6f27", "#58a637"],
    ["#35782a", "#66b23c"],
    ["#2a6a2a", "#4f9c35"],
  ];
  // a compact round top: seen from above, a big spreading one would hide the whole orchard floor
  const canopy: Part[] = [];
  const add = (x: number, y: number, z: number, rad: number, flat: number): void => {
    const c = leaf[Math.floor(r() * leaf.length)];
    canopy.push(P(lumpy(blob(rad, { s: [1, flat, 1] }, 2), 0.12, r() * 9), c[0], c[1]));
    xf(canopy[canopy.length - 1].g, { p: [x, y, z] });
  };
  add(0, 3.5, 0, 1.2, 0.8);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + look * 0.5;
    const d = 0.7 + r() * 0.15;
    add(Math.cos(a) * d, 3.2 + r() * 0.25, Math.sin(a) * d, 0.66 + r() * 0.14, 0.76);
  }
  add(0.15, 4.2, -0.1, 0.8, 0.72);
  return { trunk: bake(trunk), canopy: bake(canopy) };
}

/** Middle and size of a tree top (for a tree of scale 1), used to tell when it hides somebody from the camera. */
export const CROWN = { y: 3.5, r: 1.6 };
export interface TreeView {
  group: THREE.Group;
  canopy: THREE.Mesh;
  scale: number;
  alpha: number; // how solid the leaves are right now (they fade when somebody is behind them)
  /** Where each mango's stalk is tied to the tree (metres, world). The last one is the golden mango's place. */
  hang: THREE.Vector3[];
  /** How long each stalk is, in metres. */
  stalk: number[];
}

function buildTrees(): { group: THREE.Group; trees: TreeView[] } {
  const group = new THREE.Group();
  const geos = [treeGeo(0), treeGeo(1)];
  const r = rng(3);
  const trees = LAYOUT.trees.map((t) => {
    const g = new THREE.Group();
    g.position.set(t.x * S, 0, t.y * S);
    const rot = r() * 6.28;
    const sc = 0.94 + r() * 0.14;
    const geo = geos[t.look];
    const trunk = toon(geo.trunk, 0.03);
    const canopy = ghostly(geo.canopy, 0.04);
    trunk.receiveShadow = true;
    trunk.rotation.y = canopy.rotation.y = rot;
    trunk.scale.setScalar(sc);
    canopy.scale.setScalar(sc);
    g.add(trunk, canopy);
    group.add(g);
    // the mangoes dangle in a row under the front edge of the leaves (the side the camera sees)
    const hang: THREE.Vector3[] = [];
    const stalk: number[] = [];
    const fan = [-75, -45, -16, 16, 45, 75];
    for (let i = 0; i < 7; i++) {
      const a = (((i === 6 ? 0 : fan[i]) + (r() - 0.5) * 9) * Math.PI) / 180; // 0 = straight towards the camera
      const d = (i === 6 ? 1.5 : i % 2 ? 1.42 : 1.3) * sc;
      hang.push(new THREE.Vector3(t.x * S + Math.sin(a) * d, (i === 6 ? 2.9 : 2.95) * sc, t.y * S + Math.cos(a) * d));
      stalk.push(i === 6 ? 0.5 : (i % 2 ? 0.44 : 0.3) + r() * 0.08);
    }
    return { group: g, canopy, scale: sc, alpha: 1, hang, stalk };
  });
  return { group, trees };
}

// ------------------------------------------------------------------ the house, bed, well
function tinTex(): THREE.CanvasTexture {
  const r = rng(5);
  return canvasTex(256, 256, (x) => {
    x.fillStyle = "#aab6be";
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 16) {
      x.fillStyle = "rgba(255,255,255,0.35)";
      x.fillRect(i, 0, 5, 256);
      x.fillStyle = "rgba(40,60,80,0.3)";
      x.fillRect(i + 9, 0, 5, 256);
    }
    for (let i = 0; i < 26; i++) {
      // rust
      x.fillStyle = `rgba(${150 + r() * 40},${70 + r() * 30},30,${0.25 + r() * 0.3})`;
      x.beginPath();
      x.ellipse(r() * 256, r() * 256, 6 + r() * 22, 10 + r() * 40, 0, 0, 7);
      x.fill();
    }
  }, true);
}

function buildHouse(): THREE.Group {
  const h = LAYOUT.house;
  const g = new THREE.Group();
  const w = h.w * S;
  const d = h.h * S;
  g.position.set((h.x + h.w / 2) * S, 0, (h.y + h.h / 2) * S);
  const wall = "#ead9ae";
  const mud = "#c39a62";
  const wood = "#6a4a2c";
  const green = "#3f8f6a";
  const front = d / 2 + 0.012;
  const gable = (x: number): G => {
    const sh = new THREE.Shape();
    sh.moveTo(-d / 2, 0);
    sh.lineTo(d / 2, 0);
    sh.lineTo(0, 0.62);
    sh.closePath();
    return xf(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }), { p: [x, 2.15, 0], r: [0, Math.PI / 2, 0] });
  };
  const body = made(
    [
      P(box(w + 0.35, 0.26, d + 0.35, { p: [0, 0.13, 0] }, 0.05), "#a98458"),
      P(box(w, 1.9, d, { p: [0, 1.2, 0] }, 0.03), wall),
      P(box(w + 0.03, 0.55, d + 0.03, { p: [0, 0.53, 0] }, 0.03), mud),
      P(gable(-w / 2), wall),
      P(gable(w / 2 - 0.06), wall),
      // door, with a frame, two leaves and a latch
      P(box(0.92, 1.56, 0.07, { p: [0, 1.03, front] }, 0.02), wood),
      P(box(0.37, 1.4, 0.05, { p: [-0.2, 1.0, front + 0.03] }, 0.015), green),
      P(box(0.37, 1.4, 0.05, { p: [0.2, 1.0, front + 0.03] }, 0.015), green),
      P(ball(0.035, { p: [0.05, 1.0, front + 0.07] }), "#d9b24a"),
      P(box(1.2, 0.14, 0.42, { p: [0, 0.2, front + 0.2] }, 0.03), "#b99468"),
      // two shuttered windows
      ...[-1, 1].flatMap((s) => [
        P(box(0.78, 0.74, 0.07, { p: [s * 1.55, 1.42, front] }, 0.02), wood),
        P(box(0.3, 0.58, 0.05, { p: [s * 1.55 - 0.165, 1.42, front + 0.03] }, 0.012), "#3b6a9a"),
        P(box(0.3, 0.58, 0.05, { p: [s * 1.55 + 0.165, 1.42, front + 0.03] }, 0.012), "#3b6a9a"),
      ]),
      // clay pots by the wall
      P(ball(0.2, { p: [w / 2 - 0.3, 0.42, front + 0.25], s: [1, 0.9, 1] }), "#b5562f"),
      P(cyl(0.09, 0.07, 0.08, { p: [w / 2 - 0.3, 0.62, front + 0.25] }), "#9c4526"),
      P(ball(0.15, { p: [w / 2 - 0.68, 0.38, front + 0.3], s: [1, 0.9, 1] }), "#c2633a"),
      P(cyl(0.07, 0.055, 0.06, { p: [w / 2 - 0.68, 0.53, front + 0.3] }), "#9c4526"),
    ],
    0.022,
  );
  body.receiveShadow = true;
  g.add(body);
  // the tin roof: two rusty corrugated sheets
  const tin = tinTex();
  tin.repeat.set(5, 1);
  const tm = toonMat({ map: tin, side: THREE.DoubleSide });
  const slope = Math.atan2(0.62, d / 2);
  const len = Math.hypot(0.62, d / 2) + 0.5;
  for (const s of [1, -1]) {
    const sheet = toon(new THREE.BoxGeometry(w + 0.8, 0.045, len), 0.022, tm);
    sheet.rotation.x = s * slope;
    sheet.position.set(0, 2.15 + 0.31 - Math.sin(slope) * 0.25 + 0.05, s * (d / 4 + Math.cos(slope) * 0.25));
    sheet.receiveShadow = true;
    g.add(sheet);
  }
  g.add(made([P(cyl(0.06, 0.06, w + 0.86, { p: [0, 2.83, 0], r: [0, 0, Math.PI / 2] }, 8), "#8f9aa2")], 0.02));
  return g;
}

function buildChouki(): THREE.Mesh {
  const c = LAYOUT.chouki;
  const legs = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => P(cyl(0.045, 0.04, 0.42, { p: [sx * 0.86, 0.21, sz * 0.36] }, 8), "#5a3c22")));
  const m = made(
    [
      ...legs,
      P(box(1.92, 0.09, 0.9, { p: [0, 0.42, 0] }, 0.02), "#7a5230"),
      P(box(1.84, 0.03, 0.84, { p: [0, 0.475, 0] }, 0.012), "#e6d7a0"), // woven mat
      P(box(0.34, 0.13, 0.6, { p: [-0.72, 0.54, 0] }, 0.06), "#f1ede2"), // pillow
      P(box(0.345, 0.135, 0.12, { p: [-0.72, 0.54, 0.18] }, 0.06), "#c9453a"),
    ],
    0.016,
  );
  m.position.set(c.x * S, 0, (c.y - 2) * S);
  m.receiveShadow = true;
  return m;
}

function buildWell(): THREE.Mesh {
  const w = LAYOUT.well;
  const ring = new THREE.LatheGeometry([new THREE.Vector2(0.3, 0), new THREE.Vector2(0.48, 0), new THREE.Vector2(0.47, 0.62), new THREE.Vector2(0.33, 0.62), new THREE.Vector2(0.33, 0.2)], 18);
  const m = made(
    [
      P(ring, "#a39a8c", "#c3bbb0"),
      P(cyl(0.33, 0.33, 0.02, { p: [0, 0.34, 0] }, 16), "#1f4a5e"),
      P(cyl(0.04, 0.045, 1.5, { p: [-0.5, 0.75, 0] }, 8), "#6a4a2c"),
      P(cyl(0.04, 0.045, 1.5, { p: [0.5, 0.75, 0] }, 8), "#6a4a2c"),
      P(cyl(0.035, 0.035, 1.2, { p: [0, 1.45, 0], r: [0, 0, Math.PI / 2] }, 8), "#6a4a2c"),
      P(cyl(0.012, 0.012, 0.6, { p: [0.08, 1.15, 0] }, 5), "#d8c9a0"),
      P(cyl(0.11, 0.085, 0.17, { p: [0.08, 0.8, 0] }, 12), "#8c9299"),
    ],
    0.018,
  );
  m.position.set(w.x * S, 0, w.y * S);
  m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ fence, bushes, bananas, hay
function buildFences(): THREE.Object3D {
  const L = LAYOUT.seg * S;
  const bamboo = "#c9a55a";
  const dark = "#a07e3c";
  const r = rng(21);
  const parts: Part[] = [P(cyl(0.045, 0.05, 1.22, { p: [0, 0.61, 0] }, 7), dark), P(cyl(0.028, 0.028, L, { p: [L / 2, 0.36, 0], r: [0, 0, Math.PI / 2] }, 6), bamboo), P(cyl(0.028, 0.028, L, { p: [L / 2, 0.92, 0], r: [0, 0, Math.PI / 2] }, 6), bamboo)];
  for (let i = 0; i < 6; i++) parts.push(P(cyl(0.02, 0.024, 1.02 + r() * 0.12, { p: [0.14 + i * 0.2, 0.54, 0.03 * (i % 2 ? 1 : -1)], r: [0, 0, (r() - 0.5) * 0.14] }, 5), i % 2 ? bamboo : "#d8b76a"));
  const geo = bake(parts);
  const n = LAYOUT.fences.length;
  const mesh = new THREE.InstancedMesh(geo, toonMat({ vertexColors: true }), n);
  const ink = new THREE.InstancedMesh(geo, (toon(geo, 0.014).children[0] as THREE.Mesh).material, n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  LAYOUT.fences.forEach((f, i) => {
    // an "h" piece runs east, a "v" piece runs south
    q.setFromEuler(new THREE.Euler(0, f.dir === "h" ? 0 : -Math.PI / 2, 0));
    m.compose(new THREE.Vector3(f.x * S, 0, f.y * S), q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m);
    ink.setMatrixAt(i, m);
  });
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh, ink);
  return g;
}

function bushGeo(look: number): G {
  const r = rng(60 + look);
  const parts: Part[] = [];
  const n = 5 + look;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28;
    const d = i === 0 ? 0 : 0.34 + r() * 0.12;
    parts.push(P(lumpy(blob(0.42 + r() * 0.12, { s: [1, 0.86, 1] }, 1), 0.06, r() * 9), "#2f7a2c", look ? "#6cb840" : "#5aa83a"));
    xf(parts[parts.length - 1].g, { p: [Math.cos(a) * d, 0.36 + r() * 0.18 + (i === 0 ? 0.25 : 0), Math.sin(a) * d] });
  }
  return bake(parts);
}

export interface BushView {
  mesh: THREE.Mesh;
  shake: number;
}
function buildBushes(): { group: THREE.Group; bushes: BushView[] } {
  const group = new THREE.Group();
  const geos = [bushGeo(0), bushGeo(1)];
  const r = rng(9);
  const bushes = LAYOUT.bushes.map((b) => {
    const mesh = toon(geos[b.look], 0.022);
    mesh.position.set(b.x * S, 0, b.y * S);
    mesh.rotation.y = r() * 6.28;
    mesh.userData.s = 0.95 + r() * 0.2;
    mesh.scale.setScalar(mesh.userData.s);
    group.add(mesh);
    return { mesh, shake: 0 };
  });
  return { group, bushes };
}

function buildBananas(): THREE.Group {
  const r = rng(31);
  const leaf = (rot: number, tilt: number, len: number): G => {
    const g = new THREE.PlaneGeometry(0.46, len, 1, 5);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) / len + 0.5; // 0 at the stem, 1 at the tip
      const w = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.9 + 0.1;
      pos.setXYZ(i, pos.getX(i) * w, t * len * Math.cos(tilt + t * 1.1), t * len * Math.sin(tilt + t * 1.1) * 0.9);
    }
    g.computeVertexNormals();
    return xf(g, { p: [0, 1.5, 0], r: [0, rot, 0] });
  };
  const parts: Part[] = [P(cyl(0.07, 0.11, 1.6, { p: [0, 0.8, 0] }, 8), "#7fa83e", "#a9c85a")];
  for (let i = 0; i < 6; i++) parts.push(P(leaf((i / 6) * 6.28 + r(), 0.25 + r() * 0.5, 1.2 + r() * 0.5), "#3f8f34", "#7cc24a"));
  const geo = bake(parts, false);
  const g = new THREE.Group();
  for (const b of LAYOUT.bananas) {
    const mesh = new THREE.Mesh(geo, VERT2);
    mesh.position.set(b.x * S, 0, b.y * S);
    mesh.rotation.y = r() * 6.28;
    mesh.userData.s = 0.85 + r() * 0.4;
    mesh.scale.setScalar(mesh.userData.s);
    mesh.castShadow = true;
    g.add(mesh);
  }
  return g;
}

function buildHaystacks(): THREE.Group {
  const g = new THREE.Group();
  const geo = bake([
    P(cyl(1.05, 1.25, 0.9, { p: [0, 0.45, 0] }, 16), "#c9a23c", "#dcb94e"),
    P(cyl(0.72, 1.15, 0.75, { p: [0, 1.2, 0] }, 16), "#d4ae44", "#e6c85a"),
    P(cone(0.8, 0.85, { p: [0, 1.95, 0] }, 16), "#dcb94e", "#f0d870"),
    P(cyl(0.03, 0.03, 0.7, { p: [0, 2.55, 0] }, 6), "#6a4a2c"),
  ]);
  for (const h of LAYOUT.haystacks) {
    const m = toon(geo, 0.03);
    m.position.set(h.x * S, 0, h.y * S);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

// ------------------------------------------------------------------ hideouts
export interface HideoutView {
  group: THREE.Group;
  ring: THREE.Mesh;
  flag: THREE.Mesh;
  /** Places for the mangoes heaped in the basket. */
  heap: THREE.Vector3[];
}
function buildHideouts(): { group: THREE.Group; hideouts: HideoutView[] } {
  const group = new THREE.Group();
  // a wide shallow woven tray (a "dala"): the pile of mangoes sits up in plain sight, for you and for thieves
  const V = (r: number, y: number): THREE.Vector2 => new THREE.Vector2(r, y);
  const basket = new THREE.LatheGeometry([V(0.01, 0.0), V(0.47, 0.0), V(0.62, 0.15), V(0.655, 0.2), V(0.62, 0.235), V(0.57, 0.2), V(0.44, 0.07), V(0.01, 0.07)], 26);
  // where the mangoes of the pile lie: [how many, ring radius, height], filled from the bottom up
  const PILE: [number, number, number][] = [[1, 0, 0.15], [6, 0.2, 0.15], [12, 0.4, 0.15], [4, 0.13, 0.27], [9, 0.31, 0.27], [1, 0, 0.39], [6, 0.2, 0.39], [1, 0, 0.5]];
  const weave = canvasTex(64, 64, (x) => {
    x.fillStyle = "#c79a54";
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = "#a57a38";
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(i * 8, j * 8, 8, 8);
    x.fillStyle = "rgba(255,240,200,0.25)";
    for (let j = 0; j < 8; j++) x.fillRect(0, j * 8, 64, 2);
  }, true);
  weave.repeat.set(16, 2);
  const r = rng(77);
  const hideouts = LAYOUT.hideouts.map((h, id) => {
    const g = new THREE.Group();
    g.position.set(h.x * S, 0, h.y * S);
    const b = toon(basket, 0.018, toonMat({ map: weave, side: THREE.DoubleSide }));
    b.receiveShadow = true;
    const pole = made([P(cyl(0.028, 0.035, 3.0, { p: [0.62, 1.5, -0.2] }, 6), "#c9a55a"), P(ball(0.05, { p: [0.62, 3.02, -0.2] }), "#96783a")], 0.014);
    const fg = new THREE.PlaneGeometry(0.9, 0.55, 6, 1);
    fg.translate(0.45, 0, 0);
    const flag = new THREE.Mesh(fg, toonMat({ color: KID_COLORS[id], side: THREE.DoubleSide }));
    flag.position.set(0.64, 2.68, -0.2);
    flag.castShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.33, 1.41, 48), new THREE.MeshBasicMaterial({ color: KID_COLORS[id], transparent: true, opacity: 0.75, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    g.add(b, pole, flag, ring);
    group.add(g);
    const heap: THREE.Vector3[] = [];
    PILE.forEach(([n, rad, y], ring) => {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283 + ring * 0.9;
        heap.push(new THREE.Vector3(h.x * S + Math.cos(a) * rad + (r() - 0.5) * 0.03, y + (r() - 0.5) * 0.02, h.y * S + Math.sin(a) * rad + (r() - 0.5) * 0.03));
      }
    });
    return { group: g, ring, flag, heap };
  });
  return { group, hideouts };
}

// ------------------------------------------------------------------ pond
function buildPond(): THREE.Group {
  const p = LAYOUT.pond;
  const g = new THREE.Group();
  g.position.set(p.x * S, 0, p.y * S);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48), toonMat({ color: "#49b3dc", transparent: true, opacity: 0.92 }));
  water.rotation.x = -Math.PI / 2;
  water.scale.set(p.rx * S, p.ry * S, 1);
  water.position.y = 0.02;
  water.receiveShadow = true;
  const shine = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.6, 40, 1, 0.4, 2.1), new THREE.MeshBasicMaterial({ color: "#c9f1ff", transparent: true, opacity: 0.7, depthWrite: false }));
  shine.rotation.x = -Math.PI / 2;
  shine.scale.set(p.rx * S, p.ry * S, 1);
  shine.position.y = 0.03;
  g.add(water, shine);
  const r = rng(51);
  const parts: Part[] = [];
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28;
    const d = 0.2 + r() * 0.6;
    const x = Math.cos(a) * d * p.rx * S;
    const z = Math.sin(a) * d * p.ry * S;
    parts.push(P(cyl(0.2 + r() * 0.1, 0.2, 0.012, { p: [x, 0.035, z] }, 10), "#3f9a44"));
    if (i % 3 === 0) parts.push(P(cone(0.07, 0.12, { p: [x + 0.05, 0.1, z] }, 6), "#ff8fb8"));
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28;
    const x = Math.cos(a) * (p.rx * S + 0.05);
    const z = Math.sin(a) * (p.ry * S + 0.05);
    parts.push(P(cone(0.03, 0.5 + r() * 0.5, { p: [x + (r() - 0.5) * 0.2, 0.3, z + (r() - 0.5) * 0.2], r: [(r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3] }, 4), "#4f9a3a", "#8cc85a"));
  }
  g.add(toon(bake(parts, false), 0));
  return g;
}

// ------------------------------------------------------------------ far background
function buildBackdrop(): THREE.Group {
  const g = new THREE.Group();
  const r = rng(91);
  // boundary hedge so the edge of the para reads as an edge
  const hedge = bake([P(lumpy(blob(0.75, { s: [1.25, 0.8, 0.9], p: [0, 0.5, 0] }, 1), 0.08, 3), "#2f7a2c", "#5aa83a")], false);
  const step = 1.25;
  const per = Math.ceil(W / step);
  const hm = new THREE.InstancedMesh(hedge, toonMat({ vertexColors: true }), per * 4);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let n = 0;
  for (let i = 0; i < per; i++) {
    for (const [x, z, rot] of [[i * step, -0.35, 0], [i * step, H + 0.35, 0], [-0.35, i * step, 1.57], [W + 0.35, i * step, 1.57]] as const) {
      const sc = 0.9 + r() * 0.35;
      m.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(new THREE.Euler(0, rot + (r() - 0.5) * 0.4, 0)), new THREE.Vector3(sc, sc * (0.9 + r() * 0.5), sc));
      hm.setMatrixAt(n++, m);
    }
  }
  g.add(hm);
  // tree line and palms in the distance
  const far = bake([P(cyl(0.2, 0.3, 2.4, { p: [0, 1.2, 0] }, 6), "#6f4a2a"), P(lumpy(blob(2.1, { s: [1, 0.8, 1], p: [0, 3.6, 0] }, 1), 0.2, 1), "#2f6f27", "#5aa637"), P(lumpy(blob(1.4, { s: [1, 0.8, 1], p: [1.1, 2.9, 0.4] }, 1), 0.15, 5), "#2a6a2a", "#4f9c35")], false);
  const fm = new THREE.InstancedMesh(far, toonMat({ vertexColors: true }), 90);
  const palmParts: Part[] = [P(tube([[0, 0, 0], [0.15, 3, 0], [0.05, 6.4, 0.1]], 0.13, 0.09, 6, 6), "#8a7a5a", "#a89a78")];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28;
    const lg = new THREE.PlaneGeometry(0.5, 2.2, 1, 3);
    const pos = lg.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const t = pos.getY(j) / 2.2 + 0.5;
      pos.setXYZ(j, pos.getX(j) * (1 - t * 0.8), t * 2.2 * Math.cos(0.9 + t * 1.2), t * 2.2 * Math.sin(0.9 + t * 1.2));
    }
    lg.computeVertexNormals();
    palmParts.push(P(xf(lg, { p: [0.05, 6.4, 0.1], r: [0, a, 0] }), "#3f8f34", "#6fb84a"));
  }
  const pm = new THREE.InstancedMesh(bake(palmParts, false), VERT2, 34);
  const ring = (i: number, count: number, near: number, deep: number): THREE.Vector3 => {
    const sideN = Math.floor(i / (count / 4));
    const t = r();
    const out = near + r() * deep;
    const along = -6 + t * (W + 12);
    return sideN === 0 ? new THREE.Vector3(along, 0, -out) : sideN === 1 ? new THREE.Vector3(along, 0, H + out) : sideN === 2 ? new THREE.Vector3(-out, 0, along) : new THREE.Vector3(W + out, 0, along);
  };
  for (let i = 0; i < 90; i++) {
    const sc = 0.8 + r() * 0.9;
    m.compose(ring(i, 90, 3, 26), q.setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(sc, sc, sc));
    fm.setMatrixAt(i, m);
  }
  for (let i = 0; i < 34; i++) {
    const sc = 0.8 + r() * 0.5;
    m.compose(ring(i, 34, 2, 30), q.setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(sc, sc, sc));
    pm.setMatrixAt(i, m);
  }
  g.add(fm, pm);
  // a few neighbours' huts far off
  const hut = bake([P(box(4, 2, 3, { p: [0, 1, 0] }, 0.05), "#e2cf9c"), P(box(4.6, 0.1, 2.2, { p: [0, 2.45, 0.85], r: [0.5, 0, 0] }, 0.02), "#a9b4bc"), P(box(4.6, 0.1, 2.2, { p: [0, 2.45, -0.85], r: [-0.5, 0, 0] }, 0.02), "#98a4ac")], false);
  for (const [x, z, rot] of [[-14, 8, 0.6], [W + 16, 22, -1.1], [10, H + 17, 3.0], [W - 6, -18, 0.2]] as const) {
    const h = toon(hut, 0);
    h.position.set(x, 0, z);
    h.rotation.y = rot;
    g.add(h);
  }
  return g;
}

function buildSky(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(300, 24, 12);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(SKY_TOP);
  const low = new THREE.Color(SKY_LOW);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / 300 / 0.55));
    c.copy(low).lerp(top, Math.pow(t, 0.7));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10;
  g.add(dome);
  const r = rng(13);
  const white = new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 11; i++) {
    const cl = new THREE.Group();
    const a = r() * 6.28;
    const d = 110 + r() * 90;
    cl.position.set(W / 2 + Math.cos(a) * d, 38 + r() * 30, H / 2 + Math.sin(a) * d);
    for (let j = 0; j < 4; j++) {
      const p = new THREE.Mesh(puff, white);
      p.position.set((j - 1.5) * 7 + r() * 3, r() * 2, r() * 4);
      p.scale.set(7 + r() * 5, 3.5 + r() * 2.5, 5 + r() * 3);
      cl.add(p);
    }
    cl.lookAt(W / 2, cl.position.y, H / 2);
    g.add(cl);
  }
  return g;
}

export interface World {
  group: THREE.Group;
  sky: THREE.Group;
  trees: TreeView[];
  bushes: BushView[];
  hideouts: HideoutView[];
}

export function buildWorld(): World {
  const group = new THREE.Group();
  const t = buildTrees();
  const b = buildBushes();
  const h = buildHideouts();
  const bananas = buildBananas();
  // big solid things are drawn first, so the "behind a wall" outline of a character (see Scene.xray) knows about them
  const solid = [buildGround(), buildHouse(), buildChouki(), buildWell(), buildHaystacks()];
  for (const o of solid) o.traverse((m) => (m.renderOrder = -2));
  group.add(...solid, buildGrass(), t.group, buildFences(), b.group, bananas, h.group, buildPond(), buildBackdrop());
  return { group, sky: buildSky(), trees: t.trees, bushes: b.bushes, hideouts: h.hideouts };
}
