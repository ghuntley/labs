"""Baseline Blender helpers. In a build script:

    import sys, os; sys.path.insert(0, os.path.join(os.getcwd(), 'tests/shrek-2/tools')); import s2blend as B

Helpers take GAME coordinates (x right, y up, z toward the viewer). Blender (x, y, z) = game (x, -z, y).
Compress afterwards with:  npx @gltf-transform/cli meshopt in.glb out.glb   (or `optimize` with --compress meshopt --texture-compress webp)
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
GAME = os.path.join(REPO, 'games/shrek-2')


def G(x, y, z):
    return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def rgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        return tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
    return tuple(c[:3])


def mat(name, color='#808080', rough=0.6, metal=0.0, emit=None, glow=1.0, alpha=1.0, **extras):
    """A plain PBR material. Keyword extras travel as glTF extras (material.userData)."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*rgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Alpha'].default_value = alpha
    if emit:
        b.inputs['Emission Color'].default_value = (*rgb(emit), 1)
        b.inputs['Emission Strength'].default_value = glow
    m.diffuse_color = (*rgb(color), alpha)
    for k, v in extras.items():
        m[k] = v
    return m


def lib(mid, tag=None, color='#808080', **extras):
    """Shared library material: lib_<id>[__tag]. Extras: tint, rough, metal, scale, wet, wear, grime, moss, emissive, glow."""
    return mat(f'lib_{mid}' + (f'__{tag}' if tag else ''), extras.get('tint', color), **extras)


def mesh(name, bm, material=None, smooth=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if material:
        me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def box(name, c, s, material=None, bevel=0.01, seg=2, yaw=0.0):
    """Box centred at c with full size s, in game coordinates."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(s[0], s[2], s[1]), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(s) * 0.3), segments=seg, affect='EDGES', profile=0.5)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(G(*c)) @ Matrix.Rotation(yaw, 4, 'Z'), verts=bm.verts)
    return mesh(name, bm, material)


def cyl(name, base, r, h, material=None, n=24, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, vec=G(base[0], base[1] + h / 2, base[2]), verts=bm.verts)
    o = mesh(name, bm, material, True)
    return o


def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def apply(o):
    select([o])
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def box_uv(o, scale=1.0):
    """World-scale box projection: 1 UV unit = 1 metre / scale."""
    me = o.data
    uv = me.uv_layers.active or me.uv_layers.new(name='UVMap')
    mw = o.matrix_world
    for p in me.polygons:
        n = mw.to_3x3() @ p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [(1, 2), (0, 2), (0, 1)][ax]
        for li in p.loop_indices:
            v = mw @ me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (v[a] * scale, v[b] * scale)


def join(objs, name):
    objs = [o for o in objs if o]
    select(objs)
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def tris(objs=None):
    return sum(len(p.vertices) - 2 for o in (objs or bpy.context.scene.objects) if o.type == 'MESH' for p in o.data.polygons)


def export(path, objs=None, anim=False, **kw):
    """Export a .glb. Relative paths are taken from the game root."""
    if not os.path.isabs(path):
        path = os.path.join(GAME, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if objs:
        select(objs)
    args = dict(filepath=path, export_format='GLB', use_selection=bool(objs), export_extras=True, export_apply=True,
                export_animations=anim, export_yup=True, export_image_format='WEBP')
    args.update(kw)
    bpy.ops.export_scene.gltf(**args)
    return path
