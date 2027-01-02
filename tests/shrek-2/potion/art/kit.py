"""Modelling kit for act 2. Runs inside Blender (bmesh, mathutils BVH, noise).

Geometry is authored in game coordinates: metres, Y up, yaw 0 faces +Z, angles in degrees.
Each primitive becomes a chunk of triangles with normals, UVs (in texture tiles) and a tint.
finish() bakes ambient occlusion with ray casts and glb.py writes the result.
"""
import bpy, bmesh, math, json, os, random, sys
from math import sin, cos, pi, radians, sqrt, atan2, hypot
from contextlib import contextmanager
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from mats import MATS

V = Vector
LEAF = json.load(open(os.path.join(HERE, 'leaves.json')))
LEAF2 = json.load(open(os.path.join(HERE, 'leaves2.json'))) if os.path.exists(os.path.join(HERE, 'leaves2.json')) else {}
DECO2 = json.load(open(os.path.join(HERE, 'deco2.json'))) if os.path.exists(os.path.join(HERE, 'deco2.json')) else {}
DECO3 = json.load(open(os.path.join(HERE, 'deco3.json'))) if os.path.exists(os.path.join(HERE, 'deco3.json')) else {}
DECO = json.load(open(os.path.join(HERE, 'deco.json'))) if os.path.exists(os.path.join(HERE, 'deco.json')) else {}


def atlas(name):
    """-> (uv rect, material) of a decoration in any of the atlases."""
    if name in DECO: return DECO[name], 'deco'
    if name in DECO2: return DECO2[name], 'deco2'
    return DECO3[name], 'deco3'


def atlas_mat(name, mat='deco'):
    a = atlas(name)[1]
    return mat.replace('deco', a) if mat in ('deco', 'decolit') else mat


def lin(c):
    if c is None: return (1.0, 1.0, 1.0)
    if isinstance(c, (int, float)): return (c, c, c)
    if isinstance(c, str):
        c = c.lstrip('#'); return tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
    return tuple(c[:3])


class Col(tuple):
    """An absolute linear colour."""


def mixc(a, b, t):
    a, b = lin(a), lin(b); return Col(x + (y - x) * t for x, y in zip(a, b))


def mulc(a, k): return Col(x * k for x in lin(a))


def M(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    sc = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
    return Matrix.Translation((x, y, z)) @ Euler((radians(rx), radians(ry), radians(rz)), 'ZXY').to_matrix().to_4x4() @ sc


def look(a, b, up=(0, 1, 0)):
    """Matrix at a whose +Y runs toward b."""
    a, b = V(a), V(b); y = (b - a).normalized(); u = V(up)
    if abs(y.dot(u)) > .98: u = V((0, 0, 1)) if abs(y.z) < .9 else V((1, 0, 0))
    x = y.cross(u).normalized(); z = x.cross(y)
    m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = a; return m


def npm(m): return np.array(m, np.float64)


def nrm(a):
    l = np.linalg.norm(a, axis=-1, keepdims=True); return a / np.maximum(l, 1e-12)


def spline(pts, n=6, closed=False):
    P = [V(p) for p in pts]; out = []; L = len(P)
    rng_ = range(L) if closed else range(L - 1)
    g = (lambda i: P[i % L]) if closed else (lambda i: P[max(0, min(L - 1, i))])
    for i in rng_:
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * (b - c) + d - a) * t ** 3))
    if not closed: out.append(P[-1])
    return out


def arch_pts(r, h, kind='round', n=12):
    """Points of an arch springing at height h, from left (-r) to right (+r)."""
    if kind == 'round': return [(-r * cos(pi * i / n), h + r * sin(pi * i / n)) for i in range(n + 1)]
    if kind == 'flat': return [(-r, h), (r, h)]
    if kind == 'seg': return [(-r * cos(pi * i / n), h + r * 0.4 * sin(pi * i / n)) for i in range(n + 1)]
    if kind == 'ell': return [(-r * cos(pi * i / n), h + r * 0.65 * sin(pi * i / n)) for i in range(n + 1)]
    k = {'point': 1.7, 'tudor': 1.25, 'lancet': 2.2}.get(kind, 1.7)
    R = r * k; amax = math.acos((R - r) / R); m = max(2, n // 2)
    L = [(-r + R - R * cos(amax * i / m), h + R * sin(amax * i / m)) for i in range(m + 1)]
    return L + [(-px, py) for px, py in L[-2::-1]]


def circle(r, n=16, cx=0, cy=0, a0=0): return [(cx + r * cos(a0 + 2 * pi * i / n), cy + r * sin(a0 + 2 * pi * i / n)) for i in range(n)]


def rrect(w, h, r, n=3, cx=0, cy=0):
    out = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = radians(a0 + 90 * i / n); out.append((cx + sx * (w / 2 - r) + r * cos(a), cy + sy * (h / 2 - r) + r * sin(a)))
    return out


def opening(w, h, kind='round', n=12, y=0, x=0):
    """Outline of an arched opening (counter-clockwise)."""
    a = arch_pts(w / 2, h, kind, n)
    return [(x - w / 2, y), (x + w / 2, y)] + [(x + px, y + py) for px, py in a[::-1]]


class Chunk:
    __slots__ = ('P', 'N', 'UV', 'C', 'mat', 'flags')

    def __init__(s, P, N, UV, C, mat, flags=0):
        s.P, s.N, s.UV, s.C, s.mat, s.flags = P, N, UV, C, mat, flags


NO_AO, NO_OCC = 1, 2


class Mesh:
    """A builder. Chunks accumulate under the current transform, material and tint."""

    def __init__(s, name='mesh', ao=1.2, ground=0.0, seed=1, detail=1.0):
        s.name, s.ao, s.ground = name, ao, ground
        s.chunks = []; s.stack = [Matrix.Identity(4)]
        s.mat, s.tint = 'plaster', tuple(MATS['plaster']['base'])
        s.r = random.Random(seed); s.marks = {}; s.inst = []; s.lights = []; s.extra = {}
        s.bev = 0.02; s.wear = 1.0; s.jit = 0.0; s.flags = 0; s.detail = detail; s.seg = 0
        s.uvrot = False; s.parts = {}

    # ------------------------------------------------------------ state
    def use(s, mat, tint=None, absolute=False):
        """Select a material. '#rrggbb' (or absolute=True) is the wanted colour; numbers scale the default."""
        d = MATS[mat]; s.mat = mat
        if tint is not None and (absolute or isinstance(tint, (str, Col))):
            s.tint = tuple(a / b for a, b in zip(lin(tint), d['mean']))
        else:
            s.tint = tuple(a * b for a, b in zip(lin(tint), d['base']))
        return s

    def col(s, mat, c): return s.use(mat, c, True)

    def rel(s, c):
        """Multiplier that turns the current tint into colour c (for per-vertex colours)."""
        d = MATS[s.mat]; return tuple(a / m / max(t, 1e-4) for a, m, t in zip(lin(c), d['mean'], s.tint))

    @contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, m=None):
        s.stack.append(s.stack[-1] @ (m if m is not None else M(x, y, z, ry, rx, rz, sc)))
        try: yield s
        finally: s.stack.pop()

    @contextmanager
    def style(s, **k):
        old = {a: getattr(s, a) for a in k}
        for a, v in k.items(): setattr(s, a, v)
        try: yield s
        finally:
            for a, v in old.items(): setattr(s, a, v)

    def world(s, p): return s.stack[-1] @ V(p)

    def mark(s, k, x, y, z): s.marks[k] = [round(v, 3) for v in s.world((x, y, z))]

    def put(s, model, x=0, y=0, z=0, ry=0, sc=1, **k):
        """Record an instance of a kit model for the runtime."""
        p = s.world((x, y, z)); e = s.stack[-1].to_euler('YXZ')
        s.inst.append([model, round(p.x, 3), round(p.y, 3), round(p.z, 3), round(math.degrees(atan2(s.stack[-1][0][2], s.stack[-1][2][2])) + ry, 1), sc] + ([k] if k else []))

    def light(s, x, y, z, color='#ffc080', power=16, rng=12.0, **k):
        """A practical light for R.addLight. Extra keys (kind, flicker, target, ...) pass through."""
        p = s.world((x, y, z))
        if 'target' in k: k['target'] = [round(v, 2) for v in s.world(k['target'])]; k.setdefault('type', 'spot')
        s.lights.append(dict(pos=[round(v, 2) for v in p], color=color, intensity=power, range=rng, **k))

    def rec(s, key, **k):
        """Record anything else for the runtime (decals, volumes, water...). pos/to/normal are transformed."""
        for a in ('pos', 'to'):
            if a in k: k[a] = [round(v, 3) for v in s.world(k[a])]
        for a in ('normal', 'dir'):
            if a in k: k[a] = [round(v, 3) for v in (s.stack[-1].to_3x3() @ V(k[a])).normalized()]
        s.extra.setdefault(key, []).append(k)

    def stain(s, kind, x, y, z, size=1.5, normal=(0, 1, 0), **k): s.rec('decals', kind=kind, pos=(x, y, z), size=size, normal=normal, **k)

    # ------------------------------------------------------------ core emit
    def emit(s, P, N, UV=None, C=None, xf=None, grain=None, mat=None):
        """P, N: (T,3,3) local. UV (T,3,2) in tiles or None for box projection. C (T,3,3) multiplier."""
        P = np.asarray(P, np.float64).reshape(-1, 3, 3)
        if not len(P): return
        N = np.asarray(N, np.float64).reshape(-1, 3, 3)
        mat = mat or s.mat; d = MATS[mat]
        T = s.stack[-1] if xf is None else s.stack[-1] @ xf
        A = npm(T); R3 = A[:3, :3]
        if UV is None:
            UV = s.project(P, N, d, grain, A)
        else:
            UV = np.asarray(UV, np.float64).reshape(-1, 3, 2)
        W = P @ R3.T + A[:3, 3]
        try: Ni = np.linalg.inv(R3)
        except np.linalg.LinAlgError: Ni = R3.T
        WN = nrm(N @ Ni)
        base = np.array(s.tint)
        if s.jit: base = base * (1 + s.r.uniform(-s.jit, s.jit))
        col = np.broadcast_to(base, P.shape).copy() if C is None else np.asarray(C, np.float64).reshape(-1, 3, 3) * base
        if np.linalg.det(R3) < 0:
            W, WN, UV, col = W[:, ::-1], WN[:, ::-1], UV[:, ::-1], col[:, ::-1]
        ch = Chunk(W, WN, UV, col, mat, s.flags); s.chunks.append(ch); return ch

    def project(s, P, N, d, grain, A):
        sc = d.get('scale', 2.0)
        if d.get('atlas') or d.get('x') in ('glow', 'lamp', 'glass', 'potion'): return np.zeros(P.shape[:2] + (2,))
        fn = nrm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]))
        # use smooth normal average to choose axis on curved things, face normal otherwise
        ax = np.abs(fn).argmax(1)
        lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); ext = hi - lo
        UV = np.zeros(P.shape[:2] + (2,))
        world = d.get('world', False) and grain is None
        Q = P @ A[:3, :3].T + A[:3, 3] if world else P
        if world:
            fn = nrm(fn @ A[:3, :3].T); ax = np.abs(fn).argmax(1)
        long_ = int(np.argmax(ext)) if grain is None else grain
        for a in range(3):
            m = ax == a
            if not m.any(): continue
            q = Q[m]; sg = np.sign(fn[m][:, a] + 1e-9)[:, None]
            if a == 0: u, v, ua, va = -q[..., 2] * sg, q[..., 1], 2, 1
            elif a == 1: u, v, ua, va = q[..., 0], -q[..., 2] * sg, 0, 2
            else: u, v, ua, va = q[..., 0] * sg, q[..., 1], 0, 1
            if (d.get('grain') and ua == long_) != s.uvrot: u, v = v, -u
            UV[m] = np.stack([u, v], -1)
        UV /= sc
        if not world and d.get('shift', True): UV = UV + np.array([s.r.randrange(8), s.r.randrange(8)]) / 8
        return UV

    def tris(s, verts, faces, smooth=False, uvs=None, cols=None, xf=None, sharp=50, grain=None, vn=None):
        """Indexed polygons -> chunk."""
        Vt = np.asarray(verts, np.float64).reshape(-1, 3)
        T = []
        for f in faces:
            for i in range(1, len(f) - 1): T.append((f[0], f[i], f[i + 1]))
        if not T: return
        T = np.array(T, np.int64); P = Vt[T]
        fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
        keep = np.linalg.norm(fn, axis=1) > 1e-12
        T, P, fn = T[keep], P[keep], fn[keep]
        if not len(T): return
        if vn is not None: N = np.asarray(vn, np.float64)[T]
        elif smooth: N = smooth_normals(Vt, T, fn, sharp)
        else: N = np.repeat(nrm(fn)[:, None], 3, 1)
        UV = None if uvs is None else np.asarray(uvs, np.float64)[T]
        C = None if cols is None else np.asarray(cols, np.float64)[T]
        return s.emit(P, N, UV, C, xf, grain)

    def from_bm(s, bm, smooth=False, xf=None, sharp=50, grain=None):
        bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='BEAUTY', ngon_method='BEAUTY')
        bm.verts.index_update()
        verts = [v.co[:] for v in bm.verts]; faces = [[v.index for v in f.verts] for f in bm.faces]
        bm.free(); return s.tris(verts, faces, smooth, xf=xf, sharp=sharp, grain=grain)

    # ------------------------------------------------------------ primitives
    def box(s, x, y, z, w, h, d, bev=None, ry=0, rx=0, rz=0, taper=1.0, seg=None, skip='', grain=None, m=None):
        """Box centred on x,z standing on y. skip: faces to omit among 'xXyYzZ'."""
        b = s.bev if bev is None else bev
        b = min(b, w * .3, h * .3, d * .3)
        if (max(w, h, d) < .15 or sorted((w, h, d))[1] < .07) and bev is None: b = 0
        P, N, C = bevel_box(w, h, d, b, s.wear * .5, s.seg if seg is None else seg, skip)
        if taper != 1.0:
            tx, tz = taper if isinstance(taper, tuple) else (taper, taper)
            k = P[..., 1] / h; P = P.copy(); P[..., 0] *= 1 + (tx - 1) * k; P[..., 2] *= 1 + (tz - 1) * k
        return s.emit(P, N, None, C, m if m is not None else M(x, y, z, ry, rx, rz), grain)

    def cbox(s, x, y, z, w, h, d, **k):
        """Box centred on x,y,z."""
        ry, rx, rz = k.pop('ry', 0), k.pop('rx', 0), k.pop('rz', 0)
        return s.box(0, 0, 0, w, h, d, m=M(x, y, z, ry, rx, rz) @ Matrix.Translation((0, -h / 2, 0)), **k)

    def span(s, x0, y0, z0, x1, y1, z1, **k):
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
        return s.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, **k)

    def beam(s, a, b, w, h=None, bev=None, up=(0, 1, 0), ext=0.0, **k):
        a, b = V(a), V(b); d = (b - a); L = d.length
        if L < 1e-6: return
        d = d / L; a = a - d * ext
        return s.box(0, 0, 0, w, L + 2 * ext, h or w, bev=bev, m=look(a, b, up), grain=1, **k)

    def lathe(s, prof, x=0, y=0, z=0, n=16, a0=0, a1=360, rx=0, ry=0, rz=0, sc=1, sharp=50, smooth=True, cols=None, m=None, wob=0, phase=0, uvfix=None):
        """Revolve [(r, y)...] listed bottom to top on the outside."""
        prof = [tuple(p) for p in prof]
        full = abs(a1 - a0) >= 359.9
        n = max(3, int(round(n * (s.detail if n > 8 else 1))))
        K = n + 1; ang = np.radians(a0 + phase + (a1 - a0) * np.arange(K) / n)
        pr = np.array(prof, np.float64)
        R, Y = pr[:, 0:1], pr[:, 1:2]
        G = np.stack([R * np.sin(ang), np.broadcast_to(Y, (len(pr), K)), R * np.cos(ang)], -1)
        if wob:
            o = s.r.uniform(0, 50)
            for i in range(len(pr)):
                for j in range(K):
                    q = G[i, j % n if full else j]; f = 1 + wob * noise.noise(V((q[0] * 1.3 + o, q[1] * 1.3, q[2] * 1.3)))
                    G[i, j, 0] *= f; G[i, j, 2] *= f
        sc_ = MATS[s.mat].get('scale', 2.0)
        seg = np.linalg.norm(np.diff(pr, axis=0), axis=1); vv = np.concatenate([[0], np.cumsum(seg)])
        circ = max(pr[:, 0].max(), 1e-3) * radians(a1 - a0) / sc_
        if full and circ > .7: circ = max(1, round(circ))
        U, Vv = np.meshgrid(np.arange(K) / n * circ, vv / sc_ + s.r.randrange(4) / 4)
        UV = np.stack([U, Vv], -1)
        if uvfix: u0, v0, u1, v1 = uvfix; UV = np.stack([u0 + (u1 - u0) * U / circ, v0 + (v1 - v0) * (Vv - Vv[0, 0]) / max(vv[-1] / sc_, 1e-6)], -1)
        Cc = None if cols is None else np.broadcast_to(np.array([lin(c) for c in cols])[:, None], G.shape)
        return s.grid(G, UV, Cc, xf=m if m is not None else M(x, y, z, ry, rx, rz, sc), sharp=sharp, smooth=smooth, wrap=full)

    def cyl(s, x, y, z, r, h, n=16, r2=None, bev=None, cap=True, **k):
        r2 = r if r2 is None else r2
        b = min(s.bev if bev is None else bev, r * .3, h * .3)
        if r < .05 and bev is None: b = 0
        if b > 0 and r2 > b * 1.5:
            prof = ([(0, 0)] if cap else []) + [(r - b, 0), (r, b), (r2, h - b), (r2 - b, h)] + ([(0, h)] if cap else [])
        else:
            prof = ([(0, 0)] if cap else []) + [(r, 0), (r2, h)] + ([(0, h)] if cap and r2 > 0 else [])
        return s.lathe(prof, x, y, z, n, **k)

    def rod(s, a, b, r, n=8, r2=None, cap=True, **k):
        a, b = V(a), V(b); return s.cyl(0, 0, 0, r, (b - a).length, n, r2, bev=0, cap=cap, m=look(a, b), **k)

    def ball(s, x, y, z, r, n=12, sc=1, **k):
        q = max(4, n // 2)
        return s.lathe([(r * sin(pi * i / q), -r * cos(pi * i / q)) for i in range(q + 1)], x, y, z, n, sc=sc, sharp=80, **k)

    def torus(s, x, y, z, R, r, n=24, q=6, **k):
        return s.lathe([(R + r * cos(2 * pi * i / q - pi / 2), r * sin(2 * pi * i / q - pi / 2)) for i in range(q + 1)], x, y, z, n, sharp=100, **k)

    def grid(s, G, UV=None, C=None, xf=None, sharp=60, smooth=True, wrap=False, flip=False, vn=None, grain=None):
        """G[i][j]: rows i (up) and columns j (right) seen from the front."""
        G = np.asarray(G, np.float64); R, K = G.shape[:2]
        idx = np.arange(R * K).reshape(R, K)
        a, b, c, d = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
        T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
        if flip: T = T[:, ::-1]
        Vt = G.reshape(-1, 3); P = Vt[T]
        fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); keep = np.linalg.norm(fn, axis=1) > 1e-12
        T, P, fn = T[keep], P[keep], fn[keep]
        if not len(T): return
        if vn is not None: N = np.asarray(vn, np.float64).reshape(-1, 3)[T]
        elif smooth:
            weld = idx.copy()
            if wrap: weld[:, -1] = weld[:, 0]
            # weld collapsed rows (poles)
            span_ = np.ptp(G, axis=1).max(1)
            for i in np.where(span_ < 1e-7)[0]: weld[i] = idx[i, 0]
            N = smooth_normals(Vt, weld.ravel()[T], fn, sharp)
        else: N = np.repeat(nrm(fn)[:, None], 3, 1)
        return s.emit(P, N, None if UV is None else np.asarray(UV, np.float64).reshape(-1, 2)[T],
                      None if C is None else np.asarray(C, np.float64).reshape(-1, 3)[T], xf, grain)

    def tube(s, path, rad, n=8, cap=True, cols=None, twist=0, rough=0, flat=1.0, sharp=80):
        P = np.array([tuple(p) for p in path], np.float64); L = len(P)
        R = np.broadcast_to(np.asarray(rad, np.float64), (L,))
        t = nrm(np.gradient(P, axis=0))
        up = np.array([0, 1, 0.]) if abs(t[0, 1]) < .9 else np.array([1, 0, 0.])
        nn = nrm(np.cross(t[0], up)); fr = []
        for i in range(L):
            nn = nrm(nn - t[i] * nn.dot(t[i])); fr.append(nn)
        fr = np.array(fr); bn = np.cross(t, fr)
        ang = 2 * pi * np.arange(n + 1) / n
        A = ang[None] + twist * np.arange(L)[:, None]
        rr = np.broadcast_to(R[:, None], A.shape).copy()
        if rough:
            o = s.r.uniform(0, 40)
            for i in range(L):
                for j in range(n):
                    q = P[i]; rr[i, j] *= 1 + rough * noise.noise(V((q[0] * .8 + cos(ang[j]) + o, q[1] * .8, q[2] * .8 + sin(ang[j]))))
                rr[i, n] = rr[i, 0]
        G = P[:, None] + (np.cos(A)[..., None] * fr[:, None] * flat + np.sin(A)[..., None] * bn[:, None]) * rr[..., None]
        sc_ = MATS[s.mat].get('scale', 2.0)
        vv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]) / sc_
        circ = 2 * pi * R.max() / sc_; circ = max(1, round(circ)) if circ > .6 else circ
        U, Vv = np.meshgrid(np.arange(n + 1) / n * circ, vv + s.r.randrange(4) / 4)
        Cc = None if cols is None else np.broadcast_to(np.array([lin(c) for c in cols])[:, None], G.shape)
        ch = s.grid(G, np.stack([U, Vv], -1), Cc, wrap=True, sharp=max(sharp, 400 / n + 20) if sharp >= 80 else sharp)
        if cap:
            for i, sg in ((0, -1), (L - 1, 1)):
                if R[i] < 1e-4: continue
                ring = G[i, :n]; tri = np.stack([np.broadcast_to(P[i], ring.shape), ring, np.roll(ring, -1, 0)], 1)
                if sg < 0: tri = tri[:, ::-1]
                s.emit(tri, np.broadcast_to(t[i] * sg, tri.shape))
        return ch

    def extrude(s, poly, depth, x=0, y=0, z=0, holes=(), bev=0, ry=0, rx=0, rz=0, sc=1, m=None, back=True, smooth=False, grain=None):
        """Polygon in XY extruded along Z, centred on z."""
        xf = m if m is not None else M(x, y, z, ry, rx, rz, sc)
        loops = [ccw(poly)] + [ccw(h)[::-1] for h in holes]
        if bev > 0:
            bm = bmesh.new(); edges = []
            for L in loops:
                vs = [bm.verts.new((px, py, -depth / 2)) for px, py in L]
                edges += [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
            bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=True, edges=edges)
            for f in bm.faces:
                f.normal_update()
                if f.normal.z > 0: f.normal_flip()
            r = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
            bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > .7], offset=min(bev, depth * .4), segments=1, affect='EDGES', clamp_overlap=True)
            return s.from_bm(bm, smooth, xf, grain=grain)
        flat = [p for L in loops for p in L]
        tri = tessellate_polygon([[V((px, py, 0)) for px, py in L] for L in loops])
        F = np.array(flat); tri = np.array(tri, np.int64).reshape(-1, 3)
        q = F[tri]; cr = (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])
        tri = np.where((cr < 0)[:, None], tri[:, ::-1], tri)
        zf, zb = depth / 2, -depth / 2
        front = np.concatenate([F[tri], np.full(tri.shape + (1,), zf)], -1)
        Ps = [front]; Ns = [np.broadcast_to([0, 0, 1.], front.shape)]
        if back:
            bk = np.concatenate([F[tri[:, ::-1]], np.full(tri.shape + (1,), zb)], -1); Ps.append(bk); Ns.append(np.broadcast_to([0, 0, -1.], bk.shape))
        s.emit(np.concatenate(Ps), np.concatenate(Ns), xf=xf, grain=grain)
        for L in loops:
            A = np.array(L + [L[0]]); G = np.stack([np.column_stack([A, np.full(len(A), zz)]) for zz in (zb, zf)])
            s.grid(G, xf=xf, sharp=40, grain=grain)

    def slab(s, poly, h, x=0, y=0, z=0, holes=(), **k):
        """Polygon given in (x, z) extruded upward from y."""
        return s.extrude([(px, -pz) for px, pz in poly], h, holes=[[(px, -pz) for px, pz in hh] for hh in holes],
                         m=M(x, y + h / 2, z, k.pop('ry', 0)) @ M(rx=-90), **k)

    def sweep(s, prof, path, closed=False, up=(0, 1, 0), cap=True, sharp=40, scale=None):
        """Sweep a 2D profile [(side, up)...] along a path. Profile counter-clockwise seen looking back along the path."""
        P = np.array([tuple(p) for p in path], np.float64)
        if closed: P = np.vstack([P, P[:1]])
        L = len(P); pr = np.array(prof, np.float64)
        seg = nrm(np.diff(P, axis=0)); t = np.zeros_like(P); t[1:-1] = nrm(seg[:-1] + seg[1:]); t[0], t[-1] = seg[0], seg[-1]
        if closed: t[0] = t[-1] = nrm(seg[0] + seg[-1])
        U = np.array(up, np.float64); side = nrm(np.cross(t, U)); upv = np.cross(side, t)
        mit = np.ones(L)
        for i in range(L):
            ref = seg[min(i, L - 2)]; mit[i] = 1 / max(.5, t[i].dot(ref))
        K = len(pr); Q = np.vstack([pr, pr[:1]])
        G = np.zeros((L, K + 1, 3))
        for i in range(L):
            k = 1 if scale is None else scale[i]
            G[i] = P[i] + side[i] * (Q[:, :1] * mit[i] * k) + upv[i] * (Q[:, 1:] * k)
        sc_ = MATS[s.mat].get('scale', 2.0)
        uu = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]) / sc_
        vv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]) / sc_
        UV = np.stack(np.meshgrid(uu, vv), -1)
        # orientation check
        area = 0.5 * np.sum(pr[:, 0] * np.roll(pr[:, 1], -1) - np.roll(pr[:, 0], -1) * pr[:, 1])
        # side x up = -t  => counter-clockwise profile seen from ahead... determine empirically
        c = G[0, :-1].mean(0); e = np.cross(G[0, 1] - G[0, 0], G[1, 1] - G[0, 1])
        flip = area > 0
        s.grid(G, UV, sharp=sharp, wrap=True, flip=flip)
        if cap and not closed:
            tri = np.array(tessellate_polygon([[V((a, b, 0)) for a, b in pr]]), np.int64).reshape(-1, 3)
            for i, sg in ((0, -1), (L - 1, 1)):
                T3 = G[i][tri]; fn = np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0]); want = t[i] * sg
                T3 = np.where((fn @ want < 0)[:, None, None], T3[:, ::-1], T3)
                s.emit(T3, np.broadcast_to(want, T3.shape))

    def quad(s, x, y, z, w, h, uv=(0, 0, 1, 1), ry=0, rx=0, rz=0, two=False, base=False, m=None, c=None):
        """Textured card centred at x,y,z facing +Z. uv may be an atlas name."""
        if isinstance(uv, str): uv = DECO.get(uv) or DECO2.get(uv) or DECO3.get(uv) or LEAF[uv]
        u0, v0, u1, v1 = uv; o = h / 2 if base else 0
        vs = [(-w / 2, o - h / 2, 0), (w / 2, o - h / 2, 0), (w / 2, o + h / 2, 0), (-w / 2, o + h / 2, 0)]
        uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        f = [(0, 1, 2, 3)] + ([(3, 2, 1, 0)] if two else [])
        return s.tris(vs, f, uvs=uvs, xf=m if m is not None else M(x, y, z, ry, rx, rz), cols=None if c is None else [lin(c)] * 4)

    def decal(s, name, x, y, z, w, h=None, **k):
        uv = atlas(name)[0]; asp = (uv[3] - uv[1]) / (uv[2] - uv[0])
        mat = atlas_mat(name, k.pop('mat', 'deco'))
        old = s.mat, s.tint; s.use(mat, k.pop('tint', None))
        s.quad(x, y, z, w, h or w * asp, uv, **k); s.mat, s.tint = old

    def card(s, c, ax, ay, uv, center=None, shade=1.0, bend=0.0, n=1, shade0=None, nfix=None):
        """Foliage card. c centre, ax half-width vector, ay half-height vector. Normals radiate from center."""
        if isinstance(uv, str): uv = (LEAF2 if s.mat == 'leaf2' else LEAF)[uv]
        c, ax, ay = V(c), V(ax), V(ay); u0, v0, u1, v1 = uv
        fn = ax.cross(ay).normalized(); G, UV, C, VN = [], [], [], []
        s0 = shade if shade0 is None else shade0
        for i in range(n + 1):
            t = i / n; row, ru, rc, rn = [], [], [], []
            for j in (0, 1):
                p = c + ax * (j * 2 - 1) + ay * (t * 2 - 1) + fn * (bend * (t * t) * ay.length)
                row.append(p[:]); ru.append((u0 + (u1 - u0) * j, v0 + (v1 - v0) * t)); k = s0 + (shade - s0) * t; rc.append((k, k, k))
                rn.append((V(nfix) if nfix is not None else ((p - V(center)).normalized() if center is not None else fn))[:])
            G.append(row); UV.append(ru); C.append(rc); VN.append(rn)
        return s.grid(G, UV, C, vn=VN)

    def rock(s, x, y, z, r, sc=(1, 1, 1), sub=3, amp=.28, seed=None, ry=0, flat=None, top=None, cuts=5, moss=0.0):
        seed = s.r.uniform(0, 100) if seed is None else seed
        rr = random.Random(seed)
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub + 1, radius=1)
        o = V((seed * 7.1 % 50, seed * 3.3 % 50, seed * 1.7 % 50))
        planes = [(V((rr.uniform(-1, 1), rr.uniform(-.3, 1), rr.uniform(-1, 1))).normalized(), rr.uniform(.62, .85)) for _ in range(cuts)]
        for v in bm.verts:
            d = v.co.normalized(); k = 1 + amp * noise.fractal(d * 1.1 + o, .7, 2.1, 3)
            p = d * k
            for pn, pd in planes:
                e = p.dot(pn) - pd
                if e > 0: p = p - pn * e * .85
            p = p + d * amp * .12 * noise.noise(d * 4 + o)
            q = V((p.x * sc[0], p.y * sc[1], p.z * sc[2])) * r
            if flat is not None and q.y < flat: q.y = flat + (q.y - flat) * .1
            if top is not None and q.y > top: q.y = top + (q.y - top) * .15
            v.co = q
        return s.from_bm(bm, True, M(x, y, z, ry), sharp=55)

    def blob(s, x, y, z, r, sc=(1, 1, 1), sub=2, amp=.2, freq=1.5, seed=None, ry=0, flat=None):
        seed = s.r.uniform(0, 100) if seed is None else seed
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub + 1, radius=1); o = V((seed, seed * .7, seed * .3))
        for v in bm.verts:
            d = v.co.normalized(); k = 1 + amp * noise.fractal(d * freq + o, .8, 2, 2)
            q = V((d.x * sc[0], d.y * sc[1], d.z * sc[2])) * r * k
            if flat is not None and q.y < flat: q.y = flat
            v.co = q
        return s.from_bm(bm, True, M(x, y, z, ry), sharp=90)

    def cushion(s, x, y, z, w, h, d, puff=.25, n=4, **k):
        """Soft rounded box standing on y."""
        e = max(.08, min(.9, 1 - puff * 2.5))
        def f(a, b):
            ca, sa, cb, sb = cos(a), sin(a), cos(b), sin(b)
            sg = lambda v, p: math.copysign(abs(v) ** p, v)
            return (w / 2 * sg(cb, e) * sg(sa, e), h / 2 + h / 2 * sg(sb, e), d / 2 * sg(cb, e) * sg(ca, e))
        K, R = n * 4, n * 2
        G = [[f(2 * pi * j / K, -pi / 2 + pi * i / R) for j in range(K + 1)] for i in range(R + 1)]
        return s.grid(G, xf=M(x, y, z, k.get('ry', 0), k.get('rx', 0), k.get('rz', 0)), wrap=True, sharp=90)

    def drape(s, x, y, z, w, h, folds=6, depth=.08, ry=0, tie=None, flare=0.0, rows=6, two=True, gather=0.0):
        """Hanging cloth from y down to y-h, spanning w along X. tie=(t, squeeze, side)."""
        K = folds * 3; G = []; UV = []; C = []; sc_ = MATS[s.mat].get('scale', 1)
        ph = s.r.uniform(0, 6)
        for i in range(rows + 1):
            t = 1 - i / rows; sq = 1 + flare * t; off = 0
            if tie:
                tt, k, side = tie; f = math.exp(-((t - tt) / .28) ** 2) if t < tt else max(0, 1 - (t - tt) / .9) * .8 + .2
                f = (t / tt) ** 1.5 if t < tt else 1 - .45 * ((t - tt) / (1 - tt + 1e-6))
                sq = 1 - (1 - k) * f; off = side * (1 - sq) * w / 2
            row, ru, rc = [], [], []
            for j in range(K + 1):
                u = j / K; wv = sin(u * folds * 2 * pi + ph + t * .8)
                row.append(((u - .5) * w * sq + off, -t * h, wv * depth * (.6 + .6 * t) / max(sq, .5) ** .5))
                ru.append((u * w / sc_, -t * h / sc_)); k = .72 + .28 * (wv * .5 + .5); rc.append((k, k, k))
            G.append(row); UV.append(ru); C.append(rc)
        xf = M(x, y, z, ry)
        s.grid(G, UV, C, xf=xf, sharp=120)
        if two and not MATS[s.mat].get('p', {}).get('double'): s.grid(G, UV, C, xf=xf, sharp=120, flip=True)

    def merge(s, other, m=None, tint=None):
        T = s.stack[-1] @ (m or Matrix.Identity(4)); A = npm(T); R3 = A[:3, :3]; Ni = np.linalg.inv(R3)
        flip = np.linalg.det(R3) < 0
        for c in other.chunks:
            P = c.P @ R3.T + A[:3, 3]; N = nrm(c.N @ Ni); UV = c.UV; C = c.C if tint is None else c.C * np.array(lin(tint))
            if flip: P, N, UV, C = P[:, ::-1], N[:, ::-1], UV[:, ::-1], C[:, ::-1]
            s.chunks.append(Chunk(P, N, UV, C, c.mat, c.flags))

    def count(s): return sum(len(c.P) for c in s.chunks)

    def bounds(s):
        P = np.concatenate([c.P.reshape(-1, 3) for c in s.chunks]); return P.min(0), P.max(0)


def ccw(poly):
    p = [tuple(q[:2]) for q in poly]; out = []
    for q in p:
        if not out or hypot(q[0] - out[-1][0], q[1] - out[-1][1]) > 1e-6: out.append(q)
    if len(out) > 1 and hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 1e-6: out.pop()
    a = sum(out[i][0] * out[(i + 1) % len(out)][1] - out[(i + 1) % len(out)][0] * out[i][1] for i in range(len(out)))
    return out if a > 0 else out[::-1]


def smooth_normals(Vt, T, fn, sharp):
    """Per-corner normals averaged over faces within `sharp` degrees."""
    f = nrm(fn); nv = len(Vt)
    acc = np.zeros((nv, 3))
    for k in range(3): np.add.at(acc, T[:, k], fn)
    avg = nrm(acc)[T]
    lim = cos(radians(sharp))
    ok = (avg * f[:, None]).sum(-1) > lim
    if ok.all(): return avg
    # Resolve hard corners exactly for the vertices involved.
    out = avg.copy()
    bad = np.unique(T[~ok])
    if len(bad) > 6000:
        out[~ok] = np.repeat(f[:, None], 3, 1)[~ok]; return out
    mask = np.zeros(nv, bool); mask[bad] = True
    ti, ci = np.where(mask[T]); order = np.argsort(T[ti, ci], kind='stable'); ti, ci = ti[order], ci[order]
    vid = T[ti, ci]; cuts = np.flatnonzero(np.diff(vid)) + 1
    for g in np.split(np.arange(len(ti)), cuts):
        a = ti[g]; F = f[a]; W = (F @ F.T) > lim
        out[a, ci[g]] = nrm(W @ fn[a])
    return out


_BOX = {}


def bevel_box(w, h, d, b, wear, seg, skip):
    key = (round(w, 4), round(h, 4), round(d, 4), round(b, 4), wear, seg, skip)
    if key in _BOX: return _BOX[key]
    H = np.array([w / 2, h / 2, d / 2]); P, N, C = [], [], []
    names = 'xXyYzZ'
    def quad(ps, ns, c=1.0):
        ps = np.array(ps, float); ns = np.array(ns, float)
        if np.cross(ps[1] - ps[0], ps[2] - ps[0]).dot(ns.sum(0)) < 0: ps, ns = ps[::-1], ns[::-1]
        for t in ((0, 1, 2), (0, 2, 3))[:len(ps) - 2]:
            P.append(ps[list(t)]); N.append(ns[list(t)]); C.append(np.full((3, 3), c))
    def steps(L):
        n = max(1, int(round(L / seg))) if seg else 1
        return np.linspace(-1, 1, n + 1)
    I = H - b
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        su, sv = steps(2 * I[u]), steps(2 * I[v])
        for sg in (-1, 1):
            if names[a * 2 + (sg > 0)] in skip: continue
            n = np.zeros(3); n[a] = sg
            def pt(i, j):
                p = np.zeros(3); p[a] = sg * H[a]; p[u] = su[i] * I[u]; p[v] = sv[j] * I[v]; return p
            for i in range(len(su) - 1):
                for j in range(len(sv) - 1): quad([pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], [n] * 4)
    if b > 0:
        wc = 1 + .28 * wear
        for a in range(3):  # edges running along a
            u, v = (a + 1) % 3, (a + 2) % 3; st = steps(2 * I[a])
            for su in (-1, 1):
                for sv in (-1, 1):
                    n1 = np.zeros(3); n1[u] = su; n2 = np.zeros(3); n2[v] = sv
                    for i in range(len(st) - 1):
                        def e(k, second):
                            p = np.zeros(3); p[a] = st[k] * I[a]
                            p[u] = su * (I[u] if second else H[u]); p[v] = sv * (H[v] if second else I[v]); return p
                        # normals lean outward from the faces so the chamfer reads as rounded
                        m1, m2 = nrm(n1 * 3 + n2), nrm(n2 * 3 + n1)
                        quad([e(i, 0), e(i + 1, 0), e(i + 1, 1), e(i, 1)], [m1, m1, m2, m2], wc)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    S = np.array([sx, sy, sz], float); ps = [S * (I + np.eye(3)[k] * b) for k in range(3)]
                    quad(ps, [nrm(S * (1 + np.eye(3)[k] * 2)) for k in range(3)], wc)
    P = np.array(P); P[..., 1] += h / 2
    _BOX[key] = (P, np.array(N), np.array(C)); return _BOX[key]


# ---------------------------------------------------------------- baking
def hemi(k):
    i = np.arange(k) + .5; r = np.sqrt(i / k); a = i * 2.39996
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def gather(mesh):
    out = {}
    for c in mesh.chunks: out.setdefault(c.mat, []).append(c)
    return {m: dict(P=np.concatenate([c.P for c in cs]), N=np.concatenate([c.N for c in cs]), UV=np.concatenate([c.UV for c in cs]),
                    C=np.concatenate([c.C for c in cs]), F=np.concatenate([np.full(len(c.P), c.flags) for c in cs]),
                    I=np.concatenate([np.full(len(c.P), i) for i, c in enumerate(cs)])) for m, cs in out.items()}


def occluders(G):
    return np.concatenate([g['P'][(g['F'] & NO_OCC) == 0] for m, g in G.items() if not MATS[m].get('clear')] or [np.zeros((0, 3, 3))])


def bvh(P):
    flat = P.reshape(-1, 3); return BVHTree.FromPolygons(flat.tolist(), np.arange(len(flat)).reshape(-1, 3).tolist(), epsilon=0.0)


def bake_ao(G, R=1.2, ground=0.0, rays=14, strength=1.0, extra=None, floor=.25, cell=None):
    occ = occluders(G)
    if extra is not None: occ = np.concatenate([occ, extra])
    if not len(occ) or R <= 0: return
    tree = bvh(occ); H = hemi(rays); eps = max(.004, R * .012); cell = cell or eps * 2.5
    cache = {}; rc = tree.ray_cast
    for m, g in G.items():
        if MATS[m].get('clear') or MATS[m].get('noao'): continue
        P, N = g['P'], g['N']; cen = P.mean(1)
        d = cen[:, None] - P; l = np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9
        O = (P + d * np.minimum(.35, eps * 4 / l) + N * eps).reshape(-1, 3); Nf = N.reshape(-1, 3)
        key = np.concatenate([np.round(O / cell), np.round(Nf * 3)], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        skip = np.repeat((g['F'] & NO_AO) != 0, 3)
        res = np.ones(len(first))
        Ou, Nu = O[first], Nf[first]
        ref = np.where(np.abs(Nu[:, 1:2]) < .9, [[0, 1, 0.]], [[1, 0, 0.]])
        t = nrm(np.cross(Nu, ref)); b = np.cross(Nu, t)
        sk = skip[first]
        for i in range(len(first)):
            if sk[i]: continue
            D = H[:, :1] * t[i] + H[:, 1:2] * b[i] + H[:, 2:] * Nu[i]
            o = Ou[i]; ov = Vector(o); acc = 0.0
            for dd in D.tolist():
                h = rc(ov, dd, R); dist = h[3] if h[0] is not None else R
                if ground is not None and dd[1] < -1e-3 and o[1] > ground - .05:
                    gd = (ground - o[1]) / dd[1]
                    if gd < dist: dist = max(gd, 0) * .6 + R * .4 * (max(gd, 0) / R) + R * .15
                if dist < R: acc += 1 - (dist / R) ** 1.3
            res[i] = 1 - acc / rays
        ao = res[inv].reshape(-1, 3)
        ao = np.maximum(floor, 1 - (1 - ao) * strength)
        g['AO'] = ao
    return tree
