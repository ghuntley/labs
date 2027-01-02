"""Landscape erosion: stream-power incision for drainage networks, droplet erosion for gullies,
thermal weathering for talus, and horizon-based sky visibility."""
import math
import numpy as np
from numba import njit, prange

DX = np.array([1, 1, 0, -1, -1, -1, 0, 1], np.int64)
DY = np.array([0, 1, 1, 1, 0, -1, -1, -1], np.int64)
DL = np.array([1, 1.4142, 1, 1.4142, 1, 1.4142, 1, 1.4142])


@njit(cache=True)
def fill_pits(h, eps=1e-4):
    """Priority-flood depression filling with a small gradient."""
    n, m = h.shape
    out = h.copy(); done = np.zeros((n, m), np.bool_)
    # binary heap
    cap = n * m
    hk = np.empty(cap); hv = np.empty(cap, np.int64); size = 0
    for i in range(n):
        for j in range(m):
            if i == 0 or j == 0 or i == n - 1 or j == m - 1:
                done[i, j] = True
                c = size; size += 1; hk[c] = out[i, j]; hv[c] = i * m + j
                while c > 0:
                    p = (c - 1) // 2
                    if hk[p] <= hk[c]: break
                    hk[p], hk[c] = hk[c], hk[p]; hv[p], hv[c] = hv[c], hv[p]; c = p
    while size > 0:
        key = hk[0]; v = hv[0]; size -= 1
        hk[0] = hk[size]; hv[0] = hv[size]; c = 0
        while True:
            l = 2 * c + 1; r = l + 1; s = c
            if l < size and hk[l] < hk[s]: s = l
            if r < size and hk[r] < hk[s]: s = r
            if s == c: break
            hk[s], hk[c] = hk[c], hk[s]; hv[s], hv[c] = hv[c], hv[s]; c = s
        i = v // m; j = v % m
        for d in range(8):
            a = i + DY[d]; b = j + DX[d]
            if a < 0 or b < 0 or a >= n or b >= m or done[a, b]: continue
            done[a, b] = True
            if out[a, b] <= key: out[a, b] = key + eps * DL[d]
            c = size; size += 1; hk[c] = out[a, b]; hv[c] = a * m + b
            while c > 0:
                p = (c - 1) // 2
                if hk[p] <= hk[c]: break
                hk[p], hk[c] = hk[c], hk[p]; hv[p], hv[c] = hv[c], hv[p]; c = p
    return out


@njit(cache=True)
def _receivers(h, jitter):
    n, m = h.shape
    rec = np.arange(n * m); dist = np.ones(n * m)
    for i in range(1, n - 1):
        for j in range(1, m - 1):
            best = 0.0
            for d in range(8):
                a = i + DY[d]; b = j + DX[d]
                s = (h[i, j] - h[a, b]) / DL[d] * (1.0 + jitter[i, j] * ((d * 7) % 5 - 2) * 0.5)
                if s > best:
                    best = s; rec[i * m + j] = a * m + b; dist[i * m + j] = DL[d]
    return rec, dist


@njit(cache=True)
def _accumulate(rec, order, rain):
    A = rain.copy()
    for k in range(order.size - 1, -1, -1):
        c = order[k]; r = rec[c]
        if r != c: A[r] += A[c]
    return A


@njit(cache=True)
def _incise(h, rec, dist, order, A, K, cell, mexp):
    for k in range(order.size):
        c = order[k]; r = rec[c]
        if r == c: continue
        f = K[c] * (A[c] * cell * cell) ** mexp / (dist[c] * cell)
        if h[c] > h[r]:
            h[c] = (h[c] + f * h[r]) / (1 + f)
    return h


def flow_accumulation(h, rain=None):
    h = np.asarray(h, np.float64)
    f = fill_pits(h, max(1e-5, np.ptp(h) * 1e-6))
    rec, _ = _receivers(f, np.zeros_like(f))
    order = np.argsort(f, axis=None)
    rain = np.ones(h.size) if rain is None else rain.ravel().astype(np.float64)
    return _accumulate(rec, order, rain).reshape(h.shape)


@njit(cache=True)
def _mfd(h, order):
    """Multiple-flow-direction accumulation, smoother than D8."""
    n, m = h.shape
    A = np.ones((n, m)); w = np.zeros(8)
    for k in range(order.size - 1, -1, -1):
        c = order[k]; i = c // m; j = c % m; tot = 0.0
        for d in range(8):
            a = i + DY[d]; b = j + DX[d]; w[d] = 0.0
            if a < 0 or b < 0 or a >= n or b >= m: continue
            s = (h[i, j] - h[a, b]) / DL[d]
            if s > 0: w[d] = s ** 1.5; tot += w[d]
        if tot > 0:
            for d in range(8):
                if w[d] > 0: A[i + DY[d], j + DX[d]] += A[i, j] * w[d] / tot
    return A


def flow_multi(h):
    f = fill_pits(np.asarray(h, np.float64), max(1e-5, np.ptp(h) * 1e-6))
    return _mfd(f, np.argsort(f, axis=None))


def stream_power(h, cell, iters=60, k=0.02, uplift=None, hard=None, mexp=0.5, diffuse=0.05, seed=0, talus=None):
    """Implicit stream-power incision (Braun & Willett 2013). k is per-iteration erodibility."""
    h = np.array(h, np.float64)
    rng = np.random.default_rng(seed)
    K = np.full(h.size, k) if hard is None else (k * (1 - 0.9 * hard)).ravel()
    rain = np.ones(h.size)
    jit = rng.uniform(-0.3, 0.3, h.shape)
    eps = max(1e-5, np.ptp(h) * 1e-6)
    for it in range(iters):
        if uplift is not None: h += uplift
        f = fill_pits(h, eps)
        rec, dist = _receivers(f, jit)
        order = np.argsort(f, axis=None)
        A = _accumulate(rec, order, rain)
        g = _incise(f.ravel().copy(), rec, dist, order, A, K, cell, mexp).reshape(h.shape)
        h = np.minimum(h, g) if uplift is None else g
        if diffuse > 0:
            lap = (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1)) * 0.25 - h
            h[1:-1, 1:-1] += diffuse * lap[1:-1, 1:-1]
        if talus is not None and it % 5 == 4:
            h, _ = thermal(h, cell, talus, 3)
    return h


@njit(cache=True)
def _hg(h, x, y):
    i = int(y); j = int(x); u = x - j; v = y - i
    a = h[i, j]; b = h[i, j + 1]; c = h[i + 1, j]; d = h[i + 1, j + 1]
    gx = (b - a) * (1 - v) + (d - c) * v; gy = (c - a) * (1 - u) + (d - b) * u
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v, gx, gy


@njit(cache=True)
def _droplets(h, hard, flow, dep, count, seed, radius, inertia, capacity, minslope, erode, deposit, evap, gravity, life):
    np.random.seed(seed)
    n, m = h.shape
    # brush
    nb = 0
    bx = np.zeros((2 * radius + 1) ** 2, np.int64); by = bx.copy(); bw = np.zeros(bx.size)
    tot = 0.0
    for a in range(-radius, radius + 1):
        for b in range(-radius, radius + 1):
            d = math.sqrt(a * a + b * b)
            if d <= radius:
                bx[nb] = b; by[nb] = a; bw[nb] = 1 - d / (radius + 0.5); tot += bw[nb]; nb += 1
    for q in range(nb): bw[q] /= tot
    for _ in range(count):
        x = np.random.random() * (m - 3) + 1; y = np.random.random() * (n - 3) + 1
        dx = 0.0; dy = 0.0; sp = 1.0; w = 1.0; sed = 0.0
        for s in range(life):
            i = int(y); j = int(x); u = x - j; v = y - i
            h0, gx, gy = _hg(h, x, y)
            dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia)
            l = math.sqrt(dx * dx + dy * dy)
            if l < 1e-9: break
            dx /= l; dy /= l; x += dx; y += dy
            if x < 1 or y < 1 or x >= m - 2 or y >= n - 2: break
            flow[i, j] += w
            h1, _, _ = _hg(h, x, y)
            dh = h1 - h0
            cap = min(max(-dh, minslope), 0.3) * sp * w * capacity
            if sed > cap or dh > 0:
                amt = min(dh, sed) if dh > 0 else (sed - cap) * deposit
                sed -= amt
                h[i, j] += amt * (1 - u) * (1 - v); h[i, j + 1] += amt * u * (1 - v)
                h[i + 1, j] += amt * (1 - u) * v; h[i + 1, j + 1] += amt * u * v
                dep[i, j] += amt
            else:
                amt = min((cap - sed) * erode, -dh) * (1 - hard[i, j])
                for q in range(nb):
                    a = i + by[q]; b = j + bx[q]
                    if a < 0 or b < 0 or a >= n or b >= m: continue
                    e = amt * bw[q]; h[a, b] -= e; sed += e; dep[a, b] -= e
            sp = min(3.0, math.sqrt(max(0.0, sp * sp - dh * gravity)))
            w *= 1 - evap


def droplets(h, cell, density=1.0, hard=None, seed=0, radius=3, strength=1.0, inertia=0.08, capacity=4.0, life=48, deposit=0.3, limit=None):
    """Particle hydraulic erosion. Returns (height, flow, net deposition in metres)."""
    h = np.array(h, np.float64)
    unit = cell * 12.0          # slopes of 1 become 1/12 in simulation units
    g = h / unit
    hard = np.zeros_like(g) if hard is None else np.asarray(hard, np.float64)
    flow = np.zeros_like(g); dep = np.zeros_like(g)
    _droplets(g, hard, flow, dep, int(g.size * density), seed, radius, inertia, capacity, 0.01, 0.3 * strength, deposit, 0.02, 4.0, life)
    d = g * unit - h
    lim = (limit if limit is not None else 2.5) * cell
    d = lim * np.tanh(d / lim)
    return h + d, flow, d


@njit(cache=True)
def _thermal(h, talus, rate, iters, loose):
    n, m = h.shape
    d = np.zeros_like(h); diff = np.zeros(8)
    for _ in range(iters):
        d[:, :] = 0
        for i in range(1, n - 1):
            for j in range(1, m - 1):
                tot = 0.0; mx = 0.0
                for k in range(8):
                    e = h[i, j] - h[i + DY[k], j + DX[k]] - talus[i, j] * DL[k]
                    diff[k] = e if e > 0 else 0.0
                    tot += diff[k]
                    if e > mx: mx = e
                if tot > 0:
                    mv = mx * rate
                    d[i, j] -= mv
                    for k in range(8):
                        if diff[k] > 0:
                            q = mv * diff[k] / tot
                            d[i + DY[k], j + DX[k]] += q
        for i in range(n):
            for j in range(m):
                h[i, j] += d[i, j]; loose[i, j] = max(0.0, loose[i, j] + d[i, j])
    return h


def thermal(h, cell, angle_deg=36, iters=20, rate=0.25):
    """Moves material down slopes steeper than the talus angle (scalar or per-cell array)."""
    h = np.array(h, np.float64)
    t = np.tan(np.radians(np.broadcast_to(np.asarray(angle_deg, np.float64), h.shape))) * cell
    loose = np.zeros_like(h)
    _thermal(h, np.ascontiguousarray(t), rate, iters, loose)
    return h, loose


@njit(cache=True, parallel=True)
def _skyview(h, cell, radius, dirs):
    n, m = h.shape
    out = np.zeros_like(h)
    steps = np.array([1., 2., 3., 4., 6., 8., 11., 15., 20., 27., 36., 48., 64., 85., 113., 150., 200.])
    for i in prange(n):
        for j in range(m):
            acc = 0.0
            for d in range(dirs):
                a = (d + 0.5 * ((i + j) & 1)) * 6.2831853 / dirs
                ca = math.cos(a); sa = math.sin(a); mx = 0.0
                for s in steps:
                    if s > radius: break
                    x = int(j + ca * s + 0.5); y = int(i + sa * s + 0.5)
                    if x < 0 or y < 0 or x >= m or y >= n: break
                    t = (h[y, x] - h[i, j]) / (s * cell)
                    if t > mx: mx = t
                acc += 1.0 - mx / math.sqrt(1 + mx * mx)
            out[i, j] = acc / dirs
    return out


def sky_view(h, cell, radius=64, dirs=12):
    return _skyview(np.asarray(h, np.float64), float(cell), float(radius), dirs)


@njit(cache=True)
def _route_order(h):
    """Priority flood that also yields receivers and a downstream-first order, so pits drain."""
    n, m = h.shape
    cap = n * m
    rec = np.arange(cap); dist = np.ones(cap); order = np.empty(cap, np.int64)
    done = np.zeros(cap, np.bool_)
    hk = np.empty(cap); hv = np.empty(cap, np.int64); size = 0
    f = h.ravel().copy()
    for c0 in range(cap):
        i = c0 // m; j = c0 % m
        if i == 0 or j == 0 or i == n - 1 or j == m - 1:
            done[c0] = True
            c = size; size += 1; hk[c] = f[c0]; hv[c] = c0
            while c > 0:
                p = (c - 1) // 2
                if hk[p] <= hk[c]: break
                hk[p], hk[c] = hk[c], hk[p]; hv[p], hv[c] = hv[c], hv[p]; c = p
    k = 0
    while size > 0:
        v = hv[0]; size -= 1
        hk[0] = hk[size]; hv[0] = hv[size]; c = 0
        while True:
            l = 2 * c + 1; r = l + 1; s = c
            if l < size and hk[l] < hk[s]: s = l
            if r < size and hk[r] < hk[s]: s = r
            if s == c: break
            hk[s], hk[c] = hk[c], hk[s]; hv[s], hv[c] = hv[c], hv[s]; c = s
        order[k] = v; k += 1
        i = v // m; j = v % m
        for d in range(8):
            a = i + DY[d]; b = j + DX[d]
            if a < 0 or b < 0 or a >= n or b >= m: continue
            w = a * m + b
            if done[w]: continue
            done[w] = True; rec[w] = v; dist[w] = DL[d]
            c = size; size += 1; hk[c] = max(f[w], f[v]); hv[c] = w
            f[w] = hk[c]
            while c > 0:
                p = (c - 1) // 2
                if hk[p] <= hk[c]: break
                hk[p], hk[c] = hk[c], hk[p]; hv[p], hv[c] = hv[c], hv[p]; c = p
    return rec, dist, order


@njit(cache=True)
def _evolve(h, U, K, cell, mexp, maxs, jit, seed):
    np.random.seed(seed)
    n, m = h.shape
    rec, dist, order = _route_order(h)
    f = h.ravel().copy()
    # prefer the steepest already-visited neighbour
    rank = np.empty(f.size, np.int64)
    for k in range(f.size): rank[order[k]] = k
    for i in range(1, n - 1):
        for j in range(1, m - 1):
            c = i * m + j; best = 0.0
            for d in range(8):
                w = (i + DY[d]) * m + j + DX[d]
                if rank[w] >= rank[c]: continue
                s = (f[c] - f[w]) / DL[d] * (1 + jit * np.random.random())
                if s > best: best = s; rec[c] = w; dist[c] = DL[d]
    A = np.ones(f.size)
    for k in range(f.size - 1, -1, -1):
        c = order[k]; r = rec[c]
        if r != c: A[r] += A[c]
    u = U.ravel(); kk = K.ravel()
    g = f + u
    for k in range(f.size):
        c = order[k]; r = rec[c]
        if r == c:
            g[c] = f[c]; continue
        L = dist[c] * cell
        F = kk[c] * (A[c] * cell * cell) ** mexp / L
        if g[c] > g[r]:
            g[c] = (g[c] + F * g[r]) / (1 + F)
            lim = g[r] + maxs * L
            if g[c] > lim: g[c] = lim + (g[c] - lim) * 0.3
    return g.reshape(n, m), A.reshape(n, m)


def evolve(U, cell, iters=120, k=0.03, rate=None, h0=None, hard=None, max_slope=1.2, diffuse=0.03, mexp=0.5, seed=0):
    """Grows a drained landscape from an uplift map U (0..1). Returns heights in arbitrary-but-metric units."""
    rng = np.random.default_rng(seed)
    rate = rate if rate is not None else cell * 0.35
    h = rng.random(U.shape) * cell * 0.5 + U * cell * 2 if h0 is None else np.array(h0, np.float64)
    K = np.full(U.shape, k) * (1 if hard is None else (1 - 0.8 * hard))
    up = np.asarray(U, np.float64) * rate
    for it in range(iters):
        h, A = _evolve(h, up, K, cell, mexp, max_slope, 0.6, seed * 1000 + it)
        if diffuse > 0:
            lap = (h[:-2, 1:-1] + h[2:, 1:-1] + h[1:-1, :-2] + h[1:-1, 2:]) * 0.25 - h[1:-1, 1:-1]
            h[1:-1, 1:-1] += diffuse * lap
    return h
