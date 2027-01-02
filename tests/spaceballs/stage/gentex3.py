# Surfaces made for the act sets.
import numpy as np, math, random, cv2
from common import rnd
from gentex import gen, pnoise, blur, cavity, uv, col, sstep, mix, h2n
import fetch, tex
from common import load_img

def grey(v): return np.repeat(np.asarray(v, np.float32)[..., None], 3, 2)

def scan(src, S=1024):
    """Raw maps of a CC0 scan, to build on."""
    return tex._maps(src) if S == 1024 else {k: tex.resize(v, S) for k, v in tex._maps(src).items()}
def lum(c): return c @ np.array([0.3, 0.59, 0.11], np.float32)
def rel(c):
    l = lum(c); return l / max(l.mean(), 1e-3)

def domes(S, pts, r, amp=1.0):
    """A height field of round rivet heads at pixel positions, wrapping at the edges."""
    H = np.zeros((S, S), np.float32); R = int(math.ceil(r)) + 1
    y, x = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
    for px, py in pts:
        cx, cy = int(round(px)), int(round(py)); d = np.sqrt((x - (px - cx)) ** 2 + (y - (py - cy)) ** 2) / r
        k = np.sqrt(np.clip(1 - d * d, 0, 1)) * amp
        ys, xs = (np.arange(cy - R, cy + R + 1) % S), (np.arange(cx - R, cx + R + 1) % S)
        H[np.ix_(ys, xs)] = np.maximum(H[np.ix_(ys, xs)], k)
    return H

def stipple(S, seed):
    """The pebbled skin of moulded fibreglass scenery."""
    a = pnoise(S, 128, seed, 2); b = pnoise(S, 256, seed + 1, 1); c = pnoise(S, 48, seed + 2, 2)
    return (a * 0.5 + b * 0.3 + c * 0.2).astype(np.float32)

@gen('moulded', 1.6, n=0.7, res=512, uses='acg:Metal032', v=2)
def _moulded():
    S = 512; st = stipple(S, 3); m = pnoise(S, 4, 8, 5); sc = rel(scan('acg:Metal032', S)['c'])
    v = 0.7 * (0.95 + 0.1 * st) * (0.94 + 0.12 * m) * (0.9 + 0.1 * sc)
    return dict(c=grey(v), h=st, bump=2.5, r=0.4 + 0.18 * m + 0.06 * (st - 0.5))

@gen('riveted', 2.4, n=0.7, d=0.012, v=2)
def _riveted():
    """Tall moulded plates, 1.2 m wide, edged and crossed with rows of rivets."""
    S = 1024; x, y = uv(S); st = stipple(S, 5); m = pnoise(S, 5, 9, 5); streak = pnoise(S, (40, 3), 12, 3)
    fx = (x * 2) % 1; fy = y % 1
    ex = np.minimum(fx, 1 - fx) * 512; ey = np.minimum(fy, 1 - fy) * 1024
    seam = sstep(0.5, 3.5, np.minimum(ex, ey))
    pts = []
    for p in range(2):
        for k in range(16):
            yy = (k + 0.5) * 64
            pts += [(p * 512 + 20, yy), (p * 512 + 492, yy)]
        for k in range(1, 7):
            xx = p * 512 + 20 + k * 472 / 7
            pts += [(xx, 32), (xx, 992)]
            if k % 1 == 0: pts += [(xx, 480), (xx, 544)]
    rv = domes(S, pts, 7.5)
    tone = np.where(x < 0.5, 1.0, 0.96)
    H = seam * 0.5 + rv * 0.6 + st * 0.04
    ao = cavity(H, 5, 2.0)
    ring = np.clip(blur(rv, 6) * 3 - rv, 0, 1)
    v = 0.7 * tone * (0.95 + 0.1 * st) * (0.92 + 0.16 * m) * (0.95 + 0.1 * streak) * (0.55 + 0.45 * seam) * (1 - 0.3 * ring) * (1 + 0.25 * rv)
    return dict(c=grey(v), h=H, bump=10, ao=ao, r=np.clip(0.42 + 0.18 * m - 0.15 * rv + 0.06 * (st - 0.5), 0, 1))

@gen('deck', 3.0, n=0.65, d=0.005, mode='floor', uses='ph:metal_plate', v=2)
def _deck():
    """Smooth, scuffed deck plates with fine seams."""
    S = 1024; x, y = uv(S); M = scan('ph:metal_plate'); sc = rel(M['c'])
    f = np.maximum(np.abs((x * 2) % 1 - 0.5), np.abs((y * 2) % 1 - 0.5)); seam = 1 - sstep(0.496, 0.499, f)
    R = rnd(4); tone = R.uniform(0.95, 1.05, (2, 2))[(y * 2).astype(int), (x * 2).astype(int)]
    m = pnoise(S, 4, 21, 5); scuff = pnoise(S, (6, 60), 22, 3)
    v = 0.65 * tone * (0.85 + 0.15 * np.clip(sc, 0.5, 1.6)) * (0.92 + 0.16 * m) * (0.55 + 0.45 * seam)
    r0 = M['r']; r0 = (r0 - r0.mean()) / (r0.std() + 1e-3)
    r = np.clip(0.3 + 0.05 * r0 + 0.1 * (scuff - 0.5) + 0.1 * (m - 0.5) + (1 - seam) * 0.3, 0.15, 0.9)
    return dict(c=grey(v), h=blur(seam.astype(np.float32), 1.2) + (sc - 1) * 0.03, bump=4, r=r)

@gen('bars2', 1.5, n=0.6, d=0.03, m=0.3, v=4)
def _bars2():
    """Open bar grating over a dark pit: bearing bars across, thin ties along."""
    S = 1024; x, y = uv(S); a = np.abs((y * 12) % 1 - 0.5); b = np.abs((x * 2) % 1 - 0.5)
    bar = sstep(0.3, 0.36, a); cross = sstep(0.485, 0.49, b); h = np.maximum(bar, cross * 0.9).astype(np.float32)
    crown = 1 - 0.35 * sstep(0.44, 0.36, a) * (1 - cross)
    n = pnoise(S, 8, 4); f = pnoise(S, (8, 96), 5, 2)
    return dict(c=grey((0.2 + h * 0.45 * crown) * (0.85 + 0.3 * n) * (0.92 + 0.16 * f)), h=blur(h, 2.5), bump=7, r=np.where(h > 0.5, 0.45 + 0.15 * n, 0.9))
