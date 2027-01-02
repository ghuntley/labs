"""Surface classes, texture baking and packing."""
import os, json, subprocess, math, shutil
import numpy as np
from scipy import ndimage
from PIL import Image
from kit import *

# Surface classes understood by folk/runtime/shade.js (keep in sync).
# name: (id, default roughness)
CLS = dict(skin=0, cloth=1, velvet=2, silk=3, leather=4, metal=5, hair=6, fur=7, gloss=8, mouth=9, felt=10, foliage=11, gem=12, brow=13, croc=14, knit=15, mail=16, feather=17, glow=18, horn=19, lash=20, brocade=21, straw=22, lip=23, card=24, plume=25, lace=26, strand=27, tooth=28, tear=29, wet=30)
ROUGH = dict(skin=0.5, cloth=0.85, velvet=0.8, silk=0.38, leather=0.5, metal=0.3, hair=0.45, fur=0.8, gloss=0.2, mouth=0.3, felt=0.9, foliage=0.6, gem=0.1, brow=0.7, croc=0.55, knit=0.9, mail=0.4, feather=0.7, glow=0.4, horn=0.4, lash=0.6, brocade=0.6, straw=0.8, lip=0.38, card=0.45, plume=0.7, lace=0.8, strand=0.4, tooth=0.25, tear=0.08, wet=0.35)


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
        self.col = np.tile(mat.col, (self.n, 1)); self.rough = np.full(self.n, mat.rough); self.h = np.zeros(self.n); self.crease = None; self.mask = np.full(self.n, float(mat.mask))
        # dye weights: how much of the colour follows the material's two recolourable slots
        self.da = np.full(self.n, 1.0 if mat.kw.get('dye') else 0.0); self.db = np.zeros(self.n)
        self.keep = bool(mat.kw.get('keepdye'))

    def __getitem__(self, k): return self.a[k] if k in self.a else np.zeros(self.n)
    def get(self, k, d=0.0): return self.a[k] if k in self.a else np.full(self.n, d)
    def mix(self, col, w):
        w = np.clip(np.asarray(w, float), 0, 1)[:, None]; c = rgb(col) if isinstance(col, (str, tuple)) or np.ndim(col) == 1 else col
        self.col = self.col * (1 - w) + c * w
        if not self.keep: self.da = self.da * (1 - w[:, 0]); self.db = self.db * (1 - w[:, 0])
        return self
    def tone(self, col, w):
        """Mix in a colour that stays dyed."""
        k = self.keep; self.keep = True; self.mix(col, w); self.keep = k; return self
    def dye2(self, col, w):
        """Paint the second dye slot."""
        w = np.clip(np.asarray(w, float), 0, 1) * np.ones(self.n); self.tone(col, w); self.da = self.da * (1 - w); self.db = self.db * (1 - w) + w; return self
    def dye1(self, col, w):
        w = np.clip(np.asarray(w, float), 0, 1) * np.ones(self.n); self.tone(col, w); self.db = self.db * (1 - w); self.da = self.da * (1 - w) + w; return self
    def put(self, col, w, mode=0):
        """mode 0 fixed colour, 1 first dye, 2 second dye, 3 keep whatever dye is there."""
        return (self.mix, self.dye1, self.dye2, self.tone)[mode](col, w)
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
def unwrap(meshes, size, pad=4):
    """Give every mesh atlas coords in a['st']. Meshes with meta['keepuv'] reuse a['kuv'] (0..1 islands, pre-scaled in metres)."""
    import xatlas
    at = xatlas.Atlas()
    tot = sum(np.linalg.norm(m.fnormals(), axis=1).sum() * 0.5 * (m.meta['mat'].dens * m.meta.get('dens', 1.0)) ** 2 for m in meshes)
    texel = math.sqrt(tot / 0.6) / size
    for m in meshes:
        d = m.meta['mat'].dens * m.meta.get('dens', 1.0)
        if 'kuv' in m.a:   # pre-laid islands go in as flat sheets
            q2 = m.a['kuv'] * d; ext = np.ptp(q2, 0)
            # slivers narrower than a few texels would catch no colour at all
            if not m.meta.get('keepuv') and ext.min() > 0 and ext.min() < texel * 5: q2 = (q2 - q2.min(0)) * np.maximum(1, texel * 5 / ext)
            q = np.hstack([q2, np.zeros((len(m.v), 1))]); at.add_mesh(f32(q), np.ascontiguousarray(m.f, np.uint32))
        else: at.add_mesh(f32(m.v * d), np.ascontiguousarray(m.f, np.uint32), f32(m.n))
    co = xatlas.ChartOptions(); co.max_iterations = 2
    po = xatlas.PackOptions(); po.resolution = size; po.padding = pad; po.bilinear = True; po.blockAlign = True
    at.generate(co, po)
    if at.atlas_count > 1:
        po.texels_per_unit = at.texels_per_unit * 0.97 / math.sqrt(at.atlas_count) * 1.3
        for _ in range(12):
            at.generate(co, po)
            if at.atlas_count == 1: break
            po.texels_per_unit *= 0.93
    out = []
    for i, m in enumerate(meshes):
        vm, f, uv = at[i]
        o = m.take(vm.astype(np.int64), f.astype(np.int64)); o.a['st'] = uv.astype(float); o.a['src'] = vm.astype(float)
        lost = (uv == 0).all(1)
        if lost.any() and not lost.all():
            from scipy.spatial import cKDTree
            # the charter drops slivers; give their corners the texels of a kept neighbour in the same triangle
            st = o.a['st']; known = ~lost
            for _ in range(4):
                for k in range(3):
                    for j in (1, 2):
                        a_, b_ = o.f[:, k], o.f[:, (k + j) % 3]; sel = ~known[a_] & known[b_]
                        st[a_[sel]] = st[b_[sel]]; known[a_[sel]] = True
                if known.all(): break
            if not known.all(): st[~known] = st[known][cKDTree(o.v[known]).query(o.v[~known])[1]]
        # a triangle bridging two islands would paint over its neighbours: fold it onto one corner
        q = o.a['st'][o.f]; P3 = o.v[o.f]
        e2 = np.linalg.norm(q - np.roll(q, 1, 1), axis=2).max(1); e3 = np.linalg.norm(P3 - np.roll(P3, 1, 1), axis=2).max(1)
        ratio = e2 / np.maximum(e3, 1e-5); med = np.median(ratio[ratio > 0]) if (ratio > 0).any() else 0
        bad = np.where((ratio > med * 8) & (e2 > 0.03))[0]
        if len(bad):
            src = o.f[bad].ravel(); nv = len(o.v); st = np.repeat(o.a['st'][o.f[bad, 0]], 3, 0)
            f2 = o.f.copy(); f2[bad] = nv + np.arange(len(src)).reshape(-1, 3)
            o2 = o.take(np.r_[np.arange(nv), src], f2); o2.a['st'][nv:] = st; o = o2
        out.append(o)
    return out


def dilate(img, mask, it=8):
    """Bleed colours outward into empty texels."""
    idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


def bake(meshes, size, ao=None, ss=1):
    """Bake albedo and surface maps for unwrapped meshes. Returns (C, S) float images, row 0 = v 0."""
    W = H = size
    C = np.zeros((H * W, 3)); R = np.zeros(H * W); Hh = np.zeros(H * W); K_ = np.zeros(H * W); DA = np.zeros(H * W); DB = np.zeros(H * W)
    Nw = np.zeros((H * W, 3)); Pw = np.zeros((H * W, 3)); Tw = np.zeros((H * W, 3)); Bw = np.zeros((H * W, 3))
    owner = np.full(H * W, -1, np.int32)
    hasN = np.zeros(H * W, bool); DN = np.zeros((H * W, 3)); bake.crease = None; CR = None
    vo = np.cumsum([0] + [len(m.v) for m in meshes]); fo = np.cumsum([0] + [len(m.f) for m in meshes])
    I = np.zeros(W * H, np.int32); Bc = np.zeros((W * H, 2), np.float32)
    allst = f32(np.vstack([m.a['st'] for m in meshes])); allf = i32(np.vstack([m.f + o for m, o in zip(meshes, vo)]))
    K.raster_uv(ptr(allst), ptr(allf), len(allf), W, H, ptr(I), ptr(Bc))
    valid = np.where(I >= 0)[0]; who = np.searchsorted(fo, I[valid], 'right') - 1
    order = np.argsort(who, kind='stable'); valid, who = valid[order], who[order]
    cuts = np.searchsorted(who, np.arange(len(meshes) + 1))
    for mi, m in enumerate(meshes):
        st = m.a['st']; sel = valid[cuts[mi]:cuts[mi + 1]]
        if not len(sel): continue
        f = m.f[I[sel] - fo[mi]]; b = Bc[sel].astype(float); w = np.stack([1 - b[:, 0] - b[:, 1], b[:, 0], b[:, 1]], 1)
        smp = lambda X: np.einsum('ij,ij...->i...', w, X[f])
        P = smp(m.v); N = norm(smp(m.n))
        a = {k: smp(x) for k, x in m.a.items() if k not in ('st', 'src', 'col', 'kuv') and x.dtype.kind == 'f'}
        t, tw = tangents(m.v, m.n, st, m.f)
        T = smp(t); T = norm(T - N * (N * T).sum(1, keepdims=True)); Bt = np.cross(N, T) * tw[f[:, 0]][:, None]
        tx = eval_paint(m.meta['mat'], P, N, a)
        C[sel] = tx.col; R[sel] = tx.rough; Hh[sel] = tx.h; K_[sel] = tx.mask; DA[sel] = tx.da; DB[sel] = tx.db
        Nw[sel] = N; Pw[sel] = P; Tw[sel] = T; Bw[sel] = Bt; owner[sel] = mi
        if getattr(tx, 'nrm', None) is not None: DN[sel] = tx.nrm; hasN[sel] = True
        if tx.crease is not None:
            if CR is None: CR = np.full((H * W, 3), 0.5)
            CR[sel] = tx.crease
    mask = (owner >= 0).reshape(H, W)
    img = lambda X: X.reshape((H, W) + X.shape[1:])
    own = img(owner); h = img(Hh); Pm = img(Pw); Nm = img(Nw); Tm = img(Tw); Bm = img(Bw)
    # height gradient in uv space, respecting chart borders (same owner and nearby position)
    def grad(ax):
        hp, hm = np.roll(h, -1, ax), np.roll(h, 1, ax)
        pp, pm = np.roll(Pm, -1, ax), np.roll(Pm, 1, ax)
        op, om = np.roll(own, -1, ax) == own, np.roll(own, 1, ax) == own
        dp, dm = np.linalg.norm(pp - Pm, axis=2), np.linalg.norm(pm - Pm, axis=2)
        lim = np.median(dp[op & mask]) * 4 if (op & mask).any() else 1
        op &= dp < lim; om &= dm < lim
        num = np.where(op, hp - h, 0) + np.where(om, h - hm, 0); den = np.where(op, dp, 0) + np.where(om, dm, 0)
        return num / np.maximum(den, 1e-7)
    gu, gv = grad(1), grad(0)
    gu, gv = np.clip(gu, -3, 3), np.clip(gv, -3, 3)
    base = np.where(img(hasN)[..., None], img(DN), Nm)
    pert = norm(base - Tm * gu[..., None] - Bm * gv[..., None])
    nx = (pert * Tm).sum(2); ny = (pert * Bm).sum(2)
    if CR is not None: bake.crease = np.clip(img(CR), 0, 1)
    Ci = dilate(img(C), mask)
    S = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, img(R), img(K_), img(DA), img(DB)], 2)
    S[~mask] = (0.5, 0.5, 0.5, 0, 0, 0)
    Si = dilate(S, mask)
    return np.clip(Ci, 0, 1), np.clip(Si, 0, 1)


def save_img(path, X, q=88, size=None, lossless=False):
    im = Image.fromarray((np.clip(X, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size and size != im.width: im = im.resize((size, size), Image.LANCZOS)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith('.png'): im.save(path)
    elif path.endswith('.jpg'): im.convert('RGB').save(path, quality=q)
    else: im.save(path, quality=q, method=5, lossless=lossless, exact=True)
    return path
