"""Characters: the mango-thief kids (4 shirt colours), dadu with his stick, and the dog.

Each one is built from simple shapes facing +X, then photographed from 8 directions.
Frames per direction (columns of the sheet):
  kid:  0 stand | 1-8 run | 9 stand with bundle | 10-17 run with bundle | 18-19 shaking a tree | 20-21 kan dhora (facing camera only)
  dadu: 0 stand | 1-8 run with the stick up          (+ one extra picture: asleep on the chouki)
  dog:  0 stand | 1-6 run                             (+ one extra picture: asleep)

Run:  blender -b -P art/build_chars.py -- kid0 [kid1 kid2 kid3 dadu dog] [look]
      "look" = only a few big test pictures.   Then: python3 art/pack.py
"""
import json
import math
import os
import sys
import time

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SCALE, TMP, cube, cut_sphere, cyl, empty, frame_rect, mat, render_to, reset, sphere, stick  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LOOK = "look" in ARGS
DIRS = 8
SHIRTS = [(0.85, 0.1, 0.08), (0.08, 0.32, 0.85), (0.1, 0.6, 0.18), (0.95, 0.5, 0.04)]
PANTS = [(0.1, 0.12, 0.3), (0.35, 0.22, 0.1), (0.12, 0.12, 0.14), (0.3, 0.3, 0.34)]
SKIN = (0.55, 0.3, 0.17)


def face(body, z=0.6, r=0.2, grin=True):
    """Eyes, nose, cheeks and mouth on a head of radius r centred at height z."""
    k = r / 0.2
    sphere((0.195 * k, 0, z - 0.025 * k), (0.03 * k, 0.035 * k, 0.028 * k), "skin", body)
    for side in (1, -1):
        sphere((0.168 * k, side * 0.075 * k, z + 0.02 * k), (0.022 * k, 0.034 * k, 0.045 * k), "white", body)
        sphere((0.183 * k, side * 0.072 * k, z + 0.015 * k), (0.014 * k, 0.02 * k, 0.03 * k), "black", body)
        sphere((0, side * 0.2 * k, z - 0.01 * k), (0.03 * k, 0.02 * k, 0.04 * k), "skin", body)  # ear
    if grin:
        sphere((0.178 * k, 0, z - 0.075 * k), (0.02 * k, 0.062 * k, 0.022 * k), "white", body, seg=16)


def build_kid(i):
    mat("skin", SKIN)
    mat("shirt", SHIRTS[i])
    mat("pants", PANTS[i])
    mat("black", (0.02, 0.02, 0.025), 0.1)
    mat("white", (0.95, 0.95, 0.92), 0.5)
    mat("sandal", (0.25, 0.12, 0.06))
    mat("gamcha", (0.8, 0.08, 0.08))
    mat("mango", (0.95, 0.72, 0.08), 0.45)
    mat("mangog", (0.35, 0.62, 0.1), 0.4)
    root = empty("root")
    body = empty("body", parent=root)
    hips = []
    for side in (1, -1):
        hip = empty(f"hip{side}", (0, side * 0.07, 0.2), root)
        cyl((0, 0, -0.07), 0.042, 0.14, "skin", hip)
        cyl((0, 0, -0.015), 0.058, 0.07, "pants", hip)
        sphere((0.03, 0, -0.155), (0.075, 0.05, 0.036), "sandal", hip)
        hips.append(hip)
    sphere((0, 0, 0.215), (0.122, 0.132, 0.07), "pants", root)
    sphere((0, 0, 0.33), (0.14, 0.15, 0.16), "shirt", body)
    sphere((0, 0, 0.6), (0.2, 0.2, 0.19), "skin", body, seg=40)
    face(body)
    hair = sphere((-0.008, 0, 0.607), (0.212, 0.212, 0.202), "black", body, seg=32)
    cut_sphere(hair, lambda co: co.z > 0.42 - 0.35 * co.x or (co.x < -0.15 and co.z > -0.35), 0.05)
    for side in (1, -1):
        sphere((0.182, side * 0.077, 0.672), (0.014, 0.036, 0.011), "black", body, seg=12, rot=(side * -0.25, 0, 0))
    arms = {}
    for side in (1, -1):
        sh = empty(f"sh{side}", (0, side * 0.16, 0.4), body)
        sphere((0, 0, -0.055), (0.04, 0.04, 0.075), "skin", sh)
        sphere((0, 0, -0.13), 0.044, "skin", sh)
        arms[side] = sh
    bundle = empty("bundle", (0.19, 0, 0.3), body)
    parts = [sphere((0, 0, 0), (0.1, 0.135, 0.09), "gamcha", bundle)]
    parts.append(sphere((0.0, -0.05, 0.075), (0.05, 0.04, 0.045), "mango", bundle, rot=(0.3, 0.2, 0.4)))
    parts.append(sphere((0.01, 0.045, 0.078), (0.05, 0.04, 0.045), "mangog", bundle, rot=(-0.2, 0.3, -0.5)))
    parts.append(sphere((-0.03, 0, 0.09), (0.045, 0.04, 0.045), "mango", bundle))

    def pose(f):
        carry = 9 <= f <= 17
        for o in parts:
            o.hide_render = not carry
        root.location = (0, 0, 0)
        body.location = (0, 0, 0)
        body.rotation_euler = (0, 0, 0)
        for h in hips:
            h.rotation_euler = (0, 0, 0)
            h.scale = (1, 1, 1)
        for side in arms:
            arms[side].scale = (1, 1, 1)
            arms[side].rotation_euler = (-side * 0.38, -1.15, 0) if carry else (side * 0.12, 0, 0)
        run = f - 1 if 1 <= f <= 8 else f - 10 if 10 <= f <= 17 else None
        if run is not None:
            p = 2 * math.pi * run / 8
            hips[0].rotation_euler = (0, 0.85 * math.sin(p), 0)
            hips[1].rotation_euler = (0, -0.85 * math.sin(p), 0)
            body.location = (0, 0, 0.018 * abs(math.cos(p)))
            body.rotation_euler = (0, 0.14, 0.1 * math.sin(p))
            if not carry:
                arms[1].rotation_euler = (0.12, -0.8 * math.sin(p), 0)
                arms[-1].rotation_euler = (-0.12, 0.8 * math.sin(p), 0)
        elif f in (18, 19):
            a = -2.45 if f == 18 else -2.9
            for side in arms:
                arms[side].rotation_euler = (-side * 0.2, a, 0)
            body.rotation_euler = (0, -0.12 if f == 18 else 0.1, 0)
            body.location = (0, 0, 0.0 if f == 18 else 0.02)
        elif f in (20, 21):
            for side in arms:
                arms[side].rotation_euler = (side * 2.85, 0, 0)
                arms[side].scale = (1, 1, 1.45)
            if f == 21:
                body.location = (0, 0, -0.075)
                for h in hips:
                    h.scale = (1, 1, 0.5)
                    h.location.z = 0.125
            else:
                for h in hips:
                    h.location.z = 0.2

    return root, pose, 22, (-50, -92, 50, 14)


def build_dadu():
    mat("skin", (0.5, 0.28, 0.16))
    mat("genji", (0.93, 0.92, 0.86), 0.4)
    mat("lungi", (0.05, 0.42, 0.5))
    mat("lungi2", (0.03, 0.22, 0.3))
    mat("black", (0.02, 0.02, 0.025), 0.1)
    mat("white", (0.97, 0.97, 0.95), 0.55)
    mat("mouth", (0.3, 0.03, 0.03), 0.2)
    mat("grey", (0.6, 0.6, 0.62))
    mat("wood", (0.4, 0.22, 0.08))
    mat("wood2", (0.55, 0.36, 0.16))
    mat("cloth", (0.85, 0.75, 0.5))
    mat("gamcha", (0.8, 0.08, 0.08))
    top = empty("top")
    root = empty("root", parent=top)
    root.scale = (1.16, 1.16, 1.16)
    body = empty("body", parent=root)
    feet = []
    for side in (1, -1):
        ft = empty(f"foot{side}", (0.02, side * 0.07, 0.035), root)
        sphere((0.02, 0, 0), (0.08, 0.052, 0.036), "skin", ft)
        feet.append(ft)
    cyl((0, 0, 0.16), 0.15, 0.24, "lungi", root, verts=28, r2=0.125)
    cyl((0, 0, 0.07), 0.152, 0.035, "lungi2", root, verts=28, r2=0.149)  # dark border stripe
    sphere((0.02, 0, 0.35), (0.16, 0.165, 0.17), "genji", body)  # round belly
    sphere((0.12, 0, 0.285), (0.05, 0.07, 0.03), "lungi2", body)  # lungi knot
    sphere((0, 0, 0.62), (0.2, 0.2, 0.19), "skin", body, seg=40)
    face(body, 0.62, grin=False)
    sphere((0.172, 0, 0.535), (0.03, 0.05, 0.04), "mouth", body, seg=16)  # shouting mouth
    beard = sphere((0.0, 0, 0.61), (0.212, 0.207, 0.215), "white", body, seg=40)
    cut_sphere(beard, lambda co: co.x > 0.25 and co.z < -0.38 + 0.25 * abs(co.y), 0.06)
    sphere((0.19, 0, 0.568), (0.02, 0.075, 0.02), "white", body, seg=16)  # moustache
    sphere((0.13, 0, 0.455), (0.06, 0.08, 0.07), "white", body)  # beard tip
    hair = sphere((-0.01, 0, 0.625), (0.208, 0.21, 0.2), "grey", body, seg=32)
    cut_sphere(hair, lambda co: co.x < -0.1 and -0.4 < co.z < 0.6, 0.04)
    cap = sphere((-0.01, 0, 0.66), (0.19, 0.19, 0.17), "white", body, seg=32)  # tupi
    cut_sphere(cap, lambda co: co.z > 0.6, 0.03)
    for side in (1, -1):
        sphere((0.182, side * 0.08, 0.69), (0.016, 0.045, 0.014), "white", body, seg=12, rot=(side * 0.55, 0, 0))  # angry eyebrows
    arms = {}
    for side in (1, -1):
        sh = empty(f"sh{side}", (0, side * 0.175, 0.42), body)
        sphere((0, 0, -0.055), (0.042, 0.042, 0.075), "skin", sh)
        sphere((0, 0, -0.13), 0.046, "skin", sh)
        arms[side] = sh
    lathi = stick((0, 0, -0.07), (0.04, 0, -0.66), 0.017, "wood", arms[-1])
    gam = sphere((-0.03, 0.14, 0.47), (0.06, 0.05, 0.1), "gamcha", body)  # gamcha on the shoulder
    # the chouki (wooden bed) he sleeps on -- only shown in the sleeping picture
    bed = empty("bed")
    bedparts = [cube((0, 0, 0.3), (1.25, 0.62, 0.07), "wood2", bed, bevel=0.015)]
    for sx in (1, -1):
        for sy in (1, -1):
            bedparts.append(cube((sx * 0.55, sy * 0.25, 0.14), (0.08, 0.08, 0.28), "wood", bed))
    bedparts.append(sphere((-0.5, 0, 0.38), (0.13, 0.2, 0.06), "cloth", bed))  # pillow

    def pose(f):
        asleep = f == "sleep"
        for o in bedparts:
            o.hide_render = not (asleep or f == "bed")
        lathi.hide_render = asleep
        show = f != "bed"
        for o in root.children_recursive:
            if o.type == "MESH" and o is not lathi:
                o.hide_render = not show
        if f == "bed":
            lathi.hide_render = True
        top.location = (0, 0, 0)
        root.rotation_euler = (0, 0, 0)
        root.location = (0, 0, 0)
        body.location = (0, 0, 0)
        body.rotation_euler = (0, 0, 0)
        for i, ft in enumerate(feet):
            ft.location.x = 0.02
            ft.location.z = 0.035
        arms[1].rotation_euler = (0.45, 0.3, 0)
        arms[-1].rotation_euler = (-0.25, -2.35, 0)
        if asleep:
            # lying on his back on the bed, head on the pillow, hands on the belly
            root.rotation_euler = (0, -math.pi / 2, 0)
            root.location = (0.47, 0, 0.5)
            arms[1].rotation_euler = (-0.9, -0.9, 0)
            arms[-1].rotation_euler = (0.9, -0.9, 0)
        elif isinstance(f, int) and f >= 1:
            p = 2 * math.pi * (f - 1) / 8
            feet[0].location.x = 0.02 + 0.11 * math.sin(p)
            feet[1].location.x = 0.02 - 0.11 * math.sin(p)
            feet[0].location.z = 0.035 + 0.05 * max(0, math.cos(p))
            feet[1].location.z = 0.035 + 0.05 * max(0, -math.cos(p))
            body.location = (0, 0, 0.02 * abs(math.cos(p)))
            body.rotation_euler = (0, 0.16, 0.08 * math.sin(p))
            arms[-1].rotation_euler = (-0.25, -2.35 + 0.4 * math.sin(2 * p), 0)
            arms[1].rotation_euler = (0.3, 0.7 * math.sin(p), 0)

    return top, pose, 9, (-66, -132, 66, 16)


def build_dog():
    mat("fur", (0.62, 0.38, 0.14))
    mat("fur2", (0.9, 0.8, 0.6))
    mat("dark", (0.25, 0.13, 0.05))
    mat("black", (0.02, 0.02, 0.025), 0.1)
    mat("white", (0.97, 0.97, 0.95), 0.55)
    mat("tongue", (0.9, 0.3, 0.35))
    root = empty("root")
    body = empty("body", parent=root)
    sphere((0, 0, 0.21), (0.2, 0.085, 0.085), "fur", body)
    sphere((0.1, 0, 0.215), (0.1, 0.09, 0.095), "fur", body)
    sphere((0.05, 0, 0.17), (0.15, 0.07, 0.05), "fur2", body)
    head = empty("head", (0.21, 0, 0.32), body)
    sphere((0, 0, 0), (0.09, 0.085, 0.082), "fur", head)
    sphere((0.085, 0, -0.025), (0.065, 0.05, 0.042), "fur2", head)
    sphere((0.145, 0, -0.012), (0.02, 0.024, 0.018), "black", head, seg=12)
    sphere((0.1, 0, -0.065), (0.03, 0.022, 0.012), "tongue", head, seg=12)
    for side in (1, -1):
        sphere((0.06, side * 0.045, 0.03), (0.014, 0.017, 0.02), "black", head, seg=12)
        cyl((-0.02, side * 0.055, 0.085), 0.035, 0.09, "dark", head, verts=8, r2=0.004, rot=(side * -0.35, -0.2, 0))
    legs = []
    for sx in (1, -1):
        for sy in (1, -1):
            hip = empty(f"leg{sx}{sy}", (sx * 0.13, sy * 0.055, 0.17), root)
            cyl((0, 0, -0.075), 0.026, 0.15, "fur", hip, verts=10)
            sphere((0.012, 0, -0.155), (0.035, 0.03, 0.02), "fur2", hip, seg=12)
            legs.append((hip, sx))
    tail = empty("tail", (-0.19, 0, 0.25), body)
    for k in range(5):  # curled-up deshi tail
        a = k * 0.55
        sphere((-0.05 * math.sin(a) - 0.01 * k, 0, 0.05 * k * math.cos(a * 0.6) + 0.01), 0.026 - 0.003 * k, "fur" if k < 4 else "fur2", tail, seg=12)

    def pose(f):
        asleep = f == "sleep"
        root.location = (0, 0, 0)
        body.location = (0, 0, 0)
        body.rotation_euler = (0, 0, 0)
        head.rotation_euler = (0, 0, 0)
        head.location = (0.21, 0, 0.32)
        tail.rotation_euler = (0, 0, 0)
        for hip, sx in legs:
            hip.rotation_euler = (0, 0, 0)
            hip.scale = (1, 1, 1)
            hip.location.z = 0.17
        if asleep:
            body.location = (0, 0, -0.11)
            head.location = (0.24, 0.03, 0.2)
            head.rotation_euler = (0.3, 0.5, 0.3)
            tail.rotation_euler = (0, 0.9, 0.8)
            for hip, sx in legs:
                hip.scale = (1, 1, 0.3)
                hip.rotation_euler = (0, -sx * 1.2, 0)
                hip.location.z = 0.06
        elif isinstance(f, int) and f >= 1:
            p = 2 * math.pi * (f - 1) / 6
            for hip, sx in legs:
                hip.rotation_euler = (0, (0.9 if sx > 0 else -0.9) * math.sin(p) + (0.25 if sx > 0 else -0.25), 0)
            body.location = (0, 0, 0.03 * math.sin(p + 0.6))
            body.rotation_euler = (0, 0.12 * math.cos(p), 0)
            head.rotation_euler = (0, -0.15 * math.cos(p), 0)
            tail.rotation_euler = (0, 0.3 * math.sin(p), 0)

    return root, pose, 7, (-48, -62, 48, 16)


def run(name):
    reset()
    t0 = time.time()
    if name.startswith("kid"):
        root, pose, cols, rect = build_kid(int(name[3:]))
        extra = {}
    elif name == "dadu":
        root, pose, cols, rect = build_dadu()
        extra = {"sleep": (-110, -110, 110, 60, 0.0), "bed": (-110, -110, 110, 60, 0.0)}
    else:
        root, pose, cols, rect = build_dog()
        extra = {"sleep": (-48, -62, 48, 16, math.pi / 4)}
    out = os.path.join(TMP, name)
    if LOOK:
        frame_rect(*rect, 4)
        for d, f in ((2, 0), (1, 3), (3, 12), (0, 18), (2, 20), (2, 21), (5, 5)):
            if f >= cols:
                f = f % cols
            pose(f)
            root.rotation_euler = (0, 0, -d * math.pi / 4)
            render_to(os.path.join(out, f"look_{d}_{f}.png"))
        for key, (x0, y0, x1, y1, rot) in extra.items():
            frame_rect(x0, y0, x1, y1, 4)
            pose(key)
            root.rotation_euler = (0, 0, -rot)
            render_to(os.path.join(out, f"look_{key}.png"))
        return
    frame_rect(*rect)
    for d in range(DIRS):
        root.rotation_euler = (0, 0, -d * math.pi / 4)
        for f in range(cols):
            if name.startswith("kid") and f >= 20 and d != 2:
                continue
            pose(f)
            render_to(os.path.join(out, f"{d}_{f}.png"))
        print(f"{name} dir {d} done {time.time() - t0:.0f}s", flush=True)
    meta = {"rect": rect, "cols": cols, "dirs": DIRS, "scale": SCALE, "extra": {}}
    for key, (x0, y0, x1, y1, rot) in extra.items():
        frame_rect(x0, y0, x1, y1)
        pose(key)
        root.rotation_euler = (0, 0, -rot)
        render_to(os.path.join(out, f"{key}.png"))
        meta["extra"][key] = [x0, y0, x1, y1]
    json.dump(meta, open(os.path.join(out, "meta.json"), "w"))


for a in ARGS:
    if a != "look":
        run(a)
print("CHARS DONE")
