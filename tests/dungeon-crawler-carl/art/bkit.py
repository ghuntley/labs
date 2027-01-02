"""Hard-surface modelling kit for Blender (bmesh). Game space: Y up, +Z forward.
Each model is a set of named parts with per-vertex colour, roughness, metal, emission and baked occlusion.
Every vertex also carries its surface class and where it lies on its face, which the shader uses for
close-up detail, rounded edges and edge wear."""
import bpy, bmesh, math, json, struct, gzip, random, os
from contextlib import contextmanager
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

MATS = {}
# Surface classes, in the order of the rows of detail.webp (detail.py). 8 and up take no detail;
# light passes a little way into 'soft' and 'leaf'.
CLASSES = ['plain', 'wood', 'stone', 'metal', 'cloth', 'leather', 'rust', 'bark', 'smooth', 'soft', 'leaf']
NAMED = {}
for _c, _names in {'wood': 'wood wood2 wood3 char barnred barnred2 barnwhite', 'stone': 'stone stone2 clay coal brickc hearths hearths2 conc terracotta slate soot trash1 trash2 trash3 kibble moss',
                   'cloth': 'cloth fur velvet velvet2 canvas blanket khaki sack rope curtain navy velvetb quilt1 quilt2 quilt3 quilt4 throner hay card web',
                   'leather': 'leather book1 book2 book3 vinyl vinylb', 'rust': 'rust rust2 patina', 'bark': 'bark root',
                   'smooth': 'glass chrome mirror bottle fridge enamel paper chalk bag', 'soft': 'wax bone flesh skin2 food rice cookie blood snow snow2',
                   'leaf': 'leaf plant', 'plain': 'paintm'}.items():
    for _n in _names.split(): NAMED[_n] = CLASSES.index(_c)
# The same paint stands for different stuff on different models.
ON_MODEL = {}
for _c, _mats, _models in [('cloth', 'paint cream white', 'banner sofa tent mattress bedroll bed cot bunk blankets'), ('stone', 'paint', 'stairwell'), ('smooth', 'book2', 'trough'), ('soft', 'red orange green yellow', 'fruit meal cookies')]:
    for _m in _models.split(): ON_MODEL[_m] = {k: CLASSES.index(_c) for k in _mats.split()}


def surface(name, model=''):
    _, _, _, rough, metal, em, _, _ = MATS[name]
    if em > 0: return 8
    if name in ON_MODEL.get(model, {}): return ON_MODEL[model][name]
    if name in NAMED: return NAMED[name]
    return 3 if metal >= 0.5 else 4 if rough >= 0.9 else 0


def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def mat(name, col, rough=0.6, metal=0.0, emit=0.0, var=0.08, tint=0):
    MATS[name] = (*hexc(col), rough, metal, emit, var, tint)


for a in [('iron', '#5c5e62', 0.5, 0.9), ('steel', '#a8acb4', 0.3, 1), ('dark', '#2a2b2e', 0.45, 0.8), ('rust', '#7a4a30', 0.75, 0.5, 0, 0.25), ('rust2', '#5a3a2a', 0.8, 0.4, 0, 0.25),
          ('copper', '#b06a3a', 0.35, 1, 0, 0.15), ('patina', '#4a8a78', 0.6, 0.4, 0, 0.15), ('brass', '#c8a048', 0.3, 1), ('gold', '#e8b840', 0.25, 1), ('chrome', '#d0d4dc', 0.15, 1),
          ('wood', '#7a5434', 0.75, 0, 0, 0.15), ('wood2', '#4e3420', 0.8, 0, 0, 0.15), ('wood3', '#a07a50', 0.7, 0, 0, 0.12), ('rubber', '#1c1c1e', 0.8), ('bone', '#d8ccb0', 0.5),
          ('fur', '#e8e4dc', 0.95), ('stone', '#8a847c', 0.85, 0, 0, 0.12), ('stone2', '#5e5a56', 0.9, 0, 0, 0.12), ('cloth', '#8a2a2a', 0.95), ('leather', '#4a3020', 0.55),
          ('white', '#dcdcd8', 0.5), ('black', '#141416', 0.5), ('red', '#b02420', 0.45), ('blue', '#2a4a9a', 0.5), ('green', '#3a7a3a', 0.5), ('yellow', '#d8a820', 0.5),
          ('purple', '#6a2a9a', 0.6), ('pink', '#f07aa8', 0.5), ('clay', '#a0603a', 0.8), ('glass', '#8aa8b8', 0.1, 0.5), ('fire', '#ff8a20', 0.5, 0, 1), ('lamp', '#ffe0a0', 0.5, 0, 1),
          ('screen', '#60a0ff', 0.3, 0, 0.8), ('magic', '#b060ff', 0.3, 0, 1), ('goo', '#70e040', 0.3, 0, 0.8), ('tier', '#ffffff', 0.3, 1, 0, 0.03, 1), ('tierglow', '#ffffff', 0.3, 0, 1, 0, 1),
          ('paint', '#ffffff', 0.5, 0, 0, 0.05, 1), ('card', '#a88458', 0.9, 0, 0, 0.12), ('bag', '#1a1a1e', 0.35), ('leaf', '#3a5a2a', 0.8, 0, 0, 0.2), ('hay', '#b89a50', 0.95, 0, 0, 0.2),
          ('barnred', '#7c2a22', 0.8, 0, 0, 0.12), ('barnred2', '#6a241e', 0.8, 0, 0, 0.12), ('barnwhite', '#b8ab90', 0.8, 0, 0, 0.1)]:
    mat(*a)


class Model:
    def __init__(self, name, ao=0.5, seed=1):
        self.name, self.ao = name, ao; self.parts = {}; self.marks = {}; self.rng = random.Random(seed)
        self.stack = [Matrix.Identity(4)]; self.part('main'); self.m = 'iron'; self.bev = 0.0

    def part(self, name, pivot=(0, 0, 0)):
        if name not in self.parts: self.parts[name] = dict(v=[], n=[], c=[], f=[], e=[], pivot=Vector(pivot))
        self.cur = self.parts[name]; return self

    def use(self, m, bev=None):
        self.m = m
        if bev is not None: self.bev = bev
        return self

    @contextmanager
    def at(self, pos=(0, 0, 0), rot=(0, 0, 0), s=1.0, M=None):
        if M is None:
            S = Matrix.Diagonal((*(s if hasattr(s, '__len__') else (s, s, s)), 1))
            M = Matrix.Translation(pos) @ Euler([math.radians(a) for a in rot], 'YXZ').to_matrix().to_4x4() @ S
        self.stack.append(self.stack[-1] @ M)
        try: yield self
        finally: self.stack.pop()

    def mark(self, name, p): self.marks[name] = [round(c, 4) for c in (self.stack[-1] @ Vector(p))]

    def emit(self, bm, m=None, bev=None, seg=1, sharp=40, M=None, jit=0.0):
        name = m or self.m; cls = surface(name, self.name)
        micro = bev is None and self.bev == 0 and not jit and cls < 8 and len(bm.faces) == 6
        bev = self.bev if bev is None else bev
        if micro:  # a micro-bevel on every plain box big enough to show one
            short = min(e.calc_length() for e in bm.edges) * max(self.stack[-1].to_scale())
            if short > 0.05: bev = min(0.012, short * 0.08) / max(self.stack[-1].to_scale())
        tag = bm.faces.layers.int.new('worn')
        if bev > 0:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(50)]
            if edges:
                for f in bmesh.ops.bevel(bm, geom=edges, offset=bev, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)['faces']: f[tag] = 1
        if jit:
            for v in bm.verts: v.co += Vector([self.rng.uniform(-jit, jit) for _ in range(3)])
        T = self.stack[-1] @ (M or Matrix.Identity(4))
        bmesh.ops.transform(bm, matrix=T, verts=bm.verts)
        if T.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
        lim = math.radians(sharp)
        for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < lim
        lay = bm.loops.layers.float_vector.new('edge'); fid = bm.faces.layers.int.new('fid')
        worn = {f for f in bm.faces if f[tag]}; sizes = [None]; whole = set()
        if cls < 8 and not jit: faces_layout(bm, worn, lay, fid, sizes, whole)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        r, g, b, rough, metal, em, var, tint = MATS[name]
        if cls in (2, 4): rough = max(rough, 0.85)
        k = 1 + self.rng.uniform(-var, var)
        col = (min(1, r * k), min(1, g * k), min(1, b * k), rough, metal, em, tint, cls)
        P = self.cur; cache = {}
        # smooth normals across smooth edges
        for f in bm.faces:
            fi = f[fid]
            for l in f.loops:
                n = Vector(); seen = {f}; todo = [l]
                while todo:
                    q = todo.pop(); n += q.face.normal * q.face.calc_area()
                    for e, nb in ((q.edge, q.link_loop_radial_prev), (q.link_loop_prev.edge, q.link_loop_prev.link_loop_radial_prev)):
                        if e.smooth and nb.face not in seen:
                            seen.add(nb.face); todo.append(nb if nb.vert == l.vert else nb.link_loop_next)
                n.normalize()
                key = (l.vert.index if l.vert.index >= 0 else id(l.vert), round(n.x, 2), round(n.y, 2), round(n.z, 2), round(l.vert.co.x, 4), round(l.vert.co.y, 4), round(l.vert.co.z, 4), *((l[lay].x, l[lay].y, *sizes[fi]) if fi else ()))
                i = cache.get(key)
                if i is None:
                    i = cache[key] = len(P['v']); P['v'].append(tuple(l.vert.co)); P['n'].append(tuple(n)); P['c'].append((*col, 1 if fi in whole else 0)); P['e'].append((l[lay].x, l[lay].y, *sizes[fi]) if fi else (128, 128, 0, 0))
                P['f'].append(i)
        bm.free(); return self

    # ---- primitives. Positions are centres.
    def box(self, c, size, rot=(0, 0, 0), **kw):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size, 1)))
        return self.emit(bm, M=Matrix.Translation(c) @ Euler([math.radians(a) for a in rot], 'YXZ').to_matrix().to_4x4(), **kw)

    def cyl(self, a, b, r, r2=None, n=12, caps=True, **kw):
        a, b = Vector(a), Vector(b); d = b - a; L = d.length
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=L)
        M = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        kw.setdefault('sharp', 50)
        return self.emit(bm, M=M, **kw)

    def ball(self, c, r, n=10, **kw):
        r = r if hasattr(r, '__len__') else (r, r, r)
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(4, n * 2 // 3), radius=1, matrix=Matrix.Diagonal((*r, 1)))
        kw.setdefault('sharp', 80); kw['bev'] = 0
        return self.emit(bm, M=Matrix.Translation(c), **kw)

    def rock(self, c, r, jit=0.2, sub=1, **kw):
        r = r if hasattr(r, '__len__') else (r, r, r)
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        for v in bm.verts: v.co = Vector([v.co[i] * r[i] * (1 + self.rng.uniform(-jit, jit)) for i in range(3)])
        kw.setdefault('sharp', 30); kw['bev'] = 0
        return self.emit(bm, M=Matrix.Translation(c), **kw)

    def lathe(self, prof, c=(0, 0, 0), n=16, rot=(0, 0, 0), arc=360, **kw):
        """prof: [(r, y)] revolved about Y."""
        bm = bmesh.new(); full = arc >= 360; steps = n if full else n + 1
        rings = []
        for i in range(steps):
            a = math.radians(arc) * i / n
            rings.append([bm.verts.new((math.sin(a) * r, y, math.cos(a) * r)) for r, y in prof])
        for i in range(n):
            A, B = rings[i], rings[(i + 1) % steps]
            for j in range(len(prof) - 1):
                try: bm.faces.new((A[j], B[j], B[j + 1], A[j + 1]))
                except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        kw.setdefault('sharp', 50)
        return self.emit(bm, M=Matrix.Translation(c) @ Euler([math.radians(a) for a in rot], 'YXZ').to_matrix().to_4x4(), **kw)

    def torus(self, c, R, r, rot=(0, 0, 0), n=16, k=6, arc=360, **kw):
        prof = [(R + math.cos(t) * r, math.sin(t) * r) for t in [i / k * 2 * math.pi for i in range(k + 1)]]
        kw.setdefault('sharp', 80); kw['bev'] = 0
        return self.lathe(prof, c, n, rot, arc, **kw)

    def tube(self, pts, r, n=6, caps=True, **kw):
        P = [Vector(p) for p in pts]; bm = bmesh.new(); rings = []; up = None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if up is None: up = t.orthogonal().normalized()
            up = (up - t * up.dot(t)).normalized(); side = t.cross(up)
            rr = r[i] if hasattr(r, '__len__') else r
            rings.append([bm.verts.new(p + (up * math.cos(a) + side * math.sin(a)) * rr) for a in [j / n * 2 * math.pi for j in range(n)]])
        for A, B in zip(rings, rings[1:]):
            for j in range(n): bm.faces.new((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]))
        if caps: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        kw.setdefault('sharp', 80); kw['bev'] = 0
        return self.emit(bm, **kw)

    def prism(self, pts, depth, c=(0, 0, 0), rot=(0, 0, 0), **kw):
        """Extrude a 2D outline in XY along Z (centred)."""
        bm = bmesh.new(); vs = [bm.verts.new((x, y, -depth / 2)) for x, y in pts]; f = bm.faces.new(vs)
        ex = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.emit(bm, M=Matrix.Translation(c) @ Euler([math.radians(a) for a in rot], 'YXZ').to_matrix().to_4x4(), **kw)

    def spike(self, a, d, L, r, n=5, **kw):
        a = Vector(a); kw['bev'] = 0; return self.cyl(a, a + Vector(d).normalized() * L, r, 0.0, n, **kw)

    def wheel(self, c, R, w, tyre='rubber', hub='iron', spokes=0, n=16):
        with self.at(c, (0, 0, 90)):
            self.lathe([(R * 0.7, -w / 2), (R * 0.95, -w / 2), (R, -w * 0.3), (R, w * 0.3), (R * 0.95, w / 2), (R * 0.7, w / 2), (R * 0.7, -w / 2)], n=n, m=tyre, bev=0)
            if spokes:
                self.cyl((0, -w * 0.4, 0), (0, w * 0.4, 0), R * 0.18, n=8, m=hub)
                for i in range(spokes):
                    a = i / spokes * 6.283; self.cyl((0, 0, 0), (math.cos(a) * R * 0.72, 0, math.sin(a) * R * 0.72), max(0.008, R * 0.03), n=4, m=hub, bev=0)
            else: self.cyl((0, -w * 0.4, 0), (0, w * 0.4, 0), R * 0.72, n=n, m=hub)

    def rivets(self, a, b, k, r=0.02, m=None):
        a, b = Vector(a), Vector(b)
        for i in range(k): self.box(a.lerp(b, i / max(1, k - 1)), (r, r, r), m=m, bev=0)


def qsize(x):
    """Face sizes from 1 cm to 20 m in one byte."""
    return int(min(255, max(1, round(1 + math.log(max(x, 0.01) / 0.01) / math.log(2000) * 254))))


def faces_layout(bm, worn, lay, fid, sizes, whole):
    """Records where each corner lies on its face, measured between the face's convex edges.
    Rectangles: (s, t, width, height). Round caps: (x, y, radius, 0). Bevel strips: (0, 0, 0, 255).
    A side without a convex edge is pushed out of reach."""
    def hard(e, f):
        if len(e.link_faces) != 2: return False
        o = e.link_faces[0] if e.link_faces[1] == f else e.link_faces[1]
        return e.is_convex and (o in worn or e.calc_face_angle(0) > math.radians(28))
    sizes.append((0, 255))
    for f in bm.faces:
        if f in worn:
            f[fid] = 1
            for l in f.loops: l[lay] = (0, 0, 0)
            continue
        L = list(f.loops); H = [hard(l.edge, f) for l in L]
        if not any(H): continue
        if len(L) == 4:
            if not (H[0] or H[2]): L, H = L[1:] + L[:1], H[1:] + H[:1]  # strips share one layout around a cylinder
            P = [l.vert.co for l in L]
            # axis s runs along edge 0, between edges 3 and 1; axis t between edges 0 and 2
            w = ((P[1] - P[0]).length + (P[2] - P[3]).length) / 2; h = ((P[3] - P[0]).length + (P[2] - P[1]).length) / 2
            if min(w, h) < 0.012: continue
            def span(size, lo, hi):
                if not lo and not hi: return 0.5, 0.5, 20.0
                pad = max(0.5, size)
                a, b = (0 if lo else pad), (0 if hi else pad); tot = size + a + b
                return a / tot, (a + size) / tot, tot
            s0, s1, W = span(w, H[3], H[1]); t0, t1, T = span(h, H[0], H[2])
            for l, (a, b) in zip(L, ((s0, t0), (s1, t0), (s1, t1), (s0, t1))): l[lay] = (round(a * 255), round(b * 255), 0)
            f[fid] = len(sizes); sizes.append((qsize(W), qsize(T)))
            if all(H) and abs((P[1] - P[0]).length - (P[2] - P[3]).length) < 0.1 * w: whole.add(f[fid])
        elif len(L) >= 6 and all(H):
            c = f.calc_center_median(); u = (L[0].vert.co - c); R = u.length
            if R < 0.02 or any(abs((l.vert.co - c).length - R) > R * 0.1 for l in L): continue
            u = u / R; v = f.normal.cross(u)
            for l in L:
                d = (l.vert.co - c) / R; l[lay] = (round(127.5 + 127.5 * max(-1, min(1, d.dot(u)))), round(127.5 + 127.5 * max(-1, min(1, d.dot(v)))), 0)
            f[fid] = len(sizes); sizes.append((qsize(R), 0))


def bake(model, rays=14, ground=True):
    V, F, o = [], [], 0
    for P in model.parts.values():
        V += P['v']; f = np.array(P['f'], int).reshape(-1, 3) + o; F += f.tolist(); o += len(P['v'])
    if ground:
        V += [(-50, -0.01, -50), (50, -0.01, -50), (50, -0.01, 50), (-50, -0.01, 50)]; F += [[o, o + 2, o + 1], [o, o + 3, o + 2]]
    tree = BVHTree.FromPolygons(V, F)
    k = np.arange(rays) + 0.5; r = np.sqrt(k / rays); a = k * 2.39996
    H = np.column_stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)])
    R = model.ao; eps = R * 0.01; cache = {}
    for P in model.parts.values():
        v = np.array(P['v']).reshape(-1, 3); n = np.array(P['n']).reshape(-1, 3); f = np.array(P['f'], int).reshape(-1, 3)
        # pull samples toward the face centre so corners buried in neighbours still read
        cen = np.zeros_like(v); cnt = np.zeros(len(v))
        for j in range(3): np.add.at(cen, f[:, j], v[f].mean(1)); np.add.at(cnt, f[:, j], 1)
        cen /= np.maximum(cnt, 1)[:, None]
        out = np.ones(len(v))
        for i in range(len(v)):
            key = (*np.round(v[i] / eps).astype(int), *np.round(n[i] * 4).astype(int))
            if key in cache: out[i] = cache[key]; continue
            nn = n[i]; t = np.cross(nn, (0, 1, 0) if abs(nn[1]) < 0.9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; b = np.cross(nn, t)
            d = cen[i] - v[i]; l = np.linalg.norm(d); o_ = Vector(v[i] + d * min(0.5, eps * 6 / max(l, 1e-9)) + nn * eps)
            occ = 0.0
            for dd in (H[:, :1] * t + H[:, 1:2] * b + H[:, 2:] * nn).tolist():
                h = tree.ray_cast(o_, dd, R)
                if h[0] is not None: occ += 1 - (h[3] / R) ** 2
            out[i] = cache[key] = 1 - occ / rays
        P['ao'] = out


def save(models, path, merge=False):
    """merge keeps every other model already in the pack."""
    head = {'models': {}}; blob = bytearray()
    if merge and os.path.exists(path):
        old = gzip.decompress(open(path, 'rb').read()); hl = struct.unpack('<I', old[:4])[0]
        head = json.loads(old[4:4 + hl]); blob = bytearray(old[4 + hl:])
    def put(a):
        nonlocal blob
        while len(blob) % 4: blob.append(0)
        off = len(blob); blob += a.tobytes(); return off
    total = 0
    for M in models:
        ent = {'parts': {}, 'marks': M.marks}
        for name, P in M.parts.items():
            if not P['v']: continue
            v = np.array(P['v']) - np.array(P['pivot']); n = np.array(P['n']); c = np.array(P['c']); f = np.array(P['f'])
            lo, hi = v.min(0) - 1e-4, v.max(0) + 1e-4
            q = np.round((v - lo) / (hi - lo) * 65535).astype('<u2')
            ao = P.get('ao', np.ones(len(v)))
            col = np.round(np.column_stack([c[:, :3], ao]) * 255).astype('u1')
            srf = np.round(np.column_stack([c[:, 3], c[:, 4], c[:, 5], c[:, 6]]) * 255).astype('u1')
            srf[:, 3] = c[:, 7].astype('u1') * 16 + (c[:, 6] > 0) * 8 + c[:, 8].astype('u1')  # surface class, whether the instance tint applies, whether the face is a whole panel
            edge = np.array(P['e']).astype('u1')
            big = len(v) > 65535
            ent['parts'][name] = dict(nv=len(v), ni=len(f), lo=lo.round(5).tolist(), ext=(hi - lo).round(5).tolist(), pivot=[round(x, 4) for x in P['pivot']], big=big,
                                      p=put(q.T.copy()), n=put(np.round(n * 127).astype('i1')), c=put(col), s=put(srf), e=put(edge), i=put(f.astype('<u4' if big else '<u2')))
            total += len(f) // 3
        head['models'][M.name] = ent
    js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    data = gzip.compress(struct.pack('<I', len(js)) + js + bytes(blob), 9, mtime=0)
    open(path, 'wb').write(data); print(f'{path}: {len(models)} models {total} tris {len(data) // 1024} KB')
