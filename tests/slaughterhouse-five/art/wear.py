"""Surface imperfections and decals.
wear.webp: tileable masks. R smudges and fingerprints, G scratches, B chipped edges and flaking.
decals.webp: 4 x 4 marks laid over walls and floors (colour and coverage)."""
import math, random
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from pack import ASSETS


def noise(n, scale, oct=5, seed=0, aniso=(1, 1)):
    r = np.random.default_rng(seed); out = np.zeros((n, n)); amp = 1; tot = 0
    for o in range(oct):
        fy, fx = max(1, int(scale * 2 ** o * aniso[0])), max(1, int(scale * 2 ** o * aniso[1]))
        g = r.standard_normal((fy, fx))
        out += amp * ndimage.zoom(g, (n / fy, n / fx), order=3, mode='grid-wrap')[:n, :n]; tot += amp; amp *= .5
    out /= tot
    return (out - out.min()) / (out.max() - out.min())


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)


# ------------------------------------------------------------------ imperfections
def wear(n=512):
    r = random.Random(11)
    yy, xx = np.mgrid[0:n, 0:n] / n
    smudge = ss(0.35, 0.75, noise(n, 3, 5, 21)) * 0.7
    wipe = noise(n, 4, 4, 22, (1, 6))
    smudge = smudge * 0.7 + ss(0.45, 0.8, wipe) * 0.35
    for _ in range(26):   # fingerprints: ridged ovals
        cx, cy, a, s = r.random(), r.random(), r.random() * 3.14, r.uniform(.012, .022)
        dx = (xx - cx + .5) % 1 - .5; dy = (yy - cy + .5) % 1 - .5
        u = (dx * math.cos(a) + dy * math.sin(a)) / s; v = (-dx * math.sin(a) + dy * math.cos(a)) / (s * 1.4)
        d = np.hypot(u, v); smudge += (1 - ss(.5, 1.1, d)) * (.5 + .5 * np.sin(d * 22)) * .45
    S = n * 2; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    for i in range(90):
        x, y = r.uniform(0, S), r.uniform(0, S); a = r.gauss(0.4, 0.5) if i % 3 else r.uniform(0, 6.28)
        L = r.uniform(20, 260) * (1.6 if i % 10 == 0 else 1); bend = r.gauss(0, .004); w = r.choice((2, 2, 3, 3, 4)); val = r.randint(50, 200)
        pts = [(x, y)]
        for k in range(int(L / 8)):
            a += bend * 8; x += math.cos(a) * 8; y += math.sin(a) * 8; pts.append((x, y))
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                for k in range(len(pts) - 1):
                    f = math.sin(math.pi * (k + .5) / len(pts))
                    d.line([(pts[k][0] + ox, pts[k][1] + oy), (pts[k + 1][0] + ox, pts[k + 1][1] + oy)], fill=int(val * f), width=w)
    scr = np.asarray(im.resize((n, n), Image.LANCZOS)).astype(float) / 255
    scr = np.clip(scr * 1.2, 0, 1)
    # chips: cellular flakes broken up by fine noise
    g = np.random.default_rng(5); P = g.random((220, 2))
    from scipy.spatial import cKDTree
    t = cKDTree(np.concatenate([P + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]))
    warp = np.dstack([noise(n, 16, 3, 31), noise(n, 16, 3, 32)]) - .5
    q = (np.dstack([xx, yy]) + warp * .05).reshape(-1, 2) % 1
    dist, idx = t.query(q, k=2)
    cell = g.random(220)[idx[:, 0] % 220].reshape(n, n)
    chips = cell * .45 + noise(n, 6, 5, 33) * .55
    chips = (np.argsort(np.argsort(chips.ravel())).reshape(n, n) / (n * n))   # even spread, so a threshold means coverage
    chips = ndimage.gaussian_filter(chips, .7, mode='wrap')
    Image.fromarray(u8(np.dstack([smudge, scr, chips]))).save(f'{ASSETS}/wear.webp', quality=88, method=5)


# ------------------------------------------------------------------ decals
N = 256
yy, xx = (np.mgrid[0:N, 0:N] + .5) / N
X, Y = xx * 2 - 1, yy * 2 - 1
RAD = np.hypot(X, Y)
EDGE = ss(0, .08, xx) * ss(1, .92, xx) * ss(0, .08, yy) * ss(1, .92, yy)


def rgb(c): return np.ones((N, N, 3)) * np.array(c, float) / 255


def canvas(k=4):
    im = Image.new('L', (N * k, N * k)); return im, ImageDraw.Draw(im), k


def down(im): return np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float) / 255


def crack(seed, branches=2.2, width=6):
    r = random.Random(seed); im, d, k = canvas(); S = N * k
    def run(x, y, a, L, w, depth):
        steps = int(L / 22); a0 = a
        for i in range(steps):
            a = a0 + (a - a0) * .6 + r.gauss(0, .38); nx, ny = x + math.cos(a) * 22, y + math.sin(a) * 22
            if not (60 < nx < S - 60 and 60 < ny < S - 60): return
            ww = max(1.5, w * (1 - i / steps) ** .7)
            d.line([(x, y), (nx, ny)], fill=255, width=int(ww) + 1); d.ellipse([nx - ww / 2, ny - ww / 2, nx + ww / 2, ny + ww / 2], fill=255)
            if depth < 2 and r.random() < branches / 30: run(nx, ny, a0 + r.choice((-1, 1)) * r.uniform(.5, 1.0), L * .4, ww * .7, depth + 1)
            x, y = nx, ny
    if seed % 2: run(S * .5, 70, 1.57, S * 1.1, width * 1.6, 0)
    else:
        for i in range(4): run(S / 2, S / 2, i * 1.57 + r.uniform(-.5, .5), S * .55, width * 1.5, 0)
    c = down(im); halo = ndimage.gaussian_filter(c, 5)
    a = np.clip(c * 1.3 + halo * .9, 0, 1) * EDGE
    return rgb((28, 24, 20)), a


def stain(seed, col=(90, 64, 36)):
    n = noise(N, 3, 5, seed); f = (1 - RAD) * 1.3 + (n - .5) * .9
    body = ss(.35, .45, f); ring = ss(.33, .4, f) * (1 - ss(.4, .52, f))
    ring2 = ss(.6, .64, f) * (1 - ss(.64, .72, f)) * .5
    a = (body * .28 + ring * .5 + ring2 * .3) * (.7 + .5 * noise(N, 12, 3, seed + 1))
    return rgb(col), a * EDGE


def leak(seed):
    r = np.random.default_rng(seed); cols = ndimage.gaussian_filter1d(r.random(N), 2.5); cols = (cols - cols.min()) / np.ptp(cols)
    cols2 = ndimage.gaussian_filter1d(r.random(N), 9); cols2 = (cols2 - cols2.min()) / np.ptp(cols2)
    L = (.25 + .75 * cols2 * (.5 + .5 * cols))[None]
    side = ss(.05, .3, xx) * ss(.95, .7, xx)
    a = ss(0, .25, L - yy) * (.35 + .65 * cols[None]) * side * ss(0, .05, yy)
    a = np.maximum(a, ss(.3, 0, yy) * side * .6 * noise(N, 6, 3, seed))
    return rgb((40, 34, 28)), a * .85 * EDGE


def soot(seed):
    n = noise(N, 4, 5, seed, (1, 2.5)); w = .3 + (1 - yy) * .6
    f = (1 - np.abs(X) / w) + (n - .5) * .9
    a = ss(-.1, .9, f) * ss(.02, .75, yy) * ss(.98, .8, yy) * (1 - ss(.6, 1, np.abs(X)))
    return rgb((14, 12, 11)), a * .9 * EDGE


def grime(seed):   # dirt gathered along the foot of a wall
    n = noise(N, 5, 5, seed); n2 = noise(N, 20, 3, seed + 3)
    a = ss(.2, 1.0, yy + (n - .5) * .6) * (.6 + .5 * n2) * ss(0, .25, xx) * ss(1, .75, xx)
    return rgb((48, 40, 30)), np.clip(a, 0, .9) * ss(1, .97, yy)


def scuff(seed):
    r = random.Random(seed); im, d, k = canvas(); S = N * k
    for _ in range(40):
        x, y = r.gauss(S / 2, S * .16), r.gauss(S / 2, S * .12); L = r.uniform(30, 200); a = r.gauss(0, .25); b = r.gauss(0, 30)
        pts = [(x + math.cos(a) * L * t, y + math.sin(a) * L * t + b * math.sin(t * 3.14)) for t in np.linspace(-.5, .5, 8)]
        d.line(pts, fill=r.randint(80, 230), width=r.randint(3, 12))
    a = ndimage.gaussian_filter(down(im), .8) * (.4 + .8 * noise(N, 24, 2, seed))
    return rgb((25, 22, 20)), np.clip(a, 0, 1) * .8 * EDGE


def oil(seed):
    n = noise(N, 4, 5, seed); f = (1 - RAD) * 1.4 + (n - .5) * 1.0
    a = ss(.4, 1.0, f) * .6 + ss(.25, .6, f) * .25
    r = np.random.default_rng(seed)
    for _ in range(14):
        ang, dd, s = r.uniform(0, 6.28), r.uniform(.5, .85), r.uniform(.015, .05)
        a = np.maximum(a, ss(s, s * .5, np.hypot(X - math.cos(ang) * dd, Y - math.sin(ang) * dd)) * .8)
    return rgb((12, 11, 10)), a * EDGE


def moss(seed):
    n = noise(N, 4, 5, seed); f = noise(N, 32, 3, seed + 1)
    a = ss(.45, .7, (1 - RAD) * 1.1 + (n - .5) * 1.2 + (f - .5) * .5)
    c = rgb((50, 58, 30)) * (.6 + .9 * f[..., None]) + rgb((30, 20, 0)) * ss(.5, .8, n)[..., None]
    return c, a * .9 * EDGE


def spall(seed):   # plaster fallen away, brick beneath
    n = noise(N, 3, 5, seed); f = (1 - RAD) * 1.3 + (n - .5) * 1.1
    a = ss(.5, .53, f); rim = ss(.44, .5, f) * (1 - a)
    row = np.floor(yy * 14); bx = (xx * 5 + (row % 2) * .5); cell = np.floor(bx) + row * 7
    mortar = np.maximum(ss(.1, .04, np.abs((yy * 14) % 1 - .5) * -1 + .5), ss(.05, .02, .5 - np.abs(bx % 1 - .5)))
    var = (np.sin(cell * 12.9898) * 43758.5453) % 1
    g = noise(N, 24, 3, seed + 2)[..., None]
    brick = rgb((120, 62, 44)) * (.7 + .5 * var[..., None]) * (.75 + .5 * g)
    c = brick * (1 - mortar[..., None]) + rgb((120, 112, 100)) * mortar[..., None]
    inner = ndimage.gaussian_filter(1 - a, 4) * a
    c = c * (1 - inner[..., None] * 1.2).clip(.3, 1)
    c = np.where(a[..., None] > .5, c, rgb((60, 54, 48)))
    return c, np.maximum(a, rim * .5) * EDGE


def poster(seed):
    r = random.Random(seed); S = N * 2; im = Image.new('RGB', (S, S), (214, 204, 178)); d = ImageDraw.Draw(im)
    ink = r.choice([(120, 30, 26), (30, 40, 70), (40, 40, 36)])
    d.rectangle([70, 40, S - 70, 120], fill=ink)
    for i in range(6): d.rectangle([100 + i * 54, 62, 136 + i * 54, 100], fill=(214, 204, 178))
    for i in range(3):
        w = r.randint(200, 320); d.rectangle([S / 2 - w / 2, 150 + i * 48, S / 2 + w / 2, 180 + i * 48], fill=ink if i == 1 else (50, 46, 42))
    for i in range(9):
        w = r.randint(150, 340); d.rectangle([S / 2 - w / 2, 310 + i * 18, S / 2 + w / 2, 318 + i * 18], fill=(60, 56, 50))
    c = np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float) / 255
    n = noise(N, 4, 5, seed); g = noise(N, 16, 3, seed + 1)
    c = c * (.6 + .4 * n[..., None]) * np.array([1, .95, .85])
    box = (np.abs(X) < .78) & (np.abs(Y) < .94)
    tear = (X + Y) * .7 + (g - .5) * .5 + (n - .5) * .6
    a = box * ss(1.0, .97, tear) * ss(.02, .0, np.maximum(np.abs(X) - .78, np.abs(Y) - .94) + (g - .5) * .05)
    return c, a.astype(float)


def manhole(seed):
    a = ss(.92, .9, RAD)
    grid = ((np.abs(((X + Y) * 6) % 1 - .5) < .12) | (np.abs(((X - Y) * 6) % 1 - .5) < .12)) & (RAD < .74)
    ring = (np.abs(RAD - .8) < .025) | (np.abs(RAD - .3) < .03)
    n = noise(N, 8, 4, seed)[..., None]
    c = rgb((58, 56, 54)) * (.7 + .6 * n); c = np.where(grid[..., None], c * 1.7, c); c = np.where(ring[..., None], c * .45, c)
    c = c * (1 - .5 * ss(.84, .92, RAD))[..., None]
    return c, np.maximum(a, ss(1.0, .9, RAD) * .5)


def drain(seed):
    box = (np.abs(X) < .9) & (np.abs(Y) < .6); inner = (np.abs(X) < .78) & (np.abs(Y) < .48)
    bars = (np.abs((X * 5) % 1 - .5) < .2)
    n = noise(N, 8, 4, seed)[..., None]
    c = np.where((inner & ~bars)[..., None], rgb((8, 8, 8)), rgb((70, 62, 56)) * (.6 + .7 * n))
    halo = ss(.2, 0, np.maximum(np.abs(X) - .9, np.abs(Y) - .6) + (n[..., 0] - .5) * .15) * .4
    return np.where(box[..., None], c, rgb((20, 18, 16))), np.maximum(box * 1.0, halo) * EDGE


def leaves(seed):
    r = random.Random(seed); S = N * 3; im = Image.new('RGBA', (S, S), (90, 60, 30, 0)); d = ImageDraw.Draw(im)
    for _ in range(46):
        ang, dd = r.uniform(0, 6.28), abs(r.gauss(0, .2)) * S; x, y = S / 2 + math.cos(ang) * dd, S / 2 + math.sin(ang) * dd
        if math.hypot(x - S / 2, y - S / 2) > S * .42: continue
        a, L = r.uniform(0, 6.28), r.uniform(26, 48); col = r.choice([(120, 78, 36), (140, 100, 40), (96, 64, 34), (110, 96, 44), (84, 58, 36)])
        k = r.uniform(.7, 1.2); col = tuple(int(v * k) for v in col) + (255,)
        P = [(x + math.cos(a) * L * t - math.sin(a) * L * .3 * s * math.sin(math.pi * (t + .5)), y + math.sin(a) * L * t + math.cos(a) * L * .3 * s * math.sin(math.pi * (t + .5)))
             for s, ts in ((1, np.linspace(-.5, .5, 7)), (-1, np.linspace(.5, -.5, 7))) for t in ts]
        d.polygon(P, fill=col)
    o = np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float) / 255
    return o[..., :3], o[..., 3]


def prints(seed):   # a trail of boot prints
    a = np.zeros((N, N)); n = noise(N, 24, 3, seed)
    for i in range(6):
        cx = .5 + (.09 if i % 2 else -.09); cy = .1 + i * .16
        u, v = (xx - cx) / .045, (yy - cy) / .075
        sole = ss(1, .8, np.hypot(u, (v + .35) / .65)); heel = ss(1, .8, np.hypot(u / .8, (v - .65) / .35))
        tread = .65 + .35 * (np.sin(v * 30) > 0)
        a = np.maximum(a, np.maximum(sole, heel) * tread)
    return rgb((50, 40, 30)), a * (.5 + .6 * n) * .8


def tracks(seed):   # tyre ruts
    n = noise(N, 6, 4, seed); a = np.zeros((N, N))
    for cx in (-.5, .5):
        u = (X - cx - .05 * np.sin(Y * 3)) / .16
        a = np.maximum(a, ss(1, .6, np.abs(u)) * (.6 + .4 * (np.sin(Y * 60 + np.abs(u) * 4) > 0)))
    return rgb((40, 32, 24)), a * (.5 + .6 * n) * ss(1, .5, np.abs(Y)) * .8


DECALS = [('crack', lambda: crack(3)), ('crack2', lambda: crack(4)), ('stain', lambda: stain(7)), ('leak', lambda: leak(8)),
          ('soot', lambda: soot(9)), ('grime', lambda: grime(10)), ('scuff', lambda: scuff(12)), ('oil', lambda: oil(13)),
          ('moss', lambda: moss(14)), ('spall', lambda: spall(15)), ('poster', lambda: poster(16)), ('manhole', lambda: manhole(17)),
          ('drain', lambda: drain(18)), ('leaves', lambda: leaves(19)), ('prints', lambda: prints(20)), ('tracks', lambda: tracks(21))]


def decals():
    A = np.zeros((N * 4, N * 4, 4))
    for i, (_, f) in enumerate(DECALS):
        c, a = f(); a = np.clip(a, 0, 1); a[:2] = a[-2:] = 0; a[:, :2] = a[:, -2:] = 0
        A[(i // 4) * N:(i // 4 + 1) * N, (i % 4) * N:(i % 4 + 1) * N] = np.dstack([np.clip(c, 0, 1), a])
    Image.fromarray(u8(A), 'RGBA').save(f'{ASSETS}/decals.webp', quality=85, method=5, exact=True)


if __name__ == '__main__':
    wear(); decals()
