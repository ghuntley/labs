"""Organic modelling: distance-field sculpting, skin weights, UV unwrapping and texture baking in Blender."""
import math, io, os, json
import numpy as np
from kit import *
from scipy import ndimage
from scipy.spatial import cKDTree


def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


def R3(x=0, y=0, z=0): return rotY(math.radians(y)) @ rotX(math.radians(x)) @ rotZ(math.radians(z))


class Sculpt:
    def __init__(s): s.ops = []

    def _add(s, f, lo, hi, k, bone, sub, tag):
        s.ops.append(dict(f=f, lo=np.asarray(lo, float), hi=np.asarray(hi, float), k=k, bone=bone, sub=sub, tag=tag)); return s

    def ball(s, c, r, k=.04, bone=None, rot=None, sub=False, tag=None):
        c = V(c); r = np.broadcast_to(np.asarray(r, float), 3).copy(); R = np.eye(3) if rot is None else np.asarray(rot)
        def f(p):
            q = (p - c) @ R; k0 = np.sqrt(((q / r) ** 2).sum(-1)); k1 = np.sqrt(((q / (r * r)) ** 2).sum(-1))
            return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
        e = np.abs(R) @ r; return s._add(f, c - e, c + e, k, bone, sub, tag)

    def limb(s, a, b, ra, rb, k=.04, bone=None, sub=False, tag=None, flat=None):
        """Tapered capsule. flat=(axis, scale<1) squashes the cross-section."""
        a, b = V(a), V(b); ba = b - a; L2 = ba @ ba
        if flat is not None: ax, sc = nrm(flat[0]), flat[1]
        def f(p):
            q = p - a; h = np.clip((q @ ba) / L2, 0, 1); d = q - h[..., None] * ba
            if flat is not None:
                e = (d @ ax)[..., None] * ax; d = d + e * (1 / sc - 1); return (np.sqrt((d ** 2).sum(-1)) - (ra + (rb - ra) * h)) * (.5 + .5 * sc)
            return np.sqrt((d ** 2).sum(-1)) - (ra + (rb - ra) * h)
        e = max(ra, rb); return s._add(f, np.minimum(a, b) - e, np.maximum(a, b) + e, k, bone, sub, tag)

    def chain(s, pts, radii, k=.03, bones=None, tag=None, n=0, **kw):
        pts = np.asarray(pts, float); radii = np.asarray(radii, float)
        if n:
            Q = spline(np.c_[pts, radii], n); idx = np.minimum(np.arange(len(Q) - 1) // n, len(pts) - 2); pts, radii = Q[:, :3], Q[:, 3]
        else: idx = np.arange(len(pts) - 1)
        for i in range(len(pts) - 1):
            bn = bones[min(idx[i], len(bones) - 1)] if isinstance(bones, (list, tuple)) else bones
            s.limb(pts[i], pts[i + 1], radii[i], radii[i + 1], k, bn, tag=tag, **kw)
        return s

    def box(s, c, h, r=.01, k=.02, bone=None, rot=None, sub=False, tag=None):
        c, h = V(c), V(h); R = np.eye(3) if rot is None else np.asarray(rot)
        def f(p):
            q = np.abs((p - c) @ R) - (h - r); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
        e = np.abs(R) @ h; return s._add(f, c - e, c + e, k, bone, sub, tag)

    def fn(s, f, lo, hi, k=.02, bone=None, sub=False, tag=None): return s._add(f, lo, hi, k, bone, sub, tag)

    def sym(s, fn):
        for sg, sd in ((1, 'L'), (-1, 'R')): fn(sg, sd)
        return s

    def field(s, p):
        d = np.full(p.shape[:-1], 1e3)
        for o in s.ops:
            e = o['f'](p); d = -smin(-d, e, o['k']) if o['sub'] else smin(d, e, o['k'])
        return d

    def grad(s, p, e=1e-3):
        return nrm(np.stack([s.field(p + o) - s.field(p - o) for o in np.eye(3) * e], -1))

    def mesh(s, cell, disp=None, lo=None, hi=None):
        from skimage import measure
        pad = cell * 4 + .01
        lo = np.min([o['lo'] for o in s.ops if not o['sub']], 0) - pad if lo is None else V(lo)
        hi = np.max([o['hi'] for o in s.ops if not o['sub']], 0) + pad if hi is None else V(hi)
        n = np.ceil((hi - lo) / cell).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]
        D = np.full(n, 1., np.float32)
        for o in s.ops:
            m = o['k'] * 1.2 + cell * 4
            i0 = np.clip(((o['lo'] - m - lo) / cell).astype(int), 0, n); i1 = np.clip(((o['hi'] + m - lo) / cell).astype(int) + 1, 0, n)
            if (i1 <= i0).any(): continue
            sl = tuple(slice(a, b) for a, b in zip(i0, i1))
            P = np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing='ij'), -1).astype(np.float32)
            e = o['f'](P).astype(np.float32); D[sl] = -smin(-D[sl], e, o['k']) if o['sub'] else smin(D[sl], e, o['k'])
        if disp is not None:
            near = np.abs(D) < cell * 5; D[near] += disp(lo + np.argwhere(near) * cell)
        D[0] = D[-1] = 1; D[:, 0] = D[:, -1] = 1; D[:, :, 0] = D[:, :, -1] = 1
        v, t, _, _ = measure.marching_cubes(D, 0., spacing=(cell,) * 3); v = v + lo; t = t.astype(np.int64)
        i = np.arange(0, len(t), max(1, len(t) // 400)); c = v[t[i]].mean(1); fn = nrm(np.cross(v[t[i, 1]] - v[t[i, 0]], v[t[i, 2]] - v[t[i, 0]]))
        if (s.field(c + fn * cell) - s.field(c - fn * cell)).mean() < 0: t = t[:, ::-1]
        return v, t

    def weights(s, v, bones, soft=.03):
        bi = {b: i for i, b in enumerate(bones)}; ops = [o for o in s.ops if o['bone'] and not o['sub']]
        D = np.stack([o['f'](v) for o in ops], 1); E = np.exp(-(D - D.min(1, keepdims=True)) / soft)
        W = np.zeros((len(v), len(bones)))
        for j, o in enumerate(ops): W[:, bi[o['bone']]] = np.maximum(W[:, bi[o['bone']]], E[:, j])
        return W / W.sum(1, keepdims=True)

    def tagw(s, v, soft=.02):
        ops = [o for o in s.ops if not o['sub']]; tags = sorted({o['tag'] or '' for o in ops})
        out = {t: np.zeros(len(v)) for t in tags}
        for i in range(0, len(v), 200000):
            q = v[i:i + 200000]; D = np.stack([o['f'](q) for o in ops], 1); E = np.exp(-(D - D.min(1, keepdims=True)) / soft); E /= E.sum(1, keepdims=True)
            for j, o in enumerate(ops): out[o['tag'] or ''][i:i + 200000] += E[:, j]
        return out


# ------------------------------------------------------------------ mesh utilities
def adjacency(n, t):
    import scipy.sparse as sp
    i = np.concatenate([t[:, 0], t[:, 1], t[:, 2], t[:, 1], t[:, 2], t[:, 0]]); j = np.concatenate([t[:, 1], t[:, 2], t[:, 0], t[:, 0], t[:, 1], t[:, 2]])
    A = sp.coo_matrix((np.ones(len(i)), (i, j)), (n, n)).tocsr(); A.data[:] = 1
    return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A


def smooth(x, t, it=5, k=.5):
    import scipy.sparse as sp
    A = adjacency(len(x), t)
    off = np.bincount(t.ravel(), minlength=len(x)) == 0
    if off.any(): A = A + sp.diags(off.astype(float))
    for _ in range(it): x = x * (1 - k) + (A @ x) * k
    return x


def relax(v, t, it=3):
    A = adjacency(len(v), t); on = (np.bincount(t.ravel(), minlength=len(v)) > 0)[:, None]
    for _ in range(it): v = v + .5 * on * (A @ v - v); v = v - .53 * on * (A @ v - v)
    return v


def reduce(v, t, target, keep=None, sym=True):
    """Decimate in Blender. keep: per-vertex 0..1 importance."""
    import bpy
    if len(t) <= target: return v, t
    ob = bl_obj('dec', v, t); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(t); m.use_collapse_triangulate = True
    if sym: m.use_symmetry = True; m.symmetry_axis = 'X'
    if keep is not None:
        g = ob.vertex_groups.new(name='k')
        for lvl in range(1, 11):
            idx = np.nonzero(np.round(keep * 10) == lvl)[0]
            if len(idx): g.add(idx.tolist(), lvl / 10, 'REPLACE')
        m.vertex_group = 'k'; m.invert_vertex_group = True; m.vertex_group_factor = 2.
    bl_apply(ob); r = bl_get(ob); bl_drop(ob); return r


def unwrap(v, t, angle=66, margin=.004, scale=None):
    """Smart UV project in Blender. scale(centroids)->factor enlarges important islands.
    Returns (src index per new vertex, tris, uv)."""
    import bpy, bmesh
    ob = bl_obj('uv', v, t); bl_select(ob)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin)
    if scale is not None:
        bm = bmesh.from_edit_mesh(ob.data); uvl = bm.loops.layers.uv.active
        from bpy_extras import bmesh_utils
        for isl in bmesh_utils.bmesh_linked_uv_islands(bm, uvl):
            c = to_g(np.mean([f.calc_center_median() for f in isl], 0)); k = scale(c)
            if k == 1: continue
            uvs = np.array([l[uvl].uv[:] for f in isl for l in f.loops]); mid = uvs.mean(0)
            for f in isl:
                for l in f.loops: l[uvl].uv = tuple(mid + (np.array(l[uvl].uv[:]) - mid) * k)
        bmesh.update_edit_mesh(ob.data)
        bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=margin, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    me = ob.data; me.calc_loop_triangles()
    li = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
    vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2)
    key = np.c_[vi[li], np.round(U[li] * 16384)].astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    src = vi[li][first]; uv = U[li][first].astype(float); bl_drop(ob)
    uv[:, 1] = 1 - uv[:, 1]
    return src, inv.reshape(-1, 3), uv


def raster(uv, t, attrs, S):
    """Rasterise per-vertex attributes into texture space. Returns (S,S,k) and coverage mask."""
    A = np.asarray(attrs, np.float32); out = np.zeros((S, S, A.shape[1]), np.float32); hit = np.zeros((S, S), bool)
    P = uv * S - .5
    for tri in t:
        p = P[tri]; x0, y0 = np.maximum(np.floor(p.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int), S - 1)
        if x1 < x0 or y1 < y0: continue
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-12: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        a = ((p[1, 1] - p[2, 1]) * (X - p[2, 0]) + (p[2, 0] - p[1, 0]) * (Y - p[2, 1])) / d
        b = ((p[2, 1] - p[0, 1]) * (X - p[2, 0]) + (p[0, 0] - p[2, 0]) * (Y - p[2, 1])) / d; c = 1 - a - b
        m = (a >= -.02) & (b >= -.02) & (c >= -.02)
        if not m.any(): continue
        w = np.stack([a[m], b[m], c[m]], 1).astype(np.float32)
        out[Y[m], X[m]] = w @ A[tri]; hit[Y[m], X[m]] = True
    return out, hit


def dilate(img, hit):
    idx = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True); return img[idx[0], idx[1]]


_perm = np.random.default_rng(11).random((64, 64, 64)).astype(np.float32)
def fbm(p, f=4., oct=3, seed=0):
    """3D value noise in 0..1."""
    p = np.asarray(p, float) * f + seed * 7.31; out = 0; amp = 1; tot = 0
    for o in range(oct):
        out = out + amp * ndimage.map_coordinates(_perm, (p * (2 ** o) + o * 13.7).T.reshape(3, -1), order=1, mode='grid-wrap').reshape(p.shape[:-1]); tot += amp; amp *= .5
    return out / tot


def webp(a, path, q=85):
    from PIL import Image
    full = path if os.path.isabs(path) else os.path.join(OUT, path); os.makedirs(os.path.dirname(full), exist_ok=True)
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im.save(full, 'WEBP', quality=q, method=5); print('wrote', path, os.path.getsize(full) // 1024, 'KB', flush=True); return full


def mixc(a, b, m):
    a = rgb(a) if isinstance(a, str) else np.asarray(a); b = rgb(b) if isinstance(b, str) else np.asarray(b); return a + (b - a) * np.asarray(m)[..., None]


# ------------------------------------------------------------------ rigs
class Rig:
    """Bones with identity rest rotation; positions in model space."""
    def __init__(s): s.names, s.parent, s.pos = [], [], []
    def add(s, name, parent, pos): s.names.append(name); s.parent.append(s.names.index(parent) if parent else -1); s.pos.append(V(pos)); return name
    def __getitem__(s, n): return s.pos[s.names.index(n)]
    def i(s, n): return s.names.index(n)
    def rigid(s, n, bone): W = np.zeros((n, len(s.names))); W[:, s.i(bone)] = 1; return W


class Body:
    """Collects skinned pieces per material group."""
    def __init__(s, name, rig): s.name, s.rig, s.g = name, rig, {}; s.extra = {}

    def add(s, g, v, n, t, W, uv=None, col=None, aux=None, morph=None):
        """morph: {name: per-vertex offsets}."""
        v = np.asarray(v, float); N = len(v)
        s.g.setdefault(g, []).append(dict(morph=morph or {}, v=v, n=np.asarray(n, float), t=np.asarray(t, int), W=W, uv=np.zeros((N, 2)) if uv is None else np.asarray(uv, float),
                                          col=np.ones((N, 4)) if col is None else np.broadcast_to(np.asarray(col, float), (N, 4)), aux=np.zeros((N, 4)) if aux is None else np.broadcast_to(np.asarray(aux, float), (N, 4))))

    def part(s, g, part, bone, W=None, rough=True):
        """Add kit geometry, rigidly bound to a bone or weighted by W(v)."""
        for gg in part.g:
            A = part.arrays(gg); w = W(A['v']) if W else s.rig.rigid(len(A['v']), bone)
            s.add(g, A['v'], A['n'], A['t'], w, A['uv'], np.c_[A['c'], A['ao']], np.c_[A['s'][:, :2], np.zeros((len(A['v']), 2))])

    def save(s, path):
        G = GLB(); G.unit = 1 / 8000; r = s.rig
        top = G.node(s.name, extras=s.extra) if s.extra else G.node(s.name)
        ids = []
        for i, n in enumerate(r.names):
            p = r.parent[i]; o = r.pos[i] - (r.pos[p] if p >= 0 else 0)
            ids.append(G.node(n, ids[p] if p >= 0 else top, translation=[round(float(x), 5) for x in o]))
        ibm = np.tile(np.eye(4), (len(ids), 1, 1)); ibm[:, 3, :3] = -np.array(r.pos)
        G.j['skins'] = [dict(joints=ids, inverseBindMatrices=G.acc(ibm.reshape(-1, 16), 'MAT4', target=None))]
        prims = []; total = 0
        names = list(dict.fromkeys(k for L in s.g.values() for e in L for k in e['morph']))
        for g, L in s.g.items():
            off = 0; T = []
            for e in L: T.append(e['t'] + off); off += len(e['v'])
            cat = lambda k: np.concatenate([e[k] for e in L])
            v, n, W, uv, col, aux = cat('v'), cat('n'), cat('W'), cat('uv'), cat('col'), cat('aux'); T = np.concatenate(T); total += len(T)
            J = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, J, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
            w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
            u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
            at = dict(POSITION=G.acc(np.round(v / G.unit), 'VEC3', 5122, mm=True), NORMAL=G.acc(n, 'VEC3'), TEXCOORD_0=G.acc(np.round(np.clip(uv, 0, 1) * 65535), 'VEC2', 5123, True),
                      _COL=G.acc(u8(col), 'VEC4', 5121, True), _SRF=G.acc(u8(aux), 'VEC4', 5121, True), JOINTS_0=G.acc(J, 'VEC4', 5121), WEIGHTS_0=G.acc(w8, 'VEC4', 5121, True))
            prims.append(dict(attributes=at, indices=G.acc(T.ravel(), 'SCALAR', 5123 if len(v) < 65535 else 5125, target=34963), material=G.mat(g)))
            if names: prims[-1]['targets'] = [dict(POSITION=G.acc(np.round(np.concatenate([e['morph'].get(k, np.zeros_like(e['v'])) for e in L]) / G.unit), 'VEC3', 5122, mm=True)) for k in names]
        G.j['meshes'].append(dict(name=s.name + '_mesh', primitives=prims, **(dict(extras=dict(targetNames=names), weights=[0] * len(names)) if names else {}))); G.node(s.name + '_mesh', top, mesh=0, skin=0)
        print(s.name, total, 'tris', len(ids), 'bones'); return G.save(path)


def loft(s, keys, k=.03, bone=None, tag=None, sub=False, x0=0., n=2.4, origin=(0, 0, 0), scale=1.):
    """A body of superelliptic sections along Z. keys: [(z, halfwidth, ytop, ybot[, squareness]), ...]."""
    K_ = np.array([list(q) + [n] * (5 - len(q)) for q in keys], float); K_ = K_[np.argsort(K_[:, 0])]
    o = V(origin); zs = np.linspace(K_[0, 0], K_[-1, 0], 200)
    tab = np.stack([curve(list(zip(K_[:, 0], K_[:, i])))(zs) for i in range(1, 5)], 1)
    bones = bone if isinstance(bone, list) else None
    def f(p):
        q = (p - o) / scale; z = q[..., 2]
        i = np.clip(((z - zs[0]) / (zs[-1] - zs[0]) * 199), 0, 199); i0 = np.minimum(i.astype(int), 198); w = (i - i0)[..., None]
        T = tab[i0] * (1 - w) + tab[i0 + 1] * w
        hw, yt, yb, e = T[..., 0], T[..., 1], T[..., 2], T[..., 3]
        cy, hh = (yt + yb) / 2, np.maximum((yt - yb) / 2, 1e-4); hw = np.maximum(hw, 1e-4)
        ax, ay = np.abs(q[..., 0] - x0) / hw, np.abs(q[..., 1] - cy) / hh
        r = (ax ** e + ay ** e) ** (1 / e)
        d = (r - 1) * np.minimum(hw, hh)
        dz = np.maximum(zs[0] - z, z - zs[-1])
        return np.where(dz > 0, np.hypot(np.maximum(d, 0), dz), d) * scale
    ext = K_[:, 1].max()
    lo = o + V(x0 - ext, K_[:, 3].min(), zs[0]) * scale; hi = o + V(x0 + ext, K_[:, 2].max(), zs[-1]) * scale
    return s.fn(f, lo, hi, k, bone, sub, tag)


Sculpt.loft = loft


# ------------------------------------------------------------------ outside sources
SRC = os.environ.get('HG_SRC', '/tmp/src')


def fetch(url, name):
    import urllib.request
    p = os.path.join(SRC, name)
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 the-hangover-asset-build'}), timeout=300).read()
        open(p, 'wb').write(data)
    return p


def read_glb(path):
    """First primitive of a simple static glb: positions, normals, uvs, tris and images by name."""
    from PIL import Image
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
    def view(i): v = j['bufferViews'][i]; o = v.get('byteOffset', 0); return B[o:o + v['byteLength']]
    def acc(i):
        a = j['accessors'][i]; k = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)[a['type']]; dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
        return np.frombuffer(view(a['bufferView']), dt, a['count'] * k, a.get('byteOffset', 0)).reshape(-1, k).astype(float if dt == '<f4' else np.int64)
    p = j['meshes'][0]['primitives'][0]; at = p['attributes']
    ims = {im.get('name', str(i)): np.asarray(Image.open(io.BytesIO(view(im['bufferView']))).convert('RGB'), np.float32) / 255 for i, im in enumerate(j.get('images', []))}
    return dict(v=acc(at['POSITION']), n=acc(at['NORMAL']), uv=acc(at['TEXCOORD_0']), t=acc(p['indices']).reshape(-1, 3), img=ims)


def sample(img, uv):
    h, w = img.shape[:2]; x = np.clip(uv[:, 0] * w - .5, 0, w - 1); y = np.clip(uv[:, 1] * h - .5, 0, h - 1)
    return np.stack([ndimage.map_coordinates(img[..., c], [y, x], order=1) for c in range(img.shape[2])], 1)


def weldmap(v, eps=1e-5):
    _, first, inv = np.unique(np.round(v / eps).astype(np.int64), axis=0, return_index=True, return_inverse=True); return first, inv.ravel()


def largest(v, t):
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    A = sp.coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (len(v), len(v)))
    _, l = cg.connected_components(A, directed=False); k = np.bincount(l[t[:, 0]]).argmax()
    return compact(v, t[l[t[:, 0]] == k])


def seg_dist(p, a, b):
    a, b = V(a), V(b); ba = b - a; h = np.clip(((p - a) @ ba) / max(ba @ ba, 1e-12), 0, 1)
    return np.linalg.norm(p - (a + h[:, None] * ba), axis=1), h


def capsule_weights(v, rig, caps, soft=.25):
    """caps: [(bone, a, b, ra, rb)]. Weight falls off with distance relative to the capsule radius."""
    W = np.zeros((len(v), len(rig.names))); D = []
    for bn, a, b, ra, rb in caps:
        d, h = seg_dist(v, a, b); D.append(d / (ra + (rb - ra) * h))
    D = np.stack(D, 1); E = np.exp(-(D - D.min(1, keepdims=True)) / soft)
    for j, c in enumerate(caps): W[:, rig.i(c[0])] = np.maximum(W[:, rig.i(c[0])], E[:, j])
    return W / W.sum(1, keepdims=True)


def heat_weights(v, t, rig, ends):
    """Blender's automatic (bone heat) weights. ends: {bone: tail point}; other bones get none."""
    import bpy
    bl_clear()
    ob = bl_obj('skin', v, t)
    arm = bpy.data.armatures.new('arm'); ao = bpy.data.objects.new('arm', arm); bpy.context.scene.collection.objects.link(ao)
    bl_select(ao); bpy.ops.object.mode_set(mode='EDIT')
    for i, n in enumerate(rig.names):
        if n not in ends: continue
        e = arm.edit_bones.new(n); e.head = to_b(rig.pos[i]).tolist(); e.tail = to_b(V(ends[n])).tolist()
    for i, n in enumerate(rig.names):
        if n in ends and rig.parent[i] >= 0 and rig.names[rig.parent[i]] in ends: arm.edit_bones[n].parent = arm.edit_bones[rig.names[rig.parent[i]]]
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    W = np.zeros((len(v), len(rig.names))); gi = {g.index: rig.i(g.name) for g in ob.vertex_groups}
    for vt in ob.data.vertices:
        for g in vt.groups: W[vt.index, gi[g.group]] = g.weight
    bl_clear()
    s = W.sum(1, keepdims=True); print('heat weights: unweighted', int((s[:, 0] < 1e-4).sum()), flush=True)
    return W / np.maximum(s, 1e-9)


def transfer(src, W, dst, k=4):
    d, i = cKDTree(src).query(dst, k); w = 1 / (d + 1e-4); w /= w.sum(1, keepdims=True)
    return (W[i] * w[..., None]).sum(1)


def points_on(v, t, n, seed=0, *attrs):
    """Random points over a surface with interpolated attributes."""
    rng = np.random.default_rng(seed); a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); i = rng.choice(len(t), n, p=ar / ar.sum()); r = rng.random((n, 2)); f = r.sum(1) > 1; r[f] = 1 - r[f]
    w = np.c_[1 - r.sum(1), r]; T = t[i]
    return [ (A[T] * (w[..., None] if A.ndim > 1 else w)).sum(1) for A in (v, *attrs)]


def stroke(p, pts, w0, w1=None, soft=.3):
    """2D tapered brush stroke through pts. Returns coverage 0..1."""
    pts = np.asarray(pts, float); w1 = w0 if w1 is None else w1
    if len(pts) > 2: pts = spline(pts, 4)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; L /= max(L[-1], 1e-9)
    out = np.full(len(p), 9.)
    lo, hi = pts.min(0) - max(w0, w1) * 1.5, pts.max(0) + max(w0, w1) * 1.5
    m = ((p > lo) & (p < hi)).all(1); q = p[m]; best = np.full(len(q), 9.)
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]; ba = b - a; h = np.clip(((q - a) @ ba) / max(ba @ ba, 1e-12), 0, 1)
        u = L[i] + (L[i + 1] - L[i]) * h; w = w0 + (w1 - w0) * u
        best = np.minimum(best, np.linalg.norm(q - (a + h[:, None] * ba), axis=1) / np.maximum(w, 1e-6))
    out[m] = best
    return 1 - ss(1 - soft, 1 + soft * .5, out)


def blob(p, c, r, soft=.4, ang=0):
    q = p - np.asarray(c); ca, sa = math.cos(ang), math.sin(ang)
    q = np.c_[q[:, 0] * ca + q[:, 1] * sa, -q[:, 0] * sa + q[:, 1] * ca] / np.asarray(r)
    return 1 - ss(1 - soft, 1 + soft * .5, np.linalg.norm(q, axis=1))


def normal_from_height(h, k=1.):
    """Tangent-space normal xy in image space (x right, y down)."""
    gy, gx = np.gradient(h); n = nrm(np.dstack([-gx * k, -gy * k, np.ones_like(h)])); return n[..., :2]


def brush(p, pts, w, prof=(.3, 1, .1), soft=.3, wob=None):
    """Tapered stroke: width w scaled by a profile along its length."""
    pts = np.asarray(pts, float)
    if len(pts) > 2: pts = spline(pts, 5)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; L /= max(L[-1], 1e-9)
    out = np.zeros(len(p)); mw = w * max(prof) * 1.4
    lo, hi = pts.min(0) - mw, pts.max(0) + mw
    m = np.nonzero((p[:, 0] > lo[0]) & (p[:, 0] < hi[0]) & (p[:, 1] > lo[1]) & (p[:, 1] < hi[1]))[0]
    if not len(m): return out
    q = p[m]; best = np.full(len(q), 9.); px = np.linspace(0, 1, len(prof))
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]; ba = b - a; h = np.clip(((q - a) @ ba) / max(ba @ ba, 1e-12), 0, 1)
        ww = w * np.interp(L[i] + (L[i + 1] - L[i]) * h, px, prof)
        best = np.minimum(best, np.linalg.norm(q - (a + h[:, None] * ba), axis=1) / np.maximum(ww, 1e-6))
    if wob is not None: best = best + wob[m]
    out[m] = 1 - ss(1 - soft, 1 + soft * .5, best)
    return out


class Field:
    """A sampled signed distance field. Axes may be graded so that one region gets finer cells."""
    def __init__(s, lo, hi, cell, fine=None):
        """fine: (lo, hi, cell) for a denser box."""
        s.lo, s.cell = V(lo), cell; hi = V(hi); s.ax = []
        for i in range(3):
            if fine is None: s.ax.append(np.arange(s.lo[i], hi[i] + cell, cell)); continue
            a, b, c = fine[0][i], fine[1][i], fine[2]; xs = [s.lo[i]]
            while xs[-1] < hi[i]:
                d = max(a - xs[-1], xs[-1] - b, 0); xs.append(xs[-1] + min(cell, c + d * .25))
            s.ax.append(np.array(xs))
        s.n = np.array([len(a) for a in s.ax]); s.D = np.ones(s.n, np.float32); s.h = fine[2] if fine else cell

    @classmethod
    def from_mesh(cls, v, t, cell, pad=.04, band=.03, lo=None, hi=None, fine=None):
        f = cls(v.min(0) - pad if lo is None else lo, v.max(0) + pad if hi is None else hi, cell, fine)
        tree = bvh(v, t); inside = np.zeros(f.n, bool); x0 = min(v[:, 0].min(), f.lo[0]) - .1
        vlo, vhi = v.min(0), v.max(0)
        for j, y in enumerate(f.ax[1]):
            if y < vlo[1] or y > vhi[1]: continue
            for k, z in enumerate(f.ax[2]):
                if z < vlo[2] or z > vhi[2]: continue
                o = x0; hits = []
                for _ in range(60):
                    h = tree.ray_cast((o, y + 1.3e-5, z + 0.7e-5), (1, 0, 0))
                    if h[0] is None: break
                    o = h[0][0] + 2e-5; hits.append(h[0][0])
                for a, b in zip(hits[0::2], hits[1::2]):
                    i0, i1 = np.searchsorted(f.ax[0], [a, b]); inside[i0:i1, j, k] = True
        r = max(2, int(band / f.h))
        near = ndimage.maximum_filter(inside, 2 * min(r, 6) + 1) & ~ndimage.minimum_filter(inside, 2 * min(r, 6) + 1)
        D = np.where(inside, -band * 2, band * 2).astype(np.float32)
        idx = np.argwhere(near); P = np.stack([f.ax[i][idx[:, i]] for i in range(3)], 1).tolist(); fn = tree.find_nearest
        d = np.fromiter((fn(p)[3] for p in P), np.float32, len(P))
        ii = tuple(idx.T); D[ii] = np.where(inside[ii], -d, d); f.D = D; return f

    def copy(s):
        f = Field.__new__(Field); f.__dict__.update(s.__dict__); f.D = s.D.copy(); return f

    def region(s, lo, hi):
        sl = tuple(slice(max(0, int(np.searchsorted(s.ax[i], lo[i])) - 1), min(int(s.n[i]), int(np.searchsorted(s.ax[i], hi[i])) + 1)) for i in range(3))
        return sl, np.stack(np.meshgrid(*[s.ax[i][sl[i]] for i in range(3)], indexing='ij'), -1)

    def apply(s, sc):
        for o in sc.ops:
            m = o['k'] * 1.2 + s.cell * 3; sl, P = s.region(o['lo'] - m, o['hi'] + m)
            if P.size == 0: continue
            e = o['f'](P).astype(np.float32); s.D[sl] = -smin(-s.D[sl], e, o['k']) if o['sub'] else smin(s.D[sl], e, o['k'])
        return s

    def edit(s, fn, lo=None, hi=None):
        sl, P = s.region([a[0] for a in s.ax] if lo is None else lo, [a[-1] for a in s.ax] if hi is None else hi); s.D[sl] = fn(P, s.D[sl]); return s

    def blur(s, lo, hi, sigma, mask=None):
        sl, P = s.region(lo, hi); B = ndimage.gaussian_filter(s.D[sl], sigma)
        w = np.ones(B.shape) if mask is None else mask(P); s.D[sl] = s.D[sl] * (1 - w) + B * w; return s

    def at(s, p):
        p = np.asarray(p, float); g = np.stack([np.interp(p[..., i], s.ax[i], np.arange(s.n[i])) for i in range(3)])
        return ndimage.map_coordinates(s.D, g.reshape(3, -1), order=1, mode='nearest').reshape(p.shape[:-1])

    def mesh(s):
        from skimage import measure
        D = np.pad(s.D, 1, constant_values=1.)
        v, t, _, _ = measure.marching_cubes(D, 0., allow_degenerate=False); t = t.astype(np.int64)
        v = np.stack([np.interp(v[:, i] - 1, np.arange(s.n[i]), s.ax[i]) for i in range(3)], 1)
        i = np.arange(0, len(t), max(1, len(t) // 600)); c = v[t[i]].mean(1); fn = nrm(np.cross(v[t[i, 1]] - v[t[i, 0]], v[t[i, 2]] - v[t[i, 0]]))
        if (s.at(c + fn * s.h) - s.at(c - fn * s.h)).mean() < 0: t = t[:, ::-1]
        return v, t


def redistance(F, lo=None, hi=None, far=.2):
    """Replace the clamped far field inside a box with true-ish distances so wide blends stay smooth."""
    sl, P = F.region([a[0] for a in F.ax] if lo is None else lo, [a[-1] for a in F.ax] if hi is None else hi)
    D = F.D[sl]; h = [float(np.median(np.diff(F.ax[i][sl[i]]))) for i in range(3)]
    inside = D < 0
    out = ndimage.distance_transform_edt(~inside, sampling=h); inn = ndimage.distance_transform_edt(inside, sampling=h)
    E = np.where(inside, -inn, out).astype(np.float32); E = np.clip(E, -far, far)
    lim = np.abs(D).max() * .9
    F.D[sl] = np.where(np.abs(D) >= lim, E, D)
    return F


def eyeball(body, rig, c, d, R_, sg, tilt=0., bone='head'):
    """Front of an eyeball for the eye shader; +u points outward on both eyes."""
    B = look(d) @ rotZ(sg * tilt)
    th = np.linspace(0, 1.9, 12)[:, None]; ph = np.linspace(0, 2 * PI, 25)[None]
    L = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th) + 0 * ph], -1).reshape(-1, 3)
    uv = np.c_[L[:, 0] * sg, L[:, 1]] * .5 + .5
    T = gridtri(12, 25); v = c + (L * R_) @ B.T; n = L @ B.T
    fn = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]])
    if (fn * n[T[:, 0]]).sum() < 0: T = T[:, ::-1]
    body.add('eye', v, n, T, rig.rigid(len(v), bone), uv, aux=[1. if sg > 0 else 0., 0, 0, 0])


def bake_maps(name, uv, T, A, fn, S=1024, bump=2., q=85, chunk=200000):
    """Rasterise attributes and evaluate fn(attrs)->(colour, roughness, height) into <name>.webp and <name>_n.webp."""
    R, hit = raster(uv, T, A, S); X = R[hit].astype(float)
    out = [fn(X[i:i + chunk]) for i in range(0, len(X), chunk)]
    col, rough, H = [np.concatenate([o[i] for o in out]) for i in range(3)]
    img = np.zeros((S, S, 3), np.float32); img[hit] = col; webp(dilate(img, hit), name + '.webp', q)
    g = lambda a: (lambda z: (z.__setitem__(hit, a), dilate(z, hit))[1])(np.zeros((S, S), np.float32))
    half = lambda a: a.reshape(S // 2, 2, S // 2, 2).mean((1, 3))
    webp(np.dstack([normal_from_height(half(g(H)), bump) * .5 + .5, half(g(rough))]), name + '_n.webp', 80)
