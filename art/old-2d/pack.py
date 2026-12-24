#!/usr/bin/env python3
"""Turn the rendered pictures into the files the game loads (packages/client/public/art/).

    python3 art/pack.py        (system python, needs Pillow)

  <char>.webp       sheet: rows = 8 directions, columns = animation frames
  <prop>.webp       trimmed picture of one prop
  ground.webp       the ground with grass tufts and flowers stamped on
  art.json          sizes and foot points of everything
"""
import json
import os
import random

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "art", "out")
OUT = os.path.join(ROOT, "packages", "client", "public", "art")
os.makedirs(OUT, exist_ok=True)
art = {"chars": {}, "props": {}}


def load(path):
    return Image.open(path).convert("RGBA")


def save(im, name, q=90):
    im.save(os.path.join(OUT, name), "WEBP", quality=q, alpha_quality=100, method=6)


def trimmed(im, rect, scale):
    """Cut away the empty border. Returns the picture and its foot point (ox, oy) in picture px."""
    box = im.getbbox()
    im = im.crop(box)
    return im, {"w": im.width, "h": im.height, "ox": round(-rect[0] * scale - box[0], 1), "oy": round(-rect[1] * scale - box[1], 1), "scale": scale}


for name in ("kid0", "kid1", "kid2", "kid3", "dadu", "dog"):
    d = os.path.join(SRC, name)
    m = json.load(open(os.path.join(d, "meta.json")))
    x0, y0, x1, y1 = m["rect"]
    s = m["scale"]
    fw, fh = round((x1 - x0) * s), round((y1 - y0) * s)
    sheet = Image.new("RGBA", (fw * m["cols"], fh * m["dirs"]))
    for r in range(m["dirs"]):
        for c in range(m["cols"]):
            f = os.path.join(d, f"{r}_{c}.png")
            if os.path.exists(f):
                sheet.paste(load(f), (c * fw, r * fh))
    save(sheet, f"{name}.webp")
    info = {"fw": fw, "fh": fh, "ox": -x0 * s, "oy": -y0 * s, "scale": s, "cols": m["cols"], "extra": {}}
    for key, rect in m["extra"].items():
        im, t = trimmed(load(os.path.join(d, f"{key}.png")), rect, s)
        save(im, f"{name}_{key}.webp")
        info["extra"][key] = t
    art["chars"][name] = info

pm = json.load(open(os.path.join(SRC, "props", "meta.json")))
tufts = []
for name, m in pm.items():
    im, t = trimmed(load(os.path.join(SRC, "props", f"{name}.png")), m["rect"], m["scale"])
    if name.startswith("tuft"):
        tufts.append((im, t))
        continue
    save(im, f"{name}.webp")
    art["props"][name] = t

# ground: stamp tufts and flowers on plain grass
g = load(os.path.join(SRC, "ground.png"))
mask = Image.open(os.path.join(SRC, "ground_grass.png")).convert("L")
GS = g.width / json.load(open(os.path.join(ROOT, "packages", "game", "src", "layout.json")))["w"]
rnd = random.Random(11)
spots = []
for _ in range(900):
    x, y = rnd.randrange(30, g.width - 30), rnd.randrange(40, g.height - 10)
    if mask.getpixel((x, y)) > 128:
        spots.append((y, x, rnd.randrange(len(tufts)) if rnd.random() < 0.3 else rnd.randrange(3)))
for y, x, k in sorted(spots):
    im, t = tufts[k]
    f = GS / t["scale"] * rnd.uniform(0.9, 1.3)
    im2 = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)
    g.alpha_composite(im2, (round(x - t["ox"] * f), round(y - t["oy"] * f)))
g.convert("RGB").save(os.path.join(OUT, "ground.webp"), "WEBP", quality=86, method=6)
art["ground"] = {"w": g.width, "h": g.height, "scale": GS}
json.dump(art, open(os.path.join(OUT, "art.json"), "w"))
print("packed", len(art["chars"]), "characters,", len(art["props"]), "props, ground", g.size)
