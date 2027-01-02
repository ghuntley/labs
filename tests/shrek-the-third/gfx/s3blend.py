"""Blender export helper for Shrek the Third sets and props.

Use it from your own Blender script:
    import sys; sys.path.insert(0, '<repo>/tests/shrek-the-third/gfx')
    import s3blend as S
    S.reset()
    wall = S.box('wall', (6, 0.5, 4), at=(0, 0, 2), mat=S.lib('castle_stone', moss=0.3))
    S.bevel(wall, 0.03)
    S.export('games/shrek-the-third/assets/quest/wall.glb')

Or convert a .blend directly:
    blender -b scene.blend --python tests/shrek-the-third/gfx/s3blend.py -- out.glb [--join] [--no-uv]

What export() does:
  * applies transforms and modifiers
  * gives every face using a lib_* material UVs in metres (box projection, +V up walls) unless the object has keep_uv
  * joins static meshes into one (with join=True), keeping prop_*, col_* and objects marked `keep` separate
  * writes a meshopt-compressed GLB with WebP textures and custom properties as glTF extras

Coordinates in this helper are Blender's (Z up, front = -Y). In the game that becomes Y up, front = +Z.
Game (x, y, z) = Blender (x, z, -y); use S.g(x, y, z) to convert game coordinates to Blender.
"""
import bpy, bmesh, sys, os, re, math, json
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/shrek-the-third'))


def _library():
    try:
        s = open(os.path.join(GAME, 'gfx/baked.js')).read()
        return json.loads(re.search(r'TEX = (.*?);\n', s, re.S)[1])
    except Exception:
        return {}


LIB = _library()
OPTIONS = {'tint', 'mul', 'rough', 'metal', 'scale', 'wear', 'grime', 'wet', 'moss', 'pom', 'sss', 'sheen', 'emit', 'emitK', 'double', 'opacity', 'uv', 'carve', 'normal', 'wind', 'rim', 'coat', 'kind', 'fill', 'sssColor', 'tintable', 'vcol', 'character'}


def g(x, y, z):
    """Game coordinates (Y up) to Blender coordinates (Z up)."""
    return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'


def _rgb(c):
    if isinstance(c, str):
        h = c.lstrip('#'); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return list(c)[:3]


def _principled(m):
    m.use_nodes = True
    return m.node_tree.nodes.get('Principled BSDF')


def lib(id, tag=None, **opts):
    """A shared library material named lib_<id>[__tag]. Options (tint, rough, metal, scale, wear, grime, wet, moss,
    pom, sss, emit, emitK, ...) travel as glTF extras. The viewport shows the library's average colour."""
    if LIB and id not in LIB: raise ValueError(f'unknown library material {id!r}. Known: {", ".join(LIB)}')
    bad = set(opts) - OPTIONS
    if bad: raise ValueError(f'unknown material options {bad}')
    if tag is None and opts: tag = _tag(opts)
    name = f'lib_{id}' + (f'__{tag}' if tag else '')
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); b = _principled(m)
    c = _rgb(opts['tint']) if 'tint' in opts else (LIB[id][1:4] if id in LIB else [.5, .5, .5])
    m.diffuse_color = (*c, 1)
    if b:
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Roughness'].default_value = opts.get('rough', LIB[id][7] if id in LIB else .7)
    if opts.get('double'): m.use_backface_culling = False
    else: m.use_backface_culling = True
    for k, v in opts.items(): m[k] = v
    return m


def _tag(opts):
    import zlib
    return '%06x' % (zlib.crc32(json.dumps(opts, sort_keys=True).encode()) & 0xffffff)


def custom(name, color='#808080', rough=.6, metal=0., image=None, normal=None, emit=None, **opts):
    """A material with its own maps, lit through R.shade. opts: kind, sss, rim, wear, grime, moss, wet, pom, wind.
    With pom, pack height into the blue channel of `normal` (see pack_relief)."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); b = _principled(m); nt = m.node_tree
    b.inputs['Base Color'].default_value = (*_rgb(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*_rgb(emit), 1); b.inputs['Emission Strength'].default_value = opts.pop('strength', 2.)
    if image:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(image), check_existing=True); nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(normal), check_existing=True); t.image.colorspace_settings.name = 'Non-Color'
        n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], n.inputs['Color']); nt.links.new(n.outputs[0], b.inputs['Normal'])
    m.use_backface_culling = not opts.pop('double', False)
    for k, v in opts.items(): m[k] = v
    return m


def pack_relief(normal_path, height_path, out_path):
    """Packs an OpenGL normal map and a height map into one image: R,G normal, B height (white = surface)."""
    import numpy as np
    def px(p):
        im = bpy.data.images.load(os.path.abspath(p)); im.colorspace_settings.name = 'Non-Color'
        return im, np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4)
    a, n = px(normal_path); h_im = bpy.data.images.load(os.path.abspath(height_path)); h_im.colorspace_settings.name = 'Non-Color'
    if tuple(h_im.size) != tuple(a.size): h_im.scale(*a.size)
    h = np.array(h_im.pixels[:], np.float32).reshape(n.shape)
    n[..., 2] = h[..., 0]; n[..., 3] = 1
    o = bpy.data.images.new('relief', a.size[0], a.size[1]); o.colorspace_settings.name = 'Non-Color'; o.pixels = n.ravel()
    o.filepath_raw = os.path.abspath(out_path); o.file_format = 'PNG'; o.save()
    return out_path


# ------------------------------------------------------------------ modelling conveniences
def _obj(name, bm, at, mat):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = at
    if mat: me.materials.append(mat)
    return o


def box(name, size, at=(0, 0, 0), mat=None, rot=0.):
    """Axis box of full `size` centred `at` (Blender coordinates)."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    o = _obj(name, bm, at, mat); o.rotation_euler.z = rot; return o


def cyl(name, r, h, at=(0, 0, 0), mat=None, seg=24, r2=None):
    """Cylinder standing on `at`."""
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    for f in bm.faces: f.smooth = len(f.verts) == 4
    return _obj(name, bm, at, mat)


def assign(o, mat):
    o.data.materials.clear(); o.data.materials.append(mat); return o


def bevel(o, width=.02, seg=2, angle=40):
    m = o.modifiers.new('bevel', 'BEVEL'); m.width = width; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.harden_normals = False
    return o


def collider(name, size, at):
    """Hidden collision proxy (node col_<name>)."""
    return box('col_' + name, size, at)


def prop(o, id):
    """Marks an object as the movable prop `id` (node prop_<id>)."""
    o.name = 'prop_' + id; return o


def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    if objs: bpy.context.view_layer.objects.active = objs[0]


def metre_uv(o, only_lib=True):
    """Box-projected UVs in metres. +V points up on walls and slopes."""
    me = o.data; M = o.matrix_world; N = M.to_3x3().inverted_safe().transposed()
    if not me.uv_layers: me.uv_layers.new(name='UVMap')
    uv = me.uv_layers[0].data
    libs = [bool(s.material and s.material.name.startswith('lib_')) for s in o.material_slots] or [False]
    up = Vector((0, 0, 1))
    for p in me.polygons:
        if only_lib and not libs[min(p.material_index, len(libs) - 1)]: continue
        n = (N @ p.normal).normalized()
        if abs(n.z) > .999: t = Vector((1, 0, 0)); b = Vector((0, 1 if n.z > 0 else -1, 0))
        else: t = up.cross(n).normalized(); b = n.cross(t)
        for li in p.loop_indices:
            w = M @ me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = (w.dot(t), w.dot(b))


def _special(o):
    return o.name.startswith(('prop_', 'col_')) or o.get('keep') or o.get('noshadow') or o.parent is not None or o.children or o.animation_data or o.type != 'MESH' or any(m.type == 'ARMATURE' for m in o.modifiers)


def export(path, objects=None, join=False, uv=True, quality=82, meshopt=True, animations=True):
    """Writes a game-ready GLB. Returns a small report dict."""
    path = os.path.abspath(path); os.makedirs(os.path.dirname(path), exist_ok=True)
    if bpy.context.object and bpy.context.object.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
    objs = list(objects) if objects is not None else [o for o in bpy.context.scene.objects if o.type in ('MESH', 'EMPTY', 'ARMATURE', 'CURVE', 'FONT')]
    bpy.context.view_layer.update()
    for o in objs:
        if o.type == 'MESH' and uv and not o.get('keep_uv'):
            if o.data.users > 1: o.data = o.data.copy()
            metre_uv(o)
        for s in getattr(o, 'material_slots', []):
            m = s.material
            if m and m.name.startswith('lib_') and LIB:
                i = re.split(r'__|\.', m.name[4:])[0]
                if i not in LIB: print(f'WARNING: {m.name}: unknown library id {i}')
    if join:
        static = [o for o in objs if not _special(o)]
        if len(static) > 1:
            rest = [o for o in objs if o not in static]
            select(static); bpy.ops.object.convert(target='MESH'); bpy.ops.object.join()
            j = bpy.context.view_layer.objects.active; j.name = 'static'; objs = [j] + rest
    select(objs)
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_extras=True,
              export_image_format='WEBP', export_image_quality=quality, export_animations=animations, export_cameras=False, export_lights=False)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    if meshopt and 'export_meshopt_compression_enable' in props:
        kw.update(export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
    elif meshopt: print('WARNING: this Blender cannot write meshopt; exporting uncompressed')
    if any(s.material and s.material.get('vcol') for o in objs for s in getattr(o, 'material_slots', [])): kw['export_vertex_color'] = 'ACTIVE'
    bpy.ops.export_scene.gltf(**kw)
    rep = report(path); print('s3blend:', json.dumps(rep)); return rep


def report(path):
    """Triangles, draw calls and size of a GLB, checked against the per-set budget."""
    import struct
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n])
    tris = calls = 0
    for m in j.get('meshes', []):
        for p in m['primitives']:
            calls += 1; a = j['accessors'][p['indices'] if 'indices' in p else p['attributes']['POSITION']]; tris += a['count'] // 3
    r = {'file': os.path.basename(path), 'kb': len(b) // 1024, 'tris': tris, 'draws': calls, 'materials': [m.get('name') for m in j.get('materials', [])]}
    warn = []
    if tris > 500000: warn.append('over 500k triangles')
    if calls > 250: warn.append('over 250 draw calls: use join=True')
    if len(b) > 12e6: warn.append('over 12 MB')
    if warn: r['warnings'] = warn
    return r


if __name__ == '__main__' and '--' in sys.argv:
    a = sys.argv[sys.argv.index('--') + 1:]
    export(a[0], join='--join' in a, uv='--no-uv' not in a)
