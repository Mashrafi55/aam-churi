"""Cartoon plants made from simple shapes, to match the cartoon characters.

  toon_mat(name, color)        cel-shaded material: hard light/shadow edge (Toon BSDF) + a little glow so shadows aren't black
  bush(root, seed, size_px)    a round, lumpy cartoon bush (overlapping blobs), optional flowers/berries
  tuft(root, seed, size_px)    a clump of chunky grass blades
  flowers(root, seed, size_px) a tuft with a few round flowers on top

All sizes are in game px (100 px = 1 Blender unit). Everything is parented to `root`, standing on z = 0.
"""
import math
import random

import bpy

PX = 0.01
GREENS = [(0.11, 0.42, 0.04), (0.16, 0.48, 0.05), (0.08, 0.36, 0.06)]  # linear RGB (bright cartoon greens)
_mats = {}


def toon_mat(name, color, glow=0.32):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    toon = nt.nodes.new("ShaderNodeBsdfToon")
    toon.component = "DIFFUSE"
    toon.inputs["Color"].default_value = (*color, 1)
    toon.inputs["Size"].default_value = 0.62
    toon.inputs["Smooth"].default_value = 0.06
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1)
    em.inputs["Strength"].default_value = glow
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(toon.outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Surface"])
    _mats[name] = m
    return m


def _blob(root, loc, r, mat, squash=0.8, lump=0.1, seed=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=loc)
    o = bpy.context.active_object
    o.scale = (1, 1, squash)
    tex = bpy.data.textures.new(f"lump{seed}", "CLOUDS")
    tex.noise_scale = r * 0.38
    tex.noise_depth = 1
    d = o.modifiers.new("lump", "DISPLACE")
    d.texture = tex
    d.strength = r * lump
    d.mid_level = 0.5
    d.texture_coords = "OBJECT"
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    o.parent = root
    return o


def _flower(root, loc, r, petal_mat, mid_mat):
    for i in range(5):
        a = i * math.tau / 5
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=r * 0.55,
                                             location=(loc[0] + math.cos(a) * r * 0.6, loc[1] + math.sin(a) * r * 0.6, loc[2]))
        o = bpy.context.active_object
        o.scale = (1, 1, 0.45)
        o.data.materials.append(petal_mat)
        o.parent = root
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=r * 0.42, location=(loc[0], loc[1], loc[2] + r * 0.12))
    o = bpy.context.active_object
    o.data.materials.append(mid_mat)
    o.parent = root


def _dome(R, d):
    """Rough height of the bush's outer surface at distance d from its middle."""
    return R * 1.12 * math.sqrt(max(0.0, 1 - (d / (R * 1.05)) ** 2)) + R * 0.1


def bush(root, seed, size_px, extra=None):
    """Round cartoon bush about size_px across. extra = None | "flowers" | "berries"."""
    rnd = random.Random(seed)
    R = size_px * PX / 2
    g = GREENS[seed % 3]
    dark = toon_mat(f"bushD{seed % 3}", tuple(c * 0.7 for c in g))
    green = toon_mat(f"bush{seed % 3}", g)
    light = toon_mat(f"bushL{seed % 3}", tuple(min(1, c * 1.6) for c in g))
    n = rnd.randint(7, 9)
    for i in range(n):  # ring of low blobs (in shade)
        a = i * math.tau / n + rnd.uniform(-0.25, 0.25)
        d = R * rnd.uniform(0.6, 0.72)
        r = R * rnd.uniform(0.3, 0.38)
        _blob(root, (math.cos(a) * d, math.sin(a) * d, r * 0.7), r, dark, 0.85, 0.35, seed * 20 + i)
    m = rnd.randint(5, 6)
    for i in range(m):  # middle ring
        a = i * math.tau / m + rnd.uniform(-0.3, 0.3)
        d = R * rnd.uniform(0.32, 0.42)
        r = R * rnd.uniform(0.33, 0.4)
        _blob(root, (math.cos(a) * d, math.sin(a) * d, R * 0.5 + r * 0.3), r, green, 0.85, 0.35, seed * 20 + 10 + i)
    for i in range(rnd.randint(2, 3)):  # crown, lighter = lit by the sun
        a = rnd.uniform(0, math.tau)
        d = R * rnd.uniform(0.0, 0.22)
        r = R * rnd.uniform(0.3, 0.36)
        _blob(root, (math.cos(a) * d, math.sin(a) * d, R * 0.95 + r * 0.2), r, light, 0.8, 0.35, seed * 20 + 17 + i)
    if extra == "flowers":
        petal = toon_mat("petal_w", (0.95, 0.92, 0.9), 0.5)
        pink = toon_mat("petal_p", (0.95, 0.35, 0.55), 0.5)
        mid = toon_mat("flower_mid", (1.0, 0.7, 0.05), 0.5)
        for i in range(5):
            a = rnd.uniform(0, math.tau)
            d = R * rnd.uniform(0.2, 0.75)
            _flower(root, (math.cos(a) * d, math.sin(a) * d, _dome(R, d) + R * 0.06), R * 0.12, petal if i % 2 else pink, mid)
    elif extra == "berries":
        red = toon_mat("berry", (0.85, 0.05, 0.08), 0.45)
        for i in range(9):
            a = rnd.uniform(0, math.tau)
            d = R * rnd.uniform(0.2, 0.8)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=R * 0.075,
                                                 location=(math.cos(a) * d, math.sin(a) * d, _dome(R, d) + R * 0.04))
            o = bpy.context.active_object
            o.data.materials.append(red)
            o.parent = root


def tuft(root, seed, size_px):
    """Clump of chunky cartoon grass blades (bent cones)."""
    rnd = random.Random(seed)
    R = size_px * PX / 2
    green = toon_mat(f"blade{seed % 3}", tuple(min(1, c * 1.3) for c in GREENS[seed % 3]))
    for i in range(rnd.randint(7, 10)):
        a = rnd.uniform(0, math.tau)
        d = R * rnd.uniform(0, 0.5)
        h = R * rnd.uniform(1.1, 1.8)
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=R * 0.16, radius2=0, depth=h,
                                        location=(math.cos(a) * d, math.sin(a) * d, h / 2))
        o = bpy.context.active_object
        o.scale = (1, 0.45, 1)
        lean = rnd.uniform(0.25, 0.6)
        o.rotation_euler = (math.sin(a) * -lean, math.cos(a) * lean, a)
        o.data.materials.append(green)
        o.parent = root


def flowers(root, seed, size_px):
    rnd = random.Random(seed)
    tuft(root, seed, size_px * 0.9)
    R = size_px * PX / 2
    cols = [("petal_w", (0.95, 0.92, 0.9)), ("petal_y", (1.0, 0.8, 0.1)), ("petal_p", (0.95, 0.35, 0.55))]
    mid = toon_mat("flower_mid", (1.0, 0.7, 0.05), 0.5)
    name, col = cols[seed % 3]
    petal = toon_mat(name, col, 0.5)
    for i in range(3):
        a = rnd.uniform(0, math.tau)
        d = R * rnd.uniform(0.1, 0.5)
        _flower(root, (math.cos(a) * d, math.sin(a) * d, R * rnd.uniform(1.2, 1.6)), R * 0.2, petal, mid)


def setup_lines(thickness=1.2, color=(0.03, 0.08, 0.02)):
    """Dark ink outline around shapes (Freestyle), like the characters have."""
    s = bpy.context.scene
    s.render.use_freestyle = True
    s.render.line_thickness_mode = "ABSOLUTE"
    s.render.line_thickness = thickness
    fs = s.view_layers[0].freestyle_settings
    ls = fs.linesets[0] if fs.linesets else fs.linesets.new("lines")
    if ls.linestyle is None:
        ls.linestyle = bpy.data.linestyles.new("ink")
    ls.linestyle.color = color
    ls.select_by_visibility = True
    ls.select_silhouette = True
    ls.select_border = True
    ls.select_crease = False


# ------------------------------------------------------------------ turning a realistic scene into a cartoon one
def _avg_linear(img, tint=(1, 1, 1)):
    """Average colour of an image in linear RGB (what the shader sees), times a tint."""
    import numpy as np
    px = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)[::7, :3]
    if img.colorspace_settings.name == "sRGB":
        px = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
    c = px.mean(0) * np.array(tint[:3])
    return tuple(float(v) for v in c)


def _saturate(c, k=1.3):
    m = sum(c) / 3
    return tuple(max(0.0, m + (v - m) * k) for v in c)


def _source_image(nt, bsdf):
    """Find the colour image (and its tint) feeding Base Color."""
    inp = bsdf.inputs["Base Color"]
    if not inp.links:
        return None, (1, 1, 1)
    n = inp.links[0].from_node
    if n.type == "MIX" and getattr(n, "blend_type", "") == "MULTIPLY" and n.inputs[6].links:
        t = n.inputs[7].default_value
        return n.inputs[6].links[0].from_node if n.inputs[6].links[0].from_node.type == "TEX_IMAGE" else None, (t[0], t[1], t[2])
    if n.type == "TEX_IMAGE":
        return n, (1, 1, 1)
    imgs = [x for x in nt.nodes if x.type == "TEX_IMAGE" and x.image and x.image.colorspace_settings.name == "sRGB"]
    return (imgs[0] if imgs else None), (1, 1, 1)


def _shade(nt, color_socket, glow=0.3):
    """Toon BSDF + a little emission of the same colour; returns the shader output socket."""
    toon = nt.nodes.new("ShaderNodeBsdfToon")
    toon.component = "DIFFUSE"
    toon.inputs["Size"].default_value = 0.62
    toon.inputs["Smooth"].default_value = 0.06
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = glow
    nt.links.new(color_socket, toon.inputs["Color"])
    nt.links.new(color_socket, em.inputs["Color"])
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(toon.outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    return add.outputs[0]


def _rgb(nt, c):
    n = nt.nodes.new("ShaderNodeRGB")
    n.outputs[0].default_value = (*c, 1)
    return n.outputs[0]


def toonify(m):
    """Swap a realistic material for a cartoon one: the texture's pattern is kept but painted in
    4 flat shades of its average colour, normal maps go away, lighting gets a hard edge."""
    if m is None or not m.use_nodes or m.name.startswith(("bush", "blade", "petal", "flower", "berry", "grassground")):
        return
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
    if bsdf is None or out is None:
        return
    img_node, tint = _source_image(nt, bsdf)
    if img_node is not None and img_node.image is not None:
        avg = _saturate(_avg_linear(img_node.image, tint))
        # very dark textures turn to mud in flat shading: lift them to a readable brightness
        lum = 0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2]
        if lum < 0.09:
            avg = tuple(min(1.0, v * 0.09 / max(lum, 1e-3)) for v in avg)
        lum_avg = max(1e-4, 0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2])
        bw = nt.nodes.new("ShaderNodeRGBToBW")
        src = bsdf.inputs["Base Color"].links[0].from_socket
        nt.links.new(src, bw.inputs["Color"])
        # brightness relative to the average, squeezed into 0..1 for the ramp (0.5 = average)
        rel = nt.nodes.new("ShaderNodeMath")
        rel.operation = "MULTIPLY"
        rel.inputs[1].default_value = 0.5 / lum_avg
        nt.links.new(bw.outputs[0], rel.inputs[0])
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.interpolation = "CONSTANT"
        el = ramp.color_ramp.elements
        el[0].position, el[0].color = 0.0, (*(v * 0.62 for v in avg), 1)
        el[1].position, el[1].color = 0.36, (*(v * 0.86 for v in avg), 1)
        e = el.new(0.47)
        e.color = (*avg, 1)
        e = el.new(0.62)
        e.color = (*(min(1, v * 1.16) for v in avg), 1)
        nt.links.new(rel.outputs[0], ramp.inputs["Fac"])
        color = ramp.outputs["Color"]
    elif bsdf.inputs["Base Color"].links:
        color = bsdf.inputs["Base Color"].links[0].from_socket
    else:
        c = bsdf.inputs["Base Color"].default_value
        color = _rgb(nt, _saturate((c[0], c[1], c[2]), 1.15))
    shader = _shade(nt, color)
    es = bsdf.inputs["Emission Strength"].default_value
    if es > 0 and (bsdf.inputs["Emission Color"].links or tuple(bsdf.inputs["Emission Color"].default_value)[:3] != (0, 0, 0)):
        add = nt.nodes.new("ShaderNodeAddShader")
        nt.links.new(shader, add.inputs[0])
        nt.links.new(bsdf.outputs[0], add.inputs[1])  # keep glowing parts (lantern flames)
        shader = add.outputs[0]
    a = bsdf.inputs["Alpha"]
    if a.links or a.default_value < 0.999:
        mix = nt.nodes.new("ShaderNodeMixShader")
        tr = nt.nodes.new("ShaderNodeBsdfTransparent")
        if a.links:
            nt.links.new(a.links[0].from_socket, mix.inputs[0])
        else:
            mix.inputs[0].default_value = a.default_value
        nt.links.new(tr.outputs[0], mix.inputs[1])
        nt.links.new(shader, mix.inputs[2])
        shader = mix.outputs[0]
    nt.links.new(shader, out.inputs["Surface"])
    if out.inputs["Displacement"].links:
        nt.links.remove(out.inputs["Displacement"].links[0])


def cobble_mat(name="cobble", size_px=24, stone=(0.27, 0.23, 0.19), grout=(0.07, 0.055, 0.045)):
    """Cartoon cobblestones: flat stones of slightly different shades with dark gaps between them."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 1 / (size_px * PX)
    vor.inputs["Randomness"].default_value = 0.85
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    cell = nt.nodes.new("ShaderNodeTexVoronoi")  # same cells, F1: a random colour per stone
    cell.inputs["Scale"].default_value = 1 / (size_px * PX)
    cell.inputs["Randomness"].default_value = 0.85
    nt.links.new(tc.outputs["Object"], cell.inputs["Vector"])
    shade = nt.nodes.new("ShaderNodeValToRGB")
    shade.color_ramp.interpolation = "CONSTANT"
    el = shade.color_ramp.elements
    el[0].color = (*(v * 0.85 for v in stone), 1)
    el[1].position = 0.66
    el[1].color = (*(v * 1.12 for v in stone), 1)
    e = el.new(0.33)
    e.color = (*stone, 1)
    bw = nt.nodes.new("ShaderNodeRGBToBW")
    nt.links.new(cell.outputs["Color"], bw.inputs["Color"])
    nt.links.new(bw.outputs[0], shade.inputs["Fac"])
    gap = nt.nodes.new("ShaderNodeMath")
    gap.operation = "LESS_THAN"
    gap.inputs[1].default_value = 0.032
    nt.links.new(vor.outputs["Distance"], gap.inputs[0])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    nt.links.new(gap.outputs[0], mix.inputs["Factor"])
    nt.links.new(shade.outputs["Color"], mix.inputs[6])
    mix.inputs[7].default_value = (*grout, 1)
    nt.links.new(_shade(nt, mix.outputs[2], 0.3), out.inputs["Surface"])
    return m


def water_mat(name="water"):
    """Cartoon water: flat teal, darker in the middle, with light ripple streaks."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.2, 4.0, 1.0)  # streaks run along the river (north-south)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.inputs["Scale"].default_value = 1.6
    wave.inputs["Distortion"].default_value = 6
    wave.inputs["Detail"].default_value = 1
    nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    el = ramp.color_ramp.elements
    el[0].color = (0.02, 0.2, 0.3, 1)
    el[1].position = 0.9
    el[1].color = (0.55, 0.85, 0.9, 1)
    e = el.new(0.5)
    e.color = (0.03, 0.27, 0.38, 1)
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 0.9
    nt.links.new(ramp.outputs["Color"], em.inputs["Color"])
    toon = nt.nodes.new("ShaderNodeBsdfToon")
    toon.component = "GLOSSY"
    toon.inputs["Size"].default_value = 0.15
    toon.inputs["Smooth"].default_value = 0.0
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(em.outputs[0], add.inputs[0])
    nt.links.new(toon.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Surface"])
    return m


def block_mat(name, color, w_px=40, h_px=20, mortar=None, vary=0.12, mortar_px=2.0):
    """Cartoon blocks/planks/tiles: flat coloured bricks with dark lines between them.
    The pattern uses (x, y + z), so it lines up on both the top and the front of a box."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    yz = nt.nodes.new("ShaderNodeMath")
    yz.operation = "ADD"
    nt.links.new(sep.outputs["Y"], yz.inputs[0])
    nt.links.new(sep.outputs["Z"], yz.inputs[1])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(sep.outputs["X"], comb.inputs["X"])
    nt.links.new(yz.outputs[0], comb.inputs["Y"])
    br = nt.nodes.new("ShaderNodeTexBrick")
    br.inputs["Scale"].default_value = 1.0
    br.inputs["Brick Width"].default_value = w_px * PX
    br.inputs["Row Height"].default_value = h_px * PX
    br.inputs["Mortar Size"].default_value = mortar_px * PX
    br.inputs["Mortar Smooth"].default_value = 0.0
    br.offset = 0.5
    br.inputs["Color1"].default_value = (*(v * (1 - vary) for v in color), 1)
    br.inputs["Color2"].default_value = (*(min(1, v * (1 + vary)) for v in color), 1)
    br.inputs["Mortar"].default_value = (*(mortar or tuple(v * 0.35 for v in color)), 1)
    nt.links.new(comb.outputs[0], br.inputs["Vector"])
    nt.links.new(_shade(nt, br.outputs["Color"], 0.3), out.inputs["Surface"])
    return m


def flat_toon(name, color, glow=0.3):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(_shade(nt, _rgb(nt, color), glow), out.inputs["Surface"])
    return m


def barrel(root, size_px, height_px=None, seed=0):
    """Cartoon explosive barrel: red, slightly bulging, dark metal hoops, yellow warning band, lighter lid."""
    r = size_px * PX / 2
    h = (height_px or size_px * 1.15) * PX
    red = toon_mat("barrel_red", (0.62, 0.04, 0.025), 0.35)
    lid = toon_mat("barrel_lid", (0.78, 0.1, 0.05), 0.35)
    metal = toon_mat("barrel_metal", (0.09, 0.09, 0.1), 0.3)
    yellow = toon_mat("barrel_yellow", (1.0, 0.68, 0.02), 0.45)
    # body: rings of vertices, widest in the middle (lathe), closed top and bottom
    N, RINGS = 32, 9
    verts, faces = [], []
    for j in range(RINGS):
        zf = j / (RINGS - 1)
        k = 1 + 0.1 * (1 - (2 * zf - 1) ** 2)
        for i in range(N):
            a = i * math.tau / N
            verts.append((math.cos(a) * r * k, math.sin(a) * r * k, zf * h))
    for j in range(RINGS - 1):
        for i in range(N):
            i2 = (i + 1) % N
            faces.append((j * N + i, j * N + i2, (j + 1) * N + i2, (j + 1) * N + i))
    faces.append(tuple(range(N))[::-1])
    faces.append(tuple((RINGS - 1) * N + i for i in range(N)))
    me = bpy.data.meshes.new("barrel")
    me.from_pydata(verts, [], faces)
    me.update()
    body = bpy.data.objects.new("barrel_body", me)
    bpy.context.scene.collection.objects.link(body)
    bev = body.modifiers.new("b", "BEVEL")
    bev.width = r * 0.08
    bev.segments = 3
    body.data.materials.append(red)
    body.data.materials.append(lid)
    for p in body.data.polygons:
        p.use_smooth = True
        if p.normal.z > 0.9:
            p.material_index = 1
    body.parent = root
    for zf, mat, thick in ((0.12, metal, 0.05), (0.88, metal, 0.05), (0.5, yellow, 0.11)):
        bulge = 1 + 0.1 * (1 - (2 * zf - 1) ** 2)
        bpy.ops.mesh.primitive_torus_add(major_radius=r * bulge, minor_radius=h * thick / 2, major_segments=40,
                                         minor_segments=8, location=(0, 0, h * zf))
        t = bpy.context.active_object
        t.scale = (1, 1, 0.6)
        t.data.materials.append(mat)
        for p in t.data.polygons:
            p.use_smooth = True
        t.parent = root
    # bung cap on the lid
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=r * 0.18, depth=h * 0.05, location=(r * 0.4, r * 0.25, h + h * 0.02))
    c = bpy.context.active_object
    c.data.materials.append(metal)
    c.parent = root
