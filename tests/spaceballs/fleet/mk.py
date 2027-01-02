"""Modelling kit for the fleet and set props. Runs inside Blender's Python.

Coordinates are the game's: metres, +Y up, +Z forward, +X is the model's left.
A Model holds named, articulated parts. Each part becomes one mesh drawn with the shared
world shader (js/fleet/surf.js). Ambient occlusion is ray cast with Blender's BVH tree.
"""
import sys, os, math, json, random, re, time
from contextlib import contextmanager
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix, Euler, noise as bnoise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon, delaunay_2d_cdt

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../art'))
from pack import Pack, GAME

TAU = math.pi * 2
FAR = 1e4


def load_layers(path):
    s = open(path).read()
    return {k: v[0] for k, v in json.loads(s[s.index('{'):s.rindex('}') + 1])['layers'].items()}


LAYERS = load_layers(os.path.join(GAME, 'js/fleet/layers.js'))
KIND = {'std': 0, 'soft': 1, 'lit': 2, 'coat': 3, 'blink': 4, 'pulse': 5, 'flat': 6, 'glass': 7, 'scan': 8, 'cut': 9}


def rgb(c):
    if isinstance(c, str):
        c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    if isinstance(c, (int, float)) and not isinstance(c, bool):
        if isinstance(c, int) and c > 1: return np.array([(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255])
        return np.array([c, c, c], float)
    return np.array(c, float)


class Mat:
    def __init__(self, layer='paint', c='#808080', rough=.5, metal=0., emit=0., wear=.4, grime=.4, tile=1., chan=0, kind='std', ao=1.):
        self.layer, self.c, self.rough, self.metal, self.emit = layer, rgb(c), rough, metal, emit
        self.wear, self.grime, self.tile, self.chan, self.kind, self.ao = wear, grime, tile, chan, kind, ao

    def __call__(self, c=None, **k):
        m = Mat.__new__(Mat); m.__dict__.update(self.__dict__)
        if c is not None: m.c = rgb(c)
        m.__dict__.update(k); return m

    def k(self, f):
        m = self(); m.c = np.clip(self.c * f, 0, 1); return m

    def mix(self, c, t):
        m = self(); m.c = self.c * (1 - t) + rgb(c) * t; return m


def paint(c, rough=.45, **k): return Mat('paint', c, rough, **{'wear': .5, 'grime': .4, 'tile': 1.5, **k})
def gloss(c, rough=.25, **k): return Mat('paint', c, rough, **{'wear': .25, 'grime': .2, 'tile': 1.5, 'kind': 'coat', **k})
def steel(c='#9a9ea4', rough=.38, **k): return Mat('brushed', c, rough, 1, **{'wear': .4, 'grime': .4, 'tile': .8, **k})
def chrome(c='#d8dce0', rough=.12, **k): return Mat('paint', c, rough, 1, **{'wear': .1, 'grime': .15, 'tile': 1, **k})
def gold(c='#d8a848', rough=.28, **k): return Mat('brushed', c, rough, 1, **{'wear': .2, 'grime': .2, 'tile': .8, **k})
def rubber(c='#1c1c1e', rough=.8, **k): return Mat('rubber', c, rough, **{'wear': .1, 'grime': .3, 'tile': .5, **k})
def glow(c, e=3., rough=.4, **k): return Mat('paint', c, rough, 0, e, **{'wear': 0, 'grime': 0, 'kind': 'flat', **k})
def cloth(c, rough=.9, **k): return Mat('cloth', c, rough, **{'wear': 0, 'grime': .2, 'tile': .5, 'kind': 'soft', **k})
def glass(c='#0a0d12', rough=.12, **k): return Mat('paint', c, rough, 0, **{'wear': 0, 'grime': .1, 'kind': 'glass', **k})
def dark(c='#15161a', rough=.7, **k): return Mat('paint', c, rough, **{'wear': .1, 'grime': .2, **k})


# ------------------------------------------------------------------ transforms
def T(x=0, y=0, z=0):
    if hasattr(x, '__len__'): x, y, z = x
    m = np.eye(4); m[:3, 3] = (x, y, z); return m


def S(x=1, y=None, z=None):
    if hasattr(x, '__len__'): x, y, z = x
    return np.diag([x, x if y is None else y, x if z is None else z, 1.])


def R(axis, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a); m = np.eye(4)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    m[i, i] = c; m[i, j] = -s; m[j, i] = s; m[j, j] = c
    return m


def RX(d): return R('x', d)
def RY(d): return R('y', d)
def RZ(d): return R('z', d)


def X(pos=(0, 0, 0), rot=(0, 0, 0), s=1):
    """Translate @ Ry @ Rx @ Rz @ scale. rot in degrees (x, y, z)."""
    return T(pos) @ RY(rot[1]) @ RX(rot[0]) @ RZ(rot[2]) @ S(s)


def unit(v):
    v = np.asarray(v, float); n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)


def frame(o, ydir, xdir=None):
    """Matrix at o whose +Y points along ydir."""
    y = unit(ydir)
    if xdir is None: xdir = (1, 0, 0) if abs(y[0]) < .9 else (0, 0, 1)
    x = np.asarray(xdir, float); x = unit(x - y * x.dot(y)); z = np.cross(x, y)
    m = np.eye(4); m[:3, 0] = x; m[:3, 1] = y; m[:3, 2] = z; m[:3, 3] = o
    return m


def look(o, zdir, up=(0, 1, 0)):
    """Matrix at o whose +Z points along zdir."""
    z = unit(zdir); up = unit(up)
    if abs(z.dot(up)) > .99: up = np.array([1., 0, 0]) if abs(z[0]) < .9 else np.array([0, 0, 1.])
    x = unit(np.cross(up, z)); y = np.cross(z, x)
    m = np.eye(4); m[:3, 0] = x; m[:3, 1] = y; m[:3, 2] = z; m[:3, 3] = o
    return m


def lerp(a, b, t): return a + (b - a) * t
def clamp(v, a=0., b=1.): return max(a, min(b, v))
def smooth(t): t = clamp(t); return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ geometry
class G:
    __slots__ = ('P', 'N', 'UV', 'E', 'I', 'C')

    def __init__(self, P, N, UV, I, E=None, C=None):
        self.P = np.asarray(P, float).reshape(-1, 3); self.N = np.asarray(N, float).reshape(-1, 3)
        n = len(self.P)
        self.UV = np.zeros((n, 2)) if UV is None else np.asarray(UV, float).reshape(-1, 2)
        self.I = np.asarray(I, np.int64).reshape(-1, 3)
        self.E = np.full((n, 4), FAR) if E is None else np.asarray(E, float).reshape(-1, 4)
        self.C = C

    def xf(self, M):
        A = M[:3, :3]; P = self.P @ A.T + M[:3, 3]
        N = unit(self.N @ np.linalg.inv(A))
        I = self.I[:, ::-1] if np.linalg.det(A) < 0 else self.I
        sc = abs(np.linalg.det(A)) ** (1 / 3)
        E = self.E if abs(sc - 1) < 1e-6 else np.where(self.E < FAR, self.E * sc, FAR)
        return G(P, N, self.UV * sc, I, E, self.C)

    def flip(self): return G(self.P, -self.N, self.UV, self.I[:, ::-1], self.E, self.C)

    def two(self): return cat([self, self.flip()])

    def warp(self, f, renorm=True):
        P = f(self.P.copy())
        g = G(P, self.N, self.UV, self.I, self.E, self.C)
        if renorm: g.N = vnormals(P, self.I)
        return g

    def boxuv(self):
        self.UV = boxuv(self.P, self.N); return self


def boxuv(P, N):
    a = np.abs(N); ax = a.argmax(1)
    uv = np.empty((len(P), 2))
    for i, (u, v) in enumerate(((2, 1), (0, 2), (0, 1))):
        m = ax == i; uv[m, 0] = P[m, u]; uv[m, 1] = P[m, v]
    return uv


def vnormals(P, I):
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    N = np.zeros_like(P)
    for k in range(3): np.add.at(N, I[:, k], fn)
    return unit(N)


def cat(gs):
    gs = [g for g in gs if g is not None and len(g.I)]
    if not gs: return G(np.zeros((0, 3)), np.zeros((0, 3)), None, np.zeros((0, 3)))
    off = np.cumsum([0] + [len(g.P) for g in gs[:-1]])
    C = None
    if any(g.C is not None for g in gs): C = np.concatenate([(g.C if g.C is not None else np.ones((len(g.P), 4))) for g in gs])
    return G(np.concatenate([g.P for g in gs]), np.concatenate([g.N for g in gs]), np.concatenate([g.UV for g in gs]),
             np.concatenate([g.I + o for g, o in zip(gs, off)]), np.concatenate([g.E for g in gs]), C)


def gridI(nu, nv, wrap=False):
    """Indices for a (nv+1) x (nu+1) grid; u runs fastest. Front face when u x v points at the viewer."""
    j, i = np.mgrid[0:nv, 0:nu]; a = (j * (nu + 1) + i).ravel(); b = a + 1; c = a + nu + 1; d = c + 1
    return np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, c], 1)])


def g_grid(P, UV=None, wrapu=False, wrapv=False, flat=False):
    """P: (nv+1, nu+1, 3)."""
    P = np.asarray(P, float); nv, nu = P.shape[0] - 1, P.shape[1] - 1
    if UV is None:
        du = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))])
        dv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))])
        UV = np.stack(np.meshgrid(du, dv), -1)
    F = P.reshape(-1, 3); I = gridI(nu, nv)
    if flat: return g_flat(F, I, np.asarray(UV).reshape(-1, 2))
    N = vnormals(F, I).reshape(nv + 1, nu + 1, 3)
    if wrapu: s = unit(N[:, 0] + N[:, -1]); N[:, 0] = s; N[:, -1] = s
    if wrapv: s = unit(N[0] + N[-1]); N[0] = s; N[-1] = s
    return G(F, N.reshape(-1, 3), np.asarray(UV).reshape(-1, 2), I)


def g_flat(P, I, UV=None):
    P = np.asarray(P, float); I = np.asarray(I).reshape(-1, 3)
    F = P[I.reshape(-1)]; t = F.reshape(-1, 3, 3)
    n = unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])); N = np.repeat(n, 3, 0)
    U = boxuv(F, N) if UV is None else np.asarray(UV)[I.reshape(-1)]
    return G(F, N, U, np.arange(len(F)).reshape(-1, 3))


def g_quad(a, b, c, d, edges=True):
    """Counter-clockwise quad."""
    P = np.array([a, b, c, d], float); n = unit(np.cross(P[1] - P[0], P[3] - P[0]))
    w = np.linalg.norm(P[1] - P[0]); h = np.linalg.norm(P[3] - P[0])
    UV = np.array([[0, 0], [w, 0], [w, h], [0, h]])
    E = np.array([[0, w, 0, h], [w, 0, 0, h], [w, 0, h, 0], [0, w, h, 0]]) if edges else None
    return G(P, np.tile(n, (4, 1)), UV, [[0, 1, 2], [0, 2, 3]], E)


def g_poly(pts, n=None, holes=()):
    """Flat polygon (3D points), optionally with holes."""
    pts = np.asarray(pts, float)
    if n is None:
        n = np.zeros(3)
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]
            n += [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]
        n = unit(n)
    n = np.asarray(n, float)
    loops = [pts] + [np.asarray(h, float) for h in holes]
    tris = tessellate_polygon([[Vector(p) for p in l] for l in loops])
    P = np.concatenate(loops); I = np.array(tris, np.int64).reshape(-1, 3)
    if len(I):
        fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
        bad = fn @ n < 0; I[bad] = I[bad][:, ::-1]
    N = np.tile(n, (len(P), 1))
    return G(P, N, boxuv(P, N), I)


_FACES = [((1, 0, 0), (0, 0, -1), (0, 1, 0)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 1, 0), (1, 0, 0), (0, 0, -1)),
          ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (-1, 0, 0), (0, 1, 0))]
_box_cache = {}


def g_box(w, h, d, b=0., seg=1, skip='', sub=0):
    """Centred box. b = bevel. seg 0: no bevel geometry (shader rounds it). skip: faces to omit, e.g. '-y+z'."""
    key = (round(w, 5), round(h, 5), round(d, 5), round(b, 5), seg, skip, sub)
    if key in _box_cache: return _box_cache[key]
    H = np.array([w, h, d]) / 2
    b = min(b, H.min() * .9) if seg else 0
    P, N, UV, E, I = [], [], [], [], []
    names = ['+x', '-x', '+y', '-y', '+z', '-z']
    for (n, u, v), nm in zip(_FACES, names):
        if nm in skip: continue
        n, u, v = np.array(n, float), np.array(u, float), np.array(v, float)
        hn, hu, hv = abs(n) @ H, abs(u) @ H, abs(v) @ H
        iu, iv = hu - b, hv - b
        if b > 0:
            # rings from the face edge out to the 45 degree line
            ts = [k / seg for k in range(seg + 1)]
            cu = [(-1, t) for t in ts[::-1]] + [(1, t) for t in ts]
            if sub: cu = cu[:seg + 1] + [(0, (k + 1) / (sub + 1)) for k in range(sub)] + cu[seg + 1:]
            cv = cu
        else:
            cu = cv = [(-1, 0)] + [(0, (k + 1) / (sub + 1)) for k in range(sub)] + [(1, 0)]
        base = len(P); m = len(cu)
        def coord(c, half):
            s, t = c
            if s == 0: return -half + 2 * half * t, 0., 0.
            a = t * math.pi / 4
            return s * (half + b * math.sin(a)), s * math.sin(a), a
        for cvv in cv:
            for cuu in cu:
                pu, nu_, au = coord(cuu, iu); pv, nv_, av = coord(cvv, iv)
                if b > 0 and (au or av):
                    # direction on the rounded corner, limited to this face's share
                    dirv = n * 1.0 + u * (math.tan(au) * np.sign(nu_)) + v * (math.tan(av) * np.sign(nv_))
                    dirv = dirv / np.linalg.norm(dirv)
                    core = n * (hn - b) + u * (np.sign(cuu[0]) * iu if cuu[0] else pu) + v * (np.sign(cvv[0]) * iv if cvv[0] else pv)
                    if seg == 1:
                        # chamfer: meet neighbours on the diagonal
                        p = core + (n + u * np.sign(nu_) + v * np.sign(nv_)) * b * .5
                    else: p = core + dirv * b
                    nn = dirv
                else:
                    p = n * hn + u * pu + v * pv; nn = n
                P.append(p); N.append(nn); UV.append((pu, pv))
                E.append((max(0, pu + iu), max(0, iu - pu), max(0, pv + iv), max(0, iv - pv)))
        for j in range(m - 1):
            for i in range(m - 1):
                a = base + j * m + i; I += [(a, a + 1, a + m + 1), (a, a + m + 1, a + m)]
    g = G(P, N, UV, I, E)
    if len(_box_cache) < 4000: _box_cache[key] = g
    return g


def g_taper(w, h, d, top=(1, 1), shift=(0, 0), b=0., seg=1, skip=''):
    """Box standing on y=0 whose top is scaled and shifted."""
    g = g_box(w, h, d, b, seg, skip)
    P = g.P.copy(); t = P[:, 1] / h + .5
    tx, tz = top if hasattr(top, '__len__') else (top, top)
    P[:, 0] = P[:, 0] * (1 + (tx - 1) * t) + shift[0] * t
    P[:, 2] = P[:, 2] * (1 + (tz - 1) * t) + shift[1] * t
    P[:, 1] += h / 2
    if b > 0 and seg: return G(P, vnormals(P, g.I), g.UV, g.I, g.E)
    return G(P, vnormals(P, g.I), g.UV, g.I, g.E)


def g_hull8(c):
    """Six-sided solid from 8 corners: bottom 4 (x-,z-),(x+,z-),(x+,z+),(x-,z+) then top 4."""
    c = np.asarray(c, float); ctr = c.mean(0); out = []
    for q in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        p = c[list(q)]; n = np.cross(p[2] - p[0], p[3] - p[1])
        if np.linalg.norm(n) < 1e-12: continue
        if n @ (p.mean(0) - ctr) < 0: p = p[::-1]; n = -n
        g = g_quad(*p); g.N[:] = unit(n); g.UV = boxuv(g.P, g.N); out.append(g)
    return cat(out)


def g_lathe(prof, n=16, arc=360, a0=0, sharp=40, caps=False, uvk=1.):
    """Revolve [(r, y), ...] about Y. Going up the outside faces outward."""
    prof = np.asarray(prof, float); full = arc >= 360
    ang = np.radians(a0 + np.linspace(0, arc, n + 1))
    ca, sa = np.cos(ang), np.sin(ang)
    seg = np.diff(prof, axis=0); ln = np.linalg.norm(seg, axis=1)
    sn = np.stack([seg[:, 1], -seg[:, 0]], 1) / np.maximum(ln, 1e-12)[:, None]
    dist = np.concatenate([[0], np.cumsum(ln)])
    rmax = prof[:, 0].max(); circ = rmax * math.radians(arc)
    cs = math.cos(math.radians(sharp))
    P, N, UV, I = [], [], [], []
    base = 0
    for i in range(len(seg)):
        if ln[i] < 1e-9: continue
        ends = []
        for e, j in ((0, i - 1), (1, i + 1)):
            nn = sn[i].copy()
            if 0 <= j < len(seg) and ln[j] > 1e-9 and sn[j] @ sn[i] > cs: nn = unit(sn[i] + sn[j])
            ends.append(nn)
        for e in (0, 1):
            r, y = prof[i + e]; nr, ny = ends[e]
            P.append(np.stack([ca * r, np.full(n + 1, y), -sa * r], 1))
            N.append(np.stack([ca * nr, np.full(n + 1, ny), -sa * nr], 1))
            UV.append(np.stack([np.linspace(0, circ, n + 1), np.full(n + 1, dist[i + e])], 1))
        k = np.arange(n) + base
        if prof[i, 0] > 1e-9: I.append(np.stack([k, k + 1, k + n + 2], 1))
        if prof[i + 1, 0] > 1e-9: I.append(np.stack([k, k + n + 2, k + n + 1], 1))
        base += 2 * (n + 1)
    g = G(np.concatenate(P), np.concatenate(N), np.concatenate(UV) * uvk, np.concatenate(I))
    if caps and full:
        ex = [g]
        for (r, y), s in ((prof[0], -1), (prof[-1], 1)):
            if r > 1e-6: ex.append(g_disc(r, n).xf(T(0, y, 0) @ (RX(180) if s < 0 else np.eye(4))))
        g = cat(ex)
    return g


def g_disc(r, n=16, r0=0):
    a = np.linspace(0, TAU, n + 1); c, s = np.cos(a), -np.sin(a)
    if r0 <= 0:
        P = np.concatenate([[[0, 0, 0]], np.stack([c * r, c * 0, s * r], 1)]); k = np.arange(n) + 1
        I = np.stack([k * 0, k, k + 1], 1)
    else:
        P = np.concatenate([np.stack([c * r0, c * 0, s * r0], 1), np.stack([c * r, c * 0, s * r], 1)]); k = np.arange(n)
        I = np.concatenate([np.stack([k, k + n + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + 1], 1)])
    return G(P, np.tile([0, 1, 0], (len(P), 1)), P[:, [0, 2]], I)


def g_cyl(r, h, n=16, r2=None, b=0., caps=True, seg=1):
    r2 = r if r2 is None else r2
    if b > 0 and seg:
        b = min(b, h * .45, max(r, r2) * .45)
        if seg == 1: prof = [(max(r - b, 0), 0), (r, b), (r2, h - b), (max(r2 - b, 0), h)]
        else:
            prof = [(max(r - b, 0) + b * math.sin(t), b - b * math.cos(t)) for t in np.linspace(0, math.pi / 2, seg + 1)]
            prof += [(max(r2 - b, 0) + b * math.cos(t), h - b + b * math.sin(t)) for t in np.linspace(0, math.pi / 2, seg + 1)]
        return g_lathe(prof, n, caps=caps, sharp=50 if seg > 1 else 30)
    return g_lathe([(r, 0), (r2, h)], n, caps=caps)


def g_sphere(r=1, n=16, m=None, half=False):
    m = m or max(4, n // 2)
    t0 = 0 if half else -math.pi / 2
    prof = [(r * math.cos(t), r * math.sin(t)) for t in np.linspace(t0, math.pi / 2, m + 1)]
    prof = [(max(a, 0) if abs(a) > 1e-9 else 0, b) for a, b in prof]
    return g_lathe(prof, n, sharp=80)


def g_torus(R_, r, n=24, k=8, arc=360, a0=0):
    prof = [(R_ + r * math.cos(t), r * math.sin(t)) for t in np.linspace(-math.pi, math.pi, k + 1)]
    return g_lathe(prof, n, arc, a0, sharp=80)


def spline(pts, n=6, closed=False):
    P = np.asarray(pts, float)
    if closed: Q = np.concatenate([P[-1:], P, P[:2]])
    else: Q = np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]])
    out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        for k in range(n):
            t = k / n; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(Q[-2]); return np.array(out)


def fillet(pts, r, n=4):
    """Round the corners of a polyline."""
    P = np.asarray(pts, float); out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]
        la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b); k = min(r, la * .5, lc * .5)
        p, q = b + (a - b) / la * k, b + (c - b) / lc * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * p + 2 * (1 - t) * t * b + t * t * q)
    out.append(P[-1]); return np.array(out)


def g_tube(pts, r, n=8, caps=True, flat=1., up=None, closed=False, prof=None):
    P = np.asarray(pts, float); m = len(P)
    Rr = np.broadcast_to(np.asarray(r, float), (m,)) if np.ndim(r) == 0 else np.asarray(r, float)
    t = np.gradient(P, axis=0)
    if closed: t[0] = t[-1] = P[1] - P[-2]
    t = unit(t)
    ref = np.asarray(up, float) if up is not None else (np.array([0, 1., 0]) if abs(t[0][1]) < .9 else np.array([1., 0, 0]))
    u = unit(np.cross(t[0], ref)); U = []
    for i in range(m):
        u = u - t[i] * (u @ t[i]); u = unit(u) if np.linalg.norm(u) > 1e-6 else unit(np.cross(t[i], [0.3, .5, .8])); U.append(u)
    U = np.array(U); W = np.cross(t, U)
    if prof is None:
        a = np.linspace(0, TAU, n + 1); pr = np.stack([np.cos(a), np.sin(a) * flat], 1)
    else: pr = np.asarray(prof, float); n = len(pr) - 1
    ring = P[:, None] + (U[:, None] * pr[None, :, :1] + W[:, None] * pr[None, :, 1:]) * Rr[:, None, None]
    dist = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    UV = np.stack(np.meshgrid(np.linspace(0, TAU * Rr.max(), n + 1), dist), -1)
    g = g_grid(ring, UV, wrapu=True)
    # orientation check
    c = np.repeat(P, n + 1, 0)
    if ((g.P - c) * g.N).sum() < 0: g = g.flip()
    if prof is None and flat == 1.:
        rad = unit(g.P - c); slope = np.gradient(Rr) / np.maximum(np.gradient(dist), 1e-9)
        g.N = unit(rad - np.repeat(t, n + 1, 0) * np.repeat(slope, n + 1)[:, None])
    if caps and not closed:
        ex = [g]
        for i, s in ((0, -1), (m - 1, 1)):
            if Rr[i] > 1e-6: ex.append(g_poly(ring[i, :-1], t[i] * s))
        g = cat(ex)
    return g


def area2(p):
    p = np.asarray(p); return .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])


def inset2(p, d):
    """Offset a CCW polygon inward by d."""
    p = np.asarray(p, float); a = np.roll(p, 1, 0); b = np.roll(p, -1, 0)
    e1, e2 = unit(p - a), unit(b - p)
    n1 = np.stack([-e1[:, 1], e1[:, 0]], 1); n2 = np.stack([-e2[:, 1], e2[:, 0]], 1)
    m = unit(n1 + n2); k = np.maximum((m * n1).sum(1), .35)
    return p + m * (d / k)[:, None]


def g_extrude(pts, h, b=0., holes=(), top=1., sharp=35, caps=(True, True), seg=1):
    """Extrude a 2D outline in XZ (x, z) upward by h. Outline given as (x, y2) mapped to (x, -z) so it reads from above."""
    p = np.asarray(pts, float)
    if area2(p) < 0: p = p[::-1]
    hs = [np.asarray(q, float) for q in holes]; hs = [q[::-1] if area2(q) > 0 else q for q in hs]
    b = min(b, h * .45) if seg else 0
    ctr = p.mean(0)
    def to3(q, y): return np.stack([q[:, 0], np.full(len(q), y), -q[:, 1]], 1)
    def sc(q, y): return ctr + (q - ctr) * (1 + (top - 1) * y / h) if top != 1 else q
    out = []
    def walls(q, levels):
        # levels: [(outline, y)]
        m = len(q); e = unit(np.roll(q, -1, 0) - q); en = np.stack([e[:, 1], -e[:, 0]], 1)
        cs = math.cos(math.radians(sharp))
        per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(q, -1, 0) - q, axis=1))])
        P, N, UV, I, E = [], [], [], [], []
        for i in range(m):
            j = (i + 1) % m
            na = unit(en[i] + en[i - 1]) if en[i] @ en[i - 1] > cs else en[i]
            nb = unit(en[i] + en[j]) if en[i] @ en[j] > cs else en[i]
            L_ = per[i + 1] - per[i]
            for (qa, ya), (qb, yb) in zip(levels, levels[1:]):
                A, B, C, D = to3(sc(qa[[i, j]], ya), ya).tolist() + to3(sc(qb[[j, i]], yb), yb).tolist()
                quad = np.array([A, B, C, D]); fn = np.cross(quad[1] - quad[0], quad[3] - quad[0])
                if np.linalg.norm(fn) < 1e-12: fn = np.cross(quad[2] - quad[1], quad[3] - quad[1])
                if np.linalg.norm(fn) < 1e-12: continue
                fn = unit(fn); base = len(P)
                for nn in (na, nb, nb, na):
                    n3 = np.array([nn[0], 0, -nn[1]]); hz = math.sqrt(max(0, 1 - fn[1] ** 2))
                    N.append(unit(n3 * hz + [0, fn[1], 0]))
                P += quad.tolist(); UV += [(per[i], ya), (per[i + 1], ya), (per[i + 1], yb), (per[i], yb)]
                E += [(FAR, FAR, ya, h - ya), (FAR, FAR, ya, h - ya), (FAR, FAR, yb, h - yb), (FAR, FAR, yb, h - yb)]
                I += [(base, base + 1, base + 2), (base, base + 2, base + 3)]
        return G(P, N, UV, I, E)
    def levels(q):
        if b <= 0: return [(q, 0), (q, h)]
        qi = inset2(q, b); lo = [(qi, 0), (q, b)] if caps[0] else [(q, 0)]
        hi = [(q, h - b), (qi, h)] if caps[1] else [(q, h)]
        return lo + hi
    lv = levels(p); out.append(walls(p, lv))
    hl = [levels(q) for q in hs]
    for q, l in zip(hs, hl): out.append(walls(q, l))
    if caps[0]: out.append(g_poly(to3(sc(lv[0][0], 0), 0), (0, -1, 0), [to3(sc(l[0][0], 0), 0) for l in hl]))
    if caps[1]: out.append(g_poly(to3(sc(lv[-1][0], h), h), (0, 1, 0), [to3(sc(l[-1][0], h), h) for l in hl]))
    return cat(out)


def rrect(w, h, r, n=4, cx=0, cy=0):
    r = min(r, w / 2, h / 2); out = []
    if r <= 0: return [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)]
    for (sx, sy, a0) in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n); out.append((cx + sx * (w / 2 - r) + r * math.cos(a), cy + sy * (h / 2 - r) + r * math.sin(a)))
    return out


def ngon(r, n=8, rot=0, sy=1): return [(r * math.cos(math.radians(rot + 360 * i / n)), r * sy * math.sin(math.radians(rot + 360 * i / n))) for i in range(n)]


def roundpoly(pts, r, n=3):
    P = np.asarray(pts, float); out = []
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
        rr = r[i] if hasattr(r, '__len__') else r
        if rr <= 0: out.append(b); continue
        la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b); k = min(rr, la * .5, lc * .5)
        p, q = b + (a - b) / la * k, b + (c - b) / lc * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * p + 2 * (1 - t) * t * b + t * t * q)
    return np.array(out)


def g_loft(rings, closed=True, caps=True, flat=False, sharp=None):
    """rings: list of (k, 3) arrays."""
    A = np.asarray(rings, float)
    if closed: A = np.concatenate([A, A[:, :1]], 1)
    if sharp is not None and not flat:
        # split along the ring at sharp corners
        k = A.shape[1]; e = unit(np.diff(A, axis=1)).mean(0); e = unit(e)
        cs = math.cos(math.radians(sharp)); cuts = [0] + [i for i in range(1, k - 1) if e[i - 1] @ e[i] < cs] + [k - 1]
        dist = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=2).mean(1))])
        per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=1), axis=2).mean(0))])
        g = cat([g_grid(A[:, a:b + 1], np.stack(np.meshgrid(per[a:b + 1], dist), -1)) for a, b in zip(cuts, cuts[1:])])
    else: g = g_grid(A, wrapu=closed, flat=flat)
    ctr = A.reshape(-1, 3).mean(0)
    if closed and ((g.P - ctr) * g.N).sum() < 0: g = g.flip()
    if caps and closed:
        R0 = A[:, :-1]; ex = [g]
        ax = unit(R0[-1].mean(0) - R0[0].mean(0))
        for ring, s in ((R0[0], -1), (R0[-1], 1)):
            if np.ptp(ring, 0).max() > 1e-6:
                c = ring - ring.mean(0); nrm = unit(np.cross(c, np.roll(c, -1, 0)).sum(0))
                if np.linalg.norm(nrm) < .5: continue
                if nrm @ ax * s < 0: nrm = -nrm
                ex.append(g_poly(ring, nrm))
        g = cat(ex)
    return g


def superellipse(w, h, e=2., n=16, cx=0, cy=0):
    a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a)
    return np.stack([cx + w * np.sign(c) * np.abs(c) ** (2 / e), cy + h * np.sign(s) * np.abs(s) ** (2 / e)], 1)


def g_body(secs, n=16, **k):
    """secs: (z, halfw, halfh, y[, e[, x]]) along Z."""
    rings = []
    for s in secs:
        z, w, h, y = s[:4]; e = s[4] if len(s) > 4 else 2; x = s[5] if len(s) > 5 else 0
        q = superellipse(max(w, 1e-4), max(h, 1e-4), e, n, x, y); rings.append(np.column_stack([q, np.full(n, z)]))
    return g_loft(rings, **k)


def g_cushion(w, h, d, r=.05, n=3, puff=0.):
    """Soft rounded box centred at origin."""
    r = min(r, w / 2 * .98, h / 2 * .98, d / 2 * .98)
    g = g_box(w, h, d, r, max(2, n), sub=2 if puff else 0)
    if puff:
        P = g.P.copy(); H = np.array([w, h, d]) / 2; q = np.clip(1 - (P / H) ** 2, 0, 1)
        P = P + g.N * puff * (q[:, [1, 0, 0]] * q[:, [2, 2, 1]])
        g = G(P, vnormals(P, g.I), g.UV, g.I, None)
    return g


# ------------------------------------------------------------------ bmesh bridge
def to_bm(g, weld=1e-5):
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in g.P.tolist()]
    for t in g.I.tolist():
        try: bm.faces.new([vs[i] for i in t])
        except ValueError: pass
    if weld: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    bm.normal_update(); return bm


def from_bm(bm, sharp=40, flat=False):
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update(); bm.verts.index_update()
    P = np.array([v.co[:] for v in bm.verts]); I = np.array([[v.index for v in f.verts] for f in bm.faces], np.int64).reshape(-1, 3)
    return g_flat(P, I) if flat else g_smooth(P, I, sharp)


def g_smooth(P, I, sharp=40):
    """Auto-smoothed normals for an indexed triangle soup."""
    P = np.asarray(P, float); I = np.asarray(I, np.int64)
    # weld
    q = np.round(P / (np.ptp(P, 0).max() * 1e-5 + 1e-9)).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    P = P[first]; I = inv[I]
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); fu = unit(fn)
    cs = math.cos(math.radians(sharp))
    order = np.argsort(I.ravel(), kind='stable'); corners = I.ravel()[order]
    starts = np.searchsorted(corners, np.arange(len(P) + 1))
    N = np.zeros((len(I) * 3, 3))
    for v in range(len(P)):
        cs_ = order[starts[v]:starts[v + 1]]
        if not len(cs_): continue
        f = cs_ // 3; m = (fu[f] @ fu[f].T) > cs
        N[cs_] = m @ fn[f]
    N = unit(N); F = P[I.ravel()]
    return weld(G(F, N, boxuv(F, N), np.arange(len(F)).reshape(-1, 3)))


def weld(g):
    key = np.round(np.column_stack([g.P * 1e4, g.N * 100, g.UV * 1e3])).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return G(g.P[first], g.N[first], g.UV[first], inv.ravel()[g.I], g.E[first], None if g.C is None else g.C[first])


def g_bevel(g, b, seg=1, angle=35, sharp=40):
    """Bevel a closed solid with bmesh."""
    bm = to_bm(g, np.ptp(g.P, 0).max() * 1e-5)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
    if b > 0 and es: bmesh.ops.bevel(bm, geom=es, offset=b, segments=seg, affect='EDGES', profile=.5, clamp_overlap=True)
    out = from_bm(bm, sharp); bm.free(); return out


def g_solid(pts):
    """Convex hull of points."""
    bm = bmesh.new()
    for p in np.asarray(pts).tolist(): bm.verts.new(p)
    r = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=list({v for v in r['geom_interior'] + r['geom_unused'] if isinstance(v, bmesh.types.BMVert)}), context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    out = from_bm(bm, flat=True); bm.free(); return out


def g_bool(a, b, op='DIFFERENCE', sharp=40):
    """Boolean through Blender's exact solver."""
    obs = []
    for g in (a, b):
        bm = to_bm(g, 1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob); obs.append(ob)
    md = obs[0].modifiers.new('b', 'BOOLEAN'); md.operation = op; md.object = obs[1]; md.solver = 'EXACT'
    dg = bpy.context.evaluated_depsgraph_get(); ev = obs[0].evaluated_get(dg)
    bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
    out = from_bm(bm, sharp); bm.free()
    for ob in obs: me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return out


def g_subdiv(g, levels=1, sharp=80):
    bm = to_bm(g, 1e-5)
    bmesh.ops.join_triangles(bm, faces=bm.faces, angle_face_threshold=math.radians(60), angle_shape_threshold=math.radians(60))
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('s', 'SUBSURF'); md.levels = levels
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
    bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
    out = from_bm(bm, sharp); bm.free(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return out


def g_decimate(g, ratio, sharp=60):
    bm = to_bm(g, 1e-6); me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
    bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
    out = from_bm(bm, sharp); bm.free(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return out


def nz(p, s=1., seed=0):
    return bnoise.noise(Vector((p[0] * s + seed * 7.13, p[1] * s + seed * 3.1, p[2] * s + seed * 5.7)))


def fbm3(p, s=1., seed=0, oct=4):
    return bnoise.fractal(Vector((p[0] * s + seed * 7.13, p[1] * s + seed * 3.1, p[2] * s + seed * 5.7)), 1., 2., oct)


def g_rock(r=1, s=(1, 1, 1), seed=0, sub=2, rough=.35, floor=-.4):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    rnd = random.Random(seed)
    cuts = [(unit([rnd.uniform(-1, 1), rnd.uniform(-.3, 1), rnd.uniform(-1, 1)]), rnd.uniform(.6, .9)) for _ in range(7)]
    for v in bm.verts:
        p = np.array(v.co[:]); p = p * (1 + rough * fbm3(p, 1.2, seed))
        for n, d in cuts:
            e = p @ n - d
            if e > 0: p = p - n * e * .9
        p[1] = max(p[1], floor); v.co = (p * np.array(s) * r).tolist()
    out = from_bm(bm, 45); bm.free(); return out


# ------------------------------------------------------------------ model
class Part:
    def __init__(self, name, pivot, parent):
        self.name, self.pivot, self.parent = name, np.asarray(pivot, float), parent
        self.items = []; self.meta = {}


class Model:
    def __init__(self, name, lod=0, ao=1., ground=False, reach=None, seed=1):
        self.name, self.lod, self.ao, self.ground, self.reach = name, lod, ao, ground, reach
        self.parts = {'body': Part('body', (0, 0, 0), None)}; self.cur = self.parts['body']
        self.stack = [np.eye(4)]; self.marks = {}; self.decals = []; self.glows = []; self.inst = {}; self.meta = {}
        self.r = random.Random(seed); self.minfeat = 0; self.shade = None; self.layers = LAYERS

    # detail helpers
    @property
    def hi(self): return self.lod == 0
    def n(self, k, lo=4): return k if self.lod == 0 else max(lo, int(k * .5))

    @contextmanager
    def at(self, pos=(0, 0, 0), rot=(0, 0, 0), s=1, M=None):
        if not hasattr(pos, '__len__'): raise TypeError('pos must be a triple')
        L = M if M is not None else X(pos, rot, s)
        self.stack.append(self.stack[-1] @ L)
        try: yield self
        finally: self.stack.pop()

    def mirror(self):
        """for s in m.mirror(): builds once as is and once mirrored in X."""
        return _Mirror(self)

    @contextmanager
    def part(self, name, pivot=(0, 0, 0), parent=None, **meta):
        prev = self.cur
        if name not in self.parts:
            pv = (self.stack[-1] @ np.array([*pivot, 1.]))[:3]
            self.parts[name] = Part(name, pv, parent or prev.name)
        self.cur = self.parts[name]; self.cur.meta.update(meta)
        try: yield self.cur
        finally: self.cur = prev

    def w(self, p): return (self.stack[-1] @ np.array([*p, 1.]))[:3]
    def wd(self, d): return self.stack[-1][:3, :3] @ np.asarray(d, float)

    def mark(self, name, p): self.marks[name] = [round(float(v), 3) for v in self.w(p)]

    def decal(self, key, p, w, h, normal=(0, 0, 1), up=(0, 1, 0), **k):
        """A label or marking, drawn at runtime by the model's decal table."""
        F = look(p, normal, up)
        self.decals.append({'k': key, 'part': self.cur.name, 'p': r3(self.w(p)), 'x': r3(self.wd(F[:3, 0]) * w), 'y': r3(self.wd(F[:3, 1]) * h), **k})

    def lamp(self, p, c, size, chan=0, d=None, **k):
        """A glow sprite (engine flare, nav light)."""
        sc = float(np.linalg.norm(self.stack[-1][:3, 0])); size = round(size * sc, 4)
        if 'len' in k: k['len'] = round(k['len'] * sc, 4)
        e = {'part': self.cur.name, 'p': r3(self.w(p)), 'c': [round(float(v), 3) for v in rgb(c)], 's': size, 'ch': chan, **k}
        if d is not None: e['d'] = r3(unit(self.wd(d)))
        self.glows.append(e)

    def add(self, g, m, M=None, uvoff=None, shade=None):
        if g is None or not len(g.I): return g
        W = self.stack[-1] if M is None else self.stack[-1] @ M
        g = g.xf(W)
        if self.lod and self.minfeat and np.ptp(g.P, 0).max() < self.minfeat and not m.emit: return g
        g.UV = g.UV / m.tile
        if uvoff is None: uvoff = (self.r.random() * 7, self.r.random() * 7) if m.kind != 'lit' else (0, 0)
        g.UV = g.UV + uvoff
        C = np.ones((len(g.P), 4)) if g.C is None else g.C.copy()
        C[:, :3] *= m.c
        sh = shade or self.shade
        if sh is not None: C = sh(g.P, g.N, C)
        g.C = C
        self.cur.items.append((g, m)); return g

    # ---- primitives. Positions are centres unless noted.
    def _seg(self, b): return (1 if self.hi else 0) if b else 0

    def box(self, m, p, size, b=0., rot=None, seg=None, skip='', sub=0, **k):
        g = g_box(*size, b, self._seg(b) if seg is None else (seg if self.hi else 0), skip, sub if self.hi else 0)
        return self.add(g, m, X(p, rot) if rot else T(p), **k)

    def slab(self, m, p, size, b=0., **k):
        """Box standing on p."""
        return self.box(m, (p[0], p[1] + size[1] / 2, p[2]), size, b, **k)

    def span(self, m, a, b_, bev=0., **k):
        a, b_ = np.asarray(a, float), np.asarray(b_, float)
        return self.box(m, (a + b_) / 2, np.abs(b_ - a), bev, **k)

    def taper(self, m, p, size, top=(1, 1), shift=(0, 0), b=0., rot=None, **k):
        return self.add(g_taper(*size, top, shift, b, self._seg(b)), m, X(p, rot or (0, 0, 0)), **k)

    def cyl(self, m, p, r, h, n=16, r2=None, b=0., axis='y', caps=True, mid=False, **k):
        """Cylinder from p along axis ('y', '-y', 'x', ...)."""
        g = g_cyl(r, h, self.n(n, 5 if n > 6 else n), r2, b, caps, self._seg(b))
        if mid: g = g.xf(T(0, -h / 2, 0))
        return self.add(g, m, T(p) @ AX[axis], **k)

    def lathe(self, m, prof, p=(0, 0, 0), n=16, axis='y', **k):
        a = {q: k.pop(q) for q in ('arc', 'a0', 'sharp', 'caps') if q in k}
        if not hasattr(p, '__len__'): p, n = (n if hasattr(n, '__len__') else (0, 0, 0)), p
        return self.add(g_lathe(prof, self.n(n, 6), **a), m, T(p) @ AX[axis], **k)

    def ball(self, m, p, r, s=(1, 1, 1), n=16, half=False, rot=(0, 0, 0), **k):
        return self.add(g_sphere(r, self.n(n, 6), half=half), m, X(p, rot, s), **k)

    def torus(self, m, p, R_, r, n=24, k=8, axis='y', arc=360, a0=0, **kw):
        return self.add(g_torus(R_, r, self.n(n, 8), self.n(k, 4), arc, a0), m, T(p) @ AX[axis], **kw)

    def rod(self, m, a, b, r, r2=None, n=8, caps=True, **k):
        a, b = np.asarray(a, float), np.asarray(b, float); L_ = np.linalg.norm(b - a)
        if L_ < 1e-9: return
        return self.add(g_cyl(r, L_, self.n(n, 4), r2, caps=caps), m, frame(a, b - a), **k)

    def beam(self, m, a, b, w, h=None, bev=0., up=None, **k):
        a, b = np.asarray(a, float), np.asarray(b, float); L_ = np.linalg.norm(b - a)
        if L_ < 1e-9: return
        F = look(a, b - a, up if up is not None else (0, 1, 0))
        return self.add(g_box(w, h or w, L_, bev, self._seg(bev)), m, F @ T(0, 0, L_ / 2), **k)

    def tube(self, m, pts, r, n=8, **k):
        a = {q: k.pop(q) for q in ('caps', 'flat', 'up', 'closed', 'prof') if q in k}
        return self.add(g_tube(pts, r, self.n(n, 4), **a), m, **k)

    def pipe(self, m, pts, r, bend=None, n=8, **k):
        return self.tube(m, fillet(pts, bend or r * 2.5, 3 if self.hi else 1), r, n, **k)

    def ext(self, m, pts, h, p=(0, 0, 0), plane='xz', b=0., mid=False, rot=None, **k):
        """Extrude an outline. plane 'xz': pts (x, -z) up +Y. 'xy': pts (x, y) toward +Z. 'zy': pts (z, y) toward -X... see PL."""
        a = {q: k.pop(q) for q in ('holes', 'top', 'sharp', 'caps') if q in k}
        g = g_extrude(pts, h, b, seg=self._seg(b), **a)
        if mid: g = g.xf(T(0, -h / 2, 0))
        return self.add(g, m, X(p, rot or (0, 0, 0)) @ PL[plane], **k)

    def loft(self, m, rings, **k):
        a = {q: k.pop(q) for q in ('closed', 'caps', 'flat', 'sharp') if q in k}
        return self.add(g_loft(rings, **a), m, **k)

    def body(self, m, secs, n=16, **k):
        a = {q: k.pop(q) for q in ('closed', 'caps', 'flat', 'sharp') if q in k}
        return self.add(g_body(secs, self.n(n, 6), **a), m, **k)

    def quad(self, m, a, b, c, d, **k): return self.add(g_quad(a, b, c, d), m, **k)

    def panel(self, m, p, w, h, normal=(0, 0, 1), up=(0, 1, 0), uv=None, **k):
        """A flat rectangle facing `normal`."""
        g = g_quad((-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0))
        if uv is not None: g.UV = np.array([[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]) * m.tile; k['uvoff'] = (0, 0)
        return self.add(g, m, look(p, normal, up), **k)

    def instance(self, key, M, tint=1.):
        self.inst.setdefault((key, self.cur.name), []).append((self.stack[-1] @ M, tint))


def r3(v): return [round(float(x), 4) for x in v]


AX = {'y': np.eye(4), '-y': RX(180), 'x': RZ(-90), '-x': RZ(90), 'z': RX(90), '-z': RX(-90)}
# extrusion planes: local (x, y2) -> world, extrusion direction
PL = {
    'xz': np.eye(4),                 # (x, -z), up
    'top': S(1, 1, -1),              # (x, z), up
    'xy': RX(90),                    # (x, y), toward +z
    'zy': np.array([[0, 1, 0, 0], [0, 0, -1, 0], [1, 0, 0, 0], [0, 0, 0, 1.]]),  # (z, y), toward +x
}


class _Mirror:
    def __init__(self, m): self.m = m
    def __iter__(self):
        for s in (1, -1):
            with self.m.at(M=S(s, 1, 1)): yield s


# ------------------------------------------------------------------ export
def merge(items, layers):
    P, N, UV, C, A, F, E, I = [], [], [], [], [], [], [], []
    off = 0
    for g, m in items:
        n = len(g.P)
        P.append(g.P); N.append(g.N); UV.append(g.UV); C.append(g.C); E.append(g.E); I.append(g.I + off); off += n
        a = np.tile([layers[m.layer], m.rough * 255, m.metal * 255, min(255, m.emit / 8 * 255)], (n, 1)).astype(float)
        if getattr(m, 'vmetal', None) is not None: a[:, 2] = m.vmetal * 255
        A.append(a)
        F.append(np.tile([m.wear * 255, m.grime * 255, m.chan, KIND[m.kind]], (n, 1)))
    cat_ = np.concatenate
    d = dict(P=cat_(P), N=cat_(N), UV=cat_(UV), C=cat_(C), A=cat_(A), F=cat_(F), E=cat_(E), I=cat_(I))
    SK = list(dict.fromkeys(m.scan for _, m in items if getattr(m, 'scan', None)))
    if SK: d['SK'] = SK; d['S'] = cat_([np.full(len(g.P), SK.index(m.scan) if getattr(m, 'scan', None) else -1) for g, m in items])
    return d


_DIRS = None
def hemi(k=16):
    i = np.arange(k) + .5; r = np.sqrt(i / k); a = i * 2.39996
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def bake_ao(meshes, reach, ground=False, k=14, strength=.85, extra=None):
    """meshes: list of merged dicts that occlude each other."""
    allP, allI, off = [], [], 0
    for d in meshes + (extra or []):
        solid = d['A'][d['I'][:, 0], 3] == 0
        allP.append(d['P']); allI.append(d['I'][solid] + off); off += len(d['P'])
    P = np.concatenate(allP); I = np.concatenate(allI)
    if not len(I): return
    tree = BVHTree.FromPolygons(P.tolist(), I.tolist(), all_triangles=True)
    D = hemi(k); eps = reach * .01
    for d in meshes:
        P, N, I = d['P'], d['N'], d['I']
        # sample a little inside each vertex's faces so corners are not buried
        cen = P[I].mean(1); acc = np.zeros_like(P); cnt = np.zeros(len(P))
        for c in range(3): np.add.at(acc, I[:, c], cen); np.add.at(cnt, I[:, c], 1)
        inward = acc / np.maximum(cnt, 1)[:, None] - P
        il = np.linalg.norm(inward, axis=1, keepdims=True)
        O = P + inward / np.maximum(il, 1e-9) * np.minimum(il * .3, reach * .08) + N * eps
        key = np.round(np.column_stack([P / (reach * .02), N * 3])).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        n = N[first]; o = O[first]
        ref = np.where(np.abs(n[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]])
        t = unit(np.cross(n, ref)); b = np.cross(n, t)
        dirs = D[None, :, :1] * t[:, None] + D[None, :, 1:2] * b[:, None] + D[None, :, 2:] * n[:, None]
        occ = np.zeros(len(first)); rc = tree.ray_cast
        skip = d['A'][first, 3] > 0
        ol, dl = o.tolist(), dirs.tolist()
        for i in range(len(first)):
            if skip[i]: continue
            ov = Vector(ol[i]); s = 0.
            for dv in dl[i]:
                hit = rc(ov, dv, reach)[3]
                if ground and dv[1] < -1e-3 and ol[i][1] > -eps:
                    gd = ol[i][1] / -dv[1]
                    if gd < reach and (hit is None or gd < hit): hit = gd
                if hit is not None: s += 1 - hit / reach
            occ[i] = s / k
        ao = 1 - np.minimum(1, occ * 1.6) * strength
        d['C'][:, 3] *= ao[inv]


def dedup(d):
    q = np.column_stack([np.round(d['P'] * 2e4), np.round(d['N'] * 127), np.round(d['UV'] * 512), np.round(d['C'] * 255), d['A'], d['F'], np.round(np.minimum(d['E'], 1e3) * 500)]).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    # keep first-seen order for better compression
    order = np.argsort(first); remap = np.empty_like(order); remap[order] = np.arange(len(order))
    first = first[order]; inv = remap[inv.ravel()]
    out = {k: v[first] for k, v in d.items() if k != 'I'}; out['I'] = inv[d['I']]
    I = out['I']; out['I'] = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    return out


def delta16(a): return np.diff(np.asarray(a, np.int64).T, axis=1, prepend=0).astype('<i2')


COMPACT = [0.]  # when set, positions are stored to this many metres and normals more coarsely


def write_mesh(pk, d, origin=(0, 0, 0)):
    d = dedup(d); P = d['P'] - np.asarray(origin)
    lo = P.min(0); ext = np.maximum(P.max(0) - lo, 1e-5)
    if COMPACT[0]: ext = np.maximum(ext, COMPACT[0] * 65535)
    q = np.round((P - lo) / ext * 65535)
    # uv: keep within int16 range by shifting whole tiles per... global shift is unsafe across seams, so scale
    uv = d['UV']; span = max(np.abs(uv).max(), 1e-3); us = min(1024., 32000 / span)
    nq = np.round(d['N'] * 127); C = np.round(np.clip(d['C'], 0, 1) * 255)
    if COMPACT[0]:
        us = min(us, 384.); nq = np.round(d['N'] * 63) * 2; C = np.minimum(255, np.round(C / 4) * 4)
    E = d['E']; fin = E[E < FAR * .5]; es = (max(fin.max(), 1e-3) if len(fin) else 1.) / 65000
    eq = np.where(E < FAR * .5, np.round(E / es), 65535)
    n = len(P); I = d['I'].ravel()
    out = {'n': n, 'lo': [float(v) for v in lo], 'ext': [float(v) for v in ext], 'us': us, 'es': float(es),
           'p': pk.add(delta16(q)), 'nr': pk.add(nq.T, 'i1'), 'uv': pk.add(delta16(np.round(uv * us))),
           'c': pk.add(C.T, 'u1'), 'a': pk.add(np.round(d['A']).T, 'u1'), 'f': pk.add(np.round(d['F']).T, 'u1'),
           'e': pk.add(delta16(eq))}
    if n < 65536: out['i'] = pk.add(delta16(I[:, None]))
    else: out['i'] = pk.add(np.diff(I, prepend=0).astype('<i4')); out['big'] = 1
    return out, len(I) // 3


def prepare(m):
    meshes = {k: merge(p.items, m.layers) for k, p in m.parts.items() if p.items}
    allP = np.concatenate([d['P'] for d in meshes.values()]); lo, hi = allP.min(0), allP.max(0)
    if m.ao:
        reach = m.reach or float(np.linalg.norm(hi - lo)) * .1 * m.ao
        main = [d for k, d in meshes.items() if not m.parts[k].meta.get('solo')]
        if main: bake_ao(main, reach, m.ground, 14 if m.hi else 8)
        for k, d in meshes.items():
            if m.parts[k].meta.get('solo'): bake_ao([d], reach, False, 10)
    return meshes, lo, hi


def scan_atlas(models, path, meta):
    """Lay out and write the atlas of scanned props used by these models. Returns a function that remaps a merged mesh."""
    if not any(getattr(m, 'scans', None) for m in models):
        for s in ('_sa.webp', '_sn.webp'):
            if os.path.exists(path + s): os.remove(path + s)
        return lambda d: d
    import scan
    A = scan.Atlas()
    for m in models: A.collect(m)
    A.layout(); meta['scan'] = A.write(path)
    return A.remap


def export(build, name, owner='fleet', lods=(0, 1), lib=None, path=None, **kw):
    """build(model) is run once per level of detail."""
    t0 = time.time(); pk = Pack(); meta = {'parts': {}, 'lods': len(lods)}; report = []
    path = path or f'{GAME}/assets/{owner}/{name}.bin'
    built = []
    for lod in lods:
        m = Model(name, lod, **kw); build(m); built.append(m)
    libs = {}
    for key, f in (lib or {}).items():
        libs[key] = []
        for lod in lods:
            lm = Model(key, lod, ao=kw.get('ao', 1), reach=None); f(lm); libs[key].append(lm)
    remap = scan_atlas(built + [lm for l in libs.values() for lm in l], path[:-4], meta)
    for li, lod in enumerate(lods):
        m = built[li]
        meshes, lo, hi = prepare(m); tris = 0
        for d in meshes.values(): remap(d)
        if li == 0:
            meta.update(lo=r3(lo), hi=r3(hi), marks=m.marks, decals=m.decals, glows=m.glows, **m.meta)
            for k, p in m.parts.items():
                par = m.parts[p.parent].pivot if p.parent else np.zeros(3)
                meta['parts'][k] = {'at': r3(p.pivot - par), 'parent': p.parent, 'lod': [None] * len(lods), **{a: b for a, b in p.meta.items() if a != 'solo'}}
        for k, d in meshes.items():
            if k not in meta['parts']: continue
            meta['parts'][k]['lod'][li], t = write_mesh(pk, d, m.parts[k].pivot); tris += t
        if m.inst:
            meta.setdefault('inst', [])
            for (key, part), lst in m.inst.items():
                pv = m.parts[part].pivot
                arr = np.array([np.concatenate([(T(-pv) @ M)[:3].T.ravel(), np.broadcast_to(rgb(tn) if not isinstance(tn, float) else [tn] * 3, 3)]) for M, tn in lst], np.float32)
                meta['inst'].append({'k': key, 'part': part, 'lod': li, 'n': len(lst), 'm': pk.add(arr, '<f4')})
        report.append(tris)
    if lib:
        meta['lib'] = {}
        for key, f in lib.items():
            ent = []
            for lm in libs[key]:
                if not lm.cur.items: ent.append(None); continue
                ms, _, _ = prepare(lm); ent.append(write_mesh(pk, remap(ms['body']))[0])
            meta['lib'][key] = ent
    pk.save(path, meta)
    print(f'MODEL {name}: tris {report} {os.path.getsize(path) // 1024}K {time.time() - t0:.1f}s  lo {meta["lo"]} hi {meta["hi"]}', flush=True)
    return meta


# ------------------------------------------------------------------ shared greebles
def greebles(m, mats, w, d, n, hmax, seed=0, big=.15, pipes=True, smin=None):
    """Scatter machinery over a w x d patch in the local XZ plane, growing +Y."""
    r = random.Random(seed); smin = smin or min(w, d) * .06
    if not m.hi: n = n // 4; smin *= 2
    for _ in range(n):
        k = r.random(); s = smin * (1 + r.random() ** 2 * 3) * (2.2 if r.random() < big else 1)
        bw, bd = min(s * r.uniform(.6, 1.8), w * .8), min(s * r.uniform(.6, 1.8), d * .8)
        x, z = r.uniform(-w / 2 + bw / 2, w / 2 - bw / 2), r.uniform(-d / 2 + bd / 2, d / 2 - bd / 2)
        h = hmax * r.uniform(.15, 1) * min(1, s / (smin * 2.5) + .3); mt = r.choice(mats)
        if k < .62: m.box(mt, (x, h / 2, z), (bw, h, bd), skip='-y')
        elif k < .74: m.add(g_taper(bw, h, bd, (r.uniform(.5, .9), r.uniform(.6, 1)), skip='-y'), mt, T(x, 0, z))
        elif k < .86: m.add(g_lathe([(min(bw, bd) / 2, 0), (min(bw, bd) / 2, h), (0, h)], 7), mt, T(x, 0, z))
        elif k < .93: m.add(g_sphere(min(bw, bd) / 2, 8, 3, True), mt, X((x, 0, z), s=(1, min(1.2, h / (min(bw, bd) / 2)), 1)))
        else: m.cyl(mt, (x - bw / 2, min(bd, h) / 2, z), min(bd, h) / 2, bw, 6, axis='x')
    if pipes and m.hi:
        for _ in range(max(1, n // 12)):
            pr = smin * r.uniform(.15, .35); z = r.uniform(-d / 2, d / 2) * .8; x0 = r.uniform(-w / 2, 0); L_ = r.uniform(.3, .9) * (w / 2 - x0)
            m.cyl(r.choice(mats), (x0, pr * 1.2, z), pr, L_, 6, axis='x')
