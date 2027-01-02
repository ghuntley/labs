"""Small modelling kit used inside Blender: lofts, lathes, tubes and boxes as numpy
meshes, plus Blender-backed decimation, smoothing, bevels and ray-cast occlusion."""
import math, os, sys
import numpy as np

try:
    import bpy, bmesh
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
except ImportError:
    bpy = None


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def vnormals(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n = np.zeros_like(v)
    for i in range(3): np.add.at(n, t[:, i], fn)
    return norm(n)


class M:
    """Triangle mesh with optional per-vertex attributes."""
    def __init__(self, v, t, n=None, **a):
        self.v = np.asarray(v, float).reshape(-1, 3); self.t = np.asarray(t, int).reshape(-1, 3)
        self.n = n; self.a = {k: np.asarray(x, float) for k, x in a.items()}

    def copy(self): return M(self.v.copy(), self.t.copy(), None if self.n is None else self.n.copy(), **{k: x.copy() for k, x in self.a.items()})

    def set(self, **kw):
        for k, x in kw.items():
            x = np.asarray(x, float)
            self.a[k] = np.broadcast_to(x, (len(self.v),) + x.shape).copy() if x.ndim == 0 or (x.ndim == 1 and len(x) != len(self.v)) or (x.ndim == 1 and k in ('col', 'mat')) else x
        return self

    def normals(self):
        if self.n is None: self.n = vnormals(self.v, self.t)
        return self

    def xf(self, R=None, o=(0, 0, 0), s=1.0):
        self.v = self.v * np.asarray(s, float)
        if R is not None:
            R = np.asarray(R, float); self.v = self.v @ R.T
            if self.n is not None: self.n = norm(self.n @ R.T)
        elif self.n is not None and np.ndim(s): self.n = norm(self.n / np.asarray(s, float))
        self.v = self.v + np.asarray(o, float); return self

    def mirror(self, ax=0):
        m = self.copy(); m.v[:, ax] *= -1; m.t = m.t[:, ::-1].copy()
        if m.n is not None: m.n[:, ax] *= -1
        return m

    def both(self): return join([self, self.mirror()])

    def flip(self):
        self.t = self.t[:, ::-1].copy()
        if self.n is not None: self.n = -self.n
        return self

    def flat(self):
        """Split every triangle for faceted shading."""
        i = self.t.ravel(); m = M(self.v[i], np.arange(len(i)).reshape(-1, 3), **{k: x[i] for k, x in self.a.items()})
        return m.normals()

    def sub(self, mask):
        """Keep triangles where mask is true."""
        t = self.t[mask]; u, inv = np.unique(t, return_inverse=True)
        return M(self.v[u], inv.reshape(-1, 3), None if self.n is None else self.n[u], **{k: x[u] for k, x in self.a.items()})

    def outward(self, c=None):
        c = self.v.mean(0) if c is None else np.asarray(c)
        p = self.v[self.t]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        if (fn * (p.mean(1) - c)).sum() < 0: self.flip()
        return self


def join(ms):
    ms = [m for m in ms if m is not None and len(m.t)]
    for m in ms: m.normals()
    keys = set().union(*[m.a for m in ms]); off = 0; T = []
    for m in ms: T.append(m.t + off); off += len(m.v)
    A = {}
    for k in keys:
        ref = next(m.a[k] for m in ms if k in m.a)
        A[k] = np.concatenate([m.a[k] if k in m.a else np.zeros((len(m.v),) + ref.shape[1:]) for m in ms])
    return M(np.concatenate([m.v for m in ms]), np.concatenate(T), np.concatenate([m.n for m in ms]), **A)


def grid(P, close=False, cap0=False, cap1=False, uv=None):
    """P: (rows, cols, 3) -> quad grid."""
    P = np.asarray(P, float); R, C, _ = P.shape
    i, j = np.meshgrid(np.arange(R - 1), np.arange(C if close else C - 1), indexing='ij')
    a = i * C + j; b = i * C + (j + 1) % C; c = a + C; d = b + C
    t = np.concatenate([np.stack([a, b, d], -1).reshape(-1, 3), np.stack([a, d, c], -1).reshape(-1, 3)])
    v = P.reshape(-1, 3)
    if uv is None:
        uu, vv = np.meshgrid(np.arange(C) / (C if close else C - 1), np.arange(R) / max(R - 1, 1)); uv = np.stack([uu, vv], -1)
    uv = np.asarray(uv).reshape(-1, 2)
    extra_v, extra_t = [], []
    for on, r, rev in ((cap0, 0, True), (cap1, R - 1, False)):
        if on:
            k = len(v) + len(extra_v); extra_v.append(P[r].mean(0))
            for q in range(C):
                x, y = r * C + q, r * C + (q + 1) % C
                extra_t.append([k, y, x] if rev else [k, x, y])
    if extra_v:
        v = np.concatenate([v, extra_v]); uv = np.concatenate([uv, np.full((len(extra_v), 2), 0.5)]); t = np.concatenate([t, np.array(extra_t)])
    return M(v, t, uv=uv)


def lathe(prof, seg=16, cap=False, a0=0, a1=2 * math.pi):
    """prof: list of (radius, y). Revolved about Y."""
    prof = np.asarray(prof, float); full = abs(a1 - a0 - 2 * math.pi) < 1e-6
    ang = np.linspace(a0, a1, seg, endpoint=not full)
    P = np.stack([np.outer(prof[:, 0], np.cos(ang)), np.repeat(prof[:, 1:2], seg, 1), -np.outer(prof[:, 0], np.sin(ang))], -1)
    return grid(P, close=full, cap0=cap, cap1=cap)


def frames(path, up=(0, 1, 0)):
    path = np.asarray(path, float); T = norm(np.gradient(path, axis=0))
    up = np.asarray(up, float)
    if abs(T[0] @ norm(up)) > 0.95: up = np.array([1., 0, 0]) if abs(T[0][0]) < 0.9 else np.array([0, 0, 1.])
    N = norm(np.cross(T[0], up)); out = []
    for t in T:
        N = norm(N - t * (N @ t)); out.append((N, np.cross(t, N)))
    return T, np.array([o[0] for o in out]), np.array([o[1] for o in out])


def tube(path, rad, seg=8, cap=True, up=(0, 1, 0), squash=1.0, prof=None):
    path = np.asarray(path, float); n = len(path)
    rad = np.broadcast_to(np.asarray(rad, float), (n,)) if np.ndim(rad) < 2 else np.asarray(rad, float)
    rx = rad if rad.ndim == 1 else rad[:, 0]; ry = rad * squash if rad.ndim == 1 else rad[:, 1]
    _, N, B = frames(path, up)
    ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    cx, cy = (np.cos(ang), np.sin(ang)) if prof is None else (np.asarray(prof)[:, 0], np.asarray(prof)[:, 1])
    P = path[:, None] + N[:, None] * (rx[:, None] * cx)[..., None] + B[:, None] * (ry[:, None] * cy)[..., None]
    return grid(P, close=True, cap0=cap, cap1=cap).outward()


def sphere(r=1.0, seg=12, rings=8, s=(1, 1, 1)):
    a = np.linspace(-math.pi / 2, math.pi / 2, rings + 1)[1:-1]
    prof = [(1e-3, -1)] + [(math.cos(x), math.sin(x)) for x in a] + [(1e-3, 1)]
    return lathe(prof, seg, cap=True).xf(s=np.asarray(s) * r)


def box(sx, sy, sz, bevel=0.0, c=(0, 0, 0)):
    """Box of full size (sx,sy,sz), optionally bevelled in Blender."""
    h = np.array([sx, sy, sz]) / 2
    V = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * h
    F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    if bevel > 0 and bpy is not None:
        bm = bmesh.new(); vs = [bm.verts.new(p) for p in V]
        for f in F: bm.faces.new([vs[i] for i in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(h) * 0.9), segments=1, affect='EDGES', profile=0.5)
        m = from_bm(bm, sharp=True); bm.free()
    else:
        m = M(V, [[f[0], f[1], f[2]] for f in F] + [[f[0], f[2], f[3]] for f in F]).outward().flat()
    return m.xf(o=c)


def from_bm(bm, sharp=False, angle=40):
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.index_update()
    v = np.array([p.co[:] for p in bm.verts]); t = np.array([[p.index for p in f.verts] for f in bm.faces])
    m = M(v, t)
    return autosmooth(m, angle) if sharp else m


def autosmooth(m, angle=40):
    """Split normals across edges sharper than angle."""
    p = m.v[m.t]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); fu = norm(fn)
    cosA = math.cos(math.radians(angle))
    inc = [[] for _ in m.v]
    for i, tri in enumerate(m.t):
        for k in tri: inc[k].append(i)
    V, N, src, T = [], [], [], np.zeros_like(m.t); cache = {}
    for i, tri in enumerate(m.t):
        for c, k in enumerate(tri):
            nb = [j for j in inc[k] if fu[j] @ fu[i] > cosA]
            key = (k, tuple(nb))
            if key not in cache:
                cache[key] = len(V); V.append(m.v[k]); N.append(fn[nb].sum(0)); src.append(k)
            T[i, c] = cache[key]
    src = np.array(src)
    return M(np.array(V), T, norm(np.array(N)), **{k: x[src] for k, x in m.a.items()})


def rotm(axis, deg):
    a = math.radians(deg); x, y, z = norm(axis); c, s = math.cos(a), math.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])


def look(d, up=(0, 1, 0)):
    """Rotation taking +Y onto d."""
    y = norm(d); up = np.asarray(up, float)
    if abs(y @ norm(up)) > 0.99: up = np.array([0, 0, 1.])
    x = norm(np.cross(y, up)); z = np.cross(x, y); return np.stack([x, y, z], 1)


def spline(pts, n=12):
    """Catmull-Rom through points."""
    P = np.asarray(pts, float); P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    for u in np.linspace(0, len(P) - 3, n):
        i = min(int(u), len(P) - 4); f = u - i; a, b, c, d = P[i:i + 4]
        out.append(0.5 * ((2 * b) + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f ** 3))
    return np.array(out)


def noise3(p, seed=0, octaves=3):
    """Cheap smooth value-ish noise in [-1,1] using Blender's Perlin when present."""
    p = np.asarray(p, float)
    if bpy is not None:
        from mathutils import noise
        o = Vector((seed * 17.31, seed * 3.7, seed * 9.1))
        return np.array([noise.fractal(Vector(q) + o, 1.0, 2.0, octaves) for q in p.reshape(-1, 3)]).reshape(p.shape[:-1])
    return np.sin(p[..., 0] * 1.7 + seed) * np.sin(p[..., 1] * 2.3) * np.sin(p[..., 2] * 1.3)


# ---------- Blender-backed operations ----------
def to_obj(m, name='m'):
    me = bpy.data.meshes.new(name); me.from_pydata(m.v.tolist(), [], m.t.tolist()); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def evaluated(ob):
    dg = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v)
    t = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', t)
    e.to_mesh_clear(); return M(v, t)


def drop(ob):
    me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)


def transfer(src, dst):
    """Copy attributes from the nearest source vertex."""
    from scipy.spatial import cKDTree
    _, i = cKDTree(src.v).query(dst.v)
    dst.a = {k: x[i] for k, x in src.a.items()}; return dst


def modify(m, *mods):
    """Run Blender modifiers: ('DECIMATE', {ratio: .5}), ('SOLIDIFY', {...}), ('SMOOTH', {...}), ('SUBSURF', {...}), ('BEVEL', {...})."""
    ob = to_obj(m)
    for kind, props in mods:
        md = ob.modifiers.new(kind, kind)
        for k, x in props.items(): setattr(md, k, x)
    out = evaluated(ob); drop(ob)
    return transfer(m, out) if m.a else out


def decimate(m, ratio): return modify(m, ('DECIMATE', {'ratio': ratio})) if ratio < 1 else m
def solidify(m, th, off=-1.0): return modify(m, ('SOLIDIFY', {'thickness': th, 'offset': off, 'use_even_offset': False}))


def bvh(m): return BVHTree.FromPolygons(m.v.tolist(), m.t.tolist())


_rng = np.random.default_rng(7)
_D = norm(_rng.normal(size=(48, 3)))


def occlusion(m, occ=None, dist=0.3, rays=16, ground=None, strength=1.0):
    """Per-vertex ambient occlusion by ray casting in Blender's BVH."""
    m.normals(); tree = bvh(occ if occ is not None else m); out = np.ones(len(m.v))
    D = _D[:rays * 2]
    for i, (p, n) in enumerate(zip(m.v, m.n)):
        f = D @ n; hit = tot = 0.0; o = Vector(p + n * dist * 0.01)
        for d, w in zip(D, f):
            if w <= 0.05: continue
            tot += w; r = tree.ray_cast(o, Vector(d), dist)
            if r[0] is not None: hit += w * (1 - r[3] / dist * 0.6)
            elif ground is not None and d[1] < 0:
                g = (ground - p[1]) / d[1]
                if g < dist: hit += w * (1 - g / dist * 0.6)
        out[i] = 1 - strength * hit / max(tot, 1e-6)
    m.a['ao'] = np.clip(out, 0, 1); return m


def smooth_attr(m, x, it=2):
    x = np.asarray(x, float).copy(); e = np.concatenate([m.t[:, [0, 1]], m.t[:, [1, 2]], m.t[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    cnt = np.bincount(e[:, 0], minlength=len(m.v)).astype(float); cnt[cnt == 0] = 1
    for _ in range(it):
        acc = np.zeros_like(x); np.add.at(acc, e[:, 0], x[e[:, 1]])
        x = 0.5 * x + 0.5 * acc / (cnt if x.ndim == 1 else cnt[:, None])
    return x


def taubin(m, x, it=5, lam=0.5, mu=-0.53):
    """Volume-preserving smoothing."""
    x = np.asarray(x, float).copy(); e = np.concatenate([m.t[:, [0, 1]], m.t[:, [1, 2]], m.t[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0); e = np.concatenate([e, e[:, ::-1]])
    cnt = np.bincount(e[:, 0], minlength=len(m.v)).astype(float)[:, None]; cnt[cnt == 0] = 1
    for _ in range(it):
        for f in (lam, mu):
            acc = np.zeros_like(x); np.add.at(acc, e[:, 0], x[e[:, 1]]); x = x + f * (acc / cnt - x)
    return x
