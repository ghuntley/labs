"""Small software rasterisers for baking maps and tracing occlusion."""
import numpy as np
from numba import njit, prange
from common import fill, norm


@njit(cache=True)
def _raster(P, T, A, out, zb, W, H):
    C = A.shape[1]
    for t in range(T.shape[0]):
        i0, i1, i2 = T[t, 0], T[t, 1], T[t, 2]
        ax, ay, bx, by, cx, cy = P[i0, 0], P[i0, 1], P[i1, 0], P[i1, 1], P[i2, 0], P[i2, 1]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-12: continue
        x0 = max(int(np.floor(min(ax, bx, cx))) - 1, 0); x1 = min(int(np.ceil(max(ax, bx, cx))) + 1, W - 1)
        y0 = max(int(np.floor(min(ay, by, cy))) - 1, 0); y1 = min(int(np.ceil(max(ay, by, cy))) + 1, H - 1)
        for y in range(y0, y1 + 1):
            py = y + .5
            for x in range(x0, x1 + 1):
                px = x + .5
                w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den
                w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den
                w2 = 1 - w0 - w1
                if w0 < -1e-4 or w1 < -1e-4 or w2 < -1e-4: continue
                z = w0 * P[i0, 2] + w1 * P[i1, 2] + w2 * P[i2, 2]
                if z <= zb[y, x]: continue
                zb[y, x] = z
                for c in range(C): out[y, x, c] = w0 * A[i0, c] + w1 * A[i1, c] + w2 * A[i2, c]


def raster(P, T, A, W, H=None):
    """P: pixel x, y and depth (larger wins). Returns attributes and coverage."""
    H = H or W; A = np.asarray(A, np.float32)
    if A.ndim == 1: A = A[:, None]
    out = np.zeros((H, W, A.shape[1]), np.float32); zb = np.full((H, W), -1e30, np.float32)
    _raster(np.ascontiguousarray(P, np.float32), np.ascontiguousarray(T, np.int32), np.ascontiguousarray(A), out, zb, W, H)
    return out, zb > -1e29


def bake(uv, T, A, W, H=None, pad=True):
    """Rasterise per-vertex attributes into UV space (v down)."""
    H = H or W
    P = np.stack([uv[:, 0] * W, uv[:, 1] * H, np.zeros(len(uv))], 1)
    out, m = raster(P, T, A, W, H)
    return (fill(out, m) if pad else out), m


@njit(cache=True, parallel=True)
def _ao(P, N, occ, cell, lo, dirs, reach, bias):
    n = P.shape[0]; res = np.zeros(n, np.float32)
    sx, sy, sz = occ.shape
    for i in prange(n):
        tot = 0.; hit = 0.
        for d in range(dirs.shape[0]):
            dx, dy, dz = dirs[d, 0], dirs[d, 1], dirs[d, 2]
            c = N[i, 0] * dx + N[i, 1] * dy + N[i, 2] * dz
            if c <= 0.05: continue
            tot += c
            ox = P[i, 0] + N[i, 0] * bias; oy = P[i, 1] + N[i, 1] * bias; oz = P[i, 2] + N[i, 2] * bias
            s = cell
            while s < reach:
                gx = int((ox + dx * s - lo[0]) / cell); gy = int((oy + dy * s - lo[1]) / cell); gz = int((oz + dz * s - lo[2]) / cell)
                if gx < 0 or gy < 0 or gz < 0 or gx >= sx or gy >= sy or gz >= sz: break
                if occ[gx, gy, gz]:
                    hit += c * (1 - (s / reach) ** 2); break
                s += cell * (1 + s / reach * 3)
        res[i] = 1 - hit / max(tot, 1e-6)
    return res


@njit(cache=True)
def _vox(V, T, occ, cell, lo):
    for t in range(T.shape[0]):
        a, b, c = V[T[t, 0]], V[T[t, 1]], V[T[t, 2]]
        L = max(np.sqrt(((a - b) ** 2).sum()), np.sqrt(((b - c) ** 2).sum()), np.sqrt(((c - a) ** 2).sum()))
        n = max(1, int(L / cell * 1.5))
        for i in range(n + 1):
            for j in range(n + 1 - i):
                u = i / n; v = j / n; w = 1 - u - v
                gx = int((a[0] * u + b[0] * v + c[0] * w - lo[0]) / cell); gy = int((a[1] * u + b[1] * v + c[1] * w - lo[1]) / cell); gz = int((a[2] * u + b[2] * v + c[2] * w - lo[2]) / cell)
                occ[gx, gy, gz] = 1


def sphere_dirs(k=64):
    i = np.arange(k) + .5; ph = np.arccos(1 - 2 * i / k); th = np.pi * (1 + 5 ** .5) * i
    return np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1).astype(np.float32)


def occlusion(P, N, V, T, cell=.006, reach=.2, k=64, bias=None):
    """Ambient visibility of points P among the triangles (V, T)."""
    V = np.asarray(V, np.float32); lo = V.min(0) - cell * 3
    dim = np.ceil((V.max(0) + cell * 3 - lo) / cell).astype(int) + 1
    occ = np.zeros(dim, np.uint8); _vox(V, np.asarray(T, np.int32), occ, cell, lo)
    return _ao(np.asarray(P, np.float32), np.asarray(N, np.float32), occ, cell, lo, sphere_dirs(k), reach, bias or cell * 1.8)


def preview(V, T, N, path, views=((0, 0), (0.7, 0.1), (1.57, 0), (3.14, 0)), size=512, col=None, box=None):
    """Quick clay render for checking shapes."""
    from PIL import Image
    lo, hi = (V.min(0), V.max(0)) if box is None else map(np.array, box)
    c = (lo + hi) / 2; r = (hi - lo).max() * .55; tiles = []
    col = np.full((len(V), 3), .7) if col is None else col
    for yaw, pitch in views:
        cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
        R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]])
        q = (V - c) @ R.T; n = N @ R.T
        P = np.stack([(q[:, 0] / r * .5 + .5) * size, (.5 - q[:, 1] / r * .5) * size, q[:, 2]], 1)
        o, m = raster(P, T, np.concatenate([n, col], 1), size)
        nn = norm(o[..., :3]); L = norm([-.5, .6, .6])
        sh = .18 + .8 * np.maximum(nn @ L, 0) + .2 * np.maximum(nn @ norm([.8, 0, .3]), 0)
        img = o[..., 3:] * sh[..., None]; img[~m] = .12; tiles.append(img)
    Image.fromarray((np.clip(np.concatenate(tiles, 1), 0, 1) * 255).astype(np.uint8)).save(path)


def sample(img, uv):
    """Bilinear lookup, uv with v down."""
    H, W = img.shape[:2]; x = np.clip(uv[..., 0] * W - .5, 0, W - 1.001); y = np.clip(uv[..., 1] * H - .5, 0, H - 1.001)
    x0, y0 = x.astype(int), y.astype(int); fx, fy = x - x0, y - y0
    if img.ndim == 3: fx, fy = fx[..., None], fy[..., None]
    return (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy


def dense(V, T, n=6, extra=None):
    """Points spread over triangles, with any per-vertex extras carried along."""
    bc = np.array([(i / n, j / n, 1 - (i + j) / n) for i in range(n + 1) for j in range(n + 1 - i)])
    f = lambda A: np.einsum('kc,tcd->tkd', bc, A[T]).reshape(-1, A.shape[1])
    return (f(V),) + tuple(f(e) for e in (extra or []))


def look(V, T, N, UV, tex, path, views=((0, 0), (0.6, 0.05), (1.4, 0)), size=400, box=None, light=.6):
    """Quick textured render."""
    from PIL import Image
    lo, hi = (V.min(0), V.max(0)) if box is None else map(np.array, box)
    c = (lo + hi) / 2; r = (hi - lo).max() * .55; tiles = []
    for yaw, pitch in views:
        cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
        R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]])
        q = (V - c) @ R.T; n = N @ R.T
        P = np.stack([(q[:, 0] / r * .5 + .5) * size, (.5 - q[:, 1] / r * .5) * size, q[:, 2]], 1)
        o, m = raster(P, T, np.concatenate([n, UV], 1), size)
        nn = norm(o[..., :3]); col = sample(tex, o[..., 3:5])[..., :3]
        sh = (1 - light) + light * 1.3 * np.maximum(nn @ norm([-.5, .5, .7]), 0)
        img = col * sh[..., None]; img[~m] = .15; tiles.append(img)
    Image.fromarray((np.clip(np.concatenate(tiles, 1), 0, 1) * 255).astype(np.uint8)).save(path)


@njit(cache=True)
def _raster_a(P, T, UV, alpha, out, zb, W, H, cut):
    th, tw = alpha.shape
    for t in range(T.shape[0]):
        i0, i1, i2 = T[t, 0], T[t, 1], T[t, 2]
        ax, ay, bx, by, cx, cy = P[i0, 0], P[i0, 1], P[i1, 0], P[i1, 1], P[i2, 0], P[i2, 1]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-12: continue
        x0 = max(int(np.floor(min(ax, bx, cx))), 0); x1 = min(int(np.ceil(max(ax, bx, cx))), W - 1)
        y0 = max(int(np.floor(min(ay, by, cy))), 0); y1 = min(int(np.ceil(max(ay, by, cy))), H - 1)
        for y in range(y0, y1 + 1):
            py = y + .5
            for x in range(x0, x1 + 1):
                px = x + .5
                w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den
                w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den
                w2 = 1 - w0 - w1
                if w0 < 0 or w1 < 0 or w2 < 0: continue
                z = w0 * P[i0, 2] + w1 * P[i1, 2] + w2 * P[i2, 2]
                if z <= zb[y, x]: continue
                u = w0 * UV[i0, 0] + w1 * UV[i1, 0] + w2 * UV[i2, 0]; v = w0 * UV[i0, 1] + w1 * UV[i1, 1] + w2 * UV[i2, 1]
                if alpha[min(max(int(v * th), 0), th - 1), min(max(int(u * tw), 0), tw - 1)] < cut: continue
                zb[y, x] = z; out[y, x, 0] = u; out[y, x, 1] = v; out[y, x, 2] = t; out[y, x, 3] = w0; out[y, x, 4] = w1


def look_layers(layers, path, box, views=((0, 0), (.7, .1), (1.57, 0), (3.14, .1)), size=256):
    """layers: [(V, T, N, UV, RGBA texture)]. Returns nothing; writes a strip."""
    from PIL import Image
    lo, hi = map(np.array, box); c = (lo + hi) / 2; r = (hi - lo).max() * .55; tiles = []
    for yaw, pitch in views:
        cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
        R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]])
        img = np.full((size, size, 3), .2); zb = np.full((size, size), -1e30, np.float32)
        for V, T, N, UV, tex in layers:
            q = (V - c) @ R.T; P = np.stack([(q[:, 0] / r * .5 + .5) * size, (.5 - q[:, 1] / r * .5) * size, q[:, 2]], 1).astype(np.float32)
            o = np.zeros((size, size, 5), np.float32); o[..., 2] = -1
            al = np.ascontiguousarray(tex[..., 3] if tex.shape[-1] == 4 else np.ones(tex.shape[:2]), np.float32)
            _raster_a(P, np.ascontiguousarray(T, np.int32), np.ascontiguousarray(UV, np.float32), al, o, zb, size, size, .4)
            m = o[..., 2] >= 0; t = T[o[m][:, 2].astype(int)]; w = np.stack([o[m][:, 3], o[m][:, 4], 1 - o[m][:, 3] - o[m][:, 4]], 1)
            n = norm((N[t] * w[..., None]).sum(1)) @ R.T
            img[m] = sample(tex, o[m][:, :2])[:, :3] * (.45 + .7 * np.maximum(n @ norm([-.5, .5, .7]), 0))[:, None]
        tiles.append(img)
    im = Image.fromarray((np.clip(np.concatenate(tiles, 1), 0, 1) * 255).astype(np.uint8))
    if path: im.save(path)
    return im
