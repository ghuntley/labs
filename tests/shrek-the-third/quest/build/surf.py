"""High-resolution tiling surfaces for the places the camera lingers on, from CC0 scans.

  PYTHONPATH=/tmp/py python3 tests/shrek-the-third/quest/build/surf.py [name ...]

Writes assets/quest/hero/s-<name>.webp and s-<name>-n.webp (normal x, y and height) in the layout of the shared library.
"""
import sys, os
import numpy as np
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch
from skin import read, resize, save, recolour, luma, manifest, OUT

# name: dict(src, tile (m), px, col, keep, k, r=(lo, hi), like, pom, rot, flat)
SURF = {
    'deck': dict(src='weathered_brown_planks', tile=3.2, px=1536, npx=1024, q=72, col='#80745a', keep=.35, k=1.05, r=(.5, .85), like='planks_worn', pom=.02),
    'stump': dict(src='bark_brown_01', tile=2.6, px=1024, npx=768, q=74, col='#a08468', keep=.3, k=.95, r=(.72, .95), like='bark', pom=.04),
    'earth': dict(src='forest_ground_04', tile=2.6, px=1024, npx=512, q=55, nq=60, col='#8a7054', keep=.5, k=1.35, flat=.6, r=(.75, .98), like='dirt'),
    'turf': dict(src='sparse_grass', tile=2.4, px=1024, npx=512, q=55, nq=60, col='#6e6a34', keep=.55, k=1.3, flat=.6, r=(.75, .98), like='grass'),
    'crag': dict(src='rock_face_03', tile=4., px=1024, npx=768, q=70, nq=70, col='#857a6e', keep=.45, k=1.25, flat=.5, r=(.7, .95), like='rock'),
    'oakbark': dict(src='bark_willow_02', tile=1.8, px=768, npx=512, q=70, nq=70, col='#6e5c4e', keep=.5, k=1.2, flat=.5, r=(.75, .98), like='bark'),
    'cellwall': dict(src='medieval_blocks_03', tile=2.6, px=1024, npx=768, q=60, nq=65, col='#6e6c6c', keep=.35, k=1.3, flat=.4, r=(.7, .95), like='castle_stone', pom=.05),
    'cellfloor': dict(src='rock_tile_floor', tile=3., px=1024, npx=768, q=55, nq=60, col='#6a6662', keep=.3, k=.8, flat=.5, r=(.55, .9), like='flagstone', pom=.03),
}


def build(name):
    s = SURF[name]; n = s.get('px', 1024); f = fetch.tex(s['src'], '2k' if n > 1024 or os.path.exists(f'{fetch.CACHE}/{s["src"]}/2k.ok') else '1k')
    c = read(f['d'], n); nor = read(f['n'], n)
    ao = read(f['ao'], n, 'L') if 'ao' in f else np.ones((n, n), np.float32)
    r = read(f['r'], n, 'L') if 'r' in f else np.full((n, n), .8, np.float32)
    h = read(f['h'], n, 'L') if 'h' in f else luma(c)
    c = c * (.55 + .45 * ao[..., None])
    if s.get('rot'):
        c, nor, r, h = (np.ascontiguousarray(np.rot90(a)) for a in (c, nor, r, h)); nor = np.dstack([1 - nor[..., 1], nor[..., 0], nor[..., 2]])
    if s.get('flat'):  # even out broad blotches that would show the repeat
        low = np.dstack([nd.gaussian_filter(c[..., i], n / 6, mode='wrap') for i in range(3)]); c = c / np.maximum(low, .02) * (low * (1 - s['flat']) + c.reshape(-1, 3).mean(0) * s['flat'])
    if s.get('col'): c = recolour(c, s['col'], s.get('keep', .4), s.get('k', 1.))
    if 'sat' in s: l = luma(c)[..., None]; c = l + (c - l) * s['sat']
    c = np.clip(c * s.get('gain', 1.), 0, 1)
    h = h - nd.gaussian_filter(h, n / 8, mode='wrap') * .6; h = nd.gaussian_filter(h, n / 700, mode='wrap')
    lo, hi = np.percentile(h, [1.5, 99.3]); h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    a, b = s.get('r', (.7, .95)); lo, hi = np.percentile(r, [2, 98])
    r = a + (b - a) * np.clip((r - lo) / max(hi - lo, .02), 0, 1) if hi - lo > .02 else a + (b - a) * (1 - h)
    m = s.get('npx', min(n, 1024))
    tot = save(c, f'{OUT}/s-{name}.webp', s.get('q', 78))
    N = resize(nor, m); tot += save(np.dstack([N[..., 0], N[..., 1], resize(h, m)]), f'{OUT}/s-{name}-n.webp', s.get('nq', 78))
    lin = c ** 2.2; L = luma(lin)
    X = np.stack([np.ones(h.size), h.ravel(), L.ravel()], 1)[::7]; y = r.ravel()[::7]
    co = np.linalg.solve(X.T @ X + np.diag([0, 1e-2, 1e-3]) * len(y) * .05, X.T @ y)
    co[1:] = np.clip(co[1:], -3, 3); co[0] = y.mean() - co[1] * X[:, 1].mean() - co[2] * X[:, 2].mean()
    e = dict(tile=s['tile'], mean=[round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)], r=[round(float(v), 3) for v in (*co, r.mean())], like=s.get('like', 'rock'), src=s['src'])
    if 'pom' in s: e['pom'] = s['pom']
    manifest(name, e, 'SURF'); print(f'{name}: {tot // 1024} KB')


if __name__ == '__main__':
    for k in sys.argv[1:] or SURF: build(k)
