# Small modelling kit on top of Blender's bmesh. Authored in game space:
# +y up, +z is the front of the prop, metres.
import bpy, bmesh, math, random, json, os, re
import numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
_info = open(os.path.join(HERE, '../../../games/house-of-leaves/js/gfx/matinfo.js')).read()
AVG = json.loads(re.search(r'AVG = (\{.*?\});', _info).group(1))
LAYER = {k: i for i, k in enumerate(AVG)}
SCALE = dict(wood=1.0, timber=1.2, planks=1.5, cloth=0.5, velvet=0.6, leather=0.6, steel=1.2, rust=1.2, bark=1.2, rock=2.5, marble=1.5, brick=1.8, concrete=2, ash=2.5, corrugated=1.5, panel=1.5, carpet=1.2, boards=1.5, oldboards=1.5, siding=2, roof=2, stucco=2, plaster=2, tile=1.2, cinder=2, dirt=2, grass=2, leaves=2, snow=2, ruin=2)

# Surfaces whose relief is deep enough for the shader to carve their outline (see carves() in js/gfx/mats.js).
# Solid blocks of these are left sharp-edged, and round ones are given more sides.
CARVED = {'brick', 'rock', 'siding', 'corrugated', 'ash', 'bark', 'ruin', 'roof'}

def lin(h):
    if not isinstance(h, str): return np.array(h, float)
    return (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** 2.2

class Mat:
    def __init__(s, col='#808080', tex=None, rough=0.6, metal=0.0, emis=0.0, dye=0, scale=None, uv=None):
        s.tex, s.rough, s.metal, s.emis, s.dye, s.uv = tex, rough, metal, emis, dye, uv
        s.scale = scale or SCALE.get(tex, 1.5)
        c = lin(col)
        if tex:
            s.id = LAYER[tex]
            # tint so the texture averages to the requested colour
            s.c = np.minimum(c / np.maximum(np.array(AVG[tex]), 0.004), 2.0) if col else np.ones(3)
            s.r = min(1, rough / 0.6 / 1.6 * 0.95) if rough != 0.6 else 1 / 1.6
            s.enc = s.c
        else:
            s.id = 255; s.r = rough; s.enc = c * 2

def M(col='#808080', **k): return Mat(col, **k)
def T(tex, col=None, **k): return Mat(col, tex=tex, **k)

def X(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    S = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ S

class Prop:
    def __init__(s, name):
        s.name = name; s.parts = []; s.stack = [Matrix.Identity(4)]; s.rng = random.Random(name); s.ground = True; s.aodist = None; s.meta = {}
    # ---- transforms
    def push(s, *a, **k): s.stack.append(s.stack[-1] @ X(*a, **k)); return s
    def pop(s): s.stack.pop()
    def add(s, bm, mat, xf=None, smooth=40, sway=0.0):
        bmesh.ops.transform(bm, matrix=s.stack[-1] @ (xf or Matrix.Identity(4)), verts=bm.verts)
        s.parts.append((bm, mat, smooth, sway)); return bm

    # ---- primitives
    def box(s, mat, x, y, z, w, h, d, bev=0.008, seg=1, xf=None, **r):
        """centred in x,z; y is the base"""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
        b = min(bev, min(w, h, d) * 0.45)
        if mat.tex in CARVED and min(w, h, d) >= 0.12 and seg == 1: b = 0
        if b > 0.0015: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect='EDGES')
        return s.add(bm, mat, X(x, y + h / 2, z, **r) if xf is None else xf, smooth=50 if seg > 1 else 30)
    def soft(s, mat, x, y, z, w, h, d, r=0.05, puff=0.02, cuts=3, **rot):
        """upholstered cushion"""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
        half = Vector((w / 2, h / 2, d / 2)); r = min(r, min(half) * 0.95)
        for v in bm.verts:
            p = Vector((v.co.x * w, v.co.y * h, v.co.z * d))
            inner = Vector([max(-half[i] + r, min(half[i] - r, p[i])) for i in range(3)])
            n = p - inner
            if n.length > 1e-6: p = inner + n.normalized() * r
            q = [1 - (v.co[i] * 2) ** 2 for i in range(3)]
            for i in range(3):
                if abs(v.co[i]) > 0.49: p[i] += math.copysign(puff * q[(i + 1) % 3] * q[(i + 2) % 3], v.co[i])
            v.co = p
        return s.add(bm, mat, X(x, y + h / 2, z, **rot), smooth=80)
    def lathe(s, mat, prof, x=0, y=0, z=0, seg=16, cap=True, smooth=50, arc=360, **r):
        bm = bmesh.new(); full = arc >= 360; n = seg if full else seg + 1
        rings = []
        for (rad, h) in prof:
            if rad < 1e-5: rings.append([bm.verts.new((0, h, 0))])
            else: rings.append([bm.verts.new((rad * math.cos(math.radians(arc) * i / seg), h, -rad * math.sin(math.radians(arc) * i / seg))) for i in range(n)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % n
                if len(a) == 1 and len(b) == 1: continue
                if len(a) == 1: bm.faces.new((a[0], b[j], b[i]))
                elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
                else: bm.faces.new((a[i], a[j], b[j], b[i]))
        if cap and full:
            if len(rings[0]) > 1: bm.faces.new(rings[0][::-1])
            if len(rings[-1]) > 1: bm.faces.new(rings[-1])
        if "sc" in r: r["s"] = r.pop("sc")
        return s.add(bm, mat, X(x, y, z, **r), smooth)
    def cyl(s, mat, x, y, z, r, h, r2=None, seg=12, bev=0.0, **k):
        r2 = r if r2 is None else r2
        if mat.tex in CARVED and r >= 0.12 and seg >= 7: seg = max(seg, 18 if r > 0.3 else 12); bev = 0
        if bev: return s.lathe(mat, [(r - bev, 0), (r, bev), (r2, h - bev), (r2 - bev, h)], x, y, z, seg, **k)
        return s.lathe(mat, [(r, 0), (r2, h)], x, y, z, seg, **k)
    def ball(s, mat, x, y, z, r, sc=(1, 1, 1), sub=2, rough=0.0, freq=2.0, sway=0.0, **rot):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = Vector((s.rng.random() * 50, s.rng.random() * 50, 0))
        for v in bm.verts:
            k = 1 + (noise.noise(v.co * freq + o) * rough if rough else 0)
            v.co = Vector((v.co.x * sc[0], v.co.y * sc[1], v.co.z * sc[2])) * r * k
        return s.add(bm, mat, X(x, y, z, **rot), 80, sway)
    def tube(s, mat, pts, r, seg=8, cap=True, sway=0.0, wrap=False):
        """wrap: run the texture around and along the tube"""
        pts = [Vector(p) for p in pts]; rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
        bm = bmesh.new(); rings = []; up = Vector((0, 1, 0))
        if wrap:
            uvl = bm.loops.layers.uv.new('w'); around = max(1, round(math.tau * rs[0] / mat.scale)); run = [0.0]
            for a, b in zip(pts, pts[1:]): run.append(run[-1] + (b - a).length / mat.scale)
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if abs(t.dot(up)) > 0.95: up = Vector((1, 0, 0))
            a = t.cross(up).normalized(); up = a.cross(t).normalized()
            rings.append([bm.verts.new(p + (a * math.cos(k * math.tau / seg) + up * math.sin(k * math.tau / seg)) * rs[i]) for k in range(seg)])
        for i, (A, B) in enumerate(zip(rings, rings[1:])):
            for k in range(seg):
                j = (k + 1) % seg; f = bm.faces.new((A[k], B[k], B[j], A[j]))
                if wrap:
                    u0, u1 = k / seg * around, (k + 1) / seg * around
                    for l, t in zip(f.loops, ((u0, -run[i]), (u0, -run[i + 1]), (u1, -run[i + 1]), (u1, -run[i]))): l[uvl].uv = t
        if cap and not wrap:
            bm.faces.new(rings[0]); bm.faces.new(rings[-1][::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return s.add(bm, mat, None, 60, sway)
    def rod(s, mat, a, b, r, r2=None, seg=8): return s.tube(mat, [a, b], [r, r if r2 is None else r2], seg)
    def beam(s, mat, a, b, w, d=None, bev=0.004):
        a, b = Vector(a), Vector(b); t = b - a
        q = Vector((0, 1, 0)).rotation_difference(t.normalized())
        return s.box(mat, 0, 0, 0, w, t.length, d or w, bev, xf=Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4())
    def torus(s, mat, x, y, z, R, r, seg=20, sides=6, arc=360, **rot):
        pts = [(R * math.cos(math.radians(arc) * i / seg), R * math.sin(math.radians(arc) * i / seg), 0) for i in range(seg + 1)]
        s.push(x, y, z, **rot); s.tube(mat, pts, r, sides, cap=arc < 360); s.pop()
    def prism(s, mat, poly, depth, x=0, y=0, z=0, bev=0.0, **rot):
        """extrude an xy polygon along z, centred"""
        bm = bmesh.new()
        f = [bm.verts.new((px, py, depth / 2)) for px, py in poly]; b = [bm.verts.new((px, py, -depth / 2)) for px, py in poly]
        bm.faces.new(f); bm.faces.new(b[::-1])
        n = len(poly)
        for i in range(n):
            j = (i + 1) % n; bm.faces.new((f[i], b[i], b[j], f[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=1, affect='EDGES', clamp_overlap=True)
        return s.add(bm, mat, X(x, y, z, **rot), 30)
    def sheet(s, mat, fn, nu, nv, sway=0.0, xf=None, thick=0.0):
        """parametric surface fn(u,v)->(x,y,z)"""
        bm = bmesh.new(); g = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu): bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
        if thick: bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
        return s.add(bm, mat, xf, 70, sway)
    def card(s, mat, c, u, v, cell, sway=0.5, nrm=None, shade=None):
        """alpha-cut quad centred at c with half axes u, v; cell = atlas rect. shade: occlusion at root and tip"""
        s.cards = getattr(s, 'cards', []); W = s.stack[-1]; R = W.to_3x3()
        s.cards.append((W @ Vector(c), R @ Vector(u), R @ Vector(v), cell, mat, sway, (R @ Vector(nrm)).normalized() if nrm else None, shade))
    def picture(s, name, x, y, z, w, h, emis=0.0, k=1.0, flip=False):
        """a print or painting from the atlas, facing +z; y is the base"""
        from kitlist import pic
        u0, v0, u1, v1 = pic(name, w / h)
        if flip: u0, u1 = u1, u0
        s.pics = getattr(s, 'pics', []); W = s.stack[-1]
        c = [W @ Vector((x + a * w / 2, y + b * h, z)) for a, b in ((-1, 0), (1, 0), (1, 1), (-1, 1))]
        s.pics.append((c, (W.to_3x3() @ Vector((0, 0, 1))).normalized(), ((u0, v1), (u1, v1), (u1, v0), (u0, v0)), emis, k))
    def skinmesh(s, mat, verts, edges, radii, sub=1, xf=None):
        """organic shape from a skeleton using Blender's skin modifier"""
        me = bpy.data.meshes.new('sk'); me.from_pydata(verts, edges, [])
        ob = bpy.data.objects.new('sk', me); bpy.context.scene.collection.objects.link(ob)
        ob.modifiers.new('skin', 'SKIN')
        for i, d in enumerate(me.skin_vertices[0].data):
            r = radii[i]; d.radius = r if isinstance(r, tuple) else (r, r)
        me.skin_vertices[0].data[0].use_root = True
        if sub: ob.modifiers.new('sub', 'SUBSURF').levels = sub
        return s.from_object(ob, mat, xf)
    def from_object(s, ob, mat, xf=None, smooth=70):
        dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
        bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
        me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return s.add(bm, mat, xf, smooth)
    def subsurf(s, bm, lv=1):
        me = bpy.data.meshes.new('s'); bm.to_mesh(me); ob = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(ob)
        ob.modifiers.new('sub', 'SUBSURF').levels = lv
        dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); bm.clear(); bm.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return bm

    # ---- export
    def build(s):
        P, N, UV, C, MT, AO, SW, I, IC = [], [], [], [], [], [], [], [], []
        allv, allf = [], []
        for bm, *_ in s.parts:
            bm.verts.index_update(); o = len(allv)
            allv += [v.co.copy() for v in bm.verts]; allf += [[o + v.index for v in f.verts] for f in bm.faces]
        if allv:
            lo = Vector([min(v[i] for v in allv) for i in range(3)]); hi = Vector([max(v[i] for v in allv) for i in range(3)])
        else: lo, hi = Vector((-1, 0, -1)), Vector((1, 1, 1))
        size = max((hi - lo).length, 0.05); dist = s.aodist or min(1.2, size * 0.35)
        if s.ground:
            o = len(allv); e = size * 2
            allv += [Vector((-e, -0.002, -e)), Vector((e, -0.002, -e)), Vector((e, -0.002, e)), Vector((-e, -0.002, e))]; allf.append([o, o + 1, o + 2, o + 3])
        bvh = BVHTree.FromPolygons(allv, allf) if allf else None
        K = 14; dirs = []
        for i in range(K):
            u = (i + 0.5) / K; a = i * 2.39996; r = math.sqrt(u); dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
        cache = {}
        def ao(p, n):
            if not bvh or s.aodist == 0: return 1.0
            key = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if key in cache: return cache[key]
            q = Vector((0, 0, 1)).rotation_difference(n); o = p + n * (size * 0.004 + 0.001); occ = 0
            for d in dirs:
                hit = bvh.ray_cast(o, q @ d, dist)
                if hit[0] is not None: occ += 1 - hit[3] / dist * 0.6
            cache[key] = v = 1 - 0.85 * occ / K; return v
        for bm, mat, smooth, sway in s.parts:
            bm.normal_update(); lim = math.cos(math.radians(smooth)); keymap = {}; uvl = bm.loops.layers.uv.get('w')
            enc = np.clip(np.sqrt(mat.enc / 2) * 255, 0, 255)
            mt = (mat.id, mat.r * 255, mat.metal * 255, math.sqrt(min(1, mat.emis / 24)) * 255)
            for f in bm.faces:
                fn = f.normal; ax = max(range(3), key=lambda i: abs(fn[i])); tri = []
                for l in f.loops:
                    n = Vector()
                    for g in l.vert.link_faces:
                        if g.normal.dot(fn) > lim: n += g.normal * (g.calc_area() + 1e-9)
                    n = n.normalized() if n.length > 0 else fn.copy()
                    p = l.vert.co
                    if uvl is not None: u, v = l[uvl].uv
                    elif mat.tex:
                        u, v = ((p.z, -p.y), (p.x, p.z), (p.x, -p.y))[ax]; u /= mat.scale; v /= mat.scale
                    else: u = v = 0; 
                    key = (l.vert.index, round(n.x, 2), round(n.y, 2), round(n.z, 2), (round(u, 3), round(v, 3)) if uvl is not None else ax if mat.tex else 0)
                    k = keymap.get(key)
                    if k is None:
                        k = keymap[key] = len(P); P.append(p[:]); N.append(n[:]); UV.append((u, v)); C.append((*enc, 255 if mat.dye else 0)); MT.append(mt)
                        AO.append(1.0 if mat.emis else ao(p, n)); SW.append(sway * max(0, (p.y - lo.y) / max(hi.y - lo.y, 1e-3)))
                    tri.append(k)
                for i in range(1, len(tri) - 1): I += (tri[0], tri[i], tri[i + 1])
            bm.free()
        for c, n, uv, emis, k in getattr(s, 'pics', []):
            o = len(P); e = min(255, math.sqrt(k / 2) * 255)
            for q, t in zip(c, uv):
                P.append(q[:]); N.append(n[:]); UV.append(t); C.append((e, e, e, 0)); MT.append((250, 150, 0, math.sqrt(min(1, emis / 24)) * 255)); AO.append(1.0); SW.append(0)
            I += (o, o + 1, o + 2, o, o + 2, o + 3)
        cards = getattr(s, 'cards', [])
        if cards:
            top = max(c.y for c, *_ in cards); bot = min(c.y for c, *_ in cards)
        for c, u, v, (u0, v0, u1, v1), mat, sway, nrm, shade in cards:
            n = Vector(nrm) if nrm else u.cross(v).normalized(); k = len(P)
            enc = np.clip(np.sqrt(mat.enc / 2) * 255, 0, 255)
            for a, b, uu, vv in ((-1, -1, u0, v1), (1, -1, u1, v1), (1, 1, u1, v0), (-1, 1, u0, v0)):
                P.append((c + u * a + v * b)[:]); N.append(n[:]); UV.append((uu, vv)); C.append((*enc, 255 if mat.dye else 0)); MT.append((251, 200, 0, 0))
                AO.append((shade[1] if b > 0 else shade[0]) if shade else 0.5 + 0.5 * (c.y - bot) / max(top - bot, 0.3) if top - bot > 0.3 else (1.0 if b > 0 else 0.55)); SW.append(sway * (1 if b > 0 else 0.4))
            IC += (k, k + 1, k + 2, k, k + 2, k + 3)
        return dict(P=np.array(P, np.float32), N=np.array(N, np.float32), UV=np.array(UV, np.float32), C=np.array(C, np.uint8), MT=np.array(MT, np.uint8),
                    AO=np.array(AO, np.float32), SW=np.array(SW, np.float32), I=np.array(I, np.int32), IC=np.array(IC, np.int32))

REG = {}
def prop(name, **meta):
    def deco(fn): REG[name] = (fn, meta); return fn
    return deco

def Card(k=(1, 1, 1), dye=0):
    m = Mat('#808080', dye=dye); m.enc = np.array(k, float); return m
