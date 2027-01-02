"""CC0 surface scans, fetched once into a cache. Sources: Poly Haven (polyhaven.com) and ambientCG
(ambientcg.com), both CC0 1.0. Every id used is credited in assets/machines/CREDITS.md.

    python3 tests/the-matrix/machines/scans.py      # fetch everything the builds use

Scans are kept as .npy beside the downloads, so Blender's Python can read them without Pillow."""
import os, sys, json, io, zipfile, subprocess, urllib.request
import numpy as np

CACHE = os.environ.get('MX_SCANS', '/tmp/mx-scans')
F = np.float32
# id -> (source, resolution)
USED = {
    'Metal063': ('acg', '1K'),            # dark, oily aged steel
    'Metal064': ('acg', '1K'),            # damaged, rusting steel
    'rusty_metal_02': ('ph', '1k'),       # streaked wear
}


def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path): return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for k in range(4):
        try:
            b = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-matrix-build/1.0'}), timeout=180).read(); break
        except Exception:
            if k == 3: raise
    open(path + '.part', 'wb').write(b); os.replace(path + '.part', path); return path


def _prepare(i, src, res, size=1024):
    from PIL import Image
    d = f'{CACHE}/{i}'; out = {}
    def load(f, mode):
        im = Image.open(f); im = im.convert(mode).resize((size, size), Image.LANCZOS); return np.asarray(im, np.uint8)
    if src == 'ph':
        f = json.load(open(fetch(f'https://api.polyhaven.com/files/{i}', f'{d}/files.json')))
        def get(*ks):
            m = next((f[k][res] for k in ks if k in f and res in f[k]), None)
            if not m: return None
            u = (m.get('jpg') or m.get('png'))['url']; return fetch(u, f'{d}/{os.path.basename(u)}')
        for key, ks, mode in (('c', ('Diffuse', 'diff'), 'RGB'), ('n', ('nor_gl',), 'RGB'), ('h', ('Displacement',), 'L'), ('arm', ('arm',), 'RGB')):
            p = get(*ks)
            if p: out[key] = load(p, mode)
        if 'arm' in out: a = out.pop('arm'); out['ao'], out['r'], out['m'] = a[..., 0], a[..., 1], a[..., 2]
        else:
            p = get('Rough'); out['r'] = load(p, 'L')
    else:
        z = zipfile.ZipFile(fetch(f'https://ambientcg.com/get?file={i}_{res}-JPG.zip', f'{d}/{i}.zip'))
        for name in z.namelist():
            for key, suf, mode in (('c', '_Color.jpg', 'RGB'), ('n', '_NormalGL.jpg', 'RGB'), ('h', '_Displacement.jpg', 'L'), ('r', '_Roughness.jpg', 'L'),
                                   ('m', '_Metalness.jpg', 'L'), ('ao', '_AmbientOcclusion.jpg', 'L'), ('o', '_Opacity.jpg', 'L')):
                if name.endswith(suf): out[key] = load(io.BytesIO(z.read(name)), mode)
    np.savez(f'{d}/maps.npz', **out)


_mem = {}


def scan(i):
    """{c (sRGB), n (OpenGL, -1..1), h, r, m, ao} as float arrays."""
    if i in _mem: return _mem[i]
    p = f'{CACHE}/{i}/maps.npz'
    if not os.path.exists(p):
        try: import PIL  # noqa
        except ImportError: subprocess.check_call([os.environ.get('PYTHON', 'python3'), os.path.abspath(__file__), i])
        else: _prepare(i, *USED.get(i, ('acg', '1K') if i[0].isupper() else ('ph', '1k')))
    z = np.load(p); m = {k: z[k].astype(F) / 255 for k in z.files}
    if 'n' in m: m['n'] = m['n'] * 2 - 1
    _mem[i] = m; return m


def at(img, u, v):
    """Bilinear, wrapping lookup."""
    H, W = img.shape[:2]; x = (u % 1) * W; y = (v % 1) * H
    x0 = x.astype(int) % W; y0 = y.astype(int) % H; x1 = (x0 + 1) % W; y1 = (y0 + 1) % H
    fx = (x - np.floor(x)).astype(F); fy = (y - np.floor(y)).astype(F)
    if img.ndim == 3: fx = fx[:, None]; fy = fy[:, None]
    return (img[y0, x0] * (1 - fx) + img[y0, x1] * fx) * (1 - fy) + (img[y1, x0] * (1 - fx) + img[y1, x1] * fx) * fy


def tri(img, P, N, tile, off=0.0):
    """Triplanar lookup in object space."""
    w = np.abs(N) ** 4; w /= w.sum(1, keepdims=True) + 1e-6; q = P / tile + off
    out = 0
    for a, (i, j) in enumerate(((2, 1), (0, 2), (0, 1))):
        s = at(img, q[:, i] + a * 0.37, -q[:, j] + a * 0.61)
        out = out + s * (w[:, a:a + 1] if img.ndim == 3 else w[:, a])
    return out


def tri_bump(img, P, N, tile, off=0.0):
    """World-space perturbation of N from a scanned normal map."""
    w = np.abs(N) ** 4; w /= w.sum(1, keepdims=True) + 1e-6; q = P / tile + off
    d = np.zeros_like(P)
    for a, (i, j) in enumerate(((2, 1), (0, 2), (0, 1))):
        s = at(img, q[:, i] + a * 0.37, -q[:, j] + a * 0.61)
        d[:, i] += s[:, 0] * w[:, a]; d[:, j] += s[:, 1] * w[:, a]
    return d - N * (d * N).sum(1, keepdims=True)


if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    ids = sys.argv[1:] or list(USED)
    with ThreadPoolExecutor(4) as ex: list(ex.map(scan, ids))
    for i in ids: print(i, {k: round(float(v.mean()), 2) for k, v in scan(i).items()})
