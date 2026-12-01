#!/usr/bin/env python3
"""Generate slightly worn heirloom walnut wooden tabletop PBR textures (albedo, roughness, normal).

Produces realistic used wood that reads as a cherished family heirloom table:
- Rich multi-plank American black walnut cathedral grain, medullary rays & wood pores
- Softly worn hand-rubbed patina (warmer golden-chestnut polish in used zones, matte pores)
- Delicate hairline micro-scratches, tiny utensil/plate wear marks & faint cup sheen rings
- Softened plank-seam bevel wear & micro-relief normal detail catching warm candlelight
"""

import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TEXTURES_DIR = "/workspace/assets/textures"


def height_to_normal(height_01, strength=2.4):
    """Convert seamless [0..1] float heightmap into an OpenGL tangent-space RGB normal map."""
    dx = (np.roll(height_01, -1, axis=1) - np.roll(height_01, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(height_01, -1, axis=0) - np.roll(height_01, 1, axis=0)) * 0.5 * strength
    nx = -dx
    ny = -dy
    nz = np.ones_like(height_01)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([
        (nx * inv_len * 0.5 + 0.5) * 255.0,
        (ny * inv_len * 0.5 + 0.5) * 255.0,
        (nz * inv_len * 0.5 + 0.5) * 255.0,
    ], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")


def fbm_periodic(w, h, freqs, rng):
    """Smooth tileable 2D fractional Brownian noise using Fourier cosines."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x / w * 2.0 * np.pi
    v = y / h * 2.0 * np.pi
    out = np.zeros((h, w), dtype=np.float32)
    amp_sum = 0.0
    for fx, fy, amp in freqs:
        ph = rng.uniform(0.0, 2.0 * np.pi)
        out += amp * np.sin(fx * u + fy * v + ph)
        amp_sum += amp
    out = out / max(amp_sum, 1e-6)
    return out * 0.5 + 0.5


def main():
    os.makedirs(TEXTURES_DIR, exist_ok=True)
    rng = np.random.default_rng(20261201)
    w, h = 1024, 1024

    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u = x / w
    v = y / h

    # 1. Six joined wide heirloom walnut planks along Y with per-plank tone & grain offset
    n_planks = 6
    plank_f = v * n_planks
    plank_idx = np.floor(plank_f).astype(np.int32)
    plank_local_v = plank_f - plank_idx
    plank_offsets = np.array([0.0, 1.9, 3.7, 0.8, 4.4, 2.5], dtype=np.float32)[plank_idx]
    plank_tones = np.array([0.96, 1.04, 0.91, 1.03, 0.94, 1.01], dtype=np.float32)[plank_idx]

    # Organic cathedral figure & mineral streaks stretched horizontally along X
    warp1 = 0.022 * np.sin(2.0 * np.pi * (u * 2.0 + plank_offsets)) + 0.012 * np.cos(2.0 * np.pi * (u * 5.0 - v * 3.0))
    warp2 = 0.008 * np.sin(2.0 * np.pi * (u * 9.0 + v * 4.0 + plank_offsets))
    vv = (v + warp1 + warp2) * 2.0 * np.pi

    g_broad = np.sin(vv * 16.0 + 1.8 * np.sin(2.0 * np.pi * u * 3.0 + plank_offsets))
    g_mid = np.sin(vv * 42.0 + 2.6 * np.sin(2.0 * np.pi * u * 6.0 - plank_offsets))
    g_fine = np.sin(vv * 115.0 + 1.4 * np.cos(2.0 * np.pi * u * 11.0 + plank_offsets))
    grain = 0.50 * g_broad + 0.30 * g_mid + 0.20 * g_fine
    grain = (grain - grain.min()) / (grain.max() - grain.min())

    # Subtle dark walnut sapwood / heartwood mineral ribbons
    mineral = fbm_periodic(w, h, [(1, 3, 1.0), (2, 7, 0.6), (3, 13, 0.35), (5, 19, 0.2)], rng)
    mineral_streak = np.clip((mineral - 0.58) * 2.4, 0.0, 1.0)

    # Plank seams: subtle darkened V-groove + softened worn edge highlight right next to seam
    dist_seam = np.minimum(plank_local_v, 1.0 - plank_local_v)
    seam_groove = np.clip(dist_seam / 0.014, 0.28, 1.0)
    seam_edge_wear = np.exp(-((dist_seam - 0.022) / 0.016) ** 2) * 0.14

    # Open wood vessel pores (stretched along X)
    pores_raw = rng.normal(0.0, 1.0, (h, w)).astype(np.float32)
    pores = (pores_raw + np.roll(pores_raw, 1, axis=1) + np.roll(pores_raw, -1, axis=1)
             + np.roll(pores_raw, 2, axis=1) + np.roll(pores_raw, -2, axis=1)) / 5.0
    pore_pits = np.clip(-pores - 0.65, 0.0, 2.0) * 0.16

    # 2. Lived-in heirloom patina & wear map (hand-rubbed sheen patches, softened edges)
    patina = fbm_periodic(w, h, [(1, 1, 1.0), (2, 1, 0.7), (1, 2, 0.7), (3, 3, 0.45), (5, 4, 0.25)], rng)
    worn_zones = np.clip((patina - 0.42) * 1.9, 0.0, 1.0)

    # 3. Delicate hairline scratches, subtle utensil scuffs, and two faint heirloom cup/glass rings
    scratch_img = Image.new("L", (w, h), 0)
    sdraw = ImageDraw.Draw(scratch_img)
    # Fine multi-directional hairline scratches (mostly subtle along-grain & gentle arcs)
    for _ in range(135):
        x0 = float(rng.uniform(0, w))
        y0 = float(rng.uniform(0, h))
        length = float(rng.uniform(18, 130))
        ang = float(rng.normal(0.0, 0.34)) if rng.random() < 0.72 else float(rng.uniform(-math.pi, math.pi))
        x1 = x0 + math.cos(ang) * length
        y1 = y0 + math.sin(ang) * length
        inten = int(rng.integers(32, 115))
        sdraw.line([(x0, y0), (x1, y1)], fill=inten, width=1)
    # Small subtle dings / wood grain indentations
    for _ in range(45):
        cx = float(rng.uniform(0, w))
        cy = float(rng.uniform(0, h))
        rx = float(rng.uniform(1.5, 4.5))
        ry = float(rng.uniform(1.0, 2.5))
        inten = int(rng.integers(40, 95))
        sdraw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=inten)
    scratch_soft = scratch_img.filter(ImageFilter.GaussianBlur(radius=0.6))
    scratches = np.asarray(scratch_soft, dtype=np.float32) / 255.0

    # Two very subtle, tasteful heirloom cup/chalice sheen rings (visible mostly in roughness!)
    ring_img = Image.new("L", (w, h), 0)
    rdraw = ImageDraw.Draw(ring_img)
    for rx, ry, rad in [(310, 420, 44), (745, 670, 38)]:
        rdraw.ellipse([rx - rad, ry - rad, rx + rad, ry + rad], outline=125, width=4)
    rings = np.asarray(ring_img.filter(ImageFilter.GaussianBlur(radius=2.2)), dtype=np.float32) / 255.0

    # 4. Compose Warm Slightly-Worn Heirloom Walnut Albedo
    # Warm chestnut-amber walnut base, slightly lighter golden wear in rubbed zones & scratches
    base_val = (0.31 + 0.43 * grain) * plank_tones * seam_groove
    base_val = base_val - 0.14 * mineral_streak - pore_pits
    # Worn patina & micro-scratches gently warm/lighten the dark stain just like real rubbed walnut!
    wear_lift = 0.085 * worn_zones + 0.065 * seam_edge_wear + 0.14 * scratches + 0.045 * rings
    val = np.clip(base_val + wear_lift, 0.03, 1.0)

    r_ch = np.clip(val * 116.0 + 22.0 + 10.0 * worn_zones, 12, 185).astype(np.uint8)
    g_ch = np.clip(val * 74.0 + 14.0 + 7.0 * worn_zones, 8, 134).astype(np.uint8)
    b_ch = np.clip(val * 44.0 + 8.0 + 4.0 * worn_zones, 5, 88).astype(np.uint8)
    albedo = Image.fromarray(np.stack([r_ch, g_ch, b_ch], axis=-1), mode="RGB")
    albedo.save(os.path.join(TEXTURES_DIR, "table_worn_walnut_albedo.jpg"), quality=93, optimize=True)

    # 5. Compose Roughness Map (strong visual story of real used wood catching candlelight!)
    # Smooth hand-rubbed satin varnish (~0.24) in worn patches vs matte open pores/scratches (~0.62..0.78)
    rough_01 = (
        0.34
        + 0.18 * (1.0 - grain)
        - 0.11 * worn_zones
        + 0.24 * (1.0 - seam_groove)
        + 0.28 * pore_pits
        + 0.34 * scratches
        + 0.22 * rings
    )
    rough_img = Image.fromarray(np.clip(rough_01 * 255.0, 52, 224).astype(np.uint8), mode="L")
    rough_img.save(os.path.join(TEXTURES_DIR, "table_worn_walnut_rough.jpg"), quality=90, optimize=True)

    # 6. Compose High-Detail Normal Map (grain ridges, recessed pores, plank seams & etched micro-scratches)
    height_01 = np.clip(
        0.55
        + 0.16 * grain
        - 0.32 * pore_pits
        - 0.28 * (1.0 - seam_groove)
        - 0.24 * scratches
        + 0.03 * worn_zones,
        0.0,
        1.0,
    )
    normal_img = height_to_normal(height_01, strength=3.2)
    normal_img.save(os.path.join(TEXTURES_DIR, "table_worn_walnut_normal.png"), optimize=True)
    print("[worn_table] Generated table_worn_walnut_{albedo,rough,normal} in", TEXTURES_DIR)


if __name__ == "__main__":
    main()
