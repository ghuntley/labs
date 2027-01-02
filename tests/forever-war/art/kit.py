# Modelling kit on top of Blender's bmesh. Authoring space is the game's:
# x right, y up, z forward.
import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix, noise
from contextlib import contextmanager


def R(rx=0, ry=0, rz=0):
    """Rotation (degrees) applied X, then Y, then Z."""
    x, y, z = map(math.radians, (rx, ry, rz))
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])


def frame(d, hint=(0, 0, 1)):
    """Basis whose local +y runs along d and local +z leans toward hint."""
    y = np.array(d, float); y /= np.linalg.norm(y)
    h = np.array(hint, float)
    if abs(h @ y) > 0.98:
        h = np.array([1.0, 0, 0]) if abs(y[0]) < 0.9 else np.array([0, 1.0, 0])
    x = np.cross(y, h); x /= np.linalg.norm(x)
    z = np.cross(x, y)
    return np.stack([x, y, z], 1)


class Part:
    def __init__(s, bm, mat, bone, grp, smooth, uvs, lod):
        s.bm, s.mat, s.bone, s.grp, s.smooth, s.uvs, s.lod = bm, mat, bone, grp, smooth, uvs, lod
        s.skin = None  # optional callable(V)->weights


class Model:
    def __init__(s, name, **cfg):
        s.name, s.cfg, s.parts, s.marks = name, cfg, [], {}
        s.M = np.eye(4); s.mat = 'hull'; s.bone = 0; s.grp = 0; s.uvs = 1.0; s.lod = False; s.smooth = 40
        s.rng = random.Random(sum(map(ord, name)))
        s.mirror = False

    # ------------------------------------------------------------ state
    def use(s, mat=None, bone=None, grp=None, uvs=None, lod=None, smooth=None):
        if mat is not None: s.mat = mat
        if bone is not None: s.bone = bone
        if grp is not None: s.grp = grp
        if uvs is not None: s.uvs = uvs
        if lod is not None: s.lod = lod
        if smooth is not None: s.smooth = smooth
        return s

    @contextmanager
    def at(s, p=(0, 0, 0), r=(0, 0, 0), sc=1, basis=None):
        old = s.M
        T = np.eye(4)
        T[:3, :3] = (basis if basis is not None else R(*r)) @ np.diag(np.broadcast_to(np.array(sc, float), 3))
        T[:3, 3] = p
        s.M = old @ T
        try:
            yield s
        finally:
            s.M = old

    @contextmanager
    def both(s):
        """Everything inside is mirrored across x=0. `s.side` maps a bone for the copy."""
        s.mirror = True
        try:
            yield s
        finally:
            s.mirror = False

    def mark(s, k, p):
        s.marks[k] = [round(float(v), 4) for v in (s.M[:3, :3] @ np.array(p, float) + s.M[:3, 3])]

    # ------------------------------------------------------------ emit
    def add(s, bm, mat=None, recalc=True):
        if recalc:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        M = Matrix(s.M.tolist())
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        if np.linalg.det(s.M[:3, :3]) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        p = Part(bm, mat or s.mat, s.bone, s.grp, s.smooth, s.uvs, s.lod)
        s.parts.append(p)
        if s.mirror:
            b2 = bm.copy()
            bmesh.ops.scale(b2, vec=(-1, 1, 1), verts=b2.verts)
            bmesh.ops.reverse_faces(b2, faces=b2.faces)
            q = Part(b2, p.mat, s.cfg.get('flip', {}).get(s.bone, s.bone), s.cfg.get('gflip', {}).get(s.grp, s.grp), s.smooth, s.uvs, s.lod)
            s.parts.append(q)
        return p

    def mesh(s, V, F, mat=None, recalc=True, bevel=0, seg=1, sub=0, angle=40):
        bm = bmesh.new()
        vs = [bm.verts.new(tuple(map(float, v))) for v in V]
        for f in F:
            try:
                bm.faces.new([vs[i] for i in f])
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        if recalc:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            s._bevel(bm, bevel, seg, angle)
        if sub:
            bm = s._subsurf(bm, sub)
        return s.add(bm, mat, recalc=False)

    @staticmethod
    def _bevel(bm, w, seg=1, angle=40):
        bm.normal_update()
        es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
        if es:
            bmesh.ops.bevel(bm, geom=es, offset=w, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)

    @staticmethod
    def _mod(bm, setup):
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
        setup(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        out = bmesh.new(); out.from_mesh(ob.evaluated_get(dg).to_mesh())
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        return out

    def _subsurf(s, bm, lv):
        def f(ob):
            m = ob.modifiers.new('s', 'SUBSURF'); m.levels = lv; m.render_levels = lv
        return s._mod(bm, f)

    # ------------------------------------------------------------ primitives
    def box(s, c, size, bev=0.0, seg=1, r=None, mat=None, taper=None, sub=0):
        """Box centred at c with full size. taper=(sx,sz) scales the +y face."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            k = taper if (taper and v.co.y > 0) else (1, 1)
            v.co = Vector((v.co.x * size[0] * k[0], v.co.y * size[1], v.co.z * size[2] * k[1]))
        if bev:
            s._bevel(bm, bev, seg)
        if sub:
            bm = s._subsurf(bm, sub)
        with s.at(c, r or (0, 0, 0)):
            return s.add(bm, mat)

    def span(s, a, b, bev=0.0, **k):
        a, b = np.array(a, float), np.array(b, float)
        return s.box((a + b) / 2, np.abs(b - a), bev, **k)

    def loft(s, rings, cap=(True, True), closed=True, mat=None, bev=0, seg=1, sub=0, loop=False):
        """Skin a list of equal-length point rings."""
        n, m = len(rings[0]), len(rings)
        V = [p for r in rings for p in r]
        F = []
        for i in range(m if loop else m - 1):
            i2 = (i + 1) % m
            for j in range(n if closed else n - 1):
                j2 = (j + 1) % n
                F.append((i * n + j, i * n + j2, i2 * n + j2, i2 * n + j))
        if not loop and closed:
            if cap[0]: F.append(tuple(range(n))[::-1])
            if cap[1]: F.append(tuple(range((m - 1) * n, m * n)))
        return s.mesh(V, F, mat, recalc=closed, bevel=bev, seg=seg, sub=sub)

    def lathe(s, prof, c=(0, 0, 0), n=16, r=None, mat=None, sc=(1, 1), cap=(True, True), basis=None, phase=0, bev=0, arc=None):
        """Revolve [(radius, y), ...] about local y."""
        rings = []
        for rad, y in prof:
            if arc:
                angs = [math.radians(arc[0] + (arc[1] - arc[0]) * j / n) for j in range(n + 1)]
            else:
                angs = [phase + 2 * math.pi * j / n for j in range(n)]
            rings.append([(max(rad, 1e-4) * math.cos(a) * sc[0], y, max(rad, 1e-4) * math.sin(a) * sc[1]) for a in angs])
        with s.at(c, r or (0, 0, 0), basis=basis):
            return s.loft(rings, cap=cap, closed=not arc, mat=mat, bev=bev)

    def cyl(s, a, b, r0, r1=None, n=12, mat=None, bev=0, cap=(True, True)):
        a, b = np.array(a, float), np.array(b, float)
        L = np.linalg.norm(b - a); r1 = r0 if r1 is None else r1
        prof = [(r0, 0), (r1, L)]
        if bev:
            prof = [(r0 - bev, 0), (r0, bev), (r1, L - bev), (r1 - bev, L)]
        return s.lathe(prof, a, n, mat=mat, basis=frame(b - a), cap=cap)

    def ball(s, c, rad, n=16, m=10, r=None, mat=None, basis=None):
        rad = np.broadcast_to(np.array(rad, float), 3)
        rings = []
        for i in range(m + 1):
            t = math.pi * i / m
            y, k = -math.cos(t), max(math.sin(t), 1e-3)
            rings.append([(rad[0] * k * math.cos(2 * math.pi * j / n), rad[1] * y, rad[2] * k * math.sin(2 * math.pi * j / n)) for j in range(n)])
        with s.at(c, r or (0, 0, 0), basis=basis):
            return s.loft(rings, mat=mat)

    def tube(s, pts, rad, n=8, mat=None, cap=(True, True), hint=(0, 0, 1), flat=1.0, sq=2.0, sub=0):
        """Sweep a (super)ellipse along a polyline. rad: scalar or per point (rx, rz)."""
        P = np.array(pts, float); m = len(P)
        rr = np.array(rad, float)
        if rr.ndim == 0: rr = np.full((m, 2), float(rr)) * [1, flat]
        elif rr.ndim == 1: rr = np.stack([rr, rr * flat], 1)
        T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
        B = frame(T[0], hint); rings = []
        x = B[:, 0]
        for i in range(m):
            t = T[i]; x = x - t * (x @ t); x /= np.linalg.norm(x); z = np.cross(x, t)
            ring = []
            for j in range(n):
                a = 2 * math.pi * j / n; ca, sa = math.cos(a), math.sin(a)
                ex = math.copysign(abs(ca) ** (2 / sq), ca); ez = math.copysign(abs(sa) ** (2 / sq), sa)
                ring.append(P[i] + x * ex * rr[i, 0] + z * ez * rr[i, 1])
            rings.append(ring)
        return s.loft(rings, cap=cap, mat=mat, sub=sub)

    def prism(s, poly, y0, y1, bev=0, seg=1, mat=None, axis='y'):
        """Extrude a 2D outline. axis y: (x,z); axis x: (z,y); axis z: (x,y)."""
        def P(u, v, w):
            return (u, w, v) if axis == 'y' else (w, v, u) if axis == 'x' else (u, v, w)
        return s.loft([[P(u, v, y0) for u, v in poly], [P(u, v, y1) for u, v in poly]], mat=mat, bev=bev, seg=seg)

    def torus(s, c, R0, r0, n=24, m=8, r=None, mat=None, arc=None, basis=None, sc=(1, 1)):
        rings = []
        cnt = n if not arc else n + 1
        for i in range(cnt):
            a = 2 * math.pi * i / n if not arc else math.radians(arc[0] + (arc[1] - arc[0]) * i / n)
            d = np.array([math.cos(a) * sc[0], 0, math.sin(a) * sc[1]])
            dn = np.array([math.cos(a), 0, math.sin(a)])
            rings.append([d * R0 + (dn * math.cos(2 * math.pi * j / m) + np.array([0, 1, 0]) * math.sin(2 * math.pi * j / m)) * r0 for j in range(m)])
        with s.at(c, r or (0, 0, 0), basis=basis):
            return s.loft(rings, mat=mat, loop=not arc)

    def shell(s, sections, n=16, sq=2.5, mat=None, sub=0, axis='y', cap=(True, True), arc=None, thick=0):
        """Loft superellipse sections [(t, rx, rz, ox, oz), ...] along an axis.
        axis y: section in (x,z). axis z: section in (x,y). axis x: section in (z,y)."""
        def P(u, v, t):
            return (u, t, v) if axis == 'y' else (u, v, t) if axis == 'z' else (t, v, u)
        rings = []
        for sec in sections:
            t, rx, rz = sec[:3]; ox = sec[3] if len(sec) > 3 else 0; oz = sec[4] if len(sec) > 4 else 0
            q = sec[5] if len(sec) > 5 else sq
            cnt = n + 1 if arc else n
            ring = []
            for j in range(cnt):
                a = math.radians(arc[0] + (arc[1] - arc[0]) * j / n) if arc else 2 * math.pi * j / n
                ca, sa = math.cos(a), math.sin(a)
                ring.append(P(ox + rx * math.copysign(abs(ca) ** (2 / q), ca), oz + rz * math.copysign(abs(sa) ** (2 / q), sa), t))
            if arc and thick:
                for j in reversed(range(cnt)):
                    a = math.radians(arc[0] + (arc[1] - arc[0]) * j / n)
                    ca, sa = math.cos(a), math.sin(a)
                    ring.append(P(ox + (rx - thick) * math.copysign(abs(ca) ** (2 / q), ca), oz + (rz - thick) * math.copysign(abs(sa) ** (2 / q), sa), t))
            rings.append(ring)
        return s.loft(rings, cap=cap, closed=(not arc) or bool(thick), mat=mat, sub=sub)

    def rock(s, c, rad, seed=0, detail=3, rough=0.3, mat=None, r=None, flat=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
        o = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
        for v in bm.verts:
            d = v.co.normalized()
            k = 1 + rough * noise.fractal(d * 1.3 + o, 1.0, 2.0, 4) + rough * 0.5 * (noise.ridged_multi_fractal(d * 1.1 + o, 1, 2, 3, 1, 2) - 1)
            p = Vector((d.x * rad[0] * k, d.y * rad[1] * k, d.z * rad[2] * k))
            if flat is not None and p.y < flat: p.y = flat
            v.co = p
        with s.at(c, r or (0, 0, 0)):
            return s.add(bm, mat)

    def fuse(s, start, voxel, target, mat=None, smooth=4, disp=0, dscale=0.2, seed=0):
        """Melt every part added since `start` into one remeshed, decimated skin."""
        parts, s.parts = s.parts[start:], s.parts[:start]
        bm = bmesh.new()
        for p in parts:
            me = bpy.data.meshes.new('f'); p.bm.to_mesh(me); p.bm.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)

        def f(ob):
            m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.adaptivity = 0
            if smooth:
                m = ob.modifiers.new('s', 'SMOOTH'); m.factor = 0.6; m.iterations = smooth
            if disp:
                tx = bpy.data.textures.new('d', 'CLOUDS'); tx.noise_scale = dscale; tx.noise_depth = 3
                m = ob.modifiers.new('d', 'DISPLACE'); m.texture = tx; m.strength = disp; m.texture_coords = 'LOCAL'
        bm = s._mod(bm, f)
        nf = len(bm.faces) * 2
        if nf > target:
            def g(ob):
                m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / nf; m.use_collapse_triangulate = True
            bm = s._mod(bm, g)
        p = Part(bm, mat or s.mat, s.bone, s.grp, 180, s.uvs, s.lod)
        s.parts.append(p)
        return p

    def cut(s, part, cutter):
        """Boolean difference of `cutter` from `part` (both already added)."""
        s.parts.remove(cutter)
        me = bpy.data.meshes.new('c'); cutter.bm.to_mesh(me); cutter.bm.free()
        co = bpy.data.objects.new('c', me); bpy.context.scene.collection.objects.link(co)

        def f(ob):
            m = ob.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = co; m.solver = 'EXACT'
        part.bm = s._mod(part.bm, f)
        bpy.data.objects.remove(co); bpy.data.meshes.remove(me)
        return part


def spline(pts, n=12):
    """Catmull-Rom resample of a control polyline."""
    P = np.array(pts, float)
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    segs = len(P) - 3
    for i in range(n):
        u = i / (n - 1) * segs; k = min(int(u), segs - 1); t = u - k
        a, b, c, d = P[k:k + 4]
        out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.array(out)


def chamfer(w, d, c=0.3, c2=None, front=1.0):
    """Octagonal outline (u,v) of half-size w,d. `front` narrows the +v edge."""
    c2 = c if c2 is None else c2
    a, b = w * c, d * c2
    f = w * front
    return [(w, -d + b), (w, d - b), (f - a, d), (-f + a, d), (-w, d - b), (-w, -d + b), (-w + a, -d), (w - a, -d)]


def _hull(s, sections, axis='y', mat=None, bev=0.0, seg=1, c=0.35, front=1.0, outline=None):
    """Faceted armour volume through [(t, rw, rd, ou, ov), ...]."""
    def P(u, v, t):
        return (u, t, v) if axis == 'y' else (u, v, t) if axis == 'z' else (t, v, u)
    rings = []
    for sec in sections:
        t, w, d = sec[:3]; ou = sec[3] if len(sec) > 3 else 0; ov = sec[4] if len(sec) > 4 else 0
        o = outline(w, d) if outline else chamfer(w, d, c, None, front)
        rings.append([P(ou + u, ov + v, t) for u, v in o])
    return s.loft(rings, mat=mat, bev=bev, seg=seg)


Model.hull = _hull
