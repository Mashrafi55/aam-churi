"""Shared Blender helpers for the Aam Churi art.

Coordinate rules (keep in sync with packages/client/src/view.ts):
  game px (x right, y down, z up)  ->  Blender metres: X = x/100, Y = -y/100, Z = z/100
  The camera is orthographic, tilted TILT degrees from straight down, looking north.
  A game point lands on screen at:  sx = x,  sy = y*K - z*H   (K = cos TILT, H = sin TILT)
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from toon import toon_mat  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = os.path.join(ROOT, "art", "out")
LAYOUT = json.load(open(os.path.join(ROOT, "packages", "game", "src", "layout.json")))
PX = 0.01
TILT = math.radians(52)
K = math.cos(TILT)
H = math.sin(TILT)
SCALE = 2.0  # sprite pixels per game px


def reset(samples=32, line=1.3, line_color=(0.07, 0.04, 0.03)):
    """Empty scene with the cartoon setup: flat colours, ink outline, see-through background."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import toon
    toon._mats.clear()  # materials from the previous scene are gone
    MATS.clear()
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 2
    s.render.film_transparent = True
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("world")
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (1.0, 0.97, 0.9, 1)
    bg.inputs["Strength"].default_value = 0.35
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 3.0
    sun_data.angle = math.radians(4)
    sun = bpy.data.objects.new("sun", sun_data)
    s.collection.objects.link(sun)
    # afternoon sun from the north-west, a bit towards the camera so fronts are lit
    sun.rotation_euler = Vector((0.55, 0.35, -1.0)).normalized().to_track_quat("-Z", "Y").to_euler()
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.type = "ORTHO"
    cam.data.clip_end = 200
    cam.rotation_euler = (TILT, 0, 0)
    s.render.use_freestyle = True
    s.render.line_thickness_mode = "ABSOLUTE"
    s.render.line_thickness = line
    fs = s.view_layers[0].freestyle_settings
    ls = fs.linesets[0] if fs.linesets else fs.linesets.new("lines")
    if ls.linestyle is None:
        ls.linestyle = bpy.data.linestyles.new("ink")
    ls.linestyle.color = line_color
    ls.select_by_visibility = True
    ls.select_silhouette = True
    ls.select_border = True
    ls.select_crease = False
    return s


def frame_rect(x0, y0, x1, y1, scale=SCALE):
    """Point the camera so the picture covers the screen rectangle (x0,y0)-(x1,y1), in game px around the origin."""
    s = bpy.context.scene
    cam = s.camera
    w, h = x1 - x0, y1 - y0
    if w >= h:
        cam.data.sensor_fit = "HORIZONTAL"
        cam.data.ortho_scale = w * PX
    else:
        cam.data.sensor_fit = "VERTICAL"
        cam.data.ortho_scale = h * PX
    s.render.resolution_x = round(w * scale)
    s.render.resolution_y = round(h * scale)
    s.render.resolution_percentage = 100
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    view = Vector((0, math.sin(TILT), -math.cos(TILT)))
    ground = Vector((cx * PX, (-cy * PX) / math.cos(TILT), 0))
    cam.location = ground - view * 60


def render_to(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    e.parent = parent
    return e


def _done(o, mat, parent):
    o.data.materials.append(mat if not isinstance(mat, str) else MATS[mat])
    o.parent = parent
    return o


MATS = {}


def mat(name, color, glow=0.3):
    MATS[name] = toon_mat(name, color, glow)
    return MATS[name]


def sphere(loc, scale, m, parent, seg=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(8, seg // 2), radius=1)
    o = bpy.context.active_object
    o.scale, o.location, o.rotation_euler = scale if isinstance(scale, tuple) else (scale,) * 3, loc, rot
    bpy.ops.object.shade_smooth()
    return _done(o, m, parent)


def cyl(loc, r, depth, m, parent, rot=(0, 0, 0), verts=20, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=depth)
    o = bpy.context.active_object
    o.location, o.rotation_euler = loc, rot
    bpy.ops.object.shade_smooth()
    return _done(o, m, parent)


def cube(loc, size, m, parent, rot=(0, 0, 0), bevel=0.01):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.scale, o.location, o.rotation_euler = size, loc, rot
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return _done(o, m, parent)


def cut_sphere(o, keep, thick=0.0):
    """Delete the vertices of a unit-sphere mesh where keep(co) is False (co is in the unit sphere's own space)."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(v.co)], context="VERTS")
    bm.to_mesh(o.data)
    bm.free()
    if thick:
        o.modifiers.new("solid", "SOLIDIFY").thickness = thick
    return o


def stick(a, b, r, m, parent, verts=10, r2=None):
    """A cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cyl((a + b) / 2, r, d.length, m, parent, verts=verts, r2=r2)
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return o
