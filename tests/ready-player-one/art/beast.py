"""Skinned creatures and machines: named bones, smooth swept bodies and blended surfaces.
Built on kit.py. Game space: x right (the creature's left), y up, z forward."""
import math, random, os
import numpy as np
import bmesh
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
import kit
from kit import Model, M, PAINT, T, R, S, lin

# surface patterns drawn by js/gfx/beast.js
PLAIN, SCALES, PLATE, FUR, SHELL, MEMBRANE, CLOTH, HIDE, HORN, SCUTES = range(10)

def K(mat, kind): return tuple(mat[:5]) + (kind,)
def paint(slot=1, k=1.0, r=0.6, m=0.0, e=0.0, kind=PLAIN): return ((0.5 * k,) * 3, r, m, e, slot, kind)
def mat(col, r=0.6, m=0.0, e=0.0, kind=PLAIN): return (lin(col), r, m, e, 0, kind)
def lit(col, e=0.5): return (lin(col), 0.4, 0, e, 0, PLAIN)

V = lambda *a: Vector(a[0] if len(a) == 1 else a)
def lerp(a, b, t): return a + (b - a) * t
def sstep(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def spline(pts, n):
    """Catmull-Rom through pts, n samples per span. Works on any tuple width."""
    P = np.array(pts, float); E = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(len(P) - 1):
        a, b, c, d = E[i], E[i + 1], E[i + 2], E[i + 3]
        for j in range(n):
            t = j / n
            out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(P[-1]); return np.array(out)

class Beast(Model):
    def __init__(s, name, **k):
        k.setdefault('sharp', 60); k.setdefault('ao', 0.8)
        super().__init__(name, **k)
        s.bones = []; s.bi = {}; s.binds = []; s.extra = {}; s.rays = 14
        s.bone('root', (0, 0, 0), None)
    # ---- skeleton
    def bone(s, name, at, parent='root'):
        s.bi[name] = len(s.bones); s.bones.append((name, -1 if parent is None else s.bi[parent], tuple(float(c) for c in at))); s.on(name); return s
    def at_(s, name): return V(s.bones[s.bi[name]][2])
    def on(s, b):
        s.binds.append(b if callable(b) else s.bi[b]); s.tag = len(s.binds) - 1; return s
    def chain(s, names, end, soft=0.5):
        """Weights along a run of bones. `end` closes the last bone."""
        ids = [s.bi[n] for n in names]; P = np.array([s.bones[i][2] for i in ids] + [tuple(end)], float)
        D = P[1:] - P[:-1]; L = np.linalg.norm(D, axis=1); U = D / L[:, None]; acc = np.concatenate([[0], np.cumsum(L)])
        def w(p):
            q = np.asarray(p) - P[:-1]; t = np.clip((q * U).sum(1), 0, L); d = np.linalg.norm(q - U * t[:, None], axis=1)
            i = int(d.argmin()); x = acc[i] + t[i]
            # blend across each joint
            for j in (i, i + 1):
                if 0 < j < len(ids):
                    r = min(L[j - 1], L[j]) * soft; f = (x - acc[j]) / r
                    if abs(f) < 1: f = sstep(-1, 1, f); return [(ids[j - 1], 1 - f), (ids[j], f)]
            return [(ids[i], 1.0)]
        return w
    def mouth(s, bone, at): s.extra['mouth'] = [s.bi[bone]] + [round(float(c), 3) for c in at]
    def mix(s, a, b, f): return [(s.bi[a], 1 - f), (s.bi[b], f)]

    # ---- per-vertex paint: shade multiplies colour, blend mixes toward slot 2
    def add(s, bm, m, xf=None, smooth=True):
        bm = super().add(bm, m, xf, smooth)
        if getattr(s, 'tint', None): s.tints[bm] = s.tint
        return bm
    @property
    def tints(s):
        if not hasattr(s, '_t'): s._t = {}
        return s._t
    def painted(s, fn):
        """fn(p, n) -> (shade, blend) for everything added until painted(None)."""
        s.tint = fn; return s
    def both(s, fn, bone=None):
        """fn(side) for +1 (L) and -1 (R). With `bone`, the right side mirrors the left."""
        if bone is None: fn(1, 'L'); fn(-1, 'R'); return
        s.on(bone + 'L'); fn()
        s.on(bone + 'R'); s.stack.append(s.stack[-1] @ S(-1, 1, 1)); n = len(s.parts); fn()
        for bm, *_ in s.parts[n:]: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        s.pop()

    # ---- shapes
    def sweep(s, m, path, seg=12, sub=3, up=(0, 1, 0), cap=True, shape=None, power=2.0, smooth=True, arc=None):
        """path: [(x, y, z, rx, ry)]. rx runs sideways, ry along `up`. shape(u, a) scales the radius."""
        path = [tuple(p) + ((p[3],) if len(p) == 4 else ()) for p in path]
        Q = spline(path, sub) if sub > 1 and len(path) > 2 else np.array(path, float)
        P = [V(*q[:3]) for q in Q]; n = len(P); bm = bmesh.new(); rings = []; A = None; frames = []
        full = arc is None; cnt = seg if full else seg + 1
        for i, p in enumerate(P):
            t = (P[min(n - 1, i + 1)] - P[max(0, i - 1)]).normalized()
            if A is None:
                A = V(up).cross(t)
                if A.length < 1e-3: A = V(1, 0, 0).cross(t)
                if A.length < 1e-3: A = V(0, 0, 1).cross(t)
            A = (A - t * A.dot(t)).normalized(); B = t.cross(A); u = i / (n - 1)
            rx, ry = max(Q[i][3], 1e-4), max(Q[i][4], 1e-4); frames.append((p, t, A.copy(), B, rx, ry))
            ring = []
            for j in range(cnt):
                a = 2 * math.pi * j / seg if full else math.radians(arc[0] + (arc[1] - arc[0]) * j / seg)
                c, sn = math.cos(a), math.sin(a)
                if power != 2: c, sn = math.copysign(abs(c) ** (2 / power), c), math.copysign(abs(sn) ** (2 / power), sn)
                k = shape(u, a) if shape else 1
                ring.append(bm.verts.new(p + A * c * rx * k + B * sn * ry * k))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for j in range(seg): bm.faces.new((a[j], a[(j + 1) % cnt], b[(j + 1) % cnt], b[j]))
        if cap and full: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        s.last = frames
        return s.add(bm, m, smooth=smooth)
    def surf(s, u, a, k=1.0, frames=None):
        """A point on the last sweep: u along it, a around it in degrees (90 = up)."""
        F = frames or s.last; x = min(max(u, 0), 1) * (len(F) - 1); i = min(int(x), len(F) - 2); f = x - i
        p, t, A, B, rx, ry = F[i]; q = F[i + 1]; a = math.radians(a)
        return p.lerp(q[0], f) + A * math.cos(a) * lerp(rx, q[4], f) * k + B * math.sin(a) * lerp(ry, q[5], f) * k
    def spike(s, m, base, tip, r, bend=(0, 0, 0), seg=6, flat=1.0, n=3):
        b, t, c = V(base), V(tip), V(bend)
        path = [(*(b.lerp(t, i / n) + c * math.sin(math.pi * i / n)), r * (1 - i / n) ** 0.8 + r * 0.03, (r * (1 - i / n) ** 0.8 + r * 0.03) * flat) for i in range(n + 1)]
        return s.sweep(m, path, seg, 1)
    def blob(s, m, x, y, z, a, b=None, c=None, seg=14, rings=10, **k):
        return s.ball(m, x, y, z, 1, (a, a if b is None else b, a if c is None else c), seg, rings, **k)
    def sheet(s, m, grid, two=True):
        """A membrane over a grid of points [rows][cols]."""
        bm = bmesh.new(); G = [[bm.verts.new(p) for p in row] for row in grid]
        for a, b in zip(G, G[1:]):
            for j in range(len(a) - 1): bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        s.add(bm, m)
        if two: s.two(bm)
        return bm
    def two(s, bm):
        c = bm.copy(); bmesh.ops.reverse_faces(c, faces=c.faces)
        p = [p for p in s.parts if p[0] is bm][0]; s.parts.append((c, p[1], p[2], p[3]))
        if bm in s.tints: s.tints[c] = s.tints[bm]
        return bm
    def web(s, m, hub, tips, sag=0.25, bulge=0.0, n=5, rows=6, normal=(0, 1, 0), inner=None):
        """Scalloped skin stretched between spokes from `hub` to each tip."""
        hub = V(hub); N = V(normal); grid = [[] for _ in range(rows + 1)]
        for i in range(len(tips) - 1):
            a, b = V(tips[i]), V(tips[i + 1]); h0 = V(inner[i]) if inner else hub; h1 = V(inner[i + 1]) if inner else hub
            for j in range(n + (1 if i == len(tips) - 2 else 0)):
                f = j / n; w = math.sin(math.pi * f); h = h0.lerp(h1, f); e = a.lerp(b, f); e = e.lerp(h, sag * w)
                for r in range(rows + 1):
                    g = r / rows; grid[r].append(h.lerp(e, g) + N * bulge * w * math.sin(math.pi * g))
        return s.sheet(m, grid)
    def slab(s, m, outline, depth, x=0, y=0, z=0, bev=0.05, axis='z', **k):
        return s.ext(m, outline, depth, x, y, z, bev=bev, axis=axis, **k)
    def prism(s, m, a, b, r0, r1=None, seg=6, flat=1.0, up=(0, 0, 1), chamfer=0.12):
        """A faceted armoured limb between two points."""
        a, b = V(a), V(b); r1 = r0 if r1 is None else r1; c = chamfer
        path = [(*a, r0 * 0.8, r0 * 0.8 * flat), (*a.lerp(b, c), r0, r0 * flat), (*a.lerp(b, 1 - c), r1, r1 * flat), (*b, r1 * 0.8, r1 * 0.8 * flat)]
        return s.sweep(m, path, seg, 1, up=up, smooth=False)
    def limb(s, m, a, b, w0, d0, w1=None, d1=None, up=(0, 0, 1), c=0.15, power=4, seg=12, smooth=True):
        """A rounded-box limb with chamfered ends."""
        a, b = V(a), V(b); w1 = w0 if w1 is None else w1; d1 = d0 if d1 is None else d1
        path = [(*a, w0 * 0.75, d0 * 0.75), (*a.lerp(b, c), w0, d0), (*a.lerp(b, 1 - c), w1, d1), (*b, w1 * 0.75, d1 * 0.75)]
        return s.sweep(m, path, seg, 1, up=up, power=power, smooth=smooth)
    def armor(s, m, st, axis='y', cut=0.3, bev=0.0, smooth=False):
        """Chamfered eight-sided sections: [(t, cx, cy, rx, ry)]."""
        secs = []
        for t, cx, cy, rx, ry in st:
            a, b = rx * (1 - cut), ry * (1 - cut)
            ring = [(rx, b), (a, ry), (-a, ry), (-rx, b), (-rx, -b), (-a, -ry), (a, -ry), (rx, -b)]
            secs.append([((cx + u, cy + v, t) if axis == 'z' else (cx + u, t, cy + v) if axis == 'y' else (t, cy + v, cx + u)) for u, v in ring])
        bm = s.loft(m, secs, smooth=smooth)
        if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.5], offset=bev, segments=1, affect='EDGES', profile=0.5, clamp_overlap=True)
        return bm
    def strut(s, m, a, b, w0, d0, w1=None, d1=None, side=(1, 0, 0), cut=0.35, c=0.1, bev=0.0):
        """Chamfered armour between two points; w runs along `side`."""
        a, b = V(a), V(b); w1 = w0 if w1 is None else w1; d1 = d0 if d1 is None else d1
        t = (b - a).normalized(); X = V(side); X = (X - t * X.dot(t)).normalized(); Y = t.cross(X); secs = []
        for f, k in ((0, 0.78), (c, 1), (1 - c, 1), (1, 0.78)):
            w, d, o = lerp(w0, w1, f) * k, lerp(d0, d1, f) * k, a.lerp(b, f); i, j = w * (1 - cut), d * (1 - cut)
            secs.append([o + X * u + Y * v for u, v in ((w, j), (i, d), (-i, d), (-w, j), (-w, -j), (-i, -d), (i, -d), (w, -j))])
        bm = s.loft(m, secs, smooth=False)
        if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.5], offset=bev, segments=1, affect='EDGES', profile=0.5, clamp_overlap=True)
        return bm
    def piston(s, m1, m2, a, b, r):
        a, b = V(a), V(b); s.rod(m1, a, a.lerp(b, 0.55), r, seg=8); s.rod(m2, a.lerp(b, 0.5), b, r * 0.55, seg=6)
    def joint(s, m, at, r, w, axis='x', seg=12):
        s.cyl(m, *at, r, w, seg=seg, **({'rz': 90} if axis == 'x' else {'rx': 90} if axis == 'z' else {}))

    # ---- export
    def bake(s):
        P, N, C, Q, G, I, SL, X = [], [], [], [], [], [], [], []
        allv, allf = [], []; cosl = math.cos(math.radians(s.sharp))
        for bm, m, tag, smooth in s.parts:
            bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update(); bm.verts.index_update()
            base = len(allv); allv += [v.co.copy() for v in bm.verts]; cache = {}
            kind = m[5] if len(m) > 5 else 0; fn = s.tints.get(bm)
            for f in bm.faces:
                if f.calc_area() < 1e-12: continue
                allf.append([base + v.index for v in f.verts])
                for l in f.loops:
                    n = f.normal
                    if smooth:
                        n = l.vert.normal if s.sharp >= 80 else None
                        if n is None:
                            n = Vector()
                            for g in l.vert.link_faces:
                                if g.normal.dot(f.normal) > cosl: n += g.normal * (g.calc_area() + 1e-9)
                            n = n.normalized() if n.length > 0 else f.normal
                    key = (l.vert.index, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                    if key not in cache:
                        cache[key] = len(P); P.append(l.vert.co[:]); N.append(n[:])
                        sh, bl = fn(l.vert.co, n) if fn else (1, 0)
                        C.append([c * sh for c in m[0]]); Q.append([m[1], m[2], m[3], 1]); G.append(tag); SL.append(m[4]); X.append(kind | (int(round(min(1, max(0, bl)) * 15)) << 4))
                    I.append(cache[key])
            bm.free()
        P, N, C, Q = map(np.array, (P, N, C, Q)); G = np.array(G)
        lo, hi = P.min(0), P.max(0)
        if s.ao > 0:
            if s.ground:
                e = (hi - lo).max() * 3; b = len(allv); y = lo[1] - 1e-3
                allv += [Vector((-e, y, -e)), Vector((e, y, -e)), Vector((e, y, e)), Vector((-e, y, e))]; allf.append([b, b + 1, b + 2, b + 3])
            tree = BVHTree.FromPolygons(allv, allf); dist = s.dist or float((hi - lo).max()) * 0.3
            K_ = s.rays; i_ = np.arange(K_); u = (i_ + 0.5) / K_; a = i_ * 2.39996; r = np.sqrt(u)
            dirs = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - u)], 1); eps = dist * 0.006; memo = {}; q = dist * 0.02
            for i in range(len(P)):
                k = (round(P[i][0] / q), round(P[i][1] / q), round(P[i][2] / q), round(N[i][0] * 2), round(N[i][1] * 2), round(N[i][2] * 2))
                if k not in memo:
                    n = N[i]; t = np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0]); t /= np.linalg.norm(t) + 1e-9; b = np.cross(n, t)
                    o = Vector(P[i] + n * eps); occ = 0.0
                    for d in (dirs @ np.array([t, b, n])).tolist():
                        h = tree.ray_cast(o, d, dist)
                        if h[0] is not None: occ += 1 - (h[3] / dist) ** 2
                    memo[k] = 1 - s.ao * 0.85 * occ / K_
                Q[i, 3] = memo[k]
        n = len(P); W = np.zeros((n, 4)); J = np.zeros((n, 4), int); memo = {}
        for i in range(n):
            b = s.binds[G[i]]
            if not callable(b): J[i, 0] = b; W[i, 0] = 1; continue
            k = (G[i], *np.round(P[i], 4))
            if k not in memo:
                acc = {}
                for j, w in b(P[i]): acc[j] = acc.get(j, 0) + w
                ws = sorted(acc.items(), key=lambda t: -t[1])[:4]; tot = sum(w for _, w in ws) or 1; memo[k] = [(j, w / tot) for j, w in ws]
            for a, (j, w) in enumerate(memo[k]): J[i, a] = j; W[i, a] = w
        W = np.round(W * 255).astype(int); W[:, 0] += 255 - W.sum(1)
        sh = np.array(s.extra.pop('shift', (0, 0, 0)), float); P = P + sh  # centre the body on its footprint
        if 'mouth' in s.extra: s.extra['mouth'][1:] = [round(float(c + o), 3) for c, o in zip(s.extra['mouth'][1:], sh)]
        s.extra['bones'] = [[nm, par] + [round(float(c + (o if par >= 0 else 0)), 4) for c, o in zip(at, sh)] for nm, par, at in s.bones]
        return dict(P=P, N=N, C=C, Q=Q, G=np.zeros(n, int), I=np.array(I), slot=np.array(SL), X=np.array(X), W=W, J=J)

ONLY = [o for o in os.environ.get('ONLY', '').split(',') if o]
def beast(name, **k):
    def deco(fn):
        if ONLY and name not in ONLY: return fn
        m = Beast(name, **k); random.seed(name); fn(m); kit.REG.append(m); return fn
    return deco
