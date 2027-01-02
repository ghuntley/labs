"""Modelling helpers for the quest hero assets, run inside Blender.

Everything is authored in game coordinates (Y up, front +Z, metres). Each finished model becomes one
node of a GLB. Materials are named lib_<id>__<n> and carry {tint, glow, flags, scale, two} as extras;
COLOR_0 holds ambient occlusion baked with ray casts. Parts given `paint` (a function of position returning sRGB)
carry their own colour per vertex instead, with occlusion in alpha, and their material is marked `vc`. story/quest/kit/scene.js folds the result into
the shared batched material.
"""
import bpy, bmesh, math, random, os, json, zlib
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
from contextlib import contextmanager

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../../games/shrek-the-third/assets/quest'))
TAU = math.pi * 2
V = Vector
GRAIN_V = {'timber', 'rope'}
GRAIN_U = {'wood_fine', 'wood_light'}
ALIAS = {'stone': 'castle_stone', 'rubble': 'stone_rough', 'trim': 'stone_trim', 'wood': 'timber', 'fine': 'wood_fine', 'light': 'wood_light',
         'plank': 'planks', 'worn': 'planks_worn', 'panel': 'wood_panel', 'carved': 'wood_carved', 'paint': 'wood_painted', 'slate': 'roof_slate',
         'tile': 'roof_tile', 'shingle': 'shingles', 'cloth': 'linen', 'plain': 'plaster', 'gloss': 'ceramic', 'soft': 'icing', 'glow': 'emissive',
         'leaf': 'leaves', 'clay': 'terracotta', 'paper': 'parchment', 'pane': 'window'}

_models = []
FLOW = False
_mats = {}


def reset(seed=1):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _models.clear(); _mats.clear(); random.seed(seed)


def M(spec, tint=None, **o):
    """Material key: M('wood'), M('paint', '#a03020'), M('paint:#a03020'), M('glow', '#ffb050')."""
    if isinstance(spec, tuple): return spec
    if ':' in spec: spec, tint = spec.split(':')
    if spec == 'lamp': spec, o = 'plaster', {'glow': 3, 'flags': 16, **o}; tint = tint or '#ffb860'
    if spec == 'dark': spec, tint, o = 'plaster', '#0c0906', {'flags': 4}
    if spec == 'matte': spec, o = 'plaster', {'flags': 4, **o}
    if spec == 'clay': o = {'scale': .3, **o}
    if spec in ('plain', 'matte'): o = {'scale': .5, **o}
    return (ALIAS.get(spec, spec), tint, tuple(sorted(o.items())))


def _material(key):
    if key in _mats: return _mats[key]
    id, tint, o = key
    m = bpy.data.materials.new(f'lib_{id}__{len(_mats)}')
    if tint: m['tint'] = tint
    for k, v in o: m[k] = v
    _mats[key] = m
    return m


def T(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    sc = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4() @ sc


class Part:
    def __init__(self, bm, mat, uv=None): self.bm, self.mat, self.uv, self.paint, self.shade, self.flow, self.texel = bm, M(mat), uv, None, None, None, 1.


class Model:
    """Collects parts. `with m.at(x, y, z, ry=..):` nests transforms."""
    def __init__(self, name, **meta):
        self.name, self.meta, self.parts, self.stack, self.cur = name, meta, [], [Matrix()], M('wood')
        self.ao = meta.pop('ao', None); self.ground = meta.pop('ground', True); self.sharp = meta.pop('sharp', 40)
        self.aomin = meta.pop('aomin', .35); self.meta = meta
        _models.append(self)

    @contextmanager
    def at(self, x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
        self.stack.append(self.stack[-1] @ T(x, y, z, ry, rx, rz, s))
        try: yield self
        finally: self.stack.pop()

    @contextmanager
    def along(self, a, b):
        a, b = V(a), V(b); d = b - a
        q = V((0, 1, 0)).rotation_difference(d.normalized())
        self.stack.append(self.stack[-1] @ Matrix.Translation(a) @ q.to_matrix().to_4x4())
        try: yield d.length
        finally: self.stack.pop()

    def use(self, mat, tint=None, **o): self.cur = M(mat, tint, **o); return self

    def add(self, bm, mat=None, local=None, uv=None, smooth=True):
        for f in bm.faces: f.smooth = smooth
        p = Part(bm, mat or self.cur, uv)
        p.local = local or Matrix()
        p.world = self.stack[-1] @ p.local
        self.parts.append(p)
        return p

    # ------------------------------------------------------------ primitives
    def box(self, w, h, d, x=0, y=0, z=0, mat=None, bev=.015, seg=1, ry=0, rx=0, rz=0, taper=1, center=False, cuts=0, jit=0):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        tx, tz = taper if isinstance(taper, tuple) else (taper, taper)
        for v in bm.verts:
            k = 1 if v.co.y > 0 else 0
            v.co = V((v.co.x * w * (tx if k else 1), (v.co.y + (0 if center else .5)) * h, v.co.z * d * (tz if k else 1)))
            if jit: v.co += V([random.uniform(-jit, jit) for _ in range(3)])
        if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
        b = min(bev, min(w, h, d) * .3)
        if b > .002: bevel(bm, b, seg)
        return self.add(bm, mat, T(x, y, z, ry, rx, rz))

    def beam(self, a, b, w, d=None, mat=None, bev=.012):
        with self.along(a, b) as L: return self.box(w, L, d or w, mat=mat, bev=bev)

    def lathe(self, prof, x=0, y=0, z=0, mat=None, seg=16, rx=0, ry=0, rz=0, s=1, a0=0, a1=TAU, wob=None, cap=True):
        """prof: [(r, y), ...] from bottom to top."""
        bm = bmesh.new(); full = abs(a1 - a0 - TAU) < 1e-4; n = seg if full else seg + 1
        rings = []
        for i, (r, h) in enumerate(prof):
            if r < 1e-5: rings.append([bm.verts.new((0, h, 0))]); continue
            ring = []
            for j in range(n):
                a = a0 + (a1 - a0) * j / seg; rr = r * (1 + wob(a, h, i)) if wob else r
                ring.append(bm.verts.new((math.sin(a) * rr, h, math.cos(a) * rr)))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for j in range(seg):
                k = (j + 1) % n
                if len(A) == 1 and len(B) == 1: continue
                if len(A) == 1: bm.faces.new((A[0], B[k], B[j]))
                elif len(B) == 1: bm.faces.new((A[j], A[k], B[0]))
                else: bm.faces.new((A[j], A[k], B[k], B[j]))
        return self.add(bm, mat, T(x, y, z, ry, rx, rz, s), uv='cyl')

    def cyl(self, r, h, x=0, y=0, z=0, mat=None, r2=None, seg=16, bev=.01, **k):
        r2 = r if r2 is None else r2; b = min(bev, h * .25, r * .25)
        prof = [(0, 0), (r - b, 0), (r, b), (r2, h - b), (max(r2 - b, 0), h), (0, h)] if b > .001 and r2 > b else [(0, 0), (r, 0), (r2, h), (0, h)]
        return self.lathe(prof, x, y, z, mat, seg, **k)

    def rod(self, a, b, r, r2=None, mat=None, seg=8):
        with self.along(a, b) as L: return self.lathe([(0, 0), (r, 0), (r if r2 is None else r2, L), (0, L)], mat=mat, seg=seg)

    def ball(self, r, x=0, y=0, z=0, mat=None, s=1, seg=12, rings=8, **k):
        prof = [(math.sin(math.pi * i / rings) * r if 0 < i < rings else 0, -math.cos(math.pi * i / rings) * r) for i in range(rings + 1)]
        return self.lathe(prof, x, y, z, mat, seg, s=s, **k)

    def torus(self, R, r, x=0, y=0, z=0, mat=None, seg=20, tube=8, **k):
        prof = [(R + math.cos(-math.pi / 2 + TAU * i / tube) * r, math.sin(-math.pi / 2 + TAU * i / tube) * r) for i in range(tube + 1)]
        p = self.lathe(prof, x, y, z, mat, seg, **k); bmesh.ops.remove_doubles(p.bm, verts=p.bm.verts, dist=1e-5); return p

    def tube(self, pts, r=.03, mat=None, seg=8, n=None, cap=True, closed=False, flat=1., twist=0):
        """Smooth tube through points. r may be a function of t."""
        P = spline(pts, n or max(4, len(pts) * 4), closed) if len(pts) > 2 else [V(pts[0]), V(pts[1])]
        R = r if callable(r) else (lambda t: r)
        bm = bmesh.new(); m = len(P); rings = []; flow = []; run = 0.; circ = TAU * max(R(0), R(.5), .01)
        tans = [(P[min(m - 1, i + 1)] - P[max(0, i - 1)]).normalized() for i in range(m)]
        up = V((0, 1, 0)) if abs(tans[0].y) < .9 else V((1, 0, 0)); N = tans[0].cross(up).normalized()
        for i in range(m):
            t = tans[i]; N = (N - t * N.dot(t)).normalized(); B = t.cross(N); u = i / (m - 1); rr = R(u)
            if i: run += (P[i] - P[i - 1]).length
            if rr < 1e-4: rings.append([bm.verts.new(P[i])]); flow.append((circ / 2, run, u)); continue
            rings.append([bm.verts.new(P[i] + (N * math.cos(a) + B * math.sin(a) * flat) * rr) for a in (TAU * j / seg + twist * u for j in range(seg))])
            flow += [(circ * j / seg, run, u) for j in range(seg)]
        bridge(bm, rings, closed=True)
        if cap and not closed:
            if len(rings[0]) > 1: bm.faces.new(rings[0][::-1])
            if len(rings[-1]) > 1: bm.faces.new(rings[-1])
        p = self.add(bm, mat); p.flow = (flow, circ); return p

    def extrude(self, outline, depth, x=0, y=0, z=0, mat=None, bev=.01, seg=1, ry=0, rx=0, rz=0, s=1):
        """Outline in XY, extruded along Z and centred."""
        bm = bmesh.new()
        vs = [bm.verts.new((px, py, -depth / 2)) for px, py in outline]
        f = bm.faces.new(vs); f.normal_update()
        if f.normal.z > 0: f.normal_flip()
        res = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[e for e in res['geom'] if isinstance(e, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bev > .001: bevel(bm, min(bev, depth * .3), seg)
        return self.add(bm, mat, T(x, y, z, ry, rx, rz, s))

    def loft(self, sections, mat=None, closed=True, cap=True, sub=0, local=None, out=None):
        """Skin a list of equal-length point rings. For open skins `out` is a point the faces should look away from
        (or toward, with a negative fourth component)."""
        bm = bmesh.new(); rings = [[bm.verts.new(p) for p in s] for s in sections]
        bridge(bm, rings, closed)
        if cap and closed:
            bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        if closed: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        elif out is not None: orient(bm, out)
        if sub: bm = subsurf(bm, sub)
        return self.add(bm, mat, local)

    def grid(self, nu, nv, fn, mat=None, thick=0, sub=0, out=None, skip=None, uv=None):
        bm = bmesh.new(); lay = bm.verts.layers.float_vector.new('flow') if FLOW else None
        vs = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
        if FLOW:  # remember where each vertex sat on the grid, for hero baking
            for j in range(nv + 1):
                for i in range(nu + 1): vs[j][i][lay] = (i / nu, j / nv, 0)
        for j in range(nv):
            for i in range(nu):
                if skip and skip((i + .5) / nu, (j + .5) / nv): continue
                bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
        if skip: bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if out is not None: orient(bm, out)
        if thick: bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if sub: bm = subsurf(bm, sub)
        return self.add(bm, mat, uv=uv)

    def blob(self, r, x=0, y=0, z=0, mat=None, s=(1, 1, 1), amp=.25, f=1.4, sub=3, seed=None, floor=None, **k):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = V([random.uniform(0, 50) for _ in range(3)]) if seed is None else V((seed * 7.1, seed * 3.3, seed * 1.7))
        for v in bm.verts:
            d = v.co.copy(); n = noise.fractal(d * f + o, 1, 2, 3)
            p = d * (1 + n * amp); p = V((p.x * s[0], p.y * s[1], p.z * s[2]))
            if floor is not None and p.y < floor: p.y = floor + (p.y - floor) * .15
            v.co = p * r
        return self.add(bm, mat, T(x, y, z, **k))

    def sculpt(self, balls, mat=None, res=.04, x=0, y=0, z=0, decimate=None, **k):
        """Organic form from metaballs: [(x, y, z, r) | (x, y, z, r, (sx, sy, sz))]. Negative r carves."""
        mb = bpy.data.metaballs.new('mb'); mb.resolution = mb.render_resolution = res; mb.threshold = .6
        for b in balls:
            e = mb.elements.new(); e.co = b[:3]; e.radius = abs(b[3]) * 1.7; e.use_negative = b[3] < 0
            if len(b) > 4: e.type = 'ELLIPSOID'; e.size_x, e.size_y, e.size_z = b[4]
        ob = bpy.data.objects.new('mb', mb); bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob); bpy.data.metaballs.remove(mb)
        if decimate: me = _modify(me, 'DECIMATE', ratio=decimate)
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        return self.add(bm, mat, T(x, y, z, **k))

    def text(self, s, size, depth=.02, x=0, y=0, z=0, mat=None, **k):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth / 2; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 3
        f = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
        if os.path.exists(f): cu.font = bpy.data.fonts.load(f, check_existing=True)
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob); bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        return self.add(bm, mat, T(x, y, z, **k), smooth=False)


# ---------------------------------------------------------------- bmesh utilities
def bevel(bm, w, seg=1, angle=35):
    bm.normal_update()
    es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
    if es: bmesh.ops.bevel(bm, geom=es, offset=w, segments=seg, affect='EDGES', profile=.5, clamp_overlap=True)
    return bm


def orient(bm, out):
    bm.normal_update(); c = V(out[:3]); sg = out[3] if len(out) > 3 else 1
    d = sum(f.normal.dot(f.calc_center_median() - c) * f.calc_area() for f in bm.faces)
    if d * sg < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)


def bridge(bm, rings, closed=True):
    for A, B in zip(rings, rings[1:]):
        n = max(len(A), len(B))
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            try:
                if len(A) == 1 and len(B) == 1: continue
                if len(A) == 1: bm.faces.new((A[0], B[k], B[j]))
                elif len(B) == 1: bm.faces.new((A[j], A[k], B[0]))
                else: bm.faces.new((A[j], A[k], B[k], B[j]))
            except ValueError: pass


def _modify(me, kind, **kw):
    ob = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('m', kind)
    for k, v in kw.items(): setattr(md, k, v)
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return out


def subsurf(bm, levels=1):
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free()
    me = _modify(me, 'SUBSURF', levels=levels, render_levels=levels)
    out = bmesh.new(); out.from_mesh(me); bpy.data.meshes.remove(me); return out


def displace(part, amp=.02, f=4, seed=0):
    o = V((seed * 3.1, seed * 1.3, 7)); part.bm.normal_update()
    for v in part.bm.verts: v.co += v.normal * noise.noise(v.co * f + o) * amp
    return part


def paint(part, fn):
    """Give a part its own colour per vertex: fn(local position) -> sRGB triple."""
    part.paint = fn; id, tint, o = part.mat; part.mat = (id, None, tuple(sorted({**dict(o), 'vc': 1}.items()))); return part


def hexc(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
def mixc(a, b, t):
    a = hexc(a) if isinstance(a, str) else a; b = hexc(b) if isinstance(b, str) else b; t = max(0, min(1, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))
def mulc(a, k):
    a = hexc(a) if isinstance(a, str) else a
    return tuple(min(1, x * k) for x in a)


def cut(part, keep):
    """Remove the faces whose centre fails keep(centre)."""
    bmesh.ops.delete(part.bm, geom=[f for f in part.bm.faces if not keep(f.calc_center_median())], context='FACES'); return part


def deform(part, fn):
    for v in part.bm.verts: v.co = V(fn(v.co.copy()))
    return part


def spline(pts, n=16, closed=False):
    P = [V(p) for p in pts]; m = len(P); out = []
    get = (lambda i: P[i % m]) if closed else (lambda i: P[max(0, min(m - 1, i))])
    segs = m if closed else m - 1
    for s in range(n + 1):
        u = s / n * segs; i = min(int(u), segs - 1); t = u - i
        a, b, c, d = get(i - 1), get(i), get(i + 1), get(i + 2)
        out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def arc(cx, cy, r, a0, a1, n=8, sy=1): return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * r * sy) for i in range(n + 1)]
def rrect(w, h, r, n=3, y0=0):
    return arc(w / 2 - r, y0 + r, r, -math.pi / 2, 0, n) + arc(w / 2 - r, y0 + h - r, r, 0, math.pi / 2, n) + arc(-w / 2 + r, y0 + h - r, r, math.pi / 2, math.pi, n) + arc(-w / 2 + r, y0 + r, r, math.pi, math.pi * 1.5, n)
def arch(w, h, n=8, pointed=False):
    r = w / 2
    if pointed:
        R = w * .85; rise = math.sqrt(R * R - (R - r) ** 2); sp = h - rise; am = math.acos((R - r) / R)
        right = [(r - R + math.cos(am * i / n) * R, sp + math.sin(am * i / n) * R) for i in range(n + 1)]
        return [(r, 0)] + right + [(-x, y) for x, y in right[-2::-1]] + [(-r, 0)]
    return [(r, 0)] + arc(0, h - r, r, 0, math.pi, n * 2) + [(-r, 0)]
def ring(n, r, y=0, sx=1, sz=1, a0=0): return [(math.sin(a0 + TAU * i / n) * r * sx, y, math.cos(a0 + TAU * i / n) * r * sz) for i in range(n)]
def lerp(a, b, t): return a + (b - a) * t
def smooth(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- finishing
def _finish(m):
    out = bmesh.new(); uvl = out.loops.layers.uv.new('UVMap'); mats = []; painted = {}
    for p in m.parts:
        bm = p.bm; bm.normal_update()
        if p.mat not in mats: mats.append(p.mat)
        mi = mats.index(p.mat); id = p.mat[0]
        if not bm.verts: continue
        lo = V([min(v.co[i] for v in bm.verts) for i in range(3)]); hi = V([max(v.co[i] for v in bm.verts) for i in range(3)]); ext = hi - lo
        longax = max(range(3), key=lambda i: ext[i]); off = (random.random() * 5, random.random() * 5)
        W = p.world; sc = W.to_scale(); flip = W.determinant() < 0
        vm = {v: out.verts.new(W @ v.co) for v in bm.verts}
        if p.paint:
            for v, o in vm.items(): painted[o] = p.paint(v.co)
        rad = max(ext.x, ext.z) / 2
        fl = None
        if getattr(p, 'grain', 0) and p.flow and not callable(p.flow[0]) and len(p.flow[0]) == len(bm.verts):
            bm.verts.index_update(); fl = {v: p.flow[0][v.index] for v in bm.verts}
        for f in bm.faces:
            vs = [vm[v] for v in f.verts]
            if len(set(vs)) < 3: continue
            try: nf = out.faces.new(vs[::-1] if flip else vs)
            except ValueError: continue
            nf.material_index = mi; nf.smooth = f.smooth
            n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
            src = f.loops[::-1] if flip else f.loops[:]
            if fl:
                uvs = [(fl[l.vert][0] * p.grain, fl[l.vert][1] * p.grain) for l in src]; sp = p.flow[1] * p.grain
                if max(u for u, _ in uvs) - min(u for u, _ in uvs) > sp / 2: uvs = [(u + sp if u < sp / 2 else u, v) for u, v in uvs]
            elif callable(p.uv):
                uvs = [p.uv(l.vert.co) for l in src]
                if max(u for u, _ in uvs) - min(u for u, _ in uvs) > 4:  # across the seam of a wrapped mapping
                    top = max(u for u, _ in uvs); span = getattr(p, 'span', 0)
                    if span: uvs = [(u + span if top - u > span / 2 else u, v) for u, v in uvs]
            elif p.uv == 'cyl' and abs(n.y) < .8:
                angs = [math.atan2(l.vert.co.x, l.vert.co.z) for l in src]
                if max(angs) - min(angs) > math.pi: angs = [a + TAU if a < 0 else a for a in angs]
                uvs = [(a * rad * sc.x, l.vert.co.y * sc.y) for a, l in zip(angs, src)]
                if id in GRAIN_U: uvs = [(b, a) for a, b in uvs]
            else:
                ua, va = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[ax]
                if id in GRAIN_V and ua == longax: ua, va = va, ua
                if id in GRAIN_U and va == longax: ua, va = va, ua
                uvs = [(l.vert.co[ua] * sc[ua], l.vert.co[va] * sc[va]) for l in src]
            for l, (u, v) in zip(nf.loops, uvs): l[uvl].uv = (u + off[0], v + off[1])
        bm.free()
    out.normal_update()
    lim = math.radians(m.sharp)
    for e in out.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim: e.smooth = False
    _bake(out, m, painted)
    bmesh.ops.transform(out, matrix=Matrix.Rotation(math.pi / 2, 4, 'X'), verts=out.verts)  # Y up -> Z up
    me = bpy.data.meshes.new(m.name); out.to_mesh(me); out.free()
    for k in mats: me.materials.append(_material(k))
    me.color_attributes.active_color = me.color_attributes['ao']; me.color_attributes.render_color_index = 0
    ob = bpy.data.objects.new(m.name, me); bpy.context.scene.collection.objects.link(ob)
    for k, v in m.meta.items(): ob[k] = v
    return ob


_DIRS = []
for i in range(20):
    u = (i + .5) / 20; a = i * 2.39996; r = math.sqrt(u)
    _DIRS.append(V((math.cos(a) * r, math.sin(a) * r, math.sqrt(1 - u))))


def _bake(bm, m, painted={}):
    col = bm.loops.layers.float_color.new('ao')
    if not bm.verts: return
    lo = V([min(v.co[i] for v in bm.verts) for i in range(3)]); hi = V([max(v.co[i] for v in bm.verts) for i in range(3)])
    size = max(hi - lo); reach = m.ao or max(.15, min(2.5, size * .3))
    tree = BVHTree.FromBMesh(bm); cache = {}
    for f in bm.faces:
        for l in f.loops:
            n = l.vert.normal if (f.smooth and all(e.smooth for e in l.vert.link_edges)) else f.normal
            if n.length < .5: n = f.normal
            key = (l.vert.index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            a = cache.get(key)
            if a is None:
                q = n.to_track_quat('Z', 'Y').to_matrix(); o = l.vert.co + n * (size * .002 + .002) + (f.calc_center_median() - l.vert.co) * .08
                occ = 0
                for d in _DIRS:
                    w = q @ d; hit = tree.ray_cast(o, w, reach); t = hit[3] if hit[0] is not None else None
                    if m.ground and w.y < -1e-3:
                        tg = -o.y / w.y
                        if 0 <= tg < reach and (t is None or tg < t): t = tg
                    if t is not None: occ += 1 - t / reach
                a = cache[key] = max(m.aomin, 1 - occ / len(_DIRS) * 1.1)
            c = painted.get(l.vert)
            l[col] = (c[0], c[1], c[2], a) if c else (a, a, a, 1)


def export(name):
    os.makedirs(OUT, exist_ok=True); total = 0
    for m in _models:
        ob = _finish(m); t = sum(len(p.vertices) - 2 for p in ob.data.polygons); total += t
        print(f'  {m.name}: {t} tris')
    import subprocess, tempfile
    path = os.path.join(OUT, name + '.glb'); raw = os.path.join(tempfile.gettempdir(), name + '.raw.glb')
    bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', export_yup=True, export_extras=True, export_vertex_color='NAME', export_vertex_color_name='ao',
                              export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_animations=False, export_texcoords=True, export_normals=True)
    subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), raw, path], check=True, stdout=subprocess.DEVNULL)
    print(f'EXPORTED {name}.glb {total} tris {os.path.getsize(path) // 1024} KB')
