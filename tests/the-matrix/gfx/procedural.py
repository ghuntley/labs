"""Procedural tileable surfaces for the gfx library. Each returns the same dict as texlib.load_source."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from texlib import *


def maps(c, h, r, m=None, ao=None, ns=4.0, n=None, a=None):
    N = h.shape[0]
    if np.isscalar(r):
        r = np.full((N, N), r, np.float32)
    if m is not None and np.isscalar(m):
        m = np.full((N, N), m, np.float32)
    return dict(c=np.clip(c, 0, 1).astype(np.float32), h=h.astype(np.float32), r=np.clip(r, 0, 1).astype(np.float32),
                m=None if m is None else np.clip(m, 0, 1).astype(np.float32),
                ao=ao_from_height(h) if ao is None else ao, n=normal_from_height(h, ns) if n is None else n, a=a)


def mixc(a, b, t):
    a, b = hexc(a) if isinstance(a, str) else a, hexc(b) if isinstance(b, str) else b
    t = t[..., None]
    return a * (1 - t) + b * t


def _damask(N, reps=2):
    """Mirrored ornamental motif on a half-drop lattice. Returns mask 0..1."""
    S = 512
    im = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(im)
    cx = S / 2

    def leaf(x, y, ang, L, W, fill=255):
        pts = []
        for i in range(21):
            t = i / 20
            w = W * np.sin(np.pi * t) ** 0.8 * (1 + 0.18 * np.sin(t * 18))
            pts.append((t * L, w))
        pts += [(p, -w) for p, w in reversed(pts)]
        ca, sa = np.cos(ang), np.sin(ang)
        d.polygon([(x + p * ca - w * sa, y + p * sa + w * ca) for p, w in pts], fill=fill)

    def scroll(x, y, r0, a0, turns, width, sgn=1):
        pts = []
        for i in range(80):
            t = i / 79
            a = a0 + sgn * t * turns * 2 * np.pi
            r = r0 * (1 - 0.85 * t)
            pts.append((x + r * np.cos(a), y + r * np.sin(a)))
        for i in range(len(pts) - 1):
            w = max(1, int(width * (1 - 0.7 * i / 79)))
            d.line([pts[i], pts[i + 1]], fill=255, width=w)
            d.ellipse([pts[i][0] - w / 2, pts[i][1] - w / 2, pts[i][0] + w / 2, pts[i][1] + w / 2], fill=255)

    # ogee frame
    for k, wdt in ((0, 7), (16, 3)):
        pts = []
        for i in range(101):
            t = i / 100
            y = 10 + t * (S - 20)
            x = cx + (S * 0.40 - k) * np.sin(np.pi * t) ** 1.3 * (0.85 + 0.15 * np.cos(t * 4 * np.pi))
            pts.append((x, y))
        d.line(pts, fill=255, width=wdt)
    # central palmette
    for i in range(6):
        leaf(cx, S * 0.56, -np.pi / 2 + i * 0.36, 150 - i * 14, 17 - i)
    for i in range(4):
        leaf(cx, S * 0.60, np.pi / 2 - 0.2 - i * 0.4, 95 - i * 12, 12)
    scroll(cx + 95, S * 0.60, 48, np.pi, 1.2, 11)
    scroll(cx + 70, S * 0.30, 30, np.pi * 0.6, 1.1, 8, -1)
    scroll(cx + 40, S * 0.80, 22, -np.pi / 2, 1.0, 7)
    for i in range(7):
        t = 0.2 + i * 0.1
        y = 10 + t * (S - 20)
        x = cx + S * 0.40 * np.sin(np.pi * t) ** 1.3 * (0.85 + 0.15 * np.cos(t * 4 * np.pi))
        leaf(x + 4, y, -0.5 + (t - 0.5) * 1.6, 34, 8)
    d.ellipse([cx - 26, S * 0.58 - 26, cx + 26, S * 0.58 + 26], fill=255)
    d.ellipse([cx - 14, S * 0.58 - 14, cx + 14, S * 0.58 + 14], fill=0)
    for i in range(6):
        leaf(cx, S * 0.56, -np.pi / 2 + i * 0.36, 120 - i * 14, 3, 0)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
    a[:, :S // 2] = a[:, S // 2:][:, ::-1]
    # half-drop layout
    cell = N // reps
    m = resize(a, cell)
    out = np.zeros((N, N), np.float32)
    for i in range(reps):
        col = np.tile(m, (reps, 1))
        if i % 2:
            col = np.roll(col, cell // 2, 0)
        out[:, i * cell:(i + 1) * cell] = col
    return np.clip(out, 0, 1)


def wallpaper(N=1024):
    x, y = grid(N)
    m = blur(_damask(N, 2), 0.8)
    fib = fbm(N, 11, 64, 3)
    stripe = 0.5 + 0.5 * np.sin(x * 2 * np.pi * 128)
    bg = mixc('#8a8470', '#948d78', stripe * 0.6 + fib * 0.3)
    fg = mixc('#77715c', '#827b65', fib)
    c = bg * (1 - m[..., None]) + fg * m[..., None]
    h = blur(m, 1.2) * 0.5 + fib * 0.1
    return maps(c, h, 0.6 - 0.22 * m + 0.06 * fib, ns=1.5)


def wallpaper_old(N=1024):
    x, y = grid(N)
    m = _damask(N, 4)
    fib = fbm(N, 12, 64, 3)
    big = fbm(N, 13, 3, 6, 0.6)
    drip = fbm(N, 14, 6, 5, 0.55, aniso=(0.25, 3))
    wear = sstep(0.4, 0.8, fbm(N, 15, 8, 5, 0.6))
    mm = m * (1 - 0.75 * wear)
    stripe = sstep(0.44, 0.5, np.abs(((x * 16) % 1) - 0.5))
    c = mixc('#7a745e', '#625e4a', mm)
    c = c * (1 - 0.08 * stripe[..., None])
    f = big * 0.65 + drip * 0.45
    stain = sstep(0.5, 0.85, f)
    ring = sstep(0.52, 0.56, f) * (1 - sstep(0.56, 0.64, f))
    c = c * (1 - 0.3 * stain[..., None] * np.array([0.8, 1.0, 1.3])) * (1 - 0.15 * ring[..., None])
    # torn patches showing plaster
    t = fbm(N, 16, 4, 7, 0.62)
    torn = sstep(0.84, 0.85, t)
    edge = sstep(0.815, 0.84, t) * (1 - torn)
    pl = mixc('#77726a', '#8f897c', fbm(N, 17, 16, 5))
    c = c * (1 - torn[..., None]) + pl * torn[..., None]
    c = c * (1 - 0.25 * edge[..., None])
    seam = 1 - sstep(0.0, 0.003, np.abs(((x * 2 + 0.5) % 1) - 0.5) / 2)
    c = c * (1 - 0.25 * seam[..., None]) * (0.95 + 0.1 * fib[..., None])
    h = 0.6 - 0.35 * torn + 0.1 * edge + 0.06 * mm + 0.06 * fib - 0.2 * seam
    return maps(c, h, 0.72 + 0.2 * torn + 0.08 * fib, ns=4.0)


def linoleum(N=1024):
    """Speckled vinyl composition tile, 4x4 tiles of 30 cm."""
    x, y = grid(N)
    k = 4
    tx, ty = (x * k).astype(int), (y * k).astype(int)
    rng = np.random.default_rng(21)
    var = rng.random((k, k)).astype(np.float32)[ty, tx]
    f1 = fbm(N, 22, 48, 4, 0.7, aniso=(0.5, 2))
    f2 = np.rot90(f1)
    f = np.where((tx + ty) % 2 == 0, f1, f2)
    chips = sstep(0.68, 0.72, f)
    chips2 = sstep(0.30, 0.26, f)
    c = mixc('#a8a596', '#b4b1a2', var)
    c = c * (1 - 0.25 * chips[..., None]) + 0.06 * chips2[..., None]
    gx = np.abs(((x * k + 0.5) % 1) - 0.5) / k * N
    gy = np.abs(((y * k + 0.5) % 1) - 0.5) / k * N
    seam = 1 - sstep(0.3, 1.6, np.minimum(gx, gy))
    scuff = sstep(0.6, 0.9, fbm(N, 23, 4, 6, 0.6))
    c = c * (1 - 0.35 * seam[..., None]) * (1 - 0.12 * scuff[..., None])
    h = 0.7 - 0.5 * seam + 0.05 * f
    return maps(c, h, 0.28 + 0.2 * scuff + 0.3 * seam + 0.05 * var, ns=2.5)


def checker(N=1024):
    x, y = grid(N)
    k = 4
    tx, ty = (x * k).astype(int), (y * k).astype(int)
    chk = ((tx + ty) % 2).astype(np.float32)
    f = fbm(N, 31, 24, 5, 0.65)
    gx = np.abs(((x * k + 0.5) % 1) - 0.5) / k * N
    gy = np.abs(((y * k + 0.5) % 1) - 0.5) / k * N
    seam = 1 - sstep(0.5, 2.2, np.minimum(gx, gy))
    dirt = sstep(0.4, 0.9, fbm(N, 32, 3, 6, 0.6))
    c = mixc('#b9b3a0', '#2a2a28', chk) * (0.9 + 0.2 * f[..., None])
    c = c * (1 - 0.25 * dirt[..., None])
    c = c * (1 - seam[..., None]) + hexc('#4a463e') * seam[..., None]
    return maps(c, 0.8 - 0.6 * seam + 0.04 * f, 0.3 + 0.25 * dirt + 0.4 * seam + 0.06 * f, ns=2.5)


def grate(N=512):
    """Bar grating: bearing bars one way, cross rods the other. Alpha cut-out."""
    x, y = grid(N)
    nb, nc = 16, 5
    bx = np.abs(((x * nb) % 1) - 0.5)
    cy = np.abs(((y * nc) % 1) - 0.5)
    bar = 1 - sstep(0.13, 0.16, bx)
    rod = 1 - sstep(0.035, 0.045, cy)
    a = np.maximum(bar, rod)
    n1 = fbm(N, 41, 8, 5, 0.6)
    rust = sstep(0.6, 0.8, fbm(N, 42, 6, 5, 0.6))
    c = mixc('#55585a', '#6e7173', n1)
    c = c * (1 - rust[..., None]) + hexc('#5a3a26') * rust[..., None]
    h = np.maximum(bar * (1 - (bx / 0.16) ** 2).clip(0) * 0.8 + 0.2 * bar, rod * 0.7)
    return maps(c, h, 0.45 + 0.4 * rust + 0.1 * n1, m=0.9 - 0.8 * rust, ns=3.0, a=a, ao=0.6 + 0.4 * h)


def organic(N=1024):
    """Biomechanical ridged tissue: giger-like ribs over sinew."""
    x, y = grid(N)
    w1, w2 = fbm(N, 51, 2, 4), fbm(N, 52, 2, 4)
    f1, f2, cid = worley(N, 7, 53)
    f1 = warp(f1, (w1 - 0.5) * 120, (w2 - 0.5) * 120)
    f2 = warp(f2, (w1 - 0.5) * 120, (w2 - 0.5) * 120)
    vein = 1 - sstep(0.0, 0.18, f2 - f1)
    ribs = 0.5 + 0.5 * np.sin(2 * np.pi * (y * 24 + (w1 - 0.5) * 5))
    ribs = ribs ** 0.6
    tubes = 0.5 + 0.5 * np.sin(2 * np.pi * (x * 6 + (w2 - 0.5) * 2))
    mask = sstep(0.4, 0.6, fbm(N, 54, 3, 3))
    fine = fbm(N, 55, 32, 4, 0.6)
    h = 0.45 * ribs * mask * (0.4 + 0.6 * tubes) + 0.35 * (1 - np.clip(f1, 0, 1)) * (1 - mask) + 0.4 * vein + 0.08 * fine
    h = norm01(blur(h, 1.2), 0.5, 99.5)
    c = mixc('#23262a', '#6a6d70', h ** 1.2) * (0.85 + 0.3 * fine[..., None])
    return maps(c, h, 0.5 - 0.25 * h + 0.1 * fine, m=0.2 + 0.4 * h * mask, ns=14.0, ao=ao_from_height(h, 8, 3))


def _veins(N, seed, count=7):
    """Branching random-walk veins, wrapped."""
    rng = np.random.default_rng(seed)
    im = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(im)

    def walk(x, y, a, w, steps):
        for _ in range(steps):
            a += rng.normal(0, 0.18)
            nx, ny = x + np.cos(a) * 6, y + np.sin(a) * 6
            for ox in (-N, 0, N):
                for oy in (-N, 0, N):
                    X, Y = x % N + ox, y % N + oy
                    if -20 < X < N + 20 and -20 < Y < N + 20:
                        d.line([(X, Y), (X + nx - x, Y + ny - y)], fill=255, width=max(1, int(w)))
            x, y = nx, ny
            w *= 0.992
            if w > 2.5 and rng.random() < 0.05:
                walk(x, y, a + rng.choice([-1, 1]) * rng.uniform(0.5, 1.0), w * 0.6, steps // 2)
            if w < 1:
                break
    for _ in range(count):
        walk(*rng.random(2) * N, rng.random() * 6.28, rng.uniform(6, 11), 220)
    return np.asarray(im).astype(np.float32) / 255


def flesh_pod(N=1024):
    """Translucent veined membrane."""
    w1, w2 = fbm(N, 61, 3, 5), fbm(N, 62, 3, 5)
    g1, g2, _ = worley(N, 16, 64)
    dx, dy = (w1 - 0.5) * 200, (w2 - 0.5) * 200
    v = _veins(N, 63)
    v1 = blur(v, 2.5)
    halo = np.clip(blur(v, 14) * 2.5, 0, 1)
    v2 = (1 - sstep(0.0, 0.08, warp(g2 - g1, dx, dy))) * sstep(0.4, 0.7, fbm(N, 67, 4, 3))
    body = fbm(N, 65, 3, 6, 0.55)
    fib = warp(fbm(N, 66, 12, 4, 0.6, aniso=(0.3, 2.5)), dx * 0.5, dy * 0.5)
    c = mixc('#7a2440', '#c0607a', body * 0.75 + fib * 0.25)
    for t, col in ((halo * 0.35, '#6a1838'), (v2 * 0.25, '#6a1a40'), (v1 * 0.75, '#3e0c22')):
        c = c * (1 - t[..., None]) + hexc(col) * t[..., None]
    h = 0.5 * body + 0.3 * blur(v, 4) + 0.05 * blur(v2, 2) + 0.12 * fib
    return maps(c, h, 0.18 + 0.14 * fib, ns=10.0, ao=ao_from_height(h, 6, 1.2))


def foliage(N=1024):
    """Dense overlapping leaves."""
    rng = np.random.default_rng(71)
    S = N
    col = Image.new('RGB', (S, S), (28, 36, 24))
    hgt = Image.new('L', (S, S), 0)
    dc, dh = ImageDraw.Draw(col), ImageDraw.Draw(hgt)
    count = 2600
    for i in range(count):
        cx, cy = rng.random(2) * S
        ang = rng.random() * 2 * np.pi
        L = rng.uniform(34, 64)
        W = L * rng.uniform(0.22, 0.32)
        depth = i / count
        g = np.array([rng.uniform(55, 80), rng.uniform(78, 105), rng.uniform(45, 60)]) * (0.55 + 0.6 * depth)
        ca, sa = np.cos(ang), np.sin(ang)
        ts = np.linspace(0, 1, 12)
        side = [(t * L - L / 2, W * np.sin(np.pi * t) ** 0.8) for t in ts]
        poly = side + [(p, -w) for p, w in reversed(side)]
        half = side + [(L / 2, 0), (-L / 2, 0)]
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                X, Y = cx + ox, cy + oy
                if X < -L or X > S + L or Y < -L or Y > S + L:
                    continue
                tr = lambda P: [(X + p * ca - w * sa, Y + p * sa + w * ca) for p, w in P]
                dc.polygon(tr(poly), fill=tuple(int(v) for v in g))
                dc.polygon(tr(half), fill=tuple(int(min(255, v * 1.15)) for v in g))
                dc.line(tr([(-L / 2, 0), (L / 2, 0)]), fill=tuple(int(min(255, v * 1.35)) for v in g), width=2)
                dh.polygon(tr(poly), fill=int(60 + 190 * depth))
    c = np.asarray(col).astype(np.float32) / 255
    h = np.asarray(hgt).astype(np.float32) / 255
    f = fbm(N, 72, 32, 4)
    c = blur(c, 0.6) * (0.85 + 0.3 * f[..., None])
    hs = blur(h, 2.0)
    return maps(c, hs, 0.55 + 0.2 * f, ns=10.0, ao=np.clip(0.35 + 0.75 * h, 0, 1) * ao_from_height(hs, 8, 2))


def plastic(N=512):
    f = fbm(N, 81, 64, 3, 0.7)
    g = fbm(N, 82, 4, 5)
    sc = sstep(0.75, 0.9, fbm(N, 83, 8, 5, 0.6, aniso=(0.2, 3)))
    c = np.ones((N, N, 3), np.float32) * hexc('#c8c8c8') * (0.97 + 0.05 * g[..., None])
    return maps(c, f * 0.3 + g * 0.2, 0.38 + 0.08 * g + 0.1 * sc, ns=0.8, ao=np.ones((N, N), np.float32))


def rubber(N=512):
    f = fbm(N, 91, 96, 2, 0.8)
    g = fbm(N, 92, 6, 5)
    c = mixc('#1c1c1d', '#2a2a2b', g * 0.7 + f * 0.3)
    return maps(c, f * 0.5 + g * 0.3, 0.72 + 0.15 * g, ns=1.2, ao=np.ones((N, N), np.float32))


def smudge(N=512):
    """Shared micro detail for polished metals: faint smudges and hairline scratches."""
    g = fbm(N, 101, 4, 6, 0.6)
    s1 = sstep(0.82, 0.95, fbm(N, 102, 6, 6, 0.7, aniso=(0.08, 6)))
    s2 = sstep(0.85, 0.97, np.rot90(fbm(N, 103, 6, 6, 0.7, aniso=(0.08, 6))))
    c = np.ones((N, N, 3), np.float32) * (0.93 + 0.07 * g[..., None])
    return maps(c, 0.5 - 0.2 * (s1 + s2) + 0.1 * g, 0.5 + 0.5 * (g - 0.5) + 0.3 * (s1 + s2), m=1.0, ns=0.6,
                ao=np.ones((N, N), np.float32))


def glass_dirt(N=512):
    """r channel carries the dirt mask; albedo is the dirt colour."""
    g = fbm(N, 111, 3, 7, 0.62)
    streak = fbm(N, 112, 8, 5, 0.6, aniso=(0.15, 4))
    f1, _, cid = worley(N, 40, 113)
    spots = (1 - sstep(0.08, 0.2, f1)) * ((cid * 7919) % 5 == 0)
    d = np.clip(sstep(0.35, 0.95, g) * 0.7 + sstep(0.5, 0.9, streak) * 0.4 + spots * 0.5, 0, 1)
    c = mixc('#8a8578', '#b0aa98', g)
    return maps(c, d, d, ns=1.5, ao=np.ones((N, N), np.float32))


def screen(N=512):
    """Generic CRT/terminal content: rows of abstract text and a phosphor grille. Emissive."""
    rng = np.random.default_rng(121)
    im = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(im)
    rows, cw = 32, 8
    for r in range(rows):
        if rng.random() < 0.15:
            continue
        x = 8 + (int(rng.integers(0, 4)) * 16 if rng.random() < 0.5 else 0)
        end = rng.integers(120, N - 16)
        while x < end:
            wl = int(rng.integers(1, 9))
            for _ in range(wl):
                for gy in range(5):
                    for gx in range(3):
                        if rng.random() < 0.55:
                            d.rectangle([x + gx * 2, r * 16 + 3 + gy * 2, x + gx * 2 + 1, r * 16 + 4 + gy * 2], fill=int(rng.integers(150, 255)))
                x += cw
            x += cw
    t = np.asarray(im).astype(np.float32) / 255
    glow = blur(t, 3) * 0.6
    x, y = grid(N)
    scan = 0.75 + 0.25 * np.sin(y * N * np.pi / 2)
    v = np.clip((t + glow) * scan + 0.04, 0, 1)
    c = np.stack([v, v, v], -1)
    return maps(c, np.full((N, N), 0.5, np.float32), 0.15, ns=0.0, ao=np.ones((N, N), np.float32))


def paper(N=512):
    """Washi: soft cloudy fibres."""
    g = fbm(N, 131, 6, 6, 0.6)
    f1 = fbm(N, 132, 24, 4, 0.7, aniso=(0.3, 2))
    f2 = np.rot90(fbm(N, 133, 24, 4, 0.7, aniso=(0.3, 2)))
    fib = sstep(0.7, 0.9, f1) + sstep(0.7, 0.9, f2)
    c = mixc('#e6dcc4', '#f4eedd', g) * (1 - 0.05 * fib[..., None])
    return maps(c, g * 0.3 + fib * 0.1, 0.85, ns=0.6, ao=np.ones((N, N), np.float32))


def water(N=512):
    h = fbm(N, 141, 4, 6, 0.55)
    f1, f2, _ = worley(N, 10, 142)
    h = norm01(h * 0.7 + blur(f1, 4) * 0.3)
    c = np.ones((N, N, 3), np.float32) * hexc('#10181a')
    return maps(c, h, 0.05, ns=5.0, ao=np.ones((N, N), np.float32))
