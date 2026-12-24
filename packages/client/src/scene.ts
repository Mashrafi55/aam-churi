import { DADU, EVENTS, GULTI, KID, LAYOUT, MANGO_TYPES, GOLDEN, SHAKE, TICKS, roofPoint, ROOF_Z, stashCount, stashValue, type Ev, type Shot, type Simulation } from "@aam/game";
import { num, t as tr } from "./lines.bn";
import * as THREE from "three";
import { MANGO_LOOK, STALK_LEN, mangoGeo, mangoHalf, peelGeo, stalkGeo } from "./mango";
import { Rig, buildDadi, buildDadu, buildDog, buildGoose, buildHawker, buildKid, buildPotka, buildSandal, buildStone, poseDadi, poseDadu, poseDog, poseHawker, poseKid, type DaduMove, type DogRig, type KidAnim, type Outfit } from "./models";
import { VERT, outlineMat, toon, toonMat } from "./toon";
import { KID_COLORS, S } from "./view";
import { CROWN, SKY_LOW, buildWorld, type World } from "./world3d";

export type Who = number | "dadu" | "dog" | "hawker" | "dadi";
export interface Target {
  kind: Shot["kind"];
  id: number;
  dist: number; // px from the player
  label: string;
  pos: THREE.Vector3; // metres
}
export interface FrameOpts {
  play: boolean; // false = menu background
  target: Target | null; // what the gulti would hit right now (null = no stones, or nothing in front)
  guard: number; // level of the guard at the player's basket (0 = none)
}
export interface Names {
  dog: string;
  dadu: string;
  roof: string;
}
/** Mangoes are drawn a little bigger on the tree than on the ground, and smaller in the basket. */
const HANG = 1.75;
const HEAP = 1.2; // mangoes in a basket pile are drawn big, so the pile reads from the camera
const MANGO_CAP = 260; // per kind: hanging + on the ground + four basket piles

const angleDiff = (a: number, b: number): number => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * The camera: high up on the south side, looking down and north at the kid. It never turns, so "up" on the
 * stick is always "up" on the screen. pitch = how steeply it looks down (radians; 1.57 would be straight down).
 */
const VIEW = { pitch: 0.92, fov: 38, across: 6.2, deep: 9.6, minScale: 62 }; // metres of ground shown: across a tall phone / top-to-bottom on a wide screen; never fewer than minScale screen px per metre
const FADED = 0.24; // how solid a tree top stays when somebody is behind it

interface KidView {
  rig: Rig;
  anim: KidAnim;
  rot: number;
  tag: HTMLElement | null;
}
interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  grav: number;
  flat: number;
  spin: number;
  col: THREE.Color;
}
interface Bubble {
  el: HTMLElement;
  who: Who;
  until: number;
}
interface Floater {
  el: HTMLElement;
  pos: THREE.Vector3;
  until: number;
}

/** A small picture of slanting rain that repeats; the style sheet slides it down the screen. */
function rainTile(): string {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.strokeStyle = "rgba(225,238,255,0.6)";
  x.lineWidth = 1.5;
  x.lineCap = "round";
  for (let i = 0; i < 13; i++) {
    const px = (i * 53) % 128;
    const py = (i * 89) % 128;
    for (const ox of [-128, 0, 128]) for (const oy of [-128, 0, 128]) (x.beginPath(), x.moveTo(px + ox, py + oy), x.lineTo(px + ox - 9, py + oy + 18), x.stroke());
  }
  return c.toDataURL();
}

export class Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.12, 700);
  private world: World;
  private kids: KidView[] = [];
  private dadu = buildDadu();
  private daduAnim = { t: 0, phase: 0, speed: 0, move: "sleep" as DaduMove, stateT: 0, level: 1, throwT: 0 };
  private daduRot = 0;
  private dog: DogRig = buildDog();
  private dogPhase = 0;
  private dogRot = 0;
  private purses: HTMLElement[] = [];
  private look: Outfit = "";
  /** The guards at the player's basket: which birds stand there depends on the level. */
  private geese: THREE.Group[] = [];
  private guardLv = -1;
  private gooseT = 0;
  private alarmT = 0; // seconds the "thief at your basket" warning has left
  private hawker = buildHawker();
  private hawkerRot = 0;
  private hawkerPhase = 0;
  private dealRing: THREE.Mesh;
  private dadi = buildDadi();
  private dadiOn = false;
  private dadiShow = 0;
  private ripeRing: THREE.Mesh;
  private ripeTag: HTMLElement;
  private storm = 0; // how dark and windy it is right now, 0..1
  private stormShown = -1;
  private wind = 0; // sideways push on flying leaves, m/s
  private stormEl: HTMLElement;
  private boltEl: HTMLElement;
  private hemi = new THREE.HemisphereLight("#d6ecff", "#86a85a", 1.55);
  private mangoes: THREE.InstancedMesh[] = []; // one batch per kind of mango
  private mangoInk: THREE.InstancedMesh[] = [];
  private mangoN: number[] = [];
  private stalks: THREE.InstancedMesh;
  private stalkInk: THREE.InstancedMesh;
  private swing: number[] = []; // how hard each tree is shaking right now, 0..1
  private fruitSeen: number[] = [];
  private born: number[][] = []; // when each mango on each tree grew back
  private peels: THREE.Mesh[] = [];
  private potkas: THREE.Mesh[] = [];
  private flash: THREE.PointLight;
  private stones: THREE.Mesh[] = [];
  private sandals: THREE.Mesh[] = [];
  private cone: THREE.Group;
  private coneMeshes: THREE.Mesh[] = [];
  private beam: THREE.Mesh;
  private puffs: Puff[] = [];
  private puffMesh: THREE.InstancedMesh;
  private bubbles: Bubble[] = [];
  private floaters: Floater[] = [];
  private marks: Record<string, HTMLElement> = {};
  private reticle: HTMLElement;
  private sun: THREE.DirectionalLight;
  private t = 0;
  private w = 1;
  private h = 1;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camReady = false;
  private shakeAmt = 0;
  private camWant = new THREE.Vector3();
  private lead = new THREE.Vector2(); // the camera looks a little ahead of where the kid is going
  private zoom = 0; // pulls back a touch while sprinting
  private quality = 1;
  private slow = 0;
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();
  private q2 = new THREE.Quaternion();
  private sc = new THREE.Vector3();
  private col = new THREE.Color();
  private landed = new Set<number>();

  constructor(canvas: HTMLCanvasElement, private overlay: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.Fog(SKY_LOW, 38, 150);
    this.world = buildWorld();
    this.scene.add(this.world.group, this.world.sky);

    const cx = (LAYOUT.w * S) / 2;
    const cz = (LAYOUT.h * S) / 2;
    this.sun = new THREE.DirectionalLight("#fff3d8", 2.5);
    this.sun.position.set(cx + 14, 30, cz + 11);
    this.sun.target.position.set(cx, 0, cz);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 5, far: 80 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    // the storm: a dark sheet with rain over the picture, and a white sheet for lightning
    this.stormEl = this.el("storm");
    this.stormEl.style.backgroundImage = `url(${rainTile()})`;
    this.boltEl = this.el("bolt");
    this.stormEl.style.display = this.boltEl.style.display = "";

    for (let i = 0; i < 4; i++) {
      const rig = buildKid(i);
      this.scene.add(rig.root);
      let tag: HTMLElement | null = null;
      if (i > 0) {
        tag = this.el("tag");
        tag.style.setProperty("--c", KID_COLORS[i]);
      }
      this.kids.push({ rig, rot: 0, tag, anim: { t: i * 1.7, phase: 0, speed: 0, sprint: false, carry: 0, shaking: false, shove: 0, punch: 0, shoot: 0, pitch: 0.3, stun: false, caught: false, hidden: false, scared: false, cheer: 0 } });
    }
    this.purses = KID_COLORS.map((c) => {
      const el = this.el("tag purse");
      el.style.setProperty("--c", c);
      return el;
    });
    this.scene.add(this.dadu.root, this.dog.root);
    // visitors: the hawker walks in; dadi stands by the door when she calls dadu
    this.hawker.root.visible = this.dadi.root.visible = false;
    this.dadi.root.position.set((LAYOUT.house.x + LAYOUT.house.w / 2 + 40) * S, 0, (LAYOUT.house.y + LAYOUT.house.h + 14) * S);
    this.scene.add(this.hawker.root, this.dadi.root);
    const ring = (inner: number, outer: number, color: string): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.06;
      m.renderOrder = 1;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    this.dealRing = ring(EVENTS.hawkerRange * S - 0.1, EVENTS.hawkerRange * S, "#39d98a"); // step inside to deal with the hawker
    this.ripeRing = ring(1.3, 1.6, "#ffb400");
    this.ripeTag = this.el("tag ripe");
    this.xray(this.kids[0].rig.root, KID_COLORS[0]);
    this.xray(this.dadu.root, "#b3261c");

    // mangoes: one batch per kind (hanging, lying on the ground and heaped in baskets all come from it)
    MANGO_LOOK.forEach((_, type) => {
      const geo = mangoGeo(type);
      const mat = type === GOLDEN ? toonMat({ vertexColors: true, emissive: "#7a4a00", emissiveIntensity: 0.9 }) : VERT;
      const mesh = new THREE.InstancedMesh(geo, mat, MANGO_CAP);
      const ink = new THREE.InstancedMesh(geo, outlineMat(0.01), MANGO_CAP);
      ink.instanceMatrix = mesh.instanceMatrix;
      mesh.castShadow = true;
      mesh.frustumCulled = ink.frustumCulled = false;
      mesh.count = ink.count = 0;
      this.mangoes.push(mesh);
      this.mangoInk.push(ink);
      this.scene.add(mesh, ink);
    });
    const sg = stalkGeo();
    this.stalks = new THREE.InstancedMesh(sg, VERT, 100);
    this.stalkInk = new THREE.InstancedMesh(sg, outlineMat(0.007), 100);
    this.stalkInk.instanceMatrix = this.stalks.instanceMatrix;
    this.stalks.frustumCulled = this.stalkInk.frustumCulled = false;
    this.scene.add(this.stalks, this.stalkInk);
    this.world.trees.forEach(() => (this.swing.push(0), this.fruitSeen.push(0), this.born.push(new Array(7).fill(-9))));

    const pg = peelGeo();
    for (let i = 0; i < 6; i++) {
      const m = toon(pg, 0.008);
      m.visible = false;
      this.peels.push(m);
      this.scene.add(m);
    }
    for (let i = 0; i < 2; i++) (this.potkas.push(buildPotka()), this.scene.add(this.potkas[i]));
    this.flash = new THREE.PointLight("#ffb040", 0, 14, 1.5);
    this.scene.add(this.flash);

    for (let i = 0; i < 8; i++) (this.stones.push(buildStone()), this.scene.add(this.stones[i]));
    for (let i = 0; i < 3; i++) (this.sandals.push(buildSandal()), this.scene.add(this.sandals[i]));

    // where dadu is looking: a fan on the ground, one per temper level
    this.cone = new THREE.Group();
    for (let lv = 1; lv <= 3; lv++) {
      const half = DADU.sightHalfAngle[lv];
      const m = new THREE.Mesh(new THREE.CircleGeometry(DADU.sightRange[lv] * S, 28, -half, half * 2), new THREE.MeshBasicMaterial({ color: "#ffd21e", transparent: true, opacity: 0.2, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.05;
      m.renderOrder = 1;
      this.cone.add(m);
      this.coneMeshes.push(m);
    }
    this.scene.add(this.cone);

    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.5, 16, 12, 1, true), new THREE.MeshBasicMaterial({ color: "#ffe14d", transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    this.beam.visible = false;
    this.scene.add(this.beam);

    this.puffMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshToonMaterial({ gradientMap: (VERT as THREE.MeshToonMaterial).gradientMap }), 360);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.setColorAt(0, this.col.set("#fff"));
    this.puffMesh.count = 0;
    this.scene.add(this.puffMesh);

    this.reticle = this.el("reticle");
    this.reticle.innerHTML = "<i></i><span></span>";
    for (const k of ["home", "dadu", "gold", "ripe", "hawker"]) {
      this.marks[k] = this.el(`mark ${k}`);
      this.marks[k].innerHTML = "<b></b><i></i>";
    }
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  /**
   * So nobody gets lost behind the house or a haystack: a flat-colour copy of the character that is only drawn
   * where something solid is in front of it. (It is drawn after the solid scenery but before the character itself.)
   */
  /** Put an outfit on the player's kid (the puppet is built again, in the same place). */
  setLook(outfit: Outfit): void {
    if (outfit === this.look) return;
    this.look = outfit;
    const k = this.kids[0];
    const rig = buildKid(0, outfit);
    rig.root.position.copy(k.rig.root.position);
    rig.root.rotation.copy(k.rig.root.rotation);
    this.scene.remove(k.rig.root);
    this.scene.add(rig.root);
    k.rig = rig;
    this.xray(rig.root, KID_COLORS[0]);
  }

  private xray(root: THREE.Object3D, color: string): void {
    const mat = new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false });
    const parts: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.name !== "ink" && !(m.material as THREE.Material).transparent) parts.push(m);
    });
    for (const p of parts) {
      const ghost = new THREE.Mesh(p.geometry, mat);
      ghost.renderOrder = -1;
      p.add(ghost);
    }
  }

  private el(cls: string): HTMLElement {
    const d = document.createElement("div");
    d.className = cls;
    d.style.display = "none";
    this.overlay.appendChild(d);
    return d;
  }

  resize(): void {
    this.w = innerWidth;
    this.h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.quality);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  /** New run: forget everything that was flying about. */
  reset(sim: Simulation): void {
    this.puffs.length = 0;
    for (const b of this.bubbles) b.el.remove();
    for (const f of this.floaters) f.el.remove();
    this.bubbles.length = this.floaters.length = 0;
    this.landed.clear();
    this.swing.fill(0);
    this.dadiOn = false;
    this.dadiShow = 0;
    this.storm = 0;
    sim.trees.forEach((t, i) => ((this.fruitSeen[i] = t.fruit), this.born[i].fill(-9)));
    this.camReady = false;
    this.lead.set(0, 0);
    this.kids.forEach((k, i) => (k.rot = Math.PI / 2 - sim.kids[i].dir));
  }

  // ------------------------------------------------------------------ camera
  shake(a: number): void {
    this.shakeAmt = Math.max(this.shakeAmt, a);
  }

  private project(p: THREE.Vector3): { x: number; y: number; front: boolean; nx: number; ny: number } {
    this.v2.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    const front = this.v2.z < -0.1;
    this.v2.copy(p).project(this.camera);
    return { x: (this.v2.x * 0.5 + 0.5) * this.w, y: (-this.v2.y * 0.5 + 0.5) * this.h, front, nx: this.v2.x, ny: this.v2.y };
  }

  private updateCamera(sim: Simulation, alpha: number, dt: number, o: FrameOpts): void {
    const cam = this.camera;
    const portrait = this.w < this.h;
    let fov = VIEW.fov;
    const want = this.v;
    const look = this.camWant;
    if (!o.play) {
      // menu: a slow circle over the orchard
      const a = this.t * 0.07;
      const cx = (LAYOUT.orchard.x + LAYOUT.orchard.w / 2) * S;
      const cz = (LAYOUT.orchard.y + LAYOUT.orchard.h / 2) * S;
      const rad = portrait ? 25 : 21;
      want.set(cx + Math.cos(a) * rad, 15, cz + Math.sin(a) * rad);
      look.set(cx, 0.5, cz);
      fov = portrait ? 62 : 46;
    } else {
      const me = sim.kids[0];
      const x = lerp(me.px, me.x, alpha);
      const y = lerp(me.py, me.y, alpha);
      const tanV = Math.tan((fov * Math.PI) / 360);
      this.zoom += ((me.sprinting || me.boostT > 0 ? 1 : 0) - this.zoom) * Math.min(1, dt * 4);
      const sinP = Math.sin(VIEW.pitch);
      const deep = Math.min(VIEW.deep, this.h / (VIEW.minScale * sinP)); // a small sideways phone shows less ground, not smaller people
      const dist = Math.max(VIEW.across / (2 * cam.aspect * tanV), (deep * sinP) / (2 * tanV)) * (1 + this.zoom * 0.07);
      const go = me.moving && me.stun === 0 && me.caught === 0 ? 0.8 : 0;
      this.lead.x += (Math.cos(me.dir) * go - this.lead.x) * Math.min(1, dt * 2.2);
      this.lead.y += (Math.sin(me.dir) * go - this.lead.y) * Math.min(1, dt * 2.2);
      look.set(x * S + this.lead.x, 0.7, y * S + this.lead.y);
      want.set(look.x, look.y + dist * sinP, look.z + dist * Math.cos(VIEW.pitch));
    }
    const k = this.camReady ? Math.min(1, dt * (o.play ? 12 : 3)) : 1;
    this.camReady = true;
    this.camPos.lerp(want, k);
    this.camLook.lerp(look, k);
    cam.position.copy(this.camPos);
    if (this.shakeAmt > 0.002) {
      cam.position.x += (Math.random() - 0.5) * this.shakeAmt;
      cam.position.y += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt *= Math.exp(-dt * 9);
    }
    cam.lookAt(this.camLook);
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 8);
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------------ the gulti picks its own target
  /** Where a mango hangs when the tree is still (its middle), in metres. */
  private fruitPos(tree: number, slot: number, type: number, out: THREE.Vector3): THREE.Vector3 {
    const v = this.world.trees[tree];
    return out.set(v.hang[slot].x, v.hang[slot].y - v.stalk[slot] - mangoHalf(type) * HANG * 0.93, v.hang[slot].z);
  }

  /** The nearest thing on screen that a stone could reach and that is worth a stone (it likes what the kid is facing). */
  pickTarget(sim: Simulation, cur: Target | null, names: Names): Target | null {
    const me = sim.kids[0];
    let best: Target | null = null;
    let bestScore = 9;
    const consider = (kind: Shot["kind"], id: number, pos: THREE.Vector3, label: string, bonus = 0, minDist = 30): void => {
      const dx = pos.x / S - me.x;
      const dy = pos.z / S - me.y;
      const dist = Math.hypot(dx, dy);
      if (dist > GULTI.range || dist < minDist) return;
      const p = this.project(pos);
      if (!p.front || Math.abs(p.nx) > 0.97 || Math.abs(p.ny) > 0.97) return;
      let score = dist / GULTI.range + (Math.abs(angleDiff(Math.atan2(dy, dx), me.dir)) / Math.PI) * 0.35 - bonus;
      if (cur && cur.kind === kind && cur.id === id) score -= 0.12;
      if (score < bestScore) (bestScore = score), (best = { kind, id, dist, label, pos: pos.clone() });
    };
    sim.trees.forEach((t, i) => {
      if (t.fruit <= 0 && !t.golden) return;
      const type = t.golden ? GOLDEN : t.type;
      // not the tree you are standing at: that one you can shake
      consider("tree", i, this.fruitPos(i, t.golden ? 6 : t.fruit - 1, type, this.v3), MANGO_TYPES[type].bn, t.golden ? 0.25 : 0, SHAKE.range + 90);
    });
    for (const k of sim.kids) if (k.id !== 0 && k.caught === 0 && k.safe === 0 && k.carry.length > 0) consider("kid", k.id, this.v3.set(k.x * S, 0.75, k.y * S), k.name);
    if (sim.dog.state === "chase") consider("dog", 0, this.v3.set(sim.dog.x * S, 0.35, sim.dog.y * S), names.dog, sim.dog.target === 0 ? 0.3 : 0);
    const d = sim.dadu;
    if (sim.daduAwake) {
      // a stone at dadu only when he is after you; the roof to send him the wrong way
      if (d.state === "chase" && d.target === 0) consider("dadu", 0, this.v3.set(d.x * S, 1.2, d.y * S), names.dadu, 0.3);
      const rp = roofPoint();
      consider("roof", 0, this.v3.set(rp.x * S, ROOF_Z * S, rp.y * S), names.roof);
    }
    return best;
  }

  // ------------------------------------------------------------------ words on screen
  say(who: Who, text: string, shout = false): void {
    const old = this.bubbles.findIndex((b) => b.who === who);
    if (old >= 0) (this.bubbles[old].el.remove(), this.bubbles.splice(old, 1));
    if (this.bubbles.length >= 5) this.bubbles.shift()!.el.remove();
    const el = this.el(`bubble${shout ? " shout" : ""}`);
    el.textContent = text;
    this.bubbles.push({ el, who, until: this.t + 1.6 + text.length * 0.055 });
  }

  float(text: string, x: number, y: number, z: number, cls = ""): void {
    const el = this.el(`float ${cls}`);
    el.textContent = text;
    this.floaters.push({ el, pos: new THREE.Vector3(x * S, z, y * S), until: this.t + 1.1 });
    if (this.floaters.length > 14) this.floaters.shift()!.el.remove();
  }

  private place(el: HTMLElement, pos: THREE.Vector3): boolean {
    const p = this.project(pos);
    const on = p.front && p.x > -80 && p.x < this.w + 80 && p.y > -60 && p.y < this.h + 60;
    el.style.display = on ? "" : "none";
    if (on) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    return on;
  }

  private whoPos(sim: Simulation, who: Who, out: THREE.Vector3): THREE.Vector3 {
    if (who === "dadu") return out.set(this.dadu.root.position.x, sim.daduAwake ? 2.05 : 1.25, this.dadu.root.position.z - (sim.daduAwake ? 0 : 0));
    if (who === "dog") return out.set(this.dog.root.position.x, 0.85, this.dog.root.position.z);
    if (who === "hawker") return out.set(this.hawker.root.position.x, 2.45, this.hawker.root.position.z);
    if (who === "dadi") return out.set(this.dadi.root.position.x, 1.95, this.dadi.root.position.z);
    const r = this.kids[who].rig.root.position;
    return out.set(r.x, 1.38, r.z);
  }

  /** A marker that sticks to the screen edge when its target is out of view. */
  private mark(el: HTMLElement, pos: THREE.Vector3 | null, hideOnScreen: boolean): void {
    if (!pos) {
      el.style.display = "none";
      return;
    }
    const p = this.project(pos);
    const pad = 34;
    const inside = p.front && p.x > pad && p.x < this.w - pad && p.y > pad + 50 && p.y < this.h - pad - 90;
    if (inside && hideOnScreen) {
      el.style.display = "none";
      return;
    }
    let x = p.x;
    let y = p.y;
    let rot = 0;
    el.classList.toggle("edge", !inside);
    if (!inside) {
      let dx = p.x - this.w / 2;
      let dy = p.y - this.h / 2;
      if (!p.front) (dx = -dx), (dy = Math.abs(dy) + this.h); // behind us: point down and to its side
      const kx = (this.w / 2 - pad) / Math.abs(dx || 1);
      const ky = (dy > 0 ? this.h / 2 - pad - 96 : this.h / 2 - pad - 56) / Math.abs(dy || 1);
      const k = Math.min(kx, ky);
      x = this.w / 2 + dx * k;
      y = this.h / 2 + dy * k;
      rot = Math.atan2(dy, dx);
    }
    el.style.display = "";
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    (el.lastElementChild as HTMLElement).style.transform = `rotate(${rot.toFixed(2)}rad)`;
  }

  // ------------------------------------------------------------------ little bits flying about
  puff(x: number, y: number, z: number, n: number, color: string, o: { speed?: number; up?: number; size?: number; life?: number; grav?: number; flat?: number } = {}): void {
    const { speed = 1.2, up = 1, size = 0.08, life = 0.5, grav = 2, flat = 1 } = o;
    for (let i = 0; i < n && this.puffs.length < 350; i++) {
      const a = Math.random() * 6.28;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.puffs.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (0.3 + Math.random()), vz: Math.sin(a) * s, life: 0, max: life * (0.7 + Math.random() * 0.6), size: size * (0.7 + Math.random() * 0.6), grav, flat, spin: Math.random() * 6, col: new THREE.Color(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12) });
    }
  }
  private leaves(x: number, y: number, z: number, n: number): void {
    this.puff(x, y, z, n, "#4f9c35", { speed: 1.6, up: 0.6, size: 0.09, life: 1.3, grav: 1.6, flat: 0.12 });
  }
  private stars(x: number, y: number, z: number): void {
    this.puff(x, y, z, 9, "#ffd21e", { speed: 2.2, up: 1.6, size: 0.06, life: 0.5, grav: 3 });
  }

  private updatePuffs(dt: number): void {
    let n = 0;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.puffs.splice(i, 1);
        continue;
      }
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.03, p.y + p.vy * dt);
      p.z += p.vz * dt;
      if (p.flat < 1) {
        // leaves flutter instead of dropping straight
        p.vx = (p.vx + this.wind * dt) * (1 - dt * 1.5);
        p.vz *= 1 - dt * 1.5;
        p.vy = Math.max(p.vy, -1.1);
        p.x += Math.sin(p.life * 7 + p.spin) * dt * 0.5;
      }
      const u = p.life / p.max;
      const s = p.size * (p.flat < 1 ? 1 - u * 0.3 : Math.sin(Math.min(1, u * 4) * 1.57) * (1 - u * u));
      this.m4.compose(this.v.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(p.spin + p.life * 5, p.spin, p.life * 3)), this.sc.set(s, s * p.flat, s * (p.flat < 1 ? 1.7 : 1)));
      this.puffMesh.setMatrixAt(n, this.m4);
      this.puffMesh.setColorAt(n, p.col);
      n++;
    }
    this.puffMesh.count = n;
    this.puffMesh.instanceMatrix.needsUpdate = true;
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------------ what just happened
  event(ev: Ev, sim: Simulation): void {
    const kp = (id: number): THREE.Vector3 => this.kids[id].rig.root.position;
    switch (ev.k) {
      case "shake": {
        const t = sim.trees[ev.tree];
        this.swing[ev.tree] = Math.min(1, this.swing[ev.tree] + 0.55);
        this.kids[ev.kid].anim.shove = 1;
        this.leaves(t.x * S + (Math.random() - 0.5) * 2.2, 3.0, t.y * S + 0.5 + Math.random() * 1.2, 3);
        if (ev.kid === 0) this.shake(0.035);
        break;
      }
      case "shoot": {
        const a = this.kids[ev.kid].anim;
        a.shoot = 1;
        const st = sim.stones[sim.stones.length - 1];
        if (st) a.pitch = Math.atan2(st.tz * S - 0.95, Math.max(0.5, Math.hypot(st.tx - st.sx, st.ty - st.sy) * S));
        break;
      }
      case "potka":
        this.kids[ev.kid].anim.punch = 1;
        break;
      case "dab": {
        const p = kp(ev.kid);
        this.puff(p.x, 0.9, p.z, 14, "#bfeaff", { speed: 1.6, up: 2.2, size: 0.06, life: 0.6, grav: 1 });
        break;
      }
      case "slip": {
        const p = ev.who === "dadu" ? this.dadu.root.position : ev.who === "dog" ? this.dog.root.position : kp(ev.who);
        this.stars(p.x, 1.0, p.z);
        this.puff(p.x, 0.15, p.z, 10, "#e6d6b0", { size: 0.14 });
        this.puff(p.x, 0.2, p.z, 3, "#f6d32d", { speed: 2.5, up: 2.5, size: 0.07, flat: 0.3, life: 0.8 });
        if (ev.who === 0) this.shake(0.22);
        break;
      }
      case "hit": {
        const t = sim.trees[ev.tree];
        this.swing[ev.tree] = 1;
        this.leaves(t.x * S, 3.1, t.y * S + 1, 12);
        break;
      }
      case "miss":
        this.leaves(ev.x * S, Math.max(0.3, ev.z * S), ev.y * S, 5);
        break;
      case "stash":
        this.kids[ev.kid].anim.cheer = 1;
        this.float(`+${ev.value}${ev.bonus > 0 ? " 🔥" : ""}`, sim.kids[ev.kid].home.x, sim.kids[ev.kid].home.y, 1.3, ev.kid === 0 ? "good" : "");
        this.puff(sim.kids[ev.kid].home.x * S, 0.5, sim.kids[ev.kid].home.y * S, 8, "#ffe14d", { speed: 1.5, up: 2, size: 0.05 });
        break;
      case "steal":
        if (ev.from === 0 || ev.kid === 0) this.float(ev.kid === 0 ? "+1" : "-1", sim.kids[ev.from].home.x, sim.kids[ev.from].home.y, 1.2, ev.kid === 0 ? "good" : "bad");
        break;
      case "thief":
        if (ev.owner === 0) this.alarmT = 3;
        break;
      case "stormWarn":
        this.bolt();
        break;
      case "storm":
        if (ev.on) (this.bolt(), this.shake(0.5));
        break;
      case "ripe":
        if (ev.tree >= 0) this.puff(sim.trees[ev.tree].x * S, 3.0, sim.trees[ev.tree].y * S + 1, 24, "#ffb400", { speed: 2, up: 2.5, size: 0.07, life: 0.9, grav: 1 });
        break;
      case "sold": {
        const k = sim.kids[ev.kid];
        this.kids[ev.kid].anim.cheer = 1;
        this.float(`+${ev.value}৳`, k.x, k.y, 1.7, ev.kid === 0 ? "good" : "");
        this.puff(k.x * S, 1.0, k.y * S, 10, "#ffe14d", { speed: 1.5, up: 2, size: 0.05 });
        break;
      }
      case "dadi":
        this.dadiOn = ev.on;
        break;
      case "zap":
        if (ev.how === "push") this.kids[ev.by].anim.punch = 1;
      // falls through
      case "sandalHit":
      case "bite":
      case "goose": {
        const p = kp(ev.kid);
        this.stars(p.x, 1.1, p.z);
        this.puff(p.x, 0.2, p.z, 8, "#e6d6b0", { size: 0.12 });
        if (ev.kid === 0) this.shake(0.22);
        if (ev.k === "goose") this.gooseT = 1;
        break;
      }
      case "roof": {
        const r = roofPoint();
        const [x, y, z] = [r.x * S, ROOF_Z * S, r.y * S];
        if (ev.potka) {
          this.puff(x, y, z, 26, "#ffb030", { speed: 4.5, up: 3.5, size: 0.13, life: 0.45, grav: 3 });
          this.puff(x, y, z, 12, "#fff4c0", { speed: 2.2, up: 2, size: 0.2, life: 0.25, grav: 0 });
          this.puff(x, y + 0.2, z, 14, "#8f8a84", { speed: 1, up: 1.6, size: 0.24, life: 1.3, grav: -0.3 });
          this.flash.position.set(x, y + 0.6, z);
          this.flash.intensity = 60;
          this.shake(0.1 + 0.3 * this.near(sim, r.x, r.y));
        } else this.puff(x, y, z, 10, "#ffffff", { speed: 2.5, up: 2, size: 0.07, life: 0.35 });
        break;
      }
      case "dogHit":
        this.stars(this.dog.root.position.x, 0.6, this.dog.root.position.z);
        break;
      case "daduHit":
        this.stars(this.dadu.root.position.x, sim.daduAwake ? 1.9 : 1.0, this.dadu.root.position.z);
        break;
      case "caught":
        if (ev.kid === 0) this.shake(0.3);
        this.puff(kp(ev.kid).x, 0.3, kp(ev.kid).z, 12, "#e6d6b0", { size: 0.14 });
        break;
      case "sandal":
        this.daduAnim.throwT = 1;
        break;
      case "hide": {
        const k = sim.kids[ev.kid];
        const i = sim.bushes.findIndex((b) => Math.hypot(b.x - k.x, b.y - k.y) < 40);
        if (i >= 0) {
          this.world.bushes[i].shake = 1;
          this.leaves(sim.bushes[i].x * S, 0.9, sim.bushes[i].y * S, 6);
        }
        break;
      }
      case "golden": {
        const t = sim.trees[ev.tree];
        this.puff(t.x * S, 3.0, t.y * S + 1.3, 20, "#ffe14d", { speed: 2, up: 2.5, size: 0.07, life: 0.9, grav: 1 });
        break;
      }
    }
  }

  // ------------------------------------------------------------------ every frame
  frame(sim: Simulation, alpha: number, dt: number, o: FrameOpts): void {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const moving = dt > 0;
    this.syncKids(sim, alpha, dt, o);
    this.syncDadu(sim, alpha, dt);
    this.syncDog(sim, alpha, dt);
    this.syncVisitors(sim, alpha, dt);
    this.syncWeather(sim, dt);
    this.syncWorld(sim, dt, o);
    this.syncMangoes(sim, alpha);
    this.syncStones(sim, alpha);
    if (this.flash.intensity > 0.01) this.flash.intensity *= Math.exp(-dt * 14);
    if (moving) this.updatePuffs(dt);
    this.updateCamera(sim, alpha, dt, o);
    this.syncLabels(sim, o);
    this.renderer.render(this.scene, this.camera);
    // if the phone can't keep up, draw fewer pixels, then drop the shadows
    if (moving) {
      this.slow = dt > 0.027 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
      if (this.slow > 2.5) {
        this.slow = 0;
        if (this.quality > 0.62) (this.quality *= 0.82), this.resize();
        else if (this.renderer.shadowMap.enabled) {
          this.renderer.shadowMap.enabled = false;
          this.sun.castShadow = false;
        }
      }
    }
  }

  private syncKids(sim: Simulation, alpha: number, dt: number, o: FrameOpts): void {
    sim.kids.forEach((k, i) => {
      const view = this.kids[i];
      const a = view.anim;
      const x = lerp(k.px, k.x, alpha);
      const y = lerp(k.py, k.y, alpha);
      const speed = Math.hypot(k.x - k.px, k.y - k.py) * TICKS;
      a.t += dt;
      a.speed += (speed - a.speed) * Math.min(1, dt * 12);
      a.phase += (dt * a.speed * Math.PI * 2) / 92;
      a.sprint = k.sprinting;
      a.carry = k.carry.length;
      a.stun = k.stun > 0;
      a.caught = k.caught > 0;
      a.hidden = k.hidden;
      a.shaking = k.shaking;
      a.shove = Math.max(0, a.shove - dt * 7);
      a.punch = Math.max(0, a.punch - dt * 3.2);
      a.shoot = Math.max(0, a.shoot - dt * 2.4);
      a.cheer = Math.max(0, a.cheer - dt * 1.1);
      const dd = Math.hypot(sim.dadu.x - k.x, sim.dadu.y - k.y);
      a.scared = (sim.dadu.state === "chase" && sim.dadu.target === k.id && dd < 330) || (sim.dog.state === "chase" && sim.dog.target === k.id);
      view.rot += angleDiff(Math.PI / 2 - k.dir, view.rot) * Math.min(1, dt * 15);
      view.rig.root.position.set(x * S, 0, y * S);
      view.rig.root.rotation.y = view.rot;
      // running kicks up dust
      if (k.sprinting && Math.random() < dt * 14) this.puff(x * S, 0.06, y * S, 1, "#e6d6b0", { speed: 0.4, up: 0.5, size: 0.09, life: 0.4, grav: 0.5 });
      // coconut water: a trail of cool sparks
      if (k.boostT > 0 && k.moving && Math.random() < dt * 30) this.puff(x * S, 0.3 + Math.random() * 0.7, y * S, 1, "#bfeaff", { speed: 0.3, up: 0.2, size: 0.05, life: 0.35, grav: 0 });
      poseKid(view.rig, a, dt);
    });
  }

  private syncDadu(sim: Simulation, alpha: number, dt: number): void {
    const d = sim.dadu;
    const a = this.daduAnim;
    const x = lerp(d.px, d.x, alpha);
    const y = lerp(d.py, d.y, alpha);
    const speed = Math.hypot(d.x - d.px, d.y - d.py) * TICKS;
    a.t += dt;
    a.speed += (speed - a.speed) * Math.min(1, dt * 10);
    a.phase += (dt * a.speed * Math.PI * 2) / 150;
    a.level = sim.level;
    a.stateT = d.t / TICKS;
    a.throwT = Math.max(0, a.throwT - dt * 3);
    const moves: Record<string, DaduMove> = { sleep: "sleep", wake: "wake", patrol: "walk", return: "walk", search: "walk", look: "look", chase: "chase", shout: "shout", scold: "scold", pant: "pant", ouch: "ouch", slip: "slip", lunch: "walk" };
    a.move = d.state === "lunch" && d.lookT > 0 ? "eat" : moves[d.state];
    const root = this.dadu.root;
    if (d.state === "sleep") {
      // lying on the bed, head on the pillow
      root.position.set(LAYOUT.chouki.x * S + 0.86, 0, (LAYOUT.chouki.y - 2) * S);
      this.daduRot = Math.PI / 2;
      root.rotation.y = this.daduRot;
      const breathe = 1 + Math.sin(a.t * 1.8) * 0.035;
      this.dadu.spine.scale.set(1, 1, breathe);
    } else {
      this.dadu.spine.scale.set(1, 1, 1);
      root.position.set(x * S, 0, y * S);
      this.daduRot += angleDiff(Math.PI / 2 - d.dir, this.daduRot) * Math.min(1, dt * 10);
      root.rotation.y = this.daduRot;
    }
    poseDadu(this.dadu, a, dt);
    // the fan showing where he looks
    const show = d.state !== "sleep" && d.state !== "wake" && d.state !== "scold" && d.state !== "pant" && d.state !== "slip" && d.state !== "lunch";
    this.cone.visible = show;
    if (show) {
      this.cone.position.set(x * S, 0, y * S);
      this.cone.rotation.y = -d.dir;
      const lv = Math.max(1, sim.level);
      this.coneMeshes.forEach((m, i) => {
        m.visible = i === lv - 1;
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.color.set(d.state === "chase" ? "#ff3b1e" : "#ffd21e");
        mat.opacity = d.state === "chase" ? 0.2 + Math.sin(this.t * 12) * 0.06 : 0.2;
      });
    }
    // snoring
    if (d.state === "sleep" && Math.floor(this.t / 1.6) !== Math.floor((this.t - dt) / 1.6)) this.float("Z", LAYOUT.chouki.x - 40, LAYOUT.chouki.y, 1.0, "zzz");
    // lunch
    if (a.move === "eat" && Math.floor(this.t / 1.3) !== Math.floor((this.t - dt) / 1.3)) this.float("🍚", d.x, d.y, 2.2, "zzz");
  }

  /** The hawker walking through, and dadi at the door. */
  private syncVisitors(sim: Simulation, alpha: number, dt: number): void {
    const h = sim.hawker;
    const on = h.state !== "away";
    this.hawker.root.visible = this.dealRing.visible = on;
    if (on) {
      const x = lerp(h.px, h.x, alpha);
      const y = lerp(h.py, h.y, alpha);
      const speed = Math.hypot(h.x - h.px, h.y - h.py) * TICKS;
      this.hawkerPhase += (dt * speed * Math.PI * 2) / 150;
      // standing still, he turns to face you
      const want = h.state === "stand" ? Math.atan2(sim.kids[0].x - h.x, sim.kids[0].y - h.y) : Math.PI / 2 - h.dir;
      this.hawkerRot += angleDiff(want, this.hawkerRot) * Math.min(1, dt * 8);
      this.hawker.root.position.set(x * S, 0, y * S);
      this.hawker.root.rotation.y = this.hawkerRot;
      poseHawker(this.hawker, this.t, this.hawkerPhase, speed, dt);
      this.dealRing.position.set(x * S, 0.06, y * S);
      (this.dealRing.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(this.t * 5) * 0.2;
    }
    this.dadiShow += ((this.dadiOn ? 1 : 0) - this.dadiShow) * Math.min(1, dt * 8);
    this.dadi.root.visible = this.dadiShow > 0.02;
    if (this.dadi.root.visible) {
      this.dadi.root.scale.setScalar(this.dadiShow);
      poseDadi(this.dadi, this.t, dt);
    }
  }

  /** The storm (dark, rain, wind in the trees) and the glow round the ripe tree. */
  private syncWeather(sim: Simulation, dt: number): void {
    const st = sim.storm;
    const want = st.left > 0 ? 1 : st.warn > 0 ? 0.55 : 0;
    this.storm = dt > 0 ? this.storm + (want - this.storm) * Math.min(1, dt * (want > this.storm ? 1.8 : 0.9)) : this.storm;
    const a = Math.round(this.storm * 100) / 100;
    if (a !== this.stormShown) {
      this.stormShown = a;
      this.sun.intensity = 2.5 * (1 - a * 0.5);
      this.hemi.intensity = 1.55 * (1 - a * 0.35);
      this.stormEl.style.opacity = String(a);
      this.stormEl.classList.toggle("rain", st.left > 0);
    }
    this.wind = st.left > 0 ? 5 : 0;
    if (st.left > 0 && dt > 0) {
      // every tree thrashes about and loses leaves, which fly off with the wind
      for (let i = 0; i < this.swing.length; i++) this.swing[i] = Math.max(this.swing[i], 0.45 + Math.sin(this.t * 3 + i) * 0.2);
      if (Math.random() < dt * 16) {
        const t = sim.trees[Math.floor(Math.random() * sim.trees.length)];
        this.leaves(t.x * S, 2.2 + Math.random() * 1.2, t.y * S, 2);
      }
    }
    const ripe = sim.ripe >= 0 ? sim.trees[sim.ripe] : null;
    this.ripeRing.visible = !!ripe;
    if (ripe) {
      this.ripeRing.position.set(ripe.x * S, 0.06, ripe.y * S);
      this.ripeRing.scale.setScalar(1 + Math.sin(this.t * 6) * 0.07);
      if (dt > 0 && Math.random() < dt * 10) this.puff(ripe.x * S + (Math.random() - 0.5) * 2.2, 2 + Math.random() * 1.5, ripe.y * S + 0.7, 1, "#ffcf33", { speed: 0.3, up: 0.6, size: 0.05, life: 0.7, grav: -0.6 });
    }
    // ripe mangoes lying on the ground twinkle, so you know which ones pay double
    if (dt > 0) for (const m of sim.mangoes) if (m.ripe && Math.random() < dt * 2.5) this.puff(m.x * S, 0.3, m.y * S, 1, "#ffcf33", { speed: 0.25, up: 0.9, size: 0.04, life: 0.5, grav: -0.5 });
  }

  /** A flash of lightning. */
  private bolt(): void {
    this.boltEl.classList.remove("go");
    void this.boltEl.offsetWidth; // restart the animation
    this.boltEl.classList.add("go");
  }

  private syncDog(sim: Simulation, alpha: number, dt: number): void {
    const g = sim.dog;
    const x = lerp(g.px, g.x, alpha);
    const y = lerp(g.py, g.y, alpha);
    this.dogPhase += (dt * Math.hypot(g.x - g.px, g.y - g.py) * TICKS * Math.PI * 2) / 110;
    this.dogRot += angleDiff(Math.PI / 2 - g.dir, this.dogRot) * Math.min(1, dt * 12);
    this.dog.root.position.set(x * S, 0, y * S);
    this.dog.root.rotation.y = this.dogRot;
    poseDog(this.dog, g.state, this.t, this.dogPhase, g.t / TICKS, dt);
  }

  private syncWorld(sim: Simulation, dt: number, o: FrameOpts): void {
    // the people a tree top must not hide: [x, height of the chest, z, extra room round them]
    const eye = this.camera.position;
    const who: [number, number, number, number][] = [];
    if (o.play) {
      this.kids.forEach((k, i) => who.push([k.rig.root.position.x, 0.8, k.rig.root.position.z, i === 0 ? 0.35 : 0.1]));
      if (sim.daduAwake) who.push([this.dadu.root.position.x, 1.1, this.dadu.root.position.z, 0.3]);
      if (sim.dog.state !== "sleep") who.push([this.dog.root.position.x, 0.4, this.dog.root.position.z, 0]);
    }
    this.world.trees.forEach((view, i) => {
      // a shaken tree thrashes about, then settles
      const sw = (this.swing[i] *= Math.exp(-dt * 2.6));
      const c = view.canopy;
      c.rotation.z = Math.sin(this.t * 23 + i) * 0.045 * sw;
      c.rotation.x = Math.cos(this.t * 19 + i) * 0.04 * sw;
      c.scale.setScalar(view.scale * (1 + Math.sin(this.t * 31) * 0.02 * sw));
      view.group.rotation.z = Math.sin(this.t * 23 + i) * 0.012 * sw;
      // leaves between the camera and somebody turn see-through
      const cx = view.group.position.x;
      const cy = CROWN.y * view.scale;
      const cz = view.group.position.z;
      let hides = false;
      for (const [ax, ay, az, room] of who) {
        const bx = eye.x - ax;
        const by = eye.y - ay;
        const bz = eye.z - az;
        const u = Math.max(0, Math.min(1, ((cx - ax) * bx + (cy - ay) * by + (cz - az) * bz) / (bx * bx + by * by + bz * bz)));
        if (Math.hypot(cx - ax - bx * u, cy - ay - by * u, cz - az - bz * u) < CROWN.r * view.scale + room) {
          hides = true;
          break;
        }
      }
      const want = hides ? FADED : 1;
      if (Math.abs(view.alpha - want) > 0.004 || dt === 0) {
        view.alpha = dt === 0 ? want : view.alpha + (want - view.alpha) * Math.min(1, dt * 9);
        (c.userData.fade as (a: number) => void)(view.alpha);
      }
    });
    for (const b of this.world.bushes) {
      if (b.shake > 0.01) {
        b.shake *= Math.exp(-dt * 4);
        b.mesh.rotation.z = Math.sin(this.t * 30) * 0.08 * b.shake;
      }
    }
    this.world.hideouts.forEach((h, i) => {
      h.flag.rotation.y = Math.sin(this.t * 2.2 + i) * 0.35;
      const mine = i === 0 && o.play;
      const full = mine && sim.kids[0].carry.length > 0;
      (h.ring.material as THREE.MeshBasicMaterial).opacity = full ? 0.6 + Math.sin(this.t * 6) * 0.35 : 0.5;
      h.ring.scale.setScalar(full ? 1 + Math.sin(this.t * 6) * 0.03 : 1);
    });
    const gold = sim.trees.findIndex((t) => t.golden);
    this.beam.visible = gold >= 0;
    if (gold >= 0) {
      this.beam.position.set(sim.trees[gold].x * S, 8, sim.trees[gold].y * S);
      (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(this.t * 4) * 0.1;
    }
    // the guard stands by the player's basket: one goose, an angry one, two, then the swan king and his goose
    if (o.guard !== this.guardLv) {
      this.guardLv = o.guard;
      for (const g of this.geese) this.scene.remove(g);
      this.geese = ([[], [0], [1], [1, 1], [2, 1]][Math.min(4, o.guard)] ?? []).map((look) => buildGoose(look));
      for (const g of this.geese) this.scene.add(g);
    }
    if (this.geese.length) {
      const h = LAYOUT.hideouts[0];
      this.gooseT = Math.max(0, this.gooseT - dt * 1.5);
      this.geese.forEach((g, i) => {
        const side = i === 0 ? -1 : 1;
        const hop = Math.abs(Math.sin(this.gooseT * 12 + i)) * 0.12 * this.gooseT;
        // when a thief is about they pace up and down, otherwise they stand and look around
        const pace = this.alarmT > 0 ? Math.sin(this.t * 9 + i * 2) * 0.16 : 0;
        g.position.set(h.x * S + side * 0.82 + pace, hop, h.y * S + 0.5 - i * 0.12);
        g.rotation.y = side * -0.6 + Math.sin(this.t * 0.7 + i * 2) * 0.5;
        (g.userData.neck as THREE.Object3D).rotation.x = Math.sin(this.t * 2 + i) * 0.08 + this.gooseT * Math.abs(Math.sin(this.gooseT * 14 + i)) * 0.9 + (this.alarmT > 0 ? 0.25 : 0);
      });
    }
    this.alarmT = Math.max(0, this.alarmT - dt);
  }

  private putMango(type: number, pos: THREE.Vector3, q: THREE.Quaternion, scale: number): void {
    const n = this.mangoN[type];
    if (n >= MANGO_CAP) return;
    this.m4.compose(pos, q, this.sc.set(scale, scale, scale));
    this.mangoes[type].setMatrixAt(n, this.m4);
    this.mangoN[type] = n + 1;
  }

  private syncMangoes(sim: Simulation, alpha: number): void {
    const { v, v3, q, q2, e } = this;
    this.mangoN = MANGO_LOOK.map(() => 0);
    let ns = 0;
    // on the trees: each hangs from its stalk and swings like a pendulum when the tree is shaken
    sim.trees.forEach((t, i) => {
      const view = this.world.trees[i];
      const sw = this.swing[i];
      if (t.fruit > this.fruitSeen[i]) for (let j = this.fruitSeen[i]; j < t.fruit; j++) this.born[i][j] = this.t; // grew back
      this.fruitSeen[i] = t.fruit;
      const hangOne = (slot: number, type: number, pulse: number): void => {
        const grow = Math.min(1, (this.t - this.born[i][slot]) / 0.7);
        const g = grow < 1 ? 1 - Math.pow(1 - grow, 3) : 1;
        const L = view.stalk[slot];
        q.setFromEuler(e.set(sw * 0.5 * Math.sin(this.t * 8.5 + slot * 1.7) + Math.sin(this.t * 1.3 + slot + i) * 0.045, 0, sw * 0.5 * Math.cos(this.t * 7.3 + slot * 2.3) + Math.cos(this.t * 1.1 + slot * 2 + i) * 0.045));
        const ss = L / STALK_LEN;
        this.m4.compose(view.hang[slot], q, this.sc.set(ss, ss, ss));
        if (ns < 100) this.stalks.setMatrixAt(ns++, this.m4);
        const s = HANG * g * pulse;
        v.set(0, -L - mangoHalf(type) * s * 0.93, 0).applyQuaternion(q).add(view.hang[slot]);
        q2.setFromEuler(e.set(0, slot * 1.3 + i, 0)).premultiply(q);
        this.putMango(type, v, q2, s);
      };
      for (let j = 0; j < t.fruit; j++) hangOne(j, t.type, 1);
      if (t.golden) hangOne(6, GOLDEN, 1 + Math.sin(this.t * 5) * 0.07);
    });
    this.stalks.count = this.stalkInk.count = ns;
    this.stalks.instanceMatrix.needsUpdate = true;

    // falling and lying on the ground
    const fall = KID.dropTicks;
    for (const m of sim.mangoes) {
      const age = m.age + alpha;
      const L = MANGO_LOOK[m.type];
      const rest = L.r * L.flat + 0.01;
      if (age < fall) {
        const u = age / fall;
        if (m.tree >= 0) this.fruitPos(m.tree, m.slot, m.type, v3);
        else v3.set(m.sx * S, m.sz * S, m.sy * S);
        const arc = m.tree >= 0 ? 0 : Math.sin(u * Math.PI) * 0.45; // spilled mangoes hop up first
        v.set(lerp(v3.x, m.x * S, u), Math.max(rest, lerp(v3.y, rest, u * u) + arc), lerp(v3.z, m.y * S, u));
        this.putMango(m.type, v, q.setFromEuler(e.set(u * 4.5 + m.id, m.id, u * 3)), lerp(m.tree >= 0 ? HANG : 1, 1, u));
      } else {
        if (!this.landed.has(m.id)) {
          this.landed.add(m.id);
          this.puff(m.x * S, 0.05, m.y * S, 4, "#e6d6b0", { speed: 0.7, up: 0.6, size: 0.07, life: 0.35 });
        }
        const b = age - fall;
        const hop = b < 26 ? Math.abs(Math.sin(b * 0.24)) * 0.24 * Math.exp(-b / 9) : 0;
        v.set(m.x * S, rest + hop, m.y * S);
        // lying on its side; a slow bob so it catches the eye
        this.putMango(m.type, v, q.setFromEuler(e.set(Math.PI / 2, 0, (m.id * 1.7) % 6.28)), 1 + Math.sin(this.t * 4 + m.id) * 0.04);
      }
    }
    if (this.landed.size > 400) this.landed.clear();
    // heaped in the baskets, best ones on top
    sim.kids.forEach((k, i) => {
      // the pile fills from the bottom; the best kinds go in the highest places, where they show
      const heap = this.world.hideouts[i].heap;
      let slot = Math.min(stashCount(k), heap.length) - 1;
      for (let t = MANGO_TYPES.length - 1; t >= 0 && slot >= 0; t--) {
        for (let c = 0; c < k.stash[t] && slot >= 0; c++, slot--) {
          this.putMango(t, heap[slot], q.setFromEuler(e.set(Math.PI / 2 + Math.sin(slot * 1.3) * 0.5, slot * 2.1, Math.cos(slot) * 0.4)), HEAP);
        }
      }
    });
    this.mangoes.forEach((mesh, type) => {
      mesh.count = this.mangoInk[type].count = this.mangoN[type];
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  private syncStones(sim: Simulation, alpha: number): void {
    let a = 0;
    let b = 0;
    let c = 0;
    for (const s of sim.stones) {
      const u = Math.min(1, (s.t + alpha) / s.dur);
      const sandal = s.by === -1;
      const mesh = sandal ? this.sandals[b++] : s.potka ? this.potkas[c++] : this.stones[a++];
      if (!mesh) continue;
      const dist = Math.hypot(s.tx - s.sx, s.ty - s.sy) * S;
      const y0 = sandal ? 1.5 : 1.0;
      mesh.visible = true;
      mesh.position.set(lerp(s.sx, s.tx, u) * S, lerp(y0, s.tz * S, u) + Math.sin(u * Math.PI) * (0.25 + dist * (sandal ? 0.14 : s.potka ? 0.22 : 0.05)), lerp(s.sy, s.ty, u) * S);
      mesh.rotation.set(this.t * 17, this.t * 5, 0);
      if (s.potka && Math.random() < 0.7) this.puff(mesh.position.x, mesh.position.y + 0.05, mesh.position.z, 1, "#ffd23a", { speed: 0.5, up: 0.3, size: 0.035, life: 0.25, grav: 1 });
    }
    for (; a < this.stones.length; a++) this.stones[a].visible = false;
    for (; b < this.sandals.length; b++) this.sandals[b].visible = false;
    for (; c < this.potkas.length; c++) this.potkas[c].visible = false;
    this.peels.forEach((m, i) => {
      const p = sim.peels[i];
      m.visible = !!p;
      if (p) (m.position.set(p.x * S, 0.01, p.y * S), (m.rotation.y = p.id));
    });
  }

  private syncLabels(sim: Simulation, o: FrameOpts): void {
    const p = this.v;
    // what each basket is worth, floating over it (so you can see who is worth robbing)
    this.purses.forEach((el, i) => {
      const worth = o.play ? stashValue(sim.kids[i]) : 0;
      if (!worth) {
        el.style.display = "none";
        return;
      }
      const txt = `${num(worth)} ৳`;
      if (el.textContent !== txt) el.textContent = txt;
      const h = sim.kids[i].home;
      this.place(el, p.set(h.x * S, 0.95 + Math.min(40, stashCount(sim.kids[i])) * 0.008, h.y * S));
    });
    // names over the other kids
    this.kids.forEach((k, i) => {
      if (!k.tag) return;
      if (!o.play) {
        k.tag.style.display = "none";
        return;
      }
      if (k.tag.textContent !== sim.kids[i].name) k.tag.textContent = sim.kids[i].name;
      this.whoPos(sim, i, p);
      p.y = sim.kids[i].hidden ? 1.0 : 1.32;
      this.place(k.tag, p);
    });
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      if (this.t > b.until) {
        b.el.remove();
        this.bubbles.splice(i, 1);
        continue;
      }
      this.whoPos(sim, b.who, p);
      if (typeof b.who === "number") p.y += 0.22;
      this.place(b.el, p);
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      if (this.t > f.until) {
        f.el.remove();
        this.floaters.splice(i, 1);
        continue;
      }
      f.pos.y += 0.012;
      this.place(f.el, f.pos);
    }
    // a ring on whatever the gulti would hit
    const show = o.play && o.target !== null;
    this.reticle.style.display = show ? "" : "none";
    if (show && o.target) {
      this.place(this.reticle, o.target.pos);
      const label = this.reticle.lastElementChild as HTMLElement;
      if (label.textContent !== o.target.label) label.textContent = o.target.label;
    }
    // edge markers: home (when carrying), dadu (when up), golden mango
    const me = sim.kids[0];
    // ... and home again, flashing red, while a thief is at your guarded basket
    const alarm = o.play && this.alarmT > 0;
    const home = o.play && (me.carry.length > 0 || alarm) ? p.set(me.home.x * S, 2.9, me.home.y * S) : null;
    this.marks.home.classList.toggle("alarm", alarm);
    this.mark(this.marks.home, home, false);
    const d = sim.dadu;
    const danger = o.play && sim.daduAwake && d.state !== "scold";
    this.marks.dadu.classList.toggle("hot", d.state === "chase" && d.target === 0);
    this.mark(this.marks.dadu, danger ? this.v.set(d.x * S, 2.0, d.y * S) : null, true);
    // the ripe tree: a tag over it with the seconds left; the ripe tree and the hawker get an arrow at the screen edge
    const ripe = o.play && sim.ripe >= 0 ? sim.trees[sim.ripe] : null;
    if (ripe) {
      const left = String(Math.ceil(sim.ripeT / TICKS));
      if (this.ripeTag.dataset.s !== left) (this.ripeTag.dataset.s = left), (this.ripeTag.textContent = `${tr("ripeTag")} · ${num(left)}`);
      this.place(this.ripeTag, p.set(ripe.x * S, 4.5, ripe.y * S));
    } else this.ripeTag.style.display = "none";
    this.mark(this.marks.ripe, ripe ? this.v.set(ripe.x * S, 2.4, ripe.y * S + 1.5) : null, true);
    const hk = sim.hawker;
    this.mark(this.marks.hawker, o.play && hk.state !== "away" ? this.v.set(hk.x * S, 2.0, hk.y * S) : null, true);
    const gold = sim.trees.find((t) => t.golden);
    this.mark(this.marks.gold, o.play && gold ? this.v.set(gold.x * S, 2.4, gold.y * S + 1.5) : null, true);
  }

  /** How far (0..1) a point is from the player, for making far sounds quieter. */
  near(sim: Simulation, x: number, y: number): number {
    const me = sim.kids[0];
    return Math.max(0, 1 - Math.hypot(x - me.x, y - me.y) / 900);
  }
}
