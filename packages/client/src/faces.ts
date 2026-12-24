import * as THREE from "three";

/**
 * Faces are small drawings put on the front of each head, so they can change:
 * a kid squints one eye when aiming, cries during kan dhora; dadu goes from asleep to furious.
 */
export type KidFace = "idle" | "blink" | "run" | "happy" | "scared" | "hurt" | "aim" | "cry" | "sneak";
export type DaduFace = "sleep" | "angry" | "look" | "tired" | "ouch" | "rage";
type Eye = "open" | "wide" | "squint" | "happy" | "line" | "shut";
type Mouth = "smile" | "grin" | "open" | "o" | "grit" | "frown" | "wail" | "tongue" | "flat";

const INK = "#2a1a10";
const L = 85; // eye centres on the 256 x 168 px drawing
const R = 171;
const EY = 78;
const cache = new Map<string, THREE.CanvasTexture>();

function eye(x: CanvasRenderingContext2D, cx: number, cy: number, kind: Eye, side: number, look = 0, iris = "#3b2417"): void {
  x.lineWidth = 5.5;
  x.strokeStyle = INK;
  x.lineCap = x.lineJoin = "round";
  x.beginPath();
  if (kind === "happy") {
    x.arc(cx, cy + 10, 20, Math.PI * 1.12, Math.PI * 1.88);
    x.stroke();
    return;
  }
  if (kind === "line") {
    x.arc(cx, cy - 12, 20, Math.PI * 0.2, Math.PI * 0.8);
    x.stroke();
    return;
  }
  if (kind === "shut") {
    x.moveTo(cx + side * 17, cy - 14);
    x.lineTo(cx - side * 12, cy);
    x.lineTo(cx + side * 17, cy + 14);
    x.stroke();
    return;
  }
  const big = iris === "#3b2417" ? 1 : 0.72; // dadu's eyes are smaller
  const ry = (kind === "wide" ? 32 : kind === "squint" ? 13 : 27) * big;
  const rx = (kind === "wide" ? 24 : 21) * big;
  x.fillStyle = "#fff";
  x.ellipse(cx, cy, rx, ry, 0, 0, 7);
  x.fill();
  x.stroke();
  const pr = (kind === "wide" ? 10 : kind === "squint" ? 10 : 15.5) * big;
  x.fillStyle = iris;
  x.beginPath();
  x.arc(cx + look, cy + (kind === "open" ? 3 : 0), pr, 0, 7);
  x.fill();
  x.fillStyle = "#fff";
  x.beginPath();
  x.arc(cx + look - 5 * big, cy - 4 * big, 5 * big, 0, 7);
  x.fill();
  if (kind === "squint") {
    // heavy eyelid
    x.beginPath();
    x.moveTo(cx - rx - 2, cy - 7);
    x.lineTo(cx + rx + 2, cy - 7);
    x.stroke();
  }
}

/** tilt > 0 = angry (inner end down), tilt < 0 = worried. */
function brow(x: CanvasRenderingContext2D, cx: number, cy: number, side: number, tilt: number, color = INK, w = 8, len = 23): void {
  const line = (col: string, lw: number): void => {
    x.strokeStyle = col;
    x.lineWidth = lw;
    x.beginPath();
    x.moveTo(cx - side * len, cy + tilt * 11);
    x.quadraticCurveTo(cx, cy - 4 - Math.abs(tilt) * 2, cx + side * len, cy - tilt * 9);
    x.stroke();
  };
  x.lineCap = "round";
  if (color !== INK) line(INK, w + 6);
  line(color, w);
}

function mouth(x: CanvasRenderingContext2D, kind: Mouth, cy = 138, teeth = 0): void {
  const cx = 128;
  x.strokeStyle = INK;
  x.lineWidth = 5;
  x.lineCap = x.lineJoin = "round";
  x.beginPath();
  switch (kind) {
    case "smile":
      x.arc(cx, cy - 12, 20, Math.PI * 0.18, Math.PI * 0.82);
      x.stroke();
      break;
    case "flat":
      x.moveTo(cx - 13, cy);
      x.lineTo(cx + 13, cy);
      x.stroke();
      break;
    case "frown":
      x.arc(cx, cy + 16, 19, Math.PI * 1.2, Math.PI * 1.8);
      x.stroke();
      break;
    case "o":
      x.fillStyle = "#6b1d1d";
      x.ellipse(cx, cy, 9, 11, 0, 0, 7);
      x.fill();
      x.stroke();
      break;
    case "grin":
    case "open":
    case "wail": {
      const w = kind === "wail" ? 27 : kind === "grin" ? 24 : 21;
      const h = kind === "wail" ? 26 : kind === "grin" ? 15 : 19;
      x.fillStyle = "#6b1d1d";
      x.moveTo(cx - w, cy - 7);
      x.quadraticCurveTo(cx, cy - (kind === "grin" ? 4 : 13), cx + w, cy - 7);
      x.quadraticCurveTo(cx + w * 0.8, cy + h, cx, cy + h);
      x.quadraticCurveTo(cx - w * 0.8, cy + h, cx - w, cy - 7);
      x.fill();
      x.save();
      x.clip();
      x.fillStyle = "#f07a7a";
      x.beginPath();
      x.ellipse(cx, cy + h + 2, w * 0.6, h * 0.55, 0, 0, 7);
      x.fill();
      x.fillStyle = "#fff";
      if (teeth) for (let i = 0; i < teeth; i++) x.fillRect(cx - 13 + i * 17, cy - 12, 10, 11);
      else x.fillRect(cx - w, cy - 14, w * 2, 9);
      x.restore();
      x.stroke();
      break;
    }
    case "grit":
      x.fillStyle = "#fff";
      x.roundRect(cx - 21, cy - 9, 42, 18, 7);
      x.fill();
      x.stroke();
      x.lineWidth = 3;
      x.beginPath();
      for (let i = -1; i <= 1; i++) (x.moveTo(cx + i * 10.5, cy - 8), x.lineTo(cx + i * 10.5, cy + 8));
      x.moveTo(cx - 20, cy);
      x.lineTo(cx + 20, cy);
      x.stroke();
      break;
    case "tongue":
      x.arc(cx, cy - 12, 18, Math.PI * 0.2, Math.PI * 0.8);
      x.stroke();
      x.fillStyle = "#f07a7a";
      x.beginPath();
      x.ellipse(cx + 12, cy + 7, 8, 9, -0.3, 0, 7);
      x.fill();
      x.stroke();
      break;
  }
}

function drops(x: CanvasRenderingContext2D, tears: boolean, sweat: boolean): void {
  x.fillStyle = "#7fd0ff";
  x.strokeStyle = INK;
  x.lineWidth = 3;
  if (tears) {
    for (const cx of [L, R]) {
      x.beginPath();
      x.roundRect(cx - 7, 96, 14, 50, 7);
      x.fill();
      x.stroke();
    }
  }
  if (sweat) {
    x.beginPath();
    x.moveTo(226, 22);
    x.quadraticCurveTo(240, 46, 226, 52);
    x.quadraticCurveTo(212, 46, 226, 22);
    x.fill();
    x.stroke();
  }
}

function make(key: string, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  let t = cache.get(key);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 168;
    draw(c.getContext("2d")!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    cache.set(key, t);
  }
  return t;
}

export function kidFace(f: KidFace): THREE.CanvasTexture {
  return make(`kid:${f}`, (x) => {
    const both = (k: Eye, look = 0): void => (eye(x, L, EY, k, -1, look), eye(x, R, EY, k, 1, look));
    const brows = (tilt: number, dy = 0): void => (brow(x, L, EY - 42 + dy, -1, tilt), brow(x, R, EY - 42 + dy, 1, tilt));
    x.fillStyle = "rgba(255,105,85,0.36)";
    for (const cx of [50, 206]) (x.beginPath(), x.ellipse(cx, 118, 19, 12, 0, 0, 7), x.fill());
    switch (f) {
      case "idle":
        both("open");
        brows(-0.1);
        mouth(x, "smile");
        break;
      case "blink":
        both("line");
        brows(-0.1);
        mouth(x, "smile");
        break;
      case "run":
        both("open");
        brows(0.45);
        mouth(x, "grin");
        break;
      case "happy":
        both("happy");
        brows(-0.3, -4);
        mouth(x, "open");
        break;
      case "scared":
        both("wide");
        brows(-0.8, -8);
        mouth(x, "wail");
        drops(x, false, true);
        break;
      case "hurt":
        both("shut");
        brows(0.2);
        mouth(x, "grit");
        break;
      case "aim":
        eye(x, L, EY, "line", -1);
        eye(x, R, EY, "open", 1, -2);
        brow(x, L, EY - 34, -1, 0.5);
        brow(x, R, EY - 44, 1, 0.5);
        mouth(x, "tongue");
        break;
      case "cry":
        both("line");
        brows(-0.9, -4);
        mouth(x, "wail");
        drops(x, true, false);
        break;
      case "sneak":
        both("open", 5);
        brows(-0.4, -3);
        mouth(x, "o");
        break;
    }
  });
}

export function daduFace(f: DaduFace): THREE.CanvasTexture {
  return make(`dadu:${f}`, (x) => {
    const white = "#f6f2ea";
    const dark = "#2e1d14";
    const both = (k: Eye, look = 0): void => (eye(x, L + 6, EY + 4, k, -1, look, dark), eye(x, R - 6, EY + 4, k, 1, look, dark));
    const brows = (tilt: number, dy = 0): void => (brow(x, L + 6, EY - 26 + dy, -1, tilt, white, 14, 27), brow(x, R - 6, EY - 26 + dy, 1, tilt, white, 14, 27));
    if (f === "rage") {
      const g = x.createRadialGradient(128, 84, 20, 128, 84, 125);
      g.addColorStop(0, "rgba(255,40,20,0.42)");
      g.addColorStop(1, "rgba(255,40,20,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 256, 168);
      x.strokeStyle = "#d81e1e";
      x.lineWidth = 5;
      x.lineCap = "round";
      x.beginPath(); // the cartoon "angry vein"
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        x.moveTo(222 + dx * 5, 26 + dy * 14);
        x.quadraticCurveTo(222 + dx * 5, 26 + dy * 5, 222 + dx * 14, 26 + dy * 5);
      }
      x.stroke();
    }
    // wrinkles
    x.strokeStyle = "rgba(60,30,10,0.45)";
    x.lineWidth = 3;
    x.lineCap = "round";
    x.beginPath();
    x.moveTo(100, 22);
    x.quadraticCurveTo(128, 15, 156, 22);
    x.moveTo(108, 9);
    x.quadraticCurveTo(128, 4, 148, 9);
    x.stroke();
    switch (f) {
      case "sleep":
        both("line");
        brows(-0.15, 4);
        mouth(x, "o", 146);
        break;
      case "angry":
        both("open");
        brows(1.0, 6);
        mouth(x, "open", 146, 2);
        break;
      case "rage":
        both("wide");
        brows(1.25, 8);
        mouth(x, "wail", 144, 2);
        break;
      case "look":
        both("squint", 6);
        brow(x, L + 6, EY - 20, -1, 0.7, white, 14, 27);
        brow(x, R - 6, EY - 34, 1, 0.2, white, 14, 27);
        mouth(x, "frown", 146);
        break;
      case "tired":
        both("squint");
        brows(-0.8, 2);
        mouth(x, "o", 146);
        drops(x, false, true);
        break;
      case "ouch":
        both("shut");
        brows(0.3);
        mouth(x, "wail", 144, 2);
        break;
    }
    // moustache over the mouth
    for (const s of [-1, 1]) {
      const m = (col: string, lw: number): void => {
        x.strokeStyle = col;
        x.lineWidth = lw;
        x.beginPath();
        x.moveTo(128 + s * 6, 122);
        x.quadraticCurveTo(128 + s * 30, 114, 128 + s * 46, 138);
        x.stroke();
      };
      m(INK, 19);
      m(white, 12);
    }
  });
}
