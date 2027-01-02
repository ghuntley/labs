"""Turns garments into one game mesh with a shared texture atlas.

Maps (all linear):
  n  R,G tangent-space normal (x right, y up the image), B ambient occlusion
  s  R albedo scale (0.5 = 1), G roughness offset (0.5 = 0), B blend toward the slot's second colour
  m  R wear, G dirt, B relief height (0.5 = mid)
"""
import numpy as np, cv2, time
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import *
from .field import Rays, occlusion, sample_surface
from . import block as bk
from .folds import FoldSet, strokes, Strokes
from . import wrinkle
from .recipe import FABRICS


def tangents(V, N, uv, T):
    """Per-vertex tangents for v-up UVs. Returns [n,4]."""
    p0, p1, p2 = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; t0, t1, t2 = uv[T[:, 0]], uv[T[:, 1]], uv[T[:, 2]]
    e1, e2, d1, d2 = p1 - p0, p2 - p0, t1 - t0, t2 - t0
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = 1 / np.where(np.abs(det) < 1e-14, 1e-14, det)
    t = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * r[:, None]; b = (e2 * d1[:, :1] - e1 * d2[:, :1]) * r[:, None]
    a = np.minimum(np.abs(det), 1e-3)[:, None] ** 0.5 + 1e-9
    Ta = np.zeros_like(V); Ba = np.zeros_like(V)
    for i in range(3):
        np.add.at(Ta, T[:, i], norm(t) * a); np.add.at(Ba, T[:, i], norm(b) * a)
    Ta = Ta - N * (Ta * N).sum(1, keepdims=True)
    bad = np.linalg.norm(Ta, axis=1) < 1e-12
    if bad.any(): Ta[bad] = np.cross(N[bad], [0.3, 0.9, 0.1])
    Ta = norm(Ta); w = np.where((np.cross(N, Ta) * Ba).sum(1) < 0, -1.0, 1.0)
    return np.concatenate([Ta, w[:, None]], 1)


def polyline_dist(P, lines, reach=0.05):
    """Distance from points to 3D polylines and arc length at the closest point."""
    pts, arc = [], []
    for L in lines:
        L = np.asarray(L, float)
        if len(L) < 2: continue
        seg = np.linalg.norm(np.diff(L, axis=0), axis=1); s = np.r_[0, np.cumsum(seg)]
        n = max(2, int(s[-1] / 0.0015)); t = np.linspace(0, s[-1], n)
        pts.append(np.stack([np.interp(t, s, L[:, i]) for i in range(3)], 1)); arc.append(t)
    if not pts: return np.full(len(P), reach), np.zeros(len(P))
    pts, arc = np.concatenate(pts), np.concatenate(arc)
    d, i = cKDTree(pts).query(P, distance_upper_bound=reach, workers=-1)
    ok = np.isfinite(d); out = np.full(len(P), reach); a = np.zeros(len(P)); out[ok] = d[ok]; a[ok] = arc[i[ok]]
    return out, a


def iso_lines(V, T, f):
    """Polylines (as segments chained loosely) where f crosses 0 on a mesh."""
    s = f[T] > 0; k = s.any(1) & ~s.all(1); T = T[k]
    segs = []
    E = {}
    pts = []
    def ep(a, b):
        key = (a, b) if a < b else (b, a)
        if key not in E:
            t = f[key[0]] / (f[key[0]] - f[key[1]]); E[key] = len(pts); pts.append(V[key[0]] + (V[key[1]] - V[key[0]]) * t)
        return E[key]
    for t in T:
        c = [ep(t[i], t[(i + 1) % 3]) for i in range(3) if (f[t[i]] > 0) != (f[t[(i + 1) % 3]] > 0)]
        if len(c) == 2: segs.append(c)
    if not segs: return []
    pts = np.array(pts); adj = {}
    for a, b in segs: adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    seen = set(); out = []
    starts = [k for k, v in adj.items() if len(v) == 1] + list(adj)
    for st in starts:
        if st in seen: continue
        line = [st]; seen.add(st); cur = st
        while True:
            nx = [q for q in adj[cur] if q not in seen]
            if not nx: break
            cur = nx[0]; seen.add(cur); line.append(cur)
        if len(line) > 3: out.append(pts[line])
    return out


class Texels:
    """Per-texel working set for one piece. Painters edit h, shade, rough, mix, wear, dirt."""
    def __init__(self, B, idx, piece):
        self.B, self.idx, self.g, self.F = B, idx, piece, B.F
        self.P = B.P[idx]; self.N = B.N[idx]; self.uv = B.muv[idx]; self.n = len(idx); self.texel = B.texel
        self.x, self.y, self.z = self.P.T
        self._c = {}

    def __getattr__(self, k):
        if k in ('h', 'shade', 'rough', 'mix', 'wear', 'dirt', 'cav'): return self.__dict__['B'].ch[k][self.idx]
        raise AttributeError(k)

    def __setattr__(self, k, v):
        if k in ('h', 'shade', 'rough', 'mix', 'wear', 'dirt', 'cav'): self.B.ch[k][self.idx] = v
        else: object.__setattr__(self, k, v)

    def attr(self, name):
        return self.B.attr(name)[self.idx]

    @property
    def C(self):
        if 'C' not in self._c: self._c['C'] = bk.coords(self.F, self.P)
        return self._c['C']

    @property
    def edge(self):
        """(distance to the open boundary, arc length along it)."""
        if 'edge' not in self._c:
            g = self.g.meta.get('trimmed') or self.g; ls = [np.concatenate([g.V[l], g.V[l[:1]]]) for l in loops(g.T) if len(l) > 4]
            self._c['edge'] = polyline_dist(self.P, ls, 0.08)
        return self._c['edge']

    def lines(self, ls, reach=0.05): return polyline_dist(self.P, ls, reach)
    def iso(self, f): return iso_lines(self.g.V, self.g.T, f(self.g.V) if callable(f) else f)

    # ---- brushes. All sizes in metres.
    def _w(self, w): return max(w, self.texel * 0.9)

    def groove(self, d, w=0.0012, depth=0.0012, dark=0.35, where=1.0):
        w = self._w(w); g = np.exp(-(d / w) ** 2) * where
        self.h = self.h - g * depth; self.shade = self.shade * (1 - dark * g); self.cav = np.maximum(self.cav, g)
        return g

    def ridge(self, d, w=0.003, height=0.001, where=1.0):
        g = np.exp(-(d / self._w(w)) ** 2) * where; self.h = self.h + g * height; return g

    def stitch(self, d, along, at=0.005, pitch=0.004, w=0.0005, thread=None, where=1.0, depth=0.0005):
        """A row of topstitching `at` metres from the line. Rows thinner than a texel fade instead of fattening."""
        thread = getattr(self, 'thread', 0.5) if thread is None else thread
        ww = max(w, self.texel * 0.6); cover = min(1.0, (w / ww) ** 0.6)
        pitch = max(pitch, self.texel * 3.5)
        q = np.abs(d) - at if at else d
        row = np.exp(-(q / ww) ** 2) * where
        ph = (along / pitch) % 1.0; dash = ss(0.0, 0.15, ph) * ss(0.85, 0.65, ph)
        st = row * dash
        self.h = self.h - np.exp(-(q / (ww * 2.5)) ** 2) * where * depth + st * depth * 0.9
        self.shade = self.shade * (1 - 0.15 * row * (1 - dash))
        if thread: self.mix = np.maximum(self.mix, np.clip(st * 1.5, 0, 1) * thread * cover)
        return st

    def seam(self, d, along=None, kind='plain', where=1.0, k=1.0):
        if kind == 'plain':
            self.groove(d, 0.0011, 0.0014 * k, 0.35, where); self.ridge(np.abs(d) - 0.004, 0.003, 0.0005 * k, where)
        elif kind == 'flat':      # felled seam with two rows of stitching
            self.groove(d, 0.0012, 0.0016 * k, 0.4, where); self.ridge(d - 0.005, 0.005, 0.0009 * k, where)
            if along is not None: self.stitch(d, along, 0.003, where=where); self.stitch(d, along, 0.009, where=where)
        elif kind == 'top':
            self.groove(d, 0.0011, 0.0014 * k, 0.35, where); self.ridge(np.abs(d) - 0.005, 0.004, 0.0006 * k, where)
            if along is not None: self.stitch(d, along, 0.006, where=where)
        elif kind == 'panel':     # hard-surface panel gap
            g = ss(self._w(0.0016) * 1.3, self._w(0.0016) * 0.6, np.abs(d)) * where
            self.h = self.h - g * 0.002 * k; self.shade = self.shade * (1 - 0.6 * g); self.cav = np.maximum(self.cav, g)
            self.wear = np.maximum(self.wear, 0.5 * np.exp(-((np.abs(d) - 0.004) / 0.002) ** 2) * where)
        elif kind == 'weld':
            self.ridge(d, 0.003, 0.0012 * k, where); self.groove(d, 0.0008, 0.0006 * k, 0.2, where)

    def pucker(self, d, along, amt=0.0006, reach=0.012, where=1.0, seed=0):
        """Small gathers beside a seam."""
        n = np.sin(along * 2 * np.pi / 0.011 + 3 * np.sin(along * 37 + seed)) * (0.5 + 0.5 * np.sin(along * 91 + seed * 2))
        self.h = self.h + n * amt * np.exp(-(np.abs(d) / reach) ** 2) * where

    def hemline(self, width=0.02, rows=1, thread=1.0, k=1.0, where=1.0):
        d, a = self.edge
        self.h = self.h + ss(width + 0.002, width - 0.002, d) * 0.0008 * k * where
        self.groove(d - width - 0.001, 0.0015, 0.0005 * k, 0.15, where)
        for i in range(rows): self.stitch(d, a, width - 0.003 - i * 0.006, thread=thread, where=where)

    def noise(self, f, oct=3, seed=0): return fbm3(self.P, f, oct, seed)

    def fill(self, mask, mix=None, shade=None, rough=None, h=None):
        if mix is not None: self.mix = lerp(self.mix, mix, mask)
        if shade is not None: self.shade = lerp(self.shade, self.shade * shade, mask)
        if rough is not None: self.rough = self.rough + rough * mask
        if h is not None: self.h = self.h + h * mask


def _auto_paint(t, g, gm):
    F = t.F; m = g.meta; kind = m['pkind']; fab = FABRICS.get(gm.slots[g.slot[0]]['fabric'], FABRICS['cotton']); cls = fab['cls']
    soft = cls in ('cloth', 'silk', 'velvet', 'synth', 'fur', 'leather') and not m.get('hard')
    seed = m.get('seed', 1)
    st = m.get('stitch')
    if st is None: st = dict(kind='plain' if cls != 'leather' else 'top', hem=0.018 if kind in ('top', 'legs', 'skirt') else 0.006, rows=1, thread=0.5)
    if st is False or not soft: st = st if isinstance(st, dict) and m.get('stitch') else {}
    thread = st.get('thread', 0.5); t.thread = thread
    # broad tonal variation
    if soft:
        t.shade = t.shade * (1 + (t.noise(9, 3, seed) - 0.5) * 0.10 * m.get('mottle', 1.0))
        t.rough = t.rough + (t.noise(14, 2, seed + 1) - 0.5) * 0.12
    else:
        t.shade = t.shade * (1 + (t.noise(12, 3, seed) - 0.5) * 0.10 * m.get('mottle', 1.0))
        t.rough = t.rough + (t.noise(20, 3, seed + 1) - 0.5) * 0.16
    # fine wrinkles
    fs = m.get('folds')
    if fs is not None and soft:
        fw = t.attr('foldw') if 'foldw' in g.va else 1.0
        # the authored creases again at texel resolution, for the sharpness geometry cannot hold
        R0 = t.attr('rest') if 'rest' in g.va else t.P; C0 = bk.coords(F, R0)
        main = fs(R0, C0) * fw
        cr = m.get('crumple', 1.0) * (0.5 if cls == 'silk' else 1.0)
        rh, rs, rf = fs.relief(R0, C0)
        t.h = t.h + main * m.get('crisp', 0.35) + (rh + rs) * m.get('fine', 0.8) * fw + rf * cr * (0.5 + 0.5 * fw)
        t.foldh = main + (rh + rs) * 1.3 * fw
    elif soft and kind in ('skirt', 'cape', 'cloth'):
        cr = m.get('crumple', 1.0); u, v = t.uv[:, 0], t.uv[:, 1]
        t.h = t.h + (wrinkle.at('hang', u, v, 0.8, 0, seed, 1.5, 1.3) * 0.0016 + wrinkle.at('fine', u, v, 0.45, 0, seed + 1) * 0.0005) * cr
    elif soft and kind in ('patch', 'band', 'collar', 'ribbon') and m.get('crumple', 0.7) > 0 and not m.get('zip'):
        cr = m.get('crumple', 0.7); u, v = t.uv[:, 0], t.uv[:, 1]
        t.h = t.h + (wrinkle.at('hang', u, v, 0.4, 0, seed + 3, 2.0) * 0.0007 + wrinkle.at('fine', u, v, 0.3, 0, seed + 4, 1.5) * 0.0006) * cr
    # seams
    if st:
        for name, f, *keep in g.meta.get('seams', []):
            if name in st.get('skip', ()): continue
            ls = t.iso(f)
            if keep: ls = [l for l in (_clip(l, keep[0](l)) for l in ls) for l in l]
            if not ls: continue
            ls = [ndimage.gaussian_filter1d(l, 1.5, axis=0, mode='nearest') for l in ls]
            d, a = t.lines(ls, 0.03)
            k2 = st.get(name, st.get('kind', 'plain'))
            if k2: t.seam(d, a, k2); t.pucker(d, a, 0.0005 * st.get('pucker', 1.0), seed=len(name))
        if st.get('hem'):
            t.hemline(st['hem'], st.get('rows', 1), thread, where=st['hem_where'](t) if st.get('hem_where') else 1.0)
    # wear and dirt placement
    d, _ = t.edge
    wk = m.get('wear', 1.0)
    small = kind in ('patch', 'band', 'collar', 'ribbon', 'trim')
    edge_w = ss((0.008 if small else 0.02) if soft else 0.008, 0.0, d) * (0.45 if small and soft else 1.0)
    rub = np.zeros(t.n)
    if kind in ('top', 'legs') or m.get('rub'):
        C = t.C; g1 = lambda x, r: np.exp(-(x / r) ** 2)
        if kind == 'top' or m.get('rub') == 'top':
            rub = C['arm'] * (g1(C['ta'] - 1.0, 0.25) * (0.3 + 0.7 * ss(1.2, 2.6, np.abs(C['aa']))) + 0.6 * ss(1.6, 1.95, C['ta']))
            rub = np.maximum(rub, 0.5 * ss(0.5, 0.9, t.N[:, 1]) * ss(F.y(1.36), F.y(1.44), t.y))
            rub = np.maximum(rub, 0.35 * (1 - C['arm']) * g1(t.y - F.y(1.15), 0.12) * ss(0.3, 0.9, t.N[:, 2]))
        else:
            fr = ss(1.8, 0.6, np.abs(C['al']))
            rub = 0.8 * g1(C['tl'] - 1.0, 0.22) * fr + 0.85 * g1(C['tl'] - 0.62, 0.32) * fr + 0.25 * fr * ss(0.2, 0.5, C['tl'])
            rub = np.maximum(rub, 0.6 * g1(C['tl'] - 0.2, 0.2) * ss(1.8, 2.8, np.abs(C['al'])))
    t.wear = np.maximum(t.wear, np.clip(np.maximum(edge_w * 0.8, rub), 0, 1) * wk)
    low = ss(F.y(0.55), F.y(0.05), t.y)
    t.dirt = np.maximum(t.dirt, np.clip(low * 0.9 + edge_w * 0.25, 0, 1))


def _clip(l, keep):
    out, cur = [], []
    for p, k in zip(l, keep):
        if k: cur.append(p)
        elif cur: out.append(np.array(cur)); cur = []
    if cur: out.append(np.array(cur))
    return [o for o in out if len(o) > 3]


class Baked: pass


def _prep(g, budget):
    """(low, high or None) for a piece."""
    tgt = g.meta.get('tris')
    if tgt is None and g.meta['pkind'] in ('top', 'legs', 'skirt', 'cape', 'cloth', 'shell'): tgt = int(len(g.T) * budget)
    elif tgt is not None: tgt = int(tgt * min(1.0, budget / 0.5))
    elif budget < 0.3 and len(g.T) > 300: tgt = int(len(g.T) * max(budget / 0.4, 0.3))
    if tgt and tgt < len(g.T) * 0.85:
        low = g.decimate(tgt); return low, g
    return g, None


def bake(F, garments, res=2048, budget=0.45, body=True, log=print, occluders=()):
    t0 = time.time()
    pieces = []   # (garment, low, high, slot offset)
    palette = []
    for gm in garments:
        off = len(palette); palette += [dict(s, item=gm.id) for s in gm.slots]
        for g in gm.pieces:
            low, high = _prep(g, budget); pieces.append([gm, low, high, off, g])
    # ---- atlas over the high (or only) meshes; lows share their UVs
    allg = []; shift = []; x0 = 0.0
    for i, (gm, low, high, off, g) in enumerate(pieces):
        src = high or low
        # every piece gets its own stretch of the layout, so islands of different pieces never touch
        lo_, hi_ = src.UV.reshape(-1, 2).min(0), src.UV.reshape(-1, 2).max(0)
        shift.append(np.array([x0 - lo_[0], -lo_[1]])); x0 += hi_[0] - lo_[0] + 1.0
        q = G(src.V, src.T, src.UV + shift[i]); allg.append(q)
    # pack using unique offsets; then map lows through the same per-island transform
    A = merge(allg); dens = np.concatenate([np.full(len(q.T), p[4].meta['density'] * (0.6 if p[4].meta.get('trimmed') and p[4].meta['density'] == 1.0 else 1.0)) for q, p in zip(allg, pieces)])
    atlas(A, res, pad=max(4, res // 256), scale=dens)
    isl, XA, XB = A.meta['xf']
    k = 0; xf = []
    for q, p in zip(allg, pieces):
        n = len(q.T); xf.append((isl[k:k + n], A.UV[k:k + n])); k += n
    for i, (p, (ii, b1)) in enumerate(zip(pieces, xf)):
        gm, low, high, off, g = p
        if high is None:
            low = low.copy(); low.meta['muv'] = g.UV; low.UV = b1; p[1] = low
        else:
            high = high.copy(); high.meta['muv'] = g.UV; high.UV = b1; p[2] = high
            # lows keep original vertices, so look each corner up
            tree = cKDTree(g.UV.reshape(-1, 2)); _, j = tree.query(low.UV.mean(1))
            q_ = np.repeat(ii, 3)[j]
            low.meta['muv'] = low.UV.copy(); low.UV = (low.UV + shift[i]) * XA[q_][:, None, None] + XB[q_][:, None]
    uvm = A.meta['uvm']

    # ---- rasterise the surface that carries detail (high where present)
    def flat(sel):
        Vs, Ns, UVs, MU, Ts, pid, o = [], [], [], [], [], [], 0; extra = []
        for i, p in enumerate(pieces):
            g = sel(p); src, uv, T = split_uv(g.T, g.UV)
            N = g.va['nrm'] if 'nrm' in g.va else g.N
            mu = np.zeros((len(src), 2)); mu[T.ravel()] = g.meta['muv'].reshape(-1, 2)
            Vs.append(g.V[src]); Ns.append(N[src]); UVs.append(uv); MU.append(mu); Ts.append(T + o); pid.append(np.full(len(T), i)); extra.append((g, src, o)); o += len(src)
        return np.concatenate(Vs), np.concatenate(Ns), np.concatenate(UVs), np.concatenate(MU), np.concatenate(Ts), np.concatenate(pid), extra
    HV, HN, HUV, HMU, HT, HP, HX = flat(lambda p: p[2] or p[1])
    LV, LN, LUV, _, LT, LP, LX = flat(lambda p: p[1])
    hm = UVMap(HUV, HT, res); lm = UVMap(LUV, LT, res)
    B = Baked(); B.F = F; B.res = res; B.texel = uvm / res; B.map = hm
    B.P = hm.get(HV); B.N = norm(hm.get(HN)); B.muv = hm.get(HMU); B.pid = HP[hm.tid]
    n = len(B.P)
    B.ch = dict(h=np.zeros(n), shade=np.ones(n), rough=np.zeros(n), mix=np.zeros(n), wear=np.zeros(n), dirt=np.zeros(n), cav=np.zeros(n))
    cache = {}
    def attr(name):
        if name not in cache:
            sh = next(np.shape(g.va[name])[1:] for g, _, _ in HX if name in g.va)
            a = np.concatenate([np.asarray(g.va[name])[src] if name in g.va else np.zeros((len(src),) + sh) for g, src, _ in HX]); cache[name] = hm.get(a)
        return cache[name]
    B.attr = attr
    log(f'  atlas {res}px, {B.texel*1000:.2f} mm/texel, {n/1e6:.2f}M texels, {time.time()-t0:.1f}s')

    order = np.argsort(B.pid, kind='stable'); bounds = np.searchsorted(B.pid[order], np.arange(len(pieces) + 1))
    for i, (gm, low, high, off, g) in enumerate(pieces):
        idx = order[bounds[i]:bounds[i + 1]]
        if len(idx) < 4: continue
        t = Texels(B, idx, g); t.gm = gm
        if not g.meta.get('nopaint'): _auto_paint(t, g, gm)
        if g.meta.get('paint'): g.meta['paint'](t)
    # contact shade on shells around the panels sewn onto them
    for i, (gm, low, high, off, g) in enumerate(pieces):
        if g.meta['pkind'] not in ('top', 'legs'): continue
        over = [p[4] for p in pieces if p[0] is gm and p[4].meta['pkind'] == 'patch']
        if not over: continue
        idx = order[bounds[i]:bounds[i + 1]]
        ls = [np.concatenate([o.V[l], o.V[l[:1]]]) for o in over for l in loops(o.T) if len(l) > 4]
        d, _ = polyline_dist(B.P[idx], ls, 0.02)
        B.ch['shade'][idx] *= 1 - 0.22 * ss(0.010, 0.002, d)
    log(f'  painted {time.time()-t0:.1f}s')

    # ---- occlusion, at reduced resolution
    occV = [HV]; occT = [HT]; o = len(HV)
    if body:
        BT = F.T
        for gm in garments:
            for g in gm.collide:
                if g.meta.get('fork') is not None:
                    # thighs pressed inside trouser legs cast no shade on them
                    C = F.memo('coords', lambda: bk.coords(F, F.V))
                    gone = (F.armw < 0.5) & (F.V[:, 1] < F.y(g.meta['waist']) - 0.06 * F.s) & (C['tl'] < g.meta['length'] - 0.15)
                    BT = BT[~gone[BT].any(1)]
        occV.append(F.V); occT.append(BT + o); o += len(F.V)
    for g in occluders: occV.append(g.V); occT.append(g.T + o); o += len(g.V)
    rays = Rays(np.concatenate(occV), np.concatenate(occT))
    step = max(1, res // 512)
    sub = np.zeros((res, res), bool); sub[::step, ::step] = True
    lin = np.full((res, res), -1); lin[hm.cov] = np.arange(n)
    pick = lin[sub & hm.cov]
    ao_s = occlusion(rays, B.P[pick], B.N[pick], 48, 0.22 * F.s, 0.003)
    ao_n = occlusion(rays, B.P[pick], B.N[pick], 16, 0.03, 0.0015, seed=1)
    val = np.zeros((res, res)); w = np.zeros((res, res)); m_ = sub & hm.cov
    val[m_] = (0.25 + 0.75 * ao_s) * (0.55 + 0.45 * ao_n); w[m_] = 1
    # normalise-blur within coverage
    sg = step * 0.9
    num = ndimage.gaussian_filter(val, sg); den = ndimage.gaussian_filter(w, sg)
    ao_img = num / np.maximum(den, 1e-4); ao_img = dilate(ao_img, den > 0.02)
    ao = ao_img[hm.cov]
    log(f'  occlusion {time.time()-t0:.1f}s')

    # ---- normals
    ch = B.ch
    H = hm.img(ch['h']); H = ndimage.gaussian_filter(H, 0.6)
    # metres per texel per piece
    tx = np.ones(len(pieces))
    for i, p in enumerate(pieces): tx[i] = B.texel / (p[4].meta['density'] * (0.6 if p[4].meta.get('trimmed') and p[4].meta['density'] == 1.0 else 1.0))
    pimg = hm.img(B.pid.astype(float)).astype(int)
    scale = tx[pimg]
    dx = ndimage.sobel(H, 1) / 8 / scale; dy = ndimage.sobel(H, 0) / 8 / scale
    # suppress gradients across island borders
    inner = ndimage.binary_erosion(hm.cov, iterations=1)
    same = (ndimage.maximum_filter(pimg, 3) == ndimage.minimum_filter(pimg, 3)) & inner
    dx *= same; dy *= same
    dn = np.stack([-dx, dy, np.ones_like(H)], -1)[hm.cov]
    # base: high-res normal expressed in the low-res tangent frame
    LTan = tangents(LV, LN, LUV, LT)
    nrm_ts = dn.copy()
    both = lm.cov[hm.cov]
    lidx = np.full((res, res), -1); lidx[lm.cov] = np.arange(lm.cov.sum()); li = lidx[hm.cov]
    has_high = np.array([p[2] is not None for p in pieces])[B.pid] & both
    if has_high.any():
        ln_ = norm(lm.get(LN))[li[has_high]]; lt_ = lm.get(LTan)[li[has_high]]
        T_ = norm(lt_[:, :3] - ln_ * (lt_[:, :3] * ln_).sum(1, keepdims=True)); B_ = np.cross(ln_, T_) * np.sign(lt_[:, 3:])
        hn = B.N[has_high]
        base = np.stack([(hn * T_).sum(1), (hn * B_).sum(1), (hn * ln_).sum(1)], 1); base[:, 2] = np.maximum(base[:, 2], 0.2)
        d = dn[has_high]
        nrm_ts[has_high] = np.stack([base[:, 0] / base[:, 2] + d[:, 0], base[:, 1] / base[:, 2] + d[:, 1], np.ones(len(d))], 1)
    nrm_ts = norm(nrm_ts)

    # cavity from relief and from geometry
    cav = (H - ndimage.gaussian_filter(H, max(2, 0.012 / B.texel)))[hm.cov]
    broad = (H - ndimage.gaussian_filter(H, max(4, 0.03 / B.texel)))[hm.cov]
    shade = ch['shade'] * np.clip(1 + cav / 0.0015 * 0.10, 0.75, 1.12)
    ao_f = np.clip(ao * np.clip(1 + np.minimum(cav, 0) / 0.002 * 0.25, 0.6, 1), 0, 1)
    wear = np.clip(ch['wear'] + np.clip(broad / 0.004, 0, 0.4) * 0.5, 0, 1)
    dirt = np.clip(ch['dirt'] + np.clip(-broad / 0.003, 0, 0.6) * 0.6 + (1 - ao) * 0.5, 0, 1)
    relief = np.clip(0.5 + broad / 0.008, 0, 1)

    def out(a): return hm.img(a)
    B.maps = dict(n=out(np.concatenate([nrm_ts[:, :2] * 0.5 + 0.5, ao_f[:, None]], 1)),
                  s=out(np.stack([np.clip(shade * 0.5, 0, 1), np.clip(ch['rough'] + 0.5, 0, 1), np.clip(ch['mix'], 0, 1)], 1)),
                  m=out(np.stack([wear, dirt, relief], 1)))
    B.pieces = pieces; B.palette = palette; B.uvm = uvm; B.ao_img = ao_img
    log(f'  baked {time.time()-t0:.1f}s')
    return B
