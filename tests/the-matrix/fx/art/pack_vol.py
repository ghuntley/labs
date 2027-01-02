# Bakes the fluid flipbooks and packs them into the shared volume atlas.
#   python3 pack_vol.py [workdir] [outdir]
# Needs g++ (with OpenMP), numpy, scipy and Pillow.
#
# Atlas: 8 x 6 tiles. Two opaque RGB sheets with identical layout, so no data hides under
# zero alpha where some browsers discard it.
#   vol_a: light from +X, light from +Y, alpha
#   vol_b: light from -X, light from -Y, light from -Z (back)
# Light from +Z (front) is nearly uniform and is rebuilt in the shader from the others.
import os, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage

here = os.path.dirname(os.path.abspath(__file__))
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bake'
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '../../../../games/the-matrix/assets/fx')
os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
RES, COLS = 160, 8
JOBS = [('smoke', 32, 3, 88), ('wisp', 16, 4, 80)]

def run(kind, n, seed, grid):
    fn = os.path.join(work, f'f_{kind}.f32')
    if not os.path.exists(fn):
        exe = os.path.join(work, 'fluid')
        if not os.path.exists(exe):
            subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', os.path.join(here, 'fluid.cpp'), '-o', exe], check=True)
        subprocess.run([exe, kind, str(RES), str(n), fn, str(seed), str(grid)], check=True)
    return np.fromfile(fn, np.float32)

def fill(rgb, a):
    m = a > 0.03
    if not m.any(): return rgb
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    f = rgb[idx[0], idx[1]]
    blur = np.stack([ndimage.uniform_filter(f[..., i], 9) for i in range(f.shape[-1])], -1)
    return np.where(m[..., None], rgb, blur)

yy, xx = np.mgrid[0:RES, 0:RES] / (RES - 1) * 2 - 1
def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
round_mask = sstep(1.0, 0.8, np.sqrt(xx ** 2 + yy ** 2) * 0.92 + 0.08 * np.maximum(abs(xx), abs(yy)))

A, B = [], []
for kind, n, seed, grid in JOBS:
    for fr in run(kind, n, seed, grid).reshape(-1, RES, RES, 7):
        al = fr[..., 6] * round_mask
        L = fill(fr[..., :6], al)
        A.append(np.dstack([L[..., 0], L[..., 2], al]))
        B.append(np.dstack([L[..., 1], L[..., 3], L[..., 5]]))

def atlas(frames):
    rows = (len(frames) + COLS - 1) // COLS
    o = np.zeros((rows * RES, COLS * RES, 3), np.float32)
    for i, fr in enumerate(frames):
        o[(i // COLS) * RES:(i // COLS + 1) * RES, (i % COLS) * RES:(i % COLS + 1) * RES] = fr
    return (np.clip(o, 0, 1) * 255 + 0.5).astype(np.uint8)

for name, frames in (('vol_a', A), ('vol_b', B)):
    p = os.path.join(out, name + '.webp')
    Image.fromarray(atlas(frames), 'RGB').save(p, quality=88, method=6)
    print(name, os.path.getsize(p) // 1024, 'KB')
