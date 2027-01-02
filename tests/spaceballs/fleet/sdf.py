"""Sculpting with signed distance fields, meshed by surface nets. For faces, bodies and other organic forms."""
from mk import *


class F:
    """A distance function f(P) -> d, with P of shape (n, 3)."""
    def __init__(self, f): self.f = f
    def __call__(self, P): return self.f(P)
    def __or__(self, o): return union(self, o)
    def __sub__(self, o): return F(lambda P: np.maximum(self.f(P), -o.f(P)))
    def __and__(self, o): return F(lambda P: np.maximum(self.f(P), o.f(P)))
    def u(self, o, k=.1): return F(lambda P: smin(self.f(P), o.f(P), k))
    def cut(self, o, k=.05): return F(lambda P: -smin(-self.f(P), o.f(P), k))
    def grow(self, d): return F(lambda P: self.f(P) - d)
    def sym(self): return F(lambda P: self.f(np.column_stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]])))
    def move(self, t): t = np.asarray(t, float); return F(lambda P: self.f(P - t))
    def xf(self, M):
        A = np.linalg.inv(M); s = abs(np.linalg.det(M[:3, :3])) ** (1 / 3)
        return F(lambda P: self.f(P @ A[:3, :3].T + A[:3, 3]) * s)
    def rough(self, amp, freq, seed=0):
        r = np.random.default_rng(seed); D = r.normal(size=(6, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; ph = r.uniform(0, 6, 6)
        def f(P):
            n = sum(np.sin(P @ (D[i] * freq * (1 + i * .7)) + ph[i]) / (1 + i * .7) for i in range(6))
            return self.f(P) + n * amp * .5
        return F(f)


def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def union(*fs, k=0.):
    def f(P):
        d = fs[0].f(P)
        for q in fs[1:]: d = smin(d, q.f(P), k)
        return d
    return F(f)


def _v(a): return np.asarray(a, float)
def _len(v): return np.sqrt((v * v).sum(1))


def sphere(c, r): c = _v(c); return F(lambda P: _len(P - c) - r)


def ell(c, r, rot=None):
    c, r = _v(c), _v(r); M = X(rot=rot)[:3, :3] if rot else None
    def f(P):
        q = P - c
        if M is not None: q = q @ M
        k0 = _len(q / r); k1 = _len(q / (r * r)); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return F(f)


def cap(a, b, r0, r1=None):
    """Tapered capsule."""
    a, b = _v(a), _v(b); r1 = r0 if r1 is None else r1; ba = b - a; L2 = max(ba @ ba, 1e-12)
    def f(P):
        q = P - a; t = np.clip(q @ ba / L2, 0, 1); return _len(q - t[:, None] * ba) - (r0 + (r1 - r0) * t)
    return F(f)


def chain(pts, radii, k=0.):
    return union(*[cap(pts[i], pts[i + 1], radii[i], radii[i + 1]) for i in range(len(pts) - 1)], k=k)


def rbox(c, h, r=0., rot=None):
    c, h = _v(c), _v(h); M = X(rot=rot)[:3, :3] if rot else None
    def f(P):
        q = P - c
        if M is not None: q = q @ M
        q = np.abs(q) - h + r; return _len(np.maximum(q, 0)) + np.minimum(q.max(1), 0) - r
    return F(f)


def cylf(c, r, h, axis=1, rr=0.):
    c = _v(c); o = [i for i in range(3) if i != axis]
    def f(P):
        q = P - c; d0 = np.hypot(q[:, o[0]], q[:, o[1]]) - r + rr; d1 = np.abs(q[:, axis]) - h + rr
        return np.minimum(np.maximum(d0, d1), 0) + np.hypot(np.maximum(d0, 0), np.maximum(d1, 0)) - rr
    return F(f)


def plane(n, d): n = unit(n); return F(lambda P: P @ n - d)


def grad(f, P, e):
    g = np.zeros_like(P)
    for i in range(3):
        o = np.zeros(3); o[i] = e; g[:, i] = f(P + o) - f(P - o)
    return g / (2 * e)


def nets(f, lo, hi, n):
    """Surface nets. n = cells along the longest axis. Returns (P, I)."""
    lo, hi = _v(lo), _v(hi); h = (hi - lo).max() / n; N = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + np.arange(N[i]) * h for i in range(3)]
    G_ = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([f(G_[i:i + 200000]) for i in range(0, len(G_), 200000)]).reshape(N)
    C = N - 1; acc = np.zeros((*C, 3)); cnt = np.zeros(C)
    quads = []
    idx = np.arange(np.prod(C)).reshape(C)
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[a] = slice(0, -1); s1[a] = slice(1, None)
        d0, d1 = D[tuple(s0)], D[tuple(s1)]; cross = (d0 < 0) != (d1 < 0)
        E = np.argwhere(cross)
        if not len(E): continue
        v0, v1 = d0[cross], d1[cross]; t = v0 / (v0 - v1)
        pos = lo + E * h; pos[:, a] += t * h
        for i in (0, -1):
            for j in (0, -1):
                q = E.copy(); q[:, b] += i; q[:, c] += j
                ok = ((q >= 0) & (q < C)).all(1); q = q[ok]
                np.add.at(acc, (q[:, 0], q[:, 1], q[:, 2]), pos[ok]); np.add.at(cnt, (q[:, 0], q[:, 1], q[:, 2]), 1)
        ok = (E[:, b] > 0) & (E[:, c] > 0) & (E[:, b] < C[b]) & (E[:, c] < C[c]); E2 = E[ok]; flip = v0[ok] > 0
        def cell(i, j): q = E2.copy(); q[:, b] += i; q[:, c] += j; return idx[q[:, 0], q[:, 1], q[:, 2]]
        Q = np.stack([cell(-1, -1), cell(0, -1), cell(0, 0), cell(-1, 0)], 1); Q[flip] = Q[flip][:, ::-1]; quads.append(Q)
    Q = np.concatenate(quads); used = np.unique(Q); remap = -np.ones(np.prod(C), int); remap[used] = np.arange(len(used))
    P = acc.reshape(-1, 3)[used] / cnt.ravel()[used][:, None]; Q = remap[Q]
    for _ in range(2):
        g = grad(f, P, h * .25); d = f(P); P = P - g * (d / np.maximum((g * g).sum(1), 1e-6))[:, None].clip(-h, h)
    I = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
    return P, I, h


def sculpt(f, lo, hi, n=64, tris=None, sharp=60, flat=False):
    """Mesh a field. tris decimates to about that many triangles."""
    P, I, h = nets(f, lo, hi, n)
    if tris and len(I) > tris:
        bm = bmesh.new(); vs = [bm.verts.new(p) for p in P.tolist()]
        for t in I.tolist():
            try: bm.faces.new([vs[i] for i in t])
            except ValueError: pass
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
        md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = tris / len(I)
        dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); m2 = ev.to_mesh(); m2.calc_loop_triangles()
        P = np.array([v.co[:] for v in m2.vertices]); I = np.array([t.vertices[:] for t in m2.loop_triangles], np.int64)
        ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    if flat: return g_flat(P, I)
    if sharp < 89: return g_smooth(P, I, sharp)
    N = unit(grad(f, P, h * .5)); return G(P, N, boxuv(P, N), I)
