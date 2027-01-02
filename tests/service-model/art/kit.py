"""Blender modelling kit for Service Model.

Parts are authored in game space (x to the figure's left, y up, z forward),
built as Blender meshes, shaped with Blender modifiers (bevel, subdivision,
boolean, solidify, displace, decimate), occluded with BVH ray casts and
exported as one compact skinned mesh per model.
"""
import bpy, bmesh, math, json, struct, zlib, os, random, sys
import numpy as np
from mathutils import Vector, Matrix, Euler, noise as mnoise
from mathutils.bvhtree import BVHTree
from contextlib import contextmanager

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.path.join(HERE, '../../../games/service-model/assets'))
WORK = os.environ.get('ART_WORK', '/tmp/sm-art')
os.makedirs(WORK, exist_ok=True)

# surface classes understood by js/gfx/shaders.js BOT_FS
K = dict(plastic=0, paint=1, metal=2, chrome=3, rubber=4, cloth=5, glow=6, lens=7, rust=8, fur=9, gilt=10, skin=11, stone=12, wood=13, satin=14, hazard=15, screen=16, leather=17, tint=18, tintm=19)

BONES = 'hips spine chest chest2 neck head clavL uaL faL handL fingL fing2L clavR uaR faR handR fingR fing2R thL shL ftL toeL thR shR ftR toeR'.split()
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 3, 12, 13, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24]
_J = [(0, .896, 0), (0, 1.016, -.002), (0, 1.169, -.009), (0, 1.322, -.02), (0, 1.522, -.012), (0, 1.588, .008)]
for s in (1, -1):
    _J += [(s * .073, 1.46, -.024), (s * .21, 1.429, -.025), (s * .496, 1.429, -.03), (s * .767, 1.429, -.026), (s * .863, 1.429, -.021), (s * .9, 1.429, -.023)]
for s in (1, -1):
    _J += [(s * .088, .896, 0), (s * .088, .497, -.003), (s * .088, .102, -.035), (s * .088, .002, .103)]
HUMAN = dict(zip(BONES, map(np.array, _J)))


def rig(wide=1.0, hip=1.0, arm=1.0, leg=1.0, torso=1.0, neck=1.0):
    """The shared humanoid rig with altered proportions."""
    J = {k: v.copy() for k, v in HUMAN.items()}
    h0 = HUMAN['hips'][1]; h = h0 * leg
    for k in BONES:
        p = HUMAN[k].copy()
        if k[:2] in ('th', 'sh', 'ft', 'to'):
            p[0] *= hip; p[1] *= leg; p[2] *= leg
        else:
            p[1] = h + (p[1] - h0) * torso
            if k == 'head': p[1] = h + (HUMAN['neck'][1] - h0) * torso + (HUMAN['head'][1] - HUMAN['neck'][1]) * neck
            if k[:2] in ('cl', 'ua', 'fa', 'ha', 'fi'):
                sx = 1 if p[0] > 0 else -1; ax = abs(p[0])
                ax = ax * wide if ax <= .21 else .21 * wide + (ax - .21) * arm
                p[0] = sx * ax
        J[k] = p
    return J


def col(c):
    if isinstance(c, str):
        c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.array(c, float)


def V(*a): return np.array(a[0] if len(a) == 1 else a, float)
def unit(v):
    v = np.asarray(v, float); n = np.linalg.norm(v); return v / n if n > 1e-12 else v


def rotm(rx=0, ry=0, rz=0):
    """Degrees, applied X then Y then Z."""
    x, y, z = np.radians([rx, ry, rz])
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def M4(R=None, t=(0, 0, 0), s=1.0):
    m = np.eye(4)
    if R is not None: m[:3, :3] = R
    m[:3, :3] = m[:3, :3] * np.asarray(s, float)
    m[:3, 3] = t
    return m


def frame(d, hint=(0, 0, 1)):
    """Rotation taking local +y onto d, local +z toward hint."""
    y = unit(d); h = V(hint)
    if abs(np.dot(y, unit(h))) > 0.98: h = V(0, 1, 0) if abs(y[1]) < 0.9 else V(1, 0, 0)
    x = unit(np.cross(y, h)); z = np.cross(x, y)
    return np.stack([x, y, z], 1)


def spline(pts, n):
    """Catmull-Rom resample of a point list."""
    P = np.asarray(pts, float)
    if len(P) < 3: return np.array([P[0] + (P[-1] - P[0]) * t for t in np.linspace(0, 1, n)])
    E = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for u in np.linspace(0, len(P) - 1, n):
        i = min(int(u), len(P) - 2); t = u - i
        a, b, c, d = E[i], E[i + 1], E[i + 2], E[i + 3]
        out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.array(out)


def superellipse(n, e=2.0, a0=0.0, a1=2 * math.pi, closed=True):
    t = np.linspace(a0, a1, n, endpoint=not closed)
    c, s = np.cos(t), np.sin(t)
    return np.stack([np.sign(c) * np.abs(c) ** (2 / e), np.sign(s) * np.abs(s) ** (2 / e)], 1)


class Geo:
    def __init__(s, v, f): s.v = np.asarray(v, float).reshape(-1, 3); s.f = [tuple(x) for x in f]
    def xf(s, m): s.v = s.v @ m[:3, :3].T + m[:3, 3]; return s
    def move(s, *t): s.v = s.v + V(*t); return s
    def rot(s, rx=0, ry=0, rz=0, about=(0, 0, 0)):
        a = V(about); s.v = (s.v - a) @ rotm(rx, ry, rz).T + a; return s
    def scale(s, *k, about=(0, 0, 0)):
        a = V(about); s.v = (s.v - a) * (V(*k) if len(k) > 1 else k[0]) + a; return s
    def warp(s, fn): s.v = np.array([fn(p.copy()) for p in s.v]); return s
    def copy(s): return Geo(s.v.copy(), list(s.f))
    def mirror(s): return Geo(s.v * [-1, 1, 1], [f[::-1] for f in s.f])
    def along(s, a, b, hint=(0, 0, 1)):
        """Place geometry built along +y from the origin so it runs from a toward b."""
        return s.xf(M4(frame(V(b) - V(a), hint), a))
    def __add__(s, o):
        n = len(s.v); return Geo(np.vstack([s.v, o.v]), s.f + [tuple(i + n for i in f) for f in o.f])


def grid(R, closed=True, cap0=False, cap1=False, flip=False):
    """R: rings x points x 3."""
    R = np.asarray(R, float); nr, npnt, _ = R.shape
    v = list(R.reshape(-1, 3)); f = []
    m = npnt if closed else npnt - 1
    for i in range(nr - 1):
        for j in range(m):
            a, b = i * npnt + j, i * npnt + (j + 1) % npnt
            f.append((a, b, b + npnt, a + npnt))
    if cap0:
        c = len(v); v.append(R[0].mean(0)); f += [(c, (j + 1) % npnt, j) for j in range(npnt)]
    if cap1:
        c = len(v); v.append(R[-1].mean(0)); o = (nr - 1) * npnt; f += [(c, o + j, o + (j + 1) % npnt) for j in range(npnt)]
    if flip: f = [q[::-1] for q in f]
    return Geo(v, f)


def loft(secs, n=16, e=2.0, caps=True, arc=None, sub=0):
    """Loft along +y. secs: (y, rx, rz[, cx, cz[, e]]) or (y, r).
    rz may be (front, back). arc=(a0,a1) in degrees, 0 = +x, 90 = +z."""
    rows = []
    for s in secs:
        y, rx = s[0], s[1]; rz = s[2] if len(s) > 2 else rx
        rf, rb = (rz if isinstance(rz, (tuple, list)) else (rz, rz))
        cx = s[3] if len(s) > 3 else 0; cz = s[4] if len(s) > 4 else 0; ee = s[5] if len(s) > 5 else e
        rows.append((y, rx, rf, rb, cx, cz, ee))
    rows = np.array(rows, float)
    if sub: rows = spline(rows, (len(rows) - 1) * sub + 1)
    closed = arc is None
    a0, a1 = (0, 2 * math.pi) if closed else (math.radians(arc[0]), math.radians(arc[1]))
    R = []
    for y, rx, rf, rb, cx, cz, ee in rows:
        q = superellipse(n, ee, a0, a1, closed)
        z = np.where(q[:, 1] > 0, q[:, 1] * rf, q[:, 1] * rb)
        R.append(np.stack([cx + q[:, 0] * max(rx, 1e-4), np.full(n, y), cz + z], 1))
    up = rows[-1, 0] >= rows[0, 0]
    return grid(R, closed, caps and closed, caps and closed, flip=up)


def lathe(prof, n=20, caps=False, arc=None):
    """prof: (r, y) bottom to top."""
    return loft([(y, r, r) for r, y in prof], n=n, caps=caps, arc=arc)


def cyl(r, h, n=16, r1=None, b=0.0, y0=0.0):
    r1 = r if r1 is None else r1
    if b > 0:
        return loft([(y0, r - b), (y0 + b, r), (y0 + h - b, r1), (y0 + h, r1 - b)], n=n)
    return loft([(y0, r), (y0 + h, r1)], n=n)


def rod(a, b, r, r1=None, n=10, bev=0.0):
    a, b = V(a), V(b); L = np.linalg.norm(b - a)
    return cyl(r, L, n, r1, bev).along(a, b)


def ball(r, n=16, m=10, s=(1, 1, 1), c=(0, 0, 0), lat=(-90, 90)):
    t = np.radians(np.linspace(lat[0], lat[1], m + 1))
    g = loft([(math.sin(a) * r, max(math.cos(a) * r, r * 0.01)) for a in t], n=n, caps=lat != (-90, 90))
    return g.scale(*s).move(*c)


def torus(R, r, n=24, m=8, arc=360):
    t = np.linspace(0, math.radians(arc), n + 1); u = np.linspace(0, 2 * math.pi, m, endpoint=False)
    rings = [[((R + r * math.cos(b)) * math.cos(a), r * math.sin(b), (R + r * math.cos(b)) * math.sin(a)) for b in u] for a in t]
    return grid(rings, True, arc < 360, arc < 360)


def tube(pts, r, n=8, r1=None, sub=0, caps=True, e=2.0, flat=1.0, hint=(0, 0, 1)):
    P = np.asarray(pts, float)
    if sub: P = spline(P, (len(P) - 1) * sub + 1)
    r1 = r if r1 is None else r1
    q = superellipse(n, e)
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    F = frame(T[0], hint); x = F[:, 0]
    R = []
    for i, p in enumerate(P):
        x = unit(x - T[i] * np.dot(x, T[i])); z = np.cross(x, T[i])
        rr = r(i / (len(P) - 1)) if callable(r) else r + (r1 - r) * i / (len(P) - 1)
        R.append(p + q[:, :1] * x * rr + q[:, 1:] * z * rr * flat)
    return grid(R, True, caps, caps, flip=True)


def box(sx, sy, sz, c=(0, 0, 0), b=0.0, seg=2, taper=None):
    """Box of full size (sx,sy,sz) with bevelled edges. taper=(kx,kz) scales the top."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
        if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z *= taper[1]
    if b > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(b, min(sx, sy, sz) * 0.49), segments=seg, profile=0.5, affect='EDGES')
    g = from_bm(bm); bm.free()
    return g.move(*c)


def rbox(sx, sy, sz, r, c=(0, 0, 0), n=3):
    """Softly rounded box built from a subdivided grid."""
    h = V(sx, sy, sz) / 2; r = min(r, h.min() * 0.98)
    def axis(k):
        inner = h[k] - r
        ts = [math.tan(math.radians(45 * i / n)) * r for i in range(n + 1)]
        return np.array([-inner - t for t in ts[::-1]] + [inner + t for t in ts])
    A = [axis(k) for k in range(3)]
    bm = bmesh.new()
    for k in range(3):
        u, w = (k + 1) % 3, (k + 2) % 3
        for sg in (-1, 1):
            G = []
            for a in A[u]:
                row = []
                for bb in A[w]:
                    p = np.zeros(3); p[k] = sg * h[k]; p[u] = a; p[w] = bb
                    q = np.clip(p, -(h - r), h - r); d = p - q
                    row.append(bm.verts.new(q + unit(d) * r))
                G.append(row)
            for i in range(len(G) - 1):
                for j in range(len(G[0]) - 1):
                    f = (G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1])
                    bm.faces.new(f if sg > 0 else f[::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    g = from_bm(bm); bm.free()
    return g.move(*c)


def prism(pts, d, b=0.0, seg=2, z0=None):
    """Extrude an xy polygon along z, centred unless z0 is given."""
    z0 = -d / 2 if z0 is None else z0
    bm = bmesh.new()
    vs = [bm.verts.new((p[0], p[1], z0)) for p in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, d))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if b > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(b, d * 0.45), segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    g = from_bm(bm); bm.free()
    return g


def rrect(w, h, r, n=4):
    pts = []
    for cx, cy, a in ((w / 2 - r, -h / 2 + r, -90), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180)):
        for i in range(n + 1):
            t = math.radians(a + 90 * i / n); pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return pts


def ngon(r, n, a=0): return [(r * math.cos(math.radians(a) + 2 * math.pi * i / n), r * math.sin(math.radians(a) + 2 * math.pi * i / n)) for i in range(n)]


def from_bm(bm):
    bm.verts.index_update()
    return Geo([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])


def to_bm(g):
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in g.v]
    for f in g.f:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    return bm


def to_obj(g, name='p'):
    me = bpy.data.meshes.new(name); me.from_pydata(g.v.tolist(), [], g.f); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def from_obj(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh()
    g = Geo([v.co[:] for v in me.vertices], [p.vertices[:] for p in me.polygons]); e.to_mesh_clear()
    return g


def drop(o):
    me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)


def mod(g, *mods, weld=1e-5):
    """Run Blender modifiers: ('sub', n) ('solid', t) ('bevel', w, seg) ('dec', ratio) ('disp', strength, scale) ('cut', geo) ('union', geo) ('isect', geo) ('smooth', it)."""
    bm = to_bm(g)
    if weld: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    g = from_bm(bm); bm.free()
    o = to_obj(g); tmp = []
    for m in mods:
        k = m[0]
        if k == 'sub':
            d = o.modifiers.new('s', 'SUBSURF'); d.levels = m[1]; d.render_levels = m[1]
        elif k == 'solid':
            d = o.modifiers.new('s', 'SOLIDIFY'); d.thickness = m[1]; d.offset = m[2] if len(m) > 2 else -1; d.use_even_offset = False
        elif k == 'bevel':
            d = o.modifiers.new('b', 'BEVEL'); d.width = m[1]; d.segments = m[2] if len(m) > 2 else 2; d.limit_method = 'ANGLE'; d.angle_limit = math.radians(m[3] if len(m) > 3 else 40)
        elif k == 'dec':
            d = o.modifiers.new('d', 'DECIMATE'); d.ratio = m[1]
        elif k == 'smooth':
            d = o.modifiers.new('m', 'SMOOTH'); d.iterations = m[1]; d.factor = 0.5
        elif k == 'disp':
            t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = m[2]
            d = o.modifiers.new('n', 'DISPLACE'); d.texture = t; d.strength = m[1]; d.texture_coords = 'LOCAL'
        elif k in ('cut', 'union', 'isect'):
            c = to_obj(m[1], 'c'); tmp.append(c)
            d = o.modifiers.new('c', 'BOOLEAN'); d.object = c; d.operation = dict(cut='DIFFERENCE', union='UNION', isect='INTERSECT')[k]; d.solver = 'EXACT'
    r = from_obj(o); drop(o)
    for c in tmp: drop(c)
    return r


def text(s, size, depth=0.002, align='CENTER', spacing=1.0, bold=0.0, res=2):
    """Raised lettering in the xy plane, facing +z."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth / 2
    cu.align_x = align; cu.align_y = 'CENTER'; cu.resolution_u = res; cu.space_character = spacing; cu.offset = bold
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh()
    g = Geo([v.co[:] for v in me.vertices], [p.vertices[:] for p in me.polygons]); e.to_mesh_clear()
    bpy.data.objects.remove(o); bpy.data.curves.remove(cu)
    return g


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


class Model:
    def __init__(s, name, J=None, bones=None, par=None):
        s.name = name
        if bones is None:
            s.bones = list(BONES) if J is not None else ['root']; s.par = list(PAR) if J is not None else [-1]
            s.J = dict(J) if J is not None else {'root': V(0, 0, 0)}
        else:
            s.bones = list(bones); s.par = list(par); s.J = {k: V(v) for k, v in J.items()}
        s.human = s.bones[:26] == BONES
        s.parts = []; s.stack = [np.eye(4)]; s.bone = s.bones[0]; s.mat = (col('#888888'), K['paint'], 0.5); s.extra = {}
        s.group = 0

    def addbone(s, name, parent, pos):
        s.bones.append(name); s.par.append(s.bones.index(parent) if parent else -1); s.J[name] = V(pos); return name

    @contextmanager
    def on(s, bone):
        old = s.bone; s.bone = bone
        try: yield
        finally: s.bone = old

    @contextmanager
    def at(s, t=(0, 0, 0), r=(0, 0, 0), sc=1.0, m=None):
        M = m if m is not None else M4(rotm(*r), t, sc)
        s.stack.append(s.stack[-1] @ M)
        try: yield
        finally: s.stack.pop()

    def use(s, c, k='paint', wear=0.5):
        s.mat = (col(c), K[k] if isinstance(k, str) else k, wear); return s

    def add(s, g, c=None, k=None, wear=None, bone=None, sharp=40, skin=None, both=False, two=False, paint=None, grp=None):
        """Add geometry. skin(p)->(b0,b1,w0) for soft parts. both mirrors across x (L<->R)."""
        cc, kk, ww = s.mat
        if c is not None: cc = col(c)
        if k is not None: kk = K[k] if isinstance(k, str) else k
        if wear is not None: ww = wear
        g = g.copy().xf(s.stack[-1])
        if np.linalg.det(s.stack[-1][:3, :3]) < 0: g.f = [f[::-1] for f in g.f]
        b = bone or s.bone
        part = dict(g=g, c=cc, k=kk, w=ww, b=b, sharp=sharp, skin=skin, two=two, paint=paint, grp=s.group if grp is None else grp)
        s.parts.append(part)
        if both:
            q = dict(part); q['g'] = g.mirror()
            if isinstance(b, str) and b.endswith('L') and b[:-1] + 'R' in s.J: q['b'] = b[:-1] + 'R'
            if skin: q['skin'] = (lambda f: lambda p: _swap(f(p * [-1, 1, 1])))(skin)
            s.parts.append(q)
        return g

    # ------------------------------------------------------------------ export
    def build(s, ao_dist=0.25, rays=24, lod=0.3, ground=False):
        prepped = []
        for p in s.parts:
            bm = to_bm(p['g'])
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
            bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            bm.normal_update(); bm.verts.index_update(); bm.faces.index_update()
            if not bm.faces: bm.free(); continue
            v = np.array([q.co[:] for q in bm.verts]); f = np.array([[q.index for q in t.verts] for t in bm.faces])
            curv = np.zeros(len(v)); cnt = np.zeros(len(v))
            for e in bm.edges:
                if len(e.link_faces) == 2:
                    a = e.calc_face_angle_signed(0)
                    for q in e.verts: curv[q.index] += a; cnt[q.index] += 1
            curv = np.clip(curv / np.maximum(cnt, 1) * 3, -1, 1)
            prepped.append((p, v, f, curv)); bm.free()

        def tree(grp):  # optional groups never shade the body beneath them
            allv, allf, off = [], [], 0
            for p, v, f, _ in prepped:
                if p['grp'] in (0, grp): allv.append(v); allf.append(f + off); off += len(v)
            AV = np.vstack(allv); AF = np.vstack(allf)
            if ground:
                n0 = len(AV); ext = np.abs(AV).max() * 2 + 1
                AV = np.vstack([AV, [[-ext, -0.001, -ext], [ext, -0.001, -ext], [ext, -0.001, ext], [-ext, -0.001, ext]]])
                AF = np.vstack([AF, [[n0, n0 + 1, n0 + 2], [n0, n0 + 2, n0 + 3]]])
            return BVHTree.FromPolygons(AV.tolist(), AF.tolist())
        trees = {}
        # fixed cosine-weighted hemisphere
        i = np.arange(rays) + 0.5; rr = np.sqrt(i / rays); th = i * 2.39996
        H = np.stack([rr * np.cos(th), rr * np.sin(th), np.sqrt(1 - rr * rr)], 1)

        out = dict(p=[], n=[], c=[], ao=[], cv=[], k=[], w=[], j=[], g=[], t=[])
        base = 0
        bi = {b: i for i, b in enumerate(s.bones)}
        for p, v, f, curv in prepped:
            if p['grp'] not in trees: trees[p['grp']] = tree(p['grp'])
            bvh = trees[p['grp']]
            fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
            area = np.linalg.norm(fn, axis=1); keep = area > 1e-12
            f, fn, area = f[keep], fn[keep], area[keep]
            if not len(f): continue
            fn = fn / area[:, None]
            vn = np.zeros_like(v)
            for c in range(3): np.add.at(vn, f[:, c], fn * area[:, None])
            vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
            # per-vertex occlusion
            ao = np.ones(len(v))
            if rays and p['k'] != K['glow']:
                eps = ao_dist * 0.01
                for q in range(len(v)):
                    n = vn[q]; t = unit(np.cross(n, (0.3, 0.9, 0.2) if abs(n[1]) < 0.9 else (1, 0.1, 0.2))); b = np.cross(n, t)
                    D = H[:, :1] * t + H[:, 1:2] * b + H[:, 2:] * n
                    o = Vector(v[q] + n * eps); occ = 0.0
                    for d in D:
                        h = bvh.ray_cast(o, Vector(d), ao_dist)
                        if h[0] is not None: occ += 1 - (h[3] / ao_dist) ** 1.5
                    ao[q] = 1 - occ / rays
            # split normals at sharp edges
            cs = math.cos(math.radians(p['sharp']))
            adj = [[] for _ in v]
            for ti, t in enumerate(f):
                for q in t: adj[q].append(ti)
            remap = {}; verts = []; tris = np.zeros_like(f)
            for ti, t in enumerate(f):
                for c in range(3):
                    q = t[c]; nb = adj[q]
                    nbs = fn[nb]; m = nbs @ fn[ti] > cs
                    n = (nbs[m] * area[nb][m][:, None]).sum(0); n /= np.linalg.norm(n) + 1e-12
                    key = (q, int(round(n[0] * 20)), int(round(n[1] * 20)), int(round(n[2] * 20)))
                    idx = remap.get(key)
                    if idx is None: idx = remap[key] = len(verts); verts.append((q, n))
                    tris[ti, c] = idx
            qi = np.array([a for a, _ in verts]); N = np.array([b for _, b in verts])
            P = v[qi]
            C = np.tile(p['c'], (len(P), 1)); KK = np.full(len(P), p['k'])
            if p['paint']:
                for ii, pp in enumerate(P):
                    r = p['paint'](pp, N[ii])
                    if r is not None:
                        if isinstance(r, tuple) and len(r) == 2 and isinstance(r[1], str): C[ii] = col(r[0]); KK[ii] = K[r[1]]
                        else: C[ii] = col(r)
            if p['skin']:
                Jw = np.array([(bi[a], bi[b], w) for a, b, w in (p['skin'](pp) for pp in P)])
            else:
                Jw = np.tile([bi[p['b']], bi[p['b']], 1.0], (len(P), 1))
            out['p'].append(P); out['n'].append(N); out['c'].append(C); out['ao'].append(ao[qi]); out['cv'].append(curv[qi])
            out['k'].append(KK); out['w'].append(np.full(len(P), p['w'])); out['j'].append(Jw); out['g'].append(np.full(len(P), p['grp']))
            out['t'].append((tris + base, p['two'], p['grp'])); base += len(P)
        R = {k: np.concatenate(v) for k, v in out.items() if k != 't'}
        R['t'] = out['t']
        s.R = R
        return R

    def export(s, path=None, lod=0.25, **kw):
        R = s.build(**kw)
        path = path or os.path.join(ASSETS, 'bot', s.name + '.bin')
        P = R['p']; sc = float(np.ceil(np.abs(P).max() * 10) / 10 + 0.1)
        groups = sorted(set(g for _, _, g in R['t']))
        ranges, idx, n = [], [], 0
        for g in groups:
            for two in (False, True):
                T = [t for t, tw, gg in R['t'] if gg == g and tw == two]
                T = np.concatenate(T) if T else np.zeros((0, 3), int)
                L = simplify(P, T, lod) if lod and len(T) > 200 else T
                ranges.append([g, int(two), n, len(T) * 3, n + len(T) * 3, len(L) * 3])
                idx += [T.ravel(), L.ravel()]; n += (len(T) + len(L)) * 3
        idx = np.concatenate(idx)
        assert len(P) < 65536, (s.name, len(P))
        dt = np.dtype([('p', '<i2', 3), ('k', 'u1'), ('w', 'u1'), ('n', 'i1', 4), ('c', 'u1', 4), ('j', 'u1', 4)])
        v = np.zeros(len(P), dt)
        v['p'] = np.round(P / sc * 32767); v['k'] = R['k']; v['w'] = np.round(np.clip(R['w'], 0, 1) * 255)
        v['n'][:, :3] = np.round(R['n'] * 127); v['n'][:, 3] = np.round(R['cv'] * 127)
        v['c'][:, :3] = np.round(np.clip(R['c'], 0, 1) * 255); v['c'][:, 3] = np.round(np.clip(R['ao'], 0, 1) * 255)
        v['j'][:, :2] = R['j'][:, :2]; v['j'][:, 2] = np.round(np.clip(R['j'][:, 2], 0, 1) * 255); v['j'][:, 3] = R['g']
        vb = v.tobytes(); ib = idx.astype('<u2').tobytes()
        meta = dict(sc=sc, n=len(P), v=[0, len(vb)], i=[len(vb), len(idx)], r=ranges, bones=s.bones, par=s.par,
                    J=[round(float(x), 4) for b in s.bones for x in s.J[b]], human=s.human,
                    lo=[round(float(x), 3) for x in P.min(0)], hi=[round(float(x), 3) for x in P.max(0)], **s.extra)
        h = json.dumps(meta, separators=(',', ':')).encode()
        while len(h) % 4: h += b' '
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = zlib.compress(b'TLD1' + struct.pack('<I', len(h)) + h + vb + ib, 9)
        open(path, 'wb').write(data)
        print(f'EXPORTED {s.name}: {sum(r[3] for r in ranges)//3} tris, {sum(r[5] for r in ranges)//3} lod, {len(P)} verts, {len(data)//1024} KB', flush=True)
        return meta


def _swap(r):
    f = lambda b: b[:-1] + 'R' if b.endswith('L') else b
    return (f(r[0]), f(r[1]), r[2])


def simplify(P, T, ratio):
    """Decimate with Blender and map the survivors back onto original vertices."""
    from mathutils.kdtree import KDTree
    used, inv = np.unique(T, return_inverse=True)
    g = Geo(P[used], inv.reshape(-1, 3).tolist())
    r = mod(g, ('dec', ratio), weld=1e-4)
    kd = KDTree(len(used))
    for i, u in enumerate(used): kd.insert(P[u], i)
    kd.balance()
    # candidates per position so the right side of a hard edge is chosen
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    vn = np.zeros((len(used), 3))
    for c in range(3): np.add.at(vn, inv.reshape(-1, 3)[:, c], fn)
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
    out = []
    cache = {}
    for f in r.f:
        for i in range(1, len(f) - 1):
            tri = (f[0], f[i], f[i + 1]); a, b, c = r.v[list(tri)]
            n = unit(np.cross(b - a, c - a)); t = []
            for q in tri:
                if q not in cache:
                    co, j, d = kd.find(r.v[q]); cache[q] = [x[1] for x in kd.find_range(co, 1e-4)] or [j]
                cand = cache[q]
                t.append(used[max(cand, key=lambda j: vn[j] @ n)] if len(cand) > 1 else used[cand[0]])
            if len(set(t)) == 3: out.append(t)
    return np.array(out, int).reshape(-1, 3)


def blend(a, b, p0, p1):
    """Soft skin: weight slides from bone a at p0 to bone b at p1."""
    p0, p1 = V(p0), V(p1); d = p1 - p0; L = d @ d
    def f(p):
        t = float(np.clip((p - p0) @ d / L, 0, 1)); t = t * t * (3 - 2 * t)
        return (a, b, 1 - t)
    return f


def chain(J, names):
    """Soft skin along a vertical chain of bones."""
    ys = [J[n][1] for n in names]
    def f(p):
        y = p[1]
        for i in range(len(names) - 1):
            mid = ys[i + 1]; w = (ys[i + 1] - ys[i]) * 0.35
            if y < mid - w: return (names[i], names[i], 1.0)
            if y < mid + w:
                t = (y - (mid - w)) / (2 * w); return (names[i], names[i + 1], 1 - t)
        return (names[-1], names[-1], 1.0)
    return f
