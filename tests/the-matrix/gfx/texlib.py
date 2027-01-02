"""Helpers for building the gfx texture library: CC0 downloads, tileable noise, packing.

Needs numpy, scipy and Pillow:  pip install --target /tmp/py numpy scipy pillow ; PYTHONPATH=/tmp/py python3 ...
Downloads are cached in $MX_CACHE (default /tmp/mx-gfx-cache) and never committed.
"""
import io, json, os, time, zipfile, urllib.request
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../..'))
OUT = os.path.join(REPO, 'games/the-matrix/assets/gfx')
CACHE = os.environ.get('MX_CACHE', '/tmp/mx-gfx-cache')
os.makedirs(CACHE, exist_ok=True)


def fetch(url, name):
    p = os.path.join(CACHE, name)
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return p
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for i in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (labs texture build)'})
            data = urllib.request.urlopen(req, timeout=120).read()
            with open(p + '.part', 'wb') as f:
                f.write(data)
            os.replace(p + '.part', p)
            return p
        except Exception as e:
            if i == 4:
                raise
            time.sleep(2 + 3 * i)


def _img(src, size, mode):
    im = Image.open(src)
    if im.mode in ('I;16', 'I', 'I;16B'):
        a = np.asarray(im).astype(np.float32) / 65535.0
        im = Image.fromarray((a * 255).astype(np.uint8))
    im = im.convert(mode)
    if im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0


def source_info(src):
    kind, sid = src.split(':')
    if kind == 'ph':
        info = json.load(open(fetch(f'https://api.polyhaven.com/info/{sid}', f'ph/{sid}/info.json')))
        return dict(name=info['name'], site='Poly Haven', url=f'https://polyhaven.com/a/{sid}',
                    authors=', '.join(info.get('authors', {}).keys()), size=(info.get('dimensions') or [2000])[0] / 1000)
    return dict(name=sid, site='ambientCG', url=f'https://ambientcg.com/view?id={sid}', authors='ambientCG (Lennart Demes)', size=0)


def load_source(src, size=1024):
    """Return dict of float maps: c (sRGB HxWx3), n (GL -1..1 HxWx3), r, ao, m, h, a (HxW or None)."""
    kind, sid = src.split(':')
    out = dict(c=None, n=None, r=None, ao=None, m=None, h=None, a=None)
    if kind == 'ph':
        files = json.load(open(fetch(f'https://api.polyhaven.com/files/{sid}', f'ph/{sid}/files.json')))

        def get(keys, mode):
            for k in keys:
                if k in files and '1k' in files[k]:
                    f = files[k]['1k']
                    ext = 'jpg' if 'jpg' in f else 'png'
                    return _img(fetch(f[ext]['url'], f'ph/{sid}/{k}.{ext}'), size, mode)
            return None
        diff = [k for k in files if k.lower().startswith(('diff', 'col'))]
        out['c'] = get(['Diffuse'] + diff, 'RGB')
        out['n'] = get(['nor_gl'], 'RGB')
        arm = get(['arm'], 'RGB')
        if arm is not None:
            out['ao'], out['r'] = arm[..., 0], arm[..., 1]
            if arm[..., 2].max() > 0.05:
                out['m'] = arm[..., 2]
        else:
            out['r'] = get(['Rough', 'rough'], 'L')
            out['ao'] = get(['AO'], 'L')
            out['m'] = get(['Metal'], 'L')
        out['h'] = get(['Displacement'], 'L')
    else:
        z = zipfile.ZipFile(fetch(f'https://ambientcg.com/get?file={sid}_1K-JPG.zip', f'acg/{sid}.zip'))
        names = z.namelist()

        def get(suffix, mode):
            for n in names:
                if n.endswith(f'_{suffix}.jpg') or n.endswith(f'_{suffix}.png'):
                    return _img(io.BytesIO(z.read(n)), size, mode)
            return None
        out['c'] = get('Color', 'RGB')
        out['n'] = get('NormalGL', 'RGB')
        out['r'] = get('Roughness', 'L')
        out['ao'] = get('AmbientOcclusion', 'L')
        out['m'] = get('Metalness', 'L')
        out['h'] = get('Displacement', 'L')
        out['a'] = get('Opacity', 'L')
    if out['n'] is not None:
        out['n'] = out['n'] * 2 - 1
    return out


# ------------------------------------------------------------------ colour
def to_lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def luma(c):
    return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722


def recolor(c, target=None, sat=1.0, contrast=1.0, keep=0.0):
    """Work in linear. sat scales chroma; target (sRGB hex) sets the mean colour.
    keep retains that fraction of the original chroma variation around the target."""
    l = to_lin(c)
    y = luma(l)[..., None]
    l = y + (l - y) * sat
    if contrast != 1.0:
        m = l.mean((0, 1), keepdims=True)
        l = m * np.maximum(l / np.maximum(m, 1e-4), 0) ** contrast
    if target is not None:
        t = to_lin(hexc(target))
        m = l.mean((0, 1), keepdims=True)
        y = luma(l)[..., None]
        ym = max(float(luma(m).mean()), 1e-4)
        flat = t * (y / ym)
        rel = t * (l / np.maximum(m, 1e-4))
        l = flat * (1 - keep) + rel * keep
    return to_srgb(l)


# ------------------------------------------------------------------ tileable noise
def blur(a, s):
    if s <= 0:
        return a
    if a.ndim == 3:
        return ndimage.gaussian_filter(a, (s, s, 0), mode='wrap')
    return ndimage.gaussian_filter(a, s, mode='wrap')


def norm01(a, lo=1, hi=99):
    p0, p1 = np.percentile(a, [lo, hi])
    return np.clip((a - p0) / max(p1 - p0, 1e-6), 0, 1).astype(np.float32)


def fbm(n, seed=0, base=4, octaves=6, gain=0.5, aniso=(1, 1)):
    """Tileable fractal noise in 0..1 built in the frequency domain."""
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((n, n)).astype(np.float32)
    F = np.fft.rfft2(w)
    fy = np.fft.fftfreq(n)[:, None] * n * aniso[1]
    fx = np.fft.rfftfreq(n)[None, :] * n * aniso[0]
    f = np.sqrt(fx * fx + fy * fy)
    beta = -np.log2(gain)
    amp = np.where(f < base * 0.7, 0, (np.maximum(f, 1e-3) / base) ** (-beta - 1.0))
    amp = amp * (f <= base * 2 ** octaves)
    return norm01(np.fft.irfft2(F * amp, s=(n, n)).real)


def vnoise(n, cells, seed=0):
    """Tileable smooth value noise."""
    rng = np.random.default_rng(seed)
    cy, cx = (cells, cells) if isinstance(cells, int) else cells
    g = rng.random((cy, cx)).astype(np.float32)
    return np.clip(ndimage.zoom(g, (n / cy, n / cx), order=3, mode='grid-wrap', grid_mode=True), 0, 1)


def worley(n, cells, seed=0, jitter=1.0):
    """Tileable cellular noise. Returns (F1, F2, id) in cell units."""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed)
    gy, gx = np.mgrid[0:cells, 0:cells]
    pts = (np.stack([gy, gx], -1).reshape(-1, 2) + 0.5 + (rng.random((cells * cells, 2)) - 0.5) * jitter) % cells
    tree = cKDTree(pts, boxsize=cells)
    q = (np.stack(np.mgrid[0:n, 0:n], -1).reshape(-1, 2) + 0.5) / n * cells
    d, i = tree.query(q, k=2)
    return d[:, 0].reshape(n, n).astype(np.float32), d[:, 1].reshape(n, n).astype(np.float32), i[:, 0].reshape(n, n)


def warp(a, dx, dy):
    n = a.shape[0]
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    co = [yy + dy, xx + dx]
    if a.ndim == 3:
        return np.stack([ndimage.map_coordinates(a[..., i], co, order=1, mode='grid-wrap') for i in range(a.shape[2])], -1)
    return ndimage.map_coordinates(a, co, order=1, mode='grid-wrap')


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grid(n):
    v = (np.arange(n, dtype=np.float32) + 0.5) / n
    return np.meshgrid(v, v)


def normal_from_height(h, strength=1.0):
    """GL normal map (y up) from a tileable height field."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def blend_normals(a, b):
    n = np.stack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]], -1)
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-5)


def scale_normal(n, k):
    n = n.copy()
    n[..., :2] *= k
    n[..., 2] = np.maximum(n[..., 2], 0.05)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def ao_from_height(h, s=6, k=2.0):
    return np.clip(1 - np.maximum(blur(h, s) - h, 0) * k - np.maximum(blur(h, s * 4) - h, 0) * k * 0.5, 0, 1)


def flatten(c, amount=0.5, s=None):
    """Remove low-frequency blotches that make tiling obvious."""
    s = s or c.shape[0] / 8
    l = to_lin(c)
    low = blur(l, s)
    m = l.mean((0, 1), keepdims=True)
    return to_srgb(l * (m / np.maximum(low, 1e-4)) ** amount)


def resize(a, n):
    if a is None or a.shape[0] == n:
        return a
    if a.ndim == 2:
        return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((n, n), Image.LANCZOS))
    return np.stack([resize(a[..., i], n) for i in range(a.shape[2])], -1)


def save(a, path, q=80, lossless=False, method=5):
    a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im = Image.fromarray(a)
    if lossless:
        im.save(path, 'WEBP', lossless=True, quality=100, method=4, exact=True)
    else:
        im.save(path, 'WEBP', quality=q, method=method, alpha_quality=80)
    return os.path.getsize(path)
