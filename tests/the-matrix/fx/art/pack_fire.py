# Bakes the fire flipbooks and packs them into one atlas plus a low resolution flow atlas.
#   python3 pack_fire.py [workdir] [outdir]
# Needs g++ (with OpenMP), numpy, scipy and Pillow.
#
# fire.webp:      R smoke alpha, G emission as 1 - exp(-e), B smoke light premultiplied by alpha
# fire_flow.webp: R, G displacement to the next frame in tile widths, 0.5 + d / (2 * FLOW)
import os, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage

here = os.path.dirname(os.path.abspath(__file__))
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/fb'
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '../../../../games/the-matrix/assets/fx')
os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
RES, COLS, FRES, FLOW, GRID = 256, 12, 48, 0.08, 80
# name, kind, frames, seed, exposure, extra environment
JOBS = [('blast', 'blast', 32, 4, 1.0, {}), ('blast2', 'blast', 32, 6, 1.0, {}),
        ('roll', 'roll', 24, 1, 1.15, {}), ('roll2', 'roll', 24, 5, 1.15, {}),
        ('flame', 'flame', 32, 3, 1.0, {})]

def run(name, kind, n, seed, env):
    fn = os.path.join(work, f'f_{name}.f32')
    if not os.path.exists(fn):
        exe = os.path.join(work, 'fire')
        if not os.path.exists(exe):
            subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', os.path.join(here, 'fire.cpp'), '-o', exe], check=True)
        subprocess.run([exe, kind, str(RES), str(n), fn + '.tmp', str(seed), str(GRID)], check=True, env={**os.environ, **env})
        os.rename(fn + '.tmp', fn)
    return np.fromfile(fn, np.float32).reshape(-1, RES, RES, 5)

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
yy, xx = np.mgrid[0:RES, 0:RES] / (RES - 1) * 2 - 1
round_mask = sstep(1.0, 0.82, np.sqrt(xx ** 2 + yy ** 2) * 0.9 + 0.1 * np.maximum(abs(xx), abs(yy)))
flame_mask = sstep(1.0, 0.86, abs(xx)) * sstep(1.0, 0.9, yy) * sstep(-1.0, -0.75, yy)

def flow_tile(f):
    w = f[..., 0] + f[..., 1] * 2 + 1e-6
    k = RES / FRES
    def down(a): return ndimage.zoom(a, 1 / k, order=1) if abs(k - round(k)) > 1e-6 else a.reshape(FRES, int(k), FRES, int(k)).mean((1, 3))
    ws = ndimage.gaussian_filter(down(w), 1.5)
    o = []
    for c, sgn in ((3, 1), (4, -1)):  # image rows run downward
        v = ndimage.gaussian_filter(down(f[..., c] * w), 1.5) / np.maximum(ws, 1e-4)
        o.append(np.clip(0.5 + sgn * v / (2 * FLOW), 0, 1))
    return np.dstack([o[0], o[1], np.full_like(o[0], 0.5)])

tiles, flows = [], []
for name, kind, n, seed, expo, env in JOBS:
    f = run(name, kind, n, seed, env).copy()
    if kind == 'flame':
        X = len(f) - n
        for i in range(X):  # crossfade the tail into the head for a seamless loop
            w = (i + 0.5) / X
            # keep contrast through the crossfade
            m = f[i, ..., 0] * w + f[n + i, ..., 0] * (1 - w)
            f[i, ..., 0] = m * (1 + 0.25 * 4 * w * (1 - w))
            f[i, ..., 3:] = f[i, ..., 3:] * w + f[n + i, ..., 3:] * (1 - w)
        f = f[:n]
    for i, fr in enumerate(f):
        t = i / (n - 1)
        mask = flame_mask if kind == 'flame' else round_mask
        e = fr[..., 0] * expo * mask
        a = fr[..., 1] * mask
        if kind != 'flame':
            e = e * (1 - sstep(0.85, 1.0, t))
            a = a * (1 - 0.6 * sstep(0.8, 1.0, t))
        l = np.maximum(fr[..., 2], 0)
        tiles.append(np.dstack([a, np.minimum(1 - np.exp(-e), 0.985), l * a]))
        flows.append(flow_tile(fr))

def atlas(frames, r):
    rows = (len(frames) + COLS - 1) // COLS
    o = np.zeros((rows * r, COLS * r, 3), np.float32)
    for i, fr in enumerate(frames):
        o[(i // COLS) * r:(i // COLS + 1) * r, (i % COLS) * r:(i % COLS + 1) * r] = fr
    return (np.clip(o, 0, 1) * 255 + 0.5).astype(np.uint8)

for name, frames, r, q in (('fire', tiles, RES, 86), ('fire_flow', flows, FRES, 80)):
    p = os.path.join(out, name + '.webp')
    Image.fromarray(atlas(frames, r), 'RGB').save(p, quality=q, method=6)
    print(name, os.path.getsize(p) // 1024, 'KB')
