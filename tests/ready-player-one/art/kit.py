"""Modelling kit on top of Blender's bmesh. Coordinates are game space: x right, y up, z forward.
Run through build.py inside Blender."""
import bpy, bmesh, math, random, os, sys
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack

def lin(c):
    if isinstance(c, str):
        c = c.lstrip('#'); c = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        return tuple(x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
    return tuple(c)

def M(col, r=0.6, m=0.0, e=0.0, slot=0): return (lin(col), r, m, e, slot)
def PAINT(slot=1, k=1.0, r=0.4, m=0.0, e=0.0): return ((0.5 * k,) * 3, r, m, e, slot)
# shared palette
STEEL = M('#9aa0a8', 0.35, 1); CHROME = M('#d8dce2', 0.15, 1); IRON = M('#3a3c40', 0.5, 0.9); GOLD = M('#e0b050', 0.28, 1)
COPPER = M('#c87848', 0.3, 1); BRONZE = M('#a87840', 0.4, 1); BLACK = M('#18181a', 0.5); RUBBER = M('#141414', 0.85)
WHITE = M('#d8d6d0', 0.5); WOOD = M('#6a4426', 0.6); DWOOD = M('#3a2414', 0.55); LWOOD = M('#a07a50', 0.6)
GLASS = M('#101820', 0.08, 0.6); STONE = M('#77736c', 0.9); DSTONE = M('#3c3b3e', 0.85); BONE = M('#cfc4a8', 0.6)
RED = M('#a01818', 0.4); BLUE = M('#1c3c8c', 0.4); BEIGE = M('#c8bca0', 0.5); LEATHER = M('#4a2c18', 0.6)
def glow(c, e=0.5): return M(c, 0.4, 0, e)

def T(x=0, y=0, z=0): return Matrix.Translation((x, y, z))
def R(x=0, y=0, z=0): return Euler((math.radians(x), math.radians(y), math.radians(z)), 'ZXY').to_matrix().to_4x4()
def S(x, y=None, z=None): return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))

# Models repeated by the hundred keep most of their edges sharp.
BEVELS = {'trailer': 2, 'container': 1, 'rv': 4, 'airstream': 2, 'bookwall': 4, 'bookshelf': 4, 'pod': 4, 'arcade': 4, 'goldbars': 0, 'cubicle': 6, 'schooldesk': 6, 'compbank': 6, 'compbank2': 6, 'compbank3': 6}
def qext(v): return int(max(1, min(255, round((math.log2(max(v, 1e-3)) + 10) * 16))))  # half extent, 1 mm to 60 m

class Model:
    def __init__(self, name, ao=1.0, ground=True, sharp=40, dist=None):
        self.name, self.ao, self.ground, self.sharp, self.dist = name, ao, ground, sharp, dist
        self.parts = []  # (bm, mat, tag)
        self.stack = [Matrix.Identity(4)]; self.tag = 0; self.pivot = {}
        self.shape = {}  # bm -> (kind, inverse transform, half extents, wants a micro-bevel)
    # ---- transforms
    def push(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
        sc = S(*s) if isinstance(s, (tuple, list)) else S(s)
        self.stack.append(self.stack[-1] @ T(x, y, z) @ R(rx, ry, rz) @ sc); return self
    def pop(self): self.stack.pop(); return self
    def at(self, *a, **k):
        m = self
        class C:
            def __enter__(s): m.push(*a, **k); return m
            def __exit__(s, *e): m.pop()
        return C()
    def part(self, tag, pivot=(0, 0, 0)):
        self.tag = tag; self.pivot[tag] = tuple(self.stack[-1] @ Vector(pivot)); return self
    def add(self, bm, mat, xf=None, smooth=True):
        bmesh.ops.transform(bm, matrix=self.stack[-1] @ (xf or Matrix.Identity(4)), verts=bm.verts)
        self.parts.append((bm, mat, self.tag, smooth)); return bm
    def mirror(self, fn):
        fn(1)
        self.stack.append(self.stack[-1] @ S(-1, 1, 1)); n = len(self.parts); fn(-1)
        for bm, *_ in self.parts[n:]: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        self.pop()

    # ---- primitives. Boxes are centred unless base=True.
    def box(self, mat, x, y, z, w, h, d, bev=0.0, seg=1, rx=0, ry=0, rz=0, taper=None, base=False):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z *= taper[1]
            v.co.x *= w; v.co.y *= h; v.co.z *= d
        if bev > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, min(w, h, d) * 0.45), segments=seg, affect='EDGES', profile=0.5)
        xf = T(x, y + (h / 2 if base else 0), z) @ R(rx, ry, rz); self.add(bm, mat, xf)
        self.track(bm, mat, xf, 'box', (w / 2, h / 2, d / 2), bev <= 0, taper)
        return bm
    def track(self, bm, mat, xf, kind, half, raw=False, taper=None):
        if type(self) is not Model or mat[3] > 0 or min(half) < 1e-4: return
        W = self.stack[-1] @ xf; sc = sum(abs(s) for s in W.to_scale()) / 3
        self.shape[bm] = (kind, W.inverted_safe(), tuple(v * sc for v in half), sc, raw and len(bm.verts) == 8, taper)
    def lathe(self, mat, prof, x=0, y=0, z=0, seg=16, rx=0, ry=0, rz=0, s=1, arc=360, cap=True, smooth=True):
        """prof: [(r, y)] bottom to top."""
        bm = bmesh.new(); full = arc >= 360; n = seg if full else seg + 1; rings = []
        for r, h in prof:
            if r < 1e-6: rings.append([bm.verts.new((0, h, 0))])
            else: rings.append([bm.verts.new((r * math.sin(math.radians(arc) * i / seg), h, r * math.cos(math.radians(arc) * i / seg))) for i in range(n)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % n
                if len(a) == 1 and len(b) == 1: continue
                if len(a) == 1: bm.faces.new((a[0], b[j], b[i]))
                elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
                else: bm.faces.new((a[i], a[j], b[j], b[i]))
        if cap and full:
            if len(rings[0]) > 2: bm.faces.new(rings[0][::-1])
            if len(rings[-1]) > 2: bm.faces.new(rings[-1])
        sc = S(*s) if isinstance(s, (tuple, list)) else S(s)
        xf = T(x, y, z) @ R(rx, ry, rz) @ sc; self.add(bm, mat, xf, smooth)
        if full and s == 1 and type(self) is Model:  # drum-like turnings wear at their rims
            R0 = max(p[0] for p in prof); y0, y1 = min(p[1] for p in prof), max(p[1] for p in prof)
            side = [p for p in prof if p[0] > 1e-6]
            if side and y1 - y0 > 1e-3 and min(p[0] for p in side) > R0 * 0.85: self.track(bm, mat, xf @ T(0, (y0 + y1) / 2, 0), 'cyl', (R0, (y1 - y0) / 2, R0))
        return bm
    def cyl(self, mat, x, y, z, r, h, r2=None, seg=12, **k):
        """centred cylinder along y"""
        bm = self.lathe(mat, [(r, -h / 2), (r if r2 is None else r2, h / 2)], x, y, z, seg, **k)
        return bm
    def ball(self, mat, x, y, z, r, s=1, seg=12, rings=8, **k):
        return self.lathe(mat, [(r * math.sin(math.pi * i / rings) if 0 < i < rings else 0, -r * math.cos(math.pi * i / rings)) for i in range(rings + 1)], x, y, z, seg, s=s, **k)
    def torus(self, mat, x, y, z, R0, r, seg=24, n=8, arc=360, **k):
        bm = bmesh.new(); full = arc >= 360; cnt = seg if full else seg + 1; vs = []
        for i in range(cnt):
            a = math.radians(arc) * i / seg
            vs.append([bm.verts.new(((R0 + r * math.cos(b)) * math.sin(a), r * math.sin(b), (R0 + r * math.cos(b)) * math.cos(a))) for b in [2 * math.pi * j / n for j in range(n)]])
        for i in range(seg):
            A, B = vs[i], vs[(i + 1) % cnt]
            for j in range(n): bm.faces.new((A[j], B[j], B[(j + 1) % n], A[(j + 1) % n]))
        return self.add(bm, mat, T(x, y, z) @ R(k.get('rx', 0), k.get('ry', 0), k.get('rz', 0)) @ (S(*k['s']) if 's' in k else S(1)))
    def tube(self, mat, pts, rad, seg=8, cap=True, flat=1.0, up=None):
        P = [Vector(p) for p in pts]; n = len(P); bm = bmesh.new(); rings = []; A = None
        for i, p in enumerate(P):
            t = (P[min(n - 1, i + 1)] - P[max(0, i - 1)]).normalized()
            if A is None:
                A = Vector(up or (0, 1, 0)).cross(t)
                if A.length < 1e-3: A = Vector((1, 0, 0)).cross(t)
                if A.length < 1e-3: A = Vector((0, 0, 1)).cross(t)
            A = (A - t * A.dot(t)).normalized(); B = t.cross(A)
            u = i / (n - 1); r = rad(u) if callable(rad) else rad[i] if isinstance(rad, (list, tuple)) else rad
            rings.append([bm.verts.new(p + A * math.cos(a) * r + B * math.sin(a) * r * flat) for a in [2 * math.pi * j / seg for j in range(seg)]])
        for a, b in zip(rings, rings[1:]):
            for j in range(seg): bm.faces.new((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]))
        if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        return self.add(bm, mat)
    def rod(self, mat, a, b, r, r2=None, seg=8): return self.tube(mat, [a, b], [r, r if r2 is None else r2], seg)
    def ext(self, mat, poly, depth, x=0, y=0, z=0, bev=0.0, axis='z', rx=0, ry=0, rz=0, seg=1, s=1):
        """Extrude a 2D outline, centred on the extrusion axis. axis z: (x,y); axis x: (z,y); axis y: (x,z)."""
        bm = bmesh.new(); h = depth / 2
        def P(u, v, w): return (u, v, w) if axis == 'z' else (w, v, u) if axis == 'x' else (u, w, v)
        a = [bm.verts.new(P(u, v, -h)) for u, v in poly]; b = [bm.verts.new(P(u, v, h)) for u, v in poly]
        bm.faces.new(a); bm.faces.new(b)
        for i in range(len(a)): j = (i + 1) % len(a); bm.faces.new((a[i], a[j], b[j], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bev > 0:
            ed = [e for e in bm.edges if e.calc_face_angle(0) > 0.6]
            bmesh.ops.bevel(bm, geom=ed, offset=bev, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)
        sc = S(*s) if isinstance(s, (tuple, list)) else S(s)
        xf = T(x, y, z) @ R(rx, ry, rz) @ sc; self.add(bm, mat, xf)
        if bev <= 0 and len(bm.verts) <= 80: self.track(bm, mat, xf, 'ext', (depth / 2,) * 3, True)
        return bm
    def loft(self, mat, secs, cap=True, closed=True, smooth=True):
        """secs: list of equal-length rings of 3D points."""
        bm = bmesh.new(); R_ = [[bm.verts.new(p) for p in s] for s in secs]; n = len(secs[0])
        for a, b in zip(R_, R_[1:]):
            for j in range(n if closed else n - 1): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        if cap and closed: bm.faces.new(R_[0]); bm.faces.new(R_[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(bm, mat, smooth=smooth)
    def hull(self, mat, st, seg=16, axis='z', **k):
        """st: [(t, cx, cy, rx, ry, power)] superellipse sections along an axis."""
        secs = []
        for s_ in st:
            t, cx, cy, rx, ry = s_[:5]; p = s_[5] if len(s_) > 5 else 2
            ring = []
            for i in range(seg):
                a = 2 * math.pi * i / seg; c, sn = math.cos(a), math.sin(a)
                u = cx + rx * math.copysign(abs(c) ** (2 / p), c); v = cy + ry * math.copysign(abs(sn) ** (2 / p), sn)
                ring.append((u, v, t) if axis == 'z' else (u, t, v) if axis == 'y' else (t, v, u))
            secs.append(ring)
        return self.loft(mat, secs, **k)
    def poly(self, mat, verts, faces, smooth=False):
        bm = bmesh.new(); V = [bm.verts.new(v) for v in verts]
        for f in faces: bm.faces.new([V[i] for i in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(bm, mat, smooth=smooth)
    def rock(self, mat, x, y, z, r, s=(1, 1, 1), seed=0, sub=2, amp=0.3):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
        for v in bm.verts:
            d = v.co.normalized(); k = 1 + amp * noise.fractal(d * 1.3 + o, 1.0, 2.0, 4)
            v.co = Vector((d.x * s[0], d.y * s[1], d.z * s[2])) * r * k
        return self.add(bm, mat, T(x, y, z))
    def subsurf(self, bm, levels=1):
        self.shape.pop(bm, None)
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
        md = ob.modifiers.new('s', 'SUBSURF'); md.levels = levels
        dg = bpy.context.evaluated_depsgraph_get(); bm.clear(); bm.from_mesh(ob.evaluated_get(dg).to_mesh())
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return bm
    def displace(self, bm, amp, freq=1.0, cuts=0, seed=0):
        self.shape.pop(bm, None)
        if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
        bm.normal_update(); o = Vector((seed, seed * 2, 0))
        for v in bm.verts: v.co += v.normal * amp * noise.fractal(v.co * freq + o, 1.0, 2.0, 3)
        return bm
    def cut(self, bm, cutter):
        """Boolean difference; cutter is removed."""
        def ob(b):
            me = bpy.data.meshes.new('b'); b.to_mesh(me); o = bpy.data.objects.new('b', me); bpy.context.scene.collection.objects.link(o); return o
        A, B = ob(bm), ob(cutter); md = A.modifiers.new('c', 'BOOLEAN'); md.object = B; md.operation = 'DIFFERENCE'; md.solver = 'EXACT'
        dg = bpy.context.evaluated_depsgraph_get(); bm.clear(); bm.from_mesh(A.evaluated_get(dg).to_mesh())
        for o in (A, B): me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        self.parts = [p for p in self.parts if p[0] is not cutter]; return bm

    def soften(self):
        """Give the larger sharp-edged parts a micro-bevel, within a budget per model."""
        if not self.shape: return
        pts = np.array([v.co[:] for bm, *_ in self.parts for v in bm.verts]); size = float((pts.max(0) - pts.min(0)).max())
        todo = []
        for bm, mat, *_ in self.parts:
            s = self.shape.get(bm)
            if not s or not s[4] or mat[1] < 0.15: continue
            if s[0] == 'box':
                a = sorted(s[2]); thin, mid = a[0] * 2, a[1] * 2
                if len(bm.verts) != 8: continue
            else:
                thin = s[2][0] * 2; co = np.array([v.co[:] for v in bm.verts]); mid = sorted(co.max(0) - co.min(0))[1]
            if thin < max(0.012, size * 0.012) or mid < size * 0.08: continue
            todo.append((mid * mid * thin, id(bm), bm, min(thin * 0.18, max(0.004, min(0.03, size * 0.008)))))
        for _, _, bm, w in sorted(todo, key=lambda t: -t[0])[:BEVELS.get(self.name, 14)]:
            ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.7]
            if ed: bmesh.ops.bevel(bm, geom=ed, offset=w, segments=1, affect='EDGES', profile=0.5, clamp_overlap=True)

    # ---- export
    def bake(self):
        P, N, C, Q, G, I, SL, X, E = [], [], [], [], [], [], [], [], []
        allv, allf = [], []
        cosl = math.cos(math.radians(self.sharp)); own = type(self) is Model
        if own: self.soften()
        for bm, mat, tag, smooth in self.parts:
            shp = self.shape.get(bm) if own else None
            if shp and shp[0] == 'ext': shp = None
            conv = {}
            if own and not shp and mat[3] <= 0:  # how sharply the surface folds outward at each vertex
                bm.normal_update()
                for e in bm.edges:
                    if len(e.link_faces) != 2: continue
                    a = e.calc_face_angle_signed(0)
                    if a > 0.9:
                        for v in e.verts: conv[v] = max(conv.get(v, 0), min(1, (a - 0.9) / 0.6))
                # only meaningful where the mesh is dense enough to hold a gradient
                if conv and len(bm.faces) < 24: conv = {}
            bm.verts.index_update(); conv = {v.index: c for v, c in conv.items()}
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            bm.normal_update(); bm.verts.index_update()
            base = len(allv); allv += [v.co.copy() for v in bm.verts]
            cache = {}
            hard = own and shp and shp[0] == 'box'
            for f in bm.faces:
                if f.calc_area() < 1e-12: continue
                allf.append([base + v.index for v in f.verts])
                for l in f.loops:
                    n = f.normal.copy()
                    if smooth:
                        n = Vector()
                        for g in l.vert.link_faces:
                            if g.normal.dot(f.normal) > cosl:
                                a = g.calc_area() + 1e-9
                                n += g.normal * (a * a if hard else a)  # flat faces stay flat; the bevel rolls between them
                        n = n.normalized() if n.length > 0 else f.normal.copy()
                    key = (l.vert.index, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                    if key not in cache:
                        cache[key] = len(P); P.append(l.vert.co[:]); N.append(n[:]); C.append(mat[0]); Q.append([mat[1], mat[2], mat[3], 1]); G.append(tag); SL.append(mat[4])
                        if own:
                            X.append(int(conv.get(l.vert.index, 0) * 255))
                            if shp:
                                kind, inv, half, sc, _, tp = shp; q = (inv @ l.vert.co) * sc
                                if tp: u = q[1] / half[1] / 2 + 0.5; q = (q[0] / (1 + (tp[0] - 1) * u), q[1], q[2] / (1 + (tp[1] - 1) * u))
                                E.append([max(-127, min(127, round(q[i] / half[i] * 127))) for i in range(3)] + [qext(half[0]), qext(half[1]), 0 if kind == 'cyl' else qext(half[2])])
                            else: E.append([0] * 6)
                    I.append(cache[key])
            bm.free()
        self.shape = {}
        P, N, C, Q = map(np.array, (P, N, C, Q)); G = np.array(G); I = np.array(I)
        lo, hi = P.min(0), P.max(0)
        if self.ao > 0:
            if self.ground:
                e = (hi - lo).max() * 3; b = len(allv); y = lo[1] - 1e-3
                allv += [Vector((-e, y, -e)), Vector((e, y, -e)), Vector((e, y, e)), Vector((-e, y, e))]; allf.append([b, b + 1, b + 2, b + 3])
            tree = BVHTree.FromPolygons(allv, allf)
            dist = self.dist or float((hi - lo).max()) * 0.35
            K = 20; dirs = []
            for i in range(K):
                u = (i + 0.5) / K; a = i * 2.39996; r = math.sqrt(u); dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
            dirs = np.array(dirs); eps = dist * 0.004; memo = {}
            for i in range(len(P)):
                k = (round(P[i][0], 3), round(P[i][1], 3), round(P[i][2], 3), round(N[i][0], 1), round(N[i][1], 1), round(N[i][2], 1))
                if k not in memo:
                    n = N[i]; t = np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0]); t /= np.linalg.norm(t) + 1e-9; b = np.cross(n, t)
                    o = Vector(P[i] + n * eps); occ = 0.0
                    for d in dirs @ np.array([t, b, n]):
                        h = tree.ray_cast(o, Vector(d), dist)
                        if h[0] is not None: occ += 1 - (h[3] / dist) ** 2
                    memo[k] = 1 - self.ao * 0.85 * occ / K
                Q[i, 3] = memo[k]
        d = dict(P=P, N=N, C=C, Q=Q, G=G, I=I, slot=np.array(SL))
        if own: d['X'] = np.array(X); d['E'] = np.array(E)
        return d

def export(models, fname):
    pk = Pack(); pk.meta = {'m': {}}
    total = 0
    for m in models:
        d = m.bake() if isinstance(m, Model) else m['d']; name = m.name if isinstance(m, Model) else m['name']
        P, N, C, Q, G, I = d['P'], d['N'], d['C'], d['Q'], d['G'], d['I']
        # order triangles by part
        tri = I.reshape(-1, 3); tg = G[tri[:, 0]]; o = np.argsort(tg, kind='stable'); tri, tg = tri[o], tg[o]
        parts = []
        for t in np.unique(tg):
            w = np.where(tg == t)[0]; pv = (m.pivot if isinstance(m, Model) else m.get('pivot', {})).get(int(t), (0, 0, 0))
            parts.append([int(t), int(w[0]) * 3, len(w) * 3, [round(float(c), 4) for c in pv]])
        lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2; sc = float(np.abs(P - c).max()) or 1
        v = np.zeros(len(P), np.dtype([('p', '<i2', 3), ('g', 'u1'), ('x', 'u1'), ('n', 'i1', 4), ('c', 'u1', 4), ('q', 'u1', 4)]))
        v['p'] = np.round((P - c) / sc * 32767); v['g'] = G; v['n'][:, :3] = np.round(N * 127)
        if 'X' in d: v['x'] = d['X']
        if 'E' in d: v['n'][:, 3] = d['E'][:, 0]
        v['c'][:, :3] = np.round(np.sqrt(np.clip(C, 0, 1)) * 255); v['c'][:, 3] = d.get('slot', 0); v['q'] = np.round(np.clip(Q, 0, 1) * 255)
        e = dict(c=[round(float(x), 4) for x in c], sc=sc, lo=[round(float(x), 3) for x in lo], hi=[round(float(x), 3) for x in hi],
                 v=pk.add(v.view('u1'), 'u1'), i=pk.add(tri, '<u2' if len(P) < 65536 else '<u4'), w=2 if len(P) < 65536 else 4, parts=parts)
        if 'E' in d and d['E'].any():
            E = d['E']; e['e'] = pk.add(np.stack([E[:, 1] + 128, E[:, 2] + 128, E[:, 3], E[:, 4], E[:, 5]], 1), 'u1')
        if 'W' in d: e['sw'] = pk.add(d['W'], 'u1'); e['sj'] = pk.add(d['J'], 'u1')
        pk.meta['m'][name] = e; total += len(tri)
        print(f'  {name}: {len(tri)} tris')
        if isinstance(m, Model) and hasattr(m, 'extra'): e.update(m.extra)
    print(fname, total, 'tris'); pk.save(fname)
    return pk

# ---- registry used by the model scripts
REG = []
def mdl(name, **k):
    def deco(fn):
        m = Model(name, **k); random.seed(name); fn(m); REG.append(m); return fn
    return deco
def _two(self, bm):
    c = bm.copy(); bmesh.ops.reverse_faces(c, faces=c.faces)
    p = [p for p in self.parts if p[0] is bm][0]; self.parts.append((c, p[1], p[2], p[3])); return bm
Model.two = _two
def _legs(self, mat, w, d, h, t=0.05, y=0, r=False):
    for sx in (-1, 1):
        for sz in (-1, 1):
            if r: self.cyl(mat, sx * w / 2, y + h / 2, sz * d / 2, t / 2, h, seg=8)
            else: self.box(mat, sx * w / 2, y + h / 2, sz * d / 2, t, h, t)
Model.legs = _legs
def _wheel(self, x, y, z, r, w, hub=CHROME, seg=16):
    self.lathe(RUBBER, [(r * 0.6, -w / 2), (r * 0.9, -w / 2), (r, -w * 0.3), (r, w * 0.3), (r * 0.9, w / 2), (r * 0.6, w / 2)], x, y, z, seg, rz=90, cap=False)
    s = 1 if x > 0 else -1
    self.lathe(hub, [(r * 0.62, -w * 0.4), (r * 0.62, w * 0.35), (r * 0.45, w * 0.25), (r * 0.15, w * 0.42), (0, w * 0.42)], x, y, z, seg, rz=-90 * s)
Model.wheel = _wheel
def _greeble(self, mat, x, y, z, w, h, d, n=10, axis='y', s=0.1):
    for _ in range(n):
        a, b, c = random.uniform(0.4, 1.5) * s, random.uniform(0.2, 0.8) * s, random.uniform(0.4, 1.5) * s
        if axis == 'y': self.box(mat, x + random.uniform(-w, w) / 2, y + b / 2, z + random.uniform(-d, d) / 2, a, b, c)
        elif axis == 'x': self.box(mat, x, y + random.uniform(-h, h) / 2, z + random.uniform(-d, d) / 2, b, a, c)
        else: self.box(mat, x + random.uniform(-w, w) / 2, y + random.uniform(-h, h) / 2, z, a, c, b)
Model.greeble = _greeble
def _blade(self, mat, y0, y1, w, t, curve=0.0, n=6, tip=0.15):
    st = []
    for i in range(n + 1):
        u = i / n; y = y0 + (y1 - y0) * u; k = 1 - 0.25 * u
        if u > 1 - tip: k *= max(0.03, (1 - u) / tip)
        st.append((y, 0, curve * u * u, t * max(k, 0.3), w * k, 1.2))
    return self.hull(mat, st, 4, axis='y', smooth=False)
Model.blade = _blade
P1, P2, P3 = PAINT(1), PAINT(2), PAINT(3)
G1 = PAINT(3, 1, 0.4, 0, 0.5)
GREY = M('#808488', 0.5); DGREY = M('#34363a', 0.5); LGREY = M('#b0b4b8', 0.45); PAPER = M('#d8d0b8', 0.9); GREEN = M('#2c6a30', 0.5)
YELLOW = M('#d8a820', 0.45); RUST = M('#6a3a22', 0.85, 0.3); CLOTH = M('#6a5a48', 0.95); SCREEN = glow('#3a80c0', 0.3); WARM = glow('#ffb060', 0.4)
