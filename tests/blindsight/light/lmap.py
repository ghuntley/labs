# Lightmap unwrapping, rasterisation and filtering.
import numpy as np, math
import numba as nb
from scipy import ndimage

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

def raster(GP, GN, GI, uv, W, H):
    tid = np.full((H, W), -1, np.int32); bary = np.zeros((H, W, 3), np.float32); dist = np.full((H, W), 1e9, np.float32)
    uv = uv.astype(np.float64); _raster(uv, GI.astype(np.int64), W, H, tid, bary, dist)
    ys, xs = np.nonzero(tid >= 0); t = tid[ys, xs]; w = bary[ys, xs][:, :, None]; tri = GI[t]
    P = (GP[tri] * w).sum(1); N = (GN[tri] * w).sum(1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    A, B, C = GP[GI[:, 0]], GP[GI[:, 1]], GP[GI[:, 2]]
    ua, ub, uc = uv[GI[:, 0]], uv[GI[:, 1]], uv[GI[:, 2]]
    e1, e2 = B - A, C - A; d1, d2 = ub - ua, uc - ua; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det[np.abs(det) < 1e-12] = 1e-12
    Tu = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / det[:, None]; Tv = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / det[:, None]
    fn = np.cross(e1, e2); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    fn = fn[t]; fn = np.where((fn * N).sum(1, keepdims=True) < 0, -fn, fn)
    edge = dist[ys, xs] > 0
    # samples on a chart border move a little inside so that they do not sit in the neighbouring wall
    cen = ((A + B + C) / 3)[t]; inward = cen - P; il = np.linalg.norm(inward, axis=1, keepdims=True)
    step = np.minimum(il, 0.35 * np.linalg.norm(Tu[t], axis=1, keepdims=True))
    P = np.where(edge[:, None], P + inward / np.maximum(il, 1e-9) * step, P)
    return dict(ys=ys, xs=xs, t=t, P=P, N=N, fn=fn, Tu=Tu[t], Tv=Tv[t], edge=edge, W=W, H=H)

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


# ------------------------------------------------------------------ reflection probes
@nb.njit(parallel=True, cache=True)
def _prefilter(src, w, h, rough, n, out):
    """GGX-weighted average of an equirectangular image (u = atan2(z,x)/2pi+.5, v = acos(y)/pi)."""
    sh, sw = src.shape[0], src.shape[1]; a = rough * rough
    for y in nb.prange(h):
        th = (y + 0.5) / h * math.pi
        for x in range(w):
            ph = ((x + 0.5) / w - 0.5) * 2 * math.pi
            nx, ny, nz = math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph)
            if abs(ny) < 0.99: tx, ty, tz = nz, 0.0, -nx
            else: tx, ty, tz = 1.0, 0.0, 0.0
            l = math.sqrt(tx * tx + ty * ty + tz * tz); tx /= l; ty /= l; tz /= l
            bx, by, bz = ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx
            r = g = b = ws = 0.0
            for i in range(n):
                u1 = (i + 0.5) / n; u2 = (i * 0.61803398875) % 1.0
                ct = math.sqrt((1 - u1) / (1 + (a * a - 1) * u1)); st = math.sqrt(max(0.0, 1 - ct * ct)); p = 2 * math.pi * u2
                hx, hy = st * math.cos(p), st * math.sin(p)
                Hx, Hy, Hz = tx * hx + bx * hy + nx * ct, ty * hx + by * hy + ny * ct, tz * hx + bz * hy + nz * ct
                lx, ly, lz = 2 * ct * Hx - nx, 2 * ct * Hy - ny, 2 * ct * Hz - nz
                c = lx * nx + ly * ny + lz * nz
                if c <= 0: continue
                fx = (math.atan2(lz, lx) / (2 * math.pi) + 0.5) * sw - 0.5; fy = min(sh - 1.0, max(0.0, math.acos(min(1.0, max(-1.0, ly))) / math.pi * sh - 0.5))
                x0 = int(math.floor(fx)); y0 = int(fy); ax = fx - x0; ay = fy - y0; y1 = min(sh - 1, y0 + 1); x0 = (x0 + sw) % sw; x1 = (x0 + 1) % sw
                r += c * ((src[y0, x0, 0] * (1 - ax) + src[y0, x1, 0] * ax) * (1 - ay) + (src[y1, x0, 0] * (1 - ax) + src[y1, x1, 0] * ax) * ay)
                g += c * ((src[y0, x0, 1] * (1 - ax) + src[y0, x1, 1] * ax) * (1 - ay) + (src[y1, x0, 1] * (1 - ax) + src[y1, x1, 1] * ax) * ay)
                b += c * ((src[y0, x0, 2] * (1 - ax) + src[y0, x1, 2] * ax) * (1 - ay) + (src[y1, x0, 2] * (1 - ax) + src[y1, x1, 2] * ax) * ay)
                ws += c
            ws = max(ws, 1e-9); out[y, x, 0] = r / ws; out[y, x, 1] = g / ws; out[y, x, 2] = b / ws

PROBE_LEVELS = 5
def probe_layout(w):
    """Rects (x, y, w, h) of the roughness levels inside one band of w*1.5 x w/2."""
    h = w // 2; L = [(0, 0, w, h)]; y = 0
    for i in range(1, PROBE_LEVELS):
        lw = w >> i; L.append((w, y, lw, lw // 2)); y += lw // 2
    return L, w + w // 2, h

def prefilter(img):
    import cv2
    h, w = img.shape[:2]; L, W, H = probe_layout(w); band = np.zeros((H, W, 3), np.float32); band[:h, :w] = img
    src = img.astype(np.float32)
    for i in range(1, PROBE_LEVELS):
        x, y, lw, lh = L[i]
        sw = min(w, max(lw * 2, 64)); s = cv2.resize(src, (sw, sw // 2), interpolation=cv2.INTER_AREA)
        o = np.zeros((lh, lw, 3), np.float32); _prefilter(np.ascontiguousarray(s), lw, lh, i / (PROBE_LEVELS - 1) * 0.95, 192, o); band[y:y + lh, x:x + lw] = o
    return band
