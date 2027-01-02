"""Modelling kit for the training act's Blender builds.

Geometry is accumulated per (group, material) in game space (Y up, metres) and turned into
Blender meshes at export. A transform stack lets parts be authored in local space.

    blender -b --factory-startup -P tests/the-matrix/training/build_<set>.py
"""
import sys, os, math, random, json
from contextlib import contextmanager
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
import mxb

OUT = 'assets/training/'
PI = math.pi
TAU = math.tau


def _extras(kw):
    # glTF extras carry objects as JSON text and booleans as numbers.
    return {k: json.dumps(v) if isinstance(v, dict) else int(v) if isinstance(v, bool) and k != 'double' else v for k, v in kw.items()}


def L(mid, tag=None, **kw):
    return mxb.lib(mid, tag, **_extras(kw))


def M(name, color='#808080', rough=0.5, metal=0.0, **kw):
    return mxb.mat(name, color, rough, metal, **_extras(kw))


def E(name, color, k=3.0):
    """Emissive material."""
    return mxb.mat('em_' + name, '#101010', 0.5, 0.0, emit=color, emit_k=k)


def T(name):
    """Material the runtime replaces (screens, decals, signs)."""
    return mxb.mat('rt_' + name, '#202020', 0.4)


def SC(sid, tag=None, **kw):
    """Scanned surface from scans.py (view/scans.js). Options: tint, mul, scale, rough, metal, bump, pom, cut, rot, macro, finish."""
    m = mxb.mat('sc_' + sid + ('__' + tag if tag else ''), kw.get('tint', '#606060'), kw.get('rough', 0.6), kw.get('metal', 0.0))
    for n, v in _extras(kw).items(): m[n] = v
    return m


def VC(name, rough=0.5, metal=0.0, **kw):
    """Plain material painted per vertex (Kit.add(..., col=...))."""
    return mxb.mat(name, '#ffffff', rough, metal, **_extras({'vcol': 1, **kw}))


def V(*a):
    return Vector(a[0] if len(a) == 1 else a)


def rot(yaw=0, pitch=0, roll=0):
    return Euler((pitch, yaw, roll), 'ZXY').to_matrix().to_4x4()


class Kit:
    def __init__(self, name, seed=1):
        mxb.reset()
        self.name = name
        self.parts = {}      # (group, matname) -> [verts, faces, smooth, uvs]
        self.mats = {}
        self.groups = {'static': {}}
        self.g = 'static'
        self.xf = Matrix.Identity(4)
        self.r = random.Random(seed)
        self.inst = []
        self.extra = {}
        self.mat = None
        self.wrap = set()    # material names whose curved parts get continuous UVs in metres
        self.micro = 0       # automatic chamfer on plain boxes, in metres
        self.micro_min = 0.03   # smallest thickness that earns one
        self.micro_max = 12.0   # longest side that earns one
        self.micro_skip = set() # groups left sharp
        self.sharp = ('em_', 'rt_', 'lib_glass', 'lib_paper', 'lib_facade', 'lib_metal_grate', 'lib_curtain', 'lib_rubber__black', 'black', 'void')
        self.nrm = {}        # (group, matname) -> {vertex: normal}
        self.uvscale = 1.0   # multiplies generated UVs
        self.q = random.Random(seed * 977 + 13)   # second stream, so added detail leaves the old layout alone
        self.keepout = []
        self.alias = {}      # material name -> (shared material, linear rgb)
        self.col = {}        # (group, matname) -> per-vertex rgb
        self.shade = None    # fn(group, matname, pos, normal) -> multiplier, baked into vertex colours
        self.shaded = set()  # material names that take `shade`

    # ------------------------------------------------------------ state
    @contextmanager
    def group(self, name, origin=(0, 0, 0), **props):
        prev = self.g
        self.g = name
        self.groups.setdefault(name, {'origin': origin, **props})
        try:
            yield self
        finally:
            self.g = prev

    @contextmanager
    def at(self, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, s=1):
        if isinstance(x, (tuple, list, Vector)):
            x, y, z = x
        prev = self.xf
        sc = s if isinstance(s, (tuple, list)) else (s, s, s)
        self.xf = prev @ Matrix.Translation((x, y, z)) @ rot(yaw, pitch, roll) @ Matrix.Diagonal((*sc, 1))
        try:
            yield self
        finally:
            self.xf = prev

    @contextmanager
    def along(self, a, b):
        """Frame whose +Y runs from a to b."""
        a, b = V(a), V(b)
        d = b - a
        q = Vector((0, 1, 0)).rotation_difference(d.normalized())
        prev = self.xf
        self.xf = prev @ Matrix.Translation(a) @ q.to_matrix().to_4x4()
        try:
            yield d.length
        finally:
            self.xf = prev

    @contextmanager
    def detail(self, tier=2, shadow=False, name='fine'):
        """Fine detail that only shows from `tier` up (1 low, 2 medium, 3 high). Inside a prop it stays with the prop."""
        if self.g != 'static' or not tier:
            yield self; return
        with self.group(f'{name}{tier}' + ('s' if shadow else ''), mx_detail=tier, nogi=1, **({} if shadow else {'noshadow': 1})):
            yield self

    @contextmanager
    def below(self, tier=3):
        """Stand-in geometry drawn only below `tier`, where a `detail(tier)` group replaces it."""
        if self.g != 'static':
            yield self; return
        with self.group(f'lo{tier}', tr_below=tier):
            yield self

    @contextmanager
    def plain(self):
        """Leave boxes built inside sharp."""
        prev, self.micro = self.micro, 0
        try: yield self
        finally: self.micro = prev

    def rnd(self, a=0, b=1):
        return self.q.uniform(a, b)

    def any(self, seq):
        return self.q.choice(seq)

    def rand(self, a=0, b=1):
        return self.r.uniform(a, b)

    def pick(self, seq):
        return self.r.choice(seq)

    # ------------------------------------------------------------ raw
    def palette(self, mid, tag, tints, **kw):
        """Draw several tints of one library material in a single draw call, through vertex colours.
        tints: {name: '#rrggbb'}. Returns stand-in materials to build with."""
        C = {n: mxb._hex(h) for n, h in tints.items()}
        top = [max(c[i] for c in C.values()) for i in range(3)]
        base = L(mid, tag, tint='#' + ''.join(f'{min(255, round(v ** (1 / 2.2) * 255)):02x}' for v in top), vcol=1, **kw)
        out = {}
        for n, c in C.items():
            s = mxb.mat(f'alias_{tag}_{n}', tints[n]); self.alias[s.name] = (base, tuple(c[i] / top[i] for i in range(3))); out[n] = s
        return out

    def wraps(self, mat):
        mat = mat or self.mat
        if self.alias and mat.name in self.alias: mat = self.alias[mat.name][0]
        return (bool(self.wrap) and mat.name in self.wrap) or mat.name.startswith('sc_')

    def add(self, mat, verts, faces, smooth=False, uv=None, fuv=None, nrm=None, col=None):
        """uv, nrm, col: one per vertex. fuv: one list per face."""
        mat = mat or self.mat
        tint = None
        if self.alias and mat.name in self.alias: mat, tint = self.alias[mat.name]
        key = (self.g, mat.name)
        self.mats[mat.name] = mat
        P = self.parts.get(key)
        if P is None:
            P = self.parts[key] = [[], [], [], []]
        o = len(P[0])
        if col is not None:
            C = self.col.setdefault(key, [(1, 1, 1)] * o); C.extend(tuple(c[:3]) for c in col)
        elif tint is not None or mat.name in self.shaded or key in self.col:
            C = self.col.setdefault(key, [(1, 1, 1)] * o); C.extend([tint or (1, 1, 1)] * len(verts))
        xf = self.xf
        P[0].extend(tuple(xf @ Vector(v)) for v in verts)
        flip = xf.determinant() < 0
        if nrm is not None:
            R3 = xf.to_3x3().inverted_safe().transposed(); D = self.nrm.setdefault(key, {})
            for i, n in enumerate(nrm): D[o + i] = tuple((R3 @ Vector(n)).normalized())
        if self.uvscale != 1.0:
            s = self.uvscale
            if uv is not None: uv = [(a * s, b * s) for a, b in uv]
            if fuv is not None: fuv = [[(a * s, b * s) for a, b in f] for f in fuv]
        for i, f in enumerate(faces):
            if len(set(f)) < 3:
                continue
            ff = [o + j for j in f]
            u = list(fuv[i]) if fuv is not None else [uv[j] for j in f] if uv is not None else None
            if flip:
                ff.reverse()
                if u: u.reverse()
            P[1].append(ff)
            P[2].append(smooth if isinstance(smooth, bool) else smooth[i])
            P[3].append(u)

    def bm(self, mat, bm, smooth=False):
        bm.verts.index_update()
        self.add(mat, [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], smooth)
        bm.free()

    # ------------------------------------------------------------ primitives
    def soft(self, mat, dims):
        """Chamfer owed to a plain solid of these dimensions."""
        if not self.micro or self.g in self.micro_skip or self.g.startswith('lo'): return 0
        lo, hi = min(dims), max(dims)
        if lo < self.micro_min or hi > self.micro_max or sorted(dims)[1] < self.micro_min * 1.6: return 0
        if (mat or self.mat).name.startswith(self.sharp): return 0
        return min(self.micro * (1.5 if lo > 0.4 else 1), lo * 0.22)

    def box(self, mat, x, y, z, sx, sy, sz, bev=0.0, yaw=0, pitch=0, roll=0, seg=1):
        """Box centred at x,y,z."""
        if yaw or pitch or roll:
            with self.at(x, y, z, yaw, pitch, roll):
                return self.box(mat, 0, 0, 0, sx, sy, sz, bev, seg=seg)
        hx, hy, hz = sx / 2, sy / 2, sz / 2
        if not bev and self.micro: bev = self.soft(mat, (sx, sy, sz))
        if bev > 0:
            b = min(bev, hx * 0.9, hy * 0.9, hz * 0.9)
            if seg == 1:
                return self._chamfer(mat, x, y, z, hx, hy, hz, b)
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts: v.co = Vector((v.co.x * sx + x, v.co.y * sy + y, v.co.z * sz + z))
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, affect='EDGES', profile=0.5)
            return self.bm(mat, bm, True)
        v = [(x + a * hx, y + b * hy, z + c * hz) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
        self.add(mat, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])

    def _chamfer(self, mat, x, y, z, hx, hy, hz, b):
        v, idx, N, U = [], {}, [], []
        H = (hx, hy, hz)
        # With micro-bevels on, each corner keeps the normal of its face, so the strip between two
        # faces shades as a rounded edge and the renderer's wear finds it.
        soft = bool(self.micro) and self.g not in self.micro_skip
        if soft:
            M3 = self.xf.to_3x3()
            dom = [max(range(3), key=lambda i: abs(M3.col[a][i])) for a in range(3)]
            # Rotated solids keep UVs square to their own faces.
            turned = any(abs(M3.col[a].normalized()[dom[a]]) < 0.999 for a in range(3))
            off = self.xf.translation
        for ax in range(3):
            for s in range(8):
                sg = [1 if s >> i & 1 else -1 for i in range(3)]
                p = [sg[i] * (H[i] if i == ax else H[i] - b) for i in range(3)]
                idx[(ax, s)] = len(v); v.append((x + p[0], y + p[1], z + p[2]))
                if soft:
                    n = [0, 0, 0]; n[ax] = sg[ax]; N.append(n)
                    if turned:
                        w = (v[-1][0] + off.x, v[-1][1] + off.y, v[-1][2] + off.z); d = ax
                    else: w = self.xf @ Vector(v[-1]); d = dom[ax]
                    U.append((w[2], w[1]) if d == 0 else (w[0], w[2]) if d == 1 else (w[0], w[1]))
        F = []
        def face(f):
            a, bb, c = (Vector(v[i]) for i in f[:3])
            n = (bb - a).cross(c - a)
            if n.dot(a - Vector((x, y, z))) < 0: f = f[::-1]
            F.append(f)
        for ax in range(3):
            o1, o2 = [i for i in range(3) if i != ax]
            for side in (0, 1):
                face([idx[(ax, side << ax | p << o1 | q << o2)] for p, q in ((0, 0), (1, 0), (1, 1), (0, 1))])
            for p in (0, 1):
                for q in (0, 1):
                    s0 = p << o1 | q << o2; s1 = s0 | 1 << ax
                    face([idx[(o1, s0)], idx[(o1, s1)], idx[(o2, s1)], idx[(o2, s0)]])
        for s in range(8):
            face([idx[(0, s)], idx[(1, s)], idx[(2, s)]])
        if soft: self.add(mat, v, F, True, U, nrm=N)
        else: self.add(mat, v, F)

    def blk(self, mat, x, y, z, sx, sy, sz, **kw):
        """Box standing on y."""
        self.box(mat, x, y + sy / 2, z, sx, sy, sz, **kw)

    def span(self, mat, x0, y0, z0, x1, y1, z1, **kw):
        self.box(mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), **kw)

    def quad(self, mat, a, b, c, d, uv=True):
        """Quad a=bottom-left, b=bottom-right, c=top-right, d=top-left (counter-clockwise seen from front)."""
        self.add(mat, [a, b, c, d], [(0, 1, 2, 3)], False, [(0, 0), (1, 0), (1, 1), (0, 1)] if uv is True else uv)

    def panel(self, mat, x, y, z, w, h, yaw=0, pitch=0, uv=None):
        """Flat panel facing +Z (before yaw), centred."""
        with self.at(x, y, z, yaw, pitch):
            self.add(mat, [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [(0, 1, 2, 3)], False,
                     uv or [(0, 0), (1, 0), (1, 1), (0, 1)])

    def skin(self, mat, v, F, rows, cols, closed, smooth=True):
        """Add a rows x cols lattice of vertices whose faces run (i, j), (i, j+1), (i+1, j+1), (i+1, j),
        with UVs in metres: u around each row, v along the rows."""
        P = [Vector(q) for q in v]
        around = [0.0]
        mid = (rows // 2) * cols
        for j in range(1, cols + (1 if closed else 0)):
            around.append(around[-1] + (P[mid + j % cols] - P[mid + j - 1]).length)
        along = [0.0]
        for i in range(1, rows):
            c0 = sum((P[(i - 1) * cols + j] for j in range(cols)), Vector()) / cols
            c1 = sum((P[i * cols + j] for j in range(cols)), Vector()) / cols
            d = (c1 - c0).length
            if d < 1e-5: d = (P[i * cols] - P[(i - 1) * cols]).length
            along.append(along[-1] + d)
        fuv, w = [], cols if closed else cols - 1
        for i in range(rows - 1):
            for j in range(w):
                fuv.append([(around[j], along[i]), (around[j + 1], along[i]), (around[j + 1], along[i + 1]), (around[j], along[i + 1])])
        self.add(mat, v, F, smooth, fuv=fuv)

    def lathe(self, mat, prof, x=0, y=0, z=0, n=16, a0=0, a1=TAU, smooth=True, sx=1, sz=1, cap=False, uv=False):
        """Revolve [(r, y), ...] around Y. Profile runs bottom to top for outward faces."""
        full = abs(a1 - a0 - TAU) < 1e-6
        cols = n if full and not uv else n + 1
        v, U, F, S = [], [], [], []
        m = len(prof)
        acc = [0]
        for i in range(1, m):
            acc.append(acc[-1] + math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
        for i in range(cols):
            a = a0 + (a1 - a0) * i / n
            for j, (r, h) in enumerate(prof):
                v.append((x + math.sin(a) * r * sx, y + h, z + math.cos(a) * r * sz))
                U.append((i / n, acc[j] / (acc[-1] or 1)))
        for i in range(n):
            i2 = (i + 1) % cols
            for j in range(m - 1):
                F.append((i * m + j, i2 * m + j, i2 * m + j + 1, i * m + j + 1))
        if not uv and self.wraps(mat):
            circ = max(r for r, _ in prof) * (a1 - a0) * (sx + sz) / 2
            fuv = [[(circ * i / n, acc[j]), (circ * (i + 1) / n, acc[j]), (circ * (i + 1) / n, acc[j + 1]), (circ * i / n, acc[j + 1])] for i in range(n) for j in range(m - 1)]
            self.add(mat, v, F, smooth, fuv=fuv)
        else: self.add(mat, v, F, smooth, U if uv else None)
        if cap and full:
            for j, up in ((0, False), (m - 1, True)):
                r, h = prof[j]
                if r <= 0: continue
                ring = [(x + math.sin(a0 + TAU * i / n) * r * sx, y + h, z + math.cos(a0 + TAU * i / n) * r * sz) for i in range(n)]
                f = list(range(n))
                self.add(mat, ring, [f if up else f[::-1]], False)

    def cyl(self, mat, x, y, z, r, h, n=12, r2=None, cap=True, bev=0):
        r2 = r if r2 is None else r2
        if not bev and cap and self.micro and n >= 8 and min(r, r2) >= 0.04 and h >= 0.03:
            bev = min(self.soft(mat, (r * 2, h, r * 2)), min(r, r2) * 0.3)
        if bev:
            prof = [(r - bev, 0), (r, bev), (r2, h - bev), (r2 - bev, h)]
        else:
            prof = [(r, 0), (r2, h)]
        self.lathe(mat, prof, x, y, z, n, cap=cap)

    def rod(self, mat, a, b, r, n=8, r2=None, cap=True):
        with self.along(a, b) as l:
            self.cyl(mat, 0, 0, 0, r, l, n, r2, cap)

    def beam(self, mat, a, b, w, d=None, bev=0):
        with self.along(a, b) as l:
            self.box(mat, 0, l / 2, 0, w, l, d or w, bev)

    def sphere(self, mat, x, y, z, r, n=12, m=8, s=(1, 1, 1), lo=-PI / 2, hi=PI / 2):
        prof = [(max(1e-4, math.cos(lo + (hi - lo) * j / m)) * r, math.sin(lo + (hi - lo) * j / m) * r * s[1]) for j in range(m + 1)]
        self.lathe(mat, prof, x, y, z, n, sx=s[0], sz=s[2])

    def torus(self, mat, x, y, z, R, r, n=20, m=6, a0=0, a1=TAU):
        prof = [(R + math.cos(-PI + TAU * j / m) * r, math.sin(-PI + TAU * j / m) * r) for j in range(m + 1)]
        self.lathe(mat, prof, x, y, z, n, a0, a1)

    def tube(self, mat, pts, r, n=6, cap=False, smooth=True, ribs=0):
        """Sweep a circle along a polyline. r may be a function of u in 0..1."""
        P = [V(p) for p in pts]
        if len(P) < 2: return
        t0 = (P[1] - P[0]).normalized()
        up = Vector((0, 1, 0)) if abs(t0.y) < 0.9 else Vector((1, 0, 0))
        N = t0.cross(up).normalized()
        v, F = [], []
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            N = (N - t * N.dot(t))
            if N.length < 1e-5: N = t.orthogonal()
            N.normalize(); B = t.cross(N)
            u = i / (len(P) - 1)
            rr = r(u) if callable(r) else r
            if ribs: rr *= 1 + (ribs if i % 2 else -ribs)
            for k in range(n):
                a = TAU * k / n
                v.append(p + (N * math.cos(a) + B * math.sin(a)) * rr)
        for i in range(len(P) - 1):
            for k in range(n):
                k2 = (k + 1) % n
                F.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
        if self.wraps(mat): self.skin(mat, v, F, len(P), n, True, smooth)
        else: self.add(mat, v, F, smooth)
        if cap:
            self.add(mat, v[:n], [list(range(n))[::-1]]); self.add(mat, v[-n:], [list(range(n))])

    def cable(self, mat, a, b, sag=0.3, r=0.015, seg=10, n=5, wob=0.0):
        a, b = V(a), V(b)
        ph = self.rand(0, 6)
        pts = []
        for i in range(seg + 1):
            u = i / seg; w = 4 * u * (1 - u)
            p = a.lerp(b, u); p.y -= sag * w
            if wob: p.x += math.sin(u * 7 + ph) * wob * w; p.z += math.cos(u * 5 + ph) * wob * w
            pts.append(p)
        self.tube(mat, pts, r, n)

    def spline(self, mat, pts, r, seg=6, n=6, **kw):
        self.tube(mat, catmull(pts, seg), r, n, **kw)

    def pipe(self, mat, pts, r, n=10, bend=0.2):
        """Polyline with rounded corners."""
        P = [V(p) for p in pts]; out = [P[0]]
        for i in range(1, len(P) - 1):
            a, b, c = P[i - 1], P[i], P[i + 1]
            d = min(bend, (a - b).length / 2, (c - b).length / 2)
            p0, p1 = b + (a - b).normalized() * d, b + (c - b).normalized() * d
            for k in range(5):
                u = k / 4
                out.append(p0.lerp(b, u).lerp(b.lerp(p1, u), u))
        out.append(P[-1])
        self.tube(mat, out, r, n)

    def extrude(self, mat, poly, h, y=0, smooth=False, caps=True, bev=None):
        """Extrude a 2D polygon [(x, z)] upward from y by h."""
        area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))
        if area > 0: poly = poly[::-1]   # want clockwise in (x,z) = ccw seen from above
        n = len(poly)
        if bev is None and caps and not smooth and self.micro:
            xs, zs = [p[0] for p in poly], [p[1] for p in poly]
            bev = self.soft(mat, (max(xs) - min(xs), h, max(zs) - min(zs)))
        if bev:
            P = [Vector(p) for p in poly]
            E_ = [(P[(i + 1) % n] - P[i]) for i in range(n)]
            b = min(bev, h * 0.3, min(e.length for e in E_) * 0.3)
            if b > 1e-4:
                # Outward normal of each edge for this winding.
                O = [Vector((-e.y, e.x)).normalized() for e in E_]
                inner = []
                for i in range(n):
                    a, c = O[i - 1], O[i]; m = (a + c)
                    m = m.normalized() if m.length > 1e-5 else a
                    inner.append(P[i] - m * (b / max(0.5, m.dot(a))))
                R = lambda Q, hh: [(q.x, y + hh, q.y) for q in Q]
                v = R(P, b) + R(P, h - b) + R(inner, 0) + R(inner, h)
                F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
                F += [(2 * n + i, 2 * n + (i + 1) % n, (i + 1) % n, i) for i in range(n)]
                F += [(n + i, n + (i + 1) % n, 3 * n + (i + 1) % n, 3 * n + i) for i in range(n)]
                self.add(mat, v, F, False)
                self.add(mat, v[3 * n:], [list(range(n))]); self.add(mat, v[2 * n:3 * n], [list(range(n))[::-1]])
                return
        v = [(p[0], y, p[1]) for p in poly] + [(p[0], y + h, p[1]) for p in poly]
        F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        self.add(mat, v, F, smooth)
        if caps:
            self.add(mat, v[n:], [list(range(n))]); self.add(mat, v[:n], [list(range(n))[::-1]])

    def side(self, mat, poly, w, x=0, smooth=False, bev=None):
        """Extrude a side profile [(z, y)] along X, centred on x."""
        with self.at(x, 0, 0, roll=PI / 2):
            # local (lx, ly, lz) -> (-ly, lx, lz)
            self.extrude(mat, [(p[1], p[0]) for p in poly], w, -w / 2, smooth, bev=bev)

    def front(self, mat, poly, d, z=0, smooth=False, bev=None):
        """Extrude a front profile [(x, y)] along Z, centred on z."""
        with self.at(0, 0, z, pitch=PI / 2):
            # local (lx, ly, lz) -> (lx, -lz, ly)
            self.extrude(mat, [(p[0], -p[1]) for p in poly], d, -d / 2, smooth, bev=bev)

    def grid(self, mat, f, nu, nv, smooth=True, uv=None, flip=False):
        """Surface f(u, v) -> (x, y, z). Front face is where u x v points (u right, v up => +Z)."""
        vs, U, F = [], [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, w = i / nu, j / nv
                vs.append(f(u, w)); U.append(uv(u, w) if uv else (u, w))
        for j in range(nv):
            for i in range(nu):
                a = j * (nu + 1) + i
                q = (a, a + 1, a + nu + 2, a + nu + 1)
                F.append(q[::-1] if flip else q)
        if uv is None and self.wraps(mat):
            P = [Vector(q) for q in vs]; w = nu + 1; A, C = [0.0], [0.0]
            for i in range(1, w): A.append(A[-1] + (P[(nv // 2) * w + i] - P[(nv // 2) * w + i - 1]).length)
            for j in range(1, nv + 1): C.append(C[-1] + (P[j * w + nu // 2] - P[(j - 1) * w + nu // 2]).length)
            U = [(A[i], C[j]) for j in range(nv + 1) for i in range(w)]
        self.add(mat, vs, F, smooth, U if uv or self.wraps(mat) else None)

    def loft(self, mat, rings, smooth=True, closed=True, caps=True, uv=None):
        """Skin a list of equal-length rings. Rings run ccw seen from the end the loft travels toward."""
        n = len(rings[0]); vs = [p for r in rings for p in r]; F = []
        for i in range(len(rings) - 1):
            for k in range(n if closed else n - 1):
                k2 = (k + 1) % n
                F.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
        if uv is None and self.wraps(mat): self.skin(mat, vs, F, len(rings), n, closed, smooth)
        else: self.add(mat, vs, F, smooth, uv)
        if caps and closed:
            self.add(mat, list(rings[0]), [list(range(n))[::-1]]); self.add(mat, list(rings[-1]), [list(range(n))])

    def rbox(self, mat, x, y, z, sx, sy, sz, r=0.05, n=3, **kw):
        """Soft rounded box (cushions)."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, sx * .45, sy * .45, sz * .45), segments=n, affect='EDGES', profile=0.5)
        with self.at(x, y, z, **kw):
            self.bm(mat, bm, True)

    def rock(self, mat, x, y, z, r, s=(1, 1, 1), sub=1, jag=0.3, smooth=False):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        for v in bm.verts:
            k = 1 + self.rand(-jag, jag)
            v.co = Vector((x + v.co.x * s[0] * k, y + v.co.y * s[1] * k, z + v.co.z * s[2] * k))
        self.bm(mat, bm, smooth)

    def ring_of(self, n, R, a0=0, a1=TAU, cx=0, cz=0):
        """Yield (i, x, z, yaw) around a circle; yaw faces outward."""
        for i in range(n):
            a = a0 + (a1 - a0) * i / n
            yield i, cx + math.sin(a) * R, cz + math.cos(a) * R, a

    # ------------------------------------------------------------ instances
    def instance(self, proto, x, y, z, yaw=0, s=1, pitch=0, roll=0):
        """Place a copy of prototype group `proto` (authored at the origin)."""
        sc = s if isinstance(s, (tuple, list)) else (s, s, s)
        m = self.xf @ Matrix.Translation((x, y, z)) @ rot(yaw, pitch, roll) @ Matrix.Diagonal((*sc, 1))
        self.inst.append((proto, m))

    # ------------------------------------------------------------ output
    def _mesh(self, name, keys, origin):
        me = bpy.data.meshes.new(name)
        verts, faces, sm, mi, uvs, cn, cols = [], [], [], [], [], {}, []
        ox, oy, oz = origin
        painted = any(key in self.col for key in keys)
        for k, key in enumerate(keys):
            vs, fs, ss, us = self.parts[key]
            o = len(verts)
            if painted:
                C = self.col.get(key)
                if C is None: cols.extend([(1, 1, 1)] * len(vs))
                elif self.shade and key[1] in self.shaded:
                    for p, c in zip(vs, C):
                        s = self.shade(name, key[1], p); s = s if isinstance(s, tuple) else (s, s, s)
                        cols.append((c[0] * s[0], c[1] * s[1], c[2] * s[2]))
                else: cols.extend(C)
            for i, n in self.nrm.get(key, {}).items(): cn[o + i] = (n[0], -n[2], n[1])
            me.materials.append(self.mats[key[1]])
            verts.extend((p[0] - ox, -(p[2] - oz), p[1] - oy) for p in vs)
            for f, s, u in zip(fs, ss, us):
                faces.append([o + i for i in f]); sm.append(s); mi.append(k)
                if u is None:
                    a, b, c = vs[f[0]], vs[f[1]], vs[f[2]]
                    e1 = (b[0] - a[0], b[1] - a[1], b[2] - a[2]); e2 = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
                    nx = abs(e1[1] * e2[2] - e1[2] * e2[1]); ny = abs(e1[2] * e2[0] - e1[0] * e2[2]); nz = abs(e1[0] * e2[1] - e1[1] * e2[0])
                    if nx >= ny and nx >= nz: u = [(vs[i][2], vs[i][1]) for i in f]
                    elif ny >= nz: u = [(vs[i][0], vs[i][2]) for i in f]
                    else: u = [(vs[i][0], vs[i][1]) for i in f]
                uvs.extend(u)
        me.from_pydata(verts, [], faces)
        me.polygons.foreach_set('use_smooth', sm)
        me.polygons.foreach_set('material_index', mi)
        lay = me.uv_layers.new(name='UVMap')
        lay.data.foreach_set('uv', [c for u in uvs for c in u])
        if cn:
            me.update()
            # Custom normals make Blender smooth the whole mesh, so every other corner is pinned
            # to the normal it had, flat or smooth. Leaving them at (0, 0, 0) rounds off plain boxes.
            own = [0.0] * (3 * len(me.loops)); me.corner_normals.foreach_get('vector', own)
            out = []
            for f in faces:
                for i in f:
                    n = cn.get(i)
                    if n is None: c = 3 * len(out); n = own[c:c + 3]
                    out.append(n)
            me.normals_split_custom_set(out)
        if painted:
            a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', [c for q in cols for c in (q[0], q[1], q[2], 1.0)])
            me.color_attributes.active_color = a; me.color_attributes.render_color_index = 0
        me.validate(clean_customdata=False)
        me.update()
        return me

    def build(self):
        C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        Ci = C.inverted()
        self.objs = {}
        protos = {p for p, _ in self.inst}
        col = bpy.context.scene.collection
        for g, props in self.groups.items():
            keys = [k for k in self.parts if k[0] == g]
            if not keys: continue
            props = dict(props); o = props.pop('origin', (0, 0, 0))
            me = self._mesh(g, keys, o)
            if props.pop('autosmooth', 0):
                me.set_sharp_from_angle(angle=math.radians(50))
            if g in protos:
                self.objs[g] = (me, props); continue
            ob = bpy.data.objects.new(g, me); col.objects.link(ob); ob.location = mxb.G(*o)
            for k, v in props.items(): ob[k] = v
            self.objs[g] = ob
        for i, (p, m) in enumerate(self.inst):
            me, props = self.objs[p]
            ob = bpy.data.objects.new(f'{p}.{i:03d}', me); col.objects.link(ob); ob.matrix_world = C @ m @ Ci
            for k, v in props.items(): ob[k] = v
        for k, v in self.extra.items(): bpy.context.scene[k] = v
        return self.objs

    def export(self, name=None, **kw):
        if not hasattr(self, 'objs'): self.build()
        n = 0
        for (g, _), P in self.parts.items():
            n += sum(len(f) - 2 for f in P[1])
        print(f'[{self.name}] unique tris {n}, parts {len(self.parts)}, instances {len(self.inst)}')
        if self.col: kw.update(export_vertex_color='ACTIVE', export_all_vertex_colors=False)
        return mxb.export(OUT + (name or self.name) + '.glb', export_gpu_instances=False, **kw)


def catmull(pts, seg=6):
    P = [V(p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(seg):
            t = k / seg
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2])
    return out


def rrect(w, h, r, n=4):
    """Rounded rectangle outline, ccw in (x, y)."""
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, PI / 2), (-w / 2 + r, -h / 2 + r, PI), (w / 2 - r, -h / 2 + r, 3 * PI / 2)):
        for i in range(n + 1):
            a = a0 + PI / 2 * i / n
            out.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return out
