"""Builds the Construct arena pieces into games/the-matrix/assets/combat/arena.glb.

    blender -b --python tests/the-matrix/combat/build_arena.py -- [--preview /tmp/arena] [--only column]

Every piece is a fragment of a remembered place loaded into the white void. Each stands on the same
graphite loading plate, and the tall ones fray into loose cubes where the program stops drawing them.
Surfaces use the shared material library, so the file carries geometry only.
Each piece is a root node named after its id (origin at base centre, +Z front) with children
`body`, `detail` (dropped on low tiers), `code` (lit seams and screens) and `drift` (floating cubes).
Sizes must match PIECES in games/the-matrix/combat/arena.js.
"""
import bpy, bmesh, sys, os, math, json, argparse, random, shutil, subprocess, tempfile
from mathutils import Vector, Matrix, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../tools'))
sys.dont_write_bytecode = True
import mxb
from mxb import G
from gunkit import fillet, spline

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='assets/combat/arena.glb')
ap.add_argument('--preview'); ap.add_argument('--only')
A = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

def fin(kind, imperfect=0.5, weather=0.3, wear=0.4, **kw):
    """Surface finish for the relief pass."""
    return json.dumps(dict(kind=kind, imperfect=imperfect, weather=weather, wear=wear, **kw))


# name: (library id, params). Tints double as the colour on renderers without the library.
# `wear` shows on the rounded bevels, whose curvature the library shader reads.
MATS = {
    'plate': ('metal_dark', dict(tint='#3a403e', rough=0.45, grime=0.08, wear=0.3, scale=0.6, pom=0, finish=fin('metal', 0.4, 0.1, 0.4))),
    'seam': ('emissive', dict(tint='#3dff8a', emit_k=1.6)),
    'screen': (None, dict(tint='#5dffa0')),
    'marble': ('marble', dict(tint='#c6c0b2', rough=0.28, reflect=0, grime=0.08, wear=0.3, macro=0.2, finish=fin('stone', 0.4, 0.15, 0.3))),
    'flute': ('marble', dict(tint='#b0aa9d', rough=0.34, reflect=0, grime=0.14, macro=0.2, finish=fin('stone', 0.4, 0.3, 0.1))),
    'verde': ('marble_dark', dict(tint='#4f6b5c', rough=0.26, reflect=0, grime=0.06, wear=0.3, finish=fin('stone', 0.4, 0.15, 0.3))),
    'granite': ('granite', dict(tint='#8d8a84', rough=0.4, reflect=0, grime=0.15, wear=0.35, finish=fin('stone', 0.5, 0.3, 0.35))),
    'brass': ('brass', dict(tint='#c9a45c', rough=0.3, grime=0.12, macro=0.35, finish=fin('metal', 0.6, 0.25, 0.3))),
    'leather': ('leather_red', dict(tint='#7a1f1a', rough=0.42, wear=0.3, macro=0.3, grime=0.06, bump=1.6, finish=fin('leather', 0.6, 0.2, 0.4))),
    'walnut': ('wood_dark', dict(tint='#5a3a26', wear=0.35, finish=fin('wood', 0.4, 0.15, 0.4))),
    'oak': ('wood_light', dict(tint='#b08a5c', wear=0.3, grime=0.1, macro=0.3, bump=1.8, finish=fin('wood', 0.5, 0.2, 0.35))),
    'timber': ('wood_dark', dict(tint='#6e4c34', wear=0.36, grime=0.12, macro=0.3, bump=1.8, finish=fin('wood', 0.5, 0.25, 0.45))),
    'paper': ('paper_screen', dict(tint='#e6dcc4', glow=0.25, sss=0.5, grime=0.06, finish=fin('fabric', 0.3, 0.15, 0, sss=0.6))),
    'kawara': ('concrete_dark', dict(tint='#4a5250', rough=0.5, grime=0.2, wear=0.4, scale=0.5, pom=0, finish=fin('tile', 0.5, 0.35, 0.4))),
    'olive': ('plastic', dict(tint='#6f7656', rough=0.55, wear=0.4, grime=0.14, macro=0.3, bump=1.5, finish=fin('plastic', 0.6, 0.35, 0.5))),
    'tan': ('plastic', dict(tint='#a08a66', rough=0.55, wear=0.4, grime=0.14, macro=0.3, bump=1.5, finish=fin('plastic', 0.6, 0.35, 0.5))),
    'strap': ('fabric', dict(tint='#d9a02a', rough=0.85, scale=0.5, grime=0.15, finish=fin('fabric', 0.4, 0.3, 0.2))),
    'deck': ('metal_diamond', dict(tint='#8e9292', grime=0.2, finish=fin('metal', 0.5, 0.35, 0.4))),
    'rubber': ('rubber', dict(tint='#2c2d2d', finish=fin('plastic', 0.3, 0.2, 0.1))),
    'steel': ('metal_brushed', dict(tint='#a4a8a8', rough=0.38, grime=0.1, macro=0.4, bump=2.0, finish=fin('metal', 0.6, 0.2, 0.3))),
    'beige': ('plastic_beige', dict(tint='#c8bda0', wear=0.35, grime=0.12, macro=0.3, bump=1.8, finish=fin('plastic', 0.5, 0.3, 0.35))),
    'cabinet': ('metal_painted', dict(tint='#7d8a86', wear=0.55, grime=0.14, finish=fin('painted', 0.5, 0.3, 0.55))),
    'tile': ('tile_white', dict(tint='#c9c6b6', grime=0.25, macro=0.3, finish=fin('tile', 0.5, 0.45, 0.3))),
    'gtile': ('tile_green', dict(tint='#4d7a62', grime=0.25, macro=0.3, finish=fin('tile', 0.5, 0.45, 0.3))),
    'girder': ('metal_painted', dict(tint='#56705f', wear=0.65, grime=0.25, finish=fin('painted', 0.6, 0.5, 0.65))),
    'sign': ('paint', dict(tint='#1f2a26', rough=0.4, wear=0.3, pom=0, finish=fin('painted', 0.4, 0.2, 0.3))),
    'letter': ('paint', dict(tint='#e4e0d4', rough=0.4, pom=0, finish=fin('painted', 0.3, 0.15, 0.1))),
    'kiosk': ('metal_painted', dict(tint='#8c9a9c', wear=0.55, grime=0.16, finish=fin('painted', 0.5, 0.35, 0.55))),
    'lamp': ('emissive', dict(tint='#fff1d0', emit_k=1.2)),
    'red': ('metal_painted', dict(tint='#c8321e', wear=0.55, grime=0.1, finish=fin('painted', 0.5, 0.25, 0.55))),
    'hazard': ('metal_painted', dict(tint='#e8ac22', rough=0.45, wear=0.5, grime=0.12, finish=fin('painted', 0.5, 0.3, 0.5))),
    'hot': ('emissive', dict(tint='#ff5a2a', emit_k=2.0)),
    'shell': ('metal_painted', dict(tint='#9aa39f', rough=0.5, wear=0.45, grime=0.1, finish=fin('painted', 0.4, 0.2, 0.45))),
}
# The marble scan is four 1.2 m slabs; parts are fitted inside one so its joints never cross a moulding.
SLAB = {'marble': 1.2, 'flute': 1.2}
GRAIN = {'walnut', 'oak', 'timber'}


def R4(a0, b0, a1, b1, r=0.0):
    return [(a0, b0, r), (a1, b0, r), (a1, b1, r), (a0, b1, r)]


class Piece:
    def __init__(self, name, size):
        self.name, self.size = name, size
        self.parts = []          # [bm, mat, group, smooth]; smooth < 0 marks a bevelled hard surface
        self.group = 'body'
        self.rnd = random.Random(name)

    def add(self, bm, mat, bevel=0.0, seg=1, smooth=35, group=None, hard=False):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        g = group or ('code' if MATS[mat][0] in ('emissive', None) and self.group == 'body' else self.group)
        if hard and bevel == 0 and g == 'body' and MATS[mat][0] not in ('emissive', None, 'paper_screen'):
            # every hard edge near the eye gets at least a micro-bevel
            thin = min(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3))
            bevel = min(0.004, thin * 0.25)
        if g == 'detail' and bevel < 0.01: seg = 1
        if bevel > 0:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40)]
            if es: bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)
            if hard: smooth = -50
        self.parts.append([bm, mat, g, smooth])
        return len(self.parts) - 1

    def mark(self): return len(self.parts)

    def move(self, i0, i1=None, to=(0, 0, 0), yaw=0, pitch=0, roll=0, about=(0, 0, 0)):
        c = G(*about)
        Rm = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ Matrix.Rotation(math.radians(-roll), 4, 'Y')
        M = Matrix.Translation(G(*to)) @ Matrix.Translation(c) @ Rm @ Matrix.Translation(-c)
        for p in self.parts[i0:i1]: bmesh.ops.transform(p[0], matrix=M, verts=p[0].verts[:])

    def copy(self, i0, i1=None, **kw):
        j = self.mark()
        for bm, m, g, s in self.parts[i0:i1 if i1 is not None else j]: self.parts.append([bm.copy(), m, g, s])
        self.move(j, **kw); return j

    # ------------------------------------------------------------ solids
    def prism(self, outline, f0, f1, mat, bevel=0.0, seg=1, smooth=35):
        bm = bmesh.new()
        a = [bm.verts.new(G(*f0(*p))) for p in outline]; b = [bm.verts.new(G(*f1(*p))) for p in outline]
        n = len(outline)
        for i in range(n):
            j = (i + 1) % n; bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new(a[::-1]); bm.faces.new(b)
        return self.add(bm, mat, bevel, seg, smooth, hard=True)

    def front(self, pts, z0, z1, mat, r=0.0, bevel=0.0, seg=1, n=3):
        """Outline [(x, y)] extruded along Z."""
        return self.prism(fillet(pts, r, n), lambda x, y: (x, y, z0), lambda x, y: (x, y, z1), mat, bevel, seg)

    def side(self, pts, x0, x1, mat, r=0.0, bevel=0.0, seg=1, n=3):
        """Outline [(z, y)] extruded along X."""
        return self.prism(fillet(pts, r, n), lambda z, y: (x0, y, z), lambda z, y: (x1, y, z), mat, bevel, seg)

    def plan(self, pts, y0, y1, mat, r=0.0, bevel=0.0, seg=1, n=3):
        """Outline [(x, z)] extruded upward."""
        return self.prism(fillet(pts, r, n), lambda x, z: (x, y0, z), lambda x, z: (x, y1, z), mat, bevel, seg)

    def box(self, x0, y0, z0, x1, y1, z1, mat, bevel=0.008, seg=1):
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
        b = min(bevel, 0.3 * min(x1 - x0, y1 - y0, z1 - z0))
        return self.prism([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], lambda x, y: (x, y, z0), lambda x, y: (x, y, z1), mat, b, seg)

    def cbox(self, x, y, z, sx, sy, sz, mat, bevel=0.008, seg=1):
        """Box by centre x, z and base y."""
        return self.box(x - sx / 2, y, z - sz / 2, x + sx / 2, y + sy, z + sz / 2, mat, bevel, seg)

    def skin(self, rings, mat, caps=True, bevel=0.0, smooth=50):
        bm = bmesh.new(); R = [[bm.verts.new(G(*p)) for p in r] for r in rings]; n = len(rings[0])
        for a, b in zip(R, R[1:]):
            for i in range(n):
                j = (i + 1) % n; bm.faces.new((a[i], a[j], b[j], b[i]))
        if caps: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        return self.add(bm, mat, bevel, 1, smooth)

    def lathe(self, prof, mat, x=0, z=0, n=24, axis='y', caps=True, flute=None, rot=0.0, wrap=True):
        """Revolve [(height, radius)]. axis 'x' or 'z' revolves about that axis through (x, z) read as the other two coords."""
        rings = []
        for h, r in prof:
            ring = []
            for i in range(n):
                a = rot + i * 2 * math.pi / n; rr = r * (flute(a, h) if flute else 1)
                c, s = math.cos(a) * rr, math.sin(a) * rr
                ring.append((x + c, h, z + s) if axis == 'y' else (h, x + c, z + s) if axis == 'x' else (x + c, z + s, h))
            rings.append(ring)
        i = self.skin(rings, mat, caps, smooth=50 if n > 8 else 20)
        if n > 8 and wrap: self.wrap(i, axis, x, z, max(r for _, r in prof))
        return i

    def wrap(self, i, axis, x, z, R):
        """Cylindrical UVs in metres, so turned parts show no projection seams."""
        bm = self.parts[i][0]; uv = bm.loops.layers.uv.new('UVMap'); C = 2 * math.pi * R
        slab = SLAB.get(self.parts[i][1])
        def loc(co):
            gx, gy, gz = co.x, co.z, -co.y
            return (gx - x, gz - z, gy) if axis == 'y' else (gy - x, gz - z, gx) if axis == 'x' else (gx - x, gy - z, gz)
        hs = [loc(v.co)[2] for v in bm.verts]; h0, h1 = min(hs), max(hs)
        if slab:
            # mirror back and forth inside one slab
            k = max(1, (h1 - h0) / (slab * 0.94)); reps = max(2, 2 * round(C / k / (slab * 0.9) / 2)); span = slab * 0.94
        for f in bm.faces:
            L = [loc(l.vert.co) for l in f.loops]
            n = f.normal; along = {'y': n.z, 'x': n.x, 'z': n.y}[axis]
            if abs(along) > 0.9:
                for l, (a, b, _) in zip(f.loops, L):
                    s = min(1, slab * 0.46 / R) if slab else 1
                    l[uv].uv = (a * s + slab / 2, b * s + slab / 2) if slab else (a, b)
                continue
            A = [math.atan2(b, a) / (2 * math.pi) for a, b, _ in L]
            A = [t + 1 if t < A[0] - 0.5 else t - 1 if t > A[0] + 0.5 else t for t in A]
            for l, t, (_, _, h) in zip(f.loops, A, L):
                if slab:
                    # each face stays on one side of a fold
                    mid = (sum(A) / len(A) * reps); base = math.floor(mid); q = t * reps - base; q = q if base % 2 == 0 else 1 - q
                    l[uv].uv = (slab * 0.03 + clamp(q, -0.02, 1.02) * span, slab * 0.03 + (h - h0) / k)
                else: l[uv].uv = (t * C, h)
        return i

    def tube(self, path, r, mat, n=8, k=5):
        P = spline(path, k) if k else [Vector(p) for p in path]
        rings, prev = [], None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if prev is None: a = t.cross(Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))).normalized()
            else: a = (prev - t * prev.dot(t)).normalized()
            prev = a; b = t.cross(a)
            rings.append([tuple(p + (a * math.cos(j * 2 * math.pi / n) + b * math.sin(j * 2 * math.pi / n)) * r) for j in range(n)])
        return self.skin(rings, mat)

    def cushion(self, c, s, mat, e=0.35, n=16, m=10, tuft=None):
        """Superellipsoid pillow centred at c with half sizes s."""
        f = lambda v, k: math.copysign(abs(v) ** k, v)
        rings = []
        for j in range(m + 1):
            v = -math.pi / 2 + math.pi * (0.02 + 0.96 * j / m)
            ring = []
            for i in range(n):
                u = 2 * math.pi * i / n
                p = [c[0] + s[0] * f(math.cos(v), e) * f(math.cos(u), e), c[1] + s[1] * f(math.sin(v), e), c[2] + s[2] * f(math.cos(v), e) * f(math.sin(u), e)]
                ring.append(tuple(tuft(p) if tuft else p))
            rings.append(ring)
        return self.skin(rings, mat, smooth=80)

    def tufted(self, x0, x1, y0, y1, z, depth, mat, pitch=0.26, puff=0.05, res=4):
        """Diamond-buttoned upholstery facing +Z, closed behind by `depth`."""
        nx = max(1, round((x1 - x0) / pitch)); ny = max(1, round((y1 - y0) / (pitch * 0.5)))
        px, py = (x1 - x0) / nx, (y1 - y0) / ny
        bm = bmesh.new(); V = []
        for j in range(ny * res + 1):
            row = []
            for i in range(nx * res * 2 + 1):
                u, v = i / (res * 2), j / res * 0.5
                a, b = (u + v) % 1, (u - v) % 1
                d = math.sin(math.pi * a) * math.sin(math.pi * b)
                edge = min(1, min(i, nx * res * 2 - i, j, ny * res - j) / 2)
                row.append(bm.verts.new(G(x0 + u * px, y0 + v * 2 * py, z + puff * max(0, d) ** 0.6 * edge)))
            V.append(row)
        for j in range(len(V) - 1):
            for i in range(len(V[0]) - 1): bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
        rim = V[0] + [r[-1] for r in V[1:]] + V[-1][-2::-1] + [r[0] for r in V[-2:0:-1]]
        back = [bm.verts.new(v.co + Vector((0, depth, 0))) for v in rim]
        for i in range(len(rim)):
            k = (i + 1) % len(rim); bm.faces.new((rim[k], rim[i], back[i], back[k]))
        bm.faces.new(back[::-1])
        self.add(bm, mat, smooth=70)
        g = self.group; self.group = 'detail'
        for j in range(1, ny):
            for i in range(nx):
                bx = x0 + (i + (0.5 if j % 2 else 0)) * px
                if x0 + 0.05 < bx < x1 - 0.05: self.lathe([(z - 0.01, 0.016), (z + 0.012, 0.014), (z + 0.018, 0.004)], mat, bx, y0 + j * py, 6, axis='z')
        self.group = g

    def quad(self, x0, y0, x1, y1, z, mat, back=False):
        """Flat panel facing +Z (or -Z) with 0..1 UVs, for screens."""
        bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap')
        P = [(x0, y0, 0, 0), (x1, y0, 1, 0), (x1, y1, 1, 1), (x0, y1, 0, 1)]
        if back: P = [(x1, y0, 0, 0), (x0, y0, 1, 0), (x0, y1, 1, 1), (x1, y1, 0, 1)]
        f = bm.faces.new([bm.verts.new(G(x, y, z)) for x, y, _, _ in P])
        for l, (_, _, u, v) in zip(f.loops, P): l[uv].uv = (u, v)
        self.parts.append([bm, mat, 'code' if self.group == 'body' else self.group, 0])

    def text(self, s, x, y, z, h, mat, depth=0.006, back=False, spacing=1.1):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = h; cu.extrude = depth / 2; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
        cu.space_character = spacing; cu.resolution_u = 2
        o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        bpy.data.objects.remove(o); bpy.data.curves.remove(cu)
        for v in bm.verts:
            tx, ty, tz = v.co
            v.co = G(x - tx, y + ty, z - tz) if back else G(x + tx, y + ty, z + tz)
        return self.add(bm, mat, smooth=20)

    def frame(self, x0, y0, x1, y1, z, d, w, mat, bevel=0.006):
        """Four rails around an opening, standing `d` proud of the plane z (sign gives the side)."""
        if mat in GRAIN:
            # separate rails, so the grain follows each
            self.box(x0, y0, z, x1, y0 + w, z + d, mat, bevel); self.box(x0, y1 - w, z, x1, y1, z + d, mat, bevel)
            self.box(x0, y0 + w, z, x0 + w, y1 - w, z + d, mat, bevel); return self.box(x1 - w, y0 + w, z, x1, y1 - w, z + d, mat, bevel)
        # one ring with chamfered front edges, open at the back
        c = min(bevel, w * 0.3, abs(d) * 0.5); s = 1 if d > 0 else -1; zf = z + d
        R = lambda i, zz: [(x0 + i, y0 + i, zz), (x1 - i, y0 + i, zz), (x1 - i, y1 - i, zz), (x0 + i, y1 - i, zz)]
        rings = [R(0, z), R(0, zf - s * c), R(c, zf), R(w - c, zf), R(w, zf - s * c), R(w, z)]
        i = self.skin(rings, mat, caps=False, smooth=-50)
        bm = self.parts[i][0]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        top = max(bm.faces, key=lambda f: f.calc_center_median().y * -s)
        if top.normal.y * -s < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        return i

    def louvres(self, x0, x1, y0, y1, z, s, n, mat, back='rubber'):
        """Angled slats over a dark opening. s is the facing sign along Z."""
        self.box(x0, y0, z - s * 0.002, x1, y1, z + s * 0.004, back, -1)
        p = (y1 - y0) / n
        for k in range(n):
            y = y0 + k * p
            self.side([(z, y + p * 0.95), (z + s * 0.004, y + p), (z + s * 0.022, y + p * 0.25), (z + s * 0.018, y + p * 0.15)], x0, x1, mat, bevel=-1)

    def bolt(self, x, y, z, s=1, r=0.012, mat='steel', n=6):
        """A domed or hex head on a face looking along Z."""
        prof = [(z - s * 0.004, r), (z + s * r * 0.7, r * 0.7)]
        return self.lathe(prof if s > 0 else prof[::-1], mat, x, y, n, axis='z', wrap=False)

    def ring(self, c, rx, rz, r, mat, n=24, e=0.3, m=5):
        """Piping around a cushion, in the horizontal plane."""
        f = lambda v: math.copysign(abs(v) ** e, v)
        P = [(c[0] + rx * f(math.cos(i / n * 2 * math.pi)), c[1], c[2] + rz * f(math.sin(i / n * 2 * math.pi))) for i in range(n)]
        rings = []
        for i in range(n + 1):
            p = Vector(P[i % n]); t = (Vector(P[(i + 1) % n]) - Vector(P[(i - 1) % n])).normalized()
            o = Vector((t.z, 0, -t.x))
            rings.append([tuple(p + o * (math.cos(j / m * 2 * math.pi) * r) + Vector((0, math.sin(j / m * 2 * math.pi) * r, 0))) for j in range(m)])
        return self.skin(rings, mat, caps=False, smooth=100)

    # ------------------------------------------------------------ shared motifs
    def plate(self, sx, sz, h=0.05, r=0.08):
        """The loading plate every fragment stands on, with a lit seam."""
        self.plan(R4(-sx / 2, -sz / 2, sx / 2, sz / 2, r), 0, h, 'plate', bevel=0.012, seg=2)
        self.plan(R4(-sx / 2 - 0.004, -sz / 2 - 0.004, sx / 2 + 0.004, sz / 2 + 0.004, r), h * 0.35, h * 0.6, 'seam')
        return h

    def fray(self, x0, x1, z0, z1, y, cell, mat, rows=4, drift=14, rise=1.6):
        """A ragged top of cubes, then loose cubes drifting up into the void."""
        rnd = self.rnd; nx, nz = max(1, round((x1 - x0) / cell)), max(1, round((z1 - z0) / cell))
        cx, cz = (x1 - x0) / nx, (z1 - z0) / nz; seed = rnd.random() * 50
        for i in range(nx):
            for k in range(nz):
                px, pz = x0 + (i + 0.5) * cx, z0 + (k + 0.5) * cz
                hgt = int(clamp((noise.noise(Vector((px * 0.8 + seed, pz * 0.8, 0.3))) * 2.2 + 0.45) * rows + rnd.random() * 1.8, 0, rows))
                if hgt: self.box(px - cx / 2, y, pz - cz / 2, px + cx / 2, y + hgt * cell, pz + cz / 2, mat, 0.008)
                if rnd.random() < 0.12:
                    g = cell * 0.08; yy = y + hgt * cell
                    self.box(px - cx / 2 + g, yy, pz - cz / 2 + g, px + cx / 2 - g, yy + 0.012, pz + cz / 2 - g, 'seam', 0)
        old, self.group = self.group, 'drift'
        for i in range(drift):
            u = (i + rnd.random()) / drift
            s = cell * (0.9 - 0.6 * u) * rnd.uniform(0.7, 1.1)
            px, pz, py = rnd.uniform(x0, x1), rnd.uniform(z0, z1), y + rows * cell * 0.8 + u * rise
            j = self.mark()
            self.box(px - s / 2, py - s / 2, pz - s / 2, px + s / 2, py + s / 2, pz + s / 2, 'seam' if rnd.random() < 0.3 else mat, 0)
            self.move(j, yaw=rnd.uniform(-25, 25) * u, pitch=rnd.uniform(-20, 20) * u, about=(px, py, pz))
        self.group = old


def clamp(v, a, b): return max(a, min(b, v))


def slabs(P, x0, x1, y0, y1, z0, z1, mat, n, bevel=0.012, seg=2, gap=0.004):
    """A run of separate slabs with hairline joints."""
    w = (x1 - x0) / n
    for i in range(n): P.box(x0 + i * w + (gap / 2 if i else 0), y0, z0, x0 + (i + 1) * w - (gap / 2 if i < n - 1 else 0), y1, z1, mat, bevel, seg)


# ====================================================================== low cover
def counter():
    """Security desk from the government lobby."""
    P = Piece('counter', (3.2, 1.15, 0.8)); y = P.plate(3.2, 0.8)
    P.cbox(0, y, 0, 2.96, 0.1, 0.56, 'granite')
    P.cbox(0, 0.14, 0, 3.0, 0.04, 0.6, 'granite', 0.012, 2)
    P.cbox(0, 0.17, 0, 3.04, 0.86, 0.64, 'verde', 0.015, 2)
    for s in (-1, 1):
        z = s * 0.32
        for i in range(4):
            cx = -1.11 + i * 0.74
            P.frame(cx - 0.31, 0.3, cx + 0.31, 0.9, z, s * 0.035, 0.06, 'marble', 0.012)
            P.box(cx - 0.25, 0.36, z, cx + 0.25, 0.84, z + s * 0.012, 'verde', 0.004)
            P.box(cx - 0.19, 0.42, z + s * 0.01, cx + 0.19, 0.78, z + s * 0.026, 'verde', 0.012, 2)
        P.group = 'detail'
        for i in range(4):
            cx = -1.11 + i * 0.74
            P.frame(cx - 0.25, 0.36, cx + 0.25, 0.84, z + s * 0.01, s * 0.012, 0.012, 'brass', 0.003)
        for i in range(5):
            cx = -1.48 + i * 0.74
            for d in (-0.018, 0.018): P.box(cx + d - 0.008, 0.24, z, cx + d + 0.008, 0.96, z + s * 0.02, 'brass', 0.004)
        P.group = 'body'
        P.box(-1.53, 0.2, z - s * 0.01, 1.53, 0.225, z + s * 0.015, 'brass', 0.006)
        P.box(-1.53, 0.975, z - s * 0.01, 1.53, 1.0, z + s * 0.015, 'brass', 0.006)
    for s in (-1, 1):
        i = P.mark()
        P.frame(-0.22, 0.3, 0.22, 0.9, 1.52, 0.03, 0.05, 'marble', 0.01)
        P.box(-0.17, 0.35, 1.52, 0.17, 0.85, 1.535, 'verde', 0.008)
        P.move(i, yaw=90 * s)
    P.cbox(0, 1.03, 0, 3.1, 0.04, 0.7, 'brass', 0.01, 2)
    P.cbox(0, 1.065, 0, 3.14, 0.02, 0.74, 'granite', 0.006)
    slabs(P, -1.6, 1.6, 1.08, 1.15, -0.4, 0.4, 'marble', 3, 0.016)
    return P


def sofa():
    """Oxblood Chesterfield, kin to the armchairs Morpheus loads."""
    P = Piece('sofa', (2.8, 1.1, 1.0)); y = P.plate(2.8, 1.0)
    for sx in (-1.2, 0, 1.2):
        for sz in (-0.36, 0.36):
            P.lathe([(y, 0.03), (y + 0.012, 0.036), (y + 0.03, 0.055), (y + 0.05, 0.062), (y + 0.07, 0.058), (y + 0.085, 0.045), (y + 0.1, 0.05)], 'walnut', sx, sz, 14)
    b = y + 0.09
    P.cbox(0, b, 0.02, 2.5, 0.24, 0.84, 'leather', 0.03, 3)

    P.box(-1.2, b + 0.2, -0.42, 1.2, 1.0, -0.28, 'leather', 0.02)
    P.tufted(-1.12, 1.12, 0.5, 0.98, -0.27, 0.03, 'leather')
    i = P.mark(); P.tufted(-1.12, 1.12, 0.3, 0.9, 0.43, 0.03, 'leather', 0.3, 0.035, 3); P.move(i, yaw=180)
    # the back roll swells between the rows of buttons
    prof = [(-1.3, 0.02), (-1.29, 0.07), (-1.27, 0.1)]
    for k in range(37):
        t = k / 36; prof.append((-1.2 + 2.4 * t, 0.112 + 0.014 * abs(math.sin(t * 9 * math.pi)) ** 0.6))
    P.lathe(prof + [(1.27, 0.1), (1.29, 0.07), (1.3, 0.02)], 'leather', 1.0, -0.35, 18, axis='x')
    for i in range(3):
        cx, cy, cz = -0.72 + i * 0.72, b + 0.32, 0.12
        sag = lambda p, cx=cx, cy=cy, cz=cz, i=i: (p[0], p[1] - (0.022 * math.exp(-(((p[0] - cx) / 0.2) ** 2 + ((p[2] - cz) / 0.18) ** 2)) + 0.004 * noise.noise(Vector((p[0] * 9, i, p[2] * 9))) if p[1] > cy else 0), p[2])
        P.cushion((cx, cy, cz), (0.355, 0.1, 0.33), 'leather', 0.3, 24, 12, sag)
        P.group = 'detail'
        for d in (-0.055, 0.055): P.ring((cx, cy + d, cz), 0.343, 0.318, 0.008, 'leather', 24, m=4)
        P.group = 'body'
    for s in (-1, 1):
        P.cushion((s * 1.22, b + 0.34, 0.0), (0.13, 0.36, 0.45), 'leather', 0.3, 20, 12)
        prof = [(-0.44, 0.03), (-0.43, 0.09), (-0.41, 0.13)]
        for k in range(13):
            t = k / 12; prof.append((-0.36 + 0.74 * t, 0.148 + 0.012 * abs(math.sin(t * 3 * math.pi)) ** 0.6))
        P.lathe(prof + [(0.42, 0.15), (0.45, 0.14), (0.465, 0.12), (0.47, 0.1), (0.465, 0.07), (0.455, 0.04), (0.46, 0.015)], 'leather', s * 1.23, 0.86, 20, axis='z')
    P.group = 'detail'
    P.tube([(-1.2, b + 0.2, 0.438), (0, b + 0.2, 0.44), (1.2, b + 0.2, 0.438)], 0.008, 'leather', 5, 0)
    for i in range(30):
        P.bolt(-1.3 + i * 0.0897, b + 0.05, 0.44, 1, 0.011, 'brass')
    for s in (-1, 1):
        for k in range(12):
            a = k / 12 * 2 * math.pi
            P.bolt(s * 1.23 + math.cos(a) * 0.1, 0.86 + math.sin(a) * 0.1, 0.468, 1, 0.01, 'brass')
        P.lathe([(0.45, 0.022), (0.468, 0.02), (0.476, 0.006)], 'leather', s * 1.23, 0.86, 8, axis='z')
    for k in range(1, 9):
        P.lathe([(1.1, 0.016), (1.118, 0.014), (1.124, 0.004)], 'leather', -1.2 + k * 2.4 / 9, -0.35, 6)
    P.group = 'body'
    return P


def gun_case(P, x, y, z, L, H, D, mat, yaw=0):
    i = P.mark()
    P.cbox(0, 0, 0, L, H * 0.62, D, mat, 0.03, 2)
    P.cbox(0, H * 0.6, 0, L + 0.03, H * 0.045, D + 0.03, mat, 0.008)
    P.cbox(0, H * 0.64, 0, L + 0.016, H * 0.02, D + 0.016, 'rubber', -1)      # gasket
    P.cbox(0, H * 0.655, 0, L + 0.03, H * 0.045, D + 0.03, mat, 0.008)
    P.cbox(0, H * 0.68, 0, L, H * 0.32, D, mat, 0.035, 2)
    g = P.group; P.group = 'detail'
    n = max(3, int(L / 0.28))
    for k in range(n):
        rx = -L / 2 + 0.12 + k * (L - 0.24) / (n - 1)
        P.cbox(rx, H - 0.01, 0, 0.05, 0.025, D * 0.8, mat, 0.008)
        if k % 2 == 0 and not (L > 2 and abs(rx) < 0.3):
            for s in (-1, 1): P.cbox(rx, 0.04, s * D / 2, 0.05, H * 0.52, 0.025, mat, 0.008)
    for s in (-1, 1):
        for lx in ((-L * 0.3, L * 0.3) if L < 2 else (-L * 0.3, L * 0.3, -L * 0.1, L * 0.1)):
            P.cbox(lx, H * 0.48, s * (D / 2 + 0.015), 0.09, H * 0.3, 0.03, 'rubber', 0.008)
            P.cbox(lx, H * 0.56, s * (D / 2 + 0.03), 0.05, H * 0.16, 0.012, 'steel', 0.004)
            P.bolt(lx, H * 0.53, s * (D / 2 + 0.03), s, 0.008)
        for hx in ((-L * 0.18, L * 0.18) if L > 2 else (0,)):
            P.tube([(hx - 0.12, H * 0.36, s * D / 2), (hx - 0.1, H * 0.3, s * (D / 2 + 0.05)), (hx + 0.1, H * 0.3, s * (D / 2 + 0.05)), (hx + 0.12, H * 0.36, s * D / 2)], 0.016, 'rubber', 8, 3)
            for d in (-0.12, 0.12): P.cbox(hx + d, H * 0.36 - 0.03, s * (D / 2 + 0.005), 0.05, 0.06, 0.03, 'rubber', 0.008)
        if L < 2:
            P.lathe([(D / 2 - 0.005, 0.03), (D / 2 + 0.015, 0.03), (D / 2 + 0.02, 0.022)] if s > 0 else [(-D / 2 - 0.02, 0.022), (-D / 2 - 0.015, 0.03), (-D / 2 + 0.005, 0.03)], 'rubber', 0.26, H * 0.3, 10, axis='z')
    for s in (-1, 1):
        for t in (-1, 1):
            P.cbox(s * (L / 2 - 0.04), -0.005, t * (D / 2 - 0.04), 0.11, 0.09, 0.11, 'rubber', 0.02)
            P.cbox(s * (L / 2 - 0.04), H - 0.07, t * (D / 2 - 0.04), 0.1, 0.08, 0.1, 'rubber', 0.02)
        for t in (-0.12, 0.12): P.cbox(s * L / 2, 0.06, t, 0.025, H * 0.45, 0.05, mat, 0.008)
    P.group = g
    P.move(i, yaw=yaw, to=(x, y, z))


def cases():
    """Hard cases from the weapons program, stacked on a steel dolly."""
    P = Piece('cases', (3.0, 1.15, 0.9)); y = P.plate(3.0, 0.9)
    for sx in (-1.3, 1.3):
        for sz in (-0.32, 0.32):
            P.lathe([(sx - 0.03, 0.05), (sx - 0.02, 0.065), (sx + 0.02, 0.065), (sx + 0.03, 0.05)], 'rubber', y + 0.065, sz, 14, axis='x')
            P.lathe([(sx - 0.036, 0.025), (sx + 0.036, 0.025)], 'steel', y + 0.065, sz, 8, axis='x')
    P.cbox(0, y + 0.12, 0, 2.9, 0.045, 0.82, 'steel', 0.01)
    P.cbox(0, y + 0.16, 0, 2.88, 0.02, 0.8, 'deck', 0.004)
    b = y + 0.18
    gun_case(P, -0.72, b, 0, 1.4, 0.46, 0.76, 'olive')
    gun_case(P, 0.73, b, 0.01, 1.38, 0.46, 0.76, 'tan', 1.5)
    gun_case(P, 0.05, b + 0.47, 0, 2.5, 0.42, 0.7, 'olive', -1.2)
    P.group = 'detail'
    for x in (-0.95, 1.05):   # ratchet straps
        P.box(x - 0.03, b + 0.47, -0.385, x + 0.03, b + 0.912, 0.385, 'strap', 0.006)
        for s in (-1, 1):
            P.cbox(x, b + 0.6, s * 0.392, 0.085, 0.1, 0.025, 'steel', 0.006)
            P.cbox(x, b + 0.63, s * 0.408, 0.05, 0.09, 0.012, 'steel', 0.004)
    for s in (-1, 1):
        P.box(-0.22, b + 0.53, s * 0.35, 0.32, b + 0.65, s * 0.378, 'rubber', 0.005)
        P.text('ARMORY 07', 0.05, b + 0.588, s * 0.381, 0.075, 'letter', 0.004, back=s < 0)
        for k in range(8): P.bolt(-1.3 + k * 0.371, y + 0.142, s * 0.41, s, 0.01)
    P.group = 'body'
    return P


def crt(P, x, y, z, w, h, yaw=0, pitch=0):
    i = P.mark()
    P.front(R4(-w / 2, 0, w / 2, h, 0.03), 0.0, 0.08, 'beige', bevel=0.012, seg=2)
    P.front(R4(-w / 2 + 0.006, 0.006, w / 2 - 0.006, h - 0.006, 0.03), -0.012, 0.004, 'rubber', bevel=-1, n=1)     # case split
    r0, r1 = fillet(R4(-w * 0.46, h * 0.06, w * 0.46, h * 0.94, 0.04), 0, 2), fillet(R4(-w * 0.24, h * 0.25, w * 0.24, h * 0.7, 0.03), 0, 2)
    P.skin([[(a, b, -0.01) for a, b in r0], [(a, b, -0.1) for a, b in r0], [(a, b, -0.3) for a, b in r1]], 'beige', smooth=40)
    P.front(R4(-w * 0.43, h * 0.14, w * 0.43, h * 0.92, 0.02), 0.075, 0.086, 'rubber', bevel=-1, n=2)
    P.quad(-w * 0.4, h * 0.17, w * 0.4, h * 0.89, 0.09, 'screen')
    P.box(w * 0.25, h * 0.05, 0.078, w * 0.36, h * 0.09, 0.09, 'seam', 0)
    P.group = 'detail'
    for k in range(6): P.cbox(-0.15 + k * 0.06, h * 0.94 - 0.004, -0.055, 0.035, 0.008, 0.06, 'rubber', 0)
    for k in range(4): P.box(-w * 0.36 + k * 0.05, h * 0.05, 0.078, -w * 0.36 + k * 0.05 + 0.03, h * 0.095, 0.09, 'rubber', 0)
    for s in (-1, 1):
        for k in range(4): P.box(s * w * 0.455, h * (0.3 + k * 0.12), -0.085, s * w * 0.468, h * (0.36 + k * 0.12), -0.025, 'rubber', 0)
    P.group = 'body'
    P.move(i, yaw=yaw, pitch=pitch, to=(x, y, z))


def console():
    """Operator's station: a steel cabinet carrying a double-sided bank of monitors."""
    P = Piece('console', (2.6, 1.25, 0.9)); y = P.plate(2.6, 0.9)
    P.cbox(0, y, 0, 2.4, 0.08, 0.7, 'rubber')
    P.cbox(0, 0.13, 0, 2.5, 0.62, 0.8, 'cabinet', 0.015, 2)
    P.cbox(0, 0.75, 0, 2.6, 0.05, 0.9, 'steel', 0.012, 2)
    P.cbox(0, 0.735, 0, 2.54, 0.018, 0.84, 'rubber', 0.004)
    for s in (-1, 1):
        z = s * 0.4
        for i in range(3):
            cx = -0.8 + i * 0.8
            P.box(cx - 0.37, 0.18, z - s * 0.002, cx + 0.37, 0.7, z + s * 0.004, 'rubber', -1)     # door gap
            P.box(cx - 0.36, 0.19, z, cx + 0.36, 0.69, z + s * 0.018, 'cabinet', 0.008, 2)
            P.group = 'detail'
            P.louvres(cx - 0.26, cx + 0.1, 0.27, 0.57, z + s * 0.018, s, 7, 'cabinet')
            P.tube([(cx + 0.235, 0.36, z + s * 0.015), (cx + 0.235, 0.37, z + s * 0.05), (cx + 0.235, 0.51, z + s * 0.05), (cx + 0.235, 0.52, z + s * 0.015)], 0.011, 'steel', 8, 3)
            for hy in (0.25, 0.57): P.lathe([(hy, 0.012), (hy + 0.07, 0.012)], 'steel', cx - 0.362, z + s * 0.016, 8)
            P.bolt(cx + 0.235, 0.3, z + s * 0.018, s, 0.016, 'steel', 10)
            P.box(cx - 0.26, 0.6, z + s * 0.018, cx - 0.06, 0.64, z + s * 0.022, 'steel', 0)
            P.group = 'body'
            P.box(cx + 0.16, 0.6, z + s * 0.018, cx + 0.3, 0.63, z + s * 0.025, 'seam', 0)
    for s in (-1, 1):
        i = P.mark()
        P.box(-0.3, 0.2, 1.248, 0.3, 0.68, 1.254, 'rubber', -1); P.box(-0.29, 0.21, 1.25, 0.29, 0.67, 1.262, 'cabinet', 0.006)
        P.group = 'detail'
        for bx in (-0.26, 0.26):
            for by in (0.24, 0.64): P.bolt(bx, by, 1.262)
        P.group = 'body'
        P.move(i, yaw=90 * s)
    P.cbox(0, 0.8, 0, 2.3, 0.4, 0.12, 'rubber')
    for s in (-1, 1):
        for i in range(4):
            crt(P, -0.87 + i * 0.58, 0.8, s * 0.3, 0.54, 0.44, yaw=0 if s > 0 else 180)
    P.group = 'detail'
    for k, x in enumerate((-1.2, 1.2)):
        P.tube([(x * 0.95, 1.0, 0), (x * 1.08, 0.95, 0.1), (x * 1.1, 0.5, 0.15), (x * 1.07, 0.2, 0.05), (x * 1.03, 0.2, 0)], 0.022, 'rubber')
        P.tube([(x * 0.95, 0.95, -0.05), (x * 1.09, 0.85, -0.15), (x * 1.1, 0.4, -0.2), (x * 1.03, 0.3, -0.1)], 0.016, 'rubber')
        P.tube([(x * 0.95, 1.1, 0.03), (x * 1.1, 1.0, 0.0), (x * 1.11, 0.6, -0.02), (x * 1.04, 0.45, 0.0)], 0.012, 'rubber', 6)
    P.group = 'body'
    return P


# ====================================================================== tall cover
def fluted(P, y0, y1, R, n=16, depth=0.045, ends=(True, True)):
    """One drum of a fluted shaft. Flutes are concave channels between flat fillets."""
    prof = [(0.0, 0), (0.14, 0), (0.2, 0.45), (0.32, 0.8), (0.5, 1), (0.68, 0.8), (0.8, 0.45), (0.86, 0)]
    N = n * len(prof)
    st = [(y0, 0.985, 0 if ends[0] else 1), (y0 + 0.012, 1, 0 if ends[0] else 1)]
    if ends[0]: st += [(y0 + 0.08, 1, 0), (y0 + 0.11, 1, 0.7), (y0 + 0.15, 1, 1)]
    st += [(y0 + (y1 - y0) * t, 1, 1) for t in (0.35, 0.65)]
    if ends[1]: st += [(y1 - 0.15, 1, 1), (y1 - 0.11, 1, 0.7), (y1 - 0.08, 1, 0)]
    st += [(y1 - 0.012, 1, 0 if ends[1] else 1), (y1, 0.985, 0 if ends[1] else 1)]
    rings = []
    for h, k, d in st:
        r = R(h) * k; ring = []
        for i in range(n):
            for t, q in prof:
                a = (i + t) * 2 * math.pi / n; rr = r - depth * q * d; ring.append((math.cos(a) * rr, h, math.sin(a) * rr))
        rings.append(ring)
    i = P.skin(rings, 'marble', smooth=60); P.wrap(i, 'y', 0, 0, R(y0))
    # the channels hold a little shade and grime
    bm = P.parts[i][0]; inner = bmesh.new(); src = bm.loops.layers.uv.active; dst = inner.loops.layers.uv.new('UVMap'); vm = {}; gone = []
    for f in bm.faces:
        c = f.calc_center_median(); r = R(c.z)
        if abs(f.normal.z) < 0.8 and y0 + 0.02 < c.z < y1 - 0.02 and math.hypot(c.x, c.y) < r - depth * 0.2:
            for v in f.verts:
                if v not in vm: vm[v] = inner.verts.new(v.co)
            nf = inner.faces.new([vm[v] for v in f.verts])
            for l, nl in zip(f.loops, nf.loops): nl[dst].uv = l[src].uv
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    P.parts.append([inner, 'flute', P.group, 60])


def column():
    """Fluted lobby column whose capital was never finished loading."""
    P = Piece('column', (1.3, 4.4, 1.3)); y = P.plate(1.4, 1.4, r=0.12)
    P.cbox(0, y, 0, 1.34, 0.08, 1.34, 'verde', 0.015, 2)
    P.cbox(0, 0.12, 0, 1.28, 0.4, 1.28, 'verde', 0.015, 2)
    P.cbox(0, 0.51, 0, 1.32, 0.04, 1.32, 'brass', 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): P.box(sx * 0.002, 0.55, sz * 0.002, sx * 0.68, 0.63, sz * 0.68, 'marble', 0.018, 2)
    P.lathe([(0.63, 0.6), (0.65, 0.615), (0.68, 0.622), (0.71, 0.615), (0.74, 0.6), (0.755, 0.575), (0.76, 0.575), (0.775, 0.55), (0.8, 0.538), (0.82, 0.54), (0.835, 0.555), (0.85, 0.57), (0.875, 0.572), (0.9, 0.56), (0.915, 0.535), (0.93, 0.52)], 'marble', n=48)
    R = lambda h: 0.52 - 0.04 * max(0, (h - 1.6) / 2.1) ** 1.3
    cuts = [0.93, 1.63, 2.65, 3.72]
    for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
        fluted(P, a, b, R, ends=(k == 0, k == 2))
    P.lathe([(3.7, 0.49), (3.72, 0.52), (3.78, 0.52), (3.8, 0.49)], 'brass', n=40)
    P.lathe([(1.59, 0.52), (1.6, 0.535), (1.66, 0.535), (1.67, 0.52)], 'brass', n=40)
    P.lathe([(2.63, R(2.65) - 0.03), (2.67, R(2.65) - 0.03)], 'flute', n=32)
    for k in range(4):
        i = P.mark()
        P.frame(-0.5, 0.17, 0.5, 0.47, 0.64, 0.025, 0.05, 'marble', 0.01)
        P.box(-0.45, 0.22, 0.64, 0.45, 0.42, 0.652, 'marble', 0.008)
        P.group = 'detail'
        P.front([(0, 0.25), (0.2, 0.32), (0, 0.39), (-0.2, 0.32)], 0.65, 0.664, 'verde', bevel=0.005)
        P.group = 'body'
        P.move(i, yaw=90 * k)
    P.cbox(0, 3.8, 0, 1.0, 0.2, 1.0, 'marble', 0.015, 2)
    P.fray(-0.5, 0.5, -0.5, 0.5, 4.0, 0.25, 'marble', rows=4, drift=16, rise=2.4)
    return P


def wall():
    """A length of subway platform wall between riveted girders."""
    P = Piece('wall', (6.0, 3.4, 0.6)); y = P.plate(6.0, 0.6, r=0.05)
    slabs(P, -2.75, 2.75, y, 0.35, -0.22, 0.22, 'granite', 5, 0.012, 1, 0.008)
    P.cbox(0, y, 0, 5.48, 0.29, 0.42, 'rubber', -1)
    P.cbox(0, 0.35, 0, 5.5, 0.85, 0.4, 'gtile', 0.005)
    P.cbox(0, 1.2, 0, 5.5, 0.06, 0.46, 'granite', 0.018, 2)
    P.cbox(0, 1.17, 0, 5.5, 0.035, 0.43, 'granite', 0.01)
    P.cbox(0, 1.26, 0, 5.5, 1.74, 0.38, 'tile', 0.005)
    P.cbox(0, 2.62, 0, 5.5, 0.16, 0.41, 'gtile', 0.012, 2)
    for s in (-1, 1):
        z = s * 0.19
        P.box(-1.5, 1.85, z, 1.5, 2.45, z + s * 0.02, 'granite', 0.008)
        P.frame(-1.5, 1.85, 1.5, 2.45, z + s * 0.015, s * 0.04, 0.07, 'granite', 0.012)
        P.box(-1.43, 1.92, z + s * 0.02, 1.43, 2.38, z + s * 0.03, 'sign', 0.004)
        P.text('CONSTRUCT', 0, 2.14, z + s * 0.035, 0.34, 'letter', 0.008, back=s < 0, spacing=1.25)
        for x in (-2.15, 2.15):
            P.box(x - 0.36, 1.45, z, x + 0.36, 2.45, z + s * 0.03, 'steel', 0.01)
            P.frame(x - 0.37, 1.44, x + 0.37, 2.46, z + s * 0.02, s * 0.04, 0.06, 'steel', 0.01)
            P.quad(x - 0.31, 1.5, x + 0.31, 2.4, z + s * 0.036, 'screen', back=s < 0)
            P.group = 'detail'
            for dx in (-0.34, 0.34):
                for by in (1.47, 2.43): P.bolt(x + dx, by, z + s * 0.06, s, 0.012)
            # conduit dropping from each screen to the dado
            P.tube([(x, 1.45, z + s * 0.02), (x, 1.26, z + s * 0.02)], 0.016, 'steel', 8, 0)
            P.cbox(x, 1.33, z + s * 0.02, 0.07, 0.03, 0.05, 'steel', 0.006)
            P.group = 'body'
    for s in (-1, 1):
        x = s * 2.86
        P.box(x - 0.14, y, -0.28, x + 0.14, 3.4, -0.22, 'girder', 0.01, 2); P.box(x - 0.14, y, 0.22, x + 0.14, 3.4, 0.28, 'girder', 0.01, 2)
        P.box(x - 0.03, y, -0.22, x + 0.03, 3.4, 0.22, 'girder', 0.006)
        P.box(x - 0.14, 3.36, -0.3, x + 0.14, 3.42, 0.3, 'girder', 0.01)
        P.box(x - 0.17, y, -0.33, x + 0.17, y + 0.04, 0.33, 'girder', 0.01)
        for t in (-1, 1):
            for d in (-1, 1): P.side([(t * 0.28, y + 0.04), (t * 0.33, y + 0.04), (t * 0.28, y + 0.3)], x + d * 0.1 - 0.012, x + d * 0.1 + 0.012, 'girder', bevel=0.004)
            P.box(x - 0.13, 1.62, t * 0.28, x + 0.13, 1.98, t * 0.3, 'girder', 0.006)       # splice plate
        for hy in (0.9, 2.5): P.box(x - 0.13, hy, -0.22, x + 0.13, hy + 0.03, 0.22, 'girder', 0.006)
        P.group = 'detail'
        for k in range(12):
            for t in (-1, 1):
                for d in (-0.08, 0.08):
                    by = 0.42 + k * 0.25; P.bolt(x + d, by, t * (0.3 if 1.62 < by < 1.98 else 0.28), t, 0.018, 'girder')
        P.group = 'body'
    P.fray(-2.7, 2.7, -0.19, 0.19, 3.0, 0.19, 'tile', rows=4, drift=22, rise=1.8)
    return P


def shoji():
    """A bay of the dojo: timber frame, paper screens, a short tiled eave."""
    P = Piece('shoji', (5.0, 3.2, 0.5)); y = P.plate(5.0, 0.5, r=0.05)
    P.cbox(0, y, 0, 4.9, 0.12, 0.4, 'timber', 0.012, 2)
    P.cbox(0, 0.17, 0, 4.7, 0.75, 0.2, 'oak', 0.01)
    P.cbox(0, 0.92, 0, 4.8, 0.08, 0.26, 'timber', 0.012, 2)
    P.cbox(0, 1.0, 0, 4.7, 1.7, 0.04, 'paper', 0)
    P.cbox(0, 2.7, 0, 5.0, 0.18, 0.3, 'timber', 0.015, 2)
    for i in range(5):
        x = -2.38 + i * 1.19
        w = 0.2 if i in (0, 4) else 0.12; d = 0.3 if i in (0, 4) else 0.26
        P.cbox(x, y, 0, w, 2.75, d, 'timber', 0.015, 2)
        P.group = 'detail'
        for hy in (0.2, 2.56): P.cbox(x, hy, 0, w + 0.012, 0.07, d + 0.012, 'plate', 0.004)     # iron straps
        P.group = 'body'
    for i in range(4):
        cx = -1.785 + i * 1.19
        # screen stiles and rails
        P.frame(cx - 0.54, 1.0, cx + 0.54, 2.7, -0.045, 0.09, 0.05, 'oak', 0.008)
    P.group = 'detail'
    for i in range(4):
        cx = -1.785 + i * 1.19
        for k in (-1, 0, 1): P.cbox(cx + k * 0.25, 1.04, 0, 0.024, 1.62, 0.07, 'timber', 0.005)
        for k in range(1, 6): P.cbox(cx, 1.0 + k * 0.283, 0, 1.0, 0.024, 0.064, 'timber', 0.005)
        for s in (-1, 1):
            P.frame(cx - 0.44, 0.28, cx + 0.44, 0.82, s * 0.1, s * 0.03, 0.06, 'timber', 0.01)
            for k in range(3):
                px = cx - 0.38 + k * 0.76 / 3
                P.box(px + 0.003, 0.34, s * 0.1, px + 0.76 / 3 - 0.003, 0.76, s * 0.114, 'oak', 0.006)
    for k in range(17):
        P.cbox(-2.4 + k * 0.3, 2.88, 0, 0.07, 0.08, 0.66, 'timber', 0.01)
    P.group = 'body'
    P.side([(-0.4, 2.95), (0.4, 2.95), (0.42, 2.99), (0.05, 3.17), (-0.05, 3.17), (-0.42, 2.99)], -2.6, 2.6, 'kawara', bevel=0.01)
    # rows of round cover tiles down both slopes, each ending in a disc
    for k in range(26):
        x = -2.5 + k * 0.2
        for s in (-1, 1):
            i = P.mark()
            arc = lambda zz, r: [(math.cos(a) * r, math.sin(a) * r - 0.01, zz) for a in (math.pi * (j / 5 * 1.2 - 0.1) for j in range(6))]
            P.skin([arc(0, 0.045), arc(0.2, 0.05), arc(0.2, 0.045), arc(0.4, 0.05), arc(0.4, 0.058), arc(0.43, 0.058)], 'kawara', smooth=60)
            P.move(i, pitch=26, yaw=0 if s > 0 else 180, to=(x, 3.165, s * 0.06))
    P.cbox(0, 3.15, 0, 5.3, 0.07, 0.16, 'kawara', 0.015)
    P.lathe([(-2.66, 0.05), (-2.64, 0.065), (2.64, 0.065), (2.66, 0.05)], 'kawara', 3.23, 0, 10, axis='x')
    for s in (-1, 1): P.cbox(s * 2.6, 3.14, 0, 0.1, 0.2, 0.2, 'kawara', 0.03, 2)
    # one end unravels
    P.group = 'drift'
    for i in range(14):
        u = i / 14; s = 0.16 * (1 - 0.6 * u)
        px, py, pz = 2.0 + u * 1.0 + P.rnd.uniform(-0.3, 0.3), 3.4 + u * 1.4, P.rnd.uniform(-0.3, 0.3)
        j = P.mark(); P.cbox(px, py, pz, s, s, s, 'seam' if i % 3 == 0 else 'oak', 0); P.move(j, yaw=u * 40, pitch=u * 25, about=(px, py, pz))
    P.group = 'body'
    return P


def booth():
    """Hardline kiosk: an armoured phone booth with lit signage on every side."""
    P = Piece('booth', (1.2, 2.7, 1.2)); y = P.plate(1.3, 1.3, r=0.1)
    P.cbox(0, y, 0, 1.16, 0.12, 1.16, 'plate', 0.015, 2)
    P.cbox(0, 0.17, 0, 1.04, 2.1, 1.04, 'kiosk', 0.02, 2)
    for sx in (-1, 1):
        for sz in (-1, 1):
            P.cbox(sx * 0.53, 0.17, sz * 0.53, 0.12, 2.15, 0.12, 'steel', 0.02, 2)
            for hy in (0.17, 2.18): P.cbox(sx * 0.53, hy, sz * 0.53, 0.15, 0.1, 0.15, 'steel', 0.015)
    i0 = P.mark()
    P.box(-0.42, 0.28, 0.518, 0.42, 1.04, 0.524, 'plate', -1)
    P.box(-0.41, 0.29, 0.52, 0.41, 1.03, 0.535, 'kiosk', 0.006)
    P.frame(-0.41, 0.29, 0.41, 1.03, 0.53, 0.025, 0.07, 'kiosk', 0.01)
    P.box(-0.41, 1.09, 0.52, 0.41, 2.16, 0.535, 'steel', 0.008)
    P.frame(-0.41, 1.09, 0.41, 2.16, 0.53, 0.035, 0.06, 'steel', 0.01)
    P.quad(-0.35, 1.15, 0.35, 2.1, 0.542, 'screen')
    P.group = 'detail'
    for k in (1, 2): P.box(-0.36, 1.15 + k * 0.316 - 0.012, 0.54, 0.36, 1.15 + k * 0.316 + 0.012, 0.558, 'steel', 0.005)
    P.box(-0.012, 1.15, 0.54, 0.012, 2.1, 0.556, 'steel', 0.005)
    P.louvres(-0.26, 0.26, 0.44, 0.74, 0.535, 1, 6, 'kiosk', 'plate')
    P.box(-0.14, 0.82, 0.535, 0.14, 0.9, 0.545, 'steel', 0.004)
    for bx in (-0.375, 0.375):
        for by in (0.325, 0.66, 0.995): P.bolt(bx, by, 0.555, 1, 0.012)
    P.tube([(0.44, 1.2, 0.52), (0.44, 1.22, 0.58), (0.44, 1.5, 0.58), (0.44, 1.52, 0.52)], 0.012, 'steel', 8, 3)
    P.group = 'body'
    P.box(-0.5, 2.3, 0.56, 0.5, 2.56, 0.6, 'sign', 0.008)
    P.frame(-0.52, 2.285, 0.52, 2.575, 0.57, 0.045, 0.025, 'steel', 0.006)
    P.text('PHONE', 0, 2.425, 0.605, 0.2, 'lamp', 0.008, spacing=1.3)
    i1 = P.mark()
    for k in (1, 2, 3): P.copy(i0, i1, yaw=90 * k)
    P.cbox(0, 2.27, 0, 1.16, 0.32, 1.16, 'kiosk', 0.015, 2)
    P.cbox(0, 2.25, 0, 1.2, 0.03, 1.2, 'steel', 0.008)
    P.cbox(0, 2.59, 0, 1.3, 0.06, 1.3, 'steel', 0.018, 2)
    P.cbox(0, 2.65, 0, 1.16, 0.04, 1.16, 'kiosk', 0.012)
    P.lathe([(2.69, 0.7), (2.76, 0.5), (2.8, 0.25)], 'kiosk', n=4, rot=math.pi / 4)
    return P


# ====================================================================== hazard and boundary
def charge():
    """Volatile cell. The only saturated red-orange cylinder in the arena."""
    P = Piece('charge', (0.8, 1.25, 0.8))
    P.lathe([(0, 0.36), (0.03, 0.4), (0.14, 0.4), (0.17, 0.34)], 'plate', n=8, rot=math.pi / 8)
    P.lathe([(0.17, 0.3), (0.2, 0.32), (0.42, 0.32), (0.43, 0.335), (0.455, 0.335), (0.465, 0.32), (0.465, 0.25)], 'red', n=32)
    P.lathe([(0.46, 0.24), (0.79, 0.24)], 'hot', n=24)
    P.lathe([(0.785, 0.25), (0.785, 0.32), (0.795, 0.335), (0.82, 0.335), (0.83, 0.32), (1.02, 0.32), (1.06, 0.3), (1.1, 0.26), (1.125, 0.2), (1.135, 0.14)], 'red', n=32)
    for y0, y1 in ((0.26, 0.36), (0.88, 0.97)):
        P.lathe([(y0, 0.318), (y0 + 0.005, 0.325), (y1 - 0.005, 0.325), (y1, 0.318)], 'hazard', n=32)
    for k in range(6):
        a = k * math.pi / 3; c, s = math.cos(a), math.sin(a)
        P.tube([(c * 0.3, 0.39, s * 0.3), (c * 0.355, 0.5, s * 0.355), (c * 0.355, 0.75, s * 0.355), (c * 0.3, 0.86, s * 0.3)], 0.022, 'plate', 8, 3)
    P.lathe([(1.12, 0.08), (1.2, 0.08), (1.2, 0.12), (1.21, 0.13), (1.24, 0.13), (1.25, 0.12), (1.25, 0.05)], 'steel', n=16)
    P.group = 'detail'
    for hy in (0.56, 0.69): P.lathe([(hy, 0.24), (hy + 0.006, 0.252), (hy + 0.02, 0.252), (hy + 0.026, 0.24)], 'plate', n=24, caps=False)
    for k in range(12):
        i = P.mark()
        for y0, y1 in ((0.265, 0.355), (0.885, 0.965)): P.front([(-0.03, y0), (0.03, y0), (0.075, y1), (0.015, y1)], 0.318, 0.33, 'rubber')
        P.move(i, yaw=k * 30)
        a = (k + 0.5) * math.pi / 6
        P.lathe([(0.46, 0.016), (0.478, 0.016), (0.482, 0.01)], 'steel', math.cos(a) * 0.3, math.sin(a) * 0.3, 6)
        P.lathe([(0.768, 0.01), (0.772, 0.016), (0.79, 0.016)], 'steel', math.cos(a) * 0.3, math.sin(a) * 0.3, 6)
    for k in range(8):
        a = k * math.pi / 4
        P.lathe([(0.15, 0.018), (0.175, 0.018), (0.18, 0.012)], 'steel', math.cos(a) * 0.345, math.sin(a) * 0.345, 6)
    P.group = 'body'
    return P


def pylon():
    """Boundary marker: a pale monolith split by a seam of code."""
    P = Piece('pylon', (0.8, 5.0, 0.8))
    P.plan(R4(-0.6, -0.6, 0.6, 0.6, 0.15), 0, 0.12, 'plate', bevel=0.02, seg=2)
    P.plan(R4(-0.54, -0.4, 0.54, 0.4, 0.08), 0.12, 0.2, 'plate', bevel=0.015)
    X = lambda h: 0.5 - 0.14 * (h - 0.12) / 4.08
    for s in (-1, 1):
        P.front([(s * 0.12, 0.12), (s * 0.48, 0.12), (s * 0.34, 4.2), (s * 0.12, 4.62)], -0.3, 0.3, 'plate', bevel=-1)
        cuts = [0.2, 1.3, 2.4, 3.4]
        for a, b in zip(cuts, cuts[1:]):
            a, b = a + 0.012, b - 0.012
            P.front([(s * 0.1, a), (s * X(a), a), (s * X(b), b), (s * 0.1, b)], -0.32, 0.32, 'shell', bevel=0.025, seg=2)
        P.front([(s * 0.1, 3.412), (s * X(3.412), 3.412), (s * 0.36, 4.2), (s * 0.1, 4.7)], -0.32, 0.32, 'shell', bevel=0.025, seg=2)
        P.front([(s * 0.2, 0.5), (s * 0.36, 0.5), (s * 0.28, 3.6), (s * 0.2, 3.7)], -0.335, 0.335, 'plate', bevel=0.008)
    P.box(-0.13, 0.12, -0.18, 0.13, 4.4, 0.18, 'seam', 0)
    P.group = 'drift'
    for i in range(6):
        s = 0.22 - i * 0.03; P.cbox(0, 4.8 + i * 0.42, 0, s, s, s, 'seam' if i % 2 else 'shell', 0)
    P.group = 'body'
    return P


ALL = [counter, sofa, cases, console, column, wall, shoji, booth, charge, pylon]


# ====================================================================== assembly
def material(k):
    mid, p = MATS[k]
    if mid is None: return mxb.mat('arena_' + k, '#06140c', 0.2, 0, emit=p['tint'], emit_k=0.5)   # drawn live by combat/props.js
    m = mxb.lib(mid, k, **p)
    if mid in ('emissive', 'screen'):
        b = m.node_tree.nodes.get('Principled BSDF')
        b.inputs['Emission Color'].default_value = (*mxb._hex(p['tint']), 1); b.inputs['Emission Strength'].default_value = 1.5
    return m


def face_uvs(bm, m, rnd):
    """Metre UVs for one part: box projection, grain along the length of timber, marble kept inside a slab."""
    co = [v.co for v in bm.verts]
    lo = Vector([min(c[i] for c in co) for i in range(3)]); hi = Vector([max(c[i] for c in co) for i in range(3)]); ext = hi - lo
    slab = SLAB.get(m); out = {}
    off = [(rnd.random() * 3, rnd.random() * 3) for _ in range(3)]
    pick = [(rnd.randrange(2), rnd.randrange(2), rnd.random(), rnd.random()) for _ in range(3)]
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = ((1, 2), (0, 2), (0, 1))[ax]
        if m in GRAIN and ext[a] > ext[b] * 1.2: a, b = b, a
        if slab:
            room = slab * 0.94; k = min(1, room / max(ext[a], ext[b], 1e-6)); i, j, s, t = pick[ax]
            u0 = i * slab + slab * 0.03 + s * (room - ext[a] * k); v0 = j * slab + slab * 0.03 + t * (room - ext[b] * k)
            out[f] = [(u0 + (l.vert.co[a] - lo[a]) * k, v0 + (l.vert.co[b] - lo[b]) * k) for l in f.loops]
        elif m in GRAIN: out[f] = [(l.vert.co[a] + off[ax][0], l.vert.co[b] + off[ax][1]) for l in f.loops]
        else: out[f] = [(l.vert.co[a], l.vert.co[b]) for l in f.loops]
    return out


def hard_normals(bm, lim):
    """Per-corner normals that favour large faces: flats stay flat and bevels roll between them."""
    area = {}
    for f0 in bm.faces:
        if f0 in area: continue
        reg, stack = [f0], [f0]; area[f0] = 0
        while stack:
            f = stack.pop()
            for e in f.edges:
                for o in e.link_faces:
                    if o not in area and o.normal.dot(f0.normal) > 0.9995: area[o] = 0; reg.append(o); stack.append(o)
        t = sum(f.calc_area() for f in reg)
        for f in reg: area[f] = t
    out = {}
    for v in bm.verts:
        left = set(v.link_loops)
        while left:
            l0 = left.pop(); fan = [l0]; stack = [l0]
            while stack:
                l = stack.pop()
                for e in (l.edge, l.link_loop_prev.edge):
                    if len(e.link_faces) != 2 or e.calc_face_angle(0) > lim: continue
                    for r in e.link_loops:
                        o = r if r.vert is v else r.link_loop_next
                        if o in left: left.remove(o); fan.append(o); stack.append(o)
            big = max(area[l.face] for l in fan) or 1e-12; acc = Vector()
            for l in fan: acc += l.face.normal * ((area[l.face] / big) ** 1.5 * l.calc_angle() + 1e-4)
            acc = acc.normalized() if acc.length > 1e-9 else l0.face.normal.copy()
            for l in fan: out[l] = acc
    return out


def assemble(P):
    root = bpy.data.objects.new(P.name, None); bpy.context.scene.collection.objects.link(root)
    root['size'] = list(P.size)
    objs = {}; rnd = random.Random(P.name + 'uv')
    for g in ('body', 'detail', 'code', 'drift'):
        parts = [p for p in P.parts if p[2] == g]
        if not parts: continue
        out = bmesh.new(); uv = out.loops.layers.uv.new('UVMap'); mats = []
        nl_ = out.loops.layers.float_vector.new('nrm')
        for bm, m, _, sm in parts:
            if m not in mats: mats.append(m)
            src = bm.loops.layers.uv.active
            bm.normal_update()
            vm = {v: out.verts.new(v.co) for v in bm.verts}
            lim = math.radians(abs(sm))
            uvs = None if src else face_uvs(bm, m, rnd)
            nrm = hard_normals(bm, lim) if sm < 0 else None
            for f in bm.faces:
                try: nf = out.faces.new([vm[v] for v in f.verts])
                except ValueError: continue
                nf.material_index = mats.index(m); nf.smooth = sm != 0
                for k, (l, nl) in enumerate(zip(f.loops, nf.loops)):
                    nl[uv].uv = l[src].uv if src else uvs[f][k]
                    nl[nl_] = nrm[l] if nrm else (0, 0, 0)
            for e in bm.edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim:
                    ne = out.edges.get([vm[v] for v in e.verts])
                    if ne: ne.smooth = False
            bm.free()
        me = bpy.data.meshes.new(f'{P.name}_{g}'); out.to_mesh(me); out.free()
        at = me.attributes['nrm']; N = [tuple(d.vector) for d in at.data]; me.attributes.remove(at)
        if any(n != (0, 0, 0) for n in N): me.normals_split_custom_set(N)   # zero keeps the automatic normal
        for m in mats: me.materials.append(material(m))
        o = bpy.data.objects.new(f'{P.name}_{g}', me); bpy.context.scene.collection.objects.link(o)
        o.parent = root; o['part'] = g
        if g in ('code', 'drift'): o['noshadow'] = 1
        if g == 'drift': o['pom'] = 0
        objs[g] = o
    return root, objs


def preview(built, path):
    os.makedirs(path, exist_ok=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 640, 480
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.8, 0.8, 0.8, 1)
    ld = bpy.data.lights.new('s', 'SUN'); ld.energy = 3; lo = bpy.data.objects.new('s', ld); sc.collection.objects.link(lo); lo.rotation_euler = (0.7, 0.2, 0.6)
    cd = bpy.data.cameras.new('c'); cd.lens = 50; cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
    for P, root, objs in built:
        for Q, _, o2 in built:
            for o in o2.values(): o.hide_render = Q is not P
        c = G(0, P.size[1] * 0.55, 0); L = math.sqrt(sum(v * v for v in P.size))
        cam.location = c + Vector((0.6, -1, 0.35)).normalized() * L * 1.7
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(path, P.name + '.png'); bpy.ops.render.render(write_still=True)
    for o in (lo, cam): bpy.data.objects.remove(o)


def main():
    mxb.reset()
    built = []
    for fn in ALL:
        if A.only and fn.__name__ not in A.only.split(','): continue
        P = fn(); root, objs = assemble(P); built.append((P, root, objs))
        print(P.name, {g: mxb.tris([o]) for g, o in objs.items()}, flush=True)
    if A.preview: preview(built, A.preview)
    if A.only: return
    out = os.path.join(mxb.GAME, A.out)
    pack = os.environ.get('GLTFPACK') or shutil.which('gltfpack') or '/tmp/gt/node_modules/.bin/gltfpack'
    if not os.path.exists(pack): mxb.export(out); return
    raw = os.path.join(tempfile.mkdtemp(), 'raw.glb'); mxb.export(raw)
    subprocess.run([pack, '-i', raw, '-o', out, '-kn', '-km', '-ke', '-cc', '-kv', '-vpf', '-vtf'], check=True)
    print(f'packed {out} {os.path.getsize(out) / 1024:.0f} KiB')


main()
