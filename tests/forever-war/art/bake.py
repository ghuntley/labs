# blender -b --python bake.py -- <module> <workdir> [preview]
# Builds a model (or a kit of props sharing one atlas) in Blender, unwraps it
# and bakes position, normal, material, occlusion and edge buffers in Cycles.
import sys, os, math, json, importlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:]
name, work = args[0], args[1]
preview = len(args) > 2 and args[2] == 'preview'
os.makedirs(work, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('FW_THREADS', 4))
t0 = time.time()
log = lambda *a: print('##', name, round(time.time() - t0, 1), *a, flush=True)

modname, _, fn = name.partition('.')
mod = importlib.import_module(modname)
built = getattr(mod, fn or 'build')()
models = built if isinstance(built, list) else [built]
cfg = dict(getattr(mod, 'CFG', {})); cfg.update(getattr(mod, (fn or 'build').upper(), {})); cfg.update(models[0].cfg if len(models) == 1 else {})
size = cfg.get('size', 1024)

MATS = sorted({p.mat for m in models for p in m.parts})
V, N, MI, G, BN, U, PI, LD, OBJ = [], [], [], [], [], [], [], [], []
objs, off, pid = [], 0.0, 0
skins = {}
for oi, m in enumerate(models):
    allv = np.array([v.co[:] for p in m.parts for v in p.bm.verts])
    lo, hi = allv.min(0), allv.max(0)
    shift = np.zeros(3)
    if len(models) > 1:
        shift = np.array([off - lo[0], 0, 0]); off += (hi[0] - lo[0]) + cfg.get('gap', 1.0)
    objs.append({'name': m.name, 'shift': shift.tolist(), 'marks': m.marks, 'lo': lo.tolist(), 'hi': hi.tolist(), **{k: v for k, v in m.cfg.items() if k in ('pivots', 'rig', 'meta')}})
    for p in m.parts:
        bm = p.bm
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='BEAUTY')
        bm.normal_update()
        lim = math.radians(p.smooth)
        for e in bm.edges:
            e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(math.pi) < lim
        me = bpy.data.meshes.new('p')
        for f in bm.faces: f.smooth = True
        bm.to_mesh(me); bm.free()
        nt = len(me.polygons)
        if not nt:
            bpy.data.meshes.remove(me); continue
        co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
        lv = np.zeros(nt * 3, np.int32); me.loops.foreach_get('vertex_index', lv)
        cn = np.zeros(nt * 9, np.float32); me.corner_normals.foreach_get('vector', cn)
        bpy.data.meshes.remove(me)
        V.append(co.reshape(-1, 3)[lv].reshape(-1, 3, 3) + shift); N.append(cn.reshape(-1, 3, 3))
        for L, v in ((MI, MATS.index(p.mat)), (G, p.grp), (BN, p.bone), (U, p.uvs * m.cfg.get('uvs', 1)), (PI, pid), (LD, p.lod), (OBJ, oi)):
            L.append(np.full(nt, v))
        if p.skin: skins[pid] = p.skin
        pid += 1
V, N, MI, G, BN, U, PI, LD, OBJ = map(np.concatenate, (V, N, MI, G, BN, U, PI, LD, OBJ))
V = V.astype(np.float64)
fn_ = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); area = np.linalg.norm(fn_, axis=1)
keep = area > 1e-12
log('tris', len(V))

if cfg.get('cull', True) and not preview:
    tree = BVHTree.FromPolygons(V.reshape(-1, 3).tolist(), np.arange(len(V) * 3).reshape(-1, 3).tolist())
    ext = float(np.ptp(V.reshape(-1, 3), axis=0).max()) * 2
    rng = np.random.default_rng(1); D = rng.normal(size=(64, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    nn = fn_ / np.maximum(area, 1e-20)[:, None]; cen = V.mean(1); eps = ext * 5e-5
    floor = cfg.get('floor')
    for i in np.nonzero(keep)[0]:
        n = nn[i]; ds = [Vector(n)] + [Vector(d) for d in D[D @ n > 0.2][:8]]
        if floor is not None: ds = [d for d in ds if d.y > -0.05] or ds[:1]
        seen = False
        for pt in (cen[i], cen[i] * 0.3 + V[i, 0] * 0.7, cen[i] * 0.3 + V[i, 1] * 0.7, cen[i] * 0.3 + V[i, 2] * 0.7):
            o = Vector(pt + n * eps)
            if any(tree.ray_cast(o, d, ext)[0] is None for d in ds): seen = True; break
        keep[i] = seen
V, N, MI, G, BN, U, PI, LD, OBJ = [a[keep] for a in (V, N, MI, G, BN, U, PI, LD, OBJ)]
log('kept', len(V))
to_bl = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)
to_g = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)


def make(nm, V, N, PI):
    flat = V.reshape(-1, 3)
    key = np.column_stack([np.round(flat * 20000).astype(np.int64), np.repeat(PI, 3)])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1, 3)
    ok = (inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])
    me = bpy.data.meshes.new(nm); me.from_pydata(to_bl(flat[first]).tolist(), [], inv[ok].tolist()); me.update()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.normals_split_custom_set(to_bl(N[ok].reshape(-1, 3)).tolist())
    ob = bpy.data.objects.new(nm, me); sc.collection.objects.link(ob)
    return ob, ok


ob, ok = make(name, V, N, PI)
V, N, MI, G, BN, U, PI, LD, OBJ = [a[ok] for a in (V, N, MI, G, BN, U, PI, LD, OBJ)]
me = ob.data
bpy.context.view_layer.objects.active = ob; ob.select_set(True)

if preview:
    import palette
    for mt in MATS:
        c = palette.MATS.get(mt, palette.MATS['hull'])
        bm_ = bpy.data.materials.new(mt); bm_.use_nodes = True
        b = bm_.node_tree.nodes['Principled BSDF']
        col = [int(c['c'][i:i + 2], 16) / 255 for i in (1, 3, 5)]
        b.inputs['Base Color'].default_value = (*[x ** 2.2 for x in col], 1)
        b.inputs['Roughness'].default_value = c.get('r', 0.5); b.inputs['Metallic'].default_value = c.get('m', 0)
        if c.get('e'): b.inputs['Emission Color'].default_value = (*[x ** 2.2 for x in col], 1); b.inputs['Emission Strength'].default_value = 3
        me.materials.append(bm_)
    me.polygons.foreach_set('material_index', MI.tolist())
    sc.cycles.samples = 24; sc.cycles.use_denoising = True
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.4, 0.48, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5
    sun.rotation_euler = (0.8, 0.3, 0.6); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.clip_end = 1e5; cam.data.clip_start = 0.01; cam.data.lens = 60
    sc.render.resolution_x = sc.render.resolution_y = 640
    flat = V.reshape(-1, 3); c = (flat.min(0) + flat.max(0)) / 2; ext = np.ptp(flat, axis=0).max()
    for i, d in enumerate(cfg.get('views', [(0.6, 0.25, 1), (-0.7, 0.3, -1), (1, 0.05, 0.05)])):
        dv = Vector(to_bl(np.array(d, float))).normalized()
        cam.location = Vector(to_bl(c)) + dv * ext * 2.1
        cam.rotation_euler = (-dv).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{work}/{name}_{i}.png'; bpy.ops.render.render(write_still=True)
    sys.exit(0)

# ---------------------------------------------------------------- unwrap
me.uv_layers.new(name='uv')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(cfg.get('angle', 62)), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(V) * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
for p in np.unique(PI[U != 1]):
    sel = PI == p; c = uv[sel].reshape(-1, 2).mean(0); uv[sel] = c + (uv[sel] - c) * U[sel][0]
me.uv_layers[0].data.foreach_set('uv', uv.ravel())
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=cfg.get('margin', 4.0) / size, shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')
me.uv_layers[0].data.foreach_get('uv', uv.ravel())
log('unwrapped')

# ---------------------------------------------------------------- bake
shift = np.array([o['shift'] for o in objs])[OBJ][:, None, :]
LV = V - shift


def attr(nm, data):
    a = me.color_attributes.new(nm, 'FLOAT_COLOR', 'CORNER')
    d = np.ones((len(V) * 3, 4), np.float32); d[:, :3] = data.reshape(-1, 3); a.data.foreach_set('color', d.ravel())


attr('rp', LV); attr('rn', N); attr('id', np.repeat(np.column_stack([MI + 1, OBJ, G]), 3, 0))
if cfg.get('floor') is not None:
    ext = float(np.abs(V).max()) * 2
    fm = bpy.data.meshes.new('floor'); fm.from_pydata([(-ext, -ext, cfg['floor']), (ext, -ext, cfg['floor']), (ext, ext, cfg['floor']), (-ext, ext, cfg['floor'])], [], [(0, 1, 2, 3)])
    sc.collection.objects.link(bpy.data.objects.new('floor', fm))
mat = bpy.data.materials.new('bake'); mat.use_nodes = True; me.materials.append(mat)
nt = mat.node_tree; nt.nodes.clear()
o_ = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(em.outputs[0], o_.inputs[0])
img = bpy.data.images.new('b', size, size, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; nt.nodes.active = tex
sc.render.bake.margin = 0; sc.render.bake.use_clear = True
w = bpy.data.worlds.new('w'); sc.world = w


def grab():
    a = np.zeros(size * size * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(size, size, 4)[::-1].copy()


def bake(sock, samples):
    nt.links.new(sock, em.inputs[0]); sc.cycles.samples = samples; bpy.ops.object.bake(type='EMIT'); return grab()


res = {}
for k in ('id', 'rp', 'rn'):
    a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = k; res[k] = bake(a.outputs['Vector'], 1)[..., :3]
dist = cfg.get('ao', 0.5)
ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.samples = 12; ao.inputs['Distance'].default_value = dist
res['ao'] = bake(ao.outputs['AO'], cfg.get('aos', 6))[..., 0]
ao.inputs['Distance'].default_value = dist * 0.12
res['ao2'] = bake(ao.outputs['AO'], 4)[..., 0]
log('ao')
if cfg.get('bevel', 0.01):
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    bv = nt.nodes.new('ShaderNodeBevel'); bv.samples = 8; bv.inputs['Radius'].default_value = cfg.get('bevel', 0.01)
    dp = nt.nodes.new('ShaderNodeVectorMath'); dp.operation = 'DOT_PRODUCT'
    nt.links.new(bv.outputs[0], dp.inputs[0]); nt.links.new(geo.outputs['Normal'], dp.inputs[1])
    res['edge'] = bake(dp.outputs['Value'], 3)[..., 0]
    log('edge')
np.savez(f'{work}/{name}_g.npz', **res)

# skin weights
W = None
if 'rig' in cfg or any('rig' in o for o in objs):
    nb = len(cfg['rig']['bones'])
    flat = LV.reshape(-1, 3); W = np.zeros((len(flat), nb), np.float32)
    W[np.arange(len(flat)), np.repeat(BN, 3)] = 1
    pf = np.repeat(PI, 3)
    for p, f in skins.items():
        sel = pf == p
        if sel.any(): W[sel] = f(flat[sel])
    W = W.reshape(-1, 3, nb)

extra = {}
if cfg.get('lod'):
    # collapse a copy that keeps the atlas, per object and group
    out = {k: [] for k in ('LV', 'LN', 'LU', 'LG', 'LO', 'LW')}
    for oi in range(len(objs)):
        for g in np.unique(G[OBJ == oi]):
            sel = np.nonzero((OBJ == oi) & (G == g) & ~LD.astype(bool))[0]
            if not len(sel): continue
            o2, ok2 = make('lo', V[sel], N[sel], PI[sel]); sel = sel[ok2]; m2 = o2.data
            m2.uv_layers.new(name='uv'); m2.uv_layers[0].data.foreach_set('uv', uv[sel].ravel())
            if W is not None:
                co = np.zeros(len(m2.vertices) * 3, np.float32); m2.vertices.foreach_get('co', co)
                lv = np.zeros(len(sel) * 3, np.int32); m2.loops.foreach_get('vertex_index', lv)
                vw = np.zeros((len(m2.vertices), W.shape[2]), np.float32); vw[lv] = W[sel].reshape(-1, W.shape[2])
                for b in range(W.shape[2]):
                    vg = o2.vertex_groups.new(name=str(b))
                    for vi in np.nonzero(vw[:, b] > 0.01)[0]: vg.add([int(vi)], float(vw[vi, b]), 'REPLACE')
            md = o2.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, cfg['lod']); md.use_collapse_triangulate = True
            ev = o2.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles()
            n2 = len(ev.loop_triangles)
            co = np.zeros(len(ev.vertices) * 3, np.float32); ev.vertices.foreach_get('co', co)
            tl = np.zeros(n2 * 3, np.int32); ev.loop_triangles.foreach_get('loops', tl)
            tv = np.zeros(n2 * 3, np.int32); ev.loop_triangles.foreach_get('vertices', tv)
            cn = np.zeros(len(ev.loops) * 3, np.float32); ev.corner_normals.foreach_get('vector', cn)
            u2 = np.zeros(len(ev.loops) * 2, np.float32); ev.uv_layers[0].data.foreach_get('uv', u2)
            out['LV'].append(to_g(co.reshape(-1, 3)[tv]).reshape(-1, 3, 3) - np.array(objs[oi]['shift']))
            out['LN'].append(to_g(cn.reshape(-1, 3)[tl]).reshape(-1, 3, 3)); out['LU'].append(u2.reshape(-1, 2)[tl].reshape(-1, 3, 2))
            out['LG'].append(np.full(n2, g)); out['LO'].append(np.full(n2, oi))
            if W is not None:
                vw = np.zeros((len(ev.vertices), W.shape[2]), np.float32)
                for v in ev.vertices:
                    for gg in v.groups: vw[v.index, gg.group] = gg.weight
                out['LW'].append(vw[tv].reshape(-1, 3, W.shape[2]))
            bpy.data.objects.remove(o2)
    extra = {k: np.concatenate(v) for k, v in out.items() if v}
    log('lod', len(extra['LV']))
if W is not None: extra['W'] = W
np.savez(f'{work}/{name}_m.npz', V=LV, N=N, UV=uv, G=G, O=OBJ, MI=MI, **extra)
json.dump({'mats': MATS, 'objs': objs, 'cfg': {k: v for k, v in cfg.items() if k not in ('flip', 'gflip')}}, open(f'{work}/{name}.json', 'w'))
log('done')
