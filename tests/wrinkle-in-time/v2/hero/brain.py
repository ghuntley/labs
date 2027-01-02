"""High-detail sculpt of IT: a living brain whose folds grow by reaction and diffusion.

    python tests/wrinkle-in-time/v2/hero/brain.py /tmp/hero/it [--res 7]

Needs numpy, scipy and trimesh. Writes it.npz (game space: +y up, front +z, about 1.3 m tall like the
shipped model) with positions, triangles, colours, and per-vertex `fold` (0 in a sulcus, 1 on a gyrus),
`vessel`, `ao`, `part` (0 cerebrum, 1 cerebellum, 2 stem) and `uv` per triangle corner. hero/blender_brain.py turns it into a .blend.
"""
import os, argparse
import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import dijkstra
import trimesh

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def noise(p, f, seed, n=6):
    r = np.random.default_rng(seed); d = unit(r.normal(size=(n, 3))); ph = r.uniform(0, 6.3, n)
    return np.sin(p @ d.T * f + ph).sum(1) / np.sqrt(n / 2)


def fbm(p, f, seed, o=3): return sum(noise(p, f * 2.1 ** i, seed + i) / 2 ** i for i in range(o))


def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2


def mix(a, b, m): return a * (1 - m[:, None]) + b * m[:, None]


def graph(v, t):
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0)
    n = len(v); A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr()
    return A, e


def normals(v, t):
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
    for i in range(3): np.add.at(n, t[:, i], f)
    return unit(n)


def relax(v, A, it=10, k=0.5):
    deg = np.asarray(A.sum(1)).ravel()[:, None]
    for _ in range(it): v = v + k * (A @ v / deg - v)
    return v


def seg_dist(p, pts):
    """Distance from points to a polyline."""
    d = np.full(len(p), 9.0); s = np.zeros(len(p))
    for i in range(len(pts) - 1):
        a, b = np.asarray(pts[i], float), np.asarray(pts[i + 1], float); ab = b - a
        h = np.clip((p - a) @ ab / (ab @ ab), 0, 1); q = np.linalg.norm(p - a - h[:, None] * ab, axis=1)
        m = q < d; d[m] = q[m]; s[m] = (i + h[m]) / (len(pts) - 1)
    return d, s


# ---------------------------------------------------------------- cerebrum
def shape(d, A, side, it):
    """The smooth form of one hemisphere from directions on a sphere."""
    x, y, z = d.T
    # A rounded block: superellipsoid, flattened against its twin.
    sq = lambda a, k: np.sign(a) * np.abs(a) ** k
    X, Y, Z = sq(x, 0.8), sq(y, 0.85), sq(z, 0.8)
    L, H, W = 0.95, 0.62, 0.62
    taper = 1 - 0.14 * sstep(0.3, 1.0, z) - 0.2 * sstep(-0.4, -1.0, z)
    # The inner face is a shallow dome, so the fissure between the halves opens gently.
    xx = np.where(x > 0, X * W * taper, -0.13 * np.abs(x) ** 0.5)
    yy = Y * H
    under = sstep(0.1, -0.5, y)
    yy = yy * (1 - 0.35 * under)
    # The temporal lobe hangs below and forward of the middle.
    tl = np.exp(-(((z - 0.15) / 0.45) ** 2)) * sstep(0.0, -0.7, y) * sstep(-0.2, 0.4, x)
    yy = yy - 0.26 * tl; xx = xx + 0.05 * tl
    zz = Z * L + 0.06 * tl
    # Room beneath the back for the cerebellum, and a lift under the front.
    yy = yy + 0.12 * sstep(-0.25, -0.7, z) * under + 0.06 * sstep(0.55, 0.9, z) * under
    v = relax(np.stack([xx + 0.13, yy, zz], 1), A, it)
    return v + 0.010 * np.stack([fbm(v, 2.2, 10 + side * 7 + i, 2) for i in range(3)], 1)


def fissures(v, side):
    """The lateral and central sulci, drawn in the side view (z, y)."""
    zy = v[:, [2, 1]]; lat = sstep(0.3, 0.5, v[:, 0])
    sylv, s1 = seg_dist(zy, [(0.52, -0.36), (0.32, -0.24), (0.10, -0.16), (-0.12, -0.10), (-0.30, 0.02)])
    sylv = sylv + 0.010 * noise(v, 9, 3 + side)
    cent, s2 = seg_dist(zy, [(-0.16, 0.66), (-0.10, 0.46), (-0.12, 0.32), (-0.02, 0.18), (0.0, 0.04), (0.06, -0.08)])
    cent = cent + 0.02 * noise(v, 12, 5 + side)
    f_s = (1 - sstep(0.0, 0.06, sylv)) * lat * (1 - sstep(0.75, 1.0, s1))
    f_c = (1 - sstep(0.0, 0.03, cent)) * sstep(0.1, 0.3, v[:, 0]) * (1 - sstep(0.85, 1.0, s2))
    guide = np.maximum(sstep(0.05, 0.08, sylv) * (1 - sstep(0.11, 0.14, sylv)) * lat, sstep(0.03, 0.05, cent) * (1 - sstep(0.08, 0.10, cent)) * lat)
    return f_s, f_c, guide


def grow(v, A, guide, block, side, steps=7000):
    """Gray-Scott reaction and diffusion on the mesh grows a labyrinth of folds."""
    deg = np.asarray(A.sum(1)).ravel()
    Lap = ((A - sp.diags(deg)) / 6.0).tocsr()
    r = np.random.default_rng(40 + side)
    U = np.ones(len(v)); V = (r.random(len(v)) < 0.01) * 0.5
    for _ in range(2): V = np.minimum(np.maximum(V, (A @ V) / deg * 2), 0.5)
    V = np.maximum(V, guide * 0.4); U -= V
    F = 0.036 + 0.002 * fbm(v, 3, 60 + side, 2); K = 0.060
    du, dv = 0.4, 0.2
    for i in range(steps):
        uvv = U * V * V
        U += du * (Lap @ U) - uvv + F * (1 - U)
        V += dv * (Lap @ V) + uvv - (F + K) * V
        if i % 10 == 0: V *= 1 - 0.5 * block
    lo, hi = np.percentile(V, [10, 85])
    return np.clip((V - lo) / max(hi - lo, 1e-6), 0, 1)


def hemisphere(res, side):
    from scipy.spatial import cKDTree
    # Grow the folds on a coarse mesh, then carry them to the fine one.
    c = trimesh.creation.icosphere(subdivisions=6)
    cd, ct = np.asarray(c.vertices, float), np.asarray(c.faces); cA, _ = graph(cd, ct)
    cv = shape(cd, cA, side, 12)
    f_s, f_c, guide = fissures(cv, side)
    g0 = grow(cv, cA, guide, np.maximum(f_s, f_c), side)

    m = trimesh.creation.icosphere(subdivisions=res)
    d, t = np.asarray(m.vertices, float), np.asarray(m.faces); A, e = graph(d, t)
    k = 4 ** (res - 6)
    v = shape(d, A, side, 12 * k); n = normals(v, t)
    dist, idx = cKDTree(cd).query(d, 4); w = 1 / (dist + 1e-4) ** 2
    g = (g0[idx] * w).sum(1) / w.sum(1)
    g = relax(g[:, None], A, 3 * k)[:, 0]
    f_s, f_c, _ = fissures(v, side)
    # Broad rounded gyri between narrow deep sulci.
    g = g + 0.08 * fbm(v, 14, 70 + side, 2)
    q = sstep(0.08, 0.72, g)
    fold = np.sqrt(np.clip(1 - (1 - q) ** 2, 0, 1))
    hidden = sstep(-0.4, -0.8, n[:, 0]) * 0.6
    depth = 0.07 * (0.9 + 0.2 * fbm(v, 2.5, 80 + side, 2)) * (1 - 0.8 * hidden)
    h = (fold - 1) * depth - 0.09 * f_s ** 1.5 - 0.04 * f_c
    h += 0.003 * fbm(v, 30, 90 + side, 2)
    h = relax(h[:, None], A, k)[:, 0]
    out = v + n * h[:, None]
    out[:, 0] = np.maximum(out[:, 0], 0.006)  # never cross the midline
    fold = np.clip(fold * (1 - np.maximum(f_s, f_c * 0.8)), 0, 1)
    vessel = vessels(out, e, fold, np.random.default_rng(7 + side), [(0.6, -0.25, 0.3), (0.2, 0.5, 0.3), (0.3, 0.4, -0.5), (0.55, -0.4, -0.1)])
    return out, t, fold, vessel, d


def vessels(v, e, fold, r, roots, count=26):
    """Branching vessels that prefer to run along the sulci."""
    from scipy.spatial import cKDTree
    n = len(v); a, b = e[:, 0], e[:, 1]
    L = np.linalg.norm(v[a] - v[b], axis=1)
    w = L * (0.25 + 3.0 * (fold[a] + fold[b]) / 2) * (0.6 + 0.8 * r.random(len(L)))
    G = sp.coo_matrix((w, (a, b)), (n, n)).tocsr()
    tree = cKDTree(v)
    src = [tree.query(p)[1] for p in roots]
    dist, pred, _ = dijkstra(G, directed=False, indices=src, min_only=True, return_predecessors=True)
    flow = np.zeros(n)
    for tgt in r.choice(n, count * len(roots), replace=False):
        i = tgt
        while pred[i] >= 0: flow[i] += 1; i = pred[i]
    on = np.nonzero(flow > 0)[0]
    rad = 0.004 + 0.0022 * np.sqrt(flow[on])
    out = np.zeros(n)
    for i, rr in zip(on, rad):
        idx = tree.query_ball_point(v[i], rr * 1.6)
        idx = np.asarray(idx); q = np.linalg.norm(v[idx] - v[i], axis=1) / rr
        out[idx] = np.maximum(out[idx], sstep(1.5, 0.4, q) * min(1, rr / 0.008))
    return out


# ---------------------------------------------------------------- cerebellum and stem
def cerebellum(res):
    m = trimesh.creation.icosphere(subdivisions=res - 1)
    d = np.asarray(m.vertices, float); t = np.asarray(m.faces)
    x, y, z = d.T
    v = d * [0.55, 0.22, 0.30]
    v[:, 1] *= 1 - 0.25 * np.exp(-(x / 0.18) ** 2)
    v[:, 2] += 0.07 * np.exp(-(x / 0.2) ** 2) * (z < 0)
    v[:, 1] -= 0.05 * np.abs(x)
    n = normals(v, t)
    # Fine parallel folia.
    w = v[:, 1] + 0.10 * v[:, 0] ** 2 + 0.012 * fbm(v, 6, 7, 2) + 0.05 * v[:, 2]
    f = np.sin(w * 300)
    fold = sstep(-1, 0.3, f)
    big = 1 - sstep(0, 0.012, np.abs(((w + 0.03) % 0.11) - 0.055))
    out = v + n * (0.012 * (fold - 1) - 0.025 * big)[:, None]
    return out + [0, -0.33, -0.47], t, fold * (1 - big), d


def stem():
    # Brainstem with the swelling of the pons.
    k, s = 80, 64
    u = np.linspace(0, 1, k); a = np.linspace(0, 2 * np.pi, s, endpoint=False)
    path = np.stack([np.zeros(k), -0.05 - 0.70 * u, -0.10 - 0.14 * u], 1)
    rad = 0.13 - 0.05 * u + 0.06 * np.exp(-((u - 0.38) / 0.12) ** 2)
    rad = rad * (1 - sstep(0.93, 1.0, u) * 0.9)
    U, Aa = np.meshgrid(u, a, indexing='ij')
    groove = 1 - 0.08 * np.exp(-((np.sin(Aa)) / 0.15) ** 2) * (np.cos(Aa) > 0)
    R = rad[:, None] * groove * (1 + 0.015 * np.sin(U * 140) * np.exp(-((U - 0.38) / 0.12) ** 2))
    v = path[:, None, :] + np.stack([np.sin(Aa) * R, np.zeros_like(R), np.cos(Aa) * R * 0.95], 2)
    v = v.reshape(-1, 3)
    i = np.arange(k * s).reshape(k, s); j = np.roll(i, -1, 1)
    t = np.concatenate([np.stack([i[:-1], i[1:], j[1:]], 2).reshape(-1, 3), np.stack([i[:-1], j[1:], j[:-1]], 2).reshape(-1, 3)])
    if (normals(v, t) * (v - np.repeat(path, s, 0))).sum() < 0: t = t[:, ::-1]
    return v, t, 0.75 + 0.25 * np.sin(U.ravel() * 140), np.stack([Aa.ravel() / (2 * np.pi), U.ravel()], 1)


def unwrap(d, t):
    """Six cube-face charts over a sphere, as UVs per triangle corner in a 3x2 grid."""
    c = d[t].mean(1); ax = np.abs(c).argmax(1); sg = np.take_along_axis(c, ax[:, None], 1)[:, 0] > 0
    uv = np.zeros((len(t), 3, 2))
    for a in range(3):
        for k in (0, 1):
            m = (ax == a) & (sg == k); q = d[t[m]]
            o = [i for i in range(3) if i != a]
            w = np.arctan(q[..., o] / np.maximum(np.abs(q[..., a:a + 1]), 1e-6)) / (np.pi / 4)
            f = a * 2 + k
            uv[m] = (np.clip(w, -1.15, 1.15) / 1.2 * 0.5 + 0.5 + [f % 3, f // 3]) / [3, 2]
    return uv


def occlusion(v, t):
    """How open each vertex is, from the density of surface around it."""
    from scipy.ndimage import gaussian_filter, map_coordinates
    n = normals(v, t); cell = 0.012; lo = v.min(0) - 0.2
    idx = ((v - lo) / cell).astype(int); G = np.zeros(idx.max(0) + 20, np.float32); np.add.at(G, tuple(idx.T), 1)
    G = gaussian_filter(G, 3); G /= np.percentile(G[tuple(idx.T)], 60)
    occ = sum(map_coordinates(G, ((v + n * r - lo) / cell).T, order=1) for r in (0.03, 0.06, 0.1)) / 3
    return np.clip(1.15 - occ * 1.3, 0.15, 1)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--res', type=int, default=7)
    o = ap.parse_args(); os.makedirs(o.out, exist_ok=True)
    parts = []  # positions, triangles, fold, vessel, part, corner uvs, rectangle in the atlas
    for side, y0 in ((1, 0.5), (-1, 0.0)):
        v, t, f, ve, d = hemisphere(o.res, side); uv = unwrap(d, t)
        if side < 0: v = v * [-1, 1, 1]; t = t[:, ::-1]; uv = uv[:, ::-1]
        parts.append((v, t, f, ve, 0, uv, (0, y0, 0.75, 0.5))); print('hemisphere', side, len(v), flush=True)
    v, t, f, d = cerebellum(o.res); parts.append((v, t, f, np.zeros(len(v)), 1, unwrap(d, t), (0.75, 0.5, 0.25, 0.5)))
    v, t, f, st = stem(); uv = st[t]; wrap = np.ptp(uv[..., 0], 1) > 0.5; uv[wrap, :, 0] = np.where(uv[wrap, :, 0] < 0.5, 1, uv[wrap, :, 0])
    parts.append((v, t, f, np.zeros(len(v)), 2, uv, (0.76, 0.2, 0.23, 0.28)))
    # The bridge between the halves.
    c = trimesh.creation.icosphere(subdivisions=3); d = np.asarray(c.vertices); t = np.asarray(c.faces)
    parts.append((d * [0.2, 0.16, 0.45] + [0, 0.02, 0.02], t, np.full(len(d), 0.3), np.zeros(len(d)), 2, unwrap(d, t), (0.75, 0.0, 0.25, 0.17)))
    V, T, F, Ve, P, UV, off = [], [], [], [], [], [], 0
    for v, t, f, ve, p, uv, (x, y, w, h) in parts:
        V.append(v); T.append(t + off); F.append(f); Ve.append(ve); P.append(np.full(len(v), p)); UV.append(uv * [w, h] + [x, y]); off += len(v)
    V, T, F, Ve, P, UV = map(np.concatenate, (V, T, F, Ve, P, UV))
    N = normals(V, T)
    V = V + N * (0.006 * Ve)[:, None]
    ao = occlusion(V, T)
    # Stand it on the origin at the size of the shipped model.
    V[:, 1] -= V[:, 1].min(); V *= 1.27 / V[:, 1].max()
    mott = fbm(V, 7, 21, 3); fine = fbm(V, 45, 31, 2)
    base = mix(hexc('#c49a90'), hexc('#b07a7c'), sstep(-0.8, 0.8, mott))
    base = np.where((P == 1)[:, None], base * [0.92, 0.8, 0.82], base)
    base = np.where((P == 2)[:, None], mix(base, hexc('#d8c2b0'), np.full(len(V), 0.6)), base)
    col = mix(hexc('#6a2a30'), base, sstep(0.1, 0.85, F))
    col *= (1 + 0.06 * fine)[:, None]
    cap = sstep(0.10, 0.0, np.abs(fbm(V, 22, 51, 2))) * 0.25
    col = mix(col, hexc('#8a1c28'), np.clip(Ve * 0.85 + cap, 0, 1))
    np.savez_compressed(os.path.join(o.out, 'it.npz'), pos=V.astype(np.float32), tri=T.astype(np.int32), col=col.astype(np.float32),
                        fold=F.astype(np.float32), vessel=Ve.astype(np.float32), ao=ao.astype(np.float32), part=P.astype(np.uint8), uv=UV.astype(np.float32))
    print(len(V), 'vertices', len(T), 'triangles', V.min(0), V.max(0))


if __name__ == '__main__':
    main()
