"""UV unwrapping, atlas rasterisation and filtering."""
import numpy as np, math
import numba as nb
from scipy import ndimage


def unwrap(P, N, I, res=1024, pad=4, density=None, maxsize=None, weight=None, iters=1):
    """Unique UVs in one atlas. Returns (vmap, I, uv in texels, W, H).
    With `density` (texels per metre) the atlas takes the size it needs up to maxsize; otherwise it fills res x res."""
    import xatlas
    P = np.asarray(P, np.float32); I = np.asarray(I, np.uint32); N = np.asarray(N, np.float32)
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
    area = float((0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)).sum())
    at = xatlas.Atlas(); at.add_mesh(P, I, N)
    co = xatlas.ChartOptions(); co.max_iterations = iters; co.normal_deviation_weight = 2.0
    po = xatlas.PackOptions(); po.padding = pad; po.bilinear = True; po.bruteForce = False
    if density is None:
        po.resolution = res; po.texels_per_unit = 0
        at.generate(co, po)
        if at.atlas_count > 1:
            po.texels_per_unit = at.texels_per_unit * 0.7 / math.sqrt(at.atlas_count); po.resolution = 0; at.pack_charts(po)
        vm, J, uv = at.get_mesh(0)
        k = res / max(at.width, at.height)
        return vm.astype(np.int64), J.astype(np.int64), (uv * [at.width * k, at.height * k]).astype(np.float32), res, res
    maxsize = maxsize or 2048; po.blockAlign = True
    est = area * density ** 2 / 0.6
    if est > maxsize ** 2: density *= math.sqrt(maxsize ** 2 / est)
    for attempt in range(5):
        po.texels_per_unit = density; po.resolution = 0
        if attempt == 0: at.generate(co, po)
        else: at.pack_charts(po)
        if at.atlas_count == 1 and max(at.width, at.height) <= maxsize: break
        density *= 0.85 * min(1, maxsize / max(at.width, at.height)) if at.atlas_count == 1 else 0.7
    vm, J, uv = at.get_mesh(0); W, H = at.width, at.height
    return vm.astype(np.int64), J.astype(np.int64), (uv * [W, H]).astype(np.float32), (W + 7) // 8 * 8, (H + 7) // 8 * 8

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

def raster(P, N, I, uv, W, H, inset=0.35):
    """Texel samples of a mesh whose uv is in texels."""
    P = np.asarray(P, np.float64); N = np.asarray(N, np.float64); I = np.asarray(I, np.int64); uv = np.asarray(uv, np.float64)
    tid = np.full((H, W), -1, np.int32); bary = np.zeros((H, W, 3), np.float32); dist = np.full((H, W), 1e9, np.float32)
    _raster(uv, I, W, H, tid, bary, dist)
    ys, xs = np.nonzero(tid >= 0); t = tid[ys, xs]; w = bary[ys, xs].astype(np.float64); tri = I[t]
    def at(V):
        V = np.asarray(V); g = V[tri]
        return (g * (w[..., None] if g.ndim == 3 else w)).sum(1)
    S = at(P); Nn = at(N); Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
    A, B, C = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
    ua, ub, uc = uv[I[:, 0]], uv[I[:, 1]], uv[I[:, 2]]
    e1, e2 = B - A, C - A; d1, d2 = ub - ua, uc - ua; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det[np.abs(det) < 1e-12] = 1e-12
    Tu = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / det[:, None]; Tv = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / det[:, None]
    fn = np.cross(e1, e2); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    edge = dist[ys, xs] > 0
    cen = ((A + B + C) / 3)[t]; inward = cen - S; il = np.linalg.norm(inward, axis=1, keepdims=True)
    step = np.minimum(il, inset * np.linalg.norm(Tu[t], axis=1, keepdims=True))
    S = np.where(edge[:, None], S + inward / np.maximum(il, 1e-9) * step, S)
    def img(v, fillv=0.0):
        v = np.asarray(v, np.float32); a = np.full((H, W) + v.shape[1:], fillv, np.float32); a[ys, xs] = v; return a
    return dict(ys=ys, xs=xs, t=t, w=w, tri=tri, P=S, N=Nn, fn=fn[t], Tu=Tu[t], Tv=Tv[t], edge=edge, W=W, H=H, at=at, img=img, mask=tid >= 0)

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


def creases(P, I, angle=25.0):
    """Sharp edges of a mesh. Returns (segments (k,2,3), strength (k,), convex (k,) bool)."""
    P = np.asarray(P, np.float64); I = np.asarray(I, np.int64)
    q = np.round(P / 2e-5).astype(np.int64); _, first, wid = np.unique(q, axis=0, return_index=True, return_inverse=True); wid = wid.ravel()
    W = wid[I]; V = P[first]
    fn = np.cross(V[W[:, 1]] - V[W[:, 0]], V[W[:, 2]] - V[W[:, 0]]); l = np.linalg.norm(fn, axis=1)
    ok = l > 1e-12; W, fn = W[ok], fn[ok] / l[ok, None]
    e = np.concatenate([W[:, [0, 1]], W[:, [1, 2]], W[:, [2, 0]]]); opp = np.concatenate([W[:, 2], W[:, 0], W[:, 1]]); t = np.tile(np.arange(len(W)), 3)
    es = np.sort(e, 1); key = es[:, 0] * (len(V) + 1) + es[:, 1]
    o = np.argsort(key, kind='stable'); ks = key[o]
    same = np.nonzero(ks[1:] == ks[:-1])[0]
    a, b = o[same], o[same + 1]
    c = (fn[t[a]] * fn[t[b]]).sum(1)
    sel = c < math.cos(math.radians(angle))
    a, b, c = a[sel], b[sel], c[sel]
    side = ((V[opp[b]] - V[e[a, 0]]) * fn[t[a]]).sum(1)
    seg = V[e[a]]
    ang = np.arccos(np.clip(c, -1, 1))
    return seg, np.clip(ang / (math.pi / 2), 0, 1.2), side < 0


def edge_field(P, seg, strength, radius):
    """1 on an edge falling to 0 at `radius` metres."""
    from scipy.spatial import cKDTree
    out = np.zeros(len(P), np.float32)
    if not len(seg) or not len(P): return out
    L = np.linalg.norm(seg[:, 1] - seg[:, 0], axis=1)
    step = radius / 4
    n = np.maximum(1, np.ceil(L / step).astype(int))
    if n.sum() > 2e6: n = np.maximum(1, (n * (2e6 / n.sum())).astype(int))
    idx = np.repeat(np.arange(len(seg)), n + 1)
    start = np.repeat(np.cumsum(n + 1) - (n + 1), n + 1)
    f = (np.arange(len(idx)) - start) / n[idx]
    pts = seg[idx, 0] + (seg[idx, 1] - seg[idx, 0]) * f[:, None]
    d, j = cKDTree(pts).query(P, k=1, distance_upper_bound=radius, workers=-1)
    hit = np.isfinite(d)
    x = 1 - d[hit] / radius
    out[hit] = (x * x * (3 - 2 * x)) * np.minimum(1, strength[idx[j[hit]]] * 1.3)
    return out


def light_points(P, N, cell, maxn=4000):
    """Cluster vertices into light samples by position and facing. -> (sp, sn, assign[nv,2], w[nv])."""
    from scipy.spatial import cKDTree
    P, N = np.asarray(P, np.float64), np.asarray(N, np.float64)
    nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
    while True:
        ax = np.abs(N).argmax(1); face = ax * 2 + (N[np.arange(len(N)), ax] > 0)
        key = np.c_[np.floor(P / cell + 0.5).astype(np.int64), face]; _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel()
        if len(cnt) <= maxn: break
        cell *= 1.25
    k = len(cnt); sp = np.zeros((k, 3)); sn = np.zeros((k, 3)); np.add.at(sp, inv, P); np.add.at(sn, inv, N)
    sp /= cnt[:, None]; sn = nrm(sn)
    d = np.linalg.norm(P - sp[inv], axis=1) - 0.2 * cell * (N * sn[inv]).sum(1)
    o = np.lexsort((d, inv)); first = o[np.r_[0, np.nonzero(np.diff(inv[o]))[0] + 1]]
    sp = P[first]
    if k == 1: return sp, sn, np.zeros((len(P), 2), np.int32), np.zeros(len(P))
    F = np.c_[sp, sn * cell * 0.8]; dd, nb = cKDTree(F).query(np.c_[P, N * cell * 0.8], k=min(4, k), workers=-1)
    nb = nb.reshape(len(P), -1); a = inv; b = np.where(nb[:, 0] == a, nb[:, 1], nb[:, 0])
    da = np.linalg.norm(P - sp[a], axis=1) + 1e-4; db = np.linalg.norm(P - sp[b], axis=1) + 1e-4
    ok = ((sn[a] * sn[b]).sum(1) > 0.5) & (db < cell * 1.5)
    return sp, sn, np.c_[a, b].astype(np.int32), np.where(ok, np.clip(da / (da + db), 0, 0.5), 0)


def tessellate(P, attrs, I, maxlen, limit=400000):
    """Split long edges so that vertex lighting has somewhere to live. attrs: list of per-vertex arrays."""
    P = np.asarray(P, np.float64); attrs = [np.asarray(a, np.float64) for a in attrs]; I = np.asarray(I, np.int64)
    for _ in range(10):
        a, b, c = I[:, 0], I[:, 1], I[:, 2]
        l = np.stack([np.linalg.norm(P[a] - P[b], axis=1), np.linalg.norm(P[b] - P[c], axis=1), np.linalg.norm(P[c] - P[a], axis=1)], 1)
        big = l.max(1) > maxlen
        if not big.any() or len(I) > limit: break
        k = l.argmax(1); J = I[big]; kk = k[big]; r = np.arange(len(J))
        i0, i1, i2 = J[r, kk], J[r, (kk + 1) % 3], J[r, (kk + 2) % 3]
        e = np.sort(np.stack([i0, i1], 1), 1); ue, inv = np.unique(e, axis=0, return_inverse=True); mid = len(P) + inv.ravel()
        P = np.vstack([P, P[ue].mean(1)]); attrs = [np.concatenate([v, v[ue].mean(1)]) for v in attrs]
        I = np.vstack([I[~big], np.stack([i0, mid, i2], 1), np.stack([mid, i1, i2], 1)])
    return P, attrs, I


@nb.njit(cache=True)
def _strips(P, I, maxlen, out_e, out_t, out_I, fill):
    """Each triangle is cut into strips across its long edges. New vertices are (edge a, edge b, t)."""
    nv = len(P); nt = 0
    for f in range(len(I)):
        L = np.empty(3)
        for k in range(3):
            a, b = I[f, k], I[f, (k + 1) % 3]
            L[k] = math.sqrt((P[a, 0] - P[b, 0]) ** 2 + (P[a, 1] - P[b, 1]) ** 2 + (P[a, 2] - P[b, 2]) ** 2)
        # apex opposite the shortest edge
        k = 0
        if L[1] < L[k]: k = 1
        if L[2] < L[k]: k = 2
        a, b, c = I[f, k], I[f, (k + 1) % 3], I[f, (k + 2) % 3]   # a-b short, c apex
        n = min(200, int(math.ceil(max(L[(k + 1) % 3], L[(k + 2) % 3]) / maxlen - 1e-3)))
        m = int(math.ceil(L[k] / maxlen - 1e-6))
        if n <= 1:
            if fill: out_I[nt, 0] = I[f, 0]; out_I[nt, 1] = I[f, 1]; out_I[nt, 2] = I[f, 2]
            nt += 1; continue
        if m > 1 and n > 3 * m:
            # long but not thin: cut into strips now; the strips are refined on the next pass
            m = 1
        if m <= 1:
            pa, pb = a, b
            for i in range(1, n):
                qa, qb = nv, nv + 1; nv += 2
                if fill:
                    t = i / n
                    out_e[qa, 0] = a; out_e[qa, 1] = c; out_t[qa] = t; out_e[qb, 0] = b; out_e[qb, 1] = c; out_t[qb] = t
                    out_I[nt, 0] = pa; out_I[nt, 1] = pb; out_I[nt, 2] = qb
                    out_I[nt + 1, 0] = pa; out_I[nt + 1, 1] = qb; out_I[nt + 1, 2] = qa
                nt += 2; pa, pb = qa, qb
            if fill: out_I[nt, 0] = pa; out_I[nt, 1] = pb; out_I[nt, 2] = c
            nt += 1
        else:
            # broad triangle: barycentric grid of n x n
            n = max(m, int(round(math.sqrt(n * m * 1.0) * 1.1)))
            base = nv
            for i in range(n + 1):
                for j in range(n + 1 - i):
                    if fill:
                        out_e[nv, 0] = -1 - f; out_e[nv, 1] = 0; out_t[nv] = (i * 4096 + j) + 0.0
                        out_e[nv, 1] = n
                    nv += 1
            for i in range(n):
                r0 = base + i * (n + 1) - (i * (i - 1)) // 2; r1 = r0 + (n + 1 - i)
                for j in range(n - i):
                    if fill: out_I[nt, 0] = r0 + j; out_I[nt, 1] = r0 + j + 1; out_I[nt, 2] = r1 + j
                    nt += 1
                    if j < n - i - 1:
                        if fill: out_I[nt, 0] = r0 + j + 1; out_I[nt, 1] = r1 + j + 1; out_I[nt, 2] = r1 + j
                        nt += 1
    return nv, nt


def tessellate_strips(P, attrs, I, maxlen, passes=3):
    """Subdivide so that no edge is much longer than maxlen. Slivers become strips; cost grows linearly with length."""
    P = np.asarray(P, np.float64); I = np.asarray(I, np.int64)
    z = np.zeros((1, 2), np.int64); nv, nt = _strips(P, I, maxlen, z, np.zeros(1), np.zeros((1, 3), np.int64), False)
    if nv == len(P): return P, [np.asarray(a, np.float64) for a in attrs], I
    E = np.zeros((nv, 2), np.int64); t = np.zeros(nv); J = np.zeros((nt, 3), np.int64); _strips(P, I, maxlen, E, t, J, True)
    E, t = E[len(P):], t[len(P):]
    src = np.zeros((len(t), 3), np.int64); w = np.zeros((len(t), 3))
    g = E[:, 0] < 0
    src[~g, 0], src[~g, 1], src[~g, 2] = E[~g, 0], E[~g, 1], E[~g, 1]; w[~g, 0] = 1 - t[~g]; w[~g, 1] = t[~g]
    if g.any():
        f = -1 - E[g, 0]; n = E[g, 1]; i = (t[g] // 4096); j = t[g] % 4096
        src[g] = I[f]; w[g] = np.c_[1 - (i + j) / n, j / n, i / n]
    ext = lambda A_: np.concatenate([A_, (A_[src] * w.reshape(w.shape + (1,) * (A_.ndim - 1))).sum(1)])
    P2 = ext(P); A2 = [ext(np.asarray(a, np.float64)) for a in attrs]
    key = np.round(np.hstack([P2 * 1e4] + [a[:, :3] * 1e3 for a in A2[:2]]), 0).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    P2, A2, J = P2[first], [a[first] for a in A2], inv.ravel()[J]
    return tessellate_strips(P2, A2, J, maxlen, passes - 1) if passes > 1 else (P2, A2, J)
