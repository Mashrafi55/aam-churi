import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FACE, daduFace, kidFace, type DaduFace, type KidFace } from "./faces";
import { P, ball, box, cone, cyl, dome, gamchaTex, limb as made, lungiTex, pill, toon, toonMat, tube, xf, type Part } from "./toon";
import { KID_COLORS } from "./view";

/**
 * The characters. Each is a small puppet: rigid pieces (head, arms, legs...) hanging from joints.
 * A "pose" is just a list of joint angles; every frame we work out the pose we want and ease towards it.
 * All characters are built facing +z, feet on y = 0, sizes in metres.
 */
export interface Pose {
  y: number; // whole body up/down
  lean: number; // + = forward
  roll: number;
  turn: number;
  spX: number; // spine (upper body)
  spY: number;
  spZ: number;
  hdX: number; // head: + = look down
  hdY: number; // + = look to its left
  hdZ: number;
  aLx: number; // arms: + = swing forward / up
  aLz: number; // + = away from the body
  eL: number; // elbow bend
  eLz: number; // elbow bend towards the head (hands to ears)
  aRx: number;
  aRz: number;
  eR: number;
  eRz: number;
  lLx: number; // legs: + = forward
  kL: number; // knee bend
  lRx: number;
  kR: number;
}
const ZERO: Pose = { y: 0, lean: 0, roll: 0, turn: 0, spX: 0, spY: 0, spZ: 0, hdX: 0, hdY: 0, hdZ: 0, aLx: 0, aLz: 0, eL: 0, eLz: 0, aRx: 0, aRz: 0, eR: 0, eRz: 0, lLx: 0, kL: 0, lRx: 0, kR: 0 };
const KEYS = Object.keys(ZERO) as (keyof Pose)[];

export class Rig {
  root = new THREE.Group(); // placed and turned in the world
  body = new THREE.Group();
  hips = new THREE.Group();
  spine = new THREE.Group();
  head = new THREE.Group();
  armL = new THREE.Group();
  elbL = new THREE.Group();
  armR = new THREE.Group();
  elbR = new THREE.Group();
  legL = new THREE.Group();
  kneL = new THREE.Group();
  legR = new THREE.Group();
  kneR = new THREE.Group();
  pose: Pose = { ...ZERO };
  want: Pose = { ...ZERO };
  hunch = 0; // resting forward bend of the spine
  style = 0; // FACE bits for a kid's own face details
  extra: Record<string, THREE.Object3D> = {};
  private faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  private faceKey = "";

  constructor() {
    this.root.add(this.body);
    this.body.add(this.hips, this.spine);
    this.hips.add(this.legL, this.legR);
    this.legL.add(this.kneL);
    this.legR.add(this.kneR);
    this.spine.add(this.head, this.armL, this.armR);
    this.armL.add(this.elbL);
    this.armR.add(this.elbR);
  }

  /** Put the drawn face on the front of the head (a curved patch just above the skin). */
  addFace(r: number, y: number, sy = 1, sz = 1): void {
    const g = new THREE.SphereGeometry(r, 24, 14, Math.PI / 2 - 1.1, 2.2, 0.8, 1.45);
    const m = new THREE.Mesh(g, this.faceMat);
    m.position.y = y;
    m.scale.set(1, sy, sz);
    m.renderOrder = 2;
    this.head.add(m);
  }

  face(key: string, tex: THREE.Texture): void {
    if (key === this.faceKey) return;
    this.faceKey = key;
    this.faceMat.map = tex;
    this.faceMat.needsUpdate = true;
  }

  /** Start the wanted pose from zero. */
  clear(): Pose {
    Object.assign(this.want, ZERO);
    return this.want;
  }

  /** Ease towards the wanted pose and turn the joints. `rate` = how snappy. */
  apply(dt: number, rate = 22): void {
    const a = 1 - Math.exp(-dt * rate);
    const p = this.pose;
    for (const k of KEYS) p[k] += (this.want[k] - p[k]) * a;
    this.body.position.y = p.y;
    this.body.rotation.set(p.lean, p.turn, p.roll);
    this.spine.rotation.set(p.spX + this.hunch, p.spY, p.spZ);
    this.head.rotation.set(p.hdX - this.hunch * 0.8, p.hdY, p.hdZ);
    this.armL.rotation.set(-p.aLx, 0, p.aLz);
    this.elbL.rotation.set(-p.eL, 0, p.eLz);
    this.armR.rotation.set(-p.aRx, 0, -p.aRz);
    this.elbR.rotation.set(-p.eR, 0, -p.eRz);
    this.legL.rotation.x = -p.lLx;
    this.kneL.rotation.x = p.kL;
    this.legR.rotation.x = -p.lRx;
    this.kneR.rotation.x = p.kR;
  }
}

// ====================================================================== kids
/** Clothes the player can buy and wear ("" = the kid's own). They change looks only. */
export type Outfit = "" | "lungi" | "cap" | "shades" | "panjabi";
interface KidLook {
  skin: string;
  hair: "tuft" | "part" | "braids" | "shaved";
  hairCol: string;
  top: "shirt" | "uniform" | "frock" | "sando" | "panjabi";
  topCol: string;
  trim: string; // collar, buttons, print: the second colour
  bottom: "shorts" | "skirt" | "lungi" | "pajama";
  bottomCol: string;
  head: "" | "gamcha" | "cap" | "tupi";
  extra: "" | "patch" | "tie" | "amulet";
  wide: number;
  tall: number;
  face: number; // FACE bits: little things that make each face its own
}
const CREAM = "#f6f1e4";
const LOOKS: KidLook[] = [
  // তুই: red half-shirt, patched half-pant, gamcha tied round the head
  { skin: "#cf8f62", hair: "tuft", hairCol: "#1d1410", top: "shirt", topCol: KID_COLORS[0], trim: "#fff3d6", bottom: "shorts", bottomCol: "#2b4a80", head: "gamcha", extra: "patch", wide: 1, tall: 1, face: 0 },
  // রনি: school uniform (white shirt, blue half-pant and tie), neat side parting, freckles
  { skin: "#b9774a", hair: "part", hairCol: "#17110e", top: "uniform", topCol: CREAM, trim: KID_COLORS[1], bottom: "shorts", bottomCol: "#1f62ad", head: "", extra: "tie", wide: 0.96, tall: 1.03, face: FACE.freckles },
  // মুন্নি: two braids with red ribbons, printed frock, bangles
  { skin: "#d9a074", hair: "braids", hairCol: "#1a1210", top: "frock", topCol: KID_COLORS[2], trim: "#ffe14d", bottom: "skirt", bottomCol: KID_COLORS[2], head: "", extra: "", wide: 0.95, tall: 0.98, face: FACE.lashes },
  // বল্টু: chubby, shaved head, sando genji tight over the belly, an amulet on a string
  { skin: "#a86a42", hair: "shaved", hairCol: "#3d2f27", top: "sando", topCol: KID_COLORS[3], trim: "#fff3d6", bottom: "shorts", bottomCol: "#6b3a2a", head: "", extra: "amulet", wide: 1.24, tall: 0.94, face: FACE.gap },
];
/** The kid's own look with an outfit put on top. The second colour stays the kid's own, so you can still tell who is who. */
function dress(i: number, outfit: Outfit): KidLook {
  const L = { ...LOOKS[i] };
  const mine = KID_COLORS[i];
  if (outfit === "lungi") Object.assign(L, { top: "sando", topCol: CREAM, trim: mine, bottom: "lungi", extra: "" });
  else if (outfit === "cap") Object.assign(L, { head: "cap" });
  else if (outfit === "shades") L.face |= FACE.shades;
  else if (outfit === "panjabi") Object.assign(L, { top: "panjabi", topCol: "#f3ead2", trim: mine, bottom: "pajama", bottomCol: CREAM, head: "tupi", extra: "" });
  return L;
}
const shade = (hex: THREE.ColorRepresentation, f: number): THREE.Color => new THREE.Color(hex).multiplyScalar(f);
const HEAD_R = 0.2;
const HEAD_Y = 0.175;

function hairParts(kind: KidLook["hair"], col: string): Part[] {
  const y = HEAD_Y;
  const R = HEAD_R + 0.013;
  switch (kind) {
    case "tuft": // short, with a little tuft at the front
      return [
        P(dome(R, 1.22, { p: [0, y, 0], r: [-0.42, 0, 0] }), col),
        P(cone(0.055, 0.12, { p: [0.02, y + 0.185, 0.12], r: [1.0, 0, -0.2] }), col),
        P(cone(0.045, 0.1, { p: [-0.045, y + 0.195, 0.1], r: [0.8, 0, 0.3] }), col),
        P(cone(0.04, 0.09, { p: [0.07, y + 0.19, 0.07], r: [0.7, 0, -0.5] }), col),
      ];
    case "part": // combed flat to one side with a neat parting
      return [
        P(dome(R + 0.002, 1.32, { p: [0, y, 0], r: [-0.34, 0, 0.1] }), col),
        P(ball(0.105, { p: [0.075, y + 0.15, 0.1], s: [1.25, 0.5, 0.95], r: [0.2, 0, -0.35] }), col),
        P(ball(0.06, { p: [-0.12, y + 0.14, 0.11], s: [0.9, 0.5, 0.9] }), col),
        P(box(0.012, 0.012, 0.15, { p: [-0.065, y + 0.207, 0.03], r: [0.35, 0, 0] }, 0.005), shade(col, 2.6)), // the parting
      ];
    case "braids": {
      // centre parting, hair pulled back, a braid behind each ear with a red ribbon bow
      const parts = [P(dome(R + 0.002, 1.42, { p: [0, y, 0], r: [-0.3, 0, 0] }), col), P(box(0.012, 0.012, 0.16, { p: [0, y + 0.209, 0.04], r: [0.36, 0, 0] }, 0.005), shade(col, 2.6))];
      for (const sd of [1, -1]) {
        parts.push(
          P(ball(0.055, { p: [0.19 * sd, y - 0.06, -0.06] }), col),
          P(ball(0.05, { p: [0.21 * sd, y - 0.15, -0.05] }), col),
          P(ball(0.045, { p: [0.215 * sd, y - 0.235, -0.04] }), col),
          P(cone(0.04, 0.09, { p: [0.215 * sd, y - 0.31, -0.035], r: [Math.PI, 0, 0] }), col),
          P(ball(0.036, { p: [0.165 * sd, y + 0.005, -0.03], s: [1.3, 0.8, 0.6] }), "#e02d2d"),
          P(ball(0.036, { p: [0.24 * sd, y + 0.005, -0.03], s: [1.3, 0.8, 0.6] }), "#e02d2d"),
          P(ball(0.022, { p: [0.203 * sd, y + 0.005, -0.02] }), "#b81f1f"),
        );
      }
      return parts;
    }
    default: // shaved close
      return [P(dome(HEAD_R + 0.006, 1.1, { p: [0, y, 0], r: [-0.38, 0, 0] }), col)];
  }
}

function headwear(kind: KidLook["head"], mine: string): Part[] {
  const y = HEAD_Y;
  switch (kind) {
    case "gamcha": {
      // a red-and-white gamcha tied round the forehead, knot and two tails at the side
      const red = "#d8332a";
      return [
        P(cyl(HEAD_R + 0.017, HEAD_R + 0.02, 0.058, { p: [0, y + 0.085, -0.005], r: [-0.14, 0, 0] }, 22), red),
        P(cyl(HEAD_R + 0.019, HEAD_R + 0.022, 0.014, { p: [0, y + 0.085, -0.005], r: [-0.14, 0, 0] }, 22), "#fff3d6"),
        P(ball(0.042, { p: [0.2, y + 0.07, -0.1] }), red),
        P(box(0.04, 0.14, 0.014, { p: [0.225, y - 0.01, -0.125], r: [0.15, 0, -0.28] }, 0.006), red),
        P(box(0.036, 0.11, 0.014, { p: [0.175, y - 0.0, -0.155], r: [0.3, 0, 0.2] }, 0.006), "#fff3d6"),
      ];
    }
    case "cap": // cricket cap with a brim
      return [
        P(dome(HEAD_R + 0.024, 1.08, { p: [0, y + 0.01, 0], r: [-0.3, 0, 0] }), "#1f7a4a"),
        P(ball(0.11, { p: [0, y + 0.1, 0.2], s: [1.25, 0.13, 1.0], r: [0.25, 0, 0] }), "#18603a"),
        P(ball(0.02, { p: [0, y + 0.232, -0.068] }), "#ffd53d"),
        P(ball(0.034, { p: [0, y + 0.15, 0.168], s: [1, 1, 0.4] }), "#ffd53d"),
      ];
    case "tupi": // round white cap
      return [P(cyl(0.158, 0.176, 0.085, { p: [0, y + 0.175, -0.01], r: [-0.1, 0, 0] }, 18), "#fbf8f0"), P(cyl(0.178, 0.178, 0.018, { p: [0, y + 0.14, -0.005], r: [-0.1, 0, 0] }, 18), mine)];
    default:
      return [];
  }
}

export function buildKid(i: number, outfit: Outfit = ""): Rig {
  const L = dress(i, outfit);
  const r = new Rig();
  const { skin, topCol: tc, trim } = L;
  r.style = L.face;
  r.body.scale.set(L.wide, L.tall, L.wide);

  // ---- hips, and whatever hangs from the waist
  r.hips.position.y = 0.37;
  const covered = L.bottom === "pajama"; // legs inside cloth all the way down
  const hip: Part[] = [P(ball(0.135, { p: [0, 0.035, 0], s: [1, 0.78, 0.88] }), L.bottom === "skirt" ? tc : L.bottomCol)];
  if (L.bottom === "skirt") {
    hip.push(P(cyl(0.125, 0.255, 0.21, { p: [0, -0.045, 0], s: [1, 1, 0.93] }, 18), tc), P(cyl(0.256, 0.263, 0.03, { p: [0, -0.14, 0], s: [1, 1, 0.93] }, 18), trim));
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.283 + 0.3;
      const rad = k % 2 ? 0.2 : 0.165;
      hip.push(P(ball(0.022, { p: [Math.sin(a) * rad, k % 2 ? -0.075 : -0.02, Math.cos(a) * rad * 0.93], s: [1, 1, 0.5], r: [0, a, 0] }), trim));
    }
  }
  if (L.top === "panjabi") hip.push(P(cyl(0.14, 0.186, 0.215, { p: [0, -0.05, 0], s: [1, 1, 0.86] }, 16), tc), P(box(0.03, 0.2, 0.012, { p: [0, -0.04, 0.14], r: [-0.2, 0, 0] }, 0.005), trim));
  r.hips.add(made(hip));
  if (L.bottom === "lungi") {
    const wrap = toon(xf(new THREE.CylinderGeometry(0.136, 0.2, 0.235, 18), { p: [0, -0.055, 0], s: [1, 1, 0.9] }), 0.011, toonMat({ map: lungiTex() }), 0.045);
    (wrap.material as THREE.MeshToonMaterial).map!.repeat.set(5, 1.3);
    r.hips.add(wrap, made([P(ball(0.045, { p: [0.03, 0.055, 0.118], s: [1.2, 0.8, 0.8] }), "#3f7fb0")]));
  }
  for (const side of [1, -1]) {
    const leg = side > 0 ? r.legL : r.legR;
    const knee = side > 0 ? r.kneL : r.kneR;
    const legCol = covered ? L.bottomCol : skin;
    leg.position.set(0.07 * side, 0, 0);
    // limbs taper and are the same thickness on both sides of a joint, so no dark ring shows there
    const kr = covered ? 0.052 : 0.046; // knee
    const thigh: Part[] = [P(cyl(kr + 0.009, kr, 0.165, { p: [0, -0.0825, 0] }), legCol), P(ball(kr, { p: [0, -0.165, 0] }), legCol)];
    if (L.bottom === "shorts") {
      thigh.push(P(cyl(0.066, 0.078, 0.13, { p: [0, -0.05, 0] }), L.bottomCol), P(cyl(0.08, 0.08, 0.022, { p: [0, -0.108, 0] }), shade(L.bottomCol, 0.74)));
      if (L.extra === "patch" && side < 0) thigh.push(P(box(0.056, 0.05, 0.014, { p: [-0.012, -0.055, 0.068], r: [0.08, -0.15, 0.2] }, 0.005), "#f0c64a"));
    }
    leg.add(made(thigh));
    knee.position.y = -0.165;
    knee.add(
      made([
        P(cyl(kr, kr - 0.005, 0.15, { p: [0, -0.075, 0] }), legCol),
        P(ball(0.056, { p: [0, -0.165, 0.035], s: [1, 0.62, 1.75] }), skin),
        P(box(0.116, 0.022, 0.215, { p: [0, -0.2, 0.035] }, 0.009), "#5a3a22"),
        P(box(0.122, 0.026, 0.036, { p: [0, -0.166, 0.075] }, 0.008), i === 2 ? "#e02d2d" : "#2f6fc0"),
      ]),
    );
  }

  // ---- upper body
  r.spine.position.y = 0.42;
  const sando = L.top === "sando";
  const body: Part[] = [
    P(pill(0.121, 0.1, { p: [0, 0.14, 0], s: [1, 1, 0.82] }), tc),
    P(cyl(0.12, sando ? 0.136 : 0.15, 0.1, { p: [0, 0.015, 0], s: [1, 1, 0.86] }), tc), // the shirt hangs loose over the shorts
    P(cyl(0.044, 0.048, 0.07, { p: [0, 0.29, 0] }), skin),
  ];
  const F = 0.1; // how far forward the chest is
  switch (L.top) {
    case "shirt": // half-shirt: collar, button strip, three buttons, a pocket
    case "uniform": {
      const dark = L.top === "uniform" ? shade(tc, 0.86) : shade(tc, 0.76);
      body.push(P(cyl(0.062, 0.088, 0.04, { p: [0, 0.268, 0] }), dark), P(box(0.03, 0.2, 0.012, { p: [0, 0.14, F + 0.001] }, 0.005), dark), P(box(0.055, 0.05, 0.012, { p: [0.062, 0.175, F - 0.008], r: [0, 0.35, 0] }, 0.005), dark));
      if (L.extra === "tie") body.push(P(box(0.036, 0.034, 0.02, { p: [0, 0.238, F + 0.004] }, 0.008), trim), P(box(0.03, 0.13, 0.014, { p: [0, 0.165, F + 0.008] }, 0.006), trim), P(ball(0.016, { p: [0.062, 0.18, F + 0.001], s: [1, 1, 0.5] }), trim));
      else for (const by of [0.2, 0.14, 0.08]) body.push(P(ball(0.012, { p: [0, by, F + 0.008], s: [1, 1, 0.6] }), trim));
      break;
    }
    case "frock": // round white collar, a sash, dots
      body.push(P(ball(0.06, { p: [0.045, 0.262, 0.045], s: [1, 0.35, 1] }), CREAM), P(ball(0.06, { p: [-0.045, 0.262, 0.045], s: [1, 0.35, 1] }), CREAM), P(cyl(0.126, 0.132, 0.03, { p: [0, 0.03, 0], s: [1, 1, 0.86] }), trim));
      for (const [dx, dy] of [[0.055, 0.19], [-0.05, 0.16], [0.02, 0.11], [-0.07, 0.095], [0.075, 0.1]]) body.push(P(ball(0.017, { p: [dx, dy, F - Math.abs(dx) * 0.25], s: [1, 1, 0.45] }), trim));
      break;
    case "sando": // sleeveless vest: bare shoulders, a scooped neck, piping
      body.push(P(ball(0.082, { p: [0, 0.252, 0.022], s: [1.25, 0.5, 0.95] }), skin), P(cyl(0.1, 0.106, 0.014, { p: [0, 0.228, 0.012], s: [1, 1, 0.84] }), trim));
      if (L.wide > 1.1) body.push(P(ball(0.122, { p: [0, 0.07, 0.03], s: [1.04, 0.92, 0.92] }), tc)); // the belly
      break;
    case "panjabi": // band collar and an embroidered strip down the chest
      body.push(P(cyl(0.056, 0.064, 0.04, { p: [0, 0.272, 0] }), trim), P(box(0.036, 0.15, 0.012, { p: [0, 0.175, F + 0.001] }, 0.005), trim));
      for (const by of [0.23, 0.185, 0.14]) body.push(P(ball(0.011, { p: [0, by, F + 0.008], s: [1, 1, 0.6] }), "#ffd53d"));
      break;
  }
  if (L.extra === "amulet") body.push(P(cyl(0.07, 0.074, 0.012, { p: [0, 0.258, 0.008], r: [0.25, 0, 0] }), "#1c1512"), P(box(0.03, 0.042, 0.022, { p: [0, 0.2, F + 0.012] }, 0.008), "#cfd2da"));
  r.spine.add(made(body));

  // ---- head
  r.head.position.set(0, 0.3, 0);
  r.head.add(
    made([
      P(ball(HEAD_R, { p: [0, HEAD_Y, 0], s: [1, 0.94, 0.97] }, 26), skin),
      P(ball(0.046, { p: [HEAD_R - 0.006, HEAD_Y - 0.02, 0], s: [0.6, 1, 0.8] }), skin),
      P(ball(0.046, { p: [-HEAD_R + 0.006, HEAD_Y - 0.02, 0], s: [0.6, 1, 0.8] }), skin),
      P(ball(0.022, { p: [0, HEAD_Y - 0.034, HEAD_R - 0.004] }), shade(skin, 0.86)),
      ...(L.head === "cap" || L.head === "tupi" ? [P(dome(HEAD_R + 0.008, 1.5, { p: [0, HEAD_Y, 0], r: [-0.62, 0, 0] }), L.hairCol)] : hairParts(L.hair, L.hairCol)),
      ...(L.hair === "braids" && (L.head === "cap" || L.head === "tupi") ? hairParts("braids", L.hairCol).slice(2) : []),
      ...headwear(L.head, KID_COLORS[i]),
    ]),
  );
  r.addFace(HEAD_R + 0.0025, HEAD_Y, 0.94, 0.97);
  r.head.scale.set(Math.pow(L.wide, -0.6), Math.pow(L.tall, -0.6), Math.pow(L.wide, -0.6)); // a wide kid does not get a pancake head

  // ---- arms
  for (const side of [1, -1]) {
    const arm = side > 0 ? r.armL : r.armR;
    const elb = side > 0 ? r.elbL : r.elbR;
    const long = L.top === "panjabi";
    arm.position.set(0.14 * side, 0.25, 0);
    const er = long ? 0.042 : 0.037; // elbow
    const up: Part[] = [P(cyl(er + 0.006, er, 0.14, { p: [0, -0.07, 0] }), long ? tc : skin), P(ball(er + 0.006, { p: [0, 0, 0] }), long || !sando ? tc : skin), P(ball(er, { p: [0, -0.14, 0] }), long ? tc : skin)];
    if (L.top === "frock") up.push(P(ball(0.066, { p: [0, -0.012, 0], s: [1, 0.85, 1] }), tc), P(cyl(0.05, 0.05, 0.016, { p: [0, -0.058, 0] }), trim));
    else if (!sando && !long) up.push(P(pill(0.056, 0.03, { p: [0, -0.022, 0] }), tc), P(cyl(0.058, 0.058, 0.016, { p: [0, -0.066, 0] }), shade(tc, L.top === "uniform" ? 0.86 : 0.76)));
    arm.add(made(up));
    elb.position.y = -0.14;
    const low: Part[] = [P(cyl(er, er - 0.004, 0.125, { p: [0, -0.0625, 0] }), long ? tc : skin), P(ball(0.05, { p: [0, -0.146, 0], s: [1, 1.08, 0.92] }), skin)];
    if (i === 2 && !long) low.push(P(cyl(0.042, 0.042, 0.014, { p: [0, -0.088, 0] }), "#e02d2d"), P(cyl(0.042, 0.042, 0.014, { p: [0, -0.068, 0] }), "#ffd53d")); // bangles
    elb.add(made(low));
  }
  // gulti (slingshot) in the left hand: stands upright when the arm points forward
  const gulti = new THREE.Group();
  gulti.position.y = -0.14;
  const wood = "#8a5a2c";
  gulti.add(
    made(
      [
        P(cyl(0.013, 0.015, 0.11, { p: [0, 0, 0.02], r: [Math.PI / 2, 0, 0] }), wood),
        P(cyl(0.011, 0.013, 0.09, { p: [0.03, 0, 0.105], r: [Math.PI / 2, 0, -0.42] }), wood),
        P(cyl(0.011, 0.013, 0.09, { p: [-0.03, 0, 0.105], r: [Math.PI / 2, 0, 0.42] }), wood),
      ],
      0.008,
    ),
  );
  const band = made([P(box(0.008, 1, 0.008, { p: [0.03, 0.5, 0], r: [0, 0, 0.055] }, 0.003), "#b3261e"), P(box(0.008, 1, 0.008, { p: [-0.03, 0.5, 0], r: [0, 0, -0.055] }, 0.003), "#b3261e"), P(ball(0.02, { p: [0, 1, 0], s: [1.6, 0.03, 1.2] }), "#3a2a20")], 0);
  band.position.z = 0.145;
  gulti.add(band);
  gulti.visible = false;
  r.elbL.add(gulti);
  r.extra.gulti = gulti;
  r.extra.band = band;
  // the gamcha bundle of mangoes carried on the back
  const sack = toon(xf(new THREE.SphereGeometry(0.12, 16, 12), { s: [1.1, 0.92, 0.9] }), 0.011, toonMat({ map: gamchaTex() }));
  (sack.material as THREE.MeshToonMaterial).map!.repeat.set(4, 3);
  sack.add(made([P(ball(0.035, { p: [0, 0.105, 0.03] }), "#d9352b"), P(cone(0.03, 0.08, { p: [0.03, 0.15, 0.04], r: [0.3, 0, -0.5] }), "#e9e2d0")]));
  sack.position.set(0, 0.2, -0.17);
  sack.visible = false;
  r.spine.add(sack);
  r.extra.sack = sack;
  return r;
}

export interface KidAnim {
  t: number; // seconds, keeps running
  phase: number; // run cycle
  speed: number; // px per second right now
  sprint: boolean;
  carry: number;
  shaking: boolean; // hands on a trunk
  shove: number; // 1 at each hard shake, fades to 0
  punch: number; // 1 just after shoving a rival or throwing something, fades
  shoot: number; // 1 just after firing the gulti, fades
  pitch: number; // gulti aim up/down in radians
  stun: boolean;
  caught: boolean;
  hidden: boolean;
  scared: boolean;
  cheer: number; // 1 just after stashing, fades
}

export function poseKid(r: Rig, a: KidAnim, dt: number): void {
  const p = r.clear();
  let face: KidFace = "idle";
  if (a.caught) {
    // kan dhora: hold both ears and do sit-ups
    const s = 0.5 - 0.5 * Math.cos(a.t * 5.4);
    p.y = -0.15 * s;
    p.lLx = p.lRx = 0.95 * s;
    p.kL = p.kR = 1.8 * s;
    p.lean = 0.1 * s;
    p.aLz = p.aRz = 1.2;
    p.eLz = p.eRz = 2.25;
    p.hdX = 0.22;
    face = "cry";
  } else if (a.stun) {
    const w = Math.sin(a.t * 19);
    p.roll = w * 0.16;
    p.lean = -0.22;
    p.aLz = 1.3 + w * 0.5;
    p.aRz = 1.3 - w * 0.5;
    p.aLx = p.aRx = 0.4;
    p.lLx = 0.35;
    p.lRx = -0.25;
    p.kR = 0.6;
    p.hdZ = Math.sin(a.t * 13) * 0.22;
    face = "hurt";
  } else {
    const w = Math.min(1, a.speed / 105);
    const sp = a.sprint ? 1 : 0;
    const s = Math.sin(a.phase);
    const c = Math.cos(a.phase);
    const A = (0.72 + 0.28 * sp) * w;
    const br = Math.sin(a.t * 2.3);
    p.lLx = s * A;
    p.lRx = -s * A;
    p.kL = (0.2 + 1.25 * Math.max(0, c)) * w;
    p.kR = (0.2 + 1.25 * Math.max(0, -c)) * w;
    p.y = Math.abs(s) * 0.04 * w + br * 0.005 * (1 - w);
    p.lean = (0.13 + 0.16 * sp + a.carry * 0.014) * w;
    p.spY = -s * 0.24 * w;
    p.hdY = s * 0.12 * w;
    p.aLx = -s * 0.95 * w;
    p.aRx = s * 0.95 * w;
    p.eL = p.eR = 0.2 + 1.2 * w;
    p.aLz = p.aRz = 0.13 + br * 0.03 * (1 - w);
    p.hdZ = Math.sin(a.t * 0.9) * 0.05 * (1 - w);
    face = a.carry >= 4 ? "cheeky" : w > 0.5 ? "run" : a.t % 3.4 < 0.13 ? "blink" : "idle";
    if (a.scared) face = "scared";
    if (a.carry > 0) {
      p.aRx = 2.5;
      p.aRz = 0.3;
      p.eR = 2.25;
      p.lean += 0.07 + a.carry * 0.012;
    }
    if (a.hidden) {
      // squat in the bush with just the head peeking out
      p.y -= 0.11;
      p.lLx += 0.8;
      p.lRx += 0.8;
      p.kL += 1.45;
      p.kR += 1.45;
      p.lean += 0.12;
      p.hdX -= 0.1;
      p.hdY = Math.sin(a.t * 1.4) * 0.5;
      face = "sneak";
    }
    if (a.cheer > 0.05 && a.carry === 0 && w < 0.5) {
      p.aLx = p.aRx = 2.7;
      p.aLz = p.aRz = 0.5;
      p.eL = p.eR = 0.2;
      p.y += Math.abs(Math.sin(a.t * 12)) * 0.07;
      face = "happy";
    }
    if (a.shaking) {
      // both hands on the trunk, throwing the whole body at it
      const k = Math.max(a.shove, 0.3 + 0.3 * Math.sin(a.t * 17));
      p.aLx = p.aRx = 1.3 + 0.25 * k;
      p.aLz = p.aRz = 0.1;
      p.eL = p.eR = 1.0 - 0.85 * k;
      p.lean = 0.06 + 0.34 * k;
      p.spY = 0;
      p.lLx = 0.55;
      p.lRx = -0.5;
      p.kL = 0.6;
      p.kR = 0.12;
      p.y = -0.035 + 0.02 * k;
      p.hdX = -0.35; // looking up at the mangoes
      p.hdY = 0;
      face = a.shove > 0.4 ? "run" : "aim";
    } else if (a.shoot > 0.05) {
      // gulti arm straight out, the other hand just let go of the band
      p.turn = -0.45;
      p.hdY = 0.4;
      p.spY = 0;
      p.aLx = Math.PI / 2 + a.pitch;
      p.aLz = 0.4;
      p.eL = 0.04;
      p.aRx = 1.4 + a.pitch * 0.6;
      p.aRz = 0.4;
      p.eR = 0.3 + 1.6 * Math.max(0, a.shoot - 0.6);
      p.lean += 0.08 * a.shoot;
      p.hdX = -a.pitch * 0.6;
      face = "aim";
    } else if (a.punch > 0.05) {
      p.aLx = p.aRx = 1.5;
      p.aLz = p.aRz = 0.05;
      p.eL = p.eR = 0.9 * (1 - a.punch);
      p.lean += 0.3 * a.punch;
      p.lLx = 0.5;
      p.lRx = -0.4;
      face = "run";
    }
  }
  r.face(`${face}:${r.style}`, kidFace(face, r.style));
  r.extra.gulti.visible = a.shoot > 0.05 && !a.stun && !a.caught;
  r.extra.band.scale.y = 0.05 + 0.3 * Math.max(0, a.shoot - 0.7) * 3.3;
  const sack = r.extra.sack;
  sack.visible = a.carry > 0;
  if (sack.visible) sack.scale.setScalar(0.62 + 0.085 * a.carry);
  r.apply(dt, a.caught ? 14 : a.shaking ? 30 : 24);
}

// ====================================================================== dadu
export function buildDadu(): Rig {
  const r = new Rig();
  const skin = "#b9794e";
  const white = "#f3eee0";
  const vest = "#cfc8b6";
  r.hunch = 0.15;
  r.hips.position.y = 0.8;
  const skirtGeo = new THREE.CylinderGeometry(0.18, 0.275, 0.52, 22, 1, true);
  skirtGeo.translate(0, -0.2, 0);
  const lt = lungiTex();
  lt.repeat.set(6, 2.5);
  const skirt = toon(skirtGeo, 0.012, toonMat({ map: lt, side: THREE.DoubleSide }));
  skirt.add(made([P(ball(0.055, { p: [0.04, 0.045, 0.17], s: [1.3, 0.9, 0.8] }), "#2f7fa8"), P(cyl(0.183, 0.19, 0.05, { p: [0, 0.045, 0] }), "#28698c")]));
  r.hips.add(skirt);
  r.extra.skirt = skirt;
  for (const side of [1, -1]) {
    const leg = side > 0 ? r.legL : r.legR;
    const knee = side > 0 ? r.kneL : r.kneR;
    leg.position.set(0.085 * side, -0.02, 0);
    leg.add(made([P(pill(0.05, 0.26, { p: [0, -0.18, 0] }), skin)]));
    knee.position.y = -0.37;
    knee.add(
      made([
        P(pill(0.04, 0.24, { p: [0, -0.16, 0] }), skin),
        P(ball(0.056, { p: [0, -0.345, 0.04], s: [1, 0.58, 1.85] }), skin),
        P(box(0.115, 0.024, 0.24, { p: [0, -0.385, 0.04] }, 0.01), "#3a2a20"),
        P(box(0.12, 0.026, 0.035, { p: [0, -0.35, 0.085] }, 0.008), "#7a4a2a"),
      ]),
    );
  }
  r.spine.position.y = 0.84;
  r.spine.add(
    made([
      P(ball(0.2, { p: [0, 0.11, 0.045], s: [1.04, 0.92, 0.98] }, 22), vest, white), // the belly
      P(pill(0.165, 0.1, { p: [0, 0.29, 0], s: [1.08, 1, 0.84] }), vest, white),
      P(ball(0.07, { p: [0.185, 0.395, 0] }), skin),
      P(ball(0.07, { p: [-0.185, 0.395, 0] }), skin),
      P(cyl(0.055, 0.062, 0.09, { p: [0, 0.47, 0] }), skin),
      P(ball(0.085, { p: [0, 0.44, 0.05], s: [1.25, 0.55, 0.8] }), skin), // chest showing above the vest's neckline
    ]),
  );
  // gamcha over the left shoulder
  const strip = mergeGeometries([
    xf(new THREE.BoxGeometry(0.1, 0.34, 0.022), { p: [0.13, 0.29, 0.155], r: [-0.1, 0, 0] }),
    xf(new THREE.BoxGeometry(0.1, 0.022, 0.31), { p: [0.13, 0.465, 0] }),
    xf(new THREE.BoxGeometry(0.1, 0.3, 0.022), { p: [0.13, 0.31, -0.15], r: [0.08, 0, 0] }),
  ])!;
  const gt = gamchaTex();
  gt.repeat.set(1.5, 4);
  r.spine.add(toon(strip, 0.009, toonMat({ map: gt })));
  r.head.position.set(0, 0.5, 0);
  r.head.scale.setScalar(1.16);
  r.head.add(
    made([
      P(ball(0.165, { p: [0, 0.15, 0], s: [1, 1.03, 0.98] }, 26), skin),
      P(ball(0.052, { p: [0.162, 0.14, 0], s: [0.5, 1, 0.8] }), skin),
      P(ball(0.052, { p: [-0.162, 0.14, 0], s: [0.5, 1, 0.8] }), skin),
      P(ball(0.034, { p: [0, 0.122, 0.165], s: [1, 1.15, 1] }), shade(skin, 0.85)),
      // beard
      P(ball(0.125, { p: [0, 0.03, 0.07], s: [1.12, 0.8, 0.82] }), white),
      P(cone(0.075, 0.17, { p: [0, -0.085, 0.115], r: [Math.PI + 0.3, 0, 0] }), white),
      P(ball(0.05, { p: [0.125, 0.075, 0.06] }), white),
      P(ball(0.05, { p: [-0.125, 0.075, 0.06] }), white),
      // tupi
      P(cyl(0.138, 0.152, 0.085, { p: [0, 0.285, -0.012] }, 20), white),
      P(ball(0.138, { p: [0, 0.326, -0.012], s: [1, 0.3, 1] }), white),
      // grey hair under the cap at the back
      P(dome(0.171, 1.9, { p: [0, 0.15, -0.012], r: [-1.25, 0, 0] }), "#cfcac0"),
    ]),
  );
  r.addFace(0.1675, 0.15, 1.03, 0.98);
  for (const side of [1, -1]) {
    const arm = side > 0 ? r.armL : r.armR;
    const elb = side > 0 ? r.elbL : r.elbR;
    arm.position.set(0.2 * side, 0.4, 0);
    arm.add(made([P(pill(0.05, 0.17, { p: [0, -0.12, 0] }), skin)]));
    elb.position.y = -0.25;
    elb.add(made([P(pill(0.041, 0.16, { p: [0, -0.11, 0] }), skin), P(ball(0.055, { p: [0, -0.24, 0] }), skin)]));
  }
  // the lathi: a bamboo stick held in the right hand
  const bamboo = "#cda85a";
  const lathi = made([
    P(cyl(0.017, 0.02, 1.25, { p: [0, -0.3, 0] }, 8), bamboo),
    ...[-0.75, -0.45, -0.15, 0.15].map((y) => P(cyl(0.023, 0.023, 0.018, { p: [0, y, 0] }, 8), "#96783a")),
  ]);
  lathi.position.set(0, -0.26, 0.03);
  r.elbR.add(lathi);
  r.extra.lathi = lathi;
  return r;
}

export type DaduMove = "sleep" | "wake" | "walk" | "look" | "chase" | "shout" | "scold" | "pant" | "ouch" | "slip" | "eat";
export interface DaduAnim {
  t: number;
  phase: number;
  speed: number; // px per second
  move: DaduMove;
  stateT: number; // seconds in this state
  level: number;
  throwT: number; // 1 just after throwing the sandal, fades
}

export function poseDadu(r: Rig, a: DaduAnim, dt: number): void {
  const p = r.clear();
  let face: DaduFace = a.level >= 3 ? "rage" : "angry";
  const s = Math.sin(a.phase);
  const c = Math.cos(a.phase);
  const walk = (A: number, knee: number, w: number): void => {
    p.lLx = s * A * w;
    p.lRx = -s * A * w;
    p.kL = (0.1 + knee * Math.max(0, c)) * w;
    p.kR = (0.1 + knee * Math.max(0, -c)) * w;
    p.y = Math.abs(s) * 0.03 * w;
    p.spY = -s * 0.12 * w;
  };
  const w = Math.min(1, a.speed / 70);
  switch (a.move) {
    case "sleep": {
      // flat on his back on the chouki, belly going up and down
      p.lean = -Math.PI / 2;
      p.y = 0.62;
      p.aLx = 0.55;
      p.eL = 1.5;
      p.aLz = 0.25;
      p.aRz = 0.3;
      p.hdX = -0.1;
      p.lLx = 0.05;
      p.lRx = -0.03;
      face = "sleep";
      break;
    }
    case "wake": {
      // springs up, stretching, already furious
      const u = Math.min(1, a.stateT / 0.75);
      p.aLx = p.aRx = 2.6 * (1 - u) + 0.3;
      p.aLz = p.aRz = 0.7;
      p.y = Math.sin(u * Math.PI) * 0.12;
      break;
    }
    case "eat": {
      // at the door with a plate: hand to mouth, again and again, and nothing else matters
      const bite = Math.sin(a.t * 7);
      p.aLx = 0.9 + bite * 0.25;
      p.eL = 1.9 + bite * 0.25;
      p.aLz = -0.15;
      p.aRx = 0.3;
      p.eR = 0.4;
      p.hdX = 0.12 + bite * 0.06;
      p.y = Math.abs(bite) * 0.012;
      face = "sleep";
      break;
    }
    case "walk": {
      // old man's walk: one hand behind the back, stick tapping
      walk(0.42, 0.7, w);
      p.aLx = -0.55;
      p.eL = 0.9;
      p.aLz = -0.1;
      p.aRx = 0.35 + s * 0.3 * w;
      p.eR = 0.5;
      p.aRz = 0.15;
      p.lean = 0.05;
      p.hdY = Math.sin(a.t * 1.5) * 0.55;
      face = "look";
      break;
    }
    case "look": {
      // hand over the eyes, peering
      p.aLx = 2.25;
      p.aLz = 0.5;
      p.eL = 2.0;
      p.aRx = 0.3;
      p.eR = 0.4;
      p.lean = 0.12;
      p.hdX = 0.05;
      walk(0.42, 0.7, w);
      face = "look";
      break;
    }
    case "chase": {
      walk(0.85, 1.25, 1);
      p.lean = 0.26;
      p.aRx = 2.75 + Math.sin(a.t * 11) * 0.3;
      p.aRz = 0.25;
      p.eR = 0.35;
      p.aLx = 0.5 - s * 0.5;
      p.eL = 1.3;
      p.hdX = -0.12;
      if (a.throwT > 0.05) {
        p.aLx = 3.0 - 2.6 * (1 - a.throwT);
        p.eL = 0.3;
      }
      break;
    }
    case "scold": {
      p.aRx = 1.55 + Math.sin(a.t * 9) * 0.45;
      p.eR = 0.5;
      p.aLz = 0.75;
      p.eLz = 1.5;
      p.eL = 0.4;
      p.hdX = 0.32;
      p.lean = 0.1;
      p.y = Math.abs(Math.sin(a.t * 9)) * 0.02;
      break;
    }
    case "shout": {
      // stopped at the edge of his land: stick shaking high, other fist pumping, leaning into the shout
      const sh = Math.sin(a.t * 14);
      p.aRx = 2.9 + sh * 0.28;
      p.aRz = 0.3;
      p.eR = 0.3;
      p.aLx = 1.5 + Math.sin(a.t * 14 + 1.6) * 0.3;
      p.eL = 1.5;
      p.lean = 0.2;
      p.hdX = -0.2;
      p.lLx = 0.18;
      p.lRx = -0.18;
      p.y = Math.abs(sh) * 0.03;
      face = "rage";
      break;
    }
    case "pant": {
      const b = Math.sin(a.t * 6);
      p.spX = 0.6 + b * 0.06;
      p.lean = 0.08;
      p.aLx = p.aRx = 0.75;
      p.eL = p.eR = 0.25;
      p.lLx = p.lRx = 0.25;
      p.kL = p.kR = 0.5;
      p.y = -0.05 + b * 0.012;
      p.hdX = 0.2;
      face = "tired";
      break;
    }
    case "slip": {
      // feet fly up, lands flat on his back, legs kicking
      const u = Math.min(1, a.stateT / 0.28);
      const kick = Math.sin(a.t * 13);
      p.lean = -1.45 * u;
      p.y = 0.2 * u + Math.sin(u * Math.PI) * 0.35;
      p.lLx = (1.25 + kick * 0.35) * u;
      p.lRx = (0.95 - kick * 0.35) * u;
      p.kL = 0.5 + kick * 0.3;
      p.kR = 0.5 - kick * 0.3;
      p.aLx = p.aRx = 1.2;
      p.aLz = p.aRz = 1.1 + kick * 0.25;
      p.eL = p.eR = 0.4;
      p.hdX = -0.3;
      face = "ouch";
      break;
    }
    case "ouch": {
      p.aLx = p.aRx = 2.7;
      p.eL = p.eR = 2.0;
      p.aLz = p.aRz = 0.4;
      p.lean = -0.12;
      p.y = Math.abs(Math.sin(a.t * 14)) * 0.08;
      p.kL = 0.6;
      face = "ouch";
      break;
    }
  }
  r.face(face, daduFace(face));
  const skirt = r.extra.skirt;
  const run = a.move === "chase" ? 1 : a.move === "walk" || a.move === "look" ? w * 0.5 : 0;
  skirt.rotation.set(s * 0.13 * run, 0, c * 0.05 * run);
  r.apply(dt, a.move === "sleep" ? 6 : a.move === "wake" ? 9 : 20);
}

// ====================================================================== dog
export interface DogRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Group[]; // front-left, front-right, back-left, back-right
}

export function buildDog(): DogRig {
  const tan = "#c98a4b";
  const cream = "#f1dcb8";
  const dark = "#8a5a2c";
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.34;
  root.add(body);
  body.add(
    made([
      P(pill(0.105, 0.26, { r: [Math.PI / 2, 0, 0] }), tan),
      P(ball(0.125, { p: [0, 0.005, 0.13] }), tan),
      P(ball(0.095, { p: [0, -0.035, 0.02], s: [0.9, 0.75, 1.9] }), cream),
      P(ball(0.07, { p: [0.03, 0.07, -0.08], s: [1.2, 0.5, 1.4] }), dark), // a darker patch on the back
    ]),
  );
  const head = new THREE.Group();
  head.position.set(0, 0.11, 0.24);
  head.add(
    made([
      P(ball(0.1, { p: [0, 0.04, 0.03] }), tan),
      P(pill(0.046, 0.06, { p: [0, 0.012, 0.13], r: [Math.PI / 2, 0, 0] }), cream),
      P(ball(0.021, { p: [0, 0.03, 0.19] }), "#1c1512"),
      P(cone(0.042, 0.1, { p: [0.065, 0.135, 0.005], r: [0, 0, -0.35] }), dark),
      P(cone(0.042, 0.1, { p: [-0.065, 0.135, 0.005], r: [0, 0, 0.35] }), dark),
      P(ball(0.017, { p: [0.045, 0.072, 0.108] }), "#1c1512"),
      P(ball(0.017, { p: [-0.045, 0.072, 0.108] }), "#1c1512"),
      P(ball(0.02, { p: [0, -0.02, 0.15], s: [1.4, 0.5, 1] }), "#d8546a"), // tongue
    ]),
  );
  body.add(head);
  const tail = new THREE.Group();
  tail.position.set(0, 0.05, -0.2);
  tail.add(
    made([
      P(
        tube(
          [
            [0, 0, 0],
            [0, 0.1, -0.07],
            [0, 0.2, -0.04],
            [0, 0.23, 0.04],
          ],
          0.027,
          0.012,
        ),
        tan,
      ),
      P(ball(0.016, { p: [0, 0.23, 0.045] }), cream),
    ]),
  );
  body.add(tail);
  const legs: THREE.Group[] = [];
  for (const z of [0.14, -0.14]) {
    for (const x of [0.066, -0.066]) {
      const leg = new THREE.Group();
      leg.position.set(x, -0.04, z);
      leg.add(made([P(pill(0.03, 0.19, { p: [0, -0.125, 0] }), tan), P(ball(0.037, { p: [0, -0.25, 0.012], s: [1, 0.62, 1.35] }), cream)]));
      body.add(leg);
      legs.push(leg);
    }
  }
  return { root, body, head, tail, legs };
}

export function poseDog(d: DogRig, state: "sleep" | "bark" | "chase" | "return", t: number, phase: number, stateT: number, dt: number): void {
  const a = 1 - Math.exp(-dt * 16);
  const ease = (o: THREE.Object3D, k: "x" | "y" | "z", v: number): void => void (o.rotation[k] += (v - o.rotation[k]) * a);
  let y = 0.34;
  let pitch = 0;
  let headX = 0;
  let tailX = 0;
  const leg = [0, 0, 0, 0];
  if (state === "sleep") {
    y = 0.15;
    leg[0] = leg[1] = -1.45;
    leg[2] = leg[3] = -1.3;
    headX = 0.55;
    tailX = -1.6;
  } else if (state === "bark") {
    const b = Math.max(0, Math.sin(stateT * 20));
    pitch = -0.15 - b * 0.12;
    headX = -0.35 - b * 0.3;
    leg[0] = leg[1] = -0.3;
    tailX = 0.2;
    y = 0.35 + b * 0.03;
  } else {
    const fast = state === "chase" ? 1 : 0.45;
    const s = Math.sin(phase);
    leg[0] = s * 0.95 * fast;
    leg[1] = Math.sin(phase + 0.6) * 0.95 * fast;
    leg[2] = -Math.sin(phase + 0.3) * 0.95 * fast;
    leg[3] = -Math.sin(phase + 0.9) * 0.95 * fast;
    pitch = Math.sin(phase + 0.4) * 0.14 * fast;
    y = 0.34 + Math.abs(Math.cos(phase)) * 0.06 * fast;
    headX = -0.1 - pitch * 0.5;
    tailX = 0.1 + Math.sin(t * 16) * 0.1;
  }
  d.body.position.y += (y - d.body.position.y) * a;
  ease(d.body, "x", pitch);
  ease(d.head, "x", headX);
  ease(d.tail, "x", tailX);
  d.tail.rotation.z = state === "sleep" ? 0 : Math.sin(t * 13) * 0.35;
  d.legs.forEach((l, i) => ease(l, "x", leg[i]));
}

// ====================================================================== goose
/**
 * The guard at the basket. look 0 = a plain white goose, 1 = an angry one (red neck-cloth, frowning),
 * 2 = the big swan king with a crown.
 */
export function buildGoose(look = 0): THREE.Group {
  const g = new THREE.Group();
  const white = "#fbf8f0";
  const orange = look === 2 ? "#e8641c" : "#f08a1c";
  const body = made([
    P(ball(0.15, { p: [0, 0.27, 0], s: [0.85, 0.8, 1.3] }), white),
    P(cone(0.07, 0.16, { p: [0, 0.31, -0.2], r: [-1.1, 0, 0] }), white),
    P(ball(0.09, { p: [0.1, 0.28, -0.02], s: [0.35, 0.7, 1.2] }), "#e6e0d2"),
    P(ball(0.09, { p: [-0.1, 0.28, -0.02], s: [0.35, 0.7, 1.2] }), "#e6e0d2"),
    P(cyl(0.014, 0.014, 0.16, { p: [0.05, 0.08, 0] }), orange),
    P(cyl(0.014, 0.014, 0.16, { p: [-0.05, 0.08, 0] }), orange),
    P(box(0.07, 0.015, 0.1, { p: [0.05, 0.008, 0.03] }, 0.006), orange),
    P(box(0.07, 0.015, 0.1, { p: [-0.05, 0.008, 0.03] }, 0.006), orange),
  ]);
  const neck = new THREE.Group();
  neck.position.set(0, 0.33, 0.14);
  neck.add(
    made([
      P(
        tube(
          [
            [0, 0, 0],
            [0, 0.13, 0.05],
            [0, 0.27, 0.03],
            [0, 0.33, 0.07],
          ],
          0.045,
          0.032,
        ),
        white,
      ),
      P(ball(0.055, { p: [0, 0.34, 0.08] }), white),
      P(cone(0.03, 0.1, { p: [0, 0.33, 0.16], r: [Math.PI / 2, 0, 0] }), orange),
      P(ball(0.011, { p: [0.035, 0.36, 0.11] }), "#1c1512"),
      P(ball(0.011, { p: [-0.035, 0.36, 0.11] }), "#1c1512"),
      // angry brows and a red cloth round the neck
      ...(look >= 1
        ? [
            P(box(0.05, 0.012, 0.014, { p: [0.03, 0.385, 0.115], r: [0, 0, -0.5] }, 0.004), "#1c1512"),
            P(box(0.05, 0.012, 0.014, { p: [-0.03, 0.385, 0.115], r: [0, 0, 0.5] }, 0.004), "#1c1512"),
            P(cyl(0.05, 0.054, 0.045, { p: [0, 0.1, 0.035] }, 10), "#d8332a"),
            P(cone(0.035, 0.09, { p: [0, 0.05, 0.085], r: [Math.PI, 0, 0] }), "#d8332a"),
          ]
        : []),
      // the king's crown
      ...(look === 2
        ? [
            P(cyl(0.045, 0.04, 0.035, { p: [0, 0.405, 0.07] }, 8), "#ffc928"),
            ...[0, 1, 2, 3, 4].map((i) => P(cone(0.014, 0.04, { p: [Math.cos(i * 1.257) * 0.036, 0.44, 0.07 + Math.sin(i * 1.257) * 0.036] }), "#ffc928")),
            P(ball(0.012, { p: [0, 0.41, 0.115] }), "#d8332a"),
          ]
        : []),
    ]),
  );
  g.add(body, neck);
  g.userData.neck = neck;
  g.scale.setScalar([1, 1.22, 1.75][look]);
  return g;
}

// ====================================================================== small things
// ====================================================================== visitors
function grownLegs(r: Rig, skin: string): void {
  for (const side of [1, -1]) {
    const leg = side > 0 ? r.legL : r.legR;
    const knee = side > 0 ? r.kneL : r.kneR;
    leg.position.set(0.085 * side, -0.02, 0);
    leg.add(made([P(pill(0.052, 0.26, { p: [0, -0.18, 0] }), skin)]));
    knee.position.y = -0.37;
    knee.add(made([P(pill(0.042, 0.24, { p: [0, -0.16, 0] }), skin), P(ball(0.056, { p: [0, -0.345, 0.04], s: [1, 0.58, 1.85] }), skin), P(box(0.115, 0.024, 0.24, { p: [0, -0.385, 0.04] }, 0.01), "#3a2a20")]));
  }
}
function grownArms(r: Rig, sleeve: string, skin: string, y: number, cuff?: string): void {
  for (const side of [1, -1]) {
    const arm = side > 0 ? r.armL : r.armR;
    const elb = side > 0 ? r.elbL : r.elbR;
    arm.position.set(0.2 * side, y, 0);
    arm.add(made([P(pill(0.054, 0.17, { p: [0, -0.12, 0] }), sleeve)]));
    elb.position.y = -0.25;
    elb.add(made([P(pill(0.042, 0.16, { p: [0, -0.11, 0] }), skin), P(ball(0.056, { p: [0, -0.24, 0] }), skin), ...(cuff ? [P(cyl(0.05, 0.05, 0.03, { p: [0, -0.17, 0] }, 10), cuff)] : [])]));
  }
}

/** The ফেরিওয়ালা: a hawker with a wide basket of goods on his head and a hand bell. */
export function buildHawker(): Rig {
  const r = new Rig();
  const skin = "#a9683f";
  const shirt = "#2f9c86";
  const hair = "#1a1210";
  r.hunch = 0.03;
  r.hips.position.y = 0.8;
  const skirtGeo = new THREE.CylinderGeometry(0.17, 0.24, 0.42, 20, 1, true);
  skirtGeo.translate(0, -0.15, 0);
  const lt = lungiTex();
  lt.repeat.set(5, 2);
  r.hips.add(toon(skirtGeo, 0.012, toonMat({ map: lt, color: "#ffc98a", side: THREE.DoubleSide })));
  grownLegs(r, skin);
  r.spine.position.y = 0.84;
  r.spine.add(
    made([
      P(pill(0.165, 0.22, { p: [0, 0.22, 0], s: [1.06, 1, 0.8] }), shirt),
      P(ball(0.075, { p: [0.185, 0.395, 0] }), shirt),
      P(ball(0.075, { p: [-0.185, 0.395, 0] }), shirt),
      P(cyl(0.055, 0.062, 0.09, { p: [0, 0.47, 0] }), skin),
      P(box(0.04, 0.3, 0.02, { p: [0, 0.24, 0.136] }, 0.008), "#fff3d6"),
    ]),
  );
  const gt = gamchaTex();
  gt.repeat.set(4, 1);
  r.spine.add(toon(new THREE.TorusGeometry(0.09, 0.036, 8, 18).rotateX(Math.PI / 2).translate(0, 0.45, 0), 0.009, toonMat({ map: gt })));
  r.head.position.set(0, 0.5, 0);
  r.head.scale.setScalar(1.12);
  r.head.add(
    made([
      P(ball(0.165, { p: [0, 0.15, 0], s: [1, 1.03, 0.98] }, 26), skin),
      P(ball(0.052, { p: [0.162, 0.14, 0], s: [0.5, 1, 0.8] }), skin),
      P(ball(0.052, { p: [-0.162, 0.14, 0], s: [0.5, 1, 0.8] }), skin),
      P(ball(0.034, { p: [0, 0.122, 0.165], s: [1, 1.15, 1] }), shade(skin, 0.85)),
      // moustache
      P(ball(0.04, { p: [0.042, 0.088, 0.152], s: [1.5, 0.5, 0.6] }), hair),
      P(ball(0.04, { p: [-0.042, 0.088, 0.152], s: [1.5, 0.5, 0.6] }), hair),
      P(dome(0.172, 1.35, { p: [0, 0.155, -0.012], r: [-0.35, 0, 0] }), hair),
      // the cloth ring that pads the basket
      P(cyl(0.1, 0.115, 0.05, { p: [0, 0.325, 0] }, 16), "#d9352b"),
      // the basket and what he sells: green coconuts, packets of chanachur, a string of firecrackers
      P(cyl(0.4, 0.27, 0.13, { p: [0, 0.415, 0] }, 20), "#c79a4b", "#a87a35"),
      P(cyl(0.415, 0.415, 0.028, { p: [0, 0.485, 0] }, 20), "#8a6128"),
      P(ball(0.1, { p: [0.17, 0.53, 0.08] }), "#5fae3a"),
      P(ball(0.1, { p: [-0.02, 0.54, 0.2] }), "#6dbb45"),
      P(ball(0.095, { p: [-0.2, 0.53, 0.02] }), "#4f9c35"),
      P(box(0.13, 0.16, 0.09, { p: [0.05, 0.56, -0.16], r: [0.2, 0.3, 0] }), "#ffb02e"),
      P(box(0.12, 0.15, 0.08, { p: [-0.14, 0.55, -0.18], r: [0.1, -0.4, 0.1] }), "#e8452e"),
      P(box(0.1, 0.14, 0.08, { p: [0.23, 0.55, -0.1], r: [0, 0.6, -0.1] }), "#3d8fd6"),
      P(cyl(0.035, 0.035, 0.2, { p: [0.02, 0.6, 0.0], r: [0, 0, 0.5] }, 8), "#d9352b"),
    ]),
  );
  r.addFace(0.1675, 0.15, 1.03, 0.98);
  grownArms(r, shirt, skin, 0.4);
  const bell = made([P(cyl(0.012, 0.012, 0.08, {}, 6), "#6b4a2a"), P(cone(0.06, 0.09, { p: [0, -0.08, 0] }, 12), "#e0b23a"), P(ball(0.02, { p: [0, -0.135, 0] }), "#8a6a1a")]);
  bell.position.set(0, -0.28, 0.04);
  r.elbR.add(bell);
  r.extra.bell = bell;
  return r;
}

/** Walks with one hand up steadying the basket; the other rings the bell. */
export function poseHawker(r: Rig, t: number, phase: number, speed: number, dt: number): void {
  const p = r.clear();
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const w = Math.min(1, speed / 70);
  p.lLx = s * 0.5 * w;
  p.lRx = -s * 0.5 * w;
  p.kL = (0.08 + 0.7 * Math.max(0, c)) * w;
  p.kR = (0.08 + 0.7 * Math.max(0, -c)) * w;
  p.y = Math.abs(s) * 0.03 * w;
  p.aLx = 2.7;
  p.aLz = 0.42;
  p.eL = 0.3;
  const ring = Math.sin(t * 2.1) > 0.1 ? Math.sin(t * 24) : 0;
  p.aRx = 0.75 + (1 - w) * 0.35;
  p.aRz = 0.2;
  p.eR = 1.2 + ring * 0.4;
  p.hdY = Math.sin(t * 0.8) * 0.22 * (1 - w);
  r.extra.bell.rotation.z = ring * 0.5;
  r.face("hawker", kidFace("happy"));
  r.apply(dt, 16);
}

/** দাদি: white sari with a red border, the end pulled over her head, a ladle in her hand. */
export function buildDadi(): Rig {
  const r = new Rig();
  const skin = "#c08a5e";
  const white = "#f6f1e4";
  const red = "#c8322b";
  r.hunch = 0.1;
  r.hips.position.y = 0.74;
  // the sari falls to the ground
  r.hips.add(made([P(cyl(0.2, 0.3, 0.7, { p: [0, -0.37, 0] }, 20), white), P(cyl(0.302, 0.308, 0.07, { p: [0, -0.69, 0] }, 20), red)]));
  r.spine.position.y = 0.76;
  r.spine.add(
    made([
      P(ball(0.18, { p: [0, 0.1, 0.02], s: [1.05, 0.95, 0.9] }, 20), white),
      P(pill(0.155, 0.1, { p: [0, 0.28, 0], s: [1.08, 1, 0.84] }), white),
      P(box(0.075, 0.5, 0.03, { p: [0.03, 0.25, 0.135], r: [0.1, 0, -0.55] }, 0.01), red), // the border crossing the chest
      P(cyl(0.05, 0.058, 0.08, { p: [0, 0.45, 0] }), skin),
    ]),
  );
  r.head.position.set(0, 0.47, 0);
  r.head.scale.setScalar(1.12);
  r.head.add(
    made([
      P(ball(0.165, { p: [0, 0.15, 0], s: [1, 1.03, 0.98] }, 26), skin),
      P(ball(0.034, { p: [0, 0.122, 0.165], s: [1, 1.15, 1] }), shade(skin, 0.85)),
      P(dome(0.171, 1.2, { p: [0, 0.152, -0.008], r: [-0.2, 0, 0] }), "#d8d3c8"), // grey hair
      P(dome(0.187, 1.8, { p: [0, 0.155, -0.03], r: [-0.8, 0, 0] }), white, "#fffdf6"), // the sari over her head
      P(ball(0.016, { p: [0.05, 0.112, 0.166] }), "#e8b923"), // nose pin
    ]),
  );
  r.head.add(toon(new THREE.TorusGeometry(0.186, 0.014, 6, 26).rotateX(Math.PI / 2 - 0.8).translate(0, 0.165, -0.022), 0.006, toonMat({ color: red })));
  r.addFace(0.1675, 0.15, 1.03, 0.98);
  grownArms(r, white, skin, 0.38, red);
  // the ladle
  const ladle = made([P(cyl(0.014, 0.016, 0.46, { p: [0, -0.2, 0] }, 8), "#8a6128"), P(ball(0.07, { p: [0, -0.45, 0], s: [1, 0.6, 1] }), "#b8bcc2")]);
  ladle.position.set(0, -0.2, 0.03);
  r.elbR.add(ladle);
  return r;
}

/** Stands in the doorway, one hand on her hip, shaking the ladle. */
export function poseDadi(r: Rig, t: number, dt: number): void {
  const p = r.clear();
  p.aLx = -0.25;
  p.aLz = 0.8;
  p.eL = 1.5;
  p.aRx = 2.25 + Math.sin(t * 9) * 0.25;
  p.aRz = 0.35;
  p.eR = 0.55 + Math.sin(t * 9 + 1) * 0.3;
  p.spZ = Math.sin(t * 4.5) * 0.04;
  p.y = Math.abs(Math.sin(t * 4.5)) * 0.02;
  r.face("dadi", kidFace("run", FACE.lashes));
  r.apply(dt, 14);
}

export function buildSandal(): THREE.Mesh {
  return made([P(box(0.12, 0.03, 0.27, {}, 0.012), "#3a2a20"), P(box(0.13, 0.03, 0.04, { p: [0, 0.025, 0.05] }, 0.01), "#7a4a2a")]);
}
export function buildStone(): THREE.Mesh {
  return made([P(ball(0.035, {}, 8), "#8c8a86")], 0.008);
}
/** A firecracker: red paper tube with a fuse. */
export function buildPotka(): THREE.Mesh {
  return made([P(cyl(0.028, 0.028, 0.12, {}, 8), "#d6352a"), P(cyl(0.029, 0.029, 0.02, { p: [0, 0.03, 0] }, 8), "#ffd21e"), P(cyl(0.005, 0.005, 0.06, { p: [0, 0.085, 0], r: [0, 0, 0.3] }, 5), "#3a2a20")], 0.008);
}
