# Tileable surface detail for machines: r grime, g scratches, b grain, a mottle.
import numpy as np, math, random
from PIL import Image, ImageDraw, ImageFilter
from pack import ASSETS

N = 512
rng = np.random.default_rng(11)

def fbm(f0, oct=5, gain=0.5):
    acc = np.zeros((N, N)); a = 1; f = f0
    for _ in range(oct):
        g = rng.random((f, f))
        x = np.arange(N) / N * f; i = x.astype(int); t = x - i; t = t * t * (3 - 2 * t); j = (i + 1) % f
        v = (g[i][:, i] * (1 - t) + g[i][:, j] * t) * (1 - t)[:, None] + (g[j][:, i] * (1 - t) + g[j][:, j] * t) * t[:, None]
        acc += v * a; a *= gain; f *= 2
        if f > N: break
    return (acc - acc.min()) / (acc.max() - acc.min())

grime = fbm(4, 6, 0.6)
grime = np.clip((grime - 0.5) * 1.5 + 0.5, 0, 1)
im = Image.new('L', (N, N)); d = ImageDraw.Draw(im); R = random.Random(4)
for _ in range(260):
    x, y, a, L = R.uniform(0, N), R.uniform(0, N), R.gauss(0.6, 0.7), R.uniform(6, 70)
    v = R.randint(60, 255)
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            d.line([(x + ox, y + oy), (x + ox + math.cos(a) * L, y + oy + math.sin(a) * L)], fill=v, width=1)
scr = np.asarray(im.filter(ImageFilter.GaussianBlur(0.5))) / 255
grain = fbm(64, 3, 0.7)
mottle = fbm(3, 4, 0.5)
out = np.stack([grime, scr, grain, mottle], -1)
Image.fromarray((out * 255).astype(np.uint8), 'RGBA').save(ASSETS + '/bot/detail.webp', quality=90, exact=True, method=5)
