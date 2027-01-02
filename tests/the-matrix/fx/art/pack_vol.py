# Bakes the fluid flipbooks and packs them into the shared volume atlas.
#   python3 pack_vol.py [workdir] [outdir]
# Needs g++ (with OpenMP), numpy, scipy and Pillow.
#
# Atlas: 8 x 16 tiles. Two RGBA sheets with identical layout.
#   vol_a: light from +X, light from +Y, light from +Z (front), alpha
#   vol_b: light from -X, light from -Y, light from -Z (back), emission (sqrt(e / 2))
import os, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage

here = os.path.dirname(os.path.abspath(__file__))
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bake'
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '../../../../games/the-matrix/assets/fx')
os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
RES, COLS = 160, 8
JOBS = [('smoke', 32, 3, 88), ('wisp', 16, 4, 80), ('blast', 32, 2, 88), ('roll', 24, 5, 88), ('flame', 24, 6, 88)]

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
    raw = run(kind, n, seed, grid)
    if kind in ('smoke', 'wisp'):
        f = raw.reshape(-1, RES, RES, 7)
        for i, fr in enumerate(f):
            t = i / (n - 1)
            al = fr[..., 6] * round_mask
            L = fill(fr[..., :6], al)
            # normalise contrast a little so every frame uses the range
            A.append(np.dstack([L[..., 0], L[..., 2], L[..., 4], al]))
            B.append(np.dstack([L[..., 1], L[..., 3], L[..., 5], np.zeros_like(al)]))
    else:
        f = raw.reshape(-1, RES, RES, 5).copy()
        if kind == 'flame':
            X = len(f) - n
            for i in range(X):  # crossfade the tail into the head for a seamless loop
                w = (i + 0.5) / X
                f[i] = f[i] * w + f[n + i] * (1 - w)
            f = f[:n]
        peak = np.percentile(f[..., 0], 99.7)
        for i, fr in enumerate(f):
            t = i / (n - 1)
            mask = round_mask if kind != 'flame' else sstep(1.0, 0.86, abs(xx)) * sstep(1.0, 0.8, yy) * sstep(-1.0, -0.8, yy)
            e = fr[..., 0] / peak * 1.6 * mask
            al = fr[..., 3] * mask
            if kind == 'flame': al = np.clip(al * 0.8, 0, 1)
            if kind != 'flame':
                tail = 1 - sstep(0.72, 1.0, t) * 0.85
                al = al * tail; e = e * tail
            L = fill(fr[..., [1, 2, 4]], al)
            top, side, front = L[..., 0], L[..., 1], L[..., 2]
            # The remaining directions are inferred from the three that were traced.
            bottom = np.clip(1.05 - top, 0.1, 1) * 0.8
            other = np.clip(ndimage.gaussian_filter(side[:, ::-1], 6) * 0.5 + top * 0.5, 0, 1)
            back = np.clip(1.1 - al, 0.15, 1)
            A.append(np.dstack([side, top, front, al]))
            B.append(np.dstack([other, bottom, back, np.sqrt(np.clip(e / 2, 0, 1))]))

def atlas(frames):
    rows = (len(frames) + COLS - 1) // COLS
    o = np.zeros((rows * RES, COLS * RES, 4), np.float32)
    for i, fr in enumerate(frames):
        o[(i // COLS) * RES:(i // COLS + 1) * RES, (i % COLS) * RES:(i % COLS + 1) * RES] = fr
    return (np.clip(o, 0, 1) * 255 + 0.5).astype(np.uint8)

for name, frames in (('vol_a', A), ('vol_b', B)):
    p = os.path.join(out, name + '.webp')
    Image.fromarray(atlas(frames), 'RGBA').save(p, quality=82, alpha_quality=90, method=6, exact=True)
    print(name, os.path.getsize(p) // 1024, 'KB')
