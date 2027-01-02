"""Modelling kit for the prop library. Runs inside Blender or plain Python.
Game space: metres, Y up, front faces +Z. Faces wind counter-clockwise seen from outside.

A surface is named 'wood', 'wood#6a4428' or '*wood#6a4428'; the star marks the colour that `get(id, { color })` replaces."""
import math, random, json, os, contextlib, zlib
import numpy as np
from surfaces import SURF, INDEX, DEFAULT, NAMES

HERE = os.path.dirname(os.path.abspath(__file__))
ATLAS = json.load(open(f'{HERE}/atlas.json'))
PI, TAU, H = math.pi, math.tau, math.pi / 2
FAR = 20.
NOEDGE = np.array([FAR] * 4)
BEVEL = np.array([0., .3, .3, .3])
HARD = {n for n, s in SURF.items() if s['group'] == 'o' and s['layer'] >= 0 and not s['emit'] and s['kind'] != 4 and not s['clip'] and n not in ('soot', 'paper', 'pages')}
try:
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
except ImportError:
    tessellate_polygon = None


def V(*a): return np.array(a if len(a) == 3 else a[0], float)
def nrm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def rotY(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rotX(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def rotZ(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def rgb(c):
    if isinstance(c, str): c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)]) / 255.
    return np.asarray(c, float)
def mixc(a, b, t): return rgb(a) * (1 - t) + rgb(b) * t
def lerp(a, b, t): return a + (b - a) * t
def sstep(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def basis(d):
    """Rotation taking +Y onto d."""
    y = nrm(d); r = np.array([1., 0, 0]) if abs(y[0]) < .9 else np.array([0, 0, 1.])
    x = nrm(r - y * (r @ y)); return np.stack([x, y, np.cross(x, y)], 1)


def gridtri(r, c):
    i = np.arange(r * c).reshape(r, c); a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
    return np.concatenate([np.stack([a, b, e], 1), np.stack([a, e, d], 1)])


def vnormals(v, t):
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
    for i in range(3): np.add.at(n, t[:, i], f)
    return nrm(n)


def area(p): return .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])


def triangulate(p):
    """Triangles of a counter-clockwise 2D outline."""
    p = np.asarray(p, float); n = len(p)
    if n == 3: return np.array([[0, 1, 2]])
    d = np.roll(p, -1, 0) - p; e = np.roll(d, -1, 0)
    if (d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0] >= -1e-12).all(): return np.array([[0, i, i + 1] for i in range(1, n - 1)])
    if tessellate_polygon:
        t = np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in p]]), int).reshape(-1, 3)
        a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
        neg = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]) < 0
        t[neg] = t[neg][:, ::-1]; return t
    idx = list(range(n)); out = []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    while len(idx) > 3:
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]; a, b, c = p[i0], p[i1], p[i2]
            if cr(a, b, c) <= 1e-12: continue
            if any(cr(a, b, p[j]) > 0 and cr(b, c, p[j]) > 0 and cr(c, a, p[j]) > 0 for j in idx if j not in (i0, i1, i2)): continue
            out.append((i0, i1, i2)); idx.pop(k); break
        else: break
    out += [(idx[0], idx[k], idx[k + 1]) for k in range(1, len(idx) - 1)]
    return np.array(out, int).reshape(-1, 3)


# ------------------------------------------------------------------ outlines and paths
def arc(cx, cy, r, a0, a1, n=8, ry=None):
    ry = r if ry is None else ry
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + ry * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def circle(r, n=16, cx=0, cy=0, ry=None, a0=0): return arc(cx, cy, r, a0, a0 + TAU, n, ry)[:-1]


def rrect(w, h, r, n=3, cx=0, cy=0):
    """Rounded rectangle, counter-clockwise from the bottom right."""
    r = min(r, w / 2 - 1e-5, h / 2 - 1e-5); x, y = w / 2 - r, h / 2 - r
    if r <= 1e-5: return [(cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2), (cx - w / 2, cy - h / 2)]
    return arc(cx + x, cy - y, r, -H, 0, n) + arc(cx + x, cy + y, r, 0, H, n) + arc(cx - x, cy + y, r, H, PI, n) + arc(cx - x, cy - y, r, PI, PI + H, n)


def spline(pts, n=6, closed=False):
    P = np.asarray(pts, float)
    if len(P) < 3: return P
    Q = np.vstack([P[-1], P, P[0], P[1]]) if closed else np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]])
    t = (np.arange(n) / n)[:, None]; out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(Q[-2][None]); return np.concatenate(out)


def bend(pts, r=.05, n=4):
    """A polyline with its corners rounded off."""
    P = np.asarray(pts, float); out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]; la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b); k = min(r, la / 2, lc / 2)
        p, q = b + (a - b) / la * k, b + (c - b) / lc * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    out.append(P[-1]); return np.array(out)


def mirror(half):
    """Closes the right half of an outline (running up from the axis) with its reflection."""
    return list(half) + [(-x, y) for x, y in reversed(half) if abs(x) > 1e-9]


def spiral(R, turns=2.5, n=40, a0=0, d=1, r0=0, cx=0, cy=0):
    t = np.linspace(0, 1, n); r = r0 + (R - r0) * t; a = a0 + d * t * turns * TAU
    return np.c_[cx + r * np.cos(a), cy + r * np.sin(a)]


def gear(R, teeth, depth=.08, duty=.5):
    out = []
    for i in range(teeth):
        a = i / teeth * TAU; s = TAU / teeth
        for f, r in ((0, R - depth), (.12, R), (duty, R), (duty + .12, R - depth)): out.append((r * math.cos(a + f * s), r * math.sin(a + f * s)))
    return out


def rumple(x, z, seed=0, k=1.):
    """Creases in loose cloth, roughly -1..1."""
    r = np.random.default_rng(seed); out = 0
    for i in range(5):
        a = r.uniform(0, PI); f = (9 + i * 5) * k
        w = np.sin((x * math.cos(a) + z * math.sin(a)) * f + r.uniform(0, 6) + 1.5 * np.sin((x - z) * 4 * k + i))
        out = out + (1 - np.abs(w)) ** 2 / (1 + i * .5) * (.6 + .4 * np.sin((x * 3.1 + z * 2.3) * k + i * 2))
    return out * 1.1 - .6


def inset(p, d):
    """Moves a counter-clockwise outline inward by d."""
    p = np.asarray(p, float); e = nrm(np.roll(p, -1, 0) - p); n = np.c_[-e[:, 1], e[:, 0]]; m = n + np.roll(n, 1, 0)
    k = np.maximum((m * n).sum(1), .4); return p + m / k[:, None] * d


def arect(name, sub=(0, 0, 1, 1)):
    u0, v0, u1, v1 = ATLAS[name]; a, b, c, d = sub
    return (u0 + (u1 - u0) * a, v0 + (v1 - v0) * b, u0 + (u1 - u0) * c, v0 + (v1 - v0) * d)


FACES = {'f': np.eye(3), 'b': rotY(PI), 'r': rotY(H), 'l': rotY(-H), 't': rotX(-H), 'd': rotX(H)}
SIDES = {(0, -1): 'l', (0, 1): 'r', (1, -1): 'd', (1, 1): 't', (2, -1): 'b', (2, 1): 'f'}


class Piece:
    __slots__ = ('v', 'n', 'uv', 'c', 'e', 't', 's', 'tint', 'lim', 'part', 'fine')


class M:
    """One model under construction. `v` is the variant, `k` its rank: 0 poor, 1 plain, 2 grand."""
    def __init__(s, name='', v='plain', size=(1, 1, 1), lod=1., seed=0):
        s.name, s.v, s.size, s.lod = name, v, size, lod
        s.k = {'poor': 0, 'plain': 1, 'grand': 2}.get(v, 1)
        s.hi = lod >= 1; s.lo = not s.hi
        s.W, s.Ht, s.D = size; s.dim = max(size)
        s.R, s.T = np.eye(3), np.zeros(3)
        s.rng = random.Random(zlib.crc32(f'{name}{v}{seed}'.encode()))
        s.pieces = []; s.parts = {'': dict(p=[0, 0, 0])}; s.cur = ''; s.meta = {}; s.anchors = {}; s.seats = []
        s.bev = min(.006, max(.0006, s.dim * .004)); s.sub = s.dim / 5 if s.hi else 0
        s.grain = None; s.uvk = 1.; s.jit = 0.; s.fine = False
        s.m('matte')

    def pick(s, poor, plain, grand): return (poor, plain, grand)[s.k]
    @property
    def poor(s): return s.k == 0
    @property
    def grand(s): return s.k == 2
    def n(s, k, least=3): return k if s.hi else max(least, int(round(k * s.lod)))

    # ---- state
    def m(s, spec, c=None, k=1.):
        if isinstance(spec, tuple): spec, c = spec
        s.tint = spec.startswith('*'); spec = spec.lstrip('*')
        name, _, hx = spec.partition('#')
        if name not in SURF: raise KeyError(f'{s.name}: no surface {name}')
        s.mat = name; s.S = SURF[name]; s.si = INDEX[name]
        base = rgb(c if c is not None else '#' + hx if hx else DEFAULT.get(name, '#ffffff'))
        s.c = np.clip(base * k, 0, 1); return s
    __call__ = m

    @contextlib.contextmanager
    def use(s, spec, c=None, k=1.):
        o = (s.mat, s.S, s.si, s.c, s.tint); s.m(spec, c, k)
        try: yield s
        finally: s.mat, s.S, s.si, s.c, s.tint = o

    @contextlib.contextmanager
    def tone(s, k):
        o = s.c; s.c = np.clip(o * k, 0, 1)
        try: yield s
        finally: s.c = o

    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, R=None):
        if not np.isscalar(x): x, y, z = x
        oR, oT = s.R, s.T
        L = (rotY(ry) @ rotX(rx) @ rotZ(rz) if R is None else np.asarray(R, float)) @ np.diag(np.broadcast_to(np.asarray(sc, float), 3))
        s.T = oT + oR @ V(x, y, z); s.R = oR @ L
        try: yield s
        finally: s.R, s.T = oR, oT

    def face(s, f, x=0, y=0, z=0, **k):
        """A frame whose +Z looks out of side f (f b l r t d)."""
        return s.at(x, y, z, R=FACES[f], **k)

    def along(s, d, x=0, y=0, z=0):
        """A frame whose +Y runs along d."""
        return s.at(x, y, z, R=basis(d))

    @contextlib.contextmanager
    def opts(s, **kw):
        o = {k: getattr(s, k) for k in kw}
        for k, v in kw.items(): setattr(s, k, v)
        try: yield s
        finally:
            for k, v in o.items(): setattr(s, k, v)

    def w(s, p): return np.asarray(p, float) @ s.R.T + s.T

    @contextlib.contextmanager
    def part(s, name, p=(0, 0, 0), **motion):
        """Geometry that moves about pivot p. motion: rot=[x,y,z] or move=[x,y,z] or scale=[x,y,z] at full travel;
        by='open' (default), 't', 'on'; or spin=[axis, rad/s], swing=[axis, amp, period], orbit=...; lag delays the start."""
        o = s.cur
        d = dict(p=[round(float(c), 4) for c in s.w(p)])
        if o: d['up'] = o
        for k, v in motion.items():
            if k in ('rot', 'move', 'scale') and not np.allclose(s.R, np.eye(3)):
                if k == 'scale': v = np.abs(s.R / np.linalg.norm(s.R, axis=0)) @ V(v)
                elif k == 'rot':
                    v = s.R @ V(v)
                    if (np.abs(v) > 1e-4).sum() > 1: k = 'turn'  # about a slanted axis
                else: v = s.R @ V(v)
            d[k] = [round(float(c), 4) for c in v] if isinstance(v, (list, tuple, np.ndarray)) else v
        s.parts[name] = d; s.cur = name
        try: yield s
        finally: s.cur = o

    def light(s, p, color='#ffc890', i=10, r=8, **k): s.meta['light'] = dict(pos=[round(float(c), 3) for c in s.w(p)], color=color, intensity=i, range=r, **k)
    def anchor(s, name, p): s.anchors[name] = [round(float(c), 3) for c in s.w(p)]
    def seat(s, x, y, z, yaw=0):
        f = s.R @ (rotY(yaw) @ V(0, 0, 1)); s.seats.append([round(float(c), 3) for c in s.w((x, y, z))] + [round(math.atan2(f[0], f[2]), 3)])

    # ---- raw
    def add(s, v, t, n=None, uv=None, c=None, e=None, lim=None):
        v = np.asarray(v, float).reshape(-1, 3); t = np.asarray(t, int).reshape(-1, 3)
        if not len(t): return
        n = vnormals(v, t) if n is None else np.broadcast_to(np.asarray(n, float), v.shape)
        if uv is None:
            a = np.abs(n).argmax(1); uv = np.empty((len(v), 2))
            for i, (p, q) in enumerate(((2, 1), (0, 2), (0, 1))):
                mk = a == i; uv[mk] = v[mk][:, [p, q]]
        uv = np.asarray(uv, float).reshape(-1, 2)
        sc = np.linalg.norm(s.R, axis=0)
        if s.S['layer'] >= 0: uv = uv * s.uvk * float(sc.mean())
        P = Piece()
        P.v = v @ s.R.T + s.T
        P.n = nrm(n @ (s.R.T if np.allclose(sc, sc[0]) else np.linalg.inv(s.R)))
        P.t = t[:, ::-1] if np.linalg.det(s.R) < 0 else t
        P.uv = uv
        col = s.c
        if s.jit: col = np.clip(col * (1 + s.rng.uniform(-s.jit, s.jit)), 0, 1)
        P.c = np.broadcast_to(col, v.shape) if c is None else (np.clip(col * np.asarray(c, float).reshape(-1, 1), 0, 1) if np.asarray(c).size == len(v) else np.asarray(c, float).reshape(-1, 3))
        P.e = np.broadcast_to(NOEDGE if e is None else np.asarray(e, float), (len(v), 4))
        if e is not None and abs(sc.mean() - 1) > 1e-3: P.e = np.where(P.e < FAR, P.e * sc.mean(), FAR)
        P.s = s.si; P.tint = s.tint; P.part = s.cur; P.fine = s.fine
        P.lim = (.03 if lim is None else lim)
        s.pieces.append(P); return P

    def _off(s): return np.array([s.rng.random() * 3, s.rng.random() * 3])

    # ---- flat
    def quad(s, a, b, c, d, uv=None, edges=True, sub=None, lim=None):
        """a b c d counter-clockwise from bottom left."""
        a, b, c, d = map(V, (a, b, c, d))
        n = np.cross(c - a, d - b); ln = np.linalg.norm(n)
        if ln < 1e-14: return
        n = n / ln; lu, lv = np.linalg.norm(b - a), np.linalg.norm(d - a)
        e = s.sub if sub is None else sub
        nu = min(6, max(1, math.ceil(lu / e - .3))) if e else 1; nv = min(6, max(1, math.ceil(lv / e - .3))) if e else 1
        sw = False
        if uv is None:
            sw = lv > lu * 1.05 if s.grain is None else s.grain == 'v'
            o = s._off()
            uv = np.array([(0, 0), (lu, 0), (lu, lv), (0, lv)])
            if sw: uv = np.array([(0, lu), (0, 0), (lv, 0), (lv, lu)])
            uv = uv + o
        uv = np.asarray(uv, float)
        U, W = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); U = U.reshape(-1, 1); W = W.reshape(-1, 1)
        bl = lambda p, q, r, t: (p * (1 - U) + q * U) * (1 - W) + (t * (1 - U) + r * U) * W
        E = None
        if edges:
            u, w = U[:, 0], W[:, 0]
            E = np.c_[w * lv, (1 - w) * lv, (1 - u) * lu, u * lu] if sw else np.c_[u * lu, (1 - u) * lu, w * lv, (1 - w) * lv]
        return s.add(bl(a, b, c, d), gridtri(nv + 1, nu + 1), n, bl(*uv), e=E, lim=lim if lim is not None else min(.03, .25 * min(lu, lv)))

    def face4(s, a, b, c, d, out, uv=None):
        """A flat quad facing whichever way `out` points."""
        a, b, c, d = map(V, (a, b, c, d))
        if np.cross(c - a, d - b) @ V(out) < 0: a, b, c, d = b, a, d, c; uv = None if uv is None else [uv[1], uv[0], uv[3], uv[2]]
        return s.quad(a, b, c, d, uv=uv, edges=uv is None, sub=0)

    def poly(s, pts, out=None, uv=None):
        p = np.asarray(pts, float); c0 = p.mean(0)
        n = nrm(sum(np.cross(p[i] - c0, p[(i + 1) % len(p)] - c0) for i in range(len(p))))
        if out is not None and n @ V(out) < 0:
            p = p[::-1]; n = -n; uv = None if uv is None else np.asarray(uv)[::-1]
        ax = np.abs(n).argmax(); i, j = [(1, 2), (2, 0), (0, 1)][ax]
        q = p[:, [i, j]] * [1, 1 if n[ax] > 0 else -1]
        s.add(p, triangulate(q), n, uv)

    # ---- boxes
    def box(s, x0, y0, z0, x1, y1, z1, b=None, skip='', seg=1, sub=None):
        """Box between two corners. b: bevel (default a micro-bevel on worked surfaces, 0 for none). seg>1 rounds it."""
        lo = np.minimum(V(x0, y0, z0), V(x1, y1, z1)); hi = np.maximum(V(x0, y0, z0), V(x1, y1, z1)); ext = hi - lo
        if ext.min() <= 1e-7: return
        if b is None: b = s.bev if (s.mat in HARD and ext.min() > s.bev * 2.5 and ext.max() > s.bev * 8) else 0
        if s.lo: b = b if (seg > 1 and b > s.dim * .02) else 0; seg = 1
        b = min(b, ext.min() * .45)
        if seg > 1 and b > 0: return s._rbox(lo, hi, b, seg, sub)
        has = {k: c not in skip for k, c in SIDES.items()}
        g = s.grain; long_ = int(ext.argmax()) if g is None or isinstance(g, str) else 'xyz'.index(g)
        lim = min(.03, ext.min() * .3)
        for (i, sg), on in has.items():
            if not on: continue
            a, c = (2, 1) if i == 0 else (0, 2) if i == 1 else (0, 1)
            N = np.zeros(3); N[i] = sg
            ea = np.zeros(3); ea[a] = 1; ec = np.zeros(3); ec[c] = 1
            if np.cross(ea, ec) @ N < 0: a, c = c, a
            ins = lambda ax, q: (hi[ax] - (b if has[(ax, 1)] else 0)) if q else (lo[ax] + (b if has[(ax, -1)] else 0))
            C = []
            for qa, qc in ((0, 0), (1, 0), (1, 1), (0, 1)):
                p = np.zeros(3); p[i] = hi[i] if sg > 0 else lo[i]; p[a] = ins(a, qa); p[c] = ins(c, qc); C.append(p)
            o = s.grain
            if g is None or g in ('x', 'y', 'z'):
                ax = long_ if long_ != i else (a if ext[a] >= ext[c] else c)
                s.grain = 'u' if ax == a else 'v'
            s.quad(*C, sub=sub, lim=lim); s.grain = o
        if b <= 0: return
        Vs, Ns, Ts, Us = [], [], [], []
        off = s._off()
        def put(P, Nn):
            P = np.array(P); Nn = np.array(Nn, float); o = len(Vs); idx = list(range(len(P)))
            if np.cross(P[1] - P[0], P[2] - P[0]) @ Nn.sum(0) < 0: idx = idx[::-1]
            Ts.extend((o + idx[0], o + idx[q], o + idx[q + 1]) for q in range(1, len(P) - 1))
            Vs.extend(P); Ns.extend(Nn); Us.extend(P[:, [long_, (long_ + 1) % 3]] + off)
        U3 = np.eye(3)
        inner = lambda G: np.array([(hi[j] - b if G[j] > 0 else lo[j] + b) if has[(j, G[j])] else (hi[j] if G[j] > 0 else lo[j]) for j in range(3)])
        for i in range(3):
            for j in range(i + 1, 3):
                l = 3 - i - j
                for gi in (-1, 1):
                    for gj in (-1, 1):
                        if not (has[(i, gi)] and has[(j, gj)]): continue
                        P, Nn = [], []
                        for gl, side in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
                            G = [0, 0, 0]; G[i] = gi; G[j] = gj; G[l] = gl; p = inner(G)
                            ax, q = (i, gi) if side == 0 else (j, gj); p[ax] = hi[ax] if q > 0 else lo[ax]
                            P.append(p); Nn.append(U3[ax] * q)
                        put(P, Nn)
        for gx in (-1, 1):
            for gy in (-1, 1):
                for gz in (-1, 1):
                    G = (gx, gy, gz)
                    if not all(has[(i, G[i])] for i in range(3)): continue
                    P = []
                    for i in range(3):
                        p = inner(G); p[i] = hi[i] if G[i] > 0 else lo[i]; P.append(p)
                    put(P, [U3[i] * G[i] for i in range(3)])
        if Ts: s.add(Vs, Ts, Ns, Us, e=BEVEL, lim=-.001)

    def _rbox(s, lo, hi, r, seg, sub=None, puff=0., wob=0., seed=0):
        ilo, ihi = lo + r, hi - r; ext = hi - lo; e = s.sub if sub is None else sub
        def ax(i):
            a = [ilo[i] - r * math.tan(PI / 4 * (1 - j / seg)) for j in range(seg + 1)]
            k = min(8, max(1, math.ceil((ihi[i] - ilo[i]) / e - .3))) if e else 1
            return np.concatenate([a, np.linspace(ilo[i], ihi[i], k + 1)[1:-1], [ihi[i] + r * math.tan(PI / 4 * (j / seg)) for j in range(seg + 1)]])
        A = [ax(i) for i in range(3)]; ctr = (lo + hi) / 2; half = ext / 2; thin = int(ext.argmin())
        off = s._off(); Vs, Ns, Ts, Us, Es, Cs = [], [], [], [], [], []; o = 0
        for f in range(3):
            for sg in (-1, 1):
                i, j = [(2, 1), (0, 2), (0, 1)][f]
                if ext[j] > ext[i] * 1.05: i, j = j, i
                I, J = np.meshgrid(A[i], A[j]); P = np.zeros(I.shape + (3,))
                P[..., i] = I; P[..., j] = J; P[..., f] = hi[f] if sg > 0 else lo[f]
                P = P.reshape(-1, 3); C = np.clip(P, ilo, ihi); N = nrm(P - C); Q = C + N * r
                t = gridtri(len(A[j]), len(A[i]))
                if np.cross(P[t[0, 1]] - P[t[0, 0]], P[t[0, 2]] - P[t[0, 0]])[f] * sg < 0: t = t[:, ::-1]
                q = (Q - ctr) / half; col = np.ones(len(Q))
                if puff:
                    oth = [k for k in range(3) if k != thin]
                    k_ = np.clip(1 - q[:, oth[0]] ** 2, 0, 1) * np.clip(1 - q[:, oth[1]] ** 2, 0, 1)
                    Q[:, thin] += np.sign(q[:, thin]) * puff * k_ * np.abs(q[:, thin])
                    col = col * (.9 + .1 * k_)
                if wob:
                    w_ = rumple(Q[:, 0] * 1.5 + Q[:, 1], Q[:, 2] * 1.5 - Q[:, 1], seed, 1.2)
                    Q = Q + N * (wob * w_)[:, None]; col = col * (1 + .08 * w_)
                di, dj = P[:, i] - ilo[i], P[:, j] - ilo[j]
                E = np.c_[di, ihi[i] - P[:, i], dj, ihi[j] - P[:, j]].clip(0)
                Vs.append(Q); Ns.append(N); Ts.append(t + o); Us.append(Q[:, [i, j]] + off); Es.append(E); Cs.append(col); o += len(Q)
        v, t, n = np.concatenate(Vs), np.concatenate(Ts), np.concatenate(Ns)
        if puff or wob: n = smoothn(v, t)
        s.add(v, t, n, np.concatenate(Us), np.concatenate(Cs) if puff or wob else None, np.concatenate(Es), lim=-min(.02, r))

    def cb(s, x, y, z, w, h, d, **k):
        """Box centred on x, z and standing on y."""
        s.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, **k)

    def cc(s, x, y, z, w, h, d, **k):
        """Box centred on x, y, z."""
        s.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, **k)

    def cush(s, x0, y0, z0, x1, y1, z1, r=.04, puff=.015, wob=.004, seg=2):
        """Upholstery: a rounded, swelling block."""
        lo = np.minimum(V(x0, y0, z0), V(x1, y1, z1)); hi = np.maximum(V(x0, y0, z0), V(x1, y1, z1)); ext = hi - lo
        r = min(r, ext.min() * .48)
        if s.lo: return s._rbox(lo, hi, r, 1, 0)
        s._rbox(lo, hi, r, seg, max(ext.max() / 5, .03), puff, wob, s.rng.randrange(999))

    def beam(s, p, q, w, h=None, up=(0, 1, 0), **k):
        a, b = V(p), V(q); h = h or w; d = b - a; L = np.linalg.norm(d); z = d / L
        up = V(up) if abs(z @ V(up)) < .99 else V(0, 0, 1) if abs(z[2]) < .9 else V(1, 0, 0)
        x = nrm(np.cross(up, z)); y = np.cross(z, x)
        with s.at(a, R=np.stack([x, y, z], 1)): s.box(-w / 2, -h / 2, 0, w / 2, h / 2, L, **k)

    def taper(s, x, y, z, w0, w1, h, d0=None, d1=None, dx=0, dz=0):
        """A square post narrowing from w0 at the foot to w1 at the top."""
        d0 = d0 or w0; d1 = d1 or w1
        A = [V(x + i * w0 / 2, y, z + j * d0 / 2) for i, j in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        B = [V(x + dx + i * w1 / 2, y + h, z + dz + j * d1 / 2) for i, j in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        for i in range(4): s.quad(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i])
        s.quad(*B, sub=0); s.quad(*A[::-1], sub=0)

    def frame(s, x0, y0, x1, y1, z0, z1, w, skip='', **k):
        """Four members round an opening in the XY plane."""
        s.box(x0, y0, z0, x0 + w, y1, z1, skip=skip, **k); s.box(x1 - w, y0, z0, x1, y1, z1, skip=skip, **k)
        s.box(x0 + w, y0, z0, x1 - w, y0 + w, z1, skip='lr' + skip, **k); s.box(x0 + w, y1 - w, z0, x1 - w, y1, z1, skip='lr' + skip, **k)

    def mould(s, pts, prof, closed=True, z=0):
        """Sweeps a moulding round an outline in XY. prof: [(inward, z), ...] from the outside in."""
        p = np.asarray(pts, float)
        if area(p) < 0: p = p[::-1]
        rings = [np.c_[inset(p, d) if d else p, np.full(len(p), z + h)] for d, h in prof]
        s.loft(rings, closed=True, sharp=True, inside=False, flip=False, _check=False)

    def panel(s, x0, y0, x1, y1, z, w=.05, d=.012, raise_=.006, back=False):
        """A framed and fielded panel standing on the plane z, facing +Z."""
        s.frame(x0, y0, x1, y1, z, z + d, w, skip='' if back else 'b')
        if s.hi and raise_:
            g = w * .25; a0, b0, a1, b1 = x0 + w + g, y0 + w + g, x1 - w - g, y1 - w - g
            if a1 - a0 > 4 * g and b1 - b0 > 4 * g:
                s.mould([(a0, b0), (a1, b0), (a1, b1), (a0, b1)], [(0, 0), (g * 2, raise_)], z=z)
                s.quad((a0 + 2 * g, b0 + 2 * g, z + raise_), (a1 - 2 * g, b0 + 2 * g, z + raise_), (a1 - 2 * g, b1 - 2 * g, z + raise_), (a0 + 2 * g, b1 - 2 * g, z + raise_))

    # ---- turned
    def lathe(s, prof, seg=16, x=0, y=0, z=0, a0=0, a1=TAU, sharp=.6, sz=1., flute=0, fd=0., both=False, tile=None, c=None):
        """Turns a profile [(r, y), ...] running up the outside. flute: count of flutes (or a function of angle and height)."""
        prof = np.asarray(prof, float)
        keep = np.r_[True, np.linalg.norm(np.diff(prof, axis=0), axis=1) > 1e-9]; prof = prof[keep]
        if len(prof) < 2: return
        seg = s.n(seg, 5 if seg > 6 else seg) if not (flute and isinstance(flute, int)) else seg
        if s.lo and len(prof) > 8: prof = simplify(prof, max(np.ptp(prof, 0)) * .03)
        full = abs(a1 - a0 - TAU) < 1e-6
        d = np.diff(prof, axis=0); sn = nrm(np.c_[d[:, 1], -d[:, 0]]); L = np.r_[0, np.cumsum(np.linalg.norm(d, axis=1))]
        rmax = prof[:, 0].max(); off = s._off()
        ang = np.linspace(a0, a1, seg + 1); ca, sa = np.cos(ang), np.sin(ang)
        dot = (sn[1:] * sn[:-1]).sum(1); sm = np.r_[False, dot > sharp, False]
        # convexity at each joint, for wear
        cvx = np.r_[0, (sn[:-1, 0] * sn[1:, 1] - sn[:-1, 1] * sn[1:, 0]), 0]
        cuts = [i for i in range(len(prof)) if not sm[i]]
        for i0, i1 in zip(cuts, cuts[1:]):
            idx = np.arange(i0, i1 + 1)
            nn = np.array([sn[i] if i == i0 else sn[i - 1] if i == i1 else nrm(sn[i - 1] + sn[i]) for i in idx])
            r, yy = prof[idx, 0:1], prof[idx, 1:2]
            rr = np.broadcast_to(r, (len(idx), seg + 1)).copy()
            if flute: rr = rr * (1 + (flute(ang[None], yy) if callable(flute) else fd * np.cos(ang[None] * flute)))
            v = np.stack([x + rr * ca, np.broadcast_to(y + yy, rr.shape), z + rr * sa * sz], -1).reshape(-1, 3)
            t = gridtri(len(idx), seg + 1)[:, ::-1]
            if flute: N = vnormals(v, t)
            else: N = np.stack([nn[:, 0:1] * ca, np.broadcast_to(nn[:, 1:2], rr.shape), nn[:, 0:1] * sa / sz], -1).reshape(-1, 3)
            flat = abs(sn[i0, 1]) > .95 and i1 == i0 + 1
            if tile:
                u0, v0, u1, v1 = arect(tile) if isinstance(tile, str) else tile
                if flat: uv = np.c_[(u0 + u1) / 2 + (v[:, 0] - x) / rmax * (u1 - u0) / 2, (v0 + v1) / 2 - (v[:, 2] - z) / rmax * (v1 - v0) / 2]
                else: uv = np.stack([np.broadcast_to(u1 - (ang - a0) / (a1 - a0) * (u1 - u0), rr.shape), np.broadcast_to(v0 + (L[idx, None] - L[0]) / L[-1] * (v1 - v0), rr.shape)], -1)
                E = None
            else:
                if flat: uv = v[:, [0, 2]] + off; E = None
                else:
                    along = s.grain != 'u'
                    A = np.broadcast_to(ang * rmax, rr.shape); B = np.broadcast_to(L[idx, None], rr.shape)
                    uv = (np.stack([B, A], -1) if along else np.stack([A, B], -1)) + off
                    rad = max(float(r.mean()), 1e-3)
                    wear = np.array([min(1, max(0, cvx[i]) * 1.5) for i in idx])
                    # wear fades within a centimetre of a sharp rim
                    E = np.zeros(rr.shape + (4,)); E[..., 0] = -rad if nn[:, 0].mean() > 0 else FAR
                    if nn[:, 0].mean() > 0: E[..., 1] = (wear * (1 if L[i1] - L[i0] < .03 else .35))[:, None]; E[..., 2] = 1 if along else 0
                    else: E[:] = FAR
            col = None if c is None else np.broadcast_to(np.asarray(c)[idx, None] if np.ndim(c) else c, rr.shape)
            s.add(v, t, N, uv, col, None if E is None else E.reshape(-1, 4), lim=min(.02, rmax * .15))
            if both: s.add(v, t[:, ::-1], -N, uv, col, None, lim=.002)

    def cyl(s, x, y, z, r, h, seg=12, r2=None, caps='tb', b=0):
        r2 = r if r2 is None else r2
        if caps is True: caps = 'tb'
        if not caps: caps = ''
        if b and s.hi:
            p = ([(0, 0)] if 'b' in caps else []) + [(r - b, 0), (r, b), (r2, h - b), (r2 - b, h)] + ([(0, h)] if 't' in caps else [])
            return s.lathe(p, seg, x, y, z, sharp=.5)
        s.lathe(([(0, 0)] if 'b' in caps else []) + [(r, 0), (r2, h)] + ([(0, h)] if 't' in caps and r2 > 0 else []), seg, x, y, z, sharp=2)

    def rod(s, a, b, r, seg=8, r2=None, caps='tb'):
        a, b = V(a), V(b); d = b - a; L = np.linalg.norm(d)
        if L < 1e-7: return
        with s.at(a, R=basis(d)): s.cyl(0, 0, 0, r, L, seg, r2, caps)

    def ball(s, x, y, z, r, seg=12, sy=1, sx=1, sz=1, **k):
        m = max(3, s.n(seg) // 2)
        prof = [(r * math.sin(PI * i / m), -r * sy * math.cos(PI * i / m)) for i in range(m + 1)]
        with s.at(x, y, z, sc=(sx, 1, sz)): s.lathe(prof, seg, sharp=-1, **k)

    def ring(s, x, y, z, R, r, seg=20, n=6, a0=0, a1=TAU):
        """Torus lying in the XZ plane."""
        n = s.n(n, 4); s.lathe([(R + r * math.cos(a), r * math.sin(a)) for a in np.linspace(-H, PI + H, n + 1)], seg, x, y, z, a0, a1, sharp=-1)

    def knob(s, x, y, z, r=.015, f='f', seg=8):
        """A turned knob standing out of side f."""
        with s.face(f, x, y, z), s.at(rx=H):
            if s.lo: s.cyl(0, 0, 0, r, r * 1.3, 5, caps='t')
            else: s.lathe([(r * .8, 0), (r * .45, r * .4), (r * .5, r * .7), (r, r * 1.1), (r * .8, r * 1.6), (0, r * 1.8)], seg)

    def tube(s, path, r, seg=8, caps=True, closed=False, flat=1., up=None):
        """Round section swept along a path. r may vary per point. flat squashes the section."""
        P = np.asarray(path, float)
        if closed and np.linalg.norm(P[0] - P[-1]) > 1e-9: P = np.vstack([P, P[:1]])
        n = len(P); R = np.broadcast_to(np.asarray(r, float), (n,)) if np.ndim(r) == 0 or len(r) == n else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r)
        seg = s.n(seg, 3 if R.max() < s.dim * .01 else 4)
        if s.lo and n > 10:
            k = np.unique(np.r_[np.arange(0, n, 2), n - 1]); P, R = P[k], R[k]; n = len(P)
        T = nrm(np.gradient(P, axis=0))
        if closed: T[0] = T[-1] = nrm(P[1] - P[-2])
        ref = V(up) if up is not None else V(0, 1, 0) if abs(T[0, 1]) < .9 else V(1, 0, 0)
        X = nrm(np.cross(T[0], ref)); ang = np.linspace(0, TAU, seg + 1); ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        vs, ns = [], []
        for i in range(n):
            if up is not None: X = nrm(np.cross(T[i], ref))
            else: X = nrm(X - T[i] * (X @ T[i]))
            Z = np.cross(X, T[i])
            vs.append(P[i] + (ca * X + sa * Z * flat) * R[i]); ns.append(nrm(ca * X * flat + sa * Z))
        v = np.concatenate(vs); N = np.concatenate(ns); t = gridtri(n, seg + 1)
        q = t[len(t) // 3]; f = np.cross(v[q[1]] - v[q[0]], v[q[2]] - v[q[0]])
        if f @ N[q[0]] < 0: t = t[:, ::-1]
        uv = np.stack(np.meshgrid(ang * R.max(), L)[::-1], -1) + s._off()
        s.add(v, t, N, uv, e=(-max(R.mean(), 1e-3), 0, 1, 0), lim=R.mean() * .15)
        if caps and not closed:
            for i, sg in ((0, -1), (n - 1, 1)):
                if R[i] <= 1e-6: continue
                vv = np.vstack([P[i], vs[i][:-1]]); tt = np.array([[0, 1 + j, 1 + (j + 1) % seg] for j in range(seg)])
                if np.cross(vv[1] - vv[0], vv[2] - vv[0]) @ (T[i] * sg) < 0: tt = tt[:, ::-1]
                s.add(vv, tt, T[i] * sg)

    def wire(s, pts, r, seg=6, n=5, **k): s.tube(spline(pts, s.n(n, 2)), r, seg, **k)

    # ---- extruded
    def ext(s, pts, z0, z1, b=None, caps='fb', smooth=.7):
        """Extrudes an outline in XY from z0 to z1, with a bevel on its rims."""
        p = np.asarray(pts, float)
        p = p[np.linalg.norm(p - np.roll(p, 1, 0), axis=1) > 1e-9]
        if area(p) < 0: p = p[::-1]
        if z0 > z1: z0, z1 = z1, z0
        if caps is True: caps = 'fb'
        n = len(p); span = np.ptp(p, 0); th = z1 - z0
        if b is None: b = s.bev if s.mat in HARD and th > s.bev * 2.5 else 0
        if s.lo: b = 0
        b = min(b, th * .4, span.min() * .2)
        d = np.roll(p, -1, 0) - p; ln = np.linalg.norm(d, axis=1); en = nrm(np.c_[d[:, 1], -d[:, 0]]); L = np.r_[0, np.cumsum(ln)]
        prev = np.roll(en, 1, 0); sm = (en * prev).sum(1) > smooth
        bf = b if 'f' in caps else 0; bb = b if 'b' in caps else 0
        off = s._off(); along = th > L[-1] / max(1, (~sm).sum())
        Vs, Ns, Us, Es, Ts = [], [], [], [], []
        for i in range(n):
            j = (i + 1) % n; na = nrm(en[i] + prev[i]) if sm[i] else en[i]; nb = nrm(en[i] + en[j]) if sm[j] else en[i]
            o = len(Vs)
            for (q, nn, l, zz, u, w) in ((p[i], na, L[i], z1 - bf, 0, th), (p[i], na, L[i], z0 + bb, 0, 0), (p[j], nb, L[i + 1], z0 + bb, ln[i], 0), (p[j], nb, L[i + 1], z1 - bf, ln[i], th)):
                Vs.append((q[0], q[1], zz)); Ns.append((nn[0], nn[1], 0))
                e0 = FAR if sm[i] else u; e1 = FAR if sm[j] else ln[i] - u
                if along: Us.append((w, l)); Es.append((w, th - w, e0, e1))
                else: Us.append((l, w)); Es.append((e0, e1, w, th - w))
            Ts += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
        s.add(Vs, Ts, Ns, np.array(Us) + off, e=Es, lim=min(.02, th * .3))
        for side, zz, bb_, sg in (('f', z1, bf, 1), ('b', z0, bb, -1)):
            if side not in caps: continue
            q = inset(p, bb_) if bb_ else p
            t = triangulate(q); t = t if sg > 0 else t[:, ::-1]
            uv = (q if span[0] >= span[1] else q[:, ::-1]) + off
            s.add(np.c_[q, np.full(n, zz)], t, (0, 0, sg), uv, lim=min(.02, th * .3))
            if bb_:
                A = np.c_[p, np.full(n, zz - sg * bb_)]; B = np.c_[q, np.full(n, zz)]
                vn = nrm(en + prev); idx = np.r_[np.arange(n), 0]
                v = np.vstack([A[idx], B[idx]]); N = np.vstack([np.c_[vn[idx], np.zeros(n + 1)], np.tile([0, 0, sg], (n + 1, 1))])
                t = gridtri(2, n + 1); t = t if sg > 0 else t[:, ::-1]
                s.add(v, t, N, np.vstack([np.c_[L, L * 0], np.c_[L, L * 0 + bb_]]) + off, e=BEVEL, lim=-.001)

    def extx(s, pts, x0, x1, **k):
        """Extrudes an outline given in (z, y) along X."""
        with s.at(R=np.array([[0, 0, -1.], [0, 1, 0], [1, 0, 0]])): s.ext(pts, -x1, -x0, **k)

    def exty(s, pts, y0, y1, **k):
        """Extrudes an outline given in (x, z) along Y. caps 'f' is the top."""
        p = np.asarray(pts, float)
        with s.at(R=np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])): s.ext(np.c_[p[:, 0], -p[:, 1]], y0, y1, **k)

    # ---- free surfaces
    def grid(s, G, out=None, uv=None, c=None, both=False, tile=None, closed=False):
        """Surface through a grid of points [rows, cols, 3]. `out` is a direction or a function of centroids."""
        G = np.asarray(G, float); r, k, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, k)
        if out is not None:
            f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            o = out(v[t].mean(1)) if callable(out) else np.asarray(out, float)
            if (f * o).sum() < 0: t = t[:, ::-1]
        if tile is not None:
            u0, v0, u1, v1 = arect(tile) if isinstance(tile, str) else tile
            U, W = np.meshgrid(np.linspace(u0, u1, k), np.linspace(v0, v1, r)); uv = np.stack([U, W], -1)
        elif uv is None:
            du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
            dv = np.concatenate([np.zeros((1, k)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
            uv = np.stack([du, dv], -1)
        n = vnormals(v, t)
        if closed:
            N = n.reshape(r, k, 3); a = nrm(N[:, 0] + N[:, -1]); N[:, 0] = N[:, -1] = a; n = N.reshape(-1, 3)
        s.add(v, t, n, uv, c, lim=.01)
        if both: s.add(v, t[:, ::-1], -n, uv, c, lim=.01)

    def loft(s, rings, closed=True, caps='', sharp=False, inside=False, flip=False, _check=True, both=False, c=None, crease=.5, out=None):
        """Skin stretched over a stack of rings with equal point counts. caps 'a' and 'b' close the ends."""
        G = np.asarray(rings, float)
        if closed: G = np.concatenate([G, G[:, :1]], 1)
        r, k, _ = G.shape
        ctr = G.mean(1)
        if _check:
            v = G.reshape(-1, 3); t = gridtri(r, k); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            o = v[t].mean(1) - ctr.mean(0) if out is None else np.asarray(out, float)
            flip = ((f * o).sum() < 0) != inside
        du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
        dv = np.concatenate([np.zeros((1, k)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
        uv = np.stack([du, dv], -1) + s._off()
        # split at creases between rings
        seg = nrm(np.diff(G, axis=0)); cuts = [0]
        for i in range(1, r - 1):
            if sharp or (seg[i - 1] * seg[i]).sum(1).mean() < crease: cuts.append(i)
        cuts.append(r - 1)
        for a, b in zip(cuts, cuts[1:]):
            g = G[a:b + 1]; v = g.reshape(-1, 3); t = gridtri(b - a + 1, k)
            if flip: t = t[:, ::-1]
            if sharp and k <= 9:
                for j in range(k - 1):
                    q = g[:, j:j + 2].reshape(-1, 3); tt = gridtri(b - a + 1, 2)
                    s.add(q, tt[:, ::-1] if flip else tt, None, uv[a:b + 1, j:j + 2], e=None)
                continue
            n = vnormals(v, t)
            if closed:
                N = n.reshape(-1, k, 3); m_ = nrm(N[:, 0] + N[:, -1]); N[:, 0] = N[:, -1] = m_; n = N.reshape(-1, 3)
            col = None if c is None else np.asarray(c)[a:b + 1]
            s.add(v, t, n, uv[a:b + 1], col, lim=.01)
            if both: s.add(v, t[:, ::-1], -n, uv[a:b + 1], col, lim=.01)
        for key, i, j in (('a', 0, 1), ('b', r - 1, r - 2)):
            if key in caps:
                ring = G[i, :-1] if closed else G[i]
                o = ctr[i] - ctr[j]
                if np.linalg.norm(o) < 1e-9: o = ctr[i] - ctr.mean(0)
                s.poly(ring, o)

    def stack(s, outline, levels, x=0, z=0, **k):
        """Lofts a plan outline (x, z) through levels [(y, scale) or (y, sx, sz) or (y, sx, sz, dx, dz)]."""
        o = np.asarray(outline, float); R = []
        for L in levels:
            y = L[0]; sx = L[1]; sz = L[2] if len(L) > 2 else sx; dx, dz = (L[3], L[4]) if len(L) > 4 else (0, 0)
            R.append(np.c_[x + dx + o[:, 0] * sx, np.full(len(o), y), z + dz + o[:, 1] * sz])
        s.loft(R, **k)

    def blob(s, x, y, z, w, h, d, sq=.6, wob=.05, seg=16, seed=None, ry=0, rx=0, rz=0):
        """A soft lump: sq near 1 is an ellipsoid, near .3 a rounded block."""
        seed = s.rng.randrange(999) if seed is None else seed
        seg = s.n(seg, 8); a, b = np.meshgrid(np.linspace(0, TAU, seg + 1), np.linspace(-H, H, seg // 2 + 1))
        q = lambda t: np.sign(t) * np.abs(t) ** sq
        X, Y, Z = q(np.cos(b)) * q(np.cos(a)), q(np.sin(b)), q(np.cos(b)) * q(np.sin(a))
        f = rumple(X * .4 + Y * .3, Z * .4 - Y * .2, seed, 1.3) if wob else 0 * X; k = 1 + wob * f
        with s.at(x, y, z, ry=ry, rx=rx, rz=rz):
            s.grid(np.stack([X * w / 2 * k, Y * h / 2 * k, Z * d / 2 * k], -1), lambda c: c, c=np.clip(.95 + .12 * f, .7, 1.15), closed=True)

    def pillow(s, x, y, z, w, h, d, rx=0, ry=0, rz=0, n=10):
        n = s.n(n, 4); u, v = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, max(5, int(n * .75) + 1)))
        puff = (np.clip(1 - u ** 2, 0, 1) * np.clip(1 - v ** 2, 0, 1)) ** .5
        X = u * w / 2 * (1 - .08 * np.abs(v) ** 4); Z = v * d / 2 * (1 - .1 * np.abs(u) ** 4)
        f = rumple(X * 3, Z * 3, s.rng.randrange(999)) * puff
        with s.at(x, y, z, ry=ry, rx=rx, rz=rz):
            for sg in (1, -1): s.grid(np.stack([X, sg * (h / 2 * puff + h * .06 * f), Z], -1), (0, sg, 0), c=.82 + .18 * puff + .08 * f)

    def drape(s, x0, x1, z0, z1, y, drop=.2, sides='lrfb', fold=.015, n=None, amp=.006, tile=None, both=False, r=.03):
        """Cloth laid over a rectangle and hanging down the named sides."""
        dl, dr, df, db = (drop if c in sides else 0 for c in 'lrfb')
        W, D = x1 - x0 + dl + dr, z1 - z0 + df + db
        nu = n or int(np.clip(W / .07, 6, 28)); nv = int(np.clip(nu * D / W, 4, 28)); nu, nv = s.n(nu, 4), s.n(nv, 4)
        def axis(a, b, da, db_, k):
            return np.unique(np.r_[np.linspace(a - da, b + db_, k + 1), [a - r, a, b, b + r] if da or db_ else []])
        U, W_ = np.meshgrid(np.clip(axis(x0, x1, dl, dr, nu), x0 - dl, x1 + dr), np.clip(axis(z0, z1, db, df, nv), z0 - db, z1 + df))
        ox = np.where(U < x0, U - x0, np.where(U > x1, U - x1, 0)); oz = np.where(W_ < z0, W_ - z0, np.where(W_ > z1, W_ - z1, 0))
        o = np.hypot(ox, oz); seed = s.rng.randrange(999)
        f = rumple(U, W_, seed); hang = np.sin((U + W_) * 22 + seed + 2 * np.sin((U - W_) * 5)) * np.clip(o / max(drop, 1e-3), 0, 1)
        out = np.minimum(o, r) * .8 + np.maximum(o - r, 0) * .06 + hang * fold
        k = out / np.maximum(o, 1e-9)
        X = np.clip(U, x0, x1) + ox * k; Z = np.clip(W_, z0, z1) + oz * k
        Y = y - o + amp * f * (o == 0)
        ctr = V((x0 + x1) / 2, y - 1, (z0 + z1) / 2)
        s.grid(np.stack([X, Y, Z], -1), lambda c: c - ctr, uv=None if tile else np.stack([U, W_], -1), tile=tile, c=.93 + .07 * f + .06 * hang, both=both)

    def curtain(s, x0, x1, y0, y1, z, folds=8, depth=.04, gather=0., both=True, tie=None):
        """Hanging cloth with vertical folds. gather > 0 draws the hem toward x0 (or x1 when negative)."""
        nu = s.n(folds * 4, folds * 2); nv = s.n(6, 2); seed = s.rng.uniform(0, 6)
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
        w = x1 - x0; k = np.ones_like(v)
        if tie is not None: k = 1 - abs(gather) * np.exp(-((v - tie) / .28) ** 2) - abs(gather) * .5 * (v < tie) * (1 - np.exp(-((v - tie) / .28) ** 2))
        elif gather: k = 1 - abs(gather) * (1 - v)
        X = x0 + u * w * k if gather >= 0 else x1 - (1 - u) * w * k
        ph = u * folds * TAU + .6 * np.sin(v * 3 + seed + u * 5)
        amp = depth * (.6 + .4 * (1 - v)) * (1 + .3 * np.sin(u * 13 + seed)) / np.sqrt(k)
        Z = z + amp * np.sin(ph)
        s.grid(np.stack([X, y0 + (y1 - y0) * v, Z], -1), (0, 0, 1), c=.85 + .15 * np.sin(ph), both=both)

    # ---- pictures from the atlas
    def pic(s, tile, x, y, z, w, h, f='f', surf='print', sub=(0, 0, 1, 1), c=None, rot=0, both=False, lift=.0008):
        """A picture centred at x, y, z looking out of side f."""
        u0, v0, u1, v1 = arect(tile, sub)
        with s.use(surf, c), s.at(x, y, z, R=FACES[f] @ rotZ(rot * H)):
            uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            if rot % 2: w, h = h, w
            q = [(-w / 2, -h / 2, lift), (w / 2, -h / 2, lift), (w / 2, h / 2, lift), (-w / 2, h / 2, lift)]
            s.quad(*q, uv=uv, edges=False, sub=0, lim=.02)
            if both: s.quad(q[1], q[0], q[3], q[2], uv=[uv[0], uv[1], uv[2], uv[3]], edges=False, sub=0)

    def disc(s, tile, x, y, z, r, f='f', surf='gloss', seg=24, ry=None, c=None, lift=.0008):
        u0, v0, u1, v1 = arect(tile); ry = ry or r; seg = s.n(seg, 10)
        a = np.linspace(0, TAU, seg + 1)[:-1]; ca, sa = np.cos(a), np.sin(a)
        with s.use(surf, c), s.at(x, y, z, R=FACES[f]):
            v = np.vstack([[0, 0, lift], np.c_[ca * r, sa * ry, np.full(seg, lift)]])
            uv = np.vstack([[(u0 + u1) / 2, (v0 + v1) / 2], np.c_[(u0 + u1) / 2 + ca * (u1 - u0) / 2, (v0 + v1) / 2 + sa * (v1 - v0) / 2]])
            s.add(v, [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)], (0, 0, 1), uv, lim=.01)

    def wrap(s, tile, x, y, z, r, h, a0=-1.2, a1=1.2, surf='print', seg=10, r2=None, sub=(0, 0, 1, 1)):
        """A label wrapped round an upright cylinder, centred on +Z."""
        u0, v0, u1, v1 = arect(tile, sub); r2 = r if r2 is None else r2
        a = np.linspace(a0, a1, s.n(seg, 4) + 1)
        G = [[(x + rr * math.sin(q), yy, z + rr * math.cos(q)) for q in a] for rr, yy in ((r, y), (r2, y + h))]
        with s.use(surf): s.grid(G, lambda c: c - [x, y + h / 2, z], tile=(u0, v0, u1, v1))

    def sheet(s, tile, x, y, z, w, d, ry=0, curl=.004, surf='print', back='paper', sub=(0, 0, 1, 1), c=None):
        """A loose sheet of paper lying flat, its top toward -Z."""
        with s.at(x, y, z, ry=ry):
            k = 4 if s.hi and curl else 1
            u, v = np.meshgrid(np.linspace(0, 1, k + 1), np.linspace(0, 1, k + 1)); ph = s.rng.uniform(0, 6)
            Y = curl * (np.sin(u * 3 + ph) * .5 + .5 + (np.abs(u - .5) * 2) ** 3 * np.sin(v * 4 + ph) ** 2) + .0006
            G = np.stack([(u - .5) * w, Y, (.5 - v) * d], -1)
            with s.use(surf, c): s.grid(G, (0, 1, 0), tile=arect(tile, sub))
            if back:
                with s.use(back): s.grid(G - [0, .0004, 0], (0, -1, 0))

    def shape(s, tile, pts, z=0, surf='print', box=None, c=None):
        """A picture cut to an outline in XY, facing +Z."""
        p = np.asarray(pts, float)
        if area(p) < 0: p = p[::-1]
        x0, y0, x1, y1 = box or (*p.min(0), *p.max(0)); u0, v0, u1, v1 = arect(tile)
        uv = np.c_[u0 + (p[:, 0] - x0) / (x1 - x0) * (u1 - u0), v0 + (p[:, 1] - y0) / (y1 - y0) * (v1 - v0)]
        with s.use(surf, c): s.add(np.c_[p, np.full(len(p), z)], triangulate(p), (0, 0, 1), uv, lim=.004)

    def skin(s, rings, caps='ab'):
        """A faceted solid through a stack of rings, each side strip shaded flat."""
        G = np.asarray(rings, float); r, k, _ = G.shape; ctr = G.mean(1)
        for j in range(k):
            q = G[:, [j, (j + 1) % k]]; v = q.reshape(-1, 3); t = gridtri(r, 2)
            f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            o = v[t].mean(1) - ctr[t.min(1) // 2]
            if (f * o).sum() < 0: t = t[:, ::-1]
            L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ctr, axis=0), axis=1))]; wd = np.linalg.norm(q[:, 1] - q[:, 0], axis=1)
            s.add(v, t, None, np.stack([np.c_[L, L], np.c_[L * 0, wd]], -1), lim=.003)
        if 'a' in caps: s.poly(G[0], ctr[0] - ctr[1])
        if 'b' in caps: s.poly(G[-1], ctr[-1] - ctr[-2])

    def blade(s, secs):
        """A blade along Z. secs: [(z, y_lo, y_hi, half_thickness[, ridge 0..1]), ...]."""
        s.skin([[(0, a, z), (t, a + (b - a) * (k[0] if k else .5), z), (0, b, z), (-t, a + (b - a) * (k[0] if k else .5), z)] for z, a, b, t, *k in secs], 'a')

    def heap(s, x, z, w, d, h, n=16, seed=None, k=1.5, rough=.35, y=0, ry=0, tile=None):
        """A soft mound of cloth or debris lying on the floor."""
        seed = s.rng.randrange(999) if seed is None else seed; n = s.n(n, 6)
        u, v = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1))
        r = np.hypot(u, v); a = np.arctan2(v, u)
        edge = 1 + .12 * np.sin(a * 3 + seed) + .07 * np.sin(a * 5 + seed * 2)
        # map the square grid onto a disc so that no skirt is left
        q = np.maximum(np.abs(u), np.abs(v)); sc = np.where(r > 1e-9, q / np.maximum(r, 1e-9), 0) * edge * .9
        X, Z = u * sc * w / 2, v * sc * d / 2
        f = rumple(X / max(w, .05) * .8, Z / max(w, .05) * .8, seed, k)
        R_ = np.random.default_rng(seed); lumps = sum(np.exp(-(((X / w - R_.uniform(-.25, .25)) ** 2 + (Z / d - R_.uniform(-.25, .25)) ** 2) / R_.uniform(.01, .04))) for _ in range(4))
        body = np.clip(1 - q ** 2.5, 0, 1) ** .7
        Y = y + .002 + h * body * np.clip((1 - rough) * .8 + rough * (.9 * np.minimum(lumps, 1.2) + .5 * (f + .4)), .1, 1.2)
        with s.at(x, 0, z, ry=ry): s.grid(np.stack([X, Y, Z], -1), (0, 1, 0), c=.8 + .25 * np.clip(Y / max(h, 1e-4), 0, 1), tile=tile)

    def rag(s, x, z, w, d, under, lift=.01, n=12, ry=0, seed=None, fold=.02, tile=None, both=False):
        """A loose rectangle of cloth thrown over whatever `under(x, z)` describes."""
        seed = s.rng.randrange(999) if seed is None else seed; nu = s.n(n, 5); nv = max(3, int(nu * d / w))
        u, v = np.meshgrid(np.linspace(-.5, .5, nu + 1), np.linspace(-.5, .5, nv + 1))
        f = rumple(u * w * 1.6 + seed, v * d * 1.6, seed, 1.1); g = np.sin(u * 14 + v * 5 + seed + 2 * np.sin(v * 6 + seed))
        lx, lz = u * w * (1 - .15 * np.abs(g)) * (1 - .25 * (2 * v) ** 4), v * d * (1 - .2 * (2 * u) ** 4)
        c, sn = math.cos(ry), math.sin(ry); X, Z = x + lx * c + lz * sn, z - lx * sn + lz * c
        Y = under(X, Z) + lift + fold * (.5 + .5 * g) * (.6 + .4 * np.sin(v * 4 + seed)) + fold * .5 * (f + .5)
        s.grid(np.stack([X, np.maximum(Y, .002), Z], -1), (0, 1, 0), c=.82 + .18 * (.5 + .5 * g), tile=tile, both=both)

    def coil(s, a, b, R, r, turns, seg=4, per=8, sag=0.):
        """A coiled cord or spring from a to b."""
        a, b = V(a), V(b); d = b - a; B = basis(d); n = int(turns * per)
        if s.lo: return s.rod(a, b, R * .7, 5, caps='')
        t = np.linspace(0, 1, n + 1); q = t * turns * TAU; e = np.minimum(1, np.minimum(t, 1 - t) * 12)
        P = a + t[:, None] * d + (np.cos(q)[:, None] * B[:, 0] + np.sin(q)[:, None] * B[:, 2]) * (R * e)[:, None]
        P[:, 1] -= sag * np.sin(t * PI); s.tube(P, r, seg, caps=False)

    def strap(s, path, w, t=.003, across=(1, 0, 0)):
        """A flat band along a path, `w` wide in the direction `across`."""
        P = np.asarray(path, float); T = nrm(np.gradient(P, axis=0)); N = nrm(np.cross(T, V(across))); X = np.cross(N, T)
        s.skin([[p + X[i] * w / 2 * a + N[i] * t / 2 * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for i, p in enumerate(P)])

    # ---- repetition
    def both(s):
        """`for _ in m.both():` builds the right half and then its mirror image."""
        for sx in (1, -1):
            with s.at(sc=(sx, 1, 1)): yield sx


def smoothn(v, t):
    """Normals shared across coincident vertices."""
    _, inv = np.unique(np.round(v * 20000).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel()
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros((inv.max() + 1, 3))
    for i in range(3): np.add.at(n, inv[t[:, i]], f)
    return nrm(n)[inv]


def simplify(p, tol):
    """Douglas-Peucker."""
    if len(p) < 3: return p
    a, b = p[0], p[-1]; d = b - a; L = np.linalg.norm(d)
    q = p - a; dist = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / L if L > 1e-9 else np.linalg.norm(q, axis=1)
    i = int(dist.argmax())
    if dist[i] <= tol: return np.array([a, b])
    return np.vstack([simplify(p[:i + 1], tol)[:-1], simplify(p[i:], tol)])


# ------------------------------------------------------------------ registry
LIB = {}


def prop(name=None, v=('plain',), **kw):
    """Registers a model. v lists its variants; the first is the default."""
    def deco(fn):
        LIB[name or fn.__name__] = dict(fn=fn, v=list(v), **kw); return fn
    return deco


PPG = ('plain', 'poor', 'grand')
