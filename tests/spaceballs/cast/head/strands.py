# The shared atlas of hair: locks of fine strands, each drawn from root (top) to tip.
# One grey sheet, since colour compression would smear fine strands: coverage in the upper half,
# and in the lower half how light each strand is (0.5 neutral).
import numpy as np, cv2
from numba import njit
from scipy import ndimage
from hk import *

# Tiles in a 2048 x 1024 sheet, as (x, y, w, h) in sixteenths of the width and eighths of the height.
# js/cast/hair.js reads the same table from kit.bin.
TILES = {
    'dense': (0, 0, 2, 6), 'dense2': (2, 0, 2, 6), 'lock': (4, 0, 2, 6), 'lock2': (6, 0, 2, 6), 'lock3': (8, 0, 1, 6), 'lock4': (9, 0, 1, 6),
    'wisp': (10, 0, 1, 6), 'wisp2': (11, 0, 1, 6), 'wave': (12, 0, 2, 6), 'wave2': (14, 0, 2, 6),
    'solid': (0, 6, 2, 2), 'short': (2, 6, 2, 2), 'short2': (4, 6, 2, 2), 'short3': (6, 6, 1, 2), 'short4': (7, 6, 1, 2), 'edge': (8, 6, 2, 2),
    'curl': (10, 6, 2, 2), 'frizz': (12, 6, 2, 2), 'fuzz': (14, 6, 1, 2), 'strand': (15, 6, 1, 2),
}
NAMES = list(TILES)
AW, AH = 2048, 1024


def rect(name):
    """(u0, v0, u1, v1) of the coverage, v up, root at v1. The lightness lies half the sheet below."""
    x, y, w, h = TILES[name]; px, py = 3 / AW, 3 / AH
    return [x / 16 + px, .5 + (1 - (y + h) / 8 + py) / 2, (x + w) / 16 - px, .5 + (1 - y / 8 - py) / 2]


@njit(cache=True)
def _draw(P, val, rnd, wid, alpha, img, acc):
    H, W = acc.shape; K = P.shape[1]
    for s in range(P.shape[0]):
        for i in range(K - 1):
            x0, y0, x1, y1 = P[s, i, 0], P[s, i, 1], P[s, i + 1, 0], P[s, i + 1, 1]
            seg = np.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2); steps = int(seg / .5) + 1
            for k in range(steps):
                f = k / steps; x = x0 + (x1 - x0) * f; y = y0 + (y1 - y0) * f; t = (i + f) / (K - 1)
                ww = wid[s] * (1 - .7 * t * t); al = alpha[s] * min(1., t * 12 + .15) * (1 - .75 * t ** 4)
                R = int(ww + 1.5)
                for yy in range(max(int(y) - R, 0), min(int(y) + R + 1, H)):
                    for xx in range(max(int(x) - R, 0), min(int(x) + R + 1, W)):
                        d = np.sqrt((xx + .5 - x) ** 2 + (yy + .5 - y) ** 2); c = min(1., ww + .5 - d)
                        if c <= 0: continue
                        c = c * al * .5
                        m = c if acc[yy, xx] > .05 else 1.
                        img[yy, xx, 0] += (val[s] * (.92 + .16 * t) - img[yy, xx, 0]) * m
                        img[yy, xx, 1] += (rnd[s] - img[yy, xx, 1]) * m
                        acc[yy, xx] += (1 - acc[yy, xx]) * c


def lock(w, h, rng, count, clumps=5, clump=.6, spread=.8, drift=.02, wave=0., freq=2., length=(.7, 1.), root=.15, width=1., alpha=.9, point=.5, curl=0., zig=0., var=.1, K=48, S=2):
    W, H = w * S, h * S; t = np.linspace(0, 1, K)[None]
    cx = .5 + ((np.arange(clumps) + rng.uniform(.15, .85, clumps)) / clumps - .5) * spread
    cend = rng.uniform(*length, clumps); cph = rng.uniform(0, 6.28, clumps); cval = rng.normal(0, var * .7, clumps); cdep = rng.random(clumps)
    cfreq = rng.uniform(.8, 1.25, clumps); cdrift = rng.normal(0, drift, clumps)
    # roots gather toward the middle, so that no card shows a straight side
    x0 = .5 + np.clip(rng.normal(0, spread * .3, count), -spread / 2, spread / 2) if point > 0 else .5 + (rng.random(count) - .5) * spread
    ci = np.argmin(np.abs(x0[:, None] - cx[None]) + rng.uniform(0, .5 / clumps, (count, clumps)), 1)
    off = np.abs(x0 - .5) / (spread / 2)
    y1 = np.clip(lerp(rng.uniform(*length, count), cend[ci], .6) - point * .35 * off ** 2, .35, .995)
    y0 = rng.random(count) ** 1.5 * root
    y = y0[:, None] + (y1 - y0)[:, None] * t
    pull = np.clip(clump * ss(.1, .95, y) * rng.uniform(.6, 1.25, (count, 1)), 0, .95)
    # the whole lock narrows to a point
    x = lerp(x0[:, None], cx[ci][:, None], pull)
    x = .5 + (x - .5) * (1 - point * .6 * ss(.4, 1, y))
    ph = cph[ci][:, None] + rng.normal(0, .3, (count, 1))
    x = x + cdrift[ci][:, None] * y + drift * .5 * np.sin(y * 6.28 * rng.uniform(.7, 2, (count, 1)) + rng.uniform(0, 6.28, (count, 1)))
    x = x + wave * np.sin(y * 6.28 * freq * cfreq[ci][:, None] + ph) * ss(0, .4, y)
    yy = y.copy()
    if curl:
        a = y * 6.28 * freq * cfreq[ci][:, None] + ph; r = curl * ss(0, .2, y)
        x = x + r * np.cos(a); yy = yy + r * (w / h) * np.sin(a)
    if zig: x = x + ndimage.gaussian_filter1d(rng.normal(0, zig, (count, K)), 1.5, axis=1) * 2 * ss(0, .3, t)
    x = np.clip(x, .03, .97); yy = np.clip(yy, 0, 1)
    dep = cdep[ci] * .55 + rng.random(count) * .45; o = np.argsort(dep)
    val = np.clip(.5 + cval[ci] + rng.normal(0, var, count) + (dep - .5) * .35, .1, .95)
    img = np.zeros((H, W, 2)); acc = np.zeros((H, W))
    P = np.stack([x * W, yy * (H - 1)], -1)
    _draw(P[o], val[o], rng.random(count), (width * S * .5 * rng.uniform(.7, 1.3, count))[o], (alpha * rng.uniform(.7, 1., count))[o], img, acc)
    cov = acc > .02
    out = np.dstack([dilate(img, cov), acc]).astype(np.float32)
    return cv2.resize(out, (w, h), interpolation=cv2.INTER_AREA)


def atlas():
    rng = np.random.default_rng(21); A = np.zeros((AH, AW, 3), np.float32)
    spec = dict(
        dense=dict(count=900, clumps=8, clump=.4, spread=.95, length=(.75, 1), point=.25, width=1.6),
        dense2=dict(count=800, clumps=6, clump=.5, spread=.95, length=(.7, 1), point=.35, width=1.6, drift=.03),
        lock=dict(count=520, clumps=5, clump=.75, spread=.85, length=(.65, 1), point=.6, width=1.5),
        lock2=dict(count=420, clumps=4, clump=.8, spread=.85, length=(.6, 1), point=.7, width=1.5, drift=.04),
        lock3=dict(count=240, clumps=3, clump=.8, spread=.85, length=(.7, 1), point=.8, width=1.6, drift=.05),
        lock4=dict(count=200, clumps=2, clump=.85, spread=.85, length=(.65, 1), point=.9, width=1.6, drift=.07),
        wisp=dict(count=60, clumps=3, clump=.6, spread=.8, length=(.6, 1), point=.5, width=1.6, drift=.08),
        wisp2=dict(count=36, clumps=2, clump=.5, spread=.8, length=(.55, 1), point=.4, width=1.7, drift=.1),
        wave=dict(count=480, clumps=5, clump=.75, spread=.7, wave=.08, freq=2.5, length=(.7, 1), point=.5, width=1.5, K=80),
        wave2=dict(count=400, clumps=4, clump=.8, spread=.7, wave=.1, freq=3.2, length=(.65, 1), point=.6, width=1.5, K=80),
        short=dict(count=600, clumps=7, clump=.65, spread=.95, length=(.6, 1), point=.4, width=1.7, K=24),
        short2=dict(count=450, clumps=5, clump=.8, spread=.9, length=(.55, 1), point=.7, width=1.7, drift=.04, K=24),
        short3=dict(count=220, clumps=3, clump=.85, spread=.85, length=(.65, 1), point=.9, width=1.7, drift=.06, K=24),
        short4=dict(count=160, clumps=2, clump=.85, spread=.85, length=(.6, 1), point=1., width=1.7, drift=.08, K=24),
        edge=dict(count=260, clumps=9, clump=.4, spread=.95, length=(.5, 1), root=.5, point=0., width=1.5, alpha=.8, K=20),
        curl=dict(count=300, clumps=6, clump=.7, spread=.7, curl=.05, freq=3, length=(.7, 1), point=.3, width=1.6, K=90),
        frizz=dict(count=220, clumps=8, clump=.35, spread=.8, curl=.06, freq=6, zig=.04, length=(.5, 1), point=.2, width=1.5, K=90),
        fuzz=dict(count=60, clumps=5, clump=.1, spread=.8, wave=.12, freq=4, zig=.05, length=(.5, 1), point=.2, width=1.5, alpha=.8, K=60))
    for n, (x, y, w, h) in TILES.items():
        X, Y, W, H = x * 128, y * 128, w * 128, h * 128
        if n in spec: A[Y:Y + H, X:X + W] = lock(W, H, rng, **spec[n])
        elif n == 'solid':
            st = ndimage.gaussian_filter(rng.random((H, W)), (40, 1.)); st = (st - st.mean()) / st.std()
            s2 = ndimage.gaussian_filter(rng.random((H, W)), (60, 8)); s2 = (s2 - s2.mean()) / s2.std()
            A[Y:Y + H, X:X + W] = np.dstack([np.clip(.42 + .08 * st + .06 * s2, 0, 1), np.clip(.5 + .25 * st, 0, 1), np.ones((H, W))])
        elif n == 'strand':
            u = np.linspace(-1, 1, W)[None]; v = np.linspace(0, 1, H)[:, None]
            A[Y:Y + H, X:X + W] = np.dstack([np.full((H, W), .55), np.full((H, W), .5), np.clip(1.6 - 1.8 * np.abs(u) - .5 * v, 0, 1) * np.ones((H, W))])
    A[..., 2] = np.clip(A[..., 2] * 1.25, 0, 1)
    from PIL import Image
    g = np.concatenate([A[..., 2], A[..., 0]], 0)
    os.makedirs(OUT + '/heads', exist_ok=True)
    Image.fromarray((np.clip(g, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT + '/heads/hair.webp', quality=85, method=6)
    return A


if __name__ == '__main__':
    A = atlas(); save_img(np.repeat(A[..., 2:] * (.3 + A[..., :1]), 3, 2), '/tmp/atlas.jpg')
