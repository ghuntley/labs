# Blender modelling kit, grown from the ones in Hyperion and The Left Hand of Darkness. Models are built with bmesh in metres, Z up,
# front facing -Y, then exported Y up with per-vertex ambient occlusion, or for interiors baked light.
import bpy, bmesh, math, random, sys, os, json
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, GAME

rad = math.radians
V = Vector
# metres covered by one texture repeat
TILE = {'moon': 5, 'moondust': 5, 'moonrock': 3, 'grass': 3, 'lawn': 3, 'stubble': 3, 'forest': 3, 'needles': 3, 'mud': 3, 'sand': 4, 'wet': 4, 'gravel': 3,
        'asphalt': 5, 'scree': 3, 'rock': 5, 'snow': 4, 'drift': 4, 'paving': 2.5, 'pavers': 3, 'terrazzo': 3, 'marble': 3, 'slab': 4, 'tile': 2.4, 'white': 2,
        'lino': 2.4, 'rubber': 2, 'granite': 3, 'laminate': 2.5, 'boards': 2.4, 'oldboards': 2.4, 'deck': 2.5, 'carpet': 2, 'ceiling': 3, 'plaster': 3, 'stucco': 3,
        'concrete': 4, 'ribbed': 4, 'floor': 4, 'facade': 6, 'brick': 2.2, 'siding': 2, 'oldsiding': 2.5, 'roof': 3, 'stone': 3, 'wallpaper': 2, 'hullp': 5,
        'meat': 2.5, 'books': 1.6, 'goods': 2, 'wood': 1.4, 'panel': 2.4, 'timber': 1.6, 'raw': 2, 'bark': 2.2, 'wool': .8, 'fleece': .8, 'leather': .8,
        'velvet': .8, 'brocade': .9, 'metal': 2, 'iron': 2.5, 'rust': 2.5, 'shutter': 2.5}
UNLIT = ('glow', 'lit', 'pulse', 'floorfx', 'screen', 'monitor', 'pane', 'stars')
THIN = ('glass', 'clear') + UNLIT
# Surfaces whose deep relief cuts its own silhouette in the shader keep sharp corners.
DEEP = ('brick', 'stone', 'roof', 'siding', 'oldsiding', 'ribbed', 'iron', 'shutter', 'paving', 'rock', 'moonrock', 'meat', 'books', 'goods', 'grass', 'pool', 'city', 'bark', 'asphalt')


def col(c):
    if isinstance(c, str):
        c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c)


class M:
    """A material slot: texture or special surface, tint, and texture scale."""
    def __init__(self, tex, tint='#ffffff', scale=1.0):
        self.tex, self.tint, self.scale = tex, col(tint), scale
    def t(self, tint): return M(self.tex, tint, self.scale)


def glow(c): return M('glow', c)
def plain(c): return M('plain', c)
def gloss(c): return M('gloss', c)
def metal(c): return M('steel', c)
def glass(c): return M('glass', c)
def lit(c): return M('lit', c)
def paint(c): return M('paint', c)
def chrome(c='#d8dce4'): return M('chrome', c)
def clear(c='#a0c0e0'): return M('clear', c)


class Model:
    def __init__(self, name, ao=1.0, ground=True):
        self.name, self.ao, self.ground = name, ao, ground
        self.bm = bmesh.new()
        self.nl = self.bm.verts.layers.float_vector.new('n')
        self.cl = self.bm.loops.layers.float_color.new('c')
        self.uv = self.bm.loops.layers.uv.new('uv')
        self.mats = []; self.stack = [Matrix.Identity(4)]; self.marks = {}
        self.parts = {}
        self.lights = []; self.meta = {}; self.amb = (.05, .05, .06); self.bounce = .35; self.grid = 0; self.sky = None; self.btint = (.9, .9, .9)
        self.micro = bool(ao) and ao >= .5 and not name.startswith('r_')  # round off every hard box edge a little

    def mi(self, m):
        if m.tex not in self.mats: self.mats.append(m.tex)
        return self.mats.index(m.tex)

    # transform stack
    def push(self, x=0, y=0, z=0, rz=0, rx=0, ry=0, s=1, mat=None):
        sc = Matrix.Diagonal((*((s, s, s) if not hasattr(s, '__len__') else s), 1))
        t = mat if mat is not None else Matrix.Translation((x, y, z)) @ Euler((rad(rx), rad(ry), rad(rz)), 'XYZ').to_matrix().to_4x4() @ sc
        self.stack.append(self.stack[-1] @ t); return self
    def pop(self): self.stack.pop(); return self
    def __enter__(self): return self
    def __exit__(self, *a): self.pop()
    def at(self, *a, **k): return self.push(*a, **k)
    def mark(self, n, x, y, z):
        p = self.stack[-1] @ V((x, y, z)); self.marks[n] = [round(p.x, 3), round(p.z, 3), round(-p.y, 3)]

    def add(self, bm, m, smooth=False, bevel=0, seg=1, uvs=None, sharp=40, keep=False, sub=0):
        """Merge a bmesh. uvs: optional per-loop function or existing uv layer in bm."""
        if bevel:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(35)]
            bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)
        if not keep: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if sub: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=sub, use_grid_fill=True)
        T = self.stack[-1]
        bmesh.ops.transform(bm, matrix=T, verts=bm.verts)
        if self.grid and m.tex not in THIN + ('leaf', 'art', 'vine'):
            # long edges are split so baked light has vertices to live on
            for _ in range(3):
                es = [e for e in bm.edges if e.calc_length() > self.grid * 1.4]
                if not es: break
                by = {}
                for e in es: by.setdefault(min(12, int(e.calc_length() / self.grid)), []).append(e)
                k = max(by); bmesh.ops.subdivide_edges(bm, edges=by[k], cuts=k, use_grid_fill=True)
        if T.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
        src = bm.loops.layers.uv.active
        scol = bm.loops.layers.float_color.active
        idx = self.mi(m); tile = TILE.get(m.tex, 2) * m.scale
        vm = {v: self.bm.verts.new(v.co) for v in bm.verts}
        off = (sum(map(ord, self.name)) % 97) * .137
        for f in bm.faces:
            try: nf = self.bm.faces.new([vm[v] for v in f.verts])
            except ValueError: continue
            nf.material_index = idx; nf.smooth = bool(smooth)
            n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
            for l, nl in zip(f.loops, nf.loops):
                c = l[scol] if scol else (1, 1, 1, 1)
                nl[self.cl] = (m.tint[0] * c[0], m.tint[1] * c[1], m.tint[2] * c[2], 1)
                if src: nl[self.uv].uv = l[src].uv
                else:
                    p = l.vert.co
                    if ax == 2: u, v = p.x, p.y
                    elif ax == 0: u, v = p.y * (1 if n.x > 0 else -1), p.z
                    else: u, v = p.x * (-1 if n.y > 0 else 1), p.z
                    nl[self.uv].uv = (u / tile + off, v / tile + off)
        if smooth:
            for e in bm.edges:
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(sharp):
                    ne = self.bm.edges.get((vm[e.verts[0]], vm[e.verts[1]]))
                    if ne: ne.smooth = False
        bm.free()

    def light(self, x, y, z, c='#ffa050', i=10, r=.25, live=False, flick=False):
        """A lamp baked into the vertices. live lamps also light the actors."""
        p = self.stack[-1] @ V((x, y, z)); cc = tuple(v ** 2.2 for v in col(c))
        self.lights.append((p, cc, i, r))
        if live: self.meta.setdefault('lights', []).append([round(p.x, 2), round(p.z, 2), round(-p.y, 2), c, round(i, 1), 1 if flick else 0])

    def solid(self, x, y, w, d, rz=0):
        """Footprint actors cannot walk through."""
        p = self.stack[-1] @ V((x, y, 0)); a = self.stack[-1].to_euler().z + rad(rz)
        self.meta.setdefault('solid', []).append([round(p.x, 2), round(-p.y, 2), round(w / 2, 2), round(d / 2, 2), round(a, 3)])

    def spot(self, n, x, y, face=0, z=0):
        """A standing mark; face in degrees, 0 looks toward -Y (the front)."""
        p = self.stack[-1] @ V((x, y, z)); a = self.stack[-1].to_euler().z + rad(face)
        self.marks[n] = [round(p.x, 3), round(p.z, 3), round(-p.y, 3), round(a, 3)]

    def seat(self, n, x, y, face=0, z=0):
        """Where someone sits on this mark. Without a name it is for a passer-by."""
        p = self.stack[-1] @ V((x, y, z)); a = self.stack[-1].to_euler().z + rad(face)
        q = [round(p.x, 3), round(p.z, 3), round(-p.y, 3), round(a, 3)]
        if n: self.meta.setdefault('seat', {})[n] = q
        else: self.meta.setdefault('seats', []).append(q)

    def cam(self, n, pos, look):
        f = lambda p: [round(p[0], 2), round(p[2], 2), round(-p[1], 2)]
        self.meta.setdefault('cams', {})[n] = [f(pos), f(look)]

    def quad(self, m, x, y, z, w, h, rz=0, uvr=(0, 0, 1, 1), rx=0):
        """An upright panel facing -Y with its base centred at x, y, z."""
        with self.at(x, y, z, rz, rx): self.sheet(m, lambda u, v: ((u - .5) * w, 0, v * h), 1, 1, two=False, uvr=uvr)

    def rbox(self, m, x, y, z, w, d, h, r=.1, n=12, rz=0, rx=0, ry=0, e=4, taper_=1.0):
        """A softly rounded block, smooth shaded."""
        r = min(r, h / 2, w / 2, d / 2); secs = []
        for t, k in ((0, 0), (.3, .7), (1, 1)):
            secs.append((r * t, w / 2 - r * (1 - k), d / 2 - r * (1 - k), 0, e))
        for t, k in ((1, 1), (.3, .7), (0, 0)):
            secs.append((h - r * t, (w / 2 - r * (1 - k)) * taper_, (d / 2 - r * (1 - k)) * taper_, 0, e))
        with self.at(x, y, z, rz, rx, ry): self.loft(m, secs, n, axis='z', sharp=80)

    def body(self, m, keys, n=20, sub=4, axis='y', cap=True):
        """A smooth hull through key sections (pos, halfwidth, halfheight, zoff, squareness)."""
        K = [tuple(k) + ((2,) if len(k) == 4 else ()) for k in keys]
        A = curve([k[:3] for k in K], sub); B_ = curve([(k[3], k[4], 0) for k in K], sub)
        self.loft(m, [(a.x, max(a.y, .002), max(a.z, .002), b.x, max(b.y, 1.2)) for a, b in zip(A, B_)], n, axis=axis, cap=cap, sharp=80)

    def fx(self, kind, x, y, z, s=1):
        p = self.stack[-1] @ V((x, y, z)); self.meta.setdefault('fx', []).append([kind, round(p.x, 2), round(p.z, 2), round(-p.y, 2), s])

    # ------------------------------------------------------------ primitives
    def box(self, m, x, y, z, w, d, h, b=0.0, rz=0, rx=0, ry=0, top=1.0, seg=1, sub=0):
        """Box with its base centred at x,y,z."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        tx, ty = top if hasattr(top, '__len__') else (top, top)
        for v in bm.verts:
            up = v.co.z > 0
            v.co = V((v.co.x * w * (tx if up else 1), v.co.y * d * (ty if up else 1), (v.co.z + .5) * h))
        if not b and self.micro and m.tex not in THIN + DEEP:
            lo, hi = min(w, d, h), max(w, d, h)
            if lo >= .035 and hi >= .25: b = max(.005, min(.03, lo * .1, .006 + hi * .004))
        with self.at(x, y, z, rz, rx, ry): self.add(bm, m, bevel=min(b, min(w, d, h) * .45), seg=seg, sub=sub)

    def cbox(self, m, x, y, z, w, d, h, **k):
        """Box centred at x,y,z."""
        rz, rx, ry = k.pop('rz', 0), k.pop('rx', 0), k.pop('ry', 0)
        with self.at(x, y, z, rz, rx, ry): self.box(m, 0, 0, -h / 2, w, d, h, **k)

    def cyl(self, m, x, y, z, r, h, r2=None, n=16, b=0, rx=0, ry=0, rz=0, smooth=None, cap=True):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=cap, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, h / 2))
        sm = n > 8 if smooth is None else smooth
        if not b and self.micro and cap and sm and m.tex not in THIN + DEEP and r >= .08 and h >= .08 and (r2 is None or r2 >= .05): b = min(.02, r * .08, h * .15)
        if sm and m.tex in TILE: self._cyluv(bm, m, r)
        with self.at(x, y, z, rz, rx, ry): self.add(bm, m, sm, min(b, h * .4, r * .4))

    def _cyluv(self, bm, m, r):
        tile = TILE.get(m.tex, 2) * m.scale; uv = bm.loops.layers.uv.new('uv'); bm.normal_update()
        reps = max(1, round(2 * math.pi * r / tile))
        for f in bm.faces:
            if abs(f.normal.z) > .8:
                for l in f.loops: l[uv].uv = (l.vert.co.x / tile, l.vert.co.y / tile)
                continue
            a0 = math.atan2(f.calc_center_median().y, f.calc_center_median().x)
            for l in f.loops:
                p = l.vert.co; a = math.atan2(p.y, p.x) if abs(p.x) + abs(p.y) > 1e-6 else a0
                a = a0 + (a - a0 + math.pi) % (2 * math.pi) - math.pi
                l[uv].uv = (a / (2 * math.pi) * reps, p.z / tile)

    def lathe(self, m, prof, x=0, y=0, z=0, n=24, rx=0, ry=0, rz=0, smooth=True, arc=360, a0=0, s=1, sharp=50, jit=0, seed=0):
        bm = bmesh.new(); full = arc >= 360; cnt = n if full else n + 1
        rings = []
        for i, (r, h) in enumerate(prof):
            ring = []
            for k in range(cnt):
                a = rad(a0 + arc * k / n); rr = r
                if jit: rr = r * (1 + jit * noise.noise(V((math.cos(a) * 2 + seed, math.sin(a) * 2, h * .7))))
                ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), h)))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for k in range(n):
                k2 = (k + 1) % cnt
                try: bm.faces.new((A[k], A[k2], B[k2], B[k]))
                except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if m.tex in TILE and smooth: self._cyluv(bm, m, max(p[0] for p in prof))
        with self.at(x, y, z, rz, rx, ry, s): self.add(bm, m, smooth, sharp=sharp, keep=not full)

    def torus(self, m, x, y, z, r, t, n=32, k=8, **kw):
        self.lathe(m, [(r + t * math.cos(a * 2 * math.pi / k), t * math.sin(a * 2 * math.pi / k)) for a in range(k + 1)], x, y, z, n, **kw)

    def ball(self, m, x, y, z, r, s=(1, 1, 1), sub=2, smooth=True, jit=0, seed=0, freq=1.5, rz=0, rx=0, ry=0, flat=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = V((seed * 7.1, seed * 3.3, seed * 1.7))
        for v in bm.verts:
            k = 1 + (jit * noise.fractal(v.co * freq + o, 1, 2, 3) if jit else 0)
            p = v.co * k * r
            p = V((p.x * s[0], p.y * s[1], p.z * s[2]))
            if flat is not None and p.z < flat: p.z = flat
            v.co = p
        with self.at(x, y, z, rz, rx, ry): self.add(bm, m, smooth, sharp=180 if smooth else 40)

    def prism(self, m, pts, h, x=0, y=0, z=0, b=0, top=1.0, rz=0, rx=0, ry=0, seg=1):
        bm = bmesh.new()
        cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
        lo = [bm.verts.new((a, c, 0)) for a, c in pts]
        hi = [bm.verts.new((cx + (a - cx) * top, cy + (c - cy) * top, h)) for a, c in pts]
        bm.faces.new(lo[::-1]); bm.faces.new(hi)
        for i in range(len(pts)):
            j = (i + 1) % len(pts); bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        with self.at(x, y, z, rz, rx, ry): self.add(bm, m, bevel=min(b, h * .45), seg=seg)

    def wall(self, m, pts, t, x=0, y=0, z=0, b=0, rz=0, rx=0, ry=0):
        """Extrude an outline drawn in the XZ plane, thickness t centred on y."""
        with self.at(x, y, z, rz, rx, ry): self.prism(m, pts, t, 0, t / 2, 0, b, rx=90)

    def side(self, m, pts, t, x=0, y=0, z=0, b=0, rz=0):
        """Extrude an outline drawn in the YZ plane, thickness t centred on x."""
        with self.at(x, y, z, rz): self.wall(m, pts, t, b=b, rz=90)

    def tube(self, m, pts, r, n=8, smooth=True, flat=1.0, cap=True, up=None, twist=0, jit=0):
        P = [V(p) for p in pts]; R = r if hasattr(r, '__len__') else [r] * len(P)
        bm = bmesh.new(); rings = []
        t0 = (P[1] - P[0]).normalized()
        ref = V(up) if up else (V((0, 0, 1)) if abs(t0.z) < .9 else V((1, 0, 0)))
        u = t0.cross(ref).normalized()
        uvl = bm.loops.layers.uv.new('uv') if m.tex in TILE else None
        tile = TILE.get(m.tex, 2) * m.scale; dist = [0]
        for i, c in enumerate(P):
            if i: dist.append(dist[-1] + (c - P[i - 1]).length)
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            u = (u - t * u.dot(t)); u = u.normalized() if u.length > 1e-4 else t.orthogonal().normalized()
            w = t.cross(u)
            ring = []
            for k in range(n):
                a = 2 * math.pi * k / n + twist * i
                rr = R[i] * (1 + (jit * noise.noise(c * 1.3 + V((k, 0, 0))) if jit else 0))
                ring.append(bm.verts.new(c + u * math.cos(a) * rr + w * math.sin(a) * rr * flat))
            rings.append(ring)
        reps = max(1, round(2 * math.pi * max(R) / tile))
        for i in range(len(P) - 1):
            for k in range(n):
                k2 = (k + 1) % n
                f = bm.faces.new((rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]))
                if uvl:
                    for l, (a, d) in zip(f.loops, ((k, i), (k + 1, i), (k + 1, i + 1), (k, i + 1))): l[uvl].uv = (a / n * reps, dist[d] / tile)
        if cap:
            for ring, i in ((rings[0][::-1], 0), (rings[-1], -1)):
                if R[i] > 1e-4: bm.faces.new(ring)
        self.add(bm, m, smooth, sharp=70)

    def beam(self, m, a, b, w, h=None, bev=0):
        a, b = V(a), V(b); d = b - a
        q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        with self.at(mat=Matrix.Translation(a) @ q): self.box(m, 0, 0, 0, w, h or w, d.length, bev)

    def rod(self, m, a, b, r, r2=None, n=8, **k): self.tube(m, [a, b], [r, r if r2 is None else r2], n, **k)

    def spike(self, m, a, b, r, n=4, flat=1.0, bend=None, smooth=False):
        a, b = V(a), V(b)
        if bend is None: self.tube(m, [a, a.lerp(b, .25), b], [r * .8, r, .0005], n, smooth, flat)
        else:
            c = a.lerp(b, .5) + V(bend)
            pts = [(1 - t) ** 2 * a + 2 * (1 - t) * t * c + t * t * b for t in (0, .25, .5, .75, 1)]
            self.tube(m, pts, [r, r * .85, r * .6, r * .3, .0005], n, smooth, flat)

    def loft(self, m, secs, n=16, smooth=True, cap=True, sharp=60, axis='y'):
        """secs: list of (pos, halfwidth, halfheight, zoff[, squareness]) along y, or explicit rings."""
        bm = bmesh.new(); rings = []
        for s in secs:
            if len(s) > 5 or hasattr(s[0], '__len__'): ring = [V(p) for p in s]
            else:
                p, w, h, zo = s[:4]; e = s[4] if len(s) > 4 else 2; xo = 0
                ring = []
                for k in range(n):
                    a = 2 * math.pi * k / n; c, sn = math.cos(a), math.sin(a)
                    cx = math.copysign(abs(c) ** (2 / e), c) * w; cz = math.copysign(abs(sn) ** (2 / e), sn) * h
                    ring.append(V((cx + xo, p, cz + zo)) if axis == 'y' else V((cx, cz, p)) if axis == 'z' else V((p, cx, cz + zo)))
            rings.append([bm.verts.new(p) for p in ring])
        n = len(rings[0])
        for A, B in zip(rings, rings[1:]):
            for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
        if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        self.add(bm, m, smooth, sharp=sharp)

    def sheet(self, m, f, nu, nv, two=True, uvr=(0, 0, 1, 1), shade=None, smooth=True):
        """Parametric surface f(u,v)->(x,y,z)."""
        for side in ((1, -1) if two else (1,)):
            bm = bmesh.new(); cl = bm.loops.layers.float_color.new('c') if shade else None; uv = bm.loops.layers.uv.new('uv')
            G = [[bm.verts.new(f(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
            for j in range(nv):
                for i in range(nu):
                    q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                    if side < 0: q = q[::-1]
                    fc = bm.faces.new([G[b][a] for a, b in q])
                    for l, (a, b) in zip(fc.loops, q):
                        l[uv].uv = (uvr[0] + (uvr[2] - uvr[0]) * a / nu, uvr[1] + (uvr[3] - uvr[1]) * b / nv)
                        if cl: s = shade(a / nu, b / nv); l[cl] = (s, s, s, 1) if not hasattr(s, '__len__') else (*s, 1)
            self.add(bm, m, smooth, keep=True, sharp=180)

    def card(self, m, c, right, up, uvr, centre=None, lo=.55, hi=1.0, bend=0.0):
        """Foliage card. Normals point away from the canopy centre."""
        c, right, up = V(c), V(right), V(up); T = self.stack[-1]
        nrm = right.cross(up).normalized()
        rows = 2 if bend else 1
        G = []
        for j in range(rows + 1):
            row = []
            for i in range(2):
                u, v = i * 2 - 1, j / rows * 2 - 1
                p = c + right * u + up * v + nrm * bend * (1 - abs(v))
                vt = self.bm.verts.new(T @ p)
                n = ((p - V(centre)).normalized() + V((0, 0, .35))).normalized() if centre is not None else V((0, 0, 1))
                vt[self.nl] = n; row.append((vt, i, j / rows))
            G.append(row)
        idx = self.mi(m)
        for j in range(rows):
            q = [G[j][0], G[j][1], G[j + 1][1], G[j + 1][0]]
            f = self.bm.faces.new([a[0] for a in q]); f.material_index = idx
            for l, (_, u, v) in zip(f.loops, q):
                k = lo + (hi - lo) * v
                l[self.uv].uv = (uvr[0] + (uvr[2] - uvr[0]) * u, uvr[1] + (uvr[3] - uvr[1]) * v)
                l[self.cl] = (m.tint[0] * k, m.tint[1] * k, m.tint[2] * k, 1)

    def arch(self, m, x, y, z, w, h, t, d, n=10, rz=0, pointed=0.0, fill=None, b=0):
        """An arched opening frame: opening w wide, springing at h. fill=top height fills the spandrels."""
        with self.at(x, y, z, rz):
            r = w / 2
            def pt(i, rr):
                a = math.pi * i / n; px, pz = -math.cos(a) * rr, math.sin(a) * rr
                if pointed: pz = pz * (1 + pointed * (1 - abs(math.cos(a))) ** 1.5)
                return px, h + pz
            for s in (-1, 1): self.box(m, s * (r + t / 2), 0, 0, t, d, h, b)
            for i in range(n):
                self.wall(m, [pt(i, r), pt(i + 1, r), pt(i + 1, r + t), pt(i, r + t)], d)
            if fill:
                for s in (0, 1):
                    rng = range(0, n // 2 + 1) if s == 0 else range(n // 2, n + 1)
                    edge = [pt(i, r + t * .9) for i in rng]
                    X = (r + t) * (-1 if s == 0 else 1)
                    poly = ([(X, h)] + edge + [(0, fill), (X, fill)]) if s == 0 else (edge + [(X, h), (X, fill), (0, fill)])
                    self.wall(m, poly, d * .92)

    def gable(self, m, x, y, z, w, d, h, over=.4, t=.2, end=None, rz=0):
        """Pitched roof with the ridge along y."""
        with self.at(x, y, z, rz):
            hw = w / 2; sl = math.hypot(hw, h); a = math.degrees(math.atan2(h, hw))
            for s in (-1, 1):
                L = sl + over
                with self.at(0, 0, h, ry=s * a): self.box(m, s * L / 2, 0, 0, L, d + over * 2, t)
            if end: self.wall(end, [(-hw, 0), (hw, 0), (0, h)], d)

    def stairs(self, m, x, y, z, w, n, rise=.2, run=.35, rz=0):
        with self.at(x, y, z, rz):
            for i in range(n): self.box(m, 0, (i * run + n * run) / 2, i * rise, w, (n - i) * run, rise)

    def rock(self, m, x, y, z, r, s=(1, 1, 1), seed=0, sub=3, rz=0, rough=.35):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = V((seed * 13.1, seed * 7.7, seed * 3.1)); rnd = random.Random(seed)
        cuts = [(V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.3, 1))).normalized(), rnd.uniform(.6, .9)) for _ in range(7)]
        for v in bm.verts:
            p = v.co * (1 + rough * noise.fractal(v.co * 1.2 + o, .8, 2.1, 4))
            for n, d in cuts:
                e = p.dot(n) - d
                if e > 0: p -= n * e * .9
            p = V((p.x * s[0] * r, p.y * s[1] * r, max(p.z, -.4) * s[2] * r)); v.co = p
        with self.at(x, y, z, rz): self.add(bm, m, True, sharp=50)

    # ------------------------------------------------------------ export
    def export(self, path=None):
        bm = self.bm
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.normal_update(); bm.verts.ensure_lookup_table(); bm.verts.index_update()
        co = np.array([v.co[:] for v in bm.verts]) if bm.verts else np.zeros((1, 3))
        lo, hi = co.min(0), co.max(0); size = float(np.linalg.norm(hi - lo))
        # ambient occlusion
        aoc = {}; lit = {}
        bake = bool(self.lights)
        if bake: self.ao = self.ao or 1
        if self.ao:
            solid = [f for f in bm.faces if self.mats[f.material_index] not in THIN + ('leaf', 'vine')]
            vs = [v.co.copy() for v in bm.verts]
            tree = BVHTree.FromPolygons(vs, [[v.index for v in f.verts] for f in solid]) if solid else None
            reach = min(max(size * .12, .25), 12) * self.ao
            dirs = []
            K = 14
            for i in range(K):
                u = (i + .5) / K; r_ = math.sqrt(u); a = i * 2.39996
                dirs.append((r_ * math.cos(a), r_ * math.sin(a), math.sqrt(1 - u)))
        def occlusion(v, n, c):
            if not self.ao or tree is None: return 1.0
            key = (v.index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if key in aoc: return aoc[key]
            t = n.orthogonal().normalized(); b = n.cross(t)
            o = v.co.lerp(c, .15) + n * (reach * .01 + .002)
            occ = 0.0
            for dx, dy, dz in dirs:
                d = t * dx + b * dy + n * dz
                hit = tree.ray_cast(o, d, reach)
                dist = hit[3] if hit[0] is not None else None
                if self.ground and d.z < -1e-3 and o.z > -.01:
                    g = o.z / -d.z
                    if g < reach and (dist is None or g < dist): dist = g
                if dist is not None: occ += 1 - dist / reach
            aoc[key] = 1 - min(1, occ / K * 1.5) * .85
            return aoc[key]
        if bake:
            jit = [V((0, 0, 0)), V((1, .3, .2)), V((-.6, .8, -.3)), V((-.3, -.9, .5)), V((.2, -.2, -1))]
            K2 = 24
            gdirs = [(math.sqrt((i + .5) / K2) * math.cos(i * 2.39996), math.sqrt((i + .5) / K2) * math.sin(i * 2.39996), math.sqrt(1 - (i + .5) / K2)) for i in range(K2)]
            def direct(o, n, soft=True):
                acc = [0., 0., 0.]
                for (p, cc, I, r) in self.lights:
                    d = p - o; dist = d.length
                    if dist < 1e-3: continue
                    d /= dist; lam = n.dot(d)
                    if lam <= 0: continue
                    e = I * lam / (dist * dist + .5)
                    if e < .004: continue
                    vis = 0.; S = jit if soft else jit[:1]
                    for j in S:
                        q = p + j * r - o; L_ = q.length
                        if tree.ray_cast(o, q / L_, max(L_ - .05, 0))[0] is None: vis += 1
                    vis /= len(S)
                    for k in range(3): acc[k] += cc[k] * e * vis
                if self.sky:
                    sd, sc = self.sky; lam = n.dot(sd)
                    if lam > 0 and tree.ray_cast(o, sd, 200)[0] is None:
                        for k in range(3): acc[k] += sc[k] * lam
                return acc
            cache2 = {}
            def lighting(v, n, c):
                key = (v.index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
                if key in lit: return lit[key]
                t = n.orthogonal().normalized(); b = n.cross(t)
                o = v.co.lerp(c, .08) + n * .012
                acc = direct(o, n)
                g = [0., 0., 0.]; open_ = 0.
                for dx, dy, dz in gdirs:
                    d = t * dx + b * dy + n * dz
                    hit = tree.ray_cast(o, d, 60)
                    if hit[0] is None:
                        open_ += 1
                        for k in range(3): g[k] += self.amb[k] * 3
                        continue
                    hk = hit[2]
                    if hk not in cache2:
                        hn = hit[1] if hit[1].dot(d) < 0 else -hit[1]
                        cache2[hk] = direct(hit[0] + hn * .02, hn, False)
                    near = min(1, hit[3] / 1.5); open_ += near
                    for k in range(3): g[k] += cache2[hk][k] * self.bounce * self.btint[k] + self.amb[k] * near
                res = tuple(acc[k] + g[k] / K2 for k in range(3))
                lit[key] = res; return res
        groups = {}
        for f in bm.faces:
            g = groups.setdefault(f.material_index, ({}, [], [], []))
            table, verts, idx, _ = g
            c = f.calc_center_median(); leafy = self.mats[f.material_index] in THIN + ('leaf', 'vine')
            for l in f.loops:
                n = l.vert.normal if f.smooth else f.normal
                cn = l.vert[self.nl]
                if cn.length > .5: n = cn
                elif f.smooth and any(not e.smooth for e in l.vert.link_edges):
                    # average only across smooth edges
                    acc = V(); seen = {f}; todo = [f]
                    while todo and len(seen) < 24:
                        cf = todo.pop(); acc += cf.normal * cf.calc_area()
                        for e in cf.edges:
                            if e.smooth and l.vert in e.verts:
                                for of in e.link_faces:
                                    if of not in seen and of.smooth: seen.add(of); todo.append(of)
                    n = acc.normalized() if acc.length > 0 else f.normal
                cc = l[self.cl]; uv = l[self.uv].uv
                ao = 1.0 if leafy or bake else occlusion(l.vert, n, c)
                p = l.vert.co
                rec = (round(p.x, 4), round(p.z, 4), round(-p.y, 4), round(n.x * 127), round(n.z * 127), round(-n.y * 127),
                       round(uv[0], 3), round(uv[1], 3), int(cc[0] * 255), int(cc[1] * 255), int(cc[2] * 255), int(ao * 255))
                i = table.get(rec)
                if i is None:
                    i = table[rec] = len(verts); verts.append(rec)
                    if bake: g[3].append((1, 1, 1) if leafy else lighting(l.vert, n, c))
                idx.append(i)
        pk = Pack(); out = []
        L = [float(lo[0]), float(lo[2]), float(-hi[1])]; H = [float(hi[0]), float(hi[2]), float(-lo[1])]
        ext = [max(h - l, 1e-4) for l, h in zip(L, H)]
        tris = 0
        lr = 1.0
        if bake:
            allv = np.array([x for g in groups.values() for x in g[3]]); lr = float(max(.5, min(8, np.percentile(allv, 99.5))))
        for mi, (_, verts, idx, bl) in sorted(groups.items()):
            a = np.array(verts, np.float64)
            q = np.round((a[:, :3] - L) / ext * 65535).astype(np.int64)
            uvq = np.round(a[:, 6:8] * 256).astype(np.int64)
            dl = lambda z: np.diff(z.T, axis=1, prepend=0).astype('<i2')
            out.append({'m': self.mats[mi], 'n': len(a), 'p': pk.add(dl(q)), 'nr': pk.add(a[:, 3:6].T, 'i1'), 'uv': pk.add(dl(uvq)),
                        'c': pk.add(a[:, 8:12].T, 'u1'), 'i': pk.add(dl(np.array(idx)[:, None])) if len(a) < 65536 else pk.add(idx, '<u4'), 'big': len(a) >= 65536})
            if bake and self.mats[mi] not in THIN + ('leaf', 'vine'):
                out[-1]['l'] = pk.add((np.sqrt(np.clip(np.array(bl) / lr, 0, 1)) * 255).round().T, 'u1')
            tris += len(idx) // 3
        meta = {'lo': L, 'ext': ext, 'g': out, 'marks': self.marks}
        if bake: meta['lr'] = lr
        if self.meta: meta['x'] = self.meta
        pk.save(path or f'{GAME}/assets/kit/{self.name}.bin', meta)
        print(f'MODEL {self.name} {tris} tris {os.path.getsize(path or f"{GAME}/assets/kit/{self.name}.bin") // 1024}K', flush=True)
        bm.free()


def ngon(r, n=8, rot=0, sy=1): return [(r * math.cos(rad(rot + i * 360 / n)), r * sy * math.sin(rad(rot + i * 360 / n))) for i in range(n)]
def curve(pts, n=8):
    """Catmull-Rom through points."""
    P = [V(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(P[-2]); return out
def taper(n, a, b, p=1.0): return [a + (b - a) * (i / (n - 1)) ** p for i in range(n)]

LEAF = {n: ((i % 4) / 4, 1 - (i // 4 + 1) / 2, (i % 4 + 1) / 4, 1 - (i // 4) / 2) for i, n in enumerate(['pine', 'oak', 'maple', 'hedge', 'grass', 'bloom', 'palm', 'twig'])}
ART = {n: ((i % 4) / 4 + .002, 1 - (i // 4 + 1) / 2 + .004, (i % 4 + 1) / 4 - .002, 1 - (i // 4) / 2 - .004) for i, n in enumerate(['boat', 'ships', 'anc1', 'anc2', 'anc3', 'hope', 'chart', 'poster'])}
ASPECT = {'boat': 1.16, 'ships': 1.49, 'anc1': .79, 'anc2': 1.11, 'anc3': .81, 'hope': .68, 'chart': .75, 'poster': .75}
