# Organic modelling from blended distance fields, meshed with surface nets and simplified in Blender.
import math
import numpy as np
import bpy, bmesh

def v3(a): return np.asarray(a, np.float32)
def col(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    a = col(a) if isinstance(a, str) else a; b = col(b) if isinstance(b, str) else b
    t = np.asarray(t, np.float32)
    return a * (1 - t[..., None]) + b * t[..., None]

_G = np.random.RandomState(7).rand(32, 32, 32).astype(np.float32)
def noise(P, f=1.0, o=0.0):
    q = np.asarray(P, np.float32) * f + o; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t)
    x, y, z = i[..., 0] & 31, i[..., 1] & 31, i[..., 2] & 31; X, Y, Z = (x + 1) & 31, (y + 1) & 31, (z + 1) & 31
    a, b, c = t[..., 0], t[..., 1], t[..., 2]
    l = lambda u, v, w: u + (v - u) * w
    return l(l(l(_G[x, y, z], _G[X, y, z], a), l(_G[x, Y, z], _G[X, Y, z], a), b), l(l(_G[x, y, Z], _G[X, y, Z], a), l(_G[x, Y, Z], _G[X, Y, Z], a), b), c)
def fbm(P, f=1.0, n=3):
    s, a, t = 0, 1, 0
    for i in range(n): s = s + a * noise(P, f, i * 7.3); t += a; a *= .5; f *= 2.1
    return s / t

def rotm(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    X = v3([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Y = v3([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Z = v3([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z

class Sculpt:
    def __init__(s, res=0.01, tris=4000, k=0.05):
        s.res, s.tris, s.k = res, tris, k; s.ops = []; s.disp = None; s.mirror = False
    def _op(s, fn, lo, hi, k, sub):
        s.ops.append((fn, v3(lo), v3(hi), s.k if k is None else k, sub)); return s
    def ell(s, c, r, k=None, sub=False, rot=None, both=False):
        if both and abs(c[0]) > 1e-6:
            s.ell((-c[0], c[1], c[2]), r, k, sub, (rot[0], -rot[1], -rot[2]) if rot else None)
        c, r = v3(c), v3(r if hasattr(r, '__len__') else (r, r, r)); R = rotm(*rot) if rot else None
        def fn(P):
            q = P - c
            if R is not None: q = q @ R
            k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
            return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
        m = r.max() if rot else r
        return s._op(fn, c - m, c + m, k, sub)
    def cone(s, a, b, ra, rb, k=None, sub=False, both=False, sq=None):
        """Tapered capsule. sq=(sx,sy,sz) squashes it about its midpoint."""
        if both and (abs(a[0]) > 1e-6 or abs(b[0]) > 1e-6): s.cone((-a[0], a[1], a[2]), (-b[0], b[1], b[2]), ra, rb, k, sub, False, sq)
        a, b = v3(a), v3(b); mid = (a + b) / 2; S = v3(sq) if sq else v3((1, 1, 1))
        A, B = (a - mid) / S, (b - mid) / S; ba = B - A; L = max(float(ba @ ba), 1e-9)
        def fn(P):
            q = (P - mid) / S - A; h = np.clip(q @ ba / L, 0, 1)
            return (np.linalg.norm(q - h[..., None] * ba, axis=-1) - (ra + (rb - ra) * h)) * S.min()
        m = max(ra, rb) * S
        return s._op(fn, np.minimum(a, b) - m, np.maximum(a, b) + m, k, sub)
    def chain(s, pts, k=None, both=False, sq=None):
        """pts: [(x,y,z,r), ...]"""
        for p, q in zip(pts, pts[1:]): s.cone(p[:3], q[:3], p[3], q[3], k, both=both, sq=sq)
        return s
    def box(s, c, h, r=0.0, k=None, sub=False, rot=None):
        c, h = v3(c), v3(h); R = rotm(*rot) if rot else None
        def fn(P):
            q = P - c
            if R is not None: q = q @ R
            d = np.abs(q) - (h - r)
            return np.linalg.norm(np.maximum(d, 0), axis=-1) + np.minimum(d.max(-1), 0) - r
        m = np.linalg.norm(h) if rot else h
        return s._op(fn, c - m, c + m, k, sub)
    def cut(s, y):
        """Flatten everything below y."""
        s.floor = y; return s

    def field(s):
        add = [o for o in s.ops if not o[4]]
        pad = s.res * 4 + max(o[3] for o in s.ops) * .5
        lo = np.min([o[1] for o in add], 0) - pad; hi = np.max([o[2] for o in add], 0) + pad
        n = np.ceil((hi - lo) / s.res).astype(int) + 1
        D = np.full(n, 1e3, np.float32)
        ax = [lo[i] + np.arange(n[i], dtype=np.float32) * s.res for i in range(3)]
        for fn, a, b, k, sub in s.ops:
            m = k * 1.5 + s.res * 4
            i0 = np.clip(((a - m - lo) / s.res).astype(int), 0, n); i1 = np.clip(((b + m - lo) / s.res).astype(int) + 1, 0, n)
            if (i1 <= i0).any(): continue
            sl = tuple(slice(i0[i], i1[i]) for i in range(3))
            P = np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing='ij'), -1)
            d = fn(P).astype(np.float32); o = D[sl]
            if sub: d = -d; sg = -1
            else: sg = 1
            if k > 0:
                h = np.clip(.5 + .5 * sg * (d - o) / k, 0, 1)
                D[sl] = d + (o - d) * h - sg * k * h * (1 - h)
            else: D[sl] = np.maximum(o, d) if sub else np.minimum(o, d)
        if s.disp:
            near = np.argwhere(np.abs(D) < s.res * 8)
            P = lo + near * s.res
            D[tuple(near.T)] -= s.disp(P.astype(np.float32))
        if hasattr(s, 'floor'): D = np.maximum(D, (s.floor - ax[1])[None, :, None])
        D[0] = D[-1] = D[:, 0] = D[:, -1] = D[:, :, 0] = D[:, :, -1] = 1
        return D, lo

    def mesh(s):
        D, lo = s.field(); ins = D < 0
        C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
        nx, ny, nz = D.shape
        g = lambda A, c: A[c[0]:nx - 1 + c[0], c[1]:ny - 1 + c[1], c[2]:nz - 1 + c[2]]
        cnt = sum(g(ins, c).astype(np.int8) for c in C); act = (cnt > 0) & (cnt < 8)
        idx = -np.ones(act.shape, np.int32); cells = np.argwhere(act); idx[act] = np.arange(len(cells))
        vals = np.stack([D[cells[:, 0] + c[0], cells[:, 1] + c[1], cells[:, 2] + c[2]] for c in C], 1)
        acc = np.zeros((len(cells), 3)); num = np.zeros(len(cells))
        for i in range(8):
            for j in range(i + 1, 8):
                a, b = np.array(C[i]), np.array(C[j])
                if np.abs(a - b).sum() != 1: continue
                va, vb = vals[:, i], vals[:, j]; e = (va < 0) != (vb < 0)
                t = np.where(e, va / np.where(e, va - vb, 1), 0)
                acc[e] += a + (b - a) * t[e, None]; num[e] += 1
        V = lo + (cells + acc / num[:, None]) * s.res
        F = []
        for d in range(3):
            u, w = (d + 1) % 3, (d + 2) % 3
            s0 = [slice(1, -1)] * 3; s1 = [slice(1, -1)] * 3; s0[d] = slice(0, -1); s1[d] = slice(1, None)
            A, B = ins[tuple(s0)], ins[tuple(s1)]; e = np.argwhere(A != B); flip = ~A[tuple(e.T)]
            e[:, u] += 1; e[:, w] += 1
            def at(du, dw):
                q = e.copy(); q[:, u] -= du; q[:, w] -= dw; return idx[tuple(q.T)]
            Q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1); Q[flip] = Q[flip][:, ::-1]
            F.append(Q)
        F = np.concatenate(F); F = F[(F >= 0).all(1)]
        me = bpy.data.meshes.new('s'); me.from_pydata(V.tolist(), [], F.tolist()); me.update()
        ob = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(ob)
        sm = ob.modifiers.new('m', 'SMOOTH'); sm.factor = .6; sm.iterations = 3
        if len(F) * 2 > s.tris:
            dm = ob.modifiers.new('d', 'DECIMATE'); dm.ratio = s.tris / (len(F) * 2); dm.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); m2 = ev.to_mesh(); m2.calc_loop_triangles()
        co = np.zeros(len(m2.vertices) * 3, np.float32); m2.vertices.foreach_get('co', co)
        tr = np.zeros(len(m2.loop_triangles) * 3, np.int32); m2.loop_triangles.foreach_get('vertices', tr)
        ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        return co.reshape(-1, 3), tr.reshape(-1, 3)
