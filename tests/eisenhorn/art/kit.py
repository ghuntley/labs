"""Modelling kit run inside Blender. Authoring space is the game's: +Y up, +Z forward.
Every vertex carries colour, roughness, metalness, emission, a surface class and a bone/part id.
Ambient occlusion is ray traced against the finished model with Blender's BVH."""
import bpy, bmesh, math, os, json, struct, zlib, sys, random
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/eisenhorn/assets'))
SRC = os.environ.get('EH_SRC', '/tmp/eh/src')
TAU = math.tau

# surface classes understood by the engine shader
CLS = {'plain': 0, 'metal': 1, 'stone': 2, 'wood': 3, 'cloth': 4, 'leather': 5, 'fur': 6, 'flesh': 7, 'glow': 8, 'tint': 9, 'tintm': 10, 'glass': 11, 'paint': 12, 'tintg': 13, 'bone': 14, 'tintc': 15, 'tintl': 16, 'rock': 17, 'bark': 18, 'ice': 19, 'hull': 20, 'pelt': 21}


def hexc(c):
    if isinstance(c, str):
        c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c)


def M(col, rough=0.6, metal=0.0, cls='plain', glow=0.0):
    return (*hexc(col), rough, metal, CLS[cls], glow)


# palette
IRON = M('#3a3b3e', .45, .9, 'metal'); STEEL = M('#8d9096', .32, 1, 'metal'); DARK = M('#1d1e21', .5, .7, 'metal')
GOLD = M('#c79a45', .3, 1, 'metal'); BRASS = M('#a67c3c', .38, 1, 'metal'); BRONZE = M('#7d5a34', .45, 1, 'metal'); COPPER = M('#a55a36', .4, 1, 'metal')
CHROME = M('#c8ccd2', .18, 1, 'metal'); RUST = M('#6a3a24', .8, .4, 'metal')
STONE = M('#8a857c', .85, 0, 'stone'); STONED = M('#4a4846', .85, 0, 'stone'); STONEL = M('#b5ad9c', .8, 0, 'stone'); OBSID = M('#17171b', .22, .2, 'stone')
WOOD = M('#4a2c1a', .55, 0, 'wood'); WOODL = M('#7a5634', .65, 0, 'wood')
LEATH = M('#2a1c14', .5, 0, 'leather'); LEATHB = M('#151312', .42, 0, 'leather'); LEATHR = M('#5a2a18', .5, 0, 'leather')
CLOTH = M('#2a2624', .9, 0, 'cloth'); RED = M('#6e1414', .85, 0, 'cloth'); CREAM = M('#c9bda0', .9, 0, 'cloth')
BONE = M('#cfc3a4', .55, 0, 'bone'); WAX = M('#d8cba8', .5, 0, 'plain'); PAPER = M('#cbb98e', .9, 0, 'plain'); SEAL = M('#8a1410', .4, 0, 'plain')
RUBBER = M('#151515', .7, 0, 'plain'); GLASS = M('#10161c', .08, .5, 'glass')
TINT = M('#ffffff', .55, 0, 'tint'); TINTM = M('#ffffff', .35, .8, 'tintm'); TINTC = M('#ffffff', .9, 0, 'tintc'); TINTL = M('#ffffff', .5, 0, 'tintl'); TINTG = M('#ffffff', .4, 0, 'tintg', 1.0)


def glow(c, k=1.0): return M(c, .4, 0, 'glow', k)
def paint(c, r=.45, m=.3): return M(c, r, m, 'paint')
def cloth(c): return M(c, .9, 0, 'cloth')
def flesh(c, r=.45): return M(c, r, 0, 'flesh')
def shade(m, k): return (m[0] * k, m[1] * k, m[2] * k, *m[3:])


def T(x=0, y=0, z=0): return Matrix.Translation((x, y, z))
def R(x=0, y=0, z=0, order='YXZ'): return Euler((math.radians(x), math.radians(y), math.radians(z)), order).to_matrix().to_4x4()
def S(x=1, y=None, z=None): return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


def look(d, up=(0, 1, 0)):
    """Matrix taking +Y onto direction d."""
    d = Vector(d).normalized(); return Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()


class Model:
    def __init__(self, name, ao=1.0, ground=False):
        self.name = name; self.parts = []; self.stack = [Matrix.Identity(4)]; self.bone = 0; self.ao = ao; self.ground = ground; self.marks = {}
        self.weightfn = None

    # ---------------------------------------------------------- transforms
    class _Ctx:
        def __init__(s, m, mat): s.m, s.mat = m, mat
        def __enter__(s): s.m.stack.append(s.m.stack[-1] @ s.mat); return s.m
        def __exit__(s, *a): s.m.stack.pop()

    def at(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1, sy=None, sz=None, mat=None):
        m = mat if mat is not None else T(x, y, z) @ R(rx, ry, rz) @ (S(s) if sy is None else S(s, sy, sz))
        return Model._Ctx(self, m)

    def mirror(self, fn):
        fn(1)
        with self.at(mat=S(-1, 1, 1)): fn(-1)

    # ---------------------------------------------------------- core
    def add(self, verts, faces, mat, smooth=40, bevel=0, seg=1, sub=0, bone=None, flat=False, solid=0, wfn=None):
        bm = bmesh.new()
        vs = [bm.verts.new(v) for v in verts]
        for f in faces:
            try: bm.faces.new([vs[i] for i in f])
            except ValueError: pass
        return self.addbm(bm, mat, smooth, bevel, seg, sub, bone, flat, solid, wfn)

    def addbm(self, bm, mat, smooth=40, bevel=0, seg=1, sub=0, bone=None, flat=False, solid=0, wfn=None):
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if solid:
            bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=solid)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(35)]
            if es: bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        if sub:
            me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
            ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
            md = ob.modifiers.new('s', 'SUBSURF'); md.levels = sub; md.render_levels = sub
            dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
            bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
            bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        X = self.stack[-1]
        bmesh.ops.transform(bm, matrix=X, verts=bm.verts)
        if X.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        self._emit(bm, mat, 0 if flat else smooth, self.bone if bone is None else bone, wfn or self.weightfn)
        bm.free()

    def _emit(self, bm, mat, smooth, bone, wfn):
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.normal_update(); bm.verts.ensure_lookup_table(); bm.verts.index_update()
        lim = math.cos(math.radians(smooth)) if smooth else 2
        P, N, I, key = [], [], [], {}
        for f in bm.faces:
            fn = f.normal
            for l in f.loops:
                v = l.vert
                if smooth >= 180: n = v.normal.copy()
                elif smooth <= 0: n = fn.copy()
                else:
                    n = Vector()
                    for g in v.link_faces:
                        if g.normal.dot(fn) >= lim: n += g.normal * (g.calc_area() + 1e-9)
                    n = n.normalized() if n.length > 0 else fn.copy()
                k = (v.index, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                i = key.get(k)
                if i is None:
                    i = key[k] = len(P); P.append(tuple(v.co)); N.append(tuple(n))
                I.append(i)
        if not P: return
        P = np.array(P, np.float32); N = np.array(N, np.float32)
        C = np.tile(np.array(mat, np.float32), (len(P), 1)) if not callable(mat) else np.array([mat(p, n) for p, n in zip(P, N)], np.float32)
        self.parts.append(dict(P=P, N=N, I=np.array(I, np.int32).reshape(-1, 3), C=C, bone=bone, wfn=wfn))

    # ---------------------------------------------------------- primitives
    def box(self, c, s, mat, b=None, seg=1, taper=None, **k):
        x, y, z = (v / 2 for v in s); tx, tz = taper or (1, 1)
        V = [(c[0] + sx * x * (tx if sy > 0 else 1), c[1] + sy * y, c[2] + sz * z * (tz if sy > 0 else 1)) for sy in (-1, 1) for sz in (-1, 1) for sx in (-1, 1)]
        F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        if b is None: b = min(s) * 0.12
        self.add(V, F, mat, bevel=b, seg=seg, **k)

    def lathe(self, prof, mat, n=16, c=(0, 0, 0), arc=360, a0=0, sx=1, sz=1, cap=True, **k):
        """prof: [(r, y), ...] revolved about Y."""
        full = arc >= 360; m = n if full else n + 1
        V, F = [], []
        for r, y in prof:
            for i in range(m):
                a = math.radians(a0 + arc * i / n)
                V.append((c[0] + math.sin(a) * r * sx, c[1] + y, c[2] + math.cos(a) * r * sz))
        L = len(prof)
        for j in range(L - 1):
            for i in range(n):
                i2 = (i + 1) % m
                F.append((j * m + i, j * m + i2, (j + 1) * m + i2, (j + 1) * m + i))
        if cap and full:
            if prof[0][0] > 1e-4: F.append(tuple(range(m))[::-1])
            if prof[-1][0] > 1e-4: F.append(tuple(range((L - 1) * m, L * m)))
        k.setdefault('smooth', 50)
        self.add(V, F, mat, **k)

    def cyl(self, a, b, r0, r1=None, mat=IRON, n=12, **k):
        a, b = Vector(a), Vector(b); d = b - a; r1 = r0 if r1 is None else r1
        with self.at(mat=T(*a) @ look(d)): self.lathe([(r0, 0), (r1, d.length)], mat, n, **k)

    def ball(self, c, r, mat, n=12, m=8, **k):
        rx, ry, rz = (r, r, r) if isinstance(r, (int, float)) else r
        prof = [(math.sin(math.pi * j / m) if 0 < j < m else 0, -math.cos(math.pi * j / m) * ry) for j in range(m + 1)]
        k.setdefault('smooth', 180)
        self.lathe(prof, mat, n, c, sx=rx, sz=rz, **k)

    def torus(self, c, R0, r, mat, n=20, m=6, arc=360, **k):
        V, F = [], []
        full = arc >= 360; cnt = n if full else n + 1
        for i in range(cnt):
            a = math.radians(arc) * i / n
            for j in range(m):
                b = TAU * j / m; rr = R0 + r * math.cos(b)
                V.append((c[0] + math.sin(a) * rr, c[1] + r * math.sin(b), c[2] + math.cos(a) * rr))
        for i in range(n):
            for j in range(m):
                i2, j2 = (i + 1) % cnt, (j + 1) % m
                F.append((i * m + j, i2 * m + j, i2 * m + j2, i * m + j2))
        k.setdefault('smooth', 180)
        self.add(V, F, mat, **k)

    def tube(self, pts, r, mat, n=8, cap=True, closed=False, sq=1.0, up=None, **k):
        """Sweep a circle along a polyline. r may be a list."""
        pts = [Vector(p) for p in pts]; L = len(pts)
        rs = r if isinstance(r, (list, tuple, np.ndarray)) else [r] * L
        V, F = [], []
        t0 = (pts[1] - pts[0]).normalized()
        ref = Vector(up) if up else (Vector((0, 1, 0)) if abs(t0.y) < 0.9 else Vector((1, 0, 0)))
        nrm = (ref - t0 * ref.dot(t0)).normalized()
        for i, p in enumerate(pts):
            if closed: t = (pts[(i + 1) % L] - pts[i - 1]).normalized()
            else: t = (pts[min(i + 1, L - 1)] - pts[max(i - 1, 0)]).normalized()
            nrm = nrm - t * nrm.dot(t)
            if nrm.length < 1e-4: nrm = t.orthogonal()
            nrm.normalize(); bi = t.cross(nrm)
            for j in range(n):
                a = TAU * j / n
                V.append(tuple(p + (nrm * math.cos(a) * sq + bi * math.sin(a)) * rs[i]))
        for i in range(L if closed else L - 1):
            for j in range(n):
                i2, j2 = (i + 1) % L, (j + 1) % n
                F.append((i * n + j, i * n + j2, i2 * n + j2, i2 * n + j))
        if cap and not closed:
            F.append(tuple(range(n))); F.append(tuple(range((L - 1) * n, L * n)))
        k.setdefault('smooth', 180)
        self.add(V, F, mat, **k)

    def loft(self, rings, mat, closed=True, cap=True, **k):
        """rings: list of equal-length point loops."""
        m = len(rings[0]); V = [tuple(p) for r in rings for p in r]; F = []
        for j in range(len(rings) - 1):
            for i in range(m if closed else m - 1):
                i2 = (i + 1) % m; F.append((j * m + i, j * m + i2, (j + 1) * m + i2, (j + 1) * m + i))
        if cap and closed: F += [tuple(range(m)), tuple(range((len(rings) - 1) * m, len(rings) * m))]
        k.setdefault('smooth', 50)
        self.add(V, F, mat, **k)

    def hull(self, secs, mat, n=12, p=2.0, **k):
        """secs along Z: (z, halfw, halfh, y[, x]). p>2 squares the section."""
        rings = []
        for s in secs:
            z, w, h, y = s[:4]; x = s[4] if len(s) > 4 else 0
            ring = []
            for i in range(n):
                a = TAU * (i + 0.5) / n; ca, sa = math.cos(a), math.sin(a)
                ring.append((x + w * math.copysign(abs(ca) ** (2 / p), ca), y + h * math.copysign(abs(sa) ** (2 / p), sa), z))
            rings.append(ring)
        self.loft(rings, mat, **k)

    def prism(self, poly, d, mat, z=0, b=0, **k):
        """Extrude an XY polygon along Z, centred on z."""
        n = len(poly); V = [(x, y, z - d / 2) for x, y in poly] + [(x, y, z + d / 2) for x, y in poly]
        F = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        self.add(V, F, mat, bevel=b, **k)

    def side(self, poly, w, mat, x=0, b=0, **k):
        """Extrude a (z, y) side profile across X."""
        with self.at(x, 0, 0, ry=-90): self.prism(poly, w, mat, b=b, **k)

    def top(self, poly, h, mat, y=0, b=0, **k):
        """Extrude an (x, z) plan along Y."""
        with self.at(0, y, 0, rx=90): self.prism(poly, h, mat, b=b, **k)

    def grid(self, fn, nu, nv, mat, **k):
        V = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        F = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
        k.setdefault('smooth', 180)
        self.add(V, F, mat, **k)

    def blob(self, elems, mat, res=0.05, target=None, **k):
        """Organic union of metaballs: (x,y,z,r) or (x,y,z,rx,ry,rz) or ('c', a, b, r)."""
        mb = bpy.data.metaballs.new('mb'); mb.resolution = res; mb.render_resolution = res; mb.threshold = 0.6
        for e in elems:
            if e[0] == 'c':
                a, b, r = Vector(e[1]), Vector(e[2]), e[3]; r2 = e[4] if len(e) > 4 else r
                L = (b - a).length; steps = max(2, int(L / (min(r, r2) * 0.6)) + 1)
                for i in range(steps):
                    t = i / (steps - 1); el = mb.elements.new(); el.co = a.lerp(b, t); el.radius = (r + (r2 - r) * t) * 1.75
            elif len(e) == 4:
                el = mb.elements.new(); el.co = e[:3]; el.radius = e[3] * 1.75
            else:
                el = mb.elements.new(type='ELLIPSOID'); el.co = e[:3]; mx = max(e[3:6]); el.radius = mx * 1.75
                el.size_x, el.size_y, el.size_z = e[3] / mx, e[4] / mx, e[5] / mx
        ob = bpy.data.objects.new('mb', mb); bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob); bpy.data.metaballs.remove(mb)
        self.mesh(me, mat, target, **k)

    def mesh(self, me, mat, target=None, disp=0, freq=4, **k):
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        if target and tris > target:
            ob = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(ob)
            md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = target / tris
            dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); me = me2
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        if disp:
            bm.normal_update()
            for v in bm.verts: v.co += v.normal * noise.noise(v.co * freq) * disp
        k.setdefault('smooth', 180)
        self.addbm(bm, mat, **k)

    def rock(self, c, r, mat, seed=0, sub=3, amp=0.3, **k):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
        for v in bm.verts:
            d = 1 + amp * noise.fractal(v.co * 1.3 + o, 0.6, 2.0, 4)
            v.co = Vector((c[0] + v.co.x * r[0] * d, c[1] + v.co.y * r[1] * d, c[2] + v.co.z * r[2] * d))
        k.setdefault('smooth', 60)
        self.addbm(bm, mat, **k)

    def raw(self, P, N, I, mat, target=None, weld=1e-4, solid=0, **k):
        """Geometry from elsewhere (a posed figure, a scan), keeping its winding."""
        me = bpy.data.meshes.new('r'); me.from_pydata(np.asarray(P).tolist(), [], np.asarray(I).tolist())
        bm = bmesh.new(); bm.from_mesh(me)
        if weld: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
        if solid: bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=solid)
        bm.to_mesh(me); bm.free()
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        if target and tris > target:
            ob = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(ob)
            md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = target / tris
            me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); me = me2
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        X = self.stack[-1]; bmesh.ops.transform(bm, matrix=X, verts=bm.verts)
        if X.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        self._emit(bm, mat, k.get('smooth', 180), self.bone, None); bm.free()

    def crag(self, c, r, mat, seed=0, sub=3, cuts=7, amp=.12, taper=0., floor=None, **k):
        """Fractured stone: an ellipsoid sheared by random planes."""
        rr = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        planes = []
        for _ in range(cuts):
            d = Vector((rr.uniform(-1, 1), rr.uniform(-.6, 1), rr.uniform(-1, 1))).normalized(); planes.append((d, rr.uniform(.5, .78)))
        o = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
        for v in bm.verts:
            p = v.co.copy() * 1.6
            for d, h in planes:
                e = p.dot(d) - h
                if e > 0: p -= d * e
            v.co = p + p.normalized() * amp * noise.fractal(p * 2.2 + o, .6, 2.1, 3)
        ext = [max(abs(v.co[i]) for v in bm.verts) for i in range(3)]
        for v in bm.verts:
            p = Vector((v.co.x / ext[0], v.co.y / ext[1], v.co.z / ext[2]))
            t = 1 - taper * max(0, p.y + .3)
            y = c[1] + p.y * r[1]
            if floor is not None: y = max(y, floor)
            v.co = Vector((c[0] + p.x * r[0] * t, y, c[2] + p.z * r[2] * t))
        k.setdefault('smooth', 38)
        self.addbm(bm, mat, **k)

    # ---------------------------------------------------------- motifs
    def skull(self, c, s, mat=BONE, ry=0, n=8):
        with self.at(*c, ry=ry, s=s):
            self.ball((0, 0.15, -0.05), (0.42, 0.42, 0.5), mat, n + 2, 6)
            self.box((0, -0.2, 0.18), (0.5, 0.3, 0.4), mat, b=0.06, taper=(1.2, 1.1))
            self.box((0, -0.42, 0.14), (0.4, 0.14, 0.34), shade(mat, .85), b=0.03)
            for sx in (-1, 1): self.ball((sx * 0.17, -0.02, 0.36), (0.12, 0.11, 0.08), M('#0c0a08', .9), 6, 4)
            self.ball((0, -0.18, 0.4), (0.05, 0.08, 0.05), M('#0c0a08', .9), 5, 3)

    def aquila(self, c, s, mat=GOLD, d=0.08):
        """Twin-headed eagle relief in the XY plane, one unit half-span."""
        with self.at(*c, s=s):
            for sx in (-1, 1):
                with self.at(mat=S(sx, 1, 1)):
                    for i in range(6):
                        a = math.radians(28 - i * 13); L = 1.0 - i * 0.11
                        bx, by = 0.12, 0.05 - i * 0.03
                        tx, ty = bx + math.cos(a) * L, by + math.sin(a) * L
                        nx, ny = -math.sin(a) * 0.07, math.cos(a) * 0.07
                        self.prism([(bx - nx, by - ny), (tx - nx * .6 - math.cos(a) * .1, ty - ny * .6 - math.sin(a) * .1), (tx + nx * .4, ty + ny * .4), (bx + nx, by + ny)], d, mat)
                    self.tube([(0.04, 0.1, 0), (0.12, 0.3, 0), (0.22, 0.36, 0)], [0.07, 0.05, 0.06], mat, 6)
                    self.prism([(0.2, 0.42), (0.36, 0.34), (0.22, 0.3)], d, mat)
            self.prism([(-0.16, 0.15), (0.16, 0.15), (0.1, -0.25), (0.18, -0.5), (0, -0.42), (-0.18, -0.5), (-0.1, -0.25)], d * 1.4, mat)

    def rosette(self, c, s, mat=GOLD, d=0.15):
        """The Inquisitorial 'I'."""
        with self.at(*c, s=s):
            self.prism([(-.3, .5), (.3, .5), (.3, .4), (.13, .36), (.13, -.36), (.3, -.4), (.3, -.5), (-.3, -.5), (-.3, -.4), (-.13, -.36), (-.13, .36), (-.3, .4)], d, mat)
            for y in (-.16, 0, .16): self.box((0, y, 0), (.5, .07, d * 1.2), mat, b=0)
            self.ball((0, 0, d * .6), (.13, .14, .08), BONE, 8, 5)

    def seal(self, c, s, rz=0):
        with self.at(*c, rz=rz, s=s):
            with self.at(rx=90): self.cyl((0, 0, 0), (0, .15, 0), .3, .28, SEAL, 8)
            self.box((-.08, -.8, .02), (.22, 1.4, .03), PAPER, b=0); self.box((.14, -.65, .04), (.2, 1.1, .03), shade(PAPER, .85), b=0)

    def spike(self, a, b, r, mat=IRON, n=6, **k): self.cyl(a, b, r, 0.0, mat, n, **k)

    def gothic(self, w, h, n=8):
        """Points of a pointed arch springing at y=0, apex at h."""
        pts = []
        for i in range(n + 1):
            t = i / n; a = t * math.pi / 3
            pts.append((w / 2 - w * math.cos(a) if True else 0, math.sin(a) / math.sin(math.pi / 3) * h))
        return pts + [(-x, y) for x, y in reversed(pts[:-1])]

    # ---------------------------------------------------------- finish
    def build(self):
        P, N, C, I, B, W = [], [], [], [], [], []
        off = 0
        for p in self.parts:
            n = len(p['P']); P.append(p['P']); N.append(p['N']); C.append(p['C']); I.append(p['I'] + off); off += n
            if p['wfn']:
                jw = [p['wfn'](v) for v in p['P']]
                B.append(np.array([j for j, _ in jw], np.uint8)); W.append(np.array([w for _, w in jw], np.float32))
            else:
                j = np.zeros((n, 4), np.uint8); j[:, 0] = p['bone']; w = np.zeros((n, 4), np.float32); w[:, 0] = 1
                B.append(j); W.append(w)
        self.P, self.N, self.C, self.I, self.J, self.W = map(np.concatenate, (P, N, C, I, B, W))
        self.P = np.nan_to_num(self.P); self.N = np.nan_to_num(self.N)
        self.AO = self.occlusion() if self.ao else np.ones(len(self.P), np.float32)
        return self

    def occlusion(self, rays=14):
        P, N, I = self.P, self.N, self.I
        ext = float(np.linalg.norm(P.max(0) - P.min(0))); dist = ext * 0.22 * self.ao; eps = ext * 0.002
        verts = [tuple(v) for v in P.tolist()]; tris = I.tolist()
        if self.ground:
            g = ext; y = float(P[:, 1].min()) - eps; o = len(verts)
            verts += [(-g, y, -g), (g, y, -g), (g, y, g), (-g, y, g)]; tris += [[o, o + 1, o + 2], [o, o + 2, o + 3]]
        bvh = BVHTree.FromPolygons(verts, tris)
        rng = np.random.default_rng(1); D = rng.normal(size=(rays * 4, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
        D = [Vector(d) for d in D.tolist()]
        ao = np.ones(len(P), np.float32); cache = {}
        for i in range(len(P)):
            if self.C[i, 6] > 0: continue
            k = (round(P[i, 0] / eps), round(P[i, 1] / eps), round(P[i, 2] / eps), round(N[i, 0], 1), round(N[i, 1], 1), round(N[i, 2], 1))
            if k in cache: ao[i] = cache[k]; continue
            n = Vector(N[i]); o = Vector(P[i]) + n * eps; hit = 0.0; cnt = 0; s = (i * 7) % len(D)
            for r in range(len(D)):
                d = D[(s + r) % len(D)]; c = d.dot(n)
                if c < 0: d = -d; c = -c
                if c < 0.15: continue
                h = bvh.ray_cast(o, d, dist)
                if h[0] is not None: hit += 1 - h[3] / dist
                cnt += 1
                if cnt >= rays: break
            ao[i] = cache[k] = 1 - hit / max(cnt, 1)
        return ao


# ------------------------------------------------------------------ shaped armour
def sm(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def sring(y, rx, rz, p=2.0, a0=0, a1=360, n=20, zc=0, xc=0, keel=0, back=1.0):
    """Superellipse section; p > 2 squares it off, keel pushes a ridge out at the front."""
    pts = []; full = a1 - a0 >= 360
    for i in range(n if full else n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n); s, c = math.sin(a), math.cos(a)
        x = math.copysign(abs(s) ** (2 / p), s) * rx; z = math.copysign(abs(c) ** (2 / p), c) * rz
        if z < 0: z *= back
        else: z += keel * max(0, 1 - abs(s) * 2.2) ** 1.5
        pts.append((xc + x, y, zc + z))
    return pts


class Form:
    """A vertical body of sections (y, rx, rz, zc, keel) that plates can be laid over."""
    def __init__(s, secs, p=2.4, xc=0, back=1.0):
        s.S = np.array([tuple(q) + (0, 0)[len(q) - 3:] for q in secs], float); s.p = p; s.xc = xc; s.back = back

    def at(s, y): return [float(np.interp(y, s.S[:, 0], s.S[:, i])) for i in range(1, 5)]

    def pt(s, y, a, off=0):
        rx, rz, zc, keel = s.at(y); return sring(y, rx + off, rz + off, s.p, a, a + 1, 1, zc, s.xc, keel, s.back)[0]

    def rings(s, y0, y1, rows, off=0, a0=0, a1=360, n=20, lip=0):
        out = []
        for i, y in enumerate(np.linspace(y0, y1, rows)):
            rx, rz, zc, keel = s.at(y); o = off(i / (rows - 1)) if callable(off) else off
            if lip and i in (0, rows - 1): o -= lip
            out.append(sring(y, rx + o, rz + o, s.p, a0, a1, n, zc, s.xc, keel, s.back))
        return out

    def plate(s, m, y0, y1, mat, off=.01, a0=0, a1=360, n=None, rows=5, lip=.012, **k):
        n = n or max(4, int((a1 - a0) / 360 * 24))
        ys = [y0, y0 + (y1 - y0) * .04] + list(np.linspace(y0, y1, rows + 2)[1:-1]) + [y1 - (y1 - y0) * .04, y1]
        out = []
        for i, y in enumerate(ys):
            rx, rz, zc, keel = s.at(y); o = off((y - y0) / (y1 - y0)) if callable(off) else off
            if i in (0, len(ys) - 1): o -= lip
            out.append(sring(y, rx + o, rz + o, s.p, a0, a1, n, zc, s.xc, keel, s.back))
        k.setdefault('smooth', 55)
        m.loft(out, mat, closed=a1 - a0 >= 360, cap=False, **k)

    def body(s, m, mat, n=20, rows=10, **k):
        k.setdefault('smooth', 60)
        m.loft(s.rings(s.S[0, 0], s.S[-1, 0], rows, 0, n=n), mat, **k)

    def on(s, m, y, a, off=0, **k):
        """Frame sitting on the surface, +Z outward."""
        return m.at(*s.pt(y, a, off), ry=a, **k)


def along(m, a, b, up=(0, 0, 1)):
    """Frame whose +Y runs from a to b and whose +Z leans toward `up`."""
    a, b = Vector(a), Vector(b); y = (b - a).normalized(); z = Vector(up); z = (z - y * z.dot(y)).normalized(); x = y.cross(z)
    M4 = Matrix((x, y, z)).transposed().to_4x4(); M4.translation = a
    return m.at(mat=M4)


def curve(pts, n=12):
    """Catmull-Rom through the given points."""
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for t in np.linspace(0, len(P) - 3, n):
        i = min(int(t), len(P) - 4); u = t - i; a, b, c, d = P[i:i + 4]
        out.append(tuple(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)))
    return out


def horn(m, pts, r, mat, n=8, seg=14, ridges=0, tip=.04, **k):
    c = curve(pts, seg); rs = []
    for i in range(seg):
        t = i / (seg - 1); v = r * (tip + (1 - tip) * (1 - t) ** .9)
        if ridges and t < .8: v *= 1 + .1 * (i % 2)
        rs.append(v)
    m.tube(c, rs, mat, n, **k)


def grad(mat, y0, y1, k0, k1):
    """Material that darkens or lightens with height."""
    return lambda p, n: shade(mat, k0 + (k1 - k0) * sm(y0, y1, p[1]))


def write_pack(models, name, skinned=False, extra=None):
    blobs, n, meta = [], 0, {'m': {}, **(extra or {})}
    def add(a):
        nonlocal n
        a = np.ascontiguousarray(a); raw = a.tobytes(); r = [n, int(a.size)]; pad = (-len(raw)) % 4
        blobs.append(raw + b'\0' * pad); n += len(raw) + pad; return r
    total = 0
    for m in models:
        lo, hi = m.P.min(0), m.P.max(0); ext = np.maximum(hi - lo, 1e-6)
        q = np.round((m.P - lo) / ext * 65535).astype('<u2')
        col = np.clip(m.C[:, :3] * 255 + .5, 0, 255).astype(np.uint8)
        attr = np.clip(np.stack([m.C[:, 3], m.C[:, 4], m.C[:, 6], m.AO], 1) * 255 + .5, 0, 255).astype(np.uint8)
        big = len(m.P) > 65535
        e = {'n': len(m.P), 'lo': [round(float(v), 5) for v in lo], 'ext': [round(float(v), 5) for v in ext],
             'p': add(q.T), 'nr': add(np.round(np.clip(m.N, -1, 1) * 127).astype('i1').T), 'c': add(col.T), 'a': add(attr.T),
             'k': add(m.C[:, 5].astype(np.uint8)), 'i': add(m.I.astype('<u4' if big else '<u2').ravel())}
        if big: e['big'] = 1
        if skinned:
            w = m.W / np.maximum(m.W.sum(1, keepdims=True), 1e-6)
            e['j'] = add(m.J.T); e['w'] = add(np.round(w * 255).astype(np.uint8).T)
        elif m.J[:, 0].any(): e['g'] = add(m.J[:, 0])
        if m.marks: e['marks'] = m.marks
        meta['m'][m.name] = e; total += len(m.I)
        print(f'  {m.name:16s} {len(m.I):6d} tris  {np.round(hi - lo, 2)}')
    h = json.dumps(meta, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
    data = zlib.compress(b'EIS1' + struct.pack('<I', len(h)) + h + b''.join(blobs), 9)
    os.makedirs(OUT, exist_ok=True); open(f'{OUT}/{name}', 'wb').write(data)
    print(name, len(data) // 1024, 'KB', total, 'tris')


def preview(models, path, cols=6, cell=256, yaw=30):
    """Contact sheet rendered by Blender (Workbench) for checking silhouettes."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'VERTEX'; sh.show_cavity = True; sh.show_shadows = False
    sc.render.film_transparent = False; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.color = (.25, .27, .3)
    rows = (len(models) + cols - 1) // cols
    for i, m in enumerate(models):
        lo, hi = m.P.min(0), m.P.max(0); c = (lo + hi) / 2; s = 0.8 / max(hi - lo)
        a = math.radians(yaw); Rm = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        t = math.radians(15); Rx = np.array([[1, 0, 0], [0, math.cos(t), -math.sin(t)], [0, math.sin(t), math.cos(t)]])
        V = ((m.P - c) * s) @ Rm.T @ Rx.T
        V[:, 0] += i % cols; V[:, 1] -= i // cols
        me = bpy.data.meshes.new(m.name); me.from_pydata(V.tolist(), [], m.I.tolist())
        ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
        col = np.clip(m.C[:, :3] * (0.4 + 0.6 * m.AO[:, None]) + m.C[:, 6:7] * .3, 0, 1) ** 2.2
        ca.data.foreach_set('color', np.hstack([col, np.ones((len(col), 1))]).astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        ob = bpy.data.objects.new(m.name, me); sc.collection.objects.link(ob)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(cols, rows)
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = ((cols - 1) / 2, -(rows - 1) / 2, 10); sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = cols * cell, rows * cell; sc.render.filepath = path
    sc.view_settings.view_transform = 'Standard'
    bpy.ops.render.render(write_still=True)


def run(registry, name, skinned=False, extra=None):
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = [a for a in args if not a.startswith('-')]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    models = []
    for k, fn in registry.items():
        if only and k not in only: continue
        m = Model(k); random.seed(k); fn(m); models.append(m.build())
    if not only: write_pack(models, name, skinned, extra)
    if '-p' in args or only: preview(models, f'/tmp/eh/prev_{name}.png', cols=min(6, len(models)), cell=256 if len(models) > 6 else 400)
    return models
