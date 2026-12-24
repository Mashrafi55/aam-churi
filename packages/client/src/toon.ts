import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The cartoon look: flat colours in three brightness steps, plus a dark ink line round every shape.
 * The ink line is the "inverted hull" trick: draw the shape a second time, slightly fatter, inside-out and dark.
 */
export const INK = 0x2a1a10;

const ramp = new THREE.DataTexture(new Uint8Array([118, 196, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.generateMipmaps = false;
ramp.needsUpdate = true;

export const toonMat = (o: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });
/** One shared material for every shape that carries its colours in its corners ("vertex colours"). */
export const VERT = toonMat({ vertexColors: true });
export const VERT2 = toonMat({ vertexColors: true, side: THREE.DoubleSide });

function newOutline(thick: number, color: THREE.ColorRepresentation, push: number, extra: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, ...extra });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uThick = { value: thick };
    sh.uniforms.uPush = { value: push };
    sh.vertexShader =
      "attribute vec3 onormal;\nuniform float uThick;\nuniform float uPush;\n" +
      sh.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += onormal * uThick;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nmvPosition.xyz *= 1.0 + uPush / max(0.001, length(mvPosition.xyz));\ngl_Position = projectionMatrix * mvPosition;");
  };
  mat.customProgramCacheKey = () => "ol";
  return mat;
}
const outlines = new Map<string, THREE.Material>();
/** push = metres the line is moved away from the eye, so pieces that overlap (knee, elbow) don't draw rings on each other. */
export function outlineMat(thick: number, color = INK, push = 0): THREE.Material {
  const key = `${thick}:${color}:${push}`;
  let m = outlines.get(key);
  if (!m) outlines.set(key, (m = newOutline(thick, color, push)));
  return m;
}

// ---- small shape helpers (all return a geometry already moved into place) ----
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const V = new THREE.Vector3();
const SC = new THREE.Vector3();
export type G = THREE.BufferGeometry;
export interface Xf {
  p?: [number, number, number];
  r?: [number, number, number];
  s?: [number, number, number] | number;
}
export function xf<T extends G>(g: T, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Xf = {}): T {
  const sc = typeof s === "number" ? [s, s, s] : s;
  g.applyMatrix4(M.compose(V.set(p[0], p[1], p[2]), Q.setFromEuler(E.set(r[0], r[1], r[2])), SC.set(sc[0], sc[1], sc[2])));
  return g;
}
export const ball = (r: number, t: Xf = {}, seg = 18): G => xf(new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7))), t);
export const blob = (r: number, t: Xf = {}, detail = 2): G => xf(new THREE.IcosahedronGeometry(r, detail), t);
/** Pill shape along y, centred. `len` is the straight part. */
export const pill = (r: number, len: number, t: Xf = {}, seg = 12): G => xf(new THREE.CapsuleGeometry(r, len, 5, seg), t);
export const cyl = (rTop: number, rBot: number, h: number, t: Xf = {}, seg = 14, open = false): G => xf(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open), t);
export const box = (w: number, h: number, d: number, t: Xf = {}, round = 0.02): G => xf(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2.01, h / 2.01, d / 2.01)), t);
export const cone = (r: number, h: number, t: Xf = {}, seg = 10): G => xf(new THREE.ConeGeometry(r, h, seg), t);
/** Top part of a ball, down to angle `down` (radians from the top). Used for hair and caps. */
export const dome = (r: number, down: number, t: Xf = {}, seg = 20): G => xf(new THREE.SphereGeometry(r, seg, 10, 0, Math.PI * 2, 0, down), t);

/** A bent, tapering tube through the given points (for trunks, tails, branches). */
export function tube(points: [number, number, number][], r0: number, r1: number, seg = 8, rings = 10): G {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, rings, 1, seg, false);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  for (let i = 0; i <= rings; i++) {
    const c = curve.getPointAt(i / rings);
    const r = r0 + (r1 - r0) * (i / rings);
    for (let j = 0; j <= seg; j++) {
      const k = i * (seg + 1) + j;
      pos.setXYZ(k, c.x + nor.getX(k) * r, c.y + nor.getY(k) * r, c.z + nor.getZ(k) * r);
    }
  }
  return g;
}

export interface Part {
  g: G;
  c: THREE.ColorRepresentation;
  c2?: THREE.ColorRepresentation; // if set: colour fades from c (bottom) to c2 (top)
}
export const P = (g: G, c: THREE.ColorRepresentation, c2?: THREE.ColorRepresentation): Part => ({ g, c, c2 });

/** For the ink line: every corner gets the average direction of all faces meeting there, so the line has no cracks. */
export function addOutlineNormals(g: G): G {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const sum = new Map<string, [number, number, number]>();
  const key = (i: number): string => `${Math.round(pos.getX(i) * 400)},${Math.round(pos.getY(i) * 400)},${Math.round(pos.getZ(i) * 400)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const s = sum.get(k) ?? [0, 0, 0];
    s[0] += nor.getX(i);
    s[1] += nor.getY(i);
    s[2] += nor.getZ(i);
    sum.set(k, s);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = sum.get(key(i))!;
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    out.set([s[0] / l, s[1] / l, s[2] / l], i * 3);
  }
  g.setAttribute("onormal", new THREE.BufferAttribute(out, 3));
  return g;
}

/** Glue coloured shapes into one geometry (one draw call instead of many). */
export function bake(parts: Part[], outline = true): G {
  const a = new THREE.Color();
  const b = new THREE.Color();
  const gs = parts.map((p) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g;
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    a.set(p.c);
    if (p.c2 !== undefined) b.set(p.c2);
    g.computeBoundingBox();
    const y0 = g.boundingBox!.min.y;
    const dy = g.boundingBox!.max.y - y0 || 1;
    for (let i = 0; i < pos.count; i++) {
      const t = p.c2 !== undefined ? (pos.getY(i) - y0) / dy : 0;
      col[i * 3] = a.r + (b.r - a.r) * t * +(p.c2 !== undefined);
      col[i * 3 + 1] = a.g + (b.g - a.g) * t * +(p.c2 !== undefined);
      col[i * 3 + 2] = a.b + (b.b - a.b) * t * +(p.c2 !== undefined);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  });
  const out = mergeGeometries(gs)!;
  if (outline) addOutlineNormals(out);
  return out;
}

/** A cartoon mesh: toon colours + ink line (thick = line width in metres, 0 = none). */
export function toon(geo: G, thick = 0.011, mat: THREE.Material = VERT, push = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  if (thick > 0) {
    if (!geo.attributes.onormal) addOutlineNormals(geo);
    const o = new THREE.Mesh(geo, outlineMat(thick, INK, push));
    o.name = "ink";
    m.add(o);
  }
  return m;
}

const DEPTH_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
/**
 * A cartoon mesh that can turn see-through (tree tops fade when somebody walks behind them).
 * It is drawn in three steps after everything solid: its shape only (so its own inside never shows through),
 * then the ink line, then the paint. `userData.fade(a)` sets how solid it is, 0..1.
 */
export function ghostly(geo: G, thick: number): THREE.Mesh {
  if (!geo.attributes.onormal) addOutlineNormals(geo);
  const paint = toonMat({ vertexColors: true, transparent: true, depthWrite: false });
  const line = newOutline(thick, INK, 0, { transparent: true });
  const m = new THREE.Mesh(geo, paint);
  const shape = new THREE.Mesh(geo, DEPTH_ONLY);
  const ink = new THREE.Mesh(geo, line);
  m.castShadow = true;
  shape.renderOrder = 10;
  ink.renderOrder = 11;
  m.renderOrder = 12;
  m.add(shape, ink);
  m.userData.fade = (a: number): void => {
    paint.opacity = a;
    line.opacity = Math.sqrt(a);
  };
  return m;
}

/** Shortcut: bake parts and make the mesh. */
export const made = (parts: Part[], thick = 0.011, push = 0): THREE.Mesh => toon(bake(parts, thick > 0), thick, VERT, push);
/** Same, for character pieces: the ink line sits a little further back so joints stay clean. */
export const limb = (parts: Part[], thick = 0.011): THREE.Mesh => made(parts, thick, 0.045);

export function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** The red-and-white check cloth every Bangladeshi kid knows. */
export const gamchaTex = (): THREE.CanvasTexture =>
  canvasTex(64, 64, (x) => {
    x.fillStyle = "#d9352b";
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 64; i += 16) (x.fillRect(i, 0, 4, 64), x.fillRect(0, i, 64, 4));
    x.fillStyle = "rgba(120,10,10,0.5)";
    for (let i = 8; i < 64; i += 16) (x.fillRect(i, 0, 2, 64), x.fillRect(0, i, 64, 2));
  }, true);

/** Dadu's lungi: blue-green plaid. */
export const lungiTex = (): THREE.CanvasTexture =>
  canvasTex(64, 64, (x) => {
    x.fillStyle = "#2f7fa8";
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = "rgba(20,50,90,0.55)";
    for (let i = 0; i < 64; i += 32) (x.fillRect(i, 0, 12, 64), x.fillRect(0, i, 64, 12));
    x.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 20; i < 64; i += 32) (x.fillRect(i, 0, 3, 64), x.fillRect(0, i, 64, 3));
    x.fillStyle = "rgba(240,200,60,0.8)";
    for (let i = 27; i < 64; i += 32) (x.fillRect(i, 0, 1.5, 64), x.fillRect(0, i, 64, 1.5));
  }, true);
