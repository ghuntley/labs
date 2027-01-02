"""Paints the atlas of Californian foliage (4x4 cells) used by js/gfx/calflora.js: assets/tex/calflora.webp and _n.
Cells carry their own colour. Run: python own/early/calflora.py [preview.jpg]"""
import os, sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../../games/big-lebowski/assets/tex'))
S, N = 512, 1024
R = random.Random(17)


def C(h, k=1., j=.06):
    c = [int(h[i:i + 2], 16) for i in (1, 3, 5)]; w = R.uniform(-j, j)
    return tuple(int(max(0, min(255, v * k * f))) for v, f in zip(c, (1 + w, 1, 1 - w))) + (255,)


class Cell:
    def __init__(s): s.im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im)


def blade(d, x, y, a, L, W, col, bend=0., prof='lance', n=8, rib=True, tip=None):
    """A leaf from (x, y) heading along angle a."""
    pts, L_, R_ = [], [], []
    for i in range(n + 1):
        t = i / n; aa = a + bend * t
        if i: x += math.cos(aa) * L / n; y += math.sin(aa) * L / n
        w = W * {'lance': math.sin(math.pi * min(1, t * .98 + .02)) ** .8, 'sword': (1 - t) ** .7 * min(1, .6 + t * 5), 'oval': math.sin(math.pi * min(.999, t + .03)) ** .6,
                 'paddle': min(1, t * 6) * (1 if t < .75 else math.sqrt(max(0, 1 - ((t - .75) / .25) ** 2))), 'strap': (1 - t ** 3) * .9 + .1}[prof]
        nx, ny = -math.sin(aa), math.cos(aa); pts.append((x, y)); L_.append((x + nx * w, y + ny * w)); R_.append((x - nx * w, y - ny * w))
    dark = tuple(int(v * .78) for v in col[:3]) + (255,)
    d.polygon(L_ + R_[::-1], fill=dark); d.polygon(L_ + pts[::-1], fill=col)
    if tip:
        k = int(n * .75); d.polygon(L_[k:] + R_[k:][::-1], fill=tip)
    if rib and W > 5: d.line(pts[:-1], fill=tuple(min(255, int(v * 1.18 + 8)) for v in col[:3]) + (255,), width=max(1, int(W / 7)))
    return pts


def fan(dry=False):
    """Washingtonia fan: pleated segments radiating from the hastula, split and drooping at the tips."""
    c = Cell(); d = c.d; hx, hy = N / 2, N * .68
    base = '#8a7450' if dry else '#5d7a34'
    d.line([(hx, N), (hx, hy)], fill=C('#7a6a40' if not dry else '#6a5638'), width=22)
    n = 34; spread = 2.3 if not dry else 1.5
    for i in sorted(range(n), key=lambda i: -abs(i - n / 2)):
        u = i / (n - 1) * 2 - 1; a = -math.pi / 2 + u * spread + R.uniform(-.02, .02)
        L = N * (.64 - .17 * abs(u) ** 1.2) * R.uniform(.86, 1.02)
        col = C(base, R.uniform(.75, 1.2)); bend = (u * .35 + R.uniform(-.25, .25)); split = R.uniform(.3, .42)
        wmax = L * spread * 2 / n * .62
        pts = []; x, y = hx, hy; seg = 10; Lf, Rt = [], []
        for k in range(seg + 1):
            t = k / seg; aa = a + bend * max(0, t - .5) * 2
            if k: x += math.cos(aa) * L / seg; y += math.sin(aa) * L / seg
            w = (wmax * t / .62 * 1.2 + 2) if t < split else min(wmax * t / .62, wmax * .62) * 1.05 * max(.08, 1 - ((t - split) / (1 - split)) ** 1.6)
            nx, ny = -math.sin(aa), math.cos(aa); pts.append((x, y)); Lf.append((x + nx * w, y + ny * w)); Rt.append((x - nx * w, y - ny * w))
        dark = tuple(int(v * .7) for v in col[:3]) + (255,)
        d.polygon(Lf + Rt[::-1], fill=dark); d.polygon(Lf + pts[::-1], fill=col)
        if R.random() < .5: d.polygon(Lf[9:] + Rt[9:][::-1], fill=C('#8a7a48', R.uniform(.8, 1.1)))
        if not dry and i % 3 == 0:  # threads
            px, py = pts[7]; d.line([(px, py), (px + R.uniform(-30, 30), py + R.uniform(30, 80))], fill=C('#b8b090'), width=2)
    d.ellipse([hx - 22, hy - 26, hx + 22, hy + 14], fill=C('#8a8a50' if not dry else '#6a5638'))
    return c.im


def feather(stiff=False):
    """A pinnate frond along the middle of the cell, base at the bottom. Drawn wide; the mesh narrows it."""
    c = Cell(); d = c.d; base = '#56692e' if stiff else '#55762e'; n = 40 if stiff else 40
    for i in range(n):
        t = .06 + .92 * i / n; y = N * (1 - t)
        L = N * (.47 if not stiff else .45) * (math.sin(math.pi * min(1, t * 1.05 + .12)) ** .6) * R.uniform(.92, 1.05)
        for sg in (-1, 1):
            a = -math.pi / 2 + sg * ((1.15 if not stiff else .95) - .5 * t) + R.uniform(-.05, .05)
            blade(d, N / 2, y + sg * 4, a, L * 1.05, 11 if stiff else 12, C(base, R.uniform(.8, 1.15)), bend=-sg * (.1 if stiff else .35), prof='sword' if stiff else 'lance', n=6)
    d.polygon([(N / 2 - 14, N), (N / 2 + 14, N), (N / 2 + 2, 20), (N / 2 - 2, 20)], fill=C('#9a9a58'))
    return c.im


def skirt():
    """Hanging dead fronds of a fan palm's petticoat."""
    c = Cell(); d = c.d
    for layer in range(3):
        for i in range(70):
            x = R.uniform(60, N - 60); y = R.uniform(0, 200) + layer * 30; L = R.uniform(450, 800) * (1 - abs(x - N / 2) / N * .7)
            blade(d, x, y, math.pi / 2 + R.uniform(-.12, .12), min(L, N - y - 10), R.uniform(10, 20), C(R.choice(['#7a6444', '#8a7250', '#6a5438', '#94805c']), .7 + layer * .18), bend=R.uniform(-.2, .2), prof='strap', n=6, rib=False)
    return c.im


def cluster(leafc, L, W, n=420, prof='oval', bloom=None, nb=0, kind='puff', twigs=7, droop=0., spread=1., rad=.44, twig='#4a3c2c'):
    """A rounded mass of foliage grown on branching twigs."""
    c = Cell(); d = c.d; cx, cy = N / 2, N * .5; tips = []

    def grow(x, y, a, ln, w, depth):
        for i in range(5):
            a += R.uniform(-.25, .25) + droop * .1 * (1 if math.cos(a) > 0 else -1); nx, ny = x + math.cos(a) * ln / 5, y + math.sin(a) * ln / 5
            if math.hypot(nx - cx, ny - cy) > N * rad: break
            d.line([(x, y), (nx, ny)], fill=C(twig), width=max(2, int(w))); x, y = nx, ny; tips.append((x, y, a))
            if depth and R.random() < .55: grow(x, y, a + R.choice((-1, 1)) * R.uniform(.4, 1.0), ln * .6, w * .6, depth - 1)
    for i in range(twigs + 3): grow(cx + R.uniform(-40, 40), cy + R.uniform(-20, 80), i / (twigs + 3) * 6.283 + R.uniform(-.3, .3), N * .45, 9, 3)
    items = []
    for _ in range(n):
        x, y, a = R.choice(tips); z = R.random(); items.append((z, x + R.gauss(0, 40), y + R.gauss(0, 40), a))
    items.sort()
    for z, x, y, a in items:
        if math.hypot(x - cx, y - cy) > N * (rad + .02): continue
        aa = (math.pi / 2 + R.gauss(0, .5)) if droop else a + R.gauss(0, 1.1)
        k = .55 + .6 * z * (.75 + .35 * (1 - y / N))
        blade(d, x, y, aa, L * R.uniform(.7, 1.25), W * R.uniform(.8, 1.2), C(R.choice(leafc), k), bend=R.uniform(-.4, .4) if droop else R.uniform(-.15, .15), prof=prof, n=6)
    for _ in range(nb):
        x, y, a = R.choice(tips); x += R.gauss(0, 30); y += R.gauss(0, 30)
        if math.hypot(x - cx, y - cy) > N * rad: continue
        col = R.choice(bloom); k = R.uniform(.75, 1.15) * (.8 + .3 * (1 - y / N))
        if kind == 'bract':
            for _ in range(R.randint(5, 11)):
                px, py = x + R.gauss(0, 34), y + R.gauss(0, 34); a0 = R.uniform(0, 6.3)
                for j in range(3): blade(d, px, py, a0 + j * 2.09, 24, 13, C(col, k * R.uniform(.85, 1.1)), prof='oval', n=4, rib=False)
                d.ellipse([px - 3, py - 3, px + 3, py + 3], fill=(250, 240, 220, 255))
        elif kind == 'star':
            for _ in range(R.randint(4, 8)):
                px, py = x + R.gauss(0, 26), y + R.gauss(0, 26); a0 = R.uniform(0, 6.3); cc = C(col, k * R.uniform(.9, 1.1))
                for j in range(5): blade(d, px, py, a0 + j * 1.257, 17, 8, cc, prof='oval', n=4, rib=False)
        else:  # trusses of small trumpets
            for _ in range(R.randint(14, 26)):
                px, py = x + R.gauss(0, 30), y + R.gauss(0, 36); r = R.uniform(7, 13); cc = C(col, k * R.uniform(.8, 1.15))
                d.ellipse([px - r, py - r * .8, px + r, py + r * .8], fill=cc); d.ellipse([px - r * .5, py - r * .6, px + r * .2, py], fill=tuple(min(255, int(v * 1.2)) for v in cc[:3]) + (255,))
    return c.im


def jacaranda():
    c = Cell(); d = c.d
    im = cluster(['#5a7a34', '#66843a'], 26, 7, 900, twigs=8, rad=.42); c.im.alpha_composite(im)
    for _ in range(34):
        a, q = R.uniform(0, 6.3), N * .38 * math.sqrt(R.random()); x, y = N / 2 + math.cos(a) * q, N * .5 + math.sin(a) * q; k = R.uniform(.75, 1.15)
        for _ in range(34):
            px, py = x + R.gauss(0, 30), y + R.gauss(0, 40); r = R.uniform(8, 14); cc = C(R.choice(['#7466b8', '#8474c0', '#6658a8', '#9084c4']), k * R.uniform(.8, 1.15), .03)
            d.ellipse([px - r, py - r, px + r, py + r * 1.2], fill=cc); d.ellipse([px - r * .4, py - r * .5, px + r * .3, py + r * .1], fill=tuple(min(255, v + 40) for v in cc[:3]) + (255,))
    return c.im


def needles():
    """Tufts of long pine needles."""
    c = Cell(); d = c.d
    def tuft(x, y, a, k):
        for _ in range(60):
            aa = a + R.gauss(0, 1.1); L = R.uniform(80, 140)
            d.line([(x, y), (x + math.cos(aa) * L, y + math.sin(aa) * L)], fill=C(R.choice(['#3e5a2c', '#4a6632', '#56703a']), k * R.uniform(.8, 1.2)), width=5)
    pts = []
    for i in range(34):
        a = R.uniform(0, 6.3); q = N * .34 * math.sqrt(R.random()); x, y = N / 2 + math.cos(a) * q, N / 2 + math.sin(a) * q * .85
        d.line([(N / 2, N * .6), (x, y)], fill=C('#5a4030'), width=7); pts.append((x, y, a - .0 if math.sin(a) < .3 else a))
    for x, y, a in pts: tuft(x, y, a, R.uniform(.7, 1.2))
    return c.im


def cypress():
    c = Cell(); d = c.d
    for i in range(2600):
        t = R.random(); y = N * (.97 - t * .92); half = N * .36 * math.sin(math.pi * min(1, t * .85 + .15)) ** .7
        x = N / 2 + R.uniform(-1, 1) * half; k = .55 + .6 * R.random() * (1 - abs(x - N / 2) / (half + 1) * .5)
        for j in range(4):
            a = -math.pi / 2 + (x - N / 2) / N * 1.5 + R.gauss(0, .35); L = R.uniform(30, 70)
            d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=C(R.choice(['#2e4426', '#38502c', '#34482a']), k), width=9)
    return c.im


def paddle():
    """One leaf of a bird of paradise or banana, split by the wind."""
    c = Cell(); d = c.d; col = C('#4a7034')
    d.line([(N / 2, N), (N / 2, N * .7)], fill=C('#6a8048'), width=26)
    y0, y1 = N * .8, N * .1; n = 90
    for sg in (-1, 1):
        gap = 0
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            f = lambda t: N * .3 * math.sin(math.pi * min(.999, t)) ** .5
            if R.random() < .05: gap = 1; continue
            ya, yb = y0 + (y1 - y0) * t0, y0 + (y1 - y0) * t1; k = (.85 if sg > 0 else 1.05) * R.uniform(.95, 1.05)
            cc = tuple(int(v * k) for v in col[:3]) + (255,)
            d.polygon([(N / 2, ya), (N / 2 + sg * f(t0), ya - 70), (N / 2 + sg * f(t1), yb - 70 - (0 if gap else -2)), (N / 2, yb - 1)], fill=cc); gap = 0
            if i % 3 == 0: d.line([(N / 2, ya), (N / 2 + sg * f(t0), ya - 70)], fill=tuple(int(v * k * .9) for v in col[:3]) + (255,), width=2)
    d.polygon([(N / 2 - 12, y0), (N / 2 + 12, y0), (N / 2, y1)], fill=C('#a8b070'))
    return c.im


def solid():
    """Opaque leaf surface for modelled blades (agave, yucca): pale, streaked along v, darker toward the edges."""
    y, x = np.mgrid[0:N, 0:N] / N; r = np.random.default_rng(3)
    st = ndimage.gaussian_filter1d(r.random(N), 6); st = (st - st.mean()) / st.std()
    v = .78 + .05 * st[None] - .25 * (np.abs(x - .5) * 2) ** 3 + .1 * (y - .5)
    a = np.dstack([v, v, v, np.ones_like(v)]); return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGBA')


def iceplant():
    c = Cell(); d = c.d
    def inside():
        while True:
            x, y = R.uniform(0, N), R.uniform(0, N); q = math.hypot(x - N / 2, y - N / 2) / (N * .46)
            if q < 1 + .12 * math.sin(math.atan2(y - N / 2, x - N / 2) * 5): return x, y
    for i in range(1500):
        x, y = inside(); k = .5 + .6 * i / 1500
        blade(d, x, y, R.uniform(0, 6.3), R.uniform(40, 70), 10, C(R.choice(['#5a7a3a', '#6a8a40', '#7a8a48', '#8a6a48']), k), prof='sword', n=4, rib=False)
    for i in range(70):
        x, y = inside(); col = R.choice(['#d83a8a', '#e04a9a', '#c83a9a', '#e8c040'] if i % 9 == 0 else ['#d83a8a', '#e65aa0', '#c03080']); r = R.uniform(24, 36)
        for j in range(22):
            a = j / 22 * 6.28; d.line([(x, y), (x + math.cos(a) * r, y + math.sin(a) * r)], fill=C(col, R.uniform(.85, 1.15)), width=6)
        d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=(240, 220, 120, 255))
    return c.im


def rosette():
    """A burst of stiff daggers, for joshua trees and yucca."""
    c = Cell(); d = c.d
    for i in range(150):
        a = R.uniform(0, 6.28); L = R.uniform(.25, .47) * N; k = .55 + .6 * i / 150
        blade(d, N / 2 + R.gauss(0, 15), N / 2 + R.gauss(0, 15), a, L, 15, C(R.choice(['#6a7a48', '#7a8450', '#5e7044']), k), prof='sword', n=5, tip=C('#8a7a50', k))
    return c.im


CELLS = [
    ('fan', fan, .55), ('feather', feather, .5), ('date', lambda: feather(True), .55), ('skirt', skirt, .95),
    ('ficus', lambda: cluster(['#3c5e26', '#46682a', '#355424', '#52702e'], 62, 24, 900, 'oval', twigs=9), .4),
    ('jacaranda', jacaranda, .6),
    ('gum', lambda: cluster(['#5e7050', '#68785a', '#56684c', '#74805e'], 110, 13, 520, 'lance', twigs=7, droop=1, twig='#8a6a58'), .6),
    ('scrub', lambda: cluster(['#6a6e48', '#7a7a54', '#5e6440', '#8a8460', '#76704e'], 36, 13, 2600, 'oval', twigs=11, spread=1.2, twig='#5a4a3a'), .8),
    ('bougain', lambda: cluster(['#3e6428', '#4a7030'], 60, 26, 500, 'oval', ['#c8206e', '#d8307e', '#b81c78', '#e0407a'], 60, 'bract', twigs=9), .6),
    ('oleander', lambda: cluster(['#4a6a34', '#56743a', '#42602e'], 130, 13, 520, 'lance', ['#f0e8e8', '#e87aa0', '#f0a0b8'], 34, 'star', twigs=9), .5),
    ('pine', needles, .7), ('cypress', cypress, .8),
    ('paddle', paddle, .45), ('solid', solid, .5), ('ice', iceplant, .6), ('rosette', rosette, .7),
]

if __name__ == '__main__':
    A = np.zeros((S * 4, S * 4, 4), np.float32); rough = np.zeros((S * 2, S * 2), np.float32)
    for i, (name, fn, rg) in enumerate(CELLS):
        a = np.asarray(fn(), np.float32) / 255; al = a[..., 3:]
        pm = (np.dstack([a[..., :3] * al, al])).reshape(S, 2, S, 2, 4).mean((1, 3))
        rgb = pm[..., :3] / np.maximum(pm[..., 3:], 1e-3); m = pm[..., 3] > .3
        idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); rgb = rgb[idx[0], idx[1]]
        if name not in ('solid',):  # a little depth within the mass
            occ = ndimage.gaussian_filter(pm[..., 3], 18); rgb = rgb * (1.08 - .3 * np.clip(occ - .5, 0, .5))[..., None]
        sl = np.s_[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S]; A[sl] = np.dstack([rgb, pm[..., 3]])
        rough[(i // 4) * S // 2:(i // 4 + 1) * S // 2, (i % 4) * S // 2:(i % 4 + 1) * S // 2] = rg
        print(name, flush=True)
    im = Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); im.save(f'{OUT}/calflora.webp', 'WEBP', quality=84, method=5, exact=True)
    sm = A.reshape(S * 2, 2, S * 2, 2, 4).mean((1, 3)); L = sm[..., :3].mean(-1)
    h = ndimage.gaussian_filter(sm[..., 3], 2) * .5 + ndimage.gaussian_filter(L, .8) * 1.5
    n = np.dstack([-ndimage.sobel(h, 1) * 1.2, ndimage.sobel(h, 0) * 1.2, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    Image.fromarray((np.clip(np.dstack([n[..., :2] * .5 + .5, rough + (.4 - L) * .3]), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/calflora_n.webp', 'WEBP', quality=80)
    if len(sys.argv) > 1:
        bg = Image.new('RGBA', im.size, (150, 170, 200, 255)); bg.alpha_composite(im); bg.convert('RGB').resize((1200, 1200)).save(sys.argv[1])
