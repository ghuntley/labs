"""Surfaces for the things people carry, from CC0 scans on Poly Haven and ambientCG plus drawn newsprint and creases.

  python3 surfaces.py   ->  assets/crowd/props.webp

Tiles of 256 px, one row per surface in the order of SURFACES (crowd/props.js reads the same order).
Four grey panels across: shade (0.5 leaves the colour unchanged), normal x, normal y, roughness offset.
"""
import io, json, os, sys, time, urllib.request, zipfile
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/the-matrix/assets/crowd'))
CACHE = os.path.join(os.environ.get('MX_CROWD_CACHE', '/tmp/mx-crowd-cache'), 'tex')
S = 256
NGAIN = 1.6

# name, source, share of the source tile used, shade contrast, normal strength
SURFACES = [
    ('leather', 'ph:brown_leather', 1.0, 1.3, 1.6),
    ('canvas', 'ph:rough_linen', 0.5, 1.4, 1.5),
    ('nylon', 'ph:bi_stretch', 1.0, 1.0, 1.2),
    ('paper', 'acg:Cardboard002', 1.0, 1.5, 1.5),
    ('news', 'acg:Paper001', 1.0, 1.0, 1.0),
    ('film', 'acg:Plastic006', 1.0, 1.0, 1.0),
    ('wicker', 'acg:Wicker004', 1.0, 1.2, 1.4),
    ('wool', 'ph:poly_wool_herringbone', 0.5, 1.2, 1.3),
    ('wood', 'ph:rough_wood', 1.0, 0.8, 1.2),
]


def fetch(url, name):
    p = os.path.join(CACHE, name)
    if os.path.exists(p) and os.path.getsize(p): return p
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for i in range(5):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (labs texture build)'}), timeout=120).read()
            open(p + '.part', 'wb').write(data); os.replace(p + '.part', p); return p
        except Exception:
            if i == 4: raise
            time.sleep(2 + 2 * i)


def load(src):
    kind, sid = src.split(':')
    if kind == 'acg':
        z = zipfile.ZipFile(fetch(f'https://ambientcg.com/get?file={sid}_1K-JPG.zip', sid + '.zip'))
        def get(k, mode):
            for n in z.namelist():
                if n.endswith(f'_{k}.jpg'): return Image.open(io.BytesIO(z.read(n))).convert(mode)
        return get('Color', 'RGB'), get('NormalGL', 'RGB'), get('Roughness', 'L')
    files = json.load(open(fetch(f'https://api.polyhaven.com/files/{sid}', f'{sid}/files.json')))
    def get(k, mode):
        if k not in files: return None
        f = files[k]['1k']; e = 'jpg' if 'jpg' in f else 'png'
        return Image.open(fetch(f[e]['url'], f'{sid}/{k}.{e}')).convert(mode)
    diff = next(k for k in files if k.lower().startswith(('diff', 'col')))
    return get(diff, 'RGB'), get('nor_gl', 'RGB'), get('Rough', 'L')


def tile(im, share):
    if share < 1:
        # a crop made tileable by cross-fading with its half-shifted self
        w = int(im.width * share); a = np.asarray(im.crop((0, 0, w, w)).resize((S, S), Image.LANCZOS), np.float32) / 255
        r = np.abs(np.linspace(-1, 1, S)); m = np.clip(1.6 - 2.2 * np.maximum(r[:, None], r[None]), 0, 1)
        if a.ndim == 3: m = m[..., None]
        return a * m + np.roll(a, (S // 2, S // 2), (0, 1)) * (1 - m)
    return np.asarray(im.resize((S, S), Image.LANCZOS), np.float32) / 255


def noise(seed, s):
    n = ndimage.gaussian_filter(np.random.default_rng(seed).standard_normal((S, S)), s, mode='wrap')
    return n / n.std()


def grad(h, k):
    return np.stack([-ndimage.sobel(h, 1, mode='wrap'), ndimage.sobel(h, 0, mode='wrap')], -1) * k


def creases(seed, n=40):
    """Height of crumpled film: facets between scattered points."""
    r = np.random.default_rng(seed); P = r.random((n, 2)) * S
    y, x = np.mgrid[0:S, 0:S]
    d, i = cKDTree(P, boxsize=S).query(np.stack([x.ravel(), y.ravel()], 1), k=2)
    edge = (d[:, 1] - d[:, 0]).reshape(S, S)
    tilt = r.standard_normal((n, 2))
    rel = (np.stack([x.ravel(), y.ravel()], 1) - P[i[:, 0]] + S / 2) % S - S / 2
    h = (rel * tilt[i[:, 0]]).sum(1).reshape(S, S) * 0.05 - np.exp(-edge / 3) * 0.6
    return ndimage.gaussian_filter(h, 1.2, mode='wrap')


def newsprint(seed=3):
    r = np.random.default_rng(seed); K = 4; W = S * K
    im = Image.new('L', (W, W), 255); d = ImageDraw.Draw(im)
    d.rectangle((40, 36, W - 40, 120), fill=40)
    for x in range(60, W - 80, 70):
        d.rectangle((x, 50, x + 40, 106), fill=230); d.rectangle((x + int(r.integers(8, 20)), 62 + int(r.integers(0, 14)), x + 30, 80 + int(r.integers(0, 14))), fill=40)
    d.rectangle((40, 140, W - 40, 146), fill=60)
    cols, cw = 5, (W - 80) // 5
    d.rectangle((40, 250, 40 + cw * 3 - 16, 560), fill=120)
    for _ in range(14):
        x, y, q = r.integers(40, 40 + cw * 3 - 100), r.integers(250, 480), r.integers(30, 90)
        d.ellipse((x, y, x + q * 1.5, y + q), fill=int(r.integers(60, 190)))
    d.rectangle((40, 170, 40 + cw * 3 - 16, 225), fill=30)
    for c in range(cols):
        x0 = 40 + c * cw; y = 580 if c < 3 else 170
        while y < W - 40:
            if r.random() < 0.04: d.rectangle((x0, y, x0 + cw - 20, y + 22), fill=40); y += 34; continue
            x = x0
            while x < x0 + cw - 40:
                w = int(r.integers(12, 50)); d.rectangle((x, y, min(x + w, x0 + cw - 16), y + 7), fill=70); x += w + 8
            y += 14
    return np.asarray(im.resize((S, S), Image.LANCZOS), np.float32) / 255


def build():
    rows = []
    for name, src, share, con, nk in SURFACES:
        c, n, r = load(src)
        L = tile(c, share) @ np.array([0.3, 0.59, 0.11], np.float32)
        shade = 1 + (L / max(L.mean(), 1e-3) - 1) * con
        N = (tile(n, share)[..., :2] - 0.5) * 2 * nk if n else np.zeros((S, S, 2), np.float32)
        R = tile(r, share) if r else np.full((S, S), 0.5, np.float32)
        R = (R - R.mean()) * 1.5
        if name == 'news':
            shade = shade * (0.25 + 0.95 * newsprint()); N = N + grad(noise(5, 14), 0.15)
        elif name == 'film':
            h = creases(7, 30) + creases(8, 90) * 0.4
            N = grad(h, 0.12); shade = 1 + 0.05 * noise(9, 10) + 0.04 * h; R = 0.1 * noise(10, 8)
        elif name in ('canvas', 'nylon', 'paper', 'leather'):
            # broad creasing and wear over the scan
            k = dict(canvas=0.9, nylon=1.3, paper=0.25, leather=0.5)[name]
            fold = 1 - np.abs(noise(len(name), (18, 7)))
            h = fold * k + noise(20 + len(name), 12) * 0.5 * k
            N = N + grad(h, 0.22)
            shade = shade * (1 + 0.07 * noise(40 + len(name), 16) - 0.05 * k * (fold - 0.2))
            R = R + 0.08 * noise(60 + len(name), 14)
        rows.append(np.concatenate([shade * 0.5, N[..., 0] * NGAIN * 0.5 + 0.5, N[..., 1] * NGAIN * 0.5 + 0.5, R + 0.5], 1))
    a = (np.clip(np.concatenate(rows, 0), 0, 1) * 255 + 0.5).astype(np.uint8)
    f = os.path.join(OUT, 'props.webp')
    Image.fromarray(a).save(f, quality=70, method=6)
    print('props.webp', os.path.getsize(f) // 1024, 'K')


if __name__ == '__main__':
    build()
