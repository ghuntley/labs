"""Surfaces painted for this game, most of them over the grain of a CC0 scan.
Each returns dict(col, nor, rough, h, ao=None, metal=None)."""
import math
import numpy as np
from scipy import ndimage
from texlib import *


def grain(a, S, rep=1, k='disp'):
    g = gray(a, k, S // rep)
    if g is None: g = lum(load(a, 'diff', S // rep))
    return tile(span(g), rep)


def detail(a, S, rep=1, s=None):
    L = lum(load(a, 'diff', S // rep)); return tile(z(L - blur(L, s or S / rep / 12)), rep)


def out(col, h, rough, k=2., nor=None, ao=None, metal=None):
    return dict(col=np.clip(col, 0, 1), h=np.clip(h, 0, 1), rough=np.clip(rough, .04, 1), nor=normal_from(h, k) if nor is None else nor, ao=ao, metal=metal)


def age(col, S, seed, amt=1.):
    """Nicotine, damp and fading that old paper gathers."""
    n = noise(S, 3, seed, 5); m = noise(S, 8, seed + 1, 4)
    col = col * (.86 + .22 * m[..., None] * amt + .11 * (1 - amt))
    stain = ss(.62, .8, n) * amt
    return mix(col, col * np.array([.86, .78, .62], np.float32), stain * .7)


def seams(S, n=2):
    xx, yy = grid(S); f = np.abs(((xx * n + .25) % 1) - .5) / n * S
    return np.exp(-(f / 1.2) ** 2)


# ------------------------------------------------------------------ papers
def rose(layers, x, y, r, rot, R):
    """A cabbage rose in three tones: shadow, body, light."""
    sh, body, li = layers
    for ring, (cnt, rr) in enumerate(((7, 1.), (6, .72), (5, .48), (3, .28))):
        for i in range(cnt):
            a = rot + i * 6.283 / cnt + ring * .6 + R.uniform(-.2, .2)
            L = r * rr * R.uniform(.9, 1.08)
            sh.poly(leaf(x + 2, y + 3, a, L * 1.06, L * .62))
            body.poly(leaf(x, y, a, L, L * .55), 150 + ring * 30)
            li.poly(leaf(x + math.cos(a) * L * .45, y + math.sin(a) * L * .45, a + .25, L * .45, L * .16), 200)
            sh.line([(x + math.cos(a - .5) * L * .3, y + math.sin(a - .5) * L * .3), (x + math.cos(a - .55) * L * .95, y + math.sin(a - .55) * L * .95)], 255, 1.6)
    body.disc(x, y, r * .1, 255)


def wallpaper(S=1024):
    """Faded 1940s floral paper: bouquets of roses on a striped ground."""
    R = np.random.default_rng(4); xx, yy = grid(S)
    leaves, veins, stems = Wrap(S), Wrap(S), Wrap(S)
    sh, body, li, bud = Wrap(S), Wrap(S), Wrap(S), Wrap(S)
    n = 3; c = S / n
    for i in range(n):
        for j in range(n):
            x, y = (i + .5) * c, (j + .5 + .5 * (i % 2)) * c
            if n % 2: y = (j + .5 + i / n) * c
            for k in range(9):
                a = k * 6.283 / 9 + R.uniform(-.3, .3); L = c * R.uniform(.26, .4)
                pts = scroll(x, y, a, L * 1.2, R.uniform(-2.5, 2.5), 16)
                taper(stems, pts, 3.5, 1.5)
                for q in (7, 11, 15):
                    p, p0 = pts[q], pts[q - 1]; b = math.atan2(p[1] - p0[1], p[0] - p0[0]) + (0 if q == 15 else R.choice((-1, 1)) * .8)
                    LL = c * R.uniform(.1, .15)
                    leaves.poly(leaf(p[0], p[1], b, LL, LL * .3, R.uniform(-.5, .5)))
                    veins.line([p, (p[0] + math.cos(b) * LL * .8, p[1] + math.sin(b) * LL * .8)], 255, 1.2)
                if k % 3 == 0: bud.poly(leaf(pts[16][0], pts[16][1], a, c * .07, c * .03))
            for (ox, oy, rr) in ((-.07, .02, .15), (.1, -.08, .11), (.06, .12, .09)):
                rose((sh, body, li), x + ox * c, y + oy * c, rr * c, R.uniform(0, 6), R)
            # a small sprig between bouquets
            sx, sy = x + c / 2, y + c / 3
            for k in range(5):
                a = -1.57 + (k - 2) * .55
                leaves.poly(leaf(sx, sy + 20, a, c * .1, c * .025, (k - 2) * .2))
            bud.disc(sx, sy - 18, c * .022); bud.disc(sx - 16, sy - 6, c * .016); bud.disc(sx + 16, sy - 6, c * .016)
    L, V, St, Sh, B, Li, Bu = (w.arr() for w in (leaves, veins, stems, sh, body, li, bud))
    stripe = ss(.3, .34, np.abs((xx * 12) % 1 - .5)) * .5 + ss(.02, 0, np.abs((xx * 12) % 1 - .5)) * .6
    col = np.ones((S, S, 3), np.float32) * C('#b3a57e')
    col = mix(col, C('#a3966c'), stripe * .7)
    col = mix(col, C('#5d6440'), np.maximum(L, St) * .85)
    col = mix(col, C('#8d8a5c'), V * L * .7)
    col = mix(col, C('#6a3a2c'), Sh * .75)
    bm = ss(.2, .5, B)
    col = mix(col, mix(np.ones_like(col) * C('#8a4a3a'), C('#b9806a'), ss(.55, 1, B)), bm * .95)
    col = mix(col, C('#5a2c22'), ss(.5, 1, Sh) * bm * (1 - ss(.6, .7, B)) * .6)
    col = mix(col, C('#d2b08c'), Li * bm * .6)
    col = mix(col, C('#9a5a40'), Bu * .9)
    # decades of smoke have faded the print toward its ground
    mu = col.reshape(-1, 3).mean(0); col = mu + (col - mu) * .62
    l_ = lum(col)[..., None]; col = (l_ + (col - l_) * .6) * np.array([.86, .88, .8], np.float32)
    g = grain('Paper001', S, 2)
    col = age(col, S, 40, 1.) * (.95 + .08 * g[..., None])
    sm = seams(S, 2); col *= 1 - .18 * sm[..., None]
    ink = np.maximum.reduce([L, bm, Bu])
    h = .5 + .25 * blur(ink, 1) + .15 * g - .3 * sm + .1 * (noise(S, 6, 3) - .5)
    return out(col, h, .78 - .12 * ink + .06 * z(g) * .5, 1.2)


def wallpaper2(S=1024):
    """Art deco paper: overlapping fans and chevrons in gilt on olive."""
    xx, yy = grid(S)
    n = 6; m = 12
    best = np.full((S, S), -1, np.int32); rad = np.zeros((S, S), np.float32); ang = rad.copy()
    # scalloped fans, each row overlapping the one above; rows wrap
    for row in range(-1, m + 1):
        cy = (row + 1) / m
        for off in (0,):
            o = .5 * (row % 2)
            u = (xx * n + o) % 1 - .5; v = (yy - cy) * n
            r = np.hypot(u, v)
            inside = (r < .5) & (v < .2)
            rad = np.where(inside, r * 2, rad); ang = np.where(inside, np.arctan2(u, -v), ang)
            best = np.where(inside, row % m, best)
    px = 2 * n / S
    edge = ss(px * 3, px, np.abs(rad - .97))
    rings = np.maximum(edge, ss(px * 2.5, px * .8, np.abs(rad - .86)))
    rings = np.maximum(rings, ss(px * 2.5, px * .8, np.abs(rad - .42)))
    spokes = ss(.12, .04, np.abs(((ang / math.pi * 9) + .5) % 1 - .5) * np.maximum(rad, .2) * 2.2) * ss(.42, .46, rad) * ss(.86, .82, rad)
    core = ss(.36, .33, rad)
    gilt = np.clip(rings + spokes, 0, 1)
    alt = (best % 2).astype(np.float32)
    col = mix(np.ones((S, S, 3), np.float32) * C('#4f5236'), C('#5b5a3a'), alt)
    col = col * (.8 + .3 * rad[..., None])
    col = mix(col, C('#3a3a26'), core * .8)
    wear = noise(S, 10, 8, 4)
    gilt = gilt * (.55 + .45 * ss(.25, .5, wear))
    col = mix(col, C('#b89a58'), gilt * .9)
    g = grain('Paper001', S, 2)
    col = age(col, S, 50, .8) * (.94 + .1 * g[..., None])
    sm = seams(S, 2); col *= 1 - .2 * sm[..., None]
    h = .45 + .35 * blur(gilt, .8) + .1 * g - .3 * sm
    return out(col, h, .7 - .3 * gilt, 1.4, metal=gilt * .55)


def acanthus(w, cut, x, y, a, L, W, bend, sg=1, n=5):
    """A lobed acanthus leaf with a cut midrib and side veins."""
    t = np.linspace(0, 1, 60); ang = a + bend * t ** 1.3
    st = L / 59
    cx = x + np.concatenate([[0], np.cumsum(np.cos(ang[:-1]) * st)]); cy = y + np.concatenate([[0], np.cumsum(np.sin(ang[:-1]) * st)])
    w.poly(leaf(x, y, a, L * .55, W * .7, bend * .4))
    for i in range(n):
        k = int(6 + i * 44 / n); f = 1 - .55 * i / n
        for s2 in (1, -1):
            w.poly(leaf(cx[k], cy[k], ang[k] + s2 * .75, L * .34 * f, W * .42 * f, -s2 * .9 + bend * .3, 8, 2))
    w.poly(leaf(cx[44], cy[44], ang[44], L * .3, W * .4, bend * .5, 8, 2))
    taper(w, np.stack([cx, cy], 1)[:50:3], W * .5, W * .15)
    cut.line(np.stack([cx, cy], 1)[4:50:2], 255, max(1.2, W * .09))
    for i in range(n):
        k = int(6 + i * 44 / n); f = 1 - .55 * i / n
        for s2 in (1, -1):
            b = ang[k] + s2 * .6
            cut.line([(cx[k], cy[k]), (cx[k] + math.cos(b) * L * .2 * f, cy[k] + math.sin(b) * L * .2 * f)], 255, max(1., W * .06))


def damask_motif(w, cut, fine, x, y, s):
    """One mirrored damask medallion in an ogee frame."""
    t = np.linspace(0, 1, 80)
    fx = .40 * np.sin(np.pi * t) ** .75 * (1 - .3 * np.exp(-((t - .78) / .1) ** 2)) * (1 + .1 * np.sin(t * 12.5))
    fy = .66 - 1.32 * t
    for sg in (1, -1):
        A = lambda a: a if sg > 0 else math.pi - a
        X = lambda d: x + sg * d * s
        Y = lambda d: y + d * s
        pts = np.stack([X(fx), Y(fy)], 1)
        taper(w, pts, s * .03, s * .018)
        inner = np.stack([X(fx * .86), Y(fy * .93)], 1)
        fine.line(inner, 255, s * .008)
        for i in range(6, 74, 5):
            p = pts[i]; d = pts[i + 1] - p; a = math.atan2(d[1], d[0]); f = math.sin(math.pi * i / 80)
            w.poly(leaf(p[0], p[1], a + sg * .6, s * (.06 + .09 * f), s * (.015 + .02 * f), -sg * 1.1, 8, 2))
            cut.line([p, (p[0] + math.cos(a + sg * .5) * s * .07 * f, p[1] + math.sin(a + sg * .5) * s * .07 * f)], 255, 1.2)
        # great lower volute and upper volute
        for (oy, a, L, cu, wd) in ((.40, -.35, .62, 7.5, .05), (.02, .15, .5, -7.5, .04), (-.22, -.75, .36, 7.5, .032)):
            p = scroll(X(.015), Y(oy), A(a), s * L, sg * cu, 50)
            taper(w, p, s * wd, s * .01)
            cut.line(p[3:30], 255, max(1., s * .006))
            w.disc(p[-1][0], p[-1][1], s * .016)
            for i in (6, 12, 18, 24):
                q = p[i]; d = p[i + 1] - q; b = math.atan2(d[1], d[0]); o = -np.sign(cu) * sg
                w.poly(leaf(q[0], q[1], b + o * .8, s * .11 * (1 - i / 40), s * .026, -o * 1.2, 8, 2))
        acanthus(w, cut, X(.03), Y(.2), A(-.9), s * .36, s * .07, sg * 1.3)
        acanthus(w, cut, X(.02), Y(-.3), A(-1.2), s * .26, s * .05, sg * 1.0, n=4)
        acanthus(w, cut, X(.02), Y(.5), A(-.2), s * .24, s * .05, -sg * 1.2, n=4)
        acanthus(w, cut, X(.0), Y(.62), A(.9), s * .16, s * .035, -sg * 1.4, n=3)
        # sprays of berries
        for (bx, by) in ((.27, .12), (.2, -.3), (.13, .5), (.3, .3)):
            for k in range(5):
                a = k * 1.2566; w.disc(X(bx) + math.cos(a) * s * .022, Y(by) + math.sin(a) * s * .022, s * .014)
            cut.disc(X(bx), Y(by), s * .01)
    # crown palmette
    for k in range(-4, 5):
        a = -1.5708 + k * .27; L = s * (.24 - abs(k) * .03)
        w.poly(leaf(x, y - .02 * s, a, L, s * .03, k * .12, 10))
        cut.line([(x + math.cos(a) * L * .25, y - .02 * s + math.sin(a) * L * .25), (x + math.cos(a + k * .03) * L * .8, y - .02 * s + math.sin(a + k * .03) * L * .8)], 255, 1.5)
    w.line([(x, y + .66 * s), (x, y - .66 * s)], 255, s * .02)
    # central flower
    cy = y + .12 * s
    for ring, (cnt, L) in enumerate(((12, .15), (10, .1), (8, .06))):
        for k in range(cnt):
            a = k * 6.2832 / cnt + ring * .3
            cut.poly(leaf(x, cy, a, s * L * 1.08, s * L * .36))
        for k in range(cnt):
            a = k * 6.2832 / cnt + ring * .3
            cut.poly(leaf(x, cy, a, s * L * .98, s * L * .27), 0); w.poly(leaf(x, cy, a, s * L, s * L * .3))
            cut.line([(x + math.cos(a) * s * L * .5, cy + math.sin(a) * s * L * .5), (x + math.cos(a) * s * L * .85, cy + math.sin(a) * s * L * .85)], 255, 1.5)
    cut.disc(x, cy, s * .025); w.disc(x, cy, s * .03)
    for k in range(6): cut.disc(x + math.cos(k) * s * .014, cy + math.sin(k) * s * .014, s * .005, 0)
    w.poly(leaf(x, y - .5 * s, -1.5708, s * .24, s * .045, 0, 12, 4)); cut.line([(x, y - .52 * s), (x, y - .68 * s)], 255, 2)
    w.poly(leaf(x, y + .6 * s, 1.5708, s * .16, s * .04, 0, 10, 3))


def damask(S=1024):
    w, cut, fine = Wrap(S), Wrap(S), Wrap(S)
    for (cx, cy) in ((.25, .25), (.75, .75)): damask_motif(w, cut, fine, cx * S, cy * S, S * .56)
    for (cx, cy) in ((.75, .25), (.25, .75)):
        x, y = cx * S, cy * S
        for k in range(4):
            a = k * math.pi / 2
            acanthus(w, cut, x, y, a, S * (.15 if k % 2 else .1), S * .03, 0, n=4)
            b = a + math.pi / 4
            taper(w, scroll(x, y, b, S * .12, 6, 30), S * .01, S * .003)
        for k in range(8): w.poly(leaf(x, y, k * .785, S * .035, S * .012))
        cut.disc(x, y, S * .01)
    m = np.clip(np.maximum(w.arr() - cut.arr() * .85, fine.arr() * .7), 0, 1)
    wv = grain('rough_linen', S, 4); xx, yy = grid(S)
    satin = .5 + .5 * np.sin((xx + yy) * S * 1.2)
    ground, fig = C('#4e1a18'), C('#7d5a36')
    col = mix(np.ones((S, S, 3), np.float32) * ground * (.95 + .1 * satin[..., None]), fig, m * .8)
    col = col * (.9 + .16 * wv[..., None])
    col = age(col, S, 60, .5)
    h = .35 + .45 * blur(m, 1.0) + .15 * wv
    return out(col, h, .85 - .4 * m + .04 * (wv - .5), 1.5)


# ------------------------------------------------------------------ tiles
def tiles(S, nx, ny, grout, seed, bond=0., bevel=3.):
    xx, yy = grid(S)
    row = np.floor(yy * ny).astype(int); u = xx * nx + bond * (row % 2)
    colm = np.floor(u).astype(int) % nx
    fu = (u % 1); fv = (yy * ny) % 1
    du = np.minimum(fu, 1 - fu) * S / nx; dv = np.minimum(fv, 1 - fv) * S / ny
    d = np.minimum(du, dv)
    face = ss(grout, grout + bevel, d)
    R = np.random.default_rng(seed); tab = R.random((ny, nx, 4)).astype(np.float32)
    return face, tab[row % ny, colm], fu, fv, d


def crazing(S, seed, n=22):
    d1, d2, _ = cells(S, n, seed); return ss(.06, 0, d2 - d1) * ss(.45, .7, noise(S, 4, seed + 1))


def tileGreen(S=1024):
    """Glazed green bath tile, 10 cm squares, with a darker tile here and there."""
    face, t, fu, fv, d = tiles(S, 8, 8, 2.2, 7, 0, 5)
    base = C('#3d6648'); dark = C('#2a4c36')
    c = np.ones((S, S, 3), np.float32) * base * (.86 + .26 * t[..., :1])
    c = c + (t[..., 1:2] - .5) * np.array([.03, .02, -.03], np.float32)
    c = mix(c, dark * (.9 + .2 * t[..., :1]), (t[..., 2] > .97).astype(np.float32))
    mott = noise(S, 16, 71, 4); pool = ss(14, 3, d)
    c = c * (.92 + .14 * mott[..., None]) * (1 - .18 * pool[..., None])
    cr = crazing(S, 72); c = c * (1 - .18 * cr[..., None])
    chip = ss(.7, .78, noise(S, 48, 73, 2)) * ss(9, 3, d) * (t[..., 3] > .6)
    c = mix(c, C('#b8b09a'), chip)
    dirt = noise(S, 5, 74, 5)
    grout = mix(np.ones_like(c) * C('#6e6a5a'), C('#3a362c'), ss(.3, .8, dirt))
    col = mix(grout, c, ss(.1, .6, face))
    pillow = np.sin(fu * math.pi) * np.sin(fv * math.pi)
    tilt = ((fu - .5) * (t[..., 0] - .5) + (fv - .5) * (t[..., 1] - .5)) * .25
    h = .15 + face * (.6 + .1 * pillow + tilt + .06 * (t[..., 3] - .5)) - .15 * chip + .03 * mott
    rough = mix(.9, .1 + .1 * t[..., 1] + .12 * ss(.5, .9, dirt) + .2 * cr, face) + .5 * chip
    return out(col, h, rough, 2.2)


def tileWhite(S=1024):
    """White hexagonal mosaic of old bathrooms and automats."""
    xx, yy = grid(S)
    nx, ny = 16, 18  # even rows keep the lattice wrapping
    best = np.full((S, S), 9, np.float32); second = best.copy(); idn = np.zeros((S, S), np.int32)
    ci = np.floor(yy * ny).astype(int)
    asp = 1.
    for di in (-1, 0, 1):
        i = ci + di; o = .5 * (i % 2)
        cj = np.floor(xx * nx - o).astype(int)
        for dj in (-1, 0, 1):
            j = cj + dj
            cx = (j + .5 + o) / nx; cy = (i + .5) / ny
            d = np.hypot((xx - cx) * nx, (yy - cy) * ny * (nx / ny) * 1.0).astype(np.float32)
            k = (i % ny) * nx + (j % nx)
            cl = d < best; second = np.where(cl, best, np.minimum(second, d)); idn = np.where(cl, k, idn); best = np.where(cl, d, best)
    e = (second - best) * S / nx * .5
    face = ss(1.2, 3.5, e)
    R = np.random.default_rng(9); t = R.random((nx * ny, 3)).astype(np.float32)[idn]
    i, j = idn // nx, idn % nx
    # a dark flower every so often
    fl = (((i % 6) == 0) & ((j % 8) == ((i // 6) % 2) * 4)).astype(np.float32)
    c = np.ones((S, S, 3), np.float32) * C('#d6d2c4') * (.9 + .1 * t[..., :1])
    c = mix(c, C('#2a2c2a') * (.8 + .5 * t[..., :1]), fl)
    dirt = noise(S, 4, 81, 5)
    c = c * (1 - .12 * ss(.5, .9, dirt)[..., None])
    grout = mix(np.ones_like(c) * C('#77736a'), C('#4a463e'), dirt)
    col = mix(grout, c, ss(.1, .7, face))
    h = .2 + .65 * face + .08 * (t[..., 1] - .5) * face + .06 * (1 - best)
    return out(col, h, mix(.9, .16 + .12 * t[..., 2] + .15 * ss(.5, .9, dirt), face), 1.8)


def checker(S=1024):
    face, t, fu, fv, d = tiles(S, 4, 4, 1.5, 11, 0, 2.5)
    xx, yy = grid(S); k = ((np.floor(xx * 4) + np.floor(yy * 4)) % 2).astype(np.float32)
    m = load('Marble012', 'diff', S); L = lum(m)
    L2 = np.roll(L, (300, 500), (0, 1))[::-1]
    vein = z(L)
    light = np.ones((S, S, 3), np.float32) * C('#cfc6b0') * (.75 + .3 * (L / L.mean()))[..., None]
    dark = np.ones((S, S, 3), np.float32) * C('#1e1d1c') + (np.clip(-z(L2) - .8, 0, 3) * .05)[..., None]
    c = mix(light, dark, k) * (.94 + .1 * t[..., :1])
    scuff = span(gray('Smear002', 'rough', S))
    col = mix(np.ones_like(c) * C('#4a463e'), c, ss(.1, .7, face))
    h = .3 + .6 * face + .03 * vein * .3
    return out(col, h, mix(.85, .2 + .18 * scuff + .06 * t[..., 1], face), 1.5)


def terrazzo(S=1024):
    """Poured terrazzo divided by brass strips."""
    R = np.random.default_rng(12)
    w = Wrap(S, 2, 'RGB', (168, 156, 134)); hm = Wrap(S, 2, 'L', 100)
    pal = ['#d8d0bc', '#e6e0d0', '#3a3834', '#7a7468', '#8a4a34', '#a8844e', '#56604e', '#b8ae98', '#5a5248']
    wts = np.array([6, 4, 1.2, 3, 1.2, 2, .8, 7, 1.5]); wts /= wts.sum()
    for cnt, lo, hi in ((260, 10, 22), (1800, 5, 11), (3500, 2, 4.5)):
        for _ in range(cnt):
            x, y = R.uniform(0, S, 2); r = R.uniform(lo, hi); n = R.integers(4, 8)
            a = np.sort(R.uniform(0, 6.283, n)); rr = r * R.uniform(.55, 1.2, n)
            pts = np.stack([x + np.cos(a) * rr * 1.2, y + np.sin(a) * rr], 1)
            c = C(pal[R.choice(len(pal), p=wts)]) * R.uniform(.85, 1.1)
            w.poly(pts, tuple(int(v) for v in np.clip(c * 255, 0, 255))); hm.poly(pts, int(R.uniform(150, 230)))
    col = w.arr(); ch = hm.arr()
    g = noise(S, 128, 5, 2); col = col * (.93 + .12 * g[..., None])
    xx, yy = grid(S)
    f = np.minimum(np.abs((xx * 1 + .5) % 1 - .5), np.abs((yy + .5) % 1 - .5)) * S
    strip = ss(3.5, 2, f)
    col = mix(col, C('#a88444'), strip)
    scuff = span(gray('SurfaceImperfections015', 'rough', S))
    return out(col, .5 + .2 * blur(ch, 1) + .2 * strip, .24 + .2 * scuff + .05 * (g - .5), .8, metal=strip)


def linoleum(S=1024):
    """Marbled 1940s linoleum in 30 cm squares."""
    xx, yy = grid(S); n = 4
    i = np.floor(xx * n).astype(int); j = np.floor(yy * n).astype(int)
    wx = noise(S, 6, 21, 5); wy = noise(S, 6, 22, 5); base = noise(S, 5, 23, 7, 40)
    cy, cx = np.mgrid[0:S, 0:S].astype(np.float32)
    marb = ndimage.map_coordinates(base, [cy + (wy - .5) * 260, cx + (wx - .5) * 200], order=1, mode='grid-wrap')
    R = np.random.default_rng(3); off = R.integers(0, S, (n, n, 2))
    rot = (i + j) % 2
    a = np.where(rot, cx, cy); b = np.where(rot, cy, cx)
    m = marb[((a + off[i, j, 0]) % S).astype(int), ((b + off[i, j, 1]) % S).astype(int)]
    m = span(m)
    m = .75 * m + .25 * (1 - np.abs(m * 2 - 1)) ** 3
    A = mix(np.ones((S, S, 3), np.float32) * C('#8f876c'), C('#aaa084'), ss(.25, .8, m))
    B = mix(np.ones((S, S, 3), np.float32) * C('#4c4a3a'), C('#625e4a'), ss(.25, .8, m))
    col = mix(A, B, rot.astype(np.float32))
    face, t, fu, fv, d = tiles(S, n, n, .8, 5, 0, 1.5)
    col = col * (.6 + .4 * face[..., None]) * (.95 + .1 * t[..., :1])
    wear = noise(S, 3, 24, 5); sc = gray('Scratches002', 'alpha', S)
    col = mix(col, col * 1.15 + .03, ss(.55, .8, wear) * .5)
    return out(col, .4 + .4 * face + .1 * (noise(S, 8, 25) - .5), .38 + .25 * ss(.4, .8, wear) + .2 * sc + .3 * (1 - face), 1.2)


def carpet(S=1024):
    """Hotel corridor carpet: a lattice of medallions in burgundy and gold."""
    xx, yy = grid(S); n = 4
    u = (xx + yy) * n; v = (xx - yy) * n
    fu = u % 1 - .5; fv = v % 1 - .5
    r = np.hypot(fu, fv); a = np.arctan2(fv, fu)
    lat = ss(.05, .035, .5 - np.maximum(abs(fu), abs(fv)))
    lat2 = ss(.012, .006, np.abs(.5 - np.maximum(abs(fu), abs(fv)) - .09))
    petal = .2 + .06 * np.cos(a * 8)
    med = ss(.01, -.01, r - petal); ring = ss(.015, .005, np.abs(r - petal - .05))
    core = ss(.01, -.01, r - (.08 + .03 * np.cos(a * 4)))
    cu, cv = (u + .5) % 1 - .5, (v + .5) % 1 - .5
    knot = ss(.01, -.01, np.abs(cu) + np.abs(cv) - .13)
    dots = ss(.03, .02, np.hypot(np.abs(fu) - .3, np.abs(fv) - .3))
    col = np.ones((S, S, 3), np.float32) * C('#5c1a1a')
    col = mix(col, C('#2a2a30'), lat); col = mix(col, C('#9a7a40'), lat2 * .8)
    col = mix(col, C('#7e4a2a'), med); col = mix(col, C('#a08048'), ring * .8); col = mix(col, C('#26302c'), core)
    col = mix(col, C('#a08048'), knot); col = mix(col, C('#8a6a3a'), dots)
    pile = grain('Carpet016', S, 2); pc = detail('Carpet016', S, 2)
    col = ndimage.gaussian_filter(col, (1.2, 1.2, 0), mode='wrap') * (1 + .12 * pc[..., None]) * (.9 + .15 * noise(S, 4, 9)[..., None])
    return out(col, .3 + .5 * pile + .15 * med, .95 - .05 * pile, 2.5)


def paneling(S=1024):
    """Raised and fielded oak panels."""
    xx, yy = grid(S); nx, ny = 2, 2
    fu = (xx * nx) % 1; fv = (yy * ny) % 1
    px = S / nx
    du = np.minimum(fu, 1 - fu) * px; dv = np.minimum(fv, 1 - fv) * px
    d = np.minimum(du, dv) / px  # 0 at the middle of a stile
    stile = .09
    frame = ss(stile + .004, stile, d)
    mould = np.exp(-((d - stile - .012) / .01) ** 2)
    groove = ss(stile + .02, stile + .03, d)
    field = ss(stile + .04, stile + .13, d)
    h = frame * .8 + mould * .75
    h = np.where(d > stile + .02, .25 + .5 * field, np.maximum(h, .3))
    h = blur(h.astype(np.float32), 1.2)
    w = load('Wood049', 'diff', S).transpose(1, 0, 2)
    L = lum(w); L = L / L.mean()
    horiz = (dv < du) & (d < stile) | ((np.abs(fv - .5) > np.abs(fu - .5)) & (d > stile) & (d < stile + .13))
    g = np.where(horiz, L.T, L)
    joint = ss(1.5 / px, 0, np.abs(du / px - stile)) * (dv / px < stile)
    col = np.ones((S, S, 3), np.float32) * C('#5c3c26') * (g ** 1.1)[..., None]
    ao = cavity(h); col = col * (.55 + .45 * ao[..., None]) * (1 - .4 * joint[..., None])
    return out(col, h - .1 * joint + .02 * (g - 1), .42 + .1 * (g - 1) + .2 * (1 - ao), 3., ao=ao)


def curtain(S=512):
    """Heavy drapery in soft vertical folds."""
    xx, yy = grid(S)
    wob = noise(S, 3, 31, 3) - .5
    R = np.random.default_rng(4); fold = np.zeros((S, S), np.float32)
    for f, amp in ((5, 1.), (7, .6), (11, .35), (17, .15)):
        fold += amp * np.sin(xx * 6.2832 * f + R.uniform(0, 6) + wob * (1. + f * .15))
    fold = span(fold, 0, 100)
    wv = grain('caban', S, 4)
    L = .62 + .3 * fold + .08 * (wv - .5)
    col = np.repeat(L[..., None], 3, -1)
    return out(col, fold * .9 + .06 * wv, .9 - .05 * wv, 5.)


def foliage(S=1024):
    """A dense mass of leaves laid from scanned ones."""
    R = np.random.default_rng(5)
    sprites = []
    for a in ('LeafSet024', 'LeafSet022'):
        c = load(a, 'diff', 1024); al = gray(a, 'alpha', 1024); hh = gray(a, 'disp', 1024)
        lab, n = ndimage.label(al > .5)
        for i, sl in enumerate(ndimage.find_objects(lab)):
            if (sl[0].stop - sl[0].start) * (sl[1].stop - sl[1].start) < 8000: continue
            m = (lab[sl] == i + 1) * al[sl]
            sprites.append(np.dstack([c[sl], m, hh[sl]]))
    col = np.ones((S, S, 3), np.float32) * C('#1c2a12'); h = np.zeros((S, S), np.float32)
    N = 420
    for k in range(N):
        s = sprites[R.integers(len(sprites))]
        sc = R.uniform(110, 190) / max(s.shape[:2])
        s2 = ndimage.zoom(s, (sc, sc, 1), order=1)
        s2 = ndimage.rotate(s2, R.uniform(0, 360), axes=(0, 1), order=1, reshape=True)
        H, W = s2.shape[:2]; y0, x0 = R.integers(0, S, 2)
        iy = (np.arange(H) + y0) % S; ix = (np.arange(W) + x0) % S
        depth = k / N
        m = np.clip(s2[..., 3], 0, 1)
        tint = np.array([R.uniform(.8, 1.1), R.uniform(.9, 1.05), R.uniform(.7, 1.)], np.float32) * (.35 + .6 * depth)
        reg = np.ix_(iy, ix)
        col[reg] = col[reg] * (1 - m[..., None]) + s2[..., :3] * tint * m[..., None]
        h[reg] = h[reg] * (1 - m) + (.15 + .7 * depth + .15 * s2[..., 4]) * m
    col = mix(col, np.repeat(lum(col)[..., None], 3, -1), .25) * np.array([.85, .85, .75], np.float32)
    return out(col, h, .55 + .3 * (1 - h), 3.)


# ------------------------------------------------------------------ the Strangers' world
def alienMetal(S=1024):
    """Dark machined plate: concentric turned rings, radial slots and a spiral cut through each bay."""
    xx, yy = grid(S)
    n = 2
    fu = (xx * n) % 1 - .5; fv = (yy * n) % 1 - .5
    r = np.hypot(fu, fv) * 2; a = np.arctan2(fv, fu)
    px = 4 / S
    # spiral groove
    sp = (r * 5 - a / 6.283) % 1
    groove = ss(.1, .05, np.abs(sp - .5)) * ss(.95, .9, r) * ss(.08, .14, r)
    # concentric steps
    steps = np.floor(r * 6) / 6
    band = (r * 6) % 1
    ringcut = ss(.08, .02, np.minimum(band, 1 - band)) * (r < 1)
    # radial slots in alternate bands
    bi = np.floor(r * 6)
    cnt = 8 + bi * 6
    sa = (a / 6.283 * cnt + bi * .37) % 1
    slot = ss(.1, .06, np.abs(sa - .5)) * ss(.2, .3, band) * ss(.8, .7, band) * ((bi % 2) == 1) * (r < 1)
    rim = ss(.03, .01, np.abs(r - 1.0))
    # corners: nested quarter arcs from the bay corners
    cu, cv = (xx * n + .5) % 1 - .5, (yy * n + .5) % 1 - .5
    rc = np.hypot(cu, cv) * 2
    corner = (r >= 1).astype(np.float32)
    arcs = ss(.12, .05, np.abs(((rc * 10) % 1) - .5)) * corner
    boss = ss(.16, .12, rc)
    hub = ss(.14, .1, r)
    turning = .5 + .5 * np.sin(r * 900 + noise(S, 8, 3) * 6)
    h = np.where(r < 1, .75 - .25 * steps + .05 * band, .55)
    h = h - .3 * groove - .2 * ringcut - .3 * slot - .2 * arcs + .2 * rim + .3 * boss * corner + .25 * hub
    # rivets on the rim
    ra = (a / 6.283 * 32) % 1 - .5
    riv = ss(.035, .015, np.hypot(ra * 6.283 / 32, r - .93))
    h = h + .2 * riv
    h = blur(span(h, .1, 99.9).astype(np.float32), .8)
    g = detail('Metal012', S, 1); patina = noise(S, 5, 91, 5)
    ao = cavity(h)
    base = np.ones((S, S, 3), np.float32) * C('#4a4c4e') * (1 + .12 * g[..., None]) * (.95 + .08 * turning[..., None] * (1 - corner[..., None]))
    crest = ss(.6, .9, h)
    col = mix(base, C('#7a6c58'), crest * .45)
    col = mix(col, C('#1e2a2a'), (1 - ao) * 1.2)
    col = mix(col, C('#2e3a38'), ss(.55, .8, patina) * .5)
    rough = .36 + .08 * z(g) * .5 + .25 * (1 - ao) + .15 * ss(.55, .8, patina) - .1 * crest
    metal = np.clip(1 - .5 * (1 - ao) - .3 * ss(.6, .85, patina), .3, 1)
    nor = add_normals(normal_from(h, 4.), load('Metal012', 'nor', S), .6)
    return out(col, h, rough, nor=nor, ao=ao, metal=metal)


def alienStone(S=1024):
    """Black basalt carved with interlocking spirals and fluting."""
    xx, yy = grid(S)
    rock = load('rock_face_03', 'diff', S); rh = span(gray('rock_face_03', 'disp', S)); rn = load('rock_face_03', 'nor', S)
    n = 2
    fu = (xx * n) % 1 - .5; fv = (yy * n) % 1 - .5
    i = np.floor(xx * n); j = np.floor(yy * n); sg = np.where((i + j) % 2, 1, -1)
    r = np.hypot(fu, fv) * 2; a = np.arctan2(fv, fu) * sg
    warp = (noise(S, 6, 5) - .5) * .04
    sp = ((r + warp) * 3.5 - a / 6.283) % 1
    ridge = np.sin(sp * math.pi) ** .7
    disc = ss(1.0, .92, r)
    # fluting between the roundels
    fl = .5 + .5 * np.cos((xx + yy) * 6.283 * 24)
    cu, cv = (xx * n + .5) % 1 - .5, (yy * n + .5) % 1 - .5
    rc = np.hypot(cu, cv) * 2
    rings = .5 + .5 * np.cos(rc * 40)
    border = ss(.05, 0, np.abs(r - 1.0))
    carve = disc * (.25 + .7 * ridge * ss(0, .15, r)) + (1 - disc) * (.3 + .25 * np.where(rc < .5, rings, fl)) - .3 * border
    h = span(blur(carve.astype(np.float32), 1.5) * .85 + .25 * (rh - blur(rh, 30)), .5, 99.5)
    ao = cavity(h)
    L = lum(rock); L = L / L.mean()
    col = np.ones((S, S, 3), np.float32) * C('#3a3e40') * np.clip(L, .5, 1.6)[..., None]
    col = col * (.5 + .6 * h[..., None])
    vein = ss(.03, 0, np.abs(noise(S, 5, 17, 5) - .5)) * ss(.5, .7, noise(S, 3, 18))
    col = mix(col, C('#4e6a68'), vein * .5)
    nor = add_normals(normal_from(blur(carve.astype(np.float32), 1.5), 6.), rn, .5)
    return out(col, h, .7 - .3 * ss(.6, 1, h) + .05 * z(rh), nor=nor, ao=ao)


def limestone(S=1024):
    """Dressed ashlar in running bond, the face of civic buildings."""
    xx, yy = grid(S)
    rows = 4; cols = 2
    row = np.floor(yy * rows).astype(int)
    u = xx * cols + .5 * (row % 2) + .17 * (row // 2)
    c = np.floor(u).astype(int) % cols
    fu = u % 1; fv = (yy * rows) % 1
    d = np.minimum(np.minimum(fu, 1 - fu) * S / cols, np.minimum(fv, 1 - fv) * S / rows)
    R = np.random.default_rng(2); t = R.random((rows, cols, 4)).astype(np.float32)[row, c]
    chipn = noise(S, 24, 6, 4)
    face = ss(2.5, 8 + 5 * ss(.6, .85, chipn), d)
    src = lum(load('rock_surface', 'diff', S)); src2 = lum(load('white_plaster_rough_01', 'diff', S))
    cy, cx = np.mgrid[0:S, 0:S]
    oy = (t[..., 1] * S).astype(int); ox = (t[..., 2] * S).astype(int)
    g = z(src - blur(src, 60))[(cy + oy) % S, (cx + ox) % S]
    g2 = np.clip(z(src2 - blur(src2, 80)), -3, 3)[(cy + ox) % S, (cx + oy) % S]
    rh = span(gray('rock_surface', 'disp', S))[(cy + oy) % S, (cx + ox) % S]
    tool = .5 + .5 * np.sin((xx * .25 + yy) * 6.2832 * 160)
    col = np.ones((S, S, 3), np.float32) * C('#a89c86') * (.9 + .16 * t[..., :1]) * (1 + .06 * g[..., None] + .05 * g2[..., None])
    col = mix(np.ones_like(col) * C('#5e574c'), col, ss(.2, .8, face))
    h = .1 + face * (.7 + .1 * t[..., 3] + .12 * rh + .015 * tool)
    return out(col, h, .82 + .05 * g * .6 + .1 * (1 - face), 2.5)


def scuff(S=512):
    """Shared grain for paint and enamel."""
    det = lambda a, s=S / 10: z(a - blur(a, s))
    sc = det(lum(load('green_metal_rust', 'diff', S))); sm = det(lum(load('grey_plaster', 'diff', S)), S / 6)
    h = span(blur(.6 * det(gray('green_metal_rust', 'disp', S), S / 16) + .4 * z(noise(S, 32, 51, 2)), 2.0))
    r = np.clip(.5 + .16 * z(blur(det(load('rusty_metal_04', 'arm', S)[..., 1], S / 8), 3) + sm), 0, 1)
    sc = z(blur(sc, 1.2))
    return out(np.repeat(np.clip(.8 + .025 * sc + .015 * sm, 0, 1)[..., None], 3, -1), h, r, .5)


def frosted(S=512):
    """Reeded and hammered glass."""
    xx, yy = grid(S)
    reed = np.sin((xx * 32 % 1) * math.pi) ** .6
    d1, _, _ = cells(S, 40, 3)
    g = noise(S, 128, 4, 2)
    h = .6 * reed + .3 * (1 - d1) + .1 * g
    col = np.repeat((.75 + .2 * reed)[..., None], 3, -1) * np.array([.95, 1, .97], np.float32)
    return out(col, h, .45 + .15 * g, 3.)


ALL = dict(wallpaper=wallpaper, wallpaper2=wallpaper2, damask=damask, tileGreen=tileGreen, tileWhite=tileWhite, checker=checker,
           terrazzo=terrazzo, linoleum=linoleum, carpet=carpet, paneling=paneling, curtain=curtain, foliage=foliage,
           alienMetal=alienMetal, alienStone=alienStone, limestone=limestone, scuff=scuff, frosted=frosted)
