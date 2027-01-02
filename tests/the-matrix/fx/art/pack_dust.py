# Bakes the dust flipbooks played by fx/dust.js.
#   python3 pack_dust.py [workdir] [outdir]
# Needs g++ (with OpenMP), numpy, scipy and Pillow.
#
# dust.webp: 8 x 8 tiles. R opacity, G light from above (+Y), B light from the right (+X).
#   0..15 and 16..31 bursts seen head on,
#   32..47 jet travelling toward +X, 48..55 settled veil, 56..63 trail behind a flying chunk.
import os, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage

here = os.path.dirname(os.path.abspath(__file__))
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/dust'
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '../../../../games/the-matrix/assets/fx')
os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
RES, COLS = 192, 8
# kind, frames, seed, peak optical depth at start and end
JOBS = [('burst', 16, 1, 2.6, 1.3), ('burst', 16, 5, 2.6, 1.3), ('jet', 16, 2, 2.8, 1.4), ('veil', 8, 3, 1.3, 1.3), ('trail', 8, 4, 1.4, 1.1)]

def run(kind, n, seed):
    fn = os.path.join(work, f'd_{kind}{seed}.f32')
    if not os.path.exists(fn):
        exe = os.path.join(work, 'dust')
        if not os.path.exists(exe):
            subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', os.path.join(here, 'dust.cpp'), '-o', exe], check=True)
        subprocess.run([exe, kind, str(RES), str(n), fn, str(seed)], check=True)
    return np.fromfile(fn, np.float32).reshape(-1, RES, RES, 4)

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
yy, xx = np.mgrid[0:RES, 0:RES] / (RES - 1) * 2 - 1
roundm = sstep(1.0, 0.72, np.sqrt(xx ** 2 + yy ** 2))
boxm = sstep(1.0, 0.85, np.abs(xx)) * sstep(1.0, 0.7, np.abs(yy))

def fill(v, m):
    if not m.any(): return v
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return np.where(m, v, ndimage.uniform_filter(v[idx[0], idx[1]], 9))

tiles = []
for kind, n, seed, a0, a1 in JOBS:
    F = run(kind, n, seed)
    peaks = ndimage.uniform_filter1d(np.array([np.percentile(f[..., 0], 98.5) for f in F]), 3, mode='nearest')
    for i, f in enumerate(F):
        t = i / max(1, n - 1)
        od = f[..., 0] / max(peaks[i], 1e-4) * (a0 + (a1 - a0) * t)
        al = (1 - np.exp(-od)) * (boxm if kind in ('jet', 'trail') else roundm)
        m = al > 0.04
        L = []
        for c in (2, 1):
            v = f[..., c]; lo, hi = np.percentile(v[m], [3, 97]) if m.any() else (0, 1)
            L.append(fill(np.clip((v - lo) / max(hi - lo, 1e-3), 0, 1), m))
        tiles.append(np.dstack([al, *L]))

rows = (len(tiles) + COLS - 1) // COLS
o = np.zeros((rows * RES, COLS * RES, 3), np.float32)
for i, t in enumerate(tiles): o[(i // COLS) * RES:(i // COLS + 1) * RES, (i % COLS) * RES:(i % COLS + 1) * RES] = t
p = os.path.join(out, 'dust.webp')
Image.fromarray((np.clip(o, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').save(p, quality=85, method=6)
print('dust', os.path.getsize(p) // 1024, 'KB')
if os.environ.get('PREVIEW'):
    Image.fromarray((np.clip(o[..., 0] * (0.3 + 0.7 * o[..., 1]), 0, 1) * 255).astype(np.uint8)).save(os.path.join(work, 'preview.jpg'))
