"""Sculpted heads with clean, animation-ready topology.

A head is authored in its own space: the eye line at y = 0, the face toward +Z, about 0.23 from chin to crown.
`Mask` wraps a quad grid round a sculpt and fills the eye and mouth openings with concentric loops: lids that ride
on the eyeballs, rolled lips and a mouth cavity shaped round the dental arch. Every vertex keeps its place on those
loops, which the rig (perform.py) and the painter (complexion.py) work from. The grid layout follows the one the
Shrek 2 cast shared."""
from sdf import *
from geo import *
import math, numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree

X_, Y_, Z_ = np.eye(3)


def over(base, o=None, **kw):
    r = dict(base)
    for k, v in {**(o or {}), **kw}.items(): r[k] = over(r[k], v) if isinstance(v, dict) and isinstance(r.get(k), dict) else v
    return r


def pchip(keys, x):
    k = np.array(keys, float); return PchipInterpolator(k[:, 0], k[:, 1:], axis=0)(np.clip(x, k[0, 0], k[-1, 0]))


def curve(P, n): return resample(spline(A(P), per=12), n)


def harmonic(m, fixed, val, M=None):
    """Fill free vertices smoothly from the pinned ones."""
    M = m.adj() if M is None else M
    L = (sparse.diags(np.asarray(M.sum(1)).ravel()) - M).tocsr()
    fixed = np.asarray(fixed, bool); val = np.array(val, float); free = ~fixed
    if free.any():
        Lf = (L[free][:, free] + sparse.eye(int(free.sum())) * 1e-9).tocsc(); b = -L[free][:, fixed] @ val[fixed]
        s = spsolve(Lf, b); val[free] = s.reshape(val[free].shape)
    return val


def fall(P, c, r):
    """Smooth falloff, 1 at c and 0 at r."""
    q = (np.asarray(P) - np.asarray(c, float)) / np.asarray(r, float); t = np.clip(1 - np.sqrt((q * q).sum(-1)), 0, 1)
    return t * t * (3 - 2 * t)


def swing_x(P, c, ang):
    """Rotate about the X axis through c; positive angles drop the front."""
    q = P - c; co, si = np.cos(ang), np.sin(ang)
    return c + np.stack([q[:, 0], q[:, 1] * co - q[:, 2] * si, q[:, 1] * si + q[:, 2] * co], 1)


def strip_f(a, b, closed=True):
    """Quads between two equal loops."""
    a, b = np.asarray(a), np.asarray(b)
    a1, b1 = (np.roll(a, -1), np.roll(b, -1)) if closed else (a[1:], b[1:])
    if not closed: a, b = a[:-1], b[:-1]
    return np.concatenate([np.stack([a, a1, b1], 1), np.stack([a, b1, b], 1)])


def quads(F):
    """Recover the quads behind pairs of triangles made by strip_f."""
    h = len(F) // 2; return np.stack([F[:h, 0], F[:h, 1], F[:h, 2], F[h:, 2]], 1)


def quad_adj(n, Q, F):
    """Adjacency along the edges of quads, so smoothing has no diagonal bias."""
    e = np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)] + [F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    M = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); M.data[:] = 1
    return M


def split_quads(V, Q):
    """Triangulate quads along their shorter diagonal."""
    a, b, c, d = Q.T; alt = np.linalg.norm(V[b] - V[d], axis=1) < np.linalg.norm(V[a] - V[c], axis=1)
    t1 = np.where(alt[:, None], np.stack([a, b, d], 1), np.stack([a, b, c], 1)); t2 = np.where(alt[:, None], np.stack([b, c, d], 1), np.stack([a, c, d], 1))
    return np.concatenate([t1, t2])


def fan_f(a, c): return np.stack([a, np.roll(a, -1), np.full(len(a), c)], 1)


# ------------------------------------------------------------------ sculpting helpers
class Clay(Sculpt):
    """A sculpt with the habits of a head sculptor."""

    def __init__(self, k=0.015, U=0.3): super().__init__(U, k)

    def z(self, x, y): return float(self.front(x, y)[2])

    def on(self, x, y, dz=0.0): return A([x, y, self.z(x, y) + dz])

    def side(self, y, z): return self.hit((self.U * 1.5, y, z), (-1, 0, 0), self.U * 3)

    def form(self, rows, e=2.2, eb=2.0, wide=0.5, top=None, bottom=None, n=240, soft=0.004, cell=0.003, dome=2.0, **kw):
        """Upright mass through rows (y, half width, front z, back z[, front squareness[, back squareness[, widest at 0 back..1 front]]]).
        top / bottom: (y, z) where the mass closes in a rounded end."""
        from scipy import ndimage
        from scipy.interpolate import CubicSpline
        dflt = [e, eb, wide]
        R = np.array([list(r) + dflt[len(r) - 4:] for r in rows], float); R = R[np.argsort(R[:, 0])]
        w, f, b, ef, eb_, wd = R[:, 1:].T; zc = b + (f - b) * wd
        V = np.stack([w, f - zc, zc - b, zc, ef, eb_], 1); Y = R[:, 0]
        # parameterise by arc length along the profile so rounded ends close smoothly
        def ext(V, Y, end, sg):
            y, z = end; last = V[-1] if sg > 0 else V[0]; prev = V[-2] if sg > 0 else V[1]; yl = Y[-1] if sg > 0 else Y[0]; yp = Y[-2] if sg > 0 else Y[1]
            h = abs(y - yl); add, ya = [], []
            for t in (0.35, 0.6, 0.8, 0.92, 0.98, 1.0):
                k = max(1 - t ** dome, 0) ** (1 / dome); slope = (last[:3] - prev[:3]) / abs(yl - yp)
                r = np.maximum(last[:3] + slope * h * t * 0.5, last[:3] * 0.3) * k
                add.append([*np.maximum(r, 0.0005), mix(last[3], z, t), *last[4:]]); ya.append(yl + sg * h * t)
            add, ya = np.array(add), np.array(ya)
            return (np.vstack([V, add]), np.concatenate([Y, ya])) if sg > 0 else (np.vstack([add[::-1], V]), np.concatenate([ya[::-1], Y]))
        if top is not None: V, Y = ext(V, Y, top, 1)
        if bottom is not None: V, Y = ext(V, Y, bottom, -1)
        s = np.concatenate([[0], np.cumsum(np.sqrt(np.diff(Y) ** 2 + (np.diff(V[:, :3], axis=0) ** 2).mean(1)))])
        S = CubicSpline(s, V, axis=0)(np.linspace(0, s[-1], 600)); Sy = np.maximum.accumulate(CubicSpline(s, Y)(np.linspace(0, s[-1], 600)))
        ys = np.linspace(Y[0], Y[-1], n); Q = np.stack([np.interp(ys, Sy, S[:, i]) for i in range(6)], 1)
        dy = ys[1] - ys[0]
        if soft: Q[:, :4] = ndimage.gaussian_filter1d(Q[:, :4], soft / dy, axis=0, mode='nearest')
        if top is not None or bottom is not None:
            # keep the ends closed after smoothing
            for i, on_ in ((0, bottom), (-1, top)):
                if on_ is not None: Q[i, :3] = 0.0005
        Q[:, :3] = np.maximum(Q[:, :3], 0.0005)
        # sample the field of the stack on a grid: distance in each slice, corrected for the lean of the wall
        h = cell; pad = max(0.05, (kw.get('k') or self.k) * 1.3)
        w, zf, zb, zc, ef, eb_ = Q.T
        lo = A([-w.max() - pad, ys[0] - pad, (zc - zb).min() - pad]); hi = A([w.max() + pad, ys[-1] + pad, (zc + zf).max() + pad])
        N = np.ceil((hi - lo) / h).astype(int) + 1
        gx, gy, gz = [lo[i] + h * np.arange(N[i]) for i in range(3)]
        I = lambda v: np.interp(gy, ys, v)[None, :, None]
        W_, F_, B_, C_, EF, EB = I(w), I(zf), I(zb), I(zc), I(ef), I(eb_)
        x = gx[:, None, None]; z = gz[None, None, :] - C_
        t = sstep(-0.3, 0.3, z / np.maximum(0.5 * (F_ + B_), 1e-6)); rz = mix(B_, F_, t); ex = mix(EB, EF, t)
        ax, az = np.abs(x) / W_, np.abs(z) / rz
        k0 = (ax ** ex + az ** ex) ** (1 / ex)
        g = np.sqrt((ax ** (ex - 1) / W_) ** 2 + (az ** (ex - 1) / rz) ** 2) / np.maximum(k0, 1e-6) ** (ex - 1)
        D = np.where(k0 < 1e-4, -np.minimum(W_, rz), (k0 - 1) / np.maximum(g, 1e-6))
        D = np.clip(D, -0.2, 0.2)
        out = np.maximum(ys[0] - gy, gy - ys[-1])[None, :, None]
        if bottom is None: out = (gy - ys[-1])[None, :, None]
        if top is None and bottom is not None: out = (ys[0] - gy)[None, :, None]
        D = np.where(out > 0, np.hypot(np.maximum(D, 0), out), np.maximum(D, out))
        # normalise by the gradient so leaning walls measure true distance
        Ds = ndimage.gaussian_filter(D, 1.5)
        gr = np.sqrt(sum(q ** 2 for q in np.gradient(Ds, h)))
        gr = ndimage.gaussian_filter(np.clip(gr, 0.6, 6), 2.5)
        G = ndimage.gaussian_filter(D / gr, 1.3)
        return self.grid(lo, h, G, **kw)

    def brush(self, x, y, r, amt, R=None, dz=0.0, soft=False):
        """Push the surface out or in around (x, y) seen from the front."""
        r = (r, r, r * 1.5) if np.isscalar(r) else (r if len(r) == 3 else (*r, max(r) * 1.5))
        return self.push(self.on(x, y, dz), r, amt, R, soft)

    def stroke(self, pts, r, amt, n=None):
        """A brushed line through (x, y) points."""
        P = A(pts); r = np.broadcast_to(A(r), len(P)); amt = np.broadcast_to(A(amt), len(P))
        Q = spline(np.concatenate([P, r[:, None], amt[:, None]], 1), per=8)
        L = np.linalg.norm(np.diff(Q[:, :2], axis=0), axis=1).sum(); n = n or max(3, int(L / (r.min() * 0.25)) + 1)
        Q = resample(Q, n); step = L / (n - 1)
        S = self.front(Q[:, 0], Q[:, 1])
        for p, q in zip(S, Q):
            # overlapping brushes sum to about `amt`
            self.push(p, (q[2], q[2], q[2] * 1.3), q[3] * step / (q[2] * 1.067))
        return self

    def socket(self, c, r, flesh=1.0, depth=1.0, k=None, wide=1.0):
        """Seat an eyeball: flesh round the orbit, hollowed so the lids lie on the surface."""
        c = A(c); k = k or r * 1.2
        def f(s):
            s.ell(c + [r * 0.08, -r * 0.08, -r * 0.35], (r * 1.6 * flesh * wide, r * 1.4 * flesh, r * 1.15), k=k * 1.3)
            s.ell(c + [0, r * 0.1, r * (1.75 - 0.15 * depth)], (r * 1.45 * wide, r * 1.05, r * 1.0), k=k, op='sub')
        return self.both(f)

    def both(self, fn):
        fn(self)
        with self.mirrored(): fn(self)
        return self

    def pad(self, x, y, r, out, k=0.02, **kw):
        """An ellipsoid whose front stands `out` proud of the surface."""
        return self.ell(self.on(x, y, out - r[2]), r, k=k, **kw)

    def dent(self, x, y, r, depth, k=0.015, **kw):
        return self.ell(self.on(x, y, r[2] - depth), r, k=k, op='sub', **kw)

    def ridge(self, pts, r, out, k=0.015, **kw):
        """A tube along (x, y) points standing `out` proud."""
        r = np.broadcast_to(A(r), len(pts)); out = np.broadcast_to(A(out), len(pts))
        P = [self.on(x, y, o - q) for (x, y), q, o in zip(pts, r, out)]
        return self.tube(P, r, k=k, **kw)

    def groove(self, pts, r, depth, k=0.012, **kw):
        r = np.broadcast_to(A(r), len(pts)); depth = np.broadcast_to(A(depth), len(pts))
        P = [self.on(x, y, q - d) for (x, y), q, d in zip(pts, r, depth)]
        return self.tube(P, r, k=k, op='sub', **kw)


def mesh_ao(P, N, occ, dist, rays=24, bias=None):
    """Ambient visibility of points among the triangles of mesh occ."""
    k = np.arange(rays) + 0.5; r = np.sqrt(k / rays) * 0.97; an = k * 2.39996
    Hs = np.stack([r * np.cos(an), r * np.sin(an), np.sqrt(1 - r * r)], 1)
    ref = np.where(np.abs(N[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]]); T = unit(np.cross(N, ref)); B = np.cross(N, T)
    q = (np.arange(len(P)) * 0.618) % 1 * TAU; c, s = np.cos(q)[:, None], np.sin(q)[:, None]; T, B = T * c + B * s, B * c - T * s
    bias = bias or dist * 0.01; out = np.zeros(len(P)); near = np.zeros(len(P))
    for i in range(0, len(P), 3000):
        sl = slice(i, i + 3000)
        D = Hs[None, :, :1] * T[sl, None] + Hs[None, :, 1:2] * B[sl, None] + Hs[None, :, 2:] * N[sl, None]
        O = np.repeat((P[sl] + N[sl] * bias)[:, None], rays, 1)
        t, _, _ = raycast(occ, O.reshape(-1, 3), D.reshape(-1, 3)); t = t.reshape(-1, rays)
        hit = (t > 0) & (t < dist)
        out[sl] = 1 - (hit * (1 - np.clip(t / dist, 0, 1) ** 2)).mean(1)
    return out


# ------------------------------------------------------------------ chart
class Wrap:
    """Chart coordinates (a across, b up) to rays leaving a spine inside the head. keys: (b, y, z, pitch deg)."""

    def __init__(self, clay, keys, R, spread=0.25, front_only=True):
        self.clay, self.R, self.spread, self.front_only = clay, R, spread, front_only
        k = np.array(keys, float); self.b0, self.b1 = k[0, 0], k[-1, 0]
        self.bs = np.linspace(self.b0, self.b1, 500); self.tab = PchipInterpolator(k[:, 0], k[:, 1:], axis=0)(self.bs)
        self.amax = math.pi * R; self.far = R * 5; self._tree = None

    def ray(self, a, b):
        a, b = np.broadcast_arrays(np.asarray(a, float), np.clip(np.asarray(b, float), self.b0, self.b1))
        oy, oz, pt = [np.interp(b, self.bs, self.tab[:, i]) for i in range(3)]
        th = a / self.R; pt = np.radians(pt)
        if self.front_only: pt = np.where(pt < 0, pt * np.clip(np.cos(th), 0, 1) ** 1.5, pt)
        cp = np.cos(pt)
        d = np.stack([np.sin(th) * cp, np.sin(pt), np.cos(th) * cp], -1)
        return np.stack([self.spread * self.R * np.sin(th) * cp, oy, oz], -1), d

    def hit(self, a, b):
        o, d = self.ray(a, b); t = self.clay.ray(o, d, self.far, 2)
        t = np.where(t < 0, self.R * 0.5, t)
        return o + d * t[..., None]

    def inv(self, P):
        if self._tree is None:
            a, b = np.meshgrid(np.linspace(-self.amax, self.amax, 321), np.linspace(self.b0, self.b1, 280))
            self._ab = np.stack([a.ravel(), b.ravel()], 1); self._tree = cKDTree(self.hit(self._ab[:, 0], self._ab[:, 1]))
        P = np.asarray(P, float).reshape(-1, 3); ab = self._ab[self._tree.query(P)[1]].copy()
        st, e = self.R * 0.02, self.R * 0.004
        for _ in range(10):
            p0 = self.hit(ab[:, 0], ab[:, 1])
            J = np.stack([(self.hit(ab[:, 0] + e, ab[:, 1]) - p0) / e, (self.hit(ab[:, 0], ab[:, 1] + e) - p0) / e], 2)
            dx = np.linalg.solve(np.einsum('nki,nkj->nij', J, J) + np.eye(2) * 1e-3, np.einsum('nki,nk->ni', J, P - p0)[..., None])[..., 0]
            ab += np.clip(dx, -st, st)
        return ab


def wrap_for(clay, chin, crown, R, zc=0.0, neck=None, zn=None, tilt=28, spread=0.25, reach=None):
    hh = crown - chin; neck = chin - hh * 0.3 if neck is None else neck; zn = zc if zn is None else zn
    piv = crown * 0.25; reach = reach or R * 0.9
    drop = reach * math.tan(math.radians(tilt))
    y1 = min(max(chin + drop * 0.9, neck + drop * 1.15), chin * 0.55)
    tl = min(tilt, math.degrees(math.atan((y1 - neck) / reach * 0.85)))
    y2 = max(chin * 0.4, y1 + hh * 0.08)
    return Wrap(clay, [(neck - hh * 0.1, neck, zn, 0), (y1 - hh * 0.08, y1, mix(zn, zc, 0.6), -tl), (y2, y2, zc, -tl * 0.15), (0, 0, zc, 0),
                       (piv + hh * 0.1, piv, zc, 22), (piv + (crown - piv) * 1.9, piv, zc, 90)], R, spread)


# ------------------------------------------------------------------ features
EYE = dict(c=(0.032, 0, 0.075), r=0.015, yaw=5, pitch=0,
           w_in=56, w_out=62, up=24, lo=19, up_pk=0.42, lo_pk=0.58, up_pw=0.75, lo_pw=0.8, tilt=3, cin=0.0,
           thick=0.12, low_th=0.45, lid_up=34, lid_lo=18, crease=0.45, bulge=0.6, hood=0.0,
           reach=(1.75, 1.7, 1.5), e_in=0.85, blend=0.8, meet=0.25)
MOUTH = dict(y=-0.068, w=0.027, curve=0.0015, curve2=0.0, dip=0.0,
             lip_u=0.0065, lip_l=0.0085, full_u=0.0032, full_l=0.004, bow=0.14, taper_u=0.7, taper_l=0.75, sq=2.2,
             roll=0.003, sink=0.5, gap=0.00015, fan=0.0025, tuck=0.002, over=0.0, tub=0.0,
             reach=(1.45, 0.016, 0.022),
             arch=(0.82, 0.9, 2.4), back=0.006, cav=0.016, depth=0.05, prof=(0.0, 0.6, 0.95, 1.0, 0.75, 0.4), spill=0.5)
JAW = dict(hinge=(0, -0.03, -0.005), open=0.03, gape=0.02, corner=0.4, band=0.35, neck=None, neck_w=0.03, fwd=0.15, slide=0.3)


class Mask:
    def __init__(self, clay, wrap, eye, mouth, jaw=None, res=1.0, chin=None, lm=None, **kw):
        self.clay, self.ch, self.res, self.kw = clay, wrap, res, kw
        self.E, self.M, self.J = over(EYE, eye), over(MOUTH, mouth), over(JAW, jaw)
        self.lm = {k: A(v) for k, v in (lm or {}).items()}
        self.chin = chin
        self._build()

    # ---- geometry of the features
    def front(self, x, y): return self.clay.front(x, y)

    def line_y(self, s):
        M = self.M; s = np.asarray(s, float); a = np.abs(s)
        return M['y'] + M['curve'] * a ** 2 + M['curve2'] * np.sin(a * math.pi) - M['dip'] * np.exp(-(a / 0.15) ** 2)

    def line(self, s):
        s = np.asarray(s, float); return self.front(s * self.M['w'], self.line_y(s))

    def frame(self, side=1):
        E = self.E; R = rot(-E['pitch'], E['yaw'], 0); c = A(E['c'])
        if side < 0: S = np.diag([-1., 1, 1]); return S @ c, S @ R
        return c, R

    def lid(self, t):
        """(az, base, up, lo) in radians along the opening, t = 0 inner .. 1 outer."""
        E = self.E; t = np.asarray(t, float)
        az = np.radians(mix(-E['w_in'], E['w_out'], t))
        base = np.radians(E['tilt']) * (t - 0.5) + np.radians(E['cin']) * (1 - t) ** 2
        def arc(pk, pw):
            g = math.log(0.5) / math.log(pk)
            return np.maximum(np.sin(np.pi * np.clip(t, 0, 1) ** g), 0) ** pw
        return az, base, np.radians(E['up']) * arc(E['up_pk'], E['up_pw']), -np.radians(E['lo']) * arc(E['lo_pk'], E['lo_pw'])

    @staticmethod
    def sph(az, el, r):
        az, el, r = np.broadcast_arrays(az, el, r)
        return np.stack([np.sin(az) * np.cos(el) * r, np.sin(el) * r, np.cos(az) * np.cos(el) * r], -1)

    def arch(self, s, grow=0.0, back=0.0):
        """Points on the dental arch, s in -1..1."""
        M = self.M; aw, al, ex = M['arch']; w = M['w']; s = np.asarray(s, float)
        th = np.abs(s) * math.pi / 2
        x = (aw * w + grow) * np.sin(th) ** (2 / ex) * np.sign(s)
        z = self.mc[2] - M['back'] - back + grow * 0.5 - (al * w + grow) * (1 - np.maximum(np.cos(th), 0) ** (2 / ex))
        return np.stack([x, np.full_like(x, M['y']), z], -1)

    def contain(self, p, c):
        p = np.array(p, float)
        for _ in range(5):
            d = self.clay.d(p); o = d > -c
            if not o.any(): break
            p[o] -= self.clay.n(p[o], 0.003) * (d[o] + c)[:, None]
        return p

    def behind(self, p, c):
        """Keep points at least c behind the front of the face."""
        p = np.array(p, float); z = self.front(p[:, 0], p[:, 1])[:, 2]; p[:, 2] = np.minimum(p[:, 2], z - c); return p

    # ---- layout
    def _build(self):
        ch, E, M, kw, q = self.ch, self.E, self.M, self.kw, self.res
        n = lambda k: max(2, int(round(k * q / 2)) * 2)
        ec, eR = self.frame(1); r = E['r']
        self.mc = self.line(0.0); self.corner = self.line(1.0)
        ro, ru, rd = [x * r for x in E['reach']]
        mw, mu, md = M['reach']
        def probe(dx, dy):
            p = ec + eR @ A([dx, dy, 0]); d = eR[:, 2]
            t = self.clay.ray(p + d * 0.3, -d, 0.6)
            return p + d * (0.3 - t) if t > 0 else self.clay.proj(p, it=12)
        ml = self.line(np.linspace(0, 1, 9)); td = unit(ml[-1] - ml[-3])
        pts = [probe(0, 0), probe(-ro * E['e_in'], 0), probe(ro, 0), probe(0, ru), probe(0, -rd), self.mc, self.corner,
               self.clay.proj(ml[-1] + td * (mw - 1) * M['w'], it=12), self.front(0, M['y'] + mu), self.front(0, M['y'] - md)]
        e_c, e_i, e_o, e_t, e_b, m_c, m_k, m_s, m_t, m_b = self.marks = ch.inv(np.array(pts))
        c_ei, c_ew, c_side = n(kw.get('c_ei', 4)), n(kw.get('c_ew', 12)), n(kw.get('c_side', 14))
        c_eo = c_ei + c_ew; nc = c_eo + c_side
        r_nk, r_ch, r_m, r_mid, r_e, r_top = [n(kw.get(k, d)) for k, d in (('r_nk', 6), ('r_ch', 8), ('r_m', 10), ('r_mid', 12), ('r_e', 10), ('r_top', 12))]
        j_m0 = r_nk + r_ch; j_m1 = j_m0 + r_m; j_e0 = j_m1 + r_mid; j_e1 = j_e0 + r_e; nr = j_e1 + r_top
        b_chin = ch.inv(self.clay.proj(A(self.chin), it=12)[None])[0, 1] if self.chin is not None else mix(ch.b0, m_b[1], 0.5)
        b_chin = float(np.clip(b_chin, ch.b0 + 0.004, m_b[1] - 0.004))
        rk = np.array([(0, ch.b0), (r_nk, b_chin), (j_m0, m_b[1]), (j_m0 + r_m / 2, m_c[1]), (j_m1, m_t[1]), (j_e0, e_b[1]), (j_e0 + r_e / 2, e_c[1]), (j_e1, e_t[1]), (nr, ch.b1)])
        assert np.all(np.diff(rk[:, 1]) > 0), rk
        brow = np.interp(np.arange(nr + 1.), rk[:, 0], rk[:, 1])
        ii = np.arange(nc + 1.)
        def colmap(keys): return pchip(keys + [(nc, ch.amax)], ii)[:, 0]
        ei_a = max(e_i[0], e_c[0] * kw.get('ei_min', 0.22))
        col_e = colmap([(0, 0), (c_ei, ei_a), (c_ei + c_ew / 2, e_c[0]), (c_eo, e_o[0])])
        # as many columns across the mouth as keep them running straight up to the eyes
        c_m = n(kw['c_m']) if 'c_m' in kw else int(np.clip(2 * round(np.interp(m_s[0], col_e, ii) / 2), n(10), nc - 6))
        col_m = colmap([(0, 0), (c_m, m_s[0])])
        col_u = colmap([(0, 0), (c_eo, kw.get('col_u', 0) * ch.amax or max(e_o[0], min(0.5 * ch.amax, e_o[0] * 1.1)))])
        GA = np.zeros((nr + 1, nc + 1))
        for j in range(nr + 1):
            GA[j] = mix(mix(col_m, col_e, float(sstep(j_m1, j_e0, j))), col_u, float(sstep(j_e1, nr, j))) if j > j_m1 else mix(col_u, col_m, float(sstep(0, j_m0, j)))
        cols = np.arange(-nc, nc); NC = len(cols)
        FA = np.where(cols < 0, -1, 1)[None] * GA[:, np.abs(cols)]; FB = np.repeat(brow[:, None], NC, 1)
        P = ch.hit(FA, FB)
        idx = np.arange((nr + 1) * NC).reshape(nr + 1, NC); ci = lambda i: (i + nc) % NC
        blocks = [(-c_m, c_m, j_m0, j_m1), (c_ei, c_eo, j_e0, j_e1), (-c_eo, -c_ei, j_e0, j_e1)]
        hole = np.zeros((nr, NC), bool)
        for i0, i1, j0, j1 in blocks:
            for i in range(i0, i1): hole[j0:j1, ci(i)] = True
        a = idx[:-1][~hole]; b = np.roll(idx, -1, 1)[:-1][~hole]; c = np.roll(idx, -1, 1)[1:][~hole]; d = idx[1:][~hole]
        self._V, self._F, self._Q, self._A, self._n = [], [], [], {}, 0
        self._add(P.reshape(-1, 3), ab=np.stack([FA.ravel(), FB.ravel()], 1))
        self._Q.append(np.stack([a, b, c, d], 1))
        self.top = self._add(ch.hit(np.zeros(1), np.full(1, ch.b1)), ab=[[0, ch.b1]])[0]
        self._F.append(fan_f(idx[nr], self.top))
        self.G = P.reshape(-1, 3); self.Gab = self._A['ab'][0][1]
        def loop(i0, i1, j0, j1):
            jm = (j0 + j1) // 2
            L = [(i1, j) for j in range(jm, j1)] + [(i, j1) for i in range(i1, i0, -1)] + [(i0, j) for j in range(j1, j0, -1)] + [(i, j0) for i in range(i0, i1)] + [(i1, j) for j in range(j0, jm)]
            return np.array([idx[j, ci(i)] for i, j in L]), i1 - i0, j1 - j0
        self._mouth(*loop(*blocks[0]))
        self.eyes = {}
        self._eye(*loop(*blocks[1]), 1); self._eye(*loop(*blocks[2]), -1)
        self.bottom = idx[0]
        self._finish()

    def _strip(self, a, b): self._Q.append(quads(strip_f(a, b)))

    def _add(self, P, **at):
        P = np.asarray(P, float).reshape(-1, 3); i = np.arange(self._n, self._n + len(P)); self._V.append(P); self._n += len(P)
        for k, v in at.items():
            v = np.asarray(v, float); v = np.broadcast_to(v, (len(P),) + ((2,) if k == 'ab' else ()))
            self._A.setdefault(k, []).append((i, v))
        return i

    @staticmethod
    def _u(bw, bh, share):
        h = bh // 2; seg = np.concatenate([np.full(h, share * bw / bh), np.ones(bw), np.full(h, share * bw / bh)])
        c = np.concatenate([[0], np.cumsum(seg)]); c /= c[-1]
        return np.concatenate([c[:-1] * 0.5, 0.5 + c[:-1] * 0.5])

    # ---- mouth
    def lip_h(self, s, upper):
        M = self.M; a = np.abs(s)
        if upper:
            h = M['lip_u'] * np.maximum(1 - a ** M['sq'], 0) ** M['taper_u']
            return h * (1 - M['bow'] * np.exp(-(a / 0.11) ** 2) + M['bow'] * 0.7 * np.exp(-((a - 0.24) / 0.14) ** 2))
        return M['lip_l'] * np.maximum(1 - a ** (M['sq'] * 0.95), 0) ** M['taper_l']

    def _mouth(self, L, bw, bh):
        M, ch = self.M, self.ch; B = self.G[L]; w = M['w']
        u = self._u(bw, bh, self.kw.get('m_share', 0.5)); upper = u < 0.5
        ph = np.where(upper, u * 2, (1 - u) * 2); s = mix(1 - 2 * ph, np.cos(ph * math.pi), 0.3)
        corner = np.isclose(u, 0) | np.isclose(u, 0.5)
        sg = np.where(corner, 0., np.where(upper, 1., -1.)); a = np.abs(s)
        C = self.line(s); y0 = C[:, 1]
        h = np.where(upper, self.lip_h(s, True), self.lip_h(s, False)) * (sg != 0)
        full = np.where(upper, M['full_u'], M['full_l']) * np.maximum(1 - a ** 2, 0) ** M.get('ftaper', 0.9) * (sg != 0)
        full = full * (1 + M['tub'] * np.where(upper, np.exp(-(a / 0.2) ** 2), np.exp(-((a - 0.3) / 0.22) ** 2)))
        cw = sstep(0.5, 1.0, a); fan = M['fan']
        # direction away from the seam in the front view, fanning out at the corners
        fx = np.sign(s) * cw; fy = sg * (1 - 0.45 * cw); fl = np.hypot(fx, fy) + 1e-9; fx, fy = fx / fl, fy / fl
        def at(f):
            x = C[:, 0] + fx * fan * cw * f; y = y0 + sg * h * f + fy * fan * cw * f * 0.6
            return self.front(x, y)
        on = lambda P: self.clay.proj(P, it=10)
        Nn = self.clay.n(C, 0.004)
        for _ in range(3): Nn = unit(Nn * 0.5 + 0.25 * (np.roll(Nn, 1, 0) + np.roll(Nn, -1, 0)))
        # normals of the barrel, shared by both lips
        Nn = unit(Nn * [1, 0.3, 1])
        tuck = (M['tuck'] * sstep(0.7, 1.0, a))[:, None]
        lipf = [0.0, 0.12, 0.3, 0.52, 0.76, 1.0]
        rings = []
        for f, bl in zip(lipf, M['prof']):
            base = at(f) if f > 0 else C.copy()
            nn = unit(mix(Nn, self.clay.n(base, 0.004), f))
            p = base + nn * (full * (bl - M['sink'] * (1 - f) ** 1.5))[:, None] - Nn * tuck * (1 - f)
            p[:, 2] += M['over'] * (sg > 0) * (1 - f) * (1 - a ** 2)
            if f == 0: p = p - Nn * (M['roll'] * 0.6 * (1 - 0.6 * cw))[:, None]; p[:, 1] += sg * M['gap'] * (1 - a ** 4)
            rings.append(p)
        edge = rings[-1]; self.n_lip = len(lipf)
        # from the lip border out to the block's edge
        outer = max(3, int(round(self.kw.get('m_rings', 6) * self.res)))
        e0 = at(1.0); e0 = np.where((sg == 0)[:, None], C, e0)
        span = np.linalg.norm(B - e0, axis=1, keepdims=True)
        od = np.stack([fx * cw, fy, 0 * fx], 1); od = unit(od - Nn * (od * Nn).sum(1, keepdims=True) + 1e-9)
        od = unit(mix(od, unit(B - e0), 0.4)); mid = e0 + od * span * 0.45
        self.m_rings = []; self.m_L = L
        def add(p, lf, mo):
            k = len(p); o = np.ones(k)
            return self._add(p, feat=o, ms=s, mside=sg, lf=o * lf, mo=o * mo)
        ids = [add(p, f, 0.0) for p, f in zip(rings, lipf)]
        for k in range(1, outer):
            t = (k / outer) ** 1.15
            p = on((1 - t) ** 2 * e0 + 2 * (1 - t) * t * mid + t * t * B)
            # the fullness of the lips carries on into the skin round them
            p = p + self.clay.n(p, 0.004) * (full * M['prof'][-1] * (1 - sstep(0, M['spill'], t)))[:, None]
            ids.append(add(p, 1.0, t))
        rr = ids + [L]
        for i, j in zip(rr[:-1], rr[1:]): self._strip(j, i)
        self.m_rings = ids
        # cavity
        P0 = rings[0]; cav = M['cav']; dep = M['depth']; roll = M['roll']
        inward = unit(-Nn * 0.5 - Z_ * 0.6)
        cs = np.clip(s, -1, 1); hg = cav * (0.3 + 0.7 * (1 - a ** 3)) * sg
        wall = self.arch(cs * 0.97, grow=roll * 1.2)
        r1 = P0 + inward * roll * 0.9; r1[:, 1] += sg * roll * 0.25
        r2 = mix(P0 + inward * roll * 2.0, wall, 0.55); r2[:, 1] = mix(P0[:, 1], M['y'], 0.5) + hg * 0.6
        r3 = wall + [0, 0, -roll * 0.5]; r3[:, 1] += hg
        ang = (1 - s) / 2 * math.pi; bw_ = M['arch'][0] * w
        def ell(d, ww, hh): return np.stack([np.cos(ang) * bw_ * ww, M['y'] + np.sin(ang) * cav * hh * np.where(upper, 1, 1), np.full_like(ang, self.mc[2] - d)], 1)
        al = M['arch'][1] * w + M['back']
        r4 = mix(r3 + [0, 0, -al * 0.3], ell(max(al * 1.05, dep * 0.6), 0.95, 0.95), 0.65)
        r5 = ell(max(dep, al * 1.3), 0.55, 0.6)
        prev = ids[0]; self.bag = []
        for k, p in enumerate([r1, r2, r3, r4, r5]):
            if k: p = self.behind(self.contain(p, roll * 0.8), roll * 1.5)
            o = np.ones(len(p)); i = self._add(p, feat=o, ms=s, mside=sg, lf=-o * (k + 1), bag=o * (k + 1))
            self._strip(prev, i); prev = i; self.bag.append(i)
        end = self._add(self.contain(A([[0, M['y'], self.mc[2] - max(dep, al * 1.3) * 1.08]]), roll), feat=[1], lf=[-6], bag=[6])[0]
        self._F.append(fan_f(prev, end)); self.bag_end = end

    # ---- eye
    def _eye(self, L, bw, bh, side):
        E, ch = self.E, self.ch; r = E['r']; c, R = self.frame(side)
        if side < 0: L = L[(len(L) // 2 - np.arange(len(L))) % len(L)]
        B = self.G[L]
        u = self._u(bw, bh, self.kw.get('e_share', 0.8)); upper = u < 0.5
        t = 1 - np.where(upper, u * 2, (1 - u) * 2); t = mix(t, 0.5 - 0.5 * np.cos(t * math.pi), 0.5)
        az, base, up, lo = self.lid(t)
        corner = np.isclose(u, 0) | np.isclose(u, 0.5)
        sg = np.where(corner, 0., np.where(upper, 1., -1.)); el = base + np.where(upper, up, lo)
        W = lambda p: p @ R.T + c
        cw = np.abs(t - 0.5) * 2
        th = E['thick'] * r * np.where(upper, 1.0, E['low_th']) * (1 - 0.5 * cw ** 4)
        ext = np.radians(np.where(upper, E['lid_up'], E['lid_lo']))
        def lp(k): return az + (t - 0.5) * 2 * np.radians(16) * k * cw ** 2, el + sg * ext * k * (1 - cw ** 3 * 0.6)
        rings = [(W(self.sph(az, el - sg * np.radians(5), r * 0.97)), -1.0), (W(self.sph(az, el, r + th * 0.2 + r * 0.01)), 0.0)]
        a2, e2 = lp(0.05); rings.append((W(self.sph(a2, e2 + sg * np.radians(1.5), r + th * 0.85)), 0.05))
        for k in (0.2, 0.4, 0.6, 0.8, 1.0):
            a2, e2 = lp(k)
            rad = r + th * (1 + 0.6 * E['bulge'] * math.sin(math.pi * k)) - th * E['crease'] * k ** 3 * (sg > 0)
            rings.append((W(self.sph(a2, e2, rad)), k))
        ol = rings[-1][0]
        nout = max(3, int(round(self.kw.get('e_rings', 5) * self.res)))
        oab, bab = ch.inv(ol), self.Gab[L]
        for k in range(1, nout):
            f = k / nout; q2 = mix(oab, bab, f)
            p = mix(mix(ol, B, f), ch.hit(q2[:, 0], q2[:, 1]), float(sstep(0, E['blend'], f)))
            # a soft hood of skin over the crease
            if E['hood']: p = p + unit(p - c) * (E['hood'] * r * math.sin(math.pi * min(1, f * 1.6)) * (sg > 0) * (1 - cw ** 2))[:, None]
            d = p - c; l = np.linalg.norm(d, axis=1); p = c + d * (np.maximum(l, r + th * 0.9) / l)[:, None]
            rings.append((p, 1 + f))
        ids = []
        for p, k in rings:
            o = np.ones(len(p)); ids.append(self._add(p, feat=o * 2, eside=o * side, ek=o * k, et=t, eup=sg))
        rr = ids + [L]
        for i, j in zip(rr[:-1], rr[1:]): self._strip(j, i) if side > 0 else self._strip(i, j)
        self.eyes[side] = (ids, L)

    def _finish(self):
        V = np.vstack(self._V); Q = np.vstack(self._Q); T3 = np.vstack(self._F); F = np.vstack([split_quads(V, Q), T3]); m = Mesh(V, F)
        for k in ('feat', 'ms', 'mside', 'lf', 'mo', 'bag', 'eside', 'ek', 'et', 'eup'): m.a[k] = np.zeros(len(V))
        m.a['ab'] = np.zeros((len(V), 2))
        for k, l in self._A.items():
            for i, v in l: m.a[k][i] = v
        used = np.unique(F); rm = -np.ones(len(V), int); rm[used] = np.arange(len(used))
        m = m.take(used, rm[F]); a = m.a; Q = rm[Q]; T3 = rm[T3]
        self.m_rings = [rm[i] for i in self.m_rings]; self.bag = [rm[i] for i in self.bag]; self.m_L = rm[self.m_L]; self.bag_end = rm[self.bag_end]
        self.eyes = {s: ([rm[i] for i in ids], rm[L]) for s, (ids, L) in self.eyes.items()}
        self.top, self.bottom = rm[self.top], rm[self.bottom]
        isM, isE = a['feat'] == 1, a['feat'] == 2
        w = np.ones(len(m)); w[isM] = (a['mo'][isM] > 0); w[isE] = (a['ek'][isE] > 1)
        w[self.bottom] = 0; w[self.top] = 0
        M_ = quad_adj(len(m), Q, T3)
        core = ((isM | isE) & (w == 0)).astype(float)
        near = np.clip(smooth(core, M_, int(16 * self.res), 0.8) * 4, 0, 1)
        w = w * np.maximum(near, self.kw.get('relax_all', 0.3)); free = w > 1e-3
        bridge_ = np.where(isE, 1 - sstep(1.0, 1.0 + self.E['blend'], a['ek']), 0.0)
        bridge_ = np.where(isM, 1 - sstep(0.1, self.M['spill'] + 0.1, a['mo']), bridge_)
        if self.E['hood']: bridge_ = np.where(isE & (a['eup'] > 0), np.maximum(bridge_, 1 - sstep(1.3, 1.8, a['ek'])), bridge_)
        for _ in range(self.kw.get('relax', 25)):
            S = smooth(m.v, M_, 2, 0.5, 1 - w); Pp = S.copy(); Pp[free] = self.clay.proj(S[free], it=4)
            m.v = mix(Pp, S, bridge_[:, None])
        r = self.E['r']
        for sd in (1, -1):
            c, _ = self.frame(sd); sel = free & (np.linalg.norm(m.v - c, axis=1) < r * 2.5)
            d = m.v[sel] - c; l = np.linalg.norm(d, axis=1); m.v[sel] = c + d * (np.maximum(l, r * (1 + self.E['thick'])) / l)[:, None]
        if 'post' in self.kw: self.kw['post'](self, m)
        m.f = np.vstack([split_quads(m.v, Q), T3])
        # normals: the sculpt's own away from the features
        n = vnormals(m.v, m.f); sn = self.clay.n(m.v, 0.0012)
        k = np.ones(len(m)); k[isM] = sstep(0.2, self.M['spill'] + 0.3, a['mo'][isM]); k[isE] = sstep(1.3, 2.0, a['ek'][isE])
        k = k * sstep(0.6, 0.85, (sn * n).sum(1))
        # soften where loops crowd at the mouth corners
        cw2 = np.where(isM & (a['bag'] == 0), sstep(0.8, 1.0, np.abs(a['ms'])) * (1 - sstep(0.0, 0.4, a['mo'])), 0)
        soft = unit(smooth(n, M_, 5, 0.6) + sn * 0.5)
        n = unit(mix(n, soft, cw2[:, None]))
        m.a['n'] = unit(mix(n, sn, k[:, None])); m.a['onskin'] = k
        self.m = m; self.adj = M_
        self.outer = (a['bag'] == 0) & ~(isE & (a['ek'] < 0))

    # ---- queries
    def skin_only(self):
        if not hasattr(self, '_skin'):
            keep = self.outer[self.m.f].all(1); q = self.m.copy(); q.a['src'] = np.arange(len(q), dtype=float)
            self._skin = q.sub(keep); self._src = self._skin['src'].astype(int)
        return self._skin

    def cast(self, o, d):
        """Hits on the outer skin: points, normals, source vertex ids (n,3) and weights."""
        S = self.skin_only(); o, d = np.broadcast_arrays(np.asarray(o, float), unit(d)); o = o.reshape(-1, 3); d = d.reshape(-1, 3)
        t, i, bc = raycast(S, o, d); bad = i < 0
        if bad.any():
            _, j = cKDTree(S.v).query(self.clay.proj(o[bad] + d[bad] * 0.3, it=20)); bc[bad] = [1, 0, 0]
            f = S.f[np.maximum(i, 0)]; f[bad] = j[:, None]
        else: f = S.f[i]
        P = (S.v[f] * bc[..., None]).sum(1); N = unit((S.n[f] * bc[..., None]).sum(1))
        return P, N, self._src[f], bc

    def on(self, x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        return self.cast(np.stack([x.ravel(), y.ravel(), np.full(x.size, 0.4)], 1), (0, 0, -1))

    def nearest(self, P):
        """Closest skin attachment for arbitrary points."""
        S = self.skin_only(); P = np.asarray(P, float).reshape(-1, 3)
        d, j = cKDTree(S.v).query(P, k=3); w = 1 / (d + 1e-4); w /= w.sum(1, keepdims=True)
        return self._src[j], w

    # ---- unwrap
    def unwrap(self, mag=2.4):
        """Chart coordinates for every vertex, magnified over the face."""
        m, ch, a = self.m, self.ch, self.m.a; V = m.v; ab = a['ab'].copy()
        base = a['feat'] == 0
        # base vertices moved while relaxing; refresh them
        ab[base] = ch.inv(V[base]) if self.kw.get('reunwrap') else ab[base]
        def rings(ids, L, inner, wts):
            Bq = ab[L]; c1 = Bq.mean(0); rel = Bq - c1; sm = rel.copy()
            for _ in range(6): sm = sm * 0.5 + (np.roll(sm, 1, 0) + np.roll(sm, -1, 0)) * 0.25
            sm *= np.ptp(rel, 0) / np.maximum(np.ptp(sm, 0), 1e-9)
            for r_, f in zip(ids, wts): ab[r_] = c1 + mix(sm * A(inner), rel, f)
        n_, nl = len(self.m_rings), self.n_lip
        rings(self.m_rings, self.m_L, (0.6, 0.1), [0.5 * k / (nl - 1) if k < nl else 0.5 + 0.5 * (k - nl + 1) / (n_ - nl + 1) for k in range(n_)])
        for ids, L in self.eyes.values(): rings(ids, L, (0.45, 0.2), list(np.linspace(0, 1, len(ids) + 1)[:-1]))
        # more texels across the face: each axis is stretched separately so the layout stays rectangular
        fc = A([0, (self.marks[5, 1] + self.marks[0, 1]) / 2])
        def axis(c, sg, mg, ext):
            rs = np.linspace(-ext, ext, 3000); dens = 1 + (mg - 1) * np.exp(-(rs / sg) ** 4)
            cum = np.concatenate([[0], np.cumsum((dens[1:] + dens[:-1]) / 2 * np.diff(rs))]); cum -= np.interp(0, rs, cum)
            return lambda v: c + np.interp(v - c, rs, cum)
        fa = axis(0.0, ch.R * 1.25, mag, ch.amax * 2); fb = axis(fc[1], (self.marks[3, 1] - self.marks[9, 1]) * 0.75, mag * 0.8, (ch.b1 - ch.b0) * 2)
        self._uvwarp = lambda q: np.stack([fa(q[:, 0]), fb(q[:, 1])], 1)
        return ab

    def split(self, m, ab):
        """Outer skin split along the back seam with 'buv', and the cavity as a separate mesh."""
        ch = self.ch; F = m.f; isbag = (m['bag'][F] > 0).any(1)
        Fo = F[~isbag].copy(); src = list(range(len(m))); Q = list(ab); extra = {}
        cross_ = np.ptp(ab[Fo][:, :, 0], axis=1) > ch.amax
        for fi in np.where(cross_)[0]:
            for k in range(3):
                v = Fo[fi, k]
                if ab[v, 0] < 0 and v != self.top:
                    if v not in extra: extra[v] = len(src); src.append(v); Q.append(ab[v] + [2 * ch.amax, 0])
                    Fo[fi, k] = extra[v]
        for fi in np.where((Fo == self.top).any(1))[0]:
            k = np.where(Fo[fi] == self.top)[0][0]; oth = [Q[Fo[fi, j]][0] for j in range(3) if j != k]
            Fo[fi, k] = len(src); src.append(self.top); Q.append(A([np.mean(oth), ch.b1 + ch.R * 0.05]))
        Q = self._uvwarp(np.array(Q)); o = m.take(np.array(src), Fo); o.a['buv'] = Q * [1, -1]
        o = o.sub(np.ones(len(o.f), bool))
        return o, m.sub(isbag)
