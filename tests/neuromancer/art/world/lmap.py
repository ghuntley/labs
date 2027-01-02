# Lightmap unwrapping, rasterisation and filtering.
import numpy as np, math
import numba as nb
from scipy import ndimage
import baker

def unwrap(g, density, scale=None, maxsize=2048, pad=3):
    """Adds x['lm'] (texel coords). scale: per-vertex density multiplier. Returns (g, W, H)."""
    import xatlas
    P = g.P.astype(np.float32).copy()
    if scale is not None and 'isl' in g.x:
        # scale each island about its own centre and spread islands apart so they never merge
        isl = g.x['isl']; n = isl.max() + 1
        cen = np.zeros((n, 3)); cnt = np.bincount(isl, minlength=n)[:, None]; np.add.at(cen, isl, P); cen /= np.maximum(cnt, 1)
        sc = np.zeros(n); sc[isl] = scale
        P = ((P - cen[isl]) * sc[isl, None] + cen[isl] + np.c_[isl % 64, isl // 64 % 64, isl // 4096] * 0.0137).astype(np.float32)
    area = g.areas() * ((scale[g.I[:, 0]] ** 2) if scale is not None else 1)
    est = area.sum() * density ** 2 / 0.6
    if est > maxsize ** 2: density *= math.sqrt(maxsize ** 2 / est)
    for attempt in range(4):
        at = xatlas.Atlas(); at.add_mesh(P, g.I.astype(np.uint32), g.N.astype(np.float32))
        co = xatlas.ChartOptions(); co.max_iterations = 1; co.normal_deviation_weight = 2.0
        po = xatlas.PackOptions(); po.texels_per_unit = density; po.padding = pad; po.bilinear = True; po.blockAlign = True; po.resolution = 0
        at.generate(co, po)
        if at.atlas_count == 1 and max(at.width, at.height) <= maxsize: break
        density *= 0.85 * min(1, maxsize / max(at.width, at.height)) if at.atlas_count == 1 else 0.7
    vm, I, uv = at.get_mesh(0)
    W, H = at.width, at.height
    W2, H2 = (W + 7) // 8 * 8, (H + 7) // 8 * 8
    out = g.remap(vm, I.astype(np.int32)); out.x['lm'] = (uv * [W, H]).astype(np.float32)
    return out, W2, H2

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
    uv = g.x['lm'].astype(np.float64); _raster(uv, g.I.astype(np.int64), W, H, tid, bary, dist)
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
        l0 = L[0]; L.sort(); lim = L[n // 2] * k + 1e-4
        f = lim / l0 if l0 > lim else 1.0
        for a in range(3): out[i, a] = V[i, a] * f

def wfilter(V, P, N, J, R):
    V = np.ascontiguousarray(V, np.float32); out = np.empty_like(V)
    _wfilter(V, P, N, J, np.asarray(R, np.float32), out); return out
def despeckle(V, J, k=3.0):
    V = np.ascontiguousarray(V, np.float32); out = np.empty_like(V); _despeckle(V, J, float(k), out); return out
