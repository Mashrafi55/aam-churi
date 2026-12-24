#!/usr/bin/env python3
"""The map of the para, written once here and used by both the game (TypeScript) and the art scripts.

    python3 art/make_layout.py     -> packages/game/src/layout.json

Units are game px: x to the right, y down (south). 100 px = 1 metre.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 2000, 1400
SEG = 80  # one bamboo fence piece

# the orchard is a fenced rectangle with a few gaps to sneak through
OX0, OY0, OX1, OY1 = 560, 300, 1440, 1020
gaps_h = {OY0: [(1200, 1280)], OY1: [(960, 1040)]}  # gaps in the top / bottom fence (x ranges)
gaps_v = {OX0: [(620, 700)], OX1: [(460, 540)]}  # gaps in the left / right fence (y ranges)

fences = []  # {x, y, dir: "h" | "v"}  (x, y = start of the piece)
for y in (OY0, OY1):
    for x in range(OX0, OX1, SEG):
        if not any(a <= x and x + SEG <= b for a, b in gaps_h[y]):
            fences.append({"x": x, "y": y, "dir": "h"})
for x in (OX0, OX1):
    for y in range(OY0, OY1, SEG):
        if not any(a <= y and y + SEG <= b for a, b in gaps_v[x]):
            fences.append({"x": x, "y": y, "dir": "v"})

# mango types, cheapest first (index = id used everywhere)
MANGOES = [
    {"id": "guti", "bn": "গুটি", "en": "Guti", "value": 1},
    {"id": "langra", "bn": "ল্যাংড়া", "en": "Langra", "value": 2},
    {"id": "fazli", "bn": "ফজলি", "en": "Fazli", "value": 3},
    {"id": "himsagar", "bn": "হিমসাগর", "en": "Himsagar", "value": 4},
    {"id": "amrapali", "bn": "আম্রপালি", "en": "Amrapali", "value": 5},
    {"id": "haribhanga", "bn": "হাড়িভাঙ্গা", "en": "Haribhanga", "value": 8},
    {"id": "sonar", "bn": "সোনার আম", "en": "Golden", "value": 25},
]

# trees: the rare ones stand closest to where dadu sleeps
trees = [
    {"x": 300, "y": 700, "type": 0, "look": 0},  # two free trees outside the fence
    {"x": 1700, "y": 620, "type": 0, "look": 1},
    {"x": 670, "y": 430, "type": 0, "look": 1},
    {"x": 700, "y": 760, "type": 1, "look": 0},
    {"x": 860, "y": 900, "type": 2, "look": 1},
    {"x": 1060, "y": 880, "type": 1, "look": 0},
    {"x": 1260, "y": 900, "type": 3, "look": 1},
    {"x": 1340, "y": 660, "type": 4, "look": 0},
    {"x": 1330, "y": 400, "type": 2, "look": 1},
    {"x": 1180, "y": 680, "type": 5, "look": 0},
    {"x": 800, "y": 620, "type": 3, "look": 1},
]

layout = {
    "w": W,
    "h": H,
    "seg": SEG,
    "orchard": {"x": OX0, "y": OY0, "w": OX1 - OX0, "h": OY1 - OY0},
    "mangoes": MANGOES,
    "fences": fences,
    "trees": trees,
    "house": {"x": 880, "y": 340, "w": 300, "h": 150},
    "chouki": {"x": 990, "y": 620},  # dadu's wooden bed in the yard
    "dog": {"x": 1130, "y": 545},
    "well": {"x": 850, "y": 540},
    "pond": {"x": 1650, "y": 1140, "rx": 230, "ry": 120},
    "haystacks": [{"x": 430, "y": 930}, {"x": 1560, "y": 250}],
    "bananas": [{"x": 1440, "y": 1085}, {"x": 1850, "y": 1010}, {"x": 1500, "y": 1240}, {"x": 110, "y": 560}, {"x": 150, "y": 640},
                {"x": 1900, "y": 420}, {"x": 520, "y": 150}, {"x": 1000, "y": 140}, {"x": 1090, "y": 110}],
    "bushes": [
        {"x": 630, "y": 580, "look": 0}, {"x": 790, "y": 965, "look": 1}, {"x": 1090, "y": 760, "look": 0}, {"x": 1385, "y": 950, "look": 0},
        {"x": 1250, "y": 345, "look": 1}, {"x": 800, "y": 345, "look": 0}, {"x": 470, "y": 1120, "look": 1}, {"x": 1560, "y": 880, "look": 0},
        {"x": 400, "y": 420, "look": 0}, {"x": 1000, "y": 1150, "look": 1}, {"x": 1620, "y": 420, "look": 1}, {"x": 250, "y": 930, "look": 0},
    ],
    # hideouts: index 0 = the player, 1..3 = rival kids
    "hideouts": [{"x": 240, "y": 1190}, {"x": 230, "y": 230}, {"x": 1770, "y": 250}, {"x": 1250, "y": 1250}],
    # dirt footpaths (only for the ground picture)
    "paths": [
        [[240, 1190], [520, 1130], [800, 1080], [1000, 1040], [1000, 900], [990, 700]],
        [[230, 230], [400, 330], [500, 560], [590, 660], [760, 660], [900, 640]],
        [[1770, 250], [1620, 330], [1500, 480], [1400, 500], [1250, 560], [1100, 620]],
        [[1250, 1250], [1120, 1140], [1010, 1050]],
        [[1240, 290], [1300, 200], [1500, 180], [1770, 250]],
        [[300, 700], [520, 650]],
        [[1700, 620], [1500, 500]],
    ],
    "yard": {"x": 800, "y": 480, "w": 460, "h": 230},
}

# ---- the map is taller than the orchard needs, so tall phone screens never see past its edge:
# push everything 300 px south, then spread the hideouts into the new space
DY = 300


def shift(v):
    if isinstance(v, dict):
        return {k: (x + DY if k == "y" and isinstance(x, (int, float)) else shift(x)) for k, x in v.items()}
    if isinstance(v, list):
        if len(v) == 2 and all(isinstance(x, (int, float)) for x in v):
            return [v[0], v[1] + DY]
        return [shift(x) for x in v]
    return v


layout = shift(layout)
layout["h"] = H + 2 * DY
layout["hideouts"] = [{"x": 250, "y": 1650}, {"x": 240, "y": 330}, {"x": 1760, "y": 350}, {"x": 1270, "y": 1770}]
hs = [[h["x"], h["y"]] for h in layout["hideouts"]]
P = layout["paths"]
P[0] = [hs[0], [430, 1540], [640, 1440]] + P[0][2:]
P[1] = [hs[1], [330, 480]] + P[1][1:]
P[2] = [hs[2], [1680, 500]] + P[2][1:]
P[3] = [hs[3], [1180, 1580], [1060, 1420], [1010, 1350]]
P[4] = P[4][:-1] + [[1640, 420], hs[2]]
P.append([hs[0], [600, 1760], [980, 1800], hs[3]])
P.append([hs[1], [700, 260], [1200, 240], hs[2]])
layout["trees"] += [{"x": 700, "y": 1840, "type": 0, "look": 1}, {"x": 1000, "y": 340, "type": 0, "look": 0}]
layout["bananas"] += [{"x": 480, "y": 1880}, {"x": 560, "y": 1920}, {"x": 1560, "y": 1860}, {"x": 1900, "y": 1700}, {"x": 90, "y": 1300},
                      {"x": 1500, "y": 130}, {"x": 620, "y": 110}, {"x": 80, "y": 130}, {"x": 1930, "y": 150}, {"x": 1880, "y": 1900}, {"x": 90, "y": 1900}]
layout["bushes"] += [{"x": 880, "y": 1660, "look": 0}, {"x": 1500, "y": 1680, "look": 1}, {"x": 480, "y": 520, "look": 1}, {"x": 1400, "y": 330, "look": 0},
                     {"x": 300, "y": 1880, "look": 0}, {"x": 1800, "y": 1560, "look": 0}]
layout["haystacks"] += [{"x": 1640, "y": 1820}]

out = os.path.join(ROOT, "packages", "game", "src", "layout.json")
json.dump(layout, open(out, "w"), indent=1, ensure_ascii=False)
print("wrote", out, len(fences), "fence pieces")
