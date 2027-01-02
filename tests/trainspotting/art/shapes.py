"""Modelling helpers for props and vehicles: lofts, rounded outlines, swept sections, labels and grime."""
import math
import numpy as np
from kit import *
import labels as LB

PI = math.pi
H90 = PI / 2


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def lerp(a, b, t): return a + (b - a) * t


def rc(m, x, y, z, w, h, d, r=.01, seg=1):
    """Rounded box centred in x, z and standing on y."""
    m.rbox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, r, seg)


def bx(m, x, y, z, w, h, d): m.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, bev=-1)


def Q(m, x0, y0, x1, y1, z=0.):
    """Flat rectangle facing +Z."""
    m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), sub=0)


def F(m, x0, z0, x1, z1, y=0.):
    """Flat rectangle facing up."""
    m.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), sub=0)


def label(m, k, x, y, z, w, h=None, lit=False, tint=None, part=(0, 0, 1, 1), flip=False):
    """A printed label facing +Z, centred on (x, y)."""
    h = h or w / LB.aspect(k); u0, v0, u1, v1 = LB.rect(k, *part)
    if flip: u0, u1 = u1, u0
    with m.use('lit' if lit else 'labels', tint): m.card(x, y - h / 2, z, w, h, (u0, v0, u1, v1))


def toplabel(m, k, x, y, z, w, d=None, ry=0, **kw):
    """A label lying face up, its top toward -Z."""
    with m.at(x, y, z, ry=ry, rx=-H90): label(m, k, 0, 0, 0, w, d, **kw)


def luv(k, U, V_, part=(0, 0, 1, 1)):
    u0, v0, u1, v1 = LB.rect(k, *part); return np.stack([u0 + (u1 - u0) * np.asarray(U), v0 + (v1 - v0) * np.asarray(V_)], -1)


def wrap(m, k, r, y0, y1, r2=None, a0=-PI, a1=PI, seg=16, x=0, z=0, sz=1., tint=None, part=(0, 0, 1, 1), lit=False):
    """A label wrapped round an upright cylinder, centred on +Z."""
    r2 = r if r2 is None else r2; a = np.linspace(a0, a1, seg + 1)
    G = np.array([[(x + rr * math.sin(t), y, z + rr * math.cos(t) * sz) for t in a] for rr, y in ((r, y0), (r2, y1))])
    U, V_ = np.meshgrid(np.linspace(0, 1, seg + 1), [0, 1])
    with m.use('lit' if lit else 'labels', tint): m.sheet(G, lambda c: c - [x, (y0 + y1) / 2, z], luv(k, U, V_, part))


def disc(m, x, y, z, r, seg=16, k=None, lit=False, ry=1.):
    """Flat disc facing +Z, optionally carrying a label."""
    a = np.linspace(0, 2 * PI, seg, endpoint=False); c, s = np.cos(a), np.sin(a)
    v = np.vstack([[x, y, z], np.stack([x + r * c, y + r * ry * s, np.full(seg, z)], 1)])
    t = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
    uv = luv(k, np.r_[.5, .5 + .5 * c], np.r_[.5, .5 + .5 * s]) if k else None
    if k:
        with m.use('lit' if lit else 'labels'): m.add(v, t, np.tile([0, 0, 1.], (seg + 1, 1)), uv)
    else: m.add(v, t, np.tile([0, 0, 1.], (seg + 1, 1)))


def rrect(w, h, r, n=3, cx=0, cy=0):
    """Outline of a rounded rectangle, counter-clockwise."""
    r = min(r, w / 2 - 1e-5, h / 2 - 1e-5); out = []
    for sx, sy, a in ((1, -1, -H90), (1, 1, 0), (-1, 1, H90), (-1, -1, PI)):
        out += arc(cx + sx * (w / 2 - r), cy + sy * (h / 2 - r), r, a, a + H90, n)
    return np.array(out)


def oval(w, h, n=20, sq=1., cx=0, cy=0):
    a = np.linspace(0, 2 * PI, n, endpoint=False); q = lambda t: np.sign(t) * np.abs(t) ** sq
    return np.stack([cx + w / 2 * q(np.cos(a)), cy + h / 2 * q(np.sin(a))], 1)


def roundpoly(pts, r, n=3):
    """Rounds the corners of a polygon. r may be one radius or one per corner."""
    P = np.asarray(pts, float); R = np.broadcast_to(np.asarray(r, float), (len(P),)); out = []
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
        if R[i] <= 0: out.append(b); continue
        da, dc = a - b, c - b; la, lc = np.linalg.norm(da), np.linalg.norm(dc); k = min(R[i], la * .49, lc * .49)
        p0, p1 = b + da / la * k, b + dc / lc * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * p0 + 2 * t * (1 - t) * b + t * t * p1)
    return np.array(out)


def inset(P, d):
    """Moves a closed outline inward by d."""
    P = np.asarray(P, float)
    if area(P) < 0: d = -d
    e0 = nrm(P - np.roll(P, 1, 0)); e1 = nrm(np.roll(P, -1, 0) - P)
    n0 = np.stack([-e0[:, 1], e0[:, 0]], 1); n1 = np.stack([-e1[:, 1], e1[:, 0]], 1); n = nrm(n0 + n1)
    return P + n * d / np.maximum((n * n0).sum(1, keepdims=True), .5)


def skin(m, rings, closed=True, caps=(False, False), c=None, uv=None, out=None):
    """Lofts a surface through rings of equal length. Faces point away from each ring's centre unless `out` says otherwise."""
    R = np.asarray(rings, float)
    if closed: R = np.concatenate([R, R[:, :1]], 1)
    r, k, _ = R.shape; v = R.reshape(-1, 3); t = gridtri(r, k)
    cen = R.mean(1); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); tc = v[t].mean(1)
    if out is None: o = tc - cen[t[:, 0] // k]
    elif callable(out): o = out(tc)
    else: o = np.broadcast_to(np.asarray(out, float), tc.shape)
    if (f * o).sum() < 0: t = t[:, ::-1]
    if uv is None:
        kk = TILE.get(m.mat, 1) or 1
        du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(R, axis=1), axis=2), 1)], 1)
        dv = np.concatenate([np.zeros((1, k)), np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=2), 0)], 0)
        uv = np.stack([du, dv], -1) / kk
    uv = np.asarray(uv, float)
    if closed and uv.shape[1] == k - 1: uv = np.concatenate([uv, uv[:, :1]], 1)
    cc = None
    if c is not None:
        cc = np.asarray(c, float)
        if closed and cc.shape[1] == k - 1: cc = np.concatenate([cc, cc[:, :1]], 1)
    n = vnormals(v, t).reshape(r, k, 3)
    if closed: e = nrm(n[:, 0] + n[:, -1]); n[:, 0] = n[:, -1] = e
    m.add(v, t, n.reshape(-1, 3), uv.reshape(-1, 2), None if cc is None else cc.reshape(-1, 3))
    for i, j, on in ((0, 1, caps[0]), (r - 1, r - 2, caps[1])):
        if on: m.face(R[i, :-1] if closed else R[i], cen[i] - cen[j] if np.linalg.norm(cen[i] - cen[j]) > 1e-9 else (0, 1, 0))
    return R


def stack(m, outline, prof, caps=(True, True), c=None):
    """Upright solid from an (x, z) outline. Each entry of prof is (y, s) or (y, sx, sz[, dz])."""
    O = np.asarray(outline, float); cen = O.mean(0); rings = []
    for e in prof:
        y, sx = e[0], e[1]; sz = e[2] if len(e) > 2 else sx; dz = e[3] if len(e) > 3 else 0
        q = cen + (O - cen) * [sx, sz]; rings.append(np.stack([q[:, 0], np.full(len(q), y), q[:, 1] + dz], 1))
    return skin(m, rings, caps=caps, c=c)


def slabx(m, pts, x0, x1, r=.01, n=2):
    """Side profile in (z, y) extruded across X with rounded edges."""
    P = np.asarray(pts, float); r = min(r, (x1 - x0) / 2 - 1e-4)
    prof = [(x0 + r - r * math.cos(a), r - r * math.sin(a)) for a in np.linspace(0, H90, n + 1)]
    prof += [(x1 - r + r * math.sin(a), r - r * math.cos(a)) for a in np.linspace(0, H90, n + 1)]
    rings = [np.stack([np.full(len(P), x), q[:, 1], q[:, 0]], 1) for x, d in prof for q in [inset(P, d)]]
    skin(m, rings)
    m.face(rings[0], (-1, 0, 0)); m.face(rings[-1], (1, 0, 0))


def slabz(m, pts, z0, z1, r=.01, n=2):
    """Front profile in (x, y) extruded along Z with rounded edges."""
    P = np.asarray(pts, float)
    with m.at(R=rotY(-H90)): slabx(m, P * [-1, 1], z0, z1, r, n)


def slaby(m, pts, y0, y1, r=.01, n=2):
    """Plan profile in (x, z) extruded upward with rounded edges."""
    P = np.asarray(pts, float)
    with m.at(R=rotZ(H90)): slabx(m, np.stack([P[:, 1], -P[:, 0]], 1), y0, y1, r, n)


def sweep(m, path, sec, up=(0, 1, 0), caps=True, closed=False, scale=None):
    """Sweeps a 2D section (across, up) along a path."""
    P = np.asarray(path, float); S = np.asarray(sec, float)
    if closed: P = np.vstack([P, P[:1]])
    T = nrm(np.gradient(P, axis=0))
    if closed: T[0] = T[-1] = nrm(P[1] - P[-2])
    sc = np.ones(len(P)) if scale is None else np.broadcast_to(scale, (len(P),))
    rings = []
    for i, p in enumerate(P):
        u = V(up) if abs(T[i] @ V(up)) < .98 else V(1, 0, 0)
        x = nrm(np.cross(u, T[i])); y = np.cross(T[i], x)
        rings.append(p + (S[:, :1] * x + S[:, 1:] * y) * sc[i])
    return skin(m, rings, caps=(caps and not closed, caps and not closed))


def hoop(m, x, y, z, r, t, n=20, seg=6, axis='y', a0=0, a1=2 * PI):
    a = np.linspace(a0, a1, n + 1); c, s, o = r * np.cos(a), r * np.sin(a), np.zeros(n + 1)
    P = {'y': (c, o, s), 'x': (o, c, s), 'z': (c, s, o)}[axis]
    m.tube(np.stack(P, 1) + [x, y, z], t, seg)


def pipe(m, pts, r, seg=8, n=4, caps=False): m.tube(spline(pts, n), r, seg, caps)


def soft(m, x, y, z, w, h, d, sq=.5, n=(20, 10), wob=0., seed=0, shade=.15, flat=None, fn=None):
    """A soft superellipsoid centred at (x, y, z). sq near 1 is round, near .2 boxy. fn(P) may reshape unit coordinates."""
    a, b = np.meshgrid(np.linspace(0, 2 * PI, n[0] + 1), np.linspace(-H90, H90, n[1] + 1))
    q = lambda t, e: np.sign(t) * np.abs(t) ** e
    e1, e2 = (sq, sq) if np.isscalar(sq) else sq
    P = np.stack([q(np.cos(b), e1) * q(np.cos(a), e2), q(np.sin(b), e1), q(np.cos(b), e1) * q(np.sin(a), e2)], -1)
    f = (np.sin(P[..., 0] * 5 + seed) * np.sin(P[..., 1] * 6 + seed * 2) + .6 * np.sin(P[..., 2] * 9 + P[..., 0] * 7 + seed * 3)) / 1.6
    G = P * (1 + wob * f)[..., None]
    if fn: G = fn(G)
    if flat is not None: G[..., 1] = np.maximum(G[..., 1], flat)
    G = G * [w / 2, h / 2, d / 2] + [x, y, z]
    c = m.tint * np.clip(1 + shade * f - shade * .8 * (P[..., 1] < -.3), .5, 1.3)[..., None]
    m.sheet(G, lambda cc: cc - [x, y, z], c=c)


def grime(m, k=.3, y1=.5, tint=(.55, .5, .42), mats=None, seed=0, blotch=0.):
    """Darkens vertex colours toward the ground and mottles them."""
    tint = np.asarray(tint)
    for mat, L in m.g.items():
        if (mats and mat not in mats) or mat in ('glow', 'lit', 'clear', 'headlamp', 'beacon', 'window', 'decal', 'decal2'): continue
        for i, (v, n, uv, c, t) in enumerate(L):
            x, y, z = v.T; f = .5 + .25 * np.sin(x * 7.1 + y * 5.3 + seed) * np.sin(z * 6.3 - y * 4.1 + seed * 2) + .25 * np.sin(x * 17 + z * 13 + y * 11 + seed)
            g = np.clip(k * (1 - sstep(0, y1, y + (f - .5) * y1 * .6)) + blotch * sstep(.45, .9, f), 0, 1)[:, None]
            L[i] = (v, n, uv, c * (1 - g + g * tint), t)


def fold(m, table):
    """Merges look-alike finishes to save draw calls."""
    for a, b in table.items():
        if a in m.g and b in m.g: m.g[b] += m.g.pop(a)


def mirror(m, fn):
    for s in (1, -1):
        with m.at(sc=(s, 1, 1)): fn(s)


def side(m, s, x=0, y=0, z=0):
    """Frame on the flank of a body: local +Z points out along s*X and local +X runs to the viewer's right."""
    return m.at(s * x, y, z, ry=s * H90)
