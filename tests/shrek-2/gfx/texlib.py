"""Helpers for tileable texture work. Images are float arrays in 0..1, row 0 at the top."""
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from fetch import maps

N = 1024


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def lum(a):
    return a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114


def load(path, n=N, mode='RGB'):
    im = Image.open(path)
    if im.mode in ('I;16', 'I'):
        a = np.asarray(im, np.float32); a = a / max(a.max(), 1)
        a = cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA)
        return a if mode == 'L' else np.dstack([a] * 3)
    im = im.convert(mode)
    if im.size != (n, n):
        im = im.resize((n, n), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def scan(src, n=N):
    m = maps(src, ('color', 'normal', 'rough', 'ao', 'height', 'metal', 'emit'))
    s = {'c': load(m['color'], n)}
    s['n'] = load(m['normal'], n)[..., :2] * 2 - 1 if 'normal' in m else None
    arm = load(m['arm'], n) if 'arm' in m else None
    s['r'] = load(m['rough'], n, 'L') if 'rough' in m else (arm[..., 1] if arm is not None else np.full((n, n), .7, np.float32))
    s['ao'] = load(m['ao'], n, 'L') if 'ao' in m else (arm[..., 0] if arm is not None else None)
    s['h'] = load(m['height'], n, 'L') if 'height' in m else None
    if 'metal' in m:
        s['metal'] = load(m['metal'], n, 'L')
    if 'emit' in m:
        s['emit'] = load(m['emit'], n)
    return s


def blur(a, s):
    if s <= 0:
        return a
    if a.ndim == 3:
        return np.dstack([ndimage.gaussian_filter(a[..., i], s, mode='wrap') for i in range(a.shape[2])])
    return ndimage.gaussian_filter(a, s, mode='wrap')


def norm(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi])
    return np.clip((a - l) / max(h - l, 1e-6), 0, 1).astype(np.float32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)):
        t = t[..., None]
    return a + (b - a) * t


def grid(n=N):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    return (x + .5) / n, (y + .5) / n


def noise(n=N, f=4, seed=0, oct=4, gain=.5, aniso=(1, 1)):
    """Tileable fractal noise in 0..1 with about f features across."""
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(n)[:, None] * n / aniso[1]
    fx = np.fft.rfftfreq(n)[None, :] * n / aniso[0]
    r = np.sqrt(fx ** 2 + fy ** 2)
    amp = np.zeros_like(r)
    for o in range(oct):
        c = f * 2 ** o
        amp += gain ** o * np.exp(-((r - c) / (c * .5)) ** 2) / c
    spec = (rng.standard_normal(r.shape) + 1j * rng.standard_normal(r.shape)) * amp
    a = np.fft.irfft2(spec, s=(n, n)).astype(np.float32)
    return np.clip(a / (a.std() * 5 + 1e-9) + .5, 0, 1)


def white(n=N, seed=0):
    return np.random.default_rng(seed).random((n, n)).astype(np.float32)


def warp(a, dx, dy):
    """Sample a tileable image offset by dx, dy pixels."""
    n = a.shape[0]
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    return cv2.remap(a, ((x + dx) % n).astype(np.float32), ((y + dy) % n).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def voronoi(n, count, seed=0, pts=None, dx=None, dy=None):
    """Tileable cells -> (d1, d2, id, offset to centre) in 0..1 units."""
    rng = np.random.default_rng(seed)
    if pts is None:
        pts = rng.random((count, 2))
    pts = np.asarray(pts) % 1
    tree = cKDTree(pts, boxsize=1.0)
    x, y = grid(n)
    if dx is not None:
        x, y = (x + dx) % 1, (y + dy) % 1
    q = np.stack([x.ravel(), y.ravel()], 1).astype(np.float64) % 1.0
    q = np.minimum(q, 1 - 1e-9)
    d, i = tree.query(q, k=2, workers=-1)
    off = pts[i[:, 0]] - q
    off -= np.round(off)
    return (d[:, 0].reshape(n, n).astype(np.float32), d[:, 1].reshape(n, n).astype(np.float32), i[:, 0].reshape(n, n),
            off.reshape(n, n, 2).astype(np.float32))


def normals(h, strength):
    """OpenGL tangent-space xy from a height field. strength = depth / width of the tile."""
    n = h.shape[0]
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * n * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * n * strength
    nx, ny = -gx, gy
    l = np.sqrt(nx ** 2 + ny ** 2 + 1)
    return np.dstack([nx / l, ny / l]).astype(np.float32)


def cavity(h, s=6, k=3.0):
    return np.clip(1 - np.maximum(blur(h, s) - h, 0) * k, 0, 1)


def grade(c, target=None, sat=1.0, con=1.0, keep=0.0, flat=0.0):
    """Move a scan's mean colour to `target` (sRGB hex), keeping its variation."""
    c = c.astype(np.float32)
    if flat > 0:
        low = blur(c, c.shape[0] / 8)
        c = c - (low - c.mean((0, 1))) * flat
    mu = c.mean((0, 1))
    c = mu + (c - mu) * con
    g = lum(c)[..., None]
    c = g + (c - g) * sat
    if target is not None:
        t = hexc(target) if isinstance(target, str) else np.asarray(target, np.float32)
        mu = c.mean((0, 1))
        # scale in a roughly linear space so dark scans keep their contrast
        lin = np.maximum(c, 0) ** 2.2
        out = (lin * (t ** 2.2 / np.maximum(lin.mean((0, 1)), 1e-4))) ** (1 / 2.2)
        c = out * (1 - keep) + (c + (t - mu)) * keep
    return np.clip(c, 0, 1).astype(np.float32)


def ramp(t, *cols):
    """Map 0..1 through a list of colours."""
    cols = np.array([hexc(c) if isinstance(c, str) else c for c in cols], np.float32)
    x = np.clip(t, 0, 1) * (len(cols) - 1)
    i = np.minimum(x.astype(int), len(cols) - 2)
    f = (x - i)[..., None]
    return cols[i] * (1 - f) + cols[i + 1] * f


def tile(a, k):
    return np.tile(a, (k, k) + ((1,) if a.ndim == 3 else ()))


def resize(a, n):
    if a.shape[0] == n:
        return a
    return cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA if n < a.shape[0] else cv2.INTER_CUBIC)


def shift(a, dx, dy):
    return np.roll(np.roll(a, int(dy), 0), int(dx), 1)
