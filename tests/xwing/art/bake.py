# blender -b --python bake.py -- <model> <workdir> [size] [preview]
# Unwraps a kit model and bakes the geometry buffers that paint.py textures.
import sys, os, math, json, importlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
import kit

args = sys.argv[sys.argv.index('--') + 1:]
name, work = args[0], args[1]
size = int(args[2]) if len(args) > 2 else 2048
mode = args[3] if len(args) > 3 else 'bake'
os.makedirs(work, exist_ok=True)
mod = importlib.import_module(name)
model = mod.build(1.0)
cfg = getattr(mod, 'BAKE', {})

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.render.threads_mode = 'FIXED'; sc.render.threads = 4

MATS = sorted({mt for p in model.parts for mt in p.mat})

def pose(v, g):
    if hasattr(mod, 'pose'): return mod.pose(v, g)
    if g == 0: return v
    hx, hy = model.marks['hinge']; a = math.radians(model.marks['open'])
    sx = 1 if g <= 2 else -1; sy = 1 if g in (1, 3) else -1
    R = kit.rot('z', math.degrees(a) * sx * sy); o = np.array([hx * sx, hy, 0])
    return (v - o) @ R.T + o

def pose_n(n, g):
    if g == 0: return n
    o = pose(np.zeros((1, 3)), g)
    return pose(n.reshape(-1, 3), g) - o

def assemble(model):
    V, N, RV, RN, MI, G, U, PI, TW = [], [], [], [], [], [], [], [], []
    first = {}; count = 0
    share = cfg.get('share', True)
    for pi, p in enumerate(model.parts):
        if share and p.twin is not None and id(p.twin) in first and (p.twin.group != p.group or cfg.get("share0")):
            k, c = first[id(p.twin)]; TW.append((k, c, p.group)); continue
        t, n, fid = kit.triangulate(p)
        if not len(t): continue
        first[id(p)] = (count, len(t)); count += len(t)
        rv = p.v[t]
        V.append(pose(rv.reshape(-1, 3), p.group).reshape(-1, 3, 3)); N.append(pose_n(n, p.group).reshape(-1, 3, 3))
        RV.append(rv); RN.append(n)
        MI += [MATS.index(p.mat[i]) for i in fid]; G += [p.group] * len(t); U += [p.uvs] * len(t); PI += [pi] * len(t)
    return [np.concatenate(a) for a in (V, N, RV, RN)] + [np.array(a) for a in (MI, G, U, PI)] + [TW]

def twins(RV, RN, UV, G, TW, remap):
    """Mirrored copies that reuse their source's texels."""
    oV, oN, oU, oG = [RV], [RN], [UV], [G]
    for k, c, g in TW:
        sel = remap[k:k + c]; sel = sel[sel >= 0]
        fl = [0, 2, 1]; mx = np.array([-1, 1, 1])
        oV.append(RV[sel][:, fl] * mx); oN.append(RN[sel][:, fl] * mx); oU.append(UV[sel][:, fl]); oG.append(np.full(len(sel), g))
    return [np.concatenate(a) for a in (oV, oN, oU, oG)]

t0 = time.time()
V, N, RV, RN, MI, G, U, PI, TW = assemble(model)
print('tris', len(V), 'assembled in', round(time.time() - t0, 1))

def twin_posed():
    out = []
    for k, c, g in TW:
        src = np.nonzero((remap[k:k + c]) >= 0)[0]
        sel = remap[k:k + c][src]
        out.append(pose((RV[sel] * np.array([-1, 1, 1])).reshape(-1, 3), g).reshape(-1, 3, 3)[:, [0, 2, 1]])
    return np.concatenate(out) if out else np.zeros((0, 3, 3))

remap = np.arange(len(V))
if mode != 'preview' and cfg.get('cull', True):
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    allv = np.concatenate([V, twin_posed()])
    tree = BVHTree.FromPolygons(allv.reshape(-1, 3).tolist(), np.arange(len(allv) * 3).reshape(-1, 3).tolist())
    ext = float(np.abs(allv).max()) * 3
    rng = np.random.default_rng(0)
    D = rng.normal(size=(48, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    fn = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    eps = ext * 2e-4
    vis = np.zeros(len(V), bool)
    cen = V.mean(1)
    for i in range(len(V)):
        n = fn[i]; ds = D[D @ n > 0.15][:10]
        ds = [Vector(n)] + [Vector(d) for d in ds]
        pts = [cen[i]] + [cen[i] * 0.25 + V[i, k] * 0.75 for k in range(3)]
        hit = False
        for j, pt in enumerate(pts):
            o = Vector(pt + n * eps)
            for d in (ds if j == 0 else ds[:5]):
                if tree.ray_cast(o, d, ext)[0] is None: hit = True; break
            if hit: break
        vis[i] = hit
    remap = np.where(vis, np.cumsum(vis) - 1, -1)
    V, N, RV, RN, MI, G, U, PI = [a[vis] for a in (V, N, RV, RN, MI, G, U, PI)]
    print('visible tris', len(V), round(time.time() - t0, 1))

def to_bl(a):  # game -> blender
    return np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)

def make_mesh(nm, V, N, PI):
    # weld within each part so islands stay connected
    flat = V.reshape(-1, 3); pid = np.repeat(PI, 3)
    key = np.column_stack([np.round(flat * 4000).astype(np.int64), pid])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1, 3)
    me = bpy.data.meshes.new(nm)
    me.from_pydata(to_bl(flat[first]).tolist(), [], inv.tolist())
    me.update()
    for poly in me.polygons: poly.use_smooth = True
    me.normals_split_custom_set(to_bl(N.reshape(-1, 3)).tolist())
    ob = bpy.data.objects.new(nm, me); sc.collection.objects.link(ob)
    return ob

ob = make_mesh(name, V, N, PI)
me = ob.data
assert len(me.polygons) == len(V), (len(me.polygons), len(V))

def attr(nm, data):
    a = me.color_attributes.new(nm, 'FLOAT_COLOR', 'CORNER')
    d = np.ones((len(V) * 3, 4), np.float32); d[:, :3] = data.reshape(-1, 3)
    a.data.foreach_set('color', d.ravel())
attr('rp', RV); attr('rn', RN)
attr('id', np.repeat(np.column_stack([MI + 1, G, U]), 3, 0))

bpy.context.view_layer.objects.active = ob; ob.select_set(True)

def preview(path, views):
    sc.cycles.samples = 16; sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.25, 0.28, 0.32, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4
    sun.rotation_euler = (0.7, 0.2, 2.4); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.clip_end = 100000; cam.data.lens = 50
    sc.render.resolution_x, sc.render.resolution_y = 800, 560
    from mathutils import Vector
    ext = np.abs(V.reshape(-1, 3)).max()
    for i, d in enumerate(views):
        d = Vector(to_bl(np.array(d, float))).normalized()
        cam.location = d * ext * cfg.get('dist', 3.3)
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{path}_{i}.png'; bpy.ops.render.render(write_still=True)

TV = twin_posed()
if len(TV):
    occ = make_mesh('occ', TV, np.zeros_like(TV) + np.array([0, 1, 0]), np.zeros(len(TV), int))

if mode == 'preview':
    cols = {'hull': (.7, .7, .68), 'grey': (.4, .4, .4), 'dark': (.1, .1, .1), 'steel': (.3, .3, .32), 'glass': (.02, .03, .05), 'black': (.02, .02, .02), 'glow': (1, .2, .4), 'inner': (.25, .25, .25), 'burnt': (.2, .18, .2)}
    for mt in MATS:
        bm_ = bpy.data.materials.new(mt); bm_.use_nodes = True
        bm_.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*cols.get(mt, (.5, .3, .2)), 1)
        me.materials.append(bm_)
    me.polygons.foreach_set('material_index', MI.tolist())
    preview(os.path.join(work, name), cfg.get('views', [(-0.5, 0.45, 1), (0.7, 0.5, -1), (1, 0.05, 0), (0.01, 1, 0.05)]))
    sys.exit(0)

# ---------------------------------------------------------------- unwrap
me.uv_layers.new(name='uv')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(cfg.get('angle', 60)), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(V) * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
# shrink greeble islands about their part centre
for pi in np.unique(PI[U < 1]):
    sel = PI == pi; c = uv[sel].reshape(-1, 2).mean(0)
    uv[sel] = c + (uv[sel] - c) * U[sel][0]
me.uv_layers[0].data.foreach_set('uv', uv.ravel())
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=cfg.get('margin', 3.0) / size, shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(V) * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
print('unwrapped', round(time.time() - t0, 1))

# ---------------------------------------------------------------- bake
mat = bpy.data.materials.new('bake'); mat.use_nodes = True; me.materials.append(mat)
nt = mat.node_tree; nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(em.outputs[0], out.inputs[0])
img = bpy.data.images.new('b', size, size, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; nt.nodes.active = tex
sc.render.bake.margin = 0; sc.render.bake.use_clear = True

def grab():
    a = np.zeros(size * size * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(size, size, 4)

def bake_attr(nm):
    a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = nm
    nt.links.new(a.outputs['Vector'], em.inputs[0]); sc.cycles.samples = 1
    bpy.ops.object.bake(type='EMIT'); return grab()

res = {}
res['id'] = bake_attr('id')
res['pos'] = bake_attr('rp')[..., :3]
res['nrm'] = bake_attr('rn')[..., :3]
print('attrs', round(time.time() - t0, 1))

geo = nt.nodes.new('ShaderNodeNewGeometry')
# ambient occlusion
w = bpy.data.worlds.new('w'); sc.world = w
ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.samples = 16; ao.inputs['Distance'].default_value = cfg.get('ao', 1.2)
nt.links.new(ao.outputs['AO'], em.inputs[0]); sc.cycles.samples = cfg.get('aos', 6)
bpy.ops.object.bake(type='EMIT'); res['ao'] = grab()[..., 0]
ao.inputs['Distance'].default_value = cfg.get('ao', 1.2) * 0.15
bpy.ops.object.bake(type='EMIT'); res['ao2'] = grab()[..., 0]
print('ao', round(time.time() - t0, 1))
# convex edges: bevel normal deviation, minus concave (inside AO)
bv = nt.nodes.new('ShaderNodeBevel'); bv.samples = 8; bv.inputs['Radius'].default_value = cfg.get('bevel', 0.05)
dp = nt.nodes.new('ShaderNodeVectorMath'); dp.operation = 'DOT_PRODUCT'
nt.links.new(bv.outputs[0], dp.inputs[0]); nt.links.new(geo.outputs['True Normal'], dp.inputs[1])
nt.links.new(dp.outputs['Value'], em.inputs[0]); sc.cycles.samples = 4
bpy.ops.object.bake(type='EMIT'); res['edge'] = grab()[..., 0]
print('edge', round(time.time() - t0, 1))
np.savez(os.path.join(work, name + '_g.npz'), **res)

# ---------------------------------------------------------------- low detail
lo = None
ratio = cfg.get('lod', 0.25)
if ratio:
    # drop tiny greebles, then collapse
    keep = np.array([not model.parts[i].lod for i in PI])
    idx = np.nonzero(keep)[0]
    lob = make_mesh('lo', V[idx], N[idx], PI[idx])
    lme = lob.data; lme.uv_layers.new(name='uv'); lme.uv_layers[0].data.foreach_set('uv', uv[idx].ravel())
    ga = lme.attributes.new('g', 'INT', 'FACE'); ga.data.foreach_set('value', G[idx].tolist())
    for g in np.unique(G):
        vg = lob.vertex_groups.new(name=str(g))
    # split per group so decimation keeps groups apart
    bpy.data.objects.remove(lob)
    LV, LN, LU, LG = [], [], [], []
    twin_of = {}
    for k, c, g in TW:
        sel = remap[k:k + c]; sel = sel[sel >= 0]
        if len(sel): twin_of[int(G[sel[0]])] = g
    for g in np.unique(G):
        sel = idx[G[idx] == g]
        o2 = make_mesh('lo', RV[sel], RN[sel], PI[sel]); m2 = o2.data
        m2.uv_layers.new(name='uv'); m2.uv_layers[0].data.foreach_set('uv', uv[sel].ravel())
        md = o2.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, ratio * len(V) / len(idx)); md.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); ev = o2.evaluated_get(dg).to_mesh()
        ev.calc_loop_triangles()
        nv = len(ev.vertices); co = np.zeros(nv * 3, np.float32); ev.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        nt_ = len(ev.loop_triangles); tl = np.zeros(nt_ * 3, np.int32); ev.loop_triangles.foreach_get('loops', tl)
        tv = np.zeros(nt_ * 3, np.int32); ev.loop_triangles.foreach_get('vertices', tv)
        cn = np.zeros(len(ev.loops) * 3, np.float32); ev.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
        u2 = np.zeros(len(ev.loops) * 2, np.float32); ev.uv_layers[0].data.foreach_get('uv', u2); u2 = u2.reshape(-1, 2)
        back = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
        a_, b_, c_ = back(co[tv]).reshape(-1, 3, 3), back(cn[tl]).reshape(-1, 3, 3), u2[tl].reshape(-1, 3, 2)
        LV.append(a_); LN.append(b_); LU.append(c_); LG += [g] * nt_
        if int(g) in twin_of:
            fl = [0, 2, 1]; mx = np.array([-1, 1, 1], np.float32)
            LV.append(a_[:, fl] * mx); LN.append(b_[:, fl] * mx); LU.append(c_[:, fl]); LG += [twin_of[int(g)]] * nt_
    lo = dict(LV=np.concatenate(LV), LN=np.concatenate(LN), LU=np.concatenate(LU), LG=np.array(LG))
    print('lod tris', len(lo['LV']))

FV, FN, FU, FG = twins(RV, RN, uv, G, TW, remap)
np.savez(os.path.join(work, name + '_m.npz'), V=FV, N=FN, UV=FU, G=FG, **(lo or {}))
json.dump({'mats': MATS, 'marks': model.marks}, open(os.path.join(work, name + '.json'), 'w'))
print('done', round(time.time() - t0, 1))
