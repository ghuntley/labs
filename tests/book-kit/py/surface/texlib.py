"""Image helpers for tileable textures. Arrays are float32, row 0 at the top."""
import io, os
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage

LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def to_lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4).astype(np.float32)


def to_srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def luma(c):
    return c @ LUM


def load(path, n=None, grey=False):
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if a is None:
        raise IOError(path)
    a = a.astype(np.float32) / (65535.0 if a.dtype == np.uint16 else 255.0)
    if a.ndim == 3:
        a = a[..., [2, 1, 0] + ([3] if a.shape[2] == 4 else [])]
    if grey and a.ndim == 3:
        a = a[..., 0]
    if not grey:
        a = np.repeat(a[..., None], 3, -1) if a.ndim == 2 else a[..., :3]
    return resize(np.ascontiguousarray(a), n) if n else np.ascontiguousarray(a)


def resize(a, n):
    if a is None or (a.shape[0] == n and a.shape[1] == n):
        return a
    return cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA if n < a.shape[0] else cv2.INTER_CUBIC)


def blur(a, s):
    if s <= 0:
        return a
    p = int(min(a.shape[0], 3 * s + 1))
    pad = ((p, p), (p, p)) + (((0, 0),) if a.ndim == 3 else ())
    return cv2.GaussianBlur(np.pad(a, pad, mode='wrap'), (0, 0), s)[p:-p, p:-p]


def norm01(a, lo=1, hi=99):
    p0, p1 = np.percentile(a[::2, ::2] if a.size > 1e6 else a, [lo, hi])
    return np.clip((a - p0) / max(p1 - p0, 1e-6), 0, 1).astype(np.float32)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def equalize(a):
    o = np.argsort(a, axis=None)
    r = np.empty(a.size, np.float32)
    r[o] = np.linspace(0, 1, a.size)
    return r.reshape(a.shape)


def fbm(n, seed=0, base=4, octaves=6, gain=0.5, aniso=(1, 1)):
    """Tileable fractal noise in 0..1, built in the frequency domain. aniso stretches along (x, y)."""
    rng = np.random.default_rng(seed)
    F = np.fft.rfft2(rng.standard_normal((n, n)).astype(np.float32))
    fy = np.fft.fftfreq(n)[:, None] * n * aniso[1]
    fx = np.fft.rfftfreq(n)[None, :] * n * aniso[0]
    f = np.sqrt(fx * fx + fy * fy)
    amp = np.where(f < base * 0.7, 0, (np.maximum(f, 1e-3) / base) ** (np.log2(gain) - 1.0)) * (f <= base * 2 ** octaves)
    return norm01(np.fft.irfft2(F * amp, s=(n, n)).real)


def worley(n, cells, seed=0, jitter=1.0):
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed)
    gy, gx = np.mgrid[0:cells, 0:cells]
    pts = (np.stack([gy, gx], -1).reshape(-1, 2) + 0.5 + (rng.random((cells * cells, 2)) - 0.5) * jitter) % cells
    q = (np.stack(np.mgrid[0:n, 0:n], -1).reshape(-1, 2) + 0.5) / n * cells
    d, i = cKDTree(pts, boxsize=cells).query(q, k=2, workers=-1)
    return d[:, 0].reshape(n, n).astype(np.float32), d[:, 1].reshape(n, n).astype(np.float32), i[:, 0].reshape(n, n)


def warp(a, dx, dy):
    n = a.shape[0]
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    return cv2.remap(a, (xx + dx) % n, (yy + dy) % n, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def grid(n):
    v = (np.arange(n, dtype=np.float32) + 0.5) / n
    return np.meshgrid(v, v)


def unit(n):
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)


def normal_from_height(h, strength=1.0):
    """OpenGL normal (y up the image). strength = height range in texels."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    return unit(np.stack([-dx, dy, np.ones_like(h)], -1)).astype(np.float32)


def blend_normals(a, b):
    return unit(np.stack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]], -1))


def scale_normal(n, k):
    n = n.copy()
    n[..., :2] *= k
    n[..., 2] = np.maximum(n[..., 2], 0.05)
    return unit(n)


def height_from_normal(n):
    """Tileable height whose slopes fit a normal map (Frankot-Chellappa)."""
    nz = np.maximum(n[..., 2], 0.25)
    gx, gy = -n[..., 0] / nz, n[..., 1] / nz
    N = n.shape[0]
    fx = np.fft.rfftfreq(N)[None, :] * 2 * np.pi
    fy = np.fft.fftfreq(N)[:, None] * 2 * np.pi
    d = fx ** 2 + fy ** 2
    d[0, 0] = 1
    F = (-1j * fx * np.fft.rfft2(gx) - 1j * fy * np.fft.rfft2(gy)) / d
    F[0, 0] = 0
    return np.fft.irfft2(F, s=(N, N)).astype(np.float32)


def ao_from_height(h, strength, radius=24, dirs=12):
    """Horizon-based occlusion of a tileable height field. strength = height range in texels."""
    N = h.shape[0]
    s = 512 if N > 512 else N
    k = s / N
    z = resize(h, s) * strength * k
    R = max(4, radius * k)
    steps = np.unique(np.round(np.geomspace(1, R, 10)).astype(int))
    occ = np.zeros_like(z)
    for i in range(dirs):
        a = (i + 0.5) / dirs * 2 * np.pi
        best = np.zeros_like(z)
        for t in steps:
            ox, oy = int(round(np.cos(a) * t)), int(round(np.sin(a) * t))
            d = np.hypot(ox, oy) or 1
            dz = np.roll(z, (oy, ox), (0, 1)) - z
            best = np.maximum(best, dz / np.sqrt(dz * dz + d * d) * (1 - 0.5 * (t / R) ** 2))
        occ += best
    return np.clip(resize(1 - occ / dirs, N), 0, 1)


def cavity(h, s):
    """0 on open surface, 1 in narrow crevices."""
    c = np.maximum(blur(h, s) - h, 0) + 0.5 * np.maximum(blur(h, s * 3) - h, 0)
    return np.clip(c / max(np.percentile(c, 98), 0.02), 0, 1).astype(np.float32)


def u8(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def webp(a, q=85, method=5, **kw):
    b = io.BytesIO()
    Image.fromarray(u8(a)).save(b, 'WEBP', quality=q, method=method, **kw)
    return b.getvalue()


def save(a, path, q=85, budget=None, qmin=70, **kw):
    """Writes a WebP, lowering quality toward qmin until it fits budget bytes."""
    while True:
        b = webp(a, q, **kw)
        if not budget or len(b) <= budget or q <= qmin:
            break
        q = max(qmin, q - 6)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(b)
    return len(b)
