"""Fast gradient and cellular noise for the offline generators."""
import math
import numpy as np
from numba import njit, prange


@njit(cache=True, inline='always')
def _h(x, y, z, s):
    h = (x * 374761393 + y * 668265263 + z * 1440662683 + s * 1013904223) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return h ^ (h >> 16)


@njit(cache=True, inline='always')
def _g2(h, x, y):
    a = (h & 1023) * (6.283185307 / 1024)
    return math.cos(a) * x + math.sin(a) * y


@njit(cache=True)
def perlin2(x, y, s=0):
    xi = math.floor(x); yi = math.floor(y)
    fx = x - xi; fy = y - yi
    i = int(xi); j = int(yi)
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    a = _g2(_h(i, j, 0, s), fx, fy); b = _g2(_h(i + 1, j, 0, s), fx - 1, fy)
    c = _g2(_h(i, j + 1, 0, s), fx, fy - 1); d = _g2(_h(i + 1, j + 1, 0, s), fx - 1, fy - 1)
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.41


@njit(cache=True, inline='always')
def _g3(h, x, y, z):
    h &= 15
    u = x if h < 8 else y
    v = y if h < 4 else (x if h == 12 or h == 14 else z)
    return (u if (h & 1) == 0 else -u) + (v if (h & 2) == 0 else -v)


@njit(cache=True)
def perlin3(x, y, z, s=0):
    xi = math.floor(x); yi = math.floor(y); zi = math.floor(z)
    fx = x - xi; fy = y - yi; fz = z - zi
    i = int(xi); j = int(yi); k = int(zi)
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); w = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
    a0 = _g3(_h(i, j, k, s), fx, fy, fz); a1 = _g3(_h(i + 1, j, k, s), fx - 1, fy, fz)
    a2 = _g3(_h(i, j + 1, k, s), fx, fy - 1, fz); a3 = _g3(_h(i + 1, j + 1, k, s), fx - 1, fy - 1, fz)
    b0 = _g3(_h(i, j, k + 1, s), fx, fy, fz - 1); b1 = _g3(_h(i + 1, j, k + 1, s), fx - 1, fy, fz - 1)
    b2 = _g3(_h(i, j + 1, k + 1, s), fx, fy - 1, fz - 1); b3 = _g3(_h(i + 1, j + 1, k + 1, s), fx - 1, fy - 1, fz - 1)
    A = a0 + (a1 - a0) * u; B = a2 + (a3 - a2) * u; C = b0 + (b1 - b0) * u; D = b2 + (b3 - b2) * u
    E = A + (B - A) * v; F = C + (D - C) * v
    return E + (F - E) * w


@njit(cache=True)
def fbm2(x, y, s=0, octaves=5, gain=0.5, lac=2.0):
    t = 0.0; a = 1.0; n = 0.0
    for o in range(octaves):
        t += a * perlin2(x, y, s + o * 17); n += a; a *= gain
        nx = (0.8 * x - 0.6 * y) * lac + 13.7; y = (0.6 * x + 0.8 * y) * lac + 7.1; x = nx
    return t / n


@njit(cache=True)
def ridge2(x, y, s=0, octaves=6, gain=0.5):
    t = 0.0; a = 0.5; w = 1.0; n = 0.0
    for o in range(octaves):
        r = 1.0 - abs(perlin2(x, y, s + o * 31))
        r = r * r * w
        w = min(1.0, max(0.0, r * 2.0))
        t += r * a; n += a; a *= gain
        nx = (0.8 * x - 0.6 * y) * 2.03 + 3.1; y = (0.6 * x + 0.8 * y) * 2.03 + 5.3; x = nx
    return t / n


@njit(cache=True)
def fbm3(x, y, z, s=0, octaves=4, gain=0.5):
    t = 0.0; a = 1.0; n = 0.0
    for o in range(octaves):
        t += a * perlin3(x, y, z, s + o * 17); n += a; a *= gain
        x, y, z = (0.00 * x + 0.80 * y + 0.60 * z) * 2.02 + 1.7, (-0.80 * x + 0.36 * y - 0.48 * z) * 2.02 + 9.2, (-0.60 * x - 0.48 * y + 0.64 * z) * 2.02 + 4.1
    return t / n


@njit(cache=True, parallel=True)
def _field(X, Y, s, octaves, gain, mode):
    out = np.empty(X.shape)
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            if mode == 0: out[i, j] = fbm2(X[i, j], Y[i, j], s, octaves, gain, 2.0)
            elif mode == 1: out[i, j] = ridge2(X[i, j], Y[i, j], s, octaves, gain)
            elif mode == 2: out[i, j] = perlin2(X[i, j], Y[i, j], s)
            else:
                t = 0.0; a = 1.0; n = 0.0; x = X[i, j]; y = Y[i, j]
                for o in range(octaves):
                    t += a * abs(perlin2(x, y, s + o * 13)); n += a; a *= gain; x = x * 2.01 + 3.3; y = y * 2.01 + 1.9
                out[i, j] = t / n
    return out


def fbm(X, Y, seed=0, octaves=5, gain=0.5):
    return _field(np.asarray(X, np.float64), np.asarray(Y, np.float64), int(seed), octaves, gain, 0)


def ridged(X, Y, seed=0, octaves=6, gain=0.5):
    return _field(np.asarray(X, np.float64), np.asarray(Y, np.float64), int(seed), octaves, gain, 1)


def perlin(X, Y, seed=0):
    return _field(np.asarray(X, np.float64), np.asarray(Y, np.float64), int(seed), 1, 0.5, 2)


def billow(X, Y, seed=0, octaves=4, gain=0.5):
    return _field(np.asarray(X, np.float64), np.asarray(Y, np.float64), int(seed), octaves, gain, 3)


@njit(cache=True, parallel=True)
def _f3(P, s, octaves, gain, mode):
    out = np.empty(P.shape[0])
    for i in prange(P.shape[0]):
        x, y, z = P[i, 0], P[i, 1], P[i, 2]
        if mode == 0: out[i] = fbm3(x, y, z, s, octaves, gain)
        else:
            t = 0.0; a = 0.5; w = 1.0; n = 0.0
            for o in range(octaves):
                r = 1.0 - abs(perlin3(x, y, z, s + o * 31)); r = r * r * w
                w = min(1.0, max(0.0, r * 2.0)); t += r * a; n += a; a *= gain
                x, y, z = x * 2.03 + 1.3, y * 2.03 + 7.7, z * 2.03 + 3.1
            out[i] = t / n
    return out


def fbm_pts(P, seed=0, octaves=4, gain=0.5):
    return _f3(np.ascontiguousarray(P, np.float64).reshape(-1, 3), int(seed), octaves, gain, 0)


def ridged_pts(P, seed=0, octaves=4, gain=0.5):
    return _f3(np.ascontiguousarray(P, np.float64).reshape(-1, 3), int(seed), octaves, gain, 1)


@njit(cache=True)
def worley3(x, y, z, s, period=0):
    """-> (F1, F2, cell id 0..1)"""
    xi = int(math.floor(x)); yi = int(math.floor(y)); zi = int(math.floor(z))
    f1 = 9.0; f2 = 9.0; cid = 0.0
    for k in range(-1, 2):
        for j in range(-1, 2):
            for i in range(-1, 2):
                a = xi + i; b = yi + j; c = zi + k
                ha, hb, hc = a, b, c
                if period > 0:
                    ha = a % period; hb = b % period; hc = c % period
                h = _h(ha, hb, hc, s)
                px = a + (h & 1023) / 1023.0; py = b + ((h >> 10) & 1023) / 1023.0; pz = c + ((h >> 20) & 1023) / 1023.0
                d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2
                if d < f1:
                    f2 = f1; f1 = d; cid = (_h(ha, hb, hc, s + 7) & 65535) / 65535.0
                elif d < f2:
                    f2 = d
    return math.sqrt(f1), math.sqrt(f2), cid


@njit(cache=True, parallel=True)
def _w3(P, s, period):
    out = np.empty((P.shape[0], 3))
    for i in prange(P.shape[0]):
        a, b, c = worley3(P[i, 0], P[i, 1], P[i, 2], s, period)
        out[i, 0] = a; out[i, 1] = b; out[i, 2] = c
    return out


def worley_pts(P, seed=0, period=0):
    return _w3(np.ascontiguousarray(P, np.float64).reshape(-1, 3), int(seed), int(period))


def worley(X, Y, seed=0):
    P = np.stack([X.ravel(), Y.ravel(), np.full(X.size, 0.5)], 1)
    return worley_pts(P, seed).reshape(X.shape + (3,))


# tileable 3D gradient noise for volumes
@njit(cache=True)
def perlin3t(x, y, z, p, s):
    xi = int(math.floor(x)); yi = int(math.floor(y)); zi = int(math.floor(z))
    fx = x - xi; fy = y - yi; fz = z - zi
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); w = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
    i0 = xi % p; j0 = yi % p; k0 = zi % p; i1 = (xi + 1) % p; j1 = (yi + 1) % p; k1 = (zi + 1) % p
    a0 = _g3(_h(i0, j0, k0, s), fx, fy, fz); a1 = _g3(_h(i1, j0, k0, s), fx - 1, fy, fz)
    a2 = _g3(_h(i0, j1, k0, s), fx, fy - 1, fz); a3 = _g3(_h(i1, j1, k0, s), fx - 1, fy - 1, fz)
    b0 = _g3(_h(i0, j0, k1, s), fx, fy, fz - 1); b1 = _g3(_h(i1, j0, k1, s), fx - 1, fy, fz - 1)
    b2 = _g3(_h(i0, j1, k1, s), fx, fy - 1, fz - 1); b3 = _g3(_h(i1, j1, k1, s), fx - 1, fy - 1, fz - 1)
    A = a0 + (a1 - a0) * u; B = a2 + (a3 - a2) * u; C = b0 + (b1 - b0) * u; D = b2 + (b3 - b2) * u
    E = A + (B - A) * v; F = C + (D - C) * v
    return E + (F - E) * w
