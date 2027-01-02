"""Surface classes, texture baking and packing."""
import os, json, subprocess, math, shutil
import numpy as np
from scipy import ndimage
from PIL import Image
from kit import *

# Surface classes understood by cast/runtime/shade.js (keep in sync).
# name: (id, default roughness)
CLS = dict(skin=0, cloth=1, velvet=2, silk=3, leather=4, metal=5, hair=6, fur=7, gloss=8, mouth=9, felt=10, foliage=11, gem=12, brow=13, croc=14, knit=15, mail=16, feather=17, glow=18, horn=19, lash=20, brocade=21, straw=22, lip=23, card=24, plume=25, lace=26, tooth=27)
ROUGH = dict(skin=0.5, cloth=0.85, velvet=0.8, silk=0.38, leather=0.5, metal=0.3, hair=0.45, fur=0.8, gloss=0.2, mouth=0.3, felt=0.9, foliage=0.6, gem=0.1, brow=0.7, croc=0.55, knit=0.9, mail=0.4, feather=0.7, glow=0.4, horn=0.4, lash=0.6, brocade=0.6, straw=0.8, lip=0.38, card=0.45, plume=0.7, lace=0.8, tooth=0.25)


class Mat:
    """A painted surface. paint(tx) may return dict(col=, rough=, h=, mask=) with per-texel arrays.
    col is sRGB 0..1; h is height in metres."""

    def __init__(self, cls='cloth', col='#808080', rough=None, paint=None, mask=0.0, dens=1.0, emit=0.0, **kw):
        self.cls, self.col, self.rough, self.paint, self.mask, self.dens, self.kw = cls, rgb(col), ROUGH[cls] if rough is None else rough, paint, mask, dens, kw
        self.emit = emit

    def but(self, **kw):
        m = Mat.__new__(Mat); m.__dict__.update(self.__dict__); m.kw = dict(self.kw)
        for k, v in kw.items():
            if k == 'col': v = rgb(v)
            if k in ('cls', 'col', 'rough', 'paint', 'mask', 'dens', 'emit'): setattr(m, k, v)
            else: m.kw[k] = v
        if 'cls' in kw and 'rough' not in kw: m.rough = ROUGH[kw['cls']]
        return m


def M(cls, col, rough=None, paint=None, **kw): return Mat(cls, col, rough, paint, **kw)


class Texels:
    """Attributes of the texels being painted."""
    def __init__(self, P, N, a, mat):
        self.P, self.N, self.a, self.mat = P, N, a, mat
        self.x, self.y, self.z = P[:, 0], P[:, 1], P[:, 2]
        self.n = len(P)
        self.uv = a.get('uv', np.zeros((self.n, 2)))
        self.u, self.v = self.uv[:, 0], self.uv[:, 1]
        self.col = np.tile(mat.col, (self.n, 1)); self.rough = np.full(self.n, mat.rough); self.h = np.zeros(self.n); self.mask = np.full(self.n, float(mat.mask))
        self.cavity = None; self.pore = None   # skin data: 1 open .. 0 deep in a crease; strength of micro detail
        self.wrinkle = None                    # height of expression-driven wrinkles, metres

    def __getitem__(self, k): return self.a[k] if k in self.a else np.zeros(self.n)
    def get(self, k, d=0.0): return self.a[k] if k in self.a else np.full(self.n, d)
    def mix(self, col, w):
        w = np.clip(np.asarray(w, float), 0, 1)[:, None]; c = rgb(col) if isinstance(col, (str, tuple)) or np.ndim(col) == 1 else col
        self.col = self.col * (1 - w) + c * w; return self
    def mul(self, f):
        f = np.asarray(f, float); self.col = self.col * (f[:, None] if f.ndim == 1 else f); return self
    def noise(self, s, o=3, seed=0): return fbm(self.P, s, o, seed)


def shade(m, mat, **attrs):
    """Assign a material to a mesh (and a preview colour)."""
    m.meta['mat'] = mat; m.fill('col', mat.col)
    for k, v in attrs.items(): m.a[k] = np.asarray(v, float)
    if m.n is None: m.normals()
    return m


def eval_paint(mat, P, N, a):
    t = Texels(P, N, a, mat)
    if 'vcol' in a: t.col = a['vcol'].copy()
    if mat.paint:
        for fn in (mat.paint if isinstance(mat.paint, (list, tuple)) else [mat.paint]):
            r = fn(t)
            if isinstance(r, dict):
                for k, v in r.items(): setattr(t, k, v)
    return t


def tangents(P, N, UV, F):
    """Per-vertex tangents; mirrored exactly in runtime/pack.js."""
    e1 = P[F[:, 1]] - P[F[:, 0]]; e2 = P[F[:, 2]] - P[F[:, 0]]
    d1 = UV[F[:, 1]] - UV[F[:, 0]]; d2 = UV[F[:, 2]] - UV[F[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    r = np.where(np.abs(det) > 1e-14, 1 / np.where(det == 0, 1, det), 0)[:, None]
    T = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * r; B = (e2 * d1[:, :1] - e1 * d2[:, :1]) * r
    ta = np.zeros_like(P); ba = np.zeros_like(P)
    for k in range(3): np.add.at(ta, F[:, k], T); np.add.at(ba, F[:, k], B)
    t = ta - N * (N * ta).sum(1, keepdims=True)
    bad = np.linalg.norm(t, axis=1) < 1e-12
    if bad.any(): t[bad] = np.cross(N[bad], [0.3, 1, 0.1])
    t = norm(t); w = np.where((np.cross(N, t) * ba).sum(1) < 0, -1., 1.)
    return t, w


# ------------------------------------------------------------------ atlas
def _pack(at, size, pad):
    co = xatlas_mod().ChartOptions(); co.max_iterations = 2
    po = xatlas_mod().PackOptions(); po.resolution = size; po.padding = pad; po.bilinear = True; po.blockAlign = True
    at.generate(co, po)
    if at.atlas_count > 1:
        po.texels_per_unit = at.texels_per_unit * 0.97 / math.sqrt(at.atlas_count) * 1.3
        for _ in range(16):
            at.generate(co, po)
            if at.atlas_count == 1: break
            po.texels_per_unit *= 0.93
    return at


def xatlas_mod():
    import xatlas
    return xatlas


def _taken(m, res):
    vm, f, uv = res
    vm, f = vm.astype(np.int64), np.array(f, np.int64)
    # the charter may hand back mirrored charts retriangulated with reversed winding: keep our own faces
    if len(f) == len(m.f) and len(np.unique(vm)) == len(vm) and (f != -1).all():
        back = np.full(len(m.v), -1); back[vm] = np.arange(len(vm)); g = back[m.f]
        if (g >= 0).all(): f = g
    o = m.take(vm, f); o.a['st'] = uv.astype(float); o.a['src'] = vm.astype(float)
    lost = (uv == 0).all(1)
    if lost.any() and not lost.all():
        # the charter drops slivers; let them borrow the nearest texels
        from scipy.spatial import cKDTree
        o.a['st'][lost] = o.a['st'][~lost][cKDTree(o.v[~lost]).query(o.v[lost])[1]]
    return o


def unwrap(meshes, size, pad=4):
    """Give every mesh atlas coords in a['st']. Meshes with a['kuv'] bring their own islands (in metres).
    The rest are charted first; then every island is packed as it is, so none is cut apart or stretched across the atlas."""
    xatlas = xatlas_mod(); u32 = lambda a: np.array(a, np.uint32, order='C')   # the charter rewrites its input
    dens = [m.meta['mat'].dens * m.meta.get('dens', 1.0) for m in meshes]
    tot = sum(np.linalg.norm(m.fnormals(), axis=1).sum() * 0.5 * d ** 2 for m, d in zip(meshes, dens))
    texel = math.sqrt(tot / 0.6) / size
    auto = [i for i, m in enumerate(meshes) if 'kuv' not in m.a]
    src = list(meshes); lay = [None] * len(meshes)
    if auto:
        at = xatlas.Atlas()
        for i in auto: at.add_mesh(f32(meshes[i].v * dens[i]), u32(meshes[i].f), f32(meshes[i].n))
        _pack(at, size, pad)
        k = at.width / at.texels_per_unit
        for j, i in enumerate(auto):
            o = unstretch(_taken(meshes[i], at[j])); src[i] = o; lay[i] = o.a['st'] * k
    for i, m in enumerate(meshes):
        if 'kuv' not in m.a: continue
        q2 = m.a['kuv'] * dens[i]; ext = np.ptp(q2, 0)
        # slivers narrower than a few texels would catch no colour at all
        if not m.meta.get('keepuv') and ext.min() > 0 and ext.min() < texel * 5: q2 = (q2 - q2.min(0)) * np.maximum(1, texel * 5 / ext)
        lay[i] = q2 - q2.min(0)
    at = xatlas.Atlas()
    for o, q in zip(src, lay): at.add_uv_mesh(np.array(q, np.float32, order='C'), u32(o.f))
    _pack(at, size, pad)
    return [unstretch(_taken(o, at[i])) for i, o in enumerate(src)]


def unstretch(o, lim=12.0):
    """Faces whose corners landed in different charts would smear across the atlas; pin them to one texel."""
    st = o.a['st'][o.f]; e1, e2, e3 = st[:, 1] - st[:, 0], st[:, 2] - st[:, 0], st[:, 2] - st[:, 1]
    l2 = np.maximum.reduce([np.linalg.norm(e, axis=1) for e in (e1, e2, e3)])
    V = o.v[o.f]; l3 = np.maximum.reduce([np.linalg.norm(V[:, (i + 1) % 3] - V[:, i], axis=1) for i in range(3)])
    r = l2 / np.maximum(l3, 1e-6); med = np.median(r[r > 0]) if (r > 0).any() else 0
    bad = np.where((r > med * lim) & (l2 > 0.02))[0]
    if not len(bad): return o
    # the shortest uv edge is most likely inside one chart
    L = np.stack([np.linalg.norm(e, axis=1) for e in (e1, e3, e2)], 1)[bad]; pick = o.f[bad, L.argmin(1)]
    n0 = len(o.v); src = o.f[bad].ravel(); f = o.f.copy(); f[bad] = n0 + np.arange(len(src)).reshape(-1, 3)
    idx = np.concatenate([np.arange(n0), src]); st2 = np.vstack([o.a['st'], np.repeat(o.a['st'][pick], 3, 0)])
    order = np.argsort(idx, kind='stable'); inv = np.empty_like(order); inv[order] = np.arange(len(order))   # keep locality
    q = o.take(idx[order], inv[f]); q.a['st'] = st2[order]
    return q.clean()


def dilate(img, mask, it=8):
    """Bleed colours outward into empty texels."""
    idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


def bake(meshes, size, ao=None, ss=1, extra=None):
    """Bake albedo and surface maps for unwrapped meshes. Returns (C, S) float images, row 0 = v 0.
    extra: a dict that receives 'skin' (cavity, pore) and 'wrinkle' (normal xy, depth) when painters supply them."""
    W = H = size
    SK = np.tile([1.0, 0.5], (H * W, 1)); WR = np.zeros(H * W); has_sk = has_wr = False
    C = np.zeros((H * W, 3)); R = np.zeros(H * W); Hh = np.zeros(H * W); K_ = np.zeros(H * W)
    Nw = np.zeros((H * W, 3)); Pw = np.zeros((H * W, 3)); Tw = np.zeros((H * W, 3)); Bw = np.zeros((H * W, 3))
    owner = np.full(H * W, -1, np.int32)
    hasN = np.zeros(H * W, bool); DN = np.zeros((H * W, 3))
    vo = np.cumsum([0] + [len(m.v) for m in meshes]); fo = np.cumsum([0] + [len(m.f) for m in meshes])
    I = np.zeros(W * H, np.int32); Bc = np.zeros((W * H, 2), np.float32)
    allst = f32(np.vstack([m.a['st'] for m in meshes])); allf = i32(np.vstack([m.f + o for m, o in zip(meshes, vo)]))
    K.raster_uv(ptr(allst), ptr(allf), len(allf), W, H, ptr(I), ptr(Bc))
    valid = np.where(I >= 0)[0]; who = np.searchsorted(fo, I[valid], 'right') - 1
    order = np.argsort(who, kind='stable'); valid, who = valid[order], who[order]
    cuts = np.searchsorted(who, np.arange(len(meshes) + 1))
    for mi, m in enumerate(meshes):
        st = m.a['st']; sel = valid[cuts[mi]:cuts[mi + 1]]
        if len(sel) >= max(4, len(m.f) // 50):
            f = m.f[I[sel] - fo[mi]]; b = Bc[sel].astype(float); w = np.stack([1 - b[:, 0] - b[:, 1], b[:, 0], b[:, 1]], 1)
        else:
            # slivers that caught no texel centre still need their colour
            c = np.clip((st[m.f].mean(1) * size).astype(int), 0, size - 1); sel, u = np.unique(c[:, 1] * W + c[:, 0], return_index=True)
            keep = I[sel] < 0
            if not keep.any():
                if len(valid[cuts[mi]:cuts[mi + 1]]) or valid.size: continue
                keep[:] = True
            sel, f = sel[keep], m.f[u[keep]]; w = np.full((len(f), 3), 1 / 3)
        smp = lambda X: np.einsum('ij,ij...->i...', w, X[f])
        P = smp(m.v); N = norm(smp(m.n))
        a = {k: smp(x) for k, x in m.a.items() if k not in ('st', 'src', 'col', 'kuv') and x.dtype.kind == 'f'}
        t, tw = tangents(m.v, m.n, st, m.f)
        T = smp(t); T = norm(T - N * (N * T).sum(1, keepdims=True)); Bt = np.cross(N, T) * tw[f[:, 0]][:, None]
        tx = eval_paint(m.meta['mat'], P, N, a)
        C[sel] = tx.col; R[sel] = tx.rough; Hh[sel] = tx.h; K_[sel] = tx.mask
        if tx.cavity is not None or tx.pore is not None:
            has_sk = True
            if tx.cavity is not None: SK[sel, 0] = tx.cavity
            if tx.pore is not None: SK[sel, 1] = tx.pore
        if tx.wrinkle is not None: has_wr = True; WR[sel] = tx.wrinkle
        Nw[sel] = N; Pw[sel] = P; Tw[sel] = T; Bw[sel] = Bt; owner[sel] = mi
        if getattr(tx, 'nrm', None) is not None: DN[sel] = tx.nrm; hasN[sel] = True
    mask = (owner >= 0).reshape(H, W)
    img = lambda X: X.reshape((H, W) + X.shape[1:])
    own = img(owner); h = img(Hh); Pm = img(Pw); Nm = img(Nw); Tm = img(Tw); Bm = img(Bw)
    # height gradient in uv space, respecting chart borders (same owner and nearby position)
    steps = {}
    def step(ax):
        if ax not in steps:
            op, om = np.roll(own, -1, ax) == own, np.roll(own, 1, ax) == own
            dp, dm = np.linalg.norm(np.roll(Pm, -1, ax) - Pm, axis=2), np.linalg.norm(np.roll(Pm, 1, ax) - Pm, axis=2)
            ok = op & mask; lim = np.ones(len(meshes) + 1)
            if ok.any():
                # per mesh, since islands differ in density
                o_, d_ = own[ok], dp[ok]; srt = np.lexsort((d_, o_)); o_, d_ = o_[srt], d_[srt]
                ids, st_, cnt = np.unique(o_, return_index=True, return_counts=True); lim[ids] = d_[st_ + cnt // 2] * 4
            L_ = lim[own]; steps[ax] = (op & (dp < L_), om & (dm < L_), dp, dm)
        return steps[ax]
    def grad(ax, h=h):
        hp, hm = np.roll(h, -1, ax), np.roll(h, 1, ax)
        op, om, dp, dm = step(ax)
        num = np.where(op, hp - h, 0) + np.where(om, h - hm, 0); den = np.where(op, dp, 0) + np.where(om, dm, 0)
        return num / np.maximum(den, 1e-7)
    gu, gv = grad(1), grad(0)
    gu, gv = np.clip(gu, -3, 3), np.clip(gv, -3, 3)
    base = np.where(img(hasN)[..., None], img(DN), Nm)
    pert = norm(base - Tm * gu[..., None] - Bm * gv[..., None])
    nx = (pert * Tm).sum(2); ny = (pert * Bm).sum(2)
    Ci = dilate(img(C), mask)
    S = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, img(R), img(K_)], 2)
    S[~mask] = (0.5, 0.5, 0.5, 0)
    Si = dilate(S, mask)
    if extra is not None:
        if has_sk: extra['skin'] = np.clip(dilate(img(SK), mask), 0, 1)
        if has_wr:
            hw = img(WR); wu, wv = np.clip(grad(1, hw), -2, 2), np.clip(grad(0, hw), -2, 2)
            l = np.sqrt(1 + wu ** 2 + wv ** 2); dep = np.clip(-hw / max(np.percentile(-hw[hw < 0], 98) if (hw < 0).any() else 1, 1e-9), 0, 1)
            Wi = np.stack([-wu / l * 0.5 + 0.5, -wv / l * 0.5 + 0.5, dep], 2); Wi[~mask] = (0.5, 0.5, 0)
            extra['wrinkle'] = np.clip(dilate(Wi, mask), 0, 1)
    return np.clip(Ci, 0, 1), np.clip(Si, 0, 1)


def save_img(path, X, q=88, size=None, lossless=False):
    im = Image.fromarray((np.clip(X, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size and size != im.width: im = im.resize((size, size), Image.LANCZOS)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith('.png'): im.save(path)
    elif path.endswith('.jpg'): im.convert('RGB').save(path, quality=q)
    else: im.save(path, quality=q, method=5, lossless=lossless, exact=True)
    return path
