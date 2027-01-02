"""Turns a creature description into a skinned mesh with baked maps.

  blender -b --python tests/stormlight/art/beasts/build.py -- [name,name,...] [--fast] [--out DIR]
Needs scipy, pillow and xatlas built for Blender's Python in $SL_PYLIB (default /tmp/bpy):
  pip install --target /tmp/bpy pillow xatlas --python-version 3.13 --only-binary=:all: --no-deps
"""
import os, sys, math, time, importlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
for p in os.environ.get('SL_PYLIB', '/tmp/bpy').split(':'): sys.path.append(p)
import numpy as np
import bpy
from mathutils import Vector
from scipy import ndimage
from scipy.spatial import cKDTree
from sculpt import *
from sculpt import _other
from kit import vnormals, norm, sstep, M, to_obj, evaluated, drop, bvh
from pack import Pack

OUT = os.path.join(HERE, '../../../../games/stormlight/assets/beasts')
# How far light sinks into each kind of surface.
SOFT = dict(shell=0.25, hide=0.6, stone=0.0, eye=0.1, membrane=1.0, bone=0.35, ooze=0.15)


class Beast:
    def __init__(self, name, size=1024, ao=1.0, low=0.4, ground=0.0, nsize=None, nq=80):
        self.nsize, self.nq = nsize, nq
        self.name, self.size, self.ao, self.low, self.ground = name, size, ao, low, ground
        self.bones, self.bi, self.pieces, self.mats, self.meta = [], {}, [], {}, {}

    def bone(self, name, parent, at):
        if name.endswith('.L'):
            self.bone(name[:-2] + '.R', _other(parent), (-at[0], at[1], at[2]))
        self.bi[name] = len(self.bones); self.bones.append((name, self.bi[parent] if parent else -1, A(at))); return self

    def at(self, name): return self.bones[self.bi[name]][2].copy()

    def mat(self, name, kind, paint, **kw): self.mats[name] = dict(kind=kind, paint=paint, **kw); return self

    def add(self, *ps):
        for p in ps:
            if isinstance(p, (list, tuple)): self.add(*p)
            elif p is not None: self.pieces.append(p)
        return self

    def both(self, *ps):
        """Adds pieces on the +x side and their mirror images."""
        for p in ps:
            if isinstance(p, (list, tuple)): self.both(*p); continue
            p.mirror = True; self.pieces.append(p)
        return self


# ------------------------------------------------------------------ meshing
def decimate(v, t, target):
    if len(t) <= target: return v, t
    ob = to_obj(M(v, t)); md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = target / len(t); md.use_collapse_triangulate = True
    o = evaluated(ob); drop(ob); return o.v, o.t


def skin_from(B, s, v, t):
    adds, d = s.owner(v); names = sorted({o[4] for o in adds}, key=lambda n: B.bi[n])
    if len(names) == 1: return np.full(len(v), B.bi[names[0]])
    soft = s.soft or s.res * 4
    G = np.stack([d[:, [i for i, o in enumerate(adds) if o[4] == n]].min(1) for n in names], 1).astype(float)
    far = G.min(1) > 100
    if far.any(): G[far] = np.stack([np.linalg.norm(v[far] - B.at(n), axis=1) for n in names], 1)
    W = np.exp(-(G - G.min(1, keepdims=True)) / soft)
    W = blur(adjacency(len(v), t), W, 6); W /= W.sum(1, keepdims=True)
    return top4(W, np.array([B.bi[n] for n in names]))


def top4(W, ids):
    k = min(4, W.shape[1]); o = np.argsort(-W, 1)[:, :k]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True)
    I = np.zeros((len(W), 4), int); X = np.zeros((len(W), 4)); I[:, :k] = ids[o]; X[:, :k] = w; return I, X


def along(B, names, pts=None, soft=1.0):
    """Skin weights blending along a chain of bones. Each bone owns the span from its joint to the next."""
    def f(v):
        J = A(pts) if pts is not None else np.array([B.at(n) for n in names])
        if len(J) == len(names): J = np.concatenate([J, [J[-1] + (J[-1] - J[-2])]])
        best = np.full(len(v), 1e9); u = np.zeros(len(v))
        for i in range(len(names)):
            a, d = J[i], J[i + 1] - J[i]; t = np.clip((v - a) @ d / (d @ d), 0, 1); dist = np.linalg.norm(v - a - t[:, None] * d, axis=1)
            m = dist < best; best[m] = dist[m]; u[m] = i + t[m]
        # bone i is centred on the middle of its span
        c = np.clip(u - 0.5, 0, len(names) - 1); W = np.maximum(0, 1 - np.abs(c[:, None] - np.arange(len(names))) / soft)
        return top4(W, np.array([B.bi[n] for n in names]))
    return f


def mesh_piece(B, p, fast):
    if isinstance(p, Sculpt):
        if fast: p.res *= 1.6
        D = p.field(); v, t = surface_nets(D, p.lo, p.res); v, t = largest(v, t)
        W = adjacency(len(v), t); v = blur(W, v, 2, 0.4)
        # curvature of the dense surface: positive on ridges, negative in creases
        n = vnormals(v, t); sm = blur(W, v, 12); cav = ((v - sm) * n).sum(1) / p.res
        sm2 = blur(W, sm, 30); cav2 = ((v - sm2) * n).sum(1) / p.res
        lv, lt = decimate(v, t, p.tris * (0.5 if fast else 1))
        ln = p.grad(lv, p.res * 1.2); gn = vnormals(lv, lt); bad = (ln * gn).sum(1) < 0.3; ln[bad] = gn[bad]
        sk = p.weights(lv) if p.weights else skin_from(B, p, lv, lt)
        return dict(src=p, v=lv, t=lt, n=ln, sk=sk, tree=cKDTree(v), dense=np.stack([cav, cav2], 1), uv=None, attr=np.zeros((len(lv), 3)))
    v, t = p.v, p.t; n = p.normals(); R, C = p.grid
    uv = np.zeros((len(v), 2)); g = R * C
    # chart in metres, from the grid's own arc lengths per row so tapered shapes keep their area
    P = p.P; ds = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))])
    dw = np.concatenate([np.zeros((R, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1); wmax = max(dw[:, -1].max(), 1e-5)
    dw = dw * 0.5 + 0.5 * (dw / np.maximum(dw[:, -1:], 1e-9)) * wmax
    uv[:g] = np.stack([(dw - dw[:, -1:] / 2).ravel(), np.repeat(ds, C)], 1)
    y0 = ds[-1] + 1e-3 * (1 + wmax)
    for k, m in p.caps:
        c = v[k:k + m]; q = c - c[-1]; _, _, Vt = np.linalg.svd(q, full_matrices=False); e = q @ Vt[:2].T * 0.5; e -= e.min(0)
        uv[k:k + m] = e + [-wmax / 2, y0]; y0 += e[:, 1].max() + 1e-3 * (1 + wmax)
    uv -= uv.min(0)
    sk = p.weights(v) if p.weights else np.full(len(v), B.bi[p.bone])
    attr = np.concatenate([p.sw, getattr(p, 'under', np.zeros(len(v)))[:, None]], 1)
    return dict(src=p, v=v, t=t, n=n, sk=sk, uv=uv, attr=attr)


# ------------------------------------------------------------------ unwrapping
def area2(u): e1, e2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; return np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2
def area3(p): return np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum() / 2


def unwrap(parts, size):
    """Charts the sculpts and packs every chart into one atlas at an even density."""
    import xatlas
    atlas = xatlas.Atlas(); total = 0
    for q in parts:
        a3 = area3(q['v'][q['t']])
        if q['uv'] is None:
            vm, idx, uv = xatlas.parametrize(q['v'].astype(np.float32), q['t'].astype(np.uint32))
            if not (vm[idx] == q['t']).all(): raise RuntimeError('unwrap reordered faces')
        else: idx, uv = q['t'], q['uv']
        uv = np.asarray(uv, float); uv = (uv - uv.min(0)) * math.sqrt(a3 / max(area2(uv[idx]), 1e-20)) * q['src'].tex
        total += area2(uv[idx]); atlas.add_uv_mesh(uv.astype(np.float32), np.asarray(idx, np.uint32))
    po = xatlas.PackOptions(); po.padding = max(2, size // 340); po.bilinear = True; po.rotate_charts = True
    po.texels_per_unit = size * math.sqrt(0.7 / total); po.resolution = 0
    atlas.generate(xatlas.ChartOptions(), po); k = max(atlas.width, atlas.height)
    for i, q in enumerate(parts):
        vm, idx, uv = atlas[i]; q['fuv'] = (np.asarray(uv, float) * [atlas.width / k, atlas.height / k])[idx]


def split(q):
    """Splits vertices along UV seams and computes tangents."""
    t, fuv = q['t'], q['fuv']
    key = np.concatenate([t.reshape(-1, 1), np.round(fuv.reshape(-1, 2) * 65535)], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    src = t.ravel()[first]; uv = fuv.reshape(-1, 2)[first]; T = inv.reshape(-1, 3)
    v, n = q['v'][src], q['n'][src].copy(); dead = np.linalg.norm(n, axis=1) < 0.5; n[dead] = (0, 1, 0)
    p = v[T]; u = uv[T]; e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]; d1, d2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(det) < 1e-14, 0, 1 / np.where(det == 0, 1, det))[:, None]
    ft = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * r; fb = (e2 * d1[:, :1] - e1 * d2[:, :1]) * r
    ta, bi = np.zeros_like(v), np.zeros_like(v)
    for i in range(3): np.add.at(ta, T[:, i], ft); np.add.at(bi, T[:, i], fb)
    ta = ta - n * (ta * n).sum(1, keepdims=True); bad = np.linalg.norm(ta, axis=1) < 1e-12
    ta[bad] = np.cross(n[bad], [0.3, 0.9, 0.1]); ta = norm(ta)
    w = np.where((np.cross(n, ta) * bi).sum(1) < 0, -1.0, 1.0)
    sk = q['sk']
    if isinstance(sk, tuple): I, W = sk[0][src], sk[1][src]
    else: I = np.zeros((len(v), 4), int); W = np.zeros((len(v), 4)); I[:, 0] = sk[src]; W[:, 0] = 1
    q.update(V=v, N=n, UV=uv, T=T, TAN=np.concatenate([ta, w[:, None]], 1), I=I, W=W, AT=q['attr'][src], src_i=src)


# ------------------------------------------------------------------ occlusion
def occlusion(B, parts, rays=20):
    V, T, off = [], [], 0
    for q in parts:
        for m in ((1, -1) if getattr(q['src'], 'mirror', False) else (1,)):
            V.append(q['v'] * [m, 1, 1]); T.append(q['t'] + off); off += len(q['v'])
    tree = bvh(M(np.concatenate(V), np.concatenate(T)))
    i = np.arange(rays) + 0.5; ph = np.arccos(1 - i / rays); th = PI * (1 + 5 ** 0.5) * i
    H = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
    dist = B.ao
    for q in parts:
        v, n = q['v'], q['n']; out = np.ones((len(v), 2)); R = np.random.default_rng(3).random(len(v)) * 6.28
        for j in range(len(v)):
            nn = n[j]; a = np.cross(nn, (0, 1, 0) if abs(nn[1]) < 0.9 else (1, 0, 0)); a /= np.linalg.norm(a) + 1e-9; b = np.cross(nn, a)
            c, s = math.cos(R[j]), math.sin(R[j]); a, b = a * c + b * s, b * c - a * s
            D = H[:, :1] * a + H[:, 1:2] * b + H[:, 2:] * nn; o = Vector(v[j] + nn * dist * 0.012); far = near = 0.0
            for d in D:
                r = tree.ray_cast(o, Vector(d), dist); h = r[3] if r[0] is not None else 1e9
                if B.ground is not None and d[1] < -1e-3: h = min(h, max(0, (B.ground - v[j][1]) / d[1]))
                if h < dist: far += 1 - (h / dist) ** 2; near += max(0, 1 - h / (dist * 0.25))
            out[j] = 1 - far / rays, 1 - near / rays
        W = adjacency(len(v), q['t']); q['AO'] = blur(W, out, 1, 0.4)[q['src_i']]
        if q['uv'] is not None: q['AO'] = out[q['src_i']]


# ------------------------------------------------------------------ baking
def raster(UV, T, size):
    """For each covered texel: triangle and barycentric coordinates."""
    P = UV * size; tid = np.full(size * size, -1, np.int32); bc = np.zeros((size * size, 3), np.float32)
    tri = P[T]; lo = np.floor(tri.min(1) - 0.5).astype(int); hi = np.ceil(tri.max(1) + 0.5).astype(int); ext = (hi - lo).max(1)
    done = np.zeros(len(T), bool)
    for S in (4, 8, 16, 32, 64, 128, 256, 4096):
        sel = np.nonzero(~done & (ext < S))[0]; done[sel] = True
        if not len(sel): continue
        step = max(1, 4_000_000 // (S * S)) if S < 4096 else 1
        for i in range(0, len(sel), step):
            k = sel[i:i + step]; s = S if S < 4096 else int(ext[k].max()) + 1
            g = np.arange(s); gx, gy = np.meshgrid(g, g); o = np.stack([gx.ravel(), gy.ravel()], 1)
            px = lo[k][:, None] + o[None]; c = px + 0.5; a, b, d = tri[k, 0][:, None], tri[k, 1][:, None], tri[k, 2][:, None]
            v0, v1, v2 = b - a, d - a, c - a; den = v0[..., 0] * v1[..., 1] - v1[..., 0] * v0[..., 1]; den = np.where(np.abs(den) < 1e-12, 1e-12, den)
            w1 = (v2[..., 0] * v1[..., 1] - v1[..., 0] * v2[..., 1]) / den; w2 = (v0[..., 0] * v2[..., 1] - v2[..., 0] * v0[..., 1]) / den; w0 = 1 - w1 - w2
            # a little slack catches slivers
            eps = -0.6 / np.maximum(np.sqrt(np.abs(den)), 1)
            m = (w0 >= eps) & (w1 >= eps) & (w2 >= eps) & (px[..., 0] >= 0) & (px[..., 1] >= 0) & (px[..., 0] < size) & (px[..., 1] < size)
            ii, jj = np.nonzero(m); idx = px[ii, jj, 1] * size + px[ii, jj, 0]
            w = np.stack([w0[ii, jj], w1[ii, jj], w2[ii, jj]], 1); inside = w.min(1) >= 0
            o2 = np.argsort(inside, kind='stable'); w = np.clip(w, 0, 1); w /= w.sum(1, keepdims=True) + 1e-9
            prev = tid[idx]; keep = inside | (prev < 0); o2 = o2[keep[o2]]
            tid[idx[o2]] = k[ii[o2]]; bc[idx[o2]] = w[o2]
    return tid, bc


class Texels:
    """What a painter sees: one row per texel."""
    def __init__(self, **kw): self.__dict__.update(kw); self.k = len(self.p)
    def full(self, x): return np.full(self.k, float(x))
    def col(self, c): return np.tile(hexc(c), (self.k, 1))
    @property
    def x(self): return self.p[:, 0]
    @property
    def y(self): return self.p[:, 1]
    @property
    def z(self): return self.p[:, 2]
    @property
    def ax(self): return np.abs(self.p[:, 0])


def bake(B, parts, size):
    names = list(B.mats); mid = lambda n: names.index(n)
    off = 0; cat = {k: [] for k in ('V', 'N', 'UV', 'T', 'TAN', 'AT', 'AO')}; pid = []
    for i, q in enumerate(parts):
        for k in cat: cat[k].append(q[k] + off if k == 'T' else q[k])
        pid.append(np.full(len(q['T']), i)); off += len(q['V'])
    G = {k: np.concatenate(v) for k, v in cat.items()}; pid = np.concatenate(pid)
    tid, bc = raster(G['UV'], G['T'], size); cov = np.nonzero(tid >= 0)[0]; tid = tid[cov]; bc = bc[cov].astype(float)
    print(f'  atlas {len(cov) / size ** 2:.0%} covered', flush=True)
    tri = G['T'][tid]
    L = lambda k: (G[k][tri] * bc[..., None]).sum(1)
    P, N, TAN, AT, AO = L('V'), norm(L('N')), L('TAN'), L('AT'), L('AO'); piece = pid[tid]
    t3 = G['V'][G['T']]; t2 = G['UV'][G['T']] * size
    a3 = np.linalg.norm(np.cross(t3[:, 1] - t3[:, 0], t3[:, 2] - t3[:, 0]), axis=1); e1, e2 = t2[:, 1] - t2[:, 0], t2[:, 2] - t2[:, 0]
    texel = np.sqrt(a3 / np.maximum(np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]), 1e-9))
    mat = np.zeros(len(P), int); cav = np.zeros((len(P), 2)); tag = np.zeros(len(P)); tx = np.zeros(len(P))
    order = np.argsort(piece, kind='stable'); cuts = np.searchsorted(piece[order], np.arange(len(parts) + 1))
    for i, q in enumerate(parts):
        w = order[cuts[i]:cuts[i + 1]]; s = q['src']
        if not len(w): continue
        tx[w] = np.median(texel[tid[w]])
        if isinstance(s, Sculpt):
            # pull texels onto the true surface
            p = P[w]
            for _ in range(2): p = p - s.grad(p) * np.clip(s.sample(p), -s.res * 2, s.res * 2)[:, None]
            g = s.grad(p, s.res * 0.8); ok = (g * N[w]).sum(1) > 0.5; N[w[ok]] = g[ok]; P[w] = p
            mat[w] = s.mat_at(p, mid); d, j = q['tree'].query(p, k=4, workers=-1); ww = 1 / (d + s.res * 0.2); cav[w] = (q['dense'][j] * ww[..., None]).sum(1) / ww.sum(1, keepdims=True)
        else: mat[w] = mid(s.mat)
        tag[w] = s.tag or 0
    n0 = norm(L('N'))
    col = np.zeros((len(P), 3)); rough = np.ones(len(P)); glow = np.zeros(len(P)); occ = np.ones(len(P)); nrm = N.copy(); kind = np.zeros(len(P))
    ta = norm(TAN[:, :3] - n0 * (TAN[:, :3] * n0).sum(1, keepdims=True)); bt = np.cross(n0, ta) * np.sign(TAN[:, 3:] + 1e-9)
    for m, name in enumerate(names):
        w = np.nonzero(mat == m)[0]
        if not len(w): continue
        spec = B.mats[name]; kind[w] = spec.get('soft', SOFT[spec['kind']])
        for c0 in range(0, len(w), 400000):
            k = w[c0:c0 + 400000]
            X = Texels(p=P[k], n=N[k], s=AT[k, 0], w=AT[k, 1], under=AT[k, 2], ao=AO[k, 0], near=AO[k, 1], edge=cav[k, 0], form=cav[k, 1], tag=tag[k], id=piece[k], B=B)
            r = spec['paint'](X)
            col[k] = r['col']; rough[k] = r.get('rough', 0.6); glow[k] = r.get('glow', 0.0); occ[k] = r.get('occ', 1.0)
            if 'soft' in r: kind[k] = r['soft']
            h = spec.get('bump')
            if h:
                e = tx[k][:, None] * 1.0; t1 = norm(np.cross(N[k], [0.31, 0.83, 0.46])); t2_ = np.cross(N[k], t1)
                h0 = h(X, X.p); h1 = h(X, X.p + t1 * e); h2 = h(X, X.p + t2_ * e)
                nrm[k] = norm(N[k] - (t1 * ((h1 - h0) / e[:, 0])[:, None] + t2_ * ((h2 - h0) / e[:, 0])[:, None]))
            if 'tilt' in r: nrm[k] = norm(nrm[k] + r['tilt'])
    ts = np.stack([(nrm * ta).sum(1), (nrm * bt).sum(1)], 1)
    ts = np.clip(ts, -0.95, 0.95)
    ao = np.clip(AO[:, 0] * occ, 0, 1)

    def img(vals):
        a = np.zeros((size * size, 3), np.float32); a[cov] = vals; return a.reshape(size, size, 3)
    mask = np.zeros(size * size, bool); mask[cov] = True; mask = mask.reshape(size, size)
    _, (iy, ix) = ndimage.distance_transform_edt(~mask, return_indices=True)
    c = img(np.clip(col, 0, 1))[iy, ix]; n = img(np.concatenate([ts * 0.5 + 0.5, np.clip(rough, 0.04, 1)[:, None]], 1))[iy, ix]
    o = img(np.stack([ao, np.clip(glow, 0, 1), np.clip(kind, 0, 1)], 1))[iy, ix]
    return c, n, o


def save(a, path, q=85, size=None):
    from PIL import Image
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size and size != im.width: im = im.resize((size, size), Image.LANCZOS)
    im.save(path, 'WEBP', quality=q, method=5)


# ------------------------------------------------------------------ output
def assemble(B, parts):
    """Joins the pieces. Mirrored ones go last; the game reflects them when it loads."""
    out = {k: [] for k in ('V', 'N', 'UV', 'T', 'I', 'W')}; off = 0; cut = None
    for q in sorted(parts, key=lambda q: bool(getattr(q['src'], 'mirror', False))):
        if cut is None and getattr(q['src'], 'mirror', False): cut = [off, sum(len(x) for x in out['T']) * 3]
        for k in out: out[k].append(q[k] + off if k == 'T' else q[k])
        off += len(q['V'])
    return {k: np.concatenate(v) for k, v in out.items()}, cut


def lower(G, ratio):
    """A lighter mesh over the same vertices: Blender collapses edges but keeps seams."""
    me = bpy.data.meshes.new('lo'); me.from_pydata(G['V'].tolist(), [], G['T'].tolist()); me.update()
    ob = bpy.data.objects.new('lo', me); bpy.context.scene.collection.objects.link(ob)
    at = me.attributes.new('src', 'INT', 'POINT'); at.data.foreach_set('value', np.arange(len(G['V']), dtype=np.int32))
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = ratio; md.use_collapse_triangulate = True
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2 = e.to_mesh(); m2.calc_loop_triangles()
    t = np.empty(len(m2.loop_triangles) * 3, int); m2.loop_triangles.foreach_get('vertices', t)
    src = np.empty(len(m2.vertices), np.int32); m2.attributes['src'].data.foreach_get('value', src)
    e.to_mesh_clear(); drop(ob); return src[t].reshape(-1, 3)


def write(B, G, cut, path):
    lo, hi = G['V'].min(0), G['V'].max(0)
    if cut: lo[0] = min(lo[0], -G['V'][cut[0]:, 0].max())
    ext = np.maximum(hi - lo, 1e-6); it = 'u2' if len(G['V']) < 65536 else 'u4'
    meta = dict(B.meta)
    if cut: meta['mirror'] = cut + [[B.bi[_other(n)] for n, *_ in B.bones]]
    L = None
    if B.low < 1:
        c = cut[1] // 3 if cut else len(G['T'])
        a = lower({**G, 'T': G['T'][:c]}, B.low) if c else np.zeros((0, 3), int); b = lower({**G, 'T': G['T'][c:]}, B.low) if cut else np.zeros((0, 3), int)
        L = np.concatenate([a, b]); meta['lowCut'] = len(a) * 3
    P = Pack(name=B.name, lo=lo.round(5).tolist(), ext=ext.round(5).tolist(), bones=[[n, p, *a.round(4).tolist()] for n, p, a in B.bones], **meta)
    P.add('pos', np.round((G['V'] - lo) / ext * 65535), 'u2'); P.add('nrm', np.round(G['N'] * 127), 'i1'); P.add('uv', np.round(np.clip(G['UV'], 0, 1) * 65535), 'u2')
    w = np.round(G['W'] * 255).astype(int); w[:, 0] += 255 - w.sum(1); i = G['I'].copy(); i[w == 0] = 0
    P.add('si', i, 'u1'); P.add('sw', w, 'u1'); P.add('idx', G['T'], it)
    if L is not None: P.add('lidx', L, it)
    P.save(path); return len(L) if L is not None else 0


def build(B, fast=False, out=OUT):
    t0 = time.time(); os.makedirs(out, exist_ok=True); size = B.size // 2 if fast else B.size
    log = lambda s: print(f'{B.name}: {s} ({time.time() - t0:.0f}s)', flush=True)
    parts = [mesh_piece(B, p, fast) for p in B.pieces]; log(f'{len(parts)} pieces, {sum(len(q["t"]) for q in parts)} tris')
    unwrap(parts, size); [split(q) for q in parts]; log('unwrapped')
    occlusion(B, parts, 10 if fast else 20); log('occluded')
    c, n, o = bake(B, parts, size); log('baked')
    save(c, f'{out}/{B.name}_c.webp', 84); save(n, f'{out}/{B.name}_n.webp', B.nq, B.nsize and (B.nsize // 2 if fast else B.nsize)); save(o, f'{out}/{B.name}_o.webp', 85, size // 2)
    G, cut = assemble(B, parts); low = write(B, G, cut, f'{out}/{B.name}.slk')
    full = len(G['T']) + ((len(G['T']) - cut[1] // 3) if cut else 0); log(f'{full} tris, {len(G["V"])} stored verts, {low} stored low tris')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    fast = '--fast' in args; out = args[args.index('--out') + 1] if '--out' in args else OUT
    names = [a for a in args if not a.startswith('--') and a != out]
    names = names[0].split(',') if names else ['chasmfiend', 'thunderclast', 'chull', 'axehound', 'whitespine', 'larkin', 'unmade']
    sys.modules['build'] = sys.modules['__main__']
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in names: build(importlib.import_module(n).make(), fast, out)
