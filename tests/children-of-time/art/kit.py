# Modelling kit shared by the Blender asset scripts.
# Geometry is authored Y-up with +Z forward and converted on the way into Blender.
import bpy, bmesh, math, json, os, struct, sys
import numpy as np
from mathutils import Vector, Matrix, noise

WORK = os.environ.get('COT_WORK', '/tmp/work')
SRC = os.environ.get('COT_SRC', '/tmp/src')
OUT = os.environ.get('COT_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/children-of-time/assets'))
os.makedirs(WORK, exist_ok=True)

def V(*a): return np.array(a if len(a) == 3 else a[0], dtype=np.float64)
def norm(v):
    v = np.asarray(v, float); l = np.linalg.norm(v, axis=-1, keepdims=True); return v / np.maximum(l, 1e-9)
def lerp(a, b, t): return a + (b - a) * t
def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def rot(axis, ang):
    a = norm(axis); c, s = math.cos(ang), math.sin(ang); x, y, z = a; C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])

def fbm(p, oct=4, f=1.0, seed=0):
    q = Vector((p[0]*f + seed*7.31, p[1]*f + seed*3.17, p[2]*f + seed*1.93))
    return noise.fractal(q, 0.6, 2.0, oct)

def spline(pts, n):
    """Catmull-Rom through pts, n samples."""
    P = np.asarray(pts, float); P = np.vstack([P[0] + (P[0]-P[1]), P, P[-1] + (P[-1]-P[-2])])
    out = []
    segs = len(P) - 3
    for i in range(n):
        u = i / (n - 1) * segs; k = min(int(u), segs - 1); t = u - k
        a, b, c, d = P[k], P[k+1], P[k+2], P[k+3]
        out.append(0.5*((2*b) + (-a+c)*t + (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t**3))
    return np.array(out)

def prof(keys, n):
    """Interpolate a list of (t, value) keys smoothly."""
    k = np.array(keys, float); t = np.linspace(0, 1, n)
    v = np.interp(t, k[:, 0], k[:, 1])
    if n > 4:
        for _ in range(2): v[1:-1] = (v[:-2] + 2*v[1:-1] + v[2:]) / 4
    return v


class Mesh:
    """Accumulates triangles with uv, colour, bone and material."""
    def __init__(s):
        s.p, s.uv, s.c, s.b, s.f, s.m = [], [], [], [], [], []
        s.n = 0
        s.bones = []  # (name, parent, pos)
        s.mats = []
        s.nrm = {}  # authored normals by first vertex
        s.micro = 0.0  # bevel given to every plain box
    def bone(s, name, parent, pos):
        s.bones.append((name, parent, [float(x) for x in pos])); return len(s.bones) - 1
    def mat(s, name):
        if name not in s.mats: s.mats.append(name)
        return s.mats.index(name)
    def add(s, P, F, UV=None, C=(1, 1, 1), bone=0, mat='main'):
        P = np.asarray(P, float); F = np.asarray(F, int).reshape(-1, 3)
        k = len(P)
        s.p.append(P); s.f.append(F + s.n)
        s.uv.append(np.zeros((k, 2)) if UV is None else np.asarray(UV, float))
        C = np.asarray(C, float); s.c.append(np.tile(C, (k, 1)) if C.ndim == 1 else C)
        B = np.asarray(bone); s.b.append(np.full(k, B) if B.ndim == 0 else B)
        mi = s.mat(mat) if isinstance(mat, str) else mat
        s.m.append(np.full(len(F), mi))
        s.n += k
        return s.n - k
    def arrays(s):
        return (np.vstack(s.p), np.vstack(s.uv), np.vstack(s.c), np.concatenate(s.b), np.vstack(s.f), np.concatenate(s.m))

    def tube(s, path, R, sides=10, up=(0, 1, 0), rect=(0, 0, 1, 1), C=(1, 1, 1), bone=0, mat='main', shape=None, cap=True, colf=None, twist=0.0):
        """Loft along path. R: per-ring radius or (rx, ry). shape(t, a, r) -> scale."""
        path = np.asarray(path, float); n = len(path)
        R = np.asarray(R, float)
        if R.ndim == 0: R = np.full(n, float(R))
        if R.ndim == 1: R = np.stack([R, R], 1)
        T = norm(np.gradient(path, axis=0))
        u0 = np.asarray(up, float)
        if abs(np.dot(norm(u0), T[0])) > 0.95: u0 = np.array([1., 0, 0]) if abs(T[0][0]) < 0.9 else np.array([0, 0, 1.])
        X = norm(np.cross(u0, T[0]))
        ang = np.linspace(0, 2*np.pi, sides + 1)
        ca, sa = np.cos(ang), np.sin(ang)
        P, UV, CC, BB = [], [], [], []
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); L = L / max(L[-1], 1e-9)
        for i in range(n):
            X = norm(X - T[i]*np.dot(X, T[i])); Y = np.cross(T[i], X)
            sc = np.ones(sides + 1) if shape is None else np.array([shape(L[i], a) for a in ang])
            ring = path[i] + (X[None]*ca[:, None]*R[i, 0] + Y[None]*sa[:, None]*R[i, 1]) * sc[:, None]
            P.append(ring)
            UV.append(np.stack([rect[0] + (rect[2]-rect[0])*ang/(2*np.pi), np.full(sides+1, rect[1] + (rect[3]-rect[1])*L[i])], 1))
            if colf is not None: CC.append(np.array([colf(L[i], a, ring[j]) for j, a in enumerate(ang)]))
            if callable(bone): BB.append(np.full(sides+1, bone(L[i])))
        P = np.vstack(P); UV = np.vstack(UV)
        w = sides + 1; F = []
        for i in range(n-1):
            for j in range(sides):
                a = i*w+j; b = a+1; c = a+w; d = c+1
                F += [(a, b, d), (a, d, c)]
        F = np.array(F)
        # ensure outward winding
        q = P[F[len(F)//2]]; fn = np.cross(q[1]-q[0], q[2]-q[0])
        if np.dot(fn, q.mean(0) - path[n//2]) < 0 and np.linalg.norm(fn) > 0: F = F[:, ::-1]
        col = np.vstack(CC) if colf is not None else C
        bb = np.concatenate(BB) if callable(bone) else bone
        return s.add(P, F, UV, col, bb, mat)

    def ball(s, c, r, seg=12, rings=8, M=None, **kw):
        r = np.broadcast_to(np.asarray(r, float), (3,))
        th = np.linspace(0.02, np.pi-0.02, rings+1)
        path = np.stack([np.zeros_like(th), np.zeros_like(th), -np.cos(th)*r[2]], 1)
        R = np.stack([np.sin(th)*r[0], np.sin(th)*r[1]], 1)
        start = s.n
        s.tube(path, R, sides=seg, **kw)
        P = s.p[-1]
        if M is not None: P = P @ np.asarray(M).T
        s.p[-1] = P + np.asarray(c, float)
        return start

    def rbox(s, c, size, M=None, C=(1, 1, 1), mat='main', bone=0, uvs=1.0, bevel=0.02, seg=1):
        """A box with rounded edges. Faces keep flat normals and the bevel carries the turn between them."""
        h = np.asarray(size, float)/2; b = min(bevel, h.min()*0.6); core = h-b
        P, N, F, UV = [], [], [], []
        off = (c[0]*0.37+c[1]*0.11, c[2]*0.21+c[1]*0.07)
        def uvof(q, ax):
            a, bb = [(2, 1), (0, 2), (0, 1)][ax]; return (q[a]*uvs+off[0], q[bb]*uvs+off[1])
        shared = {}
        def poly(pts, nrm, ax):
            pts = np.array(pts); nrm = np.array(nrm); base = len(P)
            if base >= 24:  # bevel faces share their corners
                ids = []
                for p, n in zip(pts, nrm):
                    k = tuple(np.round(np.r_[p, n], 5))
                    if k not in shared: shared[k] = len(P); P.append(p); N.append(n); UV.append(uvof(p, ax))
                    ids.append(shared[k])
                if np.dot(np.cross(pts[1]-pts[0], pts[2]-pts[0]), nrm.mean(0)) < 0: ids = ids[::-1]
                F.extend((ids[0], ids[i], ids[i+1]) for i in range(1, len(ids)-1)); return
            fn = np.cross(pts[1]-pts[0], pts[2]-pts[0])
            order = list(range(len(pts)))
            if np.dot(fn, nrm.mean(0)) < 0: order = order[::-1]
            for i in range(len(pts)): P.append(pts[i]); N.append(nrm[i]); UV.append(uvof(pts[i], ax))
            for i in range(1, len(pts)-1): F.append((base+order[0], base+order[i], base+order[i+1]))
        E3 = np.eye(3)
        for ax in range(3):
            a, bb = (ax+1) % 3, (ax+2) % 3
            for sg in (1, -1):
                pts = []
                for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    q = np.zeros(3); q[ax] = sg*h[ax]; q[a] = i*core[a]; q[bb] = j*core[bb]; pts.append(q)
                poly(pts, [E3[ax]*sg]*4, ax)
        ang = np.linspace(0, np.pi/2, seg+1)
        for ax in range(3):  # edges running along ax
            a, bb = (ax+1) % 3, (ax+2) % 3
            for i in (1, -1):
                for j in (1, -1):
                    ctr = E3[a]*i*core[a]+E3[bb]*j*core[bb]
                    ring = [E3[a]*i*math.cos(t)+E3[bb]*j*math.sin(t) for t in ang]
                    for k in range(seg):
                        n0, n1 = ring[k], ring[k+1]; e = E3[ax]*core[ax]
                        poly([ctr-e+n0*b, ctr+e+n0*b, ctr+e+n1*b, ctr-e+n1*b], [n0, n0, n1, n1], a)
        for i in (1, -1):
            for j in (1, -1):
                for k in (1, -1):
                    sg = np.array([i, j, k], float); ctr = core*sg
                    if seg == 1:
                        ns = [E3[d]*sg[d] for d in range(3)]; poly([ctr+n*b for n in ns], ns, 0)
                    else:
                        G = {}
                        for u in range(seg+1):
                            for v in range(seg+1-u):
                                w = seg-u-v; G[u, v] = norm(np.array([u, v, w], float))*sg
                        for u in range(seg):
                            for v in range(seg-u):
                                ns = [G[u, v], G[u+1, v], G[u, v+1]]; poly([ctr+n*b for n in ns], ns, 0)
                                if u+v < seg-1: ns = [G[u+1, v], G[u+1, v+1], G[u, v+1]]; poly([ctr+n*b for n in ns], ns, 0)
        P, N = np.array(P), np.array(N)
        if M is not None: P = P @ np.asarray(M).T; N = N @ np.asarray(M).T
        s.nrm[s.n] = np.hstack([N, (np.arange(len(N)) >= 24)[:, None]*1.0])  # w marks the bevel
        return s.add(P+np.asarray(c, float), F, UV, C, bone, mat)

    def box(s, c, size, M=None, C=(1, 1, 1), mat='main', bone=0, uvs=1.0, bevel=0.0):
        h = np.asarray(size, float)/2
        if s.micro and bevel >= 0 and mat not in ('glow', 'glow2', 'glow3', 'screen', 'glass') and min(size) > s.micro*2.2:
            return s.rbox(c, size, M, C, mat, bone, uvs, max(bevel, s.micro), 2 if bevel > s.micro*2.5 else 1)
        if bevel > 0:
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
            for v in bm.verts: v.co = Vector((v.co.x*size[0], v.co.y*size[1], v.co.z*size[2]))
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size)*0.45), segments=1, affect='EDGES', profile=0.5)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            P, F, UV = [], [], []
            for f in bm.faces:
                nn = np.abs(np.array(f.normal)); ax = int(np.argmax(nn)); a, b = [(2, 1), (0, 2), (0, 1)][ax]
                for v in f.verts:
                    F.append(len(P)); q = np.array(v.co); P.append(q); UV.append((q[a]*uvs + c[0]*0.37, q[b]*uvs + c[2]*0.21))
            bm.free(); P = np.array(P); F = np.array(F).reshape(-1, 3)
        else:
            P, F, UV = [], [], []
            for ax in range(3):
                for sg in (1, -1):
                    a, b = (ax+1) % 3, (ax+2) % 3
                    base = len(P)
                    for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                        q = np.zeros(3); q[ax] = sg*h[ax]; q[a] = i*h[a]; q[b] = j*h[b]; P.append(q)
                        ua, ub = [(2, 1), (0, 2), (0, 1)][ax]
                        UV.append((q[ua]*uvs + c[ax]*0.37, q[ub]*uvs + c[0]*0.21))
                    F += [(base, base+1, base+2), (base, base+2, base+3)] if sg > 0 else [(base, base+2, base+1), (base, base+3, base+2)]
            P = np.array(P)
        if M is not None: P = P @ np.asarray(M).T
        return s.add(P + np.asarray(c, float), F, UV, C, bone, mat)

    def cyl(s, a, b, r0, r1=None, sides=12, C=(1, 1, 1), mat='main', bone=0, caps=True, uvs=1.0):
        a, b = V(a), V(b); r1 = r0 if r1 is None else r1
        L = np.linalg.norm(b-a)
        s.tube([a, b], [r0, r1], sides=sides, C=C, mat=mat, bone=bone, rect=(0, 0, 2*np.pi*max(r0, r1)*uvs, L*uvs))
        if caps:
            P = s.p[-1].copy()
            for k, (ctr, sg) in enumerate(((a, -1), (b, 1))):
                ring = P[k*(sides+1):k*(sides+1)+sides]
                Q = np.vstack([ctr, ring]); F = [(0, 1+i, 1+(i+1) % sides) for i in range(sides)]
                F = np.array(F); fn = np.cross(Q[1]-Q[0], Q[2]-Q[0])
                if np.dot(fn, (b-a)*sg) < 0: F = F[:, ::-1]
                s.add(Q, F, Q[:, [0, 2]]*uvs + Q[:, [1, 1]]*0.5, C, bone, mat)

    def lathe(s, profile, c=(0, 0, 0), sides=24, M=None, **kw):
        """profile: list of (radius, y)."""
        pr = np.asarray(profile, float)
        path = np.stack([np.zeros(len(pr)), pr[:, 1], np.zeros(len(pr))], 1)
        if np.ptp(pr[:, 1]) < 1e-9:  # a flat disc: faces up when the profile runs inward
            k = sides; a = np.linspace(0, 2*np.pi, k+1); r = pr[:, 0].max()
            Q = np.vstack([[0, pr[0, 1], 0], np.stack([np.cos(a)*r, np.full(k+1, pr[0, 1]), np.sin(a)*r], 1)])
            F = np.array([(0, 2+i, 1+i) if pr[0, 0] > pr[-1, 0] else (0, 1+i, 2+i) for i in range(k)])
            if M is not None: Q = Q @ np.asarray(M).T
            s.add(Q+np.asarray(c, float), F, Q[:, [0, 2]]*0.3, kw.get('C', (1, 1, 1)), kw.get('bone', 0), kw.get('mat', 'main')); return
        if len(pr) > 2 and abs(pr[0, 1]-pr[1, 1]) < 1e-9: path[0, 1] -= 1e-3*(1 if pr[2, 1] > pr[0, 1] else -1)  # gives the first ring a direction
        s.tube(path, pr[:, 0], sides=sides, up=(0, 0, 1), **kw)
        P = s.p[-1]
        if M is not None: P = P @ np.asarray(M).T
        s.p[-1] = P + np.asarray(c, float)

    def grid(s, G, UV=None, C=(1, 1, 1), mat='main', bone=0, flip=False):
        G = np.asarray(G, float); h, w, _ = G.shape
        if UV is None:
            u, v = np.meshgrid(np.linspace(0, 1, w), np.linspace(0, 1, h)); UV = np.stack([u, v], -1)
        i = np.arange(h*w).reshape(h, w)
        a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
        F = np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, c], 1)])
        if flip: F = F[:, ::-1]
        C = np.asarray(C, float)
        if C.ndim == 3: C = C.reshape(-1, C.shape[-1])
        return s.add(G.reshape(-1, 3), F, np.asarray(UV).reshape(-1, 2), C, bone, mat)

    def merge(s, o, M=None, t=(0, 0, 0), sc=1.0):
        P, UV, C, B, F, Mi = o.arrays()
        P = P*sc
        if M is not None: P = P @ np.asarray(M).T
        remap = np.array([s.mat(m) for m in o.mats])
        for k, N in o.nrm.items(): s.nrm[s.n+k] = N if M is None else np.hstack([N[:, :3] @ np.asarray(M).T, N[:, 3:]])
        s.add(P + np.asarray(t), F, UV, C, B, 0); s.m[-1] = remap[Mi]


def normals(P, F, weld=True):
    fn = np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]])
    if weld:
        key = np.round(P*2000).astype(np.int64)
        _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
        acc = np.zeros((inv.max()+1, 3))
        for k in range(3): np.add.at(acc, inv[F[:, k]], fn)
        return norm(acc[inv])
    acc = np.zeros_like(P)
    for k in range(3): np.add.at(acc, F[:, k], fn)
    return norm(acc)


def to_b(P): return np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
def from_b(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = 32
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    return sc

def to_blender(mesh, name, smooth=True, N=None):
    P, UV, C, B, F, Mi = mesh.arrays()
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_b(P).tolist(), [], F.tolist())
    me.update()
    if len(me.polygons) != len(F): raise RuntimeError('face mismatch')
    uvl = me.uv_layers.new(name='UV')
    luv = UV[F.ravel()].copy(); luv[:, 1] = 1 - luv[:, 1]
    uvl.data.foreach_set('uv', luv.ravel())
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.hstack([C[:, :3], np.ones((len(C), 1))]).ravel())
    me.polygons.foreach_set('material_index', Mi.astype(np.int32))
    me.polygons.foreach_set('use_smooth', np.full(len(F), smooth))
    if N is not None: me.normals_split_custom_set_from_vertices(to_b(N).tolist())
    for m in mesh.mats:
        me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob

def from_blender(ob, mesh=None, matmap=None, C=(1, 1, 1), bone=0):
    """Pull an evaluated Blender object back into a Mesh (split per corner)."""
    mesh = mesh or Mesh()
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); me = ev.to_mesh()
    me.calc_loop_triangles()
    nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
    co = np.empty(nv*3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    W = np.array(ob.matrix_world); co = co @ W[:3, :3].T + W[:3, 3]
    li = np.empty(nt*3, np.int32); me.loop_triangles.foreach_get('loops', li)
    vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi)
    mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    uv = np.zeros(nl*2)
    if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2); uv[:, 1] = 1-uv[:, 1]
    P = from_b(co[vi[li]]); U = uv[li]
    names = [ (m.name if m else 'main') for m in me.materials] or ['main']
    for k, nm in enumerate(names):
        sel = np.repeat(mi == k, 3)
        if not sel.any(): continue
        Q = np.hstack([P[sel], U[sel]])
        uq, inv = np.unique(np.round(Q, 5), axis=0, return_inverse=True)
        mesh.add(uq[:, :3], inv.ravel().reshape(-1, 3), uq[:, 3:], C, bone, (matmap or {}).get(nm, nm))
    ev.to_mesh_clear()
    return mesh


def bake_ao(mesh, dist=1.0, samples=48, ground=None, N=None, skip=()):
    """Bake ambient occlusion per vertex with Cycles. Returns array in 0..1."""
    sc = reset(); sc.cycles.samples = samples
    sc.world.light_settings.distance = dist
    P, UV, C, B, F, Mi = mesh.arrays()
    keep = np.ones(len(F), bool)
    for m in skip:
        if m in mesh.mats: keep &= Mi != mesh.mats.index(m)
    area = np.linalg.norm(np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]]), axis=1)
    keep &= (area > 1e-10) & (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    _, first = np.unique(np.sort(F, 1), axis=0, return_index=True); uq = np.zeros(len(F), bool); uq[first] = True; keep &= uq
    sub = Mesh(); sub.add(P, F[keep], UV)
    ob = to_blender(sub, 'ao', N=N)
    if ground is not None:
        bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, ground))
    mat = ob.data.materials[0]; mat.use_nodes = True
    ca = ob.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT'); ob.data.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    sc.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='AO')
    out = np.empty(len(P)*4); ob.data.color_attributes['AO'].data.foreach_get('color', out)
    ao = out.reshape(-1, 4)[:, 0]
    used = np.zeros(len(P), bool); used[F[keep].ravel()] = True
    ao[~used] = 1
    return ao


def write_pack(path, mesh, N=None, extra=None, skinned=False, ao=None, bevel=None):
    """Compact binary: header json + quantised attributes."""
    P, UV, C, B, F, Mi = mesh.arrays()
    if N is None: N = normals(P, F)
    C = C[:, :3]
    if not skinned: C = np.clip(C, 0, 1)**2.2  # authored in sRGB
    if ao is not None: C = C*ao[:, None]
    order = np.argsort(Mi, kind='stable'); F = F[order]; Mi = Mi[order]
    groups = []
    for k, nm in enumerate(mesh.mats):
        idx = np.nonzero(Mi == k)[0]
        if len(idx): groups.append([nm, int(idx[0])*3, len(idx)*3])
    lo, hi = P.min(0), P.max(0); ext = np.maximum(hi-lo, 1e-6)
    ulo, uhi = UV.min(0), UV.max(0); uext = np.maximum(uhi-ulo, 1e-6)
    blobs = []
    def blob(a):
        b = np.ascontiguousarray(a).tobytes(); b += b'\0'*((-len(b)) % 4); blobs.append(b); return len(b)
    sizes = {}
    sizes['p'] = blob(np.round((P-lo)/ext*65535).astype('<u2'))
    sizes['n'] = blob(np.round(np.clip(N, -1, 1)*127).astype('i1'))
    sizes['uv'] = blob(np.round((UV-ulo)/uext*65535).astype('<u2'))
    sizes['c'] = blob(np.round(np.clip(C[:, :3], 0, 1)*255).astype('u1'))
    if skinned: sizes['b'] = blob(B.astype('u1'))
    if bevel is not None: sizes['e'] = blob(np.asarray(bevel).astype('u1'))
    big = len(P) > 65535
    sizes['i'] = blob(F.astype('<u4' if big else '<u2'))
    head = {'nv': len(P), 'ni': F.size, 'big': big, 'lo': lo.tolist(), 'ext': ext.tolist(), 'ulo': ulo.tolist(), 'uext': uext.tolist(), 'sizes': sizes, 'groups': groups}
    if skinned: head['bones'] = mesh.bones
    if extra: head.update(extra)
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' '*((-len(h)) % 4)
    with open(path, 'wb') as f:
        f.write(b'COT1' + struct.pack('<I', len(h)) + h)
        for b in blobs: f.write(b)
    print(f'wrote {os.path.basename(path)}: {len(P)} verts {len(F)} tris {os.path.getsize(path)//1024} KB')
