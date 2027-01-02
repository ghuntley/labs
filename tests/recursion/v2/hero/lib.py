"""Small modelling kit for the hero props. Coordinates are the game's: metres, +y up, +z forward."""
import bpy, bmesh, math, random
from math import sin, cos, pi, tau, sqrt
from mathutils import Vector, Matrix

V = Vector


def B(p):
    return (p[0], -p[2], p[1])


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


MATS = {}


def mat(name, color, rough=0.5, metal=0.0, emit=0.0, coat=0.0, sheen=0.0, grain=0.0, scale=400.0, vary=0.0):
    """Principled material. `grain` adds fine bump and `vary` breaks up roughness, for previews and baking."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    c = lin(color)
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.08
    b.inputs['Sheen Weight'].default_value = sheen
    if emit:
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = emit
    m['pbr'] = [*c, rough, metal, emit]
    if grain or vary:
        tc = nt.nodes.new('ShaderNodeTexCoord')
        if grain:
            n = nt.nodes.new('ShaderNodeTexVoronoi')
            n.inputs['Scale'].default_value = scale
            nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
            bp = nt.nodes.new('ShaderNodeBump')
            bp.inputs['Strength'].default_value = grain
            bp.inputs['Distance'].default_value = 0.002
            nt.links.new(n.outputs['Distance'], bp.inputs['Height'])
            nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
        if vary:
            n = nt.nodes.new('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value = 9
            n.inputs['Detail'].default_value = 8
            nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
            r = nt.nodes.new('ShaderNodeMapRange')
            r.inputs['From Min'].default_value = 0.35
            r.inputs['From Max'].default_value = 0.65
            r.inputs['To Min'].default_value = max(0.02, rough - vary)
            r.inputs['To Max'].default_value = min(1, rough + vary)
            nt.links.new(n.outputs['Fac'], r.inputs['Value'])
            nt.links.new(r.outputs['Result'], b.inputs['Roughness'])
    MATS[name] = m
    return m


class Part:
    """Collects geometry for one object, with a material per face."""

    def __init__(self, name):
        self.name, self.v, self.f, self.mi, self.mats, self.M = name, [], [], [], [], Matrix.Identity(4)
        self.stack = []
        self.cur = 0
        self.smooth = []

    def use(self, m):
        if m not in self.mats:
            self.mats.append(m)
        self.cur = self.mats.index(m)
        return self

    def push(self, M):
        self.stack.append(self.M)
        self.M = self.M @ M
        return self

    def pop(self):
        self.M = self.stack.pop()
        return self

    def add(self, verts, faces, smooth=True):
        o = len(self.v)
        self.v += [self.M @ V(p) for p in verts]
        self.f += [[o + i for i in f] for f in faces]
        self.mi += [self.cur] * len(faces)
        self.smooth += [smooth] * len(faces)
        return self

    def grid(self, P, close_u=False, close_v=False, cap0=False, cap1=False, smooth=True, flip=False):
        """P[i][j] rows of points."""
        n, m = len(P), len(P[0])
        verts = [p for r in P for p in r]
        F = []
        for i in range(n if close_v else n - 1):
            for j in range(m if close_u else m - 1):
                a, b, c, d = i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j
                F.append([a, d, c, b] if flip else [a, b, c, d])
        if cap0:
            F.append(list(range(m))[::-1] if not flip else list(range(m)))
        if cap1:
            F.append(list(range((n - 1) * m, n * m)) if not flip else list(range((n - 1) * m, n * m))[::-1])
        return self.add(verts, F, smooth)

    def lathe(self, prof, n=48, at=(0, 0, 0), sx=1, sz=1, a0=0, a1=tau, cap=True):
        full = abs(a1 - a0 - tau) < 1e-6
        k = n if full else n + 1
        P = [[(at[0] + r * sx * cos(a0 + (a1 - a0) * j / n), at[1] + y, at[2] + r * sz * sin(a0 + (a1 - a0) * j / n)) for j in range(k)] for r, y in prof]
        return self.grid(P, close_u=full, cap0=cap and full and prof[0][0] > 1e-5, cap1=cap and full and prof[-1][0] > 1e-5, flip=True)

    def tube(self, path, r, n=10, cap=True, closed=False):
        path = [V(p) for p in path]
        fr = frames(path, closed)
        P = []
        for i, (p, (t, u, w)) in enumerate(zip(path, fr)):
            rr = r(i / max(1, len(path) - 1)) if callable(r) else r
            ru, rw = rr if isinstance(rr, tuple) else (rr, rr)
            P.append([p + u * (cos(tau * j / n) * ru) + w * (sin(tau * j / n) * rw) for j in range(n)])
        return self.grid(P, close_u=True, close_v=closed, cap0=cap and not closed, cap1=cap and not closed)

    def rod(self, a, b, r, n=12, r2=None):
        r2 = r if r2 is None else r2
        return self.tube([a, b], lambda t: r + (r2 - r) * t, n)

    def ball(self, c, r, n=16, s=(1, 1, 1)):
        P = []
        for i in range(n // 2 + 1):
            b = pi * i / (n // 2)
            rr = max(1e-4, sin(b))
            P.append([(c[0] + r * s[0] * rr * cos(tau * j / n), c[1] - r * s[1] * cos(b), c[2] + r * s[2] * rr * sin(tau * j / n)) for j in range(n)])
        return self.grid(P, close_u=True, flip=True)

    def torus(self, c, R, r, n=48, m=8, a0=0, a1=tau, s=(1, 1)):
        full = abs(a1 - a0 - tau) < 1e-6
        k = n if full else n + 1
        path = [(c[0] + R * s[0] * cos(a0 + (a1 - a0) * i / n), c[1], c[2] + R * s[1] * sin(a0 + (a1 - a0) * i / n)) for i in range(k)]
        return self.tube(path, r, m, closed=full)

    def box(self, c, size, bev=0.0, seg=2, R=None):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = V((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if bev > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, min(size) * 0.49), segments=seg, profile=0.5, affect='EDGES')
        bm.verts.index_update()
        M = (R or Matrix.Identity(3))
        verts = [M @ v.co + V(c) for v in bm.verts]
        faces = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        return self.add(verts, faces, bev > 0)

    def build(self, angle=50, subsurf=0, solid=0, bevel=0, parent=None):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([B(p) for p in self.v], [], self.f)
        for m in self.mats:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', self.mi)
        me.polygons.foreach_set('use_smooth', self.smooth)
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        me.set_sharp_from_angle(angle=math.radians(angle))
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        if solid:
            s = o.modifiers.new('solid', 'SOLIDIFY')
            s.thickness, s.offset, s.use_even_offset = solid, -1, True
        if bevel:
            b = o.modifiers.new('bevel', 'BEVEL')
            b.width, b.segments, b.limit_method, b.angle_limit = bevel, 3, 'ANGLE', math.radians(40)
        if subsurf:
            s = o.modifiers.new('subsurf', 'SUBSURF')
            s.levels = s.render_levels = subsurf
        if parent:
            o.parent = parent
        return o


def frames(path, closed=False):
    n = len(path)
    T = []
    for i in range(n):
        a = path[(i - 1) % n] if closed or i else path[i]
        b = path[(i + 1) % n] if closed or i < n - 1 else path[i]
        T.append((b - a).normalized())
    up = V((0, 1, 0)) if abs(T[0].y) < 0.9 else V((1, 0, 0))
    u = T[0].cross(up).normalized()
    out = []
    for t in T:
        u = (u - t * u.dot(t)).normalized()
        out.append((t, u.copy(), t.cross(u)))
    return out


def spline(pts, n=32):
    """Catmull-Rom through points of any dimension."""
    P = [list(p) for p in pts]
    P = [[2 * a - b for a, b in zip(P[0], P[1])]] + P + [[2 * a - b for a, b in zip(P[-1], P[-2])]]
    out, k = [], len(P) - 3
    for s in range(n + 1):
        x = s / n * k
        i = min(k - 1, int(x))
        t = x - i
        a, b, c, d = P[i:i + 4]
        out.append([0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - w) * t * t + (3 * q - p - 3 * r + w) * t ** 3) for p, q, r, w in zip(a, b, c, d)])
    return out


def sup(a, e=3.0):
    """Superellipse point."""
    c, s = cos(a), sin(a)
    return math.copysign(abs(c) ** (2 / e), c), math.copysign(abs(s) ** (2 / e), s)


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def socket(name, p, parent=None):
    o = bpy.data.objects.new('socket_' + name, None)
    o.empty_display_size = 0.1
    o.location = B(p)
    bpy.context.scene.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


def root(name):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    return o
