# python3 flipbooks.py [workdir] : renders and packs the explosion and vapour flipbooks.
#   blast.webp  8 x 8 frames: 32 of a fusion fireball, then 32 of a molten bloom. r temperature, g light, b alpha
#   burst.webp  8 x 4 frames of a conventional blast, same packing
#   flame.webp  8 x 8 frames: two looping flames of 32. r temperature, g density, b alpha
#   fuel.webp   8 x 4 frames of a blast in air, same packing
#   vapour.webp 4 x 4: top two rows light from +x, +y and alpha; bottom two rows light from -x, -y, -z
import os, sys, subprocess
import numpy as np
from scipy import ndimage
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.append(os.path.join(HERE, '../../art'))
from pack import OUT, save_img
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/df/vol'; os.makedirs(work, exist_ok=True); os.makedirs(f'{OUT}/space', exist_ok=True)
only = sys.argv[2:]


def run(name, *a):
    fn = f'{work}/{name}.f32'
    if not os.path.exists(fn):
        exe = f'{work}/vol'
        subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', f'{HERE}/vol.cpp', '-o', exe], check=True)
        subprocess.run([exe, *map(str, a[:3]), fn, *map(str, a[3:])], check=True)
    return np.fromfile(fn, np.float32)


def fill(c, a):
    m = a > 0.03
    if not m.any(): return c
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    f = c[idx[0], idx[1]]
    return np.where(m[..., None], c, ndimage.uniform_filter(f, (7, 7, 1)))


def atlas(fr, cols):
    F, n = len(fr), fr[0].shape[0]; o = np.zeros(((F + cols - 1) // cols * n, cols * n, 3), np.float32)
    for i, f in enumerate(fr): o[i // cols * n:(i // cols + 1) * n, i % cols * n:(i % cols + 1) * n] = f
    return o


def blast(a, n):
    out = []
    for f in a.reshape(-1, n, n, 3):
        f = ndimage.gaussian_filter(f, (0.5, 0.5, 0)); c = fill(f[..., :2], f[..., 2])
        out.append(np.dstack([c[..., 0] * np.clip(ndimage.maximum_filter(f[..., 2], 9) * 6, 0, 1), c[..., 1], f[..., 2]]))
    return out


def preview(fr, name):
    sel = fr[::max(1, len(fr) // 8)][:8]; ims = []
    for f in sel:
        t = f[..., 0:1]; e = np.concatenate([np.clip(t * 3, 0, 1), np.clip(t * 2 - .5, 0, 1), np.clip(t * 2 - 1.1, 0, 1)], -1)
        ims.append(e * f[..., 2:] + f[..., 1:2] * f[..., 2:] * .25)
    Image.fromarray((np.clip(np.concatenate(ims, 1), 0, 1) * 255).astype(np.uint8)).save(f'{work}/{name}.jpg')


N = int(os.environ.get('RES', 256))
if not only or 'blast' in only:
    a = blast(run('fusion', 'blast', N, 32, 0, 3), N); b = blast(run('bloom', 'blast', N, 32, 1, 8), N)
    preview(a, 'fusion'); preview(b, 'bloom'); save_img(atlas(a + b, 8), 'space/blast.webp', 86)
if not only or 'burst' in only:
    a = blast(run('burst', 'blast', 160, 32, 2, 5), 160); preview(a, 'burst'); save_img(atlas(a, 8), 'space/burst.webp', 86)
if not only or 'vapour' in only:
    n = 256; fr = np.concatenate([run('c0', 'cloud', n, 4, 0).reshape(4, n, n, 7), run('c1', 'cloud', n, 4, 1).reshape(4, n, n, 7)])
    A, B = [], []
    for f in fr:
        L = fill(f[..., :6], f[..., 6]); A.append(np.dstack([L[..., 0], L[..., 2], f[..., 6]])); B.append(L[..., [1, 3, 5]])
    save_img(atlas(A + B, 4), 'space/vapour.webp', 88)
    Image.fromarray((np.clip(atlas([np.dstack([f[..., 0] * f[..., 6]] * 3) for f in fr], 8), 0, 1) * 255).astype(np.uint8)).save(f'{work}/vapour.jpg')
if not only or 'fuel' in only:
    a = blast(run('fuel', 'blast', 160, 32, 3, 21), 160); preview(a, 'fuel'); save_img(atlas(a, 8), 'space/fuel.webp', 84)
if not only or 'flame' in only:
    n = 128; fr = []
    for nm, sd, wd in (('f0', 4, 0.5), ('f1', 11, 0.75)):
        fr += [ndimage.gaussian_filter(f, (0.6, 0.6, 0)) for f in run(nm, 'flame', n, 32, sd, wd).reshape(32, n, n, 3)]
    preview(fr, 'flame'); save_img(atlas(fr, 8), 'space/flame.webp', 84)
