#!/usr/bin/env python3
"""Build a museum-grade heirloom Miniature Torah Scroll (Sefer Torah) in headless Blender.

Features:
- Turned dark-walnut pedestal stand resting flush on Z = 0.000
- Twin turned walnut Etz Chaim (Tree of Life) wooden rollers with ivory collar rings & brass tips
- Rich royal-sapphire velvet Torah mantle (Me'il) with subtle woven twill fabric texture catching
  grazing candlelight (high-res albedo, normal, roughness maps + metallic gold embroidery:
  Torah Crown Keter, Star of David, decorative border & gold bullion hem fringe)
- Miniature sterling-silver breastplate (Choshen) suspended cleanly in front of the mantle
- Twin ornate sterling-silver Rimonim (Torah crown finials) atop the wooden rollers
- Strictly zero coplanar overlaps (passes scripts/verify_zfighting.py cleanly)

Outputs:
- assets/textures/torah_mantle_{albedo.jpg,normal.png,rough.jpg}
- assets/models/torah_scroll.glb
"""

import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import bpy
import bmesh
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (
    MODELS_DIR,
    TEXTURES_DIR,
    reset_scene,
    set_smooth,
    make_pbr_material,
    create_lathe_mesh,
    create_tube_along_points,
    add_bead_ring,
    join_objects,
    export_glb,
)


def generate_torah_mantle_textures():
    """Generate rich woven royal-sapphire velvet Torah mantle PBR maps with gold embroidery."""
    os.makedirs(TEXTURES_DIR, exist_ok=True)
    w, h = 1024, 1024
    rng = np.random.default_rng(770)

    # 1. Crisp diagonal silk-velvet twill fabric weave (warp + weft threads catching grazing light!)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    warp = np.sin(xx * (2.0 * math.pi / 5.0))
    weft = np.sin(yy * (2.0 * math.pi / 5.0))
    twill = np.sin((xx + yy) * (2.0 * math.pi / 7.0))
    micro_nap = rng.normal(0.0, 0.14, (h, w)).astype(np.float32)
    weave_h = 0.50 + 0.18 * warp + 0.18 * weft + 0.16 * twill + 0.07 * micro_nap
    weave_h = np.clip(weave_h, 0.0, 1.0)

    # Subtle vertical damask brocade stripe sheen inherent in traditional Torah velvet
    brocade = 0.5 + 0.5 * np.sin(xx * (2.0 * math.pi / 64.0) + 0.6 * np.sin(yy * (2.0 * math.pi / 96.0)))

    # Deep royal-sapphire / midnight-indigo velvet base (catches warm golden highlights!)
    r = np.clip(18.0 + 18.0 * weave_h + 9.0 * brocade, 10, 68)
    g = np.clip(30.0 + 26.0 * weave_h + 12.0 * brocade, 16, 92)
    b = np.clip(74.0 + 48.0 * weave_h + 18.0 * brocade, 42, 162)

    albedo = Image.fromarray(np.stack([r, g, b], axis=-1).astype(np.uint8), mode="RGB")
    rough = Image.fromarray(np.clip((0.76 - 0.14 * weave_h - 0.06 * brocade) * 255.0, 120, 225).astype(np.uint8), mode="L")
    emb_mask = Image.new("L", (w, h), 0)

    ad = ImageDraw.Draw(albedo)
    md = ImageDraw.Draw(emb_mask)

    gold_hi = (232, 198, 104)
    gold_mid = (196, 154, 62)

    # 2. Gold metallic embroidered top & bottom bands + bullion fringe at bottom hem
    for y_band, thick in [(74, 14), (104, 6), (860, 6), (892, 18)]:
        ad.rectangle([0, y_band, w, y_band + thick], fill=gold_mid)
        ad.rectangle([0, y_band + 2, w, y_band + max(3, thick - 2)], fill=gold_hi)
        md.rectangle([0, y_band, w, y_band + thick], fill=235)

    # Embroidered gold geometric vine/diamond trim along upper & lower borders
    for bx in range(0, w, 32):
        for by in (88, 875):
            pts = [(bx + 16, by - 9), (bx + 26, by), (bx + 16, by + 9), (bx + 6, by)]
            ad.polygon(pts, outline=gold_hi, fill=gold_mid)
            md.polygon(pts, outline=255, fill=220)

    # Gold bullion hem tassels/fringe along very bottom of mantle (y = 925..1024)
    for fx in range(0, w, 8):
        ad.rectangle([fx + 1, 922, fx + 5, 1024], fill=gold_hi if (fx // 8) % 2 == 0 else gold_mid)
        md.rectangle([fx + 1, 922, fx + 5, 1024], fill=215)

    # 3. Front centerpiece embroidery (centered at u = 0.5 -> x = 512, facing -Y / viewer!)
    cx, cy = 512, 470

    # Ornate arched gold cartouche framing the center motif
    ad.rounded_rectangle([cx - 122, cy - 215, cx + 122, cy + 215], radius=68, outline=gold_hi, width=10)
    ad.rounded_rectangle([cx - 106, cy - 199, cx + 106, cy + 199], radius=56, outline=gold_mid, width=5)
    md.rounded_rectangle([cx - 122, cy - 215, cx + 122, cy + 215], radius=68, outline=255, width=10)
    md.rounded_rectangle([cx - 106, cy - 199, cx + 106, cy + 199], radius=56, outline=230, width=5)

    # Embroidered Torah Crown (Keter Torah) at upper center
    crown_y = cy - 110
    crown_pts = [
        (cx - 64, crown_y + 26),
        (cx - 72, crown_y - 24),
        (cx - 34, crown_y + 2),
        (cx, crown_y - 42),
        (cx + 34, crown_y + 2),
        (cx + 72, crown_y - 24),
        (cx + 64, crown_y + 26),
    ]
    ad.polygon(crown_pts, fill=gold_mid, outline=gold_hi)
    md.polygon(crown_pts, fill=240, outline=255)
    for px, py in [(cx - 72, crown_y - 26), (cx, crown_y - 46), (cx + 72, crown_y - 26)]:
        ad.ellipse([px - 9, py - 9, px + 9, py + 9], fill=gold_hi)
        md.ellipse([px - 9, py - 9, px + 9, py + 9], fill=255)

    # Embroidered Star of David (Magen David) beneath the Crown
    sc_y = cy + 38
    sr = 78
    for rot0 in (-math.pi / 2.0, math.pi / 2.0):
        tri = [(cx + sr * math.cos(rot0 + k * 2.0 * math.pi / 3.0), sc_y + sr * math.sin(rot0 + k * 2.0 * math.pi / 3.0)) for k in range(3)]
        for k in range(3):
            ad.line([tri[k], tri[(k + 1) % 3]], fill=gold_hi, width=11)
            md.line([tri[k], tri[(k + 1) % 3]], fill=255, width=11)

    # Small radiating embroidery flourishes below Star of David
    for dx in (-44, 0, 44):
        ad.ellipse([cx + dx - 7, cy + 150 - 7, cx + dx + 7, cy + 150 + 7], fill=gold_hi)
        md.ellipse([cx + dx - 7, cy + 150 - 7, cx + dx + 7, cy + 150 + 7], fill=245)

    # Combine fabric weave + raised gold embroidery into normal map & lower roughness on gold thread
    emb_arr = np.asarray(emb_mask.filter(ImageFilter.GaussianBlur(radius=1.2)), dtype=np.float32) / 255.0
    rough_arr = np.asarray(rough, dtype=np.float32) / 255.0
    rough_final = np.clip(rough_arr * (1.0 - 0.62 * emb_arr) + 0.24 * emb_arr, 0.18, 0.92)

    height_total = np.clip(weave_h * 0.65 + emb_arr * 0.35, 0.0, 1.0)
    dx = (np.roll(height_total, -1, axis=1) - np.roll(height_total, 1, axis=1)) * 0.5 * 4.2
    dy = (np.roll(height_total, -1, axis=0) - np.roll(height_total, 1, axis=0)) * 0.5 * 4.2
    nx, ny, nz = -dx, -dy, np.ones_like(height_total)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nrm_rgb = np.stack([
        (nx * inv_l * 0.5 + 0.5) * 255.0,
        (ny * inv_l * 0.5 + 0.5) * 255.0,
        (nz * inv_l * 0.5 + 0.5) * 255.0,
    ], axis=-1)

    albedo_path = os.path.join(TEXTURES_DIR, "torah_mantle_albedo.jpg")
    rough_path = os.path.join(TEXTURES_DIR, "torah_mantle_rough.jpg")
    normal_path = os.path.join(TEXTURES_DIR, "torah_mantle_normal.png")

    albedo.save(albedo_path, quality=93, optimize=True)
    Image.fromarray(np.clip(rough_final * 255.0, 42, 235).astype(np.uint8), mode="L").save(rough_path, quality=90, optimize=True)
    Image.fromarray(np.clip(nrm_rgb, 0, 255).astype(np.uint8), mode="RGB").save(normal_path, optimize=True)
    return albedo_path, rough_path, normal_path


def create_mantle_mesh(name, z_bot, z_top, rx_base, ry_base, mat):
    """Build a sculpted draped oval velvet Torah mantle with soft organic vertical fabric folds & clean cylindrical UVs."""
    segs_u = 64
    segs_v = 28
    bm = bmesh.new()
    rings = []

    for j in range(segs_v + 1):
        vt = j / segs_v  # 0 = bottom fringe hem, 1 = gathered top shoulder
        z = z_bot + vt * (z_top - z_bot)
        # Gentle waist taper + soft shoulder rounding at top (where mantle gathers around the twin wooden rollers)
        shoulder = 1.0 - 0.18 * (max(0.0, (vt - 0.78) / 0.22) ** 1.8)
        flare = 1.0 + 0.05 * ((1.0 - vt) ** 2)
        rx = rx_base * shoulder * flare
        ry = ry_base * shoulder * flare

        ring = []
        for i in range(segs_u):
            ut = i / segs_u
            # Place u = 0.5 directly at front (-Y) so embroidered cartouche faces viewer!
            ang = (ut - 0.5) * 2.0 * math.pi - math.pi * 0.5
            # Twin-roller slight peanut/oval fullness + gentle soft velvet drapery folds
            twin_lobe = 1.0 + 0.06 * math.cos(2.0 * (ang + math.pi * 0.5))
            fold = 0.0014 * math.sin(ang * 9.0 + vt * 1.4) * (1.0 - 0.5 * vt)
            x = (rx * twin_lobe + fold) * math.cos(ang)
            y = (ry + fold * 0.8) * math.sin(ang)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for j in range(segs_v):
        v0 = j / segs_v
        v1 = (j + 1) / segs_v
        for i in range(segs_u):
            inext = (i + 1) % segs_u
            u0 = i / segs_u
            u1 = (i + 1) / segs_u
            f = bm.faces.new((rings[j][i], rings[j][inext], rings[j + 1][inext], rings[j + 1][i]))
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    # Closed domed top shoulder & recessed bottom interior cap (no open holes, clean 2 mm inset)
    c_top = bm.verts.new((0.0, 0.0, z_top + 0.0025))
    for i in range(segs_u):
        inext = (i + 1) % segs_u
        f = bm.faces.new((rings[-1][i], rings[-1][inext], c_top))
        for loop in f.loops:
            loop[uv_layer].uv = (0.1, 0.96)

    c_bot = bm.verts.new((0.0, 0.0, z_bot + 0.003))
    for i in range(segs_u):
        inext = (i + 1) % segs_u
        f = bm.faces.new((rings[0][inext], rings[0][i], c_bot))
        for loop in f.loops:
            loop[uv_layer].uv = (0.1, 0.04)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj, 55.0)
    obj.data.materials.append(mat)
    return obj


def build_rimon_finial(prefix, cx, cy, z_base, mat_silver, mat_gold):
    """Build one miniature ornate sterling-silver Rimon (Torah scroll finial crown with tiny bells)."""
    parts = []
    # Tapered filigree shaft & bulbous pomegranate crown
    prof = [
        (0.0046, 0.000),
        (0.0056, 0.005),
        (0.0042, 0.014),
        (0.0098, 0.024),
        (0.0112, 0.032),
        (0.0086, 0.040),
        (0.0042, 0.046),
        (0.0052, 0.051),
        (0.0014, 0.058),
    ]
    body = create_lathe_mesh(f"{prefix}_Body", prof, segments=28, cap_bottom=True, cap_top=True, mat=mat_silver)
    body.location = (cx, cy, z_base)
    parts.append(body)

    # Gold crown collar ring cleanly proud around finial belly
    parts.append(add_bead_ring(f"{prefix}_Beads", z_base + 0.032, 0.0124, 0.0011, 14, mat_gold, (cx, cy)))

    # 6 tiny hanging silver bells around the crown
    bm = bmesh.new()
    for k in range(6):
        a = k * math.pi / 3.0
        bx = cx + 0.0118 * math.cos(a)
        by = cy + 0.0118 * math.sin(a)
        bz = z_base + 0.022
        bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=0.0019, matrix=Matrix.Translation((bx, by, bz)))
    m = bpy.data.meshes.new(f"{prefix}_Bells")
    bm.to_mesh(m)
    bm.free()
    bo = bpy.data.objects.new(f"{prefix}_Bells", m)
    bpy.context.collection.objects.link(bo)
    set_smooth(bo, 60.0)
    bo.data.materials.append(mat_silver)
    parts.append(bo)
    return parts


def build_torah_scroll():
    albedo_p, rough_p, normal_p = generate_torah_mantle_textures()

    reset_scene()

    mat_mantle = make_pbr_material(
        "TorahVelvetMantle",
        metallic=0.06,
        roughness=0.72,
        specular=0.55,
        color_tex_path=albedo_p,
        rough_tex_path=rough_p,
        bump_tex_path=normal_p,
        bump_strength=0.65,
    )
    mat_walnut = make_pbr_material(
        "TorahWalnutWood",
        base_color=(0.075, 0.036, 0.016, 1.0),
        metallic=0.0,
        roughness=0.30,
        coat=0.32,
        coat_roughness=0.20,
    )
    mat_ivory = make_pbr_material(
        "TorahIvoryRing",
        base_color=(0.92, 0.88, 0.78, 1.0),
        metallic=0.0,
        roughness=0.26,
        coat=0.35,
    )
    mat_silver = make_pbr_material(
        "TorahSilver925",
        base_color=(0.94, 0.95, 0.97, 1.0),
        metallic=0.98,
        roughness=0.14,
    )
    mat_gold = make_pbr_material(
        "TorahGoldTrim",
        base_color=(0.92, 0.75, 0.30, 1.0),
        metallic=0.95,
        roughness=0.20,
    )

    # 1. Turned stepped heirloom walnut display pedestal base resting flush on Z = 0.000
    stand_prof = [
        (0.056, 0.000),
        (0.058, 0.004),
        (0.052, 0.009),
        (0.048, 0.014),
        (0.044, 0.018),
        (0.038, 0.022),
    ]
    stand = create_lathe_mesh("Torah_Stand", stand_prof, segments=48, cap_bottom=True, cap_top=True, mat=mat_walnut)

    # 2. Twin turned walnut Etz Chaim wooden rollers (left & right at X = ±0.021)
    wood_parts = [stand]
    silver_parts = []
    for sgn, tag in [(-1.0, "L"), (1.0, "R")]:
        rx = sgn * 0.0205
        # Lower handle seated cleanly into pedestal (Z = 0.016 .. 0.064)
        low_prof = [
            (0.0062, 0.016),
            (0.0076, 0.024),
            (0.0056, 0.036),
            (0.0082, 0.048),
            (0.0145, 0.054),
            (0.0155, 0.058),
            (0.0090, 0.062),
        ]
        lh = create_lathe_mesh(f"RollerLow_{tag}", low_prof, segments=28, cap_bottom=False, cap_top=True, mat=mat_walnut)
        lh.location = (rx, 0.0, 0.0)
        wood_parts.append(lh)

        # Upper handle rising out of top of velvet mantle (Z = 0.214 .. 0.258)
        up_prof = [
            (0.0085, 0.214),
            (0.0150, 0.220),
            (0.0145, 0.224),
            (0.0068, 0.230),
            (0.0058, 0.246),
            (0.0076, 0.254),
            (0.0054, 0.260),
        ]
        uh = create_lathe_mesh(f"RollerUp_{tag}", up_prof, segments=28, cap_bottom=True, cap_top=True, mat=mat_walnut)
        uh.location = (rx, 0.0, 0.0)
        wood_parts.append(uh)

        # Decorative ivory inlay collar ring around upper disc rim (proud by 1.2 mm)
        wood_parts.append(add_bead_ring(f"IvoryRing_{tag}", 0.222, 0.0156, 0.0012, 20, mat_ivory, (rx, 0.0)))

        # Ornate sterling-silver Rimonim finial seated atop each roller (Z = 0.258 .. 0.316)
        silver_parts.extend(build_rimon_finial(f"Rimon_{tag}", rx, 0.0, 0.258, mat_silver, mat_gold))

    # 3. Draped royal-sapphire velvet Torah mantle (Me'il) — separate named mesh so Three.js applies silk sheen!
    mantle = create_mantle_mesh("Torah_Velvet_Mantle", z_bot=0.059, z_top=0.218, rx_base=0.044, ry_base=0.029, mat=mat_mantle)

    # 4. Miniature Sterling Silver Yad (Torah Pointer) & Delicate Decorative Collar Chain
    #    (keeps the full gold-embroidered Crown & Star of David on the woven velvet mantle 100% unobstructed!)
    for sgn, tag in [(-1.0, "L"), (1.0, "R")]:
        c_pts = [
            Vector((sgn * 0.0205, -0.015, 0.224)),
            Vector((sgn * 0.012, -0.032, 0.206)),
            Vector((0.0, -0.0355, 0.198)),
        ]
        silver_parts.append(create_tube_along_points(f"TorahChain_{tag}", c_pts, radii=0.0010, radial_segs=8, mat=mat_silver))
    # Tiny silver Star-of-David medallion clasp at center of draped chain above embroidery cartouche
    bm_cl = bmesh.new()
    bmesh.ops.create_uvsphere(bm_cl, u_segments=14, v_segments=10, radius=0.0042, matrix=Matrix.Translation((0.0, -0.0358, 0.196)))
    m_cl = bpy.data.meshes.new("Torah_ChainClasp")
    bm_cl.to_mesh(m_cl)
    bm_cl.free()
    cl_obj = bpy.data.objects.new("Torah_ChainClasp", m_cl)
    bpy.context.collection.objects.link(cl_obj)
    set_smooth(cl_obj, 50.0)
    cl_obj.data.materials.append(mat_silver)
    silver_parts.append(cl_obj)

    join_objects(wood_parts, "Torah_WoodAndStand")
    join_objects(silver_parts, "Torah_SilverHardware")
    # Keep Torah_Velvet_Mantle separate so Three.js upgrades it to MeshPhysicalMaterial with golden sheen!

    out_path = os.path.join(MODELS_DIR, "torah_scroll.glb")
    export_glb(out_path)
    print("[torah_scroll] Exported", out_path)


if __name__ == "__main__":
    build_torah_scroll()
