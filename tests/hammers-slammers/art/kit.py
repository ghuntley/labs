# Modelling helpers for the Blender-built vehicles and props (adapted from the
# Neuromancer kit in this repository). Geometry is in game space: x right, y up,
# forward is -z. Blender bevels, splits normals and bakes ambient occlusion.
import bpy, bmesh, math, random, json, struct, zlib, os
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../games/hammers-slammers/assets'))

def lin(h):
    if not isinstance(h, str): return tuple(h)
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

# Surface kinds understood by js/gfx/models.js
PAINT, PLAIN, METAL, GLOW, GLASS, ACCENT, TRACK, STONE, CLOTH, SKIRT, MASONRY, PLASTER, WOOD, TILES, SLATE, SHEET, THATCH, BRICK, BARK, RUST, ASPHALT, SKIN = range(22)
# Deep-relief surfaces keep square edges: silhouette parallax mapping carves them in the shader.
DEEP = {STONE, MASONRY, TILES, SLATE, BRICK, THATCH, BARK}
SOFT = {GLOW, GLASS, CLOTH, SKIN, TRACK}
class Mat:
    def __init__(s, c, k=PLAIN): s.c, s.k = lin(c), k

class Model:
    def __init__(s, name, seed=1):
        s.name = name; s.bm = bmesh.new(); s.mats = []; s.mi = 0; s.T = Matrix.Identity(4); s.stack = []
        s.rng = random.Random(seed); s.marks = {}; s.micro = .03; s.wl = s.bm.faces.layers.int.new('wear')
        s.mat('#808080')
    def mat(s, c, k=PLAIN):
        M = c if isinstance(c, Mat) else Mat(c, k)
        for i, o in enumerate(s.mats):
            if (o.c, o.k) == (M.c, M.k): s.mi = i; return s
        s.mats.append(M); s.mi = len(s.mats) - 1; return s
    def push(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1):
        s.stack.append(s.T.copy())
        S = Matrix.Diagonal((*(sc if isinstance(sc, (tuple, list)) else (sc, sc, sc)), 1))
        s.T = s.T @ Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4() @ S
        return s
    def pop(s): s.T = s.stack.pop(); return s
    def mark(s, k, *p): s.marks[k] = [round(v, 4) for v in (s.T @ Vector(p))]

    def _add(s, bm, smooth=False, worn=()):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        vm = {v: s.bm.verts.new(s.T @ v.co) for v in bm.verts}
        worn = set(worn)
        for f in bm.faces:
            try:
                nf = s.bm.faces.new([vm[v] for v in f.verts]); nf.material_index = s.mi; nf.smooth = smooth
                if f in worn: nf[s.wl] = 1
                elif worn: nf.smooth = False  # keep the main faces flat beside a rounded bevel
            except ValueError: pass
        bm.free(); return s

    def _bevel(s, bm, bev, seg, clamp=True):
        """Chamfer edges. Without an explicit size, a micro-bevel catches the light on hard edges."""
        k = s.mats[s.mi].k
        if bev <= 0:
            if k in DEEP or k in SOFT or s.micro <= 0 or not bm.verts: return ()
            co = np.array([v.co[:] for v in bm.verts]); ext = np.sort(co.max(0) - co.min(0))
            if ext[0] < .08 or ext[1] < .3: return ()
            bev = min(s.micro, ext[0] * .2)
            bm.normal_update()
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .6]
            if not edges: return ()
        else: edges = bm.edges[:] + bm.verts[:]
        try: return bmesh.ops.bevel(bm, geom=edges, offset=bev, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=clamp)['faces']
        except Exception: return ()

    def box(s, x, y, z, w, h, d, bev=0.0, seg=1, taper=None):
        """Box centred at x,y,z. taper=(sx,sz) scales the top."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.y = v.co.y; v.co.z *= taper[1]
            v.co = Vector((v.co.x * w, v.co.y * h, v.co.z * d))
        worn = s._bevel(bm, min(bev, min(w, h, d) * 0.45), seg, bev <= 0)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z))
        return s._add(bm, seg > 1, worn)
    def slab(s, x0, y0, z0, x1, y1, z1, bev=0.0, seg=1): return s.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), bev, seg)

    def lathe(s, prof, n=16, at=(0, 0, 0), axis='y', cap=True, a0=0, a1=2 * math.pi, sx=1, sz=1, smooth=True):
        """prof: [(r, h)] along axis."""
        bm = bmesh.new(); full = abs(a1 - a0 - 2 * math.pi) < 1e-4; cnt = n if full else n + 1
        rings = []
        for r, h in prof:
            ring = []
            for i in range(cnt if r > 1e-6 else 1):
                a = a0 + (a1 - a0) * i / n; u, v = math.cos(a) * r * sx, math.sin(a) * r * sz
                p = {'y': (u, h, v), 'z': (u, v, h), 'x': (h, u, v)}[axis]
                ring.append(bm.verts.new(Vector(p) + Vector(at)))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % cnt
                if len(A) == 1 and len(B) == 1: continue
                if len(A) == 1: bm.faces.new((A[0], B[j], B[i]))
                elif len(B) == 1: bm.faces.new((A[i], A[j], B[0]))
                else: bm.faces.new((A[i], A[j], B[j], B[i]))
        if cap and full:
            for R in (rings[0], rings[-1]):
                if len(R) > 2:
                    try: bm.faces.new(R)
                    except ValueError: pass
        return s._add(bm, smooth)
    def ring(s, x, y, z, r, h, t, n=24, sz=1.0):
        return s.lathe([(r, 0), (r + t, 0), (r + t, h), (r, h)], n, (x, y, z), cap=False, sz=sz)
    def cyl(s, x, y, z, r, h, n=12, axis='y', r2=None, bev=0.0):
        r2 = r if r2 is None else r2
        if not bev and s.micro > 0 and min(r, r2) > .25 and h > .15 and s.mats[s.mi].k not in DEEP | SOFT: bev = min(s.micro, h * .2)
        prof = [(r - bev, -h / 2), (r, -h / 2 + bev), (r2, h / 2 - bev), (r2 - bev, h / 2)] if bev else [(r, -h / 2), (r2, h / 2)]
        return s.lathe(prof, n, (x, y, z), axis)
    def ball(s, x, y, z, r, n=12, sc=(1, 1, 1)):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(4, n // 2), radius=r)
        for v in bm.verts: v.co = Vector((v.co.x * sc[0] + x, v.co.z * sc[1] + y, v.co.y * sc[2] + z))
        return s._add(bm, True)
    def torus(s, x, y, z, R, r, n=24, m=6, axis='y', a0=0, a1=2 * math.pi):
        pts = []
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n; u, v = math.cos(a) * R, math.sin(a) * R
            pts.append(Vector({'y': (u, 0, v), 'z': (u, v, 0), 'x': (0, u, v)}[axis]) + Vector((x, y, z)))
        return s.tube(pts, r, m, cap=abs(a1 - a0 - 2 * math.pi) > 1e-3)
    def tube(s, pts, r, n=6, r2=None, cap=True, radii=None):
        P = [Vector(p) for p in pts]; bm = bmesh.new(); rings = []; side = None
        for j, p in enumerate(P):
            t = (P[min(j + 1, len(P) - 1)] - P[max(j - 1, 0)]).normalized()
            if side is None:
                side = t.cross(Vector((0, 1, 0)))
                if side.length < 1e-3: side = t.cross(Vector((1, 0, 0)))
            side = (side - t * side.dot(t)).normalized(); up = t.cross(side)
            rr = radii[j] if radii else (r if r2 is None else r + (r2 - r) * j / (len(P) - 1))
            rings.append([bm.verts.new(p + (side * math.cos(2 * math.pi * i / n) + up * math.sin(2 * math.pi * i / n)) * rr) for i in range(n)])
        for A, B in zip(rings, rings[1:]):
            for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        if cap: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
        return s._add(bm, True)
    def rod(s, a, b, r, n=6, r2=None): return s.tube([a, b], r, n, r2)
    def prism(s, pts, d, axis='z', at=(0, 0, 0), bev=0.0, seg=1):
        """Extrude a 2D outline. axis z: pts are (x,y); axis x: (z,y); axis y: (x,z)."""
        bm = bmesh.new()
        f = lambda u, v, w: Vector({'z': (u, v, w), 'x': (w, v, u), 'y': (u, w, v)}[axis]) + Vector(at)
        A = [bm.verts.new(f(u, v, -d / 2)) for u, v in pts]; B = [bm.verts.new(f(u, v, d / 2)) for u, v in pts]
        bm.faces.new(A); bm.faces.new(B[::-1])
        for i in range(len(pts)):
            j = (i + 1) % len(pts); bm.faces.new((A[i], A[j], B[j], B[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return s._add(bm, seg > 1, s._bevel(bm, bev, seg))
    def loft(s, secs, n=16, cap=True, smooth=True, power=2.0):
        """secs: [(z, rx, ry, cy=0, cx=0)] superellipse sections along z."""
        bm = bmesh.new(); rings = []
        for sec in secs:
            z, rx, ry = sec[:3]; cy = sec[3] if len(sec) > 3 else 0; cx = sec[4] if len(sec) > 4 else 0; pw = sec[5] if len(sec) > 5 else power
            ring = []
            for i in range(n):
                a = 2 * math.pi * i / n; c, sn = math.cos(a), math.sin(a)
                ring.append(bm.verts.new((cx + rx * math.copysign(abs(c) ** (2 / pw), c), cy + ry * math.copysign(abs(sn) ** (2 / pw), sn), z)))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        if cap: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
        return s._add(bm, smooth)
    def mesh(s, verts, faces, smooth=False):
        bm = bmesh.new(); V = [bm.verts.new(v) for v in verts]
        for f in faces:
            try: bm.faces.new([V[i] for i in f])
            except ValueError: pass
        return s._add(bm, smooth)
    def sheet(s, V, F, t=0.01, up=(0, 1, 0)):
        """Two-sided thin surface."""
        n = len(V); V = [Vector(v) for v in V]; o = Vector(up) * t
        bm = bmesh.new(); A = [bm.verts.new(v) for v in V]; B = [bm.verts.new(v - o) for v in V]
        for f in F:
            a, b, c = (V[i] for i in f[:3])
            f = list(f) if (b - a).cross(c - a).dot(o) > 0 else list(f)[::-1]
            for vs in ([A[i] for i in f], [B[i] for i in f[::-1]]):
                nf = s.bm.faces.new([s.bm.verts.new(s.T @ v.co) for v in vs]); nf.material_index = s.mi
        bm.free(); return s
    def greeble(s, x0, z0, x1, z1, y, n, hmax, mats, smin=0.05, smax=0.3):
        keep = s.mi
        for _ in range(n):
            w, d = s.rng.uniform(smin, smax), s.rng.uniform(smin, smax); h = s.rng.uniform(hmax * 0.2, hmax)
            s.mat(s.rng.choice(mats)); x, z = s.rng.uniform(x0, x1), s.rng.uniform(z0, z1)
            if s.rng.random() < 0.2: s.cyl(x, y + h / 2, z, w / 2, h, 8)
            else: s.box(x, y + h / 2, z, w, h, d)
        s.mi = keep; return s

    def hull(s, rings, cap=True, bev=0.0, seg=1, smooth=False):
        """Skin a list of equal-length 3D rings."""
        bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(R[0])
        for A, B in zip(R, R[1:]):
            for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        if cap: bm.faces.new(R[0]); bm.faces.new(R[-1][::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        worn = s._bevel(bm, bev, seg) if not smooth else ()
        return s._add(bm, smooth or seg > 1, worn)
    def stack_y(s, outline, levels, **kw):
        """levels: [(y, sx, sz, dz=0)] scaling a plan outline of (x, z)."""
        return s.hull([[(x * l[1], l[0], z * l[2] + (l[3] if len(l) > 3 else 0)) for x, z in outline] for l in levels], **kw)
    def both(s, fn):
        for side in (-1, 1): fn(side)
        return s
    def finish(s, ao=1.0, dist=None, rays=12, angle=40, subdiv=0, tess=0, ground=None, occluders=(), decal=None, frames=True):
        """Hand to Blender: split sharp edges, triangulate and bake occlusion."""
        bm = s.bm
        if tess:
            for _ in range(3):
                long = [e for e in bm.edges if e.calc_length() > tess]
                if not long: break
                bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='BEAUTY', ngon_method='BEAUTY')
        wear = np.array([f[s.wl] for f in bm.faces], np.int32)
        me = bpy.data.meshes.new(s.name); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(ob)
        me.set_sharp_from_angle(angle=math.radians(angle))
        if subdiv:
            md = ob.modifiers.new('s', 'SUBSURF'); md.levels = subdiv
        dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); m2 = ev.to_mesh(); m2.calc_loop_triangles()
        nv = len(m2.vertices); co = np.zeros(nv * 3, np.float32); m2.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        nt = len(m2.loop_triangles)
        tl = np.zeros(nt * 3, np.int32); m2.loop_triangles.foreach_get('loops', tl)
        tv = np.zeros(nt * 3, np.int32); m2.loop_triangles.foreach_get('vertices', tv)
        tm = np.zeros(nt, np.int32); m2.loop_triangles.foreach_get('material_index', tm)
        nr = np.zeros(len(m2.loops) * 3, np.float32); m2.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)[tl]
        kinds = np.array([m.k for m in s.mats], np.int32)[tm] if nt else tm
        reg, F4, X4 = regions(co, tv.reshape(-1, 3), nr.reshape(-1, 3, 3), kinds, wear if len(wear) == nt else np.zeros(nt, np.int32), decal, frames)
        key = np.concatenate([tv[:, None], np.repeat(tm, 3)[:, None], np.round(nr * 60).astype(np.int32), np.repeat(reg, 3)[:, None]], 1)
        uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        P, N, MI = co[tv[first]], nr[first], uniq[:, 1]
        occ = np.ones(len(P), np.float32)
        if ao > 0 and nt:
            V = [Vector(c) for c in co]; F = tv.reshape(-1, 3).tolist()
            if ground is not None:
                b = len(V); V += [Vector((-500, ground, -500)), Vector((500, ground, -500)), Vector((500, ground, 500)), Vector((-500, ground, 500))]; F.append([b, b + 1, b + 2, b + 3])
            for o in occluders:
                b = len(V); V += [Vector(c) for c in o['P']]; F += (np.asarray(o['I']).reshape(-1, 3) + b).tolist()
            bvh = BVHTree.FromPolygons(V, F)
            size = float(np.linalg.norm(co.max(0) - co.min(0))); D = dist or size * 0.25
            rs = np.random.RandomState(3); dirs = rs.randn(rays * 4, 3); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
            cache = {}
            for i in range(len(P)):
                k = (uniq[i, 0], uniq[i, 2] // 20, uniq[i, 3] // 20, uniq[i, 4] // 20)
                if k in cache: occ[i] = cache[k]; continue
                n = Vector(N[i]); o = Vector(P[i]) + n * size * 0.002; hit = 0.0; cnt = 0
                for d in dirs[(i * 7) % (rays * 3):(i * 7) % (rays * 3) + rays * 2]:
                    dv = Vector(d); c = dv.dot(n)
                    if c < 0: dv = -dv; c = -c
                    if c < 0.15: continue
                    r = bvh.ray_cast(o, dv, D); cnt += 1
                    if r[0] is not None: hit += 1 - r[3] / D
                    if cnt >= rays: break
                occ[i] = cache[k] = 1 - ao * 0.85 * hit / max(cnt, 1)
        C = np.array([s.mats[i].c for i in MI], np.float32); K = np.array([s.mats[i].k for i in MI], np.uint8)
        ev.to_mesh_clear(); bpy.data.objects.remove(ob)
        print(f'  {s.name}: {nt} tris', flush=True)
        return dict(name=s.name, P=P, N=N, C=C, K=K, O=occ, I=inv.ravel(), F=F4[first], X=X4[first], marks=s.marks)


def frame(n):
    """Tangent frame of a flat face; mirrored in js/gfx/models.js."""
    n = np.asarray(n, np.float64)
    if abs(n[1]) > .97: t = np.array([1., 0, 0]); t -= n * t.dot(n)
    else: t = np.cross([0, 1., 0], n)
    t /= np.linalg.norm(t)
    return t, np.cross(n, t)


def regions(co, tri, nr, kinds, wear, decal, frames):
    """Group coplanar triangles into flat faces. Per corner returns
    F = (u, v, width, height) inside the face's bounding rectangle (width < 0: do not clip the silhouette),
    X = (edge wear, decal u, decal v, curvature)."""
    nt = len(tri); co = co.astype(np.float64)
    A, B, C = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    fn = np.cross(B - A, C - A); area = np.linalg.norm(fn, axis=1); fn = fn / np.maximum(area, 1e-12)[:, None]; area /= 2
    flat = (np.einsum('tcj,tj->tc', nr, fn) > .9993).all(1) & (area > 1e-7)
    par = list(range(nt)); isl = list(range(nt))
    def find(p, i):
        while p[i] != i: p[i] = p[p[i]]; i = p[i]
        return i
    edges = {}; nbr = []
    tl = tri.tolist()
    for i, (a, b, c) in enumerate(tl):
        for u, v in ((a, b), (b, c), (c, a)):
            k = (u, v) if u < v else (v, u)
            j = edges.get(k)
            if j is None: edges[k] = i; continue
            isl[find(isl, i)] = find(isl, j); nbr.append((i, j, u, v))
            if flat[i] and flat[j] and kinds[i] == kinds[j] and wear[i] == wear[j] and fn[i].dot(fn[j]) > .9998: par[find(par, i)] = find(par, j)
    root = np.array([find(par, i) for i in range(nt)], np.int64); comp = np.array([find(isl, i) for i in range(nt)], np.int64)
    F = np.zeros((nt, 3, 4)); X = np.zeros((nt, 3, 4)); reg = np.zeros(nt, np.int32)
    X[..., 0] = wear[:, None]
    size = float(np.linalg.norm(co.max(0) - co.min(0))) if nt else 1
    minw = max(.25, size * .015)
    # concave borders and per-vertex curvature
    concave = set(); curv = np.zeros(len(co)); cw = np.zeros(len(co))
    cen = (A + B + C) / 3
    for i, j, u, v in nbr:
        if root[i] == root[j]: continue
        d = cen[j] - cen[i]; L = np.linalg.norm(d)
        if L < 1e-6: continue
        c = fn[i].dot(d) / L
        if c > .05: concave.add(root[i]); concave.add(root[j])
        if not (flat[i] and flat[j]):
            k = np.linalg.norm(fn[i] - fn[j]) / L * (1 if c < 0 else -1)
            curv[u] += k; curv[v] += k; cw[u] += 1; cw[v] += 1
    curv = np.round(curv / np.maximum(cw, 1) * 4) / 4
    order = np.argsort(root, kind='stable'); cuts = np.flatnonzero(np.diff(root[order])) + 1
    corder = np.argsort(comp, kind='stable'); ccuts = np.flatnonzero(np.diff(comp[corder])) + 1
    cverts = {comp[g[0]]: co[np.unique(tri[g])] for g in np.split(corder, ccuts)} if nt else {}
    rid = 0
    for g in np.split(order, cuts):
        if not len(g): continue
        i0 = g[0]
        if not frames or not flat[i0] or wear[i0] or kinds[i0] in (GLOW, GLASS): continue
        n = fn[i0]; t, b = frame(n)
        P = co[tri[g]]; u = P @ t; v = P @ b
        W, H = u.max() - u.min(), v.max() - v.min()
        if min(W, H) < minw: continue
        fill = area[g].sum() / (W * H)
        cv = cverts[comp[i0]] @ n; thick = cv.max() - cv.min()
        clip = fill > .93 and root[i0] not in concave and thick > min(W, H) * .04 and min(W, H) > .6
        rid += 1; reg[g] = rid
        F[g, :, 0] = u - u.min(); F[g, :, 1] = v - v.min()
        F[g, :, 2] = W if clip else -W
        F[g, :, 3] = H if fill > .8 else -H  # negative height: outline is not a rectangle
    sm = reg == 0
    reg = np.where(wear > 0, -1, reg).astype(np.int32)
    X[sm, :, 3] = np.clip(curv[tri[sm]], -20, 20)
    # side-projected marking
    X[..., 1:3] = -9
    if decal is not None:
        side = (kinds == PAINT) & (np.abs(fn[:, 0]) > .75)
        if decal == 'auto':
            decal = None
            if side.any() and area[side].sum() > 1.5:
                w = area[side]; c = cen[side]
                # prefer the outermost skin
                outer = np.abs(c[:, 0]) > np.percentile(np.abs(c[:, 0]), 40) * .98
                w, c, g = w[outer], c[outer], np.flatnonzero(side)[outer]
                mid = (c * w[:, None]).sum(0) / w.sum()
                P = co[tri[g]].reshape(-1, 3); hy = np.ptp(P[:, 1]); hz = np.ptp(P[:, 2])
                sz = float(np.clip(min(hy * .8, hz * .3), .45, 1.3))
                decal = (mid[1], mid[2] + hz * .08, sz)
        if decal:
            y, z, sz = decal; P = co[tri]
            sg = np.where(fn[:, 0] >= 0, -1., 1.)[:, None]
            on = (np.abs(fn[:, 0]) > .45) & (np.abs(cen[:, 0]) > np.abs(co[:, 0]).max() * .6) & np.isin(kinds, (PAINT, ACCENT, SKIRT))
            X[on, :, 1] = (P[on][..., 2] - z) * sg[on] / (sz * 2) + .5
            X[on, :, 2] = (P[on][..., 1] - y) / sz + .5
            reg = reg + 1 + np.where(on, np.where(fn[:, 0] >= 0, 100000, 200000), 0)
    return reg, F.reshape(-1, 4), X.reshape(-1, 4)


def save_pack(path, models, extra=None):
    """zlib('HS01' | u32 | json | buffers). Positions and indices are delta coded."""
    buf = bytearray(); meta = {'m': {}, **(extra or {})}
    def add(a):
        a = np.ascontiguousarray(a)
        while len(buf) % 4: buf.append(0)
        o = len(buf); buf.extend(a.tobytes()); return [o, int(a.size)]
    for m in models:
        P = m['P']; sc = float(np.abs(P).max()) or 1
        assert len(P) < 65535, m['name']
        q = np.round(P / sc * 32767).astype(np.int32)
        c = np.where(m['C'] <= 0.0031308, m['C'] * 12.92, 1.055 * np.maximum(m['C'], 0) ** (1 / 2.4) - 0.055)
        meta['m'][m['name']] = dict(sc=sc, n=len(P), p=add(np.diff(q, axis=0, prepend=0).T.astype('<i2')), nr=add(np.round(m['N'] * 127).T.astype('i1')),
            c=add(np.round(np.clip(c, 0, 1) * 255).T.astype('u1')), k=add(m['K'].astype('u1')), o=add((np.round(m['O'] * 85) * 3).astype('u1')),
            i=add(np.diff(m['I'], prepend=0).astype('<u2')), marks=m['marks'],
            f=add(np.round(m['F'] / sc * 16000).T.astype('<i2')), x=add(np.round(np.clip(m['X'], -60, 60) * 500).T.astype('<i2')))
    h = json.dumps(meta, separators=(',', ':')).encode()
    while len(h) % 4: h += b' '
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(zlib.compress(b'HS01' + struct.pack('<I', len(h)) + h + bytes(buf), 9))
    print('wrote', path, os.path.getsize(path) // 1024, 'KB')
