"""Shared tileable textures used by every surface.  python -m surface.shared

shared/detail.webp  about 1.6 m per tile: R smudges, wipes and fingerprints; G scratches; B chipping noise (uniform)
shared/noise.webp   R broad billows, G medium breakup, B fine grain, all uniform over 0..1
"""
import os
import numpy as np
from PIL import Image, ImageDraw
from . import LIB
from .texlib import fbm, blur, norm01, sstep, worley, warp, equalize, save, resize

N = 1024
rng = np.random.default_rng(1999)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)




def stamp(dst, cx, cy, rad, fn):
    """Add fn(dx, dy) around a point, wrapping at the borders."""
    r = int(rad)
    o = np.arange(-r, r + 1)
    dx, dy = np.meshgrid(o, o)
    v = fn(dx.astype(np.float32), dy.astype(np.float32))
    iy, ix = (cy + o) % N, (cx + o) % N
    dst[np.ix_(iy, ix)] = np.maximum(dst[np.ix_(iy, ix)], v)


def smudges():
    a = fbm(N, 11, 4, 6, 0.6)
    b = fbm(N, 12, 6, 5, 0.55)
    cloud = sstep(0.35, 0.85, warp(a, (b - 0.5) * 160, (a - 0.5) * 120)) * 0.55
    marks = np.zeros((N, N), np.float32)
    fine = fbm(N, 13, 32, 4, 0.6)
    # wiped arcs
    for _ in range(26):
        cx, cy = rng.integers(0, N, 2)
        R, w, a0, span, k = rng.uniform(60, 220), rng.uniform(14, 46), rng.uniform(0, 6.28), rng.uniform(0.5, 1.6), rng.uniform(0.25, 0.7)
        ph = rng.uniform(0, 6.28)

        def f(dx, dy):
            d = np.hypot(dx, dy)
            t = (np.arctan2(dy, dx) - a0) % 6.2832
            along = np.sin(np.clip(t / span, 0, 1) * np.pi) * (t < span)
            across = np.exp(-((d - R) / w) ** 2)
            streak = 0.65 + 0.35 * np.sin(d * 0.9 + ph) * np.sin(d * 0.23 + ph * 2)
            return k * along * across * streak
        stamp(marks, cx, cy, R + w * 2.2, f)
    # fingerprints in small clusters
    for _ in range(16):
        gx, gy = rng.integers(0, N, 2)
        for _ in range(rng.integers(2, 6)):
            cx, cy = (gx + rng.integers(-50, 50)) % N, (gy + rng.integers(-50, 50)) % N
            ang, k, s = rng.uniform(0, 3.14), rng.uniform(0.4, 0.9), rng.uniform(0.8, 1.3)

            def f(dx, dy):
                u = (dx * np.cos(ang) + dy * np.sin(ang)) / (7 * s)
                v = (-dx * np.sin(ang) + dy * np.cos(ang)) / (10 * s)
                d = np.hypot(u, v)
                return k * np.clip(1.2 - d, 0, 1) * (0.75 + 0.25 * np.sin(d * 22))
            stamp(marks, cx, cy, 16 * s, f)
    marks = blur(marks, 1.2) * (0.6 + 0.8 * fine)
    return np.clip(cloud * (0.7 + 0.6 * fine) + marks, 0, 1)


def scratches():
    S = 2
    im = Image.new('L', (N * S, N * S), 0)
    dr = ImageDraw.Draw(im)

    grip = None

    def line(pts, w, v):
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                q = [((x + ox * N) * S, (y + oy * N) * S) for x, y in pts]
                xs = [p[0] for p in q]; ys = [p[1] for p in q]
                if max(xs) < 0 or min(xs) > N * S or max(ys) < 0 or min(ys) > N * S:
                    continue
                n = len(q) - 1
                for i in range(n):
                    t = np.sin((i + 0.5) / n * np.pi) ** 0.8 * grip[i]
                    dr.line([q[i], q[i + 1]], fill=int(255 * v * t), width=w)

    def scratch(x, y, ang, L, bend, w, v):
        nonlocal grip
        n = max(4, int(L / 5))
        # pressure wavers along the stroke, so no scratch is one even line
        grip = np.clip(0.65 + 0.35 * np.sin(np.arange(n) * rng.uniform(0.3, 1.1) + rng.uniform(0, 6.28)) + rng.normal(0, 0.15, n), 0.15, 1)
        pts = []
        for i in range(n + 1):
            pts.append((x, y))
            ang += bend / n + rng.normal(0, 0.02)
            x += np.cos(ang) * L / n; y += np.sin(ang) * L / n
        line(pts, w, v)

    for _ in range(150):  # 2 to 14 cm
        scratch(*rng.uniform(0, N, 2), rng.uniform(0, 6.28), 12 + 78 * rng.random() ** 2, rng.normal(0, 0.35), int(rng.choice([2, 2, 3])), rng.uniform(0.3, 1))
    for _ in range(14):  # scuffed clusters
        cx, cy = rng.uniform(0, N, 2); a = rng.uniform(0, 6.28)
        for _ in range(rng.integers(8, 20)):
            scratch(cx + rng.normal(0, 16), cy + rng.normal(0, 16), a + rng.normal(0, 0.15), rng.uniform(10, 50), rng.normal(0, 0.2), 2, rng.uniform(0.2, 0.7))
    im = im.resize((N, N), Image.LANCZOS)
    return np.clip(np.asarray(im).astype(np.float32) / 255 * 1.3, 0, 1)


def chips():
    """Flaking pattern: angular cells of several sizes inside broader islands, so a moving threshold
    opens ragged chips that grow and merge the way paint fails."""
    rng2 = np.random.default_rng(5)
    acc = np.zeros((N, N), np.float32)
    wx, wy = (fbm(N, 31, 8, 4) - 0.5) * 30, (fbm(N, 32, 8, 4) - 0.5) * 30
    for cells, w, s in ((10, 0.30, 1), (28, 0.30, 2), (70, 0.22, 3), (160, 0.12, 4)):
        f1, f2, i = worley(N, cells, 40 + s)
        val = rng2.random(cells * cells).astype(np.float32)[i]
        cell = val * 0.75 + 0.25 * (1 - norm01(f1))
        acc += w * warp(cell, wx * (20 / cells) ** 0.5, wy * (20 / cells) ** 0.5)
    acc += 0.45 * fbm(N, 23, 5, 6, 0.6) + 0.12 * fbm(N, 24, 48, 3, 0.7)
    return equalize(blur(acc, 0.7))


def noise(n=512):
    a = fbm(n, 71, 3, 3, 0.45)
    b = fbm(n, 72, 3, 2, 0.5)
    a = warp(a, (b - 0.5) * 40, (np.roll(b, 200, 0) - 0.5) * 40)
    c = fbm(n, 73, 8, 5, 0.55)
    d = fbm(n, 74, 32, 4, 0.65)
    return np.dstack([equalize(a), equalize(c), equalize(d)])


def main(out=None):
    out = out or os.path.join(LIB, 'shared')
    save(np.dstack([smudges(), scratches(), chips()]), os.path.join(out, 'detail.webp'), 88)
    save(noise(), os.path.join(out, 'noise.webp'), 90)


if __name__ == '__main__':
    main()
