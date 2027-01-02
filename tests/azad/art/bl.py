"""A small modelling layer over Blender's bmesh. Coordinates are game space: x right, y up, +z forward.
Every part carries a surface (colour, roughness, metal, owner tint, glow); models are baked to one
vertex-coloured mesh with ambient occlusion traced through Blender's BVH."""
import math, os, sys, random
from contextlib import contextmanager
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True


def hexc(h):
    if not isinstance(h, (int, str)): return tuple(h)
    h = int(h.lstrip('#'), 16) if isinstance(h, str) else h
    return ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)


class S:
    """A surface. tint=1 takes the owner's colour; glow>0 emits."""
    def __init__(s, c, r=0.5, m=0.0, tint=0.0, glow=0.0): s.c, s.r, s.m, s.tint, s.glow = hexc(c), r, m, tint, glow


def V(*a): return Vector(a[0] if len(a) == 1 else a)


def spline(pts, n=6):
    P = [V(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2]); return out


class Model:
    def __init__(s, name, q=1.0):
        s.name = name; s.bm = bmesh.new(); s.surfs = []; s.M = Matrix.Identity(4); s.q = q; s.rng = random.Random(name)
        s.smooth = s.bm.faces.layers.float.new('sm'); s.marks = {}

    def sid(s, m):
        if m not in s.surfs: s.surfs.append(m)
        return s.surfs.index(m)

    def n(s, k, lo=5): return max(lo, int(round(k * s.q)))

    @contextmanager
    def at(s, t=(0, 0, 0), rx=0, ry=0, rz=0, sc=1):
        M0 = s.M.copy()
        R = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'ZXY').to_matrix().to_4x4()
        sc = (sc, sc, sc) if isinstance(sc, (int, float)) else sc
        s.M = M0 @ Matrix.Translation(V(t)) @ R @ Matrix.Diagonal((*sc, 1))
        try: yield s
        finally: s.M = M0

    def mark(s, k, p): s.marks[k] = [round(x, 3) for x in (s.M @ V(p))]

    # ------------------------------------------------------------ raw
    def skin(s, rings, m, closed=True, cap0=True, cap1=True, sm=50, mats=None, loop=False):
        """Quads between successive rings of points."""
        bm = s.bm; R = [[bm.verts.new(s.M @ V(p)) for p in r] for r in rings]
        n = len(R[0]); faces = []
        flip = s.M.determinant() < 0
        def face(vs, mm):
            vs = list(dict.fromkeys(vs))
            if len(vs) < 3: return
            try: f = bm.faces.new(vs[::-1] if flip else vs)
            except ValueError: return
            f.material_index = s.sid(mm); f[s.smooth] = sm; faces.append(f)
        cnt = len(R) if loop else len(R) - 1
        for i in range(cnt):
            A, B = R[i], R[(i + 1) % len(R)]
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                face([A[j], A[k], B[k], B[j]], mats(i, j) if mats else m)
        def cap(ring, rev):
            pts = [v.co.copy() for v in ring]
            if len(ring) <= 4: face(ring[::-1] if rev else ring, m); return
            for t in tessellate_polygon([pts]):
                a, b, c = (pts[i] for i in t)
                # keep the polygon's own winding
                nrm = Vector()
                for i in range(len(pts)):
                    p, q = pts[i], pts[(i + 1) % len(pts)]
                    nrm += Vector(((p.y - q.y) * (p.z + q.z), (p.z - q.z) * (p.x + q.x), (p.x - q.x) * (p.y + q.y)))
                tri = [ring[i] for i in t]
                if (b - a).cross(c - a).dot(nrm) < 0: tri.reverse()
                face(tri[::-1] if rev else tri, m)
        if closed and not loop:
            if cap0: cap(R[0], True)
            if cap1: cap(R[-1], False)
        if closed and faces:
            bmesh.ops.remove_doubles(bm, verts=[v for r in R for v in r if v.is_valid], dist=1e-5)
            faces = [f for f in faces if f.is_valid]
            bmesh.ops.recalc_face_normals(bm, faces=faces)
        return faces

    def raw(s, verts, tris, m, sm=80, mats=None):
        vs = [s.bm.verts.new(s.M @ V(p)) for p in verts]
        for i, t in enumerate(tris):
            try: f = s.bm.faces.new([vs[k] for k in t])
            except ValueError: continue
            f.material_index = s.sid(mats[i] if mats else m); f[s.smooth] = sm

    # ------------------------------------------------------------ solids
    def lathe(s, prof, m, c=(0, 0, 0), seg=20, sm=50, mats=None, sx=1, sz=1, a0=0, lobes=0, amp=0, twist=0):
        """prof: [(r, y)] from bottom to top around the y axis."""
        seg = s.n(seg) if seg > 8 else seg
        rings = []
        for i, (r, y) in enumerate(prof):
            ring = []
            for j in range(seg):
                a = math.radians(a0) + 2 * math.pi * j / seg + math.radians(twist) * y
                rr = r * (1 + amp * math.cos(lobes * (a - math.radians(twist) * y))) if lobes else r
                ring.append((c[0] + math.cos(a) * rr * sx, c[1] + y, c[2] + math.sin(a) * rr * sz))
            rings.append(ring)
        return s.skin(rings, m, sm=sm, cap0=prof[0][0] > 1e-6, cap1=prof[-1][0] > 1e-6, mats=(lambda i, j: mats[i]) if mats else None)

    def ball(s, c, r, m, seg=14, sc=(1, 1, 1), rings=None):
        k = rings or max(4, s.n(seg) // 2)
        prof = [(r * math.cos(-math.pi / 2 + math.pi * i / k) if 0 < i < k else 0, r * sc[1] * math.sin(-math.pi / 2 + math.pi * i / k)) for i in range(k + 1)]
        return s.lathe(prof, m, c, seg, sm=85, sx=sc[0], sz=sc[2])

    def tube(s, path, r, m, seg=8, sm=70, caps=True, flat=1.0, up=None, mats=None):
        P = [V(p) for p in path]; seg = s.n(seg, 4) if seg > 6 else seg
        D = [(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized() for i in range(len(P))]
        u = V(up) if up else (V(0, 1, 0) if abs(D[0].y) < 0.9 else V(1, 0, 0))
        ex = u.cross(D[0]).normalized(); rings = []
        for i, p in enumerate(P):
            ex = (ex - D[i] * ex.dot(D[i])).normalized(); ey = D[i].cross(ex)
            ri = r[i] if isinstance(r, (list, tuple, np.ndarray)) else r
            rings.append([p + ex * (math.cos(2 * math.pi * j / seg) * ri) + ey * (math.sin(2 * math.pi * j / seg) * ri * flat) for j in range(seg)])
        return s.skin(rings, m, cap0=caps, cap1=caps, sm=sm, mats=mats)

    def curve(s, pts, r0, r1, m, seg=8, n=5, **k):
        P = spline(pts, max(2, s.n(n, 2)))
        f = r0 if callable(r0) else (lambda t: r0 + (r1 - r0) * t)
        return s.tube(P, [f(i / (len(P) - 1)) for i in range(len(P))], m, seg, **k)

    def rod(s, a, b, r, m, r1=None, seg=10):
        return s.tube([a, b], [r, r if r1 is None else r1], m, seg, sm=50)

    def torus(s, c, R, r, m, seg=24, k=8, arc=360, a0=0, flat=1.0):
        seg = s.n(seg, 8); k = s.n(k, 4); full = arc >= 360
        rings = []
        for i in range(seg if full else seg + 1):
            a = math.radians(a0 + arc * i / seg); d = V(math.cos(a), 0, math.sin(a))
            rings.append([V(c) + d * (R + r * math.cos(2 * math.pi * j / k)) + V(0, r * flat * math.sin(2 * math.pi * j / k), 0) for j in range(k)])
        return s.skin(rings, m, loop=full, sm=70)

    def prism(s, poly, y0, y1, m, bev=0.01, top=1.0, sm=35, shift=(0, 0)):
        """Extrude an (x, z) outline upward."""
        P = [Vector((p[0], p[1])) for p in poly]
        area = sum(P[i].x * P[(i + 1) % len(P)].y - P[(i + 1) % len(P)].x * P[i].y for i in range(len(P)))
        if area < 0: P.reverse()
        c = sum(P, Vector((0, 0))) / len(P)
        def ins(Q, d):
            out = []
            for i in range(len(Q)):
                e0 = (Q[i] - Q[i - 1]).normalized(); e1 = (Q[(i + 1) % len(Q)] - Q[i]).normalized()
                n0, n1 = Vector((-e0.y, e0.x)), Vector((-e1.y, e1.x)); mm = (n0 + n1).normalized()
                out.append(Q[i] + mm * d / max(0.4, mm.dot(n1)))
            return out
        Q = [c + (p - c) * top + Vector(shift) for p in P]
        ring = lambda A, y: [(p.x, y, p.y) for p in A]
        bev = min(bev, (y1 - y0) * 0.4)
        if bev > 0 and s.q > 0.6: rings = [ring(ins(P, bev), y0), ring(P, y0 + bev), ring(Q, y1 - bev), ring(ins(Q, bev), y1)]
        else: rings = [ring(P, y0), ring(Q, y1)]
        return s.skin(rings, m, sm=sm)

    def box(s, c, size, m, bev=0.01, top=1.0, **k):
        x, y, z = (v / 2 for v in size)
        with s.at(c, **k): return s.prism([(-x, -z), (x, -z), (x, z), (-x, z)], -y, y, m, bev, top)

    def fin(s, poly, th, m, bev=0.006, x=0):
        """A (z, y) outline given thickness along x."""
        M0 = s.M.copy()
        s.M = M0 @ Matrix(((0, 1, 0, x), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1)))  # local x, y, z -> world z, x, y
        try: return s.prism(poly, -th / 2, th / 2, m, bev)
        finally: s.M = M0

    def plate(s, poly, th, m, bev=0.006, z=0):
        """An (x, y) outline given thickness along z."""
        M0 = s.M.copy()
        s.M = M0 @ Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, z), (0, 0, 0, 1)))
        try: return s.prism(poly, -th / 2, th / 2, m, bev)
        finally: s.M = M0

    def gem(s, c, r, h, m, seg=6):
        return s.lathe([(0, -h), (r, 0), (0, h)], m, c, seg, sm=10)

    def leaf(s, pts, w, m, n=6, fold=0.25, m2=None):
        """A curved blade along a path, widest in the middle."""
        P = spline(pts, max(2, s.n(n, 2))); rings = []
        for i, p in enumerate(P):
            t = i / (len(P) - 1); d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            side = d.cross(V(0, 1, 0)); side = side.normalized() if side.length > 1e-3 else V(1, 0, 0)
            up = side.cross(d).normalized(); ww = max(0.004, w * math.sin(math.pi * min(0.999, 0.08 + t * 0.92)) ** 0.8)
            th = max(0.004, w * 0.08)
            rings.append([p - side * ww + up * ww * fold, p + up * th, p + side * ww + up * ww * fold, p - up * th])
        return s.skin(rings, m, sm=60, mats=(lambda i, j: m if j < 2 else m2) if m2 else None)

    def blob(s, balls, m, res=0.03, target=1500, mats=None, warp=0.0, freq=6.0, thresh=0.6):
        """Organic mass from Blender metaballs: [(centre, radius | (rx,ry,rz)) or (a, b, r) capsules]."""
        mb = bpy.data.metaballs.new('mb'); mb.resolution = res; mb.render_resolution = res; mb.threshold = thresh
        for b in balls:
            if len(b) == 3:
                a, e, r = V(b[0]), V(b[1]), b[2]; d = e - a
                el = mb.elements.new(type='CAPSULE'); el.co = (a + e) / 2; el.radius = r * 1.75; el.size_x = d.length / 2
                el.rotation = V(1, 0, 0).rotation_difference(d.normalized())
            else:
                c, r = V(b[0]), b[1]
                if isinstance(r, (int, float)): el = mb.elements.new(type='BALL'); el.co = c; el.radius = r * 1.75
                else:
                    mx = max(r); el = mb.elements.new(type='ELLIPSOID'); el.co = c; el.radius = mx * 1.75
                    el.size_x, el.size_y, el.size_z = (v / mx for v in r)
        ob = bpy.data.objects.new('mb', mb); bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob); bpy.data.metaballs.remove(mb)
        if warp:
            for v in me.vertices: v.co += v.normal * warp * noise.noise(v.co * freq)
        o2 = bpy.data.objects.new('o2', me); bpy.context.scene.collection.objects.link(o2)
        me.calc_loop_triangles(); nt = len(me.loop_triangles)
        tgt = target * (1 if s.q > 0.6 else 0.4)
        if nt > tgt:
            md = o2.modifiers.new('d', 'DECIMATE'); md.ratio = tgt / nt
            dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(o2.evaluated_get(dg))
        else: me2 = me
        me2.calc_loop_triangles()
        vs = [v.co.copy() for v in me2.vertices]; ts = [tuple(t.vertices) for t in me2.loop_triangles]
        s.raw(vs, ts, m, 85, [mats(sum((vs[i] for i in t), Vector()) / 3) for t in ts] if mats else None)
        bpy.data.objects.remove(o2)
        if me2 is not me: bpy.data.meshes.remove(me2)
        bpy.data.meshes.remove(me)

    def around(s, n, fn, a0=0):
        for i in range(n):
            with s.at(ry=a0 + 360 * i / n): fn(i)

    # ------------------------------------------------------------ output
    def finish(s, ao=0.35, ground=True, rays=20):
        bm = s.bm
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.normal_update()
        me = bpy.data.meshes.new(s.name); bm.to_mesh(me)
        for f in me.polygons: f.use_smooth = True
        # sharp edges from the per-face smoothing angle
        lim = bm.faces.layers.float.get('sm')
        sharp = me.attributes.get('sharp_edge') or me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
        bm.edges.ensure_lookup_table()
        flags = []
        for e in bm.edges:
            if len(e.link_faces) != 2: flags.append(False); continue
            a, b = e.link_faces
            flags.append(math.degrees(e.calc_face_angle(0)) > min(a[lim], b[lim]) or a.material_index != b.material_index and math.degrees(e.calc_face_angle(0)) > 20)
        sharp.data.foreach_set('value', flags); me.update()
        bm.free()
        me.calc_loop_triangles(); nt = len(me.loop_triangles)
        li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
        mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
        vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
        cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        cm = np.repeat(mi, 3)
        key = np.column_stack([vi[li], np.round(cn[li] * 100).astype(np.int32), cm])
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        pos, nrm, mat, tri = co[vi[li][first]].astype(float), cn[li][first].astype(float), cm[first], inv.reshape(-1, 3)
        bpy.data.meshes.remove(me)
        occ = occlusion(pos, nrm, tri, ao, ground, rays) if ao else np.ones(len(pos))
        return dict(name=s.name, pos=pos, nrm=nrm, tri=tri, mat=mat, occ=occ, surfs=s.surfs, marks=s.marks)


def occlusion(v, n, t, dist, ground, rays):
    ov, ot = v.tolist(), t.tolist()
    if ground:
        k = len(ov); e = 50; ov += [(-e, -0.002, -e), (e, -0.002, -e), (e, -0.002, e), (-e, -0.002, e)]; ot += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    bvh = BVHTree.FromPolygons(ov, ot); cast = bvh.ray_cast
    i = np.arange(rays) + 0.5; r = np.sqrt(i / rays); a = i * 2.39996
    H = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    ref = np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
    T = np.cross(n, ref); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); B = np.cross(n, T)
    rot = np.random.default_rng(3).random(len(v)) * 6.283; c, s_ = np.cos(rot)[:, None], np.sin(rot)[:, None]
    T2 = T * c + B * s_; B2 = B * c - T * s_
    D = (H[None, :, :1] * T2[:, None] + H[None, :, 1:2] * B2[:, None] + H[None, :, 2:] * n[:, None]).tolist()
    O = (v + n * dist * 0.01).tolist(); out = np.ones(len(v))
    for j in range(len(v)):
        o = 0.0; p = O[j]
        for d in D[j]:
            h = cast(p, d, dist)
            if h[0] is not None: o += 1 - h[3] / dist
        out[j] = 1 - o / rays
    return out


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def save(models, name):
    from pack import Pack
    pk = Pack(models={}); P, N, C, X, I = [], [], [], [], []; vo = io = 0
    for md in models:
        sf = md['surfs']; mat = md['mat']
        col = np.array([sf[i].c for i in mat]) if len(mat) else np.zeros((0, 3))
        ext = np.array([(sf[i].r, sf[i].m, sf[i].tint, sf[i].glow) for i in mat])
        lo, hi = md['pos'].min(0), md['pos'].max(0); ext3 = np.maximum(hi - lo, 1e-4)
        P.append(np.round((md['pos'] - lo) / ext3 * 65535)); N.append(np.round(md['nrm'] * 127))
        C.append(np.column_stack([col, md['occ']]) * 255); X.append(ext * 255); I.append(md['tri'])
        pk.meta['models'][md['name']] = dict(v=[vo, len(col)], i=[io, md['tri'].size], lo=lo.round(4).tolist(), hi=hi.round(4).tolist(), **({'k': md['marks']} if md['marks'] else {}))
        vo += len(col); io += md['tri'].size
    pk.add('pos', np.concatenate(P), 'u2'); pk.add('nrm', np.concatenate(N), 'i1'); pk.add('col', np.round(np.concatenate(C)), 'u1')
    pk.add('srf', np.round(np.concatenate(X)), 'u1'); pk.add('idx', np.concatenate(I), 'u2')
    pk.save(name)
