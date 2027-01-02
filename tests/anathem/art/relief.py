"""Builds the height maps that parallax occlusion mapping marches through.
  <name>_h.webp  height, white at the outer surface of the mesh
Broad drift in a scan is levelled so that the relief reads evenly, and the
result is softened just enough to keep marched edges clean."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import SRC, TEX

OUT = os.environ.get('AN_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/anathem/assets'))
N = 512
# How each scan is read: radius (px) of the drift to level, blur (px), share of the
# top pressed flat, and a curve (>1 keeps more of the surface near the top).
SHAPE = {'ashlar': (40, 1.0, 0.35, 0.8), 'flag': (40, 1.0, 0.35, 0.8), 'marble': (12, 1.5, 0.4, 0.8), 'mosaic': (30, 0.8, 0.3, 1.0),
         'cobble': (40, 1.0, 0.08, 0.9), 'block': (80, 0.9, 0.15, 0.8), 'brick': (40, 0.9, 0.2, 0.8), 'wall': (40, 1.0, 0.15, 0.8),
         'planks': (20, 0.9, 0.4, 0.8), 'panel': (30, 1.0, 0.3, 0.8), 'slate': (30, 1.0, 0.15, 1.0), 'tiles': (80, 1.0, 0.05, 1.0),
         'concrete': (30, 1.0, 0.4, 0.8), 'asphalt': (40, 1.0, 0.3, 0.8), 'wood': (30, 1.2, 0.2, 1.0), 'rust': (30, 1.2, 0.2, 1.0),
         'plaster': (40, 1.2, 0.2, 1.0), 'cloth': (40, 3.0, 0.05, 1.0), 'grass': (50, 1.3, 0.05, 0.8), 'forest': (50, 1.2, 0.05, 0.8),
         'dirt': (50, 1.1, 0.05, 0.8), 'gravel': (50, 1.1, 0.05, 0.8), 'rubble': (60, 1.0, 0.05, 0.8), 'sand': (90, 1.5, 0.05, 1.0),
         'snow': (90, 1.5, 0.05, 1.0), 'bark': (60, 1.0, 0.08, 0.9)}
SLABS = {'ashlar', 'flag'}
BIG = {'ashlar', 'block', 'cobble', 'flag', 'brick', 'rock', 'wall', 'planks', 'tiles', 'bark', 'basalt'}


def blur(a, s): return nd.gaussian_filter(a, s, mode='wrap')


def peaks(p, gap, least):
    return [i for i in range(len(p)) if p[i] > least and p[i] >= max(p[(i + k) % len(p)] for k in range(-gap, gap + 1))]


def joints(name, h):
    """Dressed slabs were scanned each at its own tilt. Recover the courses and cut clean joints along them."""
    d = f'{SRC}/tex/{TEX[name]}'
    n = np.asarray(Image.open(f'{d}/nor.jpg').convert('RGB').resize((N, N), Image.LANCZOS), np.float64) / 255 - 0.5
    c = np.asarray(Image.open(f'{d}/diff.jpg').convert('L').resize((N, N), Image.LANCZOS), np.float64) / 255
    g = blur(h, 0.7)
    E = []
    for ax in (0, 1):
        e = np.abs(np.roll(g, -1, ax) - np.roll(g, 1, ax)) + 0.5 * np.abs(n[..., 1 - ax]) + np.abs(np.roll(c, -1, ax) - np.roll(c, 1, ax))
        E.append(e / (np.percentile(e, 99) + 1e-9))
    J = np.zeros_like(h)
    ax = 0 if E[0].mean(1).max() / E[0].mean() >= E[1].mean(0).max() / E[1].mean() else 1
    A, B = (E[0], E[1]) if ax == 0 else (E[1].T, E[0].T)
    prof = nd.gaussian_filter1d(A.mean(1), 1, mode='wrap')
    rows = peaks(prof, 30, np.median(prof) * 2.2)
    for r in rows: J[r] = 1
    for r0, r1 in zip(rows, rows[1:] + [rows[0] + N]) if rows else []:
        band = np.arange(r0, r1) % N; inner = band[6:-6]
        col = nd.gaussian_filter1d(B[inner].mean(0), 1, mode='wrap')
        for k in peaks(col, 30, max(np.median(col) * 3, 0.25) if name != 'flag' else np.median(col) * 1.5): J[band, k] = 1
    if ax: J = J.T
    return np.clip(blur(nd.grey_dilation(J, size=(3, 3), mode='wrap'), 1.5) * 1.7, 0, 1)


def relief(name):
    im = Image.open(f'{SRC}/tex/{TEX[name]}/disp.jpg')
    h = np.asarray(im.convert('F').resize((N, N), Image.LANCZOS), np.float64) / 255
    drift, soft, flat, curve = SHAPE.get(name, (90, 1.0, 0.08, 0.9))
    if name in SLABS:
        j = joints(name, h); d = h - blur(h, drift)
        lo, hi = np.percentile(d, 2), np.percentile(d, 98)
        return np.clip(0.7 + 0.3 * np.clip((d - lo) / (hi - lo), 0, 1) - (0.8 if name == 'ashlar' else 0.6) * j, 0, 1)
    h = blur(h - 0.75 * blur(h, drift), soft)
    lo, hi = np.percentile(h, 1.0), np.percentile(h, 100 - flat * 100)
    return np.clip((h - lo) / (hi - lo + 1e-9), 0, 1) ** curve


if __name__ == '__main__':
    total = 0
    for name in (sys.argv[1:] or TEX):
        im = Image.fromarray((relief(name) * 255 + 0.5).astype(np.uint8))
        if name not in BIG: im = im.resize((384, 384), Image.LANCZOS)
        p = f'{OUT}/{name}_h.webp'; im.save(p, quality=82, method=6); total += os.path.getsize(p)
    print(f'{total / 1e3:.0f} kB')
