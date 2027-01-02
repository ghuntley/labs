# Small modelling kit over Blender's bmesh. Author in game space (x right, y up,
# z forward); Blender handles bevels, booleans, normals and Cycles AO baking.
import bpy, bmesh, math, os, sys, json
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack

# surface classes understood by the prop shader
MATTE, PAINT, WOOD, METAL, CLOTH, STONE, GLOW, GLASS, LEAF = range(9)

def hexc(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        if len(c) == 3: c = ''.join(ch * 2 for ch in c)
        return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c)

class M:
    """Material: sRGB colour, roughness, metalness, surface class."""
    def __init__(self, c, r=0.6, m=0.0, k=MATTE):
        self.c, self.r, self.m, self.k = hexc(c), r, m, k
    def tint(self, f): return M(tuple(min(1, v * f) for v in self.c), self.r, self.m, self.k)
    def col(self, c): return M(c, self.r, self.m, self.k)

def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    S = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
    return Matrix.Translation((x, y, z)) @ Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'YXZ').to_matrix().to_4x4() @ S

class Model:
    def __init__(self, name, ao=1.0, sharp=40):
        self.name, self.ao, self.sharp = name, ao, sharp
        self.parts = []  # (bm, mat)
        self.stack = [Matrix.Identity(4)]
        self.marks = {}
        self.micro = True  # chamfer every hard edge that was left sharp

    # ---- transforms
    def push(self, *a, **k): self.stack.append(self.stack[-1] @ T(*a, **k)); return self
    def pop(self): self.stack.pop(); return self
    def at(self, *a, **k):
        m = self
        class C:
            def __enter__(s): m.push(*a, **k); return m
            def __exit__(s, *e): m.pop()
        return C()
    def mark(self, n, x, y, z): self.marks[n] = [round(v, 3) for v in self.stack[-1] @ Vector((x, y, z))]

    def add(self, bm, mat, xf=None, keep=False):
        xf = self.stack[-1] @ (xf or Matrix.Identity(4))
        bmesh.ops.transform(bm, matrix=xf, verts=bm.verts)
        if xf.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        if not keep: self.parts.append((bm, mat))
        return bm

    def mirror(self, fn):
        fn()
        with self.at(s=(-1, 1, 1)): fn()

    # ---- primitives
    def chamfer(self, bm, geom, b, seg, clamp=False):
        res = bmesh.ops.bevel(bm, geom=geom, offset=b, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=clamp)
        for f in bm.faces: f.tag = False
        for f in res['faces']: f.tag = True
        lay = bm.faces.layers.int.new('wear')
        for f in bm.faces: f[lay] = 1 if f.tag else 0

    def box(self, mat, w, h, d, x=0, y=0, z=0, b=0.0, seg=1, rx=0, ry=0, rz=0, taper=None, cuts=0):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co.x *= w; v.co.y *= h; v.co.z *= d
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z *= taper[1]
        if b <= 0 and self.micro and not cuts and mat.k not in (GLOW, GLASS) and min(w, h, d) >= .035 and max(w, h, d) >= .3:
            b = min(.012 + max(w, h, d) * .004, min(w, h, d) * .2, .15)
        if b > 0: self.chamfer(bm, bm.edges[:] + bm.verts[:], min(b, min(w, h, d) * 0.45), seg)
        if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
        return self.add(bm, mat, T(x, y, z, rx, ry, rz))

    def cyl(self, mat, r, h, x=0, y=0, z=0, r2=None, n=16, rx=0, ry=0, rz=0, axis='y', cap=True, b=0.0, s=1):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
        if b <= 0 and self.micro and cap and mat.k not in (GLOW, GLASS) and min(r, h) >= .1 and (r2 is None or r2 > .03):
            b = min(.01 + r * .02, min(r, h) * .15, .1)
        if b > 0:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.8]
            self.chamfer(bm, es, b, 1)
        pre = {'y': Matrix.Identity(4), 'x': Matrix.Rotation(-math.pi / 2, 4, 'Z'), 'z': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
        return self.add(bm, mat, T(x, y, z, rx, ry, rz, s) @ pre)

    def ball(self, mat, r, x=0, y=0, z=0, s=1, n=12, m=8, rx=0, ry=0, rz=0, jit=0.0, seed=0, half=False):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=m, radius=r)
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
        if half: bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -1e-4], context='VERTS')
        if jit:
            o = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
            for v in bm.verts: v.co *= 1 + jit * noise.noise(v.co / r * 1.7 + o)
        return self.add(bm, mat, T(x, y, z, rx, ry, rz, s))

    def lathe(self, mat, prof, x=0, y=0, z=0, n=20, rx=0, ry=0, rz=0, s=1, arc=360, a0=0):
        """prof: [(r, y), ...] bottom to top on the outside."""
        bm = bmesh.new(); full = arc >= 360
        cols = n if full else n + 1
        rings = []
        for r, yy in prof:
            if r <= 1e-6: rings.append([bm.verts.new((0, yy, 0))])
            else: rings.append([bm.verts.new((r * math.cos(math.radians(a0 + arc * i / n)), yy, r * math.sin(math.radians(a0 + arc * i / n)))) for i in range(cols)])
        for A, B in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % cols
                if len(A) == 1 and len(B) == 1: continue
                if len(A) == 1: bm.faces.new((A[0], B[i], B[j]))
                elif len(B) == 1: bm.faces.new((A[i], B[0], A[j]))
                else: bm.faces.new((A[i], B[i], B[j], A[j]))
        return self.add(bm, mat, T(x, y, z, rx, ry, rz, s))

    def loft(self, mat, secs, cap=True, close=True, xf=None, flip=False):
        """secs: list of rings of (x,y,z)."""
        bm = bmesh.new()
        R = [[bm.verts.new(p) for p in s] for s in secs]
        n = len(secs[0])
        for A, B in zip(R, R[1:]):
            for i in range(n if close else n - 1):
                j = (i + 1) % n
                f = (A[i], A[j], B[j], B[i])
                bm.faces.new(f[::-1] if flip else f)
        if cap and close:
            for ring, rev in ((R[0], not flip), (R[-1], flip)):
                try: bm.faces.new(ring[::-1] if rev else ring)
                except ValueError: pass
        if cap and close: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(bm, mat, xf)

    def hull(self, mat, stations, n=16, sq=2.0, cap=True):
        """stations along z: (z, halfwidth, ybottom, ytop[, xoff])."""
        secs = []
        for st in stations:
            z, w, y0, y1 = st[:4]; xo = st[4] if len(st) > 4 else 0
            cy, hh = (y0 + y1) / 2, (y1 - y0) / 2
            ring = []
            for i in range(n):
                a = 2 * math.pi * i / n; c, s = math.cos(a), math.sin(a)
                e = 2 / sq
                ring.append((xo + w * math.copysign(abs(c) ** e, c), cy + hh * math.copysign(abs(s) ** e, s), z))
            secs.append(ring)
        return self.loft(mat, secs, cap)

    def prism(self, mat, pts, depth, x=0, y=0, z=0, plane='xy', rx=0, ry=0, rz=0, b=0.0):
        """Extrude a 2D outline. plane 'zy' means outline in (z,y) extruded along x."""
        bm = bmesh.new()
        def P(u, v, w):
            return {'xy': (u, v, w), 'zy': (w, v, u), 'xz': (u, w, v)}[plane]
        A = [bm.verts.new(P(u, v, -depth / 2)) for u, v in pts]
        B = [bm.verts.new(P(u, v, depth / 2)) for u, v in pts]
        bm.faces.new(A); bm.faces.new(B[::-1])
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n; bm.faces.new((A[i], A[j], B[j], B[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if b <= 0 and self.micro and mat.k not in (GLOW, GLASS) and depth >= .04:
            b = min(.01 + depth * .02, depth * .2, .1)
        if b > 0:
            es = [e for e in bm.edges if e.calc_face_angle(0) > 0.6]
            self.chamfer(bm, es, b, 1, True)
        return self.add(bm, mat, T(x, y, z, rx, ry, rz))

    def tube(self, mat, path, r, n=8, cap=True):
        path = [Vector(p) for p in path]
        rs = r if isinstance(r, (list, tuple)) else [r] * len(path)
        secs = []; up = Vector((0, 1, 0)); prev = None
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            if prev is None:
                prev = d.cross(up if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized()
            else:
                prev = (prev - d * prev.dot(d)).normalized()
            o = d.cross(prev)
            secs.append([tuple(p + (prev * math.cos(2 * math.pi * k / n) + o * math.sin(2 * math.pi * k / n)) * rs[i]) for k in range(n)])
        return self.loft(mat, secs, cap)

    def rod(self, mat, a, b, r, n=6, r2=None): return self.tube(mat, [a, b], [r, r if r2 is None else r2], n)

    def torus(self, mat, R, r, x=0, y=0, z=0, n=20, m=8, rx=0, ry=0, rz=0, arc=360, s=1):
        secs = []
        k = n if arc >= 360 else n + 1
        for i in range(k + (1 if arc >= 360 else 0)):
            a = math.radians(arc * i / n)
            c = Vector((R * math.cos(a), 0, R * math.sin(a))); o = c.normalized()
            secs.append([tuple(c + o * r * math.cos(2 * math.pi * j / m) + Vector((0, r * math.sin(2 * math.pi * j / m), 0))) for j in range(m)])
        return self.loft(mat, secs, cap=arc < 360, xf=T(x, y, z, rx, ry, rz, s))

    def grid(self, mat, f, nu, nv, xf=None, flip=False):
        """f(u,v)->(x,y,z) over [0,1]."""
        secs = [[f(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)]
        return self.loft(mat, secs, cap=False, close=False, xf=xf, flip=flip)

    def boolean(self, target, cutters, op='DIFFERENCE'):
        """Apply a Blender boolean to an already added part."""
        idx = next(i for i, (bm, _) in enumerate(self.parts) if bm is target)
        def obj(bm, nm):
            me = bpy.data.meshes.new(nm); bm.to_mesh(me); o = bpy.data.objects.new(nm, me); bpy.context.scene.collection.objects.link(o); return o
        t = obj(target, 't'); cs = []
        for c in cutters:
            self.parts = [p for p in self.parts if p[0] is not c]
            co = obj(c, 'c'); cs.append(co)
            md = t.modifiers.new('b', 'BOOLEAN'); md.object = co; md.operation = op; md.solver = 'EXACT'
        dg = bpy.context.evaluated_depsgraph_get()
        nb = bmesh.new(); nb.from_object(t, dg)
        idx = next(i for i, (bm, _) in enumerate(self.parts) if bm is target)
        self.parts[idx] = (nb, self.parts[idx][1])
        for o in [t] + cs: bpy.data.objects.remove(o)
        return nb

    # ---- output
    def build(self):
        me = bpy.data.meshes.new(self.name); out = bmesh.new()
        mats = []
        for bm, mat in self.parts:
            key = (mat.c, mat.r, mat.m, mat.k)
            if key not in mats: mats.append(key)
            mi = mats.index(key)
            lay = bm.faces.layers.int.get('wear') or bm.faces.layers.int.new('wear')
            hard = mat.k not in (GLOW, GLASS, CLOTH, LEAF)
            for f in bm.faces:
                f.material_index = mi; f.smooth = True
                if not hard: f[lay] = 0
            for e in bm.edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(self.sharp): e.smooth = False
                elif len(e.link_faces) == 2 and e.link_faces[0][lay] != e.link_faces[1][lay]: e.smooth = False
            tmp = bpy.data.meshes.new('tmp'); bm.to_mesh(tmp); out.from_mesh(tmp); bpy.data.meshes.remove(tmp); bm.free()
        self.mats_k = [m[3] for m in mats]; self.edges(out)
        bmesh.ops.triangulate(out, faces=out.faces)
        out.to_mesh(me); out.free()
        for i in range(len(mats)): me.materials.append(bpy.data.materials.new(f'm{i}'))
        o = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(o)
        self.obj, self.mats = o, mats
        return o

    def edges(self, bm):
        """Per corner: distance in metres to each exposed edge of its flat face, for edge wear."""
        lay = bm.faces.layers.int['wear']; FAR = 60.0
        ch = [bm.loops.layers.float.new(f'e{i}') for i in range(4)]
        for f in bm.faces:
            k = self.mats_k[f.material_index]
            ds = [[FAR] * 4 for _ in f.loops]
            if f[lay]: ds = [[0.0] * 4 for _ in f.loops]
            elif len(f.loops) <= 4 and k not in (GLOW, GLASS, CLOTH, LEAF):
                n = f.normal
                for i, l in enumerate(f.loops):
                    e = l.edge
                    if e.smooth or len(e.link_faces) != 2: continue
                    o = e.link_faces[0] if e.link_faces[1] is f else e.link_faces[1]
                    if not (o[lay] or e.is_convex): continue
                    a, c = l.vert.co, l.link_loop_next.vert.co; t = (c - a)
                    if t.length < 1e-5: continue
                    inward = n.cross(t.normalized())
                    for j, q in enumerate(f.loops): ds[j][i] = min(FAR, max(0.0, (q.vert.co - a).dot(inward)))
            for l, d in zip(f.loops, ds):
                for i in range(4): l[ch[i]] = d[i]

    def bake(self):
        o = self.obj; me = o.data
        nv = len(me.vertices)
        ao = np.ones(nv, np.float32)
        if self.ao > 0:
            sc = bpy.context.scene
            sc.world.light_settings.distance = self.ao
            ca = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ca
            for ob in bpy.context.scene.objects: ob.select_set(False); ob.hide_render = ob is not o
            o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
            buf = np.zeros(nv * 4, np.float32); me.color_attributes['ao'].data.foreach_get('color', buf)
            ao = buf[::4].copy()
        return ao

    def export(self):
        me = self.obj.data
        ao = self.bake()
        nv, nl, nt = len(me.vertices), len(me.loops), len(me.polygons)
        co = np.zeros(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        cn = np.zeros(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
        lv = np.zeros(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
        mi = np.zeros(nt, np.int32); me.polygons.foreach_get('material_index', mi); mi = np.repeat(mi, 3)
        q = np.round(cn * 60).astype(np.int32)
        ed = np.zeros((nl, 4), np.float32)
        for i in range(4):
            buf = np.zeros(nl, np.float32); me.attributes[f'e{i}'].data.foreach_get('value', buf); ed[:, i] = buf
        eq = np.clip(np.round(ed * 100), 0, 6000).astype(np.int32)
        key = np.concatenate([np.stack([lv, q[:, 0], q[:, 1], q[:, 2], mi], 1), eq], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        table = np.array([[*c, r, m, k] for c, r, m, k in self.mats], np.float32)
        t = table[mi[first]]
        return dict(p=co[lv[first]], n=cn[first], c=t[:, :3], ao=ao[lv[first]], s=t[:, 3:], e=eq[first], i=inv.reshape(-1).astype(np.uint32), marks=self.marks)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.world = bpy.data.worlds.new('w')
    sc.render.bake.use_selected_to_active = False

def write(models, path, extra=None):
    """One pack holding many models."""
    pk = Pack(models={})
    P, N, C, S, I, E = [], [], [], [], [], []
    vo = io = 0
    allp = np.concatenate([m['p'] for m in models.values()])
    for name, m in models.items():
        lo, hi = m['p'].min(0), m['p'].max(0); ext = np.maximum(hi - lo, 1e-4)
        P.append(np.round((m['p'] - lo) / ext * 65535).astype(np.uint16))
        N.append(np.round(m['n'] * 127).astype(np.int8))
        C.append(np.round(np.clip(np.concatenate([m['c'], m['ao'][:, None]], 1), 0, 1) * 255).astype(np.uint8))
        S.append(np.stack([m['s'][:, 0] * 255, m['s'][:, 1] * 255, m['s'][:, 2]], 1).round().astype(np.uint8))
        E.append(m['e'].astype(np.uint16))
        I.append(m['i'].astype(np.uint16 if len(m['p']) < 65536 else np.uint32))
        pk.meta['models'][name] = dict(v=[vo, len(m['p'])], i=[io, len(m['i'])], lo=[round(float(v), 4) for v in lo], ext=[round(float(v), 4) for v in ext], marks=m['marks'], **(extra or {}).get(name, {}))
        assert len(m['p']) < 65536, name
        vo += len(m['p']); io += len(m['i'])
    pk.add('p', np.concatenate(P)); pk.add('n', np.concatenate(N)); pk.add('c', np.concatenate(C)); pk.add('s', np.concatenate(S)); pk.add('e', np.concatenate(E)); pk.add('i', np.concatenate(I).astype(np.uint16))
    pk.save(path)
    print('WROTE', path, vo, 'verts', io // 3, 'tris', os.path.getsize(path) // 1024, 'KB')

def read(path):
    """Unpack a pack written by write(), so that single models can be replaced."""
    from pack import load
    meta, b = load(path)
    g = lambda k, t, n: np.frombuffer(b, t, meta[k][1], meta[k][0]).reshape(-1, n)
    P, N, C, S, E, I = g('p', np.uint16, 3), g('n', np.int8, 3), g('c', np.uint8, 4), g('s', np.uint8, 3), g('e', np.uint16, 4), g('i', np.uint16, 1)[:, 0]
    out = {}
    for name, d in meta['models'].items():
        v = slice(d['v'][0], sum(d['v'])); i = slice(d['i'][0], sum(d['i']))
        c = C[v] / 255.; s = S[v].astype(np.float32); s[:, :2] /= 255
        out[name] = dict(p=np.array(d['lo']) + P[v] / 65535. * np.array(d['ext']), n=N[v] / 127., c=c[:, :3], ao=c[:, 3], s=s, e=E[v], i=I[i].astype(np.uint32), marks=d['marks'])
    return out
