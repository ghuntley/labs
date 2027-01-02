"""Finer clothing for heroes: garments cut from the anatomical body, with folds, seams and painted wear."""
import math, os, numpy as np
import sdf
from scipy.spatial import cKDTree
from scipy import ndimage, sparse
from scipy.sparse.csgraph import connected_components, dijkstra
from sdf import *
from geo import *
import garb
from garb import Garb, folds, wrinkles, skirt_rig, skin_skirt, leg_skirt, arm_x, torso_y, band_on, neck_cut
import mh
from mh import NB, BI, BONES
from cards import card
from bake import line_dist, stitches, unwrap, seam_split, tube_uv

CLOTH_ATTRS = ('edge', 'along', 'elen', 'g', 't', 'ang', 'cav', 'duv', 'm0', 'm1')


def refine(m, levels=1):
    """Split every triangle in four and relax the new points onto a smooth surface."""
    for _ in range(levels):
        f = m.f; e = np.sort(np.stack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1).reshape(-1, 2), 1)
        ue, inv = np.unique(e, axis=0, return_inverse=True); mid = inv.reshape(-1, 3) + len(m)
        _, fi, wi = np.unique(np.round(m.v / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); wi = wi.ravel()
        n = vnormals(m.v[fi], wi[f])[wi]; a, b = m.v[ue[:, 0]], m.v[ue[:, 1]]; c = (a + b) / 2
        # Phong-style projection keeps the silhouette round
        pa = c - n[ue[:, 0]] * ((c - a) * n[ue[:, 0]]).sum(1, keepdims=True); pb = c - n[ue[:, 1]] * ((c - b) * n[ue[:, 1]]).sum(1, keepdims=True)
        c = mix(c, (pa + pb) / 2, 0.75)
        A_, B_, C_ = f[:, 0], f[:, 1], f[:, 2]; ab, bc, ca = mid[:, 0], mid[:, 1], mid[:, 2]
        F = np.concatenate([np.stack(q, 1) for q in ((A_, ab, ca), (ab, B_, bc), (ca, bc, C_), (ab, bc, ca))])
        o = Mesh(np.concatenate([m.v, c]), F)
        for g in ('a', 'w', 'k'):
            setattr(o, g, {k: np.concatenate([x, (x[ue[:, 0]] + x[ue[:, 1]]) / 2]) for k, x in getattr(m, g).items()})
        o.a.pop('n', None); o.meta = dict(m.meta); m = o
    return m


def cavity(m, it=4):
    """Signed curvature: positive in creases."""
    adj = m.adj(); n = vnormals(m.v, m.f); s = smooth(m.v, adj, it, 0.5)
    c = ((s - m.v) * n).sum(1)
    return smooth(c, adj, 2, 0.5)


def edge_fields(m):
    """Distance to the nearest open edge, position along that edge (0..1) and the edge's length."""
    L = [l for l in loops(m.f) if len(l) > 3]
    if not L:
        m['edge'] = 1.0; m['along'] = 0.0; m['elen'] = 1.0; return m
    pts, al, ln = [], [], []
    for l in L:
        P = m.v[l]; Q = np.concatenate([P, P[:1]]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
        k = max(8, int(s[-1] / 0.004)); u = np.linspace(0, s[-1], k, endpoint=False)
        pts.append(np.stack([np.interp(u, s, Q[:, i]) for i in range(3)], 1)); al.append(u / s[-1]); ln.append(np.full(k, s[-1]))
    pts, al, ln = np.concatenate(pts), np.concatenate(al), np.concatenate(ln)
    d, i = cKDTree(pts).query(m.v)
    m.a['edge'] = d; m.a['along'] = al[i]; m.a['elen'] = ln[i]
    return m


def fit_uv(m, uv):
    """Scale each island of an unwrap to its true size in metres."""
    n, lab = connected_components(adjacency(len(m), m.f), directed=False)
    a3 = 0.5 * np.linalg.norm(m.fnormals(), axis=1); q = uv[m.f]; e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    a2 = 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); fl = lab[m.f[:, 0]]
    sc = np.sqrt(np.bincount(fl, a3, n) / np.maximum(np.bincount(fl, a2, n), 1e-12))
    return uv * sc[lab][:, None]


def smooth_loop(P, it=10, closed=True):
    P = np.array(P, float)
    for _ in range(it):
        if closed: P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
        else: P[1:-1] = 0.5 * P[1:-1] + 0.25 * (P[:-2] + P[2:])
    return P


def grid_uv(m, period=None):
    """Bake coordinates from a grid mesh's own 'duv', splitting the wrap seam."""
    m = m.copy(); m.a['n'] = m.n.copy()
    uv = m['duv']; span = np.ptp(uv[m.f, 0], axis=1); tot = np.ptp(uv[:, 0])
    if period is None and tot > 0 and (span > tot * 0.5).any():
        u = np.unique(np.round(uv[:, 0], 5)); period = tot + (np.median(np.diff(u)) if len(u) > 1 else 0)
    if period: m = seam_split(m, period)
    m.a['buv'] = m['duv'].copy()
    return m


# ------------------------------------------------------------------ painters
def fbm2(u, v, f, o=3, seed=0): return noise(np.stack([u * f, v * f, np.full_like(u, seed * 3.7)], 1), o)


def damask(u, v, s=0.08):
    """A repeating ornamental motif in 0..1."""
    y = v / s; row = np.floor(y); x = u / s + 0.5 * (row % 2)
    a = (x % 1 - 0.5) * 2; b = (y % 1 - 0.5) * 2; a = np.abs(a)
    r = np.hypot(a, b); th = np.arctan2(b, a)
    ogee = np.abs(a - 0.75 * (1 - b ** 2) ** 1 * (0.8 + 0.2 * np.cos(b * 6)))
    frame_ = sstep(0.09, 0.03, ogee) * (np.abs(b) < 0.98)
    petal = sstep(0.06, -0.04, r - (0.32 + 0.14 * np.cos(th * 6)))
    core = sstep(0.1, 0.16, r)
    leaf = sstep(0.12, 0.04, np.abs(np.hypot(a - 0.42, (b - 0.45) * 1.6) - 0.16)) * (a > 0.3)
    leaf2 = sstep(0.1, 0.03, np.abs(np.hypot(a - 0.4, (b + 0.5) * 1.4) - 0.14))
    return np.clip(frame_ + petal * core + leaf + leaf2 + sstep(0.08, 0.04, r), 0, 1)


def scroll(u, v, s=0.03):
    """Running vine for trims: u along, v across in -1..1."""
    x = u / s; w = 0.45 * np.sin(x * TAU)
    vine = sstep(0.16, 0.08, np.abs(v - w))
    cx = (x * 2) % 1 - 0.5; side = np.where(np.floor(x * 2) % 2 == 0, -1, 1)
    leaf = sstep(0.3, 0.2, np.hypot(cx * 1.3, (v - side * 0.35) * 1.0))
    border = sstep(0.78, 0.86, np.abs(v))
    return np.clip(vine + leaf + border, 0, 1)


class Cloth:
    """Paints a garment. All lengths in metres."""
    def __init__(self, col, var=0.08, grime=0.0, grimec='#5a4a38', low=0.0, lowc='#4a3a2a', loww=0.5, hem=0.0, hemc=None, stitch=0.0, stitchc=None,
                 edgewear=0.0, edgec=None, folds=0.0, foldf=14, folddir=(1, 0.3, 1), rough=0.0, seed=0, k=1.0, pattern=None, extra=None, cav=1.0, trim=None, fade=0.0, weave=0.0):
        self.__dict__.update({a: b for a, b in locals().items() if a != 'self'})

    def __call__(self, T):
        k = self.k; P = T.P / k; s = self.seed
        T.col = np.tile(hexc(self.col), (T.n, 1)) if self.col is not None else T.col
        e = T.get('edge', 1.0); al = T.get('along', 0.0); el = T.get('elen', 1.0)
        n1 = noise(P * 4 + s * 11, 3); n2 = noise(P * 22 + s * 5 + 3, 2)
        T.shade(1 + self.var * n1 + self.var * 0.5 * n2)
        if self.pattern: self.pattern(T)
        if self.folds:
            q = P * self.foldf * A(self.folddir) + s * 7
            w = noise(q, 2); ridge = 1 - np.abs(w) * 2.2
            T.h += (ridge - 0.5) * self.folds * k; T.shade(1 + 0.06 * (ridge - 0.6))
        c = T.get('cav', 0.0) / k
        T.shade(1 - np.clip(c * 60 * self.cav, -0.08, 0.3))
        if self.fade: T.tint(np.minimum(T.col * 1.25 + 0.05, 1), np.clip(-c * 80, 0, 1) * self.fade)
        if self.hem:
            band = sstep(self.hem * k * 1.08, self.hem * k * 0.95, e)
            T.h += band * 0.0012 * k
            if self.hemc: T.tint(self.hemc, band)
            else: T.shade(1 - 0.08 * band)
        if self.trim:
            w, tc, kind = self.trim[:3]; w *= k
            band = sstep(w * 1.03, w * 0.97, e)
            v = e / w * 2 - 1
            mot = scroll(al * el, v, w * 1.6) if kind == 'scroll' else (0.5 + 0.5 * np.sin(al * el / (w * 0.25)) * 0.5 + 0.5 * sstep(0.7, 0.9, np.abs(v)))
            base = hexc(tc)
            T.tint(base * (0.72 + 0.4 * mot)[:, None], band); T.h += band * (0.0008 + 0.001 * mot) * k; T.rough -= band * 0.3
        if self.stitch:
            at = self.stitch * k; w = max(0.0011 * k, T.texel * 0.8); pitch = max(0.009 * k, T.texel * 5)
            ph = (al * el / pitch) % 1
            on = sstep(w * 1.7, w * 0.5, np.abs(e - at)) * sstep(0.0, 0.15, ph) * sstep(0.75, 0.6, ph)
            T.h += on * 0.0008 * k - sstep(w * 4, 0, np.abs(e - at)) * 0.0005 * k
            if self.stitchc: T.tint(self.stitchc, on * 0.9)
            else: T.shade(1 - 0.3 * on)
        if self.edgewear:
            ew = sstep(0.012 * k, 0.0, e + n2 * 0.004 * k) * self.edgewear
            T.tint(self.edgec if self.edgec else np.minimum(T.col * 1.4 + 0.06, 1), ew); T.rough -= ew * 0.1
        if self.grime:
            g = sstep(0.05, 0.5, noise(P * 7 + 31 + s, 4)) * self.grime
            T.tint(T.col * hexc(self.grimec) * 1.6, g); T.rough += g * 0.1
        if self.low:
            g = sstep(self.low, 0.0, T.y + n1 * self.low * 0.5 + n2 * 0.05) * self.loww
            T.tint(self.lowc, g)
        T.rough += self.rough + 0.05 * n2
        if self.extra: self.extra(T)


# ------------------------------------------------------------------ the tailor
class Tailor(Garb):
    """Garb over a Frame. Garments stay open until `close()`, after baking."""

    def __init__(self, F, atlas=None, res=1.0, sub=1):
        P = F.person; self.p = P; self.atlas = atlas; self.sub = sub
        keep = (P.w('head')[:NB] < 0.5) & ~P.vregion('head')[:NB] & (P.w('hand*', *[f + '*' for f in ('thumb', 'index', 'middle', 'ring', 'pinky')])[:NB] < 0.6)
        T = P.B.T; sel = keep[T].all(1) & ~(P.region('mouth') | P.region('socket'))
        base = Mesh(F.V.copy(), T, vid=np.arange(NB, dtype=float)); base.w = P.weights_of(None, P.W[:NB])
        base = base.sub(sel); base.w = {b: w for b, w in base.w.items() if w.max() > 1e-3}
        super().__init__(F, base, res)
        # the same surface split along the base mesh's texture seams, which gives garments a clean unwrap
        keepT = T[sel]; TU = P.B.TU[sel]
        key = keepT.astype(np.int64) * 10 ** 6 + TU; uk, inv = np.unique(key.ravel(), return_inverse=True); src = uk // 10 ** 6
        uvm = Mesh(F.V[src].copy(), inv.reshape(-1, 3), guv=P.B.vt[uk % 10 ** 6], wid=src.astype(float)); uvm.w = P.weights_of(src)
        self.uvm = uvm
        self.fine = refine(uvm, sub) if sub else uvm
        self.hidden = np.zeros(NB, bool)
        self.never = (P.w('head')[:NB] > 0.5) | P.vregion('head')[:NB]
        self.later = []

    # ---- helpers
    def hide(self, field, margin=0.03):
        self.hide_where(field(self.p.v[:NB]) > margin * self.k)

    def hide_where(self, mask): self.hidden |= np.asarray(mask, bool)[:NB] & ~self.never

    def y(self, u): return torso_y(self, u)
    def x(self, u): return arm_x(self, u)

    def bake(self, m, paint, density=1.0, uv='auto', period=None, name=''):
        """Register garment m for baking, replacing it in the parts list."""
        if m is None or not len(m.f): return m
        meta = dict(m.meta)
        if 'edge' not in m.a: edge_fields(m)
        if 'cav' not in m.a: m.a['cav'] = cavity(m)
        if self.atlas is None or paint is None:
            if paint is not None and getattr(paint, 'col', None): m.paint(paint.col)
            return m
        if uv == 'grid' or (uv == 'auto' and 'duv' in m.a and meta.get('grid') is not None): b = grid_uv(m, period)
        elif 'buv' in m.a and uv == 'auto': b = m.copy()
        else:
            b = m.copy(); b.a.pop('buv', None); b.a['n'] = b.n.copy(); b = unwrap(b)
        b.meta = meta
        b = self.atlas.add(b, paint, density, CLOTH_ATTRS, name)
        return garb._replace(self, m, b)

    def cut(self, field, off=0.008, col='#808080', mat='cloth', th=0.005, lip=None, hide=True, disp=None, relax=6, fine=True, drape=0, paint=None, density=1.0, loose=None, src=None, margin=0.03):
        """A fitted garment. field(V) > 0 keeps. off, th in metres. drape: smoothing passes that bridge hollows.
        disp(V, N) -> extra offset. loose(V) -> minimum clearance."""
        base = src if src is not None else (self.fine if fine else self.uvm)
        if hide: self.hide(field, margin)
        m = clip(base, field(base.v))
        if not len(m.f): return m
        # work on the welded surface, then hand the result back to the split one
        _, first, inv = np.unique(np.round(m.v / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        w = Mesh(m.v[first].copy(), inv[m.f])
        n_, lab = connected_components(w.adj(), directed=False); cnt = np.bincount(lab[w.f[:, 0]], minlength=n_)
        good = cnt[lab[w.f[:, 0]]] >= 12
        if not good.all():
            m = m.sub(good); _, first, inv = np.unique(np.round(m.v / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
            w = Mesh(m.v[first].copy(), inv[m.f])
        e = boundary(w.f); bv = np.unique(e)
        for _ in range(relax):
            acc = np.zeros_like(w.v); cnt = np.zeros(len(w))
            np.add.at(acc, e[:, 0], w.v[e[:, 1]]); np.add.at(acc, e[:, 1], w.v[e[:, 0]]); np.add.at(cnt, e[:, 0], 1); np.add.at(cnt, e[:, 1], 1)
            i = cnt > 0; w.v[i] = 0.5 * w.v[i] + 0.5 * acc[i] / cnt[i, None]
        adj = w.adj()
        n = unit(smooth(vnormals(w.v, w.f), adj, 4, 0.5))
        d = off(w.v) if callable(off) else np.full(len(w), float(off))
        V0 = w.v.copy(); V = V0 + n * d[:, None]
        if drape:
            fixed = np.zeros(len(w)); fixed[bv] = 0.6
            for _ in range(drape):
                V = smooth(V, adj, 3, 0.6, fixed)
                gap = ((V - V0) * n).sum(1); V += n * np.maximum(d - gap, 0)[:, None]
        if disp is not None:
            n2 = unit(smooth(vnormals(V, w.f), adj, 3, 0.5)); V = V + n2 * np.asarray(disp(V, n2))[:, None]
        w.v = V; edge_fields(w); w.a['cav'] = cavity(w); w.a['n'] = vnormals(V, w.f)
        m.v = V[inv]; guv = m.a.get('guv'); m.a = {k: x[inv] for k, x in w.a.items()}
        if guv is not None: m.a['buv'] = fit_uv(m, guv)
        m.paint(col, mat)
        m.meta = dict(th=th, lip=th * 2.5 if lip is None else lip, shell=True)
        m.w = {b: x for b, x in m.w.items() if x.max() > 1e-3}
        self.parts.append(m)
        if os.environ.get('CAST_DEBUG'): print('cut', col, mat, len(m.f))
        return self.bake(m, paint, density) if paint is not None else m

    def hang(self, y0, y1, paint=None, density=1.0, th=0.006, lining=0.0, **kw):
        """Garb.drape kept open for baking."""
        m = super().drape(y0, y1, th=0, **kw)
        G = m.meta['grid']; circ = float(np.ptp(m['duv'][:, 0])) * (G.shape[1] / (G.shape[1] - 1))
        m.meta = dict(grid=G, th=th, lip=th * 3, lining=lining, period=circ if kw.get('arc', TAU) >= TAU - 1e-6 else None)
        return self.bake(m, paint, density, 'grid', m.meta['period']) if paint is not None else m

    def tube(self, x0, x1, paint=None, density=1.0, th=0.005, mirror=True, shape=None, **kw):
        """Garb.sleeve kept open for baking; `shape(m)` may edit the left sleeve first."""
        m = super().sleeve(x0, x1, th=0, side=False, **kw)
        n = max(8, int(kw.get('n', 16) * self.res ** 0.7))
        per = float(m['duv'][:, 0].max()) * n / (n - 1)
        m.a['ang'] = m['duv'][:, 0] / per * TAU
        if shape: shape(m)
        m.meta = dict(th=th, lip=th * 3, grid=True, period=per, mirror=mirror)
        return self.bake(m, paint, density, 'grid', per) if paint is not None else m

    def piece(self, m, col=None, mat=None, paint=None, density=1.0, th=0.0, mirror=False, weigh=True, uv='auto', bone=None, **meta):
        if m is None or not len(m.f): return m
        if col is not None or mat is not None: m.paint(col, mat)
        if bone: m.bind(bone)
        elif weigh and not m.w: self.weigh(m)
        m.meta = dict(m.meta, th=th, lip=th * 2.5, mirror=mirror, **meta)
        self.parts.append(m)
        return self.bake(m, paint, density, uv, m.meta.get('period')) if paint is not None else m

    def ring(self, y, h, off=0.02, th=0.01, col='#5a3a20', mat='leather', n=64, tilt=0.0, paint=None, sc=None, over=None, zc=0.0, dip=None, prof=None, density=1.0):
        """A belt. over: meshes it must clear. dip(angle) -> extra drop."""
        th_ = np.arange(n) / n * TAU
        yy = y - tilt * np.cos(th_) - (dip(th_) if dip else 0)
        D = np.stack([np.sin(th_), 0 * th_, np.cos(th_)], 1); rr = np.zeros(n)
        for dy in (-h / 2, 0, h / 2):
            O = np.stack([0 * th_, yy + dy, np.full(n, zc)], 1)
            if over:
                src = join([Mesh(q.v, q.f) for q in over]); far = 1.5
                t, _, _ = raycast(src, O + D * far, -D); r = np.where(t < 0, 0, far - t)
            else:
                far = 1.5; t = (sc or self.torso_sc()).ray(O + D * far, -D, far); r = np.where(t < 0, 0, far - t)
            rr = np.maximum(rr, r)
        rr = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(rr, 3, mode='wrap'), 1.5, mode='wrap') + off
        prof = prof or [(-0.3, -0.5), (0.7, -0.5), (1, -0.38), (1, 0.38), (0.7, 0.5), (-0.3, 0.5)]
        G = np.array([np.stack([D[:, 0] * (rr + a * th), yy + c * h, zc + D[:, 2] * (rr + a * th)], 1) for a, c in prof])
        circ = TAU * rr.mean(); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
        uv = np.stack(np.meshgrid(th_ / TAU * circ, L), -1)
        m = grid(G, close_u=True, uv=uv); m.a['ang'] = np.tile(th_, len(prof))
        m.a['edge'] = (0.5 - np.abs(np.repeat([c for _, c in prof], n))) * h; m.a['along'] = m['ang'] / TAU; m['elen'] = circ
        m.meta = dict(grid=G, period=circ, r=(th_, rr + th), at=lambda a, o=0.0: A([math.sin(a), 0, math.cos(a)]) * (np.interp(a % TAU, th_, rr + th, period=TAU) + o) + [0, np.interp(a % TAU, th_, yy, period=TAU), zc])
        return self.piece(m, col, mat, paint, density, uv='grid')

    def edges(self, m, pick=None, n=None, it=12, step=0.01):
        """Smoothed (points, normals, inward) along each open edge of m."""
        out = []; N0 = m.n
        w = Mesh(m.v, m.f, n=m.n).weld(1e-5)
        tr = cKDTree(w.v); NW = w.n
        for l in loops(w.f):
            if len(l) < 8: continue
            P = w.v[l]
            if pick is not None and not pick(P): continue
            k = n or int(np.clip(perim(P) / step, 16, 240))
            Q = resample(np.concatenate([smooth_loop(P, it), smooth_loop(NW[l], it)], 1), k, True); C, N = Q[:, :3], unit(Q[:, 3:])
            T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); X = unit(np.cross(N, T))
            # boundary edges run with the surface on their left
            out.append((C, N, X))
        return out

    def piping(self, m, r, col, mat='gold', pick=None, lift=0.0, inset=0.0, n=6, step=None):
        out = []
        for C, N, X in self.edges(m, pick, step=step or r * 4):
            t = sweep(C + N * lift + X * inset, r, n, closed=True).paint(col, mat); t.transfer(m, 4, what=('w',)); t.meta = dict(mirror=m.meta.get('mirror', False))
            self.parts.append(t); out.append(t)
        return out

    def braid_trim(self, m, w, col, mat='gold', pick=None, th=0.003, inset=0.5, paint=None, lift=0.0):
        out = []
        for C, N, X in self.edges(m, pick, step=w * 0.6):
            C2 = smooth_loop(C + X * w * inset + N * lift, 6)
            C2 = np.concatenate([C2, C2[:1]]); N2 = np.concatenate([N, N[:1]])
            b = band_on(None, C2, N2, w, col, mat, th)
            L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C2, axis=0), axis=1))])
            across = np.array([-1, -1, -0.85, 0.85, 1, 1.0])
            b.a['duv'] = np.stack([np.repeat(L, 6), np.tile(across, len(C2)) * w / 2], 1); b.a['g'] = np.tile(across, len(C2))
            b.transfer(m, 4, what=('w',))
            out.append(self.piece(b, paint=paint, uv='grid', grid=True, mirror=m.meta.get('mirror', False)))
        return out

    def on(self, ms, o, d, off=0.0):
        """Cast rays at garments: hit points and normals."""
        src = join([Mesh(q.v, q.f, n=q.n) for q in (ms if isinstance(ms, (list, tuple)) else [ms])])
        o, d = np.broadcast_arrays(np.atleast_2d(o).astype(float), unit(d))
        t, i, bc = raycast(src, o, d); n = unit(at_hit(src, src['n'], i, bc))
        return o + d * np.maximum(t, 0)[:, None] + n * off, n

    def front(self, ms, xy, off=0.0, back=False):
        xy = np.atleast_2d(xy); s = -1 if back else 1
        return self.on(ms, np.concatenate([xy, np.full((len(xy), 1), 2.0 * s)], 1), (0, 0, -s), off)

    def around(self, ms, y, ang, off=0.0, zc=0.0):
        y, ang = np.broadcast_arrays(np.atleast_1d(y).astype(float), np.atleast_1d(ang).astype(float))
        D = np.stack([np.sin(ang), 0 * ang, np.cos(ang)], 1); O = np.stack([0 * y, y, np.full_like(y, zc)], 1)
        return self.on(ms, O + D * 1.5, -D, off)

    def stick(self, m, to, col=None, mat=None, rigid=False, **kw):
        """Attach a small piece that moves with garment `to`."""
        if rigid:
            q = Mesh(m.v.mean(0)[None], np.zeros((0, 3), int)); q.transfer(to, 4, what=('w',)); m.bind({b: float(w[0]) for b, w in q.w.items() if w[0] > 0.01})
        else: m.w = {}; m.transfer(to, 4, what=('w',))
        return self.piece(m, col, mat, **kw)

    def close(self):
        """Finish every garment: hems, linings, mirroring."""
        out = []
        for m in self.parts:
            if m is None or not len(m.f): continue
            meta = m.meta; th = meta.get('th', 0)
            if th or meta.get('lining'):
                m = close_garment(m, th, meta.get('lip', 0), meta.get('lining', 0))
            if meta.get('mirror'): m = m.both()
            m.meta = meta; out.append(m)
        self.parts = out
        return out


def close_garment(m, th, lip=0.0, lining=0.0):
    """Add thickness along true open edges (ignoring texture seams) and an optional inner lining."""
    _, first, inv = np.unique(np.round(m.v / 1e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    wf = inv[m.f]; e = boundary(wf)
    # map welded edges back to a representative split vertex on the same face
    key = set(map(tuple, e.tolist()))
    E = []
    for tri, wt in zip(m.f.tolist(), wf.tolist()):
        for i in range(3):
            a, b = wt[i], wt[(i + 1) % 3]
            if (a, b) in key: E.append((tri[i], tri[(i + 1) % 3], a, b))
    N = vnormals(m.v[first], wf)
    if 'n' not in m.a: m = m.copy(); m.a['n'] = N[inv]
    parts = [m]
    if E and th:
        E = np.array(E); wv = np.unique(E[:, 2:]); src = np.zeros(len(first), int); src[E[:, 2]] = E[:, 0]; src[E[:, 3]] = E[:, 1]
        Wv = m.v[first]; cen = np.zeros_like(Wv); fc = Wv[wf].mean(1)
        for i in range(3): np.add.at(cen, wf[:, i], fc - Wv[wf[:, i]])
        into = unit(cen[wv] - N[wv] * (cen[wv] * N[wv]).sum(1, keepdims=True))
        idx = -np.ones(len(first), int); idx[wv] = len(m) + np.arange(len(wv))
        r1 = m.take(src[wv], np.zeros((0, 3), int)); r1.v = Wv[wv] - N[wv] * th - into * th * 0.35; r1.a['n'] = unit(-into + N[wv] * 0.2)
        r0 = m.take(src[wv], np.zeros((0, 3), int)); r0.a['n'] = unit(N[wv] - into * 0.8)
        o = len(wv); a, b = idx[E[:, 2]], idx[E[:, 3]]
        r1.a['col'] = r1['col'] * 0.85
        rim = join([r0, r1]); a0, b0, a1, b1 = a - len(m), b - len(m), a - len(m) + o, b - len(m) + o
        F = [np.stack([b0, a0, a1], 1), np.stack([b0, a1, b1], 1)]
        if lip > 0 and not lining:
            r2 = m.take(src[wv], np.zeros((0, 3), int)); r2.v = Wv[wv] - N[wv] * th * 1.1 + into * lip; r2.a['n'] = -N[wv]; r2.a['col'] = r2['col'] * 0.6
            r2.a['ao'] = r2.get('ao', 1.0) * 0.5
            rim = join([rim, r2]); F += [np.stack([b1, a1, a1 + o], 1), np.stack([b1, a1 + o, b1 + o], 1)]
        rim.f = np.concatenate(F); parts.append(rim)
    if lining:
        sel = (m.get('t', 1.0) >= (lining if lining < 1 else -1))[m.f].all(1) if lining != 1 else np.ones(len(m.f), bool)
        l = m.sub(sel); l.v = l.v - l.n * max(th, 0.003); l.flip(); l.a['ao'] = l.get('ao', 1.0) * 0.55
        parts.append(l)
    return join(parts)


# ------------------------------------------------------------------ patterns
def scales_pat(col2=None, f=38, depth=0.004, seed=0, stretch=(1, 1.3, 1), contrast=1.0):
    """Crocodile-like hide: raised irregular plates."""
    def p(T):
        q = T.P * f * A(stretch) + seed * 5
        q = q + np.stack([noise(q * 0.3 + i * 7, 1) for i in range(3)], 1) * 0.25
        c = cells(q); e = c[:, 1] - c[:, 0]
        plate = sstep(0.04, 0.3, e)
        T.h += plate * depth * (0.7 + 0.6 * c[:, 2]) + noise(T.P * f * 6, 1) * depth * 0.08
        T.shade(1 + contrast * ((0.55 + 0.5 * plate) * (0.85 + 0.3 * c[:, 2]) - 1))
        if col2: T.tint(col2, plate * sstep(0.3, 0.9, c[:, 2]) * 0.5)
        T.rough += (1 - plate) * 0.15 - plate * 0.05
    return p


def plaid_pat(c1, c2=None, s=0.12, amt=0.6, axis=None):
    def p(T):
        if axis is not None:
            q = T.P - A(axis) * [1, 0, 1]; q[:, 0] = np.abs(T.x) - axis[0]; u = np.arctan2(q[:, 0], q[:, 2]) * 0.1
        else: u = T['duv'][:, 0] if 'duv' in T.A else T.x + T.z
        v = T.y
        def band(t): t = (t / s) % 1; return sstep(0.02, 0.0, np.abs(t - 0.25) - 0.12) * 0.6 + sstep(0.015, 0.0, np.abs(t - 0.7) - 0.025) * 0.8
        a, b = band(u), band(v)
        T.tint(c1, np.clip(a + b, 0, 1) * amt)
        if c2:
            l = lambda t: sstep(0.012, 0.0, np.abs((t / s) % 1 - 0.85) - 0.01)
            T.tint(c2, np.clip(l(u) + l(v), 0, 1) * amt)
        T.h += (a + b) * 0.0003
    return p


def damask_pat(c2, s=0.08, amt=0.8, depth=0.0008, rough=-0.2, mask=None, proj=None):
    def p(T):
        if proj: u, v = proj(T)
        elif 'duv' in T.A and np.ptp(T['duv']) > 0: u, v = T['duv'][:, 0], T['duv'][:, 1]
        else: u, v = np.arctan2(T.x, T.z) * 0.16, T.y
        d = damask(u, v, s)
        if mask is not None: d = d * mask(T)
        T.tint(c2, d * amt); T.h += d * depth; T.rough += d * rough
    return p


def chain(*fs):
    def p(T):
        for f in fs:
            if f: f(T)
    return p


def seam_line(C, w=0.002, depth=0.0015, col=None, stitch=None, closed=False, sym=False, k=1.0):
    """A sewn seam along polyline C."""
    C = np.asarray(C, float); L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum()
    def p(T):
        Q = T.sym() if sym else T.P
        lo, hi = C.min(0) - 0.03 * k, C.max(0) + 0.03 * k; i = np.where(((Q > lo) & (Q < hi)).all(1))[0]
        if not len(i): return
        d, s = line_dist(Q[i], C, closed); ww = max(w * k, T.texel)
        g = sstep(ww * 2, 0, d); T.h[i] -= g * depth * k; T.col[i] *= (1 - 0.3 * g)[:, None]
        if stitch:
            ph = (s * L / max(0.009 * k, T.texel * 5)) % 1
            on = sstep(ww * 1.2, ww * 0.3, np.abs(d - 0.007 * k)) * ((ph > 0.1) & (ph < 0.7))
            T.col[i] = mix(T.col[i], hexc(stitch), on[:, None] * 0.85); T.h[i] += on * 0.0007 * k
    return p


def creases(c, r, axis, freq=60, depth=0.003, sym=True, seed=0):
    """Painted compression folds around point c, running across `axis`."""
    def p(T):
        Q = T.sym() if sym else T.P
        w = np.exp(-(((Q - A(c)) / r) ** 2).sum(1)); s = Q @ unit(axis)
        n = noise(Q * freq * 0.15 + seed, 2)
        v = np.sin(s * freq + n * 6); v = np.sign(v) * np.abs(v) ** 0.7
        T.h += v * w * depth; T.shade(1 + 0.07 * v * w)
    return p


def metal_paint(col='#8a8c90', wear=0.5, rust=0.15, dents=1.0, k=1.0, seed=0, extra=None):
    def p(T):
        P = T.P / k + seed
        T.col = np.tile(hexc(col), (T.n, 1))
        n1 = noise(P * 8, 3); n2 = noise(P * 40, 2)
        T.shade(1 + 0.12 * n1 + 0.05 * n2)
        c = cells(P * 22); T.h += (c[:, 0] ** 2) * 0.0012 * dents * k
        sc = sstep(0.02, 0.0, np.abs(noise(P * [6, 60, 6] + 3, 1))) * sstep(0.1, 0.4, noise(P * 10 + 9, 1))
        T.h -= sc * 0.0004 * k; T.shade(1 + 0.2 * sc)
        e = T.get('edge', 1.0); ew = sstep(0.012 * k, 0, e + n2 * 0.004 * k) * wear
        cv = T.get('cav', 0.0) / k
        T.tint(np.minimum(hexc(col) * 1.35 + 0.1, 1), np.clip(ew + np.clip(-cv * 150, 0, 1) * wear, 0, 1)); T.rough -= ew * 0.12
        T.shade(1 - np.clip(cv * 120, 0, 0.4))
        r = sstep(0.25, 0.6, noise(P * 12 + 40, 4) + np.clip(cv * 100, 0, 0.3)) * rust
        T.tint('#5a3a24', r); T.rough += r * 0.5 + 0.08 * n1
        if extra: extra(T)
    return p


def trim_paint(col, kind='scroll', w=0.02, c2=None):
    def p(T):
        u = T['duv'][:, 0]; v = T['g']
        mot = scroll(u, v, w * 1.8) if kind == 'scroll' else np.clip(0.5 + 0.5 * np.sin((u / w * 5 + v * 1.5) * TAU) * 0.6 + sstep(0.7, 0.85, np.abs(v)), 0, 1)
        base = hexc(col); T.col = base * (0.7 + 0.42 * mot)[:, None]
        if c2: T.tint(c2, (1 - mot) * 0.7)
        T.h += mot * 0.0012; T.rough -= mot * 0.1
    return p


# ------------------------------------------------------------------ more garments
def shoe(T, col='#3b2a20', mat='leather', top=None, grow=0.012, tris=1400, toe=1.0, point=0.0, cuff=0.0, sole='#241a14', paint=None, shaft=1.0, heel=0.0, length=1.0, slouch=0.0, density=0.8):
    """Footwear over the left foot, mirrored."""
    b = T.b; k = b.h / 1.8 if b.k == 1.0 and b.h > 1.3 else b.k
    P = T.p; V = P.v[:NB]; ft = V[P.w('footL', 'toeL')[:NB] > 0.5]
    lo, hi = ft.min(0), ft.max(0); an = b.J['foot']; kn = b.J['shin']
    L = (hi[2] - lo[2]) * length; W = hi[0] - lo[0]; cx = (lo[0] + hi[0]) / 2; g = grow * k
    top = an[1] + 0.06 * k if top is None else top
    s = Sculpt(0.6 * k, k=0.03 * k)
    z0 = lo[2]
    s.ell((an[0], an[1] * 0.62, z0 + L * 0.17), (W * 0.36 + g, an[1] * 0.62 + g, L * 0.19 + g))
    s.cone((an[0], an[1] * 0.75, an[2]), (cx, W * 0.3, z0 + L * 0.68), W * 0.36 + g, W * 0.34 + g, sq=(1.2, 0.85), hint=(0, 1, 0))
    s.ell((cx, W * 0.27 * toe, z0 + L * 0.76), (W * 0.5 * toe + g, W * 0.28 * toe + g * 0.6, L * 0.25 + g))
    if point: s.cone((cx, W * 0.25, z0 + L * 0.8), (cx, W * 0.2 + point * 0.25, z0 + L + point), W * 0.36, W * 0.07)
    u = np.clip((top - an[1]) / (kn[1] - an[1]), 0, 1.3); tp = mix(an, kn, u)
    r0 = b.shr[1] * 1.05 + g * 1.2; r1 = (mix(b.shr[1], b.shr[0], min(u * 1.2, 1.1)) + g * 1.3) * shaft
    s.cone(an - [0, 0.02 * k, 0], tp + [0, 0.04 * k, 0], r0, r1, bulge=slouch * k, pos=0.5)
    if cuff: s.cyl(tp - [0, 0.07 * k, 0], tp + [0, 0.03 * k, 0], r1 + cuff * 0.4 * k, r1 + cuff * k, rnd=0.008 * k, k=0.008 * k)
    s.cut((0, 0.0, 0), (0, -1, 0), k=0.008 * k)
    m = s.mesh(0.006 * k, tris)
    m = clip(m, top - m.v[:, 1])
    m.paint(col, mat)
    src = T.skin.cutv((T.skin.v[:, 0] > 0) & (T.skin.v[:, 1] < kn[1] + 0.1))
    m.transfer(src, 6, what=('w',))
    # rigid-ish foot
    low = sstep(an[1] + 0.02 * k, an[1] - 0.03 * k, m.v[:, 1]); tz = sstep(b.J['toe'][2] - 0.03 * k, b.J['toe'][2] + 0.03 * k, m.v[:, 2])
    m.blend('footL', low * (1 - tz)); m.blend('toeL', low * tz)
    T.hide_where((V[:, 1] < top - 0.03 * k) & (np.abs(V[:, 0]) < b.sw + 0.1))
    def sp(X):
        sl = sstep(0.024 * k, 0.018 * k, X.y); X.tint(sole, sl); X.h += sl * 0.002 * k; X.rough += sl * 0.2
    base = paint or Cloth(col, var=0.12, edgewear=0.5, k=k, low=0.08 * k, loww=0.3, extra=creases(an + [0, 0.03 * k, 0.03 * k], 0.06 * k, (0, 1, 0.5), 150 / k, 0.002 * k))
    return T.piece(m, paint=chain(base, sp), density=density, th=0.006 * k, mirror=True)


def fray(T, m, length, col, pick=None, w=0.03, seed=0, out=0.15, tile='fray', down=0.3):
    """A fringe of loose threads along a garment's edges."""
    from cards import tile_uv
    rng = np.random.default_rng(seed); res = []
    for C, N, X in T.edges(m, pick, step=w / 3):
        n = len(C)
        D = unit(smooth_loop(-X + N * out + A([0, -down, 0]), 4))
        L = length * (0.7 + 0.5 * rng.random(n))
        root = C - D * length * 0.25 - N * 0.002; tip = C + D * L[:, None]
        for i in range(0, n, 3):
            j = [(i + q) % n for q in range(4)]
            G = np.stack([root[j], tip[j]])
            uu, vv = np.meshgrid(np.linspace(0, 1, 4) if rng.random() < 0.5 else np.linspace(1, 0, 4), [0.0, 1.0])
            c = grid(G); c.a['uv1'] = tile_uv(tile, uu, vv).reshape(-1, 2); c.a['n'] = np.concatenate([N[j], N[j]])
            c.paint(hexc(col) * rng.uniform(0.85, 1.05), 'plain'); c['ao'] = 0.9
            res.append(c)
    c = join(res)
    if len(c.f):
        c.transfer(m, 4, what=('w',))
        if m.meta.get('mirror'): c = c.both()
    return c


def cord(pts, r, col, mat='rope', n=6, per=5):
    return sweep(spline(A(pts), per=per), r, n).paint(col, mat)


def bow(c, nrm, s, col, mat='leather', r=None, tails=1.6):
    """A tied bow lying on a surface at c."""
    F = look(nrm); r = r or s * 0.12; out = [ball((0, 0, 0), (r * 1.8, r * 1.6, r * 1.4), 8, 5)]
    for sg in (1, -1):
        out.append(sweep(spline(A([(0, 0, 0), (sg * 0.6, 0.35, 0.1), (sg * 1.0, 0.05, 0.1), (sg * 0.6, -0.3, 0.05), (0, 0, 0)]) * s, per=5), r, 6))
        out.append(sweep(spline(A([(0, 0, 0), (sg * 0.25, -0.6, 0.1), (sg * 0.4, -tails, 0.05)]) * s, per=5), r, 6))
    return join(out).tf(F, c).paint(col, mat)


def skirt2(T, M, top, bottom, col, mat='cloth', flare=0.15, off=0.012, fold=0.015, nf=12, rows=24, n=84, paint=None, density=0.7, sim=None, rig=True, lining=0.25, **kw):
    """A long skirt on the simulated ring of chains."""
    b = T.b; k = T.k
    m = T.hang(top, bottom, paint=paint, density=density, th=0.004 * k, lining=lining, rows=rows, n=n, off=lambda t: off * (0.6 + 0.8 * np.minimum(1, t * 5)),
               flare=flare, col=col, mat=mat, fold=fold, nf=nf, **kw)
    rt = min(top, b.hip + 0.06 * k)
    if rig:
        skirt_rig(M, m, rt, bottom, n=12, segs=4 if (top - bottom) > 0.6 * k else 3, legR=b.thr[0] * 1.25, r=0.02 * k, **(sim or {}))
        m.meta['rig'] = (rt, bottom)
    else: leg_skirt(m, b, rt, bottom, 0.85)
    return m


def plate(T, field, off, col='#8a8c90', th=0.006, paint=None, drape=6, disp=None, rim=True, density=1.0, mat='metal', **kw):
    """A rigid armour plate cut from the body."""
    m = T.cut(field, off=off, col=col, mat=mat, th=th, drape=drape, disp=disp, hide=False, paint=paint or metal_paint(col, k=T.k), density=density, **kw)
    if rim and len(m.f): T.piping(m, th * 0.9, hexc(col) * 1.1, mat, n=5)
    return m


# ------------------------------------------------------------------ ornament
_tiles = {}


def embroidery(kind='vine', S=512, seed=3):
    """A tileable embroidered motif, drawn once: returns an S x S array in 0..1."""
    if kind in _tiles: return _tiles[kind]
    from PIL import Image, ImageDraw
    SS = 2; N = S * SS; im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); rng = np.random.default_rng(seed)
    def each(fn):
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1): fn(lambda p: ((p[0] + ox) * N, (p[1] + oy) * N))
    def stroke(P, w, fill=255, taper=True):
        P = np.asarray(P); k = len(P)
        def f(T):
            for i in range(k - 1):
                ww = w * (1 - 0.6 * i / k if taper else 1) * N
                a, b = T(P[i]), T(P[i + 1]); d.line([a, b], fill=fill, width=max(1, int(ww))); d.ellipse([a[0] - ww / 2, a[1] - ww / 2, a[0] + ww / 2, a[1] + ww / 2], fill=fill)
        each(f)
    def poly(P, fill=255): each(lambda T: d.polygon([T(p) for p in P], fill=fill))
    def leaf(p, ang, L, W, fill=255):
        t = np.linspace(0, 1, 12); c, s = math.cos(ang), math.sin(ang); hw = W * np.sin(np.pi * t) ** 0.8
        bend = 0.12 * L * np.sin(np.pi * t)
        loc = np.concatenate([np.stack([t * L, hw + bend], 1), np.stack([t * L, -hw + bend], 1)[::-1]])
        poly(np.stack([p[0] + loc[:, 0] * c - loc[:, 1] * s, p[1] + loc[:, 0] * s + loc[:, 1] * c], 1), fill)
        stroke([[p[0] + (u * L) * c - (0.12 * L * math.sin(math.pi * u)) * s, p[1] + (u * L) * s + (0.12 * L * math.sin(math.pi * u)) * c] for u in (0.1, 0.5, 0.85)], W * 0.18, 60, False)
    def flower(p, R, n=6, rot0=0.0):
        for i in range(n): leaf(p, rot0 + i / n * TAU, R, R * 0.3)
        th = np.linspace(0, TAU, 20); poly(np.stack([p[0] + R * 0.3 * np.cos(th), p[1] + R * 0.3 * np.sin(th)], 1), 40)
        poly(np.stack([p[0] + R * 0.18 * np.cos(th), p[1] + R * 0.18 * np.sin(th)], 1))
    def curl(p, ang, L, turn, w):
        pts = [np.array(p, float)]; a = ang
        for i in range(40):
            a += turn * (0.03 + 0.3 * (i / 40) ** 2); pts.append(pts[-1] + np.array([math.cos(a), math.sin(a)]) * L / 40 * (1 - 0.6 * i / 40))
        stroke(pts, w); return np.array(pts)
    if kind == 'vine':
        y = np.linspace(0, 1, 80)
        for x0, ph in ((0.25, 0), (0.75, math.pi)):
            x = x0 + 0.11 * np.sin(y * TAU + ph); stroke(np.stack([x, y], 1), 0.022, taper=False)
            for j, yy in enumerate((0.12, 0.37, 0.62, 0.87)):
                xx = x0 + 0.11 * math.sin(yy * TAU + ph); sd = 1 if j % 2 else -1
                c = curl((xx, yy), -0.6 if sd > 0 else math.pi + 0.6, 0.3, sd * 1.2, 0.016)
                leaf(c[8], (-1.4 if sd > 0 else math.pi + 1.4), 0.13, 0.035); leaf((xx, yy + 0.08), (0.5 if sd < 0 else math.pi - 0.5), 0.11, 0.03)
        flower((0.5, 0.25), 0.13, 6); flower((0.0, 0.75), 0.13, 6, 0.5); flower((0.5, 0.78), 0.07, 5); flower((0.0, 0.28), 0.07, 5)
    else:   # fleur: a mirrored heraldic spray
        def half(cx, cy, k):
            for sd in (1, -1):
                Q = lambda x, y: (cx + sd * x * k, cy + y * k)
                A_ = lambda a: a if sd > 0 else math.pi - a
                stroke(spline(np.array([Q(0, 0.45), Q(0.3, 0.25), Q(0.36, -0.05), Q(0.2, -0.3), Q(0, -0.48)]), per=8), 0.02 * k * 1.6, taper=False)
                curl(Q(0.02, 0.2), A_(-0.3), 0.4 * k, -sd * 1.3, 0.03 * k * 1.4)
                curl(Q(0.02, -0.05), A_(-0.9), 0.3 * k, sd * 1.3, 0.025 * k * 1.4)
                leaf(Q(0.05, 0.32), A_(0.1), 0.2 * k, 0.05 * k); leaf(Q(0.0, -0.2), A_(-1.1), 0.2 * k, 0.05 * k)
                leaf(Q(0.36, 0.0), A_(0.6), 0.12 * k, 0.035 * k)
            leaf((cx, cy + 0.15 * k), -math.pi / 2, 0.4 * k, 0.08 * k); flower((cx, cy + 0.12 * k), 0.1 * k, 4, math.pi / 4)
        half(0.25, 0.25, 0.62); half(0.75, 0.75, 0.62)
        flower((0.75, 0.25), 0.08, 4, math.pi / 4); flower((0.25, 0.75), 0.08, 4, math.pi / 4)
    _tiles[kind] = np.asarray(im.resize((S, S), Image.LANCZOS), float) / 255
    return _tiles[kind]


def tiled(img, u, v):
    S = img.shape[0]
    return ndimage.map_coordinates(img, [(v % 1) * S, (u % 1) * S], order=1, mode='grid-wrap')


def cyl_uv(T, r=0.15, zc=0.0, period=None):
    """Coordinates wrapped round the trunk, optionally snapped so a repeat of `period` closes seamlessly."""
    a = np.arctan2(T.x, T.z - zc) / TAU; C = TAU * r
    if period: C = max(1, round(C / period)) * period
    return a * C, -T.y


def embroider(c2, kind='vine', s=0.12, amt=0.9, depth=0.0008, rough=-0.25, mask=None, proj=None, r=0.15):
    img = embroidery(kind)
    def p(T):
        if proj: u, v = proj(T)
        elif 'duv' in T.A and np.ptp(T['duv']) > 0: u, v = T['duv'][:, 0], T['duv'][:, 1]
        else: u, v = cyl_uv(T, r, period=s)
        d = tiled(img, u / s, v / s)
        if mask is not None: d = d * mask(T)
        T.tint(hexc(c2) * (0.9 + 0.2 * noise(T.P * 300, 1))[:, None], d * amt); T.h += d * depth; T.rough += d * rough
    return p


def gilt(T, d, col, across=None, along=None, w=0.02, kind='scroll', depth=0.0012):
    """Paint a band of gold braid where d (0..1 coverage) is set. across in -1..1, along in metres."""
    if across is None: mot = np.full(T.n, 0.6)
    elif kind == 'scroll': mot = scroll(along, across, w * 1.6)
    elif kind == 'dots': mot = np.clip(sstep(0.5, 0.35, np.hypot(((along / (w * 0.8)) % 1 - 0.5) * 1.6, across)) + sstep(0.7, 0.8, np.abs(across)), 0, 1)
    elif kind == 'cord': mot = np.clip(0.55 + 0.25 * np.sin((along / w * 3 + across) * TAU) + 0.4 * sstep(0.6, 0.85, np.abs(across)) - 0.4 * sstep(0.15, 0, np.abs(np.abs(across) - 0.5)), 0, 1)
    else: mot = np.clip(0.5 + 0.5 * np.sin((along / w * 4 + across * 1.2) * TAU) * 0.6 + sstep(0.7, 0.85, np.abs(across)), 0, 1)
    T.tint(hexc(col) * ((0.82 + 0.25 * mot) if kind == 'cord' else (0.7 + 0.42 * mot))[:, None], d); T.h += d * depth * (0.6 + mot); T.rough -= d * (0.25 + 0.15 * mot)


def band_field(dist, w, aa=0.0015):
    """Coverage and cross coordinate for a band from dist 0 to w."""
    return sstep(-aa, aa, dist) * sstep(w + aa, w - aa, dist), np.clip(dist / w * 2 - 1, -1, 1)


# ------------------------------------------------------------------ hanging cloth
def hang_sheet(M, G, prefix, parent, chains=3, segs=4, start=0.25, stiff=0.08, drag=0.12, grav=1.0, r=0.02, limit=1.3, fall=0.85, root=None, **kw):
    """Rig a sheet G[rows, cols, 3] (row 0 fixed) on spring chains. Returns a function that weights a mesh built from it."""
    R, C = G.shape[:2]
    cols = np.linspace(C * 0.12, C * 0.88 - 1, chains).round().astype(int) if chains > 1 else np.array([C // 2])
    idx = np.linspace(start * (R - 1), R - 1, segs + 1).round().astype(int)
    acc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
    names = [M.chain(f'{prefix}{i}_', parent, G[idx, c], stiff=stiff, drag=drag, grav=grav, r=r, limit=limit, fall=fall, **kw) for i, c in enumerate(cols)]
    def weigh(m, rows=None, cs=None):
        if rows is None: rows, cs = np.repeat(np.arange(R), C), np.tile(np.arange(C), R)
        W = {}; s = np.interp(rows, np.arange(R), acc)
        for i in range(chains):
            wc = np.interp(cs, cols, np.eye(chains)[i]) if chains > 1 else np.ones(len(m))
            tmp = Mesh(m.v, m.f); param_w(tmp, names[i], s, acc[idx], root=root or parent, soft=1.0)
            for n, w in tmp.w.items(): W[n] = W.get(n, 0) + w * wc
        m.w = W; return m
    return weigh


def clear_of(G, sc, gap, it=4, fixed=1):
    """Push a cloth grid out of a field and relax it."""
    sh = G.shape
    for _ in range(it):
        X = G.reshape(-1, 3).copy(); d = sc.d(X); g = np.broadcast_to(gap, sh[:2]).ravel(); k = d < g
        if k.any(): X[k] += sc.n(X[k], 0.01) * (g[k] - d[k])[:, None]
        X = X.reshape(sh); Y = ndimage.gaussian_filter(X, (1, 1, 0), mode='nearest'); Y[:fixed] = G[:fixed]; G = Y
    X = G.reshape(-1, 3).copy(); d = sc.d(X); g = np.broadcast_to(gap, sh[:2]).ravel() * 0.8; k = d < g
    if k.any(): X[k] += sc.n(X[k], 0.01) * (g[k] - d[k])[:, None]
    return X.reshape(sh)


def taut(F, y0, y1, amt=1.0, front=True, it=30):
    """Make cloth span hollows of the trunk (cleavage, spine) between heights y0 and y1, as a fitted bodice does."""
    P = F.person; V = F.V.copy()
    w = (pw_(P, 'hips', 'spine', 'chest', 'chest2', 'clav*') > 0.6) * sstep(y0 - 0.05, y0, V[:, 1]) * sstep(y1 + 0.05, y1, V[:, 1])
    # radial envelope per height
    th = np.arctan2(V[:, 0], V[:, 2]); r = np.hypot(V[:, 0], V[:, 2])
    nb, ny = 48, 40; sel = w > 0
    bi = ((th + math.pi) / TAU * nb).astype(int) % nb; yi = np.clip(((V[:, 1] - y0 + 0.05) / (y1 - y0 + 0.1) * ny).astype(int), 0, ny - 1)
    E = np.zeros((ny, nb)); np.maximum.at(E, (yi[sel], bi[sel]), r[sel])
    for _ in range(6): E = np.where(E > 0, E, ndimage.maximum_filter(E, 3, mode=('nearest', 'wrap')))
    # convex-ish closing across the front and under the bust
    C = ndimage.grey_closing(E, size=(9, 9), mode=('nearest', 'wrap'))
    C = ndimage.gaussian_filter(np.maximum(C, E), 1.2, mode=('nearest', 'wrap'))
    fy = (V[:, 1] - y0 + 0.05) / (y1 - y0 + 0.1) * ny - 0.5; fb = (th + math.pi) / TAU * nb - 0.5
    tgt = ndimage.map_coordinates(C, [fy, fb], order=1, mode='grid-wrap')
    push = np.maximum(tgt - r, 0) * w * amt * (r > tgt * 0.5)
    push = smooth(push, P.B.adj, 4, 0.5)
    D = np.stack([np.sin(th), 0 * th, np.cos(th)], 1) * push[:, None]
    F.V = V + D; F._f = {}; F.sc = F.sculpt()
    return F


def pw_(P, *n):
    cols = [BI[b] for b in BONES if any(b == q or (q.endswith('*') and b.startswith(q[:-1])) for q in n)]
    return P.W[:NB][:, cols].sum(1)


def edge_curve(T, m, pick=None):
    """Distance function to the actual cut edge of garment m: f(points) -> (distance, metres along)."""
    E = T.edges(m, pick, step=0.004, it=2)
    C = np.concatenate([e[0] for e in E]); L = np.concatenate([np.arange(len(e[0])) * perim(e[0]) / len(e[0]) for e in E]); tr = cKDTree(C)
    def f(Q):
        d, i = tr.query(Q, workers=2); return d, L[i]
    return f


def revolve(prof, n=48, sz=1.0, per=4, shape=None, at=(0, 0, 0), R=None):
    """A smooth turned surface with bake coordinates. prof: (r, y) from bottom to top. shape(ang, t) -> radial scale."""
    P = spline(A(prof), per=per) if per > 1 else A(prof); P[:, 0] = np.maximum(P[:, 0], 0.0005)
    th = np.arange(n) / n * TAU; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = L / L[-1]
    TH, TT = np.meshgrid(th, t); r = P[:, 0][:, None] * (shape(TH, TT) if shape else 1)
    G = np.stack([np.sin(TH) * r, np.broadcast_to(P[:, 1][:, None], TH.shape), np.cos(TH) * r * sz], -1)
    circ = TAU * P[:, 0].mean()
    m = grid(G, close_u=True, uv=np.stack([TH / TAU * circ, np.broadcast_to(L[:, None], TH.shape)], -1))
    m.a['ang'] = TH.ravel(); m.a['g'] = np.repeat(P[:, 1], n)
    c = A([0, P[:, 1].mean(), 0]); m.outward(c)
    m.tf(R, at); m.meta = dict(grid=True, period=circ)
    return m


def turned(T, m, col, mat, paint=None, density=1.0, bone='head', **kw):
    return T.piece(m, col, mat, paint=paint, density=density, uv='grid', bone=bone, **kw)
