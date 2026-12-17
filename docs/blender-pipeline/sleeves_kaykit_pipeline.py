#!/usr/bin/env python3
"""
Sleeves character-kit pipeline (Blender headless, bpy).

Turns a CC0 KayKit Adventurers GLB into a reusable Sleeves character variant:
  * domain recolour (Wind/Water/Earth/Fire/Spirit) as glTF baseColorFactor tint
    + stronger accent material on cape/helmet/hood-type meshes
  * Sleeve band (torus) bone-parented to the LEFT forearm (lowerarm.l)
  * accessory sockets as exported empties: socket_head, socket_torso,
    socket_leftForearm, socket_rightHand, socket_seat
  * proportions: --bulk (body/arm/leg XY vertex scale), --head-scale,
    --height-scale (armature object scale; scales root motion too, by design)
  * gear stripping (--strip-weapons / --strip-pattern) so games equip at runtime
  * phone tri budgets via Decimate (--tri-budget; 0 = no decimate)
  * animation subsets (--anim-set core|combat|social|full or --anim-list a,b,c)

Usage:
  blender -b --factory-startup -noaudio --python sleeves_kaykit_pipeline.py -- \
    --input downloads/kaykit-adventurers/Knight.glb --domain wind \
    --output exports/character-kit/knight-wind.glb \
    --anim-set core --tri-budget 5000 --strip-weapons \
    --report exports/character-kit/knight-wind.report.json

Notes / limits (honest):
  * KayKit uses ONE gradient-atlas material for the whole character, so a
    baseColorFactor tint recolours skin/metal/cloth together. Tint strength is
    therefore kept moderate on the body and strong only on accent meshes +
    the Sleeve band. True per-garment recolour needs a material split by UV
    atlas region (future work, see README) or runtime shader masking.
  * Decimate on skinned meshes can soften silhouettes; budgets below ~2500
    tris should be eyeballed before shipping.
"""
import bpy, sys, os, json, math, argparse, re
from mathutils import Vector, Matrix

DOMAINS = {
    # name: (sleeve/accent sRGB hex, body tint strength 0..1, emissive strength)
    "wind":   ("#35c759", 0.30, 0.35),
    "water":  ("#2f7fe0", 0.30, 0.35),
    "earth":  ("#d98a2b", 0.32, 0.30),
    "fire":   ("#e03a2f", 0.30, 0.45),
    "spirit": ("#c9a7ff", 0.24, 0.55),  # white-purple: pale tint, purple glow
    "neutral":("#ffffff", 0.00, 0.00),
}
ANIM_SETS = {
    "core": ["Idle","Unarmed_Idle","Walking_A","Walking_B","Walking_Backwards",
             "Running_A","Running_B","Jump_Start","Jump_Idle","Jump_Land",
             "Dodge_Forward","Dodge_Backward","Dodge_Left","Dodge_Right",
             "Hit_A","Hit_B","Death_A","Interact","PickUp","Cheer","T-Pose"],
    "combat": ["Idle","Walking_A","Running_A","Jump_Start","Jump_Land",
               "Dodge_Forward","Dodge_Left","Dodge_Right","Hit_A","Death_A",
               "1H_Melee_Attack_Chop","1H_Melee_Attack_Slice_Diagonal",
               "1H_Melee_Attack_Stab","2H_Melee_Attack_Chop","2H_Melee_Attack_Spin",
               "Block","Blocking","Block_Hit","Spellcast_Shoot","Spellcast_Raise",
               "Spellcasting","Throw","Unarmed_Melee_Attack_Punch_A",
               "Unarmed_Melee_Attack_Punch_B","Unarmed_Melee_Attack_Kick"],
    "social": ["Idle","Unarmed_Idle","Walking_A","Cheer","Interact","PickUp",
               "Sit_Chair_Down","Sit_Chair_Idle","Sit_Chair_StandUp",
               "Sit_Floor_Down","Sit_Floor_Idle","Sit_Floor_StandUp",
               "Lie_Down","Lie_Idle","Lie_StandUp","Use_Item"],
    "full": None,  # keep everything
}
ACCENT_RE = re.compile(r"(cape|helmet|hood|hat|plume|scarf|cloak)", re.I)
WEAPON_RE = re.compile(r"(sword|shield|axe|crossbow|dagger|staff|wand|spellbook|quiver|arrow|mug|smokebomb)", re.I)
SOCKETS = {  # socket name -> (bone, offset in rest-pose world units from bone head)
    "socket_head":        ("head",       (0.0, 0.0, 0.28)),
    "socket_torso":       ("chest",      (0.0, 0.0, 0.10)),
    "socket_leftForearm": ("lowerarm.l", (0.13, 0.0, 0.0)),
    "socket_rightHand":   ("handslot.r", (0.0, 0.0, 0.0)),
    "socket_seat":        ("hips",       (0.0, 0.10, -0.05)),
}

def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hex_rgba(h, strength=1.0):
    """Hex -> linear RGBA lerped toward white by (1-strength)."""
    r, g, b = (int(h[i:i+2], 16) / 255.0 for i in (1, 3, 5))
    r, g, b = (1.0 - strength + strength * v for v in (r, g, b))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), 1.0)

def tri_count(objs):
    total = 0
    for o in objs:
        if o.type == 'MESH':
            total += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return total

def bone_parent(obj, arm, bone_name, world_matrix):
    obj.parent = arm
    obj.parent_type = 'BONE'
    obj.parent_bone = bone_name
    bone = arm.data.bones[bone_name]
    obj.matrix_parent_inverse = (arm.matrix_world @ bone.matrix_local).inverted()
    obj.matrix_world = world_matrix

def tinted_atlas(atlas, name, tint_rgba_linear, size):
    """Copy atlas, resize, multiply RGB by tint. Blender's glTF exporter drops
    baseColorFactor when a texture is connected, so the domain tint MUST be
    baked into the texture to survive export (verified 2026-12-17)."""
    if atlas is None:
        return None
    img = atlas.copy()
    img.name = name
    if size and (img.size[0] != size or img.size[1] != size):
        img.scale(size, size)
    px = list(img.pixels[:])
    tr, tg, tb = tint_rgba_linear[0], tint_rgba_linear[1], tint_rgba_linear[2]
    for i in range(0, len(px), 4):
        px[i] *= tr; px[i+1] *= tg; px[i+2] *= tb
    img.pixels[:] = px
    img.update()
    try:
        img.pack()
    except Exception:
        pass
    return img

def make_material(name, base_rgba, roughness=0.5, emissive_rgba=None, emissive_strength=0.0, texture_image=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if texture_image is not None:
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = texture_image
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if emissive_rgba is not None and emissive_strength > 0:
        # Blender 4.x Principled: "Emission Color" / "Emission Strength"
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emissive_rgba
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emissive_strength
    return mat

def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', required=True)
    ap.add_argument('--output', required=True)
    ap.add_argument('--domain', default='wind', choices=list(DOMAINS))
    ap.add_argument('--anim-set', default='core', choices=list(ANIM_SETS))
    ap.add_argument('--anim-list', default='', help='comma list, overrides --anim-set')
    ap.add_argument('--tri-budget', type=int, default=0)
    ap.add_argument('--strip-weapons', action='store_true')
    ap.add_argument('--strip-pattern', default='')
    ap.add_argument('--bulk', type=float, default=1.0)
    ap.add_argument('--head-scale', type=float, default=1.0)
    ap.add_argument('--height-scale', type=float, default=1.0)
    ap.add_argument('--tint-strength', type=float, default=-1.0, help='override domain body tint')
    ap.add_argument('--sleeve-radius', type=float, default=0.175)
    ap.add_argument('--texture-size', type=int, default=256,
                    help='atlas resize (gradient atlas stays clean at 128-256); 0=keep source')
    ap.add_argument('--optimize-anim', action='store_true', default=True,
                    help='animation size optimisation (default ON; Blender default)')
    ap.add_argument('--no-optimize-anim', dest='optimize_anim', action='store_false')
    ap.add_argument('--report', default='')
    ap.add_argument('--save-blend', default='')
    args = ap.parse_args(argv)

    hexcol, tint, emissive = DOMAINS[args.domain]
    if args.tint_strength >= 0:
        tint = args.tint_strength

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.input))

    # glTF importer leaves a bone-shape Icosphere + applies a pose; clean both.
    for o in list(bpy.context.scene.objects):
        if o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o, do_unlink=True)
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()

    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    tris_in = tri_count(meshes)
    actions_in = [a.name for a in bpy.data.actions]

    # --- strip gear -------------------------------------------------------
    stripped = []
    for o in list(meshes):
        if (args.strip_weapons and WEAPON_RE.search(o.name)) or \
           (args.strip_pattern and re.search(args.strip_pattern, o.name, re.I)):
            stripped.append(o.name)
            bpy.data.objects.remove(o, do_unlink=True)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']

    # --- proportions (raw vertex coords == bind-pose world for KayKit) ----
    if args.bulk != 1.0 or args.head_scale != 1.0:
        for o in meshes:
            is_head = 'head' in o.name.lower()
            for v in o.data.vertices:
                if is_head and args.head_scale != 1.0:
                    pivot = Vector((0.0, 0.0, 1.35))
                    v.co = pivot + (v.co - pivot) * args.head_scale
                elif not is_head and args.bulk != 1.0 and o.vertex_groups:
                    v.co.x *= args.bulk
                    v.co.y *= args.bulk
            o.data.update()
    if args.height_scale != 1.0:
        arm.scale = (args.height_scale,) * 3

    # --- domain recolour --------------------------------------------------
    # Reuse the imported atlas image; body tint = baseColorFactor multiplier.
    atlas = bpy.data.images[0] if bpy.data.images else None
    body_atlas = tinted_atlas(atlas, f"sleeves_{args.domain}_body_atlas",
                              hex_rgba(hexcol, tint), args.texture_size)
    accent_atlas = tinted_atlas(atlas, f"sleeves_{args.domain}_accent_atlas",
                                hex_rgba(hexcol, min(1.0, tint + 0.50)), args.texture_size)
    body_mat = make_material(f"sleeves_{args.domain}_body",
                             (1, 1, 1, 1), 0.5, texture_image=body_atlas)
    accent_mat = make_material(f"sleeves_{args.domain}_accent",
                               (1, 1, 1, 1), 0.45,
                               emissive_rgba=hex_rgba(hexcol, 1.0),
                               emissive_strength=emissive * 0.4, texture_image=accent_atlas)
    sleeve_base = hex_rgba("#f4efff" if args.domain == "spirit" else hexcol, 1.0)
    sleeve_mat = make_material(f"sleeves_{args.domain}_sleeve", sleeve_base, 0.35,
                               emissive_rgba=hex_rgba(hexcol, 1.0),
                               emissive_strength=emissive)
    for o in meshes:
        mat = accent_mat if ACCENT_RE.search(o.name) else body_mat
        if o.data.materials:
            for i in range(len(o.data.materials)):
                o.data.materials[i] = mat
        else:
            o.data.materials.append(mat)

    # --- Sleeve band on LEFT forearm --------------------------------------
    lb = arm.data.bones['lowerarm.l']
    centre = lb.head_local.lerp(lb.tail_local, 0.38)
    axis = (lb.tail_local - lb.head_local).normalized()  # T-pose: +X
    bpy.ops.mesh.primitive_torus_add(major_segments=16, minor_segments=8,
                                     major_radius=args.sleeve_radius,
                                     minor_radius=0.045, location=centre)
    sleeve = bpy.context.active_object
    sleeve.name = 'Sleeve_LeftForearm'
    # Torus axis is +Z by default; rotate Z onto the forearm axis.
    sleeve.rotation_mode = 'QUATERNION'
    sleeve.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(axis)
    bpy.context.view_layer.update()
    world = sleeve.matrix_world.copy()
    bone_parent(sleeve, arm, 'lowerarm.l', world)
    sleeve.data.materials.append(sleeve_mat)
    for p in sleeve.data.polygons:
        p.use_smooth = True

    # --- sockets ----------------------------------------------------------
    socket_info = {}
    for name, (bone_name, offset) in SOCKETS.items():
        if bone_name not in arm.data.bones:
            socket_info[name] = {"bone": bone_name, "missing": True}
            continue
        empty = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(empty)
        empty.empty_display_type = 'ARROWS'
        empty.empty_display_size = 0.12
        head = arm.data.bones[bone_name].head_local
        loc = Vector(head) + Vector(offset)
        bone_parent(empty, arm, bone_name, Matrix.Translation(loc))
        socket_info[name] = {"bone": bone_name,
                             "rest_world": [round(v, 4) for v in loc]}

    # --- decimate to phone budget -----------------------------------------
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    tris_before_decimate = tri_count(meshes)
    decimate_ratio = None
    if args.tri_budget and tris_before_decimate > args.tri_budget:
        # Sleeve torus (256 tris) is exempt from decimate; reserve its budget.
        decimate_ratio = max(0.05, (args.tri_budget - 256) / max(1, tris_before_decimate - 256))
        for o in meshes:
            if o.name == 'Sleeve_LeftForearm':
                continue
            mod = o.modifiers.new('sleeves_decimate', 'DECIMATE')
            mod.ratio = decimate_ratio
            mod.use_collapse_triangulate = True

    # --- animation subset ---------------------------------------------------
    keep = None
    if args.anim_list:
        keep = [s.strip() for s in args.anim_list.split(',') if s.strip()]
    elif ANIM_SETS[args.anim_set] is not None:
        keep = ANIM_SETS[args.anim_set]
    kept_actions, dropped_actions = [], []
    if keep is not None:
        keep_set = set(keep)
        for a in list(bpy.data.actions):
            base = a.name[:-4] if a.name.endswith('_Rig') else a.name
            if base in keep_set:
                a.name = base  # clean exported clip name
                kept_actions.append(base)
            else:
                dropped_actions.append(base)
                bpy.data.actions.remove(a)
    else:
        for a in bpy.data.actions:
            if a.name.endswith('_Rig'):
                a.name = a.name[:-4]
            kept_actions.append(a.name)
    missing = [k for k in (keep or []) if k not in kept_actions]

    arm.data.pose_position = 'POSE'
    bpy.context.view_layer.update()

    out_abs = os.path.abspath(args.output)
    os.makedirs(os.path.dirname(out_abs), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_abs, export_format='GLB',
        export_apply=True,               # applies Decimate (not Armature)
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_rest_position_armature=True,
        export_yup=True,
        export_extras=True,
        export_optimize_animation_size=args.optimize_anim,
        export_image_format='AUTO',
    )
    if args.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.save_blend))

    report = {
        "input": args.input, "output": args.output, "domain": args.domain,
        "domain_hex": hexcol, "body_tint_strength": tint,
        "blender_version": bpy.app.version_string,
        "tris_input_all_meshes": tris_in,
        "tris_before_decimate": tris_before_decimate,
        "tri_budget": args.tri_budget or None,
        "decimate_ratio": decimate_ratio,
        "stripped_meshes": stripped,
        "meshes_exported": sorted(o.name for o in bpy.context.scene.objects if o.type == 'MESH'),
        "bones": [b.name for b in arm.data.bones],
        "sockets": socket_info,
        "sleeve": {"object": "Sleeve_LeftForearm", "bone": "lowerarm.l",
                   "rest_centre": [round(v, 4) for v in centre],
                   "major_radius": args.sleeve_radius, "minor_radius": 0.045},
        "proportions": {"bulk": args.bulk, "head_scale": args.head_scale,
                        "height_scale": args.height_scale},
        "animations_input": len(actions_in),
        "animations_kept": sorted(kept_actions),
        "animations_dropped": sorted(dropped_actions),
        "animations_missing_from_source": missing,
        "output_bytes": os.path.getsize(out_abs),
    }
    print("SLEEVES_REPORT " + json.dumps(report))
    if args.report:
        with open(os.path.abspath(args.report), 'w') as f:
            json.dump(report, f, indent=2)

if __name__ == '__main__':
    main()
