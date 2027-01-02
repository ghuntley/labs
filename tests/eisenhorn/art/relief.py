"""Height fields for parallax occlusion mapping: <name>_h.webp, white at the top of the relief.
The relief is recovered from each scan's normal map, so it agrees with the shading, and
blended with the scan's own displacement where that carries the same detail."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from sources import TEX, tex
from pack import OUT

N = 512


def load(p, mode='L', s=N): return np.asarray(Image.open(p).convert(mode).resize((s, s), Image.LANCZOS)).astype(np.float64) / 255


def freq(n):
    f = np.fft.fftfreq(n) * 2 * np.pi
    return f[None, :], f[:, None]


def from_normals(n, cut=6.0):
    """Frankot-Chellappa integration of a tileable OpenGL normal map, without the broadest swells."""
    x, y, z = n[..., 0] * 2 - 1, n[..., 1] * 2 - 1, np.maximum(n[..., 2] * 2 - 1, 0.25)
    gx, gy = -x / z, y / z  # image rows run downward
    fx, fy = freq(n.shape[0]); f2 = fx ** 2 + fy ** 2; f2[0, 0] = 1
    H = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / f2
    c = (2 * np.pi * cut / n.shape[0]) ** 2
    H *= f2 / (f2 + c); H[0, 0] = 0
    return np.real(np.fft.ifft2(H))


def highpass(h, cut=6.0):
    fx, fy = freq(h.shape[0]); f2 = fx ** 2 + fy ** 2; c = (2 * np.pi * cut / h.shape[0]) ** 2
    return np.real(np.fft.ifft2(np.fft.fft2(h) * (f2 / (f2 + c))))


def z(h): return (h - h.mean()) / (h.std() + 1e-9)


def level(h, lo=1.5, hi=97.0):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / max(b - a, 1e-9), 0, 1)


# Shallow finishes need less detail; dressed surfaces keep flat tops with joints cut between them.
SHALLOW = {'marble', 'onyx', 'wood', 'parquet', 'velvet', 'tread', 'rust', 'concrete', 'wallc', 'plaster', 'linen', 'mosaic', 'sand', 'plate'}
DRESSED = {'marble': 45, 'onyx': 50, 'parquet': 40, 'plate': 60, 'planks': 70, 'tiles': 80, 'paving': 80, 'flag': 85, 'ashlar': 80, 'brick': 85, 'mosaic': 70, 'panel': 85}


def save(h, name):
    im = Image.fromarray((np.clip(h, 0, 1) * 255 + .5).astype(np.uint8))
    if name in SHALLOW: im = im.resize((256, 256), Image.LANCZOS)
    im.convert('RGB').save(f'{OUT}/tex/{name}_h.webp', quality=75, method=5)


# Masonry and paving keep their broad courses; organic ground keeps only local relief.
BROAD = {'ashlar': 3, 'blocks': 3, 'flag': 3, 'tiles': 3, 'cobble': 4, 'paving': 4, 'brick': 5, 'panel': 3, 'plate': 3, 'planks': 3, 'rock': 2.5, 'scree': 2.5, 'xeno': 3, 'basalt': 3, 'rubble': 3, 'corr': 2}


def field(a, cut=6.0, hi=97.0):
    h = z(from_normals(load(tex(a, 'n'), 'RGB'), cut))
    p = tex(a, 'h')
    if p:
        d = load(p)
        if d.std() > 0.02:
            d = z(highpass(d, cut)); agree = float((d * h).mean())
            if agree > 0.3: h = h * 0.6 + d * 0.4
    ao = load(tex(a, 'arm'), 'RGB')[..., 0]
    if ao.std() > 0.02: h = h + 0.25 * z(highpass(ao, cut))
    return level(ndimage.gaussian_filter(h, 1.0, mode='wrap'), 1.5, hi)


def one(name):
    save(field(TEX[name][0], BROAD.get(name, 6.0), DRESSED.get(name, 95.0)), name); return name


if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex: print(len(list(ex.map(one, TEX))), 'height fields')
