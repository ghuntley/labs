"""Modelling helpers for the city's Blender-built pieces.
Everything is authored in game axes: x right, y up, z forward, metres."""
import bpy, bmesh, math, sys, os
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../tools'))
from pack import Pack

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
OUT = f'{ROOT}/games/dark-city/assets/city'

# Material names; js/city/models.js gives each its finish.
MATS = ['body', 'body2', 'chrome', 'iron', 'rubber', 'glass', 'wood', 'cloth', 'enamel', 'matte', 'brass', 'lamp', 'stone', 'checker', 'paper', 'steel', 'dark', 'brick', 'leaf', 'planks', 'paint', 'paint2', 'news', 'poster', 'well']
M = {n: i for i, n in enumerate(MATS)}
# lamp channels
CH = {'': 0, 'head': 1, 'tail': 2, 'cabin': 3, 'a': 4, 'b': 5, 'c': 6, 'sign': 7}
# on other finishes the same field marks surfaces lit from inside the cabin
CH['in'] = 8
CH['chase'] = 9
CH['mag'] = 10

PI = math.pi
DETAIL = 1.0


def rgb(c):
    if isinstance(c, (tuple, list)): return tuple(c)
    return (((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)


def T(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    sx, sy, sz = s if isinstance(s, (tuple, list)) else (s, s, s)
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4() @ Matrix.Diagonal((sx, sy, sz, 1))


def seg(n, lo=4): return max(lo, int(round(n * DETAIL)))
def N(n, lo=3): return max(lo, int(n * DETAIL))
def hi(): return DETAIL >= 0.6
def lin(a, b, n): return [a + (b - a) * i / n for i in range(n + 1)]
def mix(a, b, t): return a + (b - a) * t
def sstep(a, b, t): t = min(1, max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t)
def away(p): return lambda c: Vector(p)


class Model:
    def __init__(s, name, **meta):
        s.name, s.meta, s.parts, s.order = name, meta, {}, []
        s.stack = [Matrix.Identity(4)]
        s.part('body')
        s.mat('matte', 0x808080)
        s.mirror = False; s.inside = False

    def part(s, name, pivot=(0, 0, 0), **kw):
        if name not in s.parts:
            bm = bmesh.new()
            s.parts[name] = dict(bm=bm, pivot=list(pivot), **kw)
            s.parts[name]['L'] = bm.faces.layers.int.new('m')
            s.parts[name]['C'] = bm.faces.layers.int.new('c')
            s.order.append(name)
        s.cur = s.parts[name]; return s

    def mat(s, m, c=0x808080, ch=''):
        if not ch and getattr(s, 'inside', False) and m not in ('lamp', 'glass'): ch = 'in'
        s.m = M[m] | (CH[ch] << 8); r, g, b = rgb(c); s.c = (int(r * 255) << 16) | (int(g * 255) << 8) | int(b * 255); return s

    def push(s, *a, **k): s.stack.append(s.stack[-1] @ (a[0] if a and isinstance(a[0], Matrix) else T(*a, **k))); return s
    def pop(s): s.stack.pop(); return s

    def add(s, bm, smooth=40, xf=None, bevel=0, bseg=1, sub=0, solid=0, angle=50):
        """Append a bmesh, running it through Blender modifiers first."""
        if DETAIL < 0.6: bevel = 0 if bevel < 0.03 else bevel; sub = 0; bseg = 1
        if bevel or sub or solid:
            me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
            ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
            if solid:
                md = ob.modifiers.new('s', 'SOLIDIFY'); md.thickness = solid; md.offset = -1
            if bevel:
                md = ob.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = bseg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(angle); md.miter_outer = 'MITER_ARC'
            if sub:
                md = ob.modifiers.new('u', 'SUBSURF'); md.levels = sub; md.render_levels = sub
            dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
            bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
            bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        X = s.stack[-1] @ xf if xf is not None else s.stack[-1]
        bmesh.ops.transform(bm, matrix=X, verts=bm.verts)
        if X.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        s._merge(bm, smooth, False)
        if s.mirror: s._merge(bm, smooth, True)
        bm.free(); return s

    def _merge(s, bm, smooth, flip):
        dst, L, C = s.cur['bm'], s.cur['L'], s.cur['C']
        vm = {v: dst.verts.new((-v.co.x, v.co.y, v.co.z) if flip else v.co) for v in bm.verts}
        for f in bm.faces:
            vs = [vm[v] for v in f.verts]
            if flip: vs.reverse()
            try: nf = dst.faces.new(vs)
            except ValueError: continue
            nf[L] = s.m | (int(smooth) << 16); nf[C] = s.c; nf.smooth = smooth > 0

    # ------------------------------------------------------------ primitives
    def box(s, c, size, bevel=0.0, bseg=1, **k):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        rot = {q: k.pop(q) for q in ('rx', 'ry', 'rz') if q in k}
        return s.add(bm, xf=T(*c, **rot), bevel=min(bevel, min(size) * 0.45), bseg=bseg, **k)

    def span(s, a, b, **k):
        """Box between two corners."""
        return s.box([(a[i] + b[i]) / 2 for i in range(3)], [abs(b[i] - a[i]) for i in range(3)], **k)

    def lathe(s, prof, n=16, at=(0, 0, 0), axis='y', arc=(0, 2 * PI), cap=False, **k):
        """prof: [(r, h)]. axis 'x','y','z' or '-x' etc."""
        n = seg(n); full = abs(arc[1] - arc[0] - 2 * PI) < 1e-6
        bm = bmesh.new(); rings = []
        cnt = n if full else n + 1
        for r, h in prof:
            if r <= 1e-6: rings.append([bm.verts.new((0, h, 0))])
            else: rings.append([bm.verts.new((math.sin(arc[0] + (arc[1] - arc[0]) * i / n) * r, h, math.cos(arc[0] + (arc[1] - arc[0]) * i / n) * r)) for i in range(cnt)])
        for A, B in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % cnt
                q = [A[i % len(A)], A[j % len(A)], B[j % len(B)], B[i % len(B)]]
                q = list(dict.fromkeys(q))
                if len(q) >= 3: bm.faces.new(q)
        if cap and full:
            for R, rev in ((rings[0], True), (rings[-1], False)):
                if len(R) > 2: bm.faces.new(R[::-1] if rev else R)
        rot = {'y': {}, '-y': dict(rx=PI), 'x': dict(rz=-PI / 2), '-x': dict(rz=PI / 2), 'z': dict(rx=PI / 2), '-z': dict(rx=-PI / 2)}[axis]
        sc = k.pop('s', 1)
        return s.add(bm, xf=T(*at, s=sc, **rot), **k)

    def cyl(s, at, r, h, n=12, r2=None, axis='y', bevel=0, **k):
        r2 = r if r2 is None else r2
        if bevel and DETAIL >= 0.6:
            b = min(bevel, r * .5, h * .4); return s.lathe([(0, 0), (r - b, 0), (r, b), (r2, h - b), (max(r2 - b, 0), h - b), (0, h)], n, at, axis, **k)
        return s.lathe([(0, 0), (r, 0), (r2, h), (0, h)], n, at, axis, **k)

    def ball(s, at, r, n=12, sc=(1, 1, 1), **k):
        m = max(3, seg(n) // 2)
        prof = [(math.sin(PI * i / m) * r if 0 < i < m else 0, -math.cos(PI * i / m) * r) for i in range(m + 1)]
        s.push(T(*at, s=sc)); s.lathe(prof, n, smooth=80, **k); return s.pop()

    def tube(s, pts, r, n=8, caps=True, **k):
        n = seg(n, 3); P = [Vector(p) for p in pts]
        bm = bmesh.new(); rings = []; up = None
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if up is None: up = d.orthogonal().normalized()
            else:
                up = (up - d * up.dot(d)); up = up.normalized() if up.length > 1e-5 else d.orthogonal().normalized()
            sd = d.cross(up); rr = r(i / (len(P) - 1)) if callable(r) else r
            rings.append([bm.verts.new(p + (up * math.cos(2 * PI * j / n) + sd * math.sin(2 * PI * j / n)) * rr) for j in range(n)])
        for A, B in zip(rings, rings[1:]):
            for j in range(n): bm.faces.new([A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]])
        if caps: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        return s.add(bm, smooth=k.pop('smooth', 70), **k)

    def rod(s, a, b, r, n=6, **k): return s.tube([a, b], r, n, **k)

    def bar(s, a, b, w, h=None, **k):
        """Rectangular bar from a to b."""
        a, b = Vector(a), Vector(b); d = b - a; h = h or w
        q = d.to_track_quat('Y', 'Z' if abs(d.normalized().z) < 0.95 else 'X')
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d.length, h), verts=bm.verts)
        return s.add(bm, xf=Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4(), **k)

    def prism(s, pts, d0, d1, plane='xy', **k):
        """Extrude outline. plane 'xy' extrudes along z; 'zy' (pts are z,y) along x; 'xz' along y."""
        f = {'xy': lambda u, v, w: (u, v, w), 'zy': lambda u, v, w: (w, v, u), 'xz': lambda u, v, w: (u, w, v)}[plane]
        bm = bmesh.new()
        A = [bm.verts.new(f(u, v, d0)) for u, v in pts]; B = [bm.verts.new(f(u, v, d1)) for u, v in pts]
        bm.faces.new(A); bm.faces.new(B[::-1]); n = len(pts)
        for i in range(n): bm.faces.new([A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return s.add(bm, **k)

    def loft(s, rings, close=True, caps=(True, True), flip=False, **k):
        """Skin a list of rings of equal length."""
        bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(rings[0])
        for A, B in zip(R, R[1:]):
            for i in range(n if close else n - 1):
                j = (i + 1) % n; q = [A[i], A[j], B[j], B[i]]
                bm.faces.new(q[::-1] if flip else q)
        if close:
            if caps[0]: bm.faces.new(R[0][::-1])
            if caps[1]: bm.faces.new(R[-1])
            if caps[0] and caps[1]: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return s.add(bm, smooth=k.pop('smooth', 60), **k)

    def grid(s, f, nu, nv, flip=False, **k):
        """Surface from f(u,v)->(x,y,z)."""
        return s.loft([[f(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], close=False, flip=flip, **k)

    def quad(s, *p, **k):
        bm = bmesh.new(); bm.faces.new([bm.verts.new(q) for q in p]); return s.add(bm, smooth=0, **k)

    # ------------------------------------------------------------ skins of several finishes
    def skin(s, rows, pick=None, close=False, out=None, flip=False, smooth=60, caps=False, two=None):
        """rows[j][i] = point. pick(j, i, centre) -> (mat, col[, ch]) | None to keep the current | False to skip.
        out: a point inside, or fn(centre)->outward vector, to turn faces outward. two: finish of a second, inward skin."""
        bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rows]; n = len(rows[0])
        L = bm.faces.layers.int.new('m'); C = bm.faces.layers.int.new('c')
        keep = (s.m, s.c)
        def tag(f, sel):
            if sel: s.mat(*sel)
            f[L] = s.m; f[C] = s.c; s.m, s.c = keep
        for j in range(len(rows) - 1):
            for i in range(n if close else n - 1):
                k = (i + 1) % n; q = [R[j][i], R[j][k], R[j + 1][k], R[j + 1][i]]
                c = sum((v.co for v in q), Vector()) / 4
                sel = pick(j, i, c) if pick else None
                if sel is False: continue
                try: f = bm.faces.new(q[::-1] if flip else q)
                except ValueError: continue
                tag(f, sel)
        if caps:
            for r, rev in ((R[0], True), (R[-1], False)):
                try: tag(bm.faces.new(r[::-1] if rev != flip else r), caps if isinstance(caps, tuple) else None)
                except ValueError: pass
        bm.normal_update()
        if caps: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        elif out is not None:
            tot = 0.0
            for f in bm.faces:
                c = f.calc_center_median(); o = Vector(out(c)) if callable(out) else c - Vector(out); tot += f.normal.dot(o) * f.calc_area()
            if tot < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        X = s.stack[-1]; bmesh.ops.transform(bm, matrix=X, verts=bm.verts)
        if X.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        def emit(flipx):
            for f in bm.faces:
                s.m, s.c = f[L], f[C]
            s._merge_tagged(bm, L, C, smooth, flipx)
        emit(False)
        if s.mirror: emit(True)
        if two:
            bm.normal_update()
            inner = [f for f in bm.faces if (f[L] & 255) != M['glass']]
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f[L] & 255) == M['glass']], context='FACES_ONLY')
            bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.normal_update()
            for v in bm.verts: v.co += v.normal * 0.012
            s.mat(*two)
            s._merge(bm, smooth, False)
            if s.mirror: s._merge(bm, smooth, True)
        s.m, s.c = keep
        bm.free(); return s

    def _merge_tagged(s, bm, L0, C0, smooth, flip):
        dst, L, C = s.cur['bm'], s.cur['L'], s.cur['C']
        vm = {v: dst.verts.new((-v.co.x, v.co.y, v.co.z) if flip else v.co) for v in bm.verts}
        for f in bm.faces:
            vs = [vm[v] for v in f.verts]
            if flip: vs.reverse()
            try: nf = dst.faces.new(vs)
            except ValueError: continue
            nf[L] = f[L0] | (int(smooth) << 16); nf[C] = f[C0]

    def surf(s, f, nu, nv, out=None, **k):
        """Grid over f(u, v) with faces turned toward `out`."""
        return s.skin([[f(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], out=out, **k)

    def pane(s, f, u0, u1, v0, v1, inset=(0.1, 0.1), r=0.3, out=None, frame=None, glass=('glass', 0x101414), k=3, recess=None, smooth=50, two=None, trim=None, edge=1):
        """A cell of the surface f(u, v) holding a rounded window. inset in (u, v) units; r rounds corners as a share of the window."""
        k = k if DETAIL >= 0.6 else 0
        iu, iv = inset if isinstance(inset, (tuple, list)) else (inset, inset)
        a0, a1, b0, b1 = u0 + iu, u1 - iu, v0 + iv, v1 - iv
        ru, rv = (r if isinstance(r, (tuple, list)) else (r * (a1 - a0) * .5, r * (b1 - b0) * .5))
        outer, inner = [], []
        cs = [((u1, v1), (a1 - ru, b1 - rv), 0), ((u0, v1), (a0 + ru, b1 - rv), 1), ((u0, v0), (a0 + ru, b0 + rv), 2), ((u1, v0), (a1 - ru, b0 + rv), 3)]
        for ci, (oc, cc, q) in enumerate(cs):
            if k == 0:
                outer.append(oc); inner.append((cc[0] + (ru if q in (0, 3) else -ru), cc[1] + (rv if q < 2 else -rv)))
            for t in range(k + 1 if k else 0):
                a = (q + t / k) * PI / 2
                inner.append((cc[0] + math.cos(a) * ru, cc[1] + math.sin(a) * rv))
                # spread the matching outer points around the corner
                w = t / k * 2 - 1; sx = 1 if q in (0, 3) else -1; sy = 1 if q < 2 else -1
                eu, ev = (iu + ru) * .999, (iv + rv) * .999
                if q in (0, 2): ou, ov = (oc[0], oc[1] + sy * ev * w) if w < 0 else (oc[0] - sx * eu * w, oc[1])
                else: ou, ov = (oc[0] + sx * eu * w, oc[1]) if w < 0 else (oc[0], oc[1] - sy * ev * w)
                outer.append((ou, ov))
            if k and edge:
                nc = cs[(ci + 1) % 4]; o0, i0 = outer[-1], inner[-1]
                a = (nc[2]) * PI / 2; i1 = (nc[1][0] + math.cos(a) * ru, nc[1][1] + math.sin(a) * rv)
                q2 = nc[2]; sx = 1 if q2 in (0, 3) else -1; sy = 1 if q2 < 2 else -1; eu, ev = (iu + ru) * .999, (iv + rv) * .999
                o1 = (nc[0][0], nc[0][1] - sy * ev) if q2 in (0, 2) else (nc[0][0] - sx * eu, nc[0][1])
                for t in range(1, edge + 1):
                    w = t / (edge + 1); outer.append((o0[0] + (o1[0] - o0[0]) * w, o0[1] + (o1[1] - o0[1]) * w)); inner.append((i0[0] + (i1[0] - i0[0]) * w, i0[1] + (i1[1] - i0[1]) * w))
        keep = (s.m, s.c)
        if frame: s.mat(*frame)
        if frame is not False: s.skin([[f(*p) for p in outer], [f(*p) for p in inner]], close=True, out=out, smooth=smooth, two=two)
        g = recess or f
        if glass:
            s.mat(*glass); cu, cv = (a0 + a1) / 2, (b0 + b1) / 2
            mid = [((p[0] + cu) / 2, (p[1] + cv) / 2) for p in inner]
            rows = [[g(*p) for p in inner]] + ([[g(*p) for p in mid]] if k else []) + [[g(cu + (p[0] - cu) * .02, cv + (p[1] - cv) * .02) for p in inner]]
            s.skin(rows, close=True, out=out, smooth=80)
        if trim and k:
            s.mat(trim[0], trim[1]); pts = [f(*p) for p in inner]; s.tube(pts + [pts[0]], trim[2] if len(trim) > 2 else .01, 4, caps=False)
        s.m, s.c = keep
        return s

    def poly(s, pts, out=None, **k):
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new(p) for p in pts]); bm.normal_update()
        if out is not None:
            c = f.calc_center_median(); o = Vector(out(c)) if callable(out) else c - Vector(out)
            if f.normal.dot(o) < 0: f.normal_flip()
        return s.add(bm, smooth=k.pop('smooth', 0), **k)

    def hoop(s, at, r, t, n=16, axis='y', m=5, arc=(0, 2 * PI)):
        return s.lathe([(r + math.cos(2 * PI * i / m) * t, math.sin(2 * PI * i / m) * t) for i in range(m + 1)], n, at, axis, arc=arc, smooth=80)

    def both(s, on=True): s.mirror = on; return s

    def label(s, text, at, w, h, ry=0, **k):
        """A place for lettering, filled in at run time."""
        s.meta.setdefault('labels', []).append(dict(text=text, at=list(at), w=w, h=h, ry=ry, **k))


def rrect(w, h, r, n=3, cx=0, cy=0):
    """Rounded rectangle outline, counter-clockwise."""
    n = seg(n, 1); r = min(r, w / 2 - 1e-4, h / 2 - 1e-4); out = []
    for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); out.append((cx + sx * (w / 2 - r) + math.cos(a) * r, cy + sy * (h / 2 - r) + math.sin(a) * r))
    return out


def superellipse(w, h, e=3.0, n=16, cx=0, cy=0, a0=0, a1=2 * PI, full=True):
    out = []
    for i in range(n if full else n + 1):
        a = a0 + (a1 - a0) * i / n; c, s_ = math.cos(a), math.sin(a)
        out.append((cx + w * math.copysign(abs(c) ** (2 / e), c), cy + h * math.copysign(abs(s_) ** (2 / e), s_)))
    return out


def spline(pts, n=8):
    """Catmull-Rom through points, n samples per span."""
    P = [np.array(p, float) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(n):
            t = j / n; out.append(tuple(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)))
    out.append(tuple(P[-2])); return out


def curve(keys):
    """Smooth 1D interpolation through [(t, v), ...]."""
    ks = sorted(keys); xs = np.array([k[0] for k in ks]); ys = np.array([k[1] for k in ks], float)
    def f(t):
        if t <= xs[0]: return ys[0]
        if t >= xs[-1]: return ys[-1]
        i = np.searchsorted(xs, t) - 1; u = (t - xs[i]) / (xs[i + 1] - xs[i])
        def tan(j):
            if j == 0 or j == len(xs) - 1: return 0 * ys[0]
            return (ys[j + 1] - ys[j - 1]) / (xs[j + 1] - xs[j - 1])
        h = xs[i + 1] - xs[i]; m0, m1 = tan(i) * h, tan(i + 1) * h
        return (2 * u ** 3 - 3 * u ** 2 + 1) * ys[i] + (u ** 3 - 2 * u ** 2 + u) * m0 + (-2 * u ** 3 + 3 * u ** 2) * ys[i + 1] + (u ** 3 - u ** 2) * m1
    return f


# ---------------------------------------------------------------- export
def _dirs(n=24):
    out = []
    for i in range(n):
        u = (i + 0.5) / n; r = math.sqrt(u); a = i * 2.39996
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return out
DIRS = _dirs()


def extract(model, ao_dist=0.6, ground=True, rays=16):
    """Flattens a model to indexed arrays with split normals and baked occlusion."""
    allv, allf = [], []
    for name in model.order:
        P = model.parts[name]; bm = P['bm']
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='BEAUTY')
        bm.normal_update(); bm.verts.index_update()
        o = len(allv); allv += [v.co.copy() for v in bm.verts]
        allf += [[o + v.index for v in f.verts] for f in bm.faces if (f[P['L']] & 255) not in (M['glass'], M['lamp'])]
    bvh = BVHTree.FromPolygons(allv, allf) if allf else None
    pos, nor, col, ext, idx, parts = [], [], [], [], [], []
    cache = {}

    def occlusion(p, n):
        key = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if key in cache: return cache[key]
        t = n.orthogonal().normalized(); b = n.cross(t); o = p + n * 0.004; hit = 0.0
        for i in range(rays):
            x, y, z = DIRS[(i * 7 + len(cache)) % len(DIRS)] if rays < len(DIRS) else DIRS[i]
            d = t * x + b * y + n * z
            h = bvh.ray_cast(o, d, ao_dist)
            dist = h[3] if h[0] is not None else None
            if ground and d.y < -1e-3:
                g = -o.y / d.y
                if 0 <= g < ao_dist and (dist is None or g < dist): dist = g
            if dist is not None: hit += 1 - dist / ao_dist
        cache[key] = v = 1 - hit / rays
        return v

    for pi, name in enumerate(model.order):
        P = model.parts[name]; bm = P['bm']; L, C = P['L'], P['C']
        start = len(idx); vmap = {}
        # per-vertex smooth normals within each face's angle limit, and convexity for wear
        for f in bm.faces:
            if f.calc_area() < 1e-10: continue
            code = f[L]; lim = math.cos(math.radians(code >> 16)); mat = code & 0xffff; c = f[C]
            for v in f.verts:
                n = Vector((0, 0, 0)); curv = 0.0
                for g in v.link_faces:
                    d = g.normal.dot(f.normal)
                    if g is f or ((code >> 16) > 0 and d > lim): n += g.normal * g.calc_area()
                    if g is not f and d < 0.97:
                        side = (g.calc_center_median() - v.co).dot(f.normal)
                        curv = max(curv, (1 - d)) if side < 0 else curv
                n = n.normalized() if n.length > 1e-12 else f.normal.copy()
                key = (v.index, round(n.x, 2), round(n.y, 2), round(n.z, 2), mat, c)
                i = vmap.get(key)
                if i is None:
                    i = vmap[key] = len(pos)
                    ao = occlusion(v.co, n) if bvh and rays else 1.0
                    pos.append(tuple(v.co)); nor.append(tuple(n)); col.append(((c >> 16) & 255, (c >> 8) & 255, c & 255, mat & 255))
                    ext.append((int(ao * 255), int(min(1, curv * 1.5) * 255), mat >> 8, pi))
                idx.append(i)
        parts.append(dict(name=name, pivot=P['pivot'], start=start, count=len(idx) - start, **{k: v for k, v in P.items() if k not in ('bm', 'pivot', 'L', 'C')}))
        bm.free()
    return dict(pos=np.array(pos, np.float32), nor=np.array(nor, np.float32), col=np.array(col, np.uint8), ext=np.array(ext, np.uint8), idx=np.array(idx, np.uint32), parts=parts)


class Library:
    def __init__(s): s.meta = {}; s.chunks = {k: [] for k in ('pos', 'nor', 'col', 'ext', 'idx')}; s.nv = 0; s.ni = 0

    def add(s, model, **k):
        e = extract(model, **k)
        lo, hi = e['pos'].min(0), e['pos'].max(0); sc = np.maximum(hi - lo, 1e-4)
        q = np.round((e['pos'] - lo) / sc * 65535).astype(np.uint16)
        s.chunks['pos'].append(q); s.chunks['nor'].append(np.round(e['nor'] * 127).astype(np.int8))
        s.chunks['col'].append(e['col']); s.chunks['ext'].append(e['ext']); s.chunks['idx'].append(e['idx'])
        s.meta[model.name] = dict(v0=s.nv, nv=len(q), i0=s.ni, ni=len(e['idx']), lo=[round(float(x), 5) for x in lo], ext=[round(float(x), 5) for x in sc], parts=e['parts'], **model.meta)
        s.nv += len(q); s.ni += len(e['idx'])
        print(f'  {model.name}: {len(e["idx"]) // 3} tris, {len(q)} verts', flush=True)

    def save(s, name):
        p = Pack(models=s.meta, mats=MATS)
        # positions stored as planes of bytes compress better
        pos = np.concatenate(s.chunks['pos'])
        p.add('pos', pos.T.copy(), 'u2'); p.add('nor', np.concatenate(s.chunks['nor']), 'i1')
        p.add('col', np.concatenate(s.chunks['col']), 'u1'); p.add('ext', np.concatenate(s.chunks['ext']), 'u1')
        idx = np.concatenate(s.chunks['idx'])
        p.add('idx', idx, 'u2' if idx.max() < 65536 else 'u4')
        p.save(f'{OUT}/{name}.bin')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
