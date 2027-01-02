# Tiling surfaces laid out from scanned grain: riveted hull plating, caulked decking,
# laid rope, canvas and a bamboo culm. Writes the same maps surfaces.py reads.
import os
import numpy as np
from PIL import Image
from scipy import ndimage

N = 1024
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N

def load(work, k, s='c', rep=1):
    im = Image.open(f'{work}/tex/{k}_{s}.jpg').convert('RGB' if s == 'c' else 'L').resize((N // rep, N // rep), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    return np.tile(a, (rep, rep, 1) if s == 'c' else (rep, rep)) if rep > 1 else a

def noise(seed, f, aniso=(1, 1)):
    """Tileable noise in 0..1 with features about 1/f of the tile."""
    r = np.random.default_rng(seed).standard_normal((N, N))
    fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.fftfreq(N)[None] * N
    g = np.exp(-((fx / (f * aniso[0])) ** 2 + (fy / (f * aniso[1])) ** 2))
    a = np.real(np.fft.ifft2(np.fft.fft2(r) * g)); a = (a - a.mean()) / a.std()
    return np.clip(a * .2 + .5, 0, 1).astype(np.float32)

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rel(c): l = c.mean(2); return l / l.mean()

def save(work, k, c, h, r, bump=4.0):
    h = np.clip(h, 0, 1).astype(np.float32)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * bump; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * bump
    l = np.sqrt(gx * gx + gy * gy + 1); n = np.dstack([-gx / l, gy / l, 1 / l]) * .5 + .5
    o = np.clip(1 - np.maximum(ndimage.gaussian_filter(h, 6, mode='wrap') - h, 0) * 1.5, .3, 1)
    for s, a in (('c', c), ('n', n), ('h', h), ('r', r), ('o', o)):
        Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{work}/tex/{k}_{s}.jpg', quality=93)

def plating(work, k, base, rust, rows=3, cols=2, rivets=True, seed=1, rough=.55):
    rng = np.random.default_rng(seed)
    grain = rel(load(work, 'b_blue')); sheet = rel(load(work, 'b_sheet')); rc = load(work, 'b_rust'); st = rel(load(work, 'b_streak'))
    row = np.floor(Y * rows).astype(int); u = (X * cols + (row % 2) * .5); col = np.floor(u).astype(int) % cols
    fu, fv = (u % 1) / cols * N, (Y * rows % 1) / rows * N; du = np.minimum(fu, N / cols - fu); dv = np.minimum(fv, N / rows - fv); d = np.minimum(du, dv)
    tone = rng.uniform(.93, 1.07, (rows, cols))[row, col]
    c = np.array(base) * (tone * (1 + (grain - 1) * .5) * (1 + (sheet - 1) * .35))[..., None]
    seam = ss(4, 1, d); h = .6 - seam * .5 + (noise(seed + 1, 5) - .5) * .5 + (sheet - 1) * .05
    # dishing between frames
    h += np.sin(X * np.pi * 2 * 8) * .06
    c = c * (1 - .45 * seam)[..., None]
    if rivets:
        sp = N / 48; a = np.hypot(np.abs(dv - 12), (X * N % sp) - sp / 2); b = np.hypot(np.abs(du - 12), (Y * N % sp) - sp / 2)
        rv = ss(4.5, 2, np.minimum(a, b)); h += rv * .35; c = c * (1 + .08 * rv)[..., None]
    # rust bleeding down from seams and worn through in patches
    below = np.exp(-fv / 90); run = ss(.55, .8, noise(seed + 2, 3, (14, .6)) + (1 - st) * .3) * below
    patch = ss(.78, 1.0, noise(seed + 3, 5) * .6 + noise(seed + 4, 60) * .45 + (sheet - 1) * .5 + np.exp(-d / 25) * .15) * .7
    q = np.clip((run * .7 + patch + seam * .3) * rust, 0, .85)[..., None]
    c = c * (1 - q) + rc * np.array([.8, .65, .55]) * q
    r = rough + (grain - 1) * .3 + (noise(seed + 5, 8) - .5) * .2; r = r * (1 - q[..., 0]) + .9 * q[..., 0]
    save(work, k, c, h + q[..., 0] * (sheet - 1) * .2, r, 3)

def decking(work, k, base, n=16, caulk=(.08, .07, .06), gap=2.5, rough=.6, seed=3, var=.12, src='b_teak'):
    """Planks running along v, each cut from a different strip of the scan."""
    rng = np.random.default_rng(seed); g = rel(load(work, src)); g = np.rot90(g) if np.abs(np.diff(g, axis=0)).mean() > np.abs(np.diff(g, axis=1)).mean() else g
    i = np.floor(X * n).astype(int); w = N / n; fu = X * N - i * w
    off = rng.uniform(0, 1, n)[i]; v = (Y + off) % 1; seg = np.floor(v * 2).astype(int)
    tone = rng.uniform(1 - var, 1 + var, (n, 2))[i, seg]
    sx = (rng.integers(0, N, (n, 2))[i, seg] + fu.astype(int)) % N; sy = (rng.integers(0, N, (n, 2))[i, seg] + (Y * N).astype(int)) % N
    gr = g[sy, sx]
    du = np.minimum(fu, w - fu); fv = (v * 2 % 1) * N / 2; dv = np.minimum(fv, N / 2 - fv)
    j = np.maximum(ss(gap + 1.2, gap - .5, du), ss(gap, gap * .4, dv))
    wear = noise(seed, 4)
    c = np.array(base) * (tone * np.clip(gr, .5, 1.6) * (.9 + .2 * wear))[..., None]
    c = c * (1 - j[..., None]) + np.array(caulk) * j[..., None]
    h = .85 + (gr - 1) * .25 - ss(gap + 5, gap, du) * .2; h = h * (1 - j) + .2 * j
    save(work, k, c, h, rough + (gr - 1) * .3 + (wear - .5) * .3 + j * .2, 3)

def rope(work, k):
    g = rel(load(work, 'b_hess', rep=2)); t = (X * 3 + Y * 6) % 1
    s = np.sin(t * np.pi) ** .6; fib = np.sin((X * 60 - Y * 30) * 2 * np.pi) * .5 + .5
    h = s * .85 + fib * .1 + (g - 1) * .1
    save(work, k, np.array([.62, .53, .38]) * ((.45 + .55 * s) * (.85 + .2 * fib) * np.clip(g, .6, 1.4))[..., None], h, np.full((N, N), .95), 6)

def canvas(work, k):
    g = rel(load(work, 'b_canvas', rep=4)); l = rel(load(work, 'b_cloth', rep=2))
    fold = noise(8, 5, (1.6, .6)); stain = ss(.55, 1.0, noise(9, 4) * .8 + noise(10, 20) * .3) * .6
    d = np.minimum(X * 2 % 1, 1 - X * 2 % 1) * N / 2; seam = ss(6, 2, d); stitch = ss(1.5, .5, np.abs(d - 10)) * ((Y * 128 % 1) < .6)
    c = np.array([.7, .68, .62]) * ((1 + (g - 1) * .5) * (1 + (l - 1) * .4) * (.9 + .2 * fold) * (1 - .2 * stain) * (1 - .15 * seam) * (1 - .2 * stitch))[..., None]
    save(work, k, c, .5 + (fold - .5) * .8 + (g - 1) * .15 + seam * .2, np.full((N, N), .92) - stain * .05, 3)

def culm(work, k):
    g = np.rot90(rel(load(work, 'b_bamboo'))); fib = noise(4, 3, (30, .5))
    v = (Y * 3) % 1; d = np.minimum(v, 1 - v) * N / 3; node = ss(10, 3, d); ring = ss(3, 1, np.abs(d - 0))
    blot = ss(.55, .95, noise(5, 5, (2, 1))) * .7
    c = np.array([.66, .56, .34]) * ((.85 + .3 * fib) * (1 + (g - 1) * .5) * (1 - .25 * node) * (1 - .3 * ring) * (1 - .18 * blot))[..., None]
    save(work, k, c, .5 + node * .4 + (fib - .5) * .15, .45 + (fib - .5) * .2 + blot * .2, 4)

def gelcoat(work, k):
    g = rel(load(work, 'b_blue')); st = ss(.6, .9, noise(12, 3, (12, .5))) * .12; sc = ss(.75, .9, noise(13, 30)) * .08
    c = np.array([.8, .8, .78]) * ((1 + (g - 1) * .25) * (1 - st - sc))[..., None]
    save(work, k, c, .5 + (noise(14, 20) - .5) * .3, .3 + st * 2 + sc * 3 + (g - 1) * .3, 1.5)

COMPOSED = {
    'hullplate': lambda w: plating(w, 'hullplate', (.5, .53, .56), .45),
    'rustplate': lambda w: plating(w, 'rustplate', (.42, .4, .38), 1.3, seed=7, rough=.7),
    'steeldeck': lambda w: plating(w, 'steeldeck', (.45, .42, .4), .7, rows=4, cols=2, rivets=False, seed=11, rough=.75),
    'teak': lambda w: decking(w, 'teak', (.62, .5, .38), caulk=(.16, .13, .1), gap=1.8, var=.09),
    'holystone': lambda w: decking(w, 'holystone', (.66, .62, .55), n=14, caulk=(.3, .28, .25), gap=1.2, rough=.8, seed=5, var=.06),
    'rope': lambda w: rope(w, 'rope'),
    'canvas': lambda w: canvas(w, 'canvas'),
    'culm': lambda w: culm(w, 'culm'),
    'gelcoat': lambda w: gelcoat(w, 'gelcoat'),
}
