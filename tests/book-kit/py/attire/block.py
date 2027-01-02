"""Tailoring blocks: implicit volumes that describe the cut of a garment around any body,
and the shells extracted from them."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import *
from .field import SDF, Rays, sample_surface
from .form import Tube, wrap, TAU, hull_radius


def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k): return -smin(-a, -b, k)


def curve(spec, x, default=0.0):
    """spec: number, callable, or [(x, y), ...] piecewise-linear."""
    if spec is None: return np.zeros_like(np.asarray(x, float)) + default
    if callable(spec): return spec(x)
    if np.isscalar(spec): return np.zeros_like(np.asarray(x, float)) + spec
    a = np.asarray(spec, float); return np.interp(x, a[:, 0], a[:, 1])


class Block:
    """A signed distance volume on the form's grid."""
    def __init__(self, F, G=None, ref=None):
        self.F = F; self.ref = ref or F.sdf
        self.G = np.full(self.ref.G.shape, 1.0, np.float32) if G is None else np.asarray(G, np.float32).copy()
        self.X, self.Y, self.Z = [a.astype(np.float32) for a in self.ref.grid()]

    @property
    def sdf(self): return self.ref.like(self.G)
    def copy(self): return Block(self.F, self.G, self.ref)
    def add(self, G, k=0.0): self.G = smin(self.G, np.asarray(G.G if isinstance(G, (Block, SDF)) else G, np.float32), k).astype(np.float32); return self
    def sub(self, G, k=0.0): self.G = smax(self.G, -np.asarray(G.G if isinstance(G, (Block, SDF)) else G, np.float32), k).astype(np.float32); return self
    def clip(self, G, k=0.0): self.G = smax(self.G, np.asarray(G.G if isinstance(G, (Block, SDF)) else G, np.float32), k).astype(np.float32); return self
    def grow(self, r): self.G = self.G - np.float32(r); return self
    def blur(self, s): self.G = ndimage.gaussian_filter(self.G, s / self.ref.h); return self

    # ---- primitives, each returns a grid
    def _box(self, lo, hi, pad=0.08):
        o, h = self.ref.o, self.ref.h; n = np.array(self.G.shape)
        a = np.clip(np.floor((np.asarray(lo) - pad - o) / h).astype(int), 0, n); b = np.clip(np.ceil((np.asarray(hi) + pad - o) / h).astype(int) + 1, 0, n)
        return tuple(slice(i, j) for i, j in zip(a, b))

    def _local(self, lo, hi, fn, pad=0.1):
        out = np.full(self.G.shape, 1.0, np.float32); sl = self._box(lo, hi, pad)
        out[sl] = fn(self.X[sl[0]], self.Y[:, sl[1]], self.Z[:, :, sl[2]]); return out

    def cone(self, p, q, r0, r1, flat=1.0, fdir=(0, 0, 1.0)):
        """Round cone from p to q. flat<1 squashes the section along fdir."""
        p, q = np.asarray(p, float), np.asarray(q, float); d = q - p; L2 = d @ d; ax = d / np.sqrt(L2)
        fd = norm(np.asarray(fdir, float) - ax * (ax @ fdir)); R = max(r0, r1) / min(flat, 1)
        def fn(X, Y, Z):
            x, y, z = X - p[0], Y - p[1], Z - p[2]
            u = np.clip((x * d[0] + y * d[1] + z * d[2]) / L2, 0, 1)
            x, y, z = x - u * d[0], y - u * d[1], z - u * d[2]
            if flat != 1.0:
                c = (x * fd[0] + y * fd[1] + z * fd[2]) * (1 / flat - 1); x, y, z = x + c * fd[0], y + c * fd[1], z + c * fd[2]
            return (np.sqrt(x * x + y * y + z * z) - (r0 + (r1 - r0) * u)) * min(flat, 1)
        return self._local(np.minimum(p, q) - R, np.maximum(p, q) + R, fn)

    def ellipsoid(self, c, r):
        c, r = np.asarray(c, float), np.asarray(r, float)
        def fn(X, Y, Z):
            x, y, z = (X - c[0]) / r[0], (Y - c[1]) / r[1], (Z - c[2]) / r[2]
            k0 = np.sqrt(x * x + y * y + z * z); k1 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2) + 1e-9
            return k0 * (k0 - 1) / k1
        return self._local(c - r, c + r, fn)

    def tube(self, tb, t0=None, t1=None, off=0.0):
        """Volume of a vertical Tube (torso-like)."""
        t0 = tb.t[0] if t0 is None else t0; t1 = tb.t[-1] if t1 is None else t1
        zc = tb.C[0, 2]; xc = tb.C[0, 0]
        th = np.arctan2(self.X[:, 0, :] - xc, self.Z[0, 0, :] - zc); rad = np.hypot(self.X[:, 0, :] - xc, self.Z[0, 0, :] - zc)
        gi = (th / TAU % 1) * tb.n; Rw = np.concatenate([tb.R, tb.R[:, :1]], 1)
        ys = self.Y[0, :, 0]; out = np.empty(self.G.shape, np.float32)
        i0 = np.floor(gi).astype(int); fr = gi - i0
        for j, y in enumerate(ys):
            f = np.interp(y, tb.t, np.arange(len(tb.t))); a = min(int(f), len(tb.t) - 2); row = Rw[a] * (1 - (f - a)) + Rw[a + 1] * (f - a)
            out[:, j, :] = rad - (row[i0] * (1 - fr) + row[i0 + 1] * fr) - off
        return np.maximum(out, np.maximum(t0 - self.Y, self.Y - t1))

    def limb(self, name, t0, t1, radius, n=8, flat=1.0, shift=None):
        """Chain of cones along a limb. radius: curve over t, or callable t->r."""
        tb = self.F.limb(name); ts = np.linspace(t0, t1, n); C = tb.centre(ts); r = curve(radius, ts)
        if shift is not None: C = C + shift(ts)
        out = np.full(self.G.shape, 1.0, np.float32)
        for i in range(n - 1): out = np.minimum(out, self.cone(C[i], C[i + 1], r[i], r[i + 1], flat))
        return out

    def mesh(self, iso=0.0):
        G_ = self.G.copy()
        for ax in range(3):
            for i in (0, -1):
                sl = [slice(None)] * 3; sl[ax] = i; G_[tuple(sl)] = np.maximum(G_[tuple(sl)], 0.01)
        return self.ref.like(G_).mesh(iso)


# ------------------------------------------------------------------ the tailor's dummy
def dummy(F):
    """Smoothed body without hands or head detail: what cloth actually rests on."""
    def make():
        keep = (F.part['handL'] + F.part['handR']) < 0.5
        return F._cut_sdf(keep).close(0.025 * F.s).blur(0.006)
    return F.memo('dummy', lambda: cached(f'dummy2_{F.key}', make))


def torso_dummy(F):
    return F.memo('tdummy', lambda: cached(f'tdummy2_{F.key}', lambda: F.sdf_core.close(0.03 * F.s).blur(0.008)))


def limb_radius(F, name):
    """Mean radius of a limb as a function of t."""
    tb = F.limb(name); m = ndimage.gaussian_filter1d(tb.R.mean(1), 1.5, mode='nearest')
    return lambda t: np.interp(t, tb.t, m)


def limb_outer(F, name):
    tb = F.limb(name); m = np.percentile(tb.R, 85, axis=1)
    return lambda t: np.interp(t, tb.t, m)


def coords(F, P):
    """Anatomical coordinates of points in the fitting pose."""
    P = np.asarray(P, float); C = dict(x=P[:, 0], y=P[:, 1], z=P[:, 2], ax=np.abs(P[:, 0]))
    C['yr'] = F.yref(P[:, 1]); C['th'] = F.theta(P)
    for k in ('ta', 'aa', 'da', 'tl', 'al', 'dl'): C[k] = np.zeros(len(P))
    for s, g in (('L', 1), ('R', -1)):
        m = (P[:, 0] * g) >= 0
        if not m.any(): continue
        for kind, c in (('arm', 'a'), ('leg', 'l')):
            t, a = F.limb_t(kind + s, P[m]); tb = F.limb(kind + s)
            C['t' + c][m] = t; C['a' + c][m] = a; C['d' + c][m] = np.linalg.norm(P[m] - tb.centre(t), axis=1)
    # how much a point belongs to the arm: beyond the armhole plane
    C['arm'] = armness(F, P)
    C['leg'] = ss(F.L['crotch'][1] + 0.06 * F.s, F.L['crotch'][1] - 0.04 * F.s, P[:, 1]) * (C['arm'] < 0.5)
    return C


def shoulder_point(F):
    """Where a set-in sleeve meets the body on the left: (x of the seam, height of the shoulder top there)."""
    def make():
        sh = F.J['uaL']; s = F.s
        cw = float(F.torso.r(sh[1] - 0.17 * s, np.pi / 2))
        x = float(np.clip(max(sh[0] + 0.004 * s, cw + 0.012 * s), sh[0] - 0.01 * s, sh[0] + 0.03 * s))
        _, t, q = F.rays.hit(np.array([[x, sh[1] + 0.3, sh[2]]]), [0, -1, 0])
        return x, (q[0, 1] if t[0] >= 0 else sh[1] + 0.05 * s)
    return F.memo('shpt', make)


def armhole_plane(F, drop=0.0):
    """Plane of the armhole seam on the left side: point and outward normal."""
    sh = F.J['uaL']; s = F.s; x, _ = shoulder_point(F)
    return np.array([x + drop, sh[1] - 0.04 * s, sh[2]]), norm([1, 0.08, 0])


def arm_side(F, P, drop=0.0):
    c, n = armhole_plane(F, drop); Q = np.array(P, float); Q[..., 0] = np.abs(Q[..., 0])
    return (Q - c) @ n


def scye(F, P, drop=0.0):
    """> 0 on the sleeve side of the armhole. The seam drops from the shoulder point, curves in a little
    over the chest and turns under the armpit along the crease between arm and flank."""
    sh = F.J['uaL']; s = F.s; x0, y0 = shoulder_point(F)
    P = np.asarray(P, float); ax = np.abs(P[..., 0]); y = P[..., 1]; dz = P[..., 2] - sh[2]
    cw = F.memo('cw', lambda: float(F.torso.r(sh[1] - 0.17 * s, np.pi / 2)))
    # depth below the shoulder point, 0 at the top and 1 at the armpit
    t = np.clip((y0 - y) / (y0 - (sh[1] - 0.12 * s)), 0, 1.2)
    bow = 0.005 * s * np.sin(np.pi * np.minimum(t, 1)) * np.clip(0.6 + dz / (0.1 * s), 0.3, 1.0)
    xs = lerp(x0, max(x0, cw + 0.03 * s), t) - bow + drop
    f = ax - xs
    # bisector between the hanging direction and the arm
    d = norm(F.J['faL'] - sh); bis = norm(d + np.array([0, -1.0, 0]))
    nb = np.array([-bis[1], bis[0], 0.0])
    if nb @ d < 0: nb = -nb
    c = sh + np.array([0.0, 0.0, 0])
    g = (ax - c[0]) * nb[0] + (y - c[1]) * nb[1]
    return smin(f, g, 0.03 * s)


def armness(F, P):
    return ss(-0.03 * F.s, 0.03 * F.s, scye(F, P))


def leg_dummy(F):
    """Pelvis and legs with the crotch smoothed over, as cloth sees them."""
    def make():
        D = torso_dummy(F); X, Y, Z = D.grid(); s = F.s; cy = F.L['crotch'][1]
        heavy = ndimage.gaussian_filter(D.G, 0.025 * s / D.h)
        w = np.exp(-((Y - cy - 0.03 * s) / (0.10 * s)) ** 2) * np.exp(-(X / (0.08 * s)) ** 2)
        G_ = D.G * (1 - w) + heavy * w
        # cloth spans the cleft of the seat
        br = D.close(0.06 * s).G
        w2 = np.exp(-((Y - cy - 0.06 * s) / (0.07 * s)) ** 2) * np.exp(-(X / (0.07 * s)) ** 2) * ss(F.J['thL'][2], F.J['thL'][2] - 0.05 * s, Z)
        return D.like((G_ * (1 - w2) + np.minimum(br, G_) * w2).astype(np.float32))
    return F.memo('ldummy', lambda: cached(f'ldummy3_{F.key}', make))


def limb_offset(F, name):
    """Offset from the bone axis to the centre of the flesh, as a function of t."""
    tb = F.limb(name); n = tb.n
    df = (tb.R[:, 0] - tb.R[:, n // 2]) / 2; ds = (tb.R[:, n // 4] - tb.R[:, 3 * n // 4]) / 2
    O = ndimage.gaussian_filter1d(tb.F * df[:, None] + tb.S * ds[:, None], 3, axis=0, mode='nearest')
    return lambda t: np.stack([np.interp(t, tb.t, O[:, i]) for i in range(3)], -1)


def soft_dummy(F, arms=True):
    """Heavily smoothed torso that hides muscle and bone detail, joined to the arms."""
    def make():
        s = F.s; T_ = torso_dummy(F); X, Y, Z = T_.grid()
        sh = F.J['uaL'][1]
        heavy = T_.close(0.06 * s).G
        # bridge the spine and hollows of the trunk only; the neck and shoulders keep their line
        wh = (ss(sh - 0.04 * s, sh - 0.14 * s, Y) * np.ones_like(X)).astype(np.float32)
        soft = ndimage.gaussian_filter(T_.G * (1 - wh) + heavy * wh, 0.022 * s / T_.h) - 0.004 * s
        # near the neck keep the true shape
        w = ss(F.nk['c'][1] + 0.0, F.nk['c'][1] - 0.06 * s, Y) * np.ones_like(X)
        w = np.maximum(w * 1.0, 0) * ss(F.L['crotch'][1] - 0.1, F.L['crotch'][1], Y)
        core = (T_.G * (1 - w) + np.minimum(soft, T_.G + 0.006) * w).astype(np.float32)
        if not arms: return T_.like(core)
        A = F._cut_sdf((F.part['armL'] + F.part['armR']) > 0.3).close(0.02 * s).blur(0.01)
        return T_.like(smin(core, A.G, 0.03 * s))
    k = 'soft5%d' % arms
    return F.memo(k, lambda: cached(f'{k}_{F.key}', make))
