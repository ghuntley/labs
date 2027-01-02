"""Paints the decal atlas. decals.webp: colour and coverage. decals_n.webp: normal x, y and roughness.
decals_h.webp: height, occlusion and metalness. python build_decals.py [preview.jpg]"""
import sys, math, random
from texlib import *
from PIL import ImageFilter

N = 384; K = 2; M = N * K; COLS = 6
xx, yy = grid(N)
rad = np.hypot(xx - .5, yy - .5) * 2
edge = np.clip((1 - np.maximum(abs(xx - .5), abs(yy - .5)) * 2) * 14, 0, 1)
G = lambda a, s: ndimage.gaussian_filter(a, s)


def nz(f, seed, o=5, fy=None): return noise(N, f, seed, o, fy)
def fill(h, var=None, k=.2):
    c = np.ones((N, N, 3), np.float32) * C(h)
    return c if var is None else c * (1 + (var[..., None] - .5) * 2 * k)
def full(v): return np.full((N, N), v, np.float32)
def canvas(mode='L', bg=0): im = Image.new(mode, (M, M), bg); return im, ImageDraw.Draw(im)
def arr(im): return np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
def D(c, a, h=None, r=.8, m=0.):
    f = lambda v: full(v) if np.isscalar(v) else v
    return c, a, f(.5 if h is None else h), f(r), f(m)


def crack(seed, n=3, main=None):
    r = random.Random(seed); im, d = canvas()
    def walk(x, y, a, w, L, depth=0):
        a0 = a
        for i in range(L):
            a += r.gauss(0, .35) + (a0 - a) * .25; s = r.uniform(10, 20); nx, ny = x + math.cos(a) * s, y + math.sin(a) * s
            ww = max(1.5, w * (1 - i / L)); d.line([(x, y), (nx, ny)], fill=255, width=int(ww + .5)); d.ellipse([nx - ww / 2, ny - ww / 2, nx + ww / 2, ny + ww / 2], fill=255); x, y = nx, ny
            if depth < 2 and r.random() < .1: walk(x, y, a + r.choice((-1, 1)) * r.uniform(.5, 1.1), ww * .7, max(4, L // 2), depth + 1)
    if main is not None:
        walk(N, N, main, 9, 22); walk(N, N, main + 3.14, 9, 22)
    else:
        for i in range(n): walk(N, N, i * 6.28 / n + r.uniform(0, 1), 7, 20)
    m = arr(im) * edge; halo = G(m, 4)
    return D(fill('#15120f'), np.clip(m * .95 + halo * .6, 0, 1), .5 - m * .5 - halo * .3, .95)


def stain(seed, col='#4a3a26', amt=.6):
    n = nz(4, seed); f = (1 - rad) * 1.3 + (n - .5) * 1.1
    m = ss(.25, .9, f); rim = sum(np.exp(-((f - t) / .035) ** 2) * w for t, w in ((.35, .7), (.55, .4), (.8, .3)))
    return D(fill(col, n, .3), np.clip(m * amt * (.5 + .6 * nz(12, seed + 1)) + rim * amt * .6, 0, 1), .5, .8 + (n - .5) * .2)


def leak(seed, flip=False):
    a = load('Leaking004', 'alpha', 1024)[..., 0]
    o = (seed * 211) % 600; a = np.asarray(u8(a[:700, o:o + 420]).resize((N, N), Image.LANCZOS), np.float32) / 255
    if flip: a = a[:, ::-1]
    r = np.random.default_rng(seed); c1 = ndimage.gaussian_filter1d(r.random(N), 5); c1 = (c1 - c1.min()) / np.ptp(c1)
    fine = span(ndimage.gaussian_filter(r.random((N, N)), (40, 2)))
    c2 = ndimage.gaussian_filter1d(r.random(N), 25); c2 = (c2 - c2.min()) / np.ptp(c2)
    env = np.clip(1 - np.abs(xx - .5) / (.22 + .26 * c2[None]), 0, 1)
    side = ss(0, .6, env)
    reach = (.25 + .7 * c1[None]) * (.4 + .6 * side)
    m = np.maximum(a * ss(1, .5, yy / np.maximum(reach, .05) * .8), ss(0, .6, 1 - yy / reach) * fine * .7) * side * ss(.02, .12, yy + (c1[None] - .5) * .05)
    return D(fill('#2a241a', fine, .3), np.clip(m * .85, 0, 1), .5 + (fine - .5) * .1, .75 - m * .35)


def soot(seed, plume=True):
    n = nz(5, seed, 6)
    if plume:
        w = .12 + .32 * (1 - yy); f = 1 - abs(xx - .5 + (n - .5) * .1) / w + (n - .5) * .7
        m = ss(-.2, 1.1, f) * ss(0, .7, yy) * ss(.98, .75, yy + (n - .5) * .2)
    else: m = ss(0, 1, (1 - rad) * 1.4 + (n - .5) * .9)
    return D(fill('#0e0d0c'), m * .88, .5, .97)


def grime(seed):
    n = nz(4, seed, 6); g = nz(40, seed + 3, 2); s = span(load('SurfaceImperfections015', 'alpha', N)[..., 0])
    f = (1 - rad) * 1.3 + (n - .5) * 1.2
    m = ss(.2, 1, f) * (.4 + .6 * s) * (.7 + .5 * g)
    return D(fill('#2c261c', g, .3), np.clip(m * .8, 0, 1), .5 + m * .1 * g, .9)


def scuff(seed):
    r = random.Random(seed); im, d = canvas()
    for _ in range(60):
        x, y = r.gauss(N, 130), r.gauss(N, 70); L = r.uniform(30, 180); a = r.gauss(0, .2)
        pts = [(x + math.cos(a) * L * t, y + math.sin(a) * L * t + math.sin(t * 3) * 8) for t in np.linspace(0, 1, 8)]
        d.line(pts, fill=r.randrange(60, 220), width=r.randrange(2, 10))
    m = G(arr(im), 1) * ss(1, .5, rad) * (.5 + nz(30, seed, 2))
    return D(fill('#1e1b18'), np.clip(m * .7, 0, 1), .5 - m * .1, .6)


def aged_paper(c, seed, box=(.14, .04, .86, .96), tear=.05):
    n = nz(6, seed); g = nz(30, seed + 1, 2); f = nz(3, seed + 2, 3)
    c = c * (.7 + .32 * n[..., None]) * np.array([1, .95, .84], np.float32) * .92
    crease = np.exp(-((yy - .5 + (f - .5) * .03) / .006) ** 2) + np.exp(-((xx - .5) / .005) ** 2) * .6
    c = c * (1 - .15 * crease[..., None])
    b = np.minimum(np.minimum(xx - box[0], box[2] - xx), np.minimum(yy - box[1], box[3] - yy))
    corner = np.hypot(xx - box[2], yy - box[3])
    m = ss(0, .008, b + (g - .5) * .03 - ss(.68, .85, n) * tear - ss(.16, 0, corner + (g - .5) * .06) * .2)
    return D(c, m, .6 + (n - .5) * .3 + (f - .5) * .3 - crease * .1, .82)


def ctext(d, y, t, f, sz, fill_, maxw=480, x=M / 2):
    maxw = min(maxw, 450); F = font(f, sz); w = d.textlength(t, font=F)
    while w > maxw: sz *= .95; F = font(f, sz); w = d.textlength(t, font=F)
    d.text((x - w / 2, y), t, fill=fill_, font=F); return y + F.size * 1.25


def poster(i):
    if i == 0:  # picture house
        bg, fg, ac = '#d9cba6', '#1c1a18', '#8e2a20'
        im, d = canvas('RGB', bg); d.rectangle([125, 50, 643, 718], outline=fg, width=8); d.rectangle([140, 65, 628, 703], outline=fg, width=2)
        y = ctext(d, 85, 'NOW SHOWING', 'cond', 70, ac, 440)
        d.rectangle([170, 175, 598, 400], fill=fg)
        for k in range(14):
            a = math.pi + k * math.pi / 13; d.line([(384, 400), (384 + math.cos(a) * 200, 400 + math.sin(a) * 210)], fill=bg, width=5)
        d.pieslice([314, 330, 454, 470], 180, 360, fill=ac)
        y = ctext(d, 410, 'THE LONG', 'deco', 72, fg, 440); y = ctext(d, y - 14, 'NIGHT', 'deco', 100, ac, 440)
        ctext(d, 648, 'LATE SHOW NIGHTLY', 'cond', 40, fg, 400)
    elif i == 1:  # boxing
        bg, fg, ac = '#c9a24a', '#1a1612', '#7a1e16'
        im, d = canvas('RGB', bg)
        y = ctext(d, 60, 'TONIGHT', 'slab', 90, ac, 500); y = ctext(d, y, 'BOXING', 'slab', 120, fg, 500)
        y = ctext(d, y, 'TEN ROUNDS', 'cond', 64, fg, 460); d.rectangle([140, y + 5, 628, y + 15], fill=ac)
        y = ctext(d, y + 30, 'KID MORAN', 'cond', 76, fg, 460); y = ctext(d, y - 10, 'versus', 'serif', 40, ac); y = ctext(d, y, 'DUTCH KELLER', 'cond', 76, fg, 480)
        ctext(d, 660, 'ADMISSION 50c', 'serif', 44, fg, 440)
    elif i == 2:  # notice
        bg, fg = '#d6d0c0', '#22201e'
        im, d = canvas('RGB', bg); d.rectangle([130, 55, 638, 713], outline=fg, width=5)
        y = ctext(d, 80, 'NOTICE', 'serif', 120, fg, 440); y = ctext(d, y, 'TO ALL RESIDENTS', 'serif', 44, fg, 420)
        r = random.Random(3); y += 20
        while y < 600: d.rectangle([165, y, 600 - r.randrange(0, 90), y + 9], fill='#4a4640'); y += 26
        ctext(d, 630, 'BY ORDER', 'serif', 50, fg)
    else:  # dance
        bg, fg, ac = '#23343a', '#e2d2a8', '#c8963a'
        im, d = canvas('RGB', bg)
        for k in range(6): d.ellipse([384 - 150 + k * 24, 345 - 150 + k * 24, 534 - k * 24, 495 - k * 24], outline=ac if k % 2 else fg, width=9)
        d.rectangle([110, 500, 658, 740], fill=bg)
        ctext(d, 55, 'DANCING', 'deco', 110, fg, 500); y = ctext(d, 510, 'EVERY NIGHT', 'cond', 90, ac, 460); ctext(d, y, 'ORCHESTRA  -  SUPPER', 'cond', 50, fg, 440)
    return aged_paper(arr(im), 30 + i)


def newsprint(seed, w=520, h=680, head='CITY SLEEPS'):
    r = random.Random(seed); im = Image.new('RGB', (w, h), '#cfc8b4'); d = ImageDraw.Draw(im); ink = '#2a2826'
    ctext(d, 18, 'The Evening Courier', 'serif', 56, ink, w - 40, w / 2); d.rectangle([20, 92, w - 20, 96], fill=ink)
    ctext(d, 104, head, 'slab', 70, ink, w - 40, w / 2)
    cw = (w - 40) / 4
    for c in range(4):
        x0 = 20 + c * cw; y = 210
        if c in (1, 2) and seed % 2 or c == 0 and not seed % 2:
            d.rectangle([x0 + 4, y, x0 + cw - 6, y + 150], fill='#6a665e'); d.ellipse([x0 + 30, y + 30, x0 + 90, y + 100], fill='#3a3834'); d.rectangle([x0 + 20, y + 100, x0 + 100, y + 150], fill='#3a3834'); y += 165
        while y < h - 30:
            if r.random() < .06: d.rectangle([x0 + 4, y, x0 + cw - 10, y + 16], fill=ink); y += 26; continue
            d.rectangle([x0 + 4, y, x0 + cw - 8 - (r.randrange(50) if r.random() < .15 else 0), y + 4], fill='#77736a'); y += 10
    return im


def sheet_on(im, d_unused, page, cx, cy, ang, sc=1.):
    p = page.convert('RGBA'); p = p.resize((int(p.width * sc), int(p.height * sc)), Image.LANCZOS).rotate(ang, expand=True, resample=Image.BICUBIC)
    im.alpha_composite(p, (int(cx - p.width / 2), int(cy - p.height / 2)))


def from_rgba(im, seed, rough=.85, lift=.2):
    a = arr(im); n = nz(8, seed); c = a[..., :3] * (.78 + .25 * n[..., None])
    return D(c, a[..., 3], .5 + G(a[..., 3], 2) * lift + (n - .5) * .3 * a[..., 3], rough)


def newspaper(seed):
    im, _ = canvas('RGBA', (0, 0, 0, 0))
    sheet_on(im, None, newsprint(seed + 1, head='NO WAY OUT?' if seed % 2 else 'MISSING AGAIN'), N + 30, N + 20, 18, .85)
    sheet_on(im, None, newsprint(seed, head=['FOG OVER RIVER', 'POLICE BAFFLED'][seed % 2]), N - 20, N, -8, .9)
    return from_rgba(im, seed)


def papers(seed):
    r = random.Random(seed); im, _ = canvas('RGBA', (0, 0, 0, 0))
    for k in range(9):
        p = Image.new('RGB', (170, 220), r.choice(['#d8d2c0', '#cfc6aa', '#d8cca0', '#c8c8c0'])); d = ImageDraw.Draw(p)
        for y in range(24, 200, 12):
            if r.random() < .85: d.rectangle([18, y, 150 - r.randrange(60), y + 4], fill='#55524c')
        a = r.uniform(0, 6.3); q = r.uniform(0, 210)
        sheet_on(im, None, p, N + math.cos(a) * q, N + math.sin(a) * q, r.uniform(0, 360), r.uniform(.8, 1.1))
    return from_rgba(im, seed, .85, .15)


def puddle(seed):
    n = nz(3, seed, 5); g = nz(16, seed + 1, 3)
    f = (1 - np.hypot((xx - .5) * 2, (yy - .5) * 2.6)) * 1.4 + (n - .5) * 1.1 + (g - .5) * .15
    pool = ss(.42, .47, f); damp = ss(.1, .42, f)
    return D(fill('#0c0c0c'), np.maximum(pool * .92, damp * .45), .5 - pool * .05, mix(full(.45), full(.04), pool))


def oil(seed):
    n = nz(4, seed); g = nz(20, seed + 2, 3); f = (1 - rad) * 1.3 + (n - .5) * 1.2
    m = ss(.3, .7, f + (g - .5) * .3)
    r = random.Random(seed); im, d = canvas()
    for _ in range(25):
        a = r.uniform(0, 6.3); q = r.uniform(150, 330); s = r.uniform(4, 16); x, y = N + math.cos(a) * q, N + math.sin(a) * q; d.ellipse([x - s, y - s, x + s, y + s], fill=255)
    m = np.maximum(m, arr(im))
    hue = nz(6, seed + 5) * 12
    sheen = np.stack([np.sin(hue), np.sin(hue + 2), np.sin(hue + 4)], -1) * .5 + .5
    c = fill('#0e0d0d') + sheen * .018 * ss(.5, .9, f)[..., None]
    return D(c, G(m, 1.5) * .8, .5, .3 + .3 * g)


def manhole():
    c = load('ManholeCover006', 'diff', N); a = gray('ManholeCover006', 'alpha', N); h = span(gray('ManholeCover006', 'disp', N))
    a = ss(.5, .9, a) * ss(.97, .93, rad)
    return D(c * 1.1, a, .3 + .5 * h, .45 + .4 * gray('ManholeCover006', 'rough', N), .4 + .5 * gray('ManholeCover006', 'metal', N))


def spiral_pts(cx, cy, R, turns, r, wob=.03, ph=0, n=400):
    t = np.linspace(0, 1, n); a = ph + t * turns * 6.2832
    rr = R * (.04 + .96 * t) * (1 + wob * np.sin(a * 1.3 + r.uniform(0, 6)) + wob * .5 * np.sin(a * 3.1))
    return np.stack([cx + np.cos(a) * rr, cy + np.sin(a) * rr * .96], 1)


def stroke(d, pts, w0, w1, val=255):
    n = len(pts)
    for i in range(n - 1):
        w = w0 + (w1 - w0) * i / n; x, y = pts[i]
        d.line([tuple(pts[i]), tuple(pts[i + 1])], fill=val, width=max(1, int(w))); d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=val)


def spiral(seed, kind):
    r = random.Random(seed); im, d = canvas(); g = nz(60, seed, 2)
    if kind == 0:  # scratched into the wall, gone over many times
        for k in range(4): stroke(d, spiral_pts(N + r.uniform(-8, 8), N + r.uniform(-8, 8), 330, 5.5, r, .04, .3 * k), 7, 4, 200)
        m = arr(im) * (.55 + .6 * g)
        return D(fill('#b8ae98', g, .2), np.clip(m, 0, 1) * .85, .5 - m * .5, .95)
    if kind == 1:  # charcoal
        for k in range(3): stroke(d, spiral_pts(N + r.uniform(-6, 6), N, 320 - k * 10, 4.5, r, .05, k * .2), 16, 8, 230)
        m = G(arr(im), .8) * (.5 + .7 * g)
        return D(fill('#141210'), np.clip(m, 0, 1) * .9, .5, .9)
    # carved, exact: the mark of the Strangers
    stroke(d, spiral_pts(N, N, 300, 6, r, 0), 14, 14)
    d.ellipse([N - 345, N - 345, N + 345, N + 345], outline=255, width=12)
    for k in range(24):
        a = k * 6.2832 / 24; d.line([(N + math.cos(a) * 318, N + math.sin(a) * 318), (N + math.cos(a) * 340, N + math.sin(a) * 340)], fill=255, width=6)
    m = arr(im)
    return D(fill('#100e0c'), np.clip(m * .9 + G(m, 3) * .5, 0, 1), .6 - G(m, 1.2) * .6, .9)


def scrawl(seed, lines):
    r = random.Random(seed); im, d = canvas(); g = nz(70, seed, 2)
    y = 70
    for t, sz in lines:
        F = font('hand', sz); w = d.textlength(t, font=F)
        while w > 580: sz *= .95; F = font('hand', sz); w = d.textlength(t, font=F)
        layer = Image.new('L', (M, int(F.size * 2.2)), 0); ld = ImageDraw.Draw(layer)
        for k in range(2): ld.text(((M - w) / 2 + k * 3, 10 + k * 2), t, fill=230, font=F)
        layer = layer.rotate(r.uniform(-6, 6), resample=Image.BICUBIC)
        im.paste(255, (r.randrange(-10, 10), int(y)), layer); y += F.size * 1.5
    for _ in range(3):
        stroke(d, spiral_pts(r.uniform(120, 650), r.uniform(min(max(y + 40, 500), 640), 670), r.uniform(40, 70), 4, r, .06), 6, 4, 220)
    for _ in range(14):  # tally marks
        x0 = r.uniform(60, 680); y0 = r.uniform(min(y + 20, 640), 700); d.line([(x0, y0), (x0 + r.uniform(-6, 6), y0 + 40)], fill=200, width=5)
    m = arr(im) * (.55 + .7 * g)
    return D(fill('#16130f'), np.clip(m, 0, 1) * .9, .5, .9)


def blood(seed):
    """A restrained, dried stain."""
    r = random.Random(seed); n = nz(5, seed); g = nz(24, seed + 1, 3)
    f = (1 - rad * 1.5) * 1.4 + (n - .5) * 1.0 + (g - .5) * .2
    m = ss(.45, .52, f); im, d = canvas()
    for _ in range(40):
        a = r.uniform(0, 6.3); q = r.uniform(140, 320); s = r.uniform(2, 9) * (1.3 - q / 330); x, y = N + math.cos(a) * q, N + math.sin(a) * q; d.ellipse([x - s, y - s, x + s, y + s], fill=255)
    m = np.maximum(m, arr(im)); rim = np.clip(m - G(m, 6), 0, 1) * 2
    c = mix(fill('#3a0c0a', n, .3), C('#220807'), np.clip(rim, 0, 1))
    return D(c, m * .88, .5 + G(m, 2) * .15, .35 + .3 * np.clip(rim, 0, 1))


def smear(seed):
    r = random.Random(seed); im, d = canvas()
    for k in range(4):
        for j in range(10):
            o = k * 46 + j * 3.5 + r.uniform(-2, 2); L = r.uniform(.5, 1)
            pts = [(110 + t * 540 * L, 250 + o + 120 * t * t + 10 * math.sin(t * 5 + k)) for t in np.linspace(0, 1, 30)]
            stroke(d, pts, 7, 2, r.randrange(90, 230))
    d.ellipse([90, 250, 220, 440], fill=150)
    m = G(arr(im), 2.5) * (.4 + 1.0 * nz(14, seed, 4))
    return D(fill('#2e1a14'), np.clip(m, 0, 1) * .75, .5, .6)


def shoe(d, x, y, a, s, left):
    def P(u, v):
        v = -v if left else v
        return (x + (u * math.cos(a) - v * math.sin(a)) * s, y + (u * math.sin(a) + v * math.cos(a)) * s)
    t = np.linspace(0, 6.283, 30)
    d.polygon([P(.35 + .62 * math.cos(q), .3 * math.sin(q) * (1 + .15 * math.cos(q)) + .04) for q in t], fill=255)
    d.polygon([P(-.62 + .3 * math.cos(q), .24 * math.sin(q)) for q in t], fill=255)


def footprints(seed):
    r = random.Random(seed); im, d = canvas()
    for k in range(4):
        y = 650 - k * 175; x = N + (60 if k % 2 else -60)
        shoe(d, x, y, -1.5708 + (.12 if k % 2 else -.12), 105, k % 2 == 0)
    g = nz(40, seed, 3); tread = .75 + .25 * (np.sin(yy * 300) > 0)
    m = G(arr(im), 1) * (.6 + .6 * g) * tread * (.6 + .4 * yy)
    return D(fill('#2a2218', g, .3), np.clip(m, 0, 1) * .7, .5 - m * .1, .7)


def leaves(seed):
    a = load('ScatteredLeaves001', 'diff', 768); al = gray('ScatteredLeaves001', 'alpha', 768); h = gray('ScatteredLeaves001', 'disp', 768)
    o = (seed * 97) % 300
    cut = lambda q: rs(q[o:o + 330, o:o + 330], N)
    a, al, h = cut(a), cut(al), cut(h)
    keep = ss(.15, .5, (1 - rad) + (nz(5, seed) - .5) * .8 - (nz(14, seed + 4, 2) - .3) * .9)
    a = mix(a, np.repeat(lum(a)[..., None], 3, -1), .3) * .8
    return D(a, al * ss(.3, .5, keep), .5 + .3 * h * al, .7)


def chalk(seed):
    r = random.Random(seed); im, d = canvas()
    def ln(p, q, w=9):
        pts = [(p[0] + (q[0] - p[0]) * t + r.uniform(-2, 2), p[1] + (q[1] - p[1]) * t + r.uniform(-2, 2)) for t in np.linspace(0, 1, 12)]; d.line(pts, fill=255, width=w)
    if seed == 0:  # hopscotch
        cells_ = [(0, 0), (0, 1), (-.5, 2), (.5, 2), (0, 3), (-.5, 4), (.5, 4)]; s = 125
        for i, (cx, cy) in enumerate(cells_):
            x0, y0 = N + cx * s - s / 2, 690 - (cy + 1) * s
            for p, q in (((0, 0), (1, 0)), ((1, 0), (1, 1)), ((1, 1), (0, 1)), ((0, 1), (0, 0))): ln((x0 + p[0] * s, y0 + p[1] * s), (x0 + q[0] * s, y0 + q[1] * s))
            d.text((x0 + 45, y0 + 25), str(i + 1), fill=255, font=font('hand2', 70))
    else:  # survey marks and an arrow
        stroke(d, [(N + 150 * math.cos(t), N + 140 * math.sin(t)) for t in np.linspace(0, 6.6, 60)], 10, 8)
        ln((N - 90, N - 90), (N + 90, N + 90)); ln((N + 90, N - 90), (N - 90, N + 90))
        ln((120, 640), (600, 620)); ln((600, 620), (540, 580)); ln((600, 620), (545, 670))
        d.text((250, 90), 'No. 614', fill=255, font=font('hand2', 110))
    g = span(G(np.random.default_rng(seed).random((N, N)), .7)); m = arr(im) * ss(.2, .7, g * .7 + nz(30, seed, 2) * .5)
    return D(fill('#d8d4c8'), np.clip(m, 0, 1) * .8, .5 + m * .05, .95)


CELLS = [
    ('crack', lambda: crack(1)), ('crack', lambda: crack(5, main=1.2)), ('crack', lambda: crack(9, 5)),
    ('stain', lambda: stain(3)), ('stain', lambda: stain(21, '#3a3424', .55)),
    ('leak', lambda: leak(1)), ('leak', lambda: leak(2, True)),
    ('soot', lambda: soot(7)), ('soot', lambda: soot(8, False)),
    ('grime', lambda: grime(6)), ('grime', lambda: grime(16)),
    ('scuff', lambda: scuff(12)),
    ('poster', lambda: poster(0)), ('poster', lambda: poster(1)), ('poster', lambda: poster(2)), ('poster', lambda: poster(3)),
    ('newspaper', lambda: newspaper(1)), ('newspaper', lambda: newspaper(2)),
    ('puddle', lambda: puddle(4)), ('puddle', lambda: puddle(11)),
    ('oil', lambda: oil(9)), ('manhole', manhole),
    ('spiral', lambda: spiral(1, 0)), ('spiral', lambda: spiral(2, 1)), ('spiral', lambda: spiral(3, 2)),
    ('scrawl', lambda: scrawl(1, [('NO WAY OUT', 110), ('they are watching', 70), ('remember', 90)])),
    ('scrawl', lambda: scrawl(2, [('WHO AM I', 120), ('12:00  12:00', 80), ('where is the day', 70)])),
    ('blood', lambda: blood(5)), ('smear', lambda: smear(6)), ('footprints', lambda: footprints(7)),
    ('leaves', lambda: leaves(1)), ('leaves', lambda: leaves(2)),
    ('papers', lambda: papers(3)), ('papers', lambda: papers(4)),
    ('chalk', lambda: chalk(0)), ('chalk', lambda: chalk(1)),
]

if __name__ == '__main__':
    rows = math.ceil(len(CELLS) / COLS)
    A = np.zeros((N * rows, N * COLS, 4), np.float32); B = np.zeros((N * rows, N * COLS, 3), np.float32); H = np.zeros_like(B)
    index = {}
    for i, (name, fn) in enumerate(CELLS):
        c, m, h, r, mt = fn(); index.setdefault(name, []).append(i)
        m = np.clip(m, 0, 1) * edge; sl = np.s_[(i // COLS) * N:(i // COLS + 1) * N, (i % COLS) * N:(i % COLS + 1) * N]
        solid = m > .1
        if solid.any():
            ix = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True); c = c[ix[0], ix[1]]
        hh = G(h, .7); nx, ny = -ndimage.sobel(hh, 1) * 1.5, ndimage.sobel(hh, 0) * 1.5
        nn = np.dstack([nx, ny, np.ones_like(nx)]); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
        ao = np.clip(1 - np.maximum(G(h, 5) - h, 0) * 3, .3, 1)
        A[sl] = np.dstack([np.clip(c, 0, 1), m]); B[sl] = np.dstack([nn[..., :2] * .5 + .5, np.clip(r, .04, 1)]); H[sl] = np.dstack([np.clip(h, 0, 1), ao, np.clip(mt, 0, 1)])
    save(A, f'{OUT}/tex/decals.webp', 78, alpha_quality=80, exact=True)
    half = lambda q: np.asarray(u8(q).resize((q.shape[1] * 2 // 3, q.shape[0] * 2 // 3), Image.LANCZOS), np.float32) / 255
    save(half(B), f'{OUT}/tex/decals_n.webp', 80); save(half(H), f'{OUT}/tex/decals_h.webp', 75)
    meta = read_meta(); meta['decals'] = dict(cols=COLS, rows=rows, cells=index); write_meta(meta)
    if len(sys.argv) > 1:
        bg = Image.new('RGBA', (N * COLS, N * rows), (120, 112, 100, 255)); bg.alpha_composite(u8(A)); bg.convert('RGB').save(sys.argv[1], quality=85)
