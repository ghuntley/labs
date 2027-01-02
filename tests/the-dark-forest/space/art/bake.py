# blender -b --python bake.py -- <model> <workdir> [size] [preview]
# Builds a model from ships.py or craft.py, unwraps it in Blender and bakes the geometry
# buffers (position, normal, material, occlusion, edges) that paint.py textures.
# Adapted from tests/xwing/art/bake.py.
import sys, os, math, json, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.environ.get('DF_BPY', '/tmp/df/bpy'))
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import kit

args = sys.argv[sys.argv.index('--') + 1:]
name, work = args[0], args[1]
size = int(args[2]) if len(args) > 2 else 2048
mode = args[3] if len(args) > 3 else 'bake'
os.makedirs(work, exist_ok=True)
for modname in ('ships', 'craft', 'wrecks'):
    if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), modname + '.py')):
        mod = importlib.import_module(modname)
        if name in mod.REG: break
fn, cfg = mod.REG[name]
t0 = time.time()
log = lambda *a: print('##', name, round(time.time() - t0, 1), *a, flush=True)
model = fn()

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THREADS', 4))

MATS = sorted({mt for p in model.parts for mt in p.mat})
V, N, MI, G, U, PI, L = [], [], [], [], [], [], []
first, count, TW = {}, 0, []
for pi, p in enumerate(model.parts):
    src = getattr(p, 'src', None)
    if src is not None and id(src) in first:
        k, c = first[id(src)]; TW.append((k, c, p.xf)); continue
    t, n, fid = kit.triangulate(p)
    if not len(t): continue
    first[id(p)] = (count, len(t)); count += len(t)
    V.append(p.v[t]); N.append(n)
    MI += [MATS.index(p.mat[i]) for i in fid]; G += [p.group] * len(t); U += [p.uvs] * len(t); PI += [pi] * len(t); L += [p.lod] * len(t)
V, N = np.concatenate(V), np.concatenate(N)
MI, G, U, PI, L = map(np.array, (MI, G, U, PI, L))
log('tris', len(V), 'twins', sum(c for _, c, _ in TW))


def xf(X, M, w=1):
    Y = X.reshape(-1, 3) @ M[:, :3].T + M[:, 3] * w
    Y = Y.reshape(X.shape)
    return Y[:, [0, 2, 1]] if np.linalg.det(M[:, :3]) < 0 else Y


remap = np.arange(len(V))


def twins(A, w=1):
    return np.concatenate([xf(A[remap[k:k + c][remap[k:k + c] >= 0]], M, w) for k, c, M in TW]) if TW else np.zeros((0, 3, A.shape[-1]))


if cfg.get('cull', True) and mode != 'preview':
    allv = np.concatenate([V, twins(V)])
    tree = BVHTree.FromPolygons(allv.reshape(-1, 3).tolist(), np.arange(len(allv) * 3).reshape(-1, 3).tolist())
    ext = float(np.abs(allv).max()) * 3
    D = np.random.default_rng(0).normal(size=(64, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    fn_ = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); fn_ /= np.maximum(np.linalg.norm(fn_, axis=1, keepdims=True), 1e-12)
    eps = ext * 2e-4; vis = np.zeros(len(V), bool); cen = V.mean(1)
    for i in range(len(V)):
        n = fn_[i]; ds = [Vector(n)] + [Vector(d) for d in D[D @ n > 0.15][:10]]
        pts = [cen[i]] + [cen[i] * 0.2 + V[i, k] * 0.8 for k in range(3)]
        hit = False
        for j, pt in enumerate(pts):
            o = Vector(pt + n * eps)
            for d in (ds if j == 0 else ds[:5]):
                if tree.ray_cast(o, d, ext)[0] is None: hit = True; break
            if hit: break
        vis[i] = hit
    remap = np.where(vis, np.cumsum(vis) - 1, -1)
    V, N, MI, G, U, PI, L = [a[vis] for a in (V, N, MI, G, U, PI, L)]
    log('visible', len(V))

to_bl = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)
back = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)


def make_mesh(nm, V, N, PI):
    flat = V.reshape(-1, 3); pid = np.repeat(PI, 3)
    key = np.column_stack([np.round(flat * 4000).astype(np.int64), pid])
    _, fst, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    me = bpy.data.meshes.new(nm); me.from_pydata(to_bl(flat[fst]).tolist(), [], inv.reshape(-1, 3).tolist()); me.update()
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.normals_split_custom_set(to_bl(N.reshape(-1, 3)).tolist())
    ob = bpy.data.objects.new(nm, me); sc.collection.objects.link(ob)
    return ob


ob = make_mesh(name, V, N, PI); me = ob.data
assert len(me.polygons) == len(V), (len(me.polygons), len(V))
TV = twins(V)
occ = make_mesh('occ', TV, twins(N, 0), np.zeros(len(TV), int)) if len(TV) else None

if mode == 'preview':
    import zlib
    cols = {'mirror': (.8, .8, .82), 'hull': (.5, .5, .5), 'grey': (.25, .25, .26), 'dark': (.06, .06, .07), 'steel': (.3, .3, .32), 'glow': (.3, .5, 1), 'ports': (.9, .6, .3), 'rad': (.4, .1, .05)}
    for mt in MATS:
        m_ = bpy.data.materials.new(mt); h = zlib.crc32(mt.encode())
        m_.diffuse_color = (*cols.get(mt, ((h & 255) / 255, (h >> 8 & 255) / 255, (h >> 16 & 255) / 255)), 1); me.materials.append(m_)
        if occ: occ.data.materials.append(m_)
    me.polygons.foreach_set('material_index', MI.tolist())
    if occ: occ.data.polygons.foreach_set('material_index', np.concatenate([MI[k:k + c] for k, c, _ in TW]).tolist())
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sh.show_shadows = True
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.clip_end = 100000; cam.data.lens = 50
    sc.render.resolution_x, sc.render.resolution_y = 800, 500
    allv = np.concatenate([V, TV]).reshape(-1, 3); c = (allv.min(0) + allv.max(0)) / 2; ext = np.ptp(allv, 0).max() / 2
    for i, d in enumerate(cfg.get('views', [(0.8, 0.4, 0.7), (-0.7, 0.35, -0.8), (1, 0.02, 0), (0.01, 1, 0.05)])):
        d = Vector(to_bl(np.array(d, float))).normalized(); C = Vector(to_bl(c))
        cam.location = C + d * ext * cfg.get('dist', 3.6); cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{work}/{name}_{i}.png'; bpy.ops.render.render(write_still=True)
    sys.exit(0)


def attr(nm, data):
    a = me.color_attributes.new(nm, 'FLOAT_COLOR', 'CORNER')
    d = np.ones((len(V) * 3, 4), np.float32); d[:, :3] = data.reshape(-1, 3); a.data.foreach_set('color', d.ravel())


attr('rp', V); attr('rn', N); attr('id', np.repeat(np.column_stack([MI + 1, G, U]), 3, 0))
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
me.uv_layers.new(name='uv')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(cfg.get('angle', 60)), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')


def getuv(m):
    a = np.zeros(len(m.loops) * 2, np.float32); m.uv_layers[0].data.foreach_get('uv', a); return a.reshape(-1, 3, 2)


uv = getuv(me)
for pi in np.unique(PI[U != 1]):
    sel = PI == pi; c = uv[sel].reshape(-1, 2).mean(0); uv[sel] = c + (uv[sel] - c) * U[sel][0]
me.uv_layers[0].data.foreach_set('uv', uv.ravel())
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=cfg.get('margin', 3.0) / size, shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')
uv = getuv(me)
log('unwrapped')

mat = bpy.data.materials.new('bake'); mat.use_nodes = True; me.materials.append(mat)
nt = mat.node_tree; nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(em.outputs[0], out.inputs[0])
img = bpy.data.images.new('b', size, size, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; nt.nodes.active = tex
sc.render.bake.margin = 0; sc.render.bake.use_clear = True


def grab():
    a = np.zeros(size * size * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(size, size, 4)


def bake(sock, samples):
    nt.links.new(sock, em.inputs[0]); sc.cycles.samples = samples; bpy.ops.object.bake(type='EMIT'); return grab()


def bake_attr(nm):
    a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = nm; return bake(a.outputs['Vector'], 1)


res = {'id': bake_attr('id'), 'pos': bake_attr('rp')[..., :3], 'nrm': bake_attr('rn')[..., :3]}
ext = float(np.ptp(V.reshape(-1, 3), 0).max())
sc.world = bpy.data.worlds.new('w')
ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.samples = 16; ao.inputs['Distance'].default_value = cfg.get('ao', ext * 0.12)
res['ao'] = bake(ao.outputs['AO'], cfg.get('aos', 4))[..., 0]
ao.inputs['Distance'].default_value = cfg.get('ao', ext * 0.12) * 0.15
res['ao2'] = bake(ao.outputs['AO'], 3)[..., 0]
log('ao')
geo = nt.nodes.new('ShaderNodeNewGeometry')
bv = nt.nodes.new('ShaderNodeBevel'); bv.samples = 8; bv.inputs['Radius'].default_value = cfg.get('bevel', ext * 0.004)
dp = nt.nodes.new('ShaderNodeVectorMath'); dp.operation = 'DOT_PRODUCT'
nt.links.new(bv.outputs[0], dp.inputs[0]); nt.links.new(geo.outputs['True Normal'], dp.inputs[1])
res['edge'] = bake(dp.outputs['Value'], 3)[..., 0]
log('edge')
np.savez(os.path.join(work, name + '_g.npz'), **res)


def full(A, w=1): return np.concatenate([A, twins(A, w)])


def twin_uv():
    o = [uv]
    for k, c, M in TW:
        q = uv[remap[k:k + c][remap[k:k + c] >= 0]]; o.append(q[:, [0, 2, 1]] if np.linalg.det(M[:, :3]) < 0 else q)
    return np.concatenate(o)


out_m = dict(V=full(V), N=full(N, 0), UV=twin_uv())
out_m['G'] = np.concatenate([G] + [G[remap[k:k + c][remap[k:k + c] >= 0]] for k, c, _ in TW])
out_m['MI'] = np.concatenate([MI] + [MI[remap[k:k + c][remap[k:k + c] >= 0]] for k, c, _ in TW])


def decimate(idx, target):
    """Collapse a subset, keeping uv seams. Returns the subset's own triangles."""
    o2 = make_mesh('lo', V[idx], N[idx], PI[idx]); m2 = o2.data
    m2.uv_layers.new(name='uv'); m2.uv_layers[0].data.foreach_set('uv', uv[idx].ravel())
    md = o2.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, target / len(idx)); md.use_collapse_triangulate = True
    ev = o2.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles()
    co = np.zeros(len(ev.vertices) * 3, np.float32); ev.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    nt_ = len(ev.loop_triangles); tl = np.zeros(nt_ * 3, np.int32); ev.loop_triangles.foreach_get('loops', tl)
    tv = np.zeros(nt_ * 3, np.int32); ev.loop_triangles.foreach_get('vertices', tv)
    cn = np.zeros(len(ev.loops) * 3, np.float32); ev.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    u2 = getuv(m2).reshape(-1, 2)
    r = (back(co[tv]).reshape(-1, 3, 3), back(cn[tl]).reshape(-1, 3, 3), u2[tl].reshape(-1, 3, 2))
    bpy.data.objects.remove(o2); return r


share = len(V) / len(out_m['V'])
for tag, target, keep in (('M', cfg.get('mid'), L < 1), ('F', cfg.get('far'), L < 1)):
    if not target: continue
    if tag == 'F':
        # only the larger parts survive at a distance
        size_of = {}
        for pi in np.unique(PI): size_of[pi] = np.ptp(V[PI == pi].reshape(-1, 3), 0).max()
        keep = keep & np.array([size_of[pi] > ext * cfg.get('farmin', 0.08) for pi in PI])
    idx = np.nonzero(keep)[0]
    owner = np.full(len(V), -1); groups = {}
    for k, c, M in TW:
        sel = remap[k:k + c]; sel = sel[sel >= 0]; owner[sel] = k; groups.setdefault(k, []).append(M)
    LV, LN, LU = [], [], []
    for o in np.unique(owner[idx]):
        sel = idx[owner[idx] == o]
        a, b, c = decimate(sel, max(12, target * share * len(sel) / len(idx)))
        LV.append(a); LN.append(b); LU.append(c)
        for M in groups.get(o, []):
            LV.append(xf(a, M)); LN.append(xf(b, M, 0)); LU.append(c[:, [0, 2, 1]] if np.linalg.det(M[:, :3]) < 0 else c)
    out_m[tag + 'V'], out_m[tag + 'N'], out_m[tag + 'U'] = map(np.concatenate, (LV, LN, LU))
    log(tag, len(out_m[tag + 'V']))
np.savez(os.path.join(work, name + '_m.npz'), **out_m)
json.dump({'mats': MATS, 'marks': model.marks, 'meta': getattr(model, 'meta', {})}, open(os.path.join(work, name + '.json'), 'w'))
log('done')
