# Flipbooks for fire, smoke and explosions: assets/fx.webp, a 2048x1024 sheet of 8x8-frame tiles.
# Left half: 64 frames of a looping flame (r heat, g density). Right half: 32 frames of a billowing
# puff (rg normal, b density) above 32 frames of a fireball (r heat, g density, b shading).
# usage: fx.py <out.webp>
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

N = 128
rng = np.random.default_rng(7)

def field(shape, beta=2.2, seed=0, stretch=(1, 1, 1)):
    """Tileable fractal noise from filtered white noise."""
    r = np.random.default_rng(seed).standard_normal(shape)
    f = np.meshgrid(*[np.fft.fftfreq(s) * s * k for s, k in zip(shape, stretch)], indexing='ij')
    k = np.sqrt(sum(x ** 2 for x in f)); k[0, 0, 0] = 1
    amp = 1 / k ** (beta / 2 * 1.4); amp[k < 1.5] = 0; amp[0, 0, 0] = 0
    n = np.real(np.fft.ifftn(np.fft.fftn(r) * amp)); return ((n - n.mean()) / n.std()).astype(np.float32)

def samp(F, t, y, x):
    return ndimage.map_coordinates(F, [np.broadcast_to(t, y.shape) * F.shape[0], y * F.shape[1], x * F.shape[2]], order=1, mode='grid-wrap')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / (N - 1)
X = xx * 2 - 1; Y = 1 - yy   # Y up from 0 to 1
edge = ss(0, .08, xx) * ss(1, .92, xx) * ss(0, .06, Y) * ss(1, .9, Y)

def flame():
    A = field((32, 64, 64), 2.4, 1); B = field((32, 64, 64), 2.0, 2); C = field((32, 64, 64), 2.6, 3)
    out = []
    for i in range(64):
        t = i / 64
        w1 = samp(A, t, Y * .5 - t, xx * .5); w2 = samp(C, t, Y * .6 - t * 2, xx * .6 + .3)
        u = xx + w1 * .07 * (.3 + Y); v = Y + w2 * .05
        n = samp(B, t * 1, v * .7 - t * 2, u * .9) * .6 + samp(A, t, v * 1.4 - t * 3, u * 1.6) * .4
        x = (u * 2 - 1)
        width = .8 * np.clip(1 - v, 0, 1) ** .8 * ss(-.05, .2, v) + .02
        body = 1 - np.abs(x) / width
        d = body * 1.1 + n * (.35 + .9 * v) - v * .55
        dens = ss(0, .5, d) * edge
        heat = np.clip(d * .4 + .3 - v * .5 + n * .12, 0, 1) * dens
        out.append(np.dstack([heat, dens, np.zeros_like(d)]))
    return out

def puff():
    A = field((32, 64, 64), 3.2, 11); B = field((32, 64, 64), 2.8, 12)
    yc = Y * 2 - 1; r = np.hypot(X, yc); out = []
    for i in range(32):
        t = i / 32
        n = samp(A, t * .5, Y * .6 - t * .1, xx * .6) + .5 * samp(B, t * .5, Y * 1.2, xx * 1.2 + t * .1)
        h = np.clip((1 - r) * 1.8 + n * .3 - .3, 0, None)
        dens = ss(0, .9, h) * ss(1, .75, r)
        hs = ndimage.gaussian_filter(h * .6 + n * .1, 4)
        gy, gx = np.gradient(hs)
        nx, ny = -gx * 22, gy * 22; l = np.sqrt(nx ** 2 + ny ** 2 + 1)
        out.append(np.dstack([nx / l * .5 + .5, ny / l * .5 + .5, dens]))
    return out

def ball():
    A = field((32, 64, 64), 3.0, 21); B = field((32, 64, 64), 2.6, 22)
    yc = Y * 2 - 1; r = np.hypot(X, yc); out = []
    for i in range(32):
        t = i / 31; R = .35 + .5 * (1 - (1 - t) ** 3)
        s = .45 / (R + .35)
        n = samp(A, t * .6, (Y - .5) * s * 1.2 - t * .15, (xx - .5) * s * 1.2) + .5 * samp(B, t * .6, (Y - .5) * s * 2.5, (xx - .5) * s * 2.5)
        h = (R - r) / R * 1.8 + n * .3 - .15
        dens = ss(0, .45, h - t * .5 * (1 + n * .5)) * ss(1, .85, r) * (1 - ss(.7, 1, t))
        heat = np.clip(np.minimum(h, 1.0) * .5 + .35 - t * 1.5 + n * .25, 0, 1) * dens
        hs = ndimage.gaussian_filter(np.clip(h, 0, 2), 3); gy, gx = np.gradient(hs)
        shade = np.clip(.5 + (gy * 14 - gx * 6), 0, 1)
        out.append(np.dstack([heat, dens, shade]))
    return out

sheet = np.zeros((1024, 2048, 3), np.float32)
def put(frames, x0, y0):
    for i, f in enumerate(frames): sheet[y0 + i // 8 * N:y0 + i // 8 * N + N, x0 + i % 8 * N:x0 + i % 8 * N + N] = f
put(flame(), 0, 0); put(puff(), 1024, 0); put(ball(), 1024, 512)
Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1], quality=82, method=6)
