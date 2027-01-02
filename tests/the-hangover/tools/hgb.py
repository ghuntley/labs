"""Baseline Blender helpers shared by every owner.

    import sys, os; sys.path.insert(0, os.path.join(REPO, 'tests/the-hangover/tools')); import hgb

Game space is Y up with +Z south. Blender is Z up: game (x, y, z) = blender (x, -z, y).
"""
import bpy, bmesh, math, os

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ASSETS = os.path.join(REPO, 'games', 'the-hangover', 'assets')


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def g2b(x, y, z):
    """Game coordinates to Blender coordinates."""
    return (x, -z, y)


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def surface(name, tag='', **params):
    """A library surface. The game swaps it for R.surface(name, params). UVs must be in metres."""
    full = f'srf_{name}' + (f'__{tag}' if tag else '')
    m = bpy.data.materials.get(full)
    if m: return m
    m = bpy.data.materials.new(full); m.use_nodes = True
    for k, v in params.items(): m[k] = v
    if 'color' in params:
        b = m.node_tree.nodes.get('Principled BSDF')
        if b: b.inputs['Base Color'].default_value = (*srgb(params['color']), 1)
    return m


def pbr(name, color='#808080', rough=0.5, metal=0.0, glow=None, glow_k=1.0, **extra):
    """A plain material of your own. Extra keywords travel as glTF extras (relief, kind, wear, dirt, scatter)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = (*srgb(glow), 1); b.inputs['Emission Strength'].default_value = glow_k
    for k, v in extra.items(): m[k] = v
    return m


def metre_uv(obj, scale=1.0):
    """Box-project UVs so one UV unit is one metre."""
    me = obj.data; bm = bmesh.new(); bm.from_mesh(me)
    uv = bm.loops.layers.uv.verify(); mw = obj.matrix_world
    for f in bm.faces:
        n = f.normal; a = max(range(3), key=lambda i: abs(n[i]))
        i, j = [(1, 2), (0, 2), (0, 1)][a]
        for l in f.loops:
            p = mw @ l.vert.co; l[uv].uv = (p[i] * scale, p[j] * scale)
    bm.to_mesh(me); bm.free()
    return obj


def bevel(obj, width=0.01, segments=2, angle=40):
    m = obj.modifiers.new('bevel', 'BEVEL'); m.width = width; m.segments = segments
    m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.harden_normals = True
    for p in obj.data.polygons: p.use_smooth = True
    return obj


def box(name, size, at=(0, 0, 0), mat=None, bev=0.01):
    """Box in Blender coordinates; `at` is its centre."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat: o.data.materials.append(mat)
    metre_uv(o)
    if bev: bevel(o, bev)
    return o


def export(path, objects=None, anim=False, quality=82, **kw):
    """Write a compressed glb. Relative paths land under games/the-hangover/assets/."""
    if not os.path.isabs(path): path = os.path.join(ASSETS, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if objects is not None:
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects: o.select_set(True)
    opts = dict(filepath=path, export_format='GLB', use_selection=objects is not None, export_apply=True, export_yup=True,
                export_extras=True, export_animations=anim, export_image_format='WEBP', export_image_quality=quality,
                export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
    opts.update(kw)
    bpy.ops.export_scene.gltf(**opts)
    print(f'wrote {path} ({os.path.getsize(path) / 1024:.0f} KB)')
    return path
