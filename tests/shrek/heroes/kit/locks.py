"""Groomed hair for the sculpted heads.

A style is a set of flow sheets: grids of guide curves running from root to tip over the outside of the hair.
`Locks` fills them with layered clumps of strands, a shell underneath and single hairs on top, shades them by how
deeply they lie in the mass, and writes one mesh for heroes/shared/hair.js."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from sdf import *
from geo import *
from figure import merge

# Tiles of hair.webp, each a quarter of the width: u across, v from root to tip.
TILES = {'dense': 0, 'clump': 1, 'wisp': 2, 'shell': 3}
TW, TH = 512, 1024


def build_atlas(out):
    """r: brightness, g: strand identity, b: depth, a: coverage."""
    from PIL import Image, ImageDraw
    SS = 2; rng = np.random.default_rng(7); W, H = TW * SS, TH * SS
    res = np.zeros((TH, TW * 4, 4))
    for name, ti in TILES.items():
        ims = [Image.new('L', (W, H), v) for v in (128, 128, 0, 0)]; dr = [ImageDraw.Draw(i) for i in ims]
        t = np.linspace(0, 1, 40)
        def strand(x, y0, y1, w0, w1, lum, ident, dep, alpha=1.0, wrap=False):
            ys = (y0 + (y1 - y0) * t) * H; xs = x * W
            for off in ((-W, 0, W) if wrap else (0,)):
                for i in range(len(t) - 1):
                    q = t[i]; w = max(1, int(round((w0 + (w1 - w0) * q) * SS)))
                    seg = [(xs[i] + off, ys[i]), (xs[i + 1] + off, ys[i + 1])]
                    a = alpha * (1 - 0.7 * sstep(0.75, 1, q)) * (0.3 + 0.7 * sstep(0, 0.08, q)) if not wrap else 1
                    l = lum * (0.95 + 0.05 * math.sin(q * 4 + ident * 20))
                    for d, v in zip(dr, (l, ident, dep, a)): d.line(seg, fill=int(np.clip(v, 0, 1) * 255), width=w)
        def wave(a, f=1.5): return a * np.sin(t * f * TAU + rng.uniform(0, 6)) * (0.3 + t)
        if name == 'shell':
            dr[3].rectangle([0, 0, W, H], fill=255); dr[0].rectangle([0, 0, W, H], fill=70); dr[2].rectangle([0, 0, W, H], fill=40)
            n = 700
            for i in range(n):
                x0 = rng.random(); ph = rng.uniform(0, 6); k = rng.integers(1, 3)
                x = x0 + 0.012 * np.sin(t * TAU * k + ph) + 0.02 * np.sin(x0 * TAU * 5 + t * TAU)
                strand(x, -0.01, 1.01, 3.0, 3.0, 0.35 + 0.4 * (i / n) * rng.uniform(0.75, 1.15), rng.random(), i / n, wrap=True)
        else:
            n, spread, pull, ncl, wd = dict(dense=(1100, 0.46, 0.3, 7, 3.6), clump=(520, 0.42, 0.7, 4, 3.4), wisp=(70, 0.4, 0.3, 3, 2.6))[name]
            cl = np.linspace(0.5 - spread * 0.7, 0.5 + spread * 0.7, ncl) + rng.normal(0, 0.02, ncl)
            cw = [wave(0.02) for _ in cl]
            for i in range(n):
                x0 = 0.5 + ((rng.uniform(-1, 1) * 0.6 + rng.uniform(-1, 1) * 0.4 + rng.uniform(-0.3, 0.3)) if name == 'dense' else np.clip(rng.normal(0, 0.5), -1, 1)) * spread
                x0 = float(np.clip(x0, 0.04, 0.96))
                c = np.abs(cl - x0).argmin(); k = pull * rng.uniform(0.6, 1.1)
                x = x0 + (cl[c] - x0) * k * t ** 1.3 + cw[c] + wave(0.003 if name != 'wisp' else 0.025, rng.uniform(0.5, 1.2))
                x = 0.5 + (x - 0.5) * (1 - (0.25 if name == 'clump' else 0.08) * t ** 2)
                y0 = rng.uniform(0, 0.12 if name != 'dense' else 0.05); y1 = rng.uniform(0.72 if name != 'wisp' else 0.6, 1.0)
                d = i / n
                strand(np.clip(x, 0.02, 0.98), y0, y1, wd * rng.uniform(0.8, 1.3), wd * 0.35, 0.3 + 0.5 * d ** 0.8 * rng.uniform(0.75, 1.2), rng.random(), d)
        ch = [np.asarray(i.resize((TW, TH), Image.BOX), float) / 255 for i in ims]
        on = ch[3] > 0.3
        _, (iy, ix) = ndimage.distance_transform_edt(~on, return_indices=True)
        for j in range(3): ch[j] = ch[j][iy, ix]
        res[:, ti * TW:(ti + 1) * TW] = np.stack(ch, -1)
    Image.fromarray((res * 255).astype(np.uint8)).save(out, quality=80, exact=True, method=5)


def tile_uv(tile, u, v):
    i = TILES[tile]; return np.stack([(i + 0.012 + np.asarray(u) * 0.976) / 4, 0.004 + np.asarray(v) * 0.992], -1)


def oct_enc(T):
    T = T / (np.abs(T).sum(1, keepdims=True) + 1e-12); e = T[:, :2].copy()
    lo = T[:, 2] < 0; s = np.where(e >= 0, 1.0, -1.0)
    e[lo] = ((1 - np.abs(e[:, ::-1])) * s)[lo]
    return e * 0.5 + 0.5


# ------------------------------------------------------------------ curves
def curves(K, n):
    """Catmull-Rom through key points K[m, c, 3], resampled evenly to n points each."""
    K = np.asarray(K, float); P = np.concatenate([2 * K[:, :1] - K[:, 1:2], K, 2 * K[:, -1:] - K[:, -2:-1]], 1)
    u = np.linspace(0, 1, 10, endpoint=False)[None, None, :, None]
    p0, p1, p2, p3 = (P[:, i:P.shape[1] - 3 + i, None] for i in range(4))
    C = 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3)
    C = np.concatenate([C.reshape(len(K), -1, 3), K[:, -1:]], 1)
    return even(C, n)


def even(C, n):
    L = np.concatenate([np.zeros((len(C), 1)), np.cumsum(np.linalg.norm(np.diff(C, axis=1), axis=2), 1)], 1)
    out = np.empty((len(C), n, 3)); t = np.linspace(0, 1, n)
    for i in range(len(C)):
        for j in range(3): out[i, :, j] = np.interp(t * L[i, -1], L[i], C[i, :, j])
    return out


def relax(C, it=4, a=0.5, pin=(True, False)):
    C = C.copy()
    for _ in range(it):
        S = C.copy(); S[:, 1:-1] = C[:, 1:-1] * (1 - a) + (C[:, :-2] + C[:, 2:]) * a / 2
        if not pin[0]: S[:, 0] = C[:, 0] * (1 - a / 2) + C[:, 1] * a / 2
        if not pin[1]: S[:, -1] = C[:, -1] * (1 - a / 2) + C[:, -2] * a / 2
        C = S
    return C


def clear(C, sc, gap, it=3, start=1):
    """Keep curves at least `gap` (scalar or [m, k]) outside sculpt sc."""
    m, k, _ = C.shape; g = np.broadcast_to(np.asarray(gap, float), (m, k)).ravel().copy()
    g = g.reshape(m, k).copy(); g[:, :start] = -1; g = g.ravel(); X = C.reshape(-1, 3).copy()
    for _ in range(it):
        d = sc.d(X); need = g - d; i = (need > 0) & (g > -0.5)
        if not i.any(): break
        X[i] += sc.n(X[i], 0.004) * need[i, None]
    return X.reshape(m, k, 3)


class Flow:
    """A sheet of guide curves G[m, k, 3] over the outside of the hair. `inner` gives the matching sheet beneath."""

    def __init__(self, G, inner=None, c=(0, 0, 0), closed=False, depth=0.015):
        self.G = np.asarray(G, float); self.closed = closed; self.c = A(c)
        self.N = unit(smooth_sheet(self.normals(self.G), 1.5, 1.5, closed))
        self.I = np.asarray(inner, float) if inner is not None else self.G - self.N * depth
        self.m, self.k = self.G.shape[:2]

    def normals(self, G):
        du = (np.roll(G, -1, 0) - np.roll(G, 1, 0)) if self.closed else np.gradient(G, axis=0)
        N = unit(np.cross(du, np.gradient(G, axis=1)))
        return -N if (N * (G - self.c)).sum() < 0 else N

    def at(self, u, t, d=0.0, what=None):
        """Points at u across (0..1), t along (0..1), d deep (0 outside, 1 inside)."""
        u, t, d = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float), np.asarray(d, float))
        x = (u % 1) * self.m if self.closed else np.clip(u, 0, 1) * (self.m - 1); y = np.clip(t, 0, 1) * (self.k - 1)
        i0 = np.minimum(x.astype(int), self.m - 1 if self.closed else self.m - 2); i1 = (i0 + 1) % self.m; fx = (x - i0)[..., None]
        j0 = np.minimum(y.astype(int), self.k - 2); fy = (y - j0)[..., None]
        f = lambda Q: (Q[i0, j0] * (1 - fy) + Q[i0, j0 + 1] * fy) * (1 - fx) + (Q[i1, j0] * (1 - fy) + Q[i1, j0 + 1] * fy) * fx
        if what == 'n': return unit(f(self.N))
        return mix(f(self.G), f(self.I), d[..., None])

    def flow(self, u, t): return unit(self.at(u, np.minimum(t, 0.97) + 0.03) - self.at(u, np.maximum(t, 0.03) - 0.03))

    def width(self, t=0.5):
        P = self.at(np.linspace(0, 1, 50), t); return np.linalg.norm(np.diff(P, axis=0), axis=1).sum()

    def length(self): return np.linalg.norm(np.diff(self.G, axis=1), axis=2).sum(1).mean()


# ------------------------------------------------------------------ shaping flows
def dome(c, R, D):
    """Points on an ellipsoid-like envelope. R: (rx, ry_top, ry_bot, rz_front, rz_back)."""
    rx, rt, rb, rf, rk = R; D = unit(D)
    ry = np.where(D[..., 1] > 0, rt, rb); rz = np.where(D[..., 2] > 0, rf, rk)
    r = 1 / np.sqrt((D[..., 0] / rx) ** 2 + (D[..., 1] / ry) ** 2 + (D[..., 2] / rz) ** 2)
    return A(c) + D * r[..., None]


def sph(az, el):
    """Direction for azimuth (0 front, +left) and elevation, in degrees."""
    a, e = np.radians(az), np.radians(el); a, e = np.broadcast_arrays(a, e)
    return np.stack([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)], -1)


def azel(D):
    D = unit(D); return np.degrees(np.arctan2(D[..., 0], D[..., 2])), np.degrees(np.arcsin(np.clip(D[..., 1], -1, 1)))


def on_scalp(sc, c, D, off=0.0, far=0.4):
    D = unit(np.asarray(D, float)); sh = D.shape; D = D.reshape(-1, 3)
    t = sc.ray(A(c) + D * far, -D, far); r = np.where(t < 0, 0.08, far - t)
    return (A(c) + D * (r + np.broadcast_to(off, sh[:-1]).ravel())[:, None]).reshape(sh)


def keyed(table, f):
    """Interpolate rows of key points. table: [(f, [(az, el, ...), ...]), ...] -> [len(f), keys, dims]."""
    fs = np.array([q[0] for q in table]); K = np.array([q[1] for q in table], float)
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(fs, K.reshape(len(fs), -1), axis=0)(np.clip(f, fs[0], fs[-1])).reshape((len(f),) + K.shape[1:])


def smooth_sheet(G, a=1.0, b=1.0, closed=False):
    return ndimage.gaussian_filter(G, (a, b, 0), mode=('wrap' if closed else 'nearest', 'nearest', 'nearest'))


def _strip_faces(n, k, a):
    i, j = np.meshgrid(np.arange(k - 1), np.arange(a - 1), indexing='ij'); b = (i * a + j).ravel()
    f = np.concatenate([np.stack([b, b + 1, b + a + 1], 1), np.stack([b, b + a + 1, b + a], 1)])
    return (f[None] + (np.arange(n) * k * a)[:, None, None]).reshape(-1, 3)


class Locks:
    def __init__(self, col, col2=None, tip=None, seed=0, c=(0, 0, 0), var=0.1):
        self.col, self.col2 = hexc(col), hexc(col2 or col); self.tip = hexc(tip) if tip else None
        self.rng = np.random.default_rng(seed); self.c = A(c); self.var = var
        self.shells, self.cards, self.hairs, self.hulls = [], [], [], []
        self.look = {}; self._ft = None; self.keep = 1.0

    def tone(self, n, lift=1.0):
        r = self.rng; return np.clip(mix(self.col, self.col2, r.random((n, 1))) * r.uniform(1 - self.var, 1 + self.var, (n, 1)) * lift, 0, 1)

    def _mesh(self, V, F, N, T, uv, kind, along, ident, alpha, col, ao):
        n = len(V); f = lambda x: np.broadcast_to(np.asarray(x, float), (n,)).copy()
        m = Mesh(V, F, n=N, tan=T, duv=uv, auto=np.zeros(n), mat=f(kind), sss=f(along), mask=f(ident), slot=np.round(f(alpha).clip(0, 1) * 255), col=np.clip(col, 0, 1), ao=f(ao))
        return m

    # ---- pieces
    def shell(self, F, d=0.6, m=None, k=None, span=(0.0, 1.0), tile=0.06, ao=0.6, lift=0.8, fade=(0.08, 0.0), sides=0.0):
        """Opaque layer under the clumps."""
        m = m or min(F.m, 48); k = k or min(F.k, 20)
        u, t = np.meshgrid(np.linspace(0, 1, m), np.linspace(*span, k), indexing='ij')
        P = F.at(u, t, d); N = F.at(u, t, what='n'); T = unit(np.gradient(P, axis=1))
        W = F.width(); L = F.length()
        uv = np.stack([u * max(1, round(W / tile)), t * L / (tile * 3)], -1)
        q = (t - span[0]) / (span[1] - span[0])
        al = np.ones_like(q)
        if fade[0]: al *= sstep(0, fade[0], q)
        if fade[1]: al *= sstep(1, 1 - fade[1], q)
        s0, s1 = (sides, sides) if np.isscalar(sides) else sides
        if s0: al *= sstep(0, s0, u)
        if s1: al *= sstep(0, s1, 1 - u)
        r = lambda x: x.reshape(-1, x.shape[-1]) if x.ndim == 3 else x.ravel()
        col = np.tile(self.col * lift, (m * k, 1))
        me = self._mesh(r(P), _strip_faces(1, m, k), r(N), r(T), r(uv), 1, r(t), 0.5, r(al), col, r(ao * np.ones_like(t)))
        me.meta['grid'] = (1, m, k); self.shells.append(me); return me

    def hull(self, F, d=0.0, m=16, k=14, span=(0.06, 0.98), u=(0.03, 0.97)):
        """Smooth cover written only to depth."""
        uu, t = np.meshgrid(np.linspace(*u, m), np.linspace(*span, k), indexing='ij')
        P = F.at(uu, t, d); me = Mesh(P.reshape(-1, 3), _strip_faces(1, m, k), n=F.at(uu, t, what='n').reshape(-1, 3)); me.paint(self.col)
        self.hulls.append(me); return me

    def solid(self, me, ao=None, lift=0.9, tile=0.05):
        """Any swept mesh with 'duv' (u around, v along) as shell."""
        uv = me['duv'] / [tile, tile * 3]
        T = self._tan(me)
        o = self._mesh(me.v, me.f, me.n, T, uv, 1, me.get('t', 0.5), 0.5, 1.0, me.get('col', self.col) * lift, me.get('ao', 0.8) if ao is None else ao)
        o.w = me.w; self.shells.append(o); return o

    @staticmethod
    def _tan(me):
        f, v, uv = me.f, me.v, me['duv']; e1, e2 = v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]; d1, d2 = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]
        det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)
        B = (e2 * d1[:, :1] - e1 * d1[:, :1]) / det[:, None]; acc = np.zeros_like(v)
        for i in range(3): np.add.at(acc, f[:, i], unit(B))
        return unit(acc + 1e-9)

    def clumps(self, C, N, w, tile='clump', across=3, cup=0.25, taper=(0.6, 1.0, 0.5), col=None, ao=1.0, alpha=1.0, along=None, twist=0.0, lift=1.0, v=(0, 1), shade=None, sink=0.0):
        """Ribbons of strands along C[n, k, 3] facing N. w: half width."""
        n, k, _ = C.shape; r = self.rng; t = np.linspace(0, 1, k)
        T = unit(np.gradient(C, axis=1)); X = unit(np.cross(N, T)); Nn = np.cross(T, X)
        if twist:
            a = (r.uniform(-1, 1, (n, 1)) * twist)[..., None]; X, Nn = X * np.cos(a) + Nn * np.sin(a), Nn * np.cos(a) - X * np.sin(a)
        w = np.broadcast_to(np.asarray(w, float).reshape(-1, 1) if np.ndim(w) == 1 else np.asarray(w, float), (n, k)) * np.interp(t, np.linspace(0, 1, len(taper)), taper)
        s = np.linspace(-1, 1, across)
        P = C[:, :, None] + X[:, :, None] * (s[None, None, :, None] * w[..., None, None]) - Nn[:, :, None] * (cup * s ** 2)[None, None, :, None] * w[..., None, None]
        tiles = [tile] if isinstance(tile, str) else tile
        pick = np.array([TILES[tiles[i]] for i in r.integers(0, len(tiles), n)])
        flip = r.random(n) < 0.5
        uu = np.where(flip[:, None], -s, s) * 0.5 + 0.5
        vv = v[0] + (v[1] - v[0]) * t
        uv = np.stack([np.broadcast_to(((pick[:, None] + 0.012 + uu * 0.976) / 4)[:, None], (n, k, across)), np.broadcast_to((0.004 + vv * 0.992)[None, :, None], (n, k, across))], -1)
        rep = lambda x: np.repeat(np.broadcast_to(x, (n, k) + x.shape[2:])[:, :, None], across, 2).reshape((n * k * across,) + x.shape[2:])
        sh = N if shade is None else shade
        S3 = unit(sh[:, :, None] + X[:, :, None] * (s * cup * 0.3)[None, None, :, None])
        c = self.tone(n, lift) if col is None else np.broadcast_to(col, (n, 3))
        al = np.broadcast_to(t if along is None else along, (n, k))
        cc = np.broadcast_to(c[:, None], (n, k, 3))
        if self.tip is not None: cc = mix(cc, self.tip, (sstep(0.3, 1, al) * 0.5)[..., None])
        me = self._mesh(P.reshape(-1, 3), _strip_faces(n, k, across), S3.reshape(-1, 3), rep(T if self._ft is None else self._ft), uv.reshape(-1, 2), 0, rep(al), rep(np.broadcast_to(r.random((n, 1)), (n, k))),
                        rep(np.broadcast_to(alpha, (n, k))), rep(cc), rep(np.broadcast_to(ao, (n, k))))
        me.meta['grid'] = (n, k, across); me.meta['keep'] = self.keep * (0.3 if tiles == ['wisp'] else 1.0)
        self.cards.append(me); return me

    def strands(self, C, N, w=0.0004, col=None, ao=1.0, alpha=1.0, along=None, lift=1.1):
        """Single hairs, widened toward the camera when drawn."""
        n, k, _ = C.shape; r = self.rng; t = np.linspace(0, 1, k); T = unit(np.gradient(C, axis=1))
        w = np.broadcast_to(np.asarray(w, float).reshape(-1, 1), (n, k)) * (1 - 0.7 * t) * (0.4 + 0.6 * sstep(0, 0.1, t))
        rep = lambda x: np.repeat(np.broadcast_to(x, (n, k) + np.shape(x)[2:])[:, :, None], 2, 2).reshape((n * k * 2,) + np.shape(x)[2:])
        uv = np.stack([w[..., None] * np.array([-1.0, 1.0]), np.broadcast_to(t[None, :, None], (n, k, 2))], -1)
        c = self.tone(n, lift) if col is None else col
        me = self._mesh(rep(C), _strip_faces(n, k, 2), rep(N), rep(T), uv.reshape(-1, 2), 2, rep(np.broadcast_to(t if along is None else along, (n, k))), rep(np.broadcast_to(r.random((n, 1)), (n, k))),
                        rep(np.broadcast_to(alpha, (n, k))), rep(np.broadcast_to(c[:, None], (n, k, 3))), rep(np.broadcast_to(ao, (n, k))))
        me.meta['grid'] = (n, k, 2); self.hairs.append(me); return me

    # ---- filling a flow
    def sample(self, F, n, k=12, span=(0, 1), jit=(0.05, 0.1), d=(0.0, 0.3), u=(0, 1), drift=0.0, wave=0.0, wf=2.0, rise=0.0, root=0.3, out=0.0, gather=0.0, groups=0):
        """Guide curves scattered through a flow. gather pulls neighbours into `groups` clumps toward their tips."""
        r = self.rng; t = np.linspace(0, 1, k)
        u0 = u[0] + (np.arange(n) + r.random(n)) / n * (u[1] - u[0])
        a = span[0] + r.uniform(0, jit[0], (n, 1)); b = span[1] - r.uniform(0, jit[1], (n, 1))
        T = a + (b - a) * t
        U = u0[:, None] + drift * r.uniform(-1, 1, (n, 1)) * t
        if gather and groups:
            g = u[0] + (np.floor((u0 - u[0]) / (u[1] - u[0]) * groups) + 0.5) / groups * (u[1] - u[0])
            U = U + (g - u0)[:, None] * gather * t ** 1.2
        if wave: U = U + wave * np.sin(t * wf * TAU + r.uniform(0, 6, (n, 1))) * sstep(0, 0.3, t)
        D = r.uniform(*d, (n, 1)) + root * (1 - sstep(0, 0.2, t)) - rise * r.uniform(0.3, 1, (n, 1)) * t ** 1.5
        C = F.at(U, T, D); N = F.at(U, T, what='n')
        if out:
            e = unit(C[:, -1] - C[:, -2]); L = np.linalg.norm(np.diff(C, axis=1), axis=2).sum(1)
            C = C + e[:, None] * (out * L * r.uniform(0.4, 1.2, n))[:, None, None] * (t ** 3)[None, :, None]
        self._u = U
        return C, N, T, D

    def fill(self, F, n, w, tile='clump', ao=(1.0, 0.5), **kw):
        ck = {q: kw.pop(q) for q in ('across', 'cup', 'taper', 'alpha', 'twist', 'lift', 'v', 'col') if q in kw}
        C, N, T, D = self.sample(F, n, **kw); U = self._u
        occ = mix(ao[0], ao[1], np.clip(D, 0, 1)) * (0.75 + 0.25 * sstep(0, 0.25, T))
        self._ft = F.flow(U, T)
        try: return self.clumps(C, N, w * self.rng.uniform(0.75, 1.25, n), tile, ao=occ, along=T, **ck)
        finally: self._ft = None

    def fuzz(self, F, n, w=0.00035, **kw):
        ck = {q: kw.pop(q) for q in ('alpha', 'lift', 'col') if q in kw}
        kw = {'k': 10, 'd': (-0.05, 0.1), 'rise': 0.3, 'jit': (0.2, 0.3), 'drift': 0.05, 'wave': 0.01, **kw}
        C, N, T, D = self.sample(F, n, **kw)
        return self.strands(C, N, w * self.rng.uniform(0.7, 1.3, n), along=T, **ck)

    def occlude(self, occ, dist=0.05, strength=0.6, floor=0.3):
        """Darken clumps hidden under others or close to the head. occ: meshes that block light."""
        from mask import mesh_ao
        O = join([Mesh(o.v, o.f) for o in occ])
        for m in self.cards + self.shells:
            step = max(1, len(m) // 4000); i = np.arange(0, len(m), step)
            a = mesh_ao(m.v[i], m['n'][i], O, dist, 12)
            if step > 1: a = a[cKDTree(m.v[i]).query(m.v)[1]]
            m.a['ao'] = np.clip(m['ao'] * (1 - (1 - a) * strength), floor, 1)

    def absorb(self, other):
        for k in ('shells', 'cards', 'hairs', 'hulls'): getattr(self, k).extend(getattr(other, k))
        return self

    def levels(self, shares=(0.5, 0.2)):
        """Lower levels of detail: every shell stays, clumps thin out and lose segments."""
        out = []; rng = np.random.default_rng(11); group = self.shells + self.cards
        pick = [rng.random(m.meta['grid'][0]) if 'grid' in m.meta else None for m in group]
        for li, sh in enumerate(shares):
            F, off = [], 0
            for m, pk in zip(group, pick):
                g = m.meta.get('grid'); solid = m['mat'][0] == 1
                if g is None:
                    if solid or li == 0: F.append(m.f + off)
                else:
                    n, k, a = g; step = 2 if (li and k > 6) or (not solid and k > 8) else 1
                    if solid and li == 0: step = 1
                    rows = np.unique(np.append(np.arange(0, k, step), k - 1))
                    cols = np.arange(a) if solid or li == 0 or a < 3 else np.array([0, a - 1])
                    if solid and li and a > 8: cols = np.unique(np.append(np.arange(0, a, 2), a - 1))
                    ids = np.arange(n) if solid else np.where(pk < sh * m.meta.get('keep', 1.0))[0]
                    if len(ids):
                        V = (ids[:, None, None] * k * a + rows[None, :, None] * a + cols[None, None, :]) + off
                        p, q, r, s = V[:, :-1, :-1].ravel(), V[:, :-1, 1:].ravel(), V[:, 1:, 1:].ravel(), V[:, 1:, :-1].ravel()
                        F.append(np.concatenate([np.stack([p, q, r], 1), np.stack([p, r, s], 1)]))
                off += len(m)
            out.append(np.concatenate(F))
        return out

    def fit(self, at, s, sc):
        """Present this groom the way costume code expects: .S, .scalp, .on, .c, .goal."""
        from hero import HeadSpace
        from hair import Scalp
        S = HeadSpace.__new__(HeadSpace); S.s, S.at, S.sc = s, A(at), sc
        self.S = S; self.scalp = Scalp(sc, self.c); return self

    # ---- output
    def meshes(self, at=(0, 0, 0), s=1.0, weigh=None):
        """(main mesh, single hairs) in model space."""
        out = []
        for group in (self.shells + self.cards, self.hairs):
            if not group: out.append(None); continue
            m = join(group)
            if weigh: weigh(m)
            elif not m.w: m.bind('head')
            m.tf(None, at, s)
            if group is self.hairs: m.a['duv'] = m['duv'] * [s, 1]
            m.a['uv1'] = oct_enc(m['tan'])
            out.append(merge([m]))
        return out

    def sway(self, M, at, s, spots, max=0.006, hz=3.5, gain=0.8, name='sway'):
        """Let parts of the mass lag behind the head. spots: [(centre, radii, amount)] in head space. Returns weigh."""
        at = A(at); bones = []
        for i, (c, r, amt) in enumerate(spots):
            b = M.jiggle(f'{name}{i}', 'head', A(c) * s + at, max=max * s, hz=hz * (1 + 0.07 * i), gain=gain)
            bones.append((b, A(c), A(r), amt))
        def weigh(m):
            m.bind('head')
            for b, c, r, amt in bones: m.blend(b, np.exp(-(((m.v - c) / r) ** 2).sum(1)) * amt)
        return weigh

    def add(self, M, at=(0, 0, 0), s=1.0, weigh=None, name='hair', tag=None, **kw):
        a, b = self.meshes(at, s, weigh)
        extra = dict(tag=tag) if tag else {}
        if a is not None: M.add(a, 'hair', name, lods=(0.5, 0.25), levels=self.levels(), double=True, **extra, **kw)
        if b is not None: M.add(b, 'hair', name + '_strands', lods=(), near=True, double=True, noshadow=True, min=3, fine=True, **extra)
        if self.hulls:
            h = join(self.hulls)
            if weigh: weigh(h)
            elif not h.w: h.bind('head')
            M.add(merge([h.tf(None, at, s)]), 'hull', name + '_hull', lods=(), near=True, double=True, **extra)
        M.meta.setdefault('hair', {}).update(self.look)
        return a


def plaited(L, C, r, lobes=None, taper=0.6, tuft=0.08, up=(0, 0, -1), n=1.0, per=6):
    """A three-strand plait along C, each lock a solid core wrapped in clumps. Returns (tie centre, direction, radius)."""
    rng = L.rng
    C = resample(spline(A(C), per=10), 160); tot = np.linalg.norm(np.diff(C, axis=0), axis=1).sum()
    lobes = lobes or max(4, int(tot / (r * 2.3)))
    _, X, Y = frames(C, up)
    def at(s):
        i = np.clip(np.asarray(s, float), 0, 1) * 159; j = np.minimum(i.astype(int), 158); f = (i - j)[..., None]
        return [Q[j] * (1 - f) + Q[j + 1] * f for Q in (C, X, Y)]
    body = 1 - tuft / tot if tuft else 1.0
    rad = lambda s: r * (1 - (1 - taper) * s / body) * (0.8 + 0.2 * sstep(0, 0.08, s)) * (1 - 0.35 * sstep(body - 0.06, body, s))
    K = lobes * 8; s = np.linspace(0, body, K); c, x, y = at(s); rr = rad(s)
    for q in range(3):
        ph = s / body * lobes * TAU * 0.5 + q * TAU / 3
        P = c + x * (np.sin(ph) * rr * 0.6)[:, None] + y * (np.sin(2 * ph) * rr * 0.32)[:, None]
        P = ndimage.gaussian_filter1d(P, 1.2, axis=0, mode='nearest')
        bulge = 1 + 0.14 * np.cos(2 * ph)
        ra, rb = rr * 0.56 * bulge, rr * 0.44 * bulge
        depth = 0.6 + 0.4 * (0.5 + 0.5 * np.sin(2 * ph))
        seg = 10; m = sweep(P, ra * 0.92, seg, up=y, ry=rb * 0.92, caps=(0.5, 0.5))
        m.a['ao'] = np.concatenate([np.repeat(depth, seg), [0.6, 0.6]]); m.a['t'] = np.full(len(m), 0.6)
        m.a['col'] = np.tile(mix(L.col, L.col2, q / 3), (len(m), 1))
        L.solid(m, lift=0.95, tile=r * 1.6)
        T_, X_, Y_ = frames(P, y)
        # clumps riding round each lock
        cnt = int(lobes * per * n); k = 7
        i0 = rng.integers(0, K - 14, cnt); ln = rng.integers(10, 15, cnt)
        idx = np.minimum((i0[:, None] + np.linspace(0, 1, k)[None] * ln[:, None]).round().astype(int), K - 1)
        th = rng.uniform(-0.5, math.pi + 0.5, (cnt, 1)) + rng.uniform(-0.25, 0.25, (cnt, 1)) * np.linspace(0, 1, k)
        cs, sn = np.cos(th)[..., None], np.sin(th)[..., None]
        N = unit(X_[idx] * cs / ra[idx][..., None] + Y_[idx] * sn / rb[idx][..., None])
        lift = (0.9 + 0.1 * np.sin(np.pi * np.linspace(0, 1, k)))[None, :, None]
        Q = P[idx] + (X_[idx] * cs * ra[idx][..., None] + Y_[idx] * sn * rb[idx][..., None]) * lift
        L.clumps(Q, N, (rr[idx] * 0.3), ['clump', 'dense'], across=2, taper=(0.4, 1, 0.4), ao=depth[idx], along=0.6, v=(0.1, 0.9))
        sel = np.arange(0, cnt, 4)
        L.strands(Q[sel] + N[sel] * (rr[idx[sel]] * 0.12)[..., None], N[sel], r * 0.006, along=0.6, alpha=0.8)
    c0, x0, y0 = (v[0] for v in at([body])); d = unit(C[-1] - c0); rt = r * taper
    if tuft:
        t = np.linspace(0, 1, 10)
        core = sweep(c0 + np.outer(t * tuft * 0.85, d), rt * np.interp(t, [0, 0.3, 1], [0.6, 0.85, 0.1]), 10)
        core.a['ao'] = np.full(len(core), 0.6); core.a['t'] = np.full(len(core), 0.8); L.solid(core, lift=0.8, tile=r)
        cnt = int(50 * n); a = rng.uniform(0, TAU, cnt); o = np.outer(np.cos(a), x0) + np.outer(np.sin(a), y0)
        ln = tuft * rng.uniform(0.7, 1.15, cnt); sp = rt * rng.uniform(0.5, 1.25, cnt)
        prof = np.interp(t, [0, 0.35, 1], [0.45, 1.0, 0.75])
        Q = c0 + d * (ln[:, None] * t)[..., None] + o[:, None] * (sp[:, None] * prof)[..., None]
        N = np.broadcast_to(o[:, None], Q.shape).copy()
        L.clumps(Q, N, rt * rng.uniform(0.3, 0.45, cnt), ['clump', 'dense', 'wisp'], across=2, taper=(0.6, 1, 0.7), ao=(0.6 + 0.4 * sp / (rt * 1.25))[:, None] * np.ones(10), along=0.8, twist=0.4)
    return c0, d, rt


if __name__ == '__main__':
    from model import GAME
    o = os.path.join(GAME, 'assets/heroes/hair.webp'); build_atlas(o); print(os.path.getsize(o) // 1024, 'KiB')
