"""Geometry kit for the finale sets and models. Runs inside Blender (`blender -b --python <script>.py`).

Everything is authored in game space (Y up, metres, yaw 0 faces +Z) and accumulated per group and
material, then turned into Blender meshes, optionally given baked vertex occlusion, and exported with
tests/the-matrix/tools/mxb.py.

Materials
  k.lib(key, id, **extras)      shared library material -> lib_<id>__<key>, UV0 in metres
  k.col(key, '#rrggbb', cls)    colour stored per vertex over one of a few shared detail surfaces (tex_detail.py)
  k.tex(key, name, **extras)    texture from assets/finale/tex, bound at runtime (material tx_<name>__<key>)
  k.glow(key, '#rrggbb', k)     emissive
"""
import bpy, bmesh, math, os, sys, json, random, contextlib
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../tools'))
import mxb

OUT = os.path.join(mxb.GAME, 'assets/finale')
TAU = math.tau
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def rgb(h):
    if not isinstance(h, str): return np.array(h, float)
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def lin(c):
    c = np.asarray(c, float); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def T(x=0, y=0, z=0):
    m = np.eye(4); m[:3, 3] = (x, y, z); return m


def S(x=1, y=None, z=None):
    return np.diag([x, x if y is None else y, x if z is None else z, 1.0])


def R(yaw=0, pitch=0, roll=0):
    """Rotation in radians, order Y X Z like three.js 'YXZ'."""
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]); Rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    m = np.eye(4); m[:3, :3] = Ry @ Rx @ Rz; return m


def align(d, up=(0, 1, 0)):
    """Matrix taking +Y onto direction d."""
    d = np.asarray(d, float); d = d / (np.linalg.norm(d) + 1e-12)
    ref = np.array([0, 0, 1.0]) if abs(d[2]) < 0.9 else np.array([1.0, 0, 0])
    x = np.cross(d, ref); x /= np.linalg.norm(x); z = np.cross(x, d)
    m = np.eye(4); m[:3, 0] = x; m[:3, 1] = d; m[:3, 2] = z; return m


def look(d, up=(0, 1, 0)):
    """Matrix taking +Z onto direction d, keeping +Y near up."""
    d = np.asarray(d, float); d = d / (np.linalg.norm(d) + 1e-12); up = np.asarray(up, float)
    if abs(d @ up) > 0.99: up = np.array([1.0, 0, 0])
    x = np.cross(up, d); x /= np.linalg.norm(x); y = np.cross(d, x)
    m = np.eye(4); m[:3, 0] = x; m[:3, 1] = y; m[:3, 2] = d; return m


def norm(v):
    v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def spline(pts, n=12):
    P = np.asarray(pts, float); P = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]]); out = []
    segs = len(P) - 3
    for i in range(n):
        u = i / (n - 1) * segs; s = min(int(u), segs - 1); t = u - s; a, b, c, d = P[s:s + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def sag(a, b, drop, n=10):
    a, b = np.asarray(a, float), np.asarray(b, float); t = np.linspace(0, 1, n)[:, None]
    p = a + (b - a) * t; p[:, 1] -= drop * 4 * t[:, 0] * (1 - t[:, 0]); return p


def arc(cx, cy, r, a0, a1, n=8):
    return [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(a0, a1, n)]


def rrect(w, h, r, n=3):
    """Rounded rectangle outline centred on the origin, counter-clockwise."""
    r = min(r, w / 2, h / 2); o = []
    for (cx, cy, a) in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 1), (-w / 2 + r, -h / 2 + r, 2), (w / 2 - r, -h / 2 + r, 3)):
        o += arc(cx, cy, r, a * math.pi / 2, (a + 1) * math.pi / 2, n)
    return o


class Geo:
    __slots__ = ('v', 'n', 'uv', 'f')

    def __init__(self, v, n, uv, f):
        self.v = np.asarray(v, float).reshape(-1, 3); self.n = np.asarray(n, float).reshape(-1, 3)
        self.uv = np.asarray(uv, float).reshape(-1, 2); self.f = np.asarray(f, int).reshape(-1, 3)


def merge(gs):
    gs = [g for g in gs if g is not None and len(g.f)]
    if not gs: return Geo([], [], [], [])
    o = 0; F = []
    for g in gs: F.append(g.f + o); o += len(g.v)
    return Geo(np.vstack([g.v for g in gs]), np.vstack([g.n for g in gs]), np.vstack([g.uv for g in gs]), np.vstack(F))


def xf(g, m):
    A = m[:3, :3]; v = g.v @ A.T + m[:3, 3]
    try: N = np.linalg.inv(A).T
    except np.linalg.LinAlgError: N = A
    n = norm(g.n @ N.T); f = g.f[:, ::-1] if np.linalg.det(A) < 0 else g.f
    return Geo(v, n, g.uv, f)


def boxuv(v, n, s=1.0):
    a = np.abs(n).argmax(1); uv = np.zeros((len(v), 2))
    m = a == 0; uv[m] = np.c_[-v[m, 2] * np.sign(n[m, 0] + 1e-9), v[m, 1]]
    m = a == 1; uv[m] = np.c_[v[m, 0], -v[m, 2]]
    m = a == 2; uv[m] = np.c_[v[m, 0] * np.sign(n[m, 2] + 1e-9), v[m, 1]]
    return uv * s


def flat(v, f):
    """Flat-shaded geometry from shared vertices."""
    v = np.asarray(v, float); f = np.asarray(f, int).reshape(-1, 3); t = v[f]
    n = norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])); V = t.reshape(-1, 3); N = np.repeat(n, 3, 0)
    return Geo(V, N, boxuv(V, N), np.arange(len(V)).reshape(-1, 3))


def smooth(v, f, uv=None):
    v = np.asarray(v, float); f = np.asarray(f, int).reshape(-1, 3); t = v[f]
    fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n = np.zeros_like(v)
    for i in range(3): np.add.at(n, f[:, i], fn)
    n = norm(n); return Geo(v, n, boxuv(v, n) if uv is None else uv, f)


def grid(P, closed=False, uv=None, flip=False, hard=None):
    """Surface through a (rows, cols, 3) grid. hard: crease angle in degrees between rows."""
    P = np.asarray(P, float)
    if closed: P = np.concatenate([P, P[:, :1]], 1)
    r, c = P.shape[:2]
    if uv is None:
        du = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))]
        dv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]
        uv = np.stack(np.meshgrid(du, dv), -1)
    uv = np.asarray(uv, float)
    i, j = np.meshgrid(np.arange(r - 1), np.arange(c - 1), indexing='ij'); a = (i * c + j).ravel(); b = a + 1; d = a + c; e = d + 1
    f = np.concatenate([np.c_[a, b, e], np.c_[a, e, d]]) if not flip else np.concatenate([np.c_[a, e, b], np.c_[a, d, e]])
    if hard is not None:
        return creased(P, uv, f, hard, closed)
    g = smooth(P.reshape(-1, 3), f, uv.reshape(-1, 2))
    if closed:
        N = g.n.reshape(r, c, 3); m = norm(N[:, 0] + N[:, -1]); N[:, 0] = m; N[:, -1] = m
    return g


def creased(P, uv, f, deg, closed):
    r, c = P.shape[:2]; V = P.reshape(-1, 3); U = uv.reshape(-1, 2)
    t = V[f]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); q = len(f) // 2
    qn = norm(fn[:q] + fn[q:]).reshape(r - 1, c - 1, 3)
    # per quad-corner normals, averaging with neighbours under the crease angle
    cs = math.cos(math.radians(deg))
    corners = np.zeros((r - 1, c - 1, 4, 3))
    for di, dj, k in ((0, 0, 0), (0, 1, 1), (1, 1, 2), (1, 0, 3)):
        acc = qn.copy()
        for oi, oj in ((di * 2 - 1, 0), (0, dj * 2 - 1), (di * 2 - 1, dj * 2 - 1)):
            nb = np.roll(np.roll(qn, -oi, 0), -oj, 1); ok = np.ones(qn.shape[:2], bool)
            if oi == -1: ok[0] = False
            if oi == 1: ok[-1] = False
            if not closed:
                if oj == -1: ok[:, 0] = False
                if oj == 1: ok[:, -1] = False
            ok &= (nb * qn).sum(-1) > cs
            acc += nb * ok[..., None]
        corners[:, :, k] = norm(acc)
    I, J = np.meshgrid(np.arange(r - 1), np.arange(c - 1), indexing='ij')
    idx = np.stack([I * c + J, I * c + J + 1, (I + 1) * c + J + 1, (I + 1) * c + J], -1).ravel()
    base = np.arange(len(idx) // 4)[:, None] * 4
    flip = f[0, 1] != 1
    tri = np.array([[0, 2, 1], [0, 3, 2]]) if flip else np.array([[0, 1, 2], [0, 2, 3]])
    F = (base[:, None, :] + tri[None]).reshape(-1, 3)
    return weld(Geo(V[idx], corners.reshape(-1, 3), U[idx], F))


def weld(g):
    t = g.v[g.f]; keep = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-10
    g = Geo(g.v, g.n, g.uv, g.f[keep])
    key = np.round(np.c_[g.v * 2000, g.n * 40, g.uv * 500]).astype(np.int64)
    _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return Geo(g.v[idx], g.n[idx], g.uv[idx], inv.ravel()[g.f])


def cap(ring, flip=False):
    ring = np.asarray(ring, float); c = ring.mean(0); n = len(ring)
    v = np.vstack([c, ring]); f = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
    if flip: f = f[:, ::-1]
    return flat(v, f)


def g_box(sx, sy, sz, b=0.0, skip=''):
    """Box centred on origin. b = chamfer with hardened normals. skip: faces to omit, e.g. 'y' bottom, 'Y' top, 'xXzZ'."""
    h = np.array([sx, sy, sz]) / 2; b = min(b, h.min() * 0.9)
    V, N, F = [], [], []
    names = {(0, -1): 'x', (0, 1): 'X', (1, -1): 'y', (1, 1): 'Y', (2, -1): 'z', (2, 1): 'Z'}

    def quad(p, n):
        o = len(V); V.extend(p); N.extend(n); F.extend([[o, o + 1, o + 2], [o, o + 2, o + 3]])
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            if names[(ax, s)] in skip: continue
            pts = []
            for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = np.zeros(3); p[ax] = s * h[ax]; p[u] = a * (h[u] - b); p[w] = c * (h[w] - b); pts.append(p)
            if s < 0: pts.reverse()
            n = np.zeros(3); n[ax] = s; quad(pts, [n] * 4)
    if b > 0:
        for ax in range(3):  # edges parallel to ax
            u, w = (ax + 1) % 3, (ax + 2) % 3
            for su in (-1, 1):
                for sw in (-1, 1):
                    if names[(u, su)] in skip and names[(w, sw)] in skip: continue
                    def P(e, k):
                        p = np.zeros(3); p[ax] = e * (h[ax] - b)
                        p[u] = su * (h[u] - (0 if k == 0 else b)); p[w] = sw * (h[w] - (b if k == 0 else 0)); return p
                    nu = np.zeros(3); nu[u] = su; nw = np.zeros(3); nw[w] = sw
                    pts = [P(-1, 0), P(-1, 1), P(1, 1), P(1, 0)]; ns = [nu, nw, nw, nu]
                    if np.cross(pts[1] - pts[0], pts[2] - pts[0]) @ (nu + nw) < 0: pts.reverse(); ns.reverse()
                    quad(pts, ns)
        for a in (-1, 1):
            for c in (-1, 1):
                for d in (-1, 1):
                    s = np.array([a, c, d]); o = len(V); pts = []; ns = []
                    for ax in range(3):
                        p = s * (h - b); p[ax] = s[ax] * h[ax]; n = np.zeros(3); n[ax] = s[ax]; pts.append(p); ns.append(n)
                    V.extend(pts); N.extend(ns)
                    F.append([o, o + 1, o + 2] if np.cross(pts[1] - pts[0], pts[2] - pts[0]) @ s > 0 else [o, o + 2, o + 1])
    V = np.array(V); N = np.array(N); return Geo(V, N, boxuv(V, N), F)


def g_bevel(sx, sy, sz, b, skip='', ends=True):
    """Box with chamfered edges between faces that are both present. Edges against an omitted face stay sharp,
    so pieces set into a wall or floor keep their footing. ends=False chamfers only the four longest edges."""
    h = np.array([sx, sy, sz], float) / 2; b = min(b, h.min() * 0.6)
    names = 'xXyYzZ'; has = [[names[2 * a] not in skip, names[2 * a + 1] not in skip] for a in range(3)]
    long_ = int(np.argmax(h))
    # cut[ax][su][sw]: is the edge along ax at signs su, sw chamfered
    def cut(ax, su, sw):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        return has[u][su] and has[w][sw] and (ends or ax == long_)
    C = {(ax, su, sw): cut(ax, su, sw) for ax in range(3) for su in (0, 1) for sw in (0, 1)}
    if not any(C.values()): return g_box(sx, sy, sz, 0, skip)
    sg = lambda i: 1.0 if i else -1.0

    def corner(face, c):
        """Position of corner c (three 0/1) on `face`, pulled in along each axis whose edge is cut."""
        p = np.array([sg(c[i]) * h[i] for i in range(3)])
        for ax in range(3):
            if ax == face: continue
            o = 3 - ax - face   # moving along `o` insets from the edge parallel to `ax`
            u, w = (ax + 1) % 3, (ax + 2) % 3
            if C[(ax, c[u], c[w])]: p[o] -= sg(c[o]) * b
        return p

    def nrm(face, c):
        n = np.zeros(3); n[face] = sg(c[face]); return n
    V, N, F = [], [], []

    def poly(P, Ns, out):
        o = len(V); P = list(P); Ns = list(Ns)
        if np.cross(P[1] - P[0], P[2] - P[0]) @ out < 0: P.reverse(); Ns.reverse()
        V.extend(P); N.extend(Ns)
        for i in range(1, len(P) - 1): F.append([o, o + i, o + i + 1])
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for s in (0, 1):
            if not has[ax][s]: continue
            cs = []
            for a, d in ((0, 0), (1, 0), (1, 1), (0, 1)):
                c = [0, 0, 0]; c[ax] = s; c[u] = a; c[w] = d; cs.append(c)
            n = nrm(ax, cs[0])
            if not ends and ax == long_:
                # the end cap follows the chamfered outline
                P = [corner(f, c) for c in cs for f in ((u, w) if c[u] == c[w] else (w, u))]
                P = [p for i, p in enumerate(P) if np.abs(p - P[i - 1]).max() > 1e-9]
                poly(P, [n] * len(P), n)
            else: poly([corner(ax, c) for c in cs], [n] * 4, n)
        for su in (0, 1):
            for sw in (0, 1):
                if not C[(ax, su, sw)]: continue
                c0 = [0, 0, 0]; c0[u] = su; c0[w] = sw; c1 = list(c0); c1[ax] = 1
                nu, nw = nrm(u, c0), nrm(w, c0)
                poly([corner(u, c0), corner(w, c0), corner(w, c1), corner(u, c1)], [nu, nw, nw, nu], nu + nw)
    for i in range(8):
        c = [i & 1, (i >> 1) & 1, (i >> 2) & 1]
        k = sum(C[(ax, c[(ax + 1) % 3], c[(ax + 2) % 3])] for ax in range(3))
        if k < 2: continue
        P = [corner(f, c) for f in range(3)]; Ns = [nrm(f, c) for f in range(3)]
        if np.linalg.norm(np.cross(P[1] - P[0], P[2] - P[0])) > 1e-10: poly(P, Ns, sum(Ns))
    V = np.array(V); N = np.array(N); return Geo(V, N, boxuv(V, N), F)


_BEV = {}


def bevelled(sx, sy, sz, b, skip='', ends=True):
    key = (round(sx, 4), round(sy, 4), round(sz, 4), round(b, 4), skip, ends)
    g = _BEV.get(key)
    if g is None: g = _BEV[key] = g_bevel(sx, sy, sz, b, skip, ends)
    return g


def project(g, s=1.0, grain=False, off=(0, 0)):
    """Box-project UVs one triangle at a time, splitting vertices where the projection changes, so no
    triangle is smeared across two projections. grain runs v along the longest side of the piece.
    Returns the geometry and, when vertices were split, the source index of each."""
    t = g.v[g.f]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    # lean on the shading normals a little, which keeps chamfers with a neighbouring face
    d = norm(fn) + 0.3 * g.n[g.f].mean(1)
    ax = np.abs(d).argmax(1); side = ax * 2 + (d[np.arange(len(d)), ax] > 0)
    idx = None
    if (side == side[0]).all():
        V, N, F, S_ = g.v, g.n, g.f, np.full(len(g.v), side[0])
    else:
        key = g.f * 6 + side[:, None]; u, inv = np.unique(key.ravel(), return_inverse=True)
        if len(u) == len(np.unique(g.f)):
            V, N, F = g.v, g.n, g.f; S_ = np.zeros(len(V), int); S_[g.f.ravel()] = np.repeat(side, 3)
        else: idx = u // 6; V, N, F, S_ = g.v[idx], g.n[idx], inv.reshape(-1, 3), u % 6
    a = S_ // 2; sg = np.where(S_ % 2, 1.0, -1.0); uv = np.zeros((len(V), 2))
    m = a == 0; uv[m] = np.c_[-V[m, 2] * sg[m], V[m, 1]]
    m = a == 1; uv[m] = np.c_[V[m, 0], -V[m, 2]]
    m = a == 2; uv[m] = np.c_[V[m, 0] * sg[m], V[m, 1]]
    if grain:
        ext = np.ptp(g.v, 0); L = int(np.argmax(ext))
        # axes feeding (u, v) for each projection
        for p, (iu, iv) in enumerate(((2, 1), (0, 2), (0, 1))):
            if iu == L and ext[iu] > ext[iv] * 1.3:
                m = a == p; uv[m] = uv[m][:, ::-1] * (-1, 1)
    return Geo(V, N, uv * s + off, F), idx


def g_lathe(prof, n=16, hard=40, a0=0, a1=TAU, sx=1, sz=1):
    """prof [(r, y)] from bottom to top (outside faces outward)."""
    prof = np.asarray(prof, float); full = abs(a1 - a0 - TAU) < 1e-6
    a = np.linspace(a0, a1, n, endpoint=False) if full else np.linspace(a0, a1, n + 1)
    P = np.stack([prof[:, :1] * np.cos(a) * sx, np.repeat(prof[:, 1:], len(a), 1), -prof[:, :1] * np.sin(a) * sz], -1)
    return grid(P, closed=full, hard=hard)


def g_tube(path, r, n=8, caps=True, hard=None, twist=0, prof=None, up=None, scale=None):
    """Sweep a circle (or 2D profile) along a path with parallel transport."""
    P = np.asarray(path, float); m = len(P)
    t = norm(np.gradient(P, axis=0))
    ref = np.array(up if up is not None else ((0, 1, 0) if abs(t[0, 1]) < 0.9 else (1, 0, 0)), float)
    x = np.cross(ref, t[0]); x /= np.linalg.norm(x) + 1e-12
    if prof is None:
        a = np.linspace(0, TAU, n, endpoint=False); C = np.c_[np.cos(a), np.sin(a)]
    else: C = np.asarray(prof, float)
    rr = np.broadcast_to(np.asarray(r, float), (m,)) if np.ndim(r) == 0 else np.asarray(r, float)
    G = []
    for i in range(m):
        if up is not None and abs(t[i] @ ref) < 0.99: x = np.cross(ref, t[i])
        else: x = x - t[i] * (x @ t[i])
        x = x / (np.linalg.norm(x) + 1e-12); y = np.cross(t[i], x)
        # mitre compensation for sharp corners
        k = 1.0
        if 0 < i < m - 1:
            d0 = norm(P[i] - P[i - 1]); c = max(0.5, d0 @ t[i]); k = 1 / c
        G.append(P[i] + (C[:, :1] * x + C[:, 1:] * y) * rr[i] * k)
    G = np.array(G)
    # orientation: C counter-clockwise in (x,y), advancing along t => outward with default winding
    parts = [grid(G, closed=True, hard=hard)]
    if caps:
        parts += [cap(G[0], True), cap(G[-1], False)]
    return merge(parts)


def g_ball(r=1, n=12, m=None):
    m = m or max(4, n // 2); a = np.linspace(-math.pi / 2, math.pi / 2, m + 1)
    return g_lathe(np.c_[np.cos(a) * r + 1e-4, np.sin(a) * r], n, hard=None)


def g_extrude(pts, d, b=0.0, caps=(True, True), hard=35):
    """Extrude a 2D outline in XY along Z from -d/2 to d/2."""
    pts = np.asarray(pts, float)
    area = 0.5 * np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1])
    if area < 0: pts = pts[::-1]
    n = len(pts)

    def inset(k):
        if k == 0: return pts
        e0 = norm(pts - np.roll(pts, 1, 0)); e1 = norm(np.roll(pts, -1, 0) - pts)
        n0 = np.c_[-e0[:, 1], e0[:, 0]]; n1 = np.c_[-e1[:, 1], e1[:, 0]]; m = norm(n0 + n1)
        s = 1 / np.maximum(0.5, (m * n0).sum(1)); return pts + m * (k * s)[:, None]
    rings = [(pts, -d / 2), (pts, d / 2)] if b <= 0 else [(inset(b), -d / 2), (pts, -d / 2 + b), (pts, d / 2 - b), (inset(b), d / 2)]
    G = np.array([np.c_[p, np.full(n, z)] for p, z in rings])
    parts = [grid(G, closed=True, hard=hard)]
    from mathutils.geometry import tessellate_polygon
    for (p, z), on, s in ((rings[0], caps[0], -1), (rings[-1], caps[1], 1)):
        if not on: continue
        tri = np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in p]]))
        v = np.c_[p, np.full(n, z)]
        if len(tri):
            t = v[tri[0]]
            if (np.cross(t[1] - t[0], t[2] - t[0])[2] > 0) != (s > 0): tri = tri[:, ::-1]
            parts.append(Geo(v, np.tile([0, 0, s], (n, 1)), p, tri))
    return merge(parts)


def g_quad(w, h, uv=(0, 0, 1, 1), nx=1, ny=1):
    """Quad in XY facing +Z, centred."""
    u0, v0, u1, v1 = uv; xs = np.linspace(0, 1, nx + 1); ys = np.linspace(0, 1, ny + 1); X, Y = np.meshgrid(xs, ys)
    P = np.stack([(X - .5) * w, (Y - .5) * h, X * 0], -1); U = np.stack([u0 + (u1 - u0) * X, v0 + (v1 - v0) * Y], -1)
    return grid(P, uv=U)


def g_hull(secs, n=16, p=3.0, caps=True, hard=None):
    """Superellipse sections along +Z: (z, halfwidth, y0, y1[, squareness[, xoff]])."""
    a = np.linspace(0, TAU, n, endpoint=False); ca, sa = np.cos(a), np.sin(a); G = []
    for s in secs:
        z, w, y0, y1 = s[:4]; e = 2 / (s[4] if len(s) > 4 else p); xo = s[5] if len(s) > 5 else 0
        G.append(np.c_[xo + w * np.sign(ca) * abs(ca) ** e, (y0 + y1) / 2 + (y1 - y0) / 2 * np.sign(sa) * abs(sa) ** e, np.full(n, z)])
    G = np.array(G); fl = G[-1, 0, 2] < G[0, 0, 2]
    parts = [grid(G, closed=True, flip=fl, hard=hard)]
    if caps: parts += [cap(G[0], not fl), cap(G[-1], fl)]
    return merge(parts)


def g_loft(rings, caps=True, hard=None, closed=True):
    G = np.array(rings, float)
    # choose outward winding
    c = G.mean(1); g = grid(G, closed=closed, hard=hard)
    out = (g.v - c[np.minimum(len(c) - 1, np.argmin(np.linalg.norm(g.v[:, None] - c[None], axis=2), 1))]) if len(g.v) * len(c) < 4e6 else g.v - G.reshape(-1, 3).mean(0)
    fl = (out * g.n).sum() < 0
    if fl: g = grid(G, closed=closed, hard=hard, flip=True)
    parts = [g]
    if caps and closed: parts += [cap(G[0], not fl), cap(G[-1], fl)]
    return merge(parts)


def from_bm(bm, deg=40):
    """Convert a bmesh (game space) to Geo with angle-based smoothing."""
    me = bpy.data.meshes.new('tmp'); bm.to_mesh(me); bm.free(); return from_mesh(me, deg)


def from_mesh(me, deg=40, free=True):
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(deg)); me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    cn = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    tl = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl); tv = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('vertices', tv)
    V = co[tv].astype(float); N = cn[tl].astype(float)
    if me.uv_layers:
        uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv); U = uv.reshape(-1, 2)[tl]
    else:
        fn = np.repeat(norm(np.cross(V[1::3] - V[0::3], V[2::3] - V[0::3])), 3, 0); U = boxuv(V, fn)
    if free: bpy.data.meshes.remove(me)
    return weld(Geo(V, N, U, np.arange(nt * 3).reshape(-1, 3)))


def to_bm(g):
    bm = bmesh.new(); vs = [bm.verts.new(v) for v in g.v]
    for f in g.f:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); return bm


def modify(g, fn, deg=40):
    """Run Blender modifiers over a Geo: fn(obj) adds modifiers."""
    bm = to_bm(g); bmesh.ops.dissolve_limit(bm, angle_limit=0.01, verts=bm.verts, edges=bm.edges)
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob)
    extra = fn(ob) or []
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); out = bpy.data.meshes.new_from_object(ev)
    for o in [ob] + list(extra):
        d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
    return from_mesh(out, deg)


def boolean(g, cutters, bevel=0, deg=40):
    def fn(ob):
        ex = []
        for c in cutters:
            bm = to_bm(c); me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('c', me); bpy.context.scene.collection.objects.link(o)
            m = ob.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = o; m.solver = 'EXACT'; ex.append(o)
        if bevel:
            m = ob.modifiers.new('v', 'BEVEL'); m.width = bevel; m.segments = 1; m.limit_method = 'ANGLE'
        return ex
    return modify(g, fn, deg)


def g_text(s, size=0.2, depth=0.01, font=None, align='CENTER', res=2):
    """Extruded text in XY facing +Z."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth / 2; cu.align_x = align; cu.align_y = 'CENTER'; cu.resolution_u = res
    if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
    return from_mesh(me, 30)


def noise3(p, seed=0):
    p = np.asarray(p, float) + seed * 17.13
    return (np.sin(p[..., 0] * 1.7 + np.sin(p[..., 1] * 2.3)) * np.sin(p[..., 1] * 1.9 + np.sin(p[..., 2] * 1.3)) + np.sin(p[..., 2] * 2.9 + p[..., 0] * 1.1) * 0.6) / 1.6


def displace(g, amp, freq=1.0, seed=0):
    d = noise3(g.v * freq, seed) + 0.5 * noise3(g.v * freq * 2.3, seed + 1)
    v = g.v + g.n * (d * amp)[:, None]
    # recompute normals across welded positions
    key = np.round(g.v * 1000).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    s = smooth(v[idx], inv[g.f]); return Geo(v, s.n[inv], g.uv, g.f)


PALETTE = {  # class: (rough, metal)
    'matte': (0.85, 0.0), 'semi': (0.68, 0.0), 'satin': (0.5, 0.0), 'gloss': (0.22, 0.0), 'metal': (0.38, 0.85), 'dull': (0.6, 0.6), 'chrome': (0.15, 1.0),
}


# Detail surface under each palette class. Their texture coordinates are worked out at load (view/project.js).
SURF = {'matte': 'dmatte', 'semi': 'dpaint', 'satin': 'dpaint', 'gloss': 'dgloss', 'metal': 'dmetal', 'dull': 'diron', 'chrome': None}
# Where a surface goes when a group may not spend another draw call on it.
NEAR = {'dcard': 'dgrain', 'dgrain': 'dpaint', 'dcanvas': 'dmatte', 'dsack': 'dgloss', 'dsheet': 'dmetal', 'diron': 'dmetal', 'dmetal': 'diron',
        'dgloss': 'dpaint', 'dpaint': 'dmatte', 'dmatte': 'dpaint'}
METALS = {'dmetal', 'diron', 'dsheet'}


def extras():
    """Per-set declarations written by texlib.declare and texlib.Atlas."""
    d = os.path.join(HERE, 'extra')
    return [json.load(open(os.path.join(d, f))) for f in sorted(os.listdir(d)) if f.endswith('.json') and not f.endswith('.scans.json')] if os.path.isdir(d) else []


class Kit:
    def __init__(self, name, seed=1):
        mxb.reset(); self.name = name; self.mats = {}; self.groups = {}; self.M = [np.eye(4)]; self.rnd = random.Random(seed)
        # surf_of: palette class or key -> detail surface. bev: automatic chamfer in metres for plain boxes (0 off).
        # bev_where(kit, centre, sorted sides) scales or refuses that chamfer.
        self.surf_of = dict(SURF); self.surf_m = 1.0; self.bev = 0.0; self.bev_min = 0.03; self.bev_where = None; self.bev_ends = True; self.plain = ()
        self.local = {}; self.proxy = {}; self.nbev = 0; self.clean_uv = True; self.over = None
        # surf_in: {group prefix: {surface: surface}}; surf_max: most surfaces per group; flat_groups keep plain colours
        self.surf_in = {}; self.surf_max = 6; self.surf_least = 0.4; self.flat_groups = ('skyline',); self.surf_ex = {}
        self.shade = None; self.protos = {}; self.insts = []; self.atlas = {}; self.marks = {}; self.zone = None; self.zoned = {}; self.raw = set()
        ap = os.path.join(HERE, 'atlas.json')
        if os.path.exists(ap): self.atlas = json.load(open(ap))
        self.cellmat = {}
        for d in extras():
            for c, v in d.get('cells', {}).items(): self.atlas[c] = v[:5]; self.cellmat[c] = v[5]
        self.group('static')

    # ------------------------------------------------------------ materials
    def lib(self, key, mid, tint=None, uv=1.0, **ex):
        if tint: ex['tint'] = tint
        self.mats[key] = dict(kind='lib', name=f'lib_{mid}__{key}', mid=mid, ex=ex, uv=uv); return key

    def col(self, key, c, cls='satin', surf=None):
        """surf names the detail surface under the colour; by default the palette class decides."""
        self.mats[key] = dict(kind='col', name=f'pal_{cls}', cls=cls, c=lin(rgb(c)), uv=1.0, surf=surf, key=key); return key

    def tex(self, key, name, uv=1.0, tint=None, box=False, **ex):
        """Runtime-bound texture. tint is baked into vertex colour so several keys share one draw call."""
        sig = (name, json.dumps(ex, sort_keys=True)); self.tsig = getattr(self, 'tsig', {}); nm = self.tsig.setdefault(sig, f'tx_{name}__{key}')
        self.mats[key] = dict(kind='tex', name=nm, tex=name, ex=ex, uv=uv, box=box, c=None if tint is None else lin(rgb(tint))); return key

    def glow(self, key, c, k=3.0, **ex):
        self.mats[key] = dict(kind='glow', name=f'glow_{key}', c=c, k=k, ex=ex, uv=1.0); return key

    def glass(self, key, c='#9fb8b0', a=0.25, rough=0.08, **ex):
        self.mats[key] = dict(kind='glass', name=f'glass_{key}', c=c, a=a, rough=rough, ex=ex, uv=1.0); return key

    # ------------------------------------------------------------ structure
    def group(self, name, pivot=(0, 0, 0), **ex):
        if name not in self.groups: self.groups[name] = dict(parts={}, pivot=np.array(pivot, float), ex=ex)
        self.cur = name; return self

    @contextlib.contextmanager
    def part(self, name, pivot=(0, 0, 0), **ex):
        prev = self.cur; self.group(name, pivot, **ex); self.M.append(np.eye(4))
        try: yield self
        finally: self.M.pop(); self.cur = prev

    @contextlib.contextmanager
    def proto(self, name, **ex):
        """Define geometry that is placed many times with k.inst()."""
        self.protos[name] = True
        with self.part('proto_' + name, **ex): yield self

    @contextlib.contextmanager
    def ghost(self):
        """Run builders only for their effect on the random stream."""
        with self.part('_ghost'): yield self
        del self.groups['_ghost']

    @contextlib.contextmanager
    def own(self, seed):
        """A private random stream, so edits inside leave the rest of the layout alone."""
        keep, self.rnd = self.rnd, random.Random(seed)
        try: yield self
        finally: self.rnd = keep

    def fold(self, mapping):
        """Merge palette classes to save draw calls: {'satin': 'semi', ...}."""
        self.folded = mapping

    def _fold(self):
        for G in self.groups.values():
            out = {}
            for mn, parts in G['parts'].items():
                d = self.byname[mn]; to = self.folded.get(d.get('cls')) if d['kind'] == 'col' else None
                if to: mn = f'pal_{to}'; self.byname.setdefault(mn, dict(kind='col', name=mn, cls=to, c=np.ones(3), uv=1.0))
                out.setdefault(mn, []).extend(parts)
            G['parts'] = out

    def inst(self, name, x=0, y=0, z=0, yaw=0, s=1, pitch=0, roll=0, m=None):
        m = self.M[-1] @ (m if m is not None else T(x, y, z) @ R(yaw, pitch, roll) @ (S(*s) if hasattr(s, '__len__') else S(s)))
        self.insts.append((name, m, self.cur))

    @contextlib.contextmanager
    def at(self, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, s=1, m=None):
        if hasattr(x, '__len__'): x, y, z = x
        L = m if m is not None else T(x, y, z) @ R(yaw, pitch, roll) @ (S(*s) if hasattr(s, '__len__') else S(s))
        self.M.append(self.M[-1] @ L)
        try: yield self
        finally: self.M.pop()

    def both(self):
        """for s in k.both(): geometry authored on +X is repeated mirrored on -X."""
        for s in (1, -1):
            with self.at(m=S(s, 1, 1)): yield s

    def mark(self, name, p):
        self.marks[name] = [round(float(v), 3) for v in (self.M[-1] @ np.r_[p, 1])[:3]]

    # ------------------------------------------------------------ emission
    def add(self, mat, g, m=None, world_uv=None, tint=None):
        if g is None or not len(g.f): return g
        M = self.M[-1] if m is None else self.M[-1] @ m
        w = xf(g, M); d = self.mats[mat]
        if world_uv is None: world_uv = (d['kind'] == 'lib' and self.cur == 'static') or d.get('box', False)
        uv = boxuv(w.v, w.n, d['uv']) if world_uv and not (self.clean_uv and d['kind'] == 'tex' and len(w.f) > 2) else w.uv * d['uv']
        c = None
        if d['kind'] in ('col', 'tex'):
            c = d['c'] if tint is None else lin(rgb(tint))
            if c is not None: c = np.tile(c, (len(w.v), 1)) if np.ndim(c) == 1 else c
        if self.shade is not None and d['kind'] in ('col', 'tex'):
            k = self.shade(w.v, w.n); k = k[:, None] if np.ndim(k) == 1 else k
            c = (np.ones((len(w.v), 3)) if c is None else c) * k
        if world_uv and self.clean_uv and d['kind'] == 'tex' and len(w.f) > 2:
            w, idx = project(w, d['uv'])
            if idx is not None and c is not None: c = c[idx]
        else: w = Geo(w.v, w.n, uv, w.f)
        if d['kind'] == 'col': self.local[id(w)] = (w, self.surface(d, self.over))
        if self.zone: self.zoned[id(w)] = self.zone
        if getattr(self, 'mute', False): self.nocast.add(id(w))
        self.groups[self.cur]['parts'].setdefault(d['name'], []).append((w, c))
        self.byname = getattr(self, 'byname', {}); self.byname.setdefault(d['name'], d)
        return w

    def moved(self, g, m):
        """A transformed copy of emitted geometry that keeps its surface."""
        w = xf(g, m); rec = self.local.get(id(g))
        if rec: self.local[id(w)] = (w, rec[1])
        px = self.proxy.get(id(g))
        if px: self.proxy[id(w)] = (w, px[1], m @ px[2])
        return w

    @contextlib.contextmanager
    def on(self, surf):
        """Palette geometry built inside takes this detail surface."""
        keep, self.over = self.over, surf
        try: yield self
        finally: self.over = keep

    def _auto(self, mat, s, m, skip):
        """Chamfer for a box authored without one."""
        if not self.bev or len(skip) > 3: return 0.0
        d = self.mats[mat]
        if d['kind'] not in ('col', 'tex') or mat in self.plain or getattr(self, 'cheap', False) or self.cur in self.flat_groups or self.cur == '_ghost': return 0.0
        ex = d.get('ex', {})
        if ex.get('alpha') or ex.get('unlit') or ex.get('emit_k') or d.get('tex', '').startswith(('fac', 'signs', 'decal', 'roof')): return 0.0
        a, mid, c = sorted(s)
        if a < self.bev_min or mid < self.bev_min * 2.5 or c < 0.12: return 0.0
        k = self.bev_where(self, (self.M[-1] @ m)[:3, 3], (a, mid, c)) if self.bev_where else 1
        if not k: return 0.0
        self.nbev += 1
        return min(self.bev * k * (1.6 if a > 0.4 else 1.0), a * 0.2)

    def _box(self, mat, s, b, skip, m, **k):
        e = self._auto(mat, s, m, skip) if b == 0 else 0
        if not e:
            w = self.add(mat, g_box(*s, max(b, 0), skip), m, **k)
            if b > 0 and getattr(self, 'plain_shade', False): self.proxy[id(w)] = (w, (s, skip), self.M[-1] @ m)
            return w
        q = sorted(s); w = self.add(mat, bevelled(*s, e, skip, self.bev_ends and q[2] < q[1] * 8), m, **k)
        self.proxy[id(w)] = (w, (s, skip), self.M[-1] @ m)   # shadow stand-ins use the plain box
        return w

    def box(self, mat, c, s, b=0.0, yaw=0, pitch=0, roll=0, skip='', **k):
        """b < 0 keeps the edges sharp where automatic chamfers are on."""
        return self._box(mat, s, b, skip, T(*c) @ R(yaw, pitch, roll), **k)

    def span(self, mat, x0, y0, z0, x1, y1, z1, b=0.0, skip='', **k):
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
        if min(x1 - x0, y1 - y0, z1 - z0) <= 1e-5: return
        return self.box(mat, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), b, skip=skip, **k)

    def cyl(self, mat, a, b, r, r2=None, n=12, caps=True, bev=0.0, **k):
        a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); r2 = r if r2 is None else r2
        if bev == 0 and self.bev and caps and n >= 10 and min(r, r2) > 0.08 and L > 0.03 and self._auto(mat, (r * 2, r * 2, max(L, .2)), T(*((a + b) / 2)), ''):
            bev = min(self.bev, r * .15, L * .25)
        if bev > 0: prof = [(0, 0), (r - bev, 0), (r, bev), (r2, L - bev), (r2 - bev, L), (0, L)]
        elif caps: prof = [(0, 0), (r, 0), (r2, L), (0, L)]
        else: prof = [(r, 0), (r2, L)]
        return self.add(mat, g_lathe(prof, n), T(*a) @ align(b - a), **k)

    def lathe(self, mat, prof, c=(0, 0, 0), n=16, axis=None, hard=40, **k):
        kw = {q: k.pop(q) for q in ('a0', 'a1', 'sx', 'sz') if q in k}
        m = T(*c) @ (align(axis) if axis is not None else np.eye(4))
        return self.add(mat, g_lathe(prof, n, hard, **kw), m, **k)

    def tube(self, mat, path, r, n=6, caps=True, **k):
        kw = {q: k.pop(q) for q in ('hard', 'prof', 'up') if q in k}
        return self.add(mat, g_tube(path, r, n, caps, **kw), **k)

    def ball(self, mat, c, r, n=10, yaw=0, **k):
        s = r if hasattr(r, '__len__') else (r, r, r)
        return self.add(mat, g_ball(1, n), T(*c) @ R(yaw) @ S(*s), **k)

    def ext(self, mat, pts, d, c=(0, 0, 0), plane='xy', b=0.0, yaw=0, **k):
        """plane 'xy' extrudes along z; 'zy' maps (a,b)->(z,y) extruding along x; 'xz' maps (a,b)->(x,z) extruding along y."""
        kw = {q: k.pop(q) for q in ('caps', 'hard') if q in k}
        if b == 0 and self.bev and d > self.bev_min and len(pts) <= 24:
            e = np.ptp(np.asarray(pts, float), 0); b = self._auto(mat, (e[0], e[1], d), T(*c), '')
        b = max(b, 0)
        g = g_extrude(pts, d, b, **kw)
        P = {'xy': np.eye(4), 'zy': np.array([[0, 0, -1, 0], [0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 1.]]), 'xz': np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])}[plane]
        if plane == 'xz': g = g_extrude([(a, -bb) for a, bb in pts], d, b, **kw)
        return self.add(mat, g, T(*c) @ R(yaw) @ P, **k)

    def hull(self, mat, secs, n=16, p=3.0, **k):
        kw = {q: k.pop(q) for q in ('caps', 'hard') if q in k}
        return self.add(mat, g_hull(secs, n, p, **kw), **k)

    def loft(self, mat, rings, **k):
        kw = {q: k.pop(q) for q in ('caps', 'hard', 'closed') if q in k}
        return self.add(mat, g_loft(rings, **kw), **k)

    def surf(self, mat, P, **k):
        kw = {q: k.pop(q) for q in ('closed', 'uv', 'flip', 'hard') if q in k}
        return self.add(mat, grid(P, **kw), **k)

    def quad(self, mat, c, w, h, yaw=0, pitch=0, roll=0, uv=(0, 0, 1, 1), **k):
        kw = {q: k.pop(q) for q in ('nx', 'ny') if q in k}
        k.setdefault('world_uv', False)
        return self.add(mat, g_quad(w, h, uv, **kw), T(*c) @ R(yaw, pitch, roll), **k)

    def floor(self, mat, x0, z0, x1, z1, y=0, down=False, cell=None):
        w, h = x1 - x0, z1 - z0; nx = max(1, round(w / cell)) if cell else 1; ny = max(1, round(h / cell)) if cell else 1
        return self.add(mat, g_quad(w, h, nx=nx, ny=ny), T((x0 + x1) / 2, y, (z0 + z1) / 2) @ R(0, math.pi / 2 if down else -math.pi / 2))

    def wall(self, mat, a, b, y0, y1, holes=(), depth=0.0, reveal=None, cell=None):
        """Single-sided wall from a=(x,z) to b=(x,z). The visible side faces (-dz, 0, dx): a=(-1,0)->b=(1,0) faces +Z.
        Seen from the front, a is on the left and b on the right.
        holes: [(u0, u1, v0, v1)] in metres along the wall and absolute height."""
        a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d); d /= L
        yaw = math.atan2(-d[1], d[0])
        us = sorted({0, L, *[min(L, max(0, h[i])) for h in holes for i in (0, 1)]}); vs = sorted({y0, y1, *[min(y1, max(y0, h[i])) for h in holes for i in (2, 3)]})
        with self.at(a[0], 0, a[1], yaw):
            for i in range(len(us) - 1):
                for j in range(len(vs) - 1):
                    u0, u1, v0, v1 = us[i], us[i + 1], vs[j], vs[j + 1]; cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
                    if u1 - u0 < 1e-4 or v1 - v0 < 1e-4 or any(h[0] <= cu <= h[1] and h[2] <= cv <= h[3] for h in holes): continue
                    nx = max(1, round((u1 - u0) / cell)) if cell else 1; ny = max(1, round((v1 - v0) / cell)) if cell else 1
                    self.add(mat, g_quad(u1 - u0, v1 - v0, nx=nx, ny=ny), T(cu, cv, 0))
            if depth > 0:
                rm = reveal or mat
                for u0, u1, v0, v1 in holes:
                    self.add(rm, g_quad(depth, v1 - v0), T(u0, (v0 + v1) / 2, -depth / 2) @ R(math.pi / 2))
                    self.add(rm, g_quad(depth, v1 - v0), T(u1, (v0 + v1) / 2, -depth / 2) @ R(-math.pi / 2))
                    if v1 < y1: self.add(rm, g_quad(u1 - u0, depth), T((u0 + u1) / 2, v1, -depth / 2) @ R(0, math.pi / 2))
                    if v0 > y0: self.add(rm, g_quad(u1 - u0, depth), T((u0 + u1) / 2, v0, -depth / 2) @ R(0, -math.pi / 2))

    def decal(self, name, c, w, h=None, yaw=0, pitch=0, roll=0, mat='decal', off=0.006):
        """Place an atlas cell. Atlas rects are [u0,v0,u1,v1] in top-left image space."""
        x0, y0, x1, y1, asp = self.atlas[name]
        if mat == 'decal' and name in self.cellmat:
            # cells of a per-set atlas go to that atlas unless a material is named
            t = self.cellmat[name]; mat = '_' + t
            if mat not in self.mats: self.tex(mat, t, alpha='blend')
        if h is None: h = w / asp
        if w is None: w = h * asp
        m = T(*c) @ R(yaw, pitch, roll) @ T(0, 0, off)
        return self.add(mat, g_quad(w, h, (x0, 1 - y1, x1, 1 - y0)), m, world_uv=False)

    def cell(self, name):
        x0, y0, x1, y1, _ = self.atlas[name]; return (x0, 1 - y1, x1, 1 - y0)

    def text(self, mat, s, c, size=0.2, depth=0.01, yaw=0, **k):
        return self.add(mat, g_text(s, size, depth, **k), T(*c) @ R(yaw))

    def beam(self, mat, a, b, w, h=None, bev=0.0, up=(0, 1, 0)):
        a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a)
        m = T(*((a + b) / 2)) @ look(b - a, up)
        return self._box(mat, (w, h or w, L), bev, '', m)

    @contextlib.contextmanager
    def trimwork(self):
        """Small added detail: no automatic chamfers and nothing added to shadow stand-ins."""
        keep = self.bev, getattr(self, 'mute', False); self.bev = 0.0; self.mute = hasattr(self, 'nocast')
        try: yield self
        finally: self.bev, self.mute = keep

    @contextlib.contextmanager
    def sharp(self, on=True):
        """Leave boxes built inside without automatic chamfers."""
        keep = self.bev
        if on: self.bev = 0.0
        try: yield self
        finally: self.bev = keep

    def r(self, a=0, b=1): return self.rnd.uniform(a, b)

    # ------------------------------------------------------------ output
    def _material(self, d):
        m = bpy.data.materials.get(d['name'])
        if m: return m
        if d['kind'] == 'lib':
            ex = dict(d['ex']); return mxb.lib(d['mid'], d['name'].split('__')[1], **ex)
        if d['kind'] == 'col':
            ro, me = PALETTE[d['cls']]; m = mxb.mat(d['name'], (1, 1, 1), ro, me, pal=d['cls'])
            nt = m.node_tree; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
            nt.links.new(vc.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color']); return m
        if d['kind'] == 'tex':
            ex = dict(d['ex']); c = ex.pop('color', '#808080')
            m = mxb.mat(d['name'], c, ex.get('rough', 0.6), ex.get('metal', 0.0), tex=d['tex'])
            for q, v in ex.items(): m[q] = v
            if ex.get('double') or ex.get('alpha'): m.use_backface_culling = False
            return m
        if d['kind'] == 'glow': return mxb.mat(d['name'], (0.02, 0.02, 0.02), 0.4, 0, emit=d['c'], emit_k=d['k'], glow=d['c'], glow_k=d['k'], **d['ex'])
        if d['kind'] == 'glass':
            m = mxb.mat(d['name'], d['c'], d['rough'], 0, alpha=d['a'], glass=d['a'], **d['ex']); m.use_backface_culling = False; return m

    def _mesh(self, name, G, ao=None):
        me = bpy.data.meshes.new(name); V, N, U, C, F, MI = [], [], [], [], [], []; o = 0; hasc = False
        for i, (mn, parts) in enumerate(G['parts'].items()):
            me.materials.append(self._material(self.byname[mn]))
            for g, c in parts:
                V.append(g.v - G['pivot']); N.append(g.n); U.append(g.uv); F.append(g.f + o); MI.append(np.full(len(g.f), i))
                if c is not None: hasc = True
                C.append(c if c is not None else np.ones((len(g.v), 3))); o += len(g.v)
        if not V: return None
        V, N, U, C, F, MI = map(np.concatenate, (V, N, U, C, F, MI))
        if ao is not None: C = C * (ao[:, None] if ao.ndim == 1 else ao); hasc = True
        B = np.c_[V[:, 0], -V[:, 2], V[:, 1]]; BN = np.c_[N[:, 0], -N[:, 2], N[:, 1]]
        me.vertices.add(len(V)); me.vertices.foreach_set('co', B.astype('f4').ravel())
        me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype('i4').ravel())
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype='i4')); me.polygons.foreach_set('material_index', MI.astype('i4'))
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        me.update(calc_edges=True)
        uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', U[F.ravel()].astype('f4').ravel())
        if hasc:
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype('f4').ravel())
            me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
        me.normals_split_custom_set_from_vertices(BN.tolist())
        return me

    def _ao(self, G, dist, rays=14, floor=0.35, ground=None):
        gs = [g for parts in G['parts'].values() for g, _ in parts]
        A = merge(gs); bvh = BVHTree.FromPolygons(A.v.tolist(), A.f.tolist())
        i = np.arange(rays) + .5; ph = np.arccos(1 - i / rays * .92); th = i * 2.39996
        D = np.c_[np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)]
        key = np.round(np.c_[A.v / (dist * 0.04), A.n * 2]).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        res = np.ones(len(idx))
        for q, k in enumerate(idx):
            n = A.n[k]; t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; b = np.cross(n, t)
            W = (D[:, :1] * t + D[:, 1:2] * b + D[:, 2:] * n).tolist(); org = Vector(A.v[k] + n * dist * 0.01); occ = 0.
            for d in W:
                h = bvh.ray_cast(org, d, dist)
                if h[0] is not None: occ += 1 - 0.6 * h[3] / dist
            res[q] = 1 - occ / rays
        ao = floor + (1 - floor) * res[inv.ravel()]
        o = 0
        for mn, parts in G['parts'].items():
            for g, _ in parts:
                if self.byname[mn]['kind'] in ('glow', 'glass'): ao[o:o + len(g.v)] = 1
                o += len(g.v)
        return ao

    def surface(self, d, over=None):
        sf = over or d.get('surf') or (self.surf_of[d['key']] if d.get('key') in self.surf_of else self.surf_of.get(d['cls']))
        return None if sf == 'none' else sf

    def _surfaces(self, gname, items):
        """Choose the surfaces one group uses, folding minor ones into their nearest relative."""
        remap = next((v for k, v in self.surf_in.items() if gname.startswith(k)), {})
        area = {}
        for sf, g in items:
            sf = remap.get(sf, remap.get('*', sf)); t = g.v[g.f]
            area[sf] = area.get(sf, 0) + float(np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1).sum() / 2)
        to = {sf: sf for sf in area}; most = self.surf_max if not gname.startswith(('prop_', 'show_', 'hide_', 'proto_')) else min(self.surf_max, 3)
        while len(area) > 1:
            sf = min(area, key=area.get)
            if len(area) <= most and area[sf] >= self.surf_least: break
            metal = sf in METALS; kin = [o for o in area if o != sf and (o in METALS) == metal]
            dst = NEAR.get(sf) if NEAR.get(sf) in area else max(kin, key=area.get) if kin else None
            if dst is None:
                if len(area) <= most: break
                dst = max((o for o in area if o != sf), key=area.get)
            area[dst] += area.pop(sf)
            for k, v in to.items():
                if v == sf: to[k] = dst
        return lambda sf: to[remap.get(sf, remap.get('*', sf))]

    def _dress(self):
        """Move palette geometry onto shared detail surfaces."""
        for gname, G in self.groups.items():
            if gname in self.flat_groups: continue
            pick = {}
            for mn, parts in G['parts'].items():
                d0 = self.byname[mn]
                if d0['kind'] != 'col': continue
                for g, c in parts:
                    rec = self.local.get(id(g)); sf = rec[1] if rec else self.surface(d0)
                    if sf: pick[id(g)] = (sf, g)
            if not pick: continue
            final = self._surfaces(gname, pick.values()); out = {}
            for mn, parts in G['parts'].items():
                for g, c in parts:
                    if id(g) in pick:
                        sf = final(pick[id(g)][0]); to = f'tx_{sf}__pal'
                        if to not in self.byname:
                            ex = dict(self.surf_ex.get(sf, {}))
                            if self.surf_m != 1: ex['tile'] = self.surf_m
                            self.byname[to] = dict(kind='tex', name=to, tex=sf, ex=ex, uv=1.0, box=True, c=None)
                    else: to = mn
                    out.setdefault(to, []).append((g, c))
            G['parts'] = out

    def export(self, fname=None, ao=None, ao_groups=None, ao_floor=0.35, **kw):
        """ao: occlusion distance in metres for vertex AO (only sensible on non-lib materials)."""
        C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]]); Ci = np.linalg.inv(C)
        meshes = {}; tris = 0; calls = 0; objs = {}
        if getattr(self, 'folded', None): self._fold()
        post = kw.pop('post', None)
        if post: post(ao); ao = None
        if hasattr(self, 'byname'): self._dress()
        for name, G in self.groups.items():
            a = None
            if callable(ao): a = ao(name, G) if G['parts'] else None
            elif ao and G['parts'] and (ao_groups is None or name in ao_groups): a = self._ao(G, ao, floor=ao_floor)
            me = self._mesh(name, G, a)
            if me is None: continue
            meshes[name] = me
            if name.startswith('proto_'): continue
            ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.location = mxb.G(*G['pivot'])
            for k, v in G['ex'].items(): ob[k] = v
            objs[name] = ob; tris += len(me.polygons); calls += len(me.materials)
        for i, (name, m, parent) in enumerate(self.insts):
            me = meshes['proto_' + name]; ob = bpy.data.objects.new(f'i_{name}_{i}', me); bpy.context.scene.collection.objects.link(ob)
            ob['inst'] = name
            for k, v in self.groups['proto_' + name]['ex'].items(): ob[k] = v
            if parent in objs:
                ob.parent = objs[parent]; m = T(*(-self.groups[parent]['pivot'])) @ m
            ob.matrix_basis = Matrix((C @ m @ Ci).tolist()); tris += len(me.polygons)
        calls += sum(len(meshes['proto_' + n].materials) for n in {n for n, _, _ in self.insts})
        if self.marks: bpy.context.scene['marks'] = json.dumps(self.marks)
        print(f'[{self.name}] tris={tris} drawcalls~{calls} unique={sum(len(m.polygons) for m in meshes.values())} bevels={self.nbev}')
        for name, me in meshes.items():
            if len(me.polygons) > 3000: print(f'   {name}: {len(me.polygons)}')
        path = os.path.join(OUT, (fname or self.name) + '.glb'); os.makedirs(OUT, exist_ok=True)
        tmp = f'/tmp/finale_{self.name}.glb'
        bits = [str(kw.pop('pbits', 14)), str(kw.pop('ubits', 12))]
        mxb.export(tmp, export_vertex_color='ACTIVE', export_meshopt_compression_enable=False, **kw)
        import subprocess; subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), tmp, path, *bits], check=True)
        return path
