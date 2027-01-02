"""Shared building blocks for hand items and free-standing models."""
import os, json, math, random
import numpy as np
from kit import *

ATLAS = json.load(open(os.path.join(HERE, 'labels.json')))
GLOW, SCREEN = 9, 10


def R(key): return ATLAS[key]
def sub(r, u0, v0, u1, v1): return (lerp(r[0], r[2], u0), lerp(r[1], r[3], v0), lerp(r[0], r[2], u1), lerp(r[1], r[3], v1))
def lab(rough=.5, ch=0, col='#ffffff', metal=0.): return Mat(col, rough, metal, g='decal', x=ch)
def uvf(r):
    """Maps 0..1 (v up) into an atlas rectangle."""
    return lambda u, v: np.stack([r[0] + (r[2] - r[0]) * np.asarray(u), r[3] + (r[1] - r[3]) * np.asarray(v)], -1)


def label(p, key, c, w, h, d=(0, 0, 1), up=(0, 1, 0), rough=.5, ch=0, col='#ffffff', metal=0., r=None):
    with p.at(c, R=look(d, up)): return p.decal(r or R(key), w, h, mat=lab(rough, ch, col, metal))


def wrap(p, key, rad, y0, y1, a0=-PI / 2, arc=2 * PI, seg=20, r1=None, rough=.4, ch=0, col='#ffffff', c=(0, 0, 0)):
    """Label wrapped round a vertical cylinder. a0=PI/2-arc/2 centres the label on +Z."""
    with p.at(c): return p.lathe([(rad, y0), (rad if r1 is None else r1, y1)], seg, a0=a0 + PI, arc=arc, uv=R(key) if key else None, mat=lab(rough, ch, col))


def disc(p, key, c, rad, d=(0, 1, 0), n=20, rough=.4, ch=0, turn=0, up=None):
    """Round label facing d."""
    r = R(key); a = np.linspace(0, 2 * PI, n, endpoint=False); P = np.c_[np.cos(a), np.sin(a)]
    A = np.vstack([[0, 0], P]); i = np.arange(n); T = np.c_[np.zeros(n, int), i + 1, (i + 1) % n + 1]
    Q = A @ np.array([[math.cos(turn), math.sin(turn)], [-math.sin(turn), math.cos(turn)]])
    uv = uvf(r)(Q[:, 0] * .5 + .5, Q[:, 1] * .5 + .5)
    with p.at(c, R=look(d, up or ((0, 0, -1) if abs(d[1]) > .9 else (0, 1, 0)))): return p.add(np.c_[A * rad, np.zeros(n + 1)], T, (0, 0, 1), uv, mat=lab(rough, ch))


def sheet(p, w, h, key=None, back=None, nx=4, ny=6, bend=None, rough=.7, col='#e8e4da', c=(0, 0, 0), ch=0, th=0):
    """A sheet of paper in XY facing +Z. bend(u, v)->z offset."""
    U, Vv = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
    Z = bend(U, Vv) if bend else np.zeros_like(U)
    G = np.stack([(U - .5) * w, (Vv - .5) * h, Z], -1) + V(c)
    if key: p.grid(G + [0, 0, th / 2], out=(0, 0, 1), uv=uvf(R(key))(U, Vv), mat=lab(rough, ch))
    else: p.grid(G + [0, 0, th / 2], out=(0, 0, 1), mat=M['paper'](col, r=rough))
    if back: p.grid(G - [0, 0, th / 2], out=(0, 0, -1), uv=uvf(R(back))(1 - U, Vv), mat=lab(rough, ch))
    else: p.grid(G - [0, 0, th / 2], out=(0, 0, -1), mat=M['paper'](col, r=rough))
    return G


def tpoly(p, P, key, z=0, flip=False, rough=.5, box=None, ch=0):
    """Textured flat polygon in XY."""
    P = np.asarray(P, float); lo, hi = (P.min(0), P.max(0)) if box is None else map(np.asarray, box); f = uvf(R(key))
    return p.poly(P, z, flip=flip, uv=lambda A: f((A[:, 0] - lo[0]) / (hi[0] - lo[0]), (A[:, 1] - lo[1]) / (hi[1] - lo[1])), mat=lab(rough, ch))


def turned(p, prof, seg=20, smooth=3, **kw): return p.lathe(prof, seg, smooth=smooth, sharp=70, **kw)


def vessel(p, prof, wall=.003, seg=20, base=.006, mat=None):
    """Open container from an outer profile [(r, y)...] bottom to rim."""
    P = np.asarray(prof, float); inner = [(max(r - wall, .001), max(y, P[0, 1] + base)) for r, y in P[::-1]]
    return p.lathe([(0, P[0, 1])] + [tuple(q) for q in P] + inner + [(0, inner[-1][1])], seg, mat=mat)


def fill(p, prof, level, wall=.004, seg=16, mat=None, base=.007):
    P = np.asarray(prof, float); ys = [y for y in P[:, 1] if y < level] + [level]
    Q = [(max(np.interp(y, P[:, 1], P[:, 0]) - wall, .001), max(y, P[0, 1] + base)) for y in ys]
    return p.lathe([(0, Q[0][1])] + Q + [(0, level)], seg, mat=mat)


def ring(p, c, rad, r, axis='y', seg=20, sides=6, **kw):
    Rm = {'y': np.eye(3), 'z': rotX(PI / 2), 'x': rotZ(PI / 2)}[axis] if isinstance(axis, str) else basis(axis)
    with p.at(c, R=Rm): return p.torus(rad, r, seg, sides, **kw)


def zcyl(p, prof, seg=16, c=(0, 0, 0), **kw):
    """Lathe about +Z; profile [(r, z)...]."""
    with p.at(c, R=rotX(PI / 2)): return p.lathe(prof, seg, **kw)


def xcyl(p, prof, seg=16, c=(0, 0, 0), **kw):
    with p.at(c, R=rotZ(-PI / 2)): return p.lathe(prof, seg, **kw)


def strap(p, path, w, t=.004, up=(0, 0, 1), smooth=4, closed=False, **kw):
    P = spline(path, smooth, closed) if smooth else np.asarray(path, float)
    return p.sweep(P, [(-w / 2, -t / 2), (w / 2, -t / 2), (w / 2, t / 2), (-w / 2, t / 2)], closed=closed, up=up, **kw)


def blobmesh(p, c, r, amp=.1, f=3, seed=0, seg=14, mat=None, flat=None):
    """Lumpy ellipsoid."""
    rng = np.random.default_rng(abs(seed)); r = np.broadcast_to(np.asarray(r, float), 3); rings = max(5, seg // 2 + 2)
    th = np.linspace(-PI / 2, PI / 2, rings + 1)[:, None]; ph = np.linspace(0, 2 * PI, seg, endpoint=False)[None]
    n = np.stack([np.cos(th) * np.cos(ph), np.sin(th) + 0 * ph, -np.cos(th) * np.sin(ph)], -1)
    d = np.zeros(n.shape[:2])
    for _ in range(6): k = nrm(rng.normal(size=3)) * f * rng.uniform(.7, 1.6); d += np.sin(n @ k + rng.uniform(0, 6))
    G = n * r * (1 + amp * d[..., None] / 2.5)
    if flat is not None: G[..., 1] = np.maximum(G[..., 1], flat)
    G = G + V(c); W = np.concatenate([G, G[:, :1]], 1); t = gridtri(*W.shape[:2]); v = W.reshape(-1, 3)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (fn * (v[t].mean(1) - V(c))).sum() < 0: t = t[:, ::-1]
    return p.add(v, t, weld_normals(v, t), mat=mat)


def soft(p, c, size, e=.3, n=8, warp=None, mat=None): return p.pillow(c, size, n=n, e=e, warp=warp, mat=mat)


def outline_solid(p, P, th, bev=.004, seg=2, **kw):
    """Rounded slab from an XY outline, centred on z=0."""
    return p.extrude(P, -th / 2, th / 2, bev=bev, seg=seg, **kw)


def puffy(p, P, th, c=(0, 0, 0), n=4, mat=None, key=None, rough=.5, col=None):
    """Cushioned solid from a star-shaped XY outline, optionally textured on both faces."""
    P = ccw(P); cen = P.mean(0); m = len(P); lo, hi = P.min(0), P.max(0)
    prof = [(0.0, 1), (.5, .97), (.8, .85), (.93, .6), (1., .2)]
    for sg in (1, -1):
        G = np.array([np.c_[cen + (P - cen) * k, np.full(m, sg * th / 2 * z)] for k, z in prof + [(1., 0)]]) + V(c)
        uv = uvf(R(key))((G[..., 0] - c[0] - lo[0]) / (hi[0] - lo[0]), (G[..., 1] - c[1] - lo[1]) / (hi[1] - lo[1])) if key else None
        p.grid(G, out=lambda q: q - V(c) - [cen[0], cen[1], 0], uv=uv, wrap=True, mat=lab(rough) if key else mat)


def chip(p, c, i=0, rad=.02, th=.0035, n=16, R_=None):
    with p.at(c, R=np.eye(3) if R_ is None else R_):
        p.lathe([(rad, -th / 2), (rad, th / 2)], n, uv=R(f'chipe{i}'), mat=lab(.4))
        disc(p, f'chip{i}', (0, th / 2, 0), rad, (0, 1, 0), n); disc(p, f'chip{i}', (0, -th / 2, 0), rad, (0, -1, 0), n)


def stack(p, c, i, k, rad=.02, th=.0035, n=14, jit=.001, seed=0):
    rng = random.Random(seed)
    for j in range(k): chip(p, V(c) + [rng.uniform(-jit, jit), th * (j + .5), rng.uniform(-jit, jit)], i, rad, th, n)


def pcard(p, c, i=0, R_=None, w=.063, h=.088):
    """Playing card in XY, face +Z."""
    with p.at(c, R=np.eye(3) if R_ is None else R_):
        p.decal(R(f'card{i % 8}'), w, h, z=.0003, mat=lab(.35))
        with p.at(ry=PI): p.decal(R('cardback'), w, h, z=.0003, mat=lab(.35))


def die(p, c, s=.018, R_=None):
    with p.at(c, R=np.eye(3) if R_ is None else R_):
        p.box((0, 0, 0), (s, s, s), s * .1, mat=M['gloss']('#a80f19'))
        for n, d in zip((1, 6, 2, 5, 3, 4), ((0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0))):
            i, j = (n - 1) % 3, (n - 1) // 3
            label(p, None, V(d) * (s / 2 + .0002), s * .86, s * .86, d, (0, 0, 1) if d[1] else (0, 1, 0), .15, r=sub(R('dice'), i / 3 + .01, j / 2 + .015, (i + 1) / 3 - .01, (j + 1) / 2 - .015))


def bounds(m):
    v = np.vstack([k.v for q in m.parts.values() for L in q.g.values() for k in L]); return v.min(0), v.max(0)


def shift(m, d):
    for q in m.parts.values():
        for L in q.g.values():
            for k in L: k.v = k.v + V(d)


GLASS = Mat('#dfe8ea', .05, g='glass')
LIQ = lambda c, r=.1: Mat(c, r, 0, 'none', 0)
