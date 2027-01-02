"""Blender pipeline for the Shrek 2 renderer. Extends tests/shrek-2/tools/s2blend.py; see README.md beside this file.

    import sys, os; sys.path.insert(0, os.path.join(os.getcwd(), 'tests/shrek-2/gfx')); import s2gfx as X

Everything in s2blend is re-exported (X.G, X.reset, X.box, X.cyl, X.join, ...). Coordinates are game coordinates.
"""
import bpy, bmesh, math, os, sys, json, zlib, tempfile, subprocess, shutil
import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../tools'))
import s2blend as _B
from s2blend import *  # noqa: F401,F403
from s2blend import G, GAME, REPO, rgb

LIB = json.load(open(os.path.join(HERE, 'lib.json')))
TEXDIR = os.path.join(GAME, 'assets/gfx/tex')
_TMP = tempfile.mkdtemp(prefix='s2gfx-')


# ------------------------------------------------------------------ materials
def _bsdf(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def _extras(owner, extras):
    for k, v in extras.items():
        if v is None:
            continue
        owner[k] = json.dumps(v) if isinstance(v, dict) else v


def lib(mid, tag=None, preview=True, **extras):
    """Shared library material. Extras: tint rough metal scale wet wear grime moss emissive glow pom sss opacity double sway.
    The viewport shows the real texture; it is stripped again on export."""
    if mid not in LIB:
        raise KeyError(f'unknown library material {mid!r}. Known: {", ".join(LIB)}')
    info = LIB[mid]
    if extras and not tag:
        tag = '%06x' % (zlib.crc32(json.dumps(extras, sort_keys=True, default=str).encode()) & 0xffffff)
    name = f'lib_{mid}' + (f'__{tag}' if tag else '')
    old = bpy.data.materials.get(name)
    if old:
        return old
    color = extras.get('tint') or info['color']
    m = _B.mat(name, color, extras.get('rough', info['rough']), extras.get('metal', info['metal']))
    _extras(m, extras)
    m.use_backface_culling = not extras.get('double')
    path = os.path.join(TEXDIR, info['tex'] + '.webp')
    if preview and os.path.exists(path):
        nt = m.node_tree
        tc, mp, im = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeMapping'), nt.nodes.new('ShaderNodeTexImage')
        s = 1 / (info['size'] * extras.get('scale', 1))
        mp.inputs['Scale'].default_value = (s, s, s)
        im.image = bpy.data.images.load(path, check_existing=True)
        im.name = 's2preview'
        nt.links.new(tc.outputs['UV'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], im.inputs['Vector'])
        nt.links.new(im.outputs['Color'], _bsdf(m).inputs['Base Color'])
    return m


def _image(src, name, data=False):
    """Path, bpy image or float array (h, w[, c]) with row 0 at the top -> bpy image."""
    if isinstance(src, bpy.types.Image):
        img = src
    elif isinstance(src, str):
        img = bpy.data.images.load(os.path.abspath(src), check_existing=True)
    else:
        a = np.asarray(src, np.float32)
        if a.ndim == 2:
            a = np.dstack([a, a, a])
        if a.shape[2] == 3:
            a = np.dstack([a, np.ones(a.shape[:2], np.float32)])
        img = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=True, is_data=data)
        if data:
            img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(np.ascontiguousarray(a[::-1]).ravel())
        img.filepath_raw = os.path.join(_TMP, name + '.png'); img.file_format = 'PNG'; img.save()
    if data:
        img.colorspace_settings.name = 'Non-Color'
    return img


def pixels(src):
    """-> float array (h, w, 4), row 0 at the top, values as stored."""
    if not isinstance(src, (str, bpy.types.Image)):
        a = np.asarray(src, np.float32)
        return a if a.ndim == 3 else np.dstack([a, a, a])
    img = _image(src, 'tmp')
    w, h = img.size
    a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1].copy()


def _fit(a, shape):
    if a.shape[:2] == tuple(shape):
        return a
    yi = (np.arange(shape[0]) * a.shape[0] / shape[0]).astype(int); xi = (np.arange(shape[1]) * a.shape[1] / shape[1]).astype(int)
    return a[yi][:, xi]


def normals_from_height(h, strength=0.02, tile=True):
    """Height (h, w), row 0 at top -> OpenGL tangent-space xy in -1..1. strength: relief depth relative to texture width."""
    h = np.asarray(h, np.float32)
    if tile:
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5
    else:
        dy, dx = np.gradient(h)
    k = strength * h.shape[1]
    n = np.dstack([-dx * k, dy * k, np.ones_like(h)])
    return (n / np.linalg.norm(n, axis=2, keepdims=True))[..., :2]


def pack_relief(height, normal=None, strength=0.02, name='relief', tile=True):
    """Packs the relief convention: R,G = normal x,y (OpenGL, +Y up), B = height (1 at the surface, 0 deepest)."""
    h = pixels(height)[..., 0]
    n = pixels(normal)[..., :2] * 2 - 1 if normal is not None else normals_from_height(h, strength, tile)
    n = _fit(n, h.shape)
    return _image(np.dstack([n * .5 + .5, np.clip(h, 0.02, 1)]), name, data=True)


def pbr(name, color='#808080', rough=0.6, metal=0.0, normal=None, height=None, pom=0.0, ao=None, emit=None, glow=1.0, alpha=None, double=False, strength=0.02, **extras):
    """Custom PBR material. Each of color, rough, metal, normal, height, ao, emit, alpha may be a value, an image path or an array.
    With `height` and `pom` (metres) the surface gets parallax relief. Extras: kind wear grime moss wet sss sheen coat sway noshade."""
    m = _B.mat(name, color if isinstance(color, str) and not os.path.exists(color) else '#ffffff')
    nt, b = m.node_tree, _bsdf(m)
    ismap = lambda v: v is not None and not isinstance(v, (int, float)) and not (isinstance(v, str) and v.startswith('#'))

    def tex(src, suffix, data=True):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = _image(src, f'{name}_{suffix}', data); return n
    if ismap(color):
        t = tex(color, 'c', False); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha is True:
            nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    elif isinstance(color, (tuple, list)) and len(color) == 3:
        b.inputs['Base Color'].default_value = (*color, 1)
    if ismap(rough) or ismap(metal) or ao is not None:
        ref = next(v for v in (rough, metal, ao) if ismap(v)); shape = pixels(ref).shape[:2]
        ch = lambda v, d: _fit(pixels(v)[..., 0], shape) if ismap(v) else np.full(shape, d if v is None else v, np.float32)
        t = tex(np.dstack([ch(ao, 1.0), ch(rough, .6), ch(metal, 0.0)]), 'orm')
        sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], b.inputs['Roughness']); nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
        if ao is not None:
            g = bpy.data.node_groups.get('glTF Material Output')
            if not g:
                g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
            gn = nt.nodes.new('ShaderNodeGroup'); gn.node_tree = g; nt.links.new(sep.outputs['Red'], gn.inputs['Occlusion'])
    else:
        b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if height is not None:
        t = tex(pack_relief(height, normal, strength, f'{name}_relief'), 'n')
        extras['pom'] = pom or 0.02
    elif normal is not None:
        t = tex(normal, 'n')
    else:
        t = None
    if t:
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if emit is not None:
        if ismap(emit):
            nt.links.new(tex(emit, 'e', False).outputs['Color'], b.inputs['Emission Color'])
        else:
            b.inputs['Emission Color'].default_value = (*rgb(emit), 1)
        b.inputs['Emission Strength'].default_value = glow
    if isinstance(alpha, float):
        b.inputs['Alpha'].default_value = alpha
    m.use_backface_culling = not double
    _extras(m, extras)
    return m


# ------------------------------------------------------------------ geometry
def _obj(name, verts, faces, material=None, smooth=False, uvs=None):
    me = bpy.data.meshes.new(name); me.from_pydata([G(*v) for v in verts], [], faces); me.update()
    if material:
        me.materials.append(material)
    if uvs:
        layer = me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            for li in p.loop_indices:
                layer.data[li].uv = uvs[me.loops[li].vertex_index]
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def _recalc(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    return o


def bevel(o, width=0.01, seg=2, angle=40):
    """Micro-bevel on hard edges, with weighted normals so flat faces stay flat."""
    m = o.modifiers.new('bevel', 'BEVEL'); m.width = width; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.harden_normals = False
    for p in o.data.polygons:
        p.use_smooth = True
    w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    return o


def smooth(o, angle=40):
    """Smooth shading with sharp edges above `angle` degrees."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(angle)
    bm.to_mesh(o.data); bm.free()
    return o


def lathe(name, profile, material=None, at=(0, 0, 0), n=24, arc=math.tau):
    """Turns a profile [(radius, y), ...] (bottom to top) around the vertical axis. UVs in metres."""
    verts, uvs, faces, run = [], [], [], 0.0
    rmax = max(r for r, _ in profile) or 1
    for i, (r, y) in enumerate(profile):
        if i:
            run += math.hypot(r - profile[i - 1][0], y - profile[i - 1][1])
        for j in range(n + 1):
            a = arc * j / n
            verts.append((at[0] + math.sin(a) * r, at[1] + y, at[2] + math.cos(a) * r)); uvs.append((a * rmax, run))
    for i in range(len(profile) - 1):
        for j in range(n):
            k = i * (n + 1) + j; faces.append((k, k + 1, k + n + 2, k + n + 1))
    return _obj(name, verts, faces, material, True, uvs)


def extrude(name, outline, depth, material=None, at=(0, 0, 0), axis='z', bev=0.0):
    """Extrudes a 2D outline. axis 'z': outline is (x, y), pushed along z and centred. axis 'y': outline is (x, z), rising from at.y."""
    def P(u, v, w):
        if axis == 'z': return (at[0] + u, at[1] + v, at[2] + w - depth / 2)
        if axis == 'x': return (at[0] + w - depth / 2, at[1] + v, at[2] + u)
        return (at[0] + u, at[1] + w, at[2] + v)
    n = len(outline)
    verts = [P(u, v, 0) for u, v in outline] + [P(u, v, depth) for u, v in outline]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = _recalc(_obj(name, verts, faces, material))
    return bevel(o, bev) if bev else o


def tube(name, path, r, material=None, n=8, closed=False):
    """Sweeps a circle along a path of points. r may be a number or one radius per point."""
    pts = [Vector(p) for p in path]; rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    verts, uvs, faces, run, side = [], [], [], 0.0, None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if side is None:
            side = t.cross(Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((1, 0, 0))).normalized()
        side = (side - t * side.dot(t)).normalized(); up = t.cross(side)
        if i: run += (p - pts[i - 1]).length
        for j in range(n + 1):
            a = math.tau * j / n; verts.append(tuple(p + (side * math.cos(a) + up * math.sin(a)) * rs[i])); uvs.append((a * rs[0], run))
    for i in range(len(pts) - 1):
        for j in range(n):
            k = i * (n + 1) + j; faces.append((k, k + 1, k + n + 2, k + n + 1))
    if closed:
        faces += [tuple(range(n))[::-1], tuple(range((len(pts) - 1) * (n + 1), len(pts) * (n + 1) - 1))]
    return _obj(name, verts, faces, material, True, uvs)


def sphere(name, c, r, material=None, scale=(1, 1, 1), n=16):
    prof = [(max(1e-4, math.sin(math.pi * i / (n // 2))) * r, -math.cos(math.pi * i / (n // 2)) * r) for i in range(n // 2 + 1)]
    o = lathe(name, prof, material, (0, 0, 0), n)
    o.data.transform(Matrix.Translation(G(*c)) @ Matrix.Diagonal((scale[0], scale[2], scale[1], 1)))
    return o


def place(o, at=(0, 0, 0), yaw=0.0, scale=1.0):
    """Moves an object's mesh in place."""
    s = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
    o.data.transform(Matrix.Translation(G(*at)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Diagonal((s[0], s[2], s[1], 1)))
    return o


def copy(o, at=(0, 0, 0), yaw=0.0, scale=1.0, name=None):
    c = o.copy(); c.data = o.data.copy(); c.name = name or o.name; bpy.context.scene.collection.objects.link(c)
    return place(c, at, yaw, scale)


def instance(o, at=(0, 0, 0), yaw=0.0, scale=1.0):
    """A linked duplicate: shares mesh data in the file."""
    c = o.copy(); bpy.context.scene.collection.objects.link(c)
    c.location = G(*at); c.rotation_euler = (0, 0, yaw); c.scale = (scale,) * 3
    return c


def jitter(o, amount=0.02, seed=0, freq=1.5):
    """Hand-made irregularity: pushes vertices around with smooth noise."""
    from mathutils import noise
    off = Vector((seed * 7.1, seed * 3.3, seed * 5.7))
    for v in o.data.vertices:
        v.co += noise.noise_vector(v.co * freq + off) * amount
    return o


def collider(name, c, s, yaw=0.0):
    """Hidden collision box (node col_<name>)."""
    return _B.box('col_' + name, c, s, None, 0, 1, yaw)


def marker(name, at, yaw=0.0, **extras):
    """An empty that arrives as a named node, e.g. marker('light_1', ...) or marker('socket_seat', ...)."""
    o = bpy.data.objects.new(name, None); o.location = G(*at); o.rotation_euler = (0, 0, yaw)
    bpy.context.scene.collection.objects.link(o); _extras(o, extras)
    return o


def prop(o, pid, origin=None, **extras):
    """Makes `o` (or a list of objects) the movable prop `pid`, with its origin at `origin` (default: base centre)."""
    objs = list(o) if isinstance(o, (list, tuple)) else [o]
    for q in objs:
        apply(q); uv(q)
    o = _B.join(objs, 'prop_' + pid) if len(objs) > 1 else objs[0]
    o.name = 'prop_' + pid
    if origin is None:
        vs = [v.co for v in o.data.vertices]
        c = Vector(((min(v.x for v in vs) + max(v.x for v in vs)) / 2, (min(v.y for v in vs) + max(v.y for v in vs)) / 2, min(v.z for v in vs)))
    else:
        c = G(*origin)
    o.data.transform(Matrix.Translation(-c)); o.location = c
    _extras(o, extras)
    return o


def tag(o, **extras):
    """Node extras: noshadow=True, mirror=True, noEdges=True, prop data..."""
    _extras(o, extras); return o


# ------------------------------------------------------------------ UVs and vertex colour
def uv(o, scale=1.0, force=False):
    """Metric box UVs (1 unit = 1 m) unless the mesh already has UVs. Grain and courses run consistently on every side."""
    me = o.data
    if me.uv_layers and not force:
        return o
    layer = me.uv_layers.active or me.uv_layers.new(name='UVMap')
    mw = o.matrix_world; nm = mw.to_3x3()
    for p in me.polygons:
        n = nm @ p.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            v = mw @ me.vertices[me.loops[li].vertex_index].co
            if ax == 2: a, b = v.x, v.y if n.z > 0 else -v.y
            elif ax == 0: a, b = (v.y if n.x > 0 else -v.y), v.z
            else: a, b = (v.x if n.y < 0 else -v.x), v.z
            layer.data[li].uv = (a * scale, b * scale)
    return o


def unwrap(o, margin=0.01):
    """Non-overlapping UVs for baking."""
    _B.select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin); bpy.ops.object.mode_set(mode='OBJECT')
    return o


def paint(o, fn):
    """Vertex colours from fn(x, y, z, normal) -> (r, g, b) in 0..1 linear (or one grey value)."""
    me = o.data; attr = me.color_attributes.get('Color') or me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    for i, v in enumerate(me.vertices):
        w = o.matrix_world @ v.co; n = v.normal
        c = fn(w.x, w.z, -w.y, (n.x, n.z, -n.y)); c = (c, c, c) if isinstance(c, (int, float)) else c
        attr.data[i].color = (*c[:3], 1)
    for m in me.materials:
        if m: m['vertexColors'] = True
    return o


# ------------------------------------------------------------------ baking
def _cycles(samples):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.device = 'CPU'
    return sc


def bake_ao(objs, samples=32, distance=1.5, strength=0.7, floor=True):
    """Bakes ambient occlusion into vertex colours. Materials on these objects get vertexColors=True.
    Needs reasonably dense geometry; subdivide large faces first."""
    objs = objs if isinstance(objs, (list, tuple)) else [objs]
    sc = _cycles(samples)
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = distance
    ground = _B.box('_ground', (0, -0.05, 0), (200, 0.1, 200), None, 0) if floor else None
    for o in objs:
        apply(o)
        attr = o.data.color_attributes.get('Color') or o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        o.data.color_attributes.active_color = attr
    _B.select(objs)
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o in objs:
        for d in o.data.color_attributes['Color'].data:
            v = 1 - (1 - d.color[0]) * strength; d.color = (v, v, v, 1)
        for m in o.data.materials:
            if m: m['vertexColors'] = True
    if ground: bpy.data.objects.remove(ground)
    return objs


def apply(o):
    """Applies modifiers and transforms."""
    _B.select([o])
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    if o.data.users == 1:
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def bake(o, size=1024, samples=16, maps=('color', 'rough', 'normal', 'ao'), high=None, cage=0.05, pom=0.0, name=None, **extras):
    """Bakes an object's procedural (or high-poly `high`) shading into one PBR material and assigns it.
    With `pom` (metres), a height map is recovered from the baked normals for parallax relief."""
    name = name or o.name
    _cycles(samples); apply(o)
    if not o.data.uv_layers: unwrap(o)
    sc = bpy.context.scene; sc.render.bake.margin = 8
    if not o.data.materials: o.data.materials.append(_B.mat(name + '_src'))
    out = {}

    def run(kind, btype, **kw):
        img = bpy.data.images.new(f'{name}_{kind}_bake', size, size, alpha=False)
        if kind != 'color': img.colorspace_settings.name = 'Non-Color'
        nodes = []
        for m in o.data.materials:
            n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; nodes.append((m, n))
        if high:
            _B.select([*([high] if not isinstance(high, (list, tuple)) else high), o]); bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type=btype, use_selected_to_active=True, cage_extrusion=cage, **kw)
        else:
            _B.select([o]); bpy.ops.object.bake(type=btype, **kw)
        for m, n in nodes: m.node_tree.nodes.remove(n)
        out[kind] = pixels(img)[..., :3]
        return out[kind]
    if 'color' in maps: run('color', 'DIFFUSE', pass_filter={'COLOR'})
    if 'rough' in maps: run('rough', 'ROUGHNESS')
    if 'normal' in maps: run('normal', 'NORMAL')
    if 'ao' in maps: run('ao', 'AO')
    height = None
    if pom and 'normal' in out:
        # relief recovered from the baked normals (Frankot-Chellung integration)
        n = out['normal'] * 2 - 1; gx = -n[..., 0] / np.maximum(n[..., 2], .2); gy = n[..., 1] / np.maximum(n[..., 2], .2)
        wx, wy = np.meshgrid(np.fft.fftfreq(size), np.fft.fftfreq(size)); d = wx ** 2 + wy ** 2; d[0, 0] = 1
        H = np.real(np.fft.ifft2((-1j * wx * np.fft.fft2(gx) - 1j * wy * np.fft.fft2(gy)) / d))
        lo, hi = np.percentile(H, [1, 99]); height = np.clip((H - lo) / max(hi - lo, 1e-6), 0, 1)
    col = out.get('color')
    m = pbr(name + '_baked', color=col if col is not None else '#808080', rough=out['rough'][..., 0] if 'rough' in out else .6,
            normal=out.get('normal'), height=height, pom=pom, ao=out['ao'][..., 0] if 'ao' in out else None, **extras)
    o.data.materials.clear(); o.data.materials.append(m)
    return m


# ------------------------------------------------------------------ export
def _is_lib(m):
    return m and m.name.startswith('lib_')


def merge(objs=None, name='static'):
    """Joins static meshes into one object (one draw per material). Keeps prop_*, col_*, tagged and animated nodes apart."""
    objs = list(objs or [o for o in bpy.context.scene.objects if o.type == 'MESH'])
    keep = lambda o: o.name.startswith(('prop_', 'col_')) or len(o.keys()) or o.animation_data or o.parent or o.children or o.data.shape_keys
    todo = [o for o in objs if o.type == 'MESH' and not keep(o)]
    for o in todo:
        apply(o); uv(o)
        if o.data.uv_layers: o.data.uv_layers[0].name = 'UVMap'
    return _B.join(todo, name) if todo else None


def report(objs=None):
    objs = [o for o in (objs or bpy.context.scene.objects) if o.type == 'MESH' and not o.name.startswith('col_')]
    dg = bpy.context.evaluated_depsgraph_get(); tris = draws = 0
    for o in objs:
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); tris += len(me.loop_triangles); draws += max(1, len({p.material_index for p in me.polygons})); o.evaluated_get(dg).to_mesh_clear()
    print(f'[s2gfx] {len(objs)} meshes, {draws} draw calls, {tris} triangles')
    if draws > 250: print('[s2gfx] warning: over 250 draw calls; call X.merge()')
    if tris > 500000: print('[s2gfx] warning: over 500k triangles')
    return tris, draws


def export(path, objs=None, anim=False, compress=True, quality=82, lights=False, **kw):
    """Exports a game-ready .glb: metric UVs where missing, preview textures stripped, extras kept, meshopt + WebP."""
    if not os.path.isabs(path): path = os.path.join(GAME, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene = list(objs or bpy.context.scene.objects)
    for o in scene:
        if o.type == 'MESH' and not o.name.startswith('col_'):
            if any(_is_lib(m) for m in o.data.materials): uv(o)
    cut = []
    for m in bpy.data.materials:
        if _is_lib(m) and m.node_tree:
            for l in list(_bsdf(m).inputs['Base Color'].links):
                cut.append((m, l.from_socket)); m.node_tree.links.remove(l)
    report(scene)
    args = dict(filepath=path, export_format='GLB', export_extras=True, export_apply=True, export_animations=anim, export_yup=True,
                export_image_format='WEBP', export_image_quality=quality, export_lights=lights, export_cameras=False,
                export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    native = 'export_meshopt_compression_enable' in props
    if compress and native: args['export_meshopt_compression_enable'] = True
    if objs:
        _B.select(objs); args['use_selection'] = True
    args.update(kw)
    try:
        bpy.ops.export_scene.gltf(**{k: v for k, v in args.items() if k in props})
    finally:
        for m, s in cut: m.node_tree.links.new(s, _bsdf(m).inputs['Base Color'])
    if compress and not native and shutil.which('npx'):
        tmp = path + '.tmp.glb'
        if subprocess.run(['npx', '--yes', '@gltf-transform/cli', 'meshopt', path, tmp]).returncode == 0: os.replace(tmp, path)
    mb = os.path.getsize(path) / 2 ** 20
    print(f'[s2gfx] wrote {path} ({mb:.2f} MB)' + ('  warning: over 3 MB' if mb > 3 else ''))
    return path


def preview(path, objs=None, yaw=0.6, pitch=0.35, size=768, samples=24):
    """Quick Cycles render of the scene for checking shapes without leaving Blender."""
    sc = _cycles(samples); sc.render.resolution_x = sc.render.resolution_y = size; sc.render.filepath = os.path.abspath(path)
    pts = [o.matrix_world @ Vector(c) for o in (objs or sc.objects) if o.type == 'MESH' for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)]); c = (lo + hi) / 2; r = (hi - lo).length / 2
    cam = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam')); sc.collection.objects.link(cam); sc.camera = cam
    d = G(math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch))
    cam.location = c + d * r * 3; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sun = bpy.data.objects.new('_sun', bpy.data.lights.new('_sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.8, 0.2, 0.6); sc.collection.objects.link(sun)
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True; bg = sc.world.node_tree.nodes.get('Background')
    if bg: bg.inputs[0].default_value = (.6, .7, .9, 1); bg.inputs[1].default_value = .6
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam); bpy.data.objects.remove(sun)
    return path
