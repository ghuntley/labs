"""Mechanical components shared by the machine models."""
import math
import numpy as np
from kit import *


def eye(k, name, r, ch=0, depth=1.0, body='iron', rim='steel', hood=0.0, bolts=0, n=16, gain=1.0, simple=False):
    """Prototype of a sensor eye: a stepped barrel along +Z with a recessed lens at the origin."""
    with k.proto(name):
        L = r * 1.8 * depth
        if simple: prof = [(r * 1.3, -L), (r * 1.45, -L * 0.3), (r * 1.4, r * 0.3), (r * 1.25, r * 0.42), (r * 1.08, r * 0.38), (r * 1.0, -r * 0.05)]
        else: prof = [(r * 1.25, -L), (r * 1.5, -L * 0.6), (r * 1.5, -L * 0.35), (r * 1.68, -L * 0.3), (r * 1.68, -L * 0.1), (r * 1.45, 0.0),
                      (r * 1.42, r * 0.32), (r * 1.3, r * 0.45), (r * 1.14, r * 0.45), (r * 1.05, r * 0.3), (r * 1.0, -r * 0.05)]
        k.lathe(body, prof, axis=(0, 0, 1), n=n, rnd=r * 0.05)
        if not simple: k.lathe(rim, [(r * 1.12, r * 0.3), (r * 1.1, r * 0.36), (r * 1.0, r * 0.3), (r * 0.98, r * 0.05)], axis=(0, 0, 1), n=n, rnd=0, lod=1)
        if hood:
            k.lathe(body, [(r * 1.6, -r * 0.4), (r * 1.78, 0), (r * 1.74, r * hood), (r * 1.6, r * hood), (r * 1.55, 0)], axis=(0, 0, 1), n=n // 2, a0=math.pi * 1.08, a1=math.pi * 1.92, fwd=(0, 1, 0))
        for i in range(bolts):
            a = (i + 0.5) * TAU / bolts; c = (math.cos(a) * r * 1.68, math.sin(a) * r * 1.68, -L * 0.2)
            k.box(rim, c, (r * 0.2, r * 0.28, L * 0.24), b=0, roll=a, lod=1)
        k.lens((0, 0, 0), (0, 0, 1), r * 1.02, ch, n=n, dome=0.28, gain=gain)


def piston(k, a, b, r, body='iron', rod='chrome', split=0.55, n=10, **kw):
    a, b = A(a), A(b); d = b - a; m = a + d * split
    k.cyl(body, a, m, r, n=n, **kw)
    k.cyl(body, a + d * (split - 0.06), m + d * 0.01, r * 1.25, n=n, **kw)
    k.cyl(rod, m, b, r * 0.5, n=max(6, n - 2), caps=False, **kw)
    k.cyl(body, b - d * 0.08, b, r * 0.8, n=n, **kw)


def joint(k, c, axis, r, w, body='iron', hub='steel', n=16, **kw):
    """A hinge drum centred on c."""
    ax = norm(axis); c = A(c); h = w / 2
    prof = [(0, -h * 1.12), (r * 0.45, -h * 1.12), (r * 0.5, -h), (r * 0.85, -h), (r, -h * 0.8), (r, h * 0.8), (r * 0.85, h), (r * 0.5, h), (r * 0.45, h * 1.12), (0, h * 1.12)]
    k.lathe(body, prof, c, ax, n=n, **kw)
    for s in (-1, 1): k.lathe(hub, [(r * 0.3, h * 1.1), (r * 0.3, h * 1.2), (r * 0.22, h * 1.26), (0, h * 1.26)], c, ax * s, n=6, lod=1, **kw)


def bundle(k, mats, path, r, count=4, spread=None, twist=3.0, n=6, seg=16, rib=0.0, **kw):
    """Several cables wound around one path."""
    P = spline(path, seg); t, X, Y = frames(P); spread = r * 1.6 if spread is None else spread
    for i in range(count):
        ph = i * TAU / count + k.r(-0.3, 0.3); u = np.linspace(0, 1, seg); a = ph + u * twist
        sp = spread * (0.6 + 0.6 * np.sin(u * math.pi)) * k.r(0.8, 1.2)
        Q = P + (X * np.cos(a)[:, None] + Y * np.sin(a)[:, None]) * sp[:, None]
        k.tube(mats[i % len(mats)], Q, r * k.r(0.7, 1.2), n=n, rib=rib if i % 2 == 0 else 0, **kw)


def claw(k, mat, pts, w, th, n=10, edge=None, **kw):
    """A curved talon with a flattened, ridged section, tapering to a point."""
    P = spline(pts, n); t = np.linspace(0, 1, n)
    prof = np.array([(1, 0), (0.5, 0.7), (0, 1), (-0.5, 0.7), (-1, 0), (-0.4, -0.6), (0, -0.8), (0.4, -0.6)])
    s = (1 - t) ** 0.8 * 0.97 + 0.03
    side = norm(np.cross(P[-1] - P[0], P[n // 2] - P[0]))
    return k.tube(mat, P, np.c_[w * s * (1 + 0.2 * np.sin(t * 3)), th * s], prof=prof, up=side, hard=50, caps=(True, False), **kw)


def limb(k, L, w, h, shell='shell', core='iron', rod='chrome', seed=0, taper_=0.75, plates=2, cables=True):
    """An armoured limb segment along +Z from 0 to L: spine, overlapping shells, piston and cables."""
    rng = np.random.default_rng(seed)
    H = Hull([(0.04 * L, w * 0.6, -h * 0.6, h * 0.6), (0.25 * L, w * 0.8, -h * 0.75, h * 0.85), (0.7 * L, w * 0.7 * taper_ / 0.8, -h * 0.65, h * 0.7), (0.96 * L, w * 0.5, -h * 0.5, h * 0.5)], p=2.6)
    k.solid('core', H, nu=12, nv=8, caps=True, dens=0.6)
    for i in range(plates):
        z0 = L * (0.1 + 0.78 * i / plates); z1 = z0 + L * 0.86 / plates
        f = fields(seams(2, 2, w * 0.06, w * 0.04), rivets(w * 0.5, w * 0.07, w * 0.04, w * 0.15, 'bt'), hammer(w * 0.015, w * 0.6, seed + i), vent((0.35, 0.3, 0.65, 0.7), 5, w * 0.08, w=w * 0.04) if i == 0 else None)
        k.plate(shell if i % 2 == 0 else 'shell2', H, -0.5, math.pi + 0.5, z0, min(z1, L * 0.95), off=w * 0.12, th=w * 0.22, nu=12, nv=5, shape=taper(1, 0.8),
                lift=lambda s, t: w * 0.25 * (1 - t), field=f, bulge=w * 0.1)
    piston(k, (0, -h * 0.95, L * 0.12), (0, -h * 0.7, L * 0.9), w * 0.2, core, rod)
    if cables:
        for s in (-1, 1):
            k.tube('rubber', [(s * w * 0.5, -h * 0.3, L * 0.05), (s * w * 1.05, -h * 0.5, L * 0.35), (s * w * 0.95, -h * 0.55, L * 0.65), (s * w * 0.45, -h * 0.3, L * 0.95)], w * 0.11, n=6, rib=0.25, smooth=10)
    return H


def clutter(k, S_, u, v, count, size, mats=('iron', 'steel', 'core', 'bronze'), off=0.0, lod=1, fwd=(0, 0, 1)):
    """Small machinery scattered over a surface window."""
    for _ in range(count):
        a, b = k.r(*u), k.r(*v); m = S_.on(a, b, off, fwd); s = size * k.r(0.6, 1.4); mat = k.pick(mats); t = k.r()
        with k.at(m=m), k.using(lod=lod, dens=0.6):
            if t < 0.4: k.box(mat, (0, s * 0.2, 0), (s * k.r(0.6, 1.4), s * 0.6, s * k.r(0.8, 2.2)), skip='y', yaw=k.pick([0, 0, math.pi / 2]))
            elif t < 0.7: k.cyl(mat, (0, s * 0.25, -s), (0, s * 0.25, s), s * 0.35, n=8)
            elif t < 0.85: k.cyl(mat, (0, -s * 0.1, 0), (0, s * 0.5, 0), s * 0.45, s * 0.35, n=8)
            else:
                for j in range(3): k.box(mat, (0, s * 0.2, (j - 1) * s * 0.4), (s * 1.2, s * 0.6, s * 0.15), b=0, skip='y')


def feeler(k, pts, r, n=6, joints=4, mat='iron', **kw):
    """A jointed mechanical feeler."""
    P = spline(pts, joints * 3 + 1); t = np.linspace(0, 1, len(P)); rr = r * (1 - 0.85 * t)
    k.tube(mat, P, rr * np.where(np.arange(len(P)) % 3 == 0, 1.35, 0.9), n=n, hard=50, **kw)


def flat(o=(0, 0, 0), x=(1, 0, 0), y=(0, 0, -1)):
    """A flat surface through o; u runs along x and v along y, in metres. The normal is x cross y."""
    o, x, y = A(o), norm(x), norm(y)
    return Surf(lambda u, v: o + u[..., None] * x + v[..., None] * y if np.ndim(u) else o + u * x + v * y)


def quad(a, b, c, d):
    """Bilinear patch: a (0,0), b (1,0), c (1,1), d (0,1)."""
    a, b, c, d = A(a), A(b), A(c), A(d)
    def f(u, v):
        u = np.asarray(u)[..., None]; v = np.asarray(v)[..., None]
        return (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
    return Surf(f)


def ring_surf(c, axis, prof, fwd=(0, 0, 1)):
    """Surface of revolution through [(r, h)]; u is the angle, v runs 0..1 along the profile."""
    M = onto(c, axis, fwd); P = A(prof); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; d /= d[-1]
    def f(u, v):
        r = np.interp(v, d, P[:, 0]); h = np.interp(v, d, P[:, 1])
        return pt(M, np.stack(np.broadcast_arrays(r * np.cos(u), h, -r * np.sin(u)), -1))
    return Surf(f, eps=2e-3)


def path_surf(pts, w, h=None, up=(1, 0, 0), n=40, p=2.0):
    """A body swept along a spline. w, h: half sizes, scalars or lists per control point. u angle (0 along `up`), v 0..1."""
    C = spline(pts, n); q = np.linspace(0, len(pts) - 1, n)
    def col(x):
        x = np.broadcast_to(A(x), (len(pts),)) if np.ndim(x) == 0 else A(x)
        return interp(np.c_[np.arange(len(pts)), x], q)[:, 0] if len(pts) > 1 else x
    W = col(w); H = col(w if h is None else h)
    t = norm(np.gradient(C, axis=0)); X = norm(A(up) - t * (t @ A(up))[:, None]); Y = np.cross(t, X); e = 2 / p
    def f(u, v):
        i = np.clip(v, 0, 1) * (n - 1); i0 = np.minimum(i.astype(int), n - 2); s = i - i0
        g = lambda Q: Q[i0] * (1 - s[..., None]) + Q[i0 + 1] * s[..., None]
        ww = W[i0] * (1 - s) + W[i0 + 1] * s; hh = H[i0] * (1 - s) + H[i0 + 1] * s
        c, sn = np.cos(u), np.sin(u)
        return g(C) + g(X) * (np.sign(c) * abs(c) ** e * ww)[..., None] + g(Y) * (np.sign(sn) * abs(sn) ** e * hh)[..., None]
    S_ = Surf(f, eps=3e-3); S_.C = C; S_.X = X; S_.Y = Y
    return S_


def swept(back=0.6, front=0.85, skew=0.0):
    """Outline of a swept scale: narrow behind, broad in front."""
    def f(t):
        w = back + (1 - back) * math.sin(min(1, t / 0.6) * math.pi / 2) if t < 0.6 else 1 - (1 - front) * ((t - 0.6) / 0.4) ** 2
        c = 0.5 + skew * (t - 0.5); return c - w / 2, c + w / 2
    return f


def cut(a=0.15, b=0.15, c=0.0, d=0.0):
    """Outline with clipped corners: a, b at the start (left, right), c, d at the end."""
    def f(t):
        lo = max(0, a - t) + max(0, c - (1 - t)); hi = max(0, b - t) + max(0, d - (1 - t)); return lo, 1 - hi
    return f


def armour(seed, s=1.0, nu=2, nv=2, extra=None):
    """Standard pressed detail for an armour plate; s scales it from Sentinel size."""
    return fields(seams(nu, nv, 0.012 * s, 0.01 * s, jitter=0.25, seed=seed), rivets(0.09 * s, 0.013 * s, 0.007 * s, 0.035 * s, 'tb' if seed % 2 else 'lr'),
                  dents(4, 0.12 * s, 0.012 * s, seed), hammer(0.0025 * s, 0.12 * s, seed), extra)


def glow_ring(k, c, axis, r0, r1, h=0.0, ch=0, gain=1.0, n=24, a0=0.0, a1=TAU, seed=None, h1=None, **kw):
    return k.glow(g_lathe([(r1, h), (r0, h if h1 is None else h1)], n, None, a0, a1), ch, gain, seed, m=onto(c, axis), **kw)


def glow_box(k, c, s, ch=0, gain=1.0, m=None, **kw):
    return k.glow(g_box(*s), ch, gain, m=(T(*c) if m is None else m @ T(*c)), **kw)


def glow_quad(k, a, b, c, d, ch=0, gain=1.0, **kw):
    """Emitting quad, counter-clockwise seen from the front."""
    return k.glow(grid(np.array([[a, b], [d, c]], float), uv=np.array([[[0, 0], [1, 0]], [[0, 1], [1, 1]]], float)), ch, gain, **kw)
