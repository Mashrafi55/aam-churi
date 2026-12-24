// Dev page for looking at the characters close up: /viewer.html?pose=run&cam=front
import * as THREE from "three";
import { MANGO_LOOK, STALK_LEN, mangoGeo, peelGeo, stalkGeo } from "./mango";
import { buildDadi, buildDadu, buildDog, buildGoose, buildHawker, buildKid, buildPotka, poseDadi, poseDadu, poseDog, poseHawker, poseKid, type DaduMove, type KidAnim, type Outfit } from "./models";
import { toon, toonMat } from "./toon";

const q = new URLSearchParams(location.search);
const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#9fd0ea");
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
const side = q.get("cam") ?? "front";
const cx = +(q.get("x") ?? 0);
if (side === "front") cam.position.set(cx + 0.6, 1.25, 7.2);
else if (side === "side") cam.position.set(cx + 7, 1.3, 1.2);
else if (side === "back") cam.position.set(cx - 1.2, 1.9, -6.5);
else cam.position.set(cx + 0.3, 0.95, +(q.get("d") ?? 2.6));
cam.lookAt(cx, +(q.get("y") ?? 0.75), 0);
const sun = new THREE.DirectionalLight("#fff4dc", 2.6);
sun.position.set(4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
sun.shadow.normalBias = 0.03;
scene.add(sun, new THREE.HemisphereLight("#cfe8ff", "#7a9a4a", 1.5));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), toonMat({ color: "#7fb54a" }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const pose = q.get("pose") ?? "idle";
if (pose === "mango") {
  // the seven mangoes: hanging on a stalk (two views), and lying on the ground
  const stalk = stalkGeo();
  MANGO_LOOK.forEach((L, i) => {
    const geo = mangoGeo(i);
    for (const [row, ry] of [[0, 0.5], [1, 3.4]] as const) {
      const g = new THREE.Group();
      g.position.set(-1.05 + i * 0.35, 1.25, row * -0.9 + 0.2);
      const st = toon(stalk, 0.006);
      const m = toon(geo, 0.009);
      m.position.y = -STALK_LEN - L.r * L.len;
      m.rotation.y = ry;
      g.add(st, m);
      scene.add(g);
    }
    const lying = toon(geo, 0.009);
    lying.position.set(-1.05 + i * 0.35, L.r * L.flat, 1.0);
    lying.rotation.set(1.5, 0, i);
    scene.add(lying);
  });
  const peel = toon(peelGeo(), 0.008);
  peel.position.set(1.6, 0, 1.0);
  const potka = buildPotka();
  potka.position.set(1.9, 0.08, 1.0);
  scene.add(peel, potka);
  cam.position.set(0.1, 0.95, +(q.get("d") ?? 3.6));
  cam.lookAt(0, 0.62, 0);
}
// ?looks=1 shows the player in each outfit instead of the four kids
const looks = q.has("looks");
const kids = looks ? (["lungi", "cap", "shades", "panjabi"] as Outfit[]).map((o) => buildKid(+(q.get("kid") ?? 0), o)) : [0, 1, 2, 3].map((i) => buildKid(i));
kids.forEach((k, i) => (k.root.position.x = -2.6 + i * 0.9), 0);
const dadu = buildDadu();
dadu.root.position.x = 1.3;
const dog = buildDog();
dog.root.position.set(2.5, 0, 0);
const goose = buildGoose();
goose.position.set(3.4, 0, 0);
if (pose !== "mango") scene.add(...kids.map((k) => k.root), dadu.root, dog.root, goose);
const hawker = buildHawker();
hawker.root.position.set(-0.6, 0, 1.4);
const hawker2 = buildHawker();
hawker2.root.position.set(0.5, 0, 1.4);
const dadi = buildDadi();
dadi.root.position.set(1.6, 0, 1.4);
if (pose === "visit") scene.add(hawker.root, hawker2.root, dadi.root);
const turn = +(q.get("turn") ?? 0);
for (const o of [...kids.map((k) => k.root), dadu.root, dog.root, goose, hawker.root, hawker2.root, dadi.root]) o.rotation.y = turn;

const tFix = q.has("t") ? +q.get("t")! : null;
const clock = new THREE.Clock();
function frame(): void {
  const t = tFix ?? clock.getElapsedTime();
  const base: KidAnim = { t, phase: t * 11, speed: 0, sprint: false, carry: 0, shaking: false, shove: 0, punch: 0, shoot: 0, pitch: 0.3, stun: false, caught: false, hidden: false, scared: false, cheer: 0 };
  const per: Partial<KidAnim>[] =
    pose === "run" ? [{ speed: 170 }, { speed: 250, sprint: true }, { speed: 170, carry: 5 }, { speed: 170, scared: true }]
    : pose === "act" ? [{ shaking: true, shove: 1 }, { caught: true }, { stun: true }, { hidden: true }]
    : pose === "misc" ? [{ carry: 6 }, { cheer: 1 }, { shoot: 0.9 }, { punch: 0.9 }]
    : pose === "slip" ? [{ shaking: true, shove: 0 }, { shaking: true, shove: 0.5, carry: 4 }, { shoot: 0.5 }, { punch: 0.4 }]
    : [{}, {}, {}, {}];
  kids.forEach((k, i) => poseKid(k, { ...base, ...per[i] }, 1));
  poseHawker(hawker, t, t * 9, 100, 1);
  poseHawker(hawker2, t, 0, 0, 1);
  poseDadi(dadi, t, 1);
  const moves: Record<string, DaduMove> = { idle: "look", run: "chase", act: "scold", misc: "pant", sleep: "sleep", walk: "walk", ouch: "ouch", slip: "slip", visit: "eat" };
  poseDadu(dadu, { t, phase: t * 9, speed: pose === "idle" ? 0 : 100, move: moves[pose] ?? "walk", stateT: 1, level: pose === "run" ? 3 : 1, throwT: 0 }, 1);
  poseDog(dog, pose === "run" ? "chase" : pose === "act" ? "bark" : pose === "misc" ? "sleep" : "return", t, t * 14, t, 1);
  renderer.render(scene, cam);
  (window as unknown as { ready: boolean }).ready = true;
  if (tFix === null) requestAnimationFrame(frame);
}
frame();
