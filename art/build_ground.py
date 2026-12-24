"""Paint the ground picture of the whole para (grass, dirt paths, yard, pond, shadows) from the layout.

Run with Blender's Python because it has numpy:  blender -b -P art/build_ground.py
Writes art/out/ground.png and art/out/ground_grass.png (white where there is plain grass, for placing tufts).
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import K, LAYOUT, TMP  # noqa: E402

S = 1.5  # picture px per game px
L = LAYOUT
W, Hh = int(L["w"] * S), int(L["h"] * K * S)
rng = np.random.default_rng(7)
px, py = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(Hh, dtype=np.float32))
X = px / S  # game x of every pixel
Y = py / S / K  # game y of every pixel


def noise(cell, seed):
    """Smooth random blobs about `cell` game px across, values 0..1."""
    r = np.random.default_rng(seed)
    gw, gh = int(L["w"] / cell) + 3, int(L["h"] / cell) + 3
    g = r.random((gh, gw)).astype(np.float32)
    u, v = X / cell, Y / cell
    x0, y0 = u.astype(int), v.astype(int)
    fx, fy = u - x0, v - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    return (g[y0, x0] * (1 - fx) + g[y0, x0 + 1] * fx) * (1 - fy) + (g[y0 + 1, x0] * (1 - fx) + g[y0 + 1, x0 + 1] * fx) * fy


def seg_dist(ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(X - ax - t * dx, Y - ay - t * dy)


def col(c):
    return np.array(c, dtype=np.float32) / 255


img = np.zeros((Hh, W, 3), dtype=np.float32)
n1 = noise(170, 1) * 0.65 + noise(60, 2) * 0.35
n2 = noise(45, 3)
img[:] = col((122, 178, 72))
img[n1 > 0.56] = col((137, 190, 80))
img[n1 < 0.42] = col((106, 163, 66))
img[(n1 < 0.33)] = col((96, 152, 62))

# dirt: paths, the yard, round patches at the hideouts
d = np.full((Hh, W), 1e9, dtype=np.float32)
for path in L["paths"]:
    for (ax, ay), (bx, by) in zip(path, path[1:]):
        d = np.minimum(d, seg_dist(ax, ay, bx, by) - 24)
yd = L["yard"]
qx = np.abs(X - (yd["x"] + yd["w"] / 2)) - yd["w"] / 2 + 40
qy = np.abs(Y - (yd["y"] + yd["h"] / 2)) - yd["h"] / 2 + 40
d = np.minimum(d, np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - 40)
for h in L["hideouts"]:
    d = np.minimum(d, np.hypot(X - h["x"], Y - h["y"]) - 85)
d = d + (n2 - 0.5) * 26 + (noise(18, 4) - 0.5) * 8
dirt = d < 0
img[dirt] = col((205, 165, 108))
img[dirt & (n1 > 0.55)] = col((216, 178, 120))
img[dirt & (noise(30, 5) < 0.3)] = col((193, 152, 98))
img[(d >= 0) & (d < 5)] = col((84, 132, 56))  # darker grass rim around the dirt
img[(d < 0) & (d > -4)] = col((176, 136, 86))

# pond
p = L["pond"]
e = ((X - p["x"]) / p["rx"]) ** 2 + ((Y - p["y"]) / p["ry"]) ** 2 + (n2 - 0.5) * 0.16
img[e < 1.18] = col((214, 190, 128))
img[e < 1.06] = col((150, 120, 76))
img[e < 1.0] = col((92, 178, 204))
img[e < 0.62] = col((70, 156, 194))
rip = np.sin(e * 46 + noise(70, 6) * 9) > 0.965
img[rip & (e < 0.93)] = col((170, 224, 236))
grass = (~dirt) & (e > 1.3)


def shadow(cx, cy, rx, ry):
    m = ((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 < 1
    img[m] *= col((196, 206, 214))


for t in L["trees"]:
    shadow(t["x"] + 24, t["y"] + 10, 98, 72)
for b in L["bushes"]:
    shadow(b["x"] + 12, b["y"] + 4, 62, 44)
for h in L["haystacks"]:
    shadow(h["x"] + 22, h["y"] + 6, 115, 80)
for h in L["hideouts"]:
    shadow(h["x"] + 12, h["y"] + 4, 66, 46)
for b in L["bananas"]:
    shadow(b["x"] + 18, b["y"] + 6, 70, 40)
hs = L["house"]
m = (X > hs["x"] - 8) & (X < hs["x"] + hs["w"] + 60) & (Y > hs["y"] - 10) & (Y < hs["y"] + hs["h"] + 26)
img[m] *= col((196, 206, 214))

# little grass dabs and pebbles
for _ in range(9000):
    x, y = int(rng.integers(2, W - 3)), int(rng.integers(8, Hh - 2))
    if grass[y, x]:
        img[y - 6:y, x:x + 2] *= 0.86 if rng.random() < 0.6 else 1.12
    elif dirt[y, x] and rng.random() < 0.25:
        img[y:y + 3, x:x + 4] *= 0.86
img = np.clip(img, 0, 1)


def save(arr, name):
    h, w = arr.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = arr if arr.ndim == 3 else arr[..., None]
    im.pixels.foreach_set(rgba[::-1].ravel())
    im.filepath_raw = os.path.join(TMP, name + ".png")
    im.file_format = "PNG"
    im.save()


bpy.context.scene.view_settings.view_transform = "Standard"
save(img, "ground")
save(grass.astype(np.float32), "ground_grass")
print("GROUND DONE", W, Hh)
