"""Hard-surface modelling kit on top of Blender's bmesh.
Authoring frame matches the game: +X right, +Y up, +Z forward. Units are metres."""
import math, contextlib
import numpy as np
import bmesh
from mathutils import Vector, Matrix, Euler

TAU = math.tau


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(x=0, y=0, z=0):
    return Euler((math.radians(x), math.radians(y), math.radians(z)), 'YXZ').to_matrix().to_4x4()


def S(x=1, y=None, z=None):
    y = x if y is None else y; z = x if z is None else z
    return Matrix.Diagonal((x, y, z, 1))


def aim(a, b, up=(0, 1, 0)):
    """Matrix placing +Y along a->b at a."""
    a, b = Vector(a), Vector(b); d = (b - a).normalized()
    q = d.to_track_quat('Y', 'Z' if abs(d.z) < 0.95 else 'X')
    return Matrix.Translation(a) @ q.to_matrix().to_4x4()


class Model:
    def __init__(self, name, **cfg):
        self.name, self.cfg = name, cfg
        self.chunks = []  # (bmesh, mat, part, uvs, smooth)
        self.parts = {'body': (0, 0, 0)}
        self.marks = {}
        self._m = Matrix.Identity(4); self._part = 'body'; self._uv = 1.0

    # ------------------------------------------------------------ scoping
    @contextlib.contextmanager
    def at(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1, m=None):
        old = self._m
        loc = m if m is not None else T(x, y, z) @ R(rx, ry, rz) @ (S(*s) if isinstance(s, (tuple, list)) else S(s))
        self._m = old @ loc
        try: yield self
        finally: self._m = old

    @contextlib.contextmanager
    def part(self, name, pivot=(0, 0, 0)):
        old = self._part; self._part = name
        self.parts[name] = tuple(self._m @ Vector(pivot))
        try: yield self
        finally: self._part = old

    @contextlib.contextmanager
    def detail(self, k=0.5):
        old = self._uv; self._uv = k
        try: yield self
        finally: self._uv = old

    def mark(self, name, p):
        self.marks[name] = [round(c, 3) for c in (self._m @ Vector(p))]

    def both(self, fn):
        """Run fn(side) for +1 and -1 with X mirrored."""
        for s in (1, -1):
            with self.at(m=S(s, 1, 1)): fn(s)

    def ring(self, n, fn, start=0, arc=360):
        for i in range(n):
            with self.at(ry=start + arc * i / n): fn(i)

    def add(self, bm, mat, m=None, smooth=40):
        M = self._m @ (m or Matrix.Identity(4))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        if M.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        self.chunks.append((bm, mat, self._part, self._uv, smooth))
        return bm

    # ------------------------------------------------------------ primitives
    def box(self, size, at=(0, 0, 0), mat='hull', bev=0.02, seg=1, rot=(0, 0, 0), taper=None, m=None):
        """Bevelled box. taper=(sx, sz) scales the top face."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z *= taper[1]
        if self.cfg.get('micro') and bev <= 0 and min(size) > 0.012: bev = min(0.004, min(size) * 0.2)  # no edge is perfectly sharp
        b = min(bev, min(size) * 0.45)
        if b > 0.0015: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect='EDGES')
        return self.add(bm, mat, m if m is not None else T(*at) @ R(*rot), 50 if seg > 1 else 30)

    def lathe(self, prof, at=(0, 0, 0), mat='hull', n=24, rot=(0, 0, 0), arc=360, cap=True, m=None, smooth=40, phase=0, mats=None):
        """Revolve [(r, y), ...] about +Y. Profile runs bottom to top on the outside."""
        bm = bmesh.new(); full = arc >= 360; k = n if full else n + 1
        rings = []
        for r, y in prof:
            if r < 1e-5: rings.append([bm.verts.new((0, y, 0))])
            else: rings.append([bm.verts.new((r * math.cos(math.radians(phase + arc * i / n)), y, -r * math.sin(math.radians(phase + arc * i / n)))) for i in range(k)])
        lay = bm.faces.layers.int.new('mi')
        for j in range(len(rings) - 1):
            A, B = rings[j], rings[j + 1]
            for i in range(n):
                i2 = (i + 1) % k
                if len(A) == 1 and len(B) == 1: continue
                vs = (A[0], B[i2], B[i]) if len(A) == 1 else (A[i], A[i2], B[0]) if len(B) == 1 else (A[i], A[i2], B[i2], B[i])
                f = bm.faces.new(vs); f[lay] = j
        if cap and full:
            if len(rings[0]) > 2: bm.faces.new(rings[0][::-1])[lay] = 0
            if len(rings[-1]) > 2: bm.faces.new(rings[-1])[lay] = len(rings) - 2
        M = m if m is not None else T(*at) @ R(*rot)
        if mats:
            groups = {}
            for j in range(len(prof) - 1): groups.setdefault(mats[j] if j < len(mats) else mat, []).append(j)
            for mt, js in groups.items():
                c = bm.copy(); l2 = c.faces.layers.int['mi']
                bmesh.ops.delete(c, geom=[f for f in c.faces if f[l2] not in js], context='FACES')
                self.add(c, mt, M, smooth)
            bm.free(); return
        return self.add(bm, mat, M, smooth)

    def cyl(self, r, h, at=(0, 0, 0), mat='hull', n=16, rot=(0, 0, 0), r2=None, bev=0.0, axis='y', m=None, cap=True):
        """Cylinder centred on `at`."""
        r2 = r if r2 is None else r2; y0, y1 = -h / 2, h / 2
        if self.cfg.get('micro') and bev <= 0 and cap and min(r, r2) > 0.015 and h > 0.015: bev = min(0.005, r * 0.15, h * 0.2)
        b = min(bev, h * 0.4, r * 0.4)
        prof = [(r - b, y0), (r, y0 + b), (r2, y1 - b), (r2 - b, y1)] if b > 0 else [(r, y0), (r2, y1)]
        ax = {'y': (0, 0, 0), 'x': (0, 0, -90), 'z': (90, 0, 0)}[axis]
        return self.lathe(prof, mat=mat, n=n, m=m if m is not None else T(*at) @ R(*rot) @ R(*ax), cap=cap)

    def ball(self, r, at=(0, 0, 0), mat='hull', n=16, s=(1, 1, 1), lo=-90, hi=90, rot=(0, 0, 0)):
        k = max(3, n // 2)
        prof = [(r * math.cos(math.radians(lo + (hi - lo) * i / k)), r * math.sin(math.radians(lo + (hi - lo) * i / k))) for i in range(k + 1)]
        prof = [(0 if abs(a) < 1e-4 * r else a, b) for a, b in prof]
        return self.lathe(prof, mat=mat, n=n, m=T(*at) @ R(*rot) @ S(*s), smooth=80, cap=lo > -90 or hi < 90)

    def torus(self, R0, r, at=(0, 0, 0), mat='steel', n=24, k=8, rot=(0, 0, 0), arc=360, axis='y'):
        prof = [(R0 + r * math.cos(TAU * i / k - math.pi / 2), r * math.sin(TAU * i / k - math.pi / 2)) for i in range(k + 1)]
        ax = {'y': (0, 0, 0), 'x': (0, 0, -90), 'z': (90, 0, 0)}[axis]
        return self.lathe(prof, mat=mat, n=n, m=T(*at) @ R(*rot) @ R(*ax), arc=arc, cap=False, smooth=80)

    def rod(self, a, b, r, mat='steel', n=8, r2=None):
        L = (Vector(b) - Vector(a)).length
        return self.lathe([(r, 0), (r if r2 is None else r2, L)], mat=mat, n=n, m=aim(a, b))

    def beam(self, a, b, w, h=None, mat='steel', bev=0.01):
        L = (Vector(b) - Vector(a)).length
        return self.box((w, L, h or w), mat=mat, bev=bev, m=aim(a, b) @ T(0, L / 2, 0))

    def tube(self, pts, r, mat='rubber', n=8, sub=4, cap=True, closed=False):
        """Catmull-Rom swept tube."""
        P = [Vector(p) for p in pts]
        if sub > 1 and len(P) > 2:
            Q = ([P[-1]] + P + [P[0], P[1]]) if closed else [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
            out = []
            for i in range(1, len(Q) - 2):
                p0, p1, p2, p3 = Q[i - 1:i + 3]
                for s in range(sub):
                    t = s / sub
                    out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
            if not closed: out.append(P[-1])
            P = out
        bm = bmesh.new(); rings = []
        d0 = (P[1] - P[0]).normalized()
        u = d0.orthogonal().normalized()
        N = len(P)
        for i, p in enumerate(P):
            a = P[(i - 1) % N] if closed or i else p; b = P[(i + 1) % N] if closed or i < N - 1 else p
            d = (b - a).normalized()
            u = (u - d * u.dot(d)); u = u.normalized() if u.length > 1e-5 else d.orthogonal().normalized()
            v = d.cross(u)
            rr = r[min(len(r) - 1, int(i / max(1, N - 1) * (len(r) - 1) + 0.5))] if isinstance(r, (list, tuple)) else r
            rings.append([bm.verts.new(p + (u * math.cos(TAU * j / n) + v * math.sin(TAU * j / n)) * rr) for j in range(n)])
        for i in range(N if closed else N - 1):
            A, B = rings[i], rings[(i + 1) % N]
            for j in range(n): bm.faces.new((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]))
        if cap and not closed:
            bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        return self.add(bm, mat, smooth=80)

    def loft(self, secs, mat='hull', closed=True, cap=True, smooth=40, m=None, mats=None, loop=False):
        """Skin a list of equal-length point rings."""
        bm = bmesh.new(); lay = bm.faces.layers.int.new('mi')
        rings = [[bm.verts.new(p) for p in s] for s in secs]; n = len(secs[0])
        for i in range(len(rings) if loop else len(rings) - 1):
            A, B = rings[i], rings[(i + 1) % len(rings)]
            for j in range(n if closed else n - 1):
                bm.faces.new((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]))[lay] = j
        if cap and closed and not loop:
            bm.faces.new(rings[0][::-1])[lay] = -1; bm.faces.new(rings[-1])[lay] = -1
        if closed: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if mats:
            groups = {}
            for j in range(-1, n): groups.setdefault(mats.get(j, mat) if isinstance(mats, dict) else (mats[j] if j >= 0 else mat), []).append(j)
            for mt, js in groups.items():
                c = bm.copy(); l2 = c.faces.layers.int['mi']
                bmesh.ops.delete(c, geom=[f for f in c.faces if f[l2] not in js], context='FACES')
                if c.faces: self.add(c, mt, m, smooth)
                else: c.free()
            bm.free(); return
        return self.add(bm, mat, m, smooth)

    def prism(self, poly, depth, at=(0, 0, 0), mat='hull', rot=(0, 0, 0), bev=0.01, plane='xy', seg=1):
        """Extrude a 2D outline. plane 'xy' extrudes along Z, 'zy' along X, 'xz' along Y; centred."""
        def P(a, b, c): return {'xy': (a, b, c), 'zy': (c, b, a), 'xz': (a, c, b)}[plane]
        bm = bmesh.new()
        A = [bm.verts.new(P(a, b, -depth / 2)) for a, b in poly]; B = [bm.verts.new(P(a, b, depth / 2)) for a, b in poly]
        n = len(poly)
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        bm.faces.new(A); bm.faces.new(B)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bev > 0.0015: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, depth * 0.45), segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        return self.add(bm, mat, T(*at) @ R(*rot), 30)

    def surf(self, fn, nu, nv, mat='hull', wrap=False, smooth=80, m=None, flip=False, thick=0):
        """Parametric sheet fn(u, v) -> (x, y, z)."""
        bm = bmesh.new(); cu = nu if wrap else nu + 1
        G = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(cu)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu):
                q = (G[j][i], G[j][(i + 1) % cu], G[j + 1][(i + 1) % cu], G[j + 1][i])
                bm.faces.new(q[::-1] if flip else q)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if thick: bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
        return self.add(bm, mat, m, smooth)

    def truss(self, a, b, w, mat='steel', r=0.03, bays=None, sides=4):
        L = (Vector(b) - Vector(a)).length; bays = bays or max(1, round(L / (w * 1.6)))
        with self.at(m=aim(a, b)):
            C = [(w * math.cos(TAU * i / sides + 0.785), w * math.sin(TAU * i / sides + 0.785)) for i in range(sides)]
            for x, z in C: self.rod((x, 0, z), (x, L, z), r, mat, 5)
            with self.detail(0.35):
                for k in range(bays):
                    y0, y1 = L * k / bays, L * (k + 1) / bays
                    for i in range(sides):
                        (x0, z0), (x1, z1) = C[i], C[(i + 1) % sides]
                        if k % 2: self.rod((x0, y0, z0), (x1, y1, z1), r * 0.6, mat, 4)
                        else: self.rod((x1, y0, z1), (x0, y1, z0), r * 0.6, mat, 4)

    def greeble(self, w, h, seed, mats=('grey', 'dark', 'steel'), depth=0.06, n=10, at=(0, 0, 0), rot=(0, 0, 0)):
        """Scatter small boxes and pipes over a w*h patch in local XY facing +Z."""
        rng = np.random.default_rng(seed)
        with self.at(*at, *rot), self.detail(0.5):
            for _ in range(n):
                bw, bh, bd = rng.uniform(.08, .3) * w, rng.uniform(.1, .4) * h, rng.uniform(.3, 1) * depth
                x, y = rng.uniform(-.5, .5) * (w - bw), rng.uniform(-.5, .5) * (h - bh)
                mt = mats[rng.integers(len(mats))]
                if rng.random() < 0.25: self.cyl(min(bw, bh) / 2, bd * 1.5, (x, y, bd * 0.6), mt, 10, axis='z')
                else: self.box((bw, bh, bd), (x, y, bd / 2 - 0.005), mt, bev=min(0.01, bd * 0.3))

    def ladder(self, a, b, w=0.45, mat='steel', step=0.3):
        a, b = Vector(a), Vector(b); L = (b - a).length
        with self.at(m=aim(a, b)), self.detail(0.4):
            for s in (-1, 1): self.rod((s * w / 2, 0, 0), (s * w / 2, L, 0), 0.02, mat, 6)
            for i in range(int(L / step)): self.rod((-w / 2, (i + .5) * step, 0), (w / 2, (i + .5) * step, 0), 0.014, mat, 5)


def rrect(w, h, r, k=3, cx=0, cy=0):
    """Rounded rectangle outline, counter-clockwise."""
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4); out = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(k + 1):
            a = math.radians(a0 + 90 * i / k)
            out.append((cx + sx * (w / 2 - r) + r * math.cos(a), cy + sy * (h / 2 - r) + r * math.sin(a)))
    return out


def superellipse(w, h, e=3, n=24, cx=0, cy=0):
    out = []
    for i in range(n):
        a = TAU * i / n; c, s = math.cos(a), math.sin(a)
        out.append((cx + w / 2 * math.copysign(abs(c) ** (2 / e), c), cy + h / 2 * math.copysign(abs(s) ** (2 / e), s)))
    return out
