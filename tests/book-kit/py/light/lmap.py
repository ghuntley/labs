"""Lightmap unwrapping, rasterisation and filtering. From tests/neuromancer/art/world/lmap.py."""
import math
from types import SimpleNamespace
import numpy as np
import numba as nb
from scipy import ndimage


def unwrap(P, N, I, density, island=None, scale=None, maxsize=2048, pad=3):
    """-> (vertex remap, new indices, texel coords, W, H). `scale` multiplies density per vertex."""
    import xatlas
    P = np.asarray(P, np.float32).copy()
    Q = P
    if scale is not None and island is not None and np.ptp(scale) > 1e-3:
        n = island.max() + 1
        cen = np.zeros((n, 3)); cnt = np.bincount(island, minlength=n)[:, None]; np.add.at(cen, island, P); cen /= np.maximum(cnt, 1)
        sc = np.ones(n); sc[island] = scale
        Q = ((P - cen[island]) * sc[island, None] + cen[island] + np.c_[island % 64, island // 64 % 64, island // 4096] * 0.0137).astype(np.float32)
    a, b, c = Q[I[:, 0]], Q[I[:, 1]], Q[I[:, 2]]
    area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1).sum()
    est = area * density ** 2 / 0.6
    if est > maxsize ** 2:
        density *= math.sqrt(maxsize ** 2 / est)
    for _ in range(6):
        at = xatlas.Atlas(); at.add_mesh(Q, I.astype(np.uint32), np.asarray(N, np.float32))
        co = xatlas.ChartOptions(); co.max_iterations = 1; co.normal_deviation_weight = 2.0
        po = xatlas.PackOptions(); po.texels_per_unit = density; po.padding = pad; po.bilinear = True; po.blockAlign = True; po.resolution = 0
        at.generate(co, po)
        if at.atlas_count == 1 and max(at.width, at.height) <= maxsize:
            break
        density *= 0.9 * min(1, maxsize / max(at.width, at.height)) if at.atlas_count == 1 else 0.7
    vm, J, uv = at.get_mesh(0)
    W, H = at.width, at.height
    return vm.astype(np.int64), J.astype(np.int64), (uv * [W, H]).astype(np.float32), (W + 7) // 8 * 8, (H + 7) // 8 * 8


def rasterize(P, N, I, uv, W, H):
    return raster(SimpleNamespace(P=P, N=N, I=I, uv=uv), W, H)


@nb.njit(cache=True)
def _raster(uv, I, W, H, tid, bary, dist):
    for t in range(I.shape[0]):
        a, b, c = uv[I[t, 0]], uv[I[t, 1]], uv[I[t, 2]]
        x0 = max(0, int(math.floor(min(a[0], b[0], c[0]) - 1))); x1 = min(W - 1, int(math.ceil(max(a[0], b[0], c[0]) + 1)))
        y0 = max(0, int(math.floor(min(a[1], b[1], c[1]) - 1))); y1 = min(H - 1, int(math.ceil(max(a[1], b[1], c[1]) + 1)))
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12: continue
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px, py = x + 0.5, y + 0.5
                w0 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den
                w1 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den
                w2 = 1 - w0 - w1
                d = 0.0
                if w0 < 0 or w1 < 0 or w2 < 0:
                    # nearest point on the triangle
                    best = 1e9; q0 = q1 = q2 = 0.0
                    for e in range(3):
                        p = a if e == 0 else b if e == 1 else c; q = b if e == 0 else c if e == 1 else a
                        ex, ey = q[0] - p[0], q[1] - p[1]; l2 = ex * ex + ey * ey
                        s = 0.0 if l2 < 1e-12 else min(1.0, max(0.0, ((px - p[0]) * ex + (py - p[1]) * ey) / l2))
                        dx, dy = p[0] + ex * s - px, p[1] + ey * s - py; dd = math.sqrt(dx * dx + dy * dy)
                        if dd < best:
                            best = dd
                            if e == 0: q0, q1, q2 = 1 - s, s, 0.0
                            elif e == 1: q0, q1, q2 = 0.0, 1 - s, s
                            else: q0, q1, q2 = s, 0.0, 1 - s
                    if best > 0.75: continue
                    d = best; w0, w1, w2 = q0, q1, q2
                if d < dist[y, x]:
                    dist[y, x] = d; tid[y, x] = t; bary[y, x, 0] = w0; bary[y, x, 1] = w1; bary[y, x, 2] = w2

def raster(g, W, H):
    tid = np.full((H, W), -1, np.int32); bary = np.zeros((H, W, 3), np.float32); dist = np.full((H, W), 1e9, np.float32)
    uv = g.uv.astype(np.float64); _raster(uv, g.I.astype(np.int64), W, H, tid, bary, dist)
    ys, xs = np.nonzero(tid >= 0); t = tid[ys, xs]; w = bary[ys, xs][:, :, None]; tri = g.I[t]
    P = (g.P[tri] * w).sum(1); N = (g.N[tri] * w).sum(1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    A, B, C = g.P[g.I[:, 0]], g.P[g.I[:, 1]], g.P[g.I[:, 2]]
    ua, ub, uc = uv[g.I[:, 0]], uv[g.I[:, 1]], uv[g.I[:, 2]]
    e1, e2 = B - A, C - A; d1, d2 = ub - ua, uc - ua; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det[np.abs(det) < 1e-12] = 1e-12
    Tu = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / det[:, None]; Tv = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / det[:, None]
    fn = np.cross(e1, e2); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    edge = dist[ys, xs] > 0
    # samples on a chart border move a little inside so that they do not sit in the neighbouring wall
    cen = ((A + B + C) / 3)[t]; inward = cen - P; il = np.linalg.norm(inward, axis=1, keepdims=True)
    step = np.minimum(il, 0.35 * np.linalg.norm(Tu[t], axis=1, keepdims=True))
    P = np.where(edge[:, None], P + inward / np.maximum(il, 1e-9) * step, P)
    return dict(ys=ys, xs=xs, t=t, P=P, N=N, fn=fn[t], Tu=Tu[t], Tv=Tv[t], edge=edge, W=W, H=H)

def fill(img, mask):
    """Extend valid texels outward over the whole image."""
    if mask.all() or not mask.any(): return img
    i = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[i[0], i[1]]

def pushpull(img, mask):
    """Smooth fill of holes (pull-push)."""
    m = mask.astype(np.float32); a = img * (m[..., None] if img.ndim == 3 else m)
    pyr = [(a, m)]
    while min(m.shape) > 2:
        h, w = (m.shape[0] // 2) * 2, (m.shape[1] // 2) * 2
        a2 = a[:h, :w]; m2 = m[:h, :w]
        a = a2[0::2, 0::2] + a2[1::2, 0::2] + a2[0::2, 1::2] + a2[1::2, 1::2]; m = m2[0::2, 0::2] + m2[1::2, 0::2] + m2[0::2, 1::2] + m2[1::2, 1::2]
        pyr.append((a, m))
    a, m = pyr[-1]; cur = a / np.maximum(m, 1e-6)[..., None] if a.ndim == 3 else a / np.maximum(m, 1e-6)
    if (m <= 0).any() and m.sum() > 0: cur = np.where((m > 0)[..., None] if a.ndim == 3 else m > 0, cur, a.sum((0, 1)) / m.sum())
    for a, m in pyr[-2::-1]:
        up = np.repeat(np.repeat(cur, 2, 0), 2, 1)
        if up.shape[:2] != a.shape[:2]: up = np.pad(up, ((0, a.shape[0] - up.shape[0]), (0, a.shape[1] - up.shape[1])) + ((0, 0),) * (a.ndim - 2), mode='edge')
        k = np.minimum(m, 1); val = a / (np.maximum(m, 1e-6)[..., None] if a.ndim == 3 else np.maximum(m, 1e-6))
        kk = k[..., None] if a.ndim == 3 else k
        cur = val * kk + up * (1 - kk)
    return cur


def neighbours(P, N, texel, k=32):
    """Nearest texels on the same surface in world space, so that filtering crosses chart seams."""
    from scipy.spatial import cKDTree
    s = float(np.median(texel)) * 4
    F = np.c_[P, N * s]; k = min(k, len(P))
    d, j = cKDTree(F).query(F, k=k, workers=-1)
    return j.reshape(len(P), k).astype(np.int32)

@nb.njit(parallel=True, cache=True)
def _wfilter(V, P, N, J, R, out):
    for i in nb.prange(V.shape[0]):
        r = R[i]; acc = np.zeros(V.shape[1]); wsum = 0.0
        for q in range(J.shape[1]):
            j = J[i, q]
            dx = P[j, 0] - P[i, 0]; dy = P[j, 1] - P[i, 1]; dz = P[j, 2] - P[i, 2]
            c = N[i, 0] * N[j, 0] + N[i, 1] * N[j, 1] + N[i, 2] * N[j, 2]
            if c < 0.8: continue
            off = abs(dx * N[i, 0] + dy * N[i, 1] + dz * N[i, 2])
            if off > r * 0.5: continue
            w = math.exp(-(dx * dx + dy * dy + dz * dz) / (r * r))
            for a in range(V.shape[1]): acc[a] += V[j, a] * w
            wsum += w
        for a in range(V.shape[1]): out[i, a] = acc[a] / wsum if wsum > 0 else V[i, a]

@nb.njit(parallel=True, cache=True)
def _despeckle(V, J, k, out):
    n = J.shape[1]; L = np.empty(n)
    for i in nb.prange(V.shape[0]):
        for q in range(n):
            j = J[i, q]; L[q] = V[j, 0] * 0.3 + V[j, 1] * 0.6 + V[j, 2] * 0.1
        l0 = L[0]; L.sort(); lim = max(L[n // 2] * k, L[(n * 3) // 4] * 1.5) + 1e-4
        f = lim / l0 if l0 > lim else 1.0
        for a in range(3): out[i, a] = V[i, a] * f

@nb.njit(parallel=True, cache=True)
def _demote(V, G, J, k, out):
    # lifts lone dark texels where occlusion is even, which no real shadow explains
    n = J.shape[1]; L = np.empty(n); A = np.empty(n)
    for i in nb.prange(V.shape[0]):
        for q in range(n):
            j = J[i, q]; L[q] = V[j, 0] * 0.3 + V[j, 1] * 0.6 + V[j, 2] * 0.1; A[q] = G[j]
        l0 = L[0]; g0 = A[0]; L.sort(); A.sort()
        f = 1.0
        if A[n // 4] > A[n // 2] - 0.04 and g0 > A[n // 2] - 0.06 and L[n // 4] > L[n // 2] * 0.8:
            lim = L[n // 2] * k
            if l0 < lim and l0 > 1e-8: f = lim / l0
        for a in range(3): out[i, a] = V[i, a] * f

def wfilter(V, P, N, J, R):
    V = np.ascontiguousarray(V, np.float32); out = np.empty_like(V)
    _wfilter(V, P, N, J, np.asarray(R, np.float32), out); return out
def despeckle(V, J, k=3.0):
    V = np.ascontiguousarray(V, np.float32); out = np.empty_like(V); _despeckle(V, J, float(k), out); return out


def light_points(P, N, cell, maxn=60000, pull=None):
    """Cluster vertices into light samples by position and facing. -> (points, normals, assign[n,2], weight[n])."""
    from scipy.spatial import cKDTree
    P, N = np.asarray(P, np.float64), np.asarray(N, np.float64)
    while True:
        ax = np.abs(N).argmax(1); face = ax * 2 + (N[np.arange(len(N)), ax] > 0)
        key = np.c_[np.floor(P / cell + 0.5).astype(np.int64), face]
        _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel()
        if len(cnt) <= maxn:
            break
        cell *= 1.25
    k = len(cnt); sp = np.zeros((k, 3)); sn = np.zeros((k, 3)); np.add.at(sp, inv, P); np.add.at(sn, inv, N)
    sp /= cnt[:, None]; sn /= np.maximum(np.linalg.norm(sn, axis=1, keepdims=True), 1e-9)
    # snap each sample onto its most central member so that it lies on the surface
    d = np.linalg.norm(P - sp[inv], axis=1) - 0.2 * cell * (N * sn[inv]).sum(1)
    o = np.lexsort((d, inv)); first = o[np.r_[0, np.nonzero(np.diff(inv[o]))[0] + 1]]
    sp = P[first]
    at = sp if pull is None else sp + pull[first]
    if k < 4:
        return at, sn, np.c_[inv, inv, inv].astype(np.int32), np.tile([1., 0, 0], (len(P), 1)), cell
    F = np.c_[sp, sn * cell * 0.8]
    _, nb = cKDTree(F).query(np.c_[P, N * cell * 0.8], k=min(8, k), workers=-1)
    nb = nb.reshape(len(P), -1)
    off = sp[nb] - P[:, None]
    dd = np.linalg.norm(off, axis=2)
    w = 1 / (dd + cell * 0.25) ** 2
    # thin parts (window bars, frames, shelves) have samples on both sides: never borrow across them
    agree = (sn[nb] * N[:, None]).sum(2)
    w *= np.clip((agree - 0.2) / 0.8, 0, 1) ** 2
    w *= np.exp(-(np.abs((off * N[:, None]).sum(2)) / (cell * 0.5)) ** 2)
    none = w.max(1) < 1e-6
    nb[none, 0] = inv[none]; w[none] = 0; w[none, 0] = 1
    o = np.argsort(-w, 1)[:, :3]
    nb, w = np.take_along_axis(nb, o, 1), np.take_along_axis(w, o, 1)
    w /= w.sum(1, keepdims=True)
    return at, sn, nb.astype(np.int32), w, cell


def fix_invalid(P, N, o, bad):
    """Replace samples buried in geometry with their nearest valid neighbours."""
    from scipy.spatial import cKDTree
    if not bad.any() or bad.all():
        return o
    good = np.nonzero(~bad)[0]; F = np.c_[P, N * 0.3]
    d, j = cKDTree(F[good]).query(F[bad], k=min(4, len(good)), workers=-1)
    j, d = np.asarray(j).reshape(bad.sum(), -1), np.asarray(d).reshape(bad.sum(), -1)
    w = 1 / (d + 0.02); w /= w.sum(1, keepdims=True)
    o = o.copy(); o[bad] = (o[good[j]] * w[..., None]).sum(1)
    return o


def smooth_pts(P, N, V, r, k=8):
    from scipy.spatial import cKDTree
    if len(P) < 4:
        return V
    F = np.c_[P, N * r]; d, j = cKDTree(F).query(F, k=min(k, len(P)), workers=-1)
    w = np.exp(-(d / r) ** 2) * np.clip((N[j] * N[:, None]).sum(2), 0, 1) ** 2 + 1e-6; w /= w.sum(1, keepdims=True)
    return (V[j] * w[..., None]).sum(1).astype(np.float32)


@nb.njit(parallel=True, cache=True)
def _gfilter(V, G, P, N, J, R, gs, ls, w0, out):
    for i in nb.prange(out.shape[0]):
        r = R[i]; acc = np.zeros(V.shape[1]); wsum = 0.0
        l0 = V[i, 0] * 0.3 + V[i, 1] * 0.6 + V[i, 2] * 0.1
        for q in range(J.shape[1]):
            j = J[i, q]
            c = N[i, 0] * N[j, 0] + N[i, 1] * N[j, 1] + N[i, 2] * N[j, 2]
            if c < 0.8: continue
            dx = P[j, 0] - P[i, 0]; dy = P[j, 1] - P[i, 1]; dz = P[j, 2] - P[i, 2]
            off = abs(dx * N[i, 0] + dy * N[i, 1] + dz * N[i, 2])
            if off > r * 0.3 + 0.01: continue
            dg = (G[i] - G[j]) / gs
            l1 = V[j, 0] * 0.3 + V[j, 1] * 0.6 + V[j, 2] * 0.1
            dl = (l0 - l1) / (ls * (0.5 * (l0 + l1)) + 1e-6)
            w = math.exp(-(dx * dx + dy * dy + dz * dz) / (r * r) - dg * dg - dl * dl) * (w0 if q == 0 else 1.0) + 1e-9
            for a in range(V.shape[1]): acc[a] += V[j, a] * w
            wsum += w
        for a in range(V.shape[1]): out[i, a] = acc[a] / wsum if wsum > 0 else V[i, a]


def smooth_indirect(V, guide, P, N, tx, strength=1.0):
    """Edge-aware smoothing of indirect light in world space. Wider passes read from thinned copies of the
    samples, so the cost stays flat; occlusion and strong contrast hold the blur back."""
    from scipy.spatial import cKDTree
    V = np.ascontiguousarray(V, np.float32); G = np.ascontiguousarray(guide, np.float32)
    P = np.ascontiguousarray(P, np.float32); N = np.ascontiguousarray(N, np.float32); tx = np.asarray(tx, np.float32)
    med = float(np.median(tx))
    J = neighbours(P, N, tx, 24)
    V = despeckle(V, J, 3.0)
    if J.shape[1] >= 12:
        o1 = np.empty_like(V); _demote(V, G, J, 0.8, o1); V = o1
    out = np.empty_like(V)
    _gfilter(V, G, P, N, J, tx * 2.2, 0.3, 1.5, 1.0, out); V = out.copy()
    if strength <= 0:
        return V
    ax = np.abs(N).argmax(1); face = ax * 2 + (N[np.arange(len(N)), ax] > 0)
    for scale, gs, ls in ((4.0, 0.25, 0.8), (8.0, 0.2, 0.5)):
        cell = med * scale * 0.5 * strength
        _, inv = np.unique(np.c_[np.floor(P / cell).astype(np.int64), face], axis=0, return_inverse=True); inv = inv.ravel()
        cnt = np.bincount(inv).astype(np.float64)
        avg = lambda a: np.stack([np.bincount(inv, a[:, c]) / cnt for c in range(a.shape[1])], 1).astype(np.float32)
        cP, cN, cV, cG = avg(P), avg(N), avg(V), avg(G[:, None])[:, 0]
        cN /= np.maximum(np.linalg.norm(cN, axis=1, keepdims=True), 1e-6)
        s = cell * 3
        _, K = cKDTree(np.c_[cP, cN * s]).query(np.c_[P, N * s], k=min(16, len(cP)), workers=-1)
        K = K.reshape(len(P), -1) + len(P)
        allV, allG, allP, allN = np.r_[V, cV], np.r_[G, cG], np.r_[P, cP], np.r_[N, cN]
        K = np.c_[np.arange(len(P)), K].astype(np.int32)
        o2 = np.empty_like(allV[:len(P)])
        _gfilter(allV, allG, allP, allN, K, np.maximum(tx * scale * strength, cell).astype(np.float32), gs, ls, 0.5, o2)
        V = o2
    return V
