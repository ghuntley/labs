"""Bakes unique colour, relief and roughness for a hero into one texture atlas.
Each piece brings its own unwrap (attribute 'buv', in metres) or is unwrapped automatically, and a painter that
works on the texels covering it."""
import os, math, numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from sdf import *
from geo import *
from model import GAME


def unwrap(m, cost=2.0):
    """Automatic unwrap; returns a copy with split seams and 'buv' in metres."""
    import xatlas
    if 'n' not in m.a: m = m.copy(); m.a['n'] = m.n
    at = xatlas.Atlas(); at.add_mesh(m.v.astype(np.float32), m.f.astype(np.uint32), m.n.astype(np.float32))
    co = xatlas.ChartOptions(); co.max_cost = cost; po = xatlas.PackOptions(); po.padding = 4
    at.generate(co, po)
    vm, idx, uv = at.get_mesh(0)
    out = m.take(vm.astype(np.int64), idx.astype(np.int64))
    out.a['buv'] = uv * [at.width, at.height] / at.texels_per_unit
    return out


def islands(m, uv):
    from scipy.sparse.csgraph import connected_components
    n, lab = connected_components(adjacency(len(m), m.f), directed=False)
    return n, lab


def seam_split(m, period, axis=0, key='duv'):
    """Duplicate vertices along the wrap of a closed tube so its coordinates stay continuous."""
    uv = m[key].copy(); t = uv[m.f, axis]; span = t.max(1) - t.min(1); bad = span > period * 0.5
    if not bad.any(): return m
    f = m.f.copy(); low = (t < period * 0.5) & bad[:, None]
    need = np.unique(f[low]); mp = -np.ones(len(m), int); mp[need] = len(m) + np.arange(len(need))
    f[low] = mp[f[low]]
    out = m.take(np.concatenate([np.arange(len(m)), need]), f); out.a[key][len(m):, axis] += period
    return out


def tube_uv(m, period=None):
    """Use a swept or draped mesh's own coordinates for baking."""
    m = m.copy()
    if 'n' not in m.a: m.a['n'] = m.n
    if period is None:
        u = m['duv'][:, 0]; period = u.max() * 1.0 + (np.median(np.abs(np.diff(np.unique(np.round(u, 6))))) if len(u) > 2 else 1)
    m = seam_split(m, period)
    m.a['buv'] = m['duv'].copy(); return m


class Texels:
    """The texels of one piece: positions, normals, interpolated attributes and the outputs a painter fills."""
    def __init__(self, P, N, A_, m, texel):
        self.P, self.N, self.A, self.m, self.texel = P, N, A_, m, texel
        self.n = len(P)
        self.col = A_['col'].copy(); self.h = np.zeros(self.n); self.rough = np.zeros(self.n); self.ao = np.ones(self.n)
        self.nrm = None       # optional explicit world-space normal
        self.x, self.y, self.z = P[:, 0], P[:, 1], P[:, 2]

    def __getitem__(self, k): return self.A[k]
    def get(self, k, d=0.0): return self.A.get(k, np.full(self.n, d))
    def tint(self, c, t):
        c = hexc(c) if isinstance(c, str) else np.asarray(c, float); t = np.clip(np.asarray(t, float), 0, 1)
        self.col = self.col + (c - self.col) * (t[:, None] if t.ndim == 1 else t); return self
    def shade(self, s): self.col = self.col * (np.asarray(s, float).reshape(-1, 1) if np.ndim(s) else s); return self
    def noise(self, f, o=3, seed=0, st=(1, 1, 1)): return noise(self.P * f * A(st) + seed * 17.31, o)
    def cells(self, f, seed=0): return cells(self.P * f + seed * 7.7)
    def near(self, c, r): return np.exp(-(((self.P - A(c)) / r) ** 2).sum(1))
    def sym(self): Q = self.P.copy(); Q[:, 0] = np.abs(Q[:, 0]); return Q
    def near2(self, c, r): return np.exp(-(((self.sym() - A(c)) / r) ** 2).sum(1))


def line_dist(P, C, closed=False):
    """Distance from points to a polyline, and the parameter 0..1 along it."""
    C = np.asarray(C, float)
    if closed: C = np.concatenate([C, C[:1]])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    k = max(len(C), min(4000, int(L[-1] / 0.0015) + 2)); s = np.linspace(0, L[-1], k)
    Q = np.stack([np.interp(s, L, C[:, i]) for i in range(C.shape[1])], 1)
    d, i = cKDTree(Q).query(P); return d, s[i] / max(L[-1], 1e-9)


def stitches(T, d, s, length, at=0.01, w=0.0012, pitch=0.008, col=None, depth=0.0008):
    """A dashed seam running `at` metres from an edge. d: distance to the edge, s: position along it (0..1)."""
    on = sstep(w * 1.6, w * 0.6, np.abs(d - at)) * sstep(0.15, 0.3, np.abs(((s * length / pitch) % 1) - 0.5) * -1 + 0.5)
    T.h += on * depth; T.h -= sstep(w * 3, 0, np.abs(d - at)) * depth * 0.5
    if col is not None: T.tint(col, on * 0.85)
    else: T.shade(1 - 0.25 * on)
    return on


class Atlas:
    def __init__(self, size=2048, pad=6):
        self.size, self.pad = size, pad; self.items = []

    def add(self, m, paint=None, density=1.0, attrs=(), name='', share=None):
        """Register a mesh. Returns the mesh to use from now on (possibly split at seams)."""
        if 'buv' not in m.a: m = unwrap(m)
        elif 'n' not in m.a: m.a['n'] = m.n
        m.meta['bake'] = len(self.items)
        self.items.append(dict(m=m, paint=paint, density=density, attrs=tuple(attrs), name=name, share=share))
        return m

    def _chop(self, limit):
        """Cut oversized islands into tiles so they pack well."""
        for I in self.items:
            m = I['m']; uv = m['buv'] * I['density']
            n, lab = islands(m, uv); fl = lab[m.f[:, 0]]
            lo = np.full((n, 2), 1e9); hi = np.full((n, 2), -1e9)
            np.minimum.at(lo, lab, uv); np.maximum.at(hi, lab, uv)
            ext = hi - lo; cuts = np.maximum(1, np.ceil(ext / limit)).astype(int)
            if cuts.max() == 1: continue
            c = uv[m.f].mean(1); t = np.minimum(((c - lo[fl]) / np.maximum(ext[fl], 1e-9) * cuts[fl]).astype(int), cuts[fl] - 1)
            tile = (fl * 64 + t[:, 0]) * 64 + t[:, 1]
            key = m.f.astype(np.int64) * (1 << 24) + tile[:, None]
            uk, inv = np.unique(key.ravel(), return_inverse=True)
            o = m.take(uk >> 24, inv.reshape(-1, 3)); o.meta = m.meta
            m.__dict__.update(o.__dict__)

    def _layout(self):
        """Shelf-pack every island of every piece at the largest scale that fits."""
        tot = 0
        for I in self.items:
            q = I['m']['buv'][I['m'].f]; e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
            tot += 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() * I['density'] ** 2
        self._chop(math.sqrt(tot) * 0.45)
        boxes = []
        for it, I in enumerate(self.items):
            m = I['m']; uv = m['buv']
            n, lab = islands(m, uv); I['lab'] = lab
            used = np.unique(lab[np.unique(m.f)])
            for l in used:
                sel = np.where(lab == l)[0]; q = uv[sel]; lo, hi = q.min(0), q.max(0)
                boxes.append([it, sel, lo, np.maximum(hi - lo, 1e-5) * I['density']])
        S, pad = self.size, self.pad
        area = sum(b[3].prod() for b in boxes); scale = math.sqrt(S * S * 0.8 / area)
        order = sorted(range(len(boxes)), key=lambda i: -min(boxes[i][3]))
        for _ in range(40):
            x = y = rowh = 0; place = {}; ok = True
            for i in order:
                w, h = boxes[i][3] * scale; rot_ = h > w
                if rot_: w, h = h, w
                w, h = math.ceil(w) + 2, math.ceil(h) + 2
                if w + 2 * pad > S: ok = False; break
                if x + w + 2 * pad > S: x = 0; y += rowh; rowh = 0
                if y + h + 2 * pad > S: ok = False; break
                place[i] = (x + pad + 1, y + pad + 1, rot_); x += w + 2 * pad; rowh = max(rowh, h + 2 * pad)
            if ok: break
            scale *= 0.95
        for I in self.items: I['uv'] = np.zeros((len(I['m']), 2)); I['texel'] = 1 / (scale * I['density'])
        for i, (it, sel, lo, _) in enumerate(boxes):
            I = self.items[it]; px, py, r = place[i]
            q = (I['m']['buv'][sel] - lo) * I['density'] * scale
            if r: q = q[:, ::-1]
            I['uv'][sel] = (q + [px, py]) / S
        self.scale = scale

    def bake(self, base, q=86, nq=88, nsize=None, strength=1.0):
        """Paint every piece and write <base>_c.webp and <base>_n.webp. Returns the path pair for meta['atlas']."""
        self._layout(); S = self.size
        col = np.zeros((S, S, 3), np.float32); nrm = np.zeros((S, S, 3), np.float32); nrm[:] = (0.5, 0.5, 0.5); filled = np.zeros((S, S), bool)
        for I in self.items:
            m, uv = I['m'], I['uv']
            keys = ['col'] + [k for k in I['attrs'] if k in m.a]
            cols = [m.v, m.n, m.get('col', (0.6, 0.6, 0.6))] + [m[k].reshape(len(m), -1) for k in keys[1:]]
            X = fp(np.concatenate(cols, 1)); C = X.shape[1]
            # work inside the piece's bounding rectangle
            lo = np.maximum((uv.min(0) * S).astype(int) - 2, 0); hi = np.minimum((uv.max(0) * S).astype(int) + 3, S); W, H = hi - lo
            g = np.zeros((H, W, C), np.float32); tid = np.full((H, W), -1, np.int32)
            lib().raster(ptr(fp((uv * S - lo) / [W, H])), ptr(X), C, ptr(ip(m.f)), len(m.f), int(W), int(H), ptr(g), ptr(tid))
            on = tid >= 0; G = g[on].astype(float)
            A_ = {'col': G[:, 6:9]}; c = 9
            for k, x in zip(keys[1:], cols[3:]): A_[k] = G[:, c] if x.shape[1] == 1 else G[:, c:c + x.shape[1]]; c += x.shape[1]
            T = Texels(G[:, :3], unit(G[:, 3:6]), A_, m, I['texel']); T.tid = tid[on]
            if I['paint']: I['paint'](T)
            out = np.clip(T.col * T.ao[:, None], 0, 1)
            # per-triangle tangent frame
            f = m.f; e1, e2 = m.v[f[:, 1]] - m.v[f[:, 0]], m.v[f[:, 2]] - m.v[f[:, 0]]; d1, d2 = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]
            det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)
            Tu = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det[:, None]; Tv = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None]
            lu = np.linalg.norm(Tu, axis=1) / S; lv = np.linalg.norm(Tv, axis=1) / S       # metres per texel
            t = tid[on]
            # height slope in texture space, ignoring neighbours from other islands
            himg = np.zeros((H, W)); himg[on] = T.h
            lab = np.full((H, W), -1); lab[on] = I['lab'][f[t, 0]]
            def slope(ax):
                a = np.roll(himg, -1, ax); b = np.roll(himg, 1, ax); la = np.roll(lab, -1, ax) == lab; lb = np.roll(lab, 1, ax) == lab
                a = np.where(la, a, himg); b = np.where(lb, b, himg); return ((a - b) / np.maximum(la.astype(int) + lb, 1))[on]
            su = -slope(1) / np.maximum(lu[t], I['texel'] * 0.3) * strength; sv = -slope(0) / np.maximum(lv[t], I['texel'] * 0.3) * strength
            if T.nrm is not None:
                tu, tv = unit(Tu[t]), unit(Tv[t]); dn = T.nrm - T.N * (T.nrm * T.N).sum(1, keepdims=True)
                su = su + (dn * tu).sum(1); sv = sv + (dn * tv).sum(1)
            l = np.hypot(su, sv); k = np.minimum(1, 0.95 / np.maximum(l, 1e-9)); su, sv = su * k, sv * k
            sub = (slice(lo[1], hi[1]), slice(lo[0], hi[0]))
            col[sub][on] = out; nrm[sub][on] = np.stack([su * 0.5 + 0.5, sv * 0.5 + 0.5, np.clip(0.5 + T.rough, 0, 1)], 1); filled[sub][on] = True
            m.a['uv1'] = uv; m.a['baked'] = np.ones(len(m))
            # keep a matching vertex colour for the lowest tier
            if len(out):
                px = np.clip((uv * S - lo).astype(int), 0, [W - 1, H - 1]); ci = np.zeros((H, W, 3)); ci[on] = out
                _, (iy, ix) = ndimage.distance_transform_edt(~on, return_indices=True)
                m.a['col'] = ci[iy[px[:, 1], px[:, 0]], ix[px[:, 1], px[:, 0]]]
        _, (iy, ix) = ndimage.distance_transform_edt(~filled, return_indices=True)
        col = col[iy, ix]; nrm = nrm[iy, ix]
        self.col, self.nrm = col, nrm
        path = base if os.path.isabs(base) else os.path.join(GAME, base)
        save(path + '_c.webp', col, q)
        if nsize and nsize != S:
            from PIL import Image
            nrm = np.asarray(Image.fromarray((nrm * 255).astype(np.uint8)).resize((nsize, nsize), Image.LANCZOS))
        save(path + '_n.webp', nrm, nq)
        print(f'{base}: atlas {os.path.getsize(path + "_c.webp") // 1024}+{os.path.getsize(path + "_n.webp") // 1024} KiB, {self.scale:.0f} px/m', flush=True)
        rel = base.replace(WORK + '/wip', 'wip')
        return [rel + '_c.webp', rel + '_n.webp']
