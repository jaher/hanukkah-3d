"""
Headless Blender script: Museum-grade 3D model of Frank Meisler's
THATCHER JERUSALEM SPHERE (Catalog # K150, H 26 x W 15 x L 14 cm).

Modeled directly from official Frank Meisler studio & macro product photographs:
- 3-tier stepped jet-black polished granite/marble hexagonal pedestal (vertex-forward)
  with embossed 24K gold cursive "Frank Meisler" signature on the front-left facet
- Mirror-polished 24K gold revolving swivel collar
- Hand-sculpted organic silver rocky/wave underside bowl cradle with gold keystones
- 12-bay flaring fortified Old City rampart belt (alternating sand-cast silver & 24K gold)
  featuring projecting watchtowers, arched city gates with deep dark shadow openings,
  raised 24K gold Lion of Judah rampant, circular Star of David medallions, projecting
  3-slit golden machicolation bay window, crenellated & sawtooth battlements, and pearl studs
- 4 concentric terraced rings of miniature Jerusalem architecture (arches, vaulted golden
  & silver domes, 7-branched Temple Menorah facade, gabled Star of David synagogue,
  classical pedimented gold portico, and 5 slender ringed minarets/spires)
- Crowned at Z = 0.260 m by the octagonal silver drum & gleaming 24K golden Dome of the Rock

Exports:
  /workspace/assets/models/jerusalem_sphere.glb
  (with two clean named hierarchies: Sphere_Pedestal & Sphere_City_Revolving)
And renders 4 Cycles studio verification previews to /workspace/tmp/meisler_previews/.
"""

import math
import os
import random

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WORKSPACE = "/workspace"
MODELS_DIR = os.path.join(WORKSPACE, "assets", "models")
TEXTURES_DIR = os.path.join(WORKSPACE, "assets", "textures")
PREVIEW_DIR = os.path.join(WORKSPACE, "tmp", "meisler_previews")
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(TEXTURES_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# 1. Procedural Cast-Metal Micro-Texture & Embossed Signature Texture
# ---------------------------------------------------------------------------
def generate_meisler_textures():
    """Generate authentic sand-cast pebbled metal normal/roughness maps + gold Frank Meisler signature."""
    rng = np.random.default_rng(1986)

    # A. Seamless sand-cast pebbled metal height field (512x512)
    sz = 512
    # Multi-octave periodic value noise via FFT for 100% seamless tiling
    freq = np.fft.fftfreq(sz)
    fx, fy = np.meshgrid(freq, freq)
    rad = np.sqrt(fx * fx + fy * fy)
    # Band-pass emphasizing crisp fine sand-cast metallic grain (like lost-wax pewter casting)
    spectrum = np.exp(-((rad - 0.14) ** 2) / (2 * 0.085 ** 2)) + 0.45 * np.exp(-((rad - 0.28) ** 2) / (2 * 0.10 ** 2))
    spectrum[0, 0] = 0.0
    phase = rng.uniform(0, 2 * math.pi, (sz, sz))
    h = np.fft.ifft2(spectrum * np.exp(1j * phase)).real
    h = (h - h.min()) / max(1e-8, h.max() - h.min())

    # Subtle micro-pits (authentic casting pores)
    pits = rng.random((sz, sz))
    h = np.clip(h - 0.28 * (pits > 0.996).astype(np.float32), 0.0, 1.0)

    # Convert height to tangent-space normal map
    gx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 2.8
    gy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 2.8
    gz = np.ones_like(h)
    norm = np.sqrt(gx * gx + gy * gy + gz * gz)
    nx = (-gx / norm) * 0.5 + 0.5
    ny = (-gy / norm) * 0.5 + 0.5
    nz = (gz / norm) * 0.5 + 0.5
    normal_rgb = np.stack([nx, ny, nz], axis=-1)
    normal_path = os.path.join(TEXTURES_DIR, "meisler_cast_normal.png")
    Image.fromarray((np.clip(normal_rgb, 0, 1) * 255).astype(np.uint8), mode="RGB").save(normal_path)

    # Roughness map (polished high points, slightly matte cast valleys)
    rough = np.clip(0.32 - 0.14 * h, 0.14, 0.38)
    rough_path = os.path.join(TEXTURES_DIR, "meisler_cast_rough.jpg")
    Image.fromarray((rough * 255).astype(np.uint8), mode="L").save(rough_path, quality=90)

    # B. Crisp raised 24K gold "Frank Meisler" cursive signature plaque (alpha RGBA)
    w, hh = 512, 160
    sig_img = Image.new("RGBA", (w, hh), (0, 0, 0, 0))
    draw = ImageDraw.Draw(sig_img)

    # Pick the best italic/serif font installed on Linux, fallback cleanly to stylized calligraphic strokes
    font = None
    for fpath in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-BoldItalic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSerifBoldItalic.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf",
    ):
        if os.path.exists(fpath):
            font = ImageFont.truetype(fpath, 62)
            break
    if font is None:
        font = ImageFont.load_default()

    # Draw shadow outline + bright gleaming 24K gold script with calligraphic underline flourish
    text = "Frank Meisler"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (w - tw) // 2 - bbox[0]
    ty = (hh - th) // 2 - bbox[1] - 8

    # Subtle dark outline for high-contrast engraving pop against jet-black marble
    for dx, dy in ((-2, 2), (2, 2), (0, 3)):
        draw.text((tx + dx, ty + dy), text, font=font, fill=(70, 48, 12, 220))
    draw.text((tx, ty), text, font=font, fill=(246, 206, 92, 255))
    # Subtle signature flourish underline
    draw.arc([tx + 18, ty + th - 6, tx + tw - 22, ty + th + 24], start=192, end=348, fill=(242, 198, 84, 240), width=4)

    sig_path = os.path.join(TEXTURES_DIR, "meisler_signature.png")
    sig_img.save(sig_path)

    return normal_path, rough_path, sig_path


# ---------------------------------------------------------------------------
# 2. Scene & Material Helpers
# ---------------------------------------------------------------------------
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj, angle_deg=38.0):
    mesh = obj.data
    if not mesh or not hasattr(mesh, "polygons"):
        return
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def add_box_uvs(obj, scale=18.0):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(obj.data)
    bm.free()


def make_material(
    name,
    base_color=(0.8, 0.8, 0.8, 1.0),
    metallic=0.0,
    roughness=0.3,
    coat=0.0,
    coat_roughness=0.1,
    normal_path=None,
    normal_strength=0.35,
    rough_path=None,
    color_path=None,
    alpha_blend=False,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness

    if color_path and os.path.exists(color_path):
        tex = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(color_path, check_existing=True)
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_blend:
            nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            mat.blend_method = "BLEND"

    if rough_path and os.path.exists(rough_path):
        tex = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(rough_path, check_existing=True)
        img.colorspace_settings.name = "Non-Color"
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_path and os.path.exists(normal_path):
        tex = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(normal_path, check_existing=True)
        img.colorspace_settings.name = "Non-Color"
        tex.image = img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def link_mesh_obj(name, bm, mat, smooth_deg=35.0, uv_scale=18.0):
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    add_box_uvs(obj, scale=uv_scale)
    set_smooth(obj, smooth_deg)
    return obj


def join_objects(objs, name, parent=None):
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    res = bpy.context.active_object
    res.name = name
    if parent is not None:
        res.parent = parent
    return res


# ---------------------------------------------------------------------------
# 3. Geometry Primitives (Radial / Spherical Architectural Builders)
# ---------------------------------------------------------------------------
def radial_frame(theta_rad):
    """Right-handed orthonormal frame at azimuth theta_rad around +Z:
    theta=0 -> front (-Y), theta=pi/2 -> right (+X), theta=pi -> back (+Y).
    Returns (radial_out, tangent_right, up_z).
    """
    r_out = Vector((math.sin(theta_rad), -math.cos(theta_rad), 0.0))
    t_right = Vector((math.cos(theta_rad), math.sin(theta_rad), 0.0))
    up = Vector((0.0, 0.0, 1.0))
    return r_out, t_right, up


def add_oriented_box(bm, center, r_out, t_right, up, width, depth, height, bevel_amt=0.0):
    """Add an oriented box centered at `center` along (t_right=width, r_out=depth, up=height)."""
    rot = Matrix((
        (t_right.x, r_out.x, up.x, center.x),
        (t_right.y, r_out.y, up.y, center.y),
        (t_right.z, r_out.z, up.z, center.z),
        (0.0, 0.0, 0.0, 1.0),
    ))
    scale_m = Matrix.Diagonal((width, depth, height, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=rot @ scale_m)
    if bevel_amt > 0.0:
        verts = ret["verts"]
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel_amt, segments=1, affect="EDGES", clamp_overlap=True)
    return ret["verts"]


def add_curved_wall_segment(bm, theta0, theta1, z0, z1, r_bot_in, r_bot_out, r_top_in, r_top_out, segs=6, z_segs=4, bulge=0.0038):
    """Add a spherically-curved rampart wall segment spanning [theta0, theta1] and [z0, z1]."""
    grid_in = []
    grid_out = []

    for j in range(z_segs + 1):
        v = j / float(z_segs)
        z = z0 + (z1 - z0) * v
        # Spherical outward belly bulge matching the curved lower hemisphere of ref_04.jpg!
        b = bulge * math.sin(v * math.pi)
        r_in = r_bot_in + (r_top_in - r_bot_in) * v + b * 0.5
        r_out = r_bot_out + (r_top_out - r_bot_out) * v + b
        row_in = []
        row_out = []
        for i in range(segs + 1):
            u = i / float(segs)
            th = theta0 + (theta1 - theta0) * u
            sx, cy = math.sin(th), -math.cos(th)
            row_in.append(bm.verts.new((sx * r_in, cy * r_in, z)))
            row_out.append(bm.verts.new((sx * r_out, cy * r_out, z)))
        grid_in.append(row_in)
        grid_out.append(row_out)

    for j in range(z_segs):
        for i in range(segs):
            # Outer curved face
            bm.faces.new((grid_out[j][i], grid_out[j][i + 1], grid_out[j + 1][i + 1], grid_out[j + 1][i]))
            # Inner curved face
            bm.faces.new((grid_in[j][i + 1], grid_in[j][i], grid_in[j + 1][i], grid_in[j + 1][i + 1]))
        # Left & right vertical side caps
        bm.faces.new((grid_in[j][0], grid_out[j][0], grid_out[j + 1][0], grid_in[j + 1][0]))
        bm.faces.new((grid_out[j][-1], grid_in[j][-1], grid_in[j + 1][-1], grid_out[j + 1][-1]))

    for i in range(segs):
        # Top cap
        bm.faces.new((grid_out[-1][i], grid_out[-1][i + 1], grid_in[-1][i + 1], grid_in[-1][i]))
        # Bottom cap
        bm.faces.new((grid_in[0][i], grid_in[0][i + 1], grid_out[0][i + 1], grid_out[0][i]))


def add_lathe_to_bm(bm, profile_rz, center_xyz=(0, 0, 0), segs=32, cap_bottom=True, cap_top=True):
    """Add a smooth surface of revolution around +Z directly into an existing bmesh."""
    cx, cy, cz = center_xyz
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ring.append(bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), cz + z)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))

    if cap_bottom and profile_rz[0][0] > 1e-6:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top and profile_rz[-1][0] > 1e-6:
        bm.faces.new(rings[-1])


def add_dome(bm, center, radius, height, segs=20, rings=8):
    """Add a smooth rounded Jerusalem dome seated at `center` (base z = center.z)."""
    prof = []
    for k in range(rings + 1):
        u = k / float(rings)
        ang = u * math.pi * 0.5
        r = max(0.00025, radius * math.cos(ang))
        z = height * math.sin(ang)
        prof.append((r, z))
    add_lathe_to_bm(bm, prof, (center.x, center.y, center.z), segs=segs, cap_bottom=True, cap_top=True)


def add_arched_opening(bm_recess, bm_frame, theta, r_face, z_base, width, height, tilt_rad=0.0, frame_thick=0.0022):
    """Add a deep dark arched doorway/window opening with a thick raised rounded archivolt frame."""
    r_out, t_right, up = radial_frame(theta)
    # Tilt upward/inward slightly to follow flaring rampart or sloping dome face
    up_t = (up * math.cos(tilt_rad) + r_out * math.sin(tilt_rad)).normalized()
    r_t = t_right.cross(up_t).normalized()

    arch_r = width * 0.5
    rect_h = max(0.001, height - arch_r)
    base_pt = Vector((r_out.x * r_face, r_out.y * r_face, z_base))

    # 1. Dark recessed interior backing (rectangular lower + arched semicircular upper)
    add_oriented_box(
        bm_recess,
        base_pt + up_t * (rect_h * 0.5) + r_t * 0.0006,
        r_t, t_right, up_t,
        width * 0.96, 0.0045, rect_h * 1.02,
    )
    arch_center = base_pt + up_t * rect_h + r_t * 0.0006
    segs = 10
    for i in range(segs):
        a0 = math.pi * i / segs
        a1 = math.pi * (i + 1) / segs
        am = 0.5 * (a0 + a1)
        seg_len = arch_r * (a1 - a0) * 1.08
        # Radial wedge fill for dark semicircular arch
        c = arch_center + t_right * (math.cos(am) * arch_r * 0.5) + up_t * (math.sin(am) * arch_r * 0.5)
        add_oriented_box(bm_recess, c, r_t, t_right, up_t, arch_r * 0.85, 0.0044, arch_r * 0.65)

    # 2. Raised curved archivolt rim & flanking jamb piers in `bm_frame`
    if bm_frame is not None:
        # Left & right vertical jambs
        for s in (-1.0, 1.0):
            jamb_c = base_pt + t_right * (s * (arch_r + frame_thick * 0.45)) + up_t * (rect_h * 0.5) + r_t * 0.0022
            add_oriented_box(bm_frame, jamb_c, r_t, t_right, up_t, frame_thick, 0.0036, rect_h, bevel_amt=0.0004)
        # Semicircular raised arch ring (8 crisp segments)
        r_mid = arch_r + frame_thick * 0.55
        for i in range(8):
            a0 = math.pi * i / 8
            a1 = math.pi * (i + 1) / 8
            am = 0.5 * (a0 + a1)
            seg_c = base_pt + up_t * rect_h + t_right * (math.cos(am) * r_mid) + up_t * (math.sin(am) * r_mid) + r_t * 0.0024
            tang = (-t_right * math.sin(am) + up_t * math.cos(am)).normalized()
            rad_a = (t_right * math.cos(am) + up_t * math.sin(am)).normalized()
            seg_len = r_mid * (a1 - a0) * 1.25
            add_oriented_box(bm_frame, seg_c, r_t, tang, rad_a, seg_len, 0.0038, frame_thick * 1.08)


def add_star_of_david_medallion(bm, center, r_out, t_right, up, radius=0.0062, thick=0.0024):
    """Add a crisp raised circular Star of David relief medallion (outer ring + two triangles)."""
    # Outer ring (18 segments)
    ring_segs = 18
    ring_w = radius * 0.22
    for i in range(ring_segs):
        a0 = 2.0 * math.pi * i / ring_segs
        a1 = 2.0 * math.pi * (i + 1) / ring_segs
        am = 0.5 * (a0 + a1)
        c = center + t_right * (math.cos(am) * radius) + up * (math.sin(am) * radius)
        tang = (-t_right * math.sin(am) + up * math.cos(am)).normalized()
        rad_v = (t_right * math.cos(am) + up * math.sin(am)).normalized()
        seg_l = radius * (a1 - a0) * 1.18
        add_oriented_box(bm, c, r_out, tang, rad_v, seg_l, thick, ring_w, bevel_amt=0.00025)

    # Two interlocking equilateral triangles
    bar_w = radius * 0.16
    tr = radius * 0.88
    for rot_off in (math.pi * 0.5, -math.pi * 0.5):
        pts = [
            center + t_right * (math.cos(rot_off + k * 2.0 * math.pi / 3.0) * tr)
            + up * (math.sin(rot_off + k * 2.0 * math.pi / 3.0) * tr)
            for k in range(3)
        ]
        for k in range(3):
            p0, p1 = pts[k], pts[(k + 1) % 3]
            mid = 0.5 * (p0 + p1)
            vec = p1 - p0
            L = vec.length
            tang = vec / L
            perp = r_out.cross(tang).normalized()
            add_oriented_box(bm, mid, r_out, tang, perp, L * 1.04, thick * 0.96, bar_w, bevel_amt=0.0002)


def add_menorah_relief(bm, center, r_out, t_right, up, width=0.0155, height=0.0125, thick=0.0026):
    """Add Frank Meisler's iconic raised 24K gold 7-branched Temple Menorah relief (front Tier 2)."""
    bar = width * 0.085
    # Central shaft (shamash) + scrolled tripod foot
    add_oriented_box(bm, center + up * (height * 0.05), r_out, t_right, up, bar * 1.15, thick, height * 0.92, bevel_amt=0.00025)
    add_oriented_box(bm, center - up * (height * 0.42), r_out, t_right, up, width * 0.44, thick * 1.05, bar * 1.25, bevel_amt=0.00025)
    # 3 concentric curved branch pairs (U-arcs rising to equal top bar height)
    top_y = height * 0.46
    for idx, (rx, y_bot) in enumerate(((width * 0.19, -height * 0.02), (width * 0.34, -height * 0.14), (width * 0.48, -height * 0.25))):
        # Semicircular bottom curve + vertical upper risers to top_y
        arc_cy = y_bot + rx * 0.65
        segs = 8
        for i in range(segs):
            a0 = math.pi + math.pi * i / segs
            a1 = math.pi + math.pi * (i + 1) / segs
            am = 0.5 * (a0 + a1)
            p = center + t_right * (math.cos(am) * rx) + up * (arc_cy + math.sin(am) * rx * 0.65)
            tang = (-t_right * math.sin(am) + up * math.cos(am) * 0.65).normalized()
            perp = r_out.cross(tang).normalized()
            seg_l = rx * (a1 - a0) * 1.25
            add_oriented_box(bm, p, r_out, tang, perp, seg_l, thick, bar, bevel_amt=0.0002)
        # Vertical risers up to lamp cup line + small cup capitals
        riser_h = max(0.001, top_y - arc_cy)
        for s in (-1.0, 1.0):
            rc = center + t_right * (s * rx) + up * (arc_cy + riser_h * 0.5)
            add_oriented_box(bm, rc, r_out, t_right, up, bar, thick, riser_h * 1.05, bevel_amt=0.0002)
            # Lamp cup capital at top
            cup = center + t_right * (s * rx) + up * (top_y + bar * 0.35)
            add_oriented_box(bm, cup, r_out, t_right, up, bar * 1.45, thick * 1.1, bar * 0.9, bevel_amt=0.0002)
    # Center lamp cup
    add_oriented_box(bm, center + up * (top_y + bar * 0.35), r_out, t_right, up, bar * 1.5, thick * 1.1, bar * 0.9, bevel_amt=0.0002)


def add_lion_of_judah_relief(bm, center, r_out, t_right, up, scale=0.0155, thick=0.0025):
    """Add sculpted 24K gold Lion of Judah rampant relief (front center-left wall panel)."""
    # Positioned in local (u=t_right, v=up) coords matching ref_04.jpg / ref_10.jpg (facing left, rampant!)
    segments = [
        # (u0, v0, u1, v1, w_frac)
        # Muscular torso / arched back
        (-0.14, 0.16, 0.12, -0.14, 0.22),
        # Broad maned chest & shoulders
        (-0.22, 0.24, -0.04, 0.06, 0.26),
        # Head facing left + crown/mane crest
        (-0.32, 0.34, -0.12, 0.30, 0.22),
        (-0.24, 0.42, -0.10, 0.36, 0.16),
        # Upper raised foreleg & paw
        (-0.24, 0.22, -0.44, 0.32, 0.11),
        # Lower outstretched foreleg & paw
        (-0.18, 0.06, -0.42, 0.08, 0.11),
        # Left hind thigh & planted foot
        (0.08, -0.10, -0.16, -0.42, 0.14),
        # Right hind leg stepping back
        (0.14, -0.14, 0.26, -0.42, 0.13),
        # S-curved lion tail sweeping upward with tufted tip
        (0.16, -0.12, 0.36, 0.02, 0.08),
        (0.36, 0.02, 0.30, 0.24, 0.08),
        (0.30, 0.24, 0.40, 0.34, 0.11),
    ]
    for u0, v0, u1, v1, wf in segments:
        p0 = center + t_right * (u0 * scale) + up * (v0 * scale)
        p1 = center + t_right * (u1 * scale) + up * (v1 * scale)
        mid = 0.5 * (p0 + p1)
        vec = p1 - p0
        L = max(1e-4, vec.length)
        tang = vec / L
        perp = r_out.cross(tang).normalized()
        add_oriented_box(bm, mid, r_out, tang, perp, L + wf * scale * 0.4, thick, wf * scale, bevel_amt=0.00035)


def add_minaret_spire(bm_silver, bm_gold, theta, r_pos, z_base, height=0.025, conical_tip=True):
    """Add a signature slender vertical silver minaret / spire with ringed balconies (ref_05/ref_06)."""
    r_out, _, _ = radial_frame(theta)
    cx = r_out.x * r_pos
    cy = r_out.y * r_pos
    r_shaft = 0.0022
    if conical_tip:
        prof = [
            (r_shaft * 1.45, 0.0),
            (r_shaft * 1.35, height * 0.14),
            (r_shaft * 1.05, height * 0.16),
            (r_shaft * 1.00, height * 0.40),
            (r_shaft * 1.55, height * 0.43),
            (r_shaft * 1.55, height * 0.47),
            (r_shaft * 0.95, height * 0.50),
            (r_shaft * 0.92, height * 0.72),
            (r_shaft * 1.48, height * 0.75),
            (r_shaft * 1.48, height * 0.80),
            (r_shaft * 1.08, height * 0.83),
            (0.0002, height),
        ]
    else:
        # Rounded bulbous minaret cap (like ref_05.jpg center minaret!)
        prof = [
            (r_shaft * 1.45, 0.0),
            (r_shaft * 1.08, height * 0.12),
            (r_shaft * 1.05, height * 0.42),
            (r_shaft * 1.60, height * 0.46),
            (r_shaft * 1.60, height * 0.51),
            (r_shaft * 1.00, height * 0.55),
            (r_shaft * 1.00, height * 0.78),
            (r_shaft * 1.45, height * 0.82),
            (r_shaft * 1.38, height * 0.89),
            (r_shaft * 1.15, height * 0.95),
            (0.0002, height),
        ]
    add_lathe_to_bm(bm_silver, prof, (cx, cy, z_base), segs=18, cap_bottom=True, cap_top=True)


# ---------------------------------------------------------------------------
# 4. Main Assembly: Thatcher Jerusalem Sphere (Catalog # K150)
# ---------------------------------------------------------------------------
def build_thatcher_jerusalem_sphere():
    reset_scene()
    normal_path, rough_path, sig_path = generate_meisler_textures()

    # Materials (calibrated directly against ref_04.jpg / ref_00.jpg studio photographs)
    mat_marble = make_material(
        "MeislerBlackMarble",
        base_color=(0.011, 0.012, 0.014, 1.0),
        metallic=0.0,
        roughness=0.16,
        coat=0.55,
        coat_roughness=0.08,
    )
    mat_gold_pol = make_material(
        "MeislerGoldPolished",
        base_color=(0.92, 0.68, 0.19, 1.0),
        metallic=0.98,
        roughness=0.15,
        coat=0.18,
        coat_roughness=0.10,
    )
    mat_gold_cast = make_material(
        "MeislerGoldCast",
        base_color=(0.84, 0.60, 0.17, 1.0),
        metallic=0.94,
        roughness=0.26,
        normal_path=normal_path,
        normal_strength=0.42,
        rough_path=rough_path,
    )
    mat_silver_pol = make_material(
        "MeislerSilverPolished",
        base_color=(0.90, 0.89, 0.86, 1.0),
        metallic=0.98,
        roughness=0.16,
        coat=0.15,
        coat_roughness=0.10,
    )
    mat_silver_cast = make_material(
        "MeislerSilverCast",
        base_color=(0.80, 0.79, 0.77, 1.0),
        metallic=0.94,
        roughness=0.27,
        normal_path=normal_path,
        normal_strength=0.48,
        rough_path=rough_path,
    )
    mat_recess = make_material(
        "MeislerRecess",
        base_color=(0.014, 0.012, 0.010, 1.0),
        metallic=0.15,
        roughness=0.92,
    )
    mat_sig = make_material(
        "MeislerGoldSignature",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.92,
        roughness=0.20,
        color_path=sig_path,
        alpha_blend=True,
    )

    # Root empty hierarchy so Three.js can revolve Sphere_City_Revolving cleanly on its swivel rod!
    root = bpy.data.objects.new("JerusalemSphere_Root", None)
    bpy.context.collection.objects.link(root)

    # =======================================================================
    # A. SPHERE_PEDESTAL (3-tier hexagonal black marble + gold signature + swivel collar)
    # =======================================================================
    ped_parts = []

    def make_hex_tier(name, r_circ, z0, z1, bevel_amt):
        bm = bmesh.new()
        # Vertex-forward regular hexagon (vertex straight toward -Y, matching ref_04.jpg!)
        bot = []
        top = []
        for k in range(6):
            a = -math.pi * 0.5 + k * math.pi / 3.0
            x, y = r_circ * math.cos(a), r_circ * math.sin(a)
            bot.append(bm.verts.new((x, y, z0)))
            top.append(bm.verts.new((x, y, z1)))
        bm.faces.new(list(reversed(bot)))
        bm.faces.new(top)
        for k in range(6):
            nk = (k + 1) % 6
            bm.faces.new((bot[k], bot[nk], top[nk], top[k]))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_amt, segments=2, affect="EDGES", clamp_overlap=True)
        return link_mesh_obj(name, bm, mat_marble, smooth_deg=25.0, uv_scale=8.0)

    ped_parts.append(make_hex_tier("Ped_Hex1", 0.0725, 0.000, 0.0315, 0.0016))
    ped_parts.append(make_hex_tier("Ped_Hex2", 0.0520, 0.0315, 0.0565, 0.0014))
    ped_parts.append(make_hex_tier("Ped_Hex3", 0.0240, 0.0565, 0.0955, 0.0010))

    # Embossed 24K gold "Frank Meisler" cursive signature on the front-left vertical facet of Tier 1!
    # Front-left facet spans angle -150 deg to -90 deg -> outward normal at -120 deg = (-0.5, -0.866, 0)
    apothem = 0.0725 * math.cos(math.pi / 6.0)
    n_fl = Vector((-0.5, -math.sqrt(3) * 0.5, 0.0))
    t_fl = Vector((math.sqrt(3) * 0.5, -0.5, 0.0))
    u_fl = Vector((0.0, 0.0, 1.0))
    sig_c = n_fl * (apothem + 0.0005) + Vector((0.0, 0.0, 0.0155))
    sw, sh = 0.036, 0.0115
    bm_sig = bmesh.new()
    v0 = bm_sig.verts.new(sig_c - t_fl * (sw * 0.5) - u_fl * (sh * 0.5))
    v1 = bm_sig.verts.new(sig_c + t_fl * (sw * 0.5) - u_fl * (sh * 0.5))
    v2 = bm_sig.verts.new(sig_c + t_fl * (sw * 0.5) + u_fl * (sh * 0.5))
    v3 = bm_sig.verts.new(sig_c - t_fl * (sw * 0.5) + u_fl * (sh * 0.5))
    f_sig = bm_sig.faces.new((v0, v1, v2, v3))
    uv_sig = bm_sig.loops.layers.uv.verify()
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(f_sig.loops, uvs):
        loop[uv_sig].uv = uv
    sig_mesh = bpy.data.meshes.new("Ped_Signature")
    bm_sig.normal_update()
    bm_sig.to_mesh(sig_mesh)
    bm_sig.free()
    sig_obj = bpy.data.objects.new("Ped_Signature", sig_mesh)
    bpy.context.collection.objects.link(sig_obj)
    sig_obj.data.materials.append(mat_sig)
    ped_parts.append(sig_obj)

    # Mirror-polished 24K gold revolving swivel collar (Z = 0.0955 .. 0.107 m)
    bm_col = bmesh.new()
    collar_prof = [
        (0.0168, 0.0952),
        (0.0180, 0.0962),
        (0.0180, 0.1052),
        (0.0166, 0.1066),
        (0.0150, 0.1072),
    ]
    add_lathe_to_bm(bm_col, collar_prof, (0, 0, 0), segs=48, cap_bottom=True, cap_top=True)
    ped_parts.append(link_mesh_obj("Ped_SwivelCollar", bm_col, mat_gold_pol, smooth_deg=60.0, uv_scale=12.0))

    pedestal_obj = join_objects(ped_parts, "Sphere_Pedestal", parent=root)

    # =======================================================================
    # B. SPHERE_CITY_REVOLVING (The Old City of Jerusalem Sphere, Z = 0.105 .. 0.260 m)
    # =======================================================================
    bm_silver_pol = bmesh.new()
    bm_silver_cast = bmesh.new()
    bm_gold_pol = bmesh.new()
    bm_gold_cast = bmesh.new()
    bm_recess = bmesh.new()

    # 1. Inner dark oxidized architectural shadow core (tucked deeper inside densely packed houses!)
    core_prof = [
        (0.017, 0.112),
        (0.050, 0.129),
        (0.059, 0.156),
        (0.062, 0.180),
        (0.054, 0.197),
        (0.043, 0.214),
        (0.030, 0.229),
        (0.017, 0.242),
        (0.007, 0.248),
    ]
    add_lathe_to_bm(bm_recess, core_prof, (0, 0, 0), segs=32, cap_bottom=True, cap_top=True)

    # 2. Hand-sculpted organic silver rocky/wave underside bowl cradle (Z = 0.105 .. 0.132 m)
    #    Matches ref_09.jpg & ref_10.jpg: sweeping diagonal silver folds & chisel ridges
    segs_u = 64
    rings_v = 12
    bowl_rings = []
    for j in range(rings_v + 1):
        v = j / float(rings_v)
        z = 0.1055 + 0.0255 * (v ** 1.15)
        r_base = 0.0175 + 0.0410 * math.sin(v * math.pi * 0.5)
        ring = []
        for i in range(segs_u):
            th = 2.0 * math.pi * i / segs_u
            wave1 = 0.0026 * math.sin(5.0 * th + 5.2 * v) * math.sin(v * math.pi)
            wave2 = 0.0018 * math.cos(11.0 * th - 6.8 * v) * (v ** 0.7)
            ridge = 0.0016 * abs(math.sin(7.0 * th + 3.6 * v)) * v
            r = r_base + wave1 + wave2 + ridge
            ring.append(bm_silver_pol.verts.new((math.sin(th) * r, -math.cos(th) * r, z)))
        bowl_rings.append(ring)
    for j in range(rings_v):
        r0, r1 = bowl_rings[j], bowl_rings[j + 1]
        for i in range(segs_u):
            ni = (i + 1) % segs_u
            bm_silver_pol.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    bm_silver_pol.faces.new(list(reversed(bowl_rings[0])))

    # Miniature villages & golden/silver hillside cottages nestled in the shadow underneath the walls (ref_04/ref_10)
    for idx_v, deg in enumerate((-78, -42, -8, 28, 62, 102, 136, 172, 208, 245, 280, 315)):
        th = math.radians(deg)
        r_out, t_right, up = radial_frame(th)
        c = r_out * 0.0505 + Vector((0, 0, 0.1225))
        bm_vc = bm_gold_pol if idx_v % 2 == 0 else bm_silver_cast
        add_oriented_box(bm_vc, c, r_out, t_right, up, 0.0092, 0.0058, 0.0056, bevel_amt=0.0005)
        if idx_v % 3 == 0:
            add_dome(bm_gold_pol, c + Vector((0, 0, 0.0024)), 0.0030, 0.0022, segs=12, rings=4)

    # 3. Fortified Old City Rampart Belt (Z = 0.128 .. 0.184 m, spherically curved R = 0.0565 -> 0.0695 m)
    #    12 authentic architectural bays with all 7 symbolic Old City gates & continuous gold inscription band!
    z_w0, z_w1 = 0.1275, 0.1815
    r_w0, r_w1 = 0.0565, 0.0695
    rampart_tilt = math.atan2(r_w1 - r_w0, z_w1 - z_w0)

    def wall_r(z):
        v = (z - z_w0) / (z_w1 - z_w0)
        return r_w0 + (r_w1 - r_w0) * v + 0.0038 * math.sin(v * math.pi)

    # Continuous fine 24K gold inscription band encircling the sphere beneath the battlements (Jerusalem in many languages)
    band_prof = [
        (r_w1 + 0.0005, z_w1 - 0.0072),
        (r_w1 + 0.0018, z_w1 - 0.0066),
        (r_w1 + 0.0018, z_w1 - 0.0036),
        (r_w1 + 0.0005, z_w1 - 0.0030),
    ]
    add_lathe_to_bm(bm_gold_pol, band_prof, (0, 0, 0), segs=64, cap_bottom=False, cap_top=False)

    # Bay definitions: (deg0, deg1, is_gold_wall, is_tower, parapet_style, special)
    # Includes ALL 7 symbolic Old City gates distributed around the 360-degree rampart!
    bays = [
        (-13.0, 15.0, False, False, "gold_cren", "lion_judah"),
        (15.0, 42.0, False, False, "gold_saw", "gate_star"),           # Gate 1
        (42.0, 70.0, True, False, "silver_cren", "lancet_gate"),       # Gate 2
        (70.0, 90.0, True, True, "tower_gold", "watchtower"),
        (90.0, 126.0, False, False, "gold_cren", "gate_simple"),       # Gate 3
        (126.0, 150.0, True, True, "tower_gold", "watchtower_dual"),
        (150.0, 188.0, False, False, "gold_pearls", "oriel_gate"),     # Gate 4 (ref_00 / ref_07!)
        (188.0, 222.0, True, False, "silver_cren", "ramp_gate"),       # Gate 5 (ref_00 right!)
        (222.0, 244.0, True, True, "tower_gold", "watchtower"),
        (244.0, 286.0, True, False, "gold_pearls", "oval_gate"),       # Gate 6 (ref_00 left!)
        (286.0, 326.0, False, False, "silver_cren", "machic_gate"),    # Gate 7 (ref_10 left!)
        (326.0, 347.0, True, True, "tower_gold", "watchtower_front"),  # Front-left golden bastion tower!
    ]

    for deg0, deg1, is_gold, is_tower, p_style, special in bays:
        th0, th1 = math.radians(deg0), math.radians(deg1)
        th_mid = 0.5 * (th0 + th1)
        r_out, t_right, up = radial_frame(th_mid)
        up_f = (up * math.cos(rampart_tilt) + r_out * math.sin(rampart_tilt)).normalized()
        r_f = t_right.cross(up_f).normalized()

        bm_wall = bm_gold_cast if is_gold else bm_silver_cast
        dr_out = 0.0052 if is_tower else 0.0
        z_top = z_w1 + (0.0045 if is_tower else 0.0)

        # Main curved wall or bastion body (spherical outward curve matching ref_04.jpg!)
        add_curved_wall_segment(
            bm_wall,
            th0 + 0.003,
            th1 - 0.003,
            z_w0,
            z_top,
            r_w0 - 0.006,
            r_w0 + dr_out,
            r_w1 - 0.006,
            r_w1 + dr_out,
            segs=4 if is_tower else 6,
            z_segs=4,
            bulge=0.0042,
        )

        # Horizontal cornice / parapet crown along top of bay
        if p_style == "tower_gold":
            # Overhanging 3-merlon fortified bastion crown (matches ref_08.jpg & ref_10.jpg!)
            add_curved_wall_segment(
                bm_gold_pol,
                th0 - 0.010,
                th1 + 0.010,
                z_top - 0.0055,
                z_top + 0.0020,
                r_w1 - 0.003,
                r_w1 + dr_out + 0.0026,
                r_w1 - 0.003,
                r_w1 + dr_out + 0.0032,
                segs=4, z_segs=1, bulge=0.0,
            )
            # 3 chunky notched merlons
            for m in range(3):
                u0 = (m + 0.08) / 3.0
                u1 = (m + 0.80) / 3.0
                mt0 = th0 + (th1 - th0) * u0
                mt1 = th0 + (th1 - th0) * u1
                add_curved_wall_segment(
                    bm_gold_pol, mt0, mt1, z_top + 0.0018, z_top + 0.0065,
                    r_w1 + dr_out - 0.0015, r_w1 + dr_out + 0.0032,
                    r_w1 + dr_out - 0.0015, r_w1 + dr_out + 0.0032, segs=2, z_segs=1, bulge=0.0,
                )
            # Horizontal waist belt courses + twin dark arrow-slit holes near bottom
            for z_band in (0.145, 0.156):
                rz = wall_r(z_band) + dr_out + 0.0008
                add_curved_wall_segment(
                    bm_gold_pol, th0 + 0.002, th1 - 0.002, z_band - 0.0018, z_band + 0.0018,
                    rz - 0.003, rz + 0.0014, rz - 0.003, rz + 0.0014, segs=3, z_segs=1, bulge=0.0,
                )
            for s in (-1.0, 1.0):
                hc = r_out * (wall_r(0.138) + dr_out + 0.0005) + t_right * (s * 0.0042) + Vector((0, 0, 0.138))
                add_oriented_box(bm_recess, hc, r_f, t_right, up_f, 0.0022, 0.0035, 0.0024)
            if special == "watchtower_front":
                # Small raised silver-hooded watch niche halfway up front-left tower (ref_10.jpg!)
                nc = r_out * (wall_r(0.163) + dr_out + 0.0018) + Vector((0, 0, 0.163))
                add_oriented_box(bm_gold_pol, nc, r_f, t_right, up_f, 0.0075, 0.0032, 0.0082, bevel_amt=0.0005)
                add_oriented_box(bm_silver_pol, nc + up_f * 0.0040, r_f, t_right, up_f, 0.0080, 0.0036, 0.0028, bevel_amt=0.0006)
                add_oriented_box(bm_recess, nc - up_f * 0.001 + r_f * 0.0008, r_f, t_right, up_f, 0.0038, 0.0025, 0.0046)
        else:
            bm_par = bm_silver_pol if p_style == "silver_cren" else bm_gold_pol
            # Parapet cornice strip
            add_curved_wall_segment(
                bm_par, th0, th1, z_w1 - 0.0050, z_w1 + 0.0015,
                r_w1 - 0.003, r_w1 + 0.0022, r_w1 - 0.003, r_w1 + 0.0025, segs=5, z_segs=1, bulge=0.0,
            )
            n_merl = max(4, int((deg1 - deg0) / 5.6))
            for m in range(n_merl):
                u0 = (m + 0.12) / n_merl
                u1 = (m + 0.78) / n_merl
                mt0 = th0 + (th1 - th0) * u0
                mt1 = th0 + (th1 - th0) * u1
                if p_style == "gold_saw":
                    # Triangular sawtooth merlons (matches ref_11.jpg front-right!)
                    mt_m = 0.5 * (mt0 + mt1)
                    ro_m, tr_m, _ = radial_frame(mt_m)
                    mc = ro_m * (r_w1 + 0.0010) + Vector((0, 0, z_w1 + 0.0032))
                    add_oriented_box(bm_par, mc, ro_m, tr_m, Vector((0, 0, 1)), 0.0036, 0.0036, 0.0044, bevel_amt=0.0008)
                else:
                    add_curved_wall_segment(
                        bm_par, mt0, mt1, z_w1 + 0.0012, z_w1 + 0.0056,
                        r_w1 - 0.0012, r_w1 + 0.0025, r_w1 - 0.0012, r_w1 + 0.0025, segs=2, z_segs=1, bulge=0.0,
                    )
            # Signature circular silver/gold pearl studs along parapet band (ref_07/ref_10/ref_11!)
            if p_style in ("gold_pearls", "gold_cren", "gold_saw"):
                bm_stud = bm_silver_pol if p_style == "gold_pearls" else bm_gold_pol
                n_studs = max(4, int((deg1 - deg0) / 6.2))
                for m in range(n_studs):
                    st_th = th0 + (th1 - th0) * ((m + 0.5) / n_studs)
                    ro_s, _, _ = radial_frame(st_th)
                    sc = ro_s * (r_w1 + 0.0023) + Vector((0, 0, z_w1 - 0.0025))
                    bmesh.ops.create_icosphere(
                        bm_stud, subdivisions=1, radius=0.00175,
                        matrix=Matrix.Translation(sc),
                    )

        # Special iconic wall reliefs on each bay!
        if special == "lion_judah":
            # Raised 24K gold Lion of Judah rampant (front center-left, ref_04/ref_10!)
            z_lc = 0.1565
            lc = r_out * (wall_r(z_lc) + 0.0012) - t_right * 0.0025 + Vector((0, 0, z_lc))
            add_lion_of_judah_relief(bm_gold_pol, lc, r_f, t_right, up_f, scale=0.0175, thick=0.0026)
            # Diagonal golden buttress ramp at lower-right corner (ref_10.jpg!)
            rc = r_out * (wall_r(0.141) + 0.0012) + t_right * 0.0095 + Vector((0, 0, 0.141))
            tang_d = (t_right * 0.55 + up_f * 0.83).normalized()
            perp_d = r_f.cross(tang_d).normalized()
            add_oriented_box(bm_gold_pol, rc, r_f, tang_d, perp_d, 0.022, 0.0032, 0.0055, bevel_amt=0.0005)

        elif special == "gate_star":
            # Arched dark gate with raised gold archivolt + circular gold Star of David above (ref_04/ref_11!)
            add_arched_opening(bm_recess, bm_gold_pol, th_mid, wall_r(0.139), 0.130, 0.0105, 0.0145, tilt_rad=rampart_tilt)
            z_sc = 0.1635
            sc = r_out * (wall_r(z_sc) + 0.0014) + Vector((0, 0, z_sc))
            add_star_of_david_medallion(bm_gold_pol, sc, r_f, t_right, up_f, radius=0.0054, thick=0.0024)

        elif special == "oriel_gate":
            # Signature ref_00/ref_07 bay: arched dark gate at bottom + overhanging 3-slit golden Oriel Machicolation!
            add_arched_opening(bm_recess, bm_gold_pol, th_mid, wall_r(0.138), 0.129, 0.0108, 0.0135, tilt_rad=rampart_tilt)
            z_oc = 0.1585
            oc = r_out * (wall_r(z_oc) + 0.0034) + Vector((0, 0, z_oc))
            add_oriented_box(bm_gold_pol, oc, r_f, t_right, up_f, 0.0165, 0.0068, 0.0130, bevel_amt=0.0010)
            # Curved pitched hood cap over the oriel bay window
            add_oriented_box(bm_gold_pol, oc + up_f * 0.0072, r_f, t_right, up_f, 0.0195, 0.0078, 0.0034, bevel_amt=0.0010)
            add_oriented_box(bm_gold_pol, oc + up_f * 0.0095, r_f, t_right, up_f, 0.0110, 0.0060, 0.0024, bevel_amt=0.0008)
            # 3 crisp vertical recessed dark embrasure slits!
            for sx in (-0.0046, 0.0, 0.0046):
                slit_c = oc + t_right * sx + r_f * 0.0028
                add_oriented_box(bm_recess, slit_c, r_f, t_right, up_f, 0.0022, 0.0028, 0.0062)

        elif special == "machic_gate":
            # Left-front silver wall (ref_10.jpg): silver-rimmed arched gate + raised gold box machicolation
            add_arched_opening(bm_recess, bm_silver_pol, th_mid + 0.05, wall_r(0.138), 0.129, 0.0105, 0.0138, tilt_rad=rampart_tilt)
            z_mc = 0.165
            mc = r_out * (wall_r(z_mc) + 0.0025) - t_right * 0.002 + Vector((0, 0, z_mc))
            add_oriented_box(bm_silver_pol, mc, r_f, t_right, up_f, 0.0120, 0.0032, 0.0085, bevel_amt=0.0005)
            add_oriented_box(bm_gold_pol, mc - up_f * 0.0012 + r_f * 0.0014, r_f, t_right, up_f, 0.0084, 0.0030, 0.0065, bevel_amt=0.0005)
            for sx in (-0.0042, 0.0042):
                add_oriented_box(bm_recess, mc + t_right * sx + up_f * 0.0022 + r_f * 0.0012, r_f, t_right, up_f, 0.0018, 0.0025, 0.0018)

        elif special == "oval_gate":
            # ref_00.jpg left gold panel: projecting raised silver oval window surround + lower arched gate
            add_arched_opening(bm_recess, bm_silver_pol, th_mid - 0.08, wall_r(0.138), 0.129, 0.0095, 0.0128, tilt_rad=rampart_tilt)
            z_wc = 0.160
            wc = r_out * (wall_r(z_wc) + 0.0024) + t_right * 0.005 + Vector((0, 0, z_wc))
            add_oriented_box(bm_silver_pol, wc, r_f, t_right, up_f, 0.0092, 0.0048, 0.0135, bevel_amt=0.0014)
            add_oriented_box(bm_recess, wc + r_f * 0.0018, r_f, t_right, up_f, 0.0044, 0.0026, 0.0078)

        elif special in ("gate_simple", "ramp_gate"):
            add_arched_opening(bm_recess, bm_gold_pol if not is_gold else bm_silver_pol, th_mid, wall_r(0.139), 0.130, 0.0102, 0.0140, tilt_rad=rampart_tilt)
            if special == "ramp_gate":
                rc = r_out * (wall_r(0.152) + 0.0020) - t_right * 0.006 + Vector((0, 0, 0.152))
                tang_d = (t_right * 0.62 + up_f * 0.78).normalized()
                perp_d = r_f.cross(tang_d).normalized()
                add_oriented_box(bm_silver_pol, rc, r_f, tang_d, perp_d, 0.022, 0.0036, 0.0046, bevel_amt=0.0005)

        elif special == "lancet_gate":
            add_arched_opening(bm_recess, bm_silver_pol, th_mid + 0.05, wall_r(0.138), 0.129, 0.0095, 0.0125, tilt_rad=rampart_tilt)
            z_lc = 0.160
            lc = r_out * (wall_r(z_lc) + 0.0016) - t_right * 0.003 + Vector((0, 0, z_lc))
            add_oriented_box(bm_silver_pol, lc, r_f, t_right, up_f, 0.0042, 0.0032, 0.0115, bevel_amt=0.0005)
            add_oriented_box(bm_silver_pol, lc + up_f * 0.0042, r_f, t_right, up_f, 0.0086, 0.0034, 0.0032, bevel_amt=0.0005)

    # 4. Concentric Terraced Rings of Miniature Jerusalem Architecture (Upper Hemisphere!)
    #    Deterministic seeded variation so every building looks hand-carved, organic, and richly layered.
    rng = random.Random(2026)

    # Helper: place one miniature Old City building on a spherical tier
    def add_city_house(theta, r_ring, z_base, w, d, h, gold_body=False, roof="dome_gold", n_arches=1, gold_arch=True):
        r_out, t_right, up = radial_frame(theta)
        bm_b = bm_gold_cast if gold_body else bm_silver_cast
        bc = Vector((r_out.x * r_ring, r_out.y * r_ring, z_base + h * 0.5))
        add_oriented_box(bm_b, bc, r_out, t_right, up, w, d, h, bevel_amt=0.0007)

        r_front = r_ring + d * 0.5
        # Recessed arched doorway/windows on outer facade
        if n_arches == 1:
            aw = min(w * 0.44, 0.0068)
            ah = min(h * 0.62, 0.0095)
            add_arched_opening(bm_recess, bm_gold_pol if gold_arch else bm_silver_pol, theta, r_front, z_base + 0.0012, aw, ah, frame_thick=0.0015)
        elif n_arches == 2:
            aw = min(w * 0.28, 0.0048)
            ah = min(h * 0.58, 0.0085)
            for s in (-1.0, 1.0):
                d_th = (s * w * 0.24) / max(0.015, r_front)
                add_arched_opening(bm_recess, bm_gold_pol if gold_arch else bm_silver_pol, theta + d_th, r_front, z_base + 0.0014, aw, ah, frame_thick=0.0012)

        # Roof architectural accent (golden dome, silver dome, crenellated parapet, or gable!)
        z_roof = z_base + h
        if roof == "dome_gold":
            add_dome(bm_gold_pol, Vector((r_out.x * r_ring, r_out.y * r_ring, z_roof - 0.0005)), min(w, d) * 0.44, min(w, d) * 0.34, segs=16, rings=6)
        elif roof == "dome_silver":
            add_dome(bm_silver_pol, Vector((r_out.x * r_ring, r_out.y * r_ring, z_roof - 0.0005)), min(w, d) * 0.42, min(w, d) * 0.32, segs=16, rings=6)
        elif roof == "cren_gold":
            for k in range(3):
                u = (k - 1.0) * w * 0.32
                mc = Vector((r_out.x * (r_front - 0.0014), r_out.y * (r_front - 0.0014), z_roof + 0.0016)) + t_right * u
                add_oriented_box(bm_gold_pol, mc, r_out, t_right, up, w * 0.22, 0.0028, 0.0032, bevel_amt=0.0004)
        elif roof == "gable_gold":
            for s in (-1.0, 1.0):
                slp = (t_right * s * 0.78 - up * 0.62).normalized()
                perp = r_out.cross(slp).normalized()
                rc = Vector((r_out.x * r_ring, r_out.y * r_ring, z_roof + 0.0026)) + t_right * (s * w * 0.24)
                add_oriented_box(bm_gold_pol, rc, r_out, slp, perp, w * 0.62, d * 0.92, 0.0022, bevel_amt=0.0004)
        elif roof == "cap_gold":
            add_oriented_box(bm_gold_pol, Vector((r_out.x * r_ring, r_out.y * r_ring, z_roof + 0.0014)), r_out, t_right, up, w * 1.05, d * 1.04, 0.0028, bevel_amt=0.0006)

    # --- TIER 1 (Densely packed shoulder-to-shoulder inside battlements, Z = 0.178 .. 0.200, R = 0.0595) ---
    n_t1 = 20
    roof_cycle = ["dome_gold", "cren_gold", "cap_gold", "dome_silver", "gable_gold", "dome_gold"]
    for i in range(n_t1):
        deg = i * (360.0 / n_t1) + rng.uniform(-2.0, 2.0)
        th = math.radians(deg)
        w = 0.0210 + rng.uniform(-0.0018, 0.0022)
        h = 0.0185 + rng.uniform(-0.0016, 0.0026)
        d = 0.0165
        add_city_house(
            th, 0.0595, 0.1785, w, d, h,
            gold_body=(i % 4 == 2),
            roof=roof_cycle[i % len(roof_cycle)],
            n_arches=1 if i % 3 != 0 else 2,
            gold_arch=(i % 3 != 1),
        )

    # --- TIER 2 (Mid-Lower Terraced City, Z = 0.194 .. 0.217, R = 0.0495) ---
    # HERO 1 (Front Center, 0 deg): Silver Sanctuary with raised 24K Gold 7-Branched Temple Menorah + Golden Dome!
    th_men = math.radians(2.0)
    ro_m, tr_m, up_m = radial_frame(th_men)
    mc_box = Vector((ro_m.x * 0.0505, ro_m.y * 0.0505, 0.2045))
    add_oriented_box(bm_silver_cast, mc_box, ro_m, tr_m, up_m, 0.0235, 0.0165, 0.0190, bevel_amt=0.0007)
    add_oriented_box(bm_silver_pol, mc_box + ro_m * 0.0084 + up_m * 0.0085, ro_m, tr_m, up_m, 0.0235, 0.0020, 0.0020, bevel_amt=0.0003)
    for s in (-1.0, 1.0):
        add_oriented_box(bm_silver_pol, mc_box + ro_m * 0.0084 + tr_m * (s * 0.0108), ro_m, tr_m, up_m, 0.0020, 0.0020, 0.0175, bevel_amt=0.0003)
    add_menorah_relief(bm_gold_pol, mc_box + ro_m * 0.0090, ro_m, tr_m, up_m, width=0.0162, height=0.0126, thick=0.0026)
    add_dome(bm_gold_pol, Vector((ro_m.x * 0.0495, ro_m.y * 0.0495, 0.2135)), 0.0112, 0.0074, segs=20, rings=7)

    # HERO 2 (Opposite Center, 174 deg, matching ref_00/ref_06!): Gabled Synagogue with Twin Dark Arches + Gold Star of David!
    th_syn = math.radians(174.0)
    ro_s, tr_s, up_s = radial_frame(th_syn)
    sc_box = Vector((ro_s.x * 0.0485, ro_s.y * 0.0485, 0.2105))
    add_oriented_box(bm_silver_cast, sc_box, ro_s, tr_s, up_s, 0.0240, 0.0170, 0.0200, bevel_amt=0.0007)
    for s in (-1.0, 1.0):
        add_oriented_box(bm_gold_pol, sc_box + ro_s * 0.0086 + tr_s * (s * 0.0110), ro_s, tr_s, up_s, 0.0024, 0.0026, 0.0195, bevel_amt=0.0003)
        slp = (tr_s * s * 0.76 - up_s * 0.65).normalized()
        perp = ro_s.cross(slp).normalized()
        add_oriented_box(bm_gold_pol, sc_box + ro_s * 0.0086 + tr_s * (s * 0.0064) + up_s * 0.0132, ro_s, slp, perp, 0.0160, 0.0032, 0.0024, bevel_amt=0.0003)
    add_oriented_box(bm_silver_cast, sc_box + up_s * 0.0102, ro_s, tr_s, up_s, 0.0155, 0.0150, 0.0082, bevel_amt=0.0008)
    for s in (-1.0, 1.0):
        d_th = (s * 0.0056) / 0.057
        add_arched_opening(bm_recess, None, th_syn + d_th, 0.0570, 0.2010, 0.0058, 0.0098)
    add_star_of_david_medallion(bm_gold_pol, sc_box + ro_s * 0.0095 + up_s * 0.0082, ro_s, tr_s, up_s, radius=0.0046, thick=0.0024)
    add_dome(bm_gold_pol, Vector((ro_s.x * 0.046, ro_s.y * 0.046, 0.2220)), 0.0095, 0.0064, segs=18, rings=6)

    # Remaining Tier 2 houses densely packed around the 360° perimeter
    n_t2 = 16
    for i in range(n_t2):
        deg = i * (360.0 / n_t2)
        if min(abs(deg), abs(deg - 360.0)) < 16.0 or abs(deg - 174.0) < 17.0:
            continue
        th = math.radians(deg + rng.uniform(-2.0, 2.0))
        w = 0.0205 + rng.uniform(-0.0018, 0.0022)
        h = 0.0190 + rng.uniform(-0.0016, 0.0024)
        add_city_house(
            th, 0.0492, 0.1940, w, 0.0160, h,
            gold_body=(i % 4 == 1),
            roof=roof_cycle[(i + 2) % len(roof_cycle)],
            n_arches=1 if i % 2 == 0 else 2,
            gold_arch=(i % 2 == 0),
        )

    # --- TIER 3 (Upper Terraced City, Z = 0.210 .. 0.231, R = 0.0365) ---
    # HERO 3 (Front Upper-Left, -28 deg, matching ref_01.jpg!): Classical 24K Gold Pedimented Temple Portico!
    th_port = math.radians(-28.0)
    ro_p, tr_p, up_p = radial_frame(th_port)
    pc = Vector((ro_p.x * 0.0385, ro_p.y * 0.0385, 0.2205))
    add_oriented_box(bm_recess, pc, ro_p, tr_p, up_p, 0.0170, 0.0125, 0.0130)
    add_oriented_box(bm_silver_cast, pc - ro_p * 0.0045, ro_p, tr_p, up_p, 0.0185, 0.0100, 0.0150)
    for cx_off in (-0.0068, -0.0023, 0.0023, 0.0068):
        add_oriented_box(bm_gold_pol, pc + ro_p * 0.0056 + tr_p * cx_off, ro_p, tr_p, up_p, 0.0019, 0.0022, 0.0116, bevel_amt=0.00025)
    add_oriented_box(bm_gold_pol, pc + ro_p * 0.0056 + up_p * 0.0064, ro_p, tr_p, up_p, 0.0188, 0.0032, 0.0022, bevel_amt=0.00025)
    for s in (-1.0, 1.0):
        slp = (tr_p * s * 0.85 - up_p * 0.52).normalized()
        perp = ro_p.cross(slp).normalized()
        add_oriented_box(bm_gold_pol, pc + ro_p * 0.0056 + tr_p * (s * 0.0046) + up_p * 0.0094, ro_p, slp, perp, 0.0118, 0.0032, 0.0022, bevel_amt=0.00025)

    n_t3 = 14
    for i in range(n_t3):
        deg = i * (360.0 / n_t3)
        if abs(((deg + 180.0) % 360.0) - 180.0 - (-28.0)) < 16.0:
            continue
        th = math.radians(deg + rng.uniform(-2.0, 2.0))
        w = 0.0185 + rng.uniform(-0.0015, 0.0020)
        h = 0.0180 + rng.uniform(-0.0015, 0.0020)
        add_city_house(
            th, 0.0365, 0.2100, w, 0.0155, h,
            gold_body=(i % 3 == 2),
            roof=roof_cycle[(i + 1) % len(roof_cycle)],
            n_arches=1 if i % 2 == 1 else 2,
            gold_arch=(i % 2 == 1),
        )

    # --- TIER 4 (High Citadel Plateau, Z = 0.225 .. 0.244, R = 0.0225) ---
    n_t4 = 10
    for i in range(n_t4):
        deg = i * (360.0 / n_t4) + 10.0
        th = math.radians(deg)
        add_city_house(
            th, 0.0220, 0.2250, 0.0165, 0.0145, 0.0165,
            gold_body=(i % 4 == 3),
            roof="cren_gold" if i % 2 == 0 else "dome_gold",
            n_arches=2 if i % 2 == 0 else 1,
            gold_arch=(i % 2 == 1),
        )
    # Upper stepped silver citadel platform directly under the Dome of the Rock (fully closes top crown!)
    plat_prof = [(0.0260, 0.2355), (0.0230, 0.2415), (0.0165, 0.2428)]
    add_lathe_to_bm(bm_silver_cast, plat_prof, (0, 0, 0), segs=12, cap_bottom=True, cap_top=True)
    # 4 small flanking golden domes nestled around the base of the apex Dome of the Rock (ref_06/ref_01!)
    for deg in (-55.0, 48.0, 145.0, 230.0):
        th = math.radians(deg)
        ro_d, _, _ = radial_frame(th)
        add_dome(bm_gold_pol, Vector((ro_d.x * 0.0155, ro_d.y * 0.0155, 0.2418)), 0.0048, 0.0042, segs=16, rings=6)

    # 5. Signature Slender Vertical Silver Minarets & Bell-Tower Spires (projecting cleanly from the city dome!)
    #    Matches ref_05.jpg, ref_06.jpg, ref_00.jpg, ref_01.jpg!
    spires = [
        (-21.0, 0.0560, 0.194, 0.0255, True),    # Front-left spire (ref_01.jpg)
        (16.0, 0.0440, 0.212, 0.0235, False),    # Front-upper-right ringed minaret (ref_01.jpg)
        (66.0, 0.0550, 0.195, 0.0245, True),     # Right-flank conical spire (ref_01.jpg far right)
        (146.0, 0.0545, 0.196, 0.0255, False),   # Opposite-left domed minaret (ref_05.jpg center!)
        (124.0, 0.0620, 0.186, 0.0230, True),    # Opposite-far-left conical spire (ref_05.jpg left!)
        (208.0, 0.0525, 0.198, 0.0245, True),    # Opposite-right conical spire (ref_06.jpg right!)
    ]
    for deg, rp, zb, sh_h, is_cone in spires:
        add_minaret_spire(bm_silver_pol, bm_gold_pol, math.radians(deg), rp, zb, height=sh_h, conical_tip=is_cone)

    # 6. THE CROWN / APEX: Octagonal Silver Drum + Gleaming 24K Gold Dome of the Rock (Z = 0.241 .. 0.260 m!)
    drum_prof = [
        (0.0112, 0.2410),
        (0.0102, 0.2498),
        (0.0088, 0.2508),
    ]
    add_lathe_to_bm(bm_silver_pol, drum_prof, (0, 0, 0), segs=8, cap_bottom=True, cap_top=True)
    # 8 miniature dark arched niches around the octagonal silver drum
    for k in range(8):
        th_d = (k + 0.5) * math.pi / 4.0
        add_arched_opening(bm_recess, None, th_d, 0.0098, 0.2430, 0.0034, 0.0052)

    # Stepped 24K gold dome collar & gleaming golden hemisphere crowning at exact Z = 0.260 m!
    dome_crown_prof = [
        (0.0082, 0.2498),
        (0.0094, 0.2508),
        (0.0094, 0.2520),
        (0.0088, 0.2526),
    ]
    add_lathe_to_bm(bm_gold_pol, dome_crown_prof, (0, 0, 0), segs=36, cap_bottom=True, cap_top=False)
    add_dome(bm_gold_pol, Vector((0, 0, 0.2516)), 0.0088, 0.0084, segs=36, rings=14)

    # Convert bmeshes into clean objects and join into Sphere_City_Revolving
    city_parts = [
        link_mesh_obj("City_SilverPol", bm_silver_pol, mat_silver_pol, smooth_deg=42.0, uv_scale=22.0),
        link_mesh_obj("City_SilverCast", bm_silver_cast, mat_silver_cast, smooth_deg=32.0, uv_scale=26.0),
        link_mesh_obj("City_GoldPol", bm_gold_pol, mat_gold_pol, smooth_deg=42.0, uv_scale=22.0),
        link_mesh_obj("City_GoldCast", bm_gold_cast, mat_gold_cast, smooth_deg=32.0, uv_scale=26.0),
        link_mesh_obj("City_Recess", bm_recess, mat_recess, smooth_deg=35.0, uv_scale=18.0),
    ]
    city_obj = join_objects(city_parts, "Sphere_City_Revolving", parent=root)

    # Print exact bounding box check
    all_pts = []
    for o in (pedestal_obj, city_obj):
        for v in o.data.vertices:
            all_pts.append(o.matrix_world @ v.co)
    xs = [p.x for p in all_pts]
    ys = [p.y for p in all_pts]
    zs = [p.z for p in all_pts]
    print(f"=== THATCHER JERUSALEM SPHERE METRICS ===")
    print(f"Width  (X): {(max(xs)-min(xs))*100:.2f} cm  (target: 15.0 cm)")
    print(f"Depth  (Y): {(max(ys)-min(ys))*100:.2f} cm  (target: 14.0 cm)")
    print(f"Height (Z): {(max(zs)-min(zs))*100:.2f} cm  (target: 26.0 cm, minZ={min(zs)*100:.2f} cm)")
    print(f"Verts: pedestal={len(pedestal_obj.data.vertices)}, city={len(city_obj.data.vertices)}")

    # Export clean GLB
    out_glb = os.path.join(MODELS_DIR, "jerusalem_sphere.glb")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_texcoords=True,
    )
    print(f"Exported {out_glb} ({os.path.getsize(out_glb)//1024} KB)")

    return pedestal_obj, city_obj


# ---------------------------------------------------------------------------
# 5. Cycles Studio Multi-Angle Previews (White/Warm Gallery Lighting)
# ---------------------------------------------------------------------------
def render_studio_previews():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = -0.15

    # Warm museum-gallery studio backdrop so black granite reads deep jet-black & 24K gold gleams richly!
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.36, 0.34, 0.32, 1.0)
    bg.inputs["Strength"].default_value = 0.55

    # Studio table floor plane
    bm_fl = bmesh.new()
    bmesh.ops.create_grid(bm_fl, x_segments=1, y_segments=1, size=1.5, matrix=Matrix.Translation((0, 0, -0.0005)))
    m_fl = bpy.data.meshes.new("StudioFloor")
    bm_fl.to_mesh(m_fl)
    bm_fl.free()
    o_fl = bpy.data.objects.new("StudioFloor", m_fl)
    bpy.context.collection.objects.link(o_fl)
    mat_fl = make_material("StudioFloorMat", base_color=(0.82, 0.80, 0.78, 1.0), roughness=0.55)
    o_fl.data.materials.append(mat_fl)

    # 3-point gallery lighting so silver & 24K gold glint naturally
    lights = [
        ("KeyLight", (0.55, -0.65, 0.72), 55.0, (1.0, 0.96, 0.90), 0.35),
        ("FillLight", (-0.65, -0.45, 0.48), 28.0, (0.90, 0.94, 1.0), 0.45),
        ("RimLight", (0.15, 0.70, 0.58), 38.0, (1.0, 0.92, 0.78), 0.30),
    ]
    for lname, loc, energy, col, sz in lights:
        ld = bpy.data.lights.new(lname, type="AREA")
        ld.energy = energy
        ld.color = col
        ld.size = sz
        lo = bpy.data.objects.new(lname, ld)
        lo.location = loc
        direction = Vector((0, 0, 0.15)) - Vector(loc)
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(lo)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 75
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("01_front_catalog.png", (0.0, -0.58, 0.165), (0.0, 0.0, 0.132)),
        ("02_opposite_oriel.png", (0.04, 0.54, 0.205), (0.0, 0.0, 0.165)),
        ("03_three_quarter.png", (0.42, -0.42, 0.24), (0.0, 0.0, 0.145)),
        ("04_macro_detail.png", (-0.06, -0.34, 0.22), (0.0, 0.0, 0.185)),
    ]
    for fname, pos, tgt in views:
        cam.location = pos
        cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        out_p = os.path.join(PREVIEW_DIR, fname)
        scene.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        print(f"Rendered {out_p}")


if __name__ == "__main__":
    build_thatcher_jerusalem_sphere()
    render_studio_previews()
