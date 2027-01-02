"""Hero props with their own baked PBR textures. Runs inside Blender.

Models are built with qb.Model and given skins with S('oak') or S('paint', col='#a03020'). `bake(name, ...)` unwraps
every model made since reset() into one atlas and bakes position, normal, grain flow, occlusion and edge buffers.
`scan(...)` adds a simplified CC0 scanned model that keeps its own textures. skin.py then paints the buffers and
writes assets/quest/hero/<name>.*.
"""
import bpy, bmesh, math, os, sys, json, subprocess, time, random, glob
import numpy as np
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qb, fetch
from qb import TAU, Model

WORK = os.environ.get('Q_WORK', '/tmp/qwork')
_skins, _scans = [], []
t0 = time.time()
def log(*a): print('##', round(time.time() - t0, 1), *a, flush=True)


_reset = qb.reset


def reset(seed=1):
    _reset(seed); qb.FLOW = True; _skins.clear(); _scans.clear()


qb.reset = reset  # so that `from qb import *` cannot shadow it


def S(name, **o):
    """Skin from the palette in skin.py, with overrides."""
    k = json.dumps({'skin': name, **o}, sort_keys=True)
    if k not in _skins: _skins.append(k)
    return ('skin', k, ())


def texel(part, k):
    """Give a part more or less of the atlas."""
    part.texel = k; return part


def flow(part, fn, span=0):
    """Grain coordinates in metres: fn(local position) -> (across, along). span closes a wrapped mapping."""
    part.flow = (fn, span); return part


def _tri_arrays(me):
    me.calc_loop_triangles(); nt = len(me.loop_triangles)
    co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
    tl = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tv = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    cn = np.zeros(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn)
    return co.reshape(-1, 3), tl, tv, cn.reshape(-1, 3)


def _part(m, p):
    """Triangles of one part: world positions, normals, flow, colour."""
    bm = p.bm
    if not bm.faces: return None
    bm.verts.index_update(); bm.normal_update()
    lay = bm.verts.layers.float_vector.get('flow')
    co = np.array([v.co[:] for v in bm.verts], np.float64)
    lo, hi = co.min(0), co.max(0); ext = hi - lo
    W = np.array(p.world); sc = np.linalg.norm(W[:3, :3], axis=0)
    col = np.array([p.paint(v.co) for v in bm.verts], np.float32) if p.paint else np.ones((len(co), 3), np.float32)
    span, F = 0., None
    if p.flow is not None:
        f, span = p.flow
        if callable(f): F = np.array([(*f(v.co), 0)[:3] for v in bm.verts], np.float64)
        elif len(f) == len(co): F = np.array(f, np.float64) * [sc[0], sc[0], 1]; span *= sc[0]
    elif lay is not None: F = np.array([v[lay][:] for v in bm.verts], np.float64)
    elif p.uv == 'cyl':
        rad = max(ext[0], ext[2]) / 2 * sc[0]; span = TAU * rad
        F = np.stack([(np.arctan2(co[:, 0], co[:, 2]) + math.pi) * rad, co[:, 1] * sc[1], np.zeros(len(co))], 1)
    cl = bm.verts.layers.float_vector.new('c'); fl = bm.verts.layers.float_vector.get('f') or bm.verts.layers.float_vector.new('f')
    cl = bm.verts.layers.float_vector['c']
    for i, v in enumerate(bm.verts):
        v[cl] = col[i]
        if F is not None: v[fl] = F[i]
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='BEAUTY')
    lim = math.radians(m.sharp)
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(math.pi) < lim
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    c2, tl, tv, cn = _tri_arrays(me)
    def att(n):
        a = np.zeros(len(c2) * 3, np.float32); me.attributes[n].data.foreach_get('vector', a); return a.reshape(-1, 3)
    C = att('c')[tv].reshape(-1, 3, 3); L = c2[tv].reshape(-1, 3, 3).astype(np.float64)
    if F is not None:
        G = att('f')[tv].reshape(-1, 3, 3).astype(np.float64)
        if span:
            u = G[..., 0]; wrap = np.ptp(u, 1) > span / 2
            G[..., 0] = np.where(wrap[:, None] & (u < span / 2), u + span, u)
    else:
        fn = np.cross(L[:, 1] - L[:, 0], L[:, 2] - L[:, 0]); ax = np.abs(fn).argmax(1)
        order = np.argsort(-ext * sc)  # grain runs along the longest axis
        G = np.zeros_like(L)
        for a in range(3):
            k = ax == a
            if not k.any(): continue
            along, across = [o for o in order if o != a]
            G[k, :, 0] = L[k][..., across] * sc[across]; G[k, :, 1] = L[k][..., along] * sc[along]
            if along != order[0]: G[k, :, 2] = (np.abs(fn[k][:, a]) / np.maximum(np.linalg.norm(fn[k], axis=1), 1e-20) > .95)[:, None] * 1.  # end grain
    bpy.data.meshes.remove(me)
    P = L @ W[:3, :3].T + W[:3, 3]
    N = cn.reshape(-1, 3, 3) @ np.linalg.inv(W[:3, :3])
    N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
    if np.linalg.det(W[:3, :3]) < 0: P, N, G, C = (a[:, ::-1] for a in (P, N, G, C))
    return P, N, G, C


def _mesh(name, P, N, key):
    flat = P.reshape(-1, 3)
    q = np.column_stack([np.round(flat * 20000).astype(np.int64), np.repeat(key, 3)])
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1, 3)
    ok = (inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])
    me = bpy.data.meshes.new(name); me.from_pydata(flat[first].tolist(), [], inv[ok].tolist()); me.update()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.normals_split_custom_set(N[ok].reshape(-1, 3).tolist())
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob, ok


def _select(ob):
    for o in bpy.context.scene.objects: o.select_set(False)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)


def _visible(P, floor):
    """Drop triangles buried inside other parts."""
    tree = BVHTree.FromPolygons(P.reshape(-1, 3).tolist(), np.arange(len(P) * 3).reshape(-1, 3).tolist())
    ext = float(np.ptp(P.reshape(-1, 3), axis=0).max()) * 2; eps = ext * 1e-4
    fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-20)
    D = np.random.default_rng(1).normal(size=(96, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    cen = P.mean(1); keep = np.zeros(len(P), bool)
    for i in range(len(P)):
        n = fn[i]; ds = D[D @ n > .15][:10]
        if floor: ds = ds[ds[:, 1] > -.05]
        ds = [V(n)] + [V(d) for d in ds]
        for pt in (cen[i], cen[i] * .25 + P[i, 0] * .75, cen[i] * .25 + P[i, 1] * .75, cen[i] * .25 + P[i, 2] * .75):
            o = V(pt + n * eps)
            if any(tree.ray_cast(o, d, ext)[0] is None for d in ds): keep[i] = True; break
    return keep


# ---------------------------------------------------------------- scanned models
def scan(name, asset, tris=3000, px=512, only=None, skip=None, s=1., fit=None, ry=0., rx=0., rz=0., origin='base', res='1k', meta=None, warp=None, **grade):
    """Add a scanned model. only/skip: substrings of node names. fit: height in metres, or (w, h, d) with None to keep proportion.
    origin: 'base' centres it on the ground, 'keep' leaves the source origin, or a point in source coordinates.
    grade: passed to skin.py (col, keep, gain, sat, moss, rough)."""
    path = fetch.model(asset, res); src = json.load(open(path)); base = os.path.dirname(path)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    obs = [o for o in new if o.type == 'MESH' and (not only or any(k in o.name for k in ([only] if isinstance(only, str) else only))) and not (skip and any(k in o.name for k in ([skip] if isinstance(skip, str) else skip)))]
    def img(t):
        if not t: return None
        return os.path.join(base, src['images'][src['textures'][t['index']]['source']]['uri'])
    mats = {}
    for mt in src['materials']:
        pb = mt.get('pbrMetallicRoughness', {})
        if mt.get('alphaMode') == 'BLEND' or 'baseColorTexture' not in pb: continue
        mats[mt['name']] = dict(d=img(pb['baseColorTexture']), n=img(mt.get('normalTexture')), arm=img(pb.get('metallicRoughnessTexture')), metal=pb.get('metallicFactor', 1), alpha=mt.get('alphaMode') == 'MASK')
    total = sum(len(o.data.polygons) for o in obs); ratio = min(1, tris / max(total, 1))
    out = []
    for o in obs:
        for md in list(o.modifiers): o.modifiers.remove(md)
        me = o.data.copy(); ob = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(ob)
        if ratio < .95:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
            md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = ratio; md.use_collapse_triangulate = True
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        co, tl, tv, cn = _tri_arrays(ev)
        uv = np.zeros(len(ev.loops) * 2, np.float32); ev.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[tl].reshape(-1, 3, 2)
        mi = np.zeros(len(ev.loop_triangles), np.int32); ev.loop_triangles.foreach_get('material_index', mi)
        W = np.array(o.matrix_world)
        P = co[tv].reshape(-1, 3, 3) @ W[:3, :3].T + W[:3, 3]; N = cn[tl].reshape(-1, 3, 3) @ np.linalg.inv(W[:3, :3])
        to_g = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
        P, N = to_g(P), to_g(N); uv[..., 1] = 1 - uv[..., 1]
        for i, slot in enumerate(ev.materials):
            nm = slot.name.split('.')[0] if slot else ''
            if nm in mats and (mi == i).any(): out.append((nm, P[mi == i], N[mi == i], uv[mi == i]))
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    for o in new: bpy.data.objects.remove(o)
    R = np.array(qb.T(ry=ry, rx=rx, rz=rz))[:3, :3]
    out = [(nm, P @ R.T, N @ R.T, uv) for nm, P, N, uv in out]
    A = np.concatenate([o[1] for o in out]).reshape(-1, 3); lo, hi = A.min(0), A.max(0); ext = hi - lo
    c = np.zeros(3) if origin == 'keep' else np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) if origin == 'base' else np.array(origin, float) @ R.T
    k = np.broadcast_to(np.asarray(s, float), 3).copy()
    if fit is not None:
        f = [None, fit, None] if np.isscalar(fit) else fit
        known = [a / e for a, e in zip(f, ext) if a]; k = np.array([a / e if a else np.mean(known) for a, e in zip(f, ext)])
    parts = []
    for nm, P, N, uv in out:
        P = (P - c) * k; N = N / k
        if warp: P = warp(P)
        N = N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
        parts.append(dict(key=f'{asset}/{nm}', P=P, N=N, UV=uv, src=mats[nm], px=px if len({o[0] for o in out}) == 1 else max(128, px // 2), grade=grade))
    _scans.append(dict(name=name, asset=asset, parts=parts, meta=meta or {}))
    log('scan', name, sum(len(p['P']) for p in parts), 'tris, size', np.round(ext * k, 2).tolist())
    return ext * k


# ---------------------------------------------------------------- baking
def bake(name, size=1024, ao=.5, bevel=.012, cull=True, angle=60, lod=.35, out=None, **cfg):
    """Unwrap and bake the authored models, then hand everything to skin.py."""
    os.makedirs(WORK, exist_ok=True)
    sc = bpy.context.scene; info = dict(name=name, size=size, objs=[], skins=[json.loads(k) for k in _skins], cfg={**cfg, 'lod': lod, 'out': out or size}, scans=[])
    arrs = {}
    models = [m for m in qb._models if m.parts]
    if models:
        cols = {k: [] for k in 'P N G C M O I T K'.split()}; off = 0.; pid = 0
        for oi, m in enumerate(models):
            got = []
            for p in m.parts:
                r = _part(m, p)
                if r is None: continue
                assert p.mat[0] == 'skin', f'{m.name}: part without a skin ({p.mat[0]})'
                n = len(r[0]); seed = random.random()
                got.append((*r, np.full(n, _skins.index(p.mat[1])), np.full(n, oi), np.full(n, pid), np.full(n, p.texel * m.meta.get('texel', 1.)), np.full(n, seed))); pid += 1
            g = [np.concatenate(a) for a in zip(*got)]
            P = g[0]; area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
            keep = area > 1e-10
            if cull and m.meta.get('cull', True): keep &= _visible(P, m.ground)
            g = [a[keep] for a in g]
            A = g[0].reshape(-1, 3); lo, hi = A.min(0), A.max(0)
            shift = np.array([off - lo[0], 0 if m.ground else 50 + ao * 4 - lo[1], 0]) if len(models) > 1 or not m.ground else np.zeros(3)
            off += hi[0] - lo[0] + ao * 3
            info['objs'].append(dict(name=m.name, shift=shift.tolist(), lo=lo.tolist(), hi=hi.tolist(), meta={k: v for k, v in m.meta.items() if k not in ('texel', 'cull')}))
            for k, a in zip(cols, g): cols[k].append(a)
        P, N, G, C, M, O, I, T, K = (np.concatenate(a) for a in cols.values())
        log(name, len(P), 'tris')
        shift = np.array([o['shift'] for o in info['objs']])[O][:, None]
        # Blender bakes in any frame; keep game coordinates and lay the floor in XZ.
        ob, ok = _mesh(name, P + shift, N, I)
        P, N, G, C, M, O, I, T, K, shift = (a[ok] for a in (P, N, G, C, M, O, I, T, K, shift))
        me = ob.data; _select(ob)
        me.uv_layers.new(name='uv')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0., area_weight=0., scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        uv = np.zeros(len(P) * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
        for i in np.unique(I[T != 1]):
            k = I == i; c = uv[k].reshape(-1, 2).mean(0); uv[k] = c + (uv[k] - c) * T[k][0]
        me.uv_layers[0].data.foreach_set('uv', uv.ravel())
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=cfg.get('margin', 5.) / size, shape_method=cfg.get('shape', 'CONVEX'))
        bpy.ops.object.mode_set(mode='OBJECT')
        me.uv_layers[0].data.foreach_get('uv', uv.ravel())
        log('unwrapped')

        def attr(n, d):
            a = me.color_attributes.new(n, 'FLOAT_COLOR', 'CORNER'); b = np.ones((len(P) * 3, 4), np.float32); b[:, :3] = d.reshape(-1, 3); a.data.foreach_set('color', b.ravel())
        B = 500.  # emission cannot carry negative values
        attr('rp', P + B); attr('rn', N + 1); attr('rf', G + B); attr('rc', C); attr('id', np.repeat(np.column_stack([M + 1, O, K]), 3, 0))
        e = 2000.; fm = bpy.data.meshes.new('floor'); fm.from_pydata([(-e, 0, -e), (-e, 0, e), (e, 0, e), (e, 0, -e)], [], [(0, 1, 2, 3)])
        sc.collection.objects.link(bpy.data.objects.new('floor', fm))
        sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = bpy.data.worlds.new('w')
        mat = bpy.data.materials.new('bake'); mat.use_nodes = True; me.materials.append(mat)
        nt = mat.node_tree; nt.nodes.clear()
        o_ = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(em.outputs[0], o_.inputs[0])
        im = bpy.data.images.new('b', size, size, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im; nt.nodes.active = tx
        sc.render.bake.margin = 0; sc.render.bake.use_clear = True
        def run(sock, n):
            nt.links.new(sock, em.inputs[0]); sc.cycles.samples = n; bpy.ops.object.bake(type='EMIT')
            a = np.zeros(size * size * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(size, size, 4)[::-1, :, :3].copy()
        for k, bias in (('id', 0), ('rp', B), ('rn', 1), ('rf', B), ('rc', 0)):
            a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = k; arrs[k] = run(a.outputs['Vector'], 1) - np.float32(bias)
        log('buffers')
        occ = nt.nodes.new('ShaderNodeAmbientOcclusion'); occ.samples = 16; occ.inputs['Distance'].default_value = ao
        arrs['ao'] = run(occ.outputs['AO'], cfg.get('aos', 6))[..., 0]
        occ.inputs['Distance'].default_value = ao * .15
        arrs['cav'] = run(occ.outputs['AO'], 4)[..., 0]
        log('occlusion')
        if bevel:
            geo = nt.nodes.new('ShaderNodeNewGeometry'); bv = nt.nodes.new('ShaderNodeBevel'); bv.samples = 8; bv.inputs['Radius'].default_value = bevel
            dp = nt.nodes.new('ShaderNodeVectorMath'); dp.operation = 'DOT_PRODUCT'
            nt.links.new(bv.outputs[0], dp.inputs[0]); nt.links.new(geo.outputs['Normal'], dp.inputs[1])
            arrs['edge'] = run(dp.outputs['Value'], 3)[..., 0]
            log('edges')
        uv[..., 1] = 1 - uv[..., 1]
        arrs.update(P=P.astype(np.float32), N=N.astype(np.float32), UV=uv, O=O)
    i = 0
    for s in _scans:
        for p in s['parts']:
            for k in ('P', 'N', 'UV'): arrs[f's{i}{k}'] = p[k].astype(np.float32)
            info['scans'].append(dict(i=i, name=s['name'], asset=s['asset'], meta=s['meta'], key=p['key'], src=p['src'], px=p['px'], grade=p['grade'])); i += 1
    np.savez(f'{WORK}/{name}.npz', **arrs); json.dump(info, open(f'{WORK}/{name}.json', 'w'))
    log('baked')
    subprocess.run(['python3', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skin.py'), name], check=True, env={**os.environ, 'PYTHONPATH': os.environ.get('Q_PY', '/tmp/py')})
