"""Sculpted hairdos. Each style is one smooth mass laid out as flow grids G[i, j] (i runs along the
strands, j across them). Clumps are sculpted into the mass and painted along the flow, then a few
broad locks and wisps break the silhouette. Head-local coordinates."""
import math
import numpy as np
from scipy.interpolate import PchipInterpolator, RegularGridInterpolator
from scipy.ndimage import gaussian_filter
from kit import *
from surf import M
from hair import *
from styles import scalp_of, A_, bun, roll
from body import ring_fix


def sdir(az, el):
    az, el = np.broadcast_arrays(np.radians(az), np.radians(el))
    return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)


def sang(d):
    d = norm(d); return np.degrees(np.arctan2(d[..., 0], d[..., 2])), np.degrees(np.arcsin(np.clip(d[..., 1], -1, 1)))


def wig_mat(col, col2=None, root=None, tip=None, rough=0.5, v=0.12, clump=0.016, depth=0.16, cls='hair', skin=None, **kw):
    """Hair paint for flow-gridded masses: clumps with darker grooves and fine strands."""
    c0 = rgb(col); c2 = rgb(col2) if col2 is not None else np.clip(c0 * 1.3 + 0.03, 0, 1)
    cr = rgb(root) if root is not None else c0 * 0.62; ct = rgb(tip) if tip is not None else np.clip(c0 * 1.1, 0, 1)

    def f(t):
        u, w = t.u, t.v; s = t['seed']
        q = np.stack([u * 420 + s * 37, w * 14, s * 11 + 0 * u], 1)
        n1 = fbm(q, 1.0, 2, 1); n2 = fbm(q * A(0.16, 0.4, 1), 1.0, 2, 4)
        wob = fbm(np.stack([u * 30, w * 8, s * 5 + 0 * u], 1), 1.0, 2, 7)
        ph = u / clump + wob * 0.9 + s * 3.1; fr = ph % 1; cid = np.floor(ph)
        rnd = (np.sin(cid * 12.9898 + s * 78.233) * 43758.5453) % 1
        ridge = np.sin(np.pi * fr) ** 0.7
        ph2 = u / (clump * 0.37) + wob * 1.7; r2 = np.sin(np.pi * (ph2 % 1))
        t.mix(c2, np.clip(0.3 + n2 * 0.6 + (rnd - 0.5) * 0.35 + (ridge - 0.6) * 0.4, 0, 1) * 0.8)
        t.mul((1 + v * n1 * 1.5) * (1 - depth * (1 - ridge)) * (0.95 + 0.08 * r2))
        tt = t['t']; t.mix(cr, sstep(0.25, 0.0, tt) * 0.55); t.mix(ct, sstep(0.5, 1.0, tt) * 0.45)
        t.mul(1 - 0.45 * t['under'])
        if skin is not None: t.mix(lerp(rgb(skin), cr, 0.45), sstep(0.10, 0.0, tt + n1 * 0.05 + (rnd - 0.5) * 0.04) * 0.8)
        t.h = t.h + n1 * 0.0004 + ridge * 0.0012 + r2 * 0.0004
        t.rough = t.rough + n1 * 0.08 + (1 - ridge) * 0.1
    return M(cls, col, rough, f, **kw)


def wig_mats(col, col2=None, **kw):
    return wig_mat(col, col2, **kw), card_mat(col, col2)


def gnorm(G, closed=False):
    du = (np.roll(G, -1, 1) - np.roll(G, 1, 1)) if closed else np.gradient(G, axis=1)
    dv = np.gradient(G, axis=0)
    return norm(np.cross(du, dv))


def gsamp(G, u, t, closed=False):
    """Bilinear lookup in a flow grid."""
    R, C = G.shape[:2]; u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float))
    fi = np.clip(t, 0, 1) * (R - 1); i = np.minimum(fi.astype(int), R - 2); a = (fi - i)[..., None]
    if closed: fj = (u % 1) * C; j = fj.astype(int) % C; j2 = (j + 1) % C
    else: fj = np.clip(u, 0, 1) * (C - 1); j = np.minimum(fj.astype(int), C - 2); j2 = j + 1
    b = (fj - np.floor(fj) if closed else fj - j)[..., None]
    return lerp(lerp(G[i, j], G[i, j2], b), lerp(G[i + 1, j], G[i + 1, j2], b), a)


def across(paths, cols, rows=None):
    """Interpolate a grid across a list of guide paths."""
    rows = rows or len(paths[0]); Q = np.array([resample(np.asarray(p, float), rows) for p in paths])
    return np.swapaxes(PchipInterpolator(np.linspace(0, 1, len(Q)), Q, axis=0)(np.linspace(0, 1, cols)), 0, 1)


class Patch:
    def __init__(self, G, N, closed): self.G, self.N, self.closed = G, N, closed
    def at(self, u, t, off=0.0):
        P = gsamp(self.G, u, t, self.closed); N = norm(gsamp(self.N, u, t, self.closed))
        return P + N * np.asarray(off)[..., None], N


class Wig:
    def __init__(self, fp, line=None, vol=0.012, seed=1, S=None):
        self.fp = fp; self.S = S or scalp_of(fp); self.line = line or hairline(); self.vol = vol
        self.rng = np.random.default_rng(seed); self.shells = []; self.locks = []; self.cards = []; self.extra = []
        self.blobs = []   # (az, el, raz, rel, amt)
        self.tab = None

    # ---- envelope over the skull
    def blob(self, az, el, raz, rel, amt, sym=True):
        self.blobs.append((az, el, raz, rel, amt, sym)); self.tab = None; return self

    def thick(self, az, el):
        az, el = np.broadcast_arrays(np.asarray(az, float), np.asarray(el, float))
        th = np.full(az.shape, float(self.vol))
        for a, e, ra, re_, amt, sym in self.blobs:
            d = (A_(az) - abs(a)) if sym else ((az - a + 180) % 360 - 180)
            th = th + amt * np.exp(-((d / ra) ** 2 + ((el - e) / re_) ** 2))
        return th

    def _table(self):
        if self.tab is None:
            az = np.linspace(-180, 180, 121); el = np.linspace(-80, 90, 69); AA, EE = np.meshgrid(az, el, indexing='ij')
            d = sdir(AA, EE).reshape(-1, 3); r = self.S.clay.cast(np.tile(self.S.c, (len(d), 1)), d, 0.4, mode=2).reshape(AA.shape)
            r[r < 0] = self.S.R
            # smooth skull so features do not print through
            rr = np.concatenate([r[-20:-1], r, r[1:20]]); rs = gaussian_filter(rr, (3, 2), mode='nearest')[19:-19]
            self.tab = (RegularGridInterpolator((az, el), rs), RegularGridInterpolator((az, el), r))
        return self.tab

    def skull(self, d, raw=False):
        az, el = sang(d); q = np.stack([az, np.clip(el, -80, 90)], -1); return self._table()[1 if raw else 0](q.reshape(-1, 2)).reshape(az.shape)

    def env(self, d, k=1.0, add=0.0):
        d = norm(d); az, el = sang(d); return self.S.c + d * (self.skull(d) + self.thick(az, el) * k + add)[..., None]

    def root(self, az, de=0.0): return sdir(az, self.line(az) + de)

    # ---- geometry
    def sheet(self, G, closed=False, sink=(0.006, 0.004), ramp=(0.2, 0.2), side=(0.0, 0.0), clumps=10, amp=0.003, lip=0.0, t01=(0.0, 1.0), out=None, sidelip=(0.0, 0.0), tuck=None):
        """Mesh a flow grid. sink: how far the first/last rows dive inward. lip: depth of the folded-under end."""
        G = np.array(G, float); R, C = G.shape[:2]
        N = gnorm(G, closed); o = self.S.c if out is None else A(out)
        if ((G - o) * N).sum() < 0: N = -N; flip = True
        else: flip = False
        t = np.linspace(0, 1, R)[:, None]; u = (np.arange(C) / C if closed else np.linspace(0, 1, C))[None]
        off = -sink[0] * (1 - sstep(0, ramp[0], t)) - sink[1] * (1 - sstep(0, ramp[1], 1 - t)) + 0 * u
        off = off - side[0] * (1 - sstep(0, 0.15, u)) - side[1] * (1 - sstep(0, 0.15, 1 - u))
        if amp and clumps:
            ph = self.rng.uniform(0, 6.28, 3)
            g = np.sin(2 * np.pi * u * clumps + ph[0] + 1.2 * np.sin(t * 4 + ph[1])) * 0.65 + np.sin(2 * np.pi * u * (clumps // 2 + 1) + ph[2] - t * 2) * 0.45
            off = off + amp * g * sstep(0.02, 0.3, t) * (1 - 0.5 * sstep(0.8, 1, t))
        if tuck is not None: off = off + tuck(t, u)
        G2 = G + N * off[..., None]
        rows = [G2]; under = [np.zeros((R, C))]; tt = [np.repeat(lerp(t01[0], t01[1], t), C, 1)]
        if lip:
            d = norm(G2[-1] - G2[-2]); L = np.broadcast_to(lip, (C,))[:, None]
            ext = [G2[-1] + d * L * 0.25 - N[-1] * L * 0.35, G2[-1] - N[-1] * L, G2[-3] - N[-3] * L * 1.1]
            rows.append(np.array(ext)); under.append(np.array([[0.2] * C, [0.8] * C, [1.0] * C])); tt.append(np.full((3, C), t01[1]))
        GG = np.concatenate(rows); U = np.concatenate(under); TT = np.concatenate(tt)
        for j, (sl, a, b) in enumerate(((sidelip[0], 0, 2), (sidelip[1], -1, -3))):
            if np.isscalar(sl) and not sl: continue
            NN = np.concatenate([N, np.repeat(N[-1:], len(GG) - R, 0)])
            if not np.isscalar(sl): sl = np.concatenate([sl, np.repeat(sl[-1:], len(GG) - R)])[:, None]
            e0, e1 = GG[:, a], GG[:, b]; d = norm(e0 - GG[:, 1 if a == 0 else -2])
            ex = np.stack([e0 + d * sl * 0.2 - NN[:, a] * sl * 0.4, e0 - NN[:, a] * sl, e1 - NN[:, b] * sl], 1)
            eu = np.tile([0.2, 0.8, 1.0], (len(GG), 1)); et = np.repeat(TT[:, a:a + 1] if a == 0 else TT[:, -1:], 3, 1)
            if a == 0: GG = np.concatenate([ex[:, ::-1], GG], 1); U = np.concatenate([eu[:, ::-1], U], 1); TT = np.concatenate([et, TT], 1)
            else: GG = np.concatenate([GG, ex], 1); U = np.concatenate([U, eu], 1); TT = np.concatenate([TT, et], 1)
        # uv: across scales with the widest row so clumps keep their size
        R2, C2 = GG.shape[:2]
        du = np.linalg.norm(np.diff(GG, axis=1), axis=2); wmax = np.maximum(du.sum(1).max(), 1e-3)
        uu = np.concatenate([np.zeros((R2, 1)), np.cumsum(du, 1)], 1); uu = uu / np.maximum(uu[:, -1:], 1e-6) * wmax * 0.85
        dv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(GG, axis=0), axis=2).mean(1))])
        uv = np.stack([uu, np.repeat(dv[:, None], C2, 1)], -1)
        m = grid(GG, close_u=closed, uv=uv, flip=flip)
        fl = lambda X: np.concatenate([X.ravel(), X[:, 0]]) if closed else X.ravel()
        m.a['t'] = fl(TT); m.a['under'] = fl(U); m.fill('seed', self.rng.random())
        self.shells.append(m)
        return Patch(G2, N, closed)

    def lock(self, P, N, w=0.016, th=0.005, taper=(0.5, 1.0, 0.3), seg=6, t01=(0.0, 1.0), **kw):
        m = lock(P, w, th, up=N, taper=taper, seed=self.rng.random(), seg=max(seg, 6), **kw)
        m.a['t'] = lerp(t01[0], t01[1], m.a['t']); m.fill('under', 0.0); self.locks.append(m); return m

    def card(self, P, N, w=0.014, **kw):
        self.cards.append(card(P, w, up=N, seed=self.rng.random(), **kw))

    def comb(self, p, n, w=0.018, th=0.004, t=(0.05, 1.0), u=(0.0, 1.0), jit=(0.15, 0.15), drift=0.03, cards=0.4, rows=10, taper=(0.4, 1.0, 0.25), lift=0.0, over=0.0, wave=0.0, seg=5, bury=1.0):
        """Broad shallow locks lying on a patch."""
        r = self.rng
        for i in range(n):
            u0 = lerp(u[0], u[1], (i + r.uniform(0.15, 0.85)) / n); span = t[1] - t[0]
            a = t[0] + r.uniform(0, jit[0]) * span; b = t[1] - r.uniform(0, jit[1]) * span
            s = np.linspace(0, 1, rows); tt = lerp(a, b, s)
            uu = u0 + r.uniform(-drift, drift) * s + wave * np.sin(s * 7 + r.uniform(0, 6))
            off = lift + th * 0.15 - th * 1.3 * bury * (1 - sstep(0, 0.3, s)) - th * 0.6 * sstep(0.8, 1, s) * (0 if over else 1)
            P, N = p.at(uu, tt, off)
            if over:
                d = norm(P[-1] - P[-3]); P = P + d * (over * r.uniform(0.5, 1.2) * sstep(0.6, 1, s))[:, None]
            ww = w * r.uniform(0.8, 1.25)
            self.lock(P, N, ww, th, taper, seg, (max(a, 0.15), b))
            if r.random() < cards: self.card(P[1::2] + N[1::2] * th * 1.25, N[1::2], ww * 0.9)

    def wisps(self, p, n, t=(0.7, 1.0), over=0.02, w=0.012, u=(0, 1), lift=0.004, rows=6):
        for i in range(n):
            u0 = lerp(u[0], u[1], (i + self.rng.random()) / n); s = np.linspace(0, 1, rows)
            P, N = p.at(u0 + 0 * s, lerp(t[0], t[1], s), lift + 0 * s)
            d = norm(P[-1] - P[-2]); P = P + d * (over * self.rng.uniform(0.4, 1.2) * s ** 2)[:, None]
            self.card(P, N, w, cols=2)

    def mesh(self, soft=0.75):
        parts = list(self.shells)
        if self.locks:
            L = merge(self.locks)
            if self.shells and soft:
                base = merge([Mesh(s.v, s.f, s.n) for s in self.shells]); bv = base.bvh()
                i, uv, dist = bv.closest(L.v); nb = norm(bv.sample(base.n, i, uv))
                k = soft * sstep(0.04, 0.01, dist); L.n = norm(lerp(L.n, nb, k[:, None]))
            parts.append(L)
        return groom_merge(parts + self.extra)

    def cardmesh(self): return cards_merge(self.cards) if self.cards else None


def arc(d0, d1, via=None, n=16, bend=1.0):
    """Directions along a smooth path on the sphere. d0, d1, via: (..., 3)."""
    t = np.linspace(0, 1, n).reshape((n,) + (1,) * np.ndim(d0))
    if via is None: return norm(lerp(d0, d1, t))
    c = via + (via - (d0 + d1) / 2) * bend
    return norm((1 - t) ** 2 * d0 + 2 * t * (1 - t) * c + t ** 2 * d1)


def path3(d0, via, d1, n=16, pw=1.0):
    """Directions through d0, via, d1 (Catmull-Rom on the sphere), evenly spaced."""
    d0, via, d1 = [np.asarray(x, float) for x in (d0, via, d1)]
    out = np.zeros((n,) + d0.shape)
    for j in range(len(d0)):
        a, m, b = d0[j], via[j], d1[j]
        Q = curve([a, norm(lerp(a, m, 0.5) + (m - (a + b) / 2) * 0.25), m, norm(lerp(m, b, 0.5) + (m - (a + b) / 2) * 0.25), b], 40)
        Q = norm(Q); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); x = np.linspace(0, 1, n) ** pw * L[-1]
        out[:, j] = norm(np.stack([np.interp(x, L, Q[:, i]) for i in range(3)], 1))
    return out


def parting(s, f, e0=40, e1=20, off=0.0):
    """Directions along a parting from the front hairline (f=0) over the top to the back at elevation e1."""
    a = np.radians(lerp(e0, 180 - e1, np.asarray(f, float))); o = math.radians(off) - s * 0.01
    return norm(np.stack([np.full_like(a, math.sin(o)), np.sin(a) * math.cos(o), np.cos(a) * math.cos(o)], -1))


# ====================================================================== short hair
def crop(fp, line=None, vol=0.012, blobs=(), seed=3, crown=(180, 62), rows=12, cols=56, swirl=0.0, n=40, w=0.016, th=0.005, clumps=20, amp=0.003, cards=0.35, ln=0.6, flick=0.006, S=None):
    """Short hair radiating from the crown to the hairline."""
    W = Wig(fp, line or hairline(front=40, temple=36, side=8, back=-42, burn=14), vol, seed, S)
    for b in blobs: W.blob(*b)
    az = np.linspace(-180, 180, cols, endpoint=False); dst = W.root(az, -2)
    d0 = sdir(*crown); F = frame(d0, (0, 0, 1)); a = np.radians(az)
    src = norm(d0 + (np.outer(np.sin(a), F[:, 0]) + np.outer(np.cos(a), F[:, 1])) * 0.08)
    via = sdir(az - swirl, np.minimum(W.line(az) + 35, 85))
    Dg = arc(src, dst, via, rows); t = np.linspace(0, 1, rows)[:, None]
    G = W.env(Dg, 1 - 0.8 * sstep(0.6, 1.0, t), 0.0015)
    p = W.sheet(G, True, sink=(0.0, 0.004), ramp=(0.1, 0.15), clumps=clumps, amp=amp)
    r = W.rng
    for i in range(n):
        u0 = (i * 0.618) % 1; b = lerp(0.45, 1.0, (i / n) ** 0.7) if i % 3 else 1.0; b = min(1, b + r.uniform(-0.05, 0.05))
        a_ = max(0.02, b - ln * r.uniform(0.7, 1.2)); s = np.linspace(0, 1, 7)
        P, N = p.at(u0 + r.uniform(-0.03, 0.03) * s + 0.012 * np.sin(s * 5 + i), lerp(a_, b, s), th * 0.3 - th * 1.2 * (1 - sstep(0, 0.4, s)) + flick * r.random() * s ** 2)
        W.lock(P, N, w * r.uniform(0.8, 1.3), th, (0.6, 1.0, 0.25), 5, (0.2, 1.0))
        if r.random() < cards: W.card(P + N * th * 1.2, N, w, cols=2)
    return W, p


# ====================================================================== tall updo
def beehive(fp, c, r, line=None, vol=0.012, seed=2, rows=20, cols=56, twist=50, lean=-10, n=28, w=0.02, th=0.004, clumps=20, amp=0.0025, blend=0.05, extra=None, S=None, top=None):
    """Hair swept up from the hairline into a tall mass centred at c."""
    W = Wig(fp, line or hairline(front=40, temple=32, side=10, back=-40, burn=6), vol, seed, S)
    c, r = A(c), A(r)
    mass = Clay(); mass.ref(proxy(fp, vol), 0, k=0); mass.ell(c, r, (lean, 0, 0), k=blend)
    if extra: extra(mass)
    W.mass = mass
    az = np.linspace(-180, 180, cols, endpoint=False); t = np.linspace(0, 1, rows)[:, None]
    d0 = W.root(az, -1); e0 = W.line(az)
    top = c + A(0, r[1] * 0.3, 0) if top is None else A(top)
    O = lerp(W.S.c, top, sstep(0.05, 0.75, t))[:, None] * np.ones((1, cols, 1))
    el = lerp(e0[None], 89, t ** 1.25); Dg = sdir(az[None] + twist * t ** 1.3, el)
    h = mass.cast(O.reshape(-1, 3), Dg.reshape(-1, 3), 0.6, mode=2).reshape(rows, cols); h[h < 0] = 0.05
    h = gaussian_filter(h, (0.8, 1.2), mode=('nearest', 'wrap'))
    h = h - vol * 1.1 * (1 - sstep(0, 0.22, t))
    G = O + Dg * h[..., None]
    p = W.sheet(G, True, sink=(0.003, 0.0), clumps=clumps, amp=amp, t01=(0, 0.8), out=lerp(W.S.c, c, 0.5))
    W.comb(p, n, w, th, t=(0.03, 0.98), jit=(0.12, 0.1), drift=0.01, rows=12, cards=0.4, taper=(0.5, 1.0, 0.4))
    return W, p


# ====================================================================== horseshoe fringe
def horseshoe(fp, line=None, vol=0.02, a0=68, top=28, seed=6, rows=10, cols=44, n=36, w=0.015, th=0.006, back=0.04, S=None):
    """Fringe around a bald crown, combed back and down."""
    W = Wig(fp, line, vol, seed, S)
    az = np.linspace(a0, 360 - a0, cols); e0 = W.line(az); aa = A_(az)
    et = top + 10 * sstep(90, 160, aa)
    end = sstep(0, 22, np.minimum(az - a0, 360 - a0 - az))
    et = lerp(e0 + 3, et, end ** 0.7)
    t = np.linspace(0, 1, rows)[:, None]
    el = lerp(et[None], e0[None] - 2, t)
    sh = np.sign(180 - az) * back * 100 * t
    Dg = sdir(az[None] + sh * end[None], el)
    prof = np.sin(np.pi * np.clip(t * 0.9 + 0.08, 0, 1)) ** 0.6
    G = W.env(Dg, prof * end[None] * (1 + 0.35 * gauss(aa - 105, 25))[None], 0.0)
    p = W.sheet(G, sink=(0.004, 0.004), clumps=16, amp=0.003, side=(0.003, 0.003))
    W.comb(p, n, w, th, t=(0.1, 1.0), u=(0.06, 0.94), jit=(0.4, 0.1), drift=0.02, rows=7, cards=0.5, over=0.006, taper=(0.5, 1.0, 0.3))
    return W, p


# ====================================================================== tails and ties
def tail(path, w=0.03, n=12, seed=2, taper=0.35, wave=0.0, up=(0, 0, -1), flat=0.8, cards=6, th=None):
    """A ponytail or loose fall of hair along a path. Returns (mesh, cards)."""
    rng = np.random.default_rng(seed); P = resample(np.asarray(path, float), 18); t = np.linspace(0, 1, 18)
    T, B, N = frames_along(P, up)
    env = (0.55 + 0.45 * sstep(0, 0.2, t)) * lerp(1, taper, sstep(0.35, 1, t))
    if wave: P = P + B * (np.sin(t * 9) * wave * t)[:, None]
    core = sweep(P[:-2], np.stack([w * env[:-2] * 0.75, w * env[:-2] * 0.75 * flat], 1), 10, up=N[:-2], capn=1); core.fill('seed', 0.3); core.fill('under', 0.3)
    ms = [core]; cs = []
    for i in range(n):
        a = i / n * 2 * np.pi + rng.uniform(-0.2, 0.2) + t * rng.uniform(-0.6, 0.6)
        o = B * np.cos(a)[:, None] + N * (np.sin(a) * flat)[:, None]
        k = 18 - int(rng.integers(0, 4)); Q = P + o * (w * env * 0.8)[:, None]
        Q = resample(Q[:k], 14); O = resample(o[:k], 14)
        ms.append(lock(Q, w * 0.42, th or w * 0.2, up=norm(O), taper=(0.7, 1.0, 0.15), seed=rng.random(), seg=5))
        if i < cards: cs.append(card(Q[2::2] + norm(O[2::2]) * w * 0.25, w * 0.4, up=norm(O[2::2]), seed=rng.random(), cols=2))
    return groom_merge(ms), (cards_merge(cs) if cs else None)


def tie(path, i=2, r=0.025, w=0.02):
    P = np.asarray(path, float); d = norm(P[i + 1] - P[i - 1])
    return sweep([P[i] - d * w / 2, P[i], P[i] + d * w / 2], [r * 0.9, r, r * 0.9], 14, capn=1)


def coil(c, axis, r, h=0.8, n=9, seed=1, turns=0.8):
    m = bun(c, axis, r, h, n, seed, turns=turns); m.fill('under', 0.0); return m


def swath(W, keys, w=0.03, th=0.015, n=5, rows=16, up=None, prof=((0, 0.3), (0.25, 1.0), (0.7, 0.9), (1, 0.3)), cards=2, clear_=0.004, avoid=(), t01=(0.1, 0.9), spread=1.0):
    """A full, rounded mass of hair along a 3D path: a core with locks riding on it."""
    P = curve(keys, rows); cl = [W.fp.h.clay, *avoid]
    if clear_: P = clear(P, cl, clear_, 3)
    t = np.linspace(0, 1, rows); k = pchip(list(prof), t)
    if up is None: up = norm((P - W.S.c) * A(1, 0.6, 1))
    up = np.broadcast_to(np.asarray(up, float), P.shape)
    T, B, N = frames_along(P, up)
    core = sweep(P, np.stack([w * k * 0.85 + 1e-3, th * k * 0.85 + 1e-3], 1), 10, up=N, capn=1); core.fill('seed', W.rng.random()); core.a['t'] = lerp(t01[0], t01[1], core.a['t']); core.fill('under', 0.15)
    W.extra.append(core)
    for i in range(n):
        a = lerp(0.25, np.pi - 0.25, (i + 0.5) / n) + W.rng.uniform(-0.1, 0.1)
        o = B * (np.cos(a) * w * k)[:, None] * spread + N * (np.sin(a) * th * k)[:, None]
        nn = norm(B * (np.cos(a) / w) + N * (np.sin(a) / th))
        Q = P + o * 0.85
        W.lock(Q, nn, w * 1.5 / n + 0.004, th * 0.35, prof=lambda tt: np.maximum(pchip(list(prof), tt), 0.2), seg=5, t01=t01)
        if i < cards or (cards and i == n // 2): W.card(Q[2::2] + nn[2::2] * th * 0.4, nn[2::2], w * 0.5)
    return P


# ====================================================================== clay-sculpted masses
def soft_line(front=38, temple=30, side=4, back=-45, peak=0.0):
    """A smooth hairline without a sideburn kink."""
    ks = [(0, front - peak), (15, front), (40, temple), (65, lerp(temple, side, 0.55)), (90, side), (125, lerp(side, back, 0.6)), (180, back)]
    return lambda az: pchip(ks, A_(az))


def proxy(fp, grow=0.0, low=-0.16):
    """A smooth, featureless stand-in for the skull, safe to inflate."""
    S = scalp_of(fp); c = Clay(); rows = []
    top = float(fp.h.clay.hit([[0, 0.5, S.c[2]]], [[0, -1, 0]], 1)[0][1])
    for y in list(np.linspace(low, top - 0.03, 14)) + [top - 0.018, top - 0.009, top - 0.003]:
        O = np.tile([0, y, S.c[2]], (3, 1)); r = fp.h.clay.cast(O, [[1, 0, 0], [0, 0, 1], [0, 0, -1]], 0.4, mode=2)
        rows.append([y, r[0], min(r[1], 0.105), r[2]])
    R = np.array(rows); R[:, 1:] = gaussian_filter(R[:, 1:], (0.8, 0), mode='nearest')
    secs = [(y, a + grow, b + grow, d + grow, S.c[2], 0, 2.2) for y, a, b, d in R]
    secs = [(y + grow * sstep(top - 0.06, top, y), *q) for y, *q in secs] + [(top + grow, 0.004, 0.004, 0.004, S.c[2], 0, 2.0)]
    c.loft(secs, k=0, res=64); return c


class Sculpt(Wig):
    """A hairdo whose silhouette is sculpted in clay. Flow grids are cast onto it from inside the head."""

    def __init__(self, fp, line=None, vol=0.012, seed=1, S=None):
        super().__init__(fp, line, vol, seed, S)
        c = self.c = Clay(); c.k = 0.03
        # a smooth stand-in for the skull keeps facial features out of the hair
        c.ref(proxy(fp, vol), 0, k=0)

    def hit(self, O, D, off=0.0):
        D = norm(np.asarray(D, float)); sh = D.shape; d = D.reshape(-1, 3); o = np.broadcast_to(O, sh).reshape(-1, 3)
        t = self.c.cast(o, d, 0.5, mode=2); t[t < 0] = 0.04
        return (o + d * (t + np.broadcast_to(off, sh[:-1]).ravel())[:, None]).reshape(sh)

    def spine(self, az, h):
        """Rays for (az, h): h>0 is elevation above the skull centre, h<0 is depth below it along the spine."""
        az, h = np.broadcast_arrays(np.asarray(az, float), np.asarray(h, float))
        O = np.broadcast_to(self.S.c, az.shape + (3,)) + np.stack([0 * h, np.minimum(h, 0), 0 * h], -1)
        return O, sdir(az, np.degrees(np.maximum(h, 0) / 0.1))

    def surf(self, az, h, off=0.0):
        O, D = self.spine(az, h); return self.hit(O, D, off)

    def h_of(self, el): return np.radians(el) * 0.1

    def lay(self, G, it=3, closed=False):
        """Relax a grid and recast it from the spine."""
        for _ in range(it):
            G = ring_fix(G, 1, closed)
            O = np.stack([0 * G[..., 0], np.minimum(G[..., 1], self.S.c[1]), np.full(G.shape[:2], self.S.c[2])], -1)
            G = self.hit(O, G - O)
        return G

    def feather(self, G, width=22, depth=0.003, keep=None, pw=0.8):
        """Thin the mass toward the hairline so it grows out of the scalp."""
        from scipy.spatial import cKDTree
        d = norm(G - self.S.c); az, el = sang(d)
        if not hasattr(self, '_lt'): a = np.linspace(-180, 180, 720); self._lt = cKDTree(sdir(a, self.line(a)))
        dist = np.degrees(self._lt.query(d.reshape(-1, 3))[0]).reshape(az.shape) * np.where(el > self.line(az), 1, -1)
        k = sstep(-2, width, dist) ** pw
        if keep is not None: k = np.maximum(k, keep)
        sk = self.S.c + d * (self.skull(d) - depth)[..., None]
        r = np.linalg.norm(G - self.S.c, axis=-1); r0 = self.skull(d) - depth
        return self.S.c + d * lerp(r0, np.maximum(r, r0), k)[..., None]

    def embed(self, G, t, ramp=0.25, depth=0.004, mask=1.0):
        """Pull the start of a grid down into the scalp."""
        k = (1 - sstep(0, ramp, t)) * mask
        sk = self.S.c + norm(G - self.S.c) * (self.skull(G - self.S.c) - depth)[..., None]
        return lerp(G, sk, np.broadcast_to(k, G.shape[:2])[..., None])


def sculpt_gathered(fp, build, line=None, vol=0.014, target=(180, -30), part=0.0, seed=4, rows=18, cols=32, plen=0.5, mid=(78, 10), n=14, w=0.02, th=0.004, clumps=10, amp=0.003, spread=10, cards=0.4, ramp=24, S=None, lift=10, keep=0.0):
    """`gathered` over a sculpted mass. build(clay, W) adds volume."""
    W = Sculpt(fp, line or soft_line(), vol, seed, S); build(W.c, W)
    e0 = float(W.line(0)); ta, te = target; patches = []
    for s in (1, -1):
        u = np.linspace(0, 1, cols); split = 0.36
        f1 = np.clip(u / split, 0, 1); f2 = np.clip((u - split) / (1 - split), 0, 1)
        src = np.where((u < split)[:, None], parting(s, (1 - f1) * plen, e0 - 2, 30, part), W.root(s * lerp(0, 170, f2 ** 1.1), -2))
        ang = np.radians(lerp(5, 175, u)); dst = sdir(s * (ta - spread * np.sin(ang)), te + spread * np.cos(ang))
        sa, se = sang(src); sa = np.abs(sa); da, de = sang(dst); da = np.abs(da)
        # strands from the hairline run midway to the gather, lifted; those from the parting fan out over the side
        va2 = lerp(sa, da, 0.5); ve2 = lerp(se, de, 0.5) + lift * (1 - f2) + (mid[1] - lerp(e0, te, 0.5)) * (1 - f2) ** 1.5
        va1 = pchip([(0, 1), (0.4, 0.62), (1, 0)], f1); va1 = lerp(mid[0] * 0.9, 179.5, va1)
        ve1 = pchip([(0, 40), (0.4, 55), (1, mid[1] + lift)], f1)
        va = np.where(u < split, va1, va2 + (mid[0] * 0.9 - 90) * (1 - f2)); ve = np.where(u < split, ve1, ve2)
        va = gaussian_filter(va, 1.0, mode='nearest'); ve = gaussian_filter(ve, 1.0, mode='nearest'); va[0] = 179.5
        Dg = path3(src, sdir(s * va, ve), dst, rows, 1.2)
        t = (np.linspace(0, 1, rows) ** 1.2)[:, None]
        G = W.lay(W.hit(W.S.c, Dg), 3)
        G[:, 0, 0] = -s * 0.003 if not part else np.where(t[:, 0] > 0.3, -s * 0.003, G[:, 0, 0])
        G[0, u < split, 0] -= s * 0.004
        G = W.feather(G, ramp, 0.003, keep=(sstep(0.03, 0.35, t) * keep * sstep(0.75, 0.45, u)[None]) if keep else None)
        G = W.embed(G, t, 0.10, 0.0, 0.45)
        G = lerp(G, W.S.c + dst * (W.skull(dst) + 0.012)[:, None], (sstep(0.65, 1.0, t) * 0.8)[..., None])
        p = W.sheet(G, sink=(0.002, 0.004), clumps=clumps, amp=amp, t01=(0.0, 0.9), side=(0.0, 0.002))
        W.comb(p, n, w, th, t=(0.10, 0.93), u=(0.05, 0.8), jit=(0.2, 0.1), cards=cards, rows=12, taper=(0.3, 1.0, 0.3))
        patches.append(p)
    d = sdir(ta, te)
    return W, W.S.c + d * (W.skull(d) + 0.012), patches


def sculpt_falling(fp, build, hem, line=None, vol=0.014, part=0.0, seed=3, rows=20, cols=36, open_=60, n=16, w=0.02, th=0.005, clumps=10, amp=0.004, cards=0.45, over=0.015, rag=0.008, S=None, shape=None, lip=0.014, tuck=1.0, groove=0.2):
    """Parted hair over a sculpted mass, ending at hem(u)->y. open_ may be f(t)->az of the front edge."""
    W = Sculpt(fp, line or soft_line(), vol, seed, S); build(W.c, W)
    e0 = float(W.line(0)); patches = []
    op = open_ if callable(open_) else (lambda t: open_ + 0 * t)
    for s in (1, -1):
        u = np.linspace(0, 1, cols)[None]; t = np.linspace(0, 1, rows)[:, None]
        # work in (az, h) space: from the parting out and down
        hy = hem(u) + rag * (0.6 * np.sin(u * clumps * 3.1 + s) + 0.4 * np.sin(u * 23 + 2 * s))
        # blend in direction space above, then continue down the spine
        d0 = parting(s, u[0], e0, 30, part)
        n1 = rows // 2
        azm = lerp(op(0.5), 180, u[0] ** 0.9)
        d1 = sdir(s * azm, 8 + 0 * azm)
        via = norm(d0 + d1 + A(0, 0.3, 0) * (1 - u[0])[:, None])
        G1 = W.hit(W.S.c, path3(d0, via, d1, n1))
        n2 = rows - n1 + 1; t2 = np.linspace(0, 1, n2)[:, None]
        hh = lerp(W.h_of(8.0), hy, t2); az2 = lerp(op(0.5 + 0.5 * t2), 180, u ** 0.9)
        G2 = W.surf(s * az2, hh)
        G = np.concatenate([G1, G2[1:]]); G = np.stack([resample(G[:, j], rows) for j in range(cols)], 1)
        G = W.lay(G, 3)
        G[0, :, 0] -= s * 0.006; G[1, :, 0] -= s * 0.002; G[:, -1, 0] = -s * 0.005
        G = W.embed(G, t, 0.10, 0.0, groove)
        # the front edge grows out of the hairline over the forehead and temples
        az_, el_ = sang(G - W.S.c); above = sstep(-18, 2, el_ - W.line(az_))
        G = W.embed(G, u + 0 * t, 0.16, 0.003, tuck * above * (1 - sstep(0.55, 0.8, t)))
        if shape is not None: G = shape(s, u, t, G, W)
        p = W.sheet(G, sink=(0.0, 0.0), clumps=clumps, amp=amp, lip=lip, sidelip=(lip * (0.2 + 0.8 * (1 - above[:, 0])), 0.0), side=(0.003, 0), out=W.S.c + A(0, -0.03, 0))
        W.comb(p, n, w, th, t=(0.08, 1.0), u=(0.03, 0.97), jit=(0.3, 0.06), cards=cards, rows=13, taper=(0.25, 1.0, 0.3), over=over, drift=0.03)
        W.wisps(p, 8, over=over * 1.5 + 0.005)
        patches.append(p)
    return W, patches


def swept(fp, build, line=None, vol=0.014, target=(180, -28), plen=0.45, seed=4, rows=20, cols=30, n=12, w=0.02, th=0.003, clumps=9, amp=0.0025,
          cards=0.35, ramp=16, S=None, bow=0.35, gather=0.012, spread=0.16, groove=0.22, shape=None, keep=0.0):
    """Hair swept from the hairline (and an optional parting) to a gather point. One clean patch per side,
    laid out in polar coordinates around the gather so strands never cross."""
    W = Sculpt(fp, line or soft_line(), vol, seed, S); build(W.c, W)
    patches = []; roots = []; thick_ = th
    for s in (1, -1):
        ta, te = target; pole = sdir(180, te)
        upv = norm(A(0, 1, 0) - pole * pole[1]); side = norm(np.cross(upv, pole))
        if side[0] * s < 0: side = -side
        D_ = lambda th, ph: (np.cos(th)[..., None] * pole + np.sin(th)[..., None] * (np.cos(ph)[..., None] * upv + np.sin(ph)[..., None] * side))
        inside = lambda d: (lambda az, el: el > W.line(az))(*sang(d))
        def tmax(ph):
            ths = np.linspace(0.05, 3.1, 160); T_, P_ = np.meshgrid(ths, ph, indexing='ij'); ins = inside(D_(T_, P_))
            i = np.argmax(~ins, 0); i = np.where(ins.all(0), 159, i); return ths[i]
        # source curve in (th, ph): along the parting, then along the hairline
        ph0 = 0.0
        u = np.linspace(0, 1, cols)
        t0 = float(tmax(np.array([ph0]))[0])
        split = 0.3 if plen > 0 else 0.0
        f1 = np.clip(u / max(split, 1e-6), 0, 1); f2 = np.clip((u - split) / (1 - split), 0, 1)
        phs = lerp(ph0, np.pi - 0.02, f2 ** 1.15)
        ths = np.where(u < split, lerp(t0 * (1 - plen), t0, f1), tmax(phs) + 0.03)
        ths = np.where(u < split, ths, gaussian_filter(ths, 1.0, mode='nearest'))
        t = (np.linspace(0, 1, rows) ** 1.25)[:, None]
        phe = lerp(ph0 + 0.05, np.pi - 0.05, u)
        # strands leaving the parting bow outward before turning back
        bw = bow * (1 - sstep(0.0, 0.75, u)) * (0.4 + 0.6 * f1 if split else 1.0)
        ph = lerp(phs[None], phe[None], t) + (bw[None] * np.sin(np.pi * np.minimum(t * 1.15, 1)) ** 0.8) * (1 - 0.3 * t)
        th = lerp(ths[None], spread, t)
        G = W.hit(W.S.c, D_(th, ph))
        G = W.lay(G, 2)
        k_ = (sstep(0.02, 0.3, t) * keep * sstep(0.8, 0.5, u)[None]) if keep else None
        G = W.feather(G, ramp, 0.003, keep=k_)
        # groove along the parting
        if split: G = W.embed(G, t, 0.10, 0.002, groove * (u < split + 0.03)[None])
        G[:, 0, 0] = -s * 0.004; G[:, -1, 0] = -s * 0.004
        G[0, u < split, 0] = -s * 0.004
        end = W.S.c + D_(th[-1], ph[-1]) * (W.skull(D_(th[-1], ph[-1])) + gather)[:, None]
        G = lerp(G, end, (sstep(0.7, 1.0, t) * 0.85)[..., None])
        if shape is not None: G = shape(s, u[None], t, G, W)
        p = W.sheet(G, sink=(0.002, 0.003), clumps=clumps, amp=amp, t01=(0.0, 0.85), side=(0.0, 0.0))
        W.comb(p, n, w, thick_, t=(0.12, 0.92), u=(0.08, 0.8), jit=(0.2, 0.1), cards=cards, rows=12, taper=(0.2, 1.0, 0.2), drift=0.02)
        patches.append(p); roots.append(W.S.c + pole * (W.skull(pole) + gather))
    return W, (roots[0] + roots[1]) / 2, patches


def tousled(fp, build, line=None, vol=0.012, seed=3, crown=(180, 60), rows=14, cols=64, swirl=0.0, n=70, w=0.013, th=0.0045, ln=0.45, wave=0.02, lift=0.006,
            ramp=10, keep=0.0, cards=0.3, clumps=22, amp=0.003, S=None, over=0.008):
    """Short, wavy hair over a sculpted mass, combed outward from the crown."""
    W = Sculpt(fp, line or hairline(front=40, temple=36, side=8, back=-42, burn=12), vol, seed, S); build(W.c, W)
    az = np.linspace(-180, 180, cols, endpoint=False); dst = W.root(az, -2)
    d0 = sdir(*crown)
    via = sdir(az - swirl, np.minimum(W.line(az) + 32, 80))
    src = norm(d0 + norm(via - d0 * (via @ d0)[:, None]) * 0.08)
    Dg = path3(src, via, dst, rows, 1.1); t = (np.linspace(0, 1, rows) ** 1.1)[:, None]
    G = W.lay(W.hit(W.S.c, Dg), 2, True)
    G = W.feather(G, ramp, 0.003, keep=(keep * (1 - sstep(0.8, 1.0, t)) * sstep(70, 30, A_(az))[None]) if keep else None)
    p = W.sheet(G, True, sink=(0.0, 0.002), clumps=clumps, amp=amp, t01=(0.3, 0.9))
    r = W.rng
    for i in range(n):
        u0 = (i * 0.618034) % 1; b = lerp(0.35, 1.0, ((i * 0.7548777) % 1) ** 0.6)
        a_ = max(0.03, b - ln * r.uniform(0.7, 1.3)); s = np.linspace(0, 1, 8)
        uu = u0 + r.uniform(-0.02, 0.02) * s + wave * np.sin(s * r.uniform(4, 7) + r.uniform(0, 6))
        P, N = p.at(uu, lerp(a_, b, s), th * 0.2 - th * 1.4 * (1 - sstep(0, 0.35, s)) + lift * r.uniform(0.2, 1.0) * s ** 2)
        if b > 0.9 and over: P = P + norm(P[-1] - P[-3]) * (over * r.random() * sstep(0.5, 1, s))[:, None]
        ww = w * r.uniform(0.8, 1.3)
        W.lock(P, N, ww, th * r.uniform(0.8, 1.2), (0.5, 1.0, 0.15), 6, (0.3, 1.0))
        if r.random() < cards: W.card(P[1:] + N[1:] * th * 1.2, N[1:], ww, cols=2)
    return W, p


# ====================================================================== guided masses
def guided(fp, build, guides, line=None, vol=0.014, seed=5, rows=22, cols=30, n=12, w=0.02, th=0.003, clumps=9, amp=0.003, cards=0.35,
           root_ramp=0.12, root_k=0.8, end_ramp=0.0, end_k=0.0, lip=0.012, sidelip=(0.012, 0.0), tuck=0.3, shape=None, S=None, lay=3, t01=(0.0, 0.85),
           comb=None, sink=(0.002, 0.003), over=0.0, W=None, close_back=True):
    """Parted hair laid over a sculpted mass along hand-placed guide strands.
    guides: list of strands for the left side, front to back; each a list of (az, h) keys where h>0 is
    arc length above the skull centre (0.1 = 57 degrees) and h<0 is depth below it."""
    if W is None: W = Sculpt(fp, line or soft_line(), vol, seed, S); build(W.c, W)
    K_ = np.array([curve(np.array([(a * 0.0016, h) for a, h in g], float), 30) for g in guides])
    Q = np.swapaxes(PchipInterpolator(np.linspace(0, 1, len(K_)), K_, axis=0)(np.linspace(0, 1, cols)), 0, 1)   # 30, cols, 2
    az, hh = Q[..., 0] / 0.0016, Q[..., 1]
    t = np.linspace(0, 1, rows)[:, None]; u = np.linspace(0, 1, cols)[None]
    patches = []
    for s in (1, -1):
        G = W.surf(s * az, hh); G = np.stack([resample(G[:, j], rows) for j in range(cols)], 1)
        if lay: G = W.lay(G, lay)
        if close_back: G[:, -1, 0] = -s * 0.004
        G[0, :, 0] = np.where(np.abs(G[0, :, 0]) < 0.012, -s * 0.004, G[0, :, 0])
        def down(G, k):
            O = np.stack([0 * G[..., 0], np.minimum(G[..., 1], W.S.c[1]), np.full(G.shape[:2], W.S.c[2])], -1)
            sk = W.S.c + norm(G - W.S.c) * (W.skull(G - W.S.c) - 0.003)[..., None]
            return lerp(G, sk, np.broadcast_to(k, G.shape[:2])[..., None])
        if root_k: G = down(G, (1 - sstep(0, root_ramp, t)) * root_k)
        if end_k: G = down(G, sstep(1 - end_ramp, 1, t) * end_k)
        if tuck: G = down(G, (1 - sstep(0, 0.12, u)) * (1 - sstep(0.1, tuck, t)) * 0.8)
        if shape is not None: G = shape(s, u, t, G, W)
        sl = (sidelip[0] * sstep(0.05, 0.35, t[:, 0]) + 0.001, sidelip[1])
        p = W.sheet(G, sink=sink, clumps=clumps, amp=amp, lip=lip, sidelip=sl, t01=t01, out=W.S.c + A(0, -0.02, 0), side=(0.002, 0))
        if n: W.comb(p, n, w, th, **{**dict(t=(0.10, 0.95), u=(0.04, 0.92), jit=(0.25, 0.1), cards=cards, rows=13, taper=(0.25, 1.0, 0.25), drift=0.03, over=over), **(comb or {})})
        patches.append(p)
    return W, patches


def framed(fp, build, line=None, vol=0.016, open_=60, drop=-0.075, gather=-0.065, rows=24, cols=32, n=12, w=0.02, th=0.0035,
           clumps=9, amp=0.0035, cards=0.35, seed=5, lip=0.016, pull=0.8, S=None, sweep_=25, shape=None, tuck=1.0, groove=0.2):
    """Centre-parted hair that falls in full curtains beside the face and is gathered at the nape.
    Returns (Wig, gather point, patches)."""
    W = Sculpt(fp, line or soft_line(), vol, seed, S); build(W.c, W)
    e0 = float(W.line(0)); patches = []
    d_g = sdir(180, math.degrees(math.atan2(gather, 0.1))); root = W.S.c + d_g * (W.skull(d_g) + 0.022)
    u = np.linspace(0, 1, cols)[None]; t = np.linspace(0, 1, rows)[:, None]
    for s in (1, -1):
        d0 = parting(s, u[0], e0, 45, 0.0)
        n1 = rows // 3 + 1
        azm = lerp(open_ - 8, 180, u[0] ** 0.9); d1 = sdir(s * azm, 12 + 0 * azm)
        via = norm(d0 + d1 + A(0, 0.3, 0) * (1 - u[0])[:, None] + A(s * 0.15, 0, -0.1))
        G1 = W.hit(W.S.c, path3(d0, via, d1, n1))
        n2 = rows - n1 + 1; t2 = np.linspace(0, 1, n2)[:, None]
        # strands descend beside the face, then turn back toward the nape
        hy = lerp(drop, gather - 0.015, sstep(0.3, 1.0, u)) + 0.02 * (1 - sstep(0.0, 0.2, u))
        hh = lerp(W.h_of(12.0), hy, np.sin(np.minimum(t2 * 1.3, 1) * np.pi / 2))
        a_end = lerp(open_ + sweep_ + 30, 180, u ** 0.9)
        az2 = lerp(azm[None], a_end, t2 ** 2.2) + (10 * sstep(0, 0.4, t2)) * (1 - u)
        G2 = W.surf(s * np.minimum(az2, 180), hh)
        # gather the ends into the tie
        k = sstep(0.4, 1.0, t2) * pull * (1 - 0.0 * u)
        ang = lerp(np.pi * 0.9, 0.0, u[0])
        tgt = root + np.stack([s * np.sin(ang) * 0.024, np.cos(ang) * 0.022, 0 * ang], 1)
        G2 = lerp(G2, tgt[None], (k ** 1.2)[..., None])
        G2 = G2 + norm((G2 - W.S.c) * A(1, 0, 1)) * (0.02 * np.sin(np.pi * k))[..., None]
        G = np.concatenate([G1, G2[1:]]); G = np.stack([resample(G[:, j], rows) for j in range(cols)], 1)
        G = ring_fix(G, 3, False)
        G = W.embed(G, t, 0.10, 0.0, groove)
        az_, el_ = sang(G - W.S.c); above = sstep(-18, 2, el_ - W.line(az_)) * (1 - sstep(0.3, 0.5, t)) * (1 - sstep(0.1, 0.3, u))
        G = W.embed(G, u + 0 * t, 0.14, 0.003, tuck * above)
        G = push_out(fp.h.clay, G.reshape(-1, 3), np.where((t + 0 * u).ravel() > 0.4, 0.006, -0.01), 3).reshape(G.shape); G = ring_fix(G, 2, False)
        G[0, :, 0] -= s * 0.008; G[1, :, 0] -= s * 0.003; G[:, -1, 0] = -s * 0.006
        if shape is not None: G = shape(s, u, t, G, W)
        p = W.sheet(G, sink=(0.0, 0.0), clumps=clumps, amp=amp, sidelip=(lip * (0.2 + 0.8 * (1 - above[:, 0])), 0.0), side=(0.003, 0), out=W.S.c + A(0, -0.03, 0), t01=(0, 0.9))
        W.comb(p, n, w, th, t=(0.08, 0.95), u=(0.03, 0.95), jit=(0.3, 0.1), cards=cards, rows=14, taper=(0.25, 1.0, 0.3), drift=0.03)
        patches.append(p)
    dome(W, 0.010, 20)
    return W, root, patches


def dome(W, off=0.008, el0=30):
    """Fill under the crown so partings never open onto the scalp."""
    az = np.linspace(-180, 180, 24, endpoint=False)[None]; t = np.linspace(0, 1, 7)[:, None]
    e = np.maximum(W.line(az) + 8, el0); D = sdir(az + 0 * t, lerp(e, 88, t))
    return W.sheet(W.S.c + D * (W.skull(D) + off * sstep(0, 0.3, t) - 0.002)[..., None], True, sink=(0, 0), clumps=12, amp=0.001, t01=(0.1, 0.3))


def undercap(W, a0=60, lo=-0.07, hi=10, off=0.006, rows=8, cols=24):
    """A dark inner layer behind hanging hair, so the scalp never shows through."""
    az = np.linspace(a0, 360 - a0, cols)[None]; t = np.linspace(0, 1, rows)[:, None]
    h = lerp(W.h_of(hi), lo, t) + 0 * az
    O, D = W.spine(az + 0 * t, h)
    r = W.fp.h.clay.cast(O.reshape(-1, 3), D.reshape(-1, 3), 0.4, mode=2).reshape(h.shape)
    r = np.maximum.accumulate(r, 0) + off - 0.012 * sstep(0.6, 1, t)
    return W.sheet(O + D * r[..., None], sink=(0.004, 0.0), clumps=8, amp=0.001, t01=(0.05, 0.1), side=(0.004, 0.004))


def bouffant(fp, secs, line=None, vol=0.010, seed=2, rows=22, cols=56, twist=25, n=22, w=0.02, th=0.003, clumps=22, amp=0.002, blend=0.04, extra=None, S=None, ramp=0.16, pole=None):
    """Hair swept up into a tall lofted mass. secs: loft rows (y, rx, rzf, rzb, cz)."""
    W = Wig(fp, line or soft_line(40, 32, 12, -40), vol, seed, S)
    mass = Clay(); mass.ref(proxy(fp, vol), 0, k=0); mass.loft(secs, k=blend)
    if extra: extra(mass)
    W.mass = mass
    secs = sorted(secs); ytop = secs[-1][0]; ztop = secs[-1][4]
    pole = A(0, ytop - (ytop - 0.05) * 0.45, ztop) if pole is None else A(pole)
    az = np.linspace(-180, 180, cols, endpoint=False); t = np.linspace(0, 1, rows)[:, None]
    e0 = W.line(az)
    # climb the spine first, then fan over the dome
    k1 = sstep(0.0, 0.7, t)
    O = lerp(W.S.c, pole, k1)[:, None] * np.ones((1, cols, 1))
    el = lerp(e0[None], 88, t ** 1.6)
    Dg = sdir(az[None] + twist * t ** 1.3, el)
    h = mass.cast(O.reshape(-1, 3), Dg.reshape(-1, 3), 0.6, mode=2).reshape(rows, cols); h[h < 0] = 0.05
    h = gaussian_filter(h, (0.8, 1.2), mode=('nearest', 'wrap'))
    G = O + Dg * h[..., None]
    G = np.stack([resample(G[:, j], rows) for j in range(cols)], 1)
    d = norm(G - W.S.c); sk = W.S.c + d * (W.skull(d) - 0.003)[..., None]
    G = lerp(sk, G, (sstep(0, ramp, t) ** 0.7)[..., None])
    p = W.sheet(G, True, sink=(0.002, 0.0), clumps=clumps, amp=amp, t01=(0, 0.8), out=lerp(W.S.c, pole, 0.5))
    if n: W.comb(p, n, w, th, t=(0.04, 0.97), jit=(0.15, 0.1), drift=0.01, rows=12, cards=0.35, taper=(0.4, 1.0, 0.4))
    return W, p


def knot(c, axis, r, h=0.8, turns=1.0, seed=1, rows=16, cols=28, clumps=10, amp=0.0015, W=None):
    """A smooth twisted bun of hair sitting at c, bulging along axis."""
    axis = norm(axis); R = frame(axis); c = A(c)
    t = np.linspace(0, 1, rows)[:, None]; a = np.linspace(0, 2 * np.pi, cols, endpoint=False)[None] + t * turns * np.pi
    pol = lerp(2.2, 0.06, t)
    q = np.stack([np.cos(a) * np.sin(pol) * r, np.sin(a) * np.sin(pol) * r, np.cos(pol) * r * h + 0 * a], -1)
    own = W is None
    if own:
        W = Wig.__new__(Wig); W.rng = np.random.default_rng(seed); W.shells = []; W.locks = []; W.cards = []; W.extra = []
    W.sheet(c + q @ R.T, True, sink=(0, 0), clumps=clumps, amp=amp, t01=(0.35, 0.75), out=c)
    return W.mesh() if own else W


def fluff(fp, line, vol=0.022, a0=64, top=30, seed=6, n=60, w=0.013, th=0.006, back=14, rows=10, cols=48):
    """Soft, rounded fringe around a bald crown, brushed back over the ears."""
    W = Wig(fp, line, vol, seed)
    az = np.linspace(a0, 360 - a0, cols); e0 = W.line(az); aa = A_(az)
    end = sstep(0, 30, np.minimum(az - a0, 360 - a0 - az))
    et = lerp(e0 + 4, top + 8 * sstep(100, 170, aa), end ** 0.6)
    t = np.linspace(0, 1, rows)[:, None]; sgn = np.sign(180 - az)
    el = lerp(et[None], e0[None] - 3, t)
    Dg = sdir(az[None] + sgn * back * t * end[None] * sstep(180, 140, aa)[None], el)
    prof = np.sin(np.pi * np.clip(t, 0, 1) ** 1.3) ** 0.9
    G = W.env(Dg, prof * end[None] ** 0.8 * (1 + 0.5 * gauss(aa - 105, 30))[None], -0.001)
    p = W.sheet(G, sink=(0.004, 0.004), clumps=18, amp=0.003, side=(0.003, 0.003), t01=(0.1, 0.9))
    r = W.rng
    for i in range(n):
        u0 = lerp(0.05, 0.95, (i + r.random()) / n); a = r.uniform(0.0, 0.45); b = min(1.0, a + r.uniform(0.5, 0.8))
        s = np.linspace(0, 1, 7); d = 1 if u0 < 0.5 else -1
        P, N = p.at(u0 + d * 0.04 * s, lerp(a, b, s), th * 0.3 - th * 1.2 * (1 - sstep(0, 0.4, s)) + 0.004 * r.random() * s ** 2)
        P = P + norm(P[-1] - P[-3]) * (0.008 * r.random() * sstep(0.6, 1, s))[:, None]
        W.lock(P, N, w * r.uniform(0.8, 1.3), th, (0.5, 1.0, 0.2), 6, (0.3, 1.0))
        if i % 2: W.card(P + N * th * 1.3, N, w, cols=2)
    return W, p
