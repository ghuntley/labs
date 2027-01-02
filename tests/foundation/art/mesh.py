# Export of Blender-built models for the real-time renderer (js/gfx/pbr.js, core/relief.js).
# Every primitive stays a separate closed part, hard edges get micro-bevels with
# weighted normals, and ambient occlusion is baked per vertex.
import math, json, zlib, struct
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import kit


class Slot:
    def __init__(s, name): s.name = name


class Model(kit.Geo):
    """A kit.Geo that remembers each primitive. Materials are slot names."""
    def __init__(s, bevel=.02, seg=1):
        super().__init__(); s.items = []; s.bevel = bevel; s.seg = seg; s.bw = None; s.stack = []

    def add(s, m, V, F, M=None, smooth=False):
        V = np.asarray(V, np.float64)
        if M is not None:
            A = np.array(M); V = V @ A[:3, :3].T + A[:3, 3]
        for T in reversed(s.stack): V = V @ T[:3, :3].T + T[:3, 3]
        name = m if isinstance(m, str) else m.name.split('.')[0]
        s.items.append((name, V, [tuple(f) for f in F], smooth, s.bevel if s.bw is None else s.bw))

    def raw(s, m, obj, ratio=1., M=None):
        """Take in a Blender mesh object, decimated, as one smooth part."""
        if ratio < 1:
            d = obj.modifiers.new('dec', 'DECIMATE'); d.ratio = ratio
        dg = bpy.context.evaluated_depsgraph_get(); ev = obj.evaluated_get(dg); me = ev.to_mesh()
        V = np.array([v.co[:] for v in me.vertices]); F = [tuple(p.vertices) for p in me.polygons]
        W = obj.matrix_world if M is None else M @ obj.matrix_world
        ev.to_mesh_clear()
        if len(F): s.add(m, V, F, W, smooth=True)
    def push(s, M): s.stack.append(np.array(M)); return s
    def pop(s): s.stack.pop()


class under:
    """with under(model, matrix): ... places what is built inside."""
    def __init__(s, g, M): s.g, s.M = g, M
    def __enter__(s): s.g.push(s.M); return s.g
    def __exit__(s, *a): s.g.pop()


class bev:  # with bev(model, width): bevel width for what is built inside
    def __init__(s, g, w): s.g, s.w = g, w
    def __enter__(s): s.old = s.g.bw; s.g.bw = s.w
    def __exit__(s, *a): s.g.bw = s.old


def part_mesh(V, F, smooth, bw, seg, angle):
    """Returns triangles as lists of (co, normal) and whether the part is hard-surface."""
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in V.tolist()]
    for f in F:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    ext = np.ptp(V, 0); small = float(np.sort(ext)[0]) if len(V) else 0
    out = []
    if not smooth:
        w = min(bw, small * .2) if small > 0 else 0
        # the thinnest real dimension may be below the bounding box estimate
        if w > 1e-5:
            shortest = min((e.calc_length() for e in bm.edges), default=0)
            w = min(w, shortest * .3)
        tag = bm.faces.layers.int.new('o')
        for f in bm.faces: f[tag] = 1
        if w > bw * .15 and w > 1e-5:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(28)]
            if edges:
                r = bmesh.ops.bevel(bm, geom=edges, offset=w, offset_type='OFFSET', segments=seg, profile=.5, affect='EDGES', clamp_overlap=True, loop_slide=True)
                for f in r['faces']: f[tag] = 0
        bm.normal_update()
        # weighted normals: a bevel vertex leans to the face it borders
        vn = {}
        for v in bm.verts:
            orig = [f for f in v.link_faces if f[tag]]
            if orig: vn[v] = max(orig, key=lambda f: f.calc_area()).normal.copy()
            else: vn[v] = v.normal.copy()
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='BEAUTY')
        for f in bm.faces:
            if f.calc_area() < 1e-12: continue
            fn = f.normal.copy()
            out.append([(l.vert.co.copy(), fn if f[tag] else vn.get(l.vert, fn)) for l in f.loops])
    else:
        lim = math.radians(angle)
        for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < lim
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='FIXED', ngon_method='BEAUTY')
        bm.normal_update()
        # corner normals averaged over smooth fans
        cache = {}
        def cn(v, f):
            k = (v.index, f.index)
            if k in cache: return cache[k]
            fan, st, seen = [], [f], {f}
            while st:
                g = st.pop(); fan.append(g)
                for e in g.edges:
                    if e.smooth and v in e.verts:
                        for h in e.link_faces:
                            if h not in seen: seen.add(h); st.append(h)
            n = Vector()
            for g in fan:
                for l in g.loops:
                    if l.vert is v: n += g.normal * l.calc_angle()
            n = n.normalized() if n.length > 1e-9 else f.normal.copy()
            for g in fan: cache[(v.index, g.index)] = n
            return n
        bm.verts.index_update(); bm.faces.index_update()
        for f in bm.faces:
            if f.calc_area() < 1e-12: continue
            out.append([(l.vert.co.copy(), cn(l.vert, f)) for l in f.loops])
    bm.free()
    return out


class Pack:
    def __init__(s, slots):
        s.slots = list(slots); s.P, s.N, s.S, s.A, s.G, s.I = [], [], [], [], [], []; s.models = {}; s.nv = 0; s.ni = 0; s.extra = {}

    def add(s, name, g, reach=2., rays=32, angle=40, ground=None, noao=('glow', 'engine'), nobevel=('glow', 'engine', 'glass'), meta=None, floor_ao=0.):
        tris = []  # (slot, part, hard, corners)
        for pi, (m, V, F, smooth, bw) in enumerate(g.items):
            if m not in s.slots: s.slots.append(m)
            si = s.slots.index(m)
            for t in part_mesh(V, F, smooth, 0 if m in nobevel else bw, g.seg, angle):
                tris.append((si, pi, not smooth, t))
        verts = [c for _, _, _, t in tris for c, _ in t]
        polys = [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(tris))]
        if ground is not None:
            k = len(verts); R = 500
            verts = verts + [Vector((-R, -R, ground)), Vector((R, -R, ground)), Vector((R, R, ground)), Vector((-R, R, ground))]; polys.append((k, k + 1, k + 2, k + 3))
        bvh = BVHTree.FromPolygons(verts, polys)
        # cosine-weighted hemisphere
        i = np.arange(rays) + .5; r = np.sqrt(i / rays); a = i * 2.39996
        H = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1).tolist()
        cache, aoc = {}, {}; base = s.nv; i0 = s.ni
        skip = {s.slots.index(m) for m in noao if m in s.slots}
        eps = reach * .004
        for si, pi, hard, t in tris:
            ctr = (t[0][0] + t[1][0] + t[2][0]) / 3
            fn = (t[1][0] - t[0][0]).cross(t[2][0] - t[0][0]).normalized()
            for co, n in t:
                key = (round(co.x, 4), round(co.y, 4), round(co.z, 4), round(n.x, 2), round(n.y, 2), round(n.z, 2), pi)
                j = cache.get(key)
                if j is None:
                    j = cache[key] = s.nv; s.nv += 1
                    ao = 1.
                    if si not in skip and rays:
                        ak = (round(co.x / (eps * 4)), round(co.y / (eps * 4)), round(co.z / (eps * 4)), round(n.x * 3), round(n.y * 3), round(n.z * 3))
                        ao = aoc.get(ak)
                        if ao is None:
                            nn = n if n.dot(fn) > .3 else fn
                            tx = nn.orthogonal().normalized(); ty = nn.cross(tx)
                            o = co + fn * eps + (ctr - co) * .08 + nn * eps
                            hit = 0.
                            for x, y, z in H:
                                h = bvh.ray_cast(o, tx * x + ty * y + nn * z, reach)
                                if h[0] is not None: hit += 1 - (h[3] / reach) ** 2
                            ao = aoc[ak] = max(floor_ao, 1 - hit / rays)
                    s.P.append(co[:]); s.N.append(n[:]); s.S.append(si); s.A.append(ao); s.G.append((pi & 0x7fff) | (0x8000 if hard else 0))
                s.I.append(j); s.ni += 1
        P = np.array(s.P[base:], np.float32)
        lo, hi = P.min(0), P.max(0)
        s.models[name] = {'i': i0, 'n': s.ni - i0, 'v': base, 'nv': s.nv - base, 'lo': [round(float(lo[0]), 3), round(float(lo[2]), 3), round(float(-hi[1]), 3)], 'hi': [round(float(hi[0]), 3), round(float(hi[2]), 3), round(float(-lo[1]), 3)], **(meta or {})}
        print('MODEL', name, s.nv - base, 'verts', (s.ni - i0) // 3, 'tris', flush=True)

    def save(s, path):
        P = np.array(s.P, np.float32); N = np.array(s.N, np.float32)
        cv = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)  # Blender z up -> three y up
        P, N = cv(P), cv(N)
        # quantise each model within its own bounds
        q = np.zeros(P.shape, np.uint16); I = np.array(s.I, np.int64)
        for m in s.models.values():
            a, b = m['v'], m['v'] + m['nv']; lo = P[a:b].min(0); ext = np.maximum(np.ptp(P[a:b], 0), 1e-6)
            q[a:b] = np.round((P[a:b] - lo) / ext * 65535); m['q'] = [float(x) for x in lo] + [float(x) for x in ext]
            I[m['i']:m['i'] + m['n']] -= a
            assert m['nv'] < 65536, 'model too large'
        head = json.dumps({'v': 2, 'nv': len(P), 'ni': len(I), 'slots': s.slots, 'models': s.models}).encode()
        head += b' ' * (-len(head) % 4)
        G = np.array(s.G, np.uint16)
        blob = struct.pack('<I', len(head)) + head + q.T.tobytes() + I.astype(np.uint16).tobytes() + G.tobytes() + np.round(N * 127).astype(np.int8).T.tobytes() + np.array(s.S, np.uint8).tobytes() + np.round(np.array(s.A) * 255).astype(np.uint8).tobytes()
        c = zlib.compressobj(9, zlib.DEFLATED, -15); data = c.compress(blob) + c.flush()
        open(path, 'wb').write(data); print('EXPORT', path, len(P), len(I) // 3, len(data) // 1024, 'KB', flush=True)
