"""Tileable relief for the dunes, from scanned CC0 sand (ambientCG): wind ripples, sand churned by feet, and fine grain.
  python3 tests/spaceballs/sets/sand.py [--preview out.jpg]
Writes assets/sets/sand_r.webp and sand_t.webp (normal x, normal y along +v, height) and sand_g.webp (grain tone, ripple tone, trodden tone).
"""
import sys, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../fleet'))
from surfaces import maps, blur, GAME

N = 1024
RIPPLE, TROD, GRAIN = 'acg:Ground097', 'acg:Ground080', 'acg:Ground101'


def load(src, k, n=N):
    p = maps(src)[k]; im = Image.open(p).convert('RGB' if k == 'nor_gl' else 'L')
    if im.size != (n, n): im = im.resize((n, n), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def norm(h, lo=.5, hi=99.5):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / (b - a), 0, 1)


def relief(src, strength, drift=6, soft=1.5):
    """Normals scaled to a common slope, and a height field without its broad drift."""
    n = load(src, 'nor_gl')[..., :2] * 2 - 1
    n = n * (strength / max(n.std(), 1e-3))
    h = blur(load(src, 'Displacement'), soft); h = norm(h - blur(h, N / drift))
    return n, h


def tone(src, n, spread):
    c = load(src, 'Diffuse', n); c = c - blur(c, n / 8)
    return np.clip(.5 + c / max(c.std(), 1e-4) * spread, 0, 1)


def save(a, path, q=80):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=q, method=6)
    print(path, os.path.getsize(path) // 1024, 'K')


def pack(n, h): return np.dstack([n * .5 + .5, h])


if __name__ == '__main__':
    out = f'{GAME}/assets/sets/'
    rn, rh = relief(RIPPLE, .2, 5)
    tn, th = relief(TROD, .2, 8, 1.2)
    save(pack(rn, rh), out + 'sand_r.webp'); save(pack(tn, th), out + 'sand_t.webp')
    g = np.dstack([tone(GRAIN, 512, .12), tone(RIPPLE, 512, .1), tone(TROD, 512, .1)])
    save(g, out + 'sand_g.webp', 75)
    if '--preview' in sys.argv:
        sh = lambda n: np.clip(.55 + (n[..., 0] * .5 + n[..., 1] * .8) * 1.2, 0, 1)
        Image.fromarray((np.hstack([sh(rn), sh(tn)]) * 255).astype(np.uint8)).resize((1400, 700)).save(sys.argv[sys.argv.index('--preview') + 1])
