"""Modelling helpers for the afternoon and homecoming kits. Coordinates are game space: Y up, +Z front."""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, noise, Euler

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import hgb

TAU = math.tau
PI = math.pi


def S(name, tag='', **kw):
    return hgb.surface(name, tag, **kw)


class Model:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []
        self.stack = [Matrix.Identity(4)]
        self.uvmode = {}
        self.fixed = {}

    # ---- transforms
    def push(self, x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
        sc = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
        m = Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4() @ sc
        self.stack.append(self.stack[-1] @ m)
        return self

    def pop(self):
        self.stack.pop()

    def __enter__(self): return self
    def __exit__(self, *a): self.pop()

    def _mi(self, mat):
        if isinstance(mat, str): mat = S(mat)
        if mat not in self.mats: self.mats.append(mat)
        return self.mats.index(mat)

    def _merge(self, t, mat, smooth=False, angle=40):
        bmesh.ops.transform(t, matrix=self.stack[-1], verts=t.verts)
        if self.stack[-1].determinant() < 0: bmesh.ops.reverse_faces(t, faces=t.faces)
        t.normal_update()
        mi = self._mi(mat)
        vm = {v: self.bm.verts.new(v.co) for v in t.verts}
        lim = math.radians(angle)
        em = {}
        for f in t.faces:
            try: nf = self.bm.faces.new([vm[v] for v in f.verts])
            except ValueError: continue
            nf.material_index = mi; nf.smooth = smooth or f.smooth
        if smooth:
            for e in t.edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim:
                    ne = self.bm.edges.get((vm[e.verts[0]], vm[e.verts[1]]))
                    if ne: ne.smooth = False
        t.free()
        return self

    # ---- primitives
    def box(self, mat, x, y, z, w, h, d, b=0.01, seg=1, ry=0, rx=0, rz=0, taper=None):
        """Box standing on y."""
        t = bmesh.new(); bmesh.ops.create_cube(t, size=1)
        for v in t.verts:
            k = 1 if taper is None or v.co.y < 0 else taper
            v.co = Vector((v.co.x * w * k, v.co.y * h, v.co.z * d * k))
        b = min(b, w * .45, h * .45, d * .45)
        if b > 0:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=b, segments=seg, profile=0.5, affect='EDGES')
        bmesh.ops.transform(t, matrix=Matrix.Translation((x, y + h / 2, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4(), verts=t.verts)
        return self._merge(t, mat, smooth=seg > 1, angle=60)

    def cushion(self, mat, x, y, z, w, h, d, puff=0.15, n=4, ry=0, rx=0, rz=0, r=0.35):
        """Soft rounded block."""
        t = bmesh.new(); bmesh.ops.create_cube(t, size=2)
        bmesh.ops.subdivide_edges(t, edges=list(t.edges), cuts=n, use_grid_fill=True)
        half = Vector((w / 2, h / 2, d / 2)); rad = min(half) * (0.4 + r)
        for v in t.verts:
            c = v.co.copy()
            # spread grid toward the edges
            c = Vector([math.copysign(math.sin(abs(a) * PI / 2), a) for a in c])
            p = Vector((c.x * half.x, c.y * half.y, c.z * half.z))
            inner = Vector([max(-half[i] + rad, min(half[i] - rad, p[i])) for i in range(3)])
            o = p - inner
            if o.length > 1e-6: p = inner + o.normalized() * rad
            for i in range(3):
                j, k = (i + 1) % 3, (i + 2) % 3
                p[i] += c[i] * puff * half[i] * max(0, 1 - c[j] ** 2) * max(0, 1 - c[k] ** 2)
            v.co = p
        bmesh.ops.transform(t, matrix=Matrix.Translation((x, y + h / 2, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4(), verts=t.verts)
        return self._merge(t, mat, smooth=True, angle=80)

    def lathe(self, mat, prof, x=0, y=0, z=0, seg=20, a0=0, a1=TAU, flutes=0, depth=0.0, sx=1, sz=1, rx=0, rz=0, ry=0, angle=50):
        t = bmesh.new(); full = abs(a1 - a0 - TAU) < 1e-4
        n = seg if full else seg + 1; rings = []
        for i, pr in enumerate(prof):
            r, h = pr[0], pr[1]; fl = pr[2] if len(pr) > 2 else (1 if flutes else 0)
            if r < 1e-5: rings.append([t.verts.new((0, h, 0))]); continue
            ring = []
            for j in range(n):
                a = a0 + (a1 - a0) * j / seg
                rr = r * (1 - depth * fl * (0.5 + 0.5 * math.cos(a * flutes))) if flutes else r
                ring.append(t.verts.new((math.sin(a) * rr * sx, h, math.cos(a) * rr * sz)))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for j in range(seg):
                k = (j + 1) % n
                if len(A) == 1 and len(B) == 1: continue
                if len(A) == 1: t.faces.new((A[0], B[k], B[j]))
                elif len(B) == 1: t.faces.new((A[j], A[k], B[0]))
                else: t.faces.new((A[j], A[k], B[k], B[j]))
        bmesh.ops.transform(t, matrix=Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4(), verts=t.verts)
        return self._merge(t, mat, smooth=True, angle=angle)

    def cyl(self, mat, x, y, z, r, h, seg=16, rt=None, **kw):
        rt = r if rt is None else rt
        return self.lathe(mat, [(0, 0), (r, 0), (rt, h), (0, h)], x, y, z, seg=seg, **kw)

    def ball(self, mat, x, y, z, r, s=(1, 1, 1), sub=2, **kw):
        t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=sub, radius=r)
        for v in t.verts: v.co = Vector((v.co.x * s[0] + x, v.co.y * s[1] + y, v.co.z * s[2] + z))
        return self._merge(t, mat, smooth=True, angle=180)

    def tube(self, mat, pts, r, seg=8, caps=True, radii=None):
        pts = [Vector(p) for p in pts]; t = bmesh.new(); rings = []
        d0 = (pts[1] - pts[0]).normalized()
        up = Vector((0, 1, 0)) if abs(d0.y) < .9 else Vector((1, 0, 0))
        nrm = d0.cross(up).normalized()
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            nrm = (nrm - d * nrm.dot(d)).normalized(); bn = d.cross(nrm)
            rr = radii[i] if radii else r
            rings.append([t.verts.new(p + (nrm * math.cos(TAU * j / seg) + bn * math.sin(TAU * j / seg)) * rr) for j in range(seg)])
        for A, B in zip(rings, rings[1:]):
            for j in range(seg): t.faces.new((A[j], A[(j + 1) % seg], B[(j + 1) % seg], B[j]))
        if caps: t.faces.new(rings[0][::-1]); t.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._merge(t, mat, smooth=True, angle=60)

    def prism(self, mat, pts, y, h, b=0.0, x=0, z=0, seg=1):
        """Extrude an (x, z) outline upward."""
        t = bmesh.new()
        lo = [t.verts.new((px + x, y, pz + z)) for px, pz in pts]; hi = [t.verts.new((px + x, y + h, pz + z)) for px, pz in pts]
        t.faces.new(lo); t.faces.new(hi)
        for i in range(len(pts)):
            j = (i + 1) % len(pts); t.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        if b > 0:
            es = [e for e in t.edges if e.calc_face_angle(0) > 0.6]
            bmesh.ops.bevel(t, geom=es, offset=b, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        return self._merge(t, mat, smooth=True, angle=40)

    def slab(self, mat, pts, z, d, b=0.0, x=0, y=0):
        """Extrude an (x, y) outline along z, centred."""
        with self.push(x, y, z + d / 2, rx=-PI / 2):
            return self.prism(mat, pts, 0, d, b)

    def sweep(self, mat, path, prof, closed=False, caps=True):
        """Sweep a (side, up) profile along an (x, y, z) path."""
        P = [Vector(p) for p in path]; n = len(P); t = bmesh.new(); rings = []
        for i, p in enumerate(P):
            a = P[(i - 1) % n] if closed or i > 0 else p; b = P[(i + 1) % n] if closed or i < n - 1 else p
            d = (b - a); d.y = 0; d.normalize(); s = Vector((-d.z, 0, d.x))
            rings.append([t.verts.new(p + s * u + Vector((0, v, 0))) for u, v in prof])
        m = len(prof)
        for i in range(n if closed else n - 1):
            A, B = rings[i], rings[(i + 1) % n]
            for j in range(m): t.faces.new((A[j], A[(j + 1) % m], B[(j + 1) % m], B[j]))
        if caps and not closed: t.faces.new(rings[0]); t.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._merge(t, mat, smooth=True, angle=50)

    def grid(self, mat, nu, nv, fn, closed=False, flip=False):
        t = bmesh.new(); V = [[t.verts.new(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu if closed else nu + 1)]
        for i in range(nu):
            for j in range(nv):
                a, b = V[i], V[(i + 1) % len(V)]
                q = (a[j], b[j], b[j + 1], a[j + 1]); t.faces.new(q[::-1] if flip else q)
        return self._merge(t, mat, smooth=True, angle=180)

    def rock(self, mat, x, y, z, sx, sy, sz, seed=0, sub=3, rough=0.3, flat=0.0, strata=0.0):
        t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1)
        o = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
        for v in t.verts:
            c = v.co.copy()
            k = 1 + rough * noise.fractal(c * 1.1 + o, 1.0, 2.0, 4) + rough * 0.4 * noise.ridged_multi_fractal(c * 2 + o, 1, 2, 3, 1, 2) * 0.3
            if strata: k += strata * math.sin(c.y * 14 + noise.noise(c * 2 + o) * 2)
            p = c * k
            p = Vector((p.x * sx, p.y * sy, p.z * sz))
            if p.y < -flat * sy: p.y = -flat * sy - (abs(p.y) - flat * sy) * 0.1
            v.co = p + Vector((x, y, z))
        return self._merge(t, mat, smooth=True, angle=55)

    def fit(self, mat, x0, z0, x1, z1):
        self.uvmode[self._mi(mat)] = (x0, z0, x1, z1); return mat

    def mesh(self, mat, verts, faces, smooth=True, angle=60):
        t = bmesh.new(); vs = [t.verts.new(v) for v in verts]
        for f in faces:
            try: t.faces.new([vs[i] for i in f])
            except ValueError: pass
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._merge(t, mat, smooth=smooth, angle=angle)

    def raw(self, t, mat, smooth=True, angle=60):
        return self._merge(t, mat, smooth=smooth, angle=angle)

    def leafcard(self, mat, c, n, size, spin=0):
        n = Vector(n).normalized(); a = n.orthogonal().normalized(); b = n.cross(a)
        a, b = a * math.cos(spin) + b * math.sin(spin), b * math.cos(spin) - a * math.sin(spin)
        c = Vector(c); h = size / 2
        t = bmesh.new(); vs = [t.verts.new(c + a * i * h + b * j * h) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        t.faces.new(vs); self.uvmode[self._mi(mat)] = 'card'
        return self._merge(t, mat)

    # ---- output
    def quad(self, mat, pts, uvs=((0, 0), (1, 0), (1, 1), (0, 1)), smooth=False):
        """One face with explicit UVs (v up), wound anticlockwise seen from the front."""
        vs = [self.bm.verts.new(self.stack[-1] @ Vector(p)) for p in pts]
        f = self.bm.faces.new(vs); f.material_index = self._mi(mat); f.smooth = smooth
        self.fixed[f] = list(uvs); return self

    def sheet(self, mat, nu, nv, fn, uv=(0, 0, 1, 1), smooth=True, flip=False):
        """A grid through fn(u, v) with UVs mapped into the rectangle uv."""
        V = [[self.bm.verts.new(self.stack[-1] @ Vector(fn(i / nu, j / nv))) for j in range(nv + 1)] for i in range(nu + 1)]
        T = lambda i, j: (uv[0] + (uv[2] - uv[0]) * i / nu, uv[1] + (uv[3] - uv[1]) * j / nv); mi = self._mi(mat)
        for i in range(nu):
            for j in range(nv):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                if flip: q.reverse()
                f = self.bm.faces.new([V[a][b] for a, b in q]); f.material_index = mi; f.smooth = smooth; self.fixed[f] = [T(a, b) for a, b in q]
        return self

    def build(self):
        bm = self.bm; bm.normal_update()
        uv = bm.loops.layers.uv.new('UVMap')
        for f in bm.faces:
            if f in self.fixed:
                for l, c in zip(f.loops, self.fixed[f]): l[uv].uv = c
                continue
            if self.uvmode.get(f.material_index) == 'card' and len(f.loops) == 4:
                for l, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = c
                continue
            mode = self.uvmode.get(f.material_index)
            if isinstance(mode, tuple):  # fit (x0, z0, x1, z1) onto 0..1 from above
                x0, z0, x1, z1 = mode
                for l in f.loops: l[uv].uv = ((l.vert.co.x - x0) / (x1 - x0), 1 - (l.vert.co.z - z0) / (z1 - z0))
                continue
            n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                p = l.vert.co
                l[uv].uv = (p.x, -p.z) if ax == 1 else ((p.x if n.z > 0 else -p.x), p.y) if ax == 2 else ((-p.z if n.x > 0 else p.z), p.y)
        shades = None
        if getattr(self, 'shades', None):
            bm.verts.index_update(); shades = [(1, 1, 1)] * len(bm.verts)
            for v, s in self.shades: shades[v.index] = s
        bmesh.ops.transform(bm, matrix=Matrix.Rotation(PI / 2, 4, 'X'), verts=bm.verts)
        me = bpy.data.meshes.new(self.name); bm.to_mesh(me); bm.free()
        for m in self.mats: me.materials.append(m)
        o = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(o)
        if shades:
            at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            at.data.foreach_set('color', [c for s in shades for c in (*s, 1.0)]); me.color_attributes.active_color = at; me.color_attributes.render_color_index = 0; o['vc'] = 1
        print(f'{self.name}: {sum(len(p.vertices) - 2 for p in me.polygons)} tris')
        return o


def arc(cx, cy, r, a0, a1, n=12, ry=None):
    ry = r if ry is None else ry
    return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * ry) for i in range(n + 1)]


def rrect(w, d, r, n=4):
    out = []
    for (cx, cz, a) in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 1), (-w / 2 + r, -d / 2 + r, 2), (w / 2 - r, -d / 2 + r, 3)):
        out += arc(cx, cz, r, a * PI / 2, (a + 1) * PI / 2, n)
    return out


def circle(r, n=8): return [(math.cos(TAU * i / n) * r, math.sin(TAU * i / n) * r) for i in range(n)]


def bez(p0, p1, p2, p3=None, n=10):
    P = [Vector(p) for p in (p0, p1, p2) + ((p3,) if p3 else ())]
    out = []
    for i in range(n + 1):
        t = i / n
        if len(P) == 3: out.append(P[0] * (1 - t) ** 2 + P[1] * 2 * t * (1 - t) + P[2] * t * t)
        else: out.append(P[0] * (1 - t) ** 3 + P[1] * 3 * t * (1 - t) ** 2 + P[2] * 3 * t * t * (1 - t) + P[3] * t ** 3)
    return [tuple(p) for p in out]


def export(path):
    hgb.export(path, export_texcoords=True, export_normals=True)


def _limb(self, mat, pts, radii, seg=8, caps=False, wobble=0.0, seed=0):
    """A tube whose UVs run around and along it in metres, for trunks, branches and poles."""
    pts = [Vector(p) for p in pts]; n = len(pts)
    d0 = (pts[1] - pts[0]).normalized(); up = Vector((0, 1, 0)) if abs(d0.y) < .9 else Vector((1, 0, 0))
    nrm = d0.cross(up).normalized(); rings = []; along = [0.0]; mi = self._mi(mat); M = self.stack[-1]
    circ = TAU * max(radii)
    for i, p in enumerate(pts):
        if i: along.append(along[-1] + (p - pts[i - 1]).length)
        d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        nrm = (nrm - d * nrm.dot(d)).normalized(); bn = d.cross(nrm); ring = []
        for j in range(seg):
            a = TAU * j / seg; o = nrm * math.cos(a) + bn * math.sin(a)
            r = radii[i] * (1 + wobble * noise.noise(p * 1.7 + o * 1.3 + Vector((seed, 0, 0))))
            ring.append(self.bm.verts.new(M @ (p + o * r)))
        rings.append(ring)
    for i in range(n - 1):
        for j in range(seg):
            k = (j + 1) % seg; u0, u1 = circ * j / seg, circ * (j + 1) / seg
            f = self.bm.faces.new((rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j])); f.material_index = mi; f.smooth = True
            self.fixed[f] = [(u0, along[i]), (u1, along[i]), (u1, along[i + 1]), (u0, along[i + 1])]
    if caps:
        for ring, flip in ((rings[0], True), (rings[-1], False)):
            f = self.bm.faces.new(ring[::-1] if flip else ring); f.material_index = mi
    return self


def _skin(self, mat, nu, nv, fn, shade=None, uv=(0, 0, 1, 1), flip=False, closed=False):
    """A grid through fn(u, v) carrying per-vertex shade(u, v) (a number or rgb) for pack.shaded()."""
    cols = nu if closed else nu + 1; M = self.stack[-1]; mi = self._mi(mat)
    V = [[self.bm.verts.new(M @ Vector(fn(i / nu, j / nv))) for j in range(nv + 1)] for i in range(cols)]
    if shade is not None:
        if not hasattr(self, 'shades'): self.shades = []
        for i in range(cols):
            for j in range(nv + 1):
                s = shade(i / nu, j / nv); self.shades.append((V[i][j], (s, s, s) if isinstance(s, (int, float)) else tuple(s)))
    T = lambda i, j: (uv[0] + (uv[2] - uv[0]) * i / nu, uv[1] + (uv[3] - uv[1]) * j / nv)
    for i in range(nu):
        for j in range(nv):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if flip: q.reverse()
            f = self.bm.faces.new([V[a % cols][b] for a, b in q]); f.material_index = mi; f.smooth = True; self.fixed[f] = [T(a, b) for a, b in q]
    return self


Model.limb = _limb
Model.skin = _skin
