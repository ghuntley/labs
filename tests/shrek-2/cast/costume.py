"""Complete costumes for the human leads: tunics, gowns, armour, cloaks, hoods and regalia.
An Outfit wraps one Char and one Look; lengths are metres on a 1.8 m body and scale with height."""
import math
import numpy as np
from scipy.ndimage import gaussian_filter
from people import *
from wardrobe import *
from hair import card, cards_merge, hang, smooth_path, clear
from hairdos import sdir, sang, proxy, gnorm


def K(c): return B_(c).H / 1.8
def shade_of(col, k): return np.clip(rgb(col) * k, 0, 1)
def mixc(a, b, t): return lerp(rgb(a), rgb(b), t)


# ====================================================================== paints
def body_uv(c):
    """Pattern coordinates for seamless garments: around the torso, along the arms."""
    b = B_(c); ua = b['upperarm']; r = float(b.p['chest'][0]) if hasattr(b, 'p') else 0.17
    def f(t):
        arm_ = np.abs(t['part']) > 0.5
        u = np.where(arm_, np.arctan2(t.y - ua[1], t.z - ua[2]) * 0.05, np.arctan2(t.x, t.z) * r)
        v = np.where(arm_, np.abs(t.x), t.y)
        return u, v
    return f


def torso_only(fn):
    def f(t):
        keep = (t.col.copy(), t.rough.copy(), t.h.copy(), t.mask.copy()); fn(t); m = (np.abs(t['part']) < 0.5) * 1.0
        t.col = lerp(keep[0], t.col, m[:, None]); t.rough = lerp(keep[1], t.rough, m); t.h = lerp(keep[2], t.h, m); t.mask = lerp(keep[3], t.mask, m)
    return f


def sleeves_only(fn):
    def f(t):
        keep = (t.col.copy(), t.rough.copy(), t.h.copy(), t.mask.copy()); fn(t); m = (np.abs(t['part']) > 0.5) * 1.0
        t.col = lerp(keep[0], t.col, m[:, None]); t.rough = lerp(keep[1], t.rough, m); t.h = lerp(keep[2], t.h, m); t.mask = lerp(keep[3], t.mask, m)
    return f


def cloth_folds(c, amt=1.0, seed=0):
    """Soft creases at the waist and elbows of a seamless garment."""
    b = B_(c); k = K(c); ua, fa = b['upperarm'], b['forearm']; wy = b.Y(0.3) if hasattr(b, 'Y') else b['spine'][1]
    return [folds(0.0025 * amt * k, 45 / k, (0.35, 1, 0.2), 3.5, seed + 1, 0.06 * amt, where=lambda t: (np.abs(t['part']) < 0.5) * (0.35 + gauss(t.y - wy, 0.12 * k))),
            folds(0.003 * amt * k, 60 / k, (1, 0.3, 0.25), 3.5, seed + 2, 0.08 * amt, where=lambda t: (np.abs(t['part']) > 0.5) * (0.3 + gauss(np.abs(t.x) - fa[0], 0.09 * k)))]


def garb(c, col, cls='cloth', col2=None, amt=1.0, extra=(), pat=None, rough=None, v=0.06, **kw):
    """Standard garment fabric with variation and creases. pat: (col, size, amount[, metal]) damask."""
    ps = []
    if col2 is not None: ps.append(vary(0.05, 5, col2, 0.4, 3))
    if pat: ps.append(damask(pat[0], pat[1], pat[2], pat[3] if len(pat) > 3 else 0.0, coord=body_uv(c)))
    if amt: ps += cloth_folds(c, amt)
    return fabric(col, cls, rough, v, extra=ps + list(extra), **kw)


def drape_mat(col, cls='cloth', col2=None, amt=1.0, extra=(), pat=None, rough=None, v=0.06, **kw):
    """Fabric for skirts and capes."""
    ps = []
    if col2 is not None: ps.append(vary(0.05, 4, col2, 0.4, 3))
    if pat: ps.append(damask(pat[0], pat[1], pat[2], pat[3] if len(pat) > 3 else 0.0))
    if amt: ps.append(vfolds(0.004 * amt, 32, 0.08 * amt))
    return fabric(col, cls, rough, v, extra=ps + list(extra), **kw)


def motif(col, size=0.08, amt=1.0, metal=0.0, kind='fleur', coord=None, h=0.0008, rough=None):
    """Scattered heraldic motifs on a staggered grid."""
    def f(t):
        u, v = coord(t) if coord else ((t.u, t.v) if 'uv' in t.a else cyl(t, r=0.18))
        j = np.floor(v / size); x = ((u / size + 0.5 * (j % 2)) % 1 - 0.5) * 2; y = ((v / size) % 1 - 0.5) * 2; ax = np.abs(x)
        if kind == 'fleur':
            d = np.minimum(np.hypot(x / 0.16, (y - 0.12) / 0.42), np.hypot((ax - 0.30) / 0.16, (y - 0.05) / 0.22))
            d = np.minimum(d, np.hypot(x / 0.36, (y + 0.2) / 0.07)); d = np.minimum(d, np.hypot(x / 0.14, (y + 0.36) / 0.16))
            m = sstep(1.05, 0.9, d)
        elif kind == 'star':
            a = np.arctan2(y, x); r = np.hypot(x, y); m = sstep(0.05, -0.05, r - (0.28 + 0.2 * np.cos(a * 4) ** 2 * np.sign(np.cos(a * 4)) * 0.8))
        elif kind == 'flower':
            a = np.arctan2(y, x); r = np.hypot(x, y); m = sstep(0.05, -0.05, r - (0.36 + 0.12 * np.cos(a * 5))) * (0.6 + 0.4 * sstep(0.1, 0.16, r))
        elif kind == 'diamond':
            d = ax + np.abs(y) * 0.8; m = sstep(0.5, 0.44, d) * (1 - 0.7 * sstep(0.25, 0.2, d))
        elif kind == 'quatre':
            d = np.minimum(np.hypot(ax - 0.2, y), np.hypot(x, np.abs(y) - 0.2)); m = sstep(0.22, 0.18, d)
        else: m = sstep(0.3, 0.25, np.hypot(x, y))
        t.mix(col, m * amt); t.h = t.h + m * h
        if metal: t.mask = np.maximum(t.mask, m * metal)
        if rough is not None: t.rough = lerp(t.rough, rough, m)
    return f


def quilt(size=0.05, amt=1.0, coord=None):
    def f(t):
        u, v = coord(t) if coord else ((t.u, t.v) if 'uv' in t.a else cyl(t, r=0.18))
        a = np.abs(((u + v) / size) % 1 - 0.5); b = np.abs(((u - v) / size) % 1 - 0.5); d = 0.5 - np.maximum(a, b)
        g = sstep(0.0, 0.2, d); t.h = t.h + g * 0.002 * amt; t.mul(1 - 0.18 * amt * (1 - g))
    return f


def scales(size=0.03, amt=1.0, coord=None):
    """Overlapping scale mail / fish-scale embroidery."""
    def f(t):
        u, v = coord(t) if coord else ((t.u, t.v) if 'uv' in t.a else cyl(t, r=0.18))
        j = np.floor(v / (size * 0.7)); x = ((u / size + 0.5 * (j % 2)) % 1 - 0.5); y = (v / (size * 0.7)) % 1
        d = np.hypot(x, (1 - y) * 0.7); g = sstep(0.62, 0.5, d) * (0.4 + 0.6 * d / 0.6)
        t.h = t.h + g * 0.0015 * amt; t.mul(1 - 0.25 * amt * (1 - np.clip(g * 1.3, 0, 1)))
    return f


def vstripe(col, x=0.0, w=0.01, front=True, back=False, metal=0.0, rough=None, h=0.001, y0=-9, y1=9, both_=False):
    """A vertical stripe at |x| (or x)."""
    def f(t):
        xx = np.abs(t.x) if both_ else t.x; xx0 = x(t.y) if callable(x) else x
        side = ((t.z > 0) & front) | ((t.z <= 0) & back)
        m = sstep(w + 0.002, w - 0.002, np.abs(xx - xx0)) * side * (t.y > y0) * (t.y < y1) * (np.abs(t['part']) < 0.5)
        t.mix(col, m); t.h = t.h + m * h
        if metal: t.mask = np.maximum(t.mask, m * metal)
        if rough is not None: t.rough = lerp(t.rough, rough, m)
    return f


def hband(col, y, w=0.01, metal=0.0, rough=None, h=0.001):
    return where(lambda t: sstep(w + 0.002, w - 0.002, np.abs(t.y - (y(t) if callable(y) else y))), col, 1.0, metal, rough, h)


def braid_trim(col=GOLD, col2='#7a5018', w=0.02, at=0.0, key='edge', metal=0.7, pat='scroll'):
    # patterns finer than a few texels only alias, so narrow trims stay plain
    n_ = max(w * 1.6, 0.035)
    soft_d = lambda u, v: sstep(0.55, 0.3, np.abs((u / n_) % 1 - 0.5) + np.abs(v - 0.5))
    soft_o = lambda u, v: sstep(0.36, 0.18, np.hypot(((u / n_) % 1 - 0.5), (v - 0.5)))
    soft_s = lambda u, v: sstep(0.2, 0.05, np.abs(v - (0.5 + 0.25 * np.sin(u / (n_ * 1.4) * 2 * np.pi))))
    soft_z = lambda u, v: sstep(0.24, 0.08, np.abs(v - (0.25 + 0.5 * np.abs((u / n_) % 1 * 2 - 1))))
    soft_l = lambda u, v: sstep(0.14, 0.04, np.abs(v - 0.5))
    P = dict(scroll=soft_s, diamond=soft_d, dots=soft_o, zig=soft_z, lines=soft_l, plain=None)[pat]
    if w < 0.014: P = None
    c2 = mixc(col, col2, 0.6)
    return trim(col, w, at, key, rough=0.4 if metal else 0.6, metal=metal, pattern=P, col2=c2, soft=0.003)


def grad(col, y0, y1, amt=1.0):
    """Fade toward col from y0 (none) to y1 (full)."""
    return where(lambda t: sstep(y0, y1, t.y), col, amt)


def steel(col='#b8bcc4', rough=0.28, extra=(), **kw):
    def f(t):
        n = fbm(t.P, 8, 3, 2); t.mul(1 + 0.04 * n); t.rough = t.rough + 0.05 * n + 0.06 * sstep(0.2, 0.6, fbm(t.P, 24, 2, 5))
    kw.setdefault('p1', 0.8)
    return M('metal', col, rough, [f] + list(extra), **kw)


def mail_mat(col='#8a8c90'): return M('mail', col, 0.45, [vary(0.12, 10)])


def sequin(col, col2=None, glitter=0.8, metal=0.5, cls='silk', extra=()):
    def f(t):
        w = worley(t.P, 160, 3); t.mul(0.8 + 0.4 * w[:, 2]); t.mask = np.maximum(t.mask, metal * (0.6 + 0.4 * w[:, 2]))
        if col2 is not None: t.mix(col2, (w[:, 2] > 0.7) * 0.6)
    return M(cls, col, 0.35, [vary(0.08, 6), f] + list(extra), p1=glitter)


def sole(col='#1c140e'): return lambda t: t.mix(col, t['sole'])


# ====================================================================== the outfit builder
class Outfit:
    def __init__(self, c, lk):
        self.c, self.lk, self.b, self.sk, self.T = c, lk, c.b, c.sk, c.T
        self.k = k = c.b.H / 1.8; self.Y = c.b.Y; self.sy = c.b.sy; self.ny = c.b['neck'][1]
        self.ua = c.b['upperarm']; self.knee = c.b['shin'][1]; self.hip = c.b['thigh'][1]
        self.cw = c.b.p['chest'][0]

    def add(self, m, mat, bone=None, **kw): return self.lk.add(m, mat, bone, **kw)
    def both(self, m, mat, bone=None, **kw): return self.lk.add(m, mat, bone, sym=True, **kw)

    def on(self, m, src, mat, **kw):
        """Add a piece that moves with another garment."""
        if isinstance(m, (list, tuple)): m = merge(m)
        if not len(m.f): return m
        if callable(src): src(m)
        else: bind_to(self.c, m, src)
        return self.lk.add(m, mat, **kw)

    def neck(self, drop=0.02, side=0.0, back=0.01):
        k = self.k; return (self.ny - drop * k, self.ny + 0.02 * k + side * k, self.ny + 0.03 * k + back * k)

    def cut(self, front=None, back=None, w=0.11, wb=None, shape='square', bshape=None, soft=0.025):
        """Neckline opening; front/back are torso fractions (0 hips .. 1 shoulders)."""
        k = self.k; f = None if front is None else self.Y(front); bk = None if back is None else self.Y(back)
        if shape == 'v':
            # a V that reaches half width w at the base of the neck and stops widening there
            top_ = self.neck_r()[3] if hasattr(self.c, 'fp') else self.ny
            def one(y0, hw):
                hgt = max(top_ - y0, 0.03); s = hw / hgt
                return lambda x, y: np.maximum((np.abs(x) - (y - y0) * s) / math.hypot(1, s), np.abs(x) - hw * 1.15)
            F_ = one(f, w * k) if f is not None else None; B_f = one(bk, (wb or w) * k) if bk is not None else None
            if bshape and bshape != 'v' and bk is not None:
                other = cutout(None, bk, w * k, (wb or w) * k, bshape, bshape, soft=soft * k); B_f = lambda x, y: other(np.stack([x, y, -np.ones_like(x)], 1))
            def fn(P):
                x, y, z = P[:, 0], P[:, 1], P[:, 2]; out = np.full(len(P), 9.0)
                return np.where(z > 0, F_(x, y) if F_ else out, B_f(x, y) if B_f else out)
            return fn
        return cutout(f, bk, w * k, (wb or w) * k, shape, bshape, soft=soft * k)

    def vwaist(self, f=0.25, drop=0.06, pw=3):
        y = self.Y(f); d = drop * self.k; return lambda a: y - d * np.maximum(np.cos(a), 0) ** pw

    # ---- torso
    def sleeve(self, to=0.97, ease=0.006, **kw):
        k = self.k; o = dict(to=to, ease=ease * k if np.isscalar(ease) else ease, rows=max(3, int(12 * to)), fold=0.001 * k, fine=True)
        for n, v in kw.items(): o[n] = v * k if n in ('bell', 'puff', 'fold', 'drop') else v
        return o

    def top(self, mat, bottom=0.2, cut=None, neck=None, sleeves=0.97, gap=0.008, hang=0.3, name='top', hem=False, **kw):
        yb = self.Y(bottom) if np.isscalar(bottom) else bottom
        if sleeves is not None and not isinstance(sleeves, dict): sleeves = self.sleeve(sleeves)
        kw.setdefault('n', 48); kw.setdefault('relax', 14)
        if sleeves is not None: kw.setdefault('armhole', 3)
        m = bodice(self.c, yb, cut, neck or self.neck(), sleeves, gap=gap, hang=hang, trim_hem=hem, **kw)
        self.layer(m)
        dress(self.c, self.lk, m, mat, name, hem); return m

    def layer(self, m, clear_=0.007):
        """Keep an outer garment clear of the ones beneath it."""
        under_ = self.__dict__.setdefault('_layers', [])
        raw = m.meta.get('raw', m); n0 = len(raw.v)
        if under_:
            P = m.v[:n0].copy(); push = np.zeros(n0); N = m.n[:n0]
            for u in under_:
                bv = u.bvh(); i, uv, dist = bv.closest(P); Q = bv.sample(u.v, i, uv); Nu = norm(bv.sample(u.n, i, uv))
                dd = ((P - Q) * Nu).sum(1); need = np.where((dist < 0.08 * self.k) & ((Nu * N).sum(1) > 0.3), np.maximum(clear_ * self.k - dd, 0), 0)
                push = np.maximum(push, need)
            if push.max() > 0:
                tmp = Mesh(P, raw.f); sm = push.copy()
                from scipy.sparse import csr_matrix
                G_ = adjacency(tmp)
                for _ in range(3): sm = np.maximum(sm, (G_.multiply(sm[None]).max(1).toarray().ravel()) * 0.8)
                sm = np.maximum(tmp.smoothed(6, 0.5, 0, None, sm), push)
                D_ = N * sm[:, None]
                if len(m.v) > n0:
                    from scipy.spatial import cKDTree
                    D_ = np.vstack([D_, D_[cKDTree(P).query(m.v[n0:])[1]]])
                m.v = m.v + D_
                if raw is not m: raw.v = m.v[:n0].copy()
                nn = Mesh(m.v[:n0], raw.f).normals().n; m.n[:n0] = nn
                if raw is not m: raw.n = nn
        under_.append(raw)

    def vest(self, mat, bottom=0.2, cut=None, neck=None, gap=0.018, opening=None, name='vest', thick=0.007, **kw):
        return self.top(mat, bottom, cut, neck or self.neck(0.02, 0.0, 0.0), None, gap, name=name, thick=thick, hem=True, opening=opening, **kw)

    def skin(self, y0=0.5):
        """Bare torso skin (for low necklines beyond the shared yoke)."""
        m = garment(self.b, self.Y(y0), self.T.neckline(*self.neck(-0.02, 0.02, 0.02)), n=40, rows=(6, 6, 5), gap=0.0, tailor=self.T, hang=0, thick=0, armhole=False)
        return self.add(m, self.c.skinmat, name='skin')

    # ---- skirts
    def skirt(self, mat, y0=0.25, y1=0.03, flare=0.15, folds=12, famp=0.02, n=64, rows=None, gap=0.012, rig=None, name='skirt', follow=0.7, stiff=1.0, chains=8, segs=3, inner=0.0, kind='skirt', thick=0.006, closed=True, **kw):
        k = self.k; ya = self.Y(y0) if np.isscalar(y0) else y0
        L = (ya if np.isscalar(ya) else float(ya(np.array([1.5]))[0])) - (y1 if np.isscalar(y1) else float(y1(np.array([1.5]))[0]))
        rows = rows or int(np.clip(L / (0.06 * k), 5, 18))
        if 'prof' in kw and kw['prof'] is not None: kw['prof'] = [(t, r * k) for t, r in kw['prof']]
        if 'back' in kw: kw['back'] *= k
        G = skirt_grid(self.c, ya, y1, flare * k, n, rows, gap, folds, famp * k, closed=closed, **kw)
        if L < 0.5 * k: segs = min(segs, 2)
        rig = skirt(self.c, self.lk, G, mat, thick, chains, segs, follow, stiff, rig, closed, name, inner, kind)
        self.G, self.rig = G, rig
        return G, rig

    def hem(self, mat, y0=0.25, drop=0.25, flare=0.04, folds=10, famp=0.008, follow=0.6, n=48, **kw):
        """Short skirt of a tunic."""
        ya = self.Y(y0) if np.isscalar(y0) else float(y0(np.array([1.5]))[0])
        y1 = kw.pop('y1', ya - drop * self.k)
        return self.skirt(mat, y0, y1, flare, folds, famp, n, follow=follow, stiff=1.6, chains=6, segs=1, name='hem', **kw)

    def overskirt(self, mat, y0, y1, open0=0.05, open1=0.6, rig=None, gap=0.025, flare=0.16, n=48, rows=14, folds=10, famp=0.02, pw=1.3, **kw):
        """Open-fronted overskirt whose split widens toward the hem."""
        k = self.k; ya = self.Y(y0) if np.isscalar(y0) else y0
        G = skirt_grid(self.c, ya, y1, flare * k, n, rows, gap, folds, famp * k, a=(0, 2 * np.pi), closed=False, **kw)
        # remap columns so the opening grows
        zc = float(self.b.cz(ya if np.isscalar(ya) else np.mean(ya(np.linspace(0, 3, 8)))))
        out = np.zeros_like(G); u = np.linspace(0, 1, n)
        for i, t in enumerate(np.linspace(0, 1, rows)):
            o = lerp(open0, open1, t ** pw); ang = o + (2 * np.pi - 2 * o) * u
            r = np.linalg.norm(G[i][:, [0, 2]] - [0, zc], axis=1); src = np.linspace(0, 2 * np.pi, n)
            rr = np.interp(ang, src, r); yy = np.interp(ang, src, G[i][:, 1])
            out[i] = np.stack([np.sin(ang) * rr, yy, zc + np.cos(ang) * rr], 1)
        rig = skirt(self.c, self.lk, out, mat, 0.005, rig=rig, closed=False, name='overskirt', inner=0.5)
        return out, rig

    def band_on(self, G, rig, mat, t0=0.9, t1=1.0, off=0.005, closed=True, rows=3):
        m = cloth(on_grid(G, t0, t1, rows, off * self.k, closed), closed, 0.004 * self.k, (True, True)); rig(m); m.a['u'] = m.a['uv'][:, 0]
        return self.add(m, mat, name='band')

    def ruffle(self, P, out, down, mat, rig=None, w=0.04, n=None, amp=0.008, closed=True, lace=False, src=None):
        """A frilled strip hanging from path P."""
        P = np.asarray(P, float); k = self.k; w *= k
        L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); cnt = int(np.clip(L / (0.012 * k), 24, 160))
        Q = resample(np.vstack([P, P[:1]]) if closed else P, cnt + (1 if closed else 0))
        idx = np.linspace(0, len(P) - 1, len(Q)).astype(int)
        O = np.broadcast_to(out, P.shape)[idx]; D = np.broadcast_to(down, P.shape)[idx]
        if closed: Q, O, D = Q[:-1], O[:-1], D[:-1]
        s = np.arange(len(Q)) * (L / len(Q)); waves = max(4, round(L / (0.05 * k)))
        ph = s / L * waves * 2 * np.pi
        G = np.array([Q + D * w * t + O * (w * 0.25 * t + amp * k * np.sin(ph) * t)[:, None] for t in (0, 0.5, 1.0)])
        m = grid(G, close_u=closed)
        if (m.n[len(Q):2 * len(Q)] * O).sum() < 0: m.flip()
        if lace:
            m.a['duv'] = np.stack([m.a['uv'][:, 0] / w, m.a['g'][:, 1]], 1); m.meta.update(noocc=True, noao=True, norebind=True); grp = 'body:cards'
        else:
            m2 = m.copy().flip(); m2.v = m2.v - m.n * 0.001; m = merge([m, m2]); grp = 'body'
        m.a['edge'] = (1 - m.a['g'][:, 1]) * w
        if rig is not None: rig(m)
        elif src is not None: bind_to(self.c, m, src)
        else: self.b.bind(m, 2)
        return self.add(m, mat, group=grp, name='ruffle')

    # ---- limbs
    def legs(self, mat, to=0.97, frm=0.0, gap=0.005, ease=0.0, fold=0.002, seat=True, **kw):
        k = self.k; e = (lambda t: ease * k + 0 * t) if np.isscalar(ease) else (lambda t: ease(t) * k)
        m = legs(self.c, to=to, frm=frm, gap=gap, ease=e, fold=fold, **kw); self.both(m, mat, name='legs')
        if seat and frm == 0: self.add(pelvis(self.c, self.Y(0.25), gap), mat, name='seat')
        return m

    def under(self, shoe='#3a2a20', hose='#4a4038'):
        self.both(shoes(self.c, 0.09, tris=360), leather(shoe, 0.5), name='shoe')
        self.both(legs(self.c, frm=0.4, to=0.97, gap=0.0, n=10, rows=6), fabric(hose, dens=0.3), name='hose')

    def boots(self, col='#3e2c20', top=0.6, cuff=0.0, mat=None, point=0.2, cuffc=None, **kw):
        """top: fraction of the shin covered (0 = shoe, 1 = knee)."""
        k = self.k; b = self.b; ft = b['foot'][1]; y = lerp(ft, self.knee, top) if top > 0 else 0.08
        mat = mat or leather(col, 0.45, extra=[sole(), folds(0.002 * k, 110 / k, (0, 1, 0.5), 3, 1, 0.1, where=lambda t: gauss(t.y - ft - 0.04 * k, 0.06 * k)), grime(0.0, 0.1 * k, '#6a5a44', 0.3)])
        kw.setdefault('tris', 700 if top > 0.2 else 450)
        m = shoes(self.c, y, point=point, **kw); self.both(m, mat, name='boot')
        if cuff:
            sh = b['shin']; z = lerp(b['foot'][2], sh[2], top); x = b['foot'][0]; L = b.limbs['shin'][2]
            r = np.interp(y, [ft, sh[1]], [L[-1], L[0]]) + kw.get('gap', 0.012 * k)
            a = np.linspace(0, 2 * np.pi, 20, endpoint=False); h = cuff * k
            G = np.array([np.stack([x + np.sin(a) * (r + dr * k), y + r * 0.2 + dy * h + 0 * a, z + np.cos(a) * (r + dr * k)], 1) for dy, dr in ((-0.4, -0.010), (0.05, -0.004), (0.12, 0.004), (0.0, 0.010), (-1.0, 0.016), (-1.05, 0.010), (-0.7, -0.004))])
            cf = grid(G, close_u=True, flip=True); cf.a['hem'] = np.abs(cf.a['g'][:, 1] - 0.7) * h * 2
            self.both(cf, leather(cuffc or col, 0.45), 'shin_l', name='cuff')
        return m

    def barefoot(self):
        b = self.b; k = self.k; ft = b['foot']; x = ft[0]; L = b.p['foot']; c = Clay(); r = b.limbs['shin'][2][-1]
        c.cone((x, ft[1] + 0.06 * k, ft[2]), (x, 0.05 * k, ft[2]), r * 0.95, r, k=0.02)
        c.ell((x, 0.04 * k, ft[2] - 0.01), (r * 1.0, 0.04 * k, r * 1.2), k=0.02)
        c.ell((x, 0.035 * k, ft[2] + L * 0.45), (L * 0.24, 0.035 * k, L * 0.5), k=0.03)
        for i in range(5): c.ell((x - L * 0.17 + i * L * 0.085, 0.018 * k, ft[2] + L * (0.98 - i * 0.05)), (L * (0.06 - i * 0.005), 0.018 * k, L * 0.1), k=0.006)
        c.plane((x, 0, 0), (0, -1, 0), k=0.004)
        m = c.mesh(0.005 * k, tris=600); to = b['toe']
        tz = sstep(to[2] - 0.03, to[2] + 0.03, m.v[:, 2]); sz = sstep(ft[1] - 0.01, ft[1] + 0.06, m.v[:, 1])
        self.sk.blend(m, {'toe_l': tz * (1 - sz), 'foot_l': (1 - tz) * (1 - sz), 'shin_l': sz})
        return self.both(m, self.c.skinmat, name='foot')

    def arm(self, mat, frm=0.0, to=1.0, gap=0.0, ease=None, **kw):
        k = self.k; m = arm(self.c, frm, to, gap, ease=(lambda t: ease(t) * k) if ease is not None else None, **kw)
        return self.both(m, mat, name='arm')

    def bare_arms(self, frm=0.3): return self.arm(self.c.skinmat, frm, 1.0, 0.0, rows=10)

    def cuff(self, mat, at=0.9, w=0.08, gap=0.014, flare=0.0):
        return self.arm(mat, at, min(at + w, 1.05), gap, (lambda t: flare * t), rows=4, thick=0.004, lip=(True, True))

    def puff(self, mat, frm=0.02, to=0.3, size=0.035, gap=0.01, pleats=0, n=18):
        """Gathered puff sleeve."""
        k = self.k; b = self.b; u, h = b['upperarm'], b['hand']; a0 = b.limbs['upperarm'][2][0]
        path = np.array([lerp(u, h, t) for t in np.linspace(frm, to, 10)])
        rf = lambda t, an, r: r + size * k * np.maximum(np.sin(np.pi * t), 0) ** 0.7 * (1 + (0.12 * np.sin(an * pleats) if pleats else 0))
        G = limb_grid(b.clay, path, n, gap * k, a0 * 2.2, up=(0, 1, 0), cap_r=a0 * 1.3, rfun=rf)
        m = limb_mesh(G, 0.004 * k, (True, True)); b.bind(m, 2); return self.both(m, mat, name='puff')

    def bell(self, mat, frm=0.5, to=1.0, flare=0.06, droop=0.12, gap=0.012, n=20, rows=9, swing=True):
        """Hanging bell sleeve. Built for the arm hanging down, then carried back to the T-pose."""
        k = self.k; b = self.b; u, h = b['upperarm'], b['hand']; a0 = b.limbs['upperarm'][2][0]
        ts = np.linspace(frm, to, rows); path = np.array([lerp(u, h, t) for t in ts])
        G = limb_grid(b.clay, path, n, gap * k, a0 * 2.2, up=(0, 1, 0), cap_r=a0 * 1.3, rfun=lambda t, an, r: r + flare * k * t ** 1.6 * (1 + 0.08 * np.sin(an * 7)))
        # with the arm down, gravity pulls along +x and the inner side (-y in T) hangs toward the body
        t = np.linspace(0, 1, rows)[:, None]; rel = G - path[:, None]
        low = np.clip(-rel[..., 1] / (np.linalg.norm(rel, axis=2) + 1e-6) * 0.5 + 0.5, 0, 1)
        G = G + A(1, 0, 0) * (droop * k * t ** 2 * (0.3 + 0.7 * low))[..., None]
        m = cloth(G, True, 0.0, out=False); inn = grid(G, close_u=True, flip=True); inn.v = inn.v + inn.n * 0.003
        for key in ('edge', 'hem', 'along', 'side'): inn.a[key] = m.a[key].copy()
        inn.fill('lining', 1.0); m = merge([m, inn]); m.a['u'] = m.a['uv'][:, 0]
        b.bind(m, 2)
        if swing:
            for s, sf in ((1, '_l'), (-1, '_r')):
                X = A(s, 1, 1); mm = m.copy() if s > 0 else m.mirrored()
                if s < 0: mm.w = self.sk.mirror_w(m.w)
                par = 'forearm' + sf if frm > 0.4 else 'upperarm' + sf
                p0 = lerp(u, h, lerp(frm, to, 0.3)); p1 = lerp(u, h, to) + A(droop * k * 0.6, -flare * k, 0)
                ch = self.sk.chain('slv' + sf + '_', par, [p0 * X, p1 * X], k='spring', s='cloth', col=0, stiff=1.5)
                self.sk.mixw(mm, ch[0], sstep(0.3, 1.0, mm.a['along']) * 0.7)
                self.add(mm, mat, name='bell')
        else: self.both(m, mat, name='bell')
        return m

    def gloves(self, mat):
        return self.both(self.c.hand.copy(), mat, name='glove')

    def hands(self): return self.both(self.c.hand.copy(), self.c.handmat, name='hand')

    # ---- trimmings
    def belt(self, mat, y=0.2, w=0.04, gap=0.02, tilt=0.0, buckle_=GOLD, th=0.008):
        k = self.k; yy = self.Y(y) if np.isscalar(y) else y
        m = belt(self.c, yy, w, gap, th, tilt * k); self.add(m, mat, name='belt')
        if buckle_ is not None:
            y0 = (yy(np.array([0.0]))[0] if callable(yy) else yy - tilt * k); p = self.T.at(np.array([0.0]), np.array([y0]), gap * k + th * k + 0.004)[0]
            bk = buckle(p, (0, 0, 1), w * 1.25 * k, w * 1.2 * k, 0.005 * k); self.on(bk, m, metal(buckle_, 0.3) if isinstance(buckle_, str) else buckle_)
        return m

    def neck_r(self):
        """(centre z, half width, half depth, y) of the neck where head meets body."""
        if not hasattr(self, '_nr'):
            R = self.c.fp.W(self.c.fp.h.m.v[self.c.fp.h.bottom])
            self._nr = (float((R[:, 2].max() + R[:, 2].min()) / 2), float(np.abs(R[:, 0]).max()), float(np.ptp(R[:, 2]) / 2), float(R[:, 1].mean()))
        return self._nr

    def high(self, drop=0.015):
        """Neckline that hugs the base of the neck."""
        k = self.k; y = self.neck_r()[3]; return (y - drop * k, y + 0.004 * k, y + 0.012 * k)

    def collar(self, mat, h=0.04, flare=0.01, neck=None, gap=0.010, opening=0.0, n=36, rows=5, thick=0.005, fold=0.0, base=0.006, dip=0.0, clear_=0.012):
        """Collar hugging the neck, rising from the neckline `neck`. h may be f(a)->metres (unscaled)."""
        b, T, k = self.b, self.T, self.k; zc, rx, rz, y0 = self.neck_r()
        tp = T.neckline(*(neck or self.high())) if not callable(neck) else neck
        closed = opening <= 0
        a = np.linspace(-np.pi, np.pi, n, endpoint=False) if closed else np.linspace(opening, 2 * np.pi - opening, n)
        d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
        P0 = T.at(a, tp(a), gap * k)
        hh = (h(a) if callable(h) else h + 0 * a) * k
        # stay under the jaw in front
        lim = b.chin - clear_ * k + 0.06 * k * sstep(0.3, -0.6, np.cos(a))
        ytop = np.minimum(P0[:, 1] + hh, np.maximum(lim, P0[:, 1] + 0.008 * k)) - dip * k * np.maximum(np.cos(a), 0) ** 4
        ell = 1 / np.sqrt((d[:, 0] / rx) ** 2 + (d[:, 2] / rz) ** 2)
        r0 = np.linalg.norm((P0 - A(0, 0, zc))[:, [0, 2]], axis=1)
        G = []
        for t in np.linspace(0, 1, rows):
            y = lerp(P0[:, 1] - 0.006 * k, ytop, t)
            r = lerp(r0, np.minimum(r0, ell + (gap + base) * k * 0.7), sstep(0, 0.6, t)) + flare * k * t
            if fold:
                s_ = t * math.pi * (0.5 + fold); y = P0[:, 1] + (ytop - P0[:, 1]) * math.sin(s_); r = lerp(r0, ell + gap * k, sstep(0, 0.4, t)) + (flare * k + 0.004) * t + 0.012 * k * sstep(0.4, 1, t)
            G.append(np.stack([d[:, 0] * r, y, zc + d[:, 2] * r], 1))
        G = np.array(G)[::-1]
        m = cloth(G, closed, thick * k, (True, False)); m.a['u'] = m.a['uv'][:, 0]; b.bind(m, 4)
        self.sk.mixw(m, 'upperchest', np.full(len(m.v), 0.5))
        return self.add(m, mat, name='collar')

    def piping(self, src, mat, r=0.005, pick=None):
        G = src.meta.get('G'); yb = G[0][:, 1].max() if G is not None else -1
        pk = pick or (lambda P: not (P[:, 1].max() < yb + 0.01 and np.ptp(P[:, 0]) > 0.1))
        raw = src.sub(src.a['lining'][src.f].max(1) < 0.5) if 'lining' in src.a else src
        return self.on(edge_cord(raw, r * self.k, pk, 5), src, mat)

    def buttons(self, src, mat, y0, y1, n=6, x=0.0, r=0.009, both_=False):
        ys = np.linspace(self.Y(y0), self.Y(y1), n); xs = [x * self.k] + ([-x * self.k] if both_ else [])
        return self.on(buttons(src, [(xx, y, 0) for xx in xs for y in ys], r * self.k), src, mat)

    def cord(self, src, mat, pts, r=0.004, back=False, mirror=False, **kw):
        """pts in (x, torso fraction)."""
        k = self.k; ms = []
        for s in ((1, -1) if mirror else (1,)):
            ms.append(cord(src, [(s * x * k, self.Y(y), 0) for x, y in pts], r * k, d=(0, 0, 1 if back else -1), **kw))
        return self.on(merge(ms), src, mat)

    def strap(self, src, mat, pts, w=0.03, back=False, mirror=False, **kw):
        k = self.k; ms = []
        for s in ((1, -1) if mirror else (1,)):
            ms.append(strap(src, [(s * x * k, self.Y(y), 0) for x, y in pts], w * k, 0.005 * k, d=(0, 0, 1 if back else -1), **kw))
        return self.on(merge(ms), src, mat)

    def jewel(self, src, x, y, r=0.012, col='#a01828', setting=GOLD, back=False, s=(1, 0.5, 1.2)):
        k = self.k; Q, N = on_mesh(src, [(x * k, self.Y(y), 0)], (0, 0, 1 if back else -1), 0.002)
        self.on(gem(Q[0], N[0], r * 1.5 * k, (s[0], s[1] * 0.7, s[2])), src, metal(setting, 0.3))
        if col: self.on(gem(Q[0] + N[0] * r * 0.5 * k, N[0], r * k, s), src, M('gem', col))

    def necklace(self, drop=0.1, col=GOLD, stone='#a01828', r=0.003, pearls=False, size=0.012, gap=0.003):
        k = self.k; ch, p, n = necklace(self.c, drop * k, r=r * k, y=self.ny + 0.03 * k, gap=gap * k)
        self.add(ch, M('gloss', '#e8e0d8', 0.25, dots('#b8b0a8', 0.012, 0.3, 0.5)) if pearls else metal(col, 0.3), name='necklace')
        if stone:
            q = p - A(0, size * k, -0.004); self.on(gem(q, n, size * 1.4 * k, (1, 0.4, 1.25)), ch, metal(col, 0.3)); self.on(gem(q + n * size * 0.4 * k, n, size * k, (1, 0.5, 1.25)), ch, M('gem', stone))
        return ch

    def mantle(self, mat, drop=0.16, gap=0.03, neck=None, n=48, rows=8, thick=0.012, opening=0.0, width=1.0, front=0.0, puff=0.0):
        """Short shoulder cape / fur collar lying over the shoulders."""
        b, T, k = self.b, self.T, self.k; tp = T.neckline(*(neck or self.neck(0.0, 0.0, 0.0)))
        closed = opening <= 0; a = np.linspace(-np.pi, np.pi, n, endpoint=False) if closed else np.linspace(opening, 2 * np.pi - opening, n)
        v0 = tp(a); v1 = self.sy - drop * k - front * k * np.maximum(np.cos(a), 0) ** 2
        a0 = b.limbs['upperarm'][2][0]; G = []; prev = 0
        for t in np.linspace(0, 1, rows):
            v = lerp(v0, v1, t); rad, C, D = T.radius(a, v)
            # ride over the deltoids
            side = np.abs(np.sin(a)) ** 3
            P = C + D * rad[..., None]
            ext = (self.ua[0] + a0 * 1.1) * width
            over = np.maximum(rad, ext * side * sstep(0.1, 0.7, t) + 0 * rad) if t > 0 else rad
            over = np.maximum(over, prev); prev = over
            bulge = puff * k * math.sin(math.pi * t)
            G.append(C + D * (over + gap * k + bulge)[:, None])
        G = ring_fix(np.array(G), 3, closed)
        m = cloth(G, closed, thick * k, (True, True)); m.a['u'] = m.a['uv'][:, 0]
        b.bind(m, 6)
        # keep it mostly on the chest so raised arms slide beneath
        self.sk.mixw(m, 'upperchest', np.full(len(m.v), 0.5))
        return self.add(m, mat, name='mantle')

    def cape(self, mat, length=None, **kw):
        """length in scaled metres; default reaches the calves."""
        k = self.k; L = length if length is not None else (self.sy - 0.25 * k) / k
        kw.setdefault('n', 32); kw.setdefault('rows', 18); kw.setdefault('spread', 1.35); kw.setdefault('flare', 0.16); kw.setdefault('width', 0.95)
        G, rig = cape(self.c, self.lk, mat, L, **kw); return G, rig

    def clasp(self, mat=None, stone=None, spread=0.10, y=0.93, gap=0.04):
        k = self.k; mat = mat or metal(GOLD, 0.3); ps = []
        for s in (1, -1):
            p = self.b.front(s * spread * k, self.Y(y), gap * k); n = norm(A(s * 0.4, 0.3, 1)); ps.append(p)
            self.add(button(p, n, 0.022 * k, 0.4, 12), mat, 'upperchest')
            if stone: self.add(gem(p + n * 0.008 * k, n, 0.011 * k), M('gem', stone), 'upperchest')
        mid = (ps[0] + ps[1]) / 2 + A(0, -0.04 * k, 0.03 * k)
        self.add(sweep(curve([ps[0], mid, ps[1]], 12), 0.004 * k, 5, capn=1), mat, 'upperchest')

    def sash(self, src, mat, w=0.06, flip=1):
        k = self.k; x = self.cw / k * 0.75
        pts = [(flip * x, 1.0), (flip * x * 0.3, 0.7), (-flip * x * 0.4, 0.45), (-flip * x * 1.05, 0.2)]
        self.strap(src, mat, pts, w); self.strap(src, mat, pts, w, back=True)

    def tassel(self, p, mat, L=0.12, r=0.012, parent='hips'):
        k = self.k; p = A(p); P = np.array([p, p - A(0, L * 0.5 * k, 0), p - A(0, L * k, 0)])
        m = merge([sweep(np.array([p, lerp(p, P[2], 0.6)]), r * 0.3 * k, 5, capn=1),
                   lathe([(r * 1.3 * k, -L * k), (r * k, -L * 0.8 * k), (r * 0.6 * k, -L * 0.68 * k), (r * 0.8 * k, -L * 0.62 * k), (0.001, -L * 0.55 * k)], 8, c=p)])
        dangle(self.c, m, P, parent, 'tassel', col=0); return self.add(m, mat, name='tassel')

    def head(self, m, mat, **kw): return wear_head(self.c, self.lk, m, mat, **kw)


# ====================================================================== cloaks and hoods
def hood(c, vol=0.035, peak=0.03, open_=(0.075, 0.105), drop=0.10, fwd=0.03, n=36, rows=16, cy=-0.015, drape_=0.06, point=0.0):
    """A hood around the head, in head space. Returns (mesh, rim path)."""
    fp = c.fp; I = fp.I; zc = I['zc']
    cl = Clay(); cl.ref(proxy(fp, vol), 0, k=0)
    cl.ell((0, 0.02, zc - 0.01), (I['W'] + vol + 0.012, I['crown'] + vol, 0.11 + vol), k=0.03)
    cl.ell((0, I['crown'] * 0.6 + peak, zc - 0.06 - point), (0.05, 0.05, 0.06), k=0.06)
    cl.cone((0, -0.05, zc - 0.02), (0, I['chin'] - drop - 0.05, zc - 0.02), I['W'] + vol, I['W'] + vol + drape_, k=0.05)
    # rows run from the face opening back over the head to the nape; columns run around the opening
    cen = A(0, cy, zc)
    u = np.linspace(0, 2 * np.pi, n, endpoint=False)
    ow, oh = open_
    rim = np.stack([np.sin(u) * ow, cy + np.cos(u) * oh, np.full(n, 0.10)], 1)
    rim = fp.h.clay.hit(rim + A(0, 0, 0.3), np.tile([0, 0, -1.], (n, 1)), 1.0)
    d0 = norm(rim - cen)
    back = norm(A(0, -0.75, -0.65))
    G = []
    for t in np.linspace(0, 1, rows):
        # slerp each direction toward the back pole, passing wide of the head
        side = norm(d0 * A(1, 1, 0) + 1e-6)
        via = norm(side * 1.0 + A(0, 0, -0.15) + A(0, -0.25, 0) * (np.cos(u) < 0)[:, None])
        tt = t * 0.93
        cc = via + (via - (d0 + back) / 2) * 0.9
        d = norm((1 - tt) ** 2 * d0 + 2 * tt * (1 - tt) * cc + tt ** 2 * back)
        h = cl.cast(np.tile(cen, (n, 1)), d, 0.6, mode=2); h = np.minimum(np.where(h < 0, 0.15, h), 0.26)
        P = cen + d * h[:, None]
        P = P + A(0, 0, fwd) * ((1 - t) ** 3) * (0.4 + 0.6 * np.maximum(np.cos(u), 0))[:, None]
        G.append(P)
    G = ring_fix(np.array(G), 3, True)
    G[0] = lerp(G[0], cen + (G[0] - cen) * 0.93, 0.5)
    return G


def wear_hood(o, mat, G, thick=0.008, name='hood'):
    c = o.c; fp = c.fp
    m = shell_from(G, True, 0.0, flip=False)
    cen = A(0, 0, fp.I['zc'])
    if ((m.v - cen) * m.n).sum() < 0: m = shell_from(G, True, 0.0, flip=True); fl = True
    else: fl = False
    inn = grid(G[:8], close_u=True, flip=not fl); inn.v = inn.v + inn.n * thick * 0.6
    for key in ('edge', 'hem', 'along', 'side'): inn.a[key] = m.a[key][np.r_[np.arange(8 * G.shape[1]), len(G) * G.shape[1] + np.arange(8)]]
    inn.fill('lining', 1.0)
    lipm = sweep(G[0], thick * 0.8, 6, closed=True); lipm.fill('edge', 0.0); lipm.fill('hem', 0.0)
    m = merge([m, inn, lipm]); m.a['u'] = m.a['uv'][:, 0]
    w = to_world(fp, m); L = w.a['lp']
    hw = sstep(fp.I['chin'] - 0.06, fp.I['chin'] + 0.03, L[:, 1])
    c.sk.blend(w, {'head': hw, 'neck': (1 - hw) * 0.4, 'upperchest': (1 - hw) * 0.6}); w.meta['nohelp'] = True
    return o.add(w, mat, name=name)


def robe(o, mat, y1=0.05, flare=0.12, gap=0.03, opening=0.0, folds=11, famp=0.025, n=56, rows=22, neck=None, width=1.0, lining_=True):
    """A full cloak hanging from the shoulders all around the body."""
    b, T, k = o.b, o.T, o.k; a0 = b.limbs['upperarm'][2][0]
    closed = opening <= 0
    tp = T.neckline(*(neck or o.neck(0.0)))
    u = np.linspace(0, 1, n, endpoint=not closed)
    op = opening if callable(opening) else (lambda t: opening)
    G = []; prev = 0; zc = -0.01
    ytop = o.sy
    for i, t in enumerate(np.linspace(0, 1, rows)):
        a = (-np.pi + 2 * np.pi * u) if closed else op(t) + (2 * np.pi - 2 * op(t)) * u
        d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
        if t < 0.2:
            s = t / 0.2; v = lerp(tp(a), ytop - 0.10 * k, s); rad, C, D = T.radius(a, v)
            side = np.abs(np.sin(a)) ** 2; ext = (o.ua[0] + a0 * 1.5) * width
            r = np.maximum(rad, lerp(rad, np.maximum(rad, ext), side * sstep(0.2, 1.0, s)))
            r = np.maximum(r, prev) if i else r; prev = r
            P = C + D * (r + gap * k * (0.5 + 0.5 * s))[:, None]
        else:
            s = (t - 0.2) / 0.8; y = lerp(ytop - 0.10 * k, y1, s)
            O = np.tile(A(0, max(y, b.secs[0][0] + 0.05), zc), (n, 1)); r = np.maximum(b.torso.cast(O, d, b.H, mode=2), 0.03)
            r = np.maximum(r, prev); prev = r
            f = (np.sin(a * folds + 1) * 0.6 + np.sin(a * (folds * 2 + 1) + 2) * 0.25 + np.sin(a * 5) * 0.3) * famp * k * s
            P = A(0, y, zc) + d * (r + gap * k + flare * k * s ** 1.2 + f)[:, None]
        G.append(P)
    G = ring_fix(np.array(G), 3, closed)
    m = cloth(G, closed, 0.0)
    if lining_:
        inn = grid(G, close_u=closed, flip=False); inn.v = inn.v + inn.n * 0.004; inn.fill('lining', 1.0)
        for key in ('edge', 'hem', 'along', 'side'): inn.a[key] = m.a[key].copy()
        m = merge([m, inn])
    m.a['u'] = m.a['uv'][:, 0]
    rig = skirt_rig(b, G, n=8, segs=3, follow=0.45, stiff=1.0, kind='cape', parent='upperchest', top=0.25, closed=closed, name=f'rb{len(b.sk.names)}_')
    rig(m)
    # shoulders ride with the clavicles a little
    tmp = b.bind(Mesh(m.v, m.f), 4); W = o.sk.fit(m.w) ; f = sstep(0.3, 0.15, m.a['along'])[:, None] * 0.6
    m.w = (W * (1 - f) + o.sk.fit(tmp.w) * f).astype(np.float32)
    o.lk.meta.setdefault('colliders', leg_colliders(b, 1.1))
    o.add(m, mat, name='cloak')
    return G, rig


# ====================================================================== plate armour
def plate_grid(c, y0, y1, gap=0.025, n=48, rows=14, keel=0.012, a=(-np.pi, np.pi), closed=True, smooth=3.0, belly=0.0):
    """Smoothed shell around the torso (rows top->bottom). y0 top, y1 bottom; either may be f(a)."""
    b = B_(c); k = K(c); T = T_(c)
    ang = np.linspace(a[0], a[1], n, endpoint=not closed)
    f0 = y0 if callable(y0) else (lambda q: y0 + 0 * q); f1 = y1 if callable(y1) else (lambda q: y1 + 0 * q)
    t = np.linspace(0, 1, rows)[:, None]; V = lerp(f0(ang)[None], f1(ang)[None], t)
    R, C, D = T.radius(np.broadcast_to(ang, V.shape), V)
    R = np.maximum(gaussian_filter(R, (smooth * 0.6, smooth), mode=('nearest', 'wrap' if closed else 'nearest')), R - 0.004)
    fa = np.abs((ang + np.pi) % (2 * np.pi) - np.pi)[None]
    R = R + gap * k + keel * k * np.exp(-(fa / 0.25) ** 2) * np.sin(np.pi * t) ** 0.5 + belly * k * np.sin(np.pi * t) * np.maximum(np.cos(ang), 0)[None]
    return C + D * R[..., None]


def cuirass(o, mat, y0=0.98, y1=0.22, gap=0.025, keel=0.012, point=0.05, trim_=None, belly=0.0, neckw=0.10, rigid=0.5):
    """Breast and back plate with arm openings."""
    b, k, T = o.b, o.k, o.T
    a0 = b.limbs['upperarm'][2][0]
    nk = T.neckline(o.Y(y0) - 0.03 * k, o.ny + 0.03 * k, o.ny + 0.02 * k)
    def top(a):
        fa = np.abs((a + np.pi) % (2 * np.pi) - np.pi); arm_ = sstep(0.75, 1.25, fa) * sstep(2.4, 1.9, fa)
        return lerp(nk(a), o.sy - a0 * 1.5, arm_)
    bot = lambda a: o.Y(y1) - point * k * np.maximum(np.cos(a), 0) ** 4
    G = plate_grid(o.c, top, bot, gap, 56, 16, keel, belly=belly)
    m = cloth(G, True, 0.008 * k, (True, True)); m.a['u'] = m.a['uv'][:, 0]
    b.bind(m, 10); o.sk.mixw(m, 'chest', np.full(len(m.v), rigid * 0.6))
    o.add(m, mat, name='cuirass')
    if trim_ is not None:
        o.on([sweep(G[0], 0.007 * k, 6, closed=True), sweep(G[-1], 0.007 * k, 6, closed=True)], m, trim_)
    return m, G


def lames(o, mat, y0, y1, n=3, gap=0.03, flare=0.03, trim_=None, a=None):
    """Overlapping horizontal plates below a cuirass (fauld)."""
    k = o.k; out = []
    for i in range(n):
        t0, t1 = i / n, (i + 1.25) / n
        ya, yb = lerp(o.Y(y0), y1, t0), lerp(o.Y(y0), y1, min(t1, 1.05))
        closed = a is None
        G = skirt_grid(o.c, o.Y(y0), y1 - 0.02, flare * k, 40, 12, gap, 0, 0, a=a or (-np.pi, np.pi), closed=closed)
        S = on_grid(G, t0, min(t1, 1.0), 4, 0.004 * k * i, closed)
        cen = S.mean(1, keepdims=True) * A(1, 0, 1) + S * A(0, 1, 0); S = S + norm(S - cen) * (np.linspace(0, 0.008, 4) * k)[:, None, None]
        m = cloth(S, closed, 0.005 * k, (False, True)); o.b.bind(m, 4); skirt_blend(o.b, m, o.Y(y0), y1 - 0.1 * k, 0.5)
        o.add(m, mat, name='lame'); out.append(m)
        if trim_ is not None and i == n - 1: o.on(sweep(S[-1], 0.005 * k, 5, closed=closed, capn=1), m, trim_)
    return out


def limb_plate(o, mat, limb='arm', frm=0.55, to=0.95, gap=0.014, flare=0.0, bulge=0.004, arc_=None, n=16, rows=7, bone=None, name='plate'):
    """A rigid tube or half shell on a limb. arc_: (centre angle, half width) for partial shells; 0 faces up (arm) / front (leg)."""
    b, k = o.b, o.k
    if limb == 'arm':
        u, h = b['upperarm'], b['hand']; path = np.array([lerp(u, h, t) for t in np.linspace(frm, to, rows)]); r0 = b.limbs['upperarm'][2][0]; up = (0, 1, 0)
        bone = bone or ('upperarm_l' if to <= 0.56 else 'forearm_l')
    else:
        th, sh, ft = b['thigh'], b['shin'], b['foot']; Q = resample(np.array([th, sh, ft]), 100); path = Q[np.linspace(frm * 99, to * 99, rows).astype(int)]; r0 = b.limbs['thigh'][2][0]; up = (0, 0, 1)
        bone = bone or ('thigh_l' if to <= 0.55 else 'shin_l')
    G = limb_grid(b.clay, path, 24, gap * k, r0 * 2.2, up=up, cap_r=r0 * 1.2, smooth=2.5)
    C = path[:, None]; rel = G - C; t = np.linspace(0, 1, rows)[:, None, None]
    G = C + rel + norm(rel) * (flare * k * t ** 2 + bulge * k * np.sin(np.pi * t))
    if arc_ is None: m = limb_mesh(G, 0.005 * k, (True, True))
    else:
        # limb_grid angle: index 6 of 24 points along `up`
        ci = int(round((0.25 + arc_[0] / (2 * np.pi)) * 24)); hw = max(2, int(round(arc_[1] / (2 * np.pi) * 24)))
        S = G[:, [(ci + j) % 24 for j in range(-hw, hw + 1)]]
        m = shell_from(S, False, 0.005 * k, (True, True))
    m.a['u'] = m.a['uv'][:, 0]; m.meta['norebind'] = True
    return o.both(m, mat, bone, name=name)


def cop(o, mat, joint='forearm', r=0.05, d=(0, 0, -1), gap=0.0):
    """Domed guard over an elbow or knee."""
    b, k = o.b, o.k; j = b[joint]; d = norm(d); rr = float(b.limbs['forearm' if joint == 'forearm' else 'shin'][2][0])
    p = j + d * (rr * 0.75 + gap * k)
    prof = [(r * k * 1.05, -0.01 * k), (r * k, 0.0), (r * k * 0.8, r * k * 0.45), (r * k * 0.4, r * k * 0.7), (0.001, r * k * 0.78)]
    m = lathe(prof, 14); m.xform(t=p, rot=frame_y(d, (1, 0, 0) if joint == 'forearm' else (0, 1, 0)))
    m.meta['norebind'] = True
    return o.both(m, mat, 'h_' + joint + '_l', name='cop')


def pauldron(o, mat, size=1.0, layers=3, trim_=None, lift=0.0):
    """Layered shoulder plates. Shaped for the hanging arm, then carried back into the T-pose."""
    b, k = o.b, o.k; ua = b['upperarm']; r0 = float(b.limbs['upperarm'][2][0]); R = (r0 + 0.028 * k) * size
    down = o.c.meta.get('body', {}).get('armDown', 75) if hasattr(o.c, 'meta') else 75
    share = 0.55                                   # fraction of the arm's rotation the plates follow
    back = rotm(0, 0, down * share)
    ms, tr = [], []
    ax = norm(A(math.cos(math.radians(down)), -math.sin(math.radians(down)), 0))   # arm direction when hanging
    outv = norm(np.cross(A(0, 0, 1), ax)); outv = outv if outv[0] > 0 else -outv
    for i in range(layers):
        az = np.linspace(-1.75, 1.75, 20)
        if i == 0:
            c = ua + A(0.012, 0.0 + lift, 0) * k
            pol = np.linspace(0.08, 1.75, 8)
            P, Az = np.meshgrid(pol, az, indexing='ij')
            dome = norm(A(0.55, 0.85, 0)); side = norm(np.cross(A(0, 0, 1), dome))
            L = (np.cos(P)[..., None] * dome * 0.85 + np.sin(P)[..., None] * (np.cos(Az)[..., None] * side + np.sin(Az)[..., None] * A(0, 0, 1.12)))
            G = c + L * R
        else:
            c = ua + ax * (0.035 + 0.04 * i) * k * size + outv * 0.004 * k
            rr = R * (0.98 - 0.07 * i)
            rows = np.linspace(0, 1, 4)
            P, Az = np.meshgrid(rows, az, indexing='ij')
            rad = rr * (0.93 + 0.10 * P)
            G = c + ax * ((P - 0.5) * 0.06 * k * size)[..., None] + (np.cos(Az)[..., None] * outv + np.sin(Az)[..., None] * A(0, 0, 1.1)) * rad[..., None]
            G = G + ax * (0.012 * k * np.cos(Az) ** 2 * P)[..., None]
        G = ua + (G - ua) @ back.T
        cc = ua + (c - ua) @ back.T
        m = shell_from(G, False, 0.006 * k, (i > 0, True))
        if ((m.centers() - cc) * m.fnormals()).sum() < 0: m = shell_from(G, False, 0.006 * k, (i > 0, True), flip=True)
        ms.append(m)
        if trim_ is not None: tr.append(sweep(G[-1], 0.005 * k, 5, capn=1))
    for s, sf in ((1, '_l'), (-1, '_r')):
        hn = o.sk.add('pd' + sf, 'clavicle' + sf, ua * A(s, 1, 1), k='half', src='upperarm' + sf, f=share)
    m = merge(ms); m.meta['norebind'] = True; m.meta['nohelp'] = True; m.a['u'] = m.a['uv'][:, 0]
    o.both(m, mat, 'pd_l', name='pauldron')
    if tr:
        t = merge(tr); t.meta.update(norebind=True, nohelp=True); o.both(t, trim_, 'pd_l')


def gorget(o, mat, gap=0.02, h=0.05):
    m = o.collar(mat, h, 0.004, o.neck(0.05, -0.015, -0.015), gap, rows=5, thick=0.007, base=0.03, clear_=0.02)
    o.sk.mixw(m, 'upperchest', np.full(len(m.v), 0.7)); m.meta['name'] = 'gorget'
    return m


# ====================================================================== regalia (head space)
def head_ring(fp, y=0.07, tilt=8, off=0.012, n=64, over=None, zc=None):
    """A level-ish elliptical ring around the head (or a hair mesh `over`)."""
    zc = fp.I['zc'] if zc is None else zc; a = np.linspace(-np.pi, np.pi, n, endpoint=False)
    R = rotm(-tilt, 0, 0); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1) @ R.T; c = A(0, y, zc)
    r = fp.h.clay.cast(np.tile(c, (n, 1)), d, 0.4, mode=2)
    if over is not None:
        t, i, _ = over.bvh().cast(c + d * 0.4, -d, 0.4); r = np.maximum(r, np.where(i >= 0, 0.4 - t, 0))
    # fit an ellipse-like smooth outline that encloses everything
    from scipy.ndimage import maximum_filter1d, gaussian_filter1d
    r = gaussian_filter1d(maximum_filter1d(r, 9, mode='wrap'), 4, mode='wrap')
    return c + d * (r + off)[:, None], R[:, 1]


def royal_crown(P, up, h=0.07, band_h=0.025, points=8, flare=0.25, style='king', th=0.004):
    """Solid crown. Returns (metal, [(pos, normal, size)] for jewels)."""
    n = len(P); cen = P.mean(0); out = norm(P - cen); a = np.linspace(0, 1, n, endpoint=False)
    # phase so a point sits at the front (index n//2)
    ph = ((a - 0.5) * points) % 1; tri = np.abs(ph * 2 - 1)          # 1 at points, 0 between
    if style == 'king': top = band_h + (h - band_h) * (0.12 + 0.88 * tri ** 1.25)
    elif style == 'queen': top = band_h + (h - band_h) * (tri ** 2.5) * (0.6 + 0.4 * np.cos((a - 0.5) * 2 * np.pi))
    else: top = band_h + (h - band_h) * tri
    rows = []
    for f in (1.0, 0.75, 0.5, 0.3, 0.15, 0.0):
        y = np.where(f > 0.3, band_h + (top - band_h) * (f - 0.3) / 0.7, band_h * f / 0.3)
        rows.append(P + up * y[:, None] + out * (flare * y + 0.002 * math.sin(f * 3))[:, None])
    G = np.array(rows)
    m = solidify(cloth(G, True, 0), th)
    ms = [m, sweep(G[-1] + out * 0.001, th * 1.1, 5, closed=True), sweep(P + up * band_h + out * (flare * band_h + 0.002), th * 0.9, 5, closed=True)]
    J = []
    for j in range(points):
        i = int(round((0.5 + j / points) * n)) % n
        tip = G[0, i]; ms.append(sphere(tip + up * 0.004, 0.006 if style == 'king' else 0.004, 8, 5))
        J.append((P[i] + up * band_h * 0.5 + out[i] * (flare * band_h * 0.5 + 0.004), out[i], band_h * 0.3))
        i2 = int(round((0.5 + (j + 0.5) / points) * n)) % n
        J.append((P[i2] + up * band_h * 0.5 + out[i2] * (flare * band_h * 0.5 + 0.004), out[i2], band_h * 0.2))
    return merge(ms), J


def jewels(J, scale=1.0): return merge([gem(p, n, s * scale, (1, 0.6, 1.2)) for p, n, s in J])


def tiara_(over, fp, y=0.085, z=0.03, w=0.06, h=0.04, points=5, r=0.0025, tilt=15):
    """Open tiara resting on hair. Returns (metal, jewel list)."""
    bv = over.bvh(); xs = np.linspace(-w, w, 41); u = xs / w
    O = np.stack([xs, np.full(41, 0.5), z - 0.035 * u ** 2], 1); t, i, _ = bv.cast(O, np.tile([0, -1., 0], (41, 1)), 1)
    P = O + A(0, -1, 0) * np.where(i >= 0, t, 0.5 - y)[:, None]; P[:, 1] = ndsmooth(P[:, 1], 2) + 0.002
    m, J = crown(P, h=lambda j: h * (1 - 0.55 * abs(j - (points - 1) / 2) / ((points - 1) / 2)), points=points, r=r, band_h=0.006, style='arch', closed=False, up=norm((0, 1, math.tan(math.radians(tilt)))), flare=0.1)
    return m, [(p, n, r * 1.6) for p, n in J]


def earrings(fp, drop=0.012, r=0.005):
    e = fp.I['ear'] + A(0.006, -0.03, -0.006)
    m = merge([sphere(e, r * 0.6, 6, 4), gem(e - A(0, drop, 0), (1, 0, 0), r, (1, 0.7, 1.5))]); return both(m)


# ====================================================================== see-through parts
def clear_part(lk, m, kind, bone=None, **ex):
    """Add glass or wing geometry. m.a['g'] (0..1) becomes its uv. Returns nothing; extras go out with the pack."""
    m.a['kuv'] = np.clip(m.a.get('g', m.a.get('uv')), 0, 1).copy(); m.a.pop('duv', None)
    m.meta.update(noocc=True, noao=True, norebind=True)
    lk.__dict__.setdefault('ex', {})[kind] = dict(ex, lods=(), order=2)
    return lk.add(m, M('gloss', ex.get('color', '#c8e0f0')), bone, group=kind, name=kind)


def fairy_wings(c, lk, L=0.42, W=0.16, color='#bfe0ff', color2='#e8c8ff', opacity=0.32, glow=0.35, y=0.78, x=0.05):
    """Two pairs of fluttering wings on the back."""
    b = c.b; k = K(c); L *= k; W *= k
    root = b.front(x * k, b.Y(y), 0.01, back=True)
    def blade(d, ln, lead, trail, bend=0.0, scallop=0.0):
        d = norm(d); nrm = A(0.3, 0, -1); nrm = norm(nrm - d * (nrm @ d)); sd = norm(np.cross(nrm, d))
        if sd[1] < 0: sd = -sd
        t = np.linspace(0, 1, 22)[:, None]; v = np.linspace(-1, 1, 9)[None]
        up_, lo_ = pchip(lead, t) * W, pchip(trail, t) * W * (1 - scallop * np.abs(np.sin(t * 4 * np.pi)) * sstep(0.3, 0.6, t))
        off = np.where(v > 0, v * up_, v * lo_) + bend * ln * np.sin(np.pi * t)
        G = root + d * (t * ln)[..., None] + sd * off[..., None] + nrm * (0.03 * k * np.sin(np.pi * t) - 0.012 * k * v ** 2)[..., None]
        uv = np.stack(np.broadcast_arrays(t, v * 0.5 + 0.5), -1)
        return grid(G, uv=uv)
    # long swept upper wings and shorter scalloped lower ones
    left = merge([blade((1, 0.85, -0.35), L, [(0, 0.04), (0.3, 0.30), (0.65, 0.42), (0.88, 0.28), (1, 0.02)], [(0, 0.04), (0.25, 0.55), (0.55, 0.85), (0.8, 0.55), (1, 0.02)], 0.06, 0.10),
                  blade((1, -0.35, -0.4), L * 0.62, [(0, 0.04), (0.4, 0.35), (0.8, 0.3), (1, 0.02)], [(0, 0.04), (0.35, 0.6), (0.7, 0.62), (0.92, 0.3), (1, 0.02)], -0.03, 0.18)])
    left.a['g'] = left.a['uv'].copy()
    for s, sf in ((1, '_l'), (-1, '_r')):
        m = left.copy() if s > 0 else left.mirrored()
        n = c.sk.add('wing' + sf, 'upperchest', root * A(s, 1, 1), k='wing', side=s)
        clear_part(lk, m, 'wing', n, color=color, color2=color2, opacity=opacity, glow=glow)


def spectacles(fp, w=0.024, h=0.014, wing=0.010, r=0.0018, fwd=0.012, y=-0.004, cat=1.0, half=False):
    """Cat-eye glasses in head space. Returns (frame, lenses)."""
    I = fp.I; ex, er = I['eye'][0], I['er']; z = I['eye'][2] + er + fwd
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False); cx, cy = np.cos(a), np.sin(a)
    X = cx * w; Y = cy * h * np.where(cy < 0, 1.0, 0.8)
    Y = Y + wing * cat * np.maximum(cx, 0) ** 2 * (0.5 + 0.5 * cy); X = X + wing * 0.6 * cat * np.maximum(cx, 0) ** 3 * (cy > -0.2)
    cxw = ex + 0.002
    Z = z - 0.010 * ((X / w + 0.2) ** 2) * 0.6
    rim = np.stack([cxw + X, y + Y, Z], 1)
    th = r * (1 + 0.9 * np.clip(cy, 0, 1))
    if half:   # rimless above: only the lower half and the upswept wing are framed
        sel = np.r_[19:40, 0:4]; q = rim[sel]; tt = r * (1 + 0.8 * sstep(0.6, 1.0, np.linspace(0, 1, len(q))))
        fr = [sweep(q, tt, 6, capn=1)]
        inner = rim[21]; fr.append(sweep(curve([inner, A(inner[0] * 0.5, y + 0.002, z + 0.004), A(-0.001, y + 0.003, z + 0.005)], 6), r, 5, capn=1))
    else:
        fr = [sweep(rim, th, 6, closed=True)]
        inner = rim[20]; fr.append(sweep(curve([inner, A(inner[0] * 0.5, y + 0.006, z + 0.004), A(-0.001, y + 0.007, z + 0.005)], 6), r, 5, capn=1))
    out = rim[np.argmax(rim[:, 0])]; ear = I['ear']
    fr.append(sweep(curve([out, A(max(out[0], ear[0]) + 0.006, y + 0.006, z - 0.03), ear + A(0.006, 0.022, 0.0), ear + A(0.004, 0.012, -0.02)], 10), r * 0.9, 5, capn=1))
    cen = rim.mean(0); G = np.array([lerp(np.tile(cen + A(0, 0, 0.002), (40, 1)), rim, f) for f in (0.02, 0.5, 1.0)])
    lens = grid(G, close_u=True); lens.a['g'] = np.clip((lens.v[:, :2] - rim[:, :2].min(0)) / np.ptp(rim[:, :2], 0), 0, 1)
    if lens.n[:, 2].mean() < 0: lens.flip()
    return both(merge(fr)), both(lens)


# ====================================================================== shared costumes
def noble(o, col='#8a6238', col2='#a07a48', trimc='#d8c088', shirt='#d8ccb0', hose='#6a5a40', boot='#5a4028', pat=None):
    """Fitted jerkin over a quilted cream shirt: the borrowed finery of human Shrek and his impostor."""
    sh = o.top(garb(o.c, shirt, 'cloth', amt=1.3, extra=[quilt(0.03, 0.5, body_uv(o.c))]), 0.1, neck=o.high(), sleeves=o.sleeve(0.97, 0.008, fold=0.003))
    o.collar(garb(o.c, shirt, amt=0), 0.028, 0.004, opening=0.3)
    o.hem(drape_mat(shirt, extra=[quilt(0.03, 0.5)]), 0.2, 0.24, 0.035, famp=0.006)
    ex = [braid_trim(trimc, shade_of(col, 0.7), 0.016, metal=0.4, pat='diamond'), vstripe(trimc, 0, 0.007, metal=0.4, rough=0.4)]
    if pat: ex.insert(0, pat)
    v = o.vest(garb(o.c, col, 'leather' if pat is None else 'brocade', col2, 0.5, extra=ex), 0.16, cut=o.cut(0.84, None, 0.06, shape='v'), gap=0.02)
    o.belt(leather(shade_of(col, 0.6), 0.45), 0.2, 0.03, 0.03, buckle_=BRASS)
    o.legs(fabric(hose, 'knit', extra=[folds(0.002, 60, (0, 1, 0.3), 3, 3, 0.08)]))
    o.boots(boot, 0.9, cuff=0.05)


# ====================================================================== assembling a lead
MALE = dict(H=1.85, head=0.265, hair=0.02, neck=0.095, leg=0.52, sh=0.205, chest=(0.175, 0.125, 0.11), waist=(0.14, 0.10, 0.09), hip=(0.16, 0.105, 0.11),
            waisty=0.40, pecs=0.006, arm=0.58, armr=(0.052, 0.043, 0.030), legr=(0.088, 0.058, 0.038), hipx=0.095, stance=0.11, hand=0.195, handw=0.09, handt=0.032, foot=0.20)
FEMALE = dict(H=1.7, head=0.245, hair=0.025, neck=0.095, leg=0.52, sh=0.165, chest=(0.135, 0.10, 0.09), waist=(0.105, 0.08, 0.075), hip=(0.165, 0.10, 0.11),
              waisty=0.45, bust=0.068, bustx=0.068, trap=0.6, arm=0.53, armr=(0.040, 0.033, 0.024), legr=(0.085, 0.052, 0.033), hipx=0.09, stance=0.095,
              hand=0.175, handw=0.075, handt=0.026, foot=0.175, slope=0.03, fem=1.0)


def lead(name, base, body, face, head, skin, eyes, yoke=(0.80, 0.0, 0.85), hands=True, **kw):
    """A human Char, finished. yoke: (front fraction, side drop below shoulders, back fraction)."""
    p = D(base, body); eyes = D(dict(size=0.6, pupil=0.30, sclera='#dcd2c6'), eyes)
    c = Char(name, p, face, (head['chin'], head['crown']), skin=skin, eyes=eyes, **kw)
    b = c.b; k = b.H / 1.8
    c.ready = lambda extra=None, size=1024: c.finish(yoke=(b.Y(yoke[0]), b.sy - 0.05 * k - yoke[1], b.Y(yoke[2])) if yoke else None, hands=hands, size=size, extra=extra)
    return c


def run(c, looks, table, size=1024, **kw):
    for lw in looks:
        lk = c.look(lw); o = Outfit(c, lk); r = table[lw](o) or {}
        c.emit(lk, r.pop('size', size), **{**kw, **getattr(lk, 'ex', {}), **r})


def wear_hair(c, lk, W, col, col2, hang_=None, extra=(), soft=0.75, **kw):
    """Put a Wig (plus extra hair meshes) on a look."""
    from styles import hair_do
    from hairdos import wig_mats
    from hair import groom_merge
    kw.setdefault('skin', c.skin)
    hm, cm = wig_mats(col, col2, **kw)
    H = W.mesh(soft) if W is not None else None
    H = groom_merge([H, *extra]) if extra else H
    return hair_do(c, lk, H, W.cardmesh() if W is not None else None, hm, cm, hang_)


def hair_tail(c, lk, path, mesh, cards, col, col2, kind='braid', name='tail', ties=(), tiemat=None, segs=4, **kw):
    """A swinging tail of hair along a head-space path."""
    from hairdos import wig_mats
    kw.pop('skin', None); hm, cm = wig_mats(col, col2, **kw)
    pts = c.fp.W(resample(np.asarray(path, float), segs + 1)); m = to_world(c.fp, mesh)
    dangle(c, m, pts, 'head', kind, name, col=0, rad=0.03); lk.add(m, hm, name=name)
    if cards is not None: lk.add(bind_to(c, to_world(c.fp, cards), m), cm, group='body:cards', name=name)
    for t in ties: lk.add(bind_to(c, to_world(c.fp, t), m), tiemat, name='tie')
    return m


def drape_path(c, root, d0, L, gap=0.03, stiff=0.25, n=24, pull=None):
    return smooth_path(hang(root, d0, L, n, grav=1.0, stiff=stiff, avoid=[c.fp.h.clay, local_clay(c, 0.015)], gap=gap, pull=pull), 4)
