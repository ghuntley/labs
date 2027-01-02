# Modelling helpers for the Blender-built hero assets.
# Geometry is authored in game space (x right, y up, z forward) and handed to
# Blender for bevelling, smoothing and ambient-occlusion baking.
import bpy, bmesh, math, random, json, struct, zlib, os
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../games/electric-sheep-fps/assets'))

def lin(h):
    if not isinstance(h, str): return tuple(h)
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

class Mat:
    def __init__(s, c, r=0.5, m=0.0, e=0.0): s.c, s.r, s.m, s.e = lin(c), r, m, e

class Model:
    def __init__(s, name, seed=1):
        s.name = name; s.bm = bmesh.new(); s.mats = []; s.mi = 0; s.T = Matrix.Identity(4); s.stack = []
        s.rng = random.Random(seed); s.marks = {}; s.paints = []; s.fur = 0; s.micro_on = True; s.wear = {}
        s.mat('#808080')
    def mat(s, c, r=0.5, m=0.0, e=0.0):
        if isinstance(c, Mat): M = c
        else: M = Mat(c, r, m, e)
        for i, o in enumerate(s.mats):
            if not hasattr(o, 'paint') and not hasattr(o, 'edge') and (o.c, o.r, o.m, o.e) == (M.c, M.r, M.m, M.e): s.mi = i; return s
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
        worn = set(worn); wi = s.worn() if worn else s.mi
        for f in bm.faces:
            try:
                nf = s.bm.faces.new([vm[v] for v in f.verts]); nf.material_index = wi if f in worn else s.mi; nf.smooth = smooth
            except ValueError: pass
        bm.free(); return s
    def worn(s):
        """The same material where hands and knocks have rubbed the edges."""
        M = s.mats[s.mi]
        if hasattr(M, 'paint') or M.e > 0 or M.r > 0.92: return s.mi
        if s.mi not in s.wear:
            W = Mat(M.c, M.r, M.m); W.edge = 1.0; s.mats.append(W); s.wear[s.mi] = len(s.mats) - 1
        return s.wear[s.mi]
    def micro(s, bev, size):
        M = s.mats[s.mi]
        if bev > 0 or not s.micro_on or M.e > 0 or size < 0.012: return bev
        return min(0.012, max(0.0012, size * 0.06))

    def box(s, x, y, z, w, h, d, bev=0.0, seg=1, taper=None):
        """Box centred at x,y,z. taper=(sx,sz) scales the top."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.y = v.co.y; v.co.z *= taper[1]
            v.co = Vector((v.co.x * w, v.co.y * h, v.co.z * d))
        bev = s.micro(bev, min(w, h, d)); worn = ()
        if bev > 0: worn = bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=min(bev, min(w, h, d) * 0.45), segments=seg, profile=0.5, affect='EDGES')['faces']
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
        if n >= 10: bev = s.micro(bev, min(r, r2, h))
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
        bev = s.micro(bev, d); worn = ()
        if bev > 0: worn = bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bev, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)['faces']
        return s._add(bm, seg > 1, worn)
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

    def sculpt(s, sc, paint, rough=0.8, fur=1.0, metal=0.0):
        """Add an organic surface from a Sculpt. paint(P, N) -> linear colours."""
        V, F = sc.mesh()
        bm = bmesh.new(); vs = [bm.verts.new(v) for v in V.tolist()]
        for f in F.tolist():
            try: bm.faces.new([vs[i] for i in f])
            except ValueError: pass
        M = Mat('#ffffff', rough, metal); M.paint = paint; M.fur = fur; M.inv = np.array(s.T.inverted())
        s.mats.append(M); s.mi = len(s.mats) - 1
        return s._add(bm, True)
    def painted(s, paint, rough=0.6, metal=0.0, fur=0.0):
        M = Mat('#ffffff', rough, metal); M.paint = paint; M.fur = fur; M.inv = np.array(s.T.inverted())
        s.mats.append(M); s.mi = len(s.mats) - 1; return s

    def finish(s, ao=1.0, dist=None, rays=12, angle=40, subdiv=0):
        """Hand to Blender: split sharp edges, triangulate and bake occlusion."""
        bm = s.bm
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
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
        key = np.concatenate([tv[:, None], np.repeat(tm, 3)[:, None], np.round(nr * 60).astype(np.int32)], 1)
        uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        P, N, MI = co[tv[first]], nr[first], uniq[:, 1]
        occ = np.ones(len(P), np.float32)
        if ao > 0 and nt:
            bvh = BVHTree.FromPolygons([Vector(c) for c in co], tv.reshape(-1, 3).tolist())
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
        C = np.array([s.mats[i].c for i in MI], np.float32); E = np.array([[s.mats[i].e, s.mats[i].r, s.mats[i].m, (0.3 + 0.7 * s.mats[i].fur) if getattr(s.mats[i], 'fur', 0) > 0 else 0.2 * getattr(s.mats[i], 'edge', 0)] for i in MI], np.float32)
        for i, M in enumerate(s.mats):
            if hasattr(M, 'paint'):
                w = MI == i
                if not w.any(): continue
                q = P[w] @ M.inv[:3, :3].T + M.inv[:3, 3]; n = N[w] @ M.inv[:3, :3].T
                r = M.paint(q, n)
                if isinstance(r, tuple): C[w] = r[0]; E[w, 1] = r[1]
                else: C[w] = r
        # rubbed edges: bare metal shows through paint, wood and plastic lighten
        w = (E[:, 3] > 0.1) & (E[:, 3] < 0.25)
        if w.any():
            c, met = C[w], E[w, 2:3]; bare = np.array(lin('#8c8a86'), np.float32)
            k = np.where(met > 0.15, 0.55, 0.0)
            C[w] = c * (1 - k) + bare * k + np.where(met > 0.15, 0, 0.05 + c * 0.35)
            E[w, 2] = np.where(met[:, 0] > 0.15, np.maximum(met[:, 0], 0.85), met[:, 0]); E[w, 1] = np.clip(E[w, 1] * 0.8, 0.15, 1)
        C = np.where(E[:, :1] > 0, C, C * occ[:, None])
        ev.to_mesh_clear(); bpy.data.objects.remove(ob)
        print(f'  {s.name}: {nt} tris')
        return dict(name=s.name, P=P, N=N, C=C, E=E, I=inv.ravel(), marks=s.marks)


def save_pack(path, models, merge=False):
    buf = bytearray(); meta = {'m': {}}
    def add(a):
        a = np.ascontiguousarray(a)
        while len(buf) % 4: buf.append(0)
        o = len(buf); buf.extend(a.tobytes()); return [o, int(a.size)]
    if merge and os.path.exists(path):  # keep every model that was not rebuilt
        b = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; old, body = json.loads(b[8:8 + n]), b[8 + n:]
        new = {m['name'] for m in models}
        for k, e in old['m'].items():
            if k in new: continue
            for f, w in (('p', 2), ('nr', 1), ('c', 1), ('e', 1), ('i', 2)):
                o, cnt = e[f]; e[f] = [add(np.frombuffer(body, 'u1', cnt * w, o))[0], cnt]
            meta['m'][k] = e
    for m in models:
        P = m['P']; sc = float(np.abs(P).max()) or 1
        q = np.round(P / sc * 32767).astype(np.int32)
        c = np.where(m['C'] <= 0.0031308, m['C'] * 12.92, 1.055 * np.maximum(m['C'], 0) ** (1 / 2.4) - 0.055)
        E = m['E']
        meta['m'][m['name']] = dict(sc=sc, n=len(P), p=add(np.diff(q, axis=0, prepend=0).T.astype('<i2')), nr=add(np.round(m['N'] * 127).T.astype('i1')),
            c=add(np.round(np.clip(c, 0, 1) * 255).T.astype('u1')), e=add(np.stack([np.clip(E[:, 0] * 20, 0, 255), E[:, 1] * 255, E[:, 2] * 255, E[:, 3] * 255]).astype('u1')),
            i=add(np.diff(m['I'], prepend=0).astype('<u2')), lo=[round(float(v), 3) for v in P.min(0)], hi=[round(float(v), 3) for v in P.max(0)], k=m['marks'])
        assert len(P) < 65535, m['name']
    h = json.dumps(meta, separators=(',', ':')).encode()
    while len(h) % 4: h += b' '
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(zlib.compress(b'NMR1' + struct.pack('<I', len(h)) + h + bytes(buf), 9))
    print('wrote', path, os.path.getsize(path) // 1024, 'KB')
