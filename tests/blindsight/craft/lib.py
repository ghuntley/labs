"""Hard-surface modelling helpers for spacecraft. Nose toward +z, +y up.
The hull helpers Body, foil and hard are adapted from tests/neuromancer/art/world/craftlib.py."""
import env, math, random, contextlib
import numpy as np
from scipy.interpolate import PchipInterpolator
from geo import *  # noqa
from geo import _wall
import bl


# ------------------------------------------------------------------ materials
# Mat.tex names a layer of surfaces.py. y = edge wear. mode 'emit' glows with e; x = blink phase+1 for running lights.
def hullm(c='#b9b6ae', r=0.48, m=0.15, sc=1.0, wear=0.5, **k): return Mat('hull', c, r, m, sc=sc, y=wear, **k)
def works(c='#77797c', r=0.45, m=0.6, sc=1.0, wear=0.4, **k): return Mat('works', c, r, m, sc=sc, y=wear, **k)
def pnt(c, r=0.45, m=0.1, wear=0.6, sc=1.0, **k): return Mat('paint', c, r, m, sc=sc, y=wear, **k)
def alloy(c='#a4a7ab', r=0.35, m=1.0, sc=1.0, wear=0.3, **k): return Mat('metal', c, r, m, sc=sc, y=wear, **k)
def dark(c='#34363a', r=0.5, m=0.6, **k): return Mat('metal', c, r, m, y=0.5, **k)
def rub(c='#1d1e20', r=0.75): return Mat('paint', c, r, 0.0, y=0.1)
def ribs(c='#8a8580', r=0.45, m=0.7, sc=1.0, **k): return Mat('ribs', c, r, m, sc=sc, y=0.3, **k)
def foilm(c='#c9a04a', r=0.3, sc=1.0, **k): return Mat('foil', c, r, 1.0, sc=sc, y=0.0, **k)
def tread(c='#6c6e70', sc=1.0, **k): return Mat('tread', c, 0.5, 0.7, sc=sc, y=0.6, **k)
def tiles(c='#3a3836', r=0.7, sc=1.0, **k): return Mat('tiles', c, r, 0.1, sc=sc, y=0.2, **k)
def chitin(c='#4a4244', r=0.45, m=0.4, sc=1.0, **k): return Mat('chitin', c, r, m, sc=sc, y=0.3, **k)
def rockm(c='#7a7470', r=0.9, sc=1.0, **k): return Mat('rock', c, r, 0.0, sc=sc, y=0.0, **k)
def lens(c='#10141a', r=0.08): return Mat('paint', c, r, 0.6, y=0.0)
def lit(c, e=4.0, blink=0.0): return Mat('paint', c, 0.5, 0.0, e=e, mode='emit', x=blink, y=0.0)
def hot(c, e=1.0, r=0.5, m=0.5, tex='ribs', sc=1.0): return Mat(tex, c, r, m, e=e, mode='hot', y=0.0, sc=sc)  # glowing in its hollows


def G(seed=1, bev=0.01):
    g = Geo(seed); g.bev = bev; g.uvoff = 'rand'; g.meta = {}; return g


def curve(keys):
    K = A(keys); K = K[np.argsort(K[:, 0])]
    f = PchipInterpolator(K[:, 0], K[:, 1:], axis=0, extrapolate=False)
    return lambda z: f(np.clip(z, K[0, 0], K[-1, 0]))


class Body:
    """A smooth hull along z. keys: (z, half width, half height, centre y[, centre x]). e < 1 is boxy."""
    def __init__(s, keys, e=1.0, low=1.0, eb=None, shape=None):
        keys = [tuple(k) + (0.0,) * (5 - len(k)) for k in keys]
        s.f = curve(keys); s.z0 = min(k[0] for k in keys); s.z1 = max(k[0] for k in keys); s.e = e; s.eb = eb or e; s.low = low; s.shape = shape
    def p(s, z, a, off=0.0):
        """a=0 is +x, a=pi/2 is the top."""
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
    def skin(s, z0=None, z1=None, a0=0.0, a1=TAU, nz=24, na=24, off=0.0, caps=None, inside=False):
        z0 = s.z0 if z0 is None else z0; z1 = s.z1 if z1 is None else z1
        full = abs(a1 - a0 - TAU) < 1e-6
        t, u = np.meshgrid(np.linspace(0, 1, nz + 1), np.linspace(0, 1, na + 1), indexing='ij')
        P = s.p(z0 + (z1 - z0) * t, a0 + (a1 - a0) * u, off)
        m = grid(P, flip=inside)
        if caps is None: caps = full
        if not caps: return m
        return join([m] + [capr(P[i, :-1], (0, 0, sg)) for i, sg in ((0, -1), (-1, 1))])
    def plate(s, z0, z1, a0, a1, t=0.03, nz=6, na=6, edge=0.12, lift=0.0, taper=0.0):
        """A raised panel on the hull with bevelled rims."""
        ramp = lambda n: np.r_[0, np.linspace(edge, 1 - edge, max(2, n - 1)), 1]
        T_, U_ = np.meshgrid(ramp(nz), ramp(na), indexing='ij')
        k = np.minimum(np.minimum(T_, 1 - T_), np.minimum(U_, 1 - U_)); o = lift + t * np.clip(k / edge, 0, 1) - 0.3 * t
        mid = (a0 + a1) / 2; half = (a1 - a0) / 2 * (1 - taper * T_)
        return grid(s.p(z0 + (z1 - z0) * T_, mid + (U_ * 2 - 1) * half, o))
    def line(s, z0, z1, a, n=16, off=0.0, a1=None):
        t = np.linspace(0, 1, n); return s.p(z0 + (z1 - z0) * t, a + ((a if a1 is None else a1) - a) * t, off)
    def hoop(s, z, n=32, off=0.0, a0=0.0, a1=TAU): return s.p(np.full(n + 1, z), np.linspace(a0, a1, n + 1), off)
    def frame(s, z, a, off=0.0):
        """Frame on the surface: +z outward, +y toward the nose."""
        p = s.p(z, a, off); n = s.n(z, a); y = norm(A((0, 0, 1)) - n * n[2]); x = np.cross(y, n)
        m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, n, p; return m


def capr(r, out):
    r = A(r)
    if np.ptp(r, 0).max() < 1e-5: return None
    c = r.mean(0); k = len(r); I = np.array([(0, 1 + j, 1 + (j + 1) % k) for j in range(k)])
    Q = np.vstack([c, r]); fn = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]]).sum(0)
    if fn @ A(out) < 0: I = I[:, ::-1]
    N = np.tile(norm(out), (k + 1, 1)); return Mesh(Q, N, boxuv(Q, N), I)


def foil(secs, n=8, caps=True, flat=False, back=-1.0):
    """A wing through sections [(x, y, z_lead, chord, thickness)]; the chord runs toward -z."""
    S = A(secs); span = norm(np.gradient(S[:, :3], axis=0))
    t = (1 - np.cos(np.linspace(0, PI, n + 1))) / 2
    prof = 5 * (0.2969 * np.sqrt(t) - 0.126 * t - 0.3516 * t ** 2 + 0.2843 * t ** 3 - 0.1036 * t ** 4)
    if flat: prof = np.minimum(t / 0.3, (1 - t) / 0.7) * 0.5
    tt = np.r_[t[::-1], t[1:]]; pp = np.r_[-prof[::-1], prof[1:]]
    R = []
    for (x, y, z, c, th), d in zip(S, span):
        ch = A((0, 0, back)); up = norm(np.cross(ch, d))
        R.append(A((x, y, z)) + ch * (tt * c)[:, None] + up * (pp * th)[:, None])
    R = A(R); m = grid(R)
    mid = R[len(R) // 2]; nn = m.N.reshape(R.shape)[len(R) // 2]
    if ((mid - mid.mean(0)) * nn).sum() < 0: m = m.flip()
    ms = [m]
    if caps: ms += [capr(R[i, :-1], span[i] * sg) for i, sg in ((0, -1), (-1, 1))]
    return join(ms)


def outward(m, c=None):
    c = m.P.mean(0) if c is None else A(c)
    a, b, d = m.P[m.I[:, 0]], m.P[m.I[:, 1]], m.P[m.I[:, 2]]
    v = (np.cross(b - a, d - a) * ((a + b + d) / 3 - c)).sum()
    return m.flip() if v < 0 else m


def solid(secs):
    S = A(secs); n, k = S.shape[:2]; P = S.reshape(-1, 3).tolist(); I = grid_idx(k, n, wrap_u=True).tolist()
    for i, flip in ((0, True), (n - 1, False)):
        c = len(P); P.append(S[i].mean(0).tolist())
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k; I.append((c, b, a) if flip else (c, a, b))
    P, I = A(P), np.array(I); o = P.mean(0)
    a, b, d = P[I[:, 0]] - o, P[I[:, 1]] - o, P[I[:, 2]] - o
    if (np.cross(b, d) * a).sum() < 0: I = I[:, ::-1]
    return P, I


def hard(secs, bev=0.0, seg=1, angle=30):
    """Faceted hull through 3D rings of equal length, bevelled in Blender."""
    P, I = solid(secs)
    return bl.mod((P, I), ('bevel', bev, seg), angle=angle) if bev else soup(P, I, angle)


def sec(z, pts, sx=1.0, sy=1.0, y=0.0, x=0.0):
    """Ring from a half outline [(x, y)] running from the top centre down the +x side."""
    h = A(pts); full = np.vstack([h, h[-2:0:-1] * (-1, 1)])
    return np.c_[full[:, 0] * sx + x, full[:, 1] * sy + y, np.full(len(full), z)]


def ngon(z, r, n=8, rot=0.0, sy=1.0, x=0.0, y=0.0):
    a = rot + np.arange(n) * TAU / n; return np.c_[x + r * np.cos(a), y + r * np.sin(a) * sy, np.full(n, z)]


def prism(pts, d, bev=0.0, seg=1): return extrude(pts, d, bev, seg, z0=-d / 2)
def flatp(pts, d, bev=0.0, seg=1): return extrude([(x, -z) for x, z in pts], d, bev, seg, z0=-d / 2).xf(Rx(-PI / 2))
def sidep(pts, d, bev=0.0, seg=1): return extrude([(-z, y) for z, y in pts], d, bev, seg, z0=-d / 2).xf(Ry(PI / 2))


def shell(P, t, angle=None, out=None):
    """A thick slab from a grid P[v][u]: both faces and the rim. `out` is a point the top faces away from."""
    P = A(P); top = grid(P)
    if out is not None and ((top.P - A(out)) * top.N).sum() < 0: P = P[:, ::-1]; top = grid(P)
    N = top.N.reshape(P.shape); Q = P - N * t; bot = grid(Q, flip=True)
    ms = [top, bot]; c = P.reshape(-1, 3).mean(0)
    for sl in (np.s_[0, :], np.s_[-1, :], np.s_[:, 0], np.s_[:, -1]):
        R = np.stack([P[sl], Q[sl]]); e = grid(R); ms.append(outward(e, c))
    m = join(ms)
    return soup(m.P, m.I, angle) if angle else m


@contextlib.contextmanager
def mirror(g, ax=0):
    n0 = len(g.parts); yield g
    s = np.ones(3); s[ax] = -1; M = g.M @ Sc(*s) @ np.linalg.inv(g.M)
    for p in g.parts[n0:]: g.parts.append(Part(p.mesh.xf(M), p.mat, p.lit, p.grp, p.lod, p.tag))


def ring_of(g, n, f, a0=0.0):
    """Calls f(i) n times around the z axis; local +y points outward."""
    for i in range(n):
        with g.at(rz=a0 + i * TAU / n): f(i)


def zl(g, mat, prof, x=0, y=0, n=24, **k):
    """Revolve [(r, z)] about z. Travelling toward +z faces outward."""
    return g.add(mat, lathe(prof, n, **k), T(x, y, 0) @ Rx(PI / 2))


def zc(g, mat, z0, z1, r, x=0, y=0, n=20, r2=None, bev=0.0, caps='tb'):
    return g.add(mat, cyl(r, z1 - z0, n, r2, bev, caps, z0), T(x, y, 0) @ Rx(PI / 2))


def band(g, mat, z, r, w, h, x=0, y=0, n=32):
    b = min(w, h) * 0.3
    return zl(g, mat, [(r - h * 0.2, z - w / 2), (r + h - b, z - w / 2), (r + h, z - w / 2 + b), (r + h, z + w / 2 - b), (r + h - b, z + w / 2), (r - h * 0.2, z + w / 2)], x, y, n, angle=40)


def nozzle(g, x, y, z, r, L, mat=None, glowc='#80a8ff', e=8, n=24, petals=0, inner=None, d=-1):
    """Engine bell from the throat at z, opening toward d*z."""
    mat = mat or alloy('#6a6662', 0.4); inner = inner or dark('#2a2726', 0.5)
    th = r * 0.5
    with g.at(x, y, z, ry=PI if d < 0 else 0):
        ts = np.linspace(0, 1, 7); out = [(th + (r - th) * t ** 0.6, L * t) for t in ts]
        zl(g, mat, [(th * 1.05, -L * 0.12)] + out + [(r * 0.95, L)], n=n, angle=40)
        ins = [(q[0] * 0.95, q[1]) for q in out[::-1]]
        zl(g, inner, ins[:4], n=n, angle=60)
        zl(g, lit(glowc, e * 0.3), [(q[0] * 0.99, q[1]) for q in ins[3:]], n=n, angle=60)
        g.add(lit(glowc, e), disc(th * 0.97, n), T(0, 0, L * 0.03) @ Rx(PI / 2))
        for f in (0.25, 0.55, 0.85):
            rr = th + (r - th) * f ** 0.6; g.torus(mat, 0, 0, L * f, rr, r * 0.03, n, 4, axis='z')
        with g.mode(lod=max(g.lod, 1)):
            for i in range(petals):
                a = i * TAU / petals; c, s_ = math.cos(a), math.sin(a)
                g.tube(mat, [(c * q[0] * 1.02, s_ * q[0] * 1.02, q[1]) for q in out], r * 0.022, 4, caps=False)


def tank(g, mat, a, b, r, n=16, strap=None, straps=2, k=0.8):
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); d = min(r * k, L / 3)
    prof = [(r * math.sin(t), d - d * math.cos(t)) for t in np.linspace(0, PI / 2, 6)] + [(r * math.cos(t), L - d + d * math.sin(t)) for t in np.linspace(0, PI / 2, 6)]
    with g.at(m=align(a, b)):
        zl(g, mat, prof, n=n, angle=60)
        if strap:
            for i in range(straps): band(g, strap, d + (L - 2 * d) * (i + 0.5) / straps, r, r * 0.16, r * 0.04, n=n)


def ram(g, mat, a, b, r, piston=None):
    a, b = A(a), A(b); m = a + (b - a) * 0.55
    g.rod(mat, a, m, r, 8); g.rod(piston or alloy('#c8c8c8', 0.2), m, b, r * 0.6, 6)
    g.ball(mat, *a, r * 1.3, 8); g.ball(mat, *b, r * 1.1, 8)


def greeble(g, R, mats, x0, y0, x1, y1, n, h=(0.02, 0.1), s=(0.05, 0.3), bev=0.0, lights=None, z=0.0, lod=1):
    """Machinery scattered over a patch of the xy plane, growing toward +z."""
    with g.mode(lod=max(g.lod, lod)):
        for _ in range(n):
            w, d = min(R.uniform(*s), x1 - x0), min(R.uniform(*s), y1 - y0); x, y = R.uniform(x0, x1 - w), R.uniform(y0, y1 - d); t = R.uniform(*h); m = R.choice(mats); k = R.random()
            if k < 0.5:
                g.box(m, x, y, z - t * 0.2, x + w, y + d, z + t, bev, skip='' if bev else 'z')
                if R.random() < 0.4: g.box(R.choice(mats), x + w * 0.2, y + d * 0.2, z + t, x + w * 0.7, y + d * 0.6, z + t * 1.4, 0, skip='z')
            elif k < 0.65: g.cyl(m, x + w / 2, y + d / 2, z - t * 0.2, min(w, d) / 2, t * 1.4, 10, axis='z', caps='t')
            elif k < 0.8:
                for j in range(4): g.box(m, x, y + d * j / 4, z, x + w, y + d * (j + 0.5) / 4, z + t * 0.7, 0, skip='z')
            else:
                for j in range(2): g.rod(m, (x, y + j * t * 0.6, z + t * 0.25), (min(x1, x + w * 3), y + j * t * 0.6, z + t * 0.25), t * 0.22, 6, caps=False)
            if lights and R.random() < 0.15: g.box(R.choice(lights), x + w * 0.3, y + d * 0.3, z + t, x + w * 0.55, y + d * 0.45, z + t * 1.08 + 0.002, 0, skip='z')


def vents(g, mat, x, y, z, w, h, n=5, d=0.02, back=None):
    g.box(back or rub('#0c0c0d'), x - w / 2, y - h / 2, z - d * 0.3, x + w / 2, y + h / 2, z + d * 0.1, 0, skip='z')
    for i in range(n):
        with g.at(x, y - h / 2 + (i + 0.5) * h / n, z + d * 0.5, rx=0.6): g.cc(mat, 0, 0, 0, w, h / n * 0.9, d * 0.25, 0)


def dish(g, mat, r, d=None, n=24, frame=None):
    """Parabolic dish opening toward +y."""
    d = d or r * 0.3; frame = frame or alloy(); prof = [(r * t, d * t * t) for t in np.linspace(0, 1, 7)]
    g.add(mat, lathe(prof, n, inside=True, angle=60)); g.add(frame, lathe([(a, b - r * 0.03) for a, b in prof] + [(r, d)], n, angle=60))
    f = r * r / (4 * d)
    for i in range(3):
        a = i * TAU / 3; g.rod(frame, (math.cos(a) * r * 0.8, d * 0.64, math.sin(a) * r * 0.8), (0, f, 0), r * 0.015, 4, caps=False)
    g.cyl(frame, 0, f - r * 0.08, 0, r * 0.06, r * 0.14, 8)


def truss(g, mat, a, b, w, r, step=None, sides=4):
    a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); n = max(1, round(L / (step or w * 1.2)))
    C = [(math.cos(i * TAU / sides + PI / 4) * w * 0.7, math.sin(i * TAU / sides + PI / 4) * w * 0.7) for i in range(sides)]
    with g.at(m=align(a, b)):
        for cx, cy in C: g.rod(mat, (cx, cy, 0), (cx, cy, L), r, 5, caps=False)
        for i in range(n):
            z0, z1 = L * i / n, L * (i + 1) / n
            for j in range(sides):
                p, q = C[j], C[(j + 1) % sides]
                if (i + j) % 2: p, q = q, p
                g.rod(mat, (*p, z0), (*q, z1), r * 0.6, 4, caps=False)


def rcs(g, mat, s=0.1):
    """Thruster quad on the xy plane, growing toward +z."""
    g.box(mat, -s, -s, -s * 0.2, s, s, s * 0.8, s * 0.15)
    for a in range(4):
        with g.at(0, 0, s * 0.45, rz=a * PI / 2): g.cyl(dark(), 0, s * 0.9, 0, s * 0.18, s * 0.5, 6, s * 0.32, caps='')


def bolts(g, mat, pts, r, axis='z'):
    with g.mode(lod=2):
        for p in pts: g.cyl(mat, *p, r, r * 0.7, 6, axis=axis, caps='t')


def shade(m, f):
    m = m.copy(); c = A(f(m.P, m.N)); m.C = np.repeat(c[:, None], 3, 1) if c.ndim == 1 else c; return m


def lamp(g, name, p, c, r):
    """A running light the runtime draws as a sprite."""
    g.meta.setdefault('lamps', []).append([*[round(float(v), 3) for v in g.w(p)], c, r, name])
