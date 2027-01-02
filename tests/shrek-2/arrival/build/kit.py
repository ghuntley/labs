"""Modelling kit for the arrival act. Runs inside Blender (blender -b --python build.py -- <stage>).

Geometry is authored in game coordinates (x east, y up, z south) and accumulated per object and
material family. Blender's BVH bakes ambient occlusion into vertex colours; bmesh is used for
organic and boolean work. Output is a glTF binary, compressed afterwards with meshopt.
"""
import math, json, struct, os, random, contextlib, zlib
import numpy as np

try:
    import bpy, bmesh
    from mathutils import Vector, Matrix, noise as bnoise
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import tessellate_polygon
except ImportError:  # pragma: no cover
    bpy = None

PI, TAU = math.pi, math.tau
F = np.float32

# metres per texture repeat
TILE = {'ashlar': 3.0, 'rubble': 2.6, 'castle': 3.0, 'brick': 2.0, 'cobble': 3.0, 'flag': 3.0, 'plaster': 3.0, 'stucco': 2.5, 'roof': 2.5,
        'slate': 2.5, 'thatch': 2.0, 'planks': 2.4, 'boards': 2.4, 'wood': 1.2, 'parquet': 2.5, 'bark': 2.0, 'grass': 3, 'dirt': 3, 'mud': 3,
        'sand': 3, 'snow': 4, 'rock': 4, 'cliff': 8, 'marble': 2.5, 'cloth': 0.8, 'leather': 0.6, 'metal': 1.0, 'paint': 2.0, 'gloss': 2.0,
        'glow': 1, 'glass': 1, 'gold': 1.0, 'leaf': 1.5, 'paper': 1, 'fabric': 0.5, 'icing': 1, 'cake': 1.0, 'damask': 1.2, 'check': 2.0, 'rug': 4, 'water': 4,
        'sandstone': 3, 'mossy': 2.2, 'tile': 2.4, 'daub': 2.5, 'shingle': 2.5, 'rough': 1.5, 'palebark': 1.6, 'wicker': 0.6, 'moss': 2, 'hay': 1.5, 'gravel': 2,
        'scorched': 3, 'lime': 3, 'pave': 3, 'basalt': 4, 'mossrock': 4, 'ice': 3, 'brocade': 1, 'wool': 0.5, 'carpet': 1.2, 'rope': 0.3, 'rust': 1.2, 'candy': 0.5, 'wax': 0.5,
        'bone': 0.6, 'stained': 2, 'petal': 2, 'lava': 4,
        'masonry': 4, 'setts': 3, 'slabs': 4, 'scales': 3, 'trim': 2, 'silk': 0.8, 'darkwood': 1.2, 'painted': 1.2, 'brass': 1, 'silver': 1, 'food': 0.5, 'onion': 2, 'weave': 1, 'plush': 1,
        'fieldstone': 2.6, 'flags': 3.0, 'panels': 1.8, 'jacquard': 1.6, 'papered': 1.0, 'inlay': 1.6, 'carpets': 1, 'patchwork': 1.6, 'pewter': 1, 'glaze': 0.5, 'earth': 2, 'loam': 3, 'walnut': 1.6, 'soot': 2, 'hide': 0.6, 'satin': 0.8, 'fur': 0.5, 'crust': 0.4, 'iron': 1, 'ash': 2, 'honed': 2.5, 'ember': 1}


# Families whose vertex colours carry data and whose UVs are exact.
DATA = {'pane', 'cards', 'deco', 'atlas', 'prints'}
SCANS = {'atlas'}  # exact UVs, but shaded and occluded like any surface


def col(c):
    """sRGB hex or tuple -> linear rgb."""
    if isinstance(c, str):
        c = c.lstrip('#')
        if len(c) == 3: c = ''.join(ch * 2 for ch in c)
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return np.array([v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c[:3]], F)


def mixc(a, b, t):
    return a * (1 - t) + b * t


def T(x=0, y=0, z=0):
    m = np.eye(4); m[:3, 3] = (x, y, z); return m


def RY(a):
    c, s = math.cos(a), math.sin(a); m = np.eye(4); m[0, 0] = c; m[0, 2] = s; m[2, 0] = -s; m[2, 2] = c; return m


def RX(a):
    c, s = math.cos(a), math.sin(a); m = np.eye(4); m[1, 1] = c; m[1, 2] = -s; m[2, 1] = s; m[2, 2] = c; return m


def RZ(a):
    c, s = math.cos(a), math.sin(a); m = np.eye(4); m[0, 0] = c; m[0, 1] = -s; m[1, 0] = s; m[1, 1] = c; return m


def S(x, y=None, z=None):
    if y is None: y = z = x
    return np.diag([x, y, z, 1.0])


def V(*a):
    return np.array(a[0] if len(a) == 1 else a, float)


def nrm(v):
    v = np.asarray(v, float); l = np.linalg.norm(v, axis=-1, keepdims=True); return v / np.maximum(l, 1e-9)


def basis(d, up=(0, 1, 0)):
    """Matrix whose +Y axis points along d."""
    y = nrm(d); up = V(up)
    if abs(np.dot(y, up)) > 0.99: up = V(1, 0, 0) if abs(y[0]) < 0.9 else V(0, 0, 1)
    x = nrm(np.cross(up, y)); z = np.cross(x, y)
    m = np.eye(4); m[:3, 0] = x; m[:3, 1] = y; m[:3, 2] = z; return m


def noise3(p, s=1.0, seed=0):
    return bnoise.noise(Vector((p[0] * s + seed * 7.31, p[1] * s + seed * 3.17, p[2] * s - seed * 5.3)))


def fbm3(p, s=1.0, oct=3, seed=0):
    t, a, n = 0, 1, 0
    for i in range(oct):
        t += a * noise3(p, s, seed + i); n += a; a *= 0.5; s *= 2.03
    return t / n


def spline(pts, n=8, closed=False):
    P = [V(p) for p in pts]; out = []; L = len(P)
    rng_ = range(L) if closed else range(L - 1)
    g = (lambda i: P[i % L]) if closed else (lambda i: P[max(0, min(L - 1, i))])
    for i in rng_:
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * (b - c) + d - a) * t ** 3))
    if not closed: out.append(P[-1])
    return np.array(out)


def arc(cx, cy, r, a0, a1, n=8):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def arch_pts(w, h, kind='round', n=10, y0=0.0):
    """Outline of an arched opening, from bottom-left over the top to bottom-right. h is total height."""
    r = w / 2
    if kind == 'flat': return [(-r, y0), (-r, y0 + h), (r, y0 + h), (r, y0)]
    if kind == 'round':
        s = y0 + h - r; return [(-r, y0)] + arc(0, s, r, PI, 0, n) + [(r, y0)]
    if kind == 'seg':  # segmental
        rise = w * 0.18; R = (r * r + rise * rise) / (2 * rise); a = math.asin(r / R); s = y0 + h - R
        return [(-r, y0)] + arc(0, s, R, PI / 2 + a, PI / 2 - a, n) + [(r, y0)]
    if kind == 'gothic':
        R = w * 0.85; rise = math.sqrt(R * R - (R - r) ** 2); s = y0 + h - rise; a = math.acos((R - r) / R)
        L = arc(R - r, s, R, PI, PI - a, n // 2 + 1); Rr = [(-x, y) for x, y in reversed(L[:-1])]
        return [(-r, y0)] + L + Rr + [(r, y0)]
    if kind == 'ogee':
        rise = w * 0.75; s = y0 + h - rise
        L = [(-r * (0.5 + 0.5 * math.cos(PI * t)) ** 0.8 if t > 0 else -r, s + rise * t) for t in [i / 8 for i in range(9)]]
        return [(-r, y0)] + L + [(-x, y) for x, y in reversed(L[:-1])] + [(r, y0)]
    raise ValueError(kind)


def circle(r, n=16, cx=0, cy=0, a0=0):
    return [(cx + r * math.cos(a0 + TAU * i / n), cy + r * math.sin(a0 + TAU * i / n)) for i in range(n)]


def rrect(w, h, r, n=3, cx=0, cy=0):
    r = min(r, w / 2, h / 2); out = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI), (1, -1, PI * 1.5)):
        out += arc(cx + sx * (w / 2 - r), cy + sy * (h / 2 - r), r, a, a + PI / 2, n)
    return out


def area2(p):
    return 0.5 * sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))


def offset2(p, d):
    """Offset a closed polygon outward by d (miter)."""
    p = [V(q) for q in p]; sgn = 1 if area2(p) > 0 else -1; out = []; n = len(p)
    for i in range(n):
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]
        e1, e2 = nrm(b - a), nrm(c - b); n1, n2 = V(e1[1], -e1[0]) * sgn, V(e2[1], -e2[0]) * sgn
        m = nrm(n1 + n2); k = max(0.4, float(np.dot(m, n1))); out.append(tuple(b + m * d / k))
    return out


def tri2(outer, holes=()):
    loops = [[Vector((x, y, 0)) for x, y in outer]] + [[Vector((x, y, 0)) for x, y in h] for h in holes]
    return [tuple(t) for t in tessellate_polygon(loops)]


class Bucket:
    def __init__(s): s.p, s.n, s.uv, s.c, s.i, s.count = [], [], [], [], [], 0

    def add(s, p, n, uv, c, i):
        s.p.append(np.asarray(p, F)); s.n.append(np.asarray(n, F)); s.uv.append(np.asarray(uv, F)); s.c.append(np.asarray(c, F))
        s.i.append(np.asarray(i, np.uint32).reshape(-1) + s.count); s.count += len(p)

    def arrays(s):
        return [np.concatenate(a) for a in (s.p, s.n, s.uv, s.c, s.i)]


class Kit:
    def __init__(s, seed=1):
        s.objs = {'static': {}}; s.meta = {'static': {}}; s.cur = 'static'
        s.M = np.eye(4); s.fam = 'paint'; s.colr = col('#ffffff'); s.jit = 0.0; s.uvs = 1.0; s.uvrot = False
        s.r = random.Random(seed); s.wear = 0.0; s.shade = None; s.bevel = 0.015; s.seg = 0; s.minbevel = 0.12; s.lod = 1.0; s.warp = None; s.alias = {}

    # ------------------------------------------------------------ state
    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, yaw=0, rx=0, rz=0, sc=1, m=None):
        old = s.M
        if isinstance(x, (tuple, list, np.ndarray)): x, y, z = x
        L = T(x, y, z)
        if yaw: L = L @ RY(yaw)
        if rx: L = L @ RX(rx)
        if rz: L = L @ RZ(rz)
        if sc != 1: L = L @ (S(*sc) if isinstance(sc, (tuple, list)) else S(sc))
        if m is not None: L = L @ m
        s.M = old @ L
        try: yield s
        finally: s.M = old

    @contextlib.contextmanager
    def obj(s, name, origin=(0, 0, 0), **meta):
        """Geometry inside goes to a separate node, stored relative to origin."""
        old, oldM = s.cur, s.M
        s.cur = name; s.objs.setdefault(name, {}); s.meta[name] = {'origin': list(origin), **meta}; s.M = np.eye(4)
        try: yield s
        finally: s.cur, s.M = old, oldM

    @contextlib.contextmanager
    def fine(s, on=True):
        """Detail inside is drawn only on medium tiers and up."""
        if not on or s.cur.endswith('__fine'):
            yield s; return
        old = s.cur; name = old + '__fine'
        s.objs.setdefault(name, {}); s.meta[name] = {**s.meta.get(old, {}), 'aogroup': s.meta.get(old, {}).get('aogroup', old if s.meta.get(old, {}).get('solo') else '_')}
        s.cur = name
        try: yield s
        finally: s.cur = old

    @contextlib.contextmanager
    def coarse(s, on=True):
        """Stand-in geometry drawn only on low tiers, in place of `fine` detail."""
        if not on or s.cur.endswith('__coarse'):
            yield s; return
        old = s.cur; name = old + '__coarse'
        if old.endswith('__fine'):  # already detail only
            name = '__drop'
        s.objs.setdefault(name, {}); s.meta[name] = {**s.meta.get(old, {}), 'noao': True}
        s.cur = name
        try: yield s
        finally: s.cur = old

    @contextlib.contextmanager
    def bent(s, fn):
        """Displace every vertex emitted inside by fn(W) -> W, for hand-made irregularity."""
        old = s.warp; s.warp = fn if old is None else (lambda W: old(fn(W)))
        try: yield s
        finally: s.warp = old

    @contextlib.contextmanager
    def shaded(s, fn):
        old = s.shade; s.shade = fn if old is None else (lambda W, N, C: fn(W, N, old(W, N, C)))
        try: yield s
        finally: s.shade = old

    def m(s, fam, c='#ffffff', jit=None, uv=1.0, rot=False):
        assert isinstance(fam, str), fam
        s.fam = fam; s.colr = col(c) if isinstance(c, (str, tuple, list)) else np.asarray(c, F)
        if jit is not None: s.jit = jit
        s.uvs = uv; s.uvrot = rot; return s

    @contextlib.contextmanager
    def use(s, fam, c='#ffffff', **kw):
        old = (s.fam, s.colr, s.jit, s.uvs, s.uvrot); s.m(fam, c, **kw)
        try: yield s
        finally: s.fam, s.colr, s.jit, s.uvs, s.uvrot = old

    def tint(s, c, k):
        return np.clip(col(c) * k if isinstance(c, str) else c * k, 0, 1)

    def vary(s, c, a=0.1):
        c = col(c) if isinstance(c, str) else np.asarray(c, F); k = 1 + s.r.uniform(-a, a)
        return np.clip(c * k * np.array([1 + s.r.uniform(-a, a) * 0.3 for _ in range(3)], F), 0, 1)

    def world(s, p):
        return (s.M @ np.array([*p, 1.0]))[:3]

    # ------------------------------------------------------------ emit
    def emit(s, P, N, I, UV=None, C=None, uvs=None):
        P = np.asarray(P, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3)
        if not len(P): return
        fam = s.alias.get(s.fam, s.fam)
        M = s.M; W = P @ M[:3, :3].T + M[:3, 3]
        A = M[:3, :3]
        try: NM = np.linalg.inv(A).T
        except np.linalg.LinAlgError: NM = A
        WN = nrm(N @ NM.T)
        I = np.asarray(I, np.int64).reshape(-1, 3)
        if np.linalg.det(A) < 0: I = I[:, ::-1]
        t = TILE.get(fam, 1.0) * (uvs or s.uvs)
        if UV is None: UV = boxuv(W, WN) / t
        else: UV = np.asarray(UV, float) / t
        if s.uvrot: UV = UV[:, ::-1]
        c = s.colr
        if s.jit: c = np.clip(c * (1 + s.r.uniform(-s.jit, s.jit)), 0, 1)
        C = np.tile(c, (len(P), 1)) if C is None else np.asarray(C, F) * c
        if fam not in DATA or fam in SCANS:
            if s.shade is not None: C = s.shade(W, WN, C)
        if s.warp is not None: W = s.warp(W)
        b = s.objs[s.cur].setdefault(fam, Bucket()); b.add(W, WN, UV, C, I)

    def raw(s, fam, P, N, I, UV, C):
        """Emit with exact UVs and per-vertex data in the colour channel."""
        old = (s.fam, s.colr, s.jit, s.uvs, s.uvrot); s.fam, s.colr, s.jit, s.uvs, s.uvrot = fam, np.ones(3, F), 0.0, 1.0, False
        try: s.emit(P, N, I, UV, C)
        finally: s.fam, s.colr, s.jit, s.uvs, s.uvrot = old

    # ------------------------------------------------------------ primitives
    def poly(s, pts, uv=None, flip=False):
        """Flat convex or concave polygon, counter-clockwise seen from the front."""
        P = np.asarray(pts, float)
        if flip: P = P[::-1]
        n = nrm(np.cross(P[1] - P[0], P[2] - P[0]))
        if len(P) > 4:
            n = nrm(sum(np.cross(P[i], P[(i + 1) % len(P)]) for i in range(len(P))))
            ax = np.argmax(abs(n)); q = np.delete(P, ax, axis=1); I = np.array(tri2([tuple(v) for v in q]))
            a, b, c = P[I[0]]
            if np.dot(np.cross(b - a, c - a), n) < 0: I = I[:, ::-1]
        else: I = [(0, i, i + 1) for i in range(1, len(P) - 1)]
        s.emit(P, np.tile(n, (len(P), 1)), I, uv)

    def quad(s, a, b, c, d, uv=None):
        s.poly([a, b, c, d], uv)

    def grid(s, G, uv=None, C=None, wrap=False, flip=False, N=None):
        """Smooth surface through G[rows][cols]. The normal is d(col) x d(row)."""
        G = np.asarray(G, float)
        if wrap:
            G = np.concatenate([G, G[:, :1]], 1)
            if C is not None: C = np.concatenate([C, C[:, :1]], 1)
        R, Cn = G.shape[:2]
        if N is None:
            du = np.gradient(G, axis=1); dv = np.gradient(G, axis=0)
            if wrap:
                core = G[:, :-1]; du = (np.roll(core, -1, 1) - np.roll(core, 1, 1)) / 2; du = np.concatenate([du, du[:, :1]], 1)
            N = nrm(np.cross(du, dv))
            if flip: N = -N
        elif flip: N = -np.asarray(N)
        if uv is None:
            u = np.concatenate([np.zeros((R, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
            v = np.concatenate([np.zeros((1, Cn)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
            uv = np.dstack([u, v])
        idx = np.arange(R * Cn).reshape(R, Cn); a, b, c, d = idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]
        I = np.stack([a, b, c, a, c, d], -1).reshape(-1, 3)
        if flip: I = I[:, ::-1]
        s.emit(G.reshape(-1, 3), np.asarray(N).reshape(-1, 3), I, np.asarray(uv).reshape(-1, 2), None if C is None else np.asarray(C).reshape(-1, 3))

    def face(s, o, u, v, seg=None, C=None):
        """Rectangle o + u*[0,1] + v*[0,1], normal u x v, optionally subdivided every `seg` metres."""
        o, u, v = V(o), V(u), V(v); seg = seg or s.seg
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        nu = max(1, round(lu / seg)) if seg else 1; nv = max(1, round(lv / seg)) if seg else 1
        a, b = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
        G = o + a[..., None] * u + b[..., None] * v
        n = nrm(np.cross(u, v)); N = np.broadcast_to(n, G.shape)
        idx = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1)
        A, B, Cc, D = idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]
        s.emit(G.reshape(-1, 3), N.reshape(-1, 3), np.stack([A, B, Cc, A, Cc, D], -1).reshape(-1, 3), None, C)

    def box(s, x, y, z, w, h, d, b=None, yaw=0, top=None, skip=''):
        """Box standing on y (base centre). b = chamfer. `top` scales the top face (tx, tz). skip: faces to omit (nsewtb)."""
        if yaw:
            with s.at(x, y, z, yaw): return s.box(0, 0, 0, w, h, d, b, 0, top, skip)
        b = s.bevel if b is None else b; b = min(b, w * 0.3, h * 0.3, d * 0.3)
        if max(w, h, d) < s.minbevel or b < s.minbevel * 0.04: b = 0
        hx, hz = w / 2, d / 2
        tx, tz = (1, 1) if top is None else (top if isinstance(top, (tuple, list)) else (top, top))
        if b < 0.002:
            c = [V(x + sx * hx * (tx if sy else 1), y + sy * h, z + sz * hz * (tz if sy else 1)) for sy in (0, 1) for sz in (-1, 1) for sx in (-1, 1)]
            F_ = {'s': (2, 3, 7, 6), 'n': (1, 0, 4, 5), 'e': (3, 1, 5, 7), 'w': (0, 2, 6, 4), 't': (6, 7, 5, 4), 'b': (0, 1, 3, 2)}
            P, N, I = [], [], []
            for k, f in F_.items():
                if k in skip: continue
                q = [c[i] for i in f]
                if s.seg and top is None: s.face(q[0], q[1] - q[0], q[3] - q[0]); continue
                n = nrm(np.cross(q[1] - q[0], q[3] - q[0])); o = len(P); P += q; N += [n] * 4; I += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
            if P: s.emit(P, N, I)
            return
        P, N, I, E = chamfer_box(hx, h / 2, hz, b)
        P = P.copy()
        if top is not None:
            t = (P[:, 1] + h / 2) / h; P[:, 0] *= 1 + (tx - 1) * t; P[:, 2] *= 1 + (tz - 1) * t
        P += (x, y + h / 2, z)
        C = None
        if s.wear:  # rubbed edges: lighter and less saturated
            c = np.maximum(s.colr, 0.02); worn = np.minimum(1, c * (1 + s.wear * 2) + s.wear * 0.15); worn = worn * 0.7 + worn.mean() * 0.3
            C = np.where(E[:, None] > 0, worn / c, 1.0)
        s.emit(P, N, I, None, C)

    def cbox(s, x, y, z, w, h, d, **kw):
        s.box(x, y - h / 2, z, w, h, d, **kw)

    def beam(s, a, b, w, h=None, bev=None, up=(0, 1, 0), ext=0.0):
        """Box spanning from a to b."""
        a, b = V(a), V(b); h = h or w; L = np.linalg.norm(b - a)
        if L < 1e-6: return
        M = T(*a) @ basis(b - a, up)
        with s.at(m=M): s.box(0, -ext, 0, w, L + 2 * ext, h, bev)

    def lathe(s, prof, x=0, y=0, z=0, n=16, a0=0, a1=TAU, cap=False, hard=40, sx=1, sz=1, C=None):
        """Revolve [(r, y), ...] listed bottom to top around Y. Corners sharper than `hard` degrees stay crisp."""
        prof = [tuple(p) for p in prof]; full = abs(a1 - a0 - TAU) < 1e-6
        ang = np.linspace(a0, a1, n + 1); ca, sa = np.cos(ang), np.sin(ang)
        # split into smooth runs
        runs, cur = [], [prof[0]]
        for i in range(1, len(prof)):
            cur.append(prof[i])
            if i < len(prof) - 1:
                d1 = nrm(V(prof[i]) - V(prof[i - 1])); d2 = nrm(V(prof[i + 1]) - V(prof[i]))
                if math.degrees(math.acos(max(-1, min(1, float(d1 @ d2))))) > hard: runs.append(cur); cur = [prof[i]]
        runs.append(cur); vacc = 0
        for run in runs:
            R = np.array(run); seg = np.linalg.norm(np.diff(R, axis=0), axis=1); vv = vacc + np.concatenate([[0], np.cumsum(seg)]); vacc = vv[-1]
            if seg.sum() < 1e-7: continue
            t = np.gradient(R, axis=0); nn = nrm(np.stack([t[:, 1], -t[:, 0]], 1))
            r = R[:, 0:1]; G = np.stack([x + r * ca * sx, np.broadcast_to(y + R[:, 1:2], (len(R), n + 1)), z - r * sa * sz], -1)
            N = np.stack([nn[:, 0:1] * ca / sx, np.broadcast_to(nn[:, 1:2], (len(R), n + 1)), -nn[:, 0:1] * sa / sz], -1)
            rm = max(R[:, 0].mean(), 0.05); uv = np.stack(np.broadcast_arrays(ang[None] * rm, vv[:, None]), -1)
            s.grid(G, uv, N=nrm(N), C=C)
        if cap:
            for (r, yy), f in ((prof[0], True), (prof[-1], False)):
                if r > 1e-4: s.poly([(x + r * c * sx, y + yy, z - r * q * sz) for c, q in zip(ca[:-1], sa[:-1])], flip=f)

    def cyl(s, x, y, z, r, h, r2=None, n=16, b=0.0, cap=True):
        r2 = r if r2 is None else r2
        if b > 0: prof = [(0, 0), (r - b, 0), (r, b), (r2, h - b), (max(r2 - b, 0), h), (0, h)] if cap else [(r, 0), (r2, h)]
        else: prof = ([(0, 0)] if cap else []) + [(r, 0), (r2, h)] + ([(0, h)] if cap and r2 > 0 else [])
        s.lathe(prof, x, y, z, n)

    def rod(s, a, b, r, r2=None, n=8, cap=True):
        a, b = V(a), V(b); L = np.linalg.norm(b - a)
        if L < 1e-6: return
        with s.at(m=T(*a) @ basis(b - a)): s.cyl(0, 0, 0, r, L, r2, n, cap=cap)

    def ball(s, x, y, z, r, sy=1, sz=1, n=12, sx=1):
        k = max(4, n // 2); prof = [(r * math.sin(PI * i / k), -r * math.cos(PI * i / k) * sy) for i in range(k + 1)]
        prof[0] = (0, prof[0][1]); prof[-1] = (0, prof[-1][1]); s.lathe(prof, x, y, z, n, hard=180, sx=sx, sz=sz)

    def torus(s, x, y, z, R, r, n=20, k=8, a0=0, a1=TAU):
        prof = [(R + r * math.cos(-PI / 2 + TAU * i / k), r * math.sin(-PI / 2 + TAU * i / k)) for i in range(k + 1)]
        s.lathe(prof, x, y, z, n, a0, a1, hard=180)

    def tube(s, path, r, n=8, cap=True, closed=False, up=None, flat=1.0, C=None):
        """Sweep a circle along a path. r may be a number, a list per point or f(t)."""
        P = np.asarray(path, float)
        if closed: P = np.concatenate([P, P[:1]])
        L = len(P); t = np.linspace(0, 1, L)
        R = np.array([r(q) for q in t]) if callable(r) else (np.full(L, r) if np.isscalar(r) else np.asarray(r, float))
        D = nrm(np.gradient(P, axis=0))
        if closed: D[0] = D[-1] = nrm(P[1] - P[-2])
        u0 = V(up) if up is not None else (V(0, 1, 0) if abs(D[0][1]) < 0.9 else V(1, 0, 0))
        X = nrm(np.cross(u0, D[0])); frames = []
        for i in range(L):
            X = nrm(X - D[i] * (X @ D[i])); Y = np.cross(D[i], X); frames.append((X, Y))
        ang = np.linspace(0, TAU, n + 1); ca, sa = np.cos(ang), np.sin(ang)
        G = np.zeros((L, n + 1, 3)); N = np.zeros_like(G)
        for i, (X, Y) in enumerate(frames):
            nn = ca[:, None] * X + sa[:, None] * Y; N[i] = nn; G[i] = P[i] + (ca[:, None] * X + sa[:, None] * Y * flat) * R[i]
        v = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        uv = np.stack(np.broadcast_arrays(ang[None] * max(R.mean(), 0.03), v[:, None]), -1)
        s.grid(G, uv, N=N, C=C)
        if cap and not closed:
            if R[0] > 1e-4: s.poly(G[0, :-1], flip=True)
            if R[-1] > 1e-4: s.poly(G[-1, :-1])

    def sweep(s, prof, path, closed=False, up=(0, 1, 0), caps=True, smooth=False):
        """Sweep a 2D profile [(side, up), ...] along a path. +side is to the right of travel."""
        P = np.asarray(path, float); prof = np.asarray(prof, float); up = V(up)
        if closed: P = np.concatenate([P, P[:1]])
        L = len(P); side = []
        for i in range(L):
            if closed: d0 = nrm(P[i % (L - 1)] - P[(i - 1) % (L - 1)]); d1 = nrm(P[(i + 1) % (L - 1)] - P[i % (L - 1)])
            else: d0 = nrm(P[max(i, 1)] - P[max(i, 1) - 1]); d1 = nrm(P[min(i + 1, L - 1)] - P[min(i + 1, L - 1) - 1])
            s0, s1 = nrm(np.cross(d0, up)), nrm(np.cross(d1, up)); m = nrm(s0 + s1); side.append(m / max(0.5, m @ s0))
        side = np.array(side)
        G = P[:, None, :] + side[:, None, :] * prof[None, :, 0:1] + up * prof[None, :, 1:2]
        # orient so that faces point outward for a counter-clockwise profile
        ccw = area2(prof) > 0
        if smooth: s.grid(G, flip=ccw)
        else:
            for j in range(len(prof) - 1): s.grid(G[:, j:j + 2], flip=ccw)
        if caps and not closed and len(prof) > 2:
            q = G[0] if np.linalg.norm(prof[0] - prof[-1]) > 1e-6 else G[0][:-1]; e = G[-1][:len(q)]
            s._cap(q, -nrm(P[1] - P[0])); s._cap(e, nrm(P[-1] - P[-2]))

    def _cap(s, q, n):
        q = np.asarray(q); c = sum(np.cross(q[i], q[(i + 1) % len(q)]) for i in range(len(q)))
        if np.linalg.norm(c) < 1e-10: return
        s.poly(q, flip=np.dot(c, n) < 0)

    def prism(s, pts, z0, z1, holes=(), b=0.0, caps=(True, True), smooth=False):
        """Extrude a 2D outline in XY from z0 (back) to z1 (front)."""
        pts = [tuple(p[:2]) for p in pts]
        if area2(pts) < 0: pts = pts[::-1]
        holes = [[tuple(p[:2]) for p in h] for h in holes]; holes = [h[::-1] if area2(h) > 0 else h for h in holes]
        front = offset2(pts, -b) if b > 0 else pts; fh = [offset2(h, b) for h in holes] if b > 0 else holes
        zf = z1 - b
        for loop in [pts] + holes: s._wall(loop, z0, zf, smooth)
        if b > 0:
            for A, B in [(pts, front)] + list(zip(holes, fh)):
                n = len(A)
                for i in range(n):
                    j = (i + 1) % n; s.quad((*A[i], zf), (*A[j], zf), (*B[j], z1), (*B[i], z1))
        if caps[1]: s.shape(front, z1, fh)
        if caps[0]: s.shape(pts, z0, holes, back=True)

    def _wall(s, loop, z0, z1, smooth=False):
        L = np.array(loop + [loop[0]]); G = np.stack([np.column_stack([L, np.full(len(L), z0)]), np.column_stack([L, np.full(len(L), z1)])])
        if smooth: s.grid(G); return
        P, N, I, UV = [], [], [], []; acc = 0
        for i in range(len(L) - 1):
            e = L[i + 1] - L[i]; l = np.linalg.norm(e)
            if l < 1e-7: continue
            n = (e[1] / l, -e[0] / l, 0); o = len(P)
            P += [G[0, i], G[0, i + 1], G[1, i + 1], G[1, i]]; N += [n] * 4; UV += [(acc, z0), (acc + l, z0), (acc + l, z1), (acc, z1)]; acc += l
            I += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
        s.emit(P, N, I, UV)

    def shape(s, pts, z=0.0, holes=(), back=False):
        """Flat filled outline in XY at depth z, facing +Z."""
        pts = [tuple(p[:2]) for p in pts]; allp = pts + [tuple(p[:2]) for h in holes for p in h]
        I = np.array(tri2(pts, holes))
        if not len(I): return
        A = np.array(allp); a, b, c = A[I[:, 0]], A[I[:, 1]], A[I[:, 2]]
        cr = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
        flipm = (cr < 0) != back; I[flipm] = I[flipm][:, ::-1]
        P = np.column_stack([A, np.full(len(A), z)]); s.emit(P, np.tile((0, 0, -1 if back else 1), (len(A), 1)), I)

    def slab(s, pts, y0, y1, holes=(), b=0.0, smooth=False):
        """Extrude an outline given in (x, z) upward from y0 to y1."""
        with s.at(rx=-PI / 2): s.prism([(x, -z) for x, z in pts], y0, y1, [[(x, -z) for x, z in h] for h in holes], b, smooth=smooth)

    def ring(s, outer, inner, z0, z1, b=0.0):
        s.prism(outer, z0, z1, [inner], b)

    def frame(s, outline, w, z0, z1, b=0.01, closed=True):
        """Moulding of width w around an outline. Open outlines (arches) get an inverted-U band."""
        if closed: return s.prism(offset2(outline, w), z0, z1, [outline], b)
        o = [V(p) for p in outline]; n = len(o); out = []
        for i in range(n):
            d0 = nrm(o[max(i, 1)] - o[max(i, 1) - 1]); d1 = nrm(o[min(i + 1, n - 1)] - o[min(i + 1, n - 1) - 1])
            n0, n1 = V(-d0[1], d0[0]), V(-d1[1], d1[0]); m = nrm(n0 + n1); out.append(tuple(o[i] + m * w / max(0.5, m @ n0)))
        s.prism(out + [tuple(p) for p in o[::-1]], z0, z1, b=b)

    def blob(s, x, y, z, r, sc=(1, 1, 1), amp=0.25, freq=1.2, sub=2, seed=0, flat=None, C=None, facet=False):
        """Noise-displaced icosphere."""
        P, I = icosphere(sub); sd = seed or s.r.randrange(1000)
        D = np.array([1 + amp * fbm3(p, freq, 3, sd) * 1.6 for p in P])
        Q = P * D[:, None] * r * V(sc)
        if flat is not None: Q[:, 1] = np.maximum(Q[:, 1], flat)
        Q = Q + (x, y, z)
        if facet:
            T3 = Q[I]; N = nrm(np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0]))
            s.emit(T3.reshape(-1, 3), np.repeat(N, 3, 0), np.arange(len(I) * 3)); return
        s.emit(Q, vnormals(Q, I), I, None, C(Q) if C else None)

    def cushion(s, x, y, z, w, h, d, e=0.35, n=12):
        """Superellipsoid standing on y."""
        k = max(6, n // 2 + 2); G = np.zeros((k + 1, n, 3))
        f = lambda v: math.copysign(abs(v) ** e, v)
        for i in range(k + 1):
            th = -PI / 2 + PI * i / k
            for j in range(n):
                ph = TAU * j / n; G[i, j] = (x + w / 2 * f(math.cos(th)) * f(math.cos(ph)), y + h / 2 + h / 2 * f(math.sin(th)), z - d / 2 * f(math.cos(th)) * f(math.sin(ph)))
        s.grid(G, wrap=True)

    def drape(s, x0, x1, y0, y1, z=0.0, folds=6, depth=0.08, tie=None, n=None, rows=6, both=True, sway=0.0, flare=0.0):
        """Hanging cloth in XY with soft vertical folds. tie=(t, side, pinch) gathers it toward one side."""
        n = n or folds * 6; rows = max(rows, 10) if tie else rows; G = np.zeros((rows + 1, n + 1, 3)); C = np.ones((rows + 1, n + 1, 3))
        ph = s.r.random() * 6
        for i in range(rows + 1):
            t = i / rows; a, b = x0, x1; k = 0
            if tie:
                tt, side, pinch = tie
                k = pinch * ((1 - (t - tt) / (1 - tt)) ** 1.6 if t >= tt else 1 - 0.45 * ((tt - t) / tt) ** 0.8)
                w = (x1 - x0) * (1 - min(k, 0.9))
                if side < 0: b = x0 + w
                else: a = x1 - w
            for j in range(n + 1):
                u = j / n; f = math.sin(u * folds * TAU + ph + 0.6 * math.sin(u * 7 + ph)) * 0.8 + 0.2 * math.sin(u * folds * 2.7 * TAU)
                amp = depth * (0.5 + 0.5 * (1 - t)) * (1 + k)
                G[i, j] = (a + (b - a) * u + sway * (1 - t), y0 + (y1 - y0) * t, z + amp * f + flare * (1 - t) ** 2)
                C[i, j] = 0.72 + 0.28 * (f * 0.5 + 0.5)
        s.grid(G, C=C)
        if both: s.grid(G, flip=True, C=C)

    def from_bm(s, bm, smooth=True, angle=50):
        """Emit a bmesh given in game coordinates."""
        bm.normal_update(); me_tris(s, bm, smooth, angle)

    # ------------------------------------------------------------ output
    def stats(s):
        return sum(sum(len(i) for i in b.i) // 3 for o in s.objs.values() for b in o.values())

    def bake_ao(s, rays=20, dist=2.5, strength=0.75, ground=None, only=None, skip=('glow', 'glass', 'lamp', 'pane', 'cards', 'deco', 'prints', 'ember'), lights=(), base=0.6, gain=1.0):
        """Per-vertex ambient occlusion from Blender's BVH, multiplied into vertex colours."""
        dirs = hemi(rays)
        groups = {}
        for name, o in s.objs.items():
            if only and name not in only: continue
            if s.meta[name].get('noao'): continue
            groups.setdefault(s.meta[name].get('aogroup', name if s.meta[name].get('solo') else '_'), []).append(name)
        for g, names in groups.items():
            data = {(n, f): s.objs[n][f].arrays() for n in names for f in s.objs[n]}
            P, I, off = [], [], 0
            for (n, f), (p, nn, uv, c, i) in data.items():
                if f in skip: continue
                o = np.array(s.meta[n].get('origin', (0, 0, 0)) if g == '_' else (0, 0, 0), F)
                P.append(p + o); I.append(i + off); off += len(p)
            if not P: continue
            P = np.concatenate(P); I = np.concatenate(I).reshape(-1, 3)
            if ground is not None and g == '_':
                lo, hi = P.min(0) - 5, P.max(0) + 5
                P = np.concatenate([P, np.array([[lo[0], ground, lo[2]], [hi[0], ground, lo[2]], [hi[0], ground, hi[2]], [lo[0], ground, hi[2]]], F)])
                I = np.concatenate([I, np.array([[off, off + 1, off + 2], [off, off + 2, off + 3]], np.uint32)])
            tree = BVHTree.FromPolygons(P.tolist(), I.tolist(), all_triangles=True)
            cache = {}; lcache = {}; dd = s.meta[names[0]].get('aodist', dist) if g != '_' else dist
            for (n, f), (p, nn, uv, c, i) in data.items():
                if f in skip: continue
                o = np.array(s.meta[n].get('origin', (0, 0, 0)) if g == '_' else (0, 0, 0), F); q = p + o
                ao = np.ones(len(p), F); qn = np.round(q * 40).astype(np.int32); qk = np.round(nn * 3).astype(np.int32)
                for k in range(len(p)):
                    key = (qn[k, 0], qn[k, 1], qn[k, 2], qk[k, 0], qk[k, 1], qk[k, 2]); v = cache.get(key)
                    if v is None:
                        N = nn[k]; t = np.cross(N, (0, 1, 0) if abs(N[1]) < 0.9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; bt = np.cross(N, t)
                        org = Vector(q[k] + N * (dd * 0.01)); occ = 0.0
                        for d in (dirs[:, 0:1] * t + dirs[:, 1:2] * bt + dirs[:, 2:3] * N).tolist():
                            h = tree.ray_cast(org, d, dd)
                            if h[0] is not None: occ += 1 - (h[3] / dd) ** 1.5 * 0.7
                        v = cache[key] = 1 - occ / rays
                    ao[k] = v
                ao = 1 - strength * (1 - ao)
                # slight cool tint in occlusion
                c2 = c * np.stack([ao, ao * (0.98 + 0.02 * ao), np.minimum(1, ao * (1.06 - 0.06 * ao))], 1)
                if lights and g == '_': c2 = c2 * pools(tree, q, nn, lights, base, gain, lcache)
                b = Bucket(); b.add(p, nn, uv, c2, i); s.objs[n][f] = b

    def save(s, path):
        write_glb(s, path); print(f'{os.path.basename(path)}: {s.stats()} tris, {sum(len(o) for o in s.objs.values())} draws, {os.path.getsize(path) / 1e6:.2f} MB raw')


def pools(tree, q, nn, lights, base, gain, cache):
    """Shadowed falloff of practical lights [(pos, colour, strength, reach), ...], as a multiplier on albedo.
    Surfaces far from every source keep `base`; those near one are lifted toward full value and warmed."""
    B = np.broadcast_to(np.asarray(col(base) if isinstance(base, str) else base, F), (3,))
    L = np.zeros((len(q), 3), F)
    src = [(np.asarray(p, F), col(c) * k, r) for p, c, k, r in lights]
    key = np.round(q * 12).astype(np.int32); nk = np.round(nn * 2).astype(np.int32)
    for i in range(len(q)):
        kk = (*key[i], *nk[i]); v = cache.get(kk)
        if v is None:
            v = np.zeros(3, F); N = nn[i]; o = q[i] + N * 0.04
            for p, c, r in src:
                d = p - o; dist = float(np.sqrt(d @ d))
                if dist > r or dist < 1e-3: continue
                d = d / dist; lam = float(d @ N) * 0.75 + 0.25
                if lam <= 0: continue
                att = (1 - (dist / r) ** 2) ** 2 / (1 + (dist / (r * 0.35)) ** 2)
                if att * lam < 0.01: continue
                h = tree.ray_cast(Vector(o), Vector(d), max(0.01, dist - 0.25))
                v = v + c * (att * lam * (0.25 if h[0] is not None else 1.0))
            cache[kk] = v
        L[i] = v
    return B + (1.15 - B) * (1 - np.exp(-L * gain))


def hemi(n):
    out = []
    for i in range(n):
        u = (i + 0.5) / n; r = math.sqrt(u); a = i * 2.39996; out.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u) + 0.05))
    return nrm(np.array(out))


def boxuv(W, N):
    a = np.abs(N); ax = np.argmax(a, 1); uv = np.empty((len(W), 2))
    x, y, z = ax == 0, ax == 1, ax == 2
    uv[x] = np.stack([-W[x, 2] * np.sign(N[x, 0] + 1e-9), W[x, 1]], 1)
    uv[y] = np.stack([W[y, 0], -W[y, 2]], 1)
    uv[z] = np.stack([W[z, 0] * np.sign(N[z, 2] + 1e-9), W[z, 1]], 1)
    return uv


_cb = {}
def chamfer_box(hx, hy, hz, b):
    """Chamfered box with normals that blend across the chamfer, so edges catch a soft highlight."""
    key = (round(hx, 4), round(hy, 4), round(hz, 4), round(b, 4))
    if key in _cb: return _cb[key]
    H = np.array([hx, hy, hz]); P, N, I, E = [], [], [], []
    def vert(sg, ax):  # vertex of corner sg lying on face axis ax
        p = np.array(sg) * (H - b); p[ax] = sg[ax] * H[ax]; return p
    def add(pts, ns, e):
        o = len(P); c = np.mean(pts, 0); n = np.cross(pts[1] - pts[0], pts[2] - pts[0])
        if n @ c < 0: pts, ns = pts[::-1], ns[::-1]
        P.extend(pts); N.extend(ns); E.extend([e] * len(pts))
        for i in range(1, len(pts) - 1): I.append((o, o + i, o + i + 1))
    ax3 = np.eye(3)
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            pts = []
            for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = [0, 0, 0]; q[ax] = sg; q[u] = a; q[v] = c; pts.append(vert(q, ax))
            add(pts, [ax3[ax] * sg] * 4, 0)
    for ax in range(3):  # edges parallel to ax
        u, v = (ax + 1) % 3, (ax + 2) % 3
        for a in (-1, 1):
            for c in (-1, 1):
                q0 = [0, 0, 0]; q0[ax] = -1; q0[u] = a; q0[v] = c; q1 = list(q0); q1[ax] = 1
                nu, nv = ax3[u] * a, ax3[v] * c; mid = nrm(nu + nv); n1, n2 = nrm(nu + mid), nrm(nv + mid)
                add([vert(q0, u), vert(q1, u), vert(q1, v), vert(q0, v)], [n1, n1, n2, n2], 1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                q = (sx, sy, sz); n = nrm(V(q)); add([vert(q, 0), vert(q, 1), vert(q, 2)], [n] * 3, 1)
    _cb[key] = (np.array(P), np.array(N), np.array(I), np.array(E)); return _cb[key]


_ico = {}
def icosphere(sub):
    if sub in _ico: return _ico[sub]
    t = (1 + 5 ** 0.5) / 2
    P = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    P = [nrm(V(p)) for p in P]
    I = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(sub):
        mid, J = {}, []
        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid: mid[k] = len(P); P.append(nrm(P[a] + P[b]))
            return mid[k]
        for a, b, c in I:
            ab, bc, ca = m(a, b), m(b, c), m(c, a); J += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        I = J
    _ico[sub] = (np.array(P), np.array(I)); return _ico[sub]


def vnormals(P, I):
    N = np.zeros_like(P); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    for k in range(3): np.add.at(N, I[:, k], f)
    return nrm(N)


def me_tris(k, bm, smooth=True, angle=50):
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update(); bm.normal_update()
    if smooth:
        P = np.array([v.co[:] for v in bm.verts]); I = np.array([[v.index for v in f.verts] for f in bm.faces])
        k.emit(P, vnormals(P, I), I)
    else:
        P = np.array([v.co[:] for f in bm.faces for v in f.verts]); N = np.array([f.normal[:] for f in bm.faces for _ in f.verts])
        k.emit(P, N, np.arange(len(P)))


def write_glb(k, path):
    buf = bytearray(); views, accs, meshes, nodes, mats, mi = [], [], [], [], [], {}
    def acc(a, ctype, typ, target, norm=False, mm=False):
        while len(buf) % 4: buf.append(0)
        raw = a.tobytes(); views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(raw), 'target': target}); buf.extend(raw)
        d = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(a), 'type': typ}
        if norm: d['normalized'] = True
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        accs.append(d); return len(accs) - 1
    for name, o in k.objs.items():
        if name == '__drop': continue
        prims = []; uvr = {}
        for fam, b in o.items():
            if not b.count: continue
            p, n, uv, c, i = b.arrays()
            if fam not in mi: mi[fam] = len(mats); mats.append({'name': fam, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1}})
            uv = uv.copy(); uv[:, 1] = -uv[:, 1]
            # keep UVs near zero per object for precision
            if fam in DATA: uv[:, 1] += 1; uv = np.clip(uv, 0, 1)
            else: uv -= np.floor(uv.min(0))
            sc = float(max(1.0, np.ceil(uv.max() - 1e-4))); uvr[fam] = sc
            uvq = np.round(uv / sc * 65535).astype(np.uint16)
            cc = np.concatenate([np.clip(c, 0, 1), np.ones((len(c), 1), F)], 1)
            cc = (cc * 255 + 0.5).astype(np.uint8)
            prims.append({'attributes': {'POSITION': acc(p.astype(F), 5126, 'VEC3', 34962, mm=True), 'NORMAL': acc(n.astype(F), 5126, 'VEC3', 34962),
                                         'TEXCOORD_0': acc(uvq, 5123, 'VEC2', 34962, True), 'COLOR_0': acc(cc, 5121, 'VEC4', 34962, True)},
                          'indices': acc(i.astype(np.uint32), 5125, 'SCALAR', 34963), 'material': mi[fam]})
        if not prims: continue
        meshes.append({'name': name, 'primitives': prims}); meta = dict(k.meta[name]); org = meta.pop('origin', [0, 0, 0])
        node = {'name': name, 'mesh': len(meshes) - 1, 'translation': [float(v) for v in org]}
        ex = {a: b for a, b in meta.items() if a not in ('solo', 'noao', 'aogroup', 'aodist')}
        ex['o'] = [float(v) for v in org]; ex['uv'] = uvr; node['extras'] = ex
        nodes.append(node)
    g = {'asset': {'version': '2.0', 'generator': 'arrival kit'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes))), **({'extras': k.extras} if getattr(k, 'extras', None) else {})}],
         'nodes': nodes, 'meshes': meshes, 'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    js = json.dumps(g).encode(); js += b' ' * (-len(js) % 4); buf += b'\0' * (-len(buf) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)
