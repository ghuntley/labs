# Modelling helpers for vehicles and machines. Craft are built with the nose toward -z.
import math, random, contextlib
import numpy as np
from scipy.interpolate import PchipInterpolator
import scene
from scene import *
import art, bl


def curve(keys):
    """[(z, a, b, ...)] -> f(z) giving a smooth array of the other columns."""
    K = A(keys); K = K[np.argsort(K[:, 0])]
    f = PchipInterpolator(K[:, 0], K[:, 1:], axis=0, extrapolate=False)
    return lambda z: f(np.clip(z, K[0, 0], K[-1, 0]))


class Body:
    """A smooth hull along z. keys: (z, half width, half height, centre y[, centre x]).
    e: superellipse exponent (1 round, <1 boxy). low scales the underside."""
    def __init__(s, keys, e=1.0, low=1.0, eb=None, shape=None):
        keys = [tuple(k) + (0.0,) * (5 - len(k)) for k in keys]
        s.f = curve(keys); s.z0 = min(k[0] for k in keys); s.z1 = max(k[0] for k in keys); s.e = e; s.eb = eb or e; s.low = low; s.shape = shape
    def p(s, z, a, off=0.0):
        """Surface point. a=0 is +x, a=pi/2 is the top."""
        z, a = np.broadcast_arrays(A(z), A(a)); q = s.f(z); w, h, cy, cx = q[..., 0], q[..., 1], q[..., 2], q[..., 3]
        c, sn = np.cos(a), np.sin(a); e = np.where(sn < 0, s.eb, s.e)
        x = np.sign(c) * np.abs(c) ** e * w; y = np.sign(sn) * np.abs(sn) ** e * h * np.where(sn < 0, s.low, 1.0)
        if s.shape: x, y = s.shape(z, a, x, y, w, h)
        P = np.stack([cx + x, cy + y, z], -1)
        if np.any(A(off) != 0): P = P + s.n(z, a) * A(off)[..., None]
        return P
    def n(s, z, a):
        z, a = A(z), A(a); dz = (s.z1 - s.z0) * 0.004
        du = s.p(z, a + 0.01) - s.p(z, a - 0.01); dv = s.p(np.minimum(z + dz, s.z1), a) - s.p(np.maximum(z - dz, s.z0), a)
        return norm(np.cross(du, dv))
    def skin(s, z0=None, z1=None, a0=0.0, a1=TAU, nz=24, na=24, off=0.0, caps=None, bulge=0.0, uvk=1.0):
        z0 = s.z0 if z0 is None else z0; z1 = s.z1 if z1 is None else z1
        full = abs(a1 - a0 - TAU) < 1e-6
        t, u = np.meshgrid(np.linspace(0, 1, nz + 1), np.linspace(0, 1, na + 1), indexing='ij')
        Z, An = z0 + (z1 - z0) * t, a0 + (a1 - a0) * u
        o = off + (bulge * np.sin(t * PI) ** 0.7 * (1 if full else np.sin(u * PI) ** 0.7) if bulge else 0)
        P = s.p(Z, An, o) if np.any(A(o) != 0) else s.p(Z, An)
        m = grid(P); m.UV = m.UV * uvk
        if caps is None: caps = full
        if not caps: return m
        ms = [m]
        for i, sg in ((0, -1), (-1, 1)):
            r = P[i, :-1]
            if np.ptp(r, 0).max() < 1e-4: continue
            c = r.mean(0); k = len(r); I = np.array([(0, 1 + j, 1 + (j + 1) % k) for j in range(k)])
            if sg < 0: I = I[:, ::-1]
            Q = np.vstack([c, r]); N = np.tile([0, 0, float(sg)], (k + 1, 1)); ms.append(Mesh(Q, N, boxuv(Q, N) * uvk, I))
        return join(ms)
    def plate(s, z0, z1, a0, a1, t=0.03, nz=8, na=8, edge=0.15, lift=0.0):
        """A raised panel lying on the hull with bevelled rims."""
        ramp = lambda n: np.r_[0, np.linspace(edge, 1 - edge, max(2, n - 1)), 1]
        T_, U_ = np.meshgrid(ramp(nz), ramp(na), indexing='ij')
        k = np.minimum(np.minimum(T_, 1 - T_), np.minimum(U_, 1 - U_)); o = lift + t * np.clip(k / edge, 0, 1) - 0.3 * t
        return grid(s.p(z0 + (z1 - z0) * T_, a0 + (a1 - a0) * U_, o))
    def line(s, z0, z1, a, n=16, off=0.0, a1=None):
        t = np.linspace(0, 1, n); return s.p(z0 + (z1 - z0) * t, a + ((a if a1 is None else a1) - a) * t, off)
    def hoop(s, z, n=32, off=0.0, a0=0.0, a1=TAU): return s.p(np.full(n + 1, z), np.linspace(a0, a1, n + 1), off)
    def frame(s, z, a, off=0.0):
        """Frame on the surface: +z outward, +y toward the tail."""
        p = s.p(z, a, off); n = s.n(z, a); y = norm(A((0, 0, 1)) - n * n[2]); x = np.cross(y, n)
        m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, n, p; return m


def foil(secs, n=10, caps=True, flat=False):
    """A wing through sections [(x, y, z_lead, chord, thickness)]. Span runs along the given points, chord along +z.
    `up` thickness is measured across the span."""
    S = A(secs); P0 = S[:, :3]
    span = norm(np.gradient(P0, axis=0)) if len(S) > 1 else A([[1, 0, 0]])
    t = (1 - np.cos(np.linspace(0, PI, n + 1))) / 2
    prof = 5 * (0.2969 * np.sqrt(t) - 0.126 * t - 0.3516 * t ** 2 + 0.2843 * t ** 3 - 0.1036 * t ** 4)
    if flat: prof = np.minimum(t / 0.3, (1 - t) / 0.7) * 0.5
    tt = np.r_[t[::-1], t[1:]]; pp = np.r_[-prof[::-1], prof[1:]]
    R = []
    for (x, y, z, c, th), d in zip(S, span):
        ch = A((0, 0, 1.0)); up = norm(np.cross(ch, d))
        R.append(A((x, y, z)) + ch * (tt * c)[:, None] + up * (pp * th)[:, None])
    R = A(R)
    # orient outward
    m = grid(R)
    mid = R[len(R) // 2]; cen = mid.mean(0); nn = m.N.reshape(R.shape)[len(R) // 2]
    if ((mid - cen) * nn).sum() < 0: m = m.flip()
    ms = [m]
    if caps:
        for i, sg in ((0, -1), (-1, 1)):
            r = R[i, :-1]; c = r.mean(0); k = len(r); out = span[i] * sg
            I = np.array([(0, 1 + j, 1 + (j + 1) % k) for j in range(k)])
            Q = np.vstack([c, r]); fn = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]]).sum(0)
            if fn @ out < 0: I = I[:, ::-1]
            N = np.tile(out, (k + 1, 1)); ms.append(Mesh(Q, N, boxuv(Q, N), I))
    return join(ms)


def outward(m, c=None):
    """Make sure a closed-ish mesh faces away from its centre."""
    c = m.P.mean(0) if c is None else A(c)
    a, b, d = m.P[m.I[:, 0]], m.P[m.I[:, 1]], m.P[m.I[:, 2]]
    v = (np.cross(b - a, d - a) * ((a + b + d) / 3 - c)).sum()
    return m.flip() if v < 0 else m


def hard(secs, bev=0.0, seg=1, angle=30):
    """Faceted hull through 3D rings of equal length, optionally bevelled in Blender."""
    S = A(secs); n, k = S.shape[:2]; P = S.reshape(-1, 3).tolist(); I = grid_idx(k, n, wrap_u=True).tolist()
    for i, flip in ((0, True), (n - 1, False)):
        c = len(P); P.append(S[i].mean(0).tolist())
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k; I.append((c, b, a) if flip else (c, a, b))
    P, I = A(P), np.array(I)
    a, b, d = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
    if (np.cross(b, d) * a).sum() < 0: I = I[:, ::-1]
    return bl.mod((P, I), ('bevel', bev, seg), angle=angle) if bev else soup(P, I, angle)


def sec(z, pts, sx=1.0, sy=1.0, y=0.0, x=0.0):
    """Ring from half-outline [(x, y)] running from the top centre down the +x side to the bottom centre."""
    h = A(pts); full = np.vstack([h, h[-2:0:-1] * (-1, 1)])
    return np.c_[full[:, 0] * sx + x, full[:, 1] * sy + y, np.full(len(full), z)]


def prism(pts, d, bev=0.0, seg=1):
    """Extruded outline in xy centred on z=0."""
    return extrude(pts, d, bev, seg, z0=-d / 2)
def flatp(pts, d, bev=0.0, seg=1):
    """Plate in the xz plane from [(x, z)], centred on y=0."""
    return extrude([(x, -z) for x, z in pts], d, bev, seg, z0=-d / 2).xf(Rx(-PI / 2))
def sidep(pts, d, bev=0.0, seg=1):
    """Plate in the zy plane from [(z, y)], centred on x=0."""
    return extrude([(-z, y) for z, y in pts], d, bev, seg, z0=-d / 2).xf(Ry(PI / 2))


def wedge(pts, t0, t1, axis=0, bev=0.0):
    """A plate in xz whose thickness runs from t0 at the root (min |x|) to t1 at the tip."""
    m = flatp(pts, 1.0, bev).copy(); x = np.abs(m.P[:, axis]); f = (x - x.min()) / max(np.ptp(x), 1e-6)
    m.P[:, 1] *= t0 + (t1 - t0) * f
    return soup(m.P, m.I, 35)


def taper(m, f):
    m = m.copy(); m.P = f(m.P.copy()); return soup(m.P, m.I, 35)


@contextlib.contextmanager
def mirror(g, ax=0):
    """Everything added inside is repeated on the other side."""
    n0 = len(g.parts); yield g
    s = np.ones(3); s[ax] = -1; M = g.M @ Sc(*s) @ np.linalg.inv(g.M)
    for p in g.parts[n0:]: g.parts.append(Part(p.mesh.xf(M), p.mat, p.lit, p.grp, p.lod, p.tag))


def zlathe(g, mat, prof, x=0, y=0, n=24, **k):
    """Revolve [(r, z)] about the z axis."""
    return g.add(mat, lathe(prof, n, **k), T(x, y, 0) @ Rx(PI / 2))


def nozzle(g, x, y, z, r, L, mat=None, hot='#ff9040', e=8, n=20, petals=0, inner=None):
    """Engine bell opening toward +z from the throat at z."""
    mat = mat or steel('#5a5652', 0.4); inner = inner or iron('#2a2624', 0.5)
    th = r * 0.55
    out = [(th, z - L * 0.1), (th * 1.1, z), (r * 0.8, z + L * 0.35), (r * 0.95, z + L * 0.75), (r, z + L)]
    zlathe(g, mat, out + [(r * 0.95, z + L)], x, y, n, angle=40)
    zlathe(g, inner, [(r * 0.95, z + L), (r * 0.9, z + L * 0.75), (r * 0.74, z + L * 0.35), (th * 0.9, z + L * 0.05)], x, y, n)
    g.add(glow(hot, e), disc(th * 0.95, n), T(x, y, z + L * 0.08) @ Rx(PI / 2))
    zlathe(g, glow(hot, e * 0.35), [(r * 0.8, z + L * 0.5), (th * 0.88, z + L * 0.08)], x, y, n)
    for f in (0.3, 0.6, 0.85): g.torus(mat, x, y, z + L * f, float(np.interp(z + L * f, [q[1] for q in out], [q[0] for q in out])), r * 0.025, n, 4, axis='z')
    for i in range(petals):
        a = i * TAU / petals; c, s_ = math.cos(a), math.sin(a)
        g.tube(mat, [(x + c * q[0] * 1.02, y + s_ * q[0] * 1.02, q[1]) for q in out[1:]], r * 0.02, 4, caps=False)


def tank(g, mat, a, b, r, n=16, band=None, bands=2):
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); d = min(r * 0.8, L / 3)
    prof = [(r * math.sin(t), d - d * math.cos(t)) for t in np.linspace(0, PI / 2, 5)] + [(r * math.cos(t), L - d + d * math.sin(t)) for t in np.linspace(0, PI / 2, 5)]
    with g.at(m=align(a, b)):
        zlathe(g, mat, prof, n=n, angle=60)
        if band:
            for i in range(bands): z = L * (i + 1) / (bands + 1); zlathe(g, band, [(r, z - r * 0.12), (r * 1.05, z - r * 0.1), (r * 1.05, z + r * 0.1), (r, z + r * 0.12)], n=n, angle=30)


def strut(g, mat, a, b, r, piston=None):
    """Hydraulic ram."""
    a, b = A(a), A(b); m = a + (b - a) * 0.55
    g.rod(mat, a, m, r, 10); g.rod(piston or chrome(r=0.2), m, b, r * 0.6, 8)
    g.ball(mat, *a, r * 1.3, 8); g.ball(mat, *b, r * 1.1, 8)


def spring(g, mat, a, b, r, w, turns=7):
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); t = np.linspace(0, 1, turns * 10)
    with g.at(m=align(a, b)): g.tube(mat, np.c_[np.cos(t * turns * TAU) * r, np.sin(t * turns * TAU) * r, t * L], w, 5, caps=False)


def wheel(g, x, y, z, r, w, rim=None, tyre=None, spokes=5, n=28, tread=True, hub=None):
    """Road wheel turning about x; the dressed face looks toward +x."""
    rim = rim or chrome(r=0.2); tyre = tyre or rubber('#1a1a1c', 0.85); ri = r * 0.62; h = w / 2
    with g.at(x, y, z):
        prof = [(ri, -h * 0.85), (r * 0.8, -h), (r * 0.93, -h * 0.97), (r * 0.99, -h * 0.75), (r, -h * 0.4)]
        if tread:
            for q in (-0.3, 0.0, 0.3): prof += [(r, h * (q - 0.06)), (r * 0.975, h * (q - 0.04)), (r * 0.975, h * (q + 0.04)), (r, h * (q + 0.06))]
        prof += [(r, h * 0.4), (r * 0.99, h * 0.75), (r * 0.93, h * 0.97), (r * 0.8, h), (ri, h * 0.85)]
        g.lathe(tyre, 0, 0, 0, prof, n, axis='x', angle=50)
        g.lathe(rim, 0, 0, 0, [(ri * 1.02, h * 0.85), (ri * 0.96, h * 0.9), (ri * 0.92, h * 0.6), (ri * 0.9, -h * 0.2), (ri * 0.3, -h * 0.3), (0, -h * 0.3)], n, axis='x', angle=40)
        g.lathe(rim, 0, 0, 0, [(0, -h * 0.5), (ri, -h * 0.85)], 12, axis='x')
        g.cyl(steel('#707070', 0.4), -h * 0.1, 0, 0, ri * 0.75, h * 0.12, 20, axis='x')
        for i in range(spokes):
            with g.at(rx=i * TAU / spokes):
                g.add(rim, taper(extrude([(-ri * 0.14, ri * 0.2), (ri * 0.14, ri * 0.2), (ri * 0.08, ri * 0.95), (-ri * 0.08, ri * 0.95)], h * 0.3, h * 0.08), lambda P: P).xf(Ry(PI / 2) @ T(0, 0, h * 0.3)))
        g.lathe(hub or rim, 0, 0, 0, [(ri * 0.3, h * 0.1), (ri * 0.28, h * 0.6), (ri * 0.18, h * 0.75), (0, h * 0.8)], 14, axis='x')


def greeble(g, R, x0, y0, x1, y1, n, mats, h=(0.02, 0.1), s=(0.05, 0.3), bev=0.0, lights=None, z=0.0):
    """Scatter machinery over a patch of the xy plane, growing toward +z."""
    for _ in range(n):
        w, d = R.uniform(*s), R.uniform(*s); x, y = R.uniform(x0, max(x0, x1 - w)), R.uniform(y0, max(y0, y1 - d)); t = R.uniform(*h); m = R.choice(mats); k = R.random()
        if k < 0.55: g.box(m, x, y, z, x + w, y + d, z + t, bev, skip='z' if not bev else '')
        elif k < 0.7: g.cyl(m, x + w / 2, y + d / 2, z, min(w, d) / 2, t * 1.2, 10, axis='z', caps='t')
        elif k < 0.85:
            for j in range(3): g.box(m, x, y + d * j / 3, z, x + w, y + d * (j + 0.6) / 3, z + t * 0.6, 0, skip='z')
        else: g.rod(m, (x, y, z + t * 0.3), (min(x1, x + w * 3), y, z + t * 0.3), t * 0.25, 6)
        if lights and R.random() < 0.25: g.box(R.choice(lights), x + w * 0.3, y + d * 0.3, z + t, x + w * 0.5, y + d * 0.5, z + t * 1.1 + 0.002, 0)


def vents(g, mat, x, y, z, w, h, n=5, d=0.02, back=None):
    """Louvre bank in the xy plane."""
    g.box(back or paint('#0a0a0c', 0.8), x - w / 2, y - h / 2, z - d * 0.2, x + w / 2, y + h / 2, z + d * 0.1, 0, skip='z')
    for i in range(n):
        with g.at(x, y - h / 2 + (i + 0.5) * h / n, z + d * 0.5, rx=0.6): g.cc(mat, 0, 0, 0, w, h / n * 0.9, d * 0.25, 0)


def dish(g, mat, r, d=None, n=20):
    d = d or r * 0.35; prof = [(r * t, d * t * t) for t in np.linspace(0, 1, 6)]
    g.add(mat, lathe(prof, n, inside=True)); g.add(mat, lathe([(a, b - r * 0.04) for a, b in prof], n))
    g.rod(steel(), (0, 0, 0), (0, r * 0.7, 0), r * 0.03, 5); g.ball(steel(), 0, r * 0.7, 0, r * 0.07, 6)


def lattice(g, mat, a, b, w, r, step=None, sides=4):
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); n = max(1, round(L / (step or w * 1.2)))
    C = [(math.cos(i * TAU / sides + PI / 4) * w * 0.7, math.sin(i * TAU / sides + PI / 4) * w * 0.7) for i in range(sides)]
    with g.at(m=align(a, b)):
        for cx, cy in C: g.rod(mat, (cx, cy, 0), (cx, cy, L), r, 5, caps=False)
        for i in range(n):
            z0, z1 = L * i / n, L * (i + 1) / n
            for j in range(sides):
                p, q = C[j], C[(j + 1) % sides]
                if i % 2: p, q = q, p
                g.rod(mat, (*p, z0), (*q, z1), r * 0.6, 4, caps=False)


def label(g, text, x, y, z, h, c='#e0e0d0', ry=0.0, f='stencil', a=0.9, wear=0.4):
    n, ar = art.stencil(text, c, f, wear=wear); g.panel(art.dec(n, a), x, y, z, h * ar, h, ry)


def sticker(g, name, x, y, z, w, h=None, ry=0.0, a=1.0, c='#ffffff'):
    g.panel(art.dec(name, a, c), x, y, z, w, h or w / art.aspect(name), ry)


def shade(m, f):
    """Per-vertex colour from f(P, N)."""
    m = m.copy(); c = A(f(m.P, m.N)); m.C = np.repeat(c[:, None], 3, 1) if c.ndim == 1 else c; return m


def suit(g, c='#c8c4b8', acc='#c86020', visor='#c89030', lean=0.25, reach=0.45, pack=True, seat=True):
    """A seated figure in a pressure suit, hips at the origin, facing -z."""
    cl = Mat('quilt', c, sc=0.6, mode='cloth'); hard_ = Mat('fiberglass', c, r=0.35); ac = Mat('fiberglass', acc, r=0.4); k = rubber('#2a2a2c', 0.7)
    up = A((0, math.cos(lean), -math.sin(lean)))
    hip = A((0, 0.1, 0)); chest = hip + up * 0.42; neck = hip + up * 0.6
    with g.at(*hip, rx=-lean):
        g.add(cl, Body([(-0.08, 0.1, 0.08), (0.0, 0.17, 0.12), (0.2, 0.16, 0.12), (0.38, 0.2, 0.14), (0.5, 0.19, 0.12), (0.58, 0.08, 0.08)], 0.8).skin(nz=10, na=16), Rx(-PI / 2))
        g.add(hard_, superellipsoid(0.34, 0.26, 0.27, 0.6, n=14, m=8), T(0, 0.38, -0.01))
        g.cc(ac, 0, 0.36, -0.15, 0.18, 0.12, 0.05, 0.01); g.cc(glow('#40ff90', 2), 0.04, 0.38, -0.177, 0.05, 0.02, 0.005, 0)
        g.add(k, superellipsoid(0.35, 0.06, 0.27, 0.6, n=14, m=4), T(0, 0.14, 0))
        if pack:
            g.cc(hard_, 0, 0.36, 0.22, 0.4, 0.5, 0.2, 0.04, seg=2); g.cc(ac, 0, 0.5, 0.325, 0.3, 0.06, 0.01, 0)
            for sx in (-1, 1): tank(g, steel('#b0b0b0'), (sx * 0.1, 0.14, 0.34), (sx * 0.1, 0.42, 0.34), 0.05, 10)
            with g.at(0, 0.3, 0.322): vents(g, k, 0, 0, 0, 0.1, 0.2, 5)
    g.torus(steel(), *neck, 0.12, 0.025, 16, 6)
    hd = neck + up * 0.13
    g.ball(hard_, *hd, 0.165, 20); g.add(chrome(visor, 0.08), sphere(0.15, 18, 12, t0=0.35), T(hd[0], hd[1] + 0.01, hd[2] - 0.035) @ Rx(-PI / 2))
    g.add(ac, torus(0.166, 0.012, 16, 4, -1.2, 1.2), T(*hd) @ Rz(PI / 2) @ Ry(PI))
    for sx in (-1, 1):
        sh = chest + up * 0.08 + (sx * 0.22, 0, 0); el = sh + (sx * 0.08, -0.24, -reach * 0.4); ha = sh + (sx * 0.02, -0.22, -reach)
        g.ball(hard_, *sh, 0.085, 10); g.tube(cl, spline([sh, el, ha], 4), np.linspace(0.065, 0.05, 9), 10); g.ball(k, *ha, 0.055, 8)
        g.torus(ac, *(el + (ha - el) * 0.5), 0.055, 0.012, 10, 4, axis='z')
        hp = hip + (sx * 0.1, 0, 0); kn = hp + (sx * 0.06, 0.06 if seat else -0.1, -0.42); ft = kn + (sx * 0.01, -0.36, -0.22)
        g.tube(cl, spline([hp, kn, ft], 4), np.linspace(0.09, 0.065, 9), 10); g.ball(hard_, *(kn + (0, 0.03, -0.04)), 0.07, 8)
        g.add(k, superellipsoid(0.12, 0.12, 0.26, 0.5, n=10, m=6), T(ft[0], ft[1] - 0.03, ft[2] - 0.06))


def blink(c, e=6.0, f=0.4): return Mat('plain', c, 0.5, 0, e=e, mode='pulse', x=f)
