"""Modelling kit for the glade's Blender-built structures, adapted from tests/shrek-the-third/crown/blend/kit.py.
Game coordinates: x right, y up, z toward the front. Each family is one library material; vertex colours carry
tint, per-piece variation and ray-traced occlusion."""
import bpy, bmesh, math, os, random, subprocess, shutil
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../games/shrek-the-third/assets/play'))
TMP = '/tmp/play-glb'
os.makedirs(TMP, exist_ok=True)
TAU = math.tau
FAMILY = {
    'timber': ('timber', {'wear': 0.5, 'grime': 0.4}),
    'planks': ('planks_worn', {'wear': 0.5, 'grime': 0.4}),
    'paint': ('wood_painted', {'tint': '#e8e2d6', 'wear': 0.6, 'grime': 0.3}),
    'cloth': ('canvas', {'tint': '#f0ebe0', 'double': True, 'sss': 0.4}, 1.0),
    'velvet': ('velvet', {'tint': '#e8e0e0', 'double': True}),
    'stone': ('castle_stone', {'moss': 0.25, 'grime': 0.4}),
    'roof': ('shingles', {'tint': '#d8d0c8', 'double': True}),
    'gold': ('gold', {}),
    'iron': ('iron', {'wear': 0.4}),
    'rope': ('rope', {}),
    'gilt': ('gold', {'emit': '#ffb040', 'emitK': 0.2, 'rough': 0.32, 'rim': 0.6}),
    'glow': ('emissive', {'tint': '#ffd070', 'emitK': 1.2}),
    'bark': ('bark', {'moss': 0.35, 'scale': 0.6}),
    'leaf': ('leaves', {'tint': '#d8e0c8', 'double': True, 'carve': False, 'pom': False, 'scale': 0.5}),
}


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


class Model:
    def __init__(self, name, seed=1):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.name = name; self.parts = {}; self.mats = {}; self.rnd = random.Random(seed)
        self.group = name; self.stack = [Matrix.Identity(4)]; self.ao = None; self.jitter = 0.0; self.detail = True

    # ---- transforms
    def push(self, x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
        S = Matrix.Diagonal((*s, 1)) if isinstance(s, (tuple, list)) else Matrix.Scale(s, 4)
        M = Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4() @ S
        self.stack.append(self.stack[-1] @ M); return self
    def pop(self): self.stack.pop()
    def __call__(self, *a, **k):
        m = self
        class C:
            def __enter__(s): m.push(*a, **k); return m
            def __exit__(s, *e): m.pop()
        return C()

    def mat(self, spec):
        """spec: 'planks' | 'canvas#a02a3a' (a pale library surface multiplied by that colour)."""
        id, _, col = spec.partition('#')
        fam = FAMILY[id]; name = 'lib_' + fam[0] + '__' + id
        if name not in self.mats:
            m = bpy.data.materials.new(name); m.use_nodes = True
            for k, v in fam[1].items(): m[k] = v
            m['vcol'] = 1; self.mats[name] = m
        return name, srgb(col or 'ffffff'), fam[2] if len(fam) > 2 else 1.0

    def emit(self, spec, bm, smooth=False, bevel=0, seg=1, angle=40, uv=None, shade=1.0):
        """Add a bmesh (in local coords) to the model."""
        name, rgb, us = self.mat(spec)
        if bevel > 0 and self.detail:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
            if edges: bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        bmesh.ops.transform(bm, matrix=self.stack[-1], verts=bm.verts)
        if self.stack[-1].determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
        key = (self.group, name)
        P = self.parts.setdefault(key, {'v': [], 'f': [], 'c': [], 'uv': [], 'sm': []})
        base = len(P['v']); bm.verts.index_update()
        j = 1 + (self.rnd.uniform(-self.jitter, self.jitter) if self.jitter else 0)
        for v in bm.verts:
            P['v'].append(tuple(v.co)); a = shade * j * (self.ao(v.co, v.normal) if self.ao else 1)
            P['c'].append((min(1, rgb[0] * a), min(1, rgb[1] * a), min(1, rgb[2] * a), 1))
        for f in bm.faces:
            n = f.normal; ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            P['f'].append([base + v.index for v in f.verts]); P['sm'].append(smooth)
            for l in f.loops:
                c = l.vert.co
                if uv: u, w = uv(c)
                elif ay >= ax and ay >= az: u, w = c.x, -c.z
                elif ax >= az: u, w = c.z, c.y
                else: u, w = c.x, c.y
                P['uv'].append((u * us, w * us))
        bm.free()

    # ---- primitives
    def box(self, spec, x, y, z, w, h, d, b=0.02, ry=0, rx=0, rz=0, taper=None, seg=1, cuts=0):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
        for v in bm.verts:
            t = v.co.y + 0.5; kx, kz = (1 + (taper[0] - 1) * t, 1 + (taper[1] - 1) * t) if taper else (1, 1)
            v.co = Vector((v.co.x * w * kx, t * h, v.co.z * d * kz))
        with self(x, y, z, ry, rx, rz): self.emit(spec, bm, bevel=min(b, min(w, h, d) * 0.3), seg=seg)

    def lathe(self, spec, x, y, z, prof, n=16, smooth=True, sz=1.0, a0=0, a1=TAU, ry=0, rx=0, rz=0, wob=0, cap=True):
        bm = bmesh.new(); full = abs(a1 - a0 - TAU) < 1e-4; cols = n if full else n + 1; rings = []
        for (r, h) in prof:
            if r < 1e-5: rings.append([bm.verts.new((0, h, 0))]); continue
            ring = []
            for i in range(cols):
                a = a0 + (a1 - a0) * i / n; rr = r * (1 + wob * noise.noise(Vector((math.sin(a) * 2 + x, h * 1.3, math.cos(a) * 2 + z))))
                ring.append(bm.verts.new((math.sin(a) * rr, h, math.cos(a) * rr * sz)))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % cols
                if len(A) == 1 and len(B) == 1: continue
                if len(A) == 1: bm.faces.new((A[0], B[j], B[i]))
                elif len(B) == 1: bm.faces.new((A[i], A[j], B[0]))
                else: bm.faces.new((A[i], A[j], B[j], B[i]))
        if cap and full:
            if len(rings[0]) > 2: bm.faces.new(rings[0][::-1])
            if len(rings[-1]) > 2: bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if cap and full else None
        R = max(p[0] for p in prof)
        with self(x, y, z, ry, rx, rz):
            o = self.stack[-1].translation.copy()
            self.emit(spec, bm, smooth=smooth, uv=(lambda c: (math.atan2(c.x - o.x, c.z - o.z) * R, c.y)) if not (rx or rz) else None)

    def cyl(self, spec, x, y, z, r, h, r2=None, n=16, **k): self.lathe(spec, x, y, z, [(r, 0), (r if r2 is None else r2, h)], n=n, **k)

    def ball(self, spec, x, y, z, rx, ry=None, rz=None, n=2, lump=0, freq=1.5, rot=(0, 0, 0), fn=None, smooth=True):
        ry = rx if ry is None else ry; rz = rx if rz is None else rz
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=n + 1, radius=1)
        off = Vector((x * 1.7, y * 2.3, z * 0.9))
        for v in bm.verts:
            p = v.co.copy(); f = 1 + (lump * noise.fractal(p * freq + off, 1.0, 2.0, 3) if lump else 0)
            q = Vector((p.x * rx * f, p.y * ry * f, p.z * rz * f))
            v.co = fn(q, p) if fn else q
        with self(x, y, z, rot[1], rot[0], rot[2]): self.emit(spec, bm, smooth=smooth)

    def tube(self, spec, pts, r, n=8, steps=None, cap=True, lump=0, flat=1.0):
        P = [Vector(p) for p in pts]
        if steps is None: steps = max(2, len(P) * 4) if len(P) > 2 else 1
        S = spline(P, steps); R = r if callable(r) else (lambda u: r)
        bm = bmesh.new(); rings = []; up = Vector((0, 1, 0))
        for i, p in enumerate(S):
            t = (S[min(i + 1, len(S) - 1)] - S[max(i - 1, 0)]).normalized()
            if i == 0 and abs(t.y) > 0.9: up = Vector((1, 0, 0))
            nn = up.cross(t).normalized(); bb = t.cross(nn); up = bb; u = i / (len(S) - 1); rr = max(R(u), 1e-3)
            ring = []
            for k in range(n):
                a = TAU * k / n; d = nn * math.cos(a) + bb * math.sin(a) * flat
                f = 1 + (lump * noise.noise(p * 1.5 + d) if lump else 0)
                ring.append(bm.verts.new(p + d * rr * f))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
        if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.emit(spec, bm, smooth=True)

    def beam(self, spec, a, b, w, d=None, bev=0.015):
        a, b = Vector(a), Vector(b); d = d or w; L = (b - a).length
        q = Vector((0, 1, 0)).rotation_difference((b - a).normalized())
        self.stack.append(self.stack[-1] @ Matrix.Translation(a) @ q.to_matrix().to_4x4())
        self.box(spec, 0, 0, 0, w, L, d, b=bev); self.pop()

    def prism(self, spec, pts, depth, x=0, y=0, z=0, b=0.01, ry=0, rx=0, rz=0):
        """Extrude a 2D outline (x, y) along z, centred."""
        bm = bmesh.new(); vs = [bm.verts.new((px, py, -depth / 2)) for px, py in pts]
        f = bm.faces.new(vs); r = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        with self(x, y, z, ry, rx, rz): self.emit(spec, bm, bevel=b)

    def grid(self, spec, nu, nv, fn, close_u=False, thick=0, smooth=True, uv=None):
        bm = bmesh.new(); cols = nu if close_u else nu + 1
        V = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(cols)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu):
                a, b = V[j][i], V[j][(i + 1) % cols]; c, d = V[j + 1][(i + 1) % cols], V[j + 1][i]
                try: bm.faces.new((a, b, c, d))
                except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if thick: bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.emit(spec, bm, smooth=smooth, uv=uv)

    def torus(self, spec, x, y, z, R, r, n=24, m=8, **k):
        self.lathe(spec, x, y, z, [(R + r * math.cos(-math.pi / 2 + TAU * i / m), r * math.sin(-math.pi / 2 + TAU * i / m)) for i in range(m + 1)], n=n, cap=False, **k)

    def meta(self, spec, elems, res=0.08, thresh=0.6, dec=None):
        """Blobby sculpt from metaballs: [(x,y,z,r) | (x,y,z,r,sx,sy,sz) | ('cap',a,b,r)]."""
        mb = bpy.data.metaballs.new('mb'); mb.resolution = res; mb.render_resolution = res; mb.threshold = thresh
        ob = bpy.data.objects.new('mb', mb); bpy.context.scene.collection.objects.link(ob)
        for e in elems:
            if e[0] == 'cap':
                a, b, r = Vector(e[1]), Vector(e[2]), e[3]; el = mb.elements.new(type='CAPSULE'); el.co = (a + b) / 2; el.radius = r * 1.7
                el.size_x = (b - a).length / 2; el.rotation = Vector((1, 0, 0)).rotation_difference((b - a).normalized())
            else:
                x, y, z, r = e[:4]
                if len(e) > 4:
                    el = mb.elements.new(type='ELLIPSOID'); el.size_x, el.size_y, el.size_z = e[4], e[5], e[6]
                else: el = mb.elements.new(type='BALL')
                el.co = (x, y, z); el.radius = abs(r) * 1.7; el.use_negative = r < 0
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob)
        if dec:
            o2 = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o2)
            md = o2.modifiers.new('d', 'DECIMATE'); md.ratio = dec
            dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(o2.evaluated_get(dg)); bpy.data.objects.remove(o2); me = me2
        bm = bmesh.new(); bm.from_mesh(me); self.emit(spec, bm, smooth=True)

    # ---- export
    def occlude(self, reach=2.5, rays=14, floor=0.35):
        V, F = [], []
        for P in self.parts.values():
            o = len(V); V += [Vector(v) for v in P['v']]; F += [[o + i for i in f] for f in P['f']]
        o = len(V); V += [Vector(v) for v in ((-200, 0, -200), (-200, 0, 200), (200, 0, 200), (200, 0, -200))]; F.append([o, o + 1, o + 2, o + 3])
        tree = BVHTree.FromPolygons(V, F)
        N = [Vector() for _ in V]
        for f in F:
            n = (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]])
            for i in f: N[i] += n
        dirs = []
        for i in range(rays):
            u = (i + 0.5) / rays; r = math.sqrt(u); a = i * 2.39996
            dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
        cache = {}; k = 0
        for P in self.parts.values():
            for i in range(len(P['v'])):
                p, n = V[k], N[k].normalized(); k += 1
                key = (round(p.x, 1), round(p.y, 1), round(p.z, 1), round(n.x, 0), round(n.y, 0), round(n.z, 0))
                if key not in cache:
                    q = Vector((0, 0, 1)).rotation_difference(n); o = p + n * 0.03; hit = 0.0
                    for d in dirs:
                        h = tree.ray_cast(o, q @ d, reach)
                        if h[0] is not None: hit += 1 - (h[3] / reach) ** 2
                    cache[key] = 1 - (1 - floor) * hit / rays
                a = cache[key]; c = P['c'][i]; P['c'][i] = (c[0] * a, c[1] * a, c[2] * a, 1)

    def save(self, sharp=50):
        groups = {}
        for (g, m), P in self.parts.items(): groups.setdefault(g, []).append((m, P))
        tris = 0
        for g, lst in groups.items():
            verts, faces, cols, uvs, sm, mi = [], [], [], [], [], []
            me = bpy.data.meshes.new(g)
            for idx, (m, P) in enumerate(lst):
                o = len(verts); verts += [(x, -z, y) for x, y, z in P['v']]; cols += P['c']; uvs += P['uv']; sm += P['sm']
                faces += [[o + i for i in f] for f in P['f']]; mi += [idx] * len(P['f']); me.materials.append(self.mats[m])
            me.from_pydata(verts, [], faces)
            me.polygons.foreach_set('material_index', mi); me.polygons.foreach_set('use_smooth', sm)
            uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', [c for t in uvs for c in t])
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', [c for t in cols for c in t])
            me.color_attributes.active_color = ca
            me.validate(); me.update()
            try: me.set_sharp_from_angle(angle=math.radians(sharp))
            except Exception as e: print('sharp', e)
            ob = bpy.data.objects.new(g, me); bpy.context.scene.collection.objects.link(ob)
            tris += sum(len(p.vertices) - 2 for p in me.polygons)
        raw = f'{TMP}/{self.name}.glb'
        bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', export_extras=True, export_yup=True, export_apply=True,
                                  export_vertex_color='ACTIVE', export_animations=False, export_materials='EXPORT')
        out = f'{OUT}/{self.name}.glb'
        gp = os.environ.get('GLTFPACK') or shutil.which('gltfpack') or '/tmp/gt/node_modules/.bin/gltfpack'
        subprocess.run([gp, '-i', raw, '-o', out, '-cc', '-ce', 'ext', '-km', '-ke', '-kn', '-kv', '-vtf'], check=True, stdout=subprocess.DEVNULL)
        print(f'SAVED {self.name}: {tris} tris, {os.path.getsize(out) // 1024} KB')


def spline(P, n):
    if len(P) == 2: return [P[0].lerp(P[1], i / n) for i in range(n + 1)]
    out = []; m = len(P) - 1
    for i in range(n + 1):
        x = i / n * m; k = min(int(x), m - 1); t = x - k
        a, b, c, d = P[max(k - 1, 0)], P[k], P[k + 1], P[min(k + 2, m)]
        out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return out


def arch(w, h, n=10, pointed=False):
    r = w / 2; pts = [(-r, 0), (r, 0)]
    if pointed:
        rise = min(h, w * 0.8); s = h - rise; R = (r * r + rise * rise) / (2 * r); a1 = math.atan2(rise, R - r)
        right = [(r - R + math.cos(a1 * i / n) * R, s + math.sin(a1 * i / n) * R) for i in range(n + 1)]
        return pts + right + [(-x, y) for x, y in right[-2::-1]]
    s = h - r
    return pts + [(math.cos(math.pi * i / (2 * n)) * r, s + math.sin(math.pi * i / (2 * n)) * r) for i in range(2 * n + 1)]


