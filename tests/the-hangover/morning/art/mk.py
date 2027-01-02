"""Modelling helpers for the furniture and ornament kit. Coordinates are game space: x right, y up, z front."""
import bpy, bmesh, math, random, os, sys
from mathutils import Vector, Matrix, Euler, noise

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'tools'))
import hgb

TAU = math.tau
COLORS = {'wood': '#4a2c1a', 'wood2': '#b48a5c', 'metal': '#c0c4c8', 'gold': '#d8a848', 'brass': '#b89050', 'iron': '#2a2a2c', 'steel': '#a0a4a8',
          'cloth': '#a89c8c', 'cloth2': '#b5652f', 'linen': '#eeeae2', 'leather': '#5a3420', 'stone': '#e6e0d6', 'stone2': '#d8ccb4', 'shade': '#ffd9a8',
          'glass': '#9fb8c4', 'leaf': '#4c6a2a', 'leaf2': '#6a7a34', 'bark': '#8a7864', 'white': '#ece8e0', 'dark': '#1c1a1a', 'ceramic': '#e8e4dc',
          'terra': '#a85a38', 'soil': '#3a2a1e', 'accent': '#c03030', 'accent2': '#3060c0', 'petal': '#f0f0e8', 'petal2': '#f0a020', 'fur': '#d8d0c0'}


def T(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    sc = Matrix.Diagonal((*s, 1)) if isinstance(s, (tuple, list)) else Matrix.Scale(s, 4)
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4() @ sc


class Model:
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new(); self.slots = []; self.stack = [Matrix.Identity(4)]

    def slot(self, s):
        if s not in self.slots: self.slots.append(s)
        return self.slots.index(s)

    def push(self, *a, **k): self.stack.append(self.stack[-1] @ T(*a, **k)); return self
    def pop(self): self.stack.pop(); return self

    def add(self, bm, slot, M=None, smooth=True):
        M = self.stack[-1] @ (M or Matrix.Identity(4)); i = self.slot(slot)
        vm = {v: self.bm.verts.new(M @ v.co) for v in bm.verts}
        flip = M.determinant() < 0
        for f in bm.faces:
            vs = [vm[v] for v in f.verts]
            if flip: vs.reverse()
            try:
                nf = self.bm.faces.new(vs); nf.material_index = i; nf.smooth = smooth
            except ValueError: pass
        bm.free(); return self

    # ---- primitives. y is the base unless c=True.
    def box(self, slot, w, h, d, x=0, y=0, z=0, b=0.01, seg=2, c=False, **r):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
        b = min(b, min(w, h, d) * 0.45)
        if b > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect='EDGES')
        if not c: bmesh.ops.translate(bm, vec=(0, h / 2, 0), verts=bm.verts)
        return self.add(bm, slot, T(x, y, z, **r))

    def cushion(self, slot, w, h, d, x=0, y=0, z=0, puff=0.25, n=6, pinch=0.0, wr=0.0, **r):
        """A soft superellipsoid-ish cushion centred at x,z with base y."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
        seed = random.random() * 10
        for v in bm.verts:
            p = v.co.copy()
            # round the cube
            q = Vector([math.copysign(abs(a) ** 0.9, a) for a in p])
            s = p.normalized() * 1.25
            q = q.lerp(s, 0.35 + puff * 0.5)
            if pinch:  # pillow: thin at the x/z rim
                e = max(abs(p.x), abs(p.z)); q.y *= 1 - pinch * e ** 3
            o = Vector((q.x * w / 2, q.y * h / 2, q.z * d / 2))
            if wr: o += p.normalized() * noise.noise(o * 9 + Vector((seed, 0, 0))) * wr
            v.co = o + Vector((0, h / 2, 0))
        return self.add(bm, slot, T(x, y, z, **r))

    def lathe(self, slot, prof, x=0, y=0, z=0, seg=20, flute=0, famp=0.0, cap=True, **r):
        bm = bmesh.new(); rings = []
        for (rad, hh) in prof:
            if rad < 1e-5: rings.append([bm.verts.new((0, hh, 0))]); continue
            ring = []
            for i in range(seg):
                a = i / seg * TAU; rr = rad
                if flute: rr = rad * (1 - famp * (0.5 + 0.5 * math.cos(a * flute)))
                ring.append(bm.verts.new((math.sin(a) * rr, hh, math.cos(a) * rr)))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                if len(A) == 1 and len(B) == 1: break
                if len(A) == 1: bm.faces.new((A[0], B[j], B[i]))
                elif len(B) == 1: bm.faces.new((A[i], A[j], B[0]))
                else: bm.faces.new((A[i], A[j], B[j], B[i]))
        if cap:
            if len(rings[0]) > 1: bm.faces.new(rings[0][::-1])
            if len(rings[-1]) > 1: bm.faces.new(rings[-1])
        return self.add(bm, slot, T(x, y, z, **r))

    def cyl(self, slot, r, h, x=0, y=0, z=0, r2=None, seg=16, **k):
        return self.lathe(slot, [(r, 0), (r if r2 is None else r2, h)], x, y, z, seg=seg, **k)

    def ball(self, slot, r, x=0, y=0, z=0, s=(1, 1, 1), seg=12, lump=0.0, **k):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(4, seg * 2 // 3), radius=r)
        o = Vector((random.random() * 9, 0, 0))
        for v in bm.verts:
            p = v.co.copy()
            if lump: p *= 1 + noise.noise(p / r * 1.8 + o) * lump
            v.co = Vector((p.x * s[0], p.z * s[1], -p.y * s[2]))
        return self.add(bm, slot, T(x, y, z, **k))

    def tube(self, slot, pts, r, seg=8, r1=None, cap=True, radii=None, flat=1.0):
        P = [Vector(p) for p in pts]; bm = bmesh.new(); rings = []; side = None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if side is None: side = Vector((1, 0, 0)) if abs(t.y) > 0.9 else Vector((0, 1, 0))
            side = (side - t * side.dot(t)).normalized(); bi = t.cross(side)
            rr = radii[i] if radii else r + ((r if r1 is None else r1) - r) * i / (len(P) - 1)
            rings.append([bm.verts.new(p + side * math.cos(a / seg * TAU) * rr + bi * math.sin(a / seg * TAU) * rr * flat) for a in range(seg)])
        for A, B in zip(rings, rings[1:]):
            for i in range(seg): j = (i + 1) % seg; bm.faces.new((A[i], A[j], B[j], B[i]))
        if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        return self.add(bm, slot)

    def curve(self, slot, pts, r, n=12, **k): return self.tube(slot, spline(pts, n), r, **k)

    def ext(self, slot, pts, d, x=0, y=0, z=0, b=0.0, **r):
        """Outline in XY extruded along Z, centred."""
        bm = bmesh.new(); a = [bm.verts.new((px, py, -d / 2)) for px, py in pts]; c = [bm.verts.new((px, py, d / 2)) for px, py in pts]
        bm.faces.new(a[::-1]); bm.faces.new(c); n = len(pts)
        for i in range(n): j = (i + 1) % n; bm.faces.new((a[i], a[j], c[j], c[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if b: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.6], offset=b, segments=1, affect='EDGES')
        return self.add(bm, slot, T(x, y, z, **r))

    def sheet(self, slot, nu, nv, fn, two=False):
        bm = bmesh.new(); V = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu): bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
        if two:
            W = [[bm.verts.new(v.co) for v in row] for row in V]
            for j in range(nv):
                for i in range(nu): bm.faces.new((W[j][i], W[j + 1][i], W[j + 1][i + 1], W[j][i + 1]))
        return self.add(bm, slot)

    def loft(self, slot, rings, cap=True):
        """Skin a list of equal-length point rings."""
        bm = bmesh.new(); R = [[bm.verts.new(p) for p in ring] for ring in rings]; n = len(R[0])
        for A, B in zip(R, R[1:]):
            for i in range(n): j = (i + 1) % n; bm.faces.new((A[i], A[j], B[j], B[i]))
        if cap: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self.add(bm, slot)

    def body(self, slot, secs, seg=16, fold=0, famp=0.0, **r):
        """Vertical loft of ellipses: (y, rx, rz, cx, cz)."""
        rings = []
        for s in secs:
            y, rx, rz = s[:3]; cx = s[3] if len(s) > 3 else 0; cz = s[4] if len(s) > 4 else 0
            ring = []
            for i in range(seg):
                a = i / seg * TAU; f = 1 + (famp * math.sin(a * fold + y * 3) if fold else 0)
                ring.append((cx + math.sin(a) * rx * f, y, cz + math.cos(a) * rz * f))
            rings.append(ring)
        self.push(**r); self.loft(slot, rings); return self.pop()

    def finish(self, angle=50):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle): e.smooth = False
        uv = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal; a = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                p = l.vert.co; l[uv].uv = (p.z, p.y) if a == 0 else (p.x, p.z) if a == 1 else (p.x, p.y)
        bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
        me = bpy.data.meshes.new(self.name); bm.to_mesh(me); bm.free()
        for s in self.slots:
            m = bpy.data.materials.get(s) or hgb.pbr(s, COLORS.get(s, '#888888'))
            me.materials.append(m)
        o = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(o)
        return o


def spline(pts, n=12):
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    segs = len(P) - 3
    for i in range(n + 1):
        t = i / n * segs; k = min(int(t), segs - 1); u = t - k; a, b, c, d = P[k:k + 4]
        out.append(0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u ** 3))
    return out


def arc(cx, cy, r, a0, a1, n=10): return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]
