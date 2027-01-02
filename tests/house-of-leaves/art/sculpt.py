# Sculpting with signed distance fields: soft unions of capsules, ellipsoids and
# boxes, carved and roughened, then meshed, reduced and bound to a skeleton.
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter

A = lambda *v: np.array(v[0] if len(v) == 1 else v, float)


def unit(v):
    v = A(v); return v / (np.linalg.norm(v) + 1e-12)


def rotm(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z


_rng = np.random.default_rng(7)
_NOISE = [gaussian_filter(_rng.standard_normal((48, 48, 48)), s, mode='wrap') for s in (1.0, 2.0)]
_NOISE = [n / n.std() for n in _NOISE]


def noise(P, f, k=0, o=0.0):
    return map_coordinates(_NOISE[k], (P * f * 4 + o * 13.7).T, order=1, mode='grid-wrap')


def fbm(P, f, o=0.0):
    return noise(P, f, 0, o) * 0.6 + noise(P, f * 2.3, 0, o + 3) * 0.3 + noise(P, f * 5.1, 0, o + 7) * 0.15


class Prim:
    def __init__(s, fn, lo, hi, bone, k, op, mat):
        s.fn, s.lo, s.hi, s.bone, s.k, s.op, s.mat = fn, A(lo), A(hi), bone, k, op, mat


class Sculpt:
    """mat: 0 hide, 0.5 bone or horn, 1 glow. op: 'add', 'sub'."""

    def __init__(s, bones, joints, k=0.04):
        s.names = list(bones); s.J = np.array(joints, float); s.B = {b: i for i, b in enumerate(s.names)}
        s.prims = []; s.k = k; s.rough = (0.0, 6.0); s.mirror = False; s.eyes = []

    def j(s, b, d=(0, 0, 0)): return s.J[s.B[b]] + A(d)

    def _add(s, fn, lo, hi, bone, k, op, mat):
        s.prims.append(Prim(fn, lo, hi, s.B[bone] if isinstance(bone, str) else bone, s.k if k is None else k, op, mat)); return s

    def cap(s, a, b, r0, r1=None, bone=0, k=None, op='add', mat=0.0, flat=None):
        a, b = A(a), A(b); r1 = r0 if r1 is None else r1; d = b - a; L2 = d @ d + 1e-12; R = max(r0, r1)
        if flat is not None:  # squash across one axis
            ax, f = unit(flat[0]), flat[1]
        def fn(P):
            q = P - a; t = np.clip(q @ d / L2, 0, 1); v = q - t[:, None] * d
            if flat is not None: v = v + ((v @ ax) * (1 / f - 1))[:, None] * ax
            return (np.linalg.norm(v, axis=1) - (r0 + (r1 - r0) * t)) * (flat[1] if flat is not None else 1)
        return s._add(fn, np.minimum(a, b) - R, np.maximum(a, b) + R, bone, k, op, mat)

    def ell(s, c, r, bone=0, k=None, op='add', mat=0.0, rot=None):
        c, r = A(c), A(r) if hasattr(r, '__len__') else A(r, r, r); M = rotm(*rot) if rot is not None else None; R = r.max()
        def fn(P):
            q = P - c
            if M is not None: q = q @ M
            k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1)
            return k0 * (k0 - 1) / (k1 + 1e-9)
        return s._add(fn, c - R, c + R, bone, k, op, mat)

    def box(s, c, h, bone=0, k=None, op='add', mat=0.0, rot=None, rnd=0.01):
        c, h = A(c), A(h); M = rotm(*rot) if rot is not None else None; R = np.linalg.norm(h)
        def fn(P):
            q = P - c
            if M is not None: q = q @ M
            e = np.abs(q) - h + rnd
            return np.linalg.norm(np.maximum(e, 0), axis=1) + np.minimum(e.max(1), 0) - rnd
        return s._add(fn, c - R, c + R, bone, k, op, mat)

    def chain(s, pts, radii, bone=0, **kw):
        pts = [A(p) for p in pts]
        if np.isscalar(radii): radii = [radii] * len(pts)
        elif len(radii) == 2 and len(pts) > 2: radii = np.linspace(radii[0], radii[1], len(pts))
        for i in range(len(pts) - 1):
            s.cap(pts[i], pts[i + 1], radii[i], radii[i + 1], bone[i] if isinstance(bone, list) else bone, **kw)
        return s

    def curve(s, ctrl, r0, r1, n=6, **kw):
        """quadratic or cubic bezier"""
        c = [A(p) for p in ctrl]; pts = []
        for t in np.linspace(0, 1, n + 1):
            q = list(c)
            while len(q) > 1: q = [q[i] * (1 - t) + q[i + 1] * t for i in range(len(q) - 1)]
            pts.append(q[0])
        return s.chain(pts, list(np.linspace(r0, r1, n + 1)), **kw)

    def field(s, fn, lo, hi, bone=0, k=None, op='add', mat=0.0): return s._add(fn, lo, hi, bone, k, op, mat)

    def eye(s, p, r=0.02): s.eyes.append([*map(float, p), r])

    # ---- evaluation
    def dist(s, P):
        d = np.full(len(P), 1.0)
        for p in s.prims:
            m = p.k * 1.5 + 0.05
            sel = np.all((P > p.lo - m) & (P < p.hi + m), axis=1)
            if not sel.any(): continue
            e = p.fn(P[sel]); c = d[sel]; k = max(p.k, 1e-4)
            if p.op == 'add':
                h = np.clip(0.5 + 0.5 * (e - c) / k, 0, 1); d[sel] = e * (1 - h) + c * h - k * h * (1 - h)
            else:
                h = np.clip(0.5 - 0.5 * (c + e) / k, 0, 1); d[sel] = c * (1 - h) - e * h + k * h * (1 - h)
        amp, f = s.rough
        if amp: d = d + amp * fbm(P, f)
        return d

    def mesh(s, cell, tris):
        from skimage.measure import marching_cubes
        import fast_simplification
        adds = [p for p in s.prims if p.op == 'add']
        lo = np.min([p.lo for p in adds], 0) - 0.06; hi = np.max([p.hi for p in adds], 0) + 0.06
        n = np.ceil((hi - lo) / cell).astype(int) + 1
        # evaluate slab by slab
        G = np.empty(n, np.float32)
        ys, zs = np.meshgrid(lo[1] + np.arange(n[1]) * cell, lo[2] + np.arange(n[2]) * cell, indexing='ij')
        yz = np.stack([ys.ravel(), zs.ravel()], 1)
        step = max(1, 400000 // len(yz))
        for i in range(0, n[0], step):
            xs = lo[0] + np.arange(i, min(n[0], i + step)) * cell
            P = np.column_stack([np.repeat(xs, len(yz)), np.tile(yz, (len(xs), 1))])
            G[i:i + len(xs)] = s.dist(P).reshape(len(xs), n[1], n[2])
        V, F, _, _ = marching_cubes(G, 0.0, spacing=(cell, cell, cell))
        V = V + lo
        V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_reduction=max(0.0, 1 - tris / len(F)), agg=5)
        V = V.astype(float); F = F.astype(int)
        # drop loose vertices
        used = np.unique(F); re = -np.ones(len(V), int); re[used] = np.arange(len(used)); V, F = V[used], re[F]
        N = s.normals(V, cell * 0.7)
        # face outward
        fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        if (fn * N[F[:, 0]]).sum() < 0: F = F[:, ::-1]
        return V, F, N

    def normals(s, V, e):
        g = np.zeros_like(V)
        for i in range(3):
            o = np.zeros(3); o[i] = e; g[:, i] = s.dist(V + o) - s.dist(V - o)
        return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)

    def bind(s, V, soft=0.02):
        """Skin weights and material from the nearest contributing shapes."""
        nb = len(s.names); D = np.full((len(V), nb), 9.0); best = np.full(len(V), 9.0); mat = np.zeros(len(V))
        for p in s.prims:
            if p.op != 'add': continue
            sel = np.where(np.all((V > p.lo - 0.15) & (V < p.hi + 0.15), axis=1))[0]
            if not len(sel): continue
            e = p.fn(V[sel])
            D[sel, p.bone] = np.minimum(D[sel, p.bone], e)
            w = e < best[sel] + (0.004 if p.mat else 0); best[sel[w]] = np.minimum(best[sel[w]], e[w]); mat[sel[w]] = p.mat
        lost = D.min(1) > 8
        if lost.any(): D[lost, cKDTree(s.J).query(V[lost])[1]] = 0
        W = np.exp(-(D - D.min(1, keepdims=True)) / soft); W[W < 0.03] = 0
        return W / W.sum(1, keepdims=True), mat

    def occlusion(s, V, N, reach=0.25):
        occ = np.zeros(len(V)); w = 1.0; tot = 0
        for i in range(1, 6):
            h = reach * i / 5; occ += w * np.clip((h - s.dist(V + N * h)) / h, 0, 1); tot += w; w *= 0.8
        return np.clip(1 - 1.3 * occ / tot, 0.15, 1)


def smooth_w(W, F, n=2):
    for _ in range(n):
        acc = W.copy(); cnt = np.ones(len(W))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            np.add.at(acc, F[:, a], W[F[:, b]]); np.add.at(cnt, F[:, a], 1)
            np.add.at(acc, F[:, b], W[F[:, a]]); np.add.at(cnt, F[:, b], 1)
        W = acc / cnt[:, None]
    return W
