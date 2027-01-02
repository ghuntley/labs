# Blender: prepare live models (animals and hero props) for the runtime.
# blender -b --python models.py -- <src dir> <out dir> <work dir> [names...]
# Animals are CC0 scans-style meshes from grab3d.com and mint.gg; props are built in props.py.
import bpy, bmesh, sys, os, math, json, subprocess
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack

# name: (source, height in metres, yaw fix in degrees, rig, neck pivot as fraction of (length from tail, height), tris, tex)
ANIMALS = {
    'sheep': ('g3/sheep', 0.95, 0, 'quad', (0.72, 0.72), 9000, 1024),
    'horse': ('mg/horse', 2.05, 0, 'quad', (0.68, 0.62), 10000, 1024),
    'goat': ('mg/goat', 1.0, 0, 'quad', (0.70, 0.62), 8000, 768),
    'donkey': ('g3/donkey', 1.5, 34, 'quad', (0.68, 0.62), 8000, 768),
    'cat': ('g3/cat', 0.36, 38, 'quad', (0.74, 0.6), 6000, 512),
    'fox': ('g3/fox', 0.5, -56, 'quad', (0.76, 0.62), 6000, 512),
    'ostrich': ('mg/ostrich', 2.3, 0, 'bird', (0.72, 0.55), 8000, 768),
    'chicken': ('g3/chicken', 0.42, 0, 'bird', (0.7, 0.62), 4000, 512),
    'owl': ('g3/owl', 0.55, 0, 'up', (0.5, 0.68), 8000, 1024),
    'raccoon': ('g3/raccoon', 0.45, 0, 'up', (0.5, 0.68), 8000, 1024),
    'squirrel': ('g3/squirrel', 0.24, 0, 'up', (0.6, 0.62), 5000, 512),
    'rabbit': ('g3/rabbit', 0.36, 0, 'up', (0.6, 0.55), 5000, 512),
    'toad': ('mg/toad', 0.09, 0, 'blob', (0.6, 0.5), 5000, 768),
    'spider': ('mg/spider', 0.03, 0, 'blob', (0.6, 0.5), 4000, 512),
    'mercer': ('mg/mercer', 1.72, 0, 'up', (0.5, 0.84), 9000, 1024),
}

# Models built from loose fur cards need a coarser shell and a deeper bake.
FUR = {'raccoon'}

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, WORK = args[:3]; ONLY = args[3:]
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def select(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]

def coords(me):
    a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); return a.reshape(-1, 3).astype(float)

def extract(me):
    """Split on uv/normal seams. Returns per-vertex arrays in blender space."""
    me.calc_loop_triangles(); nt = len(me.loop_triangles)
    L = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', L)
    V = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', V)
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[L]
    nr = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)[L]
    key = np.c_[V, np.round(uv * 8192), np.round(nr * 40)].astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return coords(me)[V[first]], nr[first].astype(float), uv[first], inv.reshape(-1), V[first]

def occlusion(P, N, T, dist):
    bvh = BVHTree.FromPolygons([Vector(p) for p in P], T.reshape(-1, 3).tolist())
    rng = np.random.default_rng(1); dirs = rng.normal(size=(20, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    ao = np.ones(len(P)); cache = {}
    for i, (p, n) in enumerate(zip(P, N)):
        k = tuple(np.round(p, 4))
        if k in cache: ao[i] = cache[k]; continue
        o = Vector(p + n * dist * 0.01); occ = tot = 0
        for d in dirs:
            c = d @ n
            if c < 0: d = -d; c = -c
            h = bvh.ray_cast(o, Vector(d), dist); tot += c
            if h[0] is not None: occ += c * (1 - h[3] / dist)
        # ground contact
        ao[i] = cache[k] = (1 - occ / max(tot, 1e-6)) * (0.6 + 0.4 * min(1, max(0, p[2]) / (dist * 0.6)))
    return ao

def write(name, P, N, uv, idx, w, ao, **meta):
    X = P @ C.T; lo, hi = X.min(0), X.max(0)
    pk = Pack(lo=lo.tolist(), hi=hi.tolist(), **meta)
    pk.add('idx', idx, '<u2' if len(P) < 65536 else '<u4')
    pk.add('pos', np.round((X - lo) / (hi - lo) * 65535), '<u2')
    pk.add('nrm', np.round(np.clip(N @ C.T, -1, 1) * 127), 'i1')
    pk.add('uv', np.round(np.clip(uv, 0, 1) * 65535), '<u2')
    pk.add('w', np.round(np.clip(np.c_[w, ao], 0, 1) * 255), 'u1')
    pk.save(f'{OUT}/{name}.bin'); print('MODEL', name, len(P), len(idx) // 3, flush=True)

def images(mat):
    out = {}
    for n in mat.node_tree.nodes:
        if n.type != 'TEX_IMAGE' or not n.image: continue
        for l in n.outputs[0].links:
            t = l.to_node
            if t.type == 'BSDF_PRINCIPLED' and l.to_socket.name == 'Base Color': out['c'] = n.image
            elif t.type == 'NORMAL_MAP': out['n'] = n.image
            elif t.type in ('SEPARATE_COLOR', 'SEPRGB'): out['r'] = n.image
            elif t.type == 'MIX': out.setdefault('c', n.image)
    return out

def dump(img, path):
    img.filepath_raw = path; img.file_format = 'PNG'; img.save()

def rebake(name, hi, H, tris, ts):
    """Dense scans do not decimate cleanly with their UVs. Rebuild a light shell and bake onto it."""
    lo = hi.copy(); lo.data = hi.data.copy(); bpy.context.scene.collection.objects.link(lo); select([lo])
    lo.data.materials.clear()
    while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
    fur = name in FUR
    if fur:
        md = lo.modifiers.new('s', 'SOLIDIFY'); md.thickness = H / 60; md.offset = 0; bpy.ops.object.modifier_apply(modifier='s')
    md = lo.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = H / (70 if fur else 160); md.adaptivity = 0
    bpy.ops.object.modifier_apply(modifier='r')
    if fur:
        md = lo.modifiers.new('m', 'SMOOTH'); md.factor = 0.8; md.iterations = 12; bpy.ops.object.modifier_apply(modifier='m')
    n = sum(len(p.vertices) - 2 for p in lo.data.polygons)
    md = lo.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, tris / n); md.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='d')
    for p in lo.data.polygons: p.use_smooth = True
    lo.data.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.006); bpy.ops.object.mode_set(mode='OBJECT')
    m = bpy.data.materials.new('lo'); m.use_nodes = True; lo.data.materials.append(m)
    tn = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = tn
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 4; s.cycles.use_denoising = False
    bk = s.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = H * (0.05 if fur else 0.02); bk.max_ray_distance = H * (0.12 if fur else 0.06); bk.margin = 8
    if fur: s.cycles.samples = 16
    select([hi, lo], lo)
    # route the source colour straight to emission so metalness cannot darken it
    nt = hi.data.materials[0].node_tree; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); old = out.inputs[0].links[0].from_socket
    e = nt.nodes.new('ShaderNodeEmission'); src = images(hi.data.materials[0])['c']
    nt.links.new(next(n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image == src).outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
    tn.image = bpy.data.images.new('c', ts, ts); bpy.ops.object.bake(type='EMIT'); dump(tn.image, f'{WORK}/{name}_c.png')
    nt.links.new(old, out.inputs[0])
    if not fur: tn.image = bpy.data.images.new('n', ts, ts); tn.image.colorspace_settings.name = 'Non-Color'; bpy.ops.object.bake(type='NORMAL'); dump(tn.image, f'{WORK}/{name}_n.png')
    if os.path.exists(f'{WORK}/{name}_r.png'): os.remove(f'{WORK}/{name}_r.png')
    bpy.data.objects.remove(hi)
    return lo

def animal(name):
    src, H, yaw, rig, (nl, nh), tris, ts = ANIMALS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/{src}.glb')
    ms = [o for o in bpy.data.objects if o.type == 'MESH']; select(ms)
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = o.data; P = coords(me)
    a = math.radians(yaw); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    P = P @ R.T; lo, hi = P.min(0), P.max(0); s = H / (hi[2] - lo[2])
    P = (P - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * s
    me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.update()
    if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    im = images(me.materials[0])
    for k, img in im.items(): dump(img, f'{WORK}/{name}_{k}.png')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=H * 1e-5); bpy.ops.object.mode_set(mode='OBJECT')
    n0 = len(me.polygons)
    if n0 > tris * 4: o = rebake(name, o, H, tris, ts); im = {'c': 1} if name in FUR else {'c': 1, 'n': 1}
    elif n0 > tris:
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = tris / n0; md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='d')
    for p in o.data.polygons: p.use_smooth = True
    P, N, uv, idx, _ = extract(o.data)
    lo, hi = P.min(0), P.max(0); L = hi[1] - lo[1]
    f = (hi[1] - P[:, 1]) / L  # 0 at the tail, 1 at the nose (nose faces -y)
    z = P[:, 2] / H
    piv = np.array([0, hi[1] - nl * L, nh * H])
    if rig == 'quad': w = ss(nl - 0.04, nl + 0.1, f) * ss(nh - 0.35, nh - 0.15, z)
    elif rig == 'bird': w = ss(nl - 0.1, nl + 0.05, f) * ss(nh - 0.05, nh + 0.15, z)
    elif rig == 'up': w = ss(nh - 0.06, nh + 0.06, z) * (ss(nl - 0.3, nl - 0.1, f) if nl > 0.5 else 1)
    else: w = np.zeros(len(P))
    ao = occlusion(P, N, idx, H * 0.25)
    write(name, P, N, uv, idx, w, ao, rig=rig, pivot=(piv @ C.T).round(4).tolist(), h=H, maps=sorted(im))
    json.dump(dict(size=ts, maps=sorted(im)), open(f'{WORK}/{name}.json', 'w'))

# ------------------------------------------------------------------ props baked to an atlas
def bake_prop(name, build, ts=1024, sub=1, **meta):
    import kit, props
    kit.reset(); props.std(); g = build(props, kit)
    bpy.context.view_layer.update()
    objs = [o for o in bpy.context.scene.objects if o.type in ('MESH', 'CURVE')]
    for o in objs:
        for m in o.modifiers:
            if m.type == 'SUBSURF': m.levels = min(m.levels, sub)
            if m.type == 'BEVEL': m.segments = 1
    select(objs); bpy.ops.object.convert(target='MESH')
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']; select(objs)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = o.data
    src_uv = me.uv_layers[0].name if me.uv_layers else None
    atlas = me.uv_layers.new(name='atlas'); me.uv_layers.active = atlas
    if src_uv: me.uv_layers[src_uv].active_render = True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
    s = bpy.context.scene; s.cycles.samples = 4; s.render.bake.margin = 6; s.cycles.use_denoising = False
    def target(k, data):
        img = bpy.data.images.new(k, ts, ts, float_buffer=False)
        if data: img.colorspace_settings.name = 'Non-Color'
        for sl in o.material_slots:
            nt = sl.material.node_tree; n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = img; nt.nodes.active = n
        return img
    def channel(k, fn, data=True):
        """Route one surface property to emission and bake it."""
        saved = []
        for sl in o.material_slots:
            nt = sl.material.node_tree; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
            old = out.inputs[0].links[0].from_socket; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            e = nt.nodes.new('ShaderNodeEmission'); fn(nt, b, old.node, e)
            nt.links.new(e.outputs[0], out.inputs[0]); saved.append((nt, out, old, e))
        img = target(k, data); bpy.ops.object.bake(type='EMIT'); dump(img, f'{WORK}/{name}_{k}.png')
        for nt, out, old, e in saved: nt.links.new(old, out.inputs[0]); nt.nodes.remove(e)
    def feed(nt, sock, dst):
        if sock.links: nt.links.new(sock.links[0].from_socket, dst)
        else:
            v = sock.default_value; dst.default_value = tuple(v) if hasattr(v, '__len__') else (v, v, v, 1)
    def col(nt, b, old, e):
        if b: feed(nt, b.inputs['Base Color'], e.inputs[0])
        else: e.inputs[0].default_value = old.inputs[0].default_value
    def orm(nt, b, old, e):
        c = nt.nodes.new('ShaderNodeCombineColor')
        if b:
            feed(nt, b.inputs['Roughness'], c.inputs[1]) if b.inputs['Roughness'].links else setattr(c.inputs[1], 'default_value', b.inputs['Roughness'].default_value)
            c.inputs[2].default_value = b.inputs['Metallic'].default_value
            c.inputs[0].default_value = min(1, b.inputs['Emission Strength'].default_value / 4) if b.inputs['Emission Strength'].default_value > 0 and (b.inputs['Emission Color'].links or max(b.inputs['Emission Color'].default_value[:3]) > 0) else 0
        else: c.inputs[0].default_value = min(1, old.inputs[1].default_value / 4); c.inputs[1].default_value = 0.5
        nt.links.new(c.outputs[0], e.inputs[0])
    channel('c', col, False); channel('r', orm)
    s.cycles.samples = 16; img = target('ao', True); bpy.ops.object.bake(type='AO'); dump(img, f'{WORK}/{name}_ao.png')
    me.uv_layers.active = me.uv_layers['atlas']
    P, N, uv, idx, _ = extract(me)
    write(name, P, N, uv, idx, np.zeros(len(P)), np.ones(len(P)), rig='prop', **meta)
    json.dump(dict(size=ts, maps=['c', 'r', 'ao'], prop=1), open(f'{WORK}/{name}.json', 'w'))

def cv(p): return [p[0], p[2], -p[1]]
PROPS = {
    'vk': lambda: bake_prop('vk', lambda p, k: p.vk_machine((0, 0, 0), lid_ang=-62, arm=0.3), 1024, beam=cv((0.2, 0.132, 0.321))),
    'laser': lambda: bake_prop('laser', lambda p, k: p.laser_tube(), 256, muzzle=cv((0, -0.24, 0))),
    'hovercar': lambda: bake_prop('hovercar', lambda p, k: p.hovercar((0, 0, 0), 0, (0.6, 0.6, 0.6)), 512),
    'policecar': lambda: bake_prop('policecar', lambda p, k: p.hovercar((0, 0, 0), 0, (0.08, 0.09, 0.12), police=True), 512),
}

for n in ONLY or [*ANIMALS, *PROPS]:
    if n in ANIMALS: animal(n)
    else: PROPS[n]()
