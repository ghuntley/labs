# python3 foliage.py <outdir> : paints the foliage atlas used by the game's trees.
# Left half: a fir bough (stem at the left). Right half: a cluster of broad leaves.
# r shade, g where snow settles, a coverage.
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

N = 1024; R = random.Random(7)


def bough():
    im = Image.new('LA', (N, N), (0, 0)); g = ImageDraw.Draw(im); snow = Image.new('L', (N, N)); gs = ImageDraw.Draw(snow)
    def twig(x, y, a, L, w, depth):
        steps = int(L / 7); pts = []
        for i in range(steps):
            u = i / steps; a += R.uniform(-.05, .05); nx, ny = x + math.cos(a) * 7, y + math.sin(a) * 7; pts.append((x, y, u))
            g.line([(x, y), (nx, ny)], fill=(60, 255), width=max(2, int(w * (1 - u * .7))))
            for s in (-1, 1):
                for _ in range(2):
                    b = a + s * R.uniform(.5, 1.1); l = R.uniform(14, 26) * (1 - .4 * u)
                    v = int(R.uniform(90, 255) * (.6 + .4 * u)); g.line([(x, y), (x + math.cos(b) * l, y + math.sin(b) * l)], fill=(v, 255), width=4)
            if depth and i % (9 if depth == 2 else 7) == 3 and u < .9:
                for s in (-1, 1): twig(x, y, a + s * R.uniform(.6, .95), L * ((.42 - .34 * u) if depth == 2 else (.4 - .25 * u)) * R.uniform(.8, 1.15), w * .6, depth - 1)
            x, y = nx, ny
        for (px, py, u) in pts[::3]:
            if R.random() < .3: r = R.uniform(6, 16) * (1 - .5 * u); gs.ellipse((px - r * 1.4, py - r, px + r * 1.4, py + r), fill=255)
    twig(10, N / 2, 0, N - 40, 14, 2)
    return im, snow


def leaves():
    im = Image.new('LA', (N, N), (0, 0)); g = ImageDraw.Draw(im)
    for _ in range(14):
        a = R.uniform(0, 6.28); L = R.uniform(250, 420); g.line([(N / 2, N / 2), (N / 2 + math.cos(a) * L, N / 2 + math.sin(a) * L)], fill=(50, 255), width=6)
    for i in range(900):
        a = R.uniform(0, 6.28); d = 440 * math.sqrt(R.random()) * (.8 + .2 * math.sin(a * 5 + 1)); x, y = N / 2 + math.cos(a) * d, N / 2 + math.sin(a) * d
        b = a + R.uniform(-1, 1); L = R.uniform(18, 36); v = int(min(255, R.uniform(60, 170) + i * .1))
        P = []
        for k in range(11):  # a lobed maple leaf
            t = k / 10 * 2 * math.pi; r = L * (.55 + .45 * abs(math.cos(t * 2.5)))
            P.append((x + math.cos(b + t) * r, y + math.sin(b + t) * r))
        g.polygon(P, fill=(v, 255)); g.line([(x, y), (x + math.cos(b) * L * .8, y + math.sin(b) * L * .8)], fill=(max(0, v - 50), 255), width=3)
    return im


if __name__ == '__main__':
    out = sys.argv[1]; b, s = bough(); l = leaves()
    A = np.concatenate([np.asarray(b), np.asarray(l)], 1).astype(np.float32) / 255
    S = np.concatenate([np.asarray(s.filter(ImageFilter.GaussianBlur(8))), np.zeros((N, N), np.uint8)], 1).astype(np.float32) / 255
    v, a = A[..., 0], A[..., 1]
    # bleed shade outward so that mip levels keep no dark fringe
    w = ndimage.gaussian_filter(a, 12); f = ndimage.gaussian_filter(v * a, 12) / np.maximum(w, 1e-3); v = np.where(a > .5, v, np.where(w > .01, f, .5))
    rgba = np.stack([v, S, v, a], -1)
    im = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((1024, 512), Image.LANCZOS)
    p = os.path.join(out, 'foliage.webp'); im.save(p, quality=85, method=6, exact=True); print(os.path.getsize(p) // 1024, 'KB')
