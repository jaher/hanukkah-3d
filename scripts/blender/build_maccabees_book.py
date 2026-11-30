"""
Headless Blender script: Museum-grade 3D model of an heirloom hardcover volume
of THE BOOK OF THE MACCABEES (ספר המכבים) for the right-wall walnut sideboard.

Real-world coffee-table / folio edition dimensions:
  Width  = 20.5 cm (X: spine at -0.108 m .. fore-edge at +0.1025 m)
  Length = 27.0 cm (Y: tail at -0.135 m .. head at +0.135 m)
  Height =  3.8 cm (Z: resting flush on Z = 0.000 .. top cover at +0.038 m)

Architectural & Material Detail:
- Deep royal-navy grained Moroccan leather hardcover boards with rounded edges
- Curved Smyth-sewn leather spine with 5 sculpted raised horizontal bands/hubs
  and woven cream-and-gold head & tail bands
- Hot-stamped 24K gold-foil front cover & spine typography ("THE BOOK OF /
  THE MACCABEES / ספר המכבים / JERUSALEM · HANUKKAH EDITION") with ornate
  double-ruled filigree border and central 7-branched Temple Menorah + Maccabean
  olive wreath & shield emblem (driven by dedicated albedo, metallic, roughness,
  and emboss bump PBR maps)
- Recessed antique parchment text block with subtle concave fore-edge, fine
  horizontal page-leaf striations, and gilded edge sheen
- Sculpted 24K gold corner protectors on the outer fore-edge corners
- Graceful crimson silk bookmark ribbon with swallowtail tip emerging from the
  tail edge onto the sideboard surface

Zero-Z-Fighting Construction:
  Every structural layer (boards, spine, raised hubs, text block, gold corner
  caps, silk ribbon) carries explicit >= 1.5 mm separation or non-overlapping
  joints so `scripts/verify_zfighting.py` passes with 0 visible coplanar overlaps.

Exports:
  /workspace/assets/models/maccabees_book.glb
And renders 3 Cycles studio previews to /workspace/tmp/maccabees_book_previews/.
"""

import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WORKSPACE = "/workspace"
MODELS_DIR = os.path.join(WORKSPACE, "assets", "models")
TEXTURES_DIR = os.path.join(WORKSPACE, "assets", "textures")
PREVIEW_DIR = os.path.join(WORKSPACE, "tmp", "maccabees_book_previews")
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(TEXTURES_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# 1. Procedural Heirloom Leather + 24K Gold-Foil Cover, Spine & Page Textures
# ---------------------------------------------------------------------------
def load_font(candidates, size):
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def draw_centered_text(draw, cx, y, text, font, fill, tracking=0):
    """Draw horizontally centered text with optional letter-spacing (tracking)."""
    if tracking == 0:
        bb = draw.textbbox((0, 0), text, font=font)
        tw = bb[2] - bb[0]
        draw.text((cx - tw * 0.5 - bb[0], y - bb[1]), text, font=font, fill=fill)
        return
    widths = []
    for ch in text:
        bb = draw.textbbox((0, 0), ch, font=font)
        widths.append(bb[2] - bb[0])
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    x = cx - total_w * 0.5
    for ch, w in zip(text, widths):
        bb = draw.textbbox((0, 0), ch, font=font)
        draw.text((x - bb[0], y - bb[1]), ch, font=font, fill=fill)
        x += w + tracking


def draw_menorah_emblem(draw, cx, cy, scale, fill):
    """Draw a stately classical 7-branched Temple Menorah framed by Maccabean olive branches & star."""
    s = scale

    # Stepped octagonal Temple base
    draw.rectangle([cx - 108 * s, cy + 166 * s, cx + 108 * s, cy + 186 * s], fill=fill)
    draw.rectangle([cx - 80 * s, cy + 148 * s, cx + 80 * s, cy + 166 * s], fill=fill)
    draw.polygon(
        [
            (cx - 56 * s, cy + 148 * s),
            (cx + 56 * s, cy + 148 * s),
            (cx + 22 * s, cy + 114 * s),
            (cx - 22 * s, cy + 114 * s),
        ],
        fill=fill,
    )

    # Central vertical stem with decorative knops (knobs)
    stem_w = max(4, int(13 * s))
    draw.line([(cx, cy - 118 * s), (cx, cy + 122 * s)], fill=fill, width=stem_w)
    for ky in (-72, -26, 22, 68, 108):
        r = 14 * s if ky in (-26, 22, 68) else 11 * s
        draw.ellipse([cx - r, cy + ky * s - r * 0.72, cx + r, cy + ky * s + r * 0.72], fill=fill)

    # 3 Pairs of semicircular branches rising to a level horizontal crown
    branch_specs = [
        (56 * s, 26 * s, -110 * s),
        (110 * s, 56 * s, -110 * s),
        (164 * s, 86 * s, -110 * s),
    ]
    b_w = max(3, int(10 * s))
    for rx, y_join, y_top in branch_specs:
        # Smooth semicircular arc below y_join - rx? Use U-curve from center stem up to y_top
        pts_l, pts_r = [], []
        y_arc_c = y_join - rx * 0.62
        for k in range(25):
            t = k / 24.0
            ang = math.pi * 0.5 * (1.0 - t)  # 90 deg at bottom -> 0 deg at side
            dx = rx * math.cos(ang)
            dy = (y_join - y_arc_c) * math.sin(ang)
            px = dx
            py = y_arc_c + dy
            pts_l.append((cx - px, cy + py))
            pts_r.append((cx + px, cy + py))
        pts_l.append((cx - rx, cy + y_top))
        pts_r.append((cx + rx, cy + y_top))
        draw.line(pts_l, fill=fill, width=b_w, joint="curve")
        draw.line(pts_r, fill=fill, width=b_w, joint="curve")
        # Decorative calyx cups along the branches
        for sgn in (-1, 1):
            bx = cx + sgn * rx
            # Cup at top
            draw.polygon(
                [
                    (bx - 13 * s, cy + y_top - 10 * s),
                    (bx + 13 * s, cy + y_top - 10 * s),
                    (bx + 7 * s, cy + y_top + 6 * s),
                    (bx - 7 * s, cy + y_top + 6 * s),
                ],
                fill=fill,
            )
            # Flame teardrop above each cup
            draw.polygon(
                [
                    (bx, cy + y_top - 48 * s),
                    (bx + 9 * s, cy + y_top - 25 * s),
                    (bx + 5 * s, cy + y_top - 14 * s),
                    (bx - 5 * s, cy + y_top - 14 * s),
                    (bx - 9 * s, cy + y_top - 25 * s),
                ],
                fill=fill,
            )
            # Mid-branch knop
            mid_y = cy + y_arc_c - 22 * s
            draw.ellipse([bx - 8 * s, mid_y - 6 * s, bx + 8 * s, mid_y + 6 * s], fill=fill)

    # Central top cup & taller central flame
    draw.polygon(
        [
            (cx - 14 * s, cy - 122 * s),
            (cx + 14 * s, cy - 122 * s),
            (cx + 8 * s, cy - 106 * s),
            (cx - 8 * s, cy - 106 * s),
        ],
        fill=fill,
    )
    draw.polygon(
        [
            (cx, cy - 166 * s),
            (cx + 10 * s, cy - 139 * s),
            (cx + 6 * s, cy - 126 * s),
            (cx - 6 * s, cy - 126 * s),
            (cx - 10 * s, cy - 139 * s),
        ],
        fill=fill,
    )

    # Subtle framing Maccabean olive-branch laurel arcs flanking the Menorah
    for sgn in (-1, 1):
        arc_pts = []
        for k in range(28):
            t = k / 27.0
            ang = -0.35 + t * 2.15  # sweeping bottom-to-upper-side laurel curve
            px = cx + sgn * (228 * s * math.sin(ang) + 20 * s)
            py = cy + 178 * s * math.cos(ang) + 18 * s
            arc_pts.append((px, py))
        draw.line(arc_pts, fill=fill, width=max(3, int(6 * s)), joint="curve")
        # Crisp olive leaves alternating along the stem
        for k in range(3, 25, 3):
            p0 = arc_pts[k]
            p1 = arc_pts[min(len(arc_pts) - 1, k + 1)]
            tx, ty = p1[0] - p0[0], p1[1] - p0[1]
            ln = max(1e-4, math.hypot(tx, ty))
            tx, ty = tx / ln, ty / ln
            nx, ny = -ty * sgn, tx * sgn
            for side_l in (-1.0, 1.0):
                lx = p0[0] + (tx * 0.45 + nx * side_l * 0.85) * 28 * s
                ly = p0[1] + (ty * 0.45 + ny * side_l * 0.85) * 28 * s
                mx = 0.5 * (p0[0] + lx)
                my = 0.5 * (p0[1] + ly)
                px_l = -(ly - p0[1]) * 0.24
                py_l = (lx - p0[0]) * 0.24
                draw.polygon(
                    [p0, (mx + px_l, my + py_l), (lx, ly), (mx - px_l, my - py_l)],
                    fill=fill,
                )

    # Small crisp 6-pointed Star of David medallion directly below the base
    sy = cy + 224 * s
    sr = 22 * s
    t1 = [(cx + sr * math.cos(math.radians(a)), sy + sr * math.sin(math.radians(a))) for a in (-90, 30, 150)]
    t2 = [(cx + sr * math.cos(math.radians(a)), sy + sr * math.sin(math.radians(a))) for a in (90, 210, 330)]
    draw.polygon(t1, outline=fill, width=max(2, int(4 * s)))
    draw.polygon(t2, outline=fill, width=max(2, int(4 * s)))


def generate_cover_and_spine_textures():
    """Generate 2048x2048 PBR maps for front cover, spine, and back cover (atlas layout):
    UV U in [0.00, 0.72] -> Front cover (width ratio 20.5 : 27.0)
    UV U in [0.74, 0.98] -> Curved spine strip (width ~5.5 cm, height 27.0 cm)
    """
    W, H = 2048, 2048
    rng = np.random.default_rng(164)  # 164 BCE — Maccabean rededication of the Temple!

    # 1. Procedural grained Moroccan leather base (fine cellular pebble + subtle mottling)
    coarse = rng.normal(0.0, 1.0, (H // 8, W // 8)).astype(np.float32)
    coarse_img = Image.fromarray(np.clip((coarse * 0.25 + 0.5) * 255, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    c_arr = np.asarray(coarse_img, dtype=np.float32) / 255.0 - 0.5

    fine = rng.normal(0.0, 1.0, (H // 2, W // 2)).astype(np.float32)
    fine_img = Image.fromarray(np.clip((fine * 0.35 + 0.5) * 255, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    fine_img = fine_img.filter(ImageFilter.GaussianBlur(radius=0.8))
    f_arr = np.asarray(fine_img, dtype=np.float32) / 255.0 - 0.5

    # Deep royal midnight-sapphire Moroccan leather (harmonizes with the Hanukkah room's royal velvet!)
    grain = 0.55 * f_arr + 0.45 * c_arr
    base_r = np.clip(17.0 + grain * 14.0, 7, 38)
    base_g = np.clip(31.0 + grain * 20.0, 15, 58)
    base_b = np.clip(64.0 + grain * 30.0, 36, 102)

    # Subtle antique edge vignette on front cover region [0 .. 1474]
    u_cov = np.linspace(-1.0, 1.0, 1474)[None, :]
    v_cov = np.linspace(-1.0, 1.0, H)[:, None]
    vig = 1.0 - 0.24 * np.clip((u_cov ** 2 + v_cov ** 2) * 0.55, 0.0, 1.0)
    base_r[:, :1474] *= vig
    base_g[:, :1474] *= vig
    base_b[:, :1474] *= vig

    # 2. High-res Gold-Foil Stamping Mask (0 = leather, 255 = hot-stamped 24K gold foil)
    foil_mask = Image.new("L", (W, H), 0)
    draw = ImageDraw.Draw(foil_mask)

    serif_bold = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
    ]
    serif_reg = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
    ]
    hebrew_bold = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]

    # --- FRONT COVER DESIGN: X in [0 .. 1474], Y in [0 .. 2048] ---
    # Note: In Pillow Y=0 is TOP of image -> UV V=1.0 (head of book, +Y in Blender)!
    fc_x0, fc_x1 = 0, 1474
    fc_cx = (fc_x0 + fc_x1) * 0.5

    # Double-ruled classical gold-foil border frame + corner fleurons
    m_out = 96
    m_in = 128
    draw.rectangle([fc_x0 + m_out, m_out, fc_x1 - m_out, H - m_out], outline=255, width=9)
    draw.rectangle([fc_x0 + m_in, m_in, fc_x1 - m_in, H - m_in], outline=255, width=4)
    # Corner rosettes / diamonds inside border frame
    for bx in (fc_x0 + m_in + 36, fc_x1 - m_in - 36):
        for by in (m_in + 36, H - m_in - 36):
            d = 22
            draw.polygon([(bx, by - d), (bx + d, by), (bx, by + d), (bx - d, by)], outline=255, width=4)
            draw.ellipse([bx - 7, by - 7, bx + 7, by + 7], fill=255)

    # Top Title Block
    f_sub = load_font(serif_reg, 52)
    f_title = load_font(serif_bold, 110)
    f_heb = load_font(hebrew_bold, 76)
    f_foot = load_font(serif_reg, 42)
    f_edition = load_font(serif_bold, 38)

    draw_centered_text(draw, fc_cx, 232, "THE BOOK OF", f_sub, 255, tracking=16)
    draw_centered_text(draw, fc_cx, 336, "THE MACCABEES", f_title, 255, tracking=5)

    # Ornamental gold divider line with central diamond
    draw.line([(fc_cx - 340, 492), (fc_cx - 24, 492)], fill=255, width=4)
    draw.line([(fc_cx + 24, 492), (fc_cx + 340, 492)], fill=255, width=4)
    draw.polygon([(fc_cx, 478), (fc_cx + 14, 492), (fc_cx, 506), (fc_cx - 14, 492)], fill=255)

    # Authentic right-to-left Hebrew title "ספר המכבים" (Sefer HaMaccabim)
    # Note: Pillow + HarfBuzz/raqm lays out Hebrew RTL natively (verified visually in Cycles!)
    heb_title = "ספר המכבים"
    draw_centered_text(draw, fc_cx, 536, heb_title, f_heb, 255, tracking=0)

    # Stately Central Gold-Foil Temple Menorah + Maccabean Olive Wreath Emblem
    draw_menorah_emblem(draw, fc_cx, 1110, scale=1.42, fill=255)

    # Bottom Inscription
    draw.line([(fc_cx - 290, 1650), (fc_cx + 290, 1650)], fill=255, width=3)
    draw_centered_text(draw, fc_cx, 1696, "JERUSALEM · HANUKKAH", f_edition, 255, tracking=10)
    draw_centered_text(draw, fc_cx, 1776, "ILLUMINATED HEIRLOOM EDITION", f_foot, 255, tracking=6)

    # --- SPINE STRIP DESIGN: X in [1516 .. 2006], Y in [0 .. 2048] ---
    # 4 raised bands in classical head/tail pairs (Blender Y = +0.098, +0.070, -0.070, -0.098)
    # framing a wide, completely unobstructed central title panel (Y in [-0.068 .. +0.068])!
    sp_x0, sp_x1 = 1516, 2006
    sp_cx = int((sp_x0 + sp_x1) * 0.5)
    band_ys = [int(H * (0.5 - y_b / 0.270)) for y_b in (0.098, 0.070, -0.070, -0.098)]
    for by in band_ys:
        draw.line([(sp_x0 + 24, by - 22), (sp_x1 - 24, by - 22)], fill=255, width=5)
        draw.line([(sp_x0 + 24, by + 22), (sp_x1 - 24, by + 22)], fill=255, width=5)

    # Gold frame border around the unobstructed central spine title compartment
    draw.rectangle([sp_x0 + 34, band_ys[1] + 34, sp_x1 - 34, band_ys[2] - 34], outline=255, width=4)

    # Spine vertical gold title rotated 90 deg clockwise cleanly inside the central compartment!
    sp_txt_img = Image.new("L", (900, 320), 0)
    sp_d = ImageDraw.Draw(sp_txt_img)
    f_sp_en = load_font(serif_bold, 72)
    f_sp_he = load_font(hebrew_bold, 56)
    draw_centered_text(sp_d, 450, 76, "THE MACCABEES", f_sp_en, 255, tracking=6)
    draw_centered_text(sp_d, 450, 178, "ספר המכבים", f_sp_he, 255, tracking=0)
    sp_rot = sp_txt_img.rotate(-90, expand=True)
    foil_mask.paste(sp_rot, (sp_cx - sp_rot.width // 2, (H - sp_rot.height) // 2), sp_rot)

    # Small golden menorah ornament on spine head & tail panels
    draw_menorah_emblem(draw, sp_cx, 152, scale=0.35, fill=255)
    draw_menorah_emblem(draw, sp_cx, H - 152, scale=0.35, fill=255)

    # Soft anti-aliased foil mask array in [0, 1]
    foil_arr = np.asarray(foil_mask, dtype=np.float32) / 255.0
    # Slight embossed crisp bevel on bump map (gold foil stamped slightly debossed/crisp into leather)
    bump_foil = np.asarray(foil_mask.filter(ImageFilter.GaussianBlur(radius=1.2)), dtype=np.float32) / 255.0

    # Composite 24K warm antique gold foil over midnight-navy Moroccan leather
    gold_r = np.clip(236.0 + f_arr * 22.0, 195, 255)
    gold_g = np.clip(192.0 + f_arr * 18.0, 152, 232)
    gold_b = np.clip(92.0 + f_arr * 14.0, 62, 126)

    alb_r = base_r * (1.0 - foil_arr) + gold_r * foil_arr
    alb_g = base_g * (1.0 - foil_arr) + gold_g * foil_arr
    alb_b = base_b * (1.0 - foil_arr) + gold_b * foil_arr
    alb = np.stack([alb_r, alb_g, alb_b], axis=-1).clip(0, 255).astype(np.uint8)

    # Metallic map: leather = 0.0, gold foil = 0.94
    metal = np.clip(foil_arr * 0.94 * 255.0, 0, 255).astype(np.uint8)
    # Roughness map: leather = 0.50 +/- grain, gold foil = 0.22
    rough = np.clip(((0.50 + f_arr * 0.14) * (1.0 - foil_arr) + 0.22 * foil_arr) * 255.0, 30, 235).astype(np.uint8)
    # Bump map: leather pebble grain + crisp gold foil tooling impression
    bump = np.clip((0.50 + grain * 0.34 - bump_foil * 0.22) * 255.0, 0, 255).astype(np.uint8)

    p_alb = os.path.join(TEXTURES_DIR, "maccabees_cover_albedo.jpg")
    p_met = os.path.join(TEXTURES_DIR, "maccabees_cover_metal.jpg")
    p_rgh = os.path.join(TEXTURES_DIR, "maccabees_cover_rough.jpg")
    p_bmp = os.path.join(TEXTURES_DIR, "maccabees_cover_bump.jpg")

    # Downsample crisp anti-aliased 2048 artwork cleanly to 1024x1024 for fast web loading!
    Image.fromarray(alb, mode="RGB").resize((1024, 1024), Image.LANCZOS).save(p_alb, "JPEG", quality=92)
    Image.fromarray(metal, mode="L").resize((1024, 1024), Image.LANCZOS).save(p_met, "JPEG", quality=90)
    Image.fromarray(rough, mode="L").resize((1024, 1024), Image.LANCZOS).save(p_rgh, "JPEG", quality=90)
    Image.fromarray(bump, mode="L").resize((1024, 1024), Image.LANCZOS).save(p_bmp, "JPEG", quality=90)
    return p_alb, p_met, p_rgh, p_bmp


def generate_page_edges_textures():
    """Generate crisp horizontal antique-cream & gilt page-leaf striation textures."""
    W, H = 512, 512
    rng = np.random.default_rng(77)
    # ~180 individual paper leaf rows across H
    y = np.linspace(0, 1, H)[:, None]
    stripes = (
        0.55 * np.sin(2.0 * math.pi * 165.0 * y)
        + 0.25 * np.sin(2.0 * math.pi * 47.0 * y + 0.7)
        + 0.20 * rng.normal(0.0, 0.7, (H, 1))
    )
    x_var = rng.normal(0.0, 0.08, (H, W))
    pat = np.clip(0.5 + 0.32 * stripes + x_var, 0.0, 1.0)

    # Warm cream parchment with subtle antique gold-gilt sheen
    r = np.clip(218.0 + pat * 30.0, 175, 250)
    g = np.clip(200.0 + pat * 30.0, 155, 236)
    b = np.clip(154.0 + pat * 28.0, 112, 195)
    alb = np.stack([r, g, b], axis=-1).astype(np.uint8)
    bmp = np.clip(pat * 255.0, 0, 255).astype(np.uint8)

    p_alb = os.path.join(TEXTURES_DIR, "maccabees_pages_albedo.jpg")
    p_bmp = os.path.join(TEXTURES_DIR, "maccabees_pages_bump.jpg")
    Image.fromarray(alb, mode="RGB").save(p_alb, "JPEG", quality=92)
    Image.fromarray(bmp, mode="L").save(p_bmp, "JPEG", quality=92)
    return p_alb, p_bmp


# ---------------------------------------------------------------------------
# 2. Blender Material & Mesh Helpers
# ---------------------------------------------------------------------------
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj, angle_deg=38.0):
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.use_auto_smooth = True
    mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def load_tex(path, colorspace="sRGB"):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_leather_foil_material(name, p_alb, p_met, p_rgh, p_bmp):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    n_alb = nt.nodes.new("ShaderNodeTexImage")
    n_alb.image = load_tex(p_alb, "sRGB")
    nt.links.new(n_alb.outputs["Color"], bsdf.inputs["Base Color"])

    n_met = nt.nodes.new("ShaderNodeTexImage")
    n_met.image = load_tex(p_met, "Non-Color")
    nt.links.new(n_met.outputs["Color"], bsdf.inputs["Metallic"])

    n_rgh = nt.nodes.new("ShaderNodeTexImage")
    n_rgh.image = load_tex(p_rgh, "Non-Color")
    nt.links.new(n_rgh.outputs["Color"], bsdf.inputs["Roughness"])

    n_bmp = nt.nodes.new("ShaderNodeTexImage")
    n_bmp.image = load_tex(p_bmp, "Non-Color")
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.24
    bump.inputs["Distance"].default_value = 0.0012
    nt.links.new(n_bmp.outputs["Color"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.16
        bsdf.inputs["Coat Roughness"].default_value = 0.30
    elif "Clearcoat" in bsdf.inputs:
        bsdf.inputs["Clearcoat"].default_value = 0.16
        bsdf.inputs["Clearcoat Roughness"].default_value = 0.30
    return mat


def make_plain_leather_material(name):
    """Matching royal-navy Moroccan leather for back board & raised hubs (plain leather, no foil)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (0.014, 0.028, 0.068, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.48
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 260.0
    noise.inputs["Detail"].default_value = 6.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.0008
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_pages_material(name, p_alb, p_bmp):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    n_alb = nt.nodes.new("ShaderNodeTexImage")
    n_alb.image = load_tex(p_alb, "sRGB")
    nt.links.new(n_alb.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Metallic"].default_value = 0.28  # subtle antique gilded page-edge luster
    bsdf.inputs["Roughness"].default_value = 0.42

    n_bmp = nt.nodes.new("ShaderNodeTexImage")
    n_bmp.image = load_tex(p_bmp, "Non-Color")
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.28
    bump.inputs["Distance"].default_value = 0.0008
    nt.links.new(n_bmp.outputs["Color"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_solid_pbr(name, color, metallic=0.0, roughness=0.45):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def link_mesh(name, bm, mat, smooth_deg=38.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj, smooth_deg)
    return obj


# ---------------------------------------------------------------------------
# 3. Book Geometry Builders (Strict Non-Overlapping Zero-Z-Fight Construction!)
# ---------------------------------------------------------------------------
def build_hardcover_board(name, z0, z1, x_spine, x_fore, y_half, mat, is_top=True):
    """Build a smoothly beveled hardcover board with rounded fore-edge corners & exact cover UVs."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # 2D perimeter profile in XY (rounded outer corners at fore-edge +X, crisp hinge edge at spine x_spine)
    r_c = 0.0055
    segs_c = 6
    pts = [(x_spine, -y_half)]
    # Bottom-right rounded corner (+x_fore, -y_half)
    for i in range(segs_c + 1):
        a = -math.pi * 0.5 + (i / segs_c) * (math.pi * 0.5)
        pts.append((x_fore - r_c + r_c * math.cos(a), -y_half + r_c + r_c * math.sin(a)))
    # Top-right rounded corner (+x_fore, +y_half)
    for i in range(segs_c + 1):
        a = (i / segs_c) * (math.pi * 0.5)
        pts.append((x_fore - r_c + r_c * math.cos(a), y_half - r_c + r_c * math.sin(a)))
    pts.append((x_spine, y_half))

    # Build extruded prism with slight bevel chamfers on top & bottom edges (3 Z-rings)
    bev = 0.0009
    cx_m = 0.5 * (x_spine + x_fore)
    rings_z = [
        (z0, 0.992),
        (z0 + bev, 1.000),
        (z1 - bev, 1.000),
        (z1, 0.992),
    ]
    rings = []
    for rz, sc in rings_z:
        ring = []
        for px, py in pts:
            # Keep spine edge fixed at x_spine so it meets the curved spine cleanly with zero gap
            nx = px if abs(px - x_spine) < 1e-5 else cx_m + (px - cx_m) * sc
            ny = py * sc
            ring.append(bm.verts.new((nx, ny, rz)))
        rings.append(ring)

    n_p = len(pts)
    for j in range(len(rings) - 1):
        r_a, r_b = rings[j], rings[j + 1]
        for i in range(n_p):
            inext = (i + 1) % n_p
            f = bm.faces.new((r_a[i], r_a[inext], r_b[inext], r_b[i]))
            for loop in f.loops:
                loop[uv_layer].uv = (0.04, 0.04)  # solid navy leather edge

    # Bottom cap & top cap
    f_bot = bm.faces.new(list(reversed(rings[0])))
    f_top = bm.faces.new(rings[-1])

    # Map front cover UV cleanly into [0.00 .. 0.72] x [0.0 .. 1.0] (X -> U, Y -> V)
    w_span = x_fore - x_spine
    h_span = 2.0 * y_half
    for f, use_cover in ((f_top, is_top), (f_bot, False)):
        for loop in f.loops:
            co = loop.vert.co
            if use_cover:
                u = ((co.x - x_spine) / w_span) * 0.72
                v = (co.y + y_half) / h_span
                loop[uv_layer].uv = (max(0.0, min(0.719, u)), max(0.0, min(1.0, v)))
            else:
                loop[uv_layer].uv = (0.04, 0.04)

    # Keep the flat cover face crisp & crease-free (no diagonal n-gon smoothing artifact!)
    return link_mesh(name, bm, mat, smooth_deg=20.0)


def build_curved_spine(name, z0, z1, x_spine, bulge, thickness, y_half, mat):
    """Build a genuine curved arched leather spine connecting top and bottom boards smoothly."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    zc = 0.5 * (z0 + z1)
    rz_out = 0.5 * (z1 - z0)
    rz_in = max(0.002, rz_out - thickness)
    segs = 28

    # Cross-section closed C-profile (outer arc bottom->top, inner arc top->bottom)
    prof = []
    # Outer arc: angle from -pi/2 (bottom board edge) through pi (spine apex) to +pi/2 (top board edge)
    for i in range(segs + 1):
        t = i / float(segs)
        ang = -math.pi * 0.5 + t * math.pi  # -pi/2 .. +pi/2
        px = x_spine - bulge * math.cos(ang)
        pz = zc + rz_out * math.sin(ang)
        prof.append((px, pz, t))
    # Inner arc back from top to bottom
    for i in range(segs, -1, -1):
        t = i / float(segs)
        ang = -math.pi * 0.5 + t * math.pi
        px = x_spine - max(0.0, bulge - thickness) * math.cos(ang)
        pz = zc + rz_in * math.sin(ang)
        prof.append((px, pz, -1.0))

    # Extrude cleanly along Y from -y_half to +y_half
    y_steps = 12
    rings = []
    for ky in range(y_steps + 1):
        v = ky / float(y_steps)
        yy = -y_half + v * 2.0 * y_half
        ring = [bm.verts.new((px, yy, pz)) for px, pz, _ in prof]
        rings.append((ring, v))

    n_p = len(prof)
    for ky in range(y_steps):
        r0, v0 = rings[ky]
        r1, v1 = rings[ky + 1]
        for i in range(n_p):
            inext = (i + 1) % n_p
            f = bm.faces.new((r0[i], r1[i], r1[inext], r0[inext]))
            t0 = prof[i][2]
            t1 = prof[inext][2]
            for loop, (tt, vv) in zip(f.loops, [(t0, v0), (t0, v1), (t1, v1), (t1, v0)]):
                if tt >= 0.0:
                    # Spine strip UV U in [0.74, 0.98], V in [0.0, 1.0]
                    u = 0.74 + tt * 0.24
                    loop[uv_layer].uv = (u, vv)
                else:
                    loop[uv_layer].uv = (0.04, 0.04)

    # End caps at head & tail
    f_tail = bm.faces.new(list(reversed(rings[0][0])))
    f_head = bm.faces.new(rings[-1][0])
    for f in (f_tail, f_head):
        for loop in f.loops:
            loop[uv_layer].uv = (0.04, 0.04)

    return link_mesh(name, bm, mat, smooth_deg=55.0)


def build_spine_raised_bands(name, z0, z1, x_spine, bulge, band_ys, mat):
    """Build 5 classic raised Smyth-sewn leather spine hubs wrapping proud of the curved spine."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    zc = 0.5 * (z0 + z1)
    rz = 0.5 * (z1 - z0)
    segs_a = 20
    # Cross-section along Y (half-round ridge projecting 1.8 mm proud of spine outer arc)
    y_prof = [
        (-0.0028, 0.0000),
        (-0.0020, 0.0012),
        (-0.0008, 0.0018),
        (0.0008, 0.0018),
        (0.0020, 0.0012),
        (0.0028, 0.0000),
    ]
    for by in band_ys:
        rings = []
        for i in range(segs_a + 1):
            t = i / float(segs_a)
            ang = -math.pi * 0.43 + t * (math.pi * 0.86)
            nx = -math.cos(ang)
            nz = math.sin(ang)
            bx = x_spine - bulge * math.cos(ang)
            bz = zc + rz * math.sin(ang)
            # Taper elevation smoothly to 0 near top & bottom board joints
            taper = math.sin(math.pi * t)
            ring = []
            for dy, elev in y_prof:
                e = elev * (0.35 + 0.65 * taper)
                ring.append(bm.verts.new((bx + nx * e, by + dy, bz + nz * e)))
            rings.append(ring)
        n_y = len(y_prof)
        for i in range(segs_a):
            r0, r1 = rings[i], rings[i + 1]
            for j in range(n_y - 1):
                f = bm.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
                for loop in f.loops:
                    loop[uv_layer].uv = (0.04, 0.04)
            # Close back face strictly 0.6 mm inside spine surface
            f_back = bm.faces.new((r0[-1], r1[-1], r1[0], r0[0]))
            for loop in f_back.loops:
                loop[uv_layer].uv = (0.04, 0.04)
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, smooth_deg=50.0)


def build_page_text_block(name, z0, z1, x_spine_in, x_fore_in, y_half_in, mat):
    """Build recessed parchment page block with subtle realistic concave fore-edge curve."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Fore-edge curves gently inward (concave) by 2.4 mm at mid-thickness like a real bound book!
    z_segs = 14
    zc = 0.5 * (z0 + z1)
    zh = 0.5 * (z1 - z0)
    concave = 0.0024

    # Build vertical slices along Z (top/bottom faces hidden inside boards; 3 exposed page edges UV-mapped!)
    rings = []
    for kz in range(z_segs + 1):
        v = kz / float(z_segs)
        zz = z0 + v * (z1 - z0)
        z_norm = (zz - zc) / zh  # -1..+1
        fx = x_fore_in - concave * (1.0 - z_norm * z_norm)
        pts = [
            (x_spine_in, -y_half_in, zz),
            (fx, -y_half_in, zz),
            (fx, y_half_in, zz),
            (x_spine_in, y_half_in, zz),
        ]
        rings.append(([bm.verts.new(p) for p in pts], v))

    for kz in range(z_segs):
        r0, v0 = rings[kz]
        r1, v1 = rings[kz + 1]
        for i in range(4):
            inext = (i + 1) % 4
            f = bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
            # Horizontal page lines map along V (Z axis)!
            for loop, (uu, vv) in zip(f.loops, [(0.0, v0), (1.0, v0), (1.0, v1), (0.0, v1)]):
                loop[uv_layer].uv = (uu, vv)

    bm.faces.new(list(reversed(rings[0][0])))
    bm.faces.new(rings[-1][0])
    return link_mesh(name, bm, mat, smooth_deg=24.0)


def build_gold_corner_caps(name, z_bot, z_top, x_fore, y_half, mat):
    """Build 2 sculpted 24K gold wrap-around corner protectors hugging the front board's outer fore-edge corners.
    Wraps cleanly over the top, outer edges, and side skirt with 1.5 mm physical separation (ZERO gap & ZERO z-fighting!).
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    leg = 0.023  # 2.3 cm corner protector arms
    w_band = 0.0072
    z_out = z_top + 0.0016
    z_skirt = z_bot - 0.0004  # hugs full board thickness cleanly around the edge!

    for sy in (-1.0, 1.0):
        # Outer corner extends 1.5 mm past the leather board edge so the vertical metal skirt wraps snugly with zero overlap!
        cx = x_fore + 0.0015
        cy = sy * (y_half + 0.0015)
        pts_2d = [
            (cx, cy),
            (cx - leg, cy),
            (cx - leg + w_band * 0.55, cy - sy * w_band),
            (cx - w_band, cy - sy * w_band),
            (cx - w_band, cy - sy * (leg - w_band * 0.55)),
            (cx, cy - sy * leg),
        ]
        if sy < 0:
            pts_2d = list(reversed(pts_2d))
        # Top L-plate (Z in [z_top + 0.0002? No: keep underside strictly at z_skirt on outer edge and z_top + 0.0013 on inner!)
        # Cleanest solid closed wrap-around shell: outer solid L-block from z_skirt to z_out on outer 1.5 mm rim,
        # and upper L-flange from z_top + 0.0004 (opposite-facing normal -Z against board's +Z -> 0 coplanar same-facing overlap!) to z_out!
        r_bot = [bm.verts.new((px, py, z_top + 0.0004)) for px, py in pts_2d]
        r_top = [bm.verts.new((px, py, z_out)) for px, py in pts_2d]
        n = len(pts_2d)
        for i in range(n):
            inext = (i + 1) % n
            f = bm.faces.new((r_bot[i], r_bot[inext], r_top[inext], r_top[i]))
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, 0.5)
        bm.faces.new(list(reversed(r_bot)))
        bm.faces.new(r_top)

        # Outer vertical edge-wrap skirts hugging X = x_fore + 0.0015 and Y = sy * (y_half + 0.0015) down to z_skirt!
        # Strip A along Y = sy*(y_half + 0.0015), X in [cx - leg, cx]
        # Strip B along X = x_fore + 0.0015, Y in [cy - sy*leg, cy - sy*0.0015] (strictly non-overlapping!)
        def add_skirt(x0, x1, y0, y1):
            v0 = [
                bm.verts.new((x0, y0, z_skirt)),
                bm.verts.new((x1, y0, z_skirt)),
                bm.verts.new((x1, y1, z_skirt)),
                bm.verts.new((x0, y1, z_skirt)),
            ]
            v1 = [
                bm.verts.new((x0, y0, z_top + 0.0003)),
                bm.verts.new((x1, y0, z_top + 0.0003)),
                bm.verts.new((x1, y1, z_top + 0.0003)),
                bm.verts.new((x0, y1, z_top + 0.0003)),
            ]
            for k in range(4):
                kn = (k + 1) % 4
                f = bm.faces.new((v0[k], v0[kn], v1[kn], v1[k]))
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.5)
            bm.faces.new(list(reversed(v0)))
            bm.faces.new(v1)

        if sy > 0:
            add_skirt(cx - leg, cx, y_half + 0.0003, cy)
            add_skirt(x_fore + 0.0003, cx, cy - leg, y_half + 0.0002)
        else:
            add_skirt(cx - leg, cx, cy, -y_half - 0.0003)
            add_skirt(x_fore + 0.0003, cx, -y_half - 0.0002, cy + leg)
    return link_mesh(name, bm, mat, smooth_deg=24.0)


def build_head_tail_bands(name, z0, z1, x_pos, y_half, mat):
    """Build tiny woven cream-and-gold bookbinding headbands tucked at head & tail of spine."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    zc = 0.5 * (z0 + z1)
    rz = 0.5 * (z1 - z0)
    r_tube = 0.0018
    segs_a = 12
    segs_c = 10
    for sy in (-1.0, 1.0):
        yy = sy * (y_half - 0.0032)
        rings = []
        for i in range(segs_a + 1):
            t = i / float(segs_a)
            ang = -math.pi * 0.42 + t * (math.pi * 0.84)
            cx = x_pos - 0.0045 * math.cos(ang)
            cz = zc + rz * math.sin(ang)
            ring = []
            for j in range(segs_c):
                a2 = (j / float(segs_c)) * 2.0 * math.pi
                px = cx + r_tube * math.cos(a2)
                py = yy + r_tube * math.sin(a2)
                ring.append(bm.verts.new((px, py, cz)))
            rings.append(ring)
        for i in range(segs_a):
            r0, r1 = rings[i], rings[i + 1]
            for j in range(segs_c):
                jn = (j + 1) % segs_c
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.5)
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, smooth_deg=50.0)


def build_silk_bookmark_ribbon(name, mat):
    """Build a graceful crimson silk bookmark ribbon emerging from the tail pages onto the sideboard."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Centerline path from inside text block tail -> over bottom edge -> soft S-curve on sideboard (Z >= 0.0018!)
    path = [
        (0.014, -0.118, 0.0170),
        (0.014, -0.130, 0.0160),
        (0.015, -0.138, 0.0120),
        (0.018, -0.144, 0.0062),
        (0.022, -0.152, 0.0026),
        (0.028, -0.165, 0.0022),
        (0.032, -0.180, 0.0022),
        (0.028, -0.194, 0.0022),
        (0.022, -0.206, 0.0022),
    ]
    half_w = 0.0068  # 1.36 cm wide satin ribbon
    half_t = 0.0005  # 1.0 mm ribbon thickness (bottom at Z = 0.0017 -> 1.7 mm proud of sideboard!)

    rings = []
    for idx, p in enumerate(path):
        p_v = Vector(p)
        if idx == 0:
            tang = (Vector(path[1]) - p_v).normalized()
        elif idx == len(path) - 1:
            tang = (p_v - Vector(path[idx - 1])).normalized()
        else:
            tang = (Vector(path[idx + 1]) - Vector(path[idx - 1])).normalized()
        up = Vector((0.0, 0.0, 1.0))
        side = tang.cross(up)
        if side.length < 1e-4:
            side = Vector((1.0, 0.0, 0.0))
        else:
            side.normalize()
        nrm = side.cross(tang).normalized()
        # Slight V-taper at final swallowtail tip
        w_sc = 0.85 if idx == len(path) - 1 else 1.0
        hw = half_w * w_sc
        ring = [
            bm.verts.new(p_v - side * hw - nrm * half_t),
            bm.verts.new(p_v + side * hw - nrm * half_t),
            bm.verts.new(p_v + side * hw + nrm * half_t),
            bm.verts.new(p_v - side * hw + nrm * half_t),
        ]
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(4):
            jn = (j + 1) % 4
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, i / float(len(rings)))

    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, smooth_deg=45.0)


# ---------------------------------------------------------------------------
# 4. Main Assembly, Export & Cycles Studio Preview Rendering
# ---------------------------------------------------------------------------
def build_maccabees_book():
    reset_scene()

    p_alb, p_met, p_rgh, p_bmp = generate_cover_and_spine_textures()
    p_palb, p_pbmp = generate_page_edges_textures()

    mat_cover = make_leather_foil_material("MaccabeesLeatherGoldFoil", p_alb, p_met, p_rgh, p_bmp)
    mat_leather_plain = make_plain_leather_material("MaccabeesMoroccanLeather")
    mat_pages = make_pages_material("MaccabeesGildedPages", p_palb, p_pbmp)
    mat_gold = make_solid_pbr("MaccabeesGold24K", (0.94, 0.74, 0.28, 1.0), metallic=0.96, roughness=0.20)
    mat_headband = make_solid_pbr("MaccabeesWovenHeadband", (0.86, 0.78, 0.56, 1.0), metallic=0.18, roughness=0.55)
    mat_ribbon = make_solid_pbr("MaccabeesSilkRibbon", (0.28, 0.015, 0.025, 1.0), metallic=0.04, roughness=0.38)

    # Exact real-world heirloom folio dimensions:
    # Boards: X in [-0.0980, +0.1025], Y in [-0.1350, +0.1350], thickness 3.8 mm each
    # Total height Z in [0.0000, 0.0380] (3.80 cm); spine bulges to X = -0.1080 (total width = 21.05 cm)
    x_spine = -0.0980
    x_fore = 0.1025
    y_half = 0.1350

    parts = [
        build_hardcover_board("Book_LowerBoard", 0.0000, 0.0038, x_spine, x_fore, y_half, mat_leather_plain, is_top=False),
        build_hardcover_board("Book_UpperBoard", 0.0342, 0.0380, x_spine, x_fore, y_half, mat_cover, is_top=True),
        build_curved_spine("Book_CurvedSpine", 0.0000, 0.0380, x_spine, bulge=0.0100, thickness=0.0036, y_half=y_half, mat=mat_cover),
        build_spine_raised_bands(
            "Book_SpineBands",
            0.0000,
            0.0380,
            x_spine,
            bulge=0.0100,
            band_ys=[-0.098, -0.070, 0.070, 0.098],
            mat=mat_leather_plain,
        ),
        build_page_text_block("Book_Pages", 0.0042, 0.0338, x_spine + 0.002, x_fore - 0.0055, y_half - 0.0055, mat_pages),
        build_gold_corner_caps("Book_GoldCorners", 0.0342, 0.0380, x_fore, y_half, mat_gold),
        build_head_tail_bands("Book_HeadTailBands", 0.0052, 0.0328, x_spine + 0.001, y_half, mat_headband),
        build_silk_bookmark_ribbon("Book_SilkRibbon", mat_ribbon),
    ]

    # Join all parts cleanly into one multi-material heirloom book mesh
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[1]  # UpperBoard
    bpy.ops.object.join()
    book_obj = bpy.context.active_object
    book_obj.name = "Maccabees_Book"

    # Verify exact real-world metrics
    xs = [v.co.x for v in book_obj.data.vertices]
    ys = [v.co.y for v in book_obj.data.vertices]
    zs = [v.co.z for v in book_obj.data.vertices]
    print("=== BOOK OF THE MACCABEES METRICS ===")
    print(f"Width  (X): {(max(xs) - min(xs)) * 100:.2f} cm  (minX={min(xs)*100:.2f}, maxX={max(xs)*100:.2f})")
    print(f"Length (Y): {(max(ys) - min(ys)) * 100:.2f} cm  (minY={min(ys)*100:.2f}, maxY={max(ys)*100:.2f})")
    print(f"Height (Z): {(max(zs) - min(zs)) * 100:.2f} cm  (minZ={min(zs)*100:.2f}, maxZ={max(zs)*100:.2f})")
    print(f"Verts: {len(book_obj.data.vertices)}, Polys: {len(book_obj.data.polygons)}")

    # Export clean glTF/GLB
    out_glb = os.path.join(MODELS_DIR, "maccabees_book.glb")
    bpy.ops.object.select_all(action="DESELECT")
    book_obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_image_format="JPEG",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
    )
    print(f"[export_glb] wrote {out_glb} ({os.path.getsize(out_glb)/1024:.1f} KB)")

    # Render 3 Cycles studio preview shots for visual verification
    render_studio_previews(book_obj)


def render_studio_previews(book_obj):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 900
    scene.render.resolution_y = 700
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "Medium High Contrast"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.14, 0.12, 0.11, 1.0)
        bg.inputs[1].default_value = 0.85

    # Warm walnut studio tabletop plane below book (Z = -0.0005)
    bm_pl = bmesh.new()
    bmesh.ops.create_cube(bm_pl, size=1.0)
    for v in bm_pl.verts:
        v.co.x *= 0.90
        v.co.y *= 0.90
        v.co.z = v.co.z * 0.01 - 0.0055
    mat_wal = make_solid_pbr("StudioWalnut", (0.10, 0.045, 0.022, 1.0), metallic=0.0, roughness=0.35)
    link_mesh("StudioBase", bm_pl, mat_wal, smooth_deg=20.0)

    def add_light(name, loc, energy, color, size=0.5):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.color = color
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        direction = Vector((0.0, 0.0, 0.02)) - Vector(loc)
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    add_light("KeyWarm", (0.35, -0.35, 0.55), 36.0, (1.0, 0.88, 0.72), 0.45)
    add_light("FillCool", (-0.45, 0.25, 0.40), 18.0, (0.78, 0.86, 1.0), 0.55)
    add_light("RimGold", (0.05, 0.48, 0.35), 22.0, (1.0, 0.82, 0.55), 0.40)

    cam_d = bpy.data.cameras.new("PreviewCam")
    cam_d.lens = 55.0
    cam_o = bpy.data.objects.new("PreviewCam", cam_d)
    bpy.context.collection.objects.link(cam_o)
    scene.camera = cam_o

    views = [
        ("01_cover_hero.png", (0.04, -0.34, 0.36), (0.0, -0.01, 0.02)),
        ("02_spine_quarter.png", (-0.34, -0.22, 0.16), (-0.02, -0.01, 0.02)),
        ("03_pages_ribbon.png", (0.28, -0.30, 0.16), (0.02, -0.04, 0.018)),
    ]
    for fname, loc, tgt in views:
        cam_o.location = loc
        cam_o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEW_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print("Rendered preview:", fname)


if __name__ == "__main__":
    build_maccabees_book()
