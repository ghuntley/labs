"""Further tiling surfaces: furrowed bark, mossy ground and the relief map that shapes forest floors.
Same packing as textures.py. Usage: python3 textures2.py [name...]"""
import sys, os, json
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from texlib import *
from fetch import maps
from textures import grade, pack

SRC2 = {'redbark': 'metasequoia_bark', 'oakbark': 'bark_brown_02', 'mossfloor': 'forrest_ground_01', 'needles': 'forest_leaves_02'}


def cells(N, nx, ny, seed, warp=None, jit=.8):
    """Tileable cellular field stretched along v. -> (F1, F2-F1, id)"""
    rng = np.random.default_rng(seed)
    gy, gx = np.mgrid[0:ny, 0:nx]
    pts = np.stack([(gy + .5 + (rng.random(gy.shape) - .5) * jit).ravel(), (gx + .5 + (rng.random(gx.shape) - .5) * jit).ravel()], 1)
    allp = np.concatenate([pts + [a * ny, b * nx] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    ids = np.tile(np.arange(len(pts)), 9)
    yy, xx = np.mgrid[0:N, 0:N] / N
    q = np.stack([yy * ny, xx * nx], -1)
    if warp is not None: q = q + warp
    d, i = cKDTree(allp).query(q.reshape(-1, 2), k=2)
    return d[:, 0].reshape(N, N), (d[:, 1] - d[:, 0]).reshape(N, N), ids[i[:, 0]].reshape(N, N)


def load_set(name, N=1024):
    m = maps(SRC2[name])
    c = load(m['diff'], N); h = load(m['disp'], N, 'L'); r = load(m['rough'], N, 'L')
    ao = load(m['ao'], N, 'L') if 'ao' in m else np.ones((N, N), np.float32)
    return c, h, r, ao


def redbark():
    """Deep vertical furrows of an old redwood over scanned fibre."""
    N = 1024; c, h0, r0, ao0 = load_set('redbark')
    w1, w2 = fbm(N, 4, 4, 11, (1, 2)), fbm(N, 6, 4, 12, (1, 3))
    warp = np.stack([(w1 - .5) * .6, (w2 - .5) * 1.1], -1)
    _, e, idx = cells(N, 22, 3, 5, warp)
    _, e2, idx2 = cells(N, 56, 10, 6, warp * 1.6)
    rng = np.random.default_rng(1)
    ridge = smooth(.0, .6, e) ** .8 * (.75 + .25 * rng.random(idx.max() + 1)[idx])
    fine = smooth(.0, .4, e2)
    fib = fbm(N, 4, 5, 21, (.5, 16))
    h = ridge * .6 + fine * .18 + fib * .25 + (h0 - blur(h0, 12)) * .6
    h = norm01(blur(h, .8), .5, 99.5)
    ao = np.clip(.4 + .7 * smooth(.05, .7, h), 0, 1)
    lo, mid, hi = hexc('#3a241a'), hexc('#6e4834'), hexc('#8e6650')
    t = h[..., None]
    col = np.where(t < .5, lo + (mid - lo) * (t / .5), mid + (hi - mid) * ((t - .5) / .5))
    l0 = lum(c); det = np.clip(l0 / blur(l0, 20), .7, 1.3)[..., None]
    tintv = (.93 + .14 * rng.random(idx.max() + 1))[idx][..., None]
    col = col * det * tintv * (.85 + .3 * fib[..., None])
    # weathered grey on the crests
    grey = smooth(.55, .8, fbm(N, 5, 4, 31, (1, 3)))[..., None] * smooth(.5, .9, h)[..., None]
    col = col * (1 - grey * .45) + hexc('#8a7c70') * det * grey * .45
    col = grade(col, dict(mean='#6c4c3a', sat=.9))
    return pack('redbark', col, normal_from(blur(h, 1.0), 7), h, ao, .8 + .2 * (1 - h), 1024)


def oakbark():
    """Knotted, twisting oak bark."""
    N = 1024; c, h0, r0, ao0 = load_set('oakbark')
    w1, w2 = fbm(N, 3, 4, 41), fbm(N, 4, 4, 42)
    warp = np.stack([(w1 - .5) * .8, (w2 - .5) * 1.6], -1)
    _, e, idx = cells(N, 24, 5, 8, warp, 1.0)
    _, e2, _ = cells(N, 60, 16, 9, warp * 2, 1.0)
    ridge = smooth(.0, .55, e) ** .7; fine = smooth(0, .45, e2)
    h = norm01(blur(ridge * .5 + fine * .22 + norm01(h0) * .45, .8), .5, 99.5)
    ao = np.clip(.45 + .65 * smooth(.05, .7, h), 0, 1)
    lo, mid, hi = hexc('#352b23'), hexc('#5e5044'), hexc('#7c6e60')
    t = h[..., None]
    col = np.where(t < .5, lo + (mid - lo) * (t / .5), mid + (hi - mid) * ((t - .5) / .5))
    l0 = lum(c); det = np.clip(l0 / blur(l0, 16), .7, 1.35)[..., None]
    col = grade(col * det, dict(mean='#5e5044', sat=.9))
    return pack('oakbark', col, normal_from(blur(h, 1.0), 6), h, ao, .82 + .18 * (1 - h), 1024)


def mossfloor():
    """Cushiony woodland moss with fine sprigs."""
    N = 1024; c, h0, r0, ao0 = load_set('mossfloor')
    d, e, idx = cells(N, 9, 9, 3, np.stack([fbm(N, 6, 3, 1) - .5, fbm(N, 6, 3, 2) - .5], -1) * .8, 1)
    cush = np.clip(1 - d / .9, 0, 1) ** .6
    d2, _, _ = cells(N, 40, 40, 4, None, 1)
    small = np.clip(1 - d2 / .9, 0, 1)
    rng = np.random.default_rng(5)
    sprig = norm01(blur(rng.random((N, N)).astype(np.float32), 1.1))
    sprig2 = norm01(blur(rng.random((N, N)).astype(np.float32), 2.5))
    h = norm01(cush * .25 + small * .25 + sprig * .2 + sprig2 * .25 + norm01(h0) * .2)
    l0 = lum(c); det = np.clip(l0 / blur(l0, 24), .6, 1.5)[..., None]
    lo, hi = hexc('#34420f'), hexc('#74842a')
    t = np.clip(h * .8 + sprig * .35 - .1, 0, 1)[..., None]
    col = (lo + (hi - lo) * t) * (.75 + .25 * det)
    col = grade(col, dict(mean='#56661e'))
    ao = np.clip(.45 + .7 * h, 0, 1)
    return pack('mossfloor', col, normal_from(blur(h, .8), 6), h, ao, np.full_like(h, .9), 1024)


def needles():
    c, h0, r0, ao0 = load_set('needles')
    col = grade(c * (.6 + .4 * ao0[..., None]), dict(mean='#64503a', sat=.7, con=.75, flat=.7))
    h = norm01(h0)
    return pack('needles', col, normal_from(blur(h, .8), 5), h, ao0, r0, 768)


def relief():
    """Hummock field for forest floors: R,G slope, B height. Tileable."""
    N = 512
    w = np.stack([fbm(N, 4, 3, 61) - .5, fbm(N, 4, 3, 62) - .5], -1)
    d, e, idx = cells(N, 7, 7, 63, w * .9, 1)
    rng = np.random.default_rng(3)
    a = np.clip(1 - (d / .95) ** 2, 0, 1) * (.5 + .5 * rng.random(idx.max() + 1)[idx])
    d2, _, idx2 = cells(N, 17, 17, 64, w * 1.5, 1)
    b = np.clip(1 - (d2 / .85) ** 2, 0, 1) * (.4 + .6 * rng.random(idx2.max() + 1)[idx2])
    h = norm01(blur(a * .55 + b * .2 + fbm(N, 4, 4, 65) * .6, 7), .5, 99.8)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 14; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 14
    out = np.stack([.5 - np.clip(dx, -1, 1) * .5, .5 - np.clip(dy, -1, 1) * .5, h], -1)
    print('relief', save(out, 'tex/relief', 88) // 1024, 'KB')


ALL = dict(redbark=redbark, oakbark=oakbark, mossfloor=mossfloor, needles=needles, relief=relief)

if __name__ == '__main__':
    p = os.path.join(HERE, 'texmeta.json'); meta = json.load(open(p))
    for k in sys.argv[1:] or ALL:
        r = ALL[k]()
        if r: meta[r[0]] = r[1]
    json.dump(meta, open(p, 'w'))
