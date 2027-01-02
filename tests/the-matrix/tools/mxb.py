"""Baseline Blender helpers for The Matrix. Import from any build script:

    import sys, os; sys.path.insert(0, os.path.join(REPO, 'tests/the-matrix/tools')); import mxb

Conventions (see contract): game space is Y up, metres. Blender (x, y, z) = game (x, z, -y).
Library materials are named lib_<id> or lib_<id>__<tag>; their UV0 is in metres.
"""
import bpy, bmesh, math, os, json
from mathutils import Vector

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
GAME = os.path.join(REPO, 'games/the-matrix')


def G(x, y, z):
    """Game coords -> Blender coords."""
    return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def _hex(c):
    if isinstance(c, str):
        c = c.lstrip('#'); return tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
    return tuple(c)


def lib(mid, tag=None, **props):
    """Shared library material. props: tint='#rrggbb', rough, metal, scale, wet, grime, emit, emit_k."""
    name = f'lib_{mid}' + (f'__{tag}' if tag else '')
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    if 'tint' in props: b.inputs['Base Color'].default_value = (*_hex(props['tint']), 1)
    if 'rough' in props: b.inputs['Roughness'].default_value = props['rough']
    if 'metal' in props: b.inputs['Metallic'].default_value = props['metal']
    for k, v in props.items(): m[k] = v
    m.use_backface_culling = not props.get('double', False)
    return m


def mat(name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, emit=None, emit_k=1.0, alpha=1.0, **props):
    """Plain unique PBR material."""
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*_hex(color), 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit is not None:
        b.inputs['Emission Color'].default_value = (*_hex(emit), 1); b.inputs['Emission Strength'].default_value = emit_k
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    for k, v in props.items(): m[k] = v
    m.use_backface_culling = True
    return m


def obj_from_bm(name, bm, material=None, smooth=False):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if material: me.materials.append(material)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o


def box(name, c, s, material=None, bevel=0.0, seg=2, yaw=0.0):
    """Box centred at game pos c with game size s."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * s[0], v.co.y * s[2], v.co.z * s[1]))
    if bevel > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, affect='EDGES', profile=0.5)
    o = obj_from_bm(name, bm, material); o.location = G(*c); o.rotation_euler.z = yaw
    return o


def cyl(name, base, r, h, material=None, n=24, r2=None):
    """Vertical cylinder standing on game pos base."""
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, h / 2))
    o = obj_from_bm(name, bm, material, smooth=True); o.location = G(*base)
    return o


def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    if objs: bpy.context.view_layer.objects.active = objs[0]


def apply_all(o):
    select([o]); bpy.ops.object.convert(target='MESH')
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return o


def box_uv(o, scale=1.0):
    """World-space box projection; 1 UV unit = 1 metre * scale."""
    me = o.data; uv = me.uv_layers.get('UVMap') or (me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name='UVMap'))
    M = o.matrix_world; N = M.to_3x3()
    for p in me.polygons:
        n = N @ p.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            w = M @ me.vertices[me.loops[li].vertex_index].co
            u, v = ((w.y, w.z), (w.x, w.z), (w.x, w.y))[ax]
            uv.data[li].uv = (u * scale, v * scale)
    return o


def smooth_by_angle(o, deg=40):
    select([o])
    try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))
    except Exception: bpy.ops.object.shade_smooth()
    return o


def join(objs, name):
    objs = [o for o in objs if o.type == 'MESH']
    select(objs); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    return o


def lightmap_uv(objs, margin=0.004):
    """Add a shared non-overlapping second UV set 'lm' across objs."""
    for o in objs:
        me = o.data
        if not me.uv_layers: me.uv_layers.new(name='UVMap')
        lm = me.uv_layers.get('lm') or me.uv_layers.new(name='lm'); me.uv_layers.active = lm
    select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake_lightmap(objs, path, size=1024, samples=64, lm_range=4.0):
    """Bake diffuse direct+indirect light (no albedo) into `path` (.webp/.png) using UV 'lm'.
    Stored value = sRGB(linear / lm_range). Records lm and lm_range in scene extras."""
    import numpy as np
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.device = 'CPU'
    img = bpy.data.images.new('lm_bake', size, size, float_buffer=True)
    added = []
    for m in {s.material for o in objs for s in o.material_slots if s.material}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; added.append((m, n))
    for o in objs: o.data.uv_layers.active = o.data.uv_layers['lm']
    select(objs)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True)
    for m, n in added: m.node_tree.nodes.remove(n)
    for o in objs: o.data.uv_layers.active = o.data.uv_layers[0]; o['lm'] = 1
    px = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)
    # glTF lightmaps in three.js expect irradiance; Cycles diffuse bake returns outgoing radiance for albedo 1 (= E/pi).
    v = np.clip(px[..., :3] / lm_range, 0, 1)
    v = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    out = bpy.data.images.new('lm_out', size, size); px[..., :3] = v; px[..., 3] = 1; out.pixels = px.ravel()
    out.filepath_raw = path; out.file_format = 'WEBP' if path.endswith('.webp') else 'PNG'
    sc.render.image_settings.quality = 90; out.save()
    sc['lm'] = os.path.basename(path); sc['lm_range'] = lm_range
    return path


def export(path, objs=None, anim=False, **kw):
    """Export a meshopt-compressed GLB with WebP textures and custom props as extras."""
    if not os.path.isabs(path): path = os.path.join(GAME, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if objs is not None: select(objs)
    args = dict(filepath=path, export_format='GLB', use_selection=objs is not None, export_extras=True, export_yup=True,
                export_apply=True, export_animations=anim, export_image_format='WEBP', export_image_quality=82,
                export_meshopt_compression_enable=True, export_cameras=False, export_lights=False)
    args.update(kw); bpy.ops.export_scene.gltf(**args)
    print(f'exported {path} {os.path.getsize(path) / 1024:.0f} KiB')
    return path


def tris(objs=None):
    dg = bpy.context.evaluated_depsgraph_get(); n = 0
    for o in objs or bpy.context.scene.objects:
        if o.type == 'MESH':
            me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); n += len(me.loop_triangles); o.evaluated_get(dg).to_mesh_clear()
    return n
