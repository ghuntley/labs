# python3 pack_vol.py <workdir> <outdir> : encodes the volumetric renders.
import sys, os, subprocess
import numpy as np
from PIL import Image
from scipy import ndimage

work, out = sys.argv[1:3]
here = os.path.dirname(os.path.abspath(__file__))
exe = os.path.join(work, 'vol')

def run(name, *args):
    fn = os.path.join(work, name)
    if not os.path.exists(fn):
        if not os.path.exists(exe): subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', os.path.join(here, 'vol.cpp'), '-o', exe], check=True)
        subprocess.run([exe, *map(str, args[:1]), *map(str, args[1:-1]), fn, *map(str, args[-1])], check=True)
    return np.fromfile(fn, np.float32)

def to8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
def save(a, name, q=85):
    p = os.path.join(out, name); Image.fromarray(to8(a)).save(p, quality=q, method=6); print(name, os.path.getsize(p) // 1024, 'KB')

def fill(rgb, a):
    """Bleed colour into transparent texels so filtering leaves no fringes."""
    m = a > 0.02
    if not m.any(): return rgb
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return rgb[idx[0], idx[1]]

def atlas(frames, cols):
    F, n = frames.shape[:2]; rows = (F + cols - 1) // cols
    o = np.zeros((rows * n, cols * n, frames.shape[3]), np.float32)
    for i in range(F): o[(i // cols) * n:(i // cols + 1) * n, (i % cols) * n:(i % cols + 1) * n] = frames[i]
    return o

# Skies: six faces in a 3x2 sheet, encoded as (c/M)^(1/2.4).
for i, (n, M) in enumerate([(1024, 3.0), (768, 0.6)]):
    a = run(f'N{i}.f32', 'nebula', i, n, []).reshape(6, n, n, 3)
    save(atlas((np.clip(a / M, 0, 1)) ** (1 / 2.4), 3), f'sky{i}.webp', 88)

# Explosion: r temperature, g light, b alpha
a = run('B.f32', 'blast', 192, 64, [1]).reshape(64, 192, 192, 4)
fr = np.stack([np.concatenate([f[..., :1] * np.clip(f[..., 2:3] * 8, 0, 1), fill(f[..., 1:2], f[..., 2]), f[..., 2:3]], -1) for f in a])
save(atlas(fr, 8), 'blast.webp', 88)

# Puffs, six-way lit. Sheet A: +x, +y, +z. Sheet B: -x, -y, alpha. (back light approximated at runtime)
for k, (n, nm) in [(1, (192, 'smoke'))]:
    a = run(f'P{k}.f32', 'puff', n, 4, [k]).reshape(4, n, n, 8)
    A = np.stack([fill(f[..., [0, 2, 4]], f[..., 6]) for f in a])
    B = np.stack([np.concatenate([fill(f[..., [1, 3]], f[..., 6]), f[..., 6:7]], -1) for f in a])
    save(np.concatenate([atlas(A, 4), atlas(B, 4)], 0), nm + '.webp', 90)

# Cloud dome: r sun light (sqrt encoded, /4), g sky light, b alpha. Distant clouds thin into the haze.
W, H = 3072, 768
a = run('D.f32', 'dome', W, H, []).reshape(H, W, 4)
al = a[..., 2] * np.exp(-np.maximum(a[..., 3] - 6000, 0) / 60000)
rgb = fill(np.stack([np.sqrt(np.clip(a[..., 0] / 4, 0, 1)), a[..., 1]], -1), a[..., 2])
save(np.concatenate([rgb, al[..., None]], -1), 'dome.webp', 88)

# Smoke plumes, three across. Top: +x, +y, +z light. Bottom: -x, -z light, alpha.
a = run('PL.f32', 'plume', 256, 512, 3, []).reshape(3, 512, 256, 6)
A = np.concatenate([fill(f[..., [0, 2, 3]], f[..., 5]) for f in a], 1)
B = np.concatenate([np.concatenate([fill(f[..., [1, 4]], f[..., 5]), f[..., 5:6]], -1) for f in a], 1)
save(np.concatenate([A, B], 0), 'plume.webp', 88)
