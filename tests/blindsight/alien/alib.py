"""Shared helpers for the alien asset builders: noise, meshes, texture maps."""
import os, sys, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'core')); sys.path.insert(0, os.path.join(HERE, '..', 'art'))
import numpy as np
from numba import njit, prange
from scipy import ndimage
import bsgeo
from bsgeo import Pack, OUT, WORK, save_img, Mesh

os.makedirs(os.path.join(OUT, 'alien'), exist_ok=True)
W = os.path.join(WORK, 'alien'); os.makedirs(W, exist_ok=True)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mix(a, b, t):
    a = hexc(a) if isinstance(a, str) else a; b = hexc(b) if isinstance(b, str) else b
    t = np.asarray(t)[..., None]; return a * (1 - t) + b * t


def to_srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def to_lin(c):
    c = np.asarray(c, float); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# ------------------------------------------------------------------ 3D noise
@njit(cache=True, fastmath=True, inline='always')
def h3(x, y, z, s):
    h = (x * 374761393 + y * 668265263 + z * 1440662683 + s * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return h ^ (h >> 16)


@njit(cache=True, fastmath=True, inline='always')
def grad(h, x, y, z):
    k = h & 15
    u = x if k < 8 else y
    v = y if k < 4 else (x if (k == 12 or k == 14) else z)
    return (u if (k & 1) == 0 else -u) + (v if (k & 2) == 0 else -v)


@njit(cache=True, fastmath=True)
def perlin(x, y, z, s=0):
    fx, fy, fz = math.floor(x), math.floor(y), math.floor(z)
    i, j, k = int(fx), int(fy), int(fz); x -= fx; y -= fy; z -= fz
    u = x * x * x * (x * (x * 6 - 15) + 10); v = y * y * y * (y * (y * 6 - 15) + 10); w = z * z * z * (z * (z * 6 - 15) + 10)
    a = grad(h3(i, j, k, s), x, y, z); b = grad(h3(i + 1, j, k, s), x - 1, y, z)
    c = grad(h3(i, j + 1, k, s), x, y - 1, z); d = grad(h3(i + 1, j + 1, k, s), x - 1, y - 1, z)
    e = grad(h3(i, j, k + 1, s), x, y, z - 1); f = grad(h3(i + 1, j, k + 1, s), x - 1, y, z - 1)
    g = grad(h3(i, j + 1, k + 1, s), x, y - 1, z - 1); hh = grad(h3(i + 1, j + 1, k + 1, s), x - 1, y - 1, z - 1)
    p = a + (b - a) * u; q = c + (d - c) * u; r = e + (f - e) * u; t = g + (hh - g) * u
    m = p + (q - p) * v; n = r + (t - r) * v
    return m + (n - m) * w


@njit(cache=True, fastmath=True)
def fbm3(x, y, z, oct=4, s=0):
    t = 0.0; a = 1.0; n = 0.0
    for o in range(oct):
        t += a * perlin(x, y, z, s + o); n += a; a *= 0.5
        x, y, z = (0.8 * x - 0.6 * y) * 2.03 + 1.7, (0.6 * x + 0.8 * y) * 2.03 + 9.2, z * 2.03 + 3.1
    return t / n


@njit(cache=True, fastmath=True)
def cell3(x, y, z, s=0):
    """(f1, f2, id 0..1)"""
    i, j, k = int(math.floor(x)), int(math.floor(y)), int(math.floor(z))
    d1 = 9.0; d2 = 9.0; idv = 0.0
    for a in range(i - 1, i + 2):
        for b in range(j - 1, j + 2):
            for c in range(k - 1, k + 2):
                h = h3(a, b, c, s)
                dx = a + (h & 1023) / 1023.0 - x; dy = b + ((h >> 10) & 1023) / 1023.0 - y; dz = c + ((h >> 20) & 1023) / 1023.0 - z
                d = dx * dx + dy * dy + dz * dz
                if d < d1: d2 = d1; d1 = d; idv = ((h >> 5) & 4095) / 4095.0
                elif d < d2: d2 = d
    return math.sqrt(d1), math.sqrt(d2), idv


@njit(cache=True, parallel=True, fastmath=True)
def _fbm(P, oct, s):
    o = np.empty(len(P))
    for i in prange(len(P)): o[i] = fbm3(P[i, 0], P[i, 1], P[i, 2], oct, s)
    return o


@njit(cache=True, parallel=True, fastmath=True)
def _cell(P, s):
    o = np.empty((len(P), 3))
    for i in prange(len(P)):
        a, b, c = cell3(P[i, 0], P[i, 1], P[i, 2], s); o[i, 0] = a; o[i, 1] = b; o[i, 2] = c
    return o


def noise(P, f=1.0, oct=4, s=0):
    P = np.asarray(P, float); return _fbm(np.ascontiguousarray(P.reshape(-1, 3) * f), oct, s).reshape(P.shape[:-1])


def cells(P, f=1.0, s=0):
    P = np.asarray(P, float); return _cell(np.ascontiguousarray(P.reshape(-1, 3) * f), s).reshape(P.shape[:-1] + (3,))


# ------------------------------------------------------------------ tileable 2D noise
def spectral(n, beta=2.0, seed=0, lo=1, hi=None, aniso=(1, 1), shape=None):
    H, Wd = shape or (n, n)
    rng = np.random.default_rng(seed); F = np.fft.rfft2(rng.normal(size=(H, Wd)))
    fy = np.fft.fftfreq(H)[:, None] * H * aniso[1]; fx = np.fft.rfftfreq(Wd)[None, :] * Wd * aniso[0] * H / Wd
    f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1
    amp = f ** (-beta / 2); amp[f < lo] = 0
    if hi: amp[f > hi] = 0
    amp[0, 0] = 0
    o = np.fft.irfft2(F * amp, s=(H, Wd)); return (o - o.mean()) / o.std()


def n01(a, lo=0.5, hi=99.5):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-9), 0, 1)


def blur(a, s, wrap=True):
    return ndimage.gaussian_filter(a, s, mode='wrap' if wrap else 'nearest')


def warp(a, dx, dy):
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(float)
    return ndimage.map_coordinates(a, [y + dy, x + dx], order=1, mode='grid-wrap')


def nmap(h, strength, wrap=True):
    """Tangent-space normals (OpenGL, v up) from a height image whose rows run downward."""
    if wrap: dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    else: dy, dx = np.gradient(h)
    return norm(np.stack([-dx * strength, dy * strength, np.ones_like(h)], -1))


def cavity(h, radii=(2, 8, 24), k=4.0, wrap=True):
    """Occlusion in 0..1 from a height field."""
    o = np.ones_like(h)
    for r in radii: o *= 1 - np.clip((blur(h, r, wrap) - h) * k / math.sqrt(r / 2), 0, 0.8)
    return o


def dilate(img, mask):
    """Fills texels outside mask from the nearest inside."""
    idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


# ------------------------------------------------------------------ meshes
def grid(P, flip=False):
    """P[nu, nv, 3] -> verts, tris, uv."""
    P = np.asarray(P, float); nu, nv = P.shape[:2]
    u, w = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij')
    idx = np.arange(nu * nv).reshape(nu, nv)
    a, b, c, d = idx[:-1, :-1].ravel(), idx[1:, :-1].ravel(), idx[1:, 1:].ravel(), idx[:-1, 1:].ravel()
    t = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    if flip: t = t[:, ::-1]
    return P.reshape(-1, 3), t, np.stack([u.ravel(), w.ravel()], 1)


def vnormals(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v, dtype=float)
    for i in range(3):
        for c in range(3): n[:, c] += np.bincount(t[:, i], fn[:, c], len(v))
    return norm(n)


def weld(v, q=20000):
    key = np.round(v * q).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); return inv.ravel()


def seam_normals(v, t, q=20000):
    inv = weld(v, q)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros((inv.max() + 1, 3))
    for i in range(3):
        for c in range(3): n[:, c] += np.bincount(inv[t[:, i]], fn[:, c], len(n))
    return norm(n[inv])


def outward(v, t, center):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    c = v[t].mean(1); ref = center[t].mean(1) if np.ndim(center) == 2 else np.asarray(center)
    return t[:, ::-1] if ((c - ref) * fn).sum() < 0 else t


def frames(path, up=(0, 1, 0)):
    path = np.asarray(path, float); T = norm(np.gradient(path, axis=0)); up = np.asarray(up, float)
    if abs(T[0] @ up) > 0.95: up = np.array([1., 0, 0]) if abs(T[0][0]) < 0.9 else np.array([0, 0, 1.])
    N = np.zeros_like(T); n = norm(up - T[0] * (up @ T[0]))
    for i in range(len(T)):
        n = n - T[i] * (n @ T[i]); l = np.linalg.norm(n); n = n / l if l > 1e-9 else N[i - 1]; N[i] = n
    return T, N, np.cross(T, N)


def tube(path, radius, seg=8, up=(0, 1, 0), flat=1.0, caps=False, mod=None):
    """Swept tube. uv = (around, along 0..1). mod(f, a) scales radius."""
    path = np.asarray(path, float); n = len(path); r = np.broadcast_to(np.asarray(radius, float), (n,))
    T, N, B = frames(path, up); a = np.linspace(0, 2 * np.pi, seg + 1); f = np.linspace(0, 1, n)
    k = mod(f[:, None], a[None]) if mod else 1.0
    P = path[:, None] + (np.cos(a)[None, :, None] * N[:, None] * flat + np.sin(a)[None, :, None] * B[:, None]) * (r[:, None] * k)[..., None]
    v, t, uv = grid(P); t = outward(v, t, np.repeat(path, seg + 1, 0)); uv = uv[:, ::-1].copy()
    if caps:
        vs, ts, us, o = [v], [t], [uv], len(v)
        for i, sg in ((0, -1), (n - 1, 1)):
            ring = P[i, :-1]; vs.append(np.concatenate([path[i:i + 1], ring])); us.append(np.tile(uv[i * (seg + 1)], (seg + 1, 1)))
            kk = np.arange(seg); tri = np.stack([np.zeros(seg, int), 1 + kk, 1 + (kk + 1) % seg], 1)
            if np.cross(ring[0] - path[i], ring[1] - path[i]) @ (T[i] * sg) < 0: tri = tri[:, ::-1]
            ts.append(tri + o); o += seg + 1
        v, t, uv = np.concatenate(vs), np.concatenate(ts), np.concatenate(us)
    return v, t, uv


def lathe(profile, seg=24):
    """About +Y. profile [(r, y)] bottom to top."""
    pr = np.asarray(profile, float); a = np.linspace(0, 2 * np.pi, seg + 1)
    P = np.stack([np.sin(a)[:, None] * pr[:, 0], np.broadcast_to(pr[:, 1], (seg + 1, len(pr))), np.cos(a)[:, None] * pr[:, 0]], -1)
    return grid(P)


def spline(pts, n=16):
    p = np.asarray(pts, float); p = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    s = np.linspace(0, len(p) - 3, n); i = np.minimum(s.astype(int), len(p) - 4); u = (s - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u ** 3)


def tangents(v, n, uv, t):
    e1 = v[t[:, 1]] - v[t[:, 0]]; e2 = v[t[:, 2]] - v[t[:, 0]]; d1 = uv[t[:, 1]] - uv[t[:, 0]]; d2 = uv[t[:, 2]] - uv[t[:, 0]]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(det) > 1e-14, 1 / np.where(det == 0, 1, det), 0)[:, None]
    T = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * r; B = (e2 * d1[:, :1] - e1 * d2[:, :1]) * r
    tv = np.zeros_like(v); bv = np.zeros_like(v)
    for i in range(3):
        for c in range(3): tv[:, c] += np.bincount(t[:, i], T[:, c], len(v)); bv[:, c] += np.bincount(t[:, i], B[:, c], len(v))
    tv = tv - n * (tv * n).sum(1, keepdims=True)
    bad = np.linalg.norm(tv, axis=1) < 1e-12
    tv[bad] = np.cross(n[bad], [0.3, 0.5, 0.8]); tv = norm(tv)
    w = np.where((np.cross(n, tv) * bv).sum(1) < 0, -1.0, 1.0)
    return np.concatenate([tv, w[:, None]], 1)


class Kit:
    """Collects mesh parts with attributes."""
    def __init__(s): s.parts = []; s.n = 0

    def add(s, v, t, n=None, **a):
        v = np.asarray(v, float); t = np.asarray(t, np.int64)
        if n is None: n = seam_normals(v, t)
        d = {'nrm': n}
        for k, x in a.items():
            x = np.asarray(x, float)
            d[k] = np.broadcast_to(x, (len(v), x.shape[-1] if x.ndim else 1)).copy() if x.ndim < 2 else x
        s.parts.append((v, t + s.n, d)); s.n += len(v); return s

    def arrays(s):
        keys = {}
        for _, _, d in s.parts:
            for k, x in d.items(): keys[k] = x.shape[1]
        A = {k: np.concatenate([d[k] if k in d else np.zeros((len(v), w)) for v, _, d in s.parts]) for k, w in keys.items()}
        return np.concatenate([p[0] for p in s.parts]), np.concatenate([p[1] for p in s.parts]), A


# ------------------------------------------------------------------ compact storage, read by js/gfx/alien/codec.js
class CPack(Pack):
    def __init__(s, **meta):
        super().__init__(**meta); s.meta['enc'] = {}

    def q(s, name, a, step):
        a = np.asarray(a, float).reshape(len(a), -1); n, k = a.shape
        lo = a.min(0) if n else np.zeros(k)
        q = np.round((a - lo) / step).astype(np.int64)
        if q.max(initial=0) > 65535: raise ValueError(f'{name}: range too wide for step {step}')
        d = np.diff(q, axis=0, prepend=np.zeros((1, k), np.int64)) & 0xffff
        s.add(name, np.ascontiguousarray(d.astype('<u2').view(np.uint8).reshape(n, k, 2).transpose(2, 1, 0)).ravel(), 'u1')
        s.meta['enc'][name] = ['q', k, float(step), [float(x) for x in lo]]

    def u8(s, name, a, bits=8):
        a = np.asarray(a, float).reshape(len(a), -1); k = a.shape[1]; top = (1 << bits) - 1
        q = np.round(np.round(np.clip(a, 0, 1) * top) / top * 255).astype(np.int64)
        d = np.diff(q, axis=0, prepend=np.zeros((1, k), np.int64)) & 0xff
        s.add(name, np.ascontiguousarray(d.T).ravel(), 'u1'); s.meta['enc'][name] = ['b', k]

    def i8(s, name, a, levels=127):
        a = np.asarray(a, float).reshape(len(a), -1); k = a.shape[1]
        q = np.round(np.round(np.clip(a, -1, 1) * levels) / levels * 127).astype(np.int64)
        d = np.diff(q, axis=0, prepend=np.zeros((1, k), np.int64)) & 0xff
        s.add(name, np.ascontiguousarray(d.T).ravel(), 'u1'); s.meta['enc'][name] = ['s', k]

    def index(s, name, t):
        t = np.asarray(t, np.int64).ravel()
        # distance back from the highest index seen so far
        hi = np.maximum.accumulate(np.concatenate([[-1], t[:-1]])) + 1 if len(t) else t
        d = hi - t
        if d.max(initial=0) > 65535: raise ValueError('index span')
        s.add(name, np.ascontiguousarray(d.astype('<u2').view(np.uint8).reshape(-1, 2).T).ravel(), 'u1'); s.meta['enc'][name] = ['i']


def reorder(t):
    """Renumbers vertices in order of first use. Returns (order, t)."""
    flat_ = np.asarray(t).ravel(); _, first = np.unique(flat_, return_index=True)
    order = flat_[np.sort(first)]; inv = np.full(flat_.max() + 1, -1); inv[order] = np.arange(len(order))
    return order, inv[t]


def simplify(v, t, target, err=0.05, attr=None, weights=None, flags='-'):
    import subprocess, tempfile
    attr = np.zeros((len(v), 1)) if attr is None else np.asarray(attr).reshape(len(v), -1)
    weights = weights or [0.0] * attr.shape[1]
    with tempfile.TemporaryDirectory() as d:
        open(d + '/i', 'wb').write(np.asarray(v, '<f4').tobytes() + np.asarray(t, '<u4').tobytes() + np.asarray(attr, '<f4').tobytes() + bytes(len(v)))
        subprocess.run(['node', os.path.join(HERE, '..', 'cast', 'simplify.mjs'), d + '/i', d + '/o', str(len(v)), str(np.size(t)), str(attr.shape[1]), str(int(target)), str(err), flags, ','.join(map(str, weights))], check=True)
        return np.fromfile(d + '/o', '<u4').astype(np.int64).reshape(-1, 3)


def light_tools():
    sys.path.insert(0, os.path.join(HERE, '..', 'light')); sys.dont_write_bytecode = True
    import tracer, bake
    return tracer, bake
