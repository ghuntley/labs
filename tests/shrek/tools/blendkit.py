"""Baseline Blender helpers shared by every owner.

    import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'tools'))
    import blendkit as bk

Game coordinates are Y up, +Z forward. In Blender that is (x, -z, y). `bk.G(x, y, z)` converts.
"""
import bpy, bmesh, math, os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'games', 'shrek'))


def G(x, y, z):
    """Game (x, y, z) -> Blender vector."""
    return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def asset(path):
    """Absolute output path for 'assets/<owner>/name.glb'."""
    p = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    return p


def _rgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        srgb = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in srgb]
    return list(c)


def lib(id, tag=None, **extras):
    """Material resolved at runtime from the shared library. extras: tint='#rrggbb', rough, metal, scale, wet, moss, wear, pom."""
    name = f'lib_{id}' + (f'__{tag}' if tag else '')
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_backface_culling = True
    for k, v in extras.items():
        m[k] = v
    return m


def pbr(name, color='#808080', rough=0.6, metal=0.0, emit=None, strength=1.0, **extras):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_backface_culling = True
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*_rgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*_rgb(emit), 1)
        b.inputs['Emission Strength'].default_value = strength
    for k, v in extras.items():
        m[k] = v
    return m


def obj(name, bm, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if mat:
        me.materials.append(mat)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return o


def box(name, center, size, mat=None, bevel=0.01, yaw=0.0):
    """Bevelled box in game coordinates."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[2], v.co.z * size[1]))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.3), segments=2, profile=0.5, affect='EDGES')
    o = obj(name, bm, mat)
    o.location = G(*center)
    o.rotation_euler.z = yaw
    box_uv(o)
    sharpen(o)
    return o


def sharpen(o, angle=40):
    o.data.set_sharp_from_angle(angle=math.radians(angle))
    return o


def box_uv(o, scale=1.0):
    """World-scale box projection: 1 UV unit = 1 metre, as library materials expect."""
    me = o.data
    uv = me.uv_layers.active or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            u, v = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[ax]
            uv.data[li].uv = (u * scale, v * scale)
    return o


def join(objs, name):
    objs = [o for o in objs if o]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def tris(objs=None):
    n = 0
    for o in objs or bpy.context.scene.objects:
        if o.type == 'MESH':
            o.data.calc_loop_triangles()
            n += len(o.data.loop_triangles)
    return n


def export(path, objects=None, animations=False, quality=82, **kw):
    """Write a meshopt-compressed .glb with WebP textures and custom properties as extras."""
    out = path if os.path.isabs(path) else asset(path)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects or []:
        o.select_set(True)
    args = dict(filepath=out, export_format='GLB', use_selection=bool(objects), export_apply=True, export_yup=True,
                export_extras=True, export_image_format='WEBP', export_image_quality=quality,
                export_meshopt_compression_enable=True, export_animations=animations, export_cameras=False, export_lights=False)
    args.update(kw)
    bpy.ops.export_scene.gltf(**args)
    print(f'exported {path}: {os.path.getsize(out) / 1024:.0f} KiB, {tris(objects)} tris')
    return out
