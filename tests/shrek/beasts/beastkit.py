"""Shared tools for creatures: shells and straps fitted round a body axis, tufts of hair, and baking."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../heroes/kit'))
from figure import *
from quad import Quad
from scipy import ndimage
from scipy.spatial import cKDTree
from bake import Atlas, unwrap, line_dist
from cards import card, tile_uv
import face as facelib


class Axis:
    """A path through a body, neck or limb. Surfaces are sampled round it: s 0..1 along, angle 0 on the `up` side,
    positive toward +X (the creature's left)."""

    def __init__(self, sc, pts, up=(0, 1, 0), far=1.0, n=80):
        self.sc, self.far = sc, far
        P = A(pts); self.C = resample(spline(P, per=10) if len(P) > 2 else P, n)
        self.T = unit(np.gradient(self.C, axis=0))
        X = np.cross(A(up), self.T); self.X = unit(X); self.U = np.cross(self.T, self.X)
        self.L = np.linalg.norm(np.diff(self.C, axis=0), axis=1).sum()

    def at(self, s):
        i = np.clip(np.asarray(s, float), 0, 1) * (len(self.C) - 1); j = np.minimum(i.astype(int), len(self.C) - 2); f = (i - j)[..., None]
        g = lambda Q: Q[j] * (1 - f) + Q[j + 1] * f
        return g(self.C), unit(g(self.T)), unit(g(self.X)), unit(g(self.U))

    def dir(self, s, a):
        C, T, X, U = self.at(s); a = np.asarray(a, float)[..., None]
        return C, np.cos(a) * U + np.sin(a) * X

    def radius(self, s, a, inside=True):
        C, D = self.dir(s, a); C, D = np.broadcast_arrays(C, D)
        if inside:
            r = self.sc.ray(C, D, self.far, 1); return np.where(r <= 0, self.far * 0.2, r)
        r = self.sc.ray(C + D * self.far, -D, self.far); return np.where(r < 0, self.far * 0.2, self.far - r)

    def point(self, s, a, off=0.0):
        C, D = self.dir(s, a); r = self.radius(s, a)
        return C + D * (r + off)[..., None], D

    def patch(self, s0, s1, a0, a1, rows=10, cols=16, off=0.01, soft=1.0, closed=False, shape=None, inside=True):
        """Grid G[rows, cols, 3] over the surface. s0, s1, a0, a1 may be functions of the other parameter (0..1)."""
        t = np.linspace(0, 1, rows); u = np.arange(cols) / cols if closed else np.linspace(0, 1, cols)
        TT, UU = np.meshgrid(t, u, indexing='ij'); f = lambda v, x: v(x) if callable(v) else v
        S = mix(f(s0, UU), f(s1, UU), TT); Aa = mix(f(a0, TT), f(a1, TT), UU)
        R = self.radius(S, Aa, inside)
        if soft: R = np.maximum(ndimage.gaussian_filter(R, soft, mode=('nearest', 'wrap' if closed else 'nearest')), R * 0.97)
        o = off(TT, UU) if callable(off) else off
        R = R + o + (shape(TT, UU) if shape else 0)
        C, D = self.dir(S, Aa)
        return C + D * R[..., None]


def sheet_mesh(G, c, closed=False, col='#808080', mat='cloth'):
    """Outward-facing mesh from a grid, with 't' along rows and 'g' along columns."""
    G = np.asarray(G, float); m = grid(G, close_u=closed)
    c = np.asarray(c, float)
    if c.ndim == 2:
        _, i = cKDTree(c).query(m.centers()); c = c[i]
    m.outward(c); m.paint(col, mat)
    R, K = G.shape[:2]; m.a['g'] = np.tile(np.arange(K) / (K if closed else K - 1), R)
    m.meta['grid'] = G
    return m


def slab(m, th, inner=None, rim=True):
    """Thicken an open sheet inward."""
    return m.solid(th, rim=rim, inner=inner)


def strap(C, N, w, col, mat='leather', th=0.006, closed=False, n=None):
    """A flat strap lying on a surface along C."""
    C, N = A(C), unit(A(N))
    if n: Q = resample(np.concatenate([C, N], 1), n, closed); C, N = Q[:, :3], unit(Q[:, 3:])
    if closed: C = np.concatenate([C, C[:1]]); N = np.concatenate([N, N[:1]])
    return band_on(None, C, N, w, col, mat, th)


def on_skin(sc, pts, off=0.005, n=24, closed=False, it=4):
    """A smooth path over a sculpt through control points."""
    C = spline(A(pts), n=n, closed=closed)
    for _ in range(it):
        C = sc.proj(C, off, it=10)
        if closed: C = 0.5 * C + 0.25 * (np.roll(C, 1, 0) + np.roll(C, -1, 0))
        else: C[1:-1] = 0.5 * C[1:-1] + 0.25 * (C[:-2] + C[2:])
    C = sc.proj(C, off, it=10)
    return C, sc.n(C, sc.U * 0.01)


def ring_strap(ax, s, w, col, mat='leather', off=0.004, th=0.006, n=32, tilt=0.0):
    a = np.arange(n) / n * TAU
    C, D = ax.point(s + tilt * np.cos(a) / ax.L, a, off)
    return strap(C, D, w, col, mat, th, closed=True)


def weigh_like(m, src, k=6, smooth_it=0):
    m.w = {}; m.transfer(src, k, what=('w',))
    if smooth_it and m.w:
        keys = list(m.w); W = smooth(np.stack([m.w[q] for q in keys], 1), m.adj(), smooth_it, 0.5); m.w = {q: W[:, i] for i, q in enumerate(keys)}
    return m


def rigid_like(m, src, at=None):
    q = Mesh(A(at if at is not None else m.v.mean(0))[None], np.zeros((0, 3), int)); q.transfer(src, 4, what=('w',))
    return m.bind({b: float(w[0]) for b, w in q.w.items() if w[0] > 0.01})


def only_bones(src, names):
    """A copy of src weighted to the given bones alone, for tack that must not follow the legs."""
    o = Mesh(src.v, src.f); W = {b: src.w[b] for b in names if b in src.w}
    tot = sum(W.values()); keep = tot > 0.3
    idx = np.where(keep)[0]; o = Mesh(src.v[idx], np.zeros((0, 3), int)); o.w = {b: w[idx] / tot[idx] for b, w in W.items()}
    return o


def tufts(paths, w, col, col2=None, tile='lock', up=None, rows=6, taper=(0.7, 1.0, 0.4), seed=0, var=0.15, ao=(0.6, 1.0), across=2, tip=None, cup=0.0):
    """Strand cards along a list of paths."""
    rng = np.random.default_rng(seed); out = []; c1 = hexc(col); c2 = hexc(col2) if col2 is not None else c1
    t = np.linspace(0, 1, rows); prof = np.interp(t, [0, 0.3, 1], taper)
    for i, P in enumerate(paths):
        P = A(P); C = resample(spline(P, per=6), rows) if len(P) > 2 else np.linspace(P[0], P[1], rows)
        n = up[i] if up is not None and np.ndim(up) >= 2 else (up if up is not None else (1, 0, 0))
        cc = np.clip(mix(c1, c2, rng.random()) * rng.uniform(1 - var, 1 + var), 0, 1)
        ww = (w[i] if np.ndim(w) else w) * rng.uniform(0.8, 1.2)
        out.append(card(C, ww * prof, n, tile, cc, across=across, ao=ao, tip=tip, cup=cup, u=(0, 1) if rng.random() < 0.5 else (1, 0)))
    return join(out)


def flower(c, nrm, r, col, mid='#e0a020', petals=6, seed=0):
    """A small blossom facing nrm."""
    rng = np.random.default_rng(seed); parts = [ball((0, 0, r * 0.12), (r * 0.3, r * 0.3, r * 0.2), 8, 4).paint(mid, 'plain')]
    for i in range(petals):
        a = i / petals * TAU + rng.uniform(-0.1, 0.1); d = A([math.cos(a), math.sin(a), 0])
        C = np.array([d * r * 0.15, d * r * 0.55 + [0, 0, r * 0.12], d * r + [0, 0, r * 0.28]])
        p = sweep(C, [r * 0.15, r * (1.6 / petals + 0.1), r * 0.12], 4, up=(0, 0, 1), ry=r * 0.06, caps=(False, 0.5)).paint(hexc(col) * rng.uniform(0.9, 1.05), 'plain')
        p.a['ao'] = 0.6 + 0.4 * p['t']; parts.append(p)
    return join(parts).tf(look(nrm), c)


def leaf(c, d, nrm, L, col='#4a7a2a'):
    d = unit(d); C = np.array([A(c), A(c) + d * L * 0.4, A(c) + d * L * 0.75 - A(nrm) * L * 0.1, A(c) + d * L - A(nrm) * L * 0.25])
    return sweep(C, [L * 0.05, L * 0.24, L * 0.18, L * 0.02], 4, up=nrm, ry=L * 0.03, caps=(False, 0.5)).paint(col, 'plain')


# ------------------------------------------------------------------ baking a creature's skin
SKIN_ATTRS = ('ft', 'fa', 'fu', 'de', 'dm', 'iseye', 'ismouth', 'lip', 'headw')


def bake_face(atlas, M, F, body, paint, face_density=2.0, body_density=1.0, extra_attrs=()):
    """After split_face: give the face part and the body baked textures. Returns the new body mesh.
    `paint(T)` sees the fields in SKIN_ATTRS."""
    H = F.H; sk = H.skin
    src = Mesh(sk.v, sk.f); src.a = dict(ft=sk['ft'], fa=sk['fa'], fu=sk['fu'], de=np.minimum(H.de, H.size), dm=np.minimum(F.dm, H.size),
                                         iseye=(sk['feat'] == 1) * 1.0, ismouth=(sk['feat'] == 2) * 1.0, lip=sk.get('lip', 0.0), headw=sk.w.get('head', np.zeros(len(sk))))
    for k in extra_attrs: src.a[k] = sk[k]
    tree = cKDTree(sk.v); attrs = SKIN_ATTRS + tuple(extra_attrs)
    def prep(m, den, name):
        d, i = tree.query(m.v)
        for k in attrs: m.a[k] = src.a[k][i]
        return atlas.add(unwrap(m), paint, den, attrs, name)
    part = next(p for p in M.parts if p['name'] == 'face')
    fm = part['mesh']; d, _ = tree.query(fm.v); on = d < 1e-6
    isf = on[fm.f].all(1)
    skin, rest = fm.sub(isf), fm.sub(~isf)
    skin = prep(skin, face_density, 'face'); body = prep(body, body_density, 'body')
    return skin, rest, body


def finish_bake(atlas, M, base, skin, rest, **kw):
    M.meta['atlas'] = atlas.bake(base, **kw)
    part = next(p for p in M.parts if p['name'] == 'face'); part['mesh'] = merge([skin, rest])


def robust_head(*a, margin, **kw):
    """Build a Head, widening the chart margin if the first layout crosses itself."""
    err = None
    for k in (1.0, 1.2, 0.85, 1.4, 0.7, 1.7):
        try: return Head(*a, margin=margin * k, **kw)
        except (RuntimeError, StopIteration, IndexError, ValueError) as e: err = e
    raise err


def bare_teeth(F, up=0.25, down=0.18, reach=1.0, span=(0.45, 0.95), deep=(0.2, 0.6)):
    """Replace the lip-raising shapes with broad ones that uncover a long row of teeth. Call before F.build()."""
    H, u = F.H, F.u; a = np.clip(F.fa, 0, 1)
    prof = np.where(F.ismouth, 1 - sstep(span[0], span[1], a), 1 - sstep(0.6 * u, 1.6 * u, np.linalg.norm(F.Vm - H.lm['mouth'], axis=1)))
    fall_u = (1 - sstep(0.15 * u, 1.3 * u * reach, H.du)) * (1 - F.lower); fall_l = (1 - sstep(0.15 * u, 0.9 * u * reach, H.dl)) * F.lower
    inner = np.where(F.inner, 1 - sstep(deep[0], deep[1], -F.ft), 1.0)
    wu = np.where(F.inner, F.uplip * inner, fall_u * H.rimfade) * prof; wl = np.where(F.inner, F.lolip * inner, fall_l * H.rimfade) * prof
    out = np.where(F.ismouth[:, None], F.out, F.Nm)
    Du = (F.upv * up + out * up * 0.1) * u * wu[:, None]; Dl = (-F.upv * down + out * down * 0.2) * u * wl[:, None]
    for s, sd in (('L', 1), ('R', -1)):
        F.custom['upperUp' + s] = (lambda sd: lambda F, K: F.soft(F.sided(Du, sd), 3))(sd)
    F.custom['lowerDown'] = lambda F, K: F.soft(F.sided(Dl, 0), 3)


def broad_smile(F, lift=0.22, back=0.15, out=0.08, r=1.3, name='smile'):
    """A smile that draws the whole side of a long mouth up and back without kinking the corner."""
    H, u = F.H, F.u; c = H.lm['corner']; ct = unit(H.seam3[-1] - H.seam3[-4]); ct = unit(ct - F.upv * (ct @ F.upv))
    a = np.clip(F.fa, 0, 1)
    w = facelib.gauss(F.Vm, c - ct * 0.3 * u, u * r)
    wl = sstep(0.15, 1.0, a)
    w = np.where(F.ismouth, mix(w, wl, F.lipness * 0.7), w)
    w = np.where(F.inner, wl * (1 - sstep(0.2, 0.7, -F.ft)), w * H.rimfade)
    D = w[:, None] * (F.upv * lift + ct * back + A([1, 0, 0]) * out) * u
    for s, sd in (('L', 1), ('R', -1)):
        F.custom[name + s] = (lambda sd: lambda F, K: smooth(F.sided(D, sd), H.adj, 6, 0.5))(sd)


def chompers(F, widths, h, inset, col='#f2e8cc', gum='#9a5050', drop=0.3, lower=0.8, lback=0.006, gap=0.06, depth=None, point=0.0, seed=1, jitter=0.05, clear=None, lift=0.0):
    """Teeth set just inside the lips, following the mouth seam. widths: per tooth from the centre, in metres."""
    H = F.H; up = H.mup; rng = np.random.default_rng(seed)
    S = H.seam3; sn = H.sn - np.outer(H.sn @ up, up); sn[0] = -H.inward; sn = unit(sn)
    for _ in range(4): sn[1:-1] = unit(sn[:-2] + sn[1:-1] * 2 + sn[2:])
    path = S - sn * inset; path[0] = S[0] + H.inward * inset; path[0, 0] = 0
    for _ in range(3): path[1:-1] = (path[:-2] + path[1:-1] * 2 + path[2:]) / 4
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    at = lambda d: np.array([np.interp(d, L, path[:, c]) for c in range(3)])
    clear = H.thick * 0.5 if clear is None else clear
    out = []
    for row in (1, -1):
        if row < 0 and not lower: continue
        k = 1.0 if row > 0 else lower; parts = []; d = 0.0; roots = []
        for i, w in enumerate(widths):
            c = d + w / 2; d += w
            if c > L[-1]: break
            p = at(c); t = at(min(c + w * 0.3, L[-1])) - at(max(c - w * 0.3, 0)); t = unit(t - up * (t @ up)); o = unit(np.cross(up, t))
            if o @ (p - H.bagc) < 0: o = -o
            hh = h * k * (1 + jitter * rng.uniform(-1, 1)) * (1 - 0.25 * (i / len(widths)) ** 2); dp = depth or w * 0.55
            base = p - o * (0 if row > 0 else lback)
            tip = base - up * row * h * (drop if row > 0 else drop * 0.4 - lift)
            root = tip + up * row * hh * 1.25
            ts = np.array([0, 0.45, 0.8, 0.95, 1.0]); C = root + (tip - root) * ts[:, None]
            prof = (1 - 0.15 * ts ** 8) * (1 - point * ts ** 1.5 * 0.92)
            sec = np.array([(math.cos(a), math.sin(a)) for a in (np.arange(10) + 0.5) / 10 * TAU])
            if not point: sec = np.sign(sec) * np.abs(sec) ** 0.5
            G = C[:, None] + t * (sec[None, :, :1] * w * (1 - gap) * 0.5 * prof[:, None, None]) + o * (sec[None, :, 1:] * dp * 0.5 * (prof * (1 - 0.4 * ts))[:, None, None])
            m = grid(G, close_u=True, cap1=True).outward(C.mean(0)).paint(col, 'teeth')
            # light the faces as if they looked outward, so teeth read inside a shadowed mouth
            m.a['n'] = unit(m.n * 0.8 + o * 0.4 + up * 0.15)
            side = np.concatenate([np.tile(np.abs(sec[:, 0]), len(ts)), [0]])
            m.a['ao'] = (0.7 + 0.3 * sstep(0.3, 0.8, m['t'])) * (1 - 0.35 * (i / len(widths)) ** 1.5) * (1 - 0.35 * sstep(0.7, 1.0, side))
            m.tint(hexc(col) * [0.92, 0.84, 0.7], (1 - m['t']) * 0.6)
            # keep the tooth whole: slide it inward until it clears the skin
            for _ in range(6):
                if H.sc.d(m.v).max() < -clear: break
                m.v -= o * h * 0.06
            m.v[:, 0] = np.maximum(m.v[:, 0], 0)
            parts.append(m); roots.append(m.v.mean(0) + up * row * hh * 0.4 - o * dp * 0.2)
        R = np.array([[0, *roots[0][1:]], *roots])
        g = sweep(R, h * 0.3, 6, up=up, caps=(False, True)).paint(gum, 'mouth'); g['ao'] = 0.7; parts.append(g)
        mm = join(parts)
        out.append(F.ride(mm.both(), 0.0 if row > 0 else 1.0))
    return out
