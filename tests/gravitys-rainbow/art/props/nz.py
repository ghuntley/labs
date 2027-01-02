# Fast 3D noise over point lists, for painting textures in object space.
import numpy as np, numba as nb, math

@nb.njit(cache=True, inline='always', fastmath=True)
def _h(i, j, k, s):
    h = (i * 374761393 + j * 668265263 + k * 1442695041 + s * 1013904223) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    h ^= h >> 16
    return h

@nb.njit(cache=True, inline='always', fastmath=True)
def _g(i, j, k, s, x, y, z):
    h = _h(i, j, k, s) & 15
    u = x if h < 8 else y
    v = y if h < 4 else (x if (h == 12 or h == 14) else z)
    return (u if (h & 1) == 0 else -u) + (v if (h & 2) == 0 else -v)

@nb.njit(cache=True, inline='always', fastmath=True)
def _perlin(x, y, z, s):
    fx, fy, fz = math.floor(x), math.floor(y), math.floor(z)
    i, j, k = int(fx), int(fy), int(fz)
    x -= fx; y -= fy; z -= fz
    u = x * x * x * (x * (x * 6 - 15) + 10); v = y * y * y * (y * (y * 6 - 15) + 10); w = z * z * z * (z * (z * 6 - 15) + 10)
    a = _g(i, j, k, s, x, y, z); b = _g(i + 1, j, k, s, x - 1, y, z); a += (b - a) * u
    c = _g(i, j + 1, k, s, x, y - 1, z); d = _g(i + 1, j + 1, k, s, x - 1, y - 1, z); c += (d - c) * u
    a += (c - a) * v
    e = _g(i, j, k + 1, s, x, y, z - 1); f = _g(i + 1, j, k + 1, s, x - 1, y, z - 1); e += (f - e) * u
    c = _g(i, j + 1, k + 1, s, x, y - 1, z - 1); d = _g(i + 1, j + 1, k + 1, s, x - 1, y - 1, z - 1); c += (d - c) * u
    e += (c - e) * v
    return a + (e - a) * w

@nb.njit(cache=True, parallel=True, fastmath=True)
def _fbm(P, oct, s, gain, mode, out):
    for n in nb.prange(P.shape[0]):
        x, y, z = P[n, 0], P[n, 1], P[n, 2]; acc = 0.0; amp = 1.0; tot = 0.0
        for o in range(oct):
            v = _perlin(x, y, z, s + o * 31)
            if mode == 1: v = 1 - abs(v) * 1.6
            elif mode == 2: v = abs(v)
            acc += v * amp; tot += amp; amp *= gain
            x, y, z = (0.8 * x - 0.6 * z) * 2.03 + 11.3, y * 2.03 + 5.1, (0.6 * x + 0.8 * z) * 2.03 + 3.7
        out[n] = acc / tot

@nb.njit(cache=True, parallel=True, fastmath=True)
def _worley(P, s, jit, out):
    for n in nb.prange(P.shape[0]):
        x, y, z = P[n, 0], P[n, 1], P[n, 2]
        i, j, k = int(math.floor(x)), int(math.floor(y)), int(math.floor(z))
        f1 = 9.0; f2 = 9.0; idv = 0.0
        for a in range(-1, 2):
            for b in range(-1, 2):
                for c in range(-1, 2):
                    h = _h(i + a, j + b, k + c, s)
                    px = i + a + 0.5 + ((h & 1023) / 1023.0 - 0.5) * jit
                    py = j + b + 0.5 + (((h >> 10) & 1023) / 1023.0 - 0.5) * jit
                    pz = k + c + 0.5 + (((h >> 20) & 1023) / 1023.0 - 0.5) * jit
                    d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2
                    if d < f1:
                        f2 = f1; f1 = d; idv = (_h(i + a, j + b, k + c, s + 77) & 65535) / 65535.0
                    elif d < f2: f2 = d
        out[n, 0] = math.sqrt(f1); out[n, 1] = math.sqrt(f2); out[n, 2] = idv

def _p(P, f):
    P = np.asarray(P, np.float64); return P.shape[:-1], np.ascontiguousarray((P * f).reshape(-1, 3))

def fbm(P, f=1.0, oct=4, seed=0, gain=0.5):
    """Fractal gradient noise, roughly 0..1 around 0.5."""
    sh, q = _p(P, f); o = np.empty(len(q)); _fbm(q, oct, int(seed), gain, 0, o)
    return np.clip(0.5 + o * (0.9 + 0.12 * oct), 0, 1).astype(np.float32).reshape(sh)
def ridge(P, f=1.0, oct=4, seed=0, gain=0.5):
    sh, q = _p(P, f); o = np.empty(len(q)); _fbm(q, oct, int(seed), gain, 1, o)
    return np.clip(o, 0, 1).astype(np.float32).reshape(sh)
def cells(P, f=1.0, seed=0, jit=1.0):
    """Worley: (f1, f2, id)."""
    sh, q = _p(P, f); o = np.empty((len(q), 3)); _worley(q, int(seed), float(jit), o)
    o = o.astype(np.float32).reshape(sh + (3,)); return o[..., 0], o[..., 1], o[..., 2]

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    a, b, t = np.asarray(a, np.float32), np.asarray(b, np.float32), np.asarray(t, np.float32)
    if t.ndim == 1 and (a.ndim == 2 or b.ndim == 2 or (a.ndim == 1 and len(a) == 3 and len(t) != 3) or (b.ndim == 1 and len(b) == 3 and len(t) != 3)): t = t[:, None]
    return a + (b - a) * t

@nb.njit(cache=True, parallel=True, fastmath=True)
def _sample(img, uv, wrap, out):
    H, W, C = img.shape
    for n in nb.prange(uv.shape[0]):
        u, v = uv[n, 0], uv[n, 1]
        if wrap:
            u -= math.floor(u); v -= math.floor(v)
            x = u * W - 0.5; y = v * H - 0.5
            x0 = int(math.floor(x)); y0 = int(math.floor(y)); fx = x - x0; fy = y - y0
            x1 = (x0 + 1) % W; y1 = (y0 + 1) % H; x0 = (x0 + W) % W; y0 = (y0 + H) % H
        else:
            x = min(max(u * W - 0.5, 0.0), W - 1.0); y = min(max(v * H - 0.5, 0.0), H - 1.0)
            x0 = int(x); y0 = int(y); fx = x - x0; fy = y - y0; x1 = min(x0 + 1, W - 1); y1 = min(y0 + 1, H - 1)
        for c in range(C):
            out[n, c] = (img[y0, x0, c] * (1 - fx) + img[y0, x1, c] * fx) * (1 - fy) + (img[y1, x0, c] * (1 - fx) + img[y1, x1, c] * fx) * fy

def sample(img, uv, wrap=True):
    """Bilinear lookup. img HxWxC, uv in 0..1 with v down."""
    one = img.ndim == 2
    im = np.ascontiguousarray(img[..., None] if one else img, np.float32)
    uv = np.ascontiguousarray(uv, np.float32).reshape(-1, 2); o = np.empty((len(uv), im.shape[2]), np.float32)
    _sample(im, uv, wrap, o); return o[:, 0] if one else o

@nb.njit(cache=True)
def raster(uv, I, W, H):
    tid = np.full((H, W), -1, np.int32); bary = np.zeros((H, W, 3), np.float32); dist = np.full((H, W), 1e9, np.float32)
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
                w2 = 1 - w0 - w1; d = 0.0
                if w0 < 0 or w1 < 0 or w2 < 0:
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
                    if best > 1.0: continue
                    d = best; w0, w1, w2 = q0, q1, q2
                if d < dist[y, x]:
                    dist[y, x] = d; tid[y, x] = t; bary[y, x, 0] = w0; bary[y, x, 1] = w1; bary[y, x, 2] = w2
    return tid, bary, dist

@nb.njit(cache=True, parallel=True)
def bump(h, grp, Tu, Tv, out):
    """Height in metres -> slope along u and v, ignoring neighbours of another chart."""
    H, W = h.shape
    for y in nb.prange(H):
        for x in range(W):
            g = grp[y, x]
            if g < 0: continue
            l = x > 0 and grp[y, x - 1] == g; r = x < W - 1 and grp[y, x + 1] == g
            t = y > 0 and grp[y - 1, x] == g; b = y < H - 1 and grp[y + 1, x] == g
            du = 0.0; dv = 0.0
            if l and r: du = (h[y, x + 1] - h[y, x - 1]) * 0.5
            elif r: du = h[y, x + 1] - h[y, x]
            elif l: du = h[y, x] - h[y, x - 1]
            if t and b: dv = (h[y + 1, x] - h[y - 1, x]) * 0.5
            elif b: dv = h[y + 1, x] - h[y, x]
            elif t: dv = h[y, x] - h[y - 1, x]
            out[y, x, 0] = du / Tu[y, x]; out[y, x, 1] = dv / Tv[y, x]
