# Modelling kit used inside Blender. Coordinates are game space: +y up, metres.
# Each primitive becomes a bmesh, is bevelled and shaded by Blender, then packed
# with per-vertex colour, material and ray-traced ambient occlusion.
import bpy, bmesh, math, json, struct, zlib, os, random
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
from contextlib import contextmanager
import numpy as np

# name: (hex colour, roughness, metalness, emission, surface)
# surface: 0 plain, 1 painted hull, 2 bare metal, 3 cloth, 4 chitin, 5 raman alloy, 6 glass, 7 screen, 8 film, 9 holo, 10 wood, 11 concrete,
# 12 fur, 13 suit accent, 14 skin, 15 foliage, 16 foil, 17 leather, 18 padding, 19 deck plate, 20 marble, 21 ice and crystal, 22 rubber, 23 wall panel, 24 soft tissue
MATS = {}
def M(name, col, rough=0.5, metal=0.0, emit=0.0, surf=0):
    MATS[name] = (col, rough, metal, emit, surf); return name
def rgb(h):
    if isinstance(h, (tuple, list)): return tuple(h)
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

for a in [
    ('white', '#d8d6d0', .45, 0, 0, 1), ('offwhite', '#b9b6ad', .5, 0, 0, 1), ('grey', '#7c7f82', .5, .2, 0, 1), ('dgrey', '#3a3d41', .5, .3, 0, 1),
    ('black', '#141516', .6, 0, 0, 0), ('rubber', '#1c1c1d', .85, 0, 0, 22), ('steel', '#a8abb0', .32, 1, 0, 2), ('dsteel', '#55585c', .4, 1, 0, 2),
    ('alu', '#c4c6c8', .38, 1, 0, 2), ('gold', '#d9a441', .28, 1, 0, 2), ('foil', '#c9a04a', .35, 1, 0, 16), ('copper', '#b8704a', .35, 1, 0, 2),
    ('orange', '#d8641e', .5, 0, 0, 1), ('red', '#a8231c', .45, 0, 0, 1), ('yellow', '#d6a520', .5, 0, 0, 1), ('blue', '#2c4f7c', .5, 0, 0, 1),
    ('olive', '#5d6248', .7, 0, 0, 3), ('canvas', '#b5ab94', .9, 0, 0, 3), ('cloth_o', '#c8642a', .85, 0, 0, 3), ('cloth_b', '#3d5878', .9, 0, 0, 3),
    ('cloth_g', '#6b6f73', .9, 0, 0, 3), ('cloth_w', '#dcdad4', .85, 0, 0, 3), ('leather', '#3b2a20', .55, 0, 0, 17),
    ('glass', '#0b1016', .08, .6, 0, 6), ('visor', '#c8963c', .1, 1, 0, 6), ('solar', '#16233f', .25, .6, 0, 2),
    ('lamp', '#fff1dc', .5, 0, 6, 0), ('lampc', '#d8ecff', .5, 0, 6, 0), ('lampr', '#ff3020', .5, 0, 5, 0), ('lampg', '#40ff80', .5, 0, 4, 0),
    ('lampa', '#ffa040', .5, 0, 4, 0), ('engine', '#8fb8ff', .5, 0, 8, 0), ('screen', '#5fb4ff', .3, 0, 1.6, 7), ('screen2', '#ffb060', .3, 0, 1.4, 7),
    ('screen3', '#70e0b0', .3, 0, 1.4, 7), ('dimglow', '#ffd9a8', .5, 0, 1.2, 0),
    ('rama', '#8d8f90', .42, .55, 0, 5), ('rama2', '#6c6f72', .38, .6, 0, 5), ('rama3', '#a9a8a3', .45, .4, 0, 5), ('ramad', '#2e3033', .35, .7, 0, 5),
    ('ramaw', '#9a9184', .45, .5, 0, 5), ('ramab', '#7d8790', .35, .65, 0, 5), ('crystal', '#c8d4dc', .12, .3, 0, 21), ('horn', '#3b3d42', .22, .6, 0, 5),
    ('chitin', '#6f6a5c', .3, .85, 0, 4), ('chitin2', '#4d5a5e', .28, .9, 0, 4), ('chitin3', '#8a7458', .32, .85, 0, 4), ('joint', '#3a2c26', .45, .1, 0, 24),
    ('eye', '#2a7bff', .1, 0, 2.5, 0), ('eyed', '#1a2a40', .15, .2, 0, 6),
    ('wood', '#6a4630', .4, 0, 0, 10), ('concrete', '#8a8780', .8, 0, 0, 11), ('carpet', '#2e3440', .95, 0, 0, 3), ('wall', '#c9c7c0', .6, 0, 0, 23),
    ('wall2', '#8e9296', .55, .1, 0, 23), ('walld', '#2b2e33', .5, .2, 0, 23), ('brass', '#b08d4a', .3, 1, 0, 2),
    ('carbon', '#232427', .35, .3, 0, 2), ('film', '#cfe6ff', .05, 0, 0, 8), ('holo', '#7fd0ff', .3, 0, 2, 9),
    ('stem', '#3f7a3a', .5, 0, 0, 15), ('leaf', '#3f7fa8', .45, .2, 0, 15), ('petal1', '#2f6bff', .25, .6, .25, 15), ('petal2', '#8a3cff', .25, .6, .25, 15),
    ('petal3', '#20c890', .25, .6, .25, 15), ('fur', '#c8963e', .9, 0, 0, 3), ('fur2', '#6b4a2c', .9, 0, 0, 3), ('skin', '#c9a088', .6, 0, 0, 14),
    ('paper', '#d8d2c0', .8, 0, 0, 0), ('book1', '#6e2a22', .6, 0, 0, 17), ('book2', '#27405e', .6, 0, 0, 17), ('book3', '#3d5232', .6, 0, 0, 17),
]: M(*a)

def T(x=0, y=0, z=0): return Matrix.Translation((x, y, z))
def R(x=0, y=0, z=0): return Euler((math.radians(x), math.radians(y), math.radians(z)), 'YXZ').to_matrix().to_4x4()
def S(x=1, y=None, z=None):
    y = x if y is None else y; z = x if z is None else z
    return Matrix.Diagonal((x, y, z, 1))
def look(a, b, up=(0, 1, 0)):
    """Matrix placing +y along a->b with origin at a."""
    a, b = Vector(a), Vector(b); d = (b - a).normalized()
    q = Vector((0, 1, 0)).rotation_difference(d)
    return Matrix.Translation(a) @ q.to_matrix().to_4x4()

DETAIL = [1.0]
MICRO = [0.004]  # smallest chamfer given to otherwise sharp boxes, in metres

class Model:
    def __init__(s, name, ao=1.0, detail=1.0):
        s.name = name; s.ao = ao; s.detail = detail
        s.parts = {}; s.order = []; s.stack = [Matrix()]; s.marks = {}
        s.cur = None; s.part('body')
        s.rng = random.Random(name); s.lights = []; s.detail = min(detail, DETAIL[0])
    def part(s, name, pivot=(0, 0, 0), parent=None):
        if name not in s.parts:
            s.parts[name] = {'bm': bmesh.new(), 'pivot': tuple(pivot), 'parent': parent, 'mats': []}; s.order.append(name)
        s.cur = name; return s
    @contextmanager
    def at(s, m=None, pos=None, rot=None, scale=None):
        X = s.stack[-1] @ (m if m is not None else Matrix())
        if pos is not None: X = X @ T(*pos)
        if rot is not None: X = X @ R(*rot)
        if scale is not None: X = X @ (S(*scale) if isinstance(scale, (tuple, list)) else S(scale))
        s.stack.append(X)
        try: yield
        finally: s.stack.pop()
    def light(s, p, power=100, col=(1, .95, .9), size=.3, kind='POINT', aim=None):
        s.lights.append(dict(p=tuple(s.stack[-1] @ Vector(p)), power=power, col=col, size=size, kind=kind, aim=aim))
    def mark(s, name, p): s.marks[name] = [round(v, 4) for v in (s.stack[-1] @ Vector(p))]

    def add(s, bm, mat, m=None, bevel=0, seg=1, smooth=35, angle=40):
        if bevel > 0:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
            if es: bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        X = s.stack[-1] @ (m if m is not None else Matrix())
        bmesh.ops.transform(bm, matrix=X, verts=bm.verts)
        if X.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        P = s.parts[s.cur]
        if mat not in P['mats']: P['mats'].append(mat)
        mi = P['mats'].index(mat)
        lim = math.radians(smooth)
        for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(3.2) < lim
        dst = P['bm']; vm = {v: dst.verts.new(v.co) for v in bm.verts}
        for f in bm.faces:
            try: nf = dst.faces.new([vm[v] for v in f.verts])
            except ValueError: continue
            nf.material_index = mi; nf.smooth = smooth > 0
        for e in bm.edges:
            if not e.smooth:
                ne = dst.edges.get((vm[e.verts[0]], vm[e.verts[1]]))
                if ne: ne.smooth = False
        bm.free()

    # ------------------------------------------------------------ primitives
    def box(s, size, pos=(0, 0, 0), mat='grey', rot=None, bevel=None, seg=1, taper=None, m=None):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z *= taper[1]
        if bevel is None: bevel = min(size) * 0.08 if min(size) > 0.02 else 0
        if not bevel and MICRO[0] and s.detail >= 1:
            # no manufactured edge is perfectly sharp
            _, _, _, e, sf = MATS[mat]
            if not e and sf not in (6, 7, 8, 9) and min(size) >= MICRO[0] * 4: bevel = min(min(size) * .15, MICRO[0] * 2)
        X = (m or Matrix()) @ T(*pos) @ (R(*rot) if rot else Matrix())
        s.add(bm, mat, X, bevel, seg)

    def mesh(s, verts, faces, mat, m=None, bevel=0, seg=1, smooth=35, recalc=True):
        bm = bmesh.new(); vs = [bm.verts.new(v) for v in verts]
        for f in faces:
            try: bm.faces.new([vs[i] for i in f])
            except ValueError: pass
        if recalc: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        s.add(bm, mat, m, bevel, seg, smooth)

    def sheet(s, verts, faces, mat, m=None, smooth=35):
        """Two-sided surface."""
        s.mesh(verts, faces, mat, m, smooth=smooth, recalc=False)
        s.mesh(verts, [tuple(f)[::-1] for f in faces], mat, m, smooth=smooth, recalc=False)

    def lathe(s, prof, mat='grey', pos=(0, 0, 0), rot=None, n=24, m=None, arc=360, a0=0, smooth=40, bevel=0, cap=True, mats=None, sx=1, sz=1, two=False):
        """Revolve [(r, y), ...] about +y."""
        n = max(6, int(round(n * s.detail))) if n > 8 else n
        full = arc >= 360; k = n if full else n + 1
        verts, faces, fm = [], [], []
        for (r, y) in prof:
            for i in range(k):
                a = math.radians(a0 + arc * i / n); verts.append((r * math.cos(a) * sx, y, r * math.sin(a) * sz))
        for j in range(len(prof) - 1):
            for i in range(n):
                i2 = (i + 1) % k
                faces.append((j * k + i, (j + 1) * k + i, (j + 1) * k + i2, j * k + i2)); fm.append(j)
        X = (m or Matrix()) @ T(*pos) @ (R(*rot) if rot else Matrix())
        bm = bmesh.new(); vs = [bm.verts.new(v) for v in verts]
        P = s.parts[s.cur]; names = [mat] if not mats else list(dict.fromkeys(mats))
        for f, j in zip(faces, fm):
            try: ff = bm.faces.new([vs[i] for i in f])
            except ValueError: continue
            if mats: ff.material_index = names.index(mats[min(j, len(mats) - 1)])
        if cap and full:
            for j, flip in ((0, True), (len(prof) - 1, False)):
                if prof[j][0] > 1e-6:
                    ring = vs[j * k:(j + 1) * k]
                    ff = bm.faces.new(ring if flip else ring[::-1])
                    if mats: ff.material_index = names.index(mats[0 if j == 0 else -1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if full: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if two:
            b2 = bm.copy(); bmesh.ops.reverse_faces(b2, faces=b2.faces); s.add(b2, mat, X, 0, 1, smooth)
        if not mats: s.add(bm, mat, X, bevel, 1, smooth); return
        for i, nm in enumerate(names):
            b2 = bm.copy(); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.material_index != i], context='FACES')
            s.add(b2, nm, X, 0, 1, smooth)
        bm.free()

    def cyl(s, r, h, pos=(0, 0, 0), mat='grey', rot=None, n=20, r2=None, bevel=None, m=None):
        """Cylinder centred at pos along y."""
        r2 = r if r2 is None else r2
        b = min(r, r2 if r2 > 0 else r, h) * 0.08 if bevel is None else bevel
        if b > 0 and r2 > b: prof = [(r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2)]
        else: prof = [(r, -h / 2), (r2, h / 2)]
        s.lathe(prof, mat, pos, rot, n, m)

    def rod(s, a, b, r, mat='steel', n=8, r2=None):
        L = (Vector(b) - Vector(a)).length
        if L < 1e-6: return
        s.lathe([(r, 0), (r if r2 is None else r2, L)], mat, n=n, m=look(a, b))

    def beam(s, a, b, w, h, mat='grey', bevel=None):
        L = (Vector(b) - Vector(a)).length
        s.box((w, L, h), (0, L / 2, 0), mat, m=look(a, b), bevel=bevel)

    def ball(s, r, pos=(0, 0, 0), mat='grey', scale=(1, 1, 1), n=16, rot=None, m=None):
        k = max(4, int(n * s.detail) // 2)
        prof = [(r * math.sin(math.pi * i / k), -r * math.cos(math.pi * i / k)) for i in range(k + 1)]
        prof[0] = (0, -r); prof[-1] = (0, r)
        X = (m or Matrix()) @ T(*pos) @ (R(*rot) if rot else Matrix()) @ S(*scale)
        s.lathe(prof, mat, n=n, m=X, smooth=80)

    def torus(s, R_, r, pos=(0, 0, 0), mat='grey', rot=None, n=32, k=8, arc=360, a0=0, m=None):
        prof = [(R_ + r * math.cos(2 * math.pi * i / k), r * math.sin(2 * math.pi * i / k)) for i in range(k + 1)]
        s.lathe(prof, mat, pos, rot, n, m, arc, a0, smooth=80, cap=False)

    def tube(s, pts, r, mat='steel', n=8, cap=True, smooth=70, closed=False, flat=1.0):
        pts = [Vector(p) for p in pts]
        if s.detail < 1 and n > 4: n = max(4, int(n * s.detail))
        if closed: pts = pts + [pts[0]]
        N = len(pts); rs = r if isinstance(r, (list, tuple)) else [r] * N
        if len(rs) < N: rs = list(rs) + [rs[-1]] * (N - len(rs))
        t0 = (pts[1] - pts[0]).normalized()
        up = Vector((0, 1, 0)) if abs(t0.y) < 0.9 else Vector((1, 0, 0))
        u = t0.cross(up).normalized()
        verts, faces = [], []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, N - 1)] - pts[max(i - 1, 0)]).normalized()
            u = (u - t * u.dot(t)).normalized(); v = t.cross(u)
            for j in range(n):
                a = 2 * math.pi * j / n; verts.append(p + (u * math.cos(a) + v * math.sin(a) * flat) * rs[i])
        for i in range(N - 1):
            for j in range(n): faces.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
        if cap and not closed:
            faces.append(tuple(range(n))[::-1]); faces.append(tuple(range((N - 1) * n, N * n)))
        s.mesh(verts, faces, mat, smooth=smooth)

    def loft(s, rings, mat='grey', cap=True, smooth=50, m=None, closed=True, bevel=0):
        """rings: list of equal-length point lists."""
        n = len(rings[0]); verts = [p for r in rings for p in r]; faces = []
        for i in range(len(rings) - 1):
            for j in range(n if closed else n - 1):
                faces.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
        if cap and closed: faces += [tuple(range(n)), tuple(range((len(rings) - 1) * n, len(rings) * n))]
        s.mesh(verts, faces, mat, m, bevel=bevel, smooth=smooth)

    def prism(s, poly, h, mat='grey', pos=(0, 0, 0), rot=None, bevel=0, m=None, seg=1, top=1.0):
        """Extrude an (x, z) polygon upward by h."""
        cx = sum(p[0] for p in poly) / len(poly); cz = sum(p[1] for p in poly) / len(poly)
        a = [(x, 0, z) for x, z in poly]; b = [(cx + (x - cx) * top, h, cz + (z - cz) * top) for x, z in poly]
        X = (m or Matrix()) @ T(*pos) @ (R(*rot) if rot else Matrix())
        s.loft([a, b], mat, m=X, bevel=bevel, smooth=30)

    def blob(s, r, pos=(0, 0, 0), mat='grey', scale=(1, 1, 1), sub=3, amp=0.2, freq=1.5, seed=0, rot=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
        for v in bm.verts:
            d = v.co.normalized(); k = 1 + amp * noise.fractal(d * freq + o, 0.6, 2.0, 4)
            v.co = Vector((d.x * scale[0], d.y * scale[1], d.z * scale[2])) * r * k
        s.add(bm, mat, T(*pos) @ (R(*rot) if rot else Matrix()), smooth=80)

    def greeble(s, c, w, d, count, hmax, mats=('grey', 'dgrey', 'offwhite'), smin=0.05, smax=0.25, rot=None):
        """Scatter small boxes over a w x d patch in the local xz plane."""
        g = s.rng
        with s.at(pos=c, rot=rot):
            for _ in range(count):
                a, b, h = g.uniform(smin, smax), g.uniform(smin, smax), g.uniform(smin * .3, hmax)
                x, z = g.uniform(-w / 2 + a / 2, w / 2 - a / 2), g.uniform(-d / 2 + b / 2, d / 2 - b / 2)
                if g.random() < .2: s.cyl(a / 2, h, (x, h / 2, z), g.choice(mats), n=8, bevel=0)
                else: s.box((a, h, b), (x, h / 2, z), g.choice(mats), bevel=0)

    def mast(s, pos, h, r, mat='dgrey', arms=2, tip=None):
        """A whip aerial with cross arms: breaks up a roofline."""
        x, y, z = pos
        s.rod((x, y, z), (x, y + h, z), r, mat, 5, r * .35)
        for i in range(arms):
            yy = y + h * (.45 + .25 * i); w = h * (.22 - .07 * i); a = i * 1.57 + s.rng.random()
            s.rod((x - w * math.cos(a), yy, z - w * math.sin(a)), (x + w * math.cos(a), yy, z + w * math.sin(a)), r * .5, mat, 4)
        if tip: s.ball(r * 1.8, (x, y + h, z), tip, n=6)

    def fins(s, c, w, d, h, k, mat='dgrey', rot=None, t=.3):
        """A row of cooling fins standing on the local xz plane."""
        with s.at(pos=c, rot=rot):
            for i in range(k): s.box((w / k * t, h, d), (-w / 2 + (i + .5) * w / k, h / 2, 0), mat, bevel=0)

    def bolts(s, c, r, k, size, mat='steel', rot=None):
        with s.at(pos=c, rot=rot):
            for i in range(k):
                a = 2 * math.pi * i / k; s.cyl(size, size, (r * math.cos(a), size / 2, r * math.sin(a)), mat, n=6, bevel=0)

    def crown(s, r, y, k, h, w, mat='rama2', c=(0, 0), jitter=.5):
        """Spires and stacks ringing a roof, so that a skyline is never a clean arc."""
        if s.detail < 1: k = max(3, k // 2)
        g = s.rng
        for i in range(k):
            a = 2 * math.pi * (i + g.uniform(-.2, .2)) / k; hh = h * g.uniform(1 - jitter, 1 + jitter)
            x, z = c[0] + r * math.cos(a), c[1] + r * math.sin(a)
            if i % 3 == 0: s.lathe([(w, y - w), (w, y + hh * .6), (w * .4, y + hh * .7), (0, y + hh * 1.3)], mat, (x, 0, z), n=8)
            elif i % 3 == 1: s.lathe([(w * 1.3, y - w), (w * 1.3, y + hh * .5), (w * 1.7, y + hh * .55), (w * 1.7, y + hh * .62), (0, y + hh * .66)], mat, (x, 0, z), n=8)
            else: s.box((w * 1.6, hh * .7, w * 3), (x, y + hh * .3, z), mat, rot=(0, -math.degrees(a), 0), taper=(.5, .8))

def superellipse(w, h, n=16, e=4, z=0, cx=0, cy=0):
    out = []
    for i in range(n):
        a = 2 * math.pi * (i + .5) / n; c, s_ = math.cos(a), math.sin(a)
        out.append((cx + w * math.copysign(abs(c) ** (2 / e), c), cy + h * math.copysign(abs(s_) ** (2 / e), s_), z))
    return out
def curve(pts, k=6):
    """Catmull-Rom through points."""
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        for j in range(k):
            t = j / k; a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
            out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(P[-2]); return out
def ring_pts(n, r, y=0, a0=0): return [(r * math.cos(a0 + 2 * math.pi * i / n), y, r * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]

# ---------------------------------------------------------------- export
def to_bl(v): return (v[0], -v[2], v[1])

def extract(model):
    """Turn each part into flat arrays via a Blender mesh (for split normals)."""
    res = []
    for name in model.order:
        P = model.parts[name]; bm = P['bm']
        if not bm.faces: continue
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        me.calc_loop_triangles()
        nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
        co = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        cn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
        bpy.data.meshes.remove(me)
        res.append(dict(name=name, pivot=np.array(P['pivot'], np.float32), parent=P['parent'], V=co[tv].reshape(-1, 3, 3), N=cn[tl].reshape(-1, 3, 3),
                        mat=[P['mats'][i] for i in tm]))
    return res

def hemi(k=24):
    i = np.arange(k) + .5; phi = i * 2.39996; r = np.sqrt(i / k)
    return np.stack([r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - i / k)], 1)

def bake_ao(parts, dist, ground=None, k=20):
    allv = np.concatenate([p['V'] for p in parts if MATS[p['mat'][0]][4] not in (8, 9)] or [parts[0]['V']])
    occ = [p['V'][[MATS[m][4] not in (8, 9) for m in p['mat']]] for p in parts]
    allv = np.concatenate(occ)
    tree = BVHTree.FromPolygons(allv.reshape(-1, 3).tolist(), np.arange(len(allv) * 3).reshape(-1, 3).tolist())
    H = hemi(k); eps = dist * 0.004
    cache = {}
    def at(q, n):
        key = (round(float(q[0]) / (eps * 4)), round(float(q[1]) / (eps * 4)), round(float(q[2]) / (eps * 4)), int(n[0] * 4), int(n[1] * 4), int(n[2] * 4))
        if key in cache: return cache[key]
        t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; b = np.cross(n, t)
        D = H[:, :1] * t + H[:, 1:2] * b + H[:, 2:] * n
        o = Vector(q + n * eps); acc = 0.0
        for d in D:
            hit = tree.ray_cast(o, Vector(d), dist)
            hd = hit[3] if hit[0] is not None else dist
            if ground is not None and d[1] < -1e-3:
                g = (ground - o.y) / d[1]
                if 0 <= g < hd: hd = g + dist * 0.3
            if hd < dist: acc += 1 - hd / dist
        cache[key] = 1 - acc / k
        return cache[key]
    for p in parts:
        V, N = p['V'], p['N']
        cen = V.mean(1)
        span = np.linalg.norm(V - cen[:, None], axis=2).max(1)
        ao = np.ones(V.shape[:2], np.float32)
        for f in range(len(V)):
            mid = None
            for c in range(3):
                n = N[f, c]; a = at(V[f, c] * 0.85 + cen[f] * 0.15, n)
                if span[f] > dist * 0.3 and a < 0.8:
                    # a fitting over one corner of a broad face must not darken the whole of it
                    if mid is None: mid = at(cen[f], N[f].mean(0) / (np.linalg.norm(N[f].mean(0)) + 1e-9))
                    if mid - a > 0.25: a = max(a, at(V[f, c] * 0.5 + cen[f] * 0.5, n), mid - 0.3)
                ao[f, c] = a
        p['AO'] = ao

def pack(models, path):
    """models: list of (name, parts, marks)."""
    head = {'models': {}}; blobs = []; off = 0
    def put(a):
        nonlocal off
        b = a.tobytes(); pad = (-len(b)) % 4; blobs.append(b + b'\0' * pad); o = off; off += len(b) + pad; return [o, len(a)]
    for name, parts, marks in models:
        allv = np.concatenate([p['V'].reshape(-1, 3) for p in parts]); lo = allv.min(0); ext = np.maximum(allv.max(0) - lo, 1e-6)
        out = {'lo': lo.round(5).tolist(), 'ext': ext.round(5).tolist(), 'marks': marks, 'parts': []}
        for p in parts:
            table = {}
            for m in set(p['mat']):
                c, r, mt, e, sf = MATS[m]; c = rgb(c)
                table[m] = [int(c[0] * 255), int(c[1] * 255), int(c[2] * 255), int(r * 255), int(mt * 255), min(255, int(e * 25)), sf]
            A = np.array([table[m] for m in p['mat']], np.uint8).repeat(3, 0)
            V = p['V'].reshape(-1, 3); N = p['N'].reshape(-1, 3)
            q = np.round((V - lo) / ext * 65535).astype(np.uint16)
            qn = np.round(np.clip(N, -1, 1) * 127).astype(np.int8)
            ao = np.round(np.clip(p.get('AO', np.ones(V.shape[0] // 3 * 3).reshape(-1, 3)), 0, 1).reshape(-1) * 255).astype(np.uint8)
            rec = np.concatenate([q.view(np.uint8).reshape(-1, 6), qn.view(np.uint8), A, ao[:, None]], 1)
            if 'UV' in p:
                quv = np.round(np.clip(p['UV'].reshape(-1, 2), 0, 1) * 65535).astype(np.uint16); rec = np.concatenate([rec, quv.view(np.uint8).reshape(-1, 4)], 1)
            _, first, inv = np.unique(rec, axis=0, return_index=True, return_inverse=True)
            # keep first-seen order for locality
            order = np.argsort(first); remap = np.empty_like(order); remap[order] = np.arange(len(order))
            u = first[order]; idx = remap[inv.reshape(-1)]
            big = len(u) > 65535
            out['parts'].append({'name': p['name'], 'pivot': p['pivot'].round(4).tolist(), 'parent': p['parent'], 'n': len(u),
                                 'p': put(q[u].T.copy().ravel()), 'nr': put(qn[u].T.copy().ravel()),
                                 'c': put(np.concatenate([A[u][:, :3], ao[u][:, None]], 1).ravel()),
                                 'm': put(A[u][:, 3:7].ravel()),
                                 'i': put(idx.astype(np.uint32 if big else np.uint16)), 'big': int(big)})
            if 'UV' in p: out['parts'][-1]['uv'] = put(quv[u].T.copy().ravel())
        head['models'][name] = out
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
    data = b'RMA1' + struct.pack('<I', len(h)) + h + b''.join(blobs)
    c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(data) + c.flush()
    open(path, 'wb').write(z)
    print('packed', path, len(z) // 1024, 'KB', sum(len(p['V']) for _, ps, _ in models for p in ps), 'tris')

# ---------------------------------------------------------------- preview
def preview(parts, path, views=((1, .6, 1.2), (-1, .3, -.8)), res=480):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = False
    V = np.concatenate([p['V'] for p in parts]); N = np.concatenate([p['N'] for p in parts])
    me = bpy.data.meshes.new('m'); flat = V.reshape(-1, 3)
    me.from_pydata([to_bl(v) for v in flat], [], np.arange(len(flat)).reshape(-1, 3).tolist())
    col = np.ones((len(flat), 4), np.float32); mr = np.ones((len(flat), 4), np.float32)
    i = 0
    for p in parts:
        for t, m in enumerate(p['mat']):
            c, r, mt, e, sf = MATS[m]; c = np.array(rgb(c)) ** 2.2
            ao = p['AO'][t] if 'AO' in p else np.ones(3)
            col[i:i + 3, :3] = c * ao[:, None]; mr[i:i + 3, :3] = (mt, r, e); i += 3
    for nm, d in (('c', col), ('mr', mr)):
        a = me.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', d.ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.normals_split_custom_set([to_bl(n) for n in N.reshape(-1, 3)])
    mat = bpy.data.materials.new('p'); nt = mat.node_tree; b = nt.nodes['Principled BSDF']
    a1 = nt.nodes.new('ShaderNodeVertexColor'); a1.layer_name = 'c'; a2 = nt.nodes.new('ShaderNodeVertexColor'); a2.layer_name = 'mr'
    sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a2.outputs[0], sp.inputs[0])
    nt.links.new(a1.outputs[0], b.inputs['Base Color']); nt.links.new(sp.outputs[0], b.inputs['Metallic']); nt.links.new(sp.outputs[1], b.inputs['Roughness'])
    nt.links.new(a1.outputs[0], b.inputs['Emission Color']); nt.links.new(sp.outputs[2], b.inputs['Emission Strength'])
    me.materials.append(mat)
    ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
    w = bpy.data.worlds.new('w'); sc.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .4, .48, 1)
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (.8, .2, .6); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    lo, hi = flat.min(0), flat.max(0); ctr = Vector(to_bl((lo + hi) / 2)); rad = float(np.linalg.norm(hi - lo)) / 2
    cam.data.clip_start = rad * .01; cam.data.clip_end = rad * 20; cam.data.lens = 50
    sc.render.resolution_x = sc.render.resolution_y = res
    for i, d in enumerate(views):
        d = Vector(to_bl(d)).normalized(); cam.location = ctr + d * rad * 2.9
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{path}_{i}.png'; bpy.ops.render.render(write_still=True)
