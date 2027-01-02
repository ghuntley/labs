"""Modelling kit for Blender. Models are authored in game space (Y up, +Z forward) with bmesh,
bevelled and smoothed in Blender, given ray-traced ambient occlusion and exported as compact meshes."""
import bpy, bmesh, math, os, json, random
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

# surface classes understood by js/gfx/props.js: (roughness, metalness, detail)
SURF = {
    'matte': (0.85, 0, 0), 'paint': (0.45, 0, 0), 'gloss': (0.18, 0, 0), 'carpaint': (0.22, 0.35, 0), 'chrome': (0.15, 1, 0),
    'steel': (0.4, 1, 3), 'iron': (0.6, 0.8, 3), 'brass': (0.3, 1, 0), 'gold': (0.25, 1, 0), 'rubber': (0.8, 0, 0),
    'wood': (0.6, 0, 1), 'plank': (0.85, 0, 1), 'cloth': (0.95, 0, 2), 'stone': (0.85, 0, 4), 'plaster': (0.9, 0, 4),
    'brick': (0.9, 0, 5), 'glass': (0.06, 0.6, 0), 'skin': (0.5, 0, 0), 'leaf': (0.8, 0, 6), 'leather': (0.55, 0, 2),
    'glow': (0.5, 0, 7), 'ceramic': (0.15, 0, 0), 'snow': (0.7, 0, 0), 'copper': (0.55, 0.3, 4), 'hide': (0.8, 0, 2),
    'roof': (0.8, 0, 8), 'ashlar': (0.85, 0, 9), 'rubble': (0.95, 0, 10), 'bark': (0.95, 0, 11), 'siding': (0.8, 0, 12), 'window': (0.1, 0.5, 13), 'lit': (0.3, 0, 14), 'spots': (0.8, 0, 15), 'shade': (0.9, 0, 16), 'wax': (0.45, 0, 0),
}
KINDS = list(SURF)
# Hard, worked materials get a few millimetres taken off every sharp corner, so that edges catch the light.
CHAMFER = {'matte', 'paint', 'gloss', 'carpaint', 'chrome', 'steel', 'iron', 'brass', 'gold', 'rubber', 'wood', 'plank', 'stone', 'leather', 'ceramic', 'copper'}


def rgb(c):
    if isinstance(c, str):
        c = c.lstrip('#'); c = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return np.array(c, float)


class Model:
    def __init__(self, name, ao=1.0, ground=True):
        self.name, self.ao, self.ground = name, ao, ground
        self.parts = []  # (verts, tris, normals, color, kind, group)
        self.stack = [Matrix.Identity(4)]
        self.group = 0
        self.marks = {}
        self.chamfers = 0   # how many parts may still be given micro-bevels

    # ---- transforms
    def at(self, x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
        S = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
        M = Matrix.Translation((x, y, z)) @ Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'ZXY').to_matrix().to_4x4() @ S
        return _Ctx(self, self.stack[-1] @ M)

    def mark(self, k, x, y, z): self.marks[k] = [round(v, 3) for v in self.stack[-1] @ Vector((x, y, z))]

    # ---- core
    def add(self, bm, col, kind='matte', bevel=0, seg=1, smooth=40, M=None, sub=0, disp=None, colfn=None):
        micro = False
        if bevel <= 0 and self.chamfers > 0 and kind in CHAMFER and not sub and not disp and colfn is None and 4 <= len(bm.faces) <= 40:
            co = np.array([v.co[:] for v in bm.verts]); ext = np.sort(np.ptp(co, 0)) * self.stack[-1].to_scale()[0]
            if ext[0] >= 0.012 and ext[2] >= 0.08:
                bevel = min(0.008, max(0.0025, ext[0] * 0.12)) / self.stack[-1].to_scale()[0]; seg = 1; micro = True; self.chamfers -= 1
        if bevel > 0:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6]
            if edges:
                res = bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
                if micro:
                    for f in res['faces']: f.tag = True
        if sub:
            me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
            ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
            md = ob.modifiers.new('s', 'SUBSURF'); md.levels = sub
            dg = bpy.context.evaluated_depsgraph_get()
            bm = bmesh.new(); bm.from_object(ob, dg)
            bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        if disp:
            bm.normal_update()
            for v in bm.verts: v.co += v.normal * disp(v.co)
        T = self.stack[-1] @ (M or Matrix.Identity(4))
        bmesh.ops.transform(bm, matrix=T, verts=bm.verts)
        if T.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if getattr(self, 'recalc', True) else None
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.normal_update()
        lim = math.cos(math.radians(smooth))
        V, N = [], []
        for f in bm.faces:
            fn = f.normal
            for v in f.verts:
                n = Vector()
                if micro and f.tag:
                    # the chamfer shades as a rounding between the faces it joins
                    for g in v.link_faces:
                        if not g.tag: n += g.normal * g.calc_area()
                    if n.length > 1e-12: n = n.normalized() + fn * 0.35
                elif smooth > 0:
                    for g in v.link_faces:
                        if g.normal.dot(fn) > lim and not (micro and g.tag): n += g.normal * g.calc_area()
                else: n = fn.copy()
                if n.length < 1e-12: n = fn.copy()
                n.normalize(); V.append(v.co[:]); N.append(n[:])
        bm.free()
        if not V: return
        V = np.array(V); N = np.array(N)
        C = np.tile(rgb(col), (len(V), 1)) if colfn is None else np.array([colfn(v, n) for v, n in zip(V, N)])
        self.parts.append((V, N, C, KINDS.index(kind), self.group))

    # ---- primitives
    def box(self, w, h, d, x=0, y=0, z=0, col='#888888', kind='matte', b=0.0, seg=1, rx=0, ry=0, rz=0, taper=None, cut=0, **kw):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        if cut: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cut, use_grid_fill=True)
        for v in bm.verts:
            t = v.co.y + .5
            v.co = Vector((v.co.x * w, v.co.y * h, v.co.z * d))
            if taper: v.co.x *= 1 + (taper[0] - 1) * t; v.co.z *= 1 + (taper[1] - 1) * t
        self.add(bm, col, kind, b, seg, M=_m(x, y, z, rx, ry, rz), **kw)

    def cyl(self, r, h, x=0, y=0, z=0, col='#888888', kind='matte', n=12, r2=None, rx=0, ry=0, rz=0, b=0, cap=True, **kw):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h,
                              matrix=Matrix.Rotation(-math.pi / 2, 4, 'X'))
        self.add(bm, col, kind, b, M=_m(x, y, z, rx, ry, rz), **kw)

    def ball(self, r, x=0, y=0, z=0, col='#888888', kind='matte', s=(1, 1, 1), n=12, rx=0, ry=0, rz=0, **kw):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(4, n // 2 + 1), radius=r)
        for v in bm.verts: v.co = Vector((v.co.x * s[0], v.co.z * s[1], v.co.y * s[2]))
        kw.setdefault('smooth', 80)
        self.add(bm, col, kind, M=_m(x, y, z, rx, ry, rz), **kw)

    def rock(self, r, x=0, y=0, z=0, col='#777777', kind='stone', s=(1, 1, 1), sub=2, amp=0.25, seed=0, ry=0, **kw):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = Vector((seed * 3.1, seed * 1.7, seed * 5.3))
        for v in bm.verts:
            k = 1 + amp * noise.fractal(v.co * 1.3 + o, 1, 2, 3)
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2])) * r * k
        kw.setdefault('smooth', 50)
        self.add(bm, col, kind, M=_m(x, y, z, 0, ry, 0), **kw)

    def lathe(self, prof, x=0, y=0, z=0, col='#888888', kind='matte', n=16, rx=0, ry=0, rz=0, s=(1, 1, 1), arc=360, **kw):
        """prof: [(r, y), ...] from bottom to top."""
        bm = bmesh.new(); full = arc >= 360; cnt = n if full else n + 1
        rings = []
        for r, h in prof:
            if r < 1e-5: rings.append([bm.verts.new((0, h * s[1], 0))]); continue
            rings.append([bm.verts.new((math.cos(a) * r * s[0], h * s[1], math.sin(a) * r * s[2])) for a in (math.radians(arc) * i / n for i in range(cnt))])
        for A, B in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % cnt
                q = [A[i % len(A)], A[j % len(A)], B[j % len(B)], B[i % len(B)]]
                q = list(dict.fromkeys(q))
                if len(q) >= 3:
                    try: bm.faces.new(q[::-1])
                    except ValueError: pass
        self.add(bm, col, kind, M=_m(x, y, z, rx, ry, rz), **kw)

    def tube(self, pts, r, col='#888888', kind='matte', n=8, cap=True, **kw):
        pts = [Vector(p) for p in pts]; rs = r if isinstance(r, (list, tuple, np.ndarray)) else [r] * len(pts)
        bm = bmesh.new(); rings = []; up = Vector((0, 1, 0))
        t0 = (pts[1] - pts[0]).normalized()
        if abs(t0.dot(up)) > 0.9: up = Vector((1, 0, 0))
        side = t0.cross(up).normalized()
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            side = (side - t * side.dot(t)).normalized(); u = t.cross(side)
            rr = rs[i]; ra, rb = rr if isinstance(rr, (tuple, list)) else (rr, rr)
            rings.append([bm.verts.new(p + side * math.cos(a) * ra + u * math.sin(a) * rb) for a in (2 * math.pi * k / n for k in range(n))])
        for A, B in zip(rings, rings[1:]):
            for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
        if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        kw.setdefault('smooth', 70)
        self.add(bm, col, kind, **kw)

    def rod(self, a, b, r, col='#888888', kind='matte', n=6, r2=None, **kw):
        self.tube([a, b], [r, r if r2 is None else r2], col, kind, n, **kw)

    def extrude(self, poly, depth, x=0, y=0, z=0, col='#888888', kind='matte', axis='z', b=0, **kw):
        """poly in the plane perpendicular to axis, centred on the origin along axis."""
        bm = bmesh.new()
        def P(u, v, w): return {'z': (u, v, w), 'x': (w, v, u), 'y': (u, w, v)}[axis]
        A = [bm.verts.new(P(u, v, -depth / 2)) for u, v in poly]; B = [bm.verts.new(P(u, v, depth / 2)) for u, v in poly]
        bm.faces.new(A); bm.faces.new(B[::-1])
        for i in range(len(A)):
            j = (i + 1) % len(A); bm.faces.new((A[i], A[j], B[j], B[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        M = _m(x, y, z, kw.pop('rx', 0), kw.pop('ry', 0), kw.pop('rz', 0))
        self.add(bm, col, kind, b, M=M, **kw)

    def loft(self, sections, col='#888888', kind='matte', cap=True, closed=True, **kw):
        """sections: list of equal-length point rings."""
        bm = bmesh.new(); R = [[bm.verts.new(p) for p in s] for s in sections]; n = len(R[0])
        for A, B in zip(R, R[1:]):
            for i in range(n if closed else n - 1):
                j = (i + 1) % n; bm.faces.new((A[i], A[j], B[j], B[i]))
        if cap and closed: bm.faces.new(R[0]); bm.faces.new(R[-1][::-1])
        kw.setdefault('smooth', 60)
        self.add(bm, col, kind, **kw)

    def grid(self, nu, nv, fn, col='#888888', kind='matte', two=False, **kw):
        bm = bmesh.new()
        G = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu): bm.faces.new((G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]))
        if two:
            g = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])
            bmesh.ops.reverse_faces(bm, faces=[f for f in g['geom'] if isinstance(f, bmesh.types.BMFace)])
        kw.setdefault('smooth', 80)
        self.recalc = False; self.add(bm, col, kind, **kw); self.recalc = True

    def torus(self, R, r, x=0, y=0, z=0, col='#888888', kind='matte', n=16, m=6, rx=0, ry=0, rz=0, arc=360, **kw):
        with self.at(x, y, z, ry, rx, rz):
            pts = [(math.cos(a) * R, 0, math.sin(a) * R) for a in (math.radians(arc) * i / n for i in range(n + 1))]
            self.tube(pts, r, col, kind, m, cap=arc < 360, **kw)

    def both(self, fn):
        for s in (1, -1): fn(s)

    # ---- export
    def export(self, out):
        V = np.concatenate([p[0] for p in self.parts]); N = np.concatenate([p[1] for p in self.parts]); C = np.concatenate([p[2] for p in self.parts])
        K = np.concatenate([np.full(len(p[0]), p[3]) for p in self.parts]); G = np.concatenate([np.full(len(p[0]), p[4]) for p in self.parts])
        key = np.column_stack([np.round(V * 2000), np.round(N * 30), np.round(C * 255), K, G]).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        inv = inv.ravel()
        ao = np.ones(len(first))
        if self.ao > 0:
            tris = [(i, i + 1, i + 2) for i in range(0, len(V), 3)]
            verts = [Vector(v) for v in V]
            lo, hi = V.min(0), V.max(0); size = float(np.linalg.norm(hi - lo))
            if self.ground:
                e = size * 2; o = len(verts); g = min(0, lo[1]) - 0.002
                verts += [Vector((-e, g, -e)), Vector((e, g, -e)), Vector((e, g, e)), Vector((-e, g, e))]; tris += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
            bvh = BVHTree.FromPolygons(verts, tris)
            dist = min(max(size * 0.25, 0.15), 6.0) if self.ao == 1.0 else self.ao
            rng = np.random.default_rng(7); S = 14
            dirs = rng.standard_normal((S, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
            glow = (KINDS.index('glow'), KINDS.index('lit'), KINDS.index('shade'))
            for i, f in enumerate(first):
                if K[f] in glow: continue
                n = N[f]; o = Vector(V[f] + n * (size * 0.0015 + 0.001)); occ = 0.0
                for d in dirs:
                    if d @ n < 0: d = -d
                    dd = d + n * 0.6; dd /= np.linalg.norm(dd)
                    hit = bvh.ray_cast(o, Vector(dd), dist)
                    if hit[0] is not None: occ += 1 - (hit[3] / dist) ** 0.7
                ao[i] = 1 - 0.75 * occ / S
        np.savez(f'{out}/{self.name}.npz', V=V[first], N=N[first], C=C[first], K=K[first], G=G[first], A=ao, I=inv.reshape(-1, 3), marks=json.dumps(self.marks))
        print(f'model {self.name}: {len(V) // 3} tris', flush=True)


def _m(x, y, z, rx=0, ry=0, rz=0):
    return Matrix.Translation((x, y, z)) @ Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'ZXY').to_matrix().to_4x4()


class _Ctx:
    def __init__(s, m, M): s.m, s.M = m, M
    def __enter__(s): s.m.stack.append(s.M); return s.m
    def __exit__(s, *a): s.m.stack.pop()


def rrect(w, h, r, n=3, cx=0, cy=0):
    """Rounded rectangle outline."""
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4); pts = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); pts.append((cx + sx * (w / 2 - r) + math.cos(a) * r, cy + sy * (h / 2 - r) + math.sin(a) * r))
    return pts


def ring(w, h, y=0, z=0, x=0, n=16, p=2.0):
    """Superellipse cross-section in the XY plane at depth z."""
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n; c, s = math.cos(a), math.sin(a)
        out.append((x + w * math.copysign(abs(c) ** (2 / p), c), y + h * math.copysign(abs(s) ** (2 / p), s), z))
    return out


def spline(pts, k=6):
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(k):
            t = j / k
            out.append(tuple(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)))
    out.append(tuple(P[-2])); return out


def lerp(a, b, t): return a + (b - a) * t
def mix(a, b, t): return tuple(rgb(a) * (1 - t) + rgb(b) * t)


MODELS = {}
def model(fn=None, **kw):
    def deco(f): MODELS[f.__name__] = (f, kw); return f
    return deco(fn) if fn else deco


def build_all(out, only=None, chamfer=()):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(out, exist_ok=True)
    for name, (f, kw) in MODELS.items():
        if only and name not in only: continue
        random.seed(name)
        m = Model(name, **kw); m.chamfers = 36 if name in chamfer else 0; f(m); m.export(out)
