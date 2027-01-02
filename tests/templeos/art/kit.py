"""Modelling kit that runs inside Blender (blender -b --python build.py).
Coordinates are game space: +Y up, +Z forward, metres.
Each model is a set of parts; every part carries a surface (colour, roughness,
metalness, emission, tint mask, detail layer) and an optional joint for animation."""
import bpy, bmesh, math, json, zlib, struct, random
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

PI = math.pi

def hexc(c):
    if isinstance(c, (tuple, list)): return tuple(c[:3])
    c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))

class S:
    """surface"""
    def __init__(s, c, r=0.6, m=0.0, e=0.0, t=0.0, d=0, v=0.06, k=None):
        # k: finish, see FINISH; None picks one from the other values
        s.c, s.r, s.m, s.e, s.t, s.d, s.v, s.k = hexc(c), r, m, e, t, d, v, k
    def but(s, **k):
        o = S(s.c, s.r, s.m, s.e, s.t, s.d, s.v, s.k)
        for a, b in k.items(): setattr(o, a, hexc(b) if a == 'c' else b)
        return o

# detail layers: 0 none, 1 grime/metal, 2 stone, 3 wood, 4 cloth, 5 foliage, 6 fur, 7 hammered
# finishes read by js/gfx/models.js
FINISH = dict(plain=0, worn=1, panel=2, skin=3, thin=4, wax=5, clean=6, masonry=7, plank=8)

def finish(sf, model):
    if sf.k: return FINISH[sf.k]
    if sf.e > .3 or (sf.r < .1 and sf.m > .3): return FINISH['clean']
    if sf.d == 4: return FINISH['thin' if sf.r > .6 else 'wax']
    if sf.d in (5, 6): return FINISH['skin']
    if model.finish and (sf.d == 1 or sf.t > 0): return FINISH[model.finish]
    return FINISH['worn']
GOLD = S('#e8b04a', .28, 1, d=7, v=.05)
GOLD2 = S('#c98f35', .38, 1, d=7, v=.06)
BRONZE = S('#a8703c', .36, 1, d=1, v=.1)
BRASS = S('#c9a04e', .3, 1, d=1)
STEEL = S('#9aa0a6', .35, 1, d=1)
IRON = S('#3a3c40', .5, .9, d=1, v=.1)
CHROME = S('#d8dce0', .12, 1, v=0)
STONE = S('#c8b48e', .85, d=2, v=.08)
GREY = S('#8a8780', .9, d=2, v=.1)
WOOD = S('#7a5232', .7, d=3, v=.12)
DARKWOOD = S('#4a2f1c', .6, d=3, v=.1)
CEDAR = S('#9a5a32', .55, d=3, v=.1)
RUBBER = S('#1c1c1e', .85, v=.05)
GLASS = S('#10161c', .06, .6, v=0)
PAINT = S('#ffffff', .35, .2, t=1, d=1, v=.04)
CLOTH = S('#ffffff', .9, t=1, d=4, v=.06)
LINEN = S('#d9ccb0', .92, d=4, v=.08)

def M(p=(0, 0, 0), r=(0, 0, 0), s=1):
    if isinstance(s, (int, float)): s = (s, s, s)
    return Matrix.Translation(p) @ Euler(r, 'YXZ').to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))

def aim(a, b):
    """matrix taking +Y from a to b"""
    a, b = Vector(a), Vector(b); d = b - a
    q = Vector((0, 1, 0)).rotation_difference(d.normalized())
    return Matrix.Translation(a) @ q.to_matrix().to_4x4(), d.length

# ------------------------------------------------------------------ primitives -> bmesh
def _bm(verts, faces):
    bm = bmesh.new(); vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    bm.normal_update(); return bm

def bevel(bm, w, seg=1, ang=40):
    if w <= 0: return bm
    es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(ang)]
    if es: bmesh.ops.bevel(bm, geom=es, offset=w, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    return bm

def box(sx, sy, sz, b=0.0, seg=1, taper=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
        if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z *= taper[1]
    bm.normal_update()
    return bevel(bm, min(b, min(sx, sy, sz) * .45), seg)

def lathe(prof, n=16, arc=2 * PI, cap=True, a0=0):
    """revolve [(r,y),...] around Y"""
    full = abs(arc - 2 * PI) < 1e-6; k = n if full else n + 1
    V, F = [], []
    for r, y in prof:
        for i in range(k):
            a = a0 + arc * i / n; V.append((r * math.sin(a), y, r * math.cos(a)))
    for j in range(len(prof) - 1):
        for i in range(n):
            i2 = (i + 1) % k
            F.append((j * k + i, j * k + i2, (j + 1) * k + i2, (j + 1) * k + i))
    if cap and full:
        if prof[0][0] > 1e-5: F.append(tuple(reversed(range(k))))
        if prof[-1][0] > 1e-5: F.append(tuple((len(prof) - 1) * k + i for i in range(k)))
    bm = _bm(V, F); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if full: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def cyl(r, h, n=12, r2=None, b=0.0):
    r2 = r if r2 is None else r2
    if b > 0: return lathe([(r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (max(r2 - b, 0), h / 2)], n)
    return lathe([(r, -h / 2), (r2, h / 2)], n)

def rod(a, b, r, n=8, r2=None):
    m, L = aim(a, b); bm = lathe([(r, 0), (r if r2 is None else r2, L)], n)
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts); return bm

def ball(r, n=12, m=8, s=(1, 1, 1)):
    prof = [(r * math.sin(PI * j / m), -r * math.cos(PI * j / m)) for j in range(m + 1)]
    bm = lathe(prof, n); bmesh.ops.scale(bm, vec=s, verts=bm.verts); return bm

def ico(r, sub=2, s=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts); return bm

def torus(R, r, n=20, m=8, arc=2 * PI):
    full = abs(arc - 2 * PI) < 1e-6; k = n if full else n + 1; V, F = [], []
    for i in range(k):
        a = arc * i / n
        for j in range(m):
            b = 2 * PI * j / m; rr = R + r * math.cos(b); V.append((rr * math.sin(a), r * math.sin(b), rr * math.cos(a)))
    for i in range(n):
        for j in range(m):
            i2, j2 = (i + 1) % k, (j + 1) % m; F.append((i * m + j, i2 * m + j, i2 * m + j2, i * m + j2))
    bm = _bm(V, F); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

def loft(rings, cap=True, closed=True):
    """skin a list of equal-length point rings"""
    k = len(rings[0]); V = [p for r in rings for p in r]; F = []
    for j in range(len(rings) - 1):
        for i in range(k if closed else k - 1):
            i2 = (i + 1) % k; F.append((j * k + i, j * k + i2, (j + 1) * k + i2, (j + 1) * k + i))
    if cap and closed: F += [tuple(reversed(range(k))), tuple((len(rings) - 1) * k + i for i in range(k))]
    bm = _bm(V, F); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

def ring(c, rx, ry, n=12, ax='z', sq=2.0, rot=0):
    out = []
    for i in range(n):
        a = 2 * PI * i / n + rot; u, v = math.cos(a), math.sin(a)
        if sq != 2: u = math.copysign(abs(u) ** (2 / sq), u); v = math.copysign(abs(v) ** (2 / sq), v)
        u *= rx; v *= ry
        if ax == 'z': out.append((c[0] + u, c[1] + v, c[2]))
        elif ax == 'y': out.append((c[0] + u, c[1], c[2] + v))
        else: out.append((c[0], c[1] + v, c[2] + u))
    return out

def hull(secs, n=12, sq=2.0, ax='z'):
    """secs: [(pos, rx, ry, off1, off2)] along axis"""
    R = []
    for s in secs:
        p, rx, ry = s[:3]; o1 = s[3] if len(s) > 3 else 0; o2 = s[4] if len(s) > 4 else 0
        q = s[5] if len(s) > 5 else sq
        c = {'z': (o2, o1, p), 'y': (o2, p, o1), 'x': (p, o1, o2)}[ax]
        R.append(ring(c, max(rx, 1e-4), max(ry, 1e-4), n, ax, q))
    return loft(R)

def spline(pts, k=4):
    P = [np.array(p, float) for p in pts]; P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(k):
            t = j / k; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2]); return [tuple(o) for o in out]

def tube(pts, r, n=8, cap=True, flat=1.0, up=None):
    """sweep along points; r scalar or list"""
    P = [Vector(p) for p in pts]; rs = r if isinstance(r, (list, tuple)) else [r] * len(P)
    T = [(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized() for i in range(len(P))]
    ref = Vector(up) if up else (Vector((0, 1, 0)) if abs(T[0].y) < .9 else Vector((1, 0, 0)))
    N = (ref - T[0] * ref.dot(T[0])).normalized(); R = []
    for i, p in enumerate(P):
        N = (N - T[i] * N.dot(T[i]));
        if N.length < 1e-5: N = T[i].orthogonal()
        N.normalize(); B = T[i].cross(N); rr = max(rs[i], 1e-4)
        R.append([tuple(p + (N * math.cos(2 * PI * j / n) * flat + B * math.sin(2 * PI * j / n)) * rr) for j in range(n)])
    return loft(R, cap)

def sweep(pts, rs, n=8, k=4, **kw):
    sp = spline([(*p, r) for p, r in zip(pts, rs)], k)
    return tube([s[:3] for s in sp], [s[3] for s in sp], n, **kw)

def extrude(poly, h, ax='y', b=0.0, seg=1):
    """extrude a 2D polygon, centred on the axis. ax='y': poly is (x,z); 'x': (z,y); 'z': (x,y)"""
    def P(u, v, w): return {'y': (u, w, v), 'x': (w, v, u), 'z': (u, v, w)}[ax]
    k = len(poly); V = [P(u, v, -h / 2) for u, v in poly] + [P(u, v, h / 2) for u, v in poly]
    F = [tuple(range(k)), tuple(range(k, 2 * k))] + [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)]
    bm = _bm(V, F); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(bm, b, seg)

def grid(nx, ny, f):
    """f(u,v)->(x,y,z)"""
    V = [f(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
    F = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    return _bm(V, F)

def solid(bm, t):
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=t); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

def xf(bm, m):
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    if m.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm

def mirror(bm):
    o = bm.copy(); return xf(o, Matrix.Diagonal((-1, 1, 1, 1)))

def join(*bms):
    out = bmesh.new(); me = bpy.data.meshes.new('t')
    for b in bms:
        b.to_mesh(me); out.from_mesh(me); b.free()
    bpy.data.meshes.remove(me); return out

def displace(bm, amp, freq=1.0, seed=0, oct=3, ridged=False):
    bm.normal_update(); off = Vector((seed * 7.1, seed * 3.3, seed * 5.7))
    for v in bm.verts:
        p = v.co * freq + off; d = 0; a = 1; tot = 0
        for o in range(oct):
            n = noise.noise(p); d += a * ((1 - abs(n) * 2) if ridged else n); tot += a; a *= .5; p = p * 2.03
        v.co += v.normal * (d / tot * amp)
    bm.normal_update(); return bm

def deform(bm, f):
    for v in bm.verts: v.co = Vector(f(v.co.copy()))
    bm.normal_update(); return bm

def subdiv(bm, cuts=1, smooth=0):
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True, smooth=smooth); return bm

# ------------------------------------------------------------------ modifier stack through Blender
def _obj(bm):
    me = bpy.data.meshes.new('o'); bm.to_mesh(me); ob = bpy.data.objects.new('o', me)
    bpy.context.scene.collection.objects.link(ob); return ob

def _eval(ob):
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
    bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
    me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return bm

def tris(bm): return sum(len(f.verts) - 2 for f in bm.faces)

def decimate(bm, target):
    t = tris(bm)
    if t <= target: return bm
    ob = _obj(bm); bm.free(); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / t; m.use_collapse_triangulate = True
    return _eval(ob)

def subsurf(bm, lv=1):
    ob = _obj(bm); bm.free(); m = ob.modifiers.new('s', 'SUBSURF'); m.levels = lv; m.render_levels = lv
    return _eval(ob)

def fuse(bms, voxel, target=3000, smooth=6, fac=0.6):
    """melt overlapping blobs into one organic skin"""
    bm = join(*bms); ob = _obj(bm); bm.free()
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.adaptivity = 0
    if smooth:
        s = ob.modifiers.new('s', 'SMOOTH'); s.factor = fac; s.iterations = smooth
    return decimate(_eval(ob), target)

def boolean(a, b, op='DIFFERENCE'):
    oa, ob = _obj(a), _obj(b); a.free(); b.free()
    m = oa.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = ob; m.solver = 'EXACT'
    r = _eval(oa); me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return r

def blob(c, r, s=(1, 1, 1), rot=(0, 0, 0)):
    return xf(ico(r, 3, s), M(c, rot))

def limb(pts, rs, n=10, flat=1.0, up=None):
    """rounded limb for fusing"""
    parts = [sweep(pts, rs, n, 3, flat=flat, up=up)]
    for p, r in ((pts[0], rs[0]), (pts[-1], rs[-1])):
        if r > 0.004 and flat == 1.0: parts.append(xf(ico(r * .98, 2), M(p)))
    return join(*parts)

# ------------------------------------------------------------------ finishing
def soft(sf): return sf.d in (4, 5, 6) or sf.e > .3 or (sf.r < .1 and sf.m > .3)

def extent(bm):
    co = np.array([v.co[:] for v in bm.verts], np.float32)
    return co.min(0), co.max(0)

def microbevel(bm, sf, scale):
    """Round off every sharp outside edge of a hard part by a hair."""
    if soft(sf) or len(bm.faces) > 60 or len(bm.verts) < 4: return False
    if sum(len(f.verts) == 3 for f in bm.faces) > len(bm.faces) / 2: return False
    bm.normal_update()
    lo, hi = extent(bm); ext = np.sort(hi - lo)
    if ext[1] < .15 * scale or ext[0] < .02 * scale: return False
    es = [e for e in bm.edges if len(e.link_faces) == 2 and e.is_convex and e.calc_face_angle(0) > math.radians(55)]
    if not es or len(es) > 40 or (len(es) > 12 and ext[1] < .5 * scale): return False
    w = float(min(max(ext[0] * .08, .004 * scale), .025 * scale, ext[0] * .3))
    bmesh.ops.bevel(bm, geom=es, offset=w, segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
    bm.normal_update(); return True

def frame(bm):
    """Box frame of a blocky part: (axes 3x3, centre, half extents, which axes end in an edge)."""
    if len(bm.faces) > 400 or len(bm.faces) < 4: return None
    fs = sorted(((f.calc_area(), f.normal.copy()) for f in bm.faces), key=lambda t: -t[0])
    tot = sum(a for a, _ in fs)
    if tot <= 0: return None
    a = fs[0][1].normalized()
    b = next((n for _, n in fs if abs(n.dot(a)) < .2), None)
    if b is None:  # a thin plate: follow its longest edge
        f0 = max(bm.faces, key=lambda f: f.calc_area()); e0 = max(f0.edges, key=lambda e: e.calc_length())
        b = (e0.verts[1].co - e0.verts[0].co).normalized()
        if abs(b.dot(a)) > .2: return None
    b = (b - a * b.dot(a)).normalized(); c = a.cross(b)
    ax = np.array([a[:], b[:], c[:]], np.float32)
    share = np.zeros(3)
    for ar, n in fs:
        d = np.abs(ax @ np.array(n[:])); k = int(d.argmax())
        if d[k] > .97: share[k] += ar / tot
    co = np.array([v.co[:] for v in bm.verts], np.float32) @ ax.T
    lo, hi = co.min(0), co.max(0); half = (hi - lo) / 2
    if half.min() < 1e-4: return None
    # an axis ends in a real edge when a fair share of the surface faces along it
    ideal = np.array([half[1] * half[2], half[0] * half[2], half[0] * half[1]]); ideal /= ideal.sum()
    on = share > ideal * .5
    # how squarely the part fills its box, seen along the main axis
    q = np.abs(co - (lo + hi) / 2) / np.maximum(half, 1e-6)
    fill = np.minimum(q[:, 1], q[:, 2]).max()
    if on[0] and fill > .8 and (half[0] < .35 * min(half[1], half[2]) or on.sum() >= 2): on[:] = True
    if on.sum() < 2: return None
    return ax, (lo + hi) / 2, half, on

def convexity(bm):
    out = np.zeros(len(bm.verts), np.float32)
    for v in bm.verts:
        acc = 0; n = 0
        for e in v.link_edges:
            d = e.other_vert(v).co - v.co; l = d.length
            if l > 1e-7: acc -= d.dot(v.normal) / l; n += 1
        out[v.index] = acc / n if n else 0
    return out

logq = lambda m: int(np.clip(round((math.log2(max(m, 1e-3)) + 10) * 14), 1, 255))  # 1 mm .. 300 m

# ------------------------------------------------------------------ model
class Model:
    def __init__(s, name, ao=1.0, ground=True, sharp=40, finish=None, seam=0, fine=True):
        s.name, s.parts, s.joints, s.ao, s.ground, s.sharp = name, [], [], ao, ground, sharp
        s.finish, s.fine = finish, fine
        s.stack = [Matrix.Identity(4)]; s.j = 0; s.meta = {}
        if seam: s.meta['seam'] = seam
        if not ground: s.meta['air'] = 1
    def joint(s, pivot, axis, amp, phase=0.0, mode=0, parent=0):
        """mode 0 swing, 1 spin, 2 flap (swing by anim amount), 3 steer/aim"""
        s.joints.append([*map(float, pivot), *map(float, Vector(axis).normalized()), float(amp), float(phase), mode, parent])
        return len(s.joints)
    def add(s, bm, surf, m=None, p=None, r=(0, 0, 0), sc=1, j=None, paint=None, sharp=None, both=False):
        mm = m if m is not None else (M(p or (0, 0, 0), r, sc) if (p or any(r) or sc != 1) else None)
        if mm is not None: xf(bm, mm)
        xf(bm, s.stack[-1])
        if both: s.parts.append((mirror(bm), surf, s.j if j is None else j, paint, sharp))
        s.parts.append((bm, surf, s.j if j is None else j, paint, sharp)); return bm
    def push(s, m): s.stack.append(s.stack[-1] @ m)
    def pop(s): s.stack.pop()

    def build(s, rays=20):
        P, N, C, A, J, I, E = [], [], [], [], [], [], []
        base = 0
        if s.parts:
            ext = [extent(p[0]) for p in s.parts if len(p[0].verts)]
            size = float((np.max([e[1] for e in ext], 0) - np.min([e[0] for e in ext], 0)).max()) if ext else 1
        else: size = 1
        scale = min(max(size / 4, .5), 6)
        budget = 1200  # extra triangles that micro-bevels may add to one model
        for bm, surf, j, paint, sharp in s.parts:
            hard = s.fine and (sharp if sharp is not None else s.sharp) <= 50 and not soft(surf)
            if hard and budget > 0:
                t0 = tris(bm)
                if microbevel(bm, surf, scale): budget -= tris(bm) - t0
            bm.normal_update(); bm.verts.index_update()
            fr = frame(bm) if hard else None
            cv = convexity(bm)
            area = {}
            if hard:
                # faces are weighted before they are cut into triangles
                lay = bm.faces.layers.float.new('w'); big = max((f.calc_area() for f in bm.faces), default=1) or 1
                for f in bm.faces: f[lay] = f.calc_area() / big
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            bm.verts.index_update(); bm.normal_update()
            lim = math.cos(math.radians(sharp if sharp is not None else s.sharp))
            if hard and sharp is None: lim = math.cos(math.radians(max(s.sharp, 50)))
            if hard:
                lay = bm.faces.layers.float['w']
                area = {f: f[lay] ** 2 for f in bm.faces}
            if fr: ax, ctr, half, on = fr; hq = tuple(logq(h) if o else 0 for h, o in zip(half, on))
            key = {}
            for f in bm.faces:
                fn = f.normal
                for l in f.loops:
                    v = l.vert; n = Vector()
                    for g in v.link_faces:
                        if g.normal.dot(fn) > lim: n += g.normal * (area[g] + 1e-6 if hard else g.calc_area())
                    n = n.normalized() if n.length > 1e-12 else fn.copy()
                    k = (v.index, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                    idx = key.get(k)
                    if idx is None:
                        idx = key[k] = base + len(key)
                        sf = paint(v.co, n) if paint else surf
                        sf = sf or surf
                        var = 1 + sf.v * noise.noise(v.co * 3.1 + Vector((1.3, 7.7, 2.1))) * 2 if sf.v else 1
                        P.append(tuple(v.co)); N.append(tuple(n)); C.append((*(min(1, c * var) for c in sf.c), sf.t))
                        A.append((sf.r, sf.m, min(1, sf.e / 8), sf.d / 255)); J.append(j)
                        c8 = int(np.clip(128 + cv[v.index] * 400, 0, 255)) if v.index < len(cv) else 128
                        if fr:
                            q = np.clip(np.round(((ax @ np.array(v.co[:], np.float32)) - ctr) / half * 127.5 + 127.5), 0, 255).astype(int)
                            E.append((*q, *hq, c8, finish(sf, s)))
                        else: E.append((128, 128, 128, 0, 0, 0, c8, finish(sf, s)))
                    I.append(idx)
            base += len(key); bm.free()
        s.parts = []
        P = np.array(P, np.float32); N = np.array(N, np.float32); I = np.array(I, np.int32).reshape(-1, 3)
        ao = s.occlusion(P, N, I, rays) if s.ao > 0 and len(P) else np.ones(len(P), np.float32)
        P, N, I = P.reshape(-1, 3), N.reshape(-1, 3), I.reshape(-1, 3)
        C, A, J = np.array(C, np.float32).reshape(-1, 4), np.array(A, np.float32).reshape(-1, 4), np.array(J, np.uint8)
        E = np.array(E, np.uint8).reshape(-1, 8)
        cards = getattr(s, 'cards', [])
        if cards:
            p2, n2, c2, a2, j2, i2, o2 = [], [], [], [], [], [], []; b = len(P)
            for V, c, layer, j, sh in cards:
                for (p, n, u, v) in V:
                    p2.append(p); n2.append(n); c2.append((*c, 0)); a2.append((.7, u, v, layer / 255)); j2.append(j); o2.append(sh * (.75 + .25 * v))
                for k in range(len(V) // 2 - 1):
                    q = b + k * 2; i2 += [(q, q + 1, q + 3), (q, q + 3, q + 2)]
                b += len(V)
            P = np.vstack([P, np.array(p2, np.float32)]); N = np.vstack([N, np.array(n2, np.float32)]); C = np.vstack([C, np.array(c2, np.float32)])
            A = np.vstack([A, np.array(a2, np.float32)]); J = np.concatenate([J, np.array(j2, np.uint8)]); I = np.vstack([I, np.array(i2, np.int32)]); ao = np.concatenate([ao, np.array(o2, np.float32)])
            E = np.vstack([E, np.tile(np.array([128, 128, 128, 0, 0, 0, 128, 0], np.uint8), (len(p2), 1))])
            s.meta['cards'] = 1
        s.P, s.N, s.I, s.C, s.A, s.J, s.AO, s.E = P, N, I, C, A, J, ao, E
        return s

    def occlusion(s, P, N, I, rays):
        tree = BVHTree.FromPolygons(P.tolist(), I.tolist())
        ext = float(np.linalg.norm(P.max(0) - P.min(0))); L = ext * 0.35 * s.ao; eps = ext * 0.002
        rng = random.Random(3); D = []
        for i in range(rays):
            u = (i + .5) / rays; a = i * 2.39996; r = math.sqrt(u); D.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
        cache = {}; out = np.ones(len(P), np.float32)
        for i in range(len(P)):
            k = (round(float(P[i, 0]) / eps), round(float(P[i, 1]) / eps), round(float(P[i, 2]) / eps), round(float(N[i, 0]), 1), round(float(N[i, 1]), 1), round(float(N[i, 2]), 1))
            if k in cache: out[i] = cache[k]; continue
            n = Vector(N[i]); t = n.orthogonal().normalized(); b = n.cross(t); o = Vector(P[i]) + n * eps; occ = 0
            for x, y, z in D:
                d = t * x + b * y + n * z
                h = tree.ray_cast(o, d, L)
                dist = h[3] if h[0] is not None else None
                if s.ground and d.y < -1e-3 and o.y > -eps:
                    g = -o.y / d.y
                    if g < L and (dist is None or g < dist): dist = max(g, 0)
                if dist is not None: occ += 1 - (dist / L) ** 1.5 * .8
            out[i] = cache[k] = 1 - occ / rays
        return out

def pack(models, path):
    """TOS1 | json len | json | blobs ; zlib-compressed"""
    meta, blobs, off = {}, [], 0
    def put(a):
        nonlocal off
        b = a.tobytes(); pad = (-len(b)) % 4; r = [off, len(a)]; blobs.append(b + b'\0' * pad); off += len(b) + pad; return r
    total = 0
    for m in models:
        lo, hi = m.P.min(0), m.P.max(0); c = (lo + hi) / 2; sc = float(max((hi - lo).max() / 2, 1e-4))
        n = len(m.P); total += len(m.I)
        q = np.round((m.P - c) / sc * 32767).astype(np.int16)
        nq = np.round(np.clip(m.N, -1, 1) * 127).astype(np.int8)
        col = np.round(np.clip(m.C, 0, 1) * 255).astype(np.uint8)
        att = np.round(np.clip(m.A, 0, 1) * 255).astype(np.uint8)
        ao = np.round(np.clip(m.AO, 0, 1) * 255).astype(np.uint8)
        # planar layout compresses better
        v = np.zeros((n, 27), np.uint8); v[:, 19:27] = m.E
        v[:, 0:6] = q.view(np.uint8).reshape(n, 6); v[:, 6] = m.J; v[:, 7] = ao
        v[:, 8:11] = nq.view(np.uint8).reshape(n, 3); v[:, 11] = col[:, 3]
        v[:, 12:15] = col[:, :3]; v[:, 15] = att[:, 3]; v[:, 16:19] = att[:, :3]
        idx = m.I.reshape(-1).astype(np.uint16 if n < 65536 else np.uint32)
        e = dict(n=n, c=[round(float(x), 5) for x in c], s=sc, lo=[round(float(x), 3) for x in lo], hi=[round(float(x), 3) for x in hi],
                 v=put(v.T.copy().reshape(-1)), i=put(idx))
        e['w'] = 27
        if m.joints: e['j'] = [[round(x, 4) for x in j] for j in m.joints]
        e.update(m.meta); meta[m.name] = e
    js = json.dumps(meta, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    raw = b'TOS1' + struct.pack('<I', len(js)) + js + b''.join(blobs)
    z = zlib.compress(raw, 9); open(path, 'wb').write(z)
    print(f'packed {path}: {len(models)} models, {total} tris, {len(z) // 1024} KiB')

# ------------------------------------------------------------------ preview sheet
def preview(models, path, cell=256, cols=6):
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
    sc.render.resolution_x = sc.render.resolution_y = cell; sc.render.film_transparent = False
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.55, .62, .75, 1); bg.inputs[1].default_value = .8
    ld = bpy.data.lights.new('l', 'SUN'); ld.energy = 3; lo = bpy.data.objects.new('l', ld); sc.collection.objects.link(lo); lo.rotation_euler = (.8, .2, .6)
    cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); sc.collection.objects.link(co); sc.camera = co; cd.lens = 60
    mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']
    a1 = nt.nodes.new('ShaderNodeVertexColor'); a1.layer_name = 'c'; a2 = nt.nodes.new('ShaderNodeVertexColor'); a2.layer_name = 'a'
    sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a1.outputs[0], bs.inputs['Base Color']); nt.links.new(a2.outputs[0], sp.inputs[0])
    nt.links.new(sp.outputs[0], bs.inputs['Roughness']); nt.links.new(sp.outputs[1], bs.inputs['Metallic'])
    rows = (len(models) + cols - 1) // cols; sheet = np.zeros((rows * cell, cols * cell, 4), np.float32)
    for k, m in enumerate(models):
        P = m.P[:, [0, 2, 1]].copy(); P[:, 1] *= -1
        me = bpy.data.meshes.new(m.name); me.from_pydata(P.tolist(), [], m.I.tolist()); me.update()
        c = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a = me.color_attributes.new('a', 'FLOAT_COLOR', 'POINT')
        col = m.C[:, :3] * (1 - m.C[:, 3:4]) + m.C[:, :3] * np.array([.2, .6, .7]) * m.C[:, 3:4]
        col = (col ** 2.2) * (.35 + .65 * m.AO[:, None])
        c.data.foreach_set('color', np.hstack([col, np.ones((len(P), 1))]).astype(np.float32).ravel())
        a.data.foreach_set('color', np.hstack([m.A[:, :3], np.ones((len(P), 1))]).astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        Nn = m.N[:, [0, 2, 1]].copy(); Nn[:, 1] *= -1
        try: me.normals_split_custom_set_from_vertices(Nn.tolist())
        except Exception: pass
        me.materials.append(mat); ob = bpy.data.objects.new(m.name, me); sc.collection.objects.link(ob)
        lo_, hi_ = P.min(0), P.max(0); ctr = Vector((lo_ + hi_) / 2); rad = float(np.linalg.norm(hi_ - lo_)) / 2
        d = Vector((.75, -1, .45)).normalized(); co.location = ctr + d * rad * 3.4
        co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cd.clip_start = rad * .05; cd.clip_end = rad * 20
        sc.render.filepath = '/tmp/_pv.png'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load('/tmp/_pv.png'); px = np.array(im.pixels[:], np.float32).reshape(cell, cell, 4); bpy.data.images.remove(im)
        r, cc = rows - 1 - k // cols, k % cols; sheet[r * cell:(r + 1) * cell, cc * cell:(cc + 1) * cell] = px
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    out = bpy.data.images.new('o', cols * cell, rows * cell); out.pixels.foreach_set(sheet.ravel()); out.filepath_raw = path; out.file_format = 'PNG'; out.save()

# ------------------------------------------------------------------ foliage cards
# layers 8+ are alpha-cut cards; u,v ride in the metal and emission bytes
LEAF, NEEDLE, FROND, TUFT, TWIG, BLOSSOM = 8, 9, 10, 11, 12, 13

def card(m, o, right, up, col, layer, centre=None, bend=0.0, seg=1, j=0, flip=False, shade=1.0):
    """append a card; normals point away from `centre` for soft canopy lighting"""
    o, right, up = Vector(o), Vector(right), Vector(up); n = right.cross(up).normalized()
    if not hasattr(m, 'cards'): m.cards = []
    c = hexc(col); V = []
    for jj in range(seg + 1):
        v = jj / seg
        for i in range(2):
            p = o + right * (i - .5) + up * v + n * (bend * v * v)
            nn = (p - Vector(centre)).normalized() if centre is not None else n
            nn = (nn + Vector((0, .35, 0))).normalized()
            V.append((tuple(p), tuple(nn), (1 - i) if flip else i, v))
    m.cards.append((V, c, layer, j, shade))

# ------------------------------------------------------------------ small fittings that break up an outline
def rivets(m, a, b, n, r, surf, j=None):
    a, b = Vector(a), Vector(b)
    for i in range(n): m.add(ico(r, 1), surf, p=tuple(a.lerp(b, (i + .5) / n)), j=j)

def slats(m, c, w, h, n, surf, r=(0, 0, 0), depth=.04, j=None):
    """a louvred vent in the local xy plane, facing +z"""
    mm = M(c, r)
    for i in range(n): m.add(box(w, h / n * .55, depth), surf, mm @ M((0, -h / 2 + (i + .5) * h / n, 0), (.5, 0, 0)), j=j)

def greebles(m, c, w, d, n, h, surfs, seed=1, j=None):
    """boxes and stubs scattered over a w x d patch of deck"""
    rng = random.Random(seed)
    for _ in range(n):
        x, z = c[0] + rng.uniform(-.5, .5) * w, c[2] + rng.uniform(-.5, .5) * d; s = rng.choice(surfs); k = rng.uniform(.4, 1) * h
        if rng.random() < .25: m.add(cyl(k * .5, k * 1.4, 8), s, p=(x, c[1] + k * .7, z), j=j)
        else: m.add(box(k * rng.uniform(1, 3), k, k * rng.uniform(1, 3)), s, p=(x, c[1] + k / 2, z), j=j)

def rail(m, pts, h, r, surf, posts=2.0):
    P = [Vector(p) for p in pts]; up = Vector((0, h, 0))
    for a, b in zip(P, P[1:]):
        m.add(rod(a + up, b + up, r, 4), surf); n = max(1, round((b - a).length / posts))
        for i in range(n + (1 if b is P[-1] else 0)): q = a.lerp(b, i / n); m.add(rod(q, q + up, r, 4), surf)
