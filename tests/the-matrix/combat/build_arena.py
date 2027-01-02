"""Builds the Construct arena pieces into games/the-matrix/assets/combat/arena.glb.

    blender -b --python tests/the-matrix/combat/build_arena.py -- [--preview /tmp/arena] [--only column]

Every piece is a fragment of a remembered place loaded into the white void. Each stands on the same
graphite loading plate, and the tall ones fray into loose cubes where the program stops drawing them.
Surfaces use the shared material library, so the file carries geometry only.
Each piece is a root node named after its id (origin at base centre, +Z front) with children
`body`, `detail` (dropped on low tiers), `code` (lit seams and screens) and `drift` (floating cubes).
Sizes must match PIECES in games/the-matrix/combat/arena.js.
"""
import bpy, bmesh, sys, os, math, argparse, random, shutil, subprocess, tempfile
from mathutils import Vector, Matrix, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../tools'))
import mxb
from mxb import G
from gunkit import fillet, spline

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='assets/combat/arena.glb')
ap.add_argument('--preview'); ap.add_argument('--only')
A = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

# name: (library id, params). Tints double as the colour on renderers without the library.
MATS = {
    'plate': ('metal_dark', dict(tint='#3a403e', rough=0.45, grime=0.05)),
    'seam': ('emissive', dict(tint='#3dff8a', emit_k=1.6)),
    'screen': (None, dict(tint='#5dffa0')),
    'marble': ('marble', dict(tint='#c6c0b2', rough=0.3, reflect=0)),
    'verde': ('marble_dark', dict(tint='#4f6b5c', rough=0.28, reflect=0)),
    'granite': ('granite', dict(tint='#8d8a84', rough=0.35, reflect=0)),
    'brass': ('brass', dict(tint='#c9a45c', rough=0.32)),
    'leather': ('leather_red', dict(tint='#7a1f1a', rough=0.42)),
    'walnut': ('wood_dark', dict(tint='#5a3a26')),
    'oak': ('wood_light', dict(tint='#b08a5c')),
    'timber': ('wood_dark', dict(tint='#6e4c34')),
    'paper': ('paper_screen', dict(tint='#e6dcc4', glow=0.25)),
    'olive': ('plastic', dict(tint='#6f7656', rough=0.55)),
    'tan': ('plastic', dict(tint='#a08a66', rough=0.55)),
    'rubber': ('rubber', dict(tint='#2a2b2b')),
    'steel': ('metal_brushed', dict(tint='#a4a8a8', rough=0.4)),
    'beige': ('plastic_beige', dict(tint='#c8bda0')),
    'cabinet': ('metal_painted', dict(tint='#7d8a86', wear=0.15, grime=0.05)),
    'tile': ('tile_white', dict(tint='#c9c6b6', grime=0.12)),
    'gtile': ('tile_green', dict(tint='#4d7a62')),
    'girder': ('metal_painted', dict(tint='#56705f', wear=0.3)),
    'sign': ('paint', dict(tint='#1f2a26', rough=0.4)),
    'letter': ('paint', dict(tint='#ece8dc', rough=0.4)),
    'kiosk': ('metal_painted', dict(tint='#8c9a9c', wear=0.2, grime=0.08)),
    'lamp': ('emissive', dict(tint='#fff1d0', emit_k=1.2)),
    'red': ('metal_painted', dict(tint='#c8321e', wear=0.2, grime=0.05)),
    'hazard': ('paint', dict(tint='#f0b323', rough=0.45)),
    'hot': ('emissive', dict(tint='#ff5a2a', emit_k=2.0)),
    'shell': ('paint', dict(tint='#9aa39f', rough=0.5)),
}


def R4(a0, b0, a1, b1, r=0.0):
    return [(a0, b0, r), (a1, b0, r), (a1, b1, r), (a0, b1, r)]


class Piece:
    def __init__(self, name, size):
        self.name, self.size = name, size
        self.parts = []          # (bm, mat, group, smooth)
        self.group = 'body'
        self.rnd = random.Random(name)

    def add(self, bm, mat, bevel=0.0, seg=1, smooth=35, group=None):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bevel > 0:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40)]
            if es: bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)
        g = group or ('code' if MATS[mat][0] in ('emissive', None) and self.group == 'body' else self.group)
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
        return self.add(bm, mat, bevel, seg, smooth)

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

    def lathe(self, prof, mat, x=0, z=0, n=24, axis='y', caps=True, flute=None, rot=0.0):
        """Revolve [(height, radius)]. axis 'x' or 'z' revolves about that axis through (x, z) read as the other two coords."""
        rings = []
        for h, r in prof:
            ring = []
            for i in range(n):
                a = rot + i * 2 * math.pi / n; rr = r * (flute(a, h) if flute else 1)
                c, s = math.cos(a) * rr, math.sin(a) * rr
                ring.append((x + c, h, z + s) if axis == 'y' else (h, x + c, z + s) if axis == 'x' else (x + c, z + s, h))
            rings.append(ring)
        return self.skin(rings, mat, caps, smooth=50 if n > 8 else 20)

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

    # ------------------------------------------------------------ shared motifs
    def plate(self, sx, sz, h=0.05, r=0.08):
        """The loading plate every fragment stands on, with a lit seam."""
        self.plan(R4(-sx / 2, -sz / 2, sx / 2, sz / 2, r), 0, h, 'plate', bevel=0.012)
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
                if hgt: self.box(px - cx / 2, y, pz - cz / 2, px + cx / 2, y + hgt * cell, pz + cz / 2, mat, 0.006)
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


# ====================================================================== low cover
def counter():
    """Security desk from the government lobby."""
    P = Piece('counter', (3.2, 1.15, 0.8)); y = P.plate(3.2, 0.8)
    P.cbox(0, y, 0, 2.96, 0.12, 0.56, 'granite')
    P.cbox(0, 0.17, 0, 3.04, 0.86, 0.64, 'verde', 0.015)
    for s in (-1, 1):
        z = s * 0.32
        for i in range(4):
            cx = -1.11 + i * 0.74
            P.box(cx - 0.31, 0.3, z, cx + 0.31, 0.9, z + s * 0.025, 'marble', 0.012)
            P.box(cx - 0.25, 0.36, z + s * 0.025, cx + 0.25, 0.84, z + s * 0.04, 'verde', 0.01)
        P.group = 'detail'
        for i in range(5):
            cx = -1.48 + i * 0.74
            for d in (-0.018, 0.018): P.box(cx + d - 0.008, 0.24, z, cx + d + 0.008, 0.96, z + s * 0.02, 'brass', 0.003)
        P.group = 'body'
        P.box(-1.53, 0.2, z - s * 0.01, 1.53, 0.225, z + s * 0.015, 'brass', 0.004)
        P.box(-1.53, 0.975, z - s * 0.01, 1.53, 1.0, z + s * 0.015, 'brass', 0.004)
    for s in (-1, 1):
        P.box(s * 1.52, 0.3, -0.22, s * 1.545, 0.9, 0.22, 'marble', 0.01)
    P.cbox(0, 1.03, 0, 3.1, 0.04, 0.7, 'brass', 0.008)
    P.cbox(0, 1.07, 0, 3.2, 0.08, 0.8, 'marble', 0.02, 2)
    return P


def sofa():
    """Oxblood Chesterfield, kin to the armchairs Morpheus loads."""
    P = Piece('sofa', (2.8, 1.1, 1.0)); y = P.plate(2.8, 1.0)
    for sx in (-1.2, 0, 1.2):
        for sz in (-0.36, 0.36): P.lathe([(y, 0.035), (y + 0.03, 0.055), (y + 0.07, 0.06), (y + 0.1, 0.045)], 'walnut', sx, sz, 12)
    b = y + 0.09
    P.cbox(0, b, 0.02, 2.5, 0.24, 0.84, 'leather', 0.03, 2)

    P.box(-1.2, b + 0.2, -0.42, 1.2, 1.0, -0.28, 'leather', 0.02)
    P.tufted(-1.12, 1.12, 0.5, 0.98, -0.27, 0.03, 'leather')
    i = P.mark(); P.tufted(-1.12, 1.12, 0.3, 0.9, 0.43, 0.03, 'leather', 0.3, 0.035, 3); P.move(i, yaw=180)
    P.lathe([(-1.3, 0.02), (-1.28, 0.09), (-1.2, 0.12), (1.2, 0.12), (1.28, 0.09), (1.3, 0.02)], 'leather', 1.0, -0.35, 16, axis='x')
    for i in range(3):
        P.cushion((-0.72 + i * 0.72, b + 0.32, 0.12), (0.355, 0.1, 0.33), 'leather', 0.3, 16, 8)
    for s in (-1, 1):
        P.cushion((s * 1.22, b + 0.34, 0.0), (0.13, 0.36, 0.45), 'leather', 0.3, 20, 12)
        P.lathe([(-0.44, 0.03), (-0.42, 0.12), (-0.36, 0.155), (0.4, 0.155), (0.45, 0.14), (0.47, 0.1), (0.46, 0.05)], 'leather', s * 1.23, 0.86, 16, axis='z')
    P.group = 'detail'
    for i in range(30):
        P.lathe([(0.435, 0.011), (0.45, 0.008)], 'brass', -1.3 + i * 0.0897, b + 0.05, 6, axis='z')
    for s in (-1, 1):
        for k in range(12):
            a = k / 12 * 2 * math.pi
            P.lathe([(0.455, 0.01), (0.475, 0.007)], 'brass', s * 1.23 + math.cos(a) * 0.1, 0.86 + math.sin(a) * 0.1, 6, axis='z')
    P.group = 'body'
    return P


def gun_case(P, x, y, z, L, H, D, mat, yaw=0):
    i = P.mark()
    P.cbox(0, 0, 0, L, H * 0.62, D, mat, 0.03, 2)
    P.cbox(0, H * 0.6, 0, L + 0.03, H * 0.1, D + 0.03, mat, 0.012)
    P.cbox(0, H * 0.68, 0, L, H * 0.32, D, mat, 0.035, 2)
    g = P.group; P.group = 'detail'
    n = max(3, int(L / 0.28))
    for k in range(n):
        rx = -L / 2 + 0.12 + k * (L - 0.24) / (n - 1)
        P.cbox(rx, H - 0.01, 0, 0.05, 0.025, D * 0.8, mat, 0.008)
        if k % 2 == 0 and not (L > 2 and abs(rx) < 0.3):
            for s in (-1, 1): P.cbox(rx, 0.04, s * D / 2, 0.05, H * 0.52, 0.025, mat, 0.006)
    for s in (-1, 1):
        for lx in ((-L * 0.3, L * 0.3) if L < 2 else (-L * 0.3, L * 0.3, -L * 0.1, L * 0.1)):
            P.cbox(lx, H * 0.48, s * (D / 2 + 0.015), 0.09, H * 0.3, 0.03, 'rubber', 0.008)
        for hx in ((-L * 0.18, L * 0.18) if L > 2 else (0,)):
            P.tube([(hx - 0.12, H * 0.36, s * D / 2), (hx - 0.1, H * 0.3, s * (D / 2 + 0.05)), (hx + 0.1, H * 0.3, s * (D / 2 + 0.05)), (hx + 0.12, H * 0.36, s * D / 2)], 0.016, 'rubber', 6, 3)
    for s in (-1, 1):
        for t in (-1, 1):
            P.cbox(s * (L / 2 - 0.04), -0.005, t * (D / 2 - 0.04), 0.11, 0.09, 0.11, 'rubber', 0.02)
    P.group = g
    P.move(i, yaw=yaw, to=(x, y, z))


def cases():
    """Hard cases from the weapons program, stacked on a steel dolly."""
    P = Piece('cases', (3.0, 1.15, 0.9)); y = P.plate(3.0, 0.9)
    for sx in (-1.3, 1.3):
        for sz in (-0.32, 0.32): P.lathe([(sx - 0.03, 0.05), (sx - 0.02, 0.065), (sx + 0.02, 0.065), (sx + 0.03, 0.05)], 'rubber', y + 0.065, sz, 12, axis='x')
    P.cbox(0, y + 0.12, 0, 2.9, 0.06, 0.82, 'steel', 0.01)
    b = y + 0.18
    gun_case(P, -0.72, b, 0, 1.4, 0.46, 0.76, 'olive')
    gun_case(P, 0.73, b, 0.01, 1.38, 0.46, 0.76, 'tan', 1.5)
    gun_case(P, 0.05, b + 0.47, 0, 2.5, 0.42, 0.7, 'olive', -1.2)
    P.group = 'detail'
    for x in (-0.95, 1.05):   # ratchet straps
        P.box(x - 0.03, b + 0.47, -0.375, x + 0.03, b + 0.925, 0.375, 'hazard', 0.004)
        for s in (-1, 1): P.cbox(x, b + 0.6, s * 0.385, 0.08, 0.1, 0.03, 'steel', 0.006)
    for s in (-1, 1):
        P.box(-0.22, b + 0.53, s * 0.35, 0.32, b + 0.65, s * 0.375, 'rubber', 0.004)
        P.text('ARMORY 07', 0.05, b + 0.588, s * 0.378, 0.075, 'letter', 0.004, back=s < 0)
    P.group = 'body'
    return P


def crt(P, x, y, z, w, h, yaw=0, pitch=0):
    i = P.mark()
    P.front(R4(-w / 2, 0, w / 2, h, 0.03), 0.0, 0.08, 'beige', bevel=0.012)
    r0, r1 = fillet(R4(-w * 0.46, h * 0.06, w * 0.46, h * 0.94, 0.04), 0, 2), fillet(R4(-w * 0.24, h * 0.25, w * 0.24, h * 0.7, 0.03), 0, 2)
    P.skin([[(a, b, 0.0) for a, b in r0], [(a, b, -0.1) for a, b in r0], [(a, b, -0.3) for a, b in r1]], 'beige', smooth=40)
    P.front(R4(-w * 0.43, h * 0.14, w * 0.43, h * 0.92, 0.02), 0.075, 0.086, 'rubber')
    P.quad(-w * 0.4, h * 0.17, w * 0.4, h * 0.89, 0.09, 'screen')
    P.box(w * 0.25, h * 0.05, 0.078, w * 0.36, h * 0.09, 0.09, 'seam', 0)
    P.move(i, yaw=yaw, pitch=pitch, to=(x, y, z))


def console():
    """Operator's station: a steel cabinet carrying a double-sided bank of monitors."""
    P = Piece('console', (2.6, 1.25, 0.9)); y = P.plate(2.6, 0.9)
    P.cbox(0, y, 0, 2.4, 0.08, 0.7, 'rubber')
    P.cbox(0, 0.13, 0, 2.5, 0.62, 0.8, 'cabinet', 0.015)
    P.cbox(0, 0.75, 0, 2.6, 0.05, 0.9, 'steel', 0.012)
    for s in (-1, 1):
        z = s * 0.4
        for i in range(3):
            cx = -0.8 + i * 0.8
            P.box(cx - 0.36, 0.19, z, cx + 0.36, 0.69, z + s * 0.015, 'cabinet', 0.008)
            P.group = 'detail'
            for k in range(6): P.box(cx - 0.25, 0.27 + k * 0.05, z + s * 0.015, cx + 0.1, 0.29 + k * 0.05, z + s * 0.025, 'rubber', 0)
            P.box(cx + 0.22, 0.36, z + s * 0.015, cx + 0.25, 0.52, z + s * 0.05, 'steel', 0.006)
            P.group = 'body'
            P.box(cx + 0.16, 0.6, z + s * 0.015, cx + 0.3, 0.63, z + s * 0.022, 'seam', 0)
    P.cbox(0, 0.8, 0, 2.3, 0.4, 0.12, 'rubber')
    for s in (-1, 1):
        for i in range(4):
            crt(P, -0.87 + i * 0.58, 0.8, s * 0.3, 0.54, 0.44, yaw=0 if s > 0 else 180)
    P.group = 'detail'
    for k, x in enumerate((-1.2, 1.2)):
        P.tube([(x * 0.95, 1.0, 0), (x * 1.08, 0.95, 0.1), (x * 1.1, 0.5, 0.15), (x * 1.07, 0.2, 0.05), (x * 1.03, 0.2, 0)], 0.022, 'rubber')
        P.tube([(x * 0.95, 0.95, -0.05), (x * 1.09, 0.85, -0.15), (x * 1.1, 0.4, -0.2), (x * 1.03, 0.3, -0.1)], 0.016, 'rubber')
    P.group = 'body'
    return P


# ====================================================================== tall cover
def column():
    """Fluted lobby column whose capital was never finished loading."""
    P = Piece('column', (1.3, 4.4, 1.3)); y = P.plate(1.4, 1.4, r=0.12)
    P.cbox(0, y, 0, 1.3, 0.5, 1.3, 'verde', 0.02)
    P.cbox(0, 0.55, 0, 1.36, 0.08, 1.36, 'marble', 0.02, 2)
    P.lathe([(0.63, 0.6), (0.68, 0.62), (0.74, 0.6), (0.77, 0.55), (0.82, 0.54), (0.85, 0.57), (0.9, 0.56), (0.93, 0.52)], 'marble', n=32)
    fl = lambda a, h: 1 - 0.07 * max(0, math.cos(a * 16)) ** 0.7 if 1.05 < h < 3.6 else 1
    P.lathe([(0.93, 0.52), (1.04, 0.52), (1.08, 0.52), (2.2, 0.515), (3.55, 0.48), (3.62, 0.48), (3.75, 0.48)], 'marble', n=96, flute=fl)
    P.lathe([(3.7, 0.49), (3.72, 0.52), (3.78, 0.52), (3.8, 0.49)], 'brass', n=32)
    P.lathe([(1.6, 0.525), (1.6, 0.535), (1.66, 0.535), (1.66, 0.525)], 'brass', n=32)
    for k in range(4):
        i = P.mark(); P.box(-0.45, 0.15, 0.65, 0.45, 0.45, 0.67, 'marble', 0.01); P.move(i, yaw=90 * k)
    P.cbox(0, 3.8, 0, 1.0, 0.2, 1.0, 'marble', 0.01)
    P.fray(-0.5, 0.5, -0.5, 0.5, 4.0, 0.25, 'marble', rows=4, drift=16, rise=2.4)
    return P


def wall():
    """A length of subway platform wall between riveted girders."""
    P = Piece('wall', (6.0, 3.4, 0.6)); y = P.plate(6.0, 0.6, r=0.05)
    P.cbox(0, y, 0, 5.5, 0.3, 0.44, 'granite')
    P.cbox(0, 0.35, 0, 5.5, 0.85, 0.4, 'gtile', 0.005)
    P.cbox(0, 1.2, 0, 5.5, 0.06, 0.45, 'granite', 0.015)
    P.cbox(0, 1.26, 0, 5.5, 1.74, 0.38, 'tile', 0.005)
    P.cbox(0, 2.62, 0, 5.5, 0.16, 0.4, 'gtile', 0.005)
    for s in (-1, 1):
        z = s * 0.19
        P.box(-1.5, 1.85, z, 1.5, 2.45, z + s * 0.03, 'granite', 0.012)
        P.box(-1.42, 1.92, z + s * 0.03, 1.42, 2.38, z + s * 0.04, 'sign', 0.004)
        P.text('CONSTRUCT', 0, 2.14, z + s * 0.045, 0.34, 'letter', 0.008, back=s < 0, spacing=1.25)
        for x in (-2.15, 2.15):
            P.box(x - 0.36, 1.45, z, x + 0.36, 2.45, z + s * 0.04, 'steel', 0.01)
            P.quad(x - 0.31, 1.5, x + 0.31, 2.4, z + s * 0.045, 'screen', back=s < 0)
    for s in (-1, 1):
        x = s * 2.86
        P.box(x - 0.14, y, -0.28, x + 0.14, 3.4, -0.22, 'girder', 0.008); P.box(x - 0.14, y, 0.22, x + 0.14, 3.4, 0.28, 'girder', 0.008)
        P.box(x - 0.03, y, -0.22, x + 0.03, 3.4, 0.22, 'girder', 0.005)
        P.box(x - 0.14, 3.36, -0.3, x + 0.14, 3.42, 0.3, 'girder', 0.008)
        P.group = 'detail'
        for k in range(12):
            for t in (-1, 1):
                for d in (-0.08, 0.08):
                    a, b = sorted((t * 0.28, t * 0.295)); P.lathe([(a, 0.018), (b, 0.018)], 'girder', x + d, 0.3 + k * 0.26, 6, axis='z')
        P.group = 'body'
    P.fray(-2.7, 2.7, -0.19, 0.19, 3.0, 0.19, 'tile', rows=4, drift=22, rise=1.8)
    return P


def shoji():
    """A bay of the dojo: timber frame, paper screens, a short tiled eave."""
    P = Piece('shoji', (5.0, 3.2, 0.5)); y = P.plate(5.0, 0.5, r=0.05)
    P.cbox(0, y, 0, 4.9, 0.12, 0.4, 'timber')
    P.cbox(0, 0.17, 0, 4.7, 0.75, 0.2, 'oak', 0.01)
    P.cbox(0, 0.92, 0, 4.8, 0.08, 0.26, 'timber')
    P.cbox(0, 1.0, 0, 4.7, 1.7, 0.04, 'paper', 0)
    P.cbox(0, 2.7, 0, 5.0, 0.18, 0.3, 'timber', 0.012)
    for i in range(5):
        x = -2.38 + i * 1.19
        w = 0.2 if i in (0, 4) else 0.12
        P.cbox(x, y, 0, w, 2.75, 0.3 if i in (0, 4) else 0.26, 'timber', 0.012)
    P.group = 'detail'
    for i in range(4):
        cx = -1.785 + i * 1.19
        for k in (-1, 0, 1): P.cbox(cx + k * 0.27, 1.0, 0, 0.025, 1.7, 0.07, 'timber', 0)
        for k in range(1, 6): P.cbox(cx, 1.0 + k * 0.283, 0, 1.08, 0.025, 0.07, 'timber', 0)
        for s in (-1, 1):
            P.box(cx - 0.42, 0.3, s * 0.1, cx + 0.42, 0.8, s * 0.115, 'timber', 0.006)
            P.box(cx - 0.37, 0.35, s * 0.115, cx + 0.37, 0.75, s * 0.125, 'oak', 0.006)
    for k in range(17):
        P.cbox(-2.4 + k * 0.3, 2.88, 0, 0.07, 0.08, 0.62, 'timber', 0)
    P.group = 'body'
    P.side([(-0.4, 2.95), (0.4, 2.95), (0.42, 3.0), (0.05, 3.2), (-0.05, 3.2), (-0.42, 3.0)], -2.6, 2.6, 'sign', bevel=0.01)
    P.cbox(0, 3.18, 0, 5.3, 0.08, 0.14, 'timber', 0.015)
    # one end unravels
    P.group = 'drift'
    for i in range(14):
        u = i / 14; s = 0.16 * (1 - 0.6 * u)
        px, py, pz = 2.0 + u * 1.0 + P.rnd.uniform(-0.3, 0.3), 3.3 + u * 1.4, P.rnd.uniform(-0.3, 0.3)
        j = P.mark(); P.cbox(px, py, pz, s, s, s, 'seam' if i % 3 == 0 else 'oak', 0); P.move(j, yaw=u * 40, pitch=u * 25, about=(px, py, pz))
    P.group = 'body'
    return P


def booth():
    """Hardline kiosk: an armoured phone booth with lit signage on every side."""
    P = Piece('booth', (1.2, 2.7, 1.2)); y = P.plate(1.3, 1.3, r=0.1)
    P.cbox(0, y, 0, 1.16, 0.12, 1.16, 'plate', 0.015)
    P.cbox(0, 0.17, 0, 1.04, 2.1, 1.04, 'kiosk', 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): P.cbox(sx * 0.53, 0.17, sz * 0.53, 0.12, 2.15, 0.12, 'steel', 0.02)
    i0 = P.mark()
    P.box(-0.4, 0.3, 0.52, 0.4, 1.0, 0.545, 'kiosk', 0.012)
    P.box(-0.4, 1.1, 0.52, 0.4, 2.15, 0.54, 'steel', 0.01)
    P.quad(-0.35, 1.15, 0.35, 2.1, 0.545, 'screen')
    P.group = 'detail'
    for k in (1, 2): P.box(-0.36, 1.15 + k * 0.316 - 0.012, 0.54, 0.36, 1.15 + k * 0.316 + 0.012, 0.56, 'steel', 0)
    P.box(-0.012, 1.15, 0.54, 0.012, 2.1, 0.56, 'steel', 0)
    P.group = 'body'
    P.box(-0.5, 2.3, 0.56, 0.5, 2.56, 0.6, 'sign', 0.008)
    P.text('PHONE', 0, 2.425, 0.605, 0.2, 'lamp', 0.008, spacing=1.3)
    i1 = P.mark()
    for k in (1, 2, 3): P.copy(i0, i1, yaw=90 * k)
    P.cbox(0, 2.27, 0, 1.16, 0.32, 1.16, 'kiosk', 0.015)
    P.cbox(0, 2.59, 0, 1.3, 0.07, 1.3, 'steel', 0.02)
    P.lathe([(2.66, 0.5), (2.72, 0.42), (2.76, 0.2)], 'kiosk', n=4, rot=math.pi / 4)
    return P


# ====================================================================== hazard and boundary
def charge():
    """Volatile cell. The only saturated red-orange cylinder in the arena."""
    P = Piece('charge', (0.8, 1.25, 0.8))
    P.lathe([(0, 0.36), (0.03, 0.4), (0.14, 0.4), (0.17, 0.34)], 'plate', n=8, rot=math.pi / 8)
    P.lathe([(0.17, 0.3), (0.2, 0.32), (0.42, 0.32), (0.45, 0.29)], 'red', n=24)
    P.lathe([(0.45, 0.24), (0.8, 0.24)], 'hot', n=20)
    P.lathe([(0.8, 0.29), (0.83, 0.32), (1.02, 0.32), (1.1, 0.26), (1.13, 0.14)], 'red', n=24)
    P.lathe([(0.26, 0.325), (0.36, 0.325)], 'hazard', n=24)
    P.lathe([(0.88, 0.325), (0.96, 0.325)], 'hazard', n=24)
    for k in range(6):
        a = k * math.pi / 3; c, s = math.cos(a), math.sin(a)
        P.tube([(c * 0.3, 0.4, s * 0.3), (c * 0.35, 0.5, s * 0.35), (c * 0.35, 0.75, s * 0.35), (c * 0.3, 0.85, s * 0.3)], 0.022, 'plate', 6, 3)
    P.lathe([(1.12, 0.08), (1.2, 0.08), (1.2, 0.13), (1.25, 0.13), (1.25, 0.05)], 'steel', n=12)
    P.group = 'detail'
    for k in range(12):
        i = P.mark(); P.front([(-0.03, 0.26), (0.03, 0.26), (0.08, 0.36), (0.02, 0.36)], 0.318, 0.332, 'rubber'); P.move(i, yaw=k * 30)
    P.group = 'body'
    return P


def pylon():
    """Boundary marker: a pale monolith split by a seam of code."""
    P = Piece('pylon', (0.8, 5.0, 0.8))
    P.plan(R4(-0.6, -0.6, 0.6, 0.6, 0.15), 0, 0.12, 'plate', bevel=0.02)
    for s in (-1, 1):
        P.front([(s * 0.1, 0.12), (s * 0.5, 0.12), (s * 0.36, 4.2), (s * 0.1, 4.7)], -0.32, 0.32, 'shell', bevel=0.03)
        P.front([(s * 0.2, 0.5), (s * 0.36, 0.5), (s * 0.28, 3.6), (s * 0.2, 3.7)], -0.335, 0.335, 'plate', bevel=0.005)
    P.box(-0.11, 0.12, -0.18, 0.11, 4.4, 0.18, 'seam', 0)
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


def assemble(P):
    root = bpy.data.objects.new(P.name, None); bpy.context.scene.collection.objects.link(root)
    root['size'] = list(P.size)
    objs = {}
    for g in ('body', 'detail', 'code', 'drift'):
        parts = [p for p in P.parts if p[2] == g]
        if not parts: continue
        out = bmesh.new(); uv = out.loops.layers.uv.new('UVMap'); mats = []
        for bm, m, _, sm in parts:
            if m not in mats: mats.append(m)
            src = bm.loops.layers.uv.active
            bm.normal_update()
            vm = {v: out.verts.new(v.co) for v in bm.verts}
            lim = math.radians(sm)
            for f in bm.faces:
                try: nf = out.faces.new([vm[v] for v in f.verts])
                except ValueError: continue
                nf.material_index = mats.index(m); nf.smooth = sm > 0
                n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
                for l, nl in zip(f.loops, nf.loops):
                    if src: nl[uv].uv = l[src].uv
                    else:
                        w = l.vert.co; nl[uv].uv = ((w.y, w.z), (w.x, w.z), (w.x, w.y))[ax]
            for e in bm.edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim:
                    ne = out.edges.get([vm[v] for v in e.verts])
                    if ne: ne.smooth = False
            bm.free()
        me = bpy.data.meshes.new(f'{P.name}_{g}'); out.to_mesh(me); out.free()
        for m in mats: me.materials.append(material(m))
        o = bpy.data.objects.new(f'{P.name}_{g}', me); bpy.context.scene.collection.objects.link(o)
        o.parent = root; o['part'] = g
        if g in ('code', 'drift'): o['noshadow'] = 1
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
