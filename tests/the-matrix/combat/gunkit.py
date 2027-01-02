"""Hard-surface modelling helpers for the weapon builder. Units are millimetres in game space:
+Z forward along the barrel, +Y up, +X is the weapon's left side."""
import bpy, bmesh, math
from mathutils import Vector, Matrix

S = 0.001


def G(x, y, z):
    return Vector((x * S, -z * S, y * S))


def fillet(pts, r=2.0, n=3):
    """Round the corners of a closed 2D outline. A point may be (a, b, r)."""
    out = []
    N = len(pts)
    for i, p in enumerate(pts):
        rr = p[2] if len(p) > 2 else r
        c = Vector(p[:2]); a = Vector(pts[i - 1][:2]); b = Vector(pts[(i + 1) % N][:2])
        da, db = a - c, b - c
        la, lb = da.length, db.length
        if rr <= 0 or la < 1e-6 or lb < 1e-6:
            out.append((c.x, c.y)); continue
        da /= la; db /= lb
        ang = math.acos(max(-1, min(1, da.dot(db))))
        if ang > 3.05 or ang < 0.05:
            out.append((c.x, c.y)); continue
        t = min(rr / math.tan(ang / 2), la * 0.48, lb * 0.48)
        p0, p1 = c + da * t, c + db * t
        k = n if ang < 2.2 else max(1, n - 1)
        for j in range(k + 1):
            u = j / k
            q = p0 * (1 - u) ** 2 + c * 2 * u * (1 - u) + p1 * u * u
            out.append((q.x, q.y))
    return out


def rect(a0, b0, a1, b1, r=0):
    return [(a0, b0, r), (a1, b0, r), (a1, b1, r), (a0, b1, r)]


def circle(a, b, r, n=16):
    return [(a + r * math.cos(i * 2 * math.pi / n), b + r * math.sin(i * 2 * math.pi / n)) for i in range(n)]


def spline(pts, n=6):
    """Catmull-Rom through 3D points."""
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(n):
            t = j / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2])
    return out


class Part:
    def __init__(self, bm, mat, group, tag=None, tex=1.0):
        self.bm, self.mat, self.group, self.tag, self.tex = bm, mat, group, tag, tex
        self.round = False

    def on(self, tag, tex=None):
        """Name this part for engraved detail; `tex` scales its share of the atlas."""
        self.tag = tag
        if tex is not None: self.tex = tex
        return self


class Gun:
    def __init__(self, name):
        self.name = name; self.parts = []; self.group = 'body'; self.mat = 'steel'
        self.marks = {}; self.pivots = {}; self.extras = {}
        self.etch = None; self.k = 1.0; self.wear = 1.0

    def on(self, group, pivot=(0, 0, 0)):
        self.group = group; self.pivots.setdefault(group, pivot); return self

    def mark(self, k, x, y, z):
        self.marks[k] = (x, y, z)

    def _add(self, bm, mat, bevel=0.0, seg=1, angle=40, soft=True):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bevel == 0 and soft and (mat or self.mat) not in ('void', 'glow', 'white'):
            # no hard edge is left knife sharp
            ext = sorted(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3))
            bevel = min(0.5 * self.k, ext[0] / S * 0.25)
        if bevel > 0:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
            if edges:
                bmesh.ops.bevel(bm, geom=edges, offset=bevel * S, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True, miter_outer='ARC' if seg > 1 else 'SHARP')
        p = Part(bm, mat or self.mat, self.group); self.parts.append(p); return p

    # ------------------------------------------------------------ extrusions
    def _prism(self, outline, f0, f1, mat, bevel, seg, taper=None):
        bm = bmesh.new()
        A = [bm.verts.new(G(*f0(a, b))) for a, b in outline]
        B = [bm.verts.new(G(*f1(a, b))) for a, b in outline]
        n = len(outline)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((A[i], A[j], B[j], B[i]))
        bm.faces.new(A[::-1]); bm.faces.new(B)
        return self._add(bm, mat, bevel, seg)

    def side(self, pts, w, x=0, mat=None, r=1.5, bevel=0.8, seg=1, n=3):
        """Extrude a side outline [(z, y[, r])] across width w centred on x."""
        o = fillet(pts, r, n)
        return self._prism(o, lambda a, b: (x - w / 2, b, a), lambda a, b: (x + w / 2, b, a), mat, bevel, seg)

    def both(self, pts, w, x, tag=None, **kw):
        a = self.side(pts, w, x, **kw); b = self.side(pts, w, -x, **kw); a.tag = b.tag = tag; return b

    def sect(self, pts, z0, z1, mat=None, r=1.5, bevel=0.8, seg=1, n=3):
        """Extrude a cross-section [(x, y[, r])] along Z."""
        o = fillet(pts, r, n)
        return self._prism(o, lambda a, b: (a, b, z0), lambda a, b: (a, b, z1), mat, bevel, seg)

    def top(self, pts, y0, y1, mat=None, r=1.5, bevel=0.8, seg=1, n=3):
        """Extrude a plan outline [(x, z[, r])] along Y."""
        o = fillet(pts, r, n)
        return self._prism(o, lambda a, b: (a, y0, b), lambda a, b: (a, y1, b), mat, bevel, seg)

    def box(self, x, y, z, sx, sy, sz, mat=None, bevel=0.6, seg=1):
        return self.sect(rect(x - sx / 2, y - sy / 2, x + sx / 2, y + sy / 2), z - sz / 2, z + sz / 2, mat, 0, bevel, seg)

    def loft(self, rings, mat=None, bevel=0.0, seg=1, caps=True, angle=40):
        """Skin a list of rings of 3D points."""
        bm = bmesh.new()
        R = [[bm.verts.new(G(*p)) for p in ring] for ring in rings]
        n = len(rings[0])
        for A, B in zip(R, R[1:]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((A[i], A[j], B[j], B[i]))
        if caps:
            bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-7)
        return self._add(bm, mat, bevel, seg, angle, soft=False)

    def zloft(self, stations, mat=None, r=1.5, n=3, bevel=0.0, seg=1):
        """stations: [(z, [(x, y[, r])...])]; every outline needs the same point count."""
        return self.loft([[(a, b, z) for a, b in fillet(o, r, n)] for z, o in stations], mat, bevel, seg)

    def yloft(self, stations, mat=None, r=4, n=3, bevel=0.0, seg=1):
        """stations: [(y, [(x, z[, r])...])]."""
        return self.loft([[(a, y, b) for a, b in fillet(o, r, n)] for y, o in stations], mat, bevel, seg)

    def grip(self, stations, mat=None, r=8, n=4):
        """stations: [(y, zback, zfront, halfwidth)] for a rounded grip."""
        return self.yloft([(y, rect(-w, zb, w, zf, min(r, w * 0.95))) for y, zb, zf, w in stations], mat, r, n)

    # ------------------------------------------------------------ round things
    def lathe(self, prof, x=0, y=0, n=16, mat=None, axis='z', at=None, rot=0.0, bevel=0.0, caps=True):
        """Revolve [(t, r)] around an axis. For 'z' the centre is (x, y); otherwise pass at=(a, b)."""
        rings = []
        for t, r in prof:
            ring = []
            for i in range(n):
                a = rot + i * 2 * math.pi / n; c, s = math.cos(a) * r, math.sin(a) * r
                if axis == 'z': ring.append((x + c, y + s, t))
                elif axis == 'x': ring.append((t, at[0] + c, at[1] + s))
                else: ring.append((at[0] + c, t, at[1] + s))
            rings.append(ring)
        p = self.loft(rings, mat, bevel, caps=caps); p.round = n > 8; return p

    def rod(self, z0, z1, r, x=0, y=0, n=14, mat=None, ch=0.6):
        ch = min(ch, r * 0.4, (z1 - z0) * 0.3)
        return self.lathe([(z0, r - ch), (z0 + ch, r), (z1 - ch, r), (z1, r - ch)], x, y, n, mat)

    def barrel(self, z0, z1, r, bore, x=0, y=0, n=16, mat=None, depth=12):
        """Tube with an open, dark muzzle."""
        p = self.lathe([(z0, r), (z1 - 0.8, r), (z1, r - 0.8), (z1, bore + 0.5), (z1 - 0.5, bore), (z1 - depth, bore)], x, y, n, mat)
        self.lathe([(z1 - depth - 0.5, bore * 1.02), (z1 - depth + 0.6, bore * 1.02)], x, y, n, 'void').on(None, 0.3)
        return p

    def pin(self, z, y, r, w, x=0, mat='bright', n=10):
        return self.lathe([(x - w / 2, r * 0.8), (x - w / 2 + 0.4, r), (x + w / 2 - 0.4, r), (x + w / 2, r * 0.8)], n=n, mat=mat, axis='x', at=(y, z))

    def tube(self, path, r, n=8, mat=None, smooth=5, closed=False):
        P = spline(path, smooth) if smooth else [Vector(p) for p in path]
        rings = []; up = Vector((1, 0, 0))
        prev = None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if prev is None:
                ref = up if abs(t.dot(up)) < 0.9 else Vector((0, 1, 0))
                a = t.cross(ref).normalized()
            else:
                a = (prev - t * prev.dot(t)).normalized()
            prev = a; b = t.cross(a)
            rr = r(i / (len(P) - 1)) if callable(r) else r
            rings.append([tuple(p + (a * math.cos(k * 2 * math.pi / n) + b * math.sin(k * 2 * math.pi / n)) * rr) for k in range(n)])
        t = self.loft(rings, mat); t.round = True; return t

    def strap(self, path, w, th, x=0, mat=None, smooth=5):
        """Flat band following [(z, y)], for trigger guards."""
        P = spline([(0, y, z) for z, y in path], smooth)
        rings = []
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            nrm = Vector((0, -t.z, t.y)) * (th / 2)
            c = min(0.7, th / 3)
            sec = [(-w / 2 + c, 1), (w / 2 - c, 1), (w / 2, 0.5), (w / 2, -0.5), (w / 2 - c, -1), (-w / 2 + c, -1), (-w / 2, -0.5), (-w / 2, 0.5)]
            rings.append([(x + sx, p.y + nrm.y * k, p.z + nrm.z * k) for sx, k in sec])
        return self.loft(rings, mat)

    def trigger(self, z, y, L=20, mat='dark', w=6):
        return self.side([(z - 4, y + 2), (z + 3, y + 2), (z + 1, y - L * 0.5, 8), (z + 6, y - L, 1.5), (z + 3, y - L - 1, 1.5), (z - 4, y - L * 0.55, 10)], w, mat=mat, bevel=0.6)

    def notch(self, part, outlines, w, depth=1.5, x=0, bevel=0.0):
        """Mill side outlines into both faces of a part `w` wide."""
        cut = bmesh.new()
        for s in (-1, 1):
            for o in outlines:
                c = self.side(o, depth * 2 + 4, x + s * (w / 2 + 2), r=0, bevel=-1)
                self.parts.remove(c); me = bpy.data.meshes.new('c'); c.bm.to_mesh(me); c.bm.free(); cut.from_mesh(me); bpy.data.meshes.remove(me)
        return self.cut(part, Part(cut, part.mat, part.group), bevel)

    def ring(self, z, r, th, x=0, y=0, n=20, m=6, mat=None):
        prof = [(z + th * math.sin(k * 2 * math.pi / m), r + th * math.cos(k * 2 * math.pi / m)) for k in range(m + 1)]
        return self.lathe(prof, x, y, n, mat, caps=False)

    def coil(self, z0, z1, r, th, turns, x=0, y=0, mat='copper', per=12):
        N = int(turns * per)
        path = [(x + r * math.cos(i / per * 2 * math.pi), y + r * math.sin(i / per * 2 * math.pi), z0 + (z1 - z0) * i / N) for i in range(N + 1)]
        return self.tube(path, th, 5, mat, smooth=0)

    # ------------------------------------------------------------ booleans
    def cut(self, part, cutter, bevel=0.0):
        """Subtract cutter from part (both returned by the builders)."""
        if cutter in self.parts: self.parts.remove(cutter)
        def mk(bm, nm):
            me = bpy.data.meshes.new(nm); bm.to_mesh(me); o = bpy.data.objects.new(nm, me); bpy.context.scene.collection.objects.link(o); return o
        a, b = mk(part.bm, 'a'), mk(cutter.bm, 'b')
        m = a.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = b; m.solver = 'EXACT'
        dg = bpy.context.evaluated_depsgraph_get()
        bm = bmesh.new(); bm.from_object(a, dg)
        for o in (a, b):
            me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        part.bm.free(); cutter.bm.free()
        if bevel > 0:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40)]
            bmesh.ops.bevel(bm, geom=edges, offset=bevel * S, segments=1, affect='EDGES', profile=0.5, clamp_overlap=True)
        part.bm = bm
        return part

    def xform(self, parts, rot_x=0, rot_y=0, rot_z=0, about=(0, 0, 0), move=(0, 0, 0)):
        """Rotate (degrees, game axes) and move parts."""
        if isinstance(parts, Part): parts = [parts]
        c = G(*about)
        # game X = blender X, game Y = blender Z, game Z = -blender Y
        R = Matrix.Rotation(math.radians(rot_x), 4, 'X') @ Matrix.Rotation(math.radians(rot_y), 4, 'Z') @ Matrix.Rotation(math.radians(-rot_z), 4, 'Y')
        M = Matrix.Translation(G(*move)) @ Matrix.Translation(c) @ R @ Matrix.Translation(-c)
        for p in parts: bmesh.ops.transform(p.bm, matrix=M, verts=p.bm.verts[:])
        return parts

    def since(self, i):
        return self.parts[i:]


def rake(y0, y1, z0, z1, d0, d1, w, n=7, bulge=1.0, swell=0.0):
    """Stations for a raked grip from (y0, z0) at the top to (y1, z1) at the bottom."""
    st = []
    for i in range(n):
        u = i / (n - 1); y = y0 + (y1 - y0) * u; z = z0 + (z1 - z0) * u; d = (d0 + (d1 - d0) * u) / 2
        k = math.sin(u * math.pi)
        st.append((y, z - d - swell * k, z + d, w + bulge * k))
    st.append((y1 - 3, z1 - d1 / 2 + 3, z1 + d1 / 2 - 3, w - 3))
    return st


def weighted_normals(me, power=1.5):
    """Custom normals that favour large faces, so flats stay flat and the bevels between them
    roll smoothly from one to the next. Sharp edges still split."""
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); bm.faces.ensure_lookup_table()
    out = [None] * len(me.loops)
    # bmesh loops come out in the same order as mesh loops
    idx = {}; n = 0
    for f in bm.faces:
        for l in f.loops: idx[l] = n; n += 1
    # triangles of one flat face count together
    area = {}
    for f0 in bm.faces:
        if f0 in area: continue
        reg, stack = [f0], [f0]; area[f0] = 0
        while stack:
            f = stack.pop()
            for e in f.edges:
                for o in e.link_faces:
                    if o not in area and o.normal.dot(f0.normal) > 0.9995: area[o] = 0; reg.append(o); stack.append(o)
        a = sum(f.calc_area() for f in reg)
        for f in reg: area[f] = a
    for v in bm.verts:
        left = set(v.link_loops)
        while left:
            l0 = left.pop(); fan = [l0]; stack = [l0]
            while stack:
                l = stack.pop()
                for e, side in ((l.edge, l), (l.link_loop_prev.edge, l.link_loop_prev)):
                    if not e.smooth: continue
                    for r in e.link_loops:
                        if r.face is l.face: continue
                        o = r if r.vert is v else r.link_loop_next
                        if o in left: left.remove(o); fan.append(o); stack.append(o)
            if len(fan) == 1:
                out[idx[l0]] = l0.face.normal.copy(); continue
            big = max(area[l.face] for l in fan) or 1e-12
            acc = Vector()
            for l in fan: acc += l.face.normal * ((area[l.face] / big) ** power * l.calc_angle() + 1e-4)
            acc = acc.normalized() if acc.length > 1e-9 else l0.face.normal.copy()
            for l in fan: out[idx[l]] = acc
    bm.free()
    me.normals_split_custom_set([tuple(n) for n in out])
    return me
