"""The few tiling surfaces act 2 adds to the shared library. Packed in the shared convention:
  tex/<name>.webp    colour (scan occlusion folded in)
  tex/<name>_n.webp  R,G tangent normal, B height (1 at the surface)
  tex/<name>_r.webp  R occlusion, G roughness
Writes texmeta.json (mean linear colour per texture)."""
import sys, os, json
import numpy as np
from texlib import *
from fetch import TEX, maps

# mean: target mean colour. sat, con: saturation and contrast. size: colour size. flat: remove low-frequency blotches.
G = {
    'redbark': dict(mean='#7a4c34', sat=1.0, con=.95, size=1024, cap=1.5, flat=.5),
    'rubble': dict(mean='#b4b0a8', sat=.25, con=1.0, size=1024, flat=.5),
    'flag': dict(mean='#b0aca6', sat=.25, con=1.0, size=1024, flat=.5),
}


def grade(c, o):
    if o.get('flat'):
        l = lum(c); low = blur(l, c.shape[0] / 8)
        c = c * ((l.mean() / (low + 1e-3)) ** o['flat'])[..., None]
    l = lum(c)[..., None]; c = l + (c - l) * o.get('sat', 1)
    mu = c.reshape(-1, 3).mean(0); c = mu + (c - mu) * o.get('con', 1)
    if o.get('mean'): c = c * (hexc(o['mean']) / np.maximum(c.reshape(-1, 3).mean(0), 1e-3))
    if o.get('cap'):
        mu = c.reshape(-1, 3).mean(0); k = lum(c) / lum(mu[None])[0]; c = c * (np.minimum(k, o['cap']) / np.maximum(k, 1e-3))[..., None]
    return np.clip(c, 0, 1)


def pack(name, c, n, h, ao, r, size):
    h = norm01(h, 1, 98)
    tot = save(c, f'tex/{name}', 78, size)
    tot += save(np.concatenate([n[..., :2], h[..., None]], -1), f'tex/{name}_n', 82, 512)
    tot += save(np.stack([ao, r, r], -1), f'tex/{name}_r', 75, 256)
    mean = [round(float(v), 3) for v in ((c.reshape(-1, 3) ** 2.2).mean(0))]
    print(name, tot // 1024, 'KB', flush=True)
    return name, mean


def scan(name):
    m = maps(TEX[name]); o = G[name]
    c = load(m['diff']); n = load(m['nor']); r = load(m['rough'], mode='L'); h = load(m['disp'], mode='L')
    ao = load(m['ao'], mode='L') if 'ao' in m else np.clip(0.75 + (h - blur(h, 10)) * 2 + 0.2, 0.5, 1)
    c = grade(c * (0.6 + 0.4 * ao[..., None]), o)
    return pack(name, c, n, h, ao, r, o['size'])


def veins(N=1024):
    l = lum(load(maps(TEX['marble'])['diff'], N)); return l - l.mean()


def checker():
    """Neutral polished chequer, 4x4 tiles. Vertex colours tint it per room."""
    N = 1024; v = veins()
    yy, xx = np.mgrid[0:N, 0:N] / N * 4; i, j = np.floor(xx).astype(int), np.floor(yy).astype(int)
    fx, fy = xx - i, yy - j; e = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy))
    rng = np.random.default_rng(3); jit = rng.uniform(-.04, .04, (4, 4))[j, i]
    odd = ((i + j) % 2) > 0
    vein = np.where(odd, np.rot90(v), v)
    grout = smooth(0.003, 0.012, e)
    k = np.where(odd, .6, .95) * (1 + vein * .7 + jit) * (0.6 + 0.4 * grout)
    h = grout * .9 + fbm(N, 8, 3, 5) * .1
    r = 0.2 + 0.5 * (1 - grout) + 0.15 * fbm(N, 6, 4, 9)
    return pack('checker', np.stack([k, k, k], -1), normal_from(blur(h, 1.2), 3), h, .6 + .4 * grout, r, 768)


def mosaic():
    """Palace floor: panels of fine chequer framed by plain bands, 2x2 panels per tile."""
    N = 1024; v = veins()
    yy, xx = np.mgrid[0:N, 0:N] / N * 2; px, py = xx % 1, yy % 1
    e = np.minimum(np.minimum(px, 1 - px), np.minimum(py, 1 - py))
    band = .07
    q = (np.stack([px, py], -1) - band) / (1 - 2 * band) * 8
    i, j = np.floor(q[..., 0]).astype(int), np.floor(q[..., 1]).astype(int)
    f = q - np.floor(q); ce = np.minimum(np.minimum(f[..., 0], 1 - f[..., 0]), np.minimum(f[..., 1], 1 - f[..., 1]))
    inside = e > band
    rng = np.random.default_rng(8); jit = rng.uniform(-.05, .05, (16, 16))[(j + (yy // 1).astype(int) * 8) % 16, (i + (xx // 1).astype(int) * 8) % 16]
    k = np.where((i + j) % 2 > 0, .7, .92) * (1 + jit * .6)
    k = np.where(inside, k, np.where(e > band - .018, .6, .86))
    seam = np.where(inside, smooth(.0, .04, ce), smooth(.0, .006, np.minimum(e, np.abs(e - band))))
    k = k * (1 + v * .3) * (.8 + .2 * seam)
    h = seam * .85 + fbm(N, 8, 3, 5) * .15
    r = 0.24 + 0.4 * (1 - seam) + 0.12 * fbm(N, 6, 4, 9)
    return pack('mosaic', np.stack([k, k * .98, k * .95], -1), normal_from(blur(h, 1.0), 2), h, .7 + .3 * seam, r, 1024)


def paving():
    """Terrace paving: large square slabs with a pale inlaid border."""
    N = 1024; v = veins()
    yy, xx = np.mgrid[0:N, 0:N] / N * 2; px, py = xx % 1, yy % 1
    e = np.minimum(np.minimum(px, 1 - px), np.minimum(py, 1 - py))
    n1, n2 = fbm(N, 8, 5, 4), fbm(N, 48, 3, 6)
    rng = np.random.default_rng(2); jit = rng.uniform(-.06, .06, (2, 2))[(yy // 1).astype(int), (xx // 1).astype(int)]
    inner = e > .08
    k = np.where(inner, .62 + jit, .9) * (1 + (n1 - .5) * .25 + (n2 - .5) * .12 + v * .3)
    seam = smooth(.0, .008, np.minimum(e, np.abs(e - .08)))
    k = k * (.55 + .45 * seam)
    c = np.stack([k, k * np.where(inner, .93, .98), k * np.where(inner, .92, .96)], -1)
    h = seam * .8 + n2 * .2
    return pack('paving', c, normal_from(blur(h, 1.2), 3), h, .6 + .4 * seam, .6 + .2 * n1 + .2 * (1 - seam), 768)


if __name__ == '__main__':
    meta = dict(f() if callable(f) else scan(f) for f in [*G, checker, mosaic, paving])
    json.dump(meta, open(os.path.join(HERE, 'texmeta.json'), 'w'))
