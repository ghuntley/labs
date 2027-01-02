"""Modelling helpers shared by the lanes owner's sets, props and vehicles."""
import os, sys, json, math, contextlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(HERE, '../..')))
from kit import *
import kit

RECTS = {}
for _f in ('rects.json', 'look_rects.json'):
    if os.path.exists(os.path.join(HERE, _f)): RECTS.update(json.load(open(os.path.join(HERE, _f))))
TAU = 2 * math.pi


@contextlib.contextmanager
def fine(m, sub=0):
    o = m.sub; m.sub = sub
    try: yield m
    finally: m.sub = o


def pic(m, atlas, name, x, y, z, w, h=None, owner='lanes', tint=None):
    """A panel from an atlas, facing +Z, centred on (x, y)."""
    r = RECTS[atlas][name]; m.m(f'{owner}_{atlas}', tint)
    m.card(x, y - h / 2, z, w, h, r)


def flat(m, atlas, name, x, y, z, w, d, owner='lanes', tint=None):
    """A panel lying face up, its top toward -Z."""
    u0, v0, u1, v1 = RECTS[atlas][name]; m.m(f'{owner}_{atlas}', tint)
    m.quad((x - w / 2, y, z + d / 2), (x + w / 2, y, z + d / 2), (x + w / 2, y, z - d / 2), (x - w / 2, y, z - d / 2), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], sub=0)


def rrect(w, h, r, n=4, cx=0, cy=0):
    """Rounded rectangle outline, counter-clockwise."""
    r = min(r, w / 2 - 1e-5, h / 2 - 1e-5); P = []
    for (sx, sy, a) in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        ox, oy = cx + sx * (w / 2 - r), cy + sy * (h / 2 - r)
        for i in range(n + 1):
            t = (a + i / n) * math.pi / 2; P.append((ox + r * math.cos(t), oy + r * math.sin(t)))
    return np.array(P)


def circle(r, n=16, cx=0, cy=0, ry=None):
    ry = r if ry is None else ry
    return np.array([(cx + r * math.cos(TAU * i / n), cy + ry * math.sin(TAU * i / n)) for i in range(n)])


def inset(P, d):
    """Offsets a closed counter-clockwise outline inward by d."""
    P = np.asarray(P, float); a = nrm(P - np.roll(P, 1, 0)); b = nrm(np.roll(P, -1, 0) - P)
    na = np.c_[-a[:, 1], a[:, 0]]; nb = np.c_[-b[:, 1], b[:, 0]]; n = nrm(na + nb)
    k = np.maximum((n * na).sum(1), .5)
    return P + n * (d / k)[:, None]


def loft(m, rings, closed=True, caps=(True, True), uv=None, c=None, flip=False, sharp=None):
    """Skin through a list of rings (each Nx3). Rings run counter-clockwise seen from the last ring.
    `sharp` lists ring indices where the shading breaks."""
    R = np.asarray(rings, float)
    if sharp:
        cuts = [0] + sorted(set(i for i in sharp if 0 < i < len(R) - 1)) + [len(R) - 1]
        for a, b in zip(cuts, cuts[1:]):
            loft(m, R[a:b + 1], closed, (False, False), None if uv is None else np.asarray(uv)[a:b + 1], None if c is None else np.asarray(c)[a:b + 1], flip)
        if caps[0] or caps[1]: _caps(m, R, caps, flip)
        return
    G = np.concatenate([R, R[:, :1]], 1) if closed else R
    if uv is not None:
        uv = np.asarray(uv, float)
        if closed and uv.shape[1] == R.shape[1]: uv = np.concatenate([uv, uv[:, :1]], 1)
    if c is not None:
        c = np.asarray(c, float)
        if closed and c.shape[1] == R.shape[1]: c = np.concatenate([c, c[:, :1]], 1)
    r, cc, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, cc)
    # gridtri winds (a, b, e): b is the next point on the ring, e the next ring
    if flip: t = t[:, ::-1]
    n = vnormals(v, t).reshape(r, cc, 3)
    if closed:
        s = nrm(n[:, 0] + n[:, -1]); n[:, 0] = s; n[:, -1] = s
    if uv is None:
        k = TILE.get(m.mat, 1) or 1
        du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
        dv = np.concatenate([np.zeros((1, cc)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
        uv = np.stack([du, dv], -1) / k
    m.add(v, t, n.reshape(-1, 3), uv.reshape(-1, 2), None if c is None else c.reshape(-1, 3))
    if caps[0] or caps[1]: _caps(m, R, caps, flip)


def _caps(m, R, caps, flip):
    for i, on, sg in ((0, caps[0], -1), (-1, caps[1], 1)):
        if not on: continue
        P = R[i]; ctr = P.mean(0)
        nn = sum(np.cross(P[j] - ctr, P[(j + 1) % len(P)] - ctr) for j in range(len(P)))
        if np.linalg.norm(nn) < 1e-12: continue
        nn = nrm(nn) * sg * (-1 if flip else 1)
        cap(m, P, nn)


def cap(m, P, nn, uv=None):
    P = np.asarray(P, float); nn = nrm(nn)
    ax = np.abs(nn).argmax(); i, j = [(1, 2), (2, 0), (0, 1)][ax]; sg = 1 if nn[ax] > 0 else -1
    t = triangulate2(P[:, [i, j]] * [1, sg])
    k = TILE.get(m.mat, 1) or 1
    m.add(P, t, np.broadcast_to(nn, P.shape), P[:, [i, j]] / k if uv is None else uv)


def slabx(m, P, y0, y1, bev=.01, seg=2, bottom=False, top=True):
    """Extrudes an (x, z) outline upward with rounded top and bottom edges."""
    P = np.asarray(P, float)
    # counter-clockwise seen from above means clockwise in (x, z)
    if area(P) > 0: P = P[::-1]
    Q = P[::-1]  # counter-clockwise in (x, z) for insetting
    bev = min(bev, (y1 - y0) / 2 - 1e-5)
    rings = []
    def ring(d, y):
        I = inset(Q, d)[::-1] if d else P; rings.append(np.c_[I[:, 0], np.full(len(I), y), I[:, 1]])
    if bev > 1e-5:
        if bottom:
            for i in range(seg + 1): a = i / seg * math.pi / 2; ring(bev * (1 - math.sin(a)), y0 + bev * (1 - math.cos(a)))
        else: ring(0, y0)
        for i in range(seg + 1): a = i / seg * math.pi / 2; ring(bev * (1 - math.cos(a)), y1 - bev * (1 - math.sin(a)))
    else: ring(0, y0); ring(0, y1)
    loft(m, rings, caps=(bottom, top))


def slabz(m, P, z0, z1, bev=.01, seg=2, back=False, front=True):
    """Extrudes an (x, y) outline along +Z with rounded edges."""
    P = np.asarray(P, float)
    with m.at(R=np.array([[1, 0, 0], [0, 0, -1.], [0, 1, 0]])):  # local y -> z, local z -> -y
        slabx(m, np.c_[P[:, 0], -P[:, 1]], z0, z1, bev, seg, back, front)


def slabside(m, P, x0, x1, bev=.01, seg=2):
    """Extrudes a (z, y) outline along X, rounded on both sides."""
    P = np.asarray(P, float)
    with m.at(R=np.array([[0, 1, 0], [0, 0, -1.], [-1, 0, 0]])):  # local x -> -z, local y -> x, local z -> -y
        slabx(m, np.c_[-P[:, 0], -P[:, 1]], x0, x1, bev, seg, True, True)


def sweep(m, path, prof, closed=True, caps=(True, True), up=(0, 1, 0), scale=None, sharp=None, c=None):
    """Sweeps a 2D profile (side, up) along a path. `side` points to the right of travel."""
    path = np.asarray(path, float); prof = np.asarray(prof, float)
    if closed and area(prof) < 0: prof = prof[::-1]
    T = nrm(np.gradient(path, axis=0)); rings = []
    for i, p in enumerate(path):
        X = nrm(np.cross(T[i], up)); Y = np.cross(X, T[i]); k = 1 if scale is None else scale[i]
        rings.append(p + prof[:, :1] * X * k + prof[:, 1:] * Y * k)
    # seen from ahead, X is to the left, so counter-clockwise (X, Y) is clockwise from ahead
    loft(m, rings, closed, caps, flip=True, sharp=sharp, c=c)


def torus(m, x, y, z, R, r, n=20, k=8, a0=0, a1=TAU):
    full = abs(a1 - a0 - TAU) < 1e-6
    P = [(x + R * math.cos(a0 + (a1 - a0) * i / n), y, z + R * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    m.tube(P, r, k, caps=not full)


def starpts(r0, r1, n, alt=None, rot=math.pi / 2):
    return np.array([((r0 if i % 2 else (alt if alt and (i // 2) % 2 else r1)) * math.cos(rot + i * math.pi / n), (r0 if i % 2 else (alt if alt and (i // 2) % 2 else r1)) * math.sin(rot + i * math.pi / n)) for i in range(2 * n)])


def starburst(m, r, c, c2='#ffd040', n=8, glow='neon', back='#1a1a22', depth=.08, k=1.):
    """A googie starburst fixture on a wall, facing +Z, centred on the origin."""
    with fine(m):
        P = starpts(r * .26, r, n, r * .62)
        m.m('metal', back); m.extrude(P * 1.12, 0, depth)
        m.m(glow, col(c) * k); m.extrude(P * .92, depth, depth + .03)
        m.m(glow, col(c2) * k); m.extrude(starpts(r * .16, r * .42, n, r * .28), depth + .03, depth + .05)
        m.m('metal', back)
        for i in range(0, 2 * n, 4):
            a = P[i]; m.rod((a[0] * .3, a[1] * .3, depth * .5), (a[0] * 1.25, a[1] * 1.25, depth * .5), r * .018, 4, r * .006)


def warp(m, fn, since=None):
    """Moves every vertex added since `since` (from mark()) through fn(points) -> points, in world space."""
    for mat, L in m.g.items():
        for i in range((since or {}).get(mat, 0), len(L)):
            v, n, uv, c, t = L[i]; v2 = fn(v.copy())
            # carry normals through the local deformation
            e = 1e-3; d = (fn(v + n * e) - v2) / e
            L[i] = (v2, nrm(d), uv, c, t)


def mark(m): return {k: len(L) for k, L in m.g.items()}


def recolor(m, fn, since=None, mats=None):
    for mat, L in m.g.items():
        if mats and mat not in mats: continue
        for i in range((since or {}).get(mat, 0), len(L)):
            v, n, uv, c, t = L[i]; L[i] = (v, n, uv, fn(v, n, np.array(c)), t)


def remap(m, rect, since=None):
    """Squeezes 0..1 UVs added since `since` into an atlas rect."""
    u0, v0, u1, v1 = rect
    for mat, L in m.g.items():
        for i in range((since or {}).get(mat, 0), len(L)):
            v, n, uv, c, t = L[i]; q = np.clip(uv, 0, 1)
            L[i] = (v, n, np.c_[u0 + q[:, 0] * (u1 - u0), v0 + q[:, 1] * (v1 - v0)], c, t)


def lathe_uv(m, prof, seg=16, x=0, y=0, z=0, rect=(0, 0, 1, 1), a0=0, a1=TAU):
    """A lathe whose UVs run around (u) and up (v) inside an atlas rect. u increases to the viewer's right."""
    prof = np.asarray(prof, float); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]); L /= max(L[-1], 1e-9)
    A = np.linspace(a0, a1, seg + 1); u0, v0, u1, v1 = rect
    G = np.stack([x + prof[:, :1] * np.sin(A), np.broadcast_to(y + prof[:, 1:], (len(prof), seg + 1)), z + prof[:, :1] * np.cos(A)], -1)
    uv = np.stack([np.broadcast_to(u0 + (u1 - u0) * np.linspace(0, 1, seg + 1), G.shape[:2]), np.broadcast_to((v0 + (v1 - v0) * L)[:, None], G.shape[:2])], -1)
    r, cc, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, cc)
    d = np.diff(prof, axis=0); sn = nrm(np.stack([d[:, 1], -d[:, 0]], 1)); vn = np.zeros_like(prof); vn[:-1] += sn; vn[1:] += sn; vn = nrm(vn)
    n = np.stack([vn[:, :1] * np.sin(A), np.broadcast_to(vn[:, 1:], G.shape[:2]), vn[:, :1] * np.cos(A)], -1)
    m.add(v, t, n.reshape(-1, 3), uv.reshape(-1, 2))


def disc(m, x, y, z, r, rect, n=24, ry=None):
    """A round picture facing +Z."""
    ry = ry or r; u0, v0, u1, v1 = rect; A = np.linspace(0, TAU, n + 1)[:-1]
    v = np.vstack([[x, y, z], np.c_[x + r * np.cos(A), y + ry * np.sin(A), np.full(n, z)]])
    uv = np.vstack([[(u0 + u1) / 2, (v0 + v1) / 2], np.c_[u0 + (u1 - u0) * (.5 + .5 * np.cos(A)), v0 + (v1 - v0) * (.5 + .5 * np.sin(A))]])
    m.add(v, [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)], np.tile([0, 0, 1.], (n + 1, 1)), uv)
