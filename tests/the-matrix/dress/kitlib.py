"""Modelling framework for the clutter kit (runs inside Blender).

Each prop is a function that adds parts to the current model `K`. Parts are bmeshes in game space
(Y up, +Z front). On export every prop gets hardened normals, box or custom UVs into the shared
atlas, baked vertex occlusion and an edge-wear mask.
"""
import bpy, bmesh, math, random, json, os, sys, struct, zlib
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dresskit as dk
from dresskit import fillet, catenary, rrect

HERE = os.path.dirname(os.path.abspath(__file__))
_T = json.load(open(os.path.join(HERE, 'kit_cells.json')))
CELLS = {c['name']: c for c in _T['cells']}
NSURF = _T['surf']

# surface defaults: rough, metal, wear
DEF = {'plain': (.5, 0, .2), 'paint': (.5, 0, .8), 'steel': (.5, 1, .5), 'brushed': (.35, 1, .2), 'rust': (.85, 0, .2), 'galv': (.45, 1, .3),
       'card': (.9, 0, .3), 'wood': (.85, 0, .4), 'ply': (.75, 0, .3), 'veneer': (.45, 0, .3), 'concrete': (.9, 0, .3), 'plaster': (.9, 0, .2),
       'fabric': (.95, 0, 0), 'leather': (.5, 0, .3), 'film': (.35, 0, 0), 'paper': (.85, 0, 0), 'clay': (.9, 0, .3), 'rubber': (.8, 0, .1),
       'ribs': (.5, .0, .3), 'mesh': (.5, 1, .2), 'tread': (.5, 1, .4), 'worn': (.6, 0, .6), 'leafy': (.7, 0, 0), 'dirt': (.95, 0, 0)}


def hexc(c):
    if isinstance(c, str):
        c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c)


class Mat:
    def __init__(self, cell='plain', col='#808080', rough=None, metal=None, wear=None, tint=False, scale=1.0, swap=False):
        self.cell = CELLS[cell]; self.label = self.cell['i'] >= NSURF
        d = DEF.get(cell, (1.0, 1.0, 0.0))
        self.col = hexc('#ffffff' if self.label and col == '#808080' else col)
        self.rough = d[0] if rough is None else rough
        self.metal = d[1] if metal is None else metal
        self.wear = d[2] if wear is None else wear
        self.tint, self.scale, self.swap = tint, scale, swap

    def but(self, **kw):
        m = Mat.__new__(Mat); m.__dict__.update(self.__dict__)
        if 'col' in kw:
            kw['col'] = hexc(kw['col'])
        m.__dict__.update(kw); return m


def M(cell, col='#808080', rough=None, metal=None, **kw):
    return Mat(cell, col, rough, metal, **kw)


def L(cell, col='#ffffff', **kw):
    """A printed label from the atlas."""
    return Mat(cell, col, **kw)


# Shorthands
def plastic(c, r=.45, **kw): return Mat('plain', c, r, 0, **kw)
def paint(c, r=.5, **kw): return Mat('paint', c, r, 0, **kw)
def steel(c='#6a6c6e', r=.5, **kw): return Mat('steel', c, r, 1, **kw)
def galv(c='#9a9c9c', r=.45, **kw): return Mat('galv', c, r, 1, **kw)
def chrome(c='#c8cacc', r=.2, **kw): return Mat('brushed', c, r, 1, **kw)
def wood(c='#7a6248', **kw): return Mat('wood', c, **kw)
def card(c='#8f7050', **kw): return Mat('card', c, **kw)
def rubber(c='#1e1e1e', **kw): return Mat('rubber', c, **kw)
def paper(c='#c4c0b4', **kw): return Mat('paper', c, **kw)
def cloth(c='#5a5a58', **kw): return Mat('fabric', c, **kw)
def dark(): return Mat('plain', '#0c0c0c', .9, 0, wear=0)


def T(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    """Transform: translate, then rotate (degrees) yaw, pitch, roll, then scale."""
    S = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
    R = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'ZXY').to_matrix().to_4x4()
    return Matrix.Translation((x, y, z)) @ R @ S


PROPS = {}
ORDER = []


def prop(name, on='floor', **meta):
    """Register a prop builder. on: floor | wall | ceil | top.
    meta: tags, shadow, flat (may lie on paths), align, group, vary (scale range), tints, lod."""
    def deco(fn):
        PROPS[name] = (fn, dict(on=on, **meta)); ORDER.append(name); return fn
    return deco


class Part:
    def __init__(self, bm, mat, uv=None, smooth=50, weighted=True, mats=None, wear=None):
        self.bm, self.mat, self.uv, self.smooth, self.weighted, self.mats, self.wear = bm, mat, uv, smooth, weighted, mats or {}, wear


class Kit:
    def __init__(self):
        self.parts = []; self.stack = [Matrix.Identity(4)]; self.rng = random.Random(1); self.lod = 0

    # -- transform stack
    def at(self, *a, **kw):
        k = self
        class C:
            def __enter__(s): k.stack.append(k.stack[-1] @ (a[0] if a and isinstance(a[0], Matrix) else T(*a, **kw)))
            def __exit__(s, *e): k.stack.pop()
        return C()

    def add(self, bm, mat, uv=None, smooth=50, weighted=True, mats=None, m=None, wear=None):
        X = self.stack[-1] @ m if m is not None else self.stack[-1]
        p = Part(bm, mat, uv, smooth, weighted, mats, wear); p.X = X.copy()
        p.off = (self.rng.random() * 7, self.rng.random() * 7)
        self.parts.append(p); return p

    def n(self, hi, lo=None):
        """Segment count for the current level of detail."""
        return hi if not self.lod else (lo if lo is not None else max(4, hi // 2))

    # -- primitives
    def box(self, c, s, mat, b=None, seg=1, faces=None, skip=(), m=None, taper=None):
        """Bevelled box. faces: {'+z': labelMat, ...} maps labels onto sides. skip: sides to drop ('-y')."""
        bm = bmesh.new(); dk.box_bm(bm, (0, 0, 0), s)
        if taper:
            for v in bm.verts:
                if v.co.y > 0:
                    v.co.x *= taper[0]; v.co.z *= taper[1]
        bm.normal_update()
        b = min(s) * 0.08 if b is None else b
        b = min(b, min(s) * 0.3)
        if b > 0.0004 and not (self.lod and b < 0.01):
            dk.bevel_bm(bm, b, seg if not self.lod else 1)
        return self._boxed(bm, c, s, mat, faces, skip, m)

    def _boxed(self, bm, c, s, mat, faces, skip, m):
        bm.normal_update()
        key = lambda n: next((k for k, d in SIDES.items() if n.dot(d) > 0.95), None)
        if skip:
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if key(f.normal) in skip], context='FACES_ONLY')
        mats = {}
        if faces:
            for i, (k, lm) in enumerate(faces.items()):
                mats[i + 1] = (lm, k)
                for f in bm.faces:
                    if key(f.normal) == k:
                        f.material_index = i + 1
        X = Matrix.Translation(c)
        p = self.add(bm, mat, mats=mats, m=(m @ X) if m is not None else X); p.size = s
        return p

    def base(self, x, y, z, sx, sy, sz, mat, **kw):
        """Box standing on y."""
        return self.box((x, y + sy / 2, z), (sx, sy, sz), mat, **kw)

    def cyl(self, a, b, r, mat, n=12, r2=None, caps=True, bev=0.0):
        a, b = Vector(a), Vector(b); d = b - a; Lh = d.length; r2 = r if r2 is None else r2
        n = self.n(n, max(5, n // 2)) if n > 6 else n
        if bev and not self.lod:
            prof = ([(0, 0)] if caps else []) + [(r - bev, 0), (r, bev), (r2, Lh - bev), (r2 - bev, Lh)] + ([(0, Lh)] if caps else [])
            return self.lathe(prof, mat, n, m=aim(a, d), raw=True)
        prof = ([(0, 0)] if caps else []) + [(r, 0), (r2, Lh)] + ([(0, Lh)] if caps else [])
        return self.lathe(prof, mat, n, m=aim(a, d), raw=True)

    def post(self, x, y, z, r, h, mat, **kw):
        return self.cyl((x, y, z), (x, y + h, z), r, mat, **kw)

    def lathe(self, prof, mat, n=16, at=(0, 0, 0), m=None, label=None, arc=math.tau, raw=False, cap=False, smooth=50):
        """Revolve (r, y) pairs. label=(i0, i1) or a material per band via dict {band: Mat}."""
        if not raw:
            n = self.n(n, max(6, n // 2))
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('uv')
        full = arc >= math.tau - 1e-6; k = n if full else n + 1
        # arc length along the profile for v
        acc = [0.0]
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            acc.append(acc[-1] + math.hypot(r1 - r0, y1 - y0))
        rmax = max(r for r, _ in prof)
        rings = [[bm.verts.new((r * math.sin(j / n * arc), y, r * math.cos(j / n * arc))) for j in range(k)] if r > 1e-6 else [bm.verts.new((0, y, 0))] for r, y in prof]
        mats = {}; bands = {}
        if label:
            for bi, (rng_, lm) in enumerate(label):
                i0, i1 = rng_; mats[bi + 1] = (lm, None)
                for i in range(i0, i1):
                    bands[i] = (bi + 1, acc[i0], acc[i1])
        circ = max(1, round(rmax * math.tau / (mat.cell.get('size', 0.5) * mat.scale))) if not mat.label else 1
        tsz = mat.cell.get('size', 0.5) * mat.scale
        for i in range(len(rings) - 1):
            A, B = rings[i], rings[i + 1]
            if len(A) == 1 and len(B) == 1:
                continue
            flatcap = abs(prof[i][1] - prof[i + 1][1]) < 1e-6 and (len(A) == 1 or len(B) == 1)
            for j in range(n):
                j1 = (j + 1) % k
                if len(A) == 1:
                    q = [(A[0], j + .5, i), (B[j1], j + 1, i + 1), (B[j], j, i + 1)]
                elif len(B) == 1:
                    q = [(A[j], j, i), (A[j1], j + 1, i), (B[0], j + .5, i + 1)]
                else:
                    q = [(A[j], j, i), (A[j1], j + 1, i), (B[j1], j + 1, i + 1), (B[j], j, i + 1)]
                f = bm.faces.new([v for v, _, _ in q]); f.smooth = True
                band = bands.get(i)
                if band:
                    f.material_index = band[0]
                for l, (v, u, w) in zip(f.loops, q):
                    if band or mat.label:
                        if flatcap or (band and abs(prof[i][1] - prof[i + 1][1]) < abs(prof[i][0] - prof[i + 1][0]) * 0.3):
                            R = max(prof[i][0], prof[i + 1][0]) if not band else max(prof[t][0] for t in range(label[band[0] - 1][0][0], label[band[0] - 1][0][1] + 1))
                            l[uvl].uv = (0.5 + v.co.x / R * 0.5, 0.5 - v.co.z / R * 0.5)
                        else:
                            v0, v1 = (band[1], band[2]) if band else (0, acc[-1])
                            l[uvl].uv = (u / n, (acc[w] - v0) / max(v1 - v0, 1e-6))
                    elif flatcap:
                        l[uvl].uv = (v.co.x / tsz, v.co.z / tsz)
                    else:
                        l[uvl].uv = (u / n * circ, acc[w] / tsz)
        if cap and full:
            for R, rev in ((rings[0], True), (rings[-1], False)):
                if len(R) > 1:
                    f = bm.faces.new(R[::-1] if rev else R)
                    for l in f.loops:
                        l[uvl].uv = (l.vert.co.x / tsz, l.vert.co.z / tsz)
        X = (m if m is not None else Matrix.Identity(4)) @ Matrix.Translation(at)
        return self.add(bm, mat, uv='keep', smooth=smooth, weighted=False, mats=mats, m=X)

    def tube(self, path, r, mat, n=8, bend=0.0, caps=True, r2=None, seg=3):
        P = fillet(path, bend, seg if not self.lod else 1) if bend else [Vector(p) for p in path]
        if self.lod and len(P) > 8 and not bend and not isinstance(r, (list, tuple)):
            P = P[:-1:2] + [P[-1]]
        n = self.n(n, max(4, n // 2)) if n > 4 else n
        bm = bmesh.new(); dk.tube_bm(bm, P, r, n, caps, r2)
        return self.add(bm, mat, smooth=80, weighted=False)

    def torus(self, c, R, r, mat, n=16, k=6, m=None, arc=math.tau):
        n = self.n(n, max(6, n // 2)); k = self.n(k, 4)
        full = arc >= math.tau - 1e-6
        pts = [(R * math.cos(i / n * arc), 0, R * math.sin(i / n * arc)) for i in range(n + 1)]
        bm = bmesh.new(); dk.tube_bm(bm, pts, r, k, not full)
        if full:
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=r * 0.01)
        X = (m if m is not None else Matrix.Identity(4)) @ Matrix.Translation(c)
        return self.add(bm, mat, smooth=100, weighted=False, m=X)

    def prism(self, outline, y0, y1, mat, b=0.0, m=None, seg=1, axis='y', at=(0, 0, 0)):
        """Extrude outline (u, v) along an axis. 'z': (x, y). 'y': (x, -z). 'x': (-z, y)."""
        bm = bmesh.new(); dk.prism_bm(bm, outline, y0, y1)
        if b and not self.lod:
            dk.bevel_bm(bm, b, seg, 40)
        A = {'z': Matrix.Identity(4), 'y': Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1))),
             'x': Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 0, 1)))}[axis]
        X = (m if m is not None else Matrix.Identity(4)) @ Matrix.Translation(at) @ A
        return self.add(bm, mat, m=X)

    def ball(self, c, r, mat, sub=2, lump=0.0, freq=2.0, seed=0, s=(1, 1, 1), floor=None, smooth=180, m=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=max(1, sub - (1 if self.lod and sub > 1 else 0)), radius=1)
        o = Vector((seed * 3.1, seed * 1.7, seed * 5.9))
        for v in bm.verts:
            d = v.co.normalized(); k = 1 + lump * noise.noise(d * freq + o) * 1.6
            v.co = Vector((d.x * r * s[0] * k, d.y * r * s[1] * k, d.z * r * s[2] * k))
            if floor is not None and v.co.y < floor:
                v.co.y = floor
        X = (m if m is not None else Matrix.Identity(4)) @ Matrix.Translation(c)
        return self.add(bm, mat, smooth=smooth, weighted=False, m=X)

    def rock(self, c, s, mat, seed=0, cuts=7, sub=1, m=None, rough=0.25):
        """Angular chunk: a box clipped by random planes."""
        rng = random.Random(seed); bm = bmesh.new(); dk.box_bm(bm, (0, 0, 0), (1, 1, 1))
        for _ in range(cuts if not self.lod else 3):
            n = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))).normalized()
            d = 0.62 - rough * rng.random()
            r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * d, plane_no=n, clear_outer=True)
            es = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            if es:
                bmesh.ops.holes_fill(bm, edges=es)
        for v in bm.verts:
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        X = (m if m is not None else Matrix.Identity(4)) @ Matrix.Translation(c)
        return self.add(bm, mat, smooth=20, weighted=False, m=X)

    def sheet(self, w, d, mat, nx=4, nz=4, h=None, at=(0, 0, 0), m=None, two=True, shape=None, thick=0.0, back=None):
        """A grid in XZ centred on the origin, facing +Y. h(u, v)->y or (x, y, z) offset. UV 0..1."""
        if self.lod:
            nx, nz = max(1, nx // 2), max(1, nz // 2)
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('uv'); G_ = {}
        for j in range(nz + 1):
            for i in range(nx + 1):
                u, v = i / nx, j / nz; x, z = (u - .5) * w, (.5 - v) * d
                if shape:
                    x, z = shape(u, v)
                y = h(u, v) if h else 0.0
                p = Vector((x, y, z)) if not isinstance(y, (tuple, list, Vector)) else Vector(y)
                G_[i, j] = bm.verts.new(p)
        tsz = mat.cell.get('size', 1) * mat.scale
        su, sv = (1, 1) if mat.label else (w / tsz, d / tsz)
        for j in range(nz):
            for i in range(nx):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                f = bm.faces.new([G_[k] for k in q]); f.smooth = True
                for l, (a, b) in zip(f.loops, q):
                    l[uvl].uv = (a / nx * su, b / nz * sv)
        mats = {}
        if two or thick:
            bm.normal_update()
            back_v = {v: bm.verts.new(v.co - v.normal * (thick or 0.0006)) for v in list(bm.verts)}
            front = list(bm.faces)
            for f in front:
                g = bm.faces.new([back_v[v] for v in reversed(f.verts)]); g.smooth = True
                if back is not None:
                    g.material_index = 1; mats[1] = (back, None)
                src = {l.vert: l[uvl].uv.copy() for l in f.loops}
                for l, v in zip(g.loops, reversed(f.verts)):
                    l[uvl].uv = src[v] if back is None or back.label == mat.label else (src[v][0] * w / 0.3, src[v][1] * d / 0.3)
            if thick:
                for e in [e for e in bm.edges if e.is_boundary and e.verts[0] in back_v]:
                    l = e.link_loops[0]; a, b = l.vert, l.link_loop_next.vert
                    g = bm.faces.new((b, a, back_v[a], back_v[b]))
                    for l2 in g.loops:
                        l2[uvl].uv = (0.02, 0.02)
        X = (m if m is not None else Matrix.Identity(4)) @ Matrix.Translation(at)
        return self.add(bm, mat, uv='keep', smooth=70, weighted=False, mats=mats, m=X)

    def quad(self, c, w, h, mat, facing='+z', m=None, off=0.0015):
        """Flat label on a side."""
        R = {'+z': T(), '-z': T(ry=180), '+x': T(ry=90), '-x': T(ry=-90), '+y': T(rx=-90), '-y': T(rx=90)}[facing]
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('uv')
        vs = [bm.verts.new((x * w / 2, y * h / 2, off)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = bm.faces.new(vs)
        for l, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            l[uvl].uv = uv if mat.label else (uv[0] * w / 0.4, uv[1] * h / 0.4)
        X = (m if m is not None else Matrix.Identity(4)) @ Matrix.Translation(c) @ R
        return self.add(bm, mat, uv='keep', m=X)

    def custom(self, bm, mat, **kw):
        return self.add(bm, mat, **kw)

    def blob(self, fn, mat, nu=12, nv=8, at=(0, 0, 0), m=None, close_top=True, close_bot=True):
        """Closed soft body: fn(u, v)->(x, y, z) with u around (0..1) and v bottom to top."""
        nu, nv = self.n(nu, max(6, nu // 2)), self.n(nv, max(3, nv // 2))
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('uv')
        R = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu)] for j in range(nv + 1)]
        tsz = mat.cell.get('size', 0.5) * mat.scale
        circ = sum((R[nv // 2][i].co - R[nv // 2][(i + 1) % nu].co).length for i in range(nu)); hgt = sum((R[j][0].co - R[j + 1][0].co).length for j in range(nv))
        su, sv = (1, 1) if mat.label else (max(1, round(circ / tsz)), hgt / tsz)
        for j in range(nv):
            for i in range(nu):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                f = bm.faces.new([R[b][a % nu] for a, b in q]); f.smooth = True
                for l, (a, b) in zip(f.loops, q):
                    l[uvl].uv = (a / nu * su, b / nv * sv)
        for ring, on, rev in ((R[0], close_bot, True), (R[-1], close_top, False)):
            if on:
                c = bm.verts.new(sum((v.co for v in ring), Vector()) / nu)
                for i in range(nu):
                    t = (ring[i], ring[(i + 1) % nu], c); f = bm.faces.new(t[::-1] if rev else t); f.smooth = True
                    for l in f.loops:
                        l[uvl].uv = (0.5 + l.vert.co.x, 0.5 + l.vert.co.z) if not mat.label else (0.5, 0.5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        X = (m if m is not None else Matrix.Identity(4)) @ Matrix.Translation(at)
        return self.add(bm, mat, uv='keep', smooth=180, weighted=False, m=X)


SIDES = {'+x': Vector((1, 0, 0)), '-x': Vector((-1, 0, 0)), '+y': Vector((0, 1, 0)), '-y': Vector((0, -1, 0)), '+z': Vector((0, 0, 1)), '-z': Vector((0, 0, -1))}
K = Kit()


def aim(a, d):
    """Matrix taking +Y onto direction d, origin at a."""
    q = Vector((0, 1, 0)).rotation_difference(Vector(d).normalized())
    return Matrix.Translation(a) @ q.to_matrix().to_4x4()


def _face_uv(co, k, s):
    x, y, z = co.x / s[0] + .5, co.y / s[1] + .5, co.z / s[2] + .5
    return {'+z': (x, y), '-z': (1 - x, y), '+x': (1 - z, y), '-x': (z, y), '+y': (x, 1 - z), '-y': (x, z)}[k]


def _box_uv(co, n, tsz, off, swap):
    ax = max(range(3), key=lambda i: abs(n[i]))
    u, v = ((-co.z * (1 if n.x > 0 else -1), co.y) if ax == 0 else (co.x, -co.z if n.y > 0 else co.z) if ax == 1 else (co.x * (1 if n.z > 0 else -1), co.y))
    if swap:
        u, v = v, u
    return (u / tsz + off[0], v / tsz + off[1])


def _hemi(n=20):
    out = []
    for i in range(n):
        u = (i + 0.5) / n; a = i * 2.39996; r = math.sqrt(u)
        out.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
    return out


HEMI = _hemi(24)


def build(name, lod=0):
    fn, meta = PROPS[name]
    K.parts = []; K.stack = [Matrix.Identity(4)]; K.rng = random.Random(zlib.crc32(name.encode())); K.lod = lod
    fn(K, K.rng)
    V, idx, seen = [], [], {}
    for p in K.parts:
        bm = p.bm; bm.normal_update()
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], quad_method='BEAUTY', ngon_method='BEAUTY')
        bm.normal_update(); bm.faces.ensure_lookup_table(); bm.faces.index_update()
        N = dk.corner_normals(bm, p.smooth, p.weighted and p.smooth < 90)
        # convexity per vertex for edge wear
        conv = {}
        if p.weighted:
            for v in bm.verts:
                c = 0.0
                for e in v.link_edges:
                    if len(e.link_faces) == 2:
                        a = e.calc_face_angle_signed(0)
                        if a > 0.3:
                            c = max(c, min(1.0, a / 0.7))
                conv[v] = c
        uvl = bm.loops.layers.uv.active
        X = p.X; NX = X.to_3x3().inverted_safe().transposed(); flip = X.to_3x3().determinant() < 0
        for f in bm.faces:
            mat, side = p.mats.get(f.material_index, (p.mat, None))
            tsz = mat.cell.get('size', 0.5) * mat.scale
            # wear shows on chamfer faces: small faces between big ones
            cham = 0.0
            if p.weighted and mat.wear > 0:
                cham = 1.0 if any(N[(f.index, i)].dot(f.normal) < 0.97 for i in range(len(f.loops))) else 0.0
            tri = []
            for i, l in enumerate(f.loops):
                co = l.vert.co
                if side:
                    uv = _face_uv(co, side, p.size)
                elif p.uv == 'keep' and uvl:
                    uv = tuple(l[uvl].uv)
                elif mat.label:
                    uv = (0.5, 0.5)
                else:
                    uv = _box_uv(co, f.normal, tsz, p.off, mat.swap)
                if mat.label:
                    uv = (min(1, max(0, uv[0])), min(1, max(0, uv[1])))
                w = (p.wear if p.wear is not None else (cham if cham else conv.get(l.vert, 0) * 0.25)) * mat.wear
                wp = X @ co; wn = (NX @ N[(f.index, i)]).normalized()
                key = (round(wp.x, 4), round(wp.y, 4), round(wp.z, 4), round(wn.x, 2), round(wn.y, 2), round(wn.z, 2), round(uv[0], 3), round(uv[1], 3), id(mat), round(w, 1))
                k = seen.get(key)
                if k is None:
                    k = seen[key] = len(V); V.append([wp, wn, uv, mat, w, 1.0])
                tri.append(k)
            if flip:
                tri.reverse()
            for i in range(1, len(tri) - 1):
                if len({tri[0], tri[i], tri[i + 1]}) == 3:
                    idx += [tri[0], tri[i], tri[i + 1]]
        bm.free()
    K.parts = []
    # settle on the mounting plane
    lo = Vector([min(v[0][i] for v in V) for i in range(3)]); hi = Vector([max(v[0][i] for v in V) for i in range(3)])
    on = meta['on']; shift = Vector((0, 0, 0))
    if meta.get('settle', True):
        if on in ('floor', 'top'):
            shift.y = -lo.y - meta.get('sink', 0)
        elif on == 'ceil':
            shift.y = -hi.y
        elif on == 'wall':
            shift.z = -lo.z
    if meta.get('center'):
        shift.x = -(lo.x + hi.x) / 2; shift.z = -(lo.z + hi.z) / 2
    for v in V:
        v[0] = v[0] + shift
    lo += shift; hi += shift
    # ambient occlusion
    size = (hi - lo).length; reach = meta.get('ao', min(0.6, max(0.08, size * 0.45)))
    tree = BVHTree.FromPolygons([v[0] for v in V], [idx[i:i + 3] for i in range(0, len(idx), 3)])
    plane = {'floor': (1, 1), 'top': (1, 1), 'ceil': (1, -1), 'wall': (2, 1)}.get(on) if not meta.get('free') else None
    cache = {}
    for v in V:
        key = (round(v[0].x, 3), round(v[0].y, 3), round(v[0].z, 3), round(v[1].x, 1), round(v[1].y, 1), round(v[1].z, 1))
        if key in cache:
            v[5] = cache[key]; continue
        n = v[1]; t = n.orthogonal().normalized(); b = n.cross(t); o = v[0] + n * (0.002 + size * 0.002); occ = 0.0
        for h in HEMI:
            d = t * h.x + b * h.y + n * h.z
            hit = tree.ray_cast(o, d, reach)
            dist = hit[3] if hit[0] is not None else None
            if plane:
                ax, sg = plane; dd = d[ax] * sg
                if dd < -1e-3:
                    tp = max(0.0, o[ax] * sg) / -dd
                    if tp < reach and (dist is None or tp < dist):
                        dist = tp + (reach - tp) * 0.4
            if dist is not None:
                occ += 1 - (dist / reach) ** 1.5
        v[5] = cache[key] = max(0.15, 1 - occ / len(HEMI) * 1.05)
    return dict(name=name, V=V, I=idx, lo=lo, hi=hi, meta=meta)


def write(models, path):
    """Intermediate file for pack.mjs."""
    head, blob = [], bytearray()
    def put(b):
        while len(blob) % 4:
            blob.append(0)
        o = len(blob); blob.extend(b); return o
    q = lambda x: max(0, min(255, int(x * 255 + 0.5)))
    for m in models:
        V = m['V']; n = len(V)
        pos = struct.pack(f'<{n * 3}f', *[c for v in V for c in v[0]])
        nor = struct.pack(f'<{n * 3}f', *[c for v in V for c in v[1]])
        uv = struct.pack(f'<{n * 2}f', *[c for v in V for c in v[2]])
        col = bytes(c for v in V for c in (q(v[3].col[0]), q(v[3].col[1]), q(v[3].col[2]), q(v[5])))
        srf = bytes(c for v in V for c in (v[3].cell['i'], q(v[3].rough), q(v[3].metal), (min(127, int(v[4] * 127 + .5)) << 1) | (1 if v[3].tint else 0)))
        ind = struct.pack(f'<{len(m["I"])}I', *m['I'])
        head.append(dict(name=m['name'], n=n, i=len(m['I']), pos=put(pos), nor=put(nor), uv=put(uv), col=put(col), srf=put(srf), idx=put(ind),
                         lo=list(m['lo']), hi=list(m['hi']), meta=m['meta']))
    j = json.dumps(head).encode()
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(j)) + j + bytes(blob))
