"""Surface imperfections and decals.
kit/wear.webp    tileable: r smudges and handling, g scratches, b chips and pits, a runs
kit/wear_n.webp  tileable detail: rg normal, b fine roughness
kit/decals.webp  8 x 4 marks laid over walls and floors; order matches js/gfx/decals.js
kit/decals_n.webp  rg normal, b roughness"""
import math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
from pack import ASSETS

OUT = ASSETS + '/kit'
rng = np.random.default_rng(23); R = random.Random(23)


def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def norm(a): return (a - a.min()) / (a.max() - a.min() + 1e-9)


def fbm(n, f0, oct=5, gain=.5, fy=None):
    acc = np.zeros((n, n)); a = 1; fx = f0; fy = fy or f0
    for _ in range(oct):
        if fx > n or fy > n: break
        g = rng.random((fy, fx))
        def ax(f):
            x = np.arange(n) / n * f; i = x.astype(int); t = x - i; return i, (i + 1) % f, t * t * (3 - 2 * t)
        i, i1, tx = ax(fx); j, j1, ty = ax(fy); ty = ty[:, None]
        acc += a * ((g[j][:, i] * (1 - tx) + g[j][:, i1] * tx) * (1 - ty) + (g[j1][:, i] * (1 - tx) + g[j1][:, i1] * tx) * ty)
        a *= gain; fx *= 2; fy *= 2
    return norm(acc)


def nrm(h, k, wrap=True):
    if wrap: gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    else: gy, gx = np.gradient(h); gx, gy = gx * 2 * k, gy * 2 * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=-1, keepdims=True)


# ------------------------------------------------------------ tileable wear
def wear(N=512):
    # smudges: soft blotches with the whorls of handling in them
    sm = fbm(N, 3, 6, .55)
    yy, xx = np.mgrid[0:N, 0:N] / N
    whorl = np.zeros((N, N))
    for _ in range(14):
        cx, cy, r = rng.random(), rng.random(), rng.uniform(.02, .06)
        dx = (xx - cx + .5) % 1 - .5; dy = ((yy - cy + .5) % 1 - .5) * .75; d = np.hypot(dx, dy)
        whorl = np.maximum(whorl, ss(r, r * .4, d) * (.6 + .4 * np.sin(d * 1400)))
    smudge = np.clip((sm - .5) * 1.3 + .45 + whorl * .3, 0, 1)
    im = Image.new('L', (N * 2, N * 2)); d = ImageDraw.Draw(im)
    for _ in range(170):
        x, y, a, L, v = R.uniform(0, 2 * N), R.uniform(0, 2 * N), R.gauss(.5, .9), R.uniform(15, 220), R.randint(50, 255)
        bend = R.uniform(-.004, .004); pts = []
        for s in range(12): pts.append((x, y)); x += math.cos(a) * L / 12; y += math.sin(a) * L / 12; a += bend * 10
        for ox in (-2 * N, 0, 2 * N):
            for oy in (-2 * N, 0, 2 * N): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=R.choice([1, 2, 2, 3]))
    scr = np.asarray(im.resize((N, N), Image.LANCZOS)) / 255
    chips = norm(fbm(N, 8, 5, .65) * .7 + fbm(N, 32, 3, .6) * .3)
    chips = np.clip((chips - .5) * 1.8 + .5, 0, 1)
    runs = norm(fbm(N, 24, 4, .6, fy=2) * .75 + fbm(N, 4, 3) * .25)
    Image.fromarray(u8(np.dstack([smudge, scr, chips, runs])), 'RGBA').save(OUT + '/wear.webp', quality=88, exact=True, method=5)
    # orange peel, shallow dents and the scratches cut in
    dents = fbm(N, 6, 3); peel = fbm(N, 48, 3, .6)
    h = dents * 2.0 + peel * .05 - ndimage.gaussian_filter(scr, .6, mode='wrap') * .25
    n = nrm(h, 9)
    Image.fromarray(u8(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, fbm(N, 64, 3, .7)]))).save(OUT + '/wear_n.webp', quality=88, method=5)


# ------------------------------------------------------------ decals
C = 384
yy, xx = (np.mgrid[0:C, 0:C] + .5) / C
rad = np.hypot(xx - .5, yy - .5) * 2
edge = ss(1, .8, np.maximum(abs(xx - .5), abs(yy - .5)) * 2)
disc = ss(1, .7, rad)


def canvas(s=2):
    im = Image.new('L', (C * s, C * s)); return im, ImageDraw.Draw(im)
def arr(im, b=0):
    a = np.asarray(im.resize((C, C), Image.LANCZOS)) / 255
    return ndimage.gaussian_filter(a, b) if b else a
def col(c): return np.ones((C, C, 3)) * np.array(c)
def font(sz, bold=True):
    for p in (['/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'] if bold else ['/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf']):
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def crack(seed, branches=7, w=5):
    r = random.Random(seed); im, d = canvas()
    def walk(x, y, a0, L, w, depth):
        a = a0
        for _ in range(int(L)):
            a += r.gauss(0, .4) + (a0 - a) * .25; nx, ny = x + math.cos(a) * 9, y + math.sin(a) * 9
            d.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w))); x, y = nx, ny; w *= .985
            if depth < 3 and r.random() < .07 * branches / 7: walk(x, y, a + r.choice([-1, 1]) * r.uniform(.5, 1.1), L * .5, w * .7, depth + 1)
    walk(C, 60, math.pi / 2, 70, w * 1.6, 0)
    m = arr(im); halo = arr(im, 5)
    a = np.clip(m * .95 + halo * .5, 0, 1) * edge
    return col((.03, .028, .025)), a, -m, .9


def craze(seed):
    pts = np.random.default_rng(seed).random((70, 2))
    wx, wy = xx + (fbm(C, 6, 4) - .5) * .12, yy + (fbm(C, 6, 4) - .5) * .12
    D = np.sort(np.stack([np.hypot(wx - p[0], wy - p[1]) for p in pts]), 0)
    warp = fbm(C, 8, 4)
    m = ss(.007, .001, D[1] - D[0] + (fbm(C, 32, 2) - .5) * .006) * ss(.95, .4, rad + (warp - .5) * .9)
    return col((.03, .03, .03)), m * .85, -m, .9


def leak(tint, seed):
    n = fbm(C, 20, 4, .6, fy=2); broad = fbm(C, 5, 3)
    length = .35 + .6 * fbm(C, 12, 3)[seed % C][None, :]
    side = ss(.5, .15, abs(xx - .5) + (broad - .5) * .2)
    a = ss(length, length - .35, yy) * ss(0, .06, yy) * side * ss(.3, .75, n * .7 + broad * .4)
    return col(tint) * (.7 + .6 * n[..., None]), np.clip(a * 1.1, 0, .85), n * .1, .8


def stain(tint, k=.7, ring=.5):
    n = fbm(C, 4, 5); f = fbm(C, 24, 3)
    r = rad + (n - .5) * .7
    body = ss(.85, .55, r); rim = ss(.1, 0, abs(r - .72)) * ring
    a = np.clip(body * k * (.6 + .6 * f) + rim * .6, 0, 1) * disc
    return col(tint), a, f * .05, .7


def oil():
    n = fbm(C, 5, 5); f = fbm(C, 16, 3)
    r = rad + (n - .5) * .8
    a = ss(.8, .45, r) * .9
    for _ in range(18):
        t, q, s = R.uniform(0, 6.3), R.uniform(.25, .44), R.uniform(.006, .02)
        a = np.maximum(a, ss(s, s * .6, np.hypot(xx - .5 - math.cos(t) * q, yy - .5 - math.sin(t) * q)) * .85)
    sheen = np.dstack([.02 + .015 * np.sin(f * 20), .02 + .012 * np.sin(f * 20 + 2), .025 + .02 * np.sin(f * 20 + 4)])
    return sheen, a * disc, f * .05, .12


def scorch():
    ang = np.arctan2(yy - .5, xx - .5); n = fbm(C, 6, 5)
    rays = fbm(C, 16, 4)
    a = ss(.95, .15, rad + (n - .5) * .7 + (rays - .5) * .35)
    return col((.015, .013, .012)), a * .92 * disc, n * .3, .95


def moss():
    n = fbm(C, 5, 6, .6); f = fbm(C, 48, 3, .7)
    a = ss(.55, .62, n * .6 + (1 - rad) * .55 + (f - .5) * .2) * disc
    c = np.dstack([.10 + .10 * f, .15 + .14 * f, .04 + .04 * f]) * (.6 + .7 * n[..., None])
    return c, a, f + n, .95


def grime():
    """Dirt banked along the foot of a wall; the bottom of the cell is the floor."""
    n = fbm(C, 6, 5); f = fbm(C, 32, 3)
    top = .55 + (n[0][None, :] - .5) * .8
    a = ss(top - .3, 1.0, yy + (f - .5) * .25) * ss(0, .2, xx) * ss(1, .8, xx)
    return col((.09, .075, .06)) * (.7 + .6 * f[..., None]), np.clip(a * .8, 0, .8), f * .2, .9


def contact():
    """Soft occlusion where something stands against a wall; bottom is the join."""
    a = (yy ** 2.2) * ss(0, .12, xx) * ss(1, .88, xx)
    return col((0, 0, 0)), a * .75, np.zeros((C, C)), .9


def spall():
    """Render broken away to show the brick beneath."""
    n = fbm(C, 5, 6, .6); f = fbm(C, 40, 3)
    m = (1 - rad) * .9 + (n - .5) * 1.1
    a = ss(.38, .42, m) * disc
    row = np.floor(yy * 14); bx = (xx * 5 + row * .5) % 1; by = (yy * 14) % 1
    mortar = np.maximum(ss(.06, .02, np.minimum(bx, 1 - bx)), ss(.14, .05, np.minimum(by, 1 - by)))
    tone = (np.sin(row * 12.9 + np.floor(xx * 5 + row * .5) * 78.2) * 437.5) % 1
    brick = np.dstack([.30 + .12 * tone, .15 + .06 * tone, .11 + .04 * tone]) * (.7 + .5 * f[..., None])
    c = brick * (1 - mortar[..., None]) + col((.36, .34, .31)) * mortar[..., None]
    lip = ss(.55, .4, m)
    c = c * (1 - .6 * lip[..., None])
    return c, a, -a + (1 - mortar) * .3 + f * .1, .9


def manhole():
    a = ss(.92, .9, rad)
    ang = np.arctan2(yy - .5, xx - .5)
    grid = np.maximum(ss(.3, .2, abs(((xx + yy) * 14) % 1 - .5)), ss(.3, .2, abs(((xx - yy) * 14) % 1 - .5))) * (rad < .72)
    rings = ss(.04, .02, abs(rad - .78)) + ss(.03, .015, abs(rad - .3))
    h = np.clip(grid * .6 + rings, 0, 1) * (rad < .86)
    f = fbm(C, 12, 4)
    c = col((.11, .105, .1)) * (.6 + .8 * h[..., None]) * (.7 + .6 * f[..., None])
    c = c + np.dstack([.08, .03, 0]) * ss(.55, .8, f)[..., None]
    c *= (1 - .8 * ss(.03, 0, abs(rad - .87)))[..., None]
    return c, a, ndimage.gaussian_filter(h, 1), .55


def drain():
    box = (abs(xx - .5) < .46) & (abs(yy - .5) < .3)
    inner = (abs(xx - .5) < .41) & (abs(yy - .5) < .25)
    bars = ((xx * 16) % 1 < .45) | (abs(yy - .5) < .02)
    f = fbm(C, 12, 4)
    metal = box & (~inner | bars)
    c = np.where(metal[..., None], col((.13, .12, .11)) * (.6 + .8 * f[..., None]), col((.005, .005, .005)))
    return c, box * 1.0, ndimage.gaussian_filter(metal * 1.0, 1.2), .6


def worn(m, k=.5):
    n = fbm(C, 8, 5, .6); f = fbm(C, 48, 2)
    return m * ss(k - .1, k + .1, n * .7 + f * .45)


def hazard():
    band = ((xx + yy) * 5) % 1 < .5
    box = (abs(yy - .5) < .16) & (abs(xx - .5) < .48)
    c = np.where(band[..., None], col((.75, .55, .06)), col((.04, .04, .04)))
    return c * (.8 + .3 * fbm(C, 16, 3))[..., None], worn(box * 1.0, .42) * .95, box * .1, .6


def text_mask(lines, sizes, y0=.5, gap=.04):
    im, d = canvas(); S = C * 2; tot = sum(sizes) + gap * (len(lines) - 1); y = (y0 - tot / 2) * S
    for t, s in zip(lines, sizes):
        f = font(int(s * S)); w = d.textlength(t, font=f)
        if w > S * .9: f = font(int(s * S * S * .9 / w)); w = d.textlength(t, font=f)
        d.text(((S - w) / 2, y), t, font=f, fill=255); y += (s + gap) * S
    return arr(im)


def stencil(lines, sizes, tint=(.8, .78, .7)):
    m = text_mask(lines, sizes)
    m = m * (abs(((yy * 9) % 1) - .5) > .03)
    return col(tint), worn(m, .4) * .9, m * .05, .7


def arrow():
    im, d = canvas(); S = C * 2
    d.polygon([(S * .5, S * .08), (S * .82, S * .45), (S * .6, S * .45), (S * .6, S * .92), (S * .4, S * .92), (S * .4, S * .45), (S * .18, S * .45)], fill=255)
    m = arr(im); return col((.8, .78, .7)), worn(m, .45) * .9, m * .05, .7


def poster(seed, bg, fg, head, sub):
    r = random.Random(seed); S = C * 2
    im = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(im)
    x0, x1, y0, y1 = S * .2, S * .8, S * .06, S * .94
    d.rectangle([x0 + 18, y0 + 18, x1 - 18, y1 - 18], outline=fg, width=6)
    y = y0 + 50
    for t in head:
        f = font(90); w = d.textlength(t, font=f)
        if w > x1 - x0 - 70: f = font(int(90 * (x1 - x0 - 70) / w)); w = d.textlength(t, font=f)
        d.text(((S - w) / 2, y), t, font=f, fill=fg); y += 100
    # an emblem: a cog
    cx, cy = S / 2, y + 110
    for i in range(10):
        a = i * math.pi / 5; d.line([(cx + math.cos(a) * 60, cy + math.sin(a) * 60), (cx + math.cos(a) * 95, cy + math.sin(a) * 95)], fill=fg, width=26)
    d.ellipse([cx - 75, cy - 75, cx + 75, cy + 75], fill=fg); d.ellipse([cx - 35, cy - 35, cx + 35, cy + 35], fill=bg)
    y = cy + 120
    f = font(34); w = d.textlength(sub, font=f); d.text(((S - w) / 2, y), sub, font=f, fill=fg); y += 60
    while y < y1 - 40: d.rectangle([x0 + 50, y, x1 - 50 - r.uniform(0, 90), y + 8], fill=fg); y += 22
    c = np.asarray(im.resize((C, C), Image.LANCZOS)) / 255
    n = fbm(C, 6, 5); f2 = fbm(C, 20, 3)
    c = c * (.75 + .3 * n[..., None]) * (.92 + .1 * f2[..., None])
    c = c * .8 + .08
    inside = (xx > .2) & (xx < .8) & (yy > .06) & (yy < .94)
    tear = ss(.62, .6, n + (np.hypot(xx - .8, yy - .94) < .35) * (.35 - np.hypot(xx - .8, yy - .94)) * 2.2 - .1)
    return c, inside * tear, f2 * .3 + n, .85


def notices():
    c = np.zeros((C, C, 3)); a = np.zeros((C, C)); h = np.zeros((C, C))
    for i in range(5):
        cx, cy, w, hh, t = R.uniform(.3, .7), R.uniform(.3, .7), R.uniform(.1, .14), R.uniform(.13, .17), R.uniform(-.25, .25)
        u = (xx - cx) * math.cos(t) + (yy - cy) * math.sin(t); v = -(xx - cx) * math.sin(t) + (yy - cy) * math.cos(t)
        m = (abs(u) < w) & (abs(v) < hh)
        tint = np.array(R.choice([(.85, .83, .76), (.85, .8, .6), (.72, .8, .84), (.86, .74, .7)]))
        lines = ((v * 60) % 1 < .35) & (abs(u) < w * .8) & (abs(v) < hh * .8) & (fbm(C, 32, 1) > .35)
        sh = ndimage.shift(m * 1.0, (4, 3), order=0)
        c = c * (1 - .4 * sh[..., None]); a = np.maximum(a, sh * .4)
        c[m] = tint; c[m & lines] = tint * .35; a[m] = 1; h[m] = .2 + i * .1
    return c, a, h, .9


def litter():
    """Scraps of paper and leaves."""
    c = np.zeros((C, C, 3)); a = np.zeros((C, C))
    for i in range(26):
        t = R.uniform(0, 6.3); q = R.uniform(0, .36) ** 1; cx, cy = .5 + math.cos(t) * q, .5 + math.sin(t) * q
        w, hh, t = R.uniform(.015, .05), R.uniform(.01, .04), R.uniform(0, 3)
        u = (xx - cx) * math.cos(t) + (yy - cy) * math.sin(t); v = -(xx - cx) * math.sin(t) + (yy - cy) * math.cos(t)
        m = (abs(u) < w) & (abs(v) < hh) if i % 2 else (u / w) ** 2 + (v / hh) ** 2 < 1
        c[m] = np.array(R.choice([(.7, .68, .62), (.55, .5, .42), (.4, .3, .2), (.6, .58, .55)])) * R.uniform(.6, 1); a[m] = 1
    return c, a, a * .3, .9


def leaves():
    c = np.zeros((C, C, 3)); a = np.zeros((C, C)); h = np.zeros((C, C))
    for i in range(90):
        t = R.uniform(0, 6.3); q = .42 * math.sqrt(R.random()); cx, cy = .5 + math.cos(t) * q, .5 + math.sin(t) * q
        w, t = R.uniform(.02, .04), R.uniform(0, 3)
        u = (xx - cx) * math.cos(t) + (yy - cy) * math.sin(t); v = -(xx - cx) * math.sin(t) + (yy - cy) * math.cos(t)
        e = (u / w) ** 2 + (v / (w * .55)) ** 2; m = e < 1
        c[m] = np.array(R.choice([(.45, .25, .08), (.5, .35, .1), (.3, .2, .1), (.35, .33, .12)])) * R.uniform(.6, 1.1); a[m] = 1; h[m] = 1 - e[m]
    return c, a, h, .8


def holes():
    """Pocks left by gunfire."""
    a = np.zeros((C, C)); h = np.zeros((C, C)); c = col((.3, .28, .26)); f = fbm(C, 32, 3)
    for _ in range(9):
        cx, cy, s = R.uniform(.2, .8), R.uniform(.25, .75), R.uniform(.025, .05)
        d = np.hypot(xx - cx, yy - cy) / s + (f - .5) * .8
        chip = ss(1.6, 1.2, d); core = ss(.6, .4, d)
        a = np.maximum(a, np.maximum(chip * .8, ss(3, 1, d) * .25)); h -= chip * .5 + core
        c = c * (1 - core[..., None] * .95)
    c = np.where((a < .3)[..., None], col((.05, .05, .05)), c)
    return c, a, ndimage.gaussian_filter(h, 1), .95


def tag(seed, tint):
    r = random.Random(seed); im, d = canvas(); S = C * 2
    pts = []
    for g in range(4):  # four scrawled glyphs
        x0 = S * (.12 + g * .19); q = [(x0 + S * r.uniform(0, .17), S * r.uniform(.32, .66)) for _ in range(5)]
        d.line(q, fill=255, width=22, joint='curve'); pts += q
    d.line([(S * .12, S * .72), (S * .86, S * .68)], fill=255, width=14)
    for p in pts[1::4]: d.line([p, (p[0], p[1] + r.uniform(30, 120))], fill=200, width=6)
    m = arr(im, 1.2); spray = arr(im, 8)
    return col(tint), np.clip(worn(m, .35) * .85 + spray * .2, 0, 1) * edge, m * .03, .6


def scuffs():
    im, d = canvas(); S = C * 2
    for _ in range(40):
        x, y, L = R.uniform(.1, .7) * S, R.uniform(.3, .7) * S, R.uniform(.05, .25) * S
        d.arc([x, y, x + L * 2, y + L], 200, 200 + R.uniform(30, 90), fill=R.randint(80, 255), width=R.randint(3, 12))
    m = arr(im, 1) * (.5 + fbm(C, 32, 2))
    return col((.03, .03, .03)), np.clip(m * .7, 0, 1) * edge, np.zeros((C, C)), .6


def tyre():
    m = (ss(.1, .07, abs(xx - .28)) + ss(.1, .07, abs(xx - .72))) * (.6 + .4 * (((yy * 30 + abs(xx - .5) * 8) % 1) < .6))
    return col((.02, .02, .02)), m * ss(0, .3, yy) * ss(1, .7, yy) * (.4 + .6 * fbm(C, 6, 3)) * .7, np.zeros((C, C)), .7


def patch():
    """A square of newer tarmac."""
    f = fbm(C, 64, 2, .8); n = fbm(C, 6, 3)
    e = np.maximum(abs(xx - .5) / .42, abs(yy - .5) / .32) + (n - .5) * .08
    a = ss(1, .97, e); seam = ss(.06, 0, abs(e - .97))
    return col((.07, .07, .075)) * (.6 + .8 * f[..., None]) * (1 - .6 * seam[..., None]), a * .85, f * .3 + a, .8


def vent():
    box = (abs(xx - .5) < .4) & (abs(yy - .5) < .28); inner = (abs(xx - .5) < .35) & (abs(yy - .5) < .23)
    sl = (yy * 18) % 1
    f = fbm(C, 10, 4)
    c = col((.42, .42, .4)) * (.8 + .3 * f[..., None])
    c = np.where(inner[..., None], c * (.15 + .9 * sl[..., None]), c)
    return c, box * 1.0, np.where(inner, sl, 1.2), .5


def damp():
    n = fbm(C, 4, 6); r = rad + (n - .5) * .9
    rings = sum(ss(.05, 0, abs(r - q)) * w for q, w in ((.7, .7), (.55, .4), (.4, .3)))
    a = np.clip(ss(.75, .6, r) * .25 + rings, 0, 1) * disc
    return col((.32, .24, .14)), a * .7, np.zeros((C, C)), .9


DECALS = [
    ('crack', lambda: crack(1)), ('crack2', lambda: crack(7, 12, 4)), ('craze', lambda: craze(3)), ('leak', lambda: leak((.08, .07, .06), 5)),
    ('rustleak', lambda: leak((.32, .13, .04), 50)), ('stain', lambda: stain((.1, .08, .06), .5)), ('oil', oil), ('scorch', scorch),
    ('moss', moss), ('grime', grime), ('contact', contact), ('spall', spall),
    ('manhole', manhole), ('drain', drain), ('hazard', hazard), ('arrow', arrow),
    ('keepclear', lambda: stencil(['KEEP', 'CLEAR'], [.2, .2], (.8, .62, .1))), ('bay', lambda: stencil(['BAY 07'], [.22])),
    ('noservice', lambda: stencil(['NO', 'SERVICE'], [.2, .2], (.7, .12, .08))), ('poster', lambda: poster(1, (150, 40, 30), (235, 220, 190), ['SERVICE', 'IS JOY'], 'REPORT FOR DUTY')),
    ('poster2', lambda: poster(2, (40, 70, 90), (230, 225, 210), ['QUEUE', 'HERE'], 'CENTRAL SERVICES')), ('notices', notices), ('litter', litter), ('leaves', leaves),
    ('holes', holes), ('tag', lambda: tag(4, (.5, .12, .1))), ('tag2', lambda: tag(9, (.12, .12, .13))), ('scuffs', scuffs),
    ('tyre', tyre), ('patch', patch), ('vent', vent), ('damp', damp),
]
COLS, ROWS = 8, 4


def decals():
    A = np.zeros((ROWS * C, COLS * C, 4)); Nm = np.zeros((ROWS * C, COLS * C, 3))
    for i, (name, fn) in enumerate(DECALS):
        c, a, h, r = fn(); a = np.clip(a, 0, 1).astype(float); c = np.clip(c, 0, 1)
        a[:3] = a[-3:] = 0; a[:, :3] = a[:, -3:] = 0
        # bleed colour outward so mips keep clean edges
        wsum = ndimage.gaussian_filter(a, 6) + 1e-4
        fill = np.dstack([ndimage.gaussian_filter(c[..., k] * a, 6) / wsum for k in range(3)])
        mean = (c * a[..., None]).sum((0, 1)) / max(a.sum(), 1)
        fill = np.where((wsum > .01)[..., None], fill, mean)
        c = np.where((a > .05)[..., None], c, fill)
        n = nrm(np.asarray(h, float) * np.ones((C, C)), 2.5, False)
        y, x = (i // COLS) * C, (i % COLS) * C
        A[y:y + C, x:x + C] = np.dstack([c, a]); Nm[y:y + C, x:x + C] = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.full((C, C), r)])
        print('decal', name, flush=True)
    Image.fromarray(u8(A), 'RGBA').save(OUT + '/decals.webp', quality=85, alpha_quality=90, method=5)
    Image.fromarray(u8(Nm)).resize((COLS * C // 2, ROWS * C // 2), Image.LANCZOS).save(OUT + '/decals_n.webp', quality=85, method=5)


if __name__ == '__main__':
    import sys
    w = sys.argv[1:] or ['wear', 'decals']
    if 'wear' in w: wear()
    if 'decals' in w: decals()
