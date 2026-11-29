"""Build the warm lived-in Hanukkah room shell + solid walnut dining table with runner, and bake Cycles GI/AO lightmaps to JPG.

Exports:
- assets/models/table.glb + assets/textures/table_lightmap.jpg (UVMap_Light as TEXCOORD_1)
- assets/models/room.glb  + assets/textures/room_lightmap.jpg  (UVMap_Light as TEXCOORD_1)
- Multi-angle preview renders in /tmp/hanukkah_previews/
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (
    MODELS_DIR,
    TEXTURES_DIR,
    PREVIEWS_DIR,
    reset_scene,
    set_smooth,
    make_pbr_material,
    create_lathe_mesh,
    create_tube_along_points,
    join_objects,
    export_glb,
)


def make_box(name, cx, cy, cz, sx, sy, sz, mat, uv_scale=1.0, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * sx + cx
        v.co.y = v.co.y * sy + cy
        v.co.z = v.co.z * sz + cz
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        for loop in f.loops:
            co = loop.vert.co
            if abs(n.z) > 0.7:
                u, v = co.x * uv_scale, co.y * uv_scale
            elif abs(n.x) > 0.7:
                u, v = co.y * uv_scale, co.z * uv_scale
            else:
                u, v = co.x * uv_scale, co.z * uv_scale
            loop[uv_layer].uv = (u, v)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if bevel > 0.0:
        set_smooth(obj, 36.0)
    if mat:
        obj.data.materials.append(mat)
    return obj


def make_wood_box(name, cx, cy, cz, sx, sy, sz, mat, grain_axis='Y', uv_scale=0.90, uv_offset=(0.0, 0.0), bevel=0.003):
    """Create a beveled cabinetry box with exact grain-aligned 1:1 metric UVs (U runs along wood grain!)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * sx + cx
        v.co.y = v.co.y * sy + cy
        v.co.z = v.co.z * sz + cz
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    ou, ov = uv_offset
    for f in bm.faces:
        n = f.normal
        for loop in f.loops:
            lx = loop.vert.co.x - cx
            ly = loop.vert.co.y - cy
            lz = loop.vert.co.z - cz
            if grain_axis == 'Z':
                # Vertical wood grain along Z (legs, pilasters, vertical stiles)
                if abs(n.x) > 0.7:
                    u, v = lz * uv_scale, ly * uv_scale
                elif abs(n.y) > 0.7:
                    u, v = lz * uv_scale, lx * uv_scale
                else:
                    u, v = lx * uv_scale, ly * uv_scale
            elif grain_axis == 'X':
                # Depth-wise horizontal grain along X (side panel rails & panels)
                if abs(n.z) > 0.7:
                    u, v = lx * uv_scale, ly * uv_scale
                elif abs(n.y) > 0.7:
                    u, v = lx * uv_scale, lz * uv_scale
                else:
                    u, v = ly * uv_scale, lz * uv_scale
            else:
                # Lengthwise horizontal grain along Y (top slab, drawer fronts, horizontal rails, plinth)
                if abs(n.z) > 0.7:
                    u, v = ly * uv_scale, lx * uv_scale
                elif abs(n.x) > 0.7:
                    u, v = ly * uv_scale, lz * uv_scale
                else:
                    u, v = lx * uv_scale, lz * uv_scale
            loop[uv_layer].uv = (u + ou, v + ov)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if bevel > 0.0:
        set_smooth(obj, 36.0)
    if mat:
        obj.data.materials.append(mat)
    return obj


def build_heirloom_sideboard(sb_x, sb_y, mat_walnut, mat_recess, mat_brass):
    """Build a realistic heirloom 9-drawer figured walnut sideboard/credenza along the right wall (facing -X):
    - Stepped bullnose overhanging top (Z = 0.784..0.822 m, lengthwise Y grain)
    - Dark recessed carcass core for crisp 5-6 mm shadow reveal seams around every drawer
    - 4 vertical face-frame pilasters (vertical Z grain) dividing 3 balanced bays
    - 9 graduated beveled drawers (3 top, 3 mid, 3 bottom) with mitered frame-and-panel trim & unique grain offsets
    - 15 turned antique-brass mushroom knobs with stepped circular rosette backplates
    - 4 tapered turned walnut legs (vertical Z grain) with brass sabot ferrule feet
    - Framed recessed side panels (+Y and -Y)
    """
    parts = []
    # Front face of recessed carcass is at X = sb_x - 0.228 (2.272)
    # Drawer faces sit proud at X_front = sb_x - 0.248 (2.252), miter trim at X = sb_x - 0.253 (2.247)
    x_carcass_front = sb_x - 0.226
    x_stile_front = sb_x - 0.240
    x_drawer_front = sb_x - 0.248
    x_trim_front = sb_x - 0.253

    # 1. Stepped overhanging molded walnut tabletop (top surface Z = 0.822 so lamp sits flush!)
    parts.append(make_wood_box("SB_TopSlab", sb_x - 0.008, sb_y, 0.809, 0.530, 1.520, 0.026, mat_walnut, grain_axis='Y', uv_scale=0.82, uv_offset=(0.12, 0.25), bevel=0.005))
    parts.append(make_wood_box("SB_TopCornice", sb_x - 0.002, sb_y, 0.789, 0.496, 1.476, 0.014, mat_walnut, grain_axis='Y', uv_scale=0.85, uv_offset=(0.37, 0.61), bevel=0.003))

    # 2. Dark recessed carcass body (creates genuine dark shadow gaps between every drawer & stile; inset 3 mm from rear!)
    parts.append(make_wood_box("SB_CarcassCore", sb_x + 0.006, sb_y, 0.464, 0.464, 1.422, 0.634, mat_recess, grain_axis='Y', uv_scale=0.85, bevel=0.002))

    # 3. Stepped lower plinth base molding (Z = 0.132..0.174 m)
    parts.append(make_wood_box("SB_PlinthBase", sb_x - 0.004, sb_y, 0.153, 0.496, 1.464, 0.042, mat_walnut, grain_axis='Y', uv_scale=0.88, uv_offset=(0.54, 0.18), bevel=0.004))

    # 4. Face frame: 4 vertical walnut pilasters (vertical Z grain!) + horizontal divider rails recessed 3 mm behind stiles (ZERO coplanar overlap!)
    stile_ys = [sb_y - 0.696, sb_y - 0.228, sb_y + 0.228, sb_y + 0.696]
    for idx_s, sy in enumerate(stile_ys):
        sw = 0.046 if idx_s in (0, 3) else 0.038
        parts.append(
            make_wood_box(
                f"SB_Stile_{idx_s}",
                x_stile_front + 0.012,
                sy,
                0.477,
                0.024,
                sw,
                0.606,
                mat_walnut,
                grain_axis='Z',
                uv_scale=0.92,
                uv_offset=(0.17 * idx_s, 0.31 * idx_s),
                bevel=0.0025,
            )
        )

    for idx_r, (rz, rh) in enumerate([(0.772, 0.014), (0.616, 0.018), (0.404, 0.018), (0.181, 0.012)]):
        parts.append(
            make_wood_box(
                f"SB_Rail_{idx_r}",
                x_stile_front + 0.013,
                sb_y,
                rz,
                0.018,
                1.430,
                rh,
                mat_walnut,
                grain_axis='Y',
                uv_scale=0.90,
                uv_offset=(0.23 * idx_r, 0.41 * idx_r),
                bevel=0.002,
            )
        )

    # 5. Helper to create a sculpted antique-brass mushroom knob + stepped circular rosette backplate facing -X!
    def add_brass_knob(kname, x_mount, ky, kz):
        knob_prof = [
            (0.0195, 0.000),  # rosette backplate flush on drawer face
            (0.0195, 0.0025),
            (0.0155, 0.0045),
            (0.0115, 0.0065),
            (0.0062, 0.0085), # turned narrow shank
            (0.0056, 0.0145),
            (0.0092, 0.0175), # mushroom knob flare
            (0.0148, 0.0215),
            (0.0158, 0.0248),
            (0.0125, 0.0278), # rounded brass dome face
            (0.0065, 0.0294),
            (0.0012, 0.0300),
        ]
        kobj = create_lathe_mesh(kname, knob_prof, segments=24, cap_bottom=True, cap_top=True, mat=mat_brass)
        # Lathe axis +Z -> rotate -90 deg around Y so knob projects along -X into the room!
        kobj.rotation_euler = (0.0, -math.pi / 2.0, 0.0)
        kobj.location = (x_mount, ky, kz)
        return kobj

    # 6. 9 Graduated Drawers (3 Bays x 3 Rows) with crisp dark shadow gaps, mitered frame-and-panel trim & brass knobs!
    bay_centers = [sb_y - 0.462, sb_y, sb_y + 0.462]
    # Exact drawer dimensions leaving crisp 5-6 mm dark shadow gaps around every drawer front!
    row_specs = [
        # (tag, z_center, height, num_knobs)
        ("Top", 0.696, 0.132, 1),
        ("Mid", 0.510, 0.184, 2),
        ("Bot", 0.292, 0.200, 2),
    ]
    drawer_w = 0.402

    for r_idx, (r_tag, dz, dh, n_knobs) in enumerate(row_specs):
        for b_idx, dy in enumerate(bay_centers):
            ou = (b_idx * 0.31 + r_idx * 0.19) % 1.0
            ov = (b_idx * 0.23 + r_idx * 0.37) % 1.0
            # Main beveled walnut drawer slab (proud of carcass by 22 mm, horizontal Y grain!)
            parts.append(
                make_wood_box(
                    f"SB_Drawer_{r_tag}_{b_idx}",
                    x_drawer_front + 0.010,
                    dy,
                    dz,
                    0.020,
                    drawer_w,
                    dh,
                    mat_walnut,
                    grain_axis='Y',
                    uv_scale=0.88,
                    uv_offset=(ou, ov),
                    bevel=0.003,
                )
            )
            # Raised mitered perimeter trim strips framing an inset walnut center panel (true frame-and-panel joinery!)
            trim_t = 0.016   # trim bar width
            trim_d = 0.006   # proud depth (6 mm relief catching crisp sidelight!)
            # Top & bottom horizontal drawer rails (horizontal Y grain)
            for s_z, zt in (("T", dz + dh * 0.5 - trim_t * 0.5 - 0.004), ("B", dz - dh * 0.5 + trim_t * 0.5 + 0.004)):
                parts.append(
                    make_wood_box(
                        f"SB_DTrimH_{r_tag}_{b_idx}_{s_z}",
                        x_trim_front + trim_d * 0.5,
                        dy,
                        zt,
                        trim_d,
                        drawer_w - 0.008,
                        trim_t,
                        mat_walnut,
                        grain_axis='Y',
                        uv_scale=0.92,
                        uv_offset=(ou + 0.13, ov + 0.07),
                        bevel=0.0018,
                    )
                )
            # Left & right vertical drawer stiles (vertical Z grain!)
            for s_y, yt in (("L", dy - drawer_w * 0.5 + trim_t * 0.5 + 0.004), ("R", dy + drawer_w * 0.5 - trim_t * 0.5 - 0.004)):
                parts.append(
                    make_wood_box(
                        f"SB_DTrimV_{r_tag}_{b_idx}_{s_y}",
                        x_trim_front + trim_d * 0.5,
                        yt,
                        dz,
                        trim_d,
                        trim_t,
                        dh - trim_t * 2.0 - 0.008,
                        mat_walnut,
                        grain_axis='Z',
                        uv_scale=0.92,
                        uv_offset=(ou + 0.29, ov + 0.19),
                        bevel=0.0018,
                    )
                )
            # Turned antique-brass mushroom knobs with stepped rosette backplates!
            if n_knobs == 1:
                parts.append(add_brass_knob(f"SB_Knob_{r_tag}_{b_idx}_C", x_drawer_front + 0.001, dy, dz))
            else:
                for k_sgn, k_tag in ((-1.0, "L"), (1.0, "R")):
                    parts.append(add_brass_knob(f"SB_Knob_{r_tag}_{b_idx}_{k_tag}", x_drawer_front + 0.001, dy + k_sgn * 0.106, dz))

    # 7. Framed walnut side panels (+Y and -Y ends with proper vertical stiles & horizontal rails!)
    for s_tag, s_dir in (("NegY", -1.0), ("PosY", 1.0)):
        y_side = sb_y + s_dir * 0.722
        # Recessed center panel (grain runs horizontally along X!)
        parts.append(
            make_wood_box(
                f"SB_SidePanel_{s_tag}",
                sb_x + 0.004,
                y_side - s_dir * 0.004,
                0.476,
                0.380,
                0.012,
                0.500,
                mat_walnut,
                grain_axis='X',
                uv_scale=0.88,
                uv_offset=(0.42 if s_dir > 0 else 0.15, 0.28),
                bevel=0.002,
            )
        )
        # Front & rear vertical side stiles (vertical Z grain! Height stops 3 mm below cornice!)
        for sx_off, s_xtag in ((-0.210, "F"), (0.214, "B")):
            parts.append(
                make_wood_box(
                    f"SB_SideStile_{s_tag}_{s_xtag}",
                    sb_x + sx_off,
                    y_side,
                    0.477,
                    0.052,
                    0.018,
                    0.604,
                    mat_walnut,
                    grain_axis='Z',
                    uv_scale=0.92,
                    uv_offset=(0.11, 0.53),
                    bevel=0.0025,
                )
            )
        # Top & bottom horizontal side rails (butt strictly between front & rear stiles — ZERO coplanar overlap!)
        for rz, rh, r_tag in ((0.750, 0.056, "T"), (0.204, 0.056, "B")):
            parts.append(
                make_wood_box(
                    f"SB_SideRail_{s_tag}_{r_tag}",
                    sb_x + 0.002,
                    y_side,
                    rz,
                    0.368,
                    0.018,
                    rh,
                    mat_walnut,
                    grain_axis='X',
                    uv_scale=0.92,
                    uv_offset=(0.64, 0.22),
                    bevel=0.0025,
                )
            )

    # 8. 4 Tapered Turned Walnut Furniture Legs (Z = 0.000..0.140 m) with Antique-Brass Sabot Ferrule Feet!
    leg_walnut_prof = [
        (0.0175, 0.030),
        (0.0205, 0.068),
        (0.0245, 0.106),
        (0.0275, 0.122),
        (0.0245, 0.130),
        (0.0265, 0.142),
    ]
    leg_brass_prof = [
        (0.0158, 0.000),
        (0.0165, 0.006),
        (0.0182, 0.030),
        (0.0190, 0.033),
        (0.0175, 0.034),
    ]
    for idx_lx, lx in enumerate((sb_x - 0.195, sb_x + 0.195)):
        for idx_ly, ly in enumerate((sb_y - 0.655, sb_y + 0.655)):
            leg = create_lathe_mesh(f"SB_LegWood_{idx_lx}_{idx_ly}", leg_walnut_prof, segments=24, cap_bottom=True, cap_top=True, mat=mat_walnut)
            # Assign clean vertical wood-grain UVs along the lathe leg (U = vertical Z, V = circumference)
            bm_l = bmesh.new()
            bm_l.from_mesh(leg.data)
            uv_l = bm_l.loops.layers.uv.new("UVMap")
            for f in bm_l.faces:
                for loop in f.loops:
                    co = loop.vert.co
                    ang = math.atan2(co.y, co.x)
                    loop[uv_l].uv = (co.z * 0.92 + 0.2 * idx_lx, ang * 0.025 + 0.3 * idx_ly)
            bm_l.to_mesh(leg.data)
            bm_l.free()
            leg.location = (lx, ly, 0.0)
            parts.append(leg)

            foot = create_lathe_mesh(f"SB_LegBrassFoot_{idx_lx}_{idx_ly}", leg_brass_prof, segments=24, cap_bottom=True, cap_top=True, mat=mat_brass)
            foot.location = (lx, ly, 0.0)
            parts.append(foot)

    return join_objects(parts, "Sideboard_Credenza")


def bake_lightmap_for_object(obj, out_jpg_path, res=1024, samples=32, lights=None):
    """Create non-overlapping UVMap_Light (TEXCOORD_1) on obj and bake Cycles combined diffuse/AO lightmap to JPG."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3

    # Add second UV channel for lightmap
    mesh = obj.data
    if "UVMap" not in mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    if "UVMap_Light" not in mesh.uv_layers:
        lm_uv = mesh.uv_layers.new(name="UVMap_Light")
    else:
        lm_uv = mesh.uv_layers["UVMap_Light"]
    mesh.uv_layers.active = lm_uv

    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.025)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Create target bake image
    bake_img = bpy.data.images.new("BakeLightmap", width=res, height=res, alpha=False)
    bake_img.colorspace_settings.name = 'sRGB'

    # Temporarily attach Image Texture node referencing bake_img to every material on obj
    temp_nodes = []
    for mat in mesh.materials:
        if mat is None or not mat.use_nodes:
            continue
        nt = mat.node_tree
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = bake_img
        node.location = (-400, -500)
        for n in nt.nodes:
            n.select = False
        node.select = True
        nt.nodes.active = node
        temp_nodes.append((nt, node))

    # Set up temporary baking world & lights
    world = bpy.data.worlds.new("BakeWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.16, 0.14, 0.16, 1.0)
        bg.inputs["Strength"].default_value = 0.55

    temp_lights = []
    for lname, ltype, loc, energy, col, size in (lights or []):
        ld = bpy.data.lights.new(lname, type=ltype)
        ld.energy = energy
        ld.color = col
        if ltype == 'AREA':
            ld.size = size
        elif ltype == 'POINT':
            ld.shadow_soft_size = size
        lo = bpy.data.objects.new(lname, ld)
        lo.location = loc
        scene.collection.objects.link(lo)
        temp_lights.append(lo)

    # Bake Diffuse Indirect + Direct (GI + soft AO) cleanly without specular/albedo color!
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    scene.render.bake.margin = 16
    bpy.ops.object.bake(type='DIFFUSE')

    # Save raw lightmap, then post-process with island-aware smooth denoise + gutter bleed dilation
    # so ZERO Cycles speckle noise and ZERO black seam bleeding ever appear on walls or moldings!
    tmp_png = out_jpg_path + ".raw.png"
    bake_img.filepath_raw = tmp_png
    bake_img.file_format = 'PNG'
    bake_img.save()

    try:
        import numpy as np
        from PIL import Image, ImageFilter

        arr = np.array(Image.open(tmp_png).convert("RGB"), dtype=np.float32)
        valid = (arr.max(axis=2) > 2.5).astype(np.float32)
        # 1. Edge-preserving normalized Gaussian denoise strictly inside valid UV islands (zero black bleed!)
        num = np.zeros_like(arr)
        for ch in range(3):
            c_img = Image.fromarray(np.clip(arr[:, :, ch] * valid, 0, 255).astype(np.uint8))
            num[:, :, ch] = np.array(c_img.filter(ImageFilter.GaussianBlur(2.2)), dtype=np.float32)
        den_img = Image.fromarray((valid * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))
        den = np.array(den_img, dtype=np.float32) / 255.0
        clean = np.where(valid[:, :, None] > 0.5, num / np.maximum(den[:, :, None], 1e-4), 0.0)

        # 2. Dilate island boundary colors outward into empty black gutters (eliminates mipmap dark borders!)
        filled = clean.copy()
        mask = valid > 0.5
        for _ in range(18):
            if mask.all():
                break
            acc = np.zeros_like(filled)
            cnt = np.zeros(mask.shape, dtype=np.float32)
            for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                sm = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
                sf = np.roll(np.roll(filled, dy, axis=0), dx, axis=1)
                acc += sf * sm[:, :, None]
                cnt += sm.astype(np.float32)
            grow = (~mask) & (cnt > 0)
            filled[grow] = acc[grow] / cnt[grow, None]
            mask[grow] = True
        if not mask.all():
            mean_col = filled[mask].mean(axis=0) if mask.any() else np.array([140.0, 130.0, 120.0])
            filled[~mask] = mean_col

        Image.fromarray(np.clip(filled, 0, 255).astype(np.uint8)).save(out_jpg_path, "JPEG", quality=93, optimize=True)
        os.remove(tmp_png)
    except Exception as exc:
        print(f"[bake] post-process fallback: {exc}")
        bake_img.filepath_raw = out_jpg_path
        bake_img.file_format = 'JPEG'
        scene.render.image_settings.quality = 92
        bake_img.save()
        if os.path.exists(tmp_png):
            os.remove(tmp_png)
    print(f"[bake] wrote clean denoised lightmap {out_jpg_path} ({os.path.getsize(out_jpg_path) / 1024:.1f} KB)")

    # Clean up temp bake nodes & lights; restore UVMap as active for rendering while keeping UVMap_Light as 2nd UV!
    for nt, node in temp_nodes:
        nt.nodes.remove(node)
    for lo in temp_lights:
        bpy.data.objects.remove(lo, do_unlink=True)
    scene.world = None
    mesh.uv_layers.active = mesh.uv_layers["UVMap"]


def build_dining_table():
    """Build solid walnut dining table (1.70 x 0.95 m, top at Z = 0.760 m) + embroidered table runner."""
    reset_scene()

    mat_walnut = make_pbr_material(
        "TableWalnut",
        metallic=0.0,
        roughness=0.34,
        coat=0.22,
        coat_roughness=0.24,
        color_tex_path=os.path.join(TEXTURES_DIR, "walnut_albedo.jpg"),
        rough_tex_path=os.path.join(TEXTURES_DIR, "walnut_rough.jpg"),
        bump_tex_path=os.path.join(TEXTURES_DIR, "walnut_normal.png"),
        bump_strength=0.35,
    )
    mat_walnut_dark = make_pbr_material(
        "TableWalnutDark",
        base_color=(0.14, 0.08, 0.045, 1.0),
        metallic=0.0,
        roughness=0.42,
        color_tex_path=os.path.join(TEXTURES_DIR, "walnut_albedo.jpg"),
    )
    mat_runner = make_pbr_material(
        "EmbroideredTableRunner",
        metallic=0.06,
        roughness=0.72,
        color_tex_path=os.path.join(TEXTURES_DIR, "runner_albedo.jpg"),
    )

    wood_parts = []
    # Tabletop: 1.70 m wide (X), 0.95 m deep (Y), thickness 0.036 m -> top sits at exact Z = 0.760 m!
    top = make_box("TableTop", 0.0, 0.0, 0.760 - 0.018, 1.70, 0.95, 0.036, mat_walnut, uv_scale=0.65, bevel=0.008)
    wood_parts.append(top)

    # Recessed wooden apron skirt under tabletop
    apron_z = 0.724 - 0.042
    wood_parts.append(make_box("ApronFront", 0.0, -0.405, apron_z, 1.48, 0.026, 0.084, mat_walnut_dark, uv_scale=0.8, bevel=0.003))
    wood_parts.append(make_box("ApronBack", 0.0, 0.405, apron_z, 1.48, 0.026, 0.084, mat_walnut_dark, uv_scale=0.8, bevel=0.003))
    wood_parts.append(make_box("ApronLeft", -0.735, 0.0, apron_z, 0.026, 0.80, 0.084, mat_walnut_dark, uv_scale=0.8, bevel=0.003))
    wood_parts.append(make_box("ApronRight", 0.735, 0.0, apron_z, 0.026, 0.80, 0.084, mat_walnut_dark, uv_scale=0.8, bevel=0.003))

    # Four turned walnut legs (Z = 0.000 .. 0.725)
    leg_prof = [
        (0.020, 0.000),
        (0.024, 0.018),
        (0.018, 0.036),
        (0.026, 0.070),
        (0.022, 0.110),
        (0.029, 0.460),
        (0.036, 0.560),
        (0.028, 0.610),
        (0.038, 0.640),
        (0.038, 0.726),
    ]
    for sx in (-0.735, 0.735):
        for sy in (-0.395, 0.395):
            leg = create_lathe_mesh(f"TableLeg_{sx:.2f}_{sy:.2f}", leg_prof, segments=28, cap_bottom=True, cap_top=True, mat=mat_walnut_dark)
            leg.location = (sx, sy, 0.0)
            # Quick UV for legs
            bm = bmesh.new()
            bm.from_mesh(leg.data)
            uv_l = bm.loops.layers.uv.new("UVMap")
            for f in bm.faces:
                for loop in f.loops:
                    co = loop.vert.co
                    loop[uv_l].uv = (math.atan2(co.y, co.x) * 0.3 + 0.5, co.z * 1.2)
            bm.to_mesh(leg.data)
            bm.free()
            wood_parts.append(leg)

    table_wood = join_objects(wood_parts, "DiningTable_Wood")

    # Embroidered blue/white/silver table runner draping smoothly over both X ends!
    # Flat along tabletop X in [-0.85, +0.85] at Z = 0.763 m, draping smoothly down ends to Z = 0.61 m
    nx, ny = 64, 16
    bm_r = bmesh.new()
    uv_l = bm_r.loops.layers.uv.new("UVMap")
    grid = []
    half_y = 0.185  # 37 cm wide runner!
    for j in range(ny + 1):
        vt = j / ny
        ry = -half_y + vt * (2 * half_y)
        row = []
        for i in range(nx + 1):
            ut = i / nx
            # Parametric arc length s along runner: total length 2.04 m (1.70 top + 0.17 drape each side)
            s = (ut - 0.5) * 2.04
            abs_s = abs(s)
            sgn = 1.0 if s >= 0 else -1.0
            if abs_s <= 0.842:
                rx = s
                rz = 0.7630
            elif abs_s <= 0.862:
                # Smooth quarter-round curve over beveled table edge!
                ang = ((abs_s - 0.842) / 0.020) * (math.pi / 2.0)
                rx = sgn * (0.842 + 0.013 * math.sin(ang))
                rz = 0.7500 + 0.013 * math.cos(ang)
            else:
                drop = abs_s - 0.862
                # Gentle natural fabric sway on hanging end flap
                wave = 0.004 * math.sin(vt * math.pi * 4.0) * min(1.0, drop / 0.12)
                rx = sgn * (0.855 + wave)
                rz = 0.7500 - drop
            row.append(bm_r.verts.new((rx, ry, rz)))
        grid.append(row)

    for j in range(ny):
        for i in range(nx):
            f = bm_r.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            uvs = [
                (i / nx, j / ny),
                ((i + 1) / nx, j / ny),
                ((i + 1) / nx, (j + 1) / ny),
                (i / nx, (j + 1) / ny),
            ]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_l].uv = uv

    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    mr = bpy.data.meshes.new("TableRunner")
    bm_r.to_mesh(mr)
    bm_r.free()
    runner_obj = bpy.data.objects.new("TableRunner", mr)
    bpy.context.collection.objects.link(runner_obj)
    sol = runner_obj.modifiers.new("Solidify", 'SOLIDIFY')
    sol.thickness = 0.0018
    sol.offset = -1.0  # thickness goes downward toward table so top surface stays at exact Z = 0.763!
    bpy.context.view_layer.objects.active = runner_obj
    bpy.ops.object.modifier_apply(modifier="Solidify")
    set_smooth(runner_obj, 45.0)
    runner_obj.data.materials.append(mat_runner)

    # Bake GI/AO lightmap onto Table Wood
    bake_lightmap_for_object(
        table_wood,
        os.path.join(TEXTURES_DIR, "table_lightmap.jpg"),
        res=1024,
        samples=32,
        lights=[
            ("BakeWarmCenter", 'POINT', (0.0, 0.0, 1.25), 55.0, (1.0, 0.80, 0.56), 0.35),
            ("BakeCoolWindow", 'AREA', (0.0, 1.5, 1.5), 30.0, (0.55, 0.72, 1.0), 1.4),
        ],
    )

    export_glb(os.path.join(MODELS_DIR, "table.glb"))


def build_curtain_panel(name, x_center, y_pos, z_bot, z_top, width, mat, tie_side=1.0, mat_tie=None, mat_ring=None):
    """Build a richly pleated, tailored woven-textile curtain panel with organic multi-harmonic folds,
    pinch-pleat header, silver rod rings, real cloth thickness, and a braided tieback cord."""
    nx, nz = 56, 52
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    grid = []
    tie_vt = 0.36
    for j in range(nz + 1):
        vt = j / nz
        z = z_bot + vt * (z_top - z_bot)
        # Graceful hourglass cinch at tieback + gentle floor-kissing fullness at bottom hem!
        cinch = math.exp(-((vt - tie_vt) / 0.15) ** 2)
        floor_flare = 0.10 * math.exp(-((vt) / 0.12) ** 2)
        top_pinch = math.exp(-((1.0 - vt) / 0.09) ** 2)
        w_local = width * (1.0 - 0.34 * cinch + floor_flare - 0.05 * top_pinch)
        shift_x = tie_side * 0.062 * cinch
        row = []
        for i in range(nx + 1):
            ut = i / nx
            # Multi-harmonic organic fabric folds (deep tailored pleats + softer secondary drapery waves + gentle cloth crinkle!)
            primary = math.sin(ut * math.pi * 7.0 + 0.18 * math.sin(vt * math.pi * 2.0))
            secondary = 0.28 * math.sin(ut * math.pi * 14.0 - vt * 2.4 + tie_side * 0.8)
            micro = 0.08 * math.cos(ut * math.pi * 23.0 + vt * 5.2) * (1.0 - 0.6 * top_pinch)
            # Soft inward curl along both stitched vertical hem edges so edges look tailored, not paper-flat!
            edge_curl = 0.014 * (math.exp(-ut / 0.05) + math.exp(-(1.0 - ut) / 0.05))
            pleat_amp = 0.044 * (0.72 + 0.34 * (1.0 - vt) + 0.16 * cinch)
            pleat = pleat_amp * (primary + secondary + micro) + edge_curl

            # Slight horizontal gather compression in troughs so cloth has natural draped spacing
            x_gather = 0.008 * math.cos(ut * math.pi * 7.0) * (0.4 + 0.6 * cinch)
            x = x_center + shift_x + (ut - 0.5) * w_local + x_gather
            y = y_pos + pleat - 0.018 * cinch - 0.012 * floor_flare
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    # Tiled UV scale (u*2.8, v*8.2) so the woven fabric weave reads crisply at true physical thread scale!
    u_rep, v_rep = 2.8, 8.2
    for j in range(nz):
        for i in range(nx):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            for loop, uv in zip(
                f.loops,
                [
                    (i / nx * u_rep, j / nz * v_rep),
                    ((i + 1) / nx * u_rep, j / nz * v_rep),
                    ((i + 1) / nx * u_rep, (j + 1) / nz * v_rep),
                    (i / nx * u_rep, (j + 1) / nz * v_rep),
                ],
            ):
                loop[uv_l].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    # Real tailored drapery thickness (8.5 mm double-lined fabric heft!)
    sol = obj.modifiers.new("Solidify", 'SOLIDIFY')
    sol.thickness = 0.0085
    sol.offset = 0.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Solidify")
    set_smooth(obj, 62.0)
    obj.data.materials.append(mat)

    parts = [obj]

    # Woven braided tieback cord hugging the cinched waist so the drapery gather looks physically supported!
    if mat_tie:
        z_tie = z_bot + tie_vt * (z_top - z_bot)
        w_tie = width * (1.0 - 0.34) * 0.52
        cx_tie = x_center + tie_side * 0.062
        tie_pts = []
        for k in range(20):
            ang = -math.pi * 0.15 + (k / 19.0) * math.pi * 1.30
            tx = cx_tie + math.cos(ang) * (w_tie + 0.012)
            ty = y_pos - 0.018 - math.sin(ang) * 0.056
            tz = z_tie + 0.014 * math.cos(ang * 2.0)
            tie_pts.append(Vector((tx, ty, tz)))
        parts.append(create_tube_along_points(name + "_Tieback", tie_pts, radii=0.009, radial_segs=10, mat=mat_tie))

    # Brushed silver curtain rings sliding along the rod above each top pleat crest!
    if mat_ring:
        for k in range(6):
            rx = x_center + ((k / 5.0) - 0.5) * (width * 0.88)
            ring_pts = []
            for s in range(17):
                a = 2.0 * math.pi * s / 16.0
                ring_pts.append(Vector((rx, y_pos - 0.01 + 0.022 * math.cos(a), z_top + 0.010 + 0.022 * math.sin(a))))
            parts.append(create_tube_along_points(f"{name}_Ring_{k}", ring_pts, radii=0.0036, radial_segs=8, cap_ends=False, mat=mat_ring))

    return join_objects(parts, name)


def make_profile_molding(name, p_start, p_end, profile_out_z, normal_dir, mat, cap_ends=True):
    """Extrude a true multi-stepped carved architectural molding profile [(out_depth, z_height), ...]
    along a straight line from p_start (x0, y0) to p_end (x1, y1), projecting outward along normal_dir (nx, ny).
    Produces crisp classical ogee/cyma/bead/cove profiles with real depth and shadow!
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    p0 = Vector((p_start[0], p_start[1], 0.0))
    p1 = Vector((p_end[0], p_end[1], 0.0))
    nvec = Vector((normal_dir[0], normal_dir[1], 0.0)).normalized()
    length = (p1 - p0).length

    ring0 = []
    ring1 = []
    for out_d, z_h in profile_out_z:
        v0 = p0 + nvec * out_d + Vector((0.0, 0.0, z_h))
        v1 = p1 + nvec * out_d + Vector((0.0, 0.0, z_h))
        ring0.append(bm.verts.new(v0))
        ring1.append(bm.verts.new(v1))

    n_p = len(profile_out_z)
    for j in range(n_p):
        jn = (j + 1) % n_p
        f = bm.faces.new((ring0[j], ring1[j], ring1[jn], ring0[jn]))
        v0 = j / float(n_p)
        v1 = (j + 1) / float(n_p)
        for loop, uv in zip(f.loops, [(0.0, v0), (length, v0), (length, v1), (0.0, v1)]):
            loop[uv_layer].uv = uv

    if cap_ends and n_p >= 3:
        bm.faces.new(list(reversed(ring0)))
        bm.faces.new(ring1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj, 34.0)
    if mat:
        obj.data.materials.append(mat)
    return obj


def make_bolection_panel_frame(name, center_xyz, width, height, wall_axis, normal_sign, mat):
    """Build a genuine 3D mitered classical picture-frame bolection molding around a recessed wainscot bay!
    wall_axis: 'Y' (panel lies on X-Z plane, projects along Y*normal_sign) or 'X' (lies on Y-Z plane, projects along X*normal_sign).
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    cx, cy, cz = center_xyz
    hw, hh = width * 0.5, height * 0.5

    # Classical 7-point stepped bolection molding profile [(inset_from_outer, projection_depth)]
    profile = [
        (0.000, 0.000),  # flush back against wainscot
        (0.000, 0.012),  # crisp outer step
        (0.009, 0.017),  # raised outer bead crest
        (0.017, 0.012),  # ogee hollow
        (0.024, 0.021),  # bold projecting bolection nose!
        (0.032, 0.017),  # inner beveled slope
        (0.038, 0.006),  # shadow rabbet meeting recessed panel
        (0.038, 0.000),
    ]

    signs = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    rings = []
    for inset, proj in profile:
        ring = []
        for s_u, s_z in signs:
            u_off = s_u * (hw - inset)
            z_off = s_z * (hh - inset)
            if wall_axis == 'Y':
                pt = Vector((cx + u_off, cy + normal_sign * proj, cz + z_off))
            else:
                pt = Vector((cx + normal_sign * proj, cy + u_off, cz + z_off))
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    n_p = len(rings)
    for j in range(n_p):
        jn = (j + 1) % n_p
        r0, r1 = rings[j], rings[jn]
        for c in range(4):
            cn = (c + 1) % 4
            f = bm.faces.new((r0[c], r0[cn], r1[cn], r1[c]))
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, 0.5)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj, 34.0)
    if mat:
        obj.data.materials.append(mat)
    return obj


def make_fluted_casing(name, x_center, y_wall, z_bot, z_top, width, depth, mat, normal_sign=-1.0):
    """Build a vertical classical fluted casing pilaster with 3 crisp vertical concave flutes + outer stepped beads.
    Projects outward from y_wall along Y * normal_sign (-1.0 for window wall, +1.0 for rear wall).
    """
    hw = width * 0.5
    xs_prof = [
        (-hw, 0.000),
        (-hw, depth * 0.58),
        (-hw + 0.010, depth * 0.85),  # outer backband bead
        (-hw + 0.018, depth * 0.78),
        (-hw + 0.022, depth * 0.96),  # raised fillet before flute 1
        (-hw + 0.027, depth * 0.62),  # flute 1 trough
        (-hw + 0.032, depth * 0.96),  # ridge 1-2
        (-0.006, depth * 0.96),
        (0.000, depth * 0.60),        # center flute 2 trough
        (0.006, depth * 0.96),        # ridge 2-3
        (hw - 0.032, depth * 0.96),
        (hw - 0.027, depth * 0.62),   # flute 3 trough
        (hw - 0.022, depth * 0.96),   # inner fillet
        (hw - 0.012, depth * 0.82),
        (hw, depth * 0.68),
        (hw, 0.000),
    ]
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    r0 = [bm.verts.new((x_center + dx, y_wall + normal_sign * dy, z_bot)) for dx, dy in xs_prof]
    r1 = [bm.verts.new((x_center + dx, y_wall + normal_sign * dy, z_top)) for dx, dy in xs_prof]
    n_p = len(xs_prof)
    for j in range(n_p):
        jn = (j + 1) % n_p
        f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
        for loop in f.loops:
            loop[uv_layer].uv = (j / n_p, 0.5)
    bm.faces.new(list(reversed(r0)))
    bm.faces.new(r1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj, 34.0)
    if mat:
        obj.data.materials.append(mat)
    return obj


def make_rosette_corner_block(name, cx, y_wall, cz, size, depth, mat, normal_sign=-1.0):
    """Build a square classical corner rosette block with sculpted circular concentric floral rings."""
    parts = [make_box(name + "_Blk", cx, y_wall + normal_sign * depth * 0.5, cz, size, depth, size, mat, bevel=0.004)]
    prof = [
        (size * 0.38, 0.000),
        (size * 0.36, 0.005),
        (size * 0.29, 0.008),
        (size * 0.24, 0.004),
        (size * 0.18, 0.010),
        (size * 0.11, 0.006),
        (size * 0.07, 0.011),
        (0.001, 0.012),
    ]
    ros = create_lathe_mesh(name + "_Ros", prof, segments=32, cap_bottom=True, cap_top=True, flute_amp=0.0015, flute_count=12, flute_z_range=(0.003, 0.009), mat=mat)
    ros.rotation_euler = (-normal_sign * math.pi / 2.0, 0.0, 0.0)
    ros.location = (cx, y_wall + normal_sign * (depth - 0.001), cz)
    parts.append(ros)
    return join_objects(parts, name)


def build_back_wall_door(y_back, mat_walnut, mat_recess, mat_brass, mat_silver):
    """Build an authentic 6-panel raised-panel figured walnut interior door with antique brass hardware
    (escutcheon plate, keyhole, turned doorknob, 3 butt hinges, and tilted brass/silver mezuzah)
    seated cleanly inside the rear wall doorway opening at X = 0, Y = y_back (facing +Y into room).
    """
    parts = []
    # Door leaf: 0.874 m wide (X in [-0.437, +0.437]), 2.116 m tall (Z in [0.004, 2.120]), 0.044 m thick
    # Positioned slightly recessed inside the jamb at Y_center = y_back - 0.026 (front face at y_back - 0.004)
    y_leaf = y_back - 0.026
    t_leaf = 0.044
    y_front = y_leaf + t_leaf * 0.5  # y_back - 0.004

    # Dark reveal shadow backing behind the 3 mm perimeter door gap (zero light leaks!)
    parts.append(make_box("DoorShadowBack", 0.0, y_back - 0.088, 1.070, 0.940, 0.016, 2.150, mat_recess))

    # Solid perimeter stiles (vertical wood grain Z) — X in [-0.437, -0.321] and [+0.321, +0.437]
    # Every rail, mullion, panel back, sticking molding, and raised panel field is strictly
    # non-overlapping with explicit >= 2 mm depth separation by construction (ZERO coplanar z-fighting!).
    stile_w = 0.116
    parts.append(make_wood_box("DoorStile_L", -0.437 + stile_w * 0.5, y_leaf, 1.062, stile_w, t_leaf, 2.116, mat_walnut, grain_axis='Z', uv_scale=0.85, uv_offset=(0.12, 0.04), bevel=0.003))
    parts.append(make_wood_box("DoorStile_R", 0.437 - stile_w * 0.5, y_leaf, 1.062, stile_w, t_leaf, 2.116, mat_walnut, grain_axis='Z', uv_scale=0.85, uv_offset=(0.64, 0.19), bevel=0.003))

    # Horizontal rails (horizontal wood grain X) — butt strictly edge-to-edge between stiles (X in [-0.321, +0.321])!
    inner_w = 0.874 - 2.0 * stile_w  # exact 0.642 m -> ZERO overlap with stiles!
    rails = [
        ("DoorRail_Bot", 0.112, 0.216, 0.15),   # Z in [0.004, 0.220]
        ("DoorRail_Lock", 0.960, 0.176, 0.43),  # Z in [0.872, 1.048]
        ("DoorRail_Mid", 1.610, 0.118, 0.71),   # Z in [1.551, 1.669]
        ("DoorRail_Top", 2.046, 0.148, 0.29),   # Z in [1.972, 2.120]
    ]
    for rname, rz, rh, uoff in rails:
        parts.append(make_wood_box(rname, 0.0, y_leaf, rz, inner_w, t_leaf, rh, mat_walnut, grain_axis='X', uv_scale=0.85, uv_offset=(uoff, rz * 0.2), bevel=0.003))

    # 6 Genuine Stepped Raised Beveled Panels + 3 discrete center mullions strictly between rails (ZERO overlap!)
    panel_rows = [
        # (tag, z_bot, z_top) — exact clear heights between horizontal rails
        ("Bot", 0.220, 0.872),
        ("Mid", 1.048, 1.551),
        ("Top", 1.669, 1.972),
    ]
    col_xs = [("L", -0.1815), ("R", 0.1815)]  # each panel bay clear width = 0.279 m (X in [-0.321,-0.042] & [0.042,0.321])
    bay_w = 0.279
    mull_w = 0.084
    for rtag, zb, zt in panel_rows:
        zc = 0.5 * (zb + zt)
        bh = zt - zb
        # Discrete vertical center mullion strictly between zb and zt (ZERO coplanar crossing with rails!)
        parts.append(make_wood_box(f"DoorMullion_{rtag}", 0.0, y_leaf, zc, mull_w, t_leaf, bh, mat_walnut, grain_axis='Z', uv_scale=0.85, uv_offset=(0.38, zc * 0.25), bevel=0.0025))
        for ctag, cx in col_xs:
            # Layer 1: Deep recessed panel back pocket (front face at y_front - 0.015; inset 1.5 mm from stile/rail edges)
            parts.append(make_wood_box(f"DoorPanBack_{rtag}_{ctag}", cx, y_front - 0.023, zc, bay_w - 0.003, 0.016, bh - 0.003, mat_walnut, grain_axis='Z', uv_scale=0.90, uv_offset=(cx + 0.4, zc * 0.3), bevel=0.0015))
            # Layer 2: Stepped recessed molding frame lip (front face at y_front - 0.006 -> 6 mm behind rails/stiles!)
            # Vertical sticks span clear height; horizontal sticks butt strictly between vertical sticks (ZERO corner overlap!)
            m_t = 0.016
            stick_d = 0.009  # spans y in [y_front - 0.015, y_front - 0.006]
            stick_y = y_front - 0.006 - stick_d * 0.5
            for sx in (-1.0, 1.0):
                parts.append(make_wood_box(f"DoorStickV_{rtag}_{ctag}_{sx:.0f}", cx + sx * (bay_w * 0.5 - m_t * 0.5 - 0.0015), stick_y, zc, m_t, stick_d, bh - 0.003, mat_walnut, grain_axis='Z', uv_scale=0.95, bevel=0.0018))
            inner_h_w = bay_w - 2.0 * m_t - 0.004
            for sz in (-1.0, 1.0):
                parts.append(make_wood_box(f"DoorStickH_{rtag}_{ctag}_{sz:.0f}", cx, stick_y, zc + sz * (bh * 0.5 - m_t * 0.5 - 0.0015), inner_h_w, stick_d, m_t, mat_walnut, grain_axis='X', uv_scale=0.95, bevel=0.0018))
            # Layer 3: Raised beveled center panel field (front face at y_front - 0.002 -> 4 mm proud of sticking, 2 mm recessed behind stiles!)
            field_d = 0.013  # spans y in [y_front - 0.015, y_front - 0.002]
            parts.append(make_wood_box(f"DoorPanField_{rtag}_{ctag}", cx, y_front - 0.002 - field_d * 0.5, zc, bay_w - 0.056, field_d, bh - 0.056, mat_walnut, grain_axis='Z', uv_scale=0.88, uv_offset=(cx * 0.7 + 0.2, zc * 0.4), bevel=0.004))

    # Antique Brass Door Hardware (right lock stile at X = +0.366, Z = 0.960; hinges on left jamb X = -0.438)
    hx, hz = 0.366, 0.960
    # 1. Stepped classical brass backplate escutcheon
    parts.append(make_box("DoorEscutcheon", hx, y_front + 0.004, hz - 0.014, 0.044, 0.008, 0.168, mat_brass, bevel=0.003))
    # Dark keyhole slot below knob
    parts.append(make_box("DoorKeyhole", hx, y_front + 0.0085, hz - 0.062, 0.006, 0.003, 0.018, mat_recess, bevel=0.001))
    # 2. Turned antique-brass doorknob (smooth 32-seg lathe projecting into the room along +Y!)
    knob_prof = [
        (0.022, 0.000),
        (0.021, 0.005),
        (0.014, 0.009),
        (0.009, 0.015),
        (0.009, 0.028),
        (0.016, 0.036),
        (0.027, 0.048),
        (0.030, 0.058),
        (0.027, 0.068),
        (0.018, 0.075),
        (0.006, 0.078),
        (0.001, 0.079),
    ]
    knob = create_lathe_mesh("DoorKnobBrass", knob_prof, segments=32, cap_bottom=True, cap_top=True, mat=mat_brass)
    knob.rotation_euler = (-math.pi / 2.0, 0.0, 0.0)
    knob.location = (hx, y_front + 0.007, hz + 0.014)
    parts.append(knob)

    # 3. Three classical brass butt hinge barrels along left edge of door
    for idx_h, h_z in enumerate((0.28, 1.06, 1.84)):
        h_prof = [(0.0055, 0.0), (0.0075, 0.004), (0.0075, 0.088), (0.0055, 0.092), (0.001, 0.095)]
        hinge = create_lathe_mesh(f"DoorHinge_{idx_h}", h_prof, segments=16, cap_bottom=True, cap_top=True, mat=mat_brass)
        hinge.location = (-0.436, y_front + 0.004, h_z - 0.046)
        parts.append(hinge)

    # 4. Traditional tilted silver & brass Mezuzah case on the upper-right doorpost (ZERO cap/body coplanar overlap!)
    mez_parts = []
    mez_body = make_box("MezuzahBody", 0.0, 0.0, 0.0, 0.016, 0.014, 0.092, mat_silver, bevel=0.003)
    mez_cap_t = make_box("MezuzahCapT", 0.0, 0.0, 0.052, 0.022, 0.018, 0.012, mat_brass, bevel=0.002)
    mez_cap_b = make_box("MezuzahCapB", 0.0, 0.0, -0.052, 0.022, 0.018, 0.012, mat_brass, bevel=0.002)
    mez_parts.extend([mez_body, mez_cap_t, mez_cap_b])
    mez = join_objects(mez_parts, "DoorMezuzah")
    # Mount cleanly flush on the fluted door casing face, tilted traditionally inward (~22 deg)
    mez.location = (0.506, y_back + 0.043, 1.48)
    mez.rotation_euler = (0.0, math.radians(-22.0), 0.0)
    parts.append(mez)

    door_obj = join_objects(parts, "BackDoor_Heirloom")
    set_smooth(door_obj, 22.0)
    return door_obj


def build_room():
    """Build the warm lived-in Hanukkah room shell with classic herringbone oak parquet floor
    and ornate carved classical architectural moldings (crown+dentils, baseboards, chair rail,
    bolection wainscot panels, fluted window casings with corner rosettes & pediment header)."""
    reset_scene()

    W_HALF = 2.80
    Y_WIN = 2.20   # -> Three.js Z = -2.20
    Y_BACK = -2.60  # -> Three.js Z = +2.60
    H_CEIL = 2.90

    # Materials
    mat_floor = make_pbr_material(
        "HerringboneOakParquet",
        metallic=0.0,
        roughness=0.34,
        coat=0.18,
        coat_roughness=0.22,
        color_tex_path=os.path.join(TEXTURES_DIR, "floor_albedo.jpg"),
        rough_tex_path=os.path.join(TEXTURES_DIR, "floor_rough.jpg"),
        bump_tex_path=os.path.join(TEXTURES_DIR, "floor_normal.png"),
        bump_strength=0.85,
    )
    mat_rug = make_pbr_material(
        "WovenHanukkahRug",
        metallic=0.0,
        roughness=0.88,
        color_tex_path=os.path.join(TEXTURES_DIR, "rug_albedo.jpg"),
    )
    mat_wall_cream = make_pbr_material(
        "WarmPlasterWall",
        base_color=(0.76, 0.73, 0.68, 1.0),
        metallic=0.0,
        roughness=0.86,
        rough_tex_path=os.path.join(TEXTURES_DIR, "wall_plaster_rough.jpg"),
        bump_tex_path=os.path.join(TEXTURES_DIR, "wall_plaster_normal.png"),
        bump_strength=0.22,
    )
    mat_wall_navy = make_pbr_material(
        "TwilightBlueAccentWall",
        base_color=(0.11, 0.16, 0.28, 1.0),
        metallic=0.0,
        roughness=0.82,
        rough_tex_path=os.path.join(TEXTURES_DIR, "wall_plaster_rough.jpg"),
        bump_tex_path=os.path.join(TEXTURES_DIR, "wall_plaster_normal.png"),
        bump_strength=0.22,
    )
    mat_trim_white = make_pbr_material(
        "CreamWainscotTrim",
        base_color=(0.89, 0.875, 0.84, 1.0),
        metallic=0.0,
        roughness=0.38,
        coat=0.12,
        coat_roughness=0.25,
        rough_tex_path=os.path.join(TEXTURES_DIR, "molding_satin_rough.jpg"),
        bump_tex_path=os.path.join(TEXTURES_DIR, "molding_satin_normal.png"),
        bump_strength=0.10,
    )
    mat_ceiling = make_pbr_material(
        "PlasterCeiling",
        base_color=(0.84, 0.82, 0.78, 1.0),
        metallic=0.0,
        roughness=0.90,
    )
    mat_curtain = make_pbr_material(
        "RoyalVelvetCurtain",
        metallic=0.0,
        roughness=0.84,
        specular=0.28,
        color_tex_path=os.path.join(TEXTURES_DIR, "curtain_albedo.jpg"),
        rough_tex_path=os.path.join(TEXTURES_DIR, "curtain_rough.jpg"),
        bump_tex_path=os.path.join(TEXTURES_DIR, "curtain_normal.png"),
        bump_strength=1.15,
    )
    mat_curtain_tie = make_pbr_material(
        "CurtainTiebackCord",
        base_color=(0.76, 0.68, 0.48, 1.0),
        metallic=0.22,
        roughness=0.58,
    )
    mat_silver = make_pbr_material(
        "BrushedSilverHardware",
        base_color=(0.90, 0.92, 0.95, 1.0),
        metallic=0.95,
        roughness=0.22,
    )
    mat_walnut = make_pbr_material(
        "SideboardWalnut",
        metallic=0.0,
        roughness=0.34,
        coat=0.28,
        coat_roughness=0.22,
        color_tex_path=os.path.join(TEXTURES_DIR, "cabinet_walnut_albedo.jpg"),
        rough_tex_path=os.path.join(TEXTURES_DIR, "cabinet_walnut_rough.jpg"),
        bump_tex_path=os.path.join(TEXTURES_DIR, "cabinet_walnut_normal.png"),
        bump_strength=0.45,
    )
    mat_walnut_recess = make_pbr_material(
        "SideboardRecessWalnut",
        base_color=(0.032, 0.016, 0.009, 1.0),
        metallic=0.0,
        roughness=0.72,
    )
    mat_brass = make_pbr_material(
        "SideboardBrassHardware",
        base_color=(0.78, 0.56, 0.20, 1.0),
        metallic=0.92,
        roughness=0.22,
        coat=0.18,
    )
    mat_sconce_shade = make_pbr_material(
        "WarmLinenShade",
        base_color=(0.98, 0.92, 0.80, 1.0),
        roughness=0.65,
        emission=(1.0, 0.74, 0.38, 1.0),
        emission_strength=1.35,
    )
    mat_window_glass = make_pbr_material(
        "WindowGlass",
        base_color=(0.76, 0.86, 1.0, 1.0),
        metallic=0.08,
        roughness=0.06,
        alpha=0.14,
    )

    static_arch = []

    # 1. Classic Herringbone Oak Parquet Floor (scaled cleanly at 0.85 repeats/m -> crisp real-world ~8cm x 32cm parquet blocks!) & Ceiling
    static_arch.append(make_box("Floor", 0.0, (Y_WIN + Y_BACK) * 0.5, -0.02, W_HALF * 2, Y_WIN - Y_BACK, 0.04, mat_floor, uv_scale=0.85))
    static_arch.append(make_box("Ceiling", 0.0, (Y_WIN + Y_BACK) * 0.5, H_CEIL + 0.02, W_HALF * 2, Y_WIN - Y_BACK, 0.04, mat_ceiling, uv_scale=0.4))

    # 2. Side walls & Rear wall (with genuine recessed interior doorway opening at X in [-0.46, +0.46], Z in [0, 2.14]!)
    static_arch.append(make_box("WallLeft", -W_HALF - 0.04, (Y_WIN + Y_BACK) * 0.5, H_CEIL * 0.5, 0.08, Y_WIN - Y_BACK, H_CEIL, mat_wall_cream, uv_scale=0.4))
    static_arch.append(make_box("WallRight", W_HALF + 0.04, (Y_WIN + Y_BACK) * 0.5, H_CEIL * 0.5, 0.08, Y_WIN - Y_BACK, H_CEIL, mat_wall_cream, uv_scale=0.4))

    door_hx = 0.460   # clear doorway opening X in [-0.46, +0.46]
    door_h = 2.140    # clear doorway height Z in [0.00, 2.14]
    back_t = 0.120
    y_back_c = Y_BACK - back_t * 0.5
    back_side_w = W_HALF - door_hx
    static_arch.append(make_box("WallBackLeft", -(door_hx + back_side_w * 0.5), y_back_c, H_CEIL * 0.5, back_side_w, back_t, H_CEIL, mat_wall_cream, uv_scale=0.4))
    static_arch.append(make_box("WallBackRight", (door_hx + back_side_w * 0.5), y_back_c, H_CEIL * 0.5, back_side_w, back_t, H_CEIL, mat_wall_cream, uv_scale=0.4))
    back_top_h = H_CEIL - door_h
    static_arch.append(make_box("WallBackTop", 0.0, y_back_c, door_h + back_top_h * 0.5, door_hx * 2.0, back_t, back_top_h, mat_wall_cream, uv_scale=0.4))

    # 3. Back Window Wall (Y = +2.20 -> Three.js Z = -2.20) in deep twilight navy-blue accent with true rectangular opening
    wx = 0.95
    wz0, wz1 = 0.85, 2.45
    wall_t = 0.20
    yc = Y_WIN + wall_t * 0.5
    left_w = W_HALF - wx
    static_arch.append(make_box("WinWallLeft", -(wx + left_w * 0.5), yc, H_CEIL * 0.5, left_w, wall_t, H_CEIL, mat_wall_navy, uv_scale=0.4))
    static_arch.append(make_box("WinWallRight", (wx + left_w * 0.5), yc, H_CEIL * 0.5, left_w, wall_t, H_CEIL, mat_wall_navy, uv_scale=0.4))
    static_arch.append(make_box("WinWallBottom", 0.0, yc, wz0 * 0.5, wx * 2.0, wall_t, wz0, mat_wall_navy, uv_scale=0.4))
    top_h = H_CEIL - wz1
    static_arch.append(make_box("WinWallTop", 0.0, yc, wz1 + top_h * 0.5, wx * 2.0, wall_t, top_h, mat_wall_navy, uv_scale=0.4))

    # 4. CLASSICAL CARVED ARCHITECTURAL MILLWORK & PROFILED MOLDINGS
    # Wainscot lower wood backing — height stops cleanly at Z = 0.805 on window wall (zero sill overlap!)
    static_arch.append(make_box("WainscotWin", 0.0, Y_WIN - 0.011, 0.402, W_HALF * 2, 0.020, 0.804, mat_trim_white, uv_scale=0.5))
    static_arch.append(make_box("WainscotLeft", -W_HALF + 0.011, (Y_WIN + Y_BACK) * 0.5, 0.45, 0.020, Y_WIN - Y_BACK, 0.90, mat_trim_white, uv_scale=0.5))
    static_arch.append(make_box("WainscotRight", W_HALF - 0.011, (Y_WIN + Y_BACK) * 0.5, 0.45, 0.020, Y_WIN - Y_BACK, 0.90, mat_trim_white, uv_scale=0.5))
    # Back-wall wainscot panels flanking the interior door cleanly (stopping at door casing +/-0.562 & inner side wainscot +-(W_HALF-0.022)!)
    back_wain_w = (W_HALF - 0.022) - 0.562
    static_arch.append(make_box("WainscotBackL", -(0.562 + back_wain_w * 0.5), Y_BACK + 0.011, 0.45, back_wain_w, 0.020, 0.90, mat_trim_white, uv_scale=0.5))
    static_arch.append(make_box("WainscotBackR", (0.562 + back_wain_w * 0.5), Y_BACK + 0.011, 0.45, back_wain_w, 0.020, 0.90, mat_trim_white, uv_scale=0.5))

    # A. Tall Multi-Stepped Georgian Baseboards (quarter-round shoe + plinth + ogee cap!)
    baseboard_prof = [
        (0.000, 0.000),
        (0.036, 0.000),
        (0.036, 0.012),
        (0.026, 0.024),
        (0.024, 0.115),
        (0.029, 0.125),
        (0.022, 0.136),
        (0.026, 0.148),
        (0.012, 0.160),
        (0.000, 0.165),
    ]
    static_arch.append(make_profile_molding("BaseboardWin", (-W_HALF + 0.022, Y_WIN - 0.022), (W_HALF - 0.022, Y_WIN - 0.022), baseboard_prof, (0, -1), mat_trim_white))
    static_arch.append(make_profile_molding("BaseboardLeft", (-W_HALF + 0.022, Y_BACK + 0.022), (-W_HALF + 0.022, Y_WIN - 0.022), baseboard_prof, (1, 0), mat_trim_white))
    static_arch.append(make_profile_molding("BaseboardRight", (W_HALF - 0.022, Y_WIN - 0.022), (W_HALF - 0.022, Y_BACK + 0.022), baseboard_prof, (-1, 0), mat_trim_white))
    static_arch.append(make_profile_molding("BaseboardBackL", (-W_HALF + 0.022, Y_BACK + 0.022), (-0.562, Y_BACK + 0.022), baseboard_prof, (0, 1), mat_trim_white))
    static_arch.append(make_profile_molding("BaseboardBackR", (0.562, Y_BACK + 0.022), (W_HALF - 0.022, Y_BACK + 0.022), baseboard_prof, (0, 1), mat_trim_white))

    # B. Sculpted 9-Point Classical Chair Rail — split cleanly at window sill & rear door casings!
    def chair_rail_prof(z_base):
        return [
            (0.000, z_base + 0.000),
            (0.018, z_base + 0.004),
            (0.026, z_base + 0.012),
            (0.020, z_base + 0.020),
            (0.038, z_base + 0.030),
            (0.040, z_base + 0.042),
            (0.032, z_base + 0.052),
            (0.022, z_base + 0.060),
            (0.010, z_base + 0.068),
            (0.000, z_base + 0.072),
        ]

    # Stop window-wall chair rail cleanly at X = +/-1.045 (outside window sill at +/-1.035!)
    static_arch.append(make_profile_molding("ChairRailWinL", (-W_HALF + 0.022, Y_WIN - 0.022), (-wx - 0.095, Y_WIN - 0.022), chair_rail_prof(0.795), (0, -1), mat_trim_white))
    static_arch.append(make_profile_molding("ChairRailWinR", (wx + 0.095, Y_WIN - 0.022), (W_HALF - 0.022, Y_WIN - 0.022), chair_rail_prof(0.795), (0, -1), mat_trim_white))
    static_arch.append(make_profile_molding("ChairRailLeft", (-W_HALF + 0.022, Y_BACK + 0.022), (-W_HALF + 0.022, Y_WIN - 0.022), chair_rail_prof(0.86), (1, 0), mat_trim_white))
    static_arch.append(make_profile_molding("ChairRailRight", (W_HALF - 0.022, Y_WIN - 0.022), (W_HALF - 0.022, Y_BACK + 0.022), chair_rail_prof(0.86), (-1, 0), mat_trim_white))
    static_arch.append(make_profile_molding("ChairRailBackL", (-W_HALF + 0.022, Y_BACK + 0.022), (-0.562, Y_BACK + 0.022), chair_rail_prof(0.86), (0, 1), mat_trim_white))
    static_arch.append(make_profile_molding("ChairRailBackR", (0.562, Y_BACK + 0.022), (W_HALF - 0.022, Y_BACK + 0.022), chair_rail_prof(0.86), (0, 1), mat_trim_white))

    # C. Ornate Classical Crown Molding (Cyma Recta + Cove + Fillet) + Carved 3D Dentil Blocks on ALL 4 WALLS!
    crown_prof = [
        (0.000, H_CEIL - 0.145),
        (0.016, H_CEIL - 0.142),
        (0.024, H_CEIL - 0.132),  # lower astragal bead
        (0.018, H_CEIL - 0.122),
        (0.032, H_CEIL - 0.105),  # dentil bed fascia
        (0.038, H_CEIL - 0.088),
        (0.062, H_CEIL - 0.062),  # sweeping cyma-recta ogee curve!
        (0.095, H_CEIL - 0.036),
        (0.118, H_CEIL - 0.016),  # top corona projection
        (0.122, H_CEIL),
        (0.000, H_CEIL),
    ]
    static_arch.append(make_profile_molding("CrownWin", (-W_HALF, Y_WIN), (W_HALF, Y_WIN), crown_prof, (0, -1), mat_trim_white))
    static_arch.append(make_profile_molding("CrownBack", (-W_HALF, Y_BACK), (W_HALF, Y_BACK), crown_prof, (0, 1), mat_trim_white))
    static_arch.append(make_profile_molding("CrownLeft", (-W_HALF, Y_BACK), (-W_HALF, Y_WIN), crown_prof, (1, 0), mat_trim_white))
    static_arch.append(make_profile_molding("CrownRight", (W_HALF, Y_WIN), (W_HALF, Y_BACK), crown_prof, (-1, 0), mat_trim_white))

    # Rhythmic row of carved 3D dentil blocks tucked beneath the crown corona along ALL 4 WALLS!
    dentil_bm = bmesh.new()
    dentil_z = H_CEIL - 0.098
    # Window wall & Back wall dentils
    x_d = -W_HALF + 0.14
    while x_d <= W_HALF - 0.14:
        bmesh.ops.create_cube(dentil_bm, size=1.0, matrix=Matrix.Translation((x_d, Y_WIN - 0.044, dentil_z)) @ Matrix.Diagonal((0.024, 0.028, 0.030, 1.0)))
        bmesh.ops.create_cube(dentil_bm, size=1.0, matrix=Matrix.Translation((x_d, Y_BACK + 0.044, dentil_z)) @ Matrix.Diagonal((0.024, 0.028, 0.030, 1.0)))
        x_d += 0.056
    # Side wall dentils
    y_d = Y_BACK + 0.14
    while y_d <= Y_WIN - 0.14:
        bmesh.ops.create_cube(dentil_bm, size=1.0, matrix=Matrix.Translation((-W_HALF + 0.044, y_d, dentil_z)) @ Matrix.Diagonal((0.028, 0.024, 0.030, 1.0)))
        bmesh.ops.create_cube(dentil_bm, size=1.0, matrix=Matrix.Translation((W_HALF - 0.044, y_d, dentil_z)) @ Matrix.Diagonal((0.028, 0.024, 0.030, 1.0)))
        y_d += 0.056
    dm = bpy.data.meshes.new("CrownDentils")
    dentil_bm.to_mesh(dm)
    dentil_bm.free()
    dentil_obj = bpy.data.objects.new("CrownDentils", dm)
    bpy.context.collection.objects.link(dentil_obj)
    dentil_obj.data.materials.append(mat_trim_white)
    static_arch.append(dentil_obj)

    # D. True 3D Mitered Bolection Wainscoting Panels (sculpted depth & shadow — ALL 4 WALLS!)
    # Window wall wainscot bays (6 evenly proportioned bays)
    for idx_p, (px, pw) in enumerate([(-2.22, 0.72), (-1.36, 0.62), (-0.48, 0.76), (0.48, 0.76), (1.36, 0.62), (2.22, 0.72)]):
        static_arch.append(make_bolection_panel_frame(f"WainBolection_Win_{idx_p}", (px, Y_WIN - 0.020, 0.49), pw, 0.52, 'Y', -1.0, mat_trim_white))
        static_arch.append(make_bolection_panel_frame(f"WainInner_Win_{idx_p}", (px, Y_WIN - 0.020, 0.49), pw - 0.12, 0.40, 'Y', -1.0, mat_trim_white))

    # Back wall wainscot bays (4 evenly proportioned bays flanking the interior door!)
    for idx_b, (bx, bw) in enumerate([(-2.14, 0.80), (-1.14, 0.80), (1.14, 0.80), (2.14, 0.80)]):
        static_arch.append(make_bolection_panel_frame(f"WainBolection_Back_{idx_b}", (bx, Y_BACK + 0.020, 0.51), bw, 0.54, 'Y', 1.0, mat_trim_white))
        static_arch.append(make_bolection_panel_frame(f"WainInner_Back_{idx_b}", (bx, Y_BACK + 0.020, 0.51), bw - 0.12, 0.42, 'Y', 1.0, mat_trim_white))

    # Upper back wall classical gallery molding panels flanking the interior door
    for sgn_b, tag in [(-1.0, "L"), (1.0, "R")]:
        static_arch.append(make_bolection_panel_frame(f"UpperBackFrame_{tag}", (sgn_b * 1.66, Y_BACK + 0.002, 1.72), 1.38, 1.18, 'Y', 1.0, mat_trim_white))

    # Back wall Classical Interior Door Surround (jambs, plinth blocks, fluted casings, corner rosettes & pediment header!)
    y_dtrim = Y_BACK + 0.003  # 3 mm proud of back wall face (Y_BACK = -2.60)
    # Recessed door jamb lining inside the wall opening
    dj_t = 0.022
    static_arch.append(make_box("DoorJamb_L", -door_hx + dj_t * 0.5, Y_BACK - 0.048, door_h * 0.5, dj_t, 0.104, door_h, mat_trim_white))
    static_arch.append(make_box("DoorJamb_R", door_hx - dj_t * 0.5, Y_BACK - 0.048, door_h * 0.5, dj_t, 0.104, door_h, mat_trim_white))
    static_arch.append(make_box("DoorJamb_Top", 0.0, Y_BACK - 0.048, door_h - dj_t * 0.5, (door_hx - dj_t) * 2.0, 0.104, dj_t, mat_trim_white))
    # Tall Georgian plinth blocks at floor level so baseboards terminate cleanly!
    dc_w = 0.104
    dc_d = 0.040
    for sgn_d, tag in [(-1.0, "L"), (1.0, "R")]:
        cx_d = sgn_d * (door_hx + dc_w * 0.5 - 0.002)
        static_arch.append(make_box(f"DoorPlinth_{tag}", cx_d, y_dtrim + 0.023, 0.098, dc_w + 0.006, 0.046, 0.196, mat_trim_white, bevel=0.004))
        static_arch.append(make_fluted_casing(f"DoorCasingFluted_{tag}", cx_d, y_dtrim, 0.195, door_h - 0.002, dc_w, dc_d, mat_trim_white, normal_sign=1.0))
        static_arch.append(make_rosette_corner_block(f"DoorRosette_{tag}", cx_d, y_dtrim + 0.003, door_h + 0.056, 0.114, 0.046, mat_trim_white, normal_sign=1.0))

    # Stepped Classical Architrave & Crown Pediment Header across the top of the door!
    door_hdr_prof = [
        (0.000, door_h + 0.001),
        (0.040, door_h + 0.001),
        (0.042, door_h + 0.024),
        (0.034, door_h + 0.040),
        (0.034, door_h + 0.086),
        (0.050, door_h + 0.100),
        (0.070, door_h + 0.120),
        (0.076, door_h + 0.134),
        (0.000, door_h + 0.134),
    ]
    static_arch.append(make_profile_molding("DoorPedimentHeader", (-door_hx + 0.002, y_dtrim), (door_hx - 0.002, y_dtrim), door_hdr_prof, (0, 1), mat_trim_white))
    door_cap_prof = [
        (0.000, door_h + 0.114),
        (0.056, door_h + 0.114),
        (0.076, door_h + 0.130),
        (0.082, door_h + 0.144),
        (0.000, door_h + 0.144),
    ]
    static_arch.append(make_profile_molding("DoorPedimentCap", (-door_hx - 0.138, y_dtrim), (door_hx + 0.138, y_dtrim), door_cap_prof, (0, 1), mat_trim_white))

    # Side walls bolection wainscot panels
    for idx_s, py in enumerate([-1.85, -0.95, -0.05, 0.85, 1.65]):
        static_arch.append(make_bolection_panel_frame(f"WainBolection_L_{idx_s}", (-W_HALF + 0.020, py, 0.51), 0.72, 0.54, 'X', 1.0, mat_trim_white))
        static_arch.append(make_bolection_panel_frame(f"WainBolection_R_{idx_s}", (W_HALF - 0.020, py, 0.51), 0.72, 0.54, 'X', -1.0, mat_trim_white))

    # Upper wall decorative classical gallery molding frames flanking the window (around Rebbe portrait & Star of David!)
    for sgn_w, tag in [(-1.0, "L"), (1.0, "R")]:
        static_arch.append(make_bolection_panel_frame(f"UpperWallFrame_{tag}", (sgn_w * 1.94, Y_WIN - 0.002, 1.56), 0.82, 1.12, 'Y', -1.0, mat_trim_white))

    # 5. FLUTED CLASSICAL WINDOW TRIM, ROSETTE CORNER BLOCKS, PEDIMENT HEADER & PROFILED SILL
    # Every trim element is deliberately offset by 2-6 mm from walls/jambs/muntins — ZERO coplanar z-fighting!
    y_trim = Y_WIN - 0.003  # 3 mm proud of WinWall front face (Y_WIN = 2.200)

    # Profiled bullnose & cove windowsill ledge (cleanly clear of curtains & chair rail!)
    sill_prof = [
        (-0.205, wz0 - 0.046),
        (-0.205, wz0 - 0.002),
        (0.055, wz0 - 0.002),
        (0.068, wz0 - 0.008),
        (0.068, wz0 - 0.024),
        (0.054, wz0 - 0.032),
        (0.036, wz0 - 0.038),
        (0.036, wz0 - 0.064),
        (0.022, wz0 - 0.074),
        (0.000, wz0 - 0.080),
    ]
    static_arch.append(make_profile_molding("WindowSillProfiled", (-wx - 0.082, y_trim), (wx + 0.082, y_trim), sill_prof, (0, -1), mat_trim_white))

    # Decorative carved sill corbel brackets tucked cleanly below the sill apron (zero overlap!)
    for sx in (-wx - 0.02, wx + 0.02):
        static_arch.append(make_box(f"SillCorbel_{sx:.2f}", sx, y_trim - 0.024, wz0 - 0.104, 0.046, 0.042, 0.048, mat_trim_white, bevel=0.007))

    # Fluted Classical Vertical Window Casings (cleanly outside X = +/-0.953, proud of wall at y_trim!)
    casing_w = 0.102
    casing_d = 0.040
    static_arch.append(make_fluted_casing("WinCasingFluted_L", -wx - casing_w * 0.5 - 0.003, y_trim, wz0 + 0.001, wz1 - 0.002, casing_w, casing_d, mat_trim_white))
    static_arch.append(make_fluted_casing("WinCasingFluted_R", wx + casing_w * 0.5 + 0.003, y_trim, wz0 + 0.001, wz1 - 0.002, casing_w, casing_d, mat_trim_white))

    # Sculpted Classical Corner Rosette Blocks at upper-left & upper-right (slightly proud of pediment header!)
    static_arch.append(make_rosette_corner_block("WinRosette_L", -wx - casing_w * 0.5 - 0.003, y_trim - 0.003, wz1 + 0.058, 0.114, 0.046, mat_trim_white))
    static_arch.append(make_rosette_corner_block("WinRosette_R", wx + casing_w * 0.5 + 0.003, y_trim - 0.003, wz1 + 0.058, 0.114, 0.046, mat_trim_white))

    # Stepped Classical Architrave & Crown Pediment Header running cleanly BETWEEN the two corner rosettes!
    header_prof = [
        (0.000, wz1 + 0.003),
        (0.040, wz1 + 0.003),
        (0.042, wz1 + 0.026),
        (0.034, wz1 + 0.042),
        (0.034, wz1 + 0.088),
        (0.050, wz1 + 0.102),
        (0.070, wz1 + 0.122),
        (0.076, wz1 + 0.136),
        (0.000, wz1 + 0.136),
    ]
    static_arch.append(make_profile_molding("WinPedimentHeader", (-wx + 0.002, y_trim), (wx - 0.002, y_trim), header_prof, (0, -1), mat_trim_white))
    # Continuous projecting top crown cap spanning across both rosettes cleanly above them!
    top_cap_prof = [
        (0.000, wz1 + 0.116),
        (0.056, wz1 + 0.116),
        (0.076, wz1 + 0.132),
        (0.082, wz1 + 0.146),
        (0.000, wz1 + 0.146),
    ]
    static_arch.append(make_profile_molding("WinPedimentCap", (-wx - 0.138, y_trim), (wx + 0.138, y_trim), top_cap_prof, (0, -1), mat_trim_white))

    # Inner sash jambs — cleanly inset inside the opening (ZERO coplanar overlap with WinWall or each other!)
    jamb_t = 0.040
    static_arch.append(make_box("WinJambL", -wx + jamb_t * 0.5 + 0.002, Y_WIN + 0.100, (wz0 + wz1) * 0.5, jamb_t, 0.192, wz1 - wz0 - 0.006, mat_trim_white))
    static_arch.append(make_box("WinJambR", wx - jamb_t * 0.5 - 0.002, Y_WIN + 0.100, (wz0 + wz1) * 0.5, jamb_t, 0.192, wz1 - wz0 - 0.006, mat_trim_white))
    static_arch.append(make_box("WinJambTop", 0.0, Y_WIN + 0.100, wz1 - jamb_t * 0.5 - 0.002, (wx - jamb_t - 0.004) * 2.0, 0.192, jamb_t, mat_trim_white))

    # Muntins with DELIBERATE 6 mm depth offset between vertical & horizontal bars (ZERO crossing z-fighting!)
    for mx in (-0.34, 0.34):
        static_arch.append(make_box(f"MuntinV_{mx:.2f}", mx, Y_WIN + 0.128, (wz0 + wz1) * 0.5, 0.026, 0.032, wz1 - wz0 - jamb_t - 0.008, mat_trim_white, bevel=0.004))
    static_arch.append(make_box("MuntinH_Mid", 0.0, Y_WIN + 0.130, 1.72, (wx - jamb_t - 0.004) * 2.0, 0.020, 0.028, mat_trim_white, bevel=0.004))

    # 6. Heirloom 9-Drawer Figured Walnut Sideboard / Credenza along Right Wall
    #    + Heirloom 6-Panel Figured Walnut Interior Door with Brass Hardware in Back Wall
    #    Both present during Cycles room_shell baking so the walls, moldings & floor get authentic AO!
    sb_x, sb_y = 2.50, 0.42
    sideboard_obj = build_heirloom_sideboard(sb_x, sb_y, mat_walnut, mat_walnut_recess, mat_brass)
    back_door_obj = build_back_wall_door(Y_BACK, mat_walnut, mat_walnut_recess, mat_brass, mat_silver)

    # Join static architectural shell & bake Cycles GI/AO lightmap so every carved molding & dentil gets authentic soft AO!
    room_shell = join_objects(static_arch, "Room_Architecture")

    bake_lightmap_for_object(
        room_shell,
        os.path.join(TEXTURES_DIR, "room_lightmap.jpg"),
        res=1024,
        samples=36,
        lights=[
            ("BakeRoomWarm", 'POINT', (0.0, 0.35, 1.55), 115.0, (1.0, 0.78, 0.52), 0.55),
            ("BakeRoomRearWarm", 'POINT', (0.0, -1.30, 1.95), 95.0, (1.0, 0.80, 0.56), 0.65),
            ("BakeSconceL", 'POINT', (-1.71, 2.02, 1.96), 48.0, (1.0, 0.74, 0.42), 0.18),
            ("BakeSconceR", 'POINT', (1.71, 2.02, 1.96), 48.0, (1.0, 0.74, 0.42), 0.18),
            ("BakeSideboard", 'POINT', (2.42, 0.82, 1.15), 40.0, (1.0, 0.76, 0.44), 0.22),
            ("BakeMoon", 'AREA', (0.0, 2.85, 1.75), 55.0, (0.50, 0.68, 1.0), 1.6),
        ],
    )

    # 7. Woven Blue/White/Silver Hanukkah Area Rug centered under table (pulled slightly smaller 2.75 x 2.05m so MORE gorgeous herringbone oak parquet floor frames the rug!)
    rug = make_box("HanukkahRug", 0.0, 0.35, 0.004, 2.75, 2.00, 0.008, mat_rug, uv_scale=1.0, bevel=0.002)
    bm_rg = bmesh.new()
    bm_rg.from_mesh(rug.data)
    uv_rg = bm_rg.loops.layers.uv.active
    for f in bm_rg.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_rg].uv = ((co.x + 1.375) / 2.75, (co.y - 0.35 + 1.00) / 2.00)
    bm_rg.to_mesh(rug.data)
    bm_rg.free()

    # 8. Draped Woven Royal-Blue Textile Curtains + Rings + Tiebacks + Brushed Silver Rod
    # Positioned cleanly at X = +/-1.26 (outer edge ~1.49 m) so there is >13 cm open wall clearance to wall sconces!
    build_curtain_panel("Curtain_Left", -1.26, Y_WIN - 0.145, 0.014, 2.61, 0.46, mat_curtain, tie_side=-1.0, mat_tie=mat_curtain_tie, mat_ring=mat_silver)
    build_curtain_panel("Curtain_Right", 1.26, Y_WIN - 0.145, 0.014, 2.61, 0.46, mat_curtain, tie_side=1.0, mat_tie=mat_curtain_tie, mat_ring=mat_silver)

    rod_pts = [Vector((-1.55, Y_WIN - 0.155, 2.62)), Vector((1.55, Y_WIN - 0.155, 2.62))]
    create_tube_along_points("CurtainRod", rod_pts, radii=0.014, radial_segs=16, mat=mat_silver)
    for sx in (-1.59, 1.59):
        bm_f = bmesh.new()
        bmesh.ops.create_uvsphere(bm_f, u_segments=16, v_segments=12, radius=0.032, matrix=Matrix.Translation((sx, Y_WIN - 0.155, 2.62)))
        mf = bpy.data.meshes.new(f"RodFinial_{sx:.1f}")
        bm_f.to_mesh(mf)
        bm_f.free()
        fo = bpy.data.objects.new(f"RodFinial_{sx:.1f}", mf)
        bpy.context.collection.objects.link(fo)
        set_smooth(fo, 60.0)
        fo.data.materials.append(mat_silver)

    # 9. Twin Warm Brushed-Silver Wall Sconces cleanly OUTSIDE the curtains (X = +/-1.71, Z = 1.84..2.03 — ZERO intersection with curtain!)
    sconce_parts = []
    for sx in (-1.71, 1.71):
        plate = create_lathe_mesh(f"SconcePlate_{sx:.1f}", [(0.052, 0.0), (0.049, 0.012), (0.018, 0.016)], 28, mat=mat_silver)
        plate.rotation_euler = (math.pi / 2.0, 0.0, 0.0)
        plate.location = (sx, Y_WIN - 0.015, 1.82)
        sconce_parts.append(plate)
        arm = create_tube_along_points(
            f"SconceArm_{sx:.1f}",
            [(sx, Y_WIN - 0.02, 1.82), (sx, Y_WIN - 0.11, 1.79), (sx, Y_WIN - 0.14, 1.86)],
            radii=0.007,
            radial_segs=10,
            mat=mat_silver,
        )
        sconce_parts.append(arm)
        shade = create_lathe_mesh(
            f"SconceShade_{sx:.1f}",
            [(0.065, 1.86), (0.046, 2.01), (0.043, 2.01), (0.062, 1.86)],
            32,
            cap_bottom=False,
            cap_top=False,
            mat=mat_sconce_shade,
        )
        shade.location = (sx, Y_WIN - 0.14, 0.0)
        sconce_parts.append(shade)

    # 10. Sleek High-Resolution Sculpted Designer Table Lamp on the Sideboard (X = 2.48, Y = 0.88, Z = 0.822)
    def _sample_catmull_profile(ctrl_pts, subs_per_seg=8):
        """Subdivide 2D (r, z) lathe control points with Catmull-Rom spline for liquid-smooth silhouettes."""
        n = len(ctrl_pts)
        out = []
        for i in range(n - 1):
            p0 = ctrl_pts[max(0, i - 1)]
            p1 = ctrl_pts[i]
            p2 = ctrl_pts[i + 1]
            p3 = ctrl_pts[min(n - 1, i + 2)]
            steps = subs_per_seg if i < n - 2 else subs_per_seg + 1
            for k in range(steps):
                t = k / float(subs_per_seg)
                t2 = t * t
                t3 = t2 * t
                r = 0.5 * (
                    (2.0 * p1[0])
                    + (-p0[0] + p2[0]) * t
                    + (2.0 * p0[0] - 5.0 * p1[0] + 4.0 * p2[0] - p3[0]) * t2
                    + (-p0[0] + 3.0 * p1[0] - 3.0 * p2[0] + p3[0]) * t3
                )
                z = 0.5 * (
                    (2.0 * p1[1])
                    + (-p0[1] + p2[1]) * t
                    + (2.0 * p0[1] - 5.0 * p1[1] + 4.0 * p2[1] - p3[1]) * t2
                    + (-p0[1] + 3.0 * p1[1] - 3.0 * p2[1] + p3[1]) * t3
                )
                out.append((max(0.001, r), z))
        return out

    mat_lamp_silver = make_pbr_material(
        "LampPolishedNickel",
        base_color=(0.91, 0.92, 0.94, 1.0),
        metallic=0.96,
        roughness=0.14,
        coat=0.22,
        coat_roughness=0.08,
    )
    lamp_xy = (2.48, 0.88)

    # A. Stepped antique-brass pedestal foot (harmonizes with sideboard brass knobs & sabot feet!)
    foot_prof = [
        (0.078, 0.822),
        (0.079, 0.825),
        (0.076, 0.830),
        (0.071, 0.833),
        (0.068, 0.838),
        (0.056, 0.844),
        (0.048, 0.850),
        (0.046, 0.855),
    ]
    lamp_foot = create_lathe_mesh("SideboardLampFoot", foot_prof, segments=64, cap_bottom=True, cap_top=True, mat=mat_brass)
    lamp_foot.location = (lamp_xy[0], lamp_xy[1], 0.0)
    set_smooth(lamp_foot, 65.0)
    sconce_parts.append(lamp_foot)

    # B. Ultra-smooth Catmull-Rom curved silver-nickel teardrop/urn body (72 radial x 48 smooth rings -> zero facets!)
    urn_ctrl = [
        (0.046, 0.854),
        (0.048, 0.870),
        (0.064, 0.902),
        (0.082, 0.946),
        (0.084, 0.992),
        (0.069, 1.036),
        (0.042, 1.064),
        (0.025, 1.078),
    ]
    urn_prof = _sample_catmull_profile(urn_ctrl, subs_per_seg=7)
    lamp_body = create_lathe_mesh("SideboardLampBase", urn_prof, segments=72, cap_bottom=True, cap_top=True, mat=mat_lamp_silver)
    lamp_body.location = (lamp_xy[0], lamp_xy[1], 0.0)
    set_smooth(lamp_body, 80.0)
    sconce_parts.append(lamp_body)

    # C. Stepped antique-brass neck collar, slender stem, socket & crown finial above shade
    neck_prof = [
        (0.029, 1.076),
        (0.030, 1.081),
        (0.023, 1.086),
        (0.015, 1.094),
        (0.011, 1.104),
        (0.011, 1.158),
        (0.016, 1.164),
        (0.016, 1.210),
        (0.005, 1.216),
        (0.004, 1.320),
        (0.012, 1.323),
        (0.007, 1.330),
        (0.013, 1.341),
        (0.012, 1.349),
        (0.006, 1.355),
        (0.001, 1.358),
    ]
    lamp_neck = create_lathe_mesh("SideboardLampNeck", neck_prof, segments=48, cap_bottom=True, cap_top=True, mat=mat_brass)
    lamp_neck.location = (lamp_xy[0], lamp_xy[1], 0.0)
    set_smooth(lamp_neck, 65.0)
    sconce_parts.append(lamp_neck)

    # Delicate brass pull-chain peeking just below the shade on the room-facing (-X) side!
    chain_pts = [Vector((lamp_xy[0] - 0.014, lamp_xy[1] - 0.018, 1.155)), Vector((lamp_xy[0] - 0.032, lamp_xy[1] - 0.022, 1.062))]
    sconce_parts.append(create_tube_along_points("SideboardLampPullChain", chain_pts, radii=0.0014, radial_segs=8, mat=mat_brass))
    pull_fob = create_lathe_mesh(
        "SideboardLampPullFob",
        [(0.001, 1.044), (0.0048, 1.050), (0.0052, 1.056), (0.0022, 1.063)],
        segments=20,
        cap_bottom=True,
        cap_top=True,
        mat=mat_brass,
    )
    pull_fob.location = (lamp_xy[0] - 0.032, lamp_xy[1] - 0.022, 0.0)
    sconce_parts.append(pull_fob)

    # D. Ultra-smooth 72-segment tailored linen empire lampshade with crisp rolled piping rims & brass spider spokes!
    shade_prof = [
        (0.168, 1.102),
        (0.169, 1.106),
        (0.166, 1.110),
        (0.119, 1.314),
        (0.118, 1.318),
        (0.116, 1.321),
        (0.112, 1.320),
        (0.113, 1.314),
        (0.162, 1.108),
        (0.165, 1.102),
    ]
    lamp_shade = create_lathe_mesh(
        "SideboardLampShade",
        shade_prof,
        segments=72,
        cap_bottom=False,
        cap_top=False,
        mat=mat_sconce_shade,
    )
    lamp_shade.location = (lamp_xy[0], lamp_xy[1], 0.0)
    set_smooth(lamp_shade, 75.0)
    sconce_parts.append(lamp_shade)

    # Subtle antique-brass top & bottom rolled trim rings + 3 interior spider spokes
    for trim_tag, tr, tz in (("Bot", 0.1685, 1.104), ("Top", 0.1185, 1.319)):
        ring_pts = [Vector((lamp_xy[0] + tr * math.cos(2.0 * math.pi * k / 72), lamp_xy[1] + tr * math.sin(2.0 * math.pi * k / 72), tz)) for k in range(73)]
        sconce_parts.append(create_tube_along_points(f"SideboardLampShadeTrim_{trim_tag}", ring_pts, radii=0.0024, radial_segs=10, cap_ends=False, mat=mat_brass))
    for sp_i in range(3):
        sa = 2.0 * math.pi * sp_i / 3.0 + 0.4
        s_pts = [
            Vector((lamp_xy[0], lamp_xy[1], 1.318)),
            Vector((lamp_xy[0] + 0.114 * math.cos(sa), lamp_xy[1] + 0.114 * math.sin(sa), 1.318)),
        ]
        sconce_parts.append(create_tube_along_points(f"SideboardLampSpoke_{sp_i}", s_pts, radii=0.0018, radial_segs=8, mat=mat_brass))
    join_objects(sconce_parts, "Room_LightingFixtures")

    # 11. Subtle Window Glass Pane cleanly BEHIND muntins (Y = Y_WIN + 0.168, 4 mm thin — ZERO overlap with muntins!)
    glass = make_box("Window_Glass", 0.0, Y_WIN + 0.168, (wz0 + wz1) * 0.5, wx * 2 - 0.092, 0.004, wz1 - wz0 - 0.052, mat_window_glass)

    export_glb(os.path.join(MODELS_DIR, "room.glb"))


def main():
    if "--only-room" in sys.argv:
        build_room()
        print("[room_table] room.glb and room_lightmap.jpg rebuilt.")
        return
    build_dining_table()
    build_room()
    print("[room_table] room.glb, table.glb, and baked lightmaps complete.")


if __name__ == "__main__":
    main()
