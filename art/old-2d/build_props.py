"""Everything that stands still: mango trees, the tin-roof house, bamboo fence, bushes, hideouts,
haystack, banana tree, tube well, grass tufts, and the seven kinds of mango.

Run:  blender -b -P art/build_props.py -- [name ...]     (no names = everything, about 1 minute)
Then: python3 art/pack.py
Each picture is saved with the screen rectangle it covers (game px around the prop's foot point).
"""
import json
import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import toon  # noqa: E402
from common import TMP, cube, cyl, empty, frame_rect, mat, render_to, reset, sphere, stick  # noqa: E402

ARGS = [a for a in (sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])]
OUT = os.path.join(TMP, "props")
META_PATH = os.path.join(OUT, "meta.json")
meta = json.load(open(META_PATH)) if os.path.exists(META_PATH) else {}
FLAGS = [(0.85, 0.1, 0.08), (0.08, 0.32, 0.85), (0.1, 0.6, 0.18), (0.95, 0.5, 0.04)]


def tree(seed):
    rnd = random.Random(seed)
    root = empty("tree")
    bark = mat("bark", (0.3, 0.17, 0.08))
    stick((0, 0, 0), (0.06, 0, 1.6), 0.19, bark, root, verts=14, r2=0.12)
    for a in (0.4, 2.3, 4.2):
        stick((0.04, 0, 1.3), (math.cos(a) * 0.7, math.sin(a) * 0.7, 2.0), 0.08, bark, root, r2=0.05)
    for a in (0.8, 3.0, 5.0):  # roots
        stick((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.12), (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.0), 0.07, bark, root, r2=0.03)
    dark = mat("leafD", (0.035, 0.2, 0.035))
    mid = mat("leafM", (0.07, 0.32, 0.05))
    light = mat("leafL", (0.17, 0.46, 0.07))
    n = 8
    for i in range(n):
        a = i * math.tau / n + rnd.uniform(-0.2, 0.2)
        d = rnd.uniform(0.8, 0.95)
        toon._blob(root, (math.cos(a) * d, math.sin(a) * d, 1.95 + rnd.uniform(-0.08, 0.08)), rnd.uniform(0.5, 0.6), dark, 0.8, 0.3, seed * 40 + i)
    for i in range(6):
        a = i * math.tau / 6 + rnd.uniform(-0.3, 0.3)
        d = rnd.uniform(0.45, 0.6)
        toon._blob(root, (math.cos(a) * d, math.sin(a) * d, 2.45 + rnd.uniform(-0.08, 0.08)), rnd.uniform(0.55, 0.65), mid, 0.8, 0.3, seed * 40 + 10 + i)
    for i in range(3):
        a = rnd.uniform(0, math.tau)
        d = rnd.uniform(0.0, 0.3)
        toon._blob(root, (math.cos(a) * d - 0.1, math.sin(a) * d + 0.1, 2.95), rnd.uniform(0.5, 0.58), light, 0.75, 0.3, seed * 40 + 20 + i)
    return (-175, -340, 175, 50)


def house():
    root = empty("house")
    wall = mat("wall", (0.8, 0.62, 0.4))
    base = mat("base", (0.5, 0.3, 0.18))
    tin = mat("tin", (0.36, 0.12, 0.07), 0.2)
    tin2 = mat("tin2", (0.2, 0.06, 0.04), 0.15)
    wood = mat("wood", (0.3, 0.16, 0.07))
    green = mat("shutter", (0.1, 0.4, 0.25))
    dark = mat("dark", (0.06, 0.04, 0.04), 0.1)
    bamboo = mat("bamboo", (0.75, 0.6, 0.25))
    cube((0, 0, 0.1), (3.2, 1.7, 0.2), base, root, bevel=0.03)
    cube((0, 0, 1.0), (3.0, 1.5, 1.7), wall, root, bevel=0.02)
    cube((0, 0, 0.42), (3.02, 1.52, 0.45), base, root, bevel=0.0)
    # door and two windows on the front (south) wall
    cube((0, -0.76, 0.85), (0.6, 0.05, 1.2), wood, root)
    cube((0, -0.78, 0.85), (0.04, 0.03, 1.2), dark, root, bevel=0)
    for sx in (1, -1):
        cube((sx * 0.95, -0.76, 1.15), (0.5, 0.04, 0.5), dark, root)
        for k in (1, -1):
            cube((sx * 0.95 + k * 0.33, -0.78, 1.15), (0.2, 0.04, 0.54), green, root)
    # tin gable roof with ridges
    e, r, y, x = 1.8, 2.6, 0.95, 1.7
    me = bpy.data.meshes.new("roof")
    me.from_pydata([(-x, -y, e), (x, -y, e), (x, y, e), (-x, y, e), (-x, 0, r), (x, 0, r)], [],
                   [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)])
    o = bpy.data.objects.new("roof", me)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(tin)
    o.parent = root
    for i in range(13):
        px = -x + 0.12 + i * (2 * x - 0.24) / 12
        stick((px, -y - 0.01, e + 0.01), (px, 0, r + 0.02), 0.022, tin2, root, verts=6)
    stick((-x - 0.03, 0, r + 0.02), (x + 0.03, 0, r + 0.02), 0.05, tin2, root, verts=8)
    cube((0, -1.1, 0.06), (2.7, 0.75, 0.12), base, root, bevel=0.02)
    return (-200, -330, 200, 130)


def fence(d):
    root = empty("fence")
    bamboo = mat("bamboo", (0.78, 0.62, 0.24))
    bamboo2 = mat("bamboo2", (0.6, 0.45, 0.15))
    along = (lambda t: (t, 0.0)) if d == "h" else (lambda t: (0.0, -t))
    for t in (0.0, 0.8):
        x, y = along(t)
        stick((x, y, 0), (x, y, 0.66), 0.03, bamboo2, root)
    for z in (0.2, 0.48):
        stick((*along(0.0), z), (*along(0.8), z), 0.02, bamboo2, root, verts=6)
    for i in range(1, 6):
        x, y = along(i * 0.8 / 6)
        stick((x, y, 0.02), (x, y, 0.56 + (0.05 if i % 2 else 0)), 0.018, bamboo, root, verts=6)
    return (-12, -70, 92, 12) if d == "h" else (-16, -70, 16, 64)


def bush(seed):
    root = empty("bush")
    toon.bush(root, seed + 1, 120, "flowers" if seed else None)
    return (-80, -120, 80, 55)


def straw(root, R, h, seed, pole=True):
    rnd = random.Random(seed)
    ymat = mat("straw", (0.85, 0.62, 0.16))
    ylight = mat("strawL", (0.95, 0.78, 0.3))
    ydark = mat("strawD", (0.6, 0.4, 0.1))
    for i in range(7):
        a = i * math.tau / 7 + rnd.uniform(-0.2, 0.2)
        toon._blob(root, (math.cos(a) * R * 0.55, math.sin(a) * R * 0.55, h * 0.28), R * 0.55, ydark, 0.9, 0.25, seed * 30 + i)
    for i in range(5):
        a = i * math.tau / 5 + rnd.uniform(-0.2, 0.2)
        toon._blob(root, (math.cos(a) * R * 0.3, math.sin(a) * R * 0.3, h * 0.55), R * 0.5, ymat, 0.95, 0.25, seed * 30 + 8 + i)
    toon._blob(root, (0, 0, h * 0.82), R * 0.38, ylight, 1.0, 0.25, seed * 30 + 15)
    if pole:
        stick((0, 0, h * 0.8), (0.03, 0, h * 1.25), 0.03, mat("bark", (0.3, 0.17, 0.08)), root, verts=8)


def hideout(i):
    root = empty("hideout")
    straw(root, 0.5, 0.75, 3 + i, pole=False)
    clay = mat("clay", (0.62, 0.25, 0.1))
    clay2 = mat("clay2", (0.42, 0.15, 0.06))
    sphere((0.38, -0.36, 0.17), (0.19, 0.19, 0.17), clay, root)
    cyl((0.38, -0.36, 0.34), 0.09, 0.08, clay, root, r2=0.12)
    cyl((0.38, -0.36, 0.385), 0.1, 0.012, clay2, root)
    stick((-0.42, 0.1, 0), (-0.42, 0.1, 1.45), 0.025, mat("bamboo", (0.78, 0.62, 0.24)), root, verts=8)
    cube((-0.22, 0.1, 1.28), (0.38, 0.015, 0.26), mat("flag", FLAGS[i], 0.45), root, bevel=0)
    return (-90, -150, 90, 55)


def haystack():
    root = empty("hay")
    straw(root, 0.95, 1.75, 1)
    return (-125, -260, 125, 80)


def banana(seed=0):
    rnd = random.Random(seed + 5)
    root = empty("banana")
    trunk = mat("btrunk", (0.5, 0.58, 0.2))
    leaf = mat("bleaf", (0.2, 0.55, 0.1))
    leaf2 = mat("bleaf2", (0.1, 0.4, 0.07))
    stick((0, 0, 0), (0.05, 0, 1.45), 0.11, trunk, root, verts=12, r2=0.07)
    for i in range(7):
        a = i * math.tau / 7 + rnd.uniform(-0.25, 0.25)
        droop = rnd.uniform(0.15, 0.7)
        L = rnd.uniform(0.55, 0.75)
        o = sphere((0.05 + math.cos(a) * L * 0.8, math.sin(a) * L * 0.8, 1.5 + 0.35 - droop * 0.45), (L, 0.2, 0.025), leaf if i % 2 else leaf2, root, seg=16)
        o.rotation_euler = (0, droop - 0.35, a)
    yel = mat("kola", (0.9, 0.8, 0.15))
    for k in range(4):
        sphere((0.16, 0.03 * k - 0.04, 1.18 - 0.05 * (k % 2)), (0.035, 0.035, 0.09), yel, root, seg=10)
    return (-115, -250, 115, 45)


def well():
    root = empty("well")
    conc = mat("concrete", (0.42, 0.42, 0.4), 0.15)
    iron = mat("iron", (0.1, 0.35, 0.3))
    iron2 = mat("iron2", (0.06, 0.2, 0.18))
    cube((0, 0, 0.04), (0.75, 0.75, 0.08), conc, root, bevel=0.02)
    cyl((0, 0.1, 0.42), 0.055, 0.7, iron, root, verts=12)
    sphere((0, 0.1, 0.8), (0.09, 0.09, 0.1), iron, root)
    stick((0, 0.05, 0.72), (0, -0.2, 0.62), 0.03, iron2, root, verts=8)
    stick((0, 0.12, 0.85), (0.02, 0.5, 1.05), 0.022, iron2, root, verts=8)
    cyl((0, -0.22, 0.2), 0.13, 0.24, mat("bucket", (0.75, 0.75, 0.8)), root, verts=16, r2=0.16)
    return (-50, -130, 50, 40)


MANGO = [  # colour, blush colour, size, roundness
    ((0.25, 0.55, 0.08), None, 0.8, 0.8),
    ((0.42, 0.66, 0.12), None, 1.0, 0.78),
    ((0.68, 0.74, 0.14), None, 1.18, 0.7),
    ((0.96, 0.76, 0.08), None, 1.0, 0.8),
    ((0.98, 0.55, 0.06), (0.9, 0.15, 0.05), 1.0, 0.76),
    ((0.16, 0.4, 0.08), (0.75, 0.7, 0.1), 1.15, 0.95),
    ((1.0, 0.8, 0.12), (1.0, 0.95, 0.5), 1.1, 0.8),
]


def mango(i):
    col, blush, size, rnd_ = MANGO[i]
    root = empty("mango")
    root.rotation_euler = (0, -0.5, 0)
    m = mat(f"mango{i}", col, 0.75 if i == 6 else 0.4)
    r = 0.105 * size
    sphere((0, 0, 0), (r, r * 0.8, r * rnd_ * 1.25), m, root)
    sphere((r * 0.42, 0, -r * 0.5), (r * 0.62, r * 0.6, r * 0.6), m, root)  # the little "beak" at the bottom
    if blush:
        sphere((-r * 0.25, -r * 0.3, r * 0.3), (r * 0.75, r * 0.62, r * 0.85), mat(f"blush{i}", blush, 0.6 if i == 6 else 0.4), root)
    stick((-r * 0.1, 0, r * rnd_ * 1.2), (-r * 0.2, 0, r * rnd_ * 1.2 + 0.05), 0.012, mat("stem", (0.25, 0.14, 0.05)), root, verts=6)
    return (-17, -17, 17, 17)


def tuft(seed):
    root = empty("tuft")
    if seed >= 3:
        toon.flowers(root, seed, 34)
    else:
        toon.tuft(root, seed, 34)
    return (-24, -46, 24, 14)


PROPS = {"tree0": lambda: tree(0), "tree1": lambda: tree(1), "house": house, "fence_h": lambda: fence("h"), "fence_v": lambda: fence("v"),
         "bush0": lambda: bush(0), "bush1": lambda: bush(1), "haystack": haystack, "banana0": lambda: banana(0), "banana1": lambda: banana(1), "well": well}
PROPS.update({f"hideout{i}": (lambda i=i: hideout(i)) for i in range(4)})
PROPS.update({f"mango{i}": (lambda i=i: mango(i)) for i in range(7)})
PROPS.update({f"tuft{i}": (lambda i=i: tuft(i)) for i in range(6)})

for name, fn in PROPS.items():
    if ARGS and name not in ARGS and not any(name.startswith(a) for a in ARGS):
        continue
    small = name.startswith("mango")
    reset(line=2.2 if small else 1.4, line_color=(0.07, 0.04, 0.03) if not name.startswith(("tree", "bush", "tuft", "banana")) else (0.02, 0.08, 0.02))
    rect = fn()
    scale = 5.0 if small else 2.0
    frame_rect(*rect, scale)
    render_to(os.path.join(OUT, f"{name}.png"))
    meta[name] = {"rect": rect, "scale": scale}
    print("prop", name, flush=True)
os.makedirs(OUT, exist_ok=True)
json.dump(meta, open(META_PATH, "w"), indent=1)
print("PROPS DONE")
