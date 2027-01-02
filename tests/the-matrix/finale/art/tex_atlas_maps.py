"""Surface maps for the decal and sign atlases, laid out from atlas.json so the colour atlases stay as they are.
Glass, water and blood are smooth, paper and rugs rough, iron covers metallic.
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_atlas_maps.py"""
import os, sys, json, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *

A = json.load(open(os.path.join(HERE, 'atlas.json')))
keys = list(A); split = keys.index('station')
DECALS, SIGNS = keys[:split], keys[split:]

# (pattern, roughness, metalness, relief)
DEC = [(r'puddle', .06, 0, 0), (r'blood|smear', .22, 0, .3), (r'manhole|drain', .55, .9, 1.5), (r'stain|leak|base', .7, 0, 0), (r'crack|crater|holes', .95, 0, -1.2),
       (r'graf|tag|stencil|condemned|stexit|arrow|standclear', .6, 0, .15), (r'tape', .4, 0, .2), (r'glasscrack', .3, 0, .5), (r'.', .85, 0, .3)]
SIG = [(r'win|shop|screen|tv|trainno|bus|lift', .12, 0, 0), (r'vend|map|hoard|clock|keypad', .25, 0, .3), (r'poster|news|notice|lease|price|carton', .85, 0, .4),
       (r'rug', .95, 0, 1.2), (r'door', .55, 0, 1.5), (r'vent|ac|dial|n[0-9]', .4, .8, 1.2), (r'st_|oneway|stop|nopark|danger|keepout', .4, 0, .4),
       (r'shelf', .7, 0, 1.0), (r'art', .7, 0, .5), (r'.', .5, 0, .5)]


def maps(name, names, table, n=1024, rough=.8):
    im = Image.open(os.path.join(OUT, name + '_c.webp')); W, H = im.size
    c = arr(im.convert('RGBA').resize((n, n), Image.LANCZOS)); lum = c[..., :3].mean(-1)
    R = np.full((n, n), rough, np.float32); M = np.zeros((n, n), np.float32); Hh = np.zeros((n, n), np.float32)
    grain = fbm(n, 16, 5, 71); fine = fbm(n, 128, 2, 72)
    for k in names:
        x0, y0, x1, y1, _ = A[k]; a, b, e, f = int(x0 * n), int(y0 * n), int(np.ceil(x1 * n)), int(np.ceil(y1 * n))
        r, m, rel = next(t[1:] for t in table if re.match(t[0], k))
        sl = (slice(max(b - 1, 0), f + 1), slice(max(a - 1, 0), e + 1)); L = lum[sl]
        if not L.size: continue
        smudge = sstep(.45, .85, grain[sl])
        R[sl] = np.clip(r + (smudge * .25 if r < .3 else (grain[sl] - .5) * .2), .04, 1)
        M[sl] = m * (1 - .5 * smudge)
        if rel:
            src = c[sl][..., 3] if name == 'decal' else L - L.mean()
            Hh[sl] = ndimage.gaussian_filter(src, .8) * rel
    R = np.clip(R + (fine - .5) * .06, 0, 1)
    if name != 'decal': save(name + '_n', normal_map(Hh + (fine - .5) * .08 * (R > .3), 3), 70)
    save(name + '_o', np.dstack([np.ones_like(R), R, M]), 75, 512)


if __name__ == '__main__':
    maps('decal', DECALS, DEC, rough=.9); maps('signs', SIGNS, SIG)
    manifest()
