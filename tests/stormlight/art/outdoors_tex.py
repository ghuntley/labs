"""Foliage atlas for the outdoor builders: assets/tex/flora.webp, 4 x 2 cells.

  python outdoors_tex.py [OUT_DIR]

Cells, left to right then down: 0 small dense leaves, 1 broad leaves, 2 fine grass, 3 tall seeding grass,
4 fern frond, 5 hanging vine, 6 flowering sprigs, 7 creeping ground cover.
"""
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
S = 1024
r = np.random.default_rng(21)


def C(c, k=1.0): return tuple(int(max(0, min(255, v * k))) for v in c) + (255,)


def leaf(d, x, y, a, L, w, c, bend=0.0, n=8, vein=True):
    ca, sa = math.cos(a), math.sin(a); mid, left, right = [], [], []
    for t in np.linspace(0, 1, n):
        o = bend * L * t * t; cx, cy = x + ca * L * t - sa * o, y + sa * L * t + ca * o
        ww = w * math.sin(min(1, t * 0.98 + 0.02) * math.pi) ** 0.75 * (1.15 - 0.4 * t)
        mid.append((cx, cy)); left.append((cx - sa * ww, cy + ca * ww)); right.append((cx + sa * ww, cy - ca * ww))
    d.polygon(left + right[::-1], fill=C(c, 0.86)); d.polygon(left + mid[::-1], fill=C(c, 1.08))
    if vein and L > 40: d.line(mid[:-1], fill=C(c, 1.25), width=max(1, int(w / 9)))


def stem(d, pts, w, c=(78, 64, 44)):
    for i in range(len(pts) - 1): d.line([pts[i], pts[i + 1]], fill=C(c), width=max(2, int(w * (1 - i / len(pts)))))


def path(x, y, a, L, curl, n=8):
    pts = [(x, y)]
    for i in range(n):
        a += curl / n; x += math.cos(a) * L / n; y += math.sin(a) * L / n; pts.append((x, y))
    return pts


def along(pts, t):
    f = t * (len(pts) - 1); i = min(len(pts) - 2, int(f)); u = f - i
    (x0, y0), (x1, y1) = pts[i], pts[i + 1]; return x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, math.atan2(y1 - y0, x1 - x0)


def cell():
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)


def inside(x, y, m=70): return math.hypot(x - S / 2, y - S / 2) < S / 2 - m


def cluster(base, L, w, count, twigs=13, spread=1.0):
    im, d = cell(); T = []
    for i in range(twigs):
        a = i / twigs * 2 * math.pi + r.uniform(-.25, .25); p = path(512 + r.normal() * 30, 512 + r.normal() * 30, a, r.uniform(260, 400), r.uniform(-.8, .8)); T.append(p)
        for k in range(2):
            x, y, b = along(p, r.uniform(.3, .7)); T.append(path(x, y, b + r.choice([-1, 1]) * .7, r.uniform(100, 180), r.uniform(-.5, .5), 4))
    for p in T: stem(d, p, 9)
    for layer in range(4):
        for _ in range(count // 4):
            p = T[r.integers(len(T))]; x, y, a = along(p, r.uniform(.1, 1) ** 0.8)
            x += r.normal() * 25; y += r.normal() * 25
            if not inside(x, y, L * .8): continue
            sh = (0.5 + layer * 0.2) * r.uniform(.85, 1.15); hue = np.array(base) * r.uniform(.9, 1.1, 3)
            if r.random() < 0.06: hue = hue * [1.3, 1.0, 0.7]
            leaf(d, x, y, a + r.normal() * spread * .8, L * r.uniform(.7, 1.25), w * r.uniform(.8, 1.2), hue * sh, r.normal() * .12)
    return im


def blade(d, x0, h, bend, w, c, y0=S - 2):
    prev = None; tip = None
    for t in np.linspace(0, 1, 12):
        x = np.clip(x0 + bend * t * t, 8, S - 8); y = y0 - h * t * (1 - 0.15 * t * abs(bend) / 300); ww = w * (1 - t ** 1.5) + .8
        cur = ((x - ww, y), (x + ww, y))
        if prev: d.polygon([prev[0], prev[1], cur[1], cur[0]], fill=C(c, 0.5 + 0.65 * t))
        prev = cur; tip = (x, y)
    return tip


def grass(n, hmin, hmax, base, seeds=0, wmax=9):
    im, d = cell()
    for i in range(n):
        x0 = np.clip(r.normal(512, 190), 150, 874); edge = 1 - 0.6 * (abs(x0 - 512) / 380) ** 2
        h = r.uniform(hmin, hmax) * edge; k = 0.65 + 0.45 * i / n
        c = np.array(base) * k * r.uniform(.85, 1.15) * r.uniform(.93, 1.07, 3)
        if r.random() < 0.15: c = np.array([150, 135, 85]) * k
        blade(d, x0, h, r.normal() * 90 + (x0 - 512) * .4, r.uniform(4, wmax), c)
    for i in range(seeds):
        x0 = r.uniform(300, 720); c = np.array([140, 135, 80]) * r.uniform(.8, 1.1); tx, ty = blade(d, x0, r.uniform(700, 960), r.normal() * 80, 4, c)
        for k in range(14): ox = tx + (5 if k % 2 else -5); d.ellipse([ox - 7, ty + k * 7, ox + 7, ty + k * 7 + 16], fill=C((170, 150, 100), r.uniform(.7, 1.1)))
    return im


def fern():
    im, d = cell(); p = path(512, S - 4, -math.pi / 2, 990, 0.12, 30)
    for i in range(24):
        t = 0.08 + i / 24 * 0.9; x, y, a = along(p, t); L = 270 * math.sin(min(1, t * 1.05 + .12) * math.pi) ** 0.8 + 20
        for s in (-1, 1):
            c = np.array([82, 118, 48]) * r.uniform(.85, 1.1) * (0.7 + 0.4 * t); q = path(x, y, a + s * 1.15, L, -s * 0.35, 10)
            for k in range(12):
                u = k / 12; qx, qy, qa = along(q, u)
                for s2 in (-1, 1): leaf(d, qx, qy, qa + s2 * 0.9, (34 * (1 - u * .7)) * min(1, L / 200) + 8, 9, c * r.uniform(.9, 1.1), n=5, vein=False)
            stem(d, q, 5, (90, 110, 50))
    stem(d, p, 12, (96, 104, 56)); return im


def vine():
    im, d = cell()
    for i in range(16):
        x = 50 + i * 61 + r.normal() * 15; L = r.uniform(350, 1010) * (1 - 0.4 * abs(x - 512) / 512); ph = r.uniform(0, 6)
        p = [(x + math.sin(t * 9 + ph) * 14, t * L) for t in np.linspace(0, 1, 30)]; stem(d, p, 5, (70, 78, 44))
        for k in range(int(L / 9)):
            t = r.uniform(0, 1) ** 1.3; qx, qy, a = along(p, t); s = r.choice([-1, 1])
            leaf(d, qx, qy, a + s * r.uniform(.5, 1.4), r.uniform(26, 44) * (1 - t * .4), r.uniform(9, 14) * (1 - t * .3), np.array([78, 108, 50]) * r.uniform(.6, 1.2), r.normal() * .15, n=5, vein=False)
    return im


def flowers():
    im, d = cell()
    for i in range(60):
        x0 = r.uniform(220, 800); blade(d, x0, r.uniform(200, 520), r.normal() * 100 + (x0 - 512) * .4, r.uniform(6, 12), np.array([90, 115, 55]) * r.uniform(.7, 1.1))
    for i in range(16):
        x0 = r.uniform(250, 770); tx, ty = blade(d, x0, r.uniform(450, 900), r.normal() * 90, 5, (90, 110, 55)); R = r.uniform(26, 44)
        for k in range(6):
            a = k / 6 * 6.283; leaf(d, tx, ty, a, R, R * .38, np.array([235, 232, 225]) * r.uniform(.85, 1.05), n=6, vein=False)
        d.ellipse([tx - 9, ty - 9, tx + 9, ty + 9], fill=C((225, 180, 70)))
    return im


def creeper():
    im, d = cell(); T = [path(512, 512, i * 0.7 + r.uniform(0, .5), r.uniform(300, 430), r.uniform(-1.5, 1.5), 12) for i in range(16)]
    for p in T: stem(d, p, 8, (80, 84, 48))
    for layer in range(3):
        for _ in range(520):
            x, y, a = along(T[r.integers(16)], r.uniform(0, 1)); x += r.normal() * 30; y += r.normal() * 30
            if inside(x, y, 60): leaf(d, x, y, r.uniform(0, 6.3), r.uniform(26, 44), r.uniform(10, 16), np.array([92, 116, 52]) * (0.6 + 0.25 * layer) * r.uniform(.85, 1.15), n=6)
    return im


def flora():
    cells = [cluster((88, 112, 52), 66, 19, 2200, 16), cluster((80, 110, 50), 120, 36, 520, 10), grass(520, 350, 950, (112, 128, 62), 0, 11), grass(320, 450, 980, (120, 128, 66), 9, 12), fern(), vine(), flowers(), creeper()]
    A = np.zeros((1024, 2048, 4), np.uint8)
    for i, im in enumerate(cells):
        a = np.asarray(im.resize((512, 512), Image.LANCZOS)).astype(float)
        m = a[..., 3] > 60; idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
        rgb = a[idx[0], idx[1], :3]; al = a[..., 3].copy(); al[:3] = al[-3:] = 0; al[:, :3] = al[:, -3:] = 0
        y, x = (i // 4) * 512, (i % 4) * 512; A[y:y + 512, x:x + 512, :3] = rgb; A[y:y + 512, x:x + 512, 3] = al
    os.makedirs(f'{OUT}/tex', exist_ok=True)
    Image.fromarray(A, 'RGBA').save(f'{OUT}/tex/flora.webp', quality=88, method=5, exact=True)


if __name__ == '__main__': flora()
