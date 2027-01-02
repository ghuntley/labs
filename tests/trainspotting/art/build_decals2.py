"""The second decal atlas (4x4): graffiti, fly-posters, stains and grime of the city.
python build_decals2.py SRC OUT [preview.jpg]"""
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
import paintkit as K
K.SRC, OUT = sys.argv[1], sys.argv[2]
from paintkit import C, rgb, text, font, arr, im8, ss, mix, lum, save
import artwork as A

N = 384
yy, xx = (np.mgrid[0:N, 0:N].astype(np.float32) + .5) / N
rad = np.hypot(xx - .5, yy - .5) * 2
edge = np.clip((1 - np.maximum(abs(xx - .5), abs(yy - .5)) * 2) * 14, 0, 1)
def noise(f, seed, o=5): return K.noise(N, f, seed, o)
def fill(h, var=None, k=.2):
    c = np.ones((N, N, 3), np.float32) * C(h); return c if var is None else c * (1 + (var[..., None] - .5) * 2 * k)
def full(v): return np.full((N, N), v, np.float32)
def canvas(mode='L'): im = Image.new(mode, (N * 2, N * 2), 0); return im, ImageDraw.Draw(im)
def A_(im): return arr(im, N)
M = N * 2


def spray(mask, seed, drips=8):
    """Soft overspray and runs below a sprayed mask."""
    r = random.Random(seed); im = im8(mask); d = ImageDraw.Draw(im)
    cand = np.argwhere((mask[:-2] > .7) & (mask[2:] < .3))
    for _ in range(drips if len(cand) else 0):
        y, x = cand[r.randrange(len(cand))]; L = r.randint(10, 60); w = r.choice((2, 2, 3))
        d.line([(x, y), (x, y + L)], fill=230, width=w); d.ellipse([x - 2, y + L - 2, x + 2, y + L + 3], fill=230)
    m = arr(im); over = ndimage.gaussian_filter(m, 5) * .35
    g = np.random.default_rng(seed).random((N, N)).astype(np.float32)
    return np.clip(ndimage.gaussian_filter(m, .8) * .95 + over * (.5 + g), 0, 1) * (.75 + .25 * noise(8, seed))


def stretch(im, k=1.8):
    """Wide marks are drawn tall in their cell and laid out at twice the width."""
    big = im.resize((M, int(M * k)), Image.BICUBIC); o = (big.height - M) // 2; return big.crop((0, o, M, o + M))


def tag(seed, words, col, f='sedgwick', rot=-8):
    im, d = canvas(); n = len(words)
    for i, w in enumerate(words): text(d, (M / 2 + (i % 2) * 60 - 30 * (n - 1), M / 2 - 20 + (i - (n - 1) / 2) * 150), w, f, 260 if n == 1 else 160, 255, M * .82)
    yb = M / 2 + (70 if n == 1 else 140)
    d.line([(M * .15, yb + 10), (M * .5, yb - 10), (M * .85, yb)], fill=255, width=10); d.line([(M * .85, yb), (M * .79, yb - 25)], fill=255, width=10)
    m = spray(A_(stretch(im.rotate(rot, Image.BICUBIC), 1.8 if n == 1 else 1.5)), seed)
    return fill(col), m * .92, .5 + m * .05, full(.55), full(0)


def piece(seed, word, c1, c2, c3):
    """A throw-up in bubble letters."""
    def lay(**k):
        im, d = canvas(); text(d, (M / 2, M / 2), word, 'bungee', 260, 255, M * .7, **k); return A_(stretch(im.rotate(4, Image.BICUBIC)))
    core = lay(stroke_width=10, stroke_fill=255); out = lay(stroke_width=34, stroke_fill=255); halo = lay(stroke_width=60, stroke_fill=255)
    shadow = np.roll(np.roll(out, 14, 0), 12, 1)
    n = noise(6, seed); body = mix(fill(c1), c2, ss(.35, .65, yy + (n - .5) * .2))
    shine = np.clip(core - np.roll(np.roll(core, 6, 0), 5, 1), 0, 1); body = mix(body, '#ffffff', shine * .8)
    col = mix(mix(fill(c3), '#141414', np.maximum(out, shadow)), body, core)
    m = np.maximum.reduce([out, shadow, ndimage.gaussian_filter(halo, 6) * .7])
    wear = ss(.25, .45, noise(10, seed + 1))
    return col, m * (.55 + .4 * wear), .5 + m * .06, full(.5), full(0)


def scrawl(seed):
    """Marker scribbles of a toilet wall."""
    im, d = canvas('RGBA'); r = random.Random(seed)
    items = [('DAZ WOZ ERE', 'hand', 90), ('SHUG OWES ME £5', 'marker', 60), ('BORING!!!', 'sedgwick', 90), ('1987', 'marker', 110), ('WHO CARES', 'hand', 100), ('J.R. + K.M.', 'marker', 56), ('GET A LIFE', 'hand', 90), ('T.C.F.', 'sedgwick', 80)]
    spots = [(.3, .15), (.68, .27), (.3, .4), (.72, .5), (.32, .62), (.66, .74), (.35, .86), (.75, .9)]
    for (w, f, s), (x, y) in zip(items, spots):
        L = Image.new('RGBA', (500, 200)); text(ImageDraw.Draw(L), (250, 100), w, f, s, r.choice([(20, 20, 30, 255), (30, 50, 150, 255), (160, 30, 30, 255), (20, 90, 50, 255)]), 330)
        L = L.rotate(r.uniform(-12, 12), Image.BICUBIC); im.paste(L, (int(x * M - 250), int(y * M - 100)), L)
    for i in range(4): d.line([(560 + i * 16, 80), (560 + i * 16, 140)], fill=(20, 20, 30, 255), width=6)
    d.line([(550, 130), (625, 90)], fill=(20, 20, 30, 255), width=6)
    a = A_(im); return a[..., :3], a[..., 3] * .85, full(.5), full(.4), full(0)


def sheet(k, w, h, seed, tear=.3):
    fn, asp, kind = A.ART[k]; a = A.age(fn().arr(), seed, 1.2, False); a = arr(im8(a), (w, h))
    n = arr(im8(K.noise(256, 6, seed, 5)), (w, h)); g = arr(im8(K.noise(256, 30, seed + 1, 2)), (w, h))
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); e = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / w
    r = random.Random(seed); cx, cy = r.choice((0, w)), r.choice((0, h)); cd = np.hypot(x - cx, y - cy) / w
    m = ss(0, .01, e - .004 + (g - .5) * .02) * ss(tear, tear + .02, cd + (n - .5) * .5 + (g - .5) * .06)
    return a * (.85 + .2 * n[..., None]), m, n


def flypost(seed, keys):
    col = np.zeros((N, N, 3), np.float32); m = np.zeros((N, N), np.float32); h = full(.5); r = random.Random(seed)
    slots = [(20, 30, 170, 236), (190, 20, 170, 236), (110, 150, 150, 208)] if len(keys) == 3 else [(70, 20, 245, 340)] if len(keys) == 1 else [(18, 60, 180, 250), (186, 80, 180, 250)]
    for i, (k, (x, y, w, hh)) in enumerate(zip(keys, slots)):
        a, mm, n = sheet(k, w, hh, seed + i * 7, r.uniform(.15, .5))
        sl = np.s_[y:y + hh, x:x + w]
        sh = ndimage.gaussian_filter(np.roll(np.roll(mm, 4, 0), 3, 1), 3) * .4
        col[sl] *= (1 - sh[..., None]); col[sl] = mix(col[sl], a, mm); m[sl] = np.maximum(m[sl], mm); h[sl] = np.where(mm > .5, .6 + i * .08 + (n - .5) * .2, h[sl])
    return col, m, h, full(.7), full(0)


def torn(seed):
    """Scraps left where bills were scraped off."""
    n = noise(5, seed); g = noise(24, seed + 1, 3); st = K.noise(N, 30, seed + 2, 3, fy=4)
    f = (1 - rad) * 1.3 - .15 + (n - .5) * 1.2 + (st - .5) * .6 + (g - .5) * .2
    m = ss(.45, .48, f); a, _, _ = sheet('boxing', N, N, seed, -1); b, _, _ = sheet('rave', N, N, seed + 3, -1)
    col = mix(fill('#cfc6b0', g, .15), mix(a, b, ss(.5, .52, noise(3, seed + 5))), ss(.6, .63, f))
    return col, m, .55 + m * .15 + (g - .5) * .1, full(.85), full(0)


def waterstain(seed):
    n = noise(3, seed, 4); n2 = noise(3, seed + 5, 4); f = (1 - rad) * 1.2 + (n - .5) * .8; f2 = (1 - np.hypot(xx - .58, yy - .45) * 2.6) * 1.2 + (n2 - .5) * .8
    col = fill('#6a4a24', n, .3); g = noise(12, seed + 2)
    m = ss(.3, .9, f) * .25 * (.6 + .8 * g) + ss(.3, .8, f2) * .15
    m = m + np.exp(-((f - .32) / .03) ** 2) * .4 + np.exp(-((f2 - .32) / .035) ** 2) * .25
    return col, np.clip(m, 0, .8), full(.5), full(.85), full(0)


def spill(seed):
    """A dried spill with a darker tide line and splashes."""
    r = np.random.default_rng(seed); n = noise(4, seed, 4); f = (1 - rad * 1.2) + (n - .5) * .9
    for _ in range(14):
        a, d, s = r.uniform(0, 6.28), r.uniform(.25, .42), r.uniform(.01, .035); f = np.maximum(f, .3 + (1 - np.hypot(xx - .5 - math.cos(a) * d, yy - .5 - math.sin(a) * d) / s) * .3)
    m = ss(.25, .5, f) * .4 * (.6 + .7 * noise(14, seed + 3)) + np.exp(-((f - .32) / .04) ** 2) * .18
    return fill('#3a2614', n, .3), np.clip(m, 0, .8), .5 + m * .05, .8 - m * .6, full(0)


def grime(seed):
    """A broad drift of dirt, as gathers along the foot of a wall."""
    n = noise(5, seed); g = noise(30, seed + 1, 3); st = K.noise(N, 24, seed + 2, 3, fy=3)
    side = ss(0, .25, xx) * ss(1, .75, xx)
    m = ss(.1, 1, yy + (n - .5) * .6 + (st - .5) * .3) * side * (.6 + .5 * g)
    return fill('#2e261c', g, .4), np.clip(m * .85, 0, 1), .5 + (g - .5) * .2 * m, full(.9), full(0)


def mould(seed):
    n = noise(5, seed); g = noise(50, seed + 1, 2); sp = np.random.default_rng(seed).random((N, N)).astype(np.float32); sp = ndimage.gaussian_filter(sp, 1.2); sp = (sp - sp.mean()) / sp.std()
    f = (1 - rad) + (n - .5) * 1.2
    m = ss(.3, .9, f + sp * .2) * (.4 + .6 * g)
    return mix(fill('#1c2018', g, .5), '#3a4030', ss(.6, .9, g) * .6), np.clip(m * .95, 0, 1), .5 + m * g * .3, full(.95), full(0)


def smear(seed):
    """Hand grime and greasy smears."""
    r = random.Random(seed); im, d = canvas()
    for _ in range(26):
        x, y, a, L = r.gauss(M / 2, 110), r.gauss(M / 2, 110), r.uniform(0, 6.3), r.uniform(40, 160)
        pts = [(x + math.cos(a + t * .02) * t, y + math.sin(a + t * .02) * t) for t in range(0, int(L), 10)]
        d.line(pts, fill=r.randint(60, 180), width=r.randint(14, 40))
    m = ndimage.gaussian_filter(A_(im), 6) * ss(1, .5, rad) * (.5 + .7 * noise(16, seed))
    return fill('#2a241c'), np.clip(m * .8, 0, 1), full(.5), .8 - m * .5, full(0)


def gum(seed):
    r = random.Random(seed); im, d = canvas('RGBA')
    for _ in range(70):
        a, q = r.uniform(0, 6.3), abs(r.gauss(0, 150))
        if q > 330: continue
        x, y, s = M / 2 + math.cos(a) * q, M / 2 + math.sin(a) * q, r.uniform(6, 16); v = r.choice((40, 50, 60, 150, 170))
        d.ellipse([x - s, y - s * .9, x + s, y + s * .9], fill=(v, v, int(v * .95), 220))
    a = A_(im); return a[..., :3], a[..., 3], .5 + a[..., 3] * .2, full(.6), full(0)


def litter(seed):
    """Trodden paper, betting slips and stubs."""
    r = random.Random(seed); im, d = canvas('RGBA')
    for i in range(46):
        a, q = r.uniform(0, 6.3), abs(r.gauss(0, 130))
        if q > 300: continue
        x, y, b = M / 2 + math.cos(a) * q, M / 2 + math.sin(a) * q, r.uniform(0, 6.3)
        if i % 3 == 0: w, h, c = 12, 3.5, (200, 140, 70)
        else: w, h = r.uniform(14, 40), r.uniform(10, 26); c = r.choice(((225, 220, 205), (230, 200, 200), (200, 215, 230), (235, 225, 160), (180, 60, 50)))
        k = r.uniform(.7, 1); c = tuple(int(v * k) for v in c)
        P = [(x + math.cos(b) * u - math.sin(b) * v, y + math.sin(b) * u + math.cos(b) * v) for u, v in ((-w, -h), (w, -h * .9), (w * .95, h), (-w, h * .8))]
        d.polygon(P, fill=c + (255,))
        if h > 8:
            for t in (-.4, 0, .4): d.line([(x - math.cos(b) * w * .7 - math.sin(b) * h * t, y - math.sin(b) * w * .7 + math.cos(b) * h * t), (x + math.cos(b) * w * .6 - math.sin(b) * h * t, y + math.sin(b) * w * .6 + math.cos(b) * h * t)], fill=(90, 90, 90, 255), width=2)
    a = A_(im); return a[..., :3], a[..., 3], .5 + ndimage.gaussian_filter(a[..., 3], 1.5) * .3, full(.8), full(0)


def rust(seed):
    r = np.random.default_rng(seed); col = ndimage.gaussian_filter1d(r.random(N), 4, mode='wrap'); col = (col - col.min()) / np.ptp(col)
    fine = K.noise(N, 60, seed, 2, fy=3); side = ss(.1, .4, xx) * ss(.9, .6, xx)
    L = .3 + .7 * col[None]; m = ss(0, .6, 1 - yy / L) * (.4 + .6 * fine) * side * ss(0, .05, yy)
    return mix(fill('#7a3a14', fine, .3), '#3a1e10', fine * .5), np.clip(m * .85, 0, 1), .5 + m * .1, full(.9), full(0)


CELLS = [
    ('tag', tag(1, ['WULLIE'], '#16161a')), ('tag2', tag(2, ['LEITH', 'RULES'], '#b01e24', 'marker', 6)), ('graffiti', piece(3, 'ZEST', '#f0c020', '#e0402a', '#2a6ad0')),
    ('graffiti2', piece(4, 'KAOS', '#40d0c0', '#7040c0', '#f0f0f0')),
    ('scrawl', scrawl(5)), ('flypost', flypost(6, ['gig', 'rave', 'boxing'])), ('flypost2', flypost(7, ['clubnight', 'band'])), ('torn', torn(8)),
    ('stain', waterstain(9)), ('spill', spill(10)), ('grime', grime(11)), ('mould', mould(12)),
    ('smear', smear(13)), ('gum', gum(14)), ('litter', litter(15)), ('rust', rust(16)),
]

S = N * 4; Aa = np.zeros((S, S, 4), np.float32); B = np.zeros((S, S, 3), np.float32); H = np.zeros_like(B)
for i, (name, (c, m, h, r, mt)) in enumerate(CELLS):
    m = np.clip(m, 0, 1) * edge; sl = np.s_[(i // 4) * N:(i // 4 + 1) * N, (i % 4) * N:(i % 4 + 1) * N]
    solid = m > .1
    if solid.any(): ix = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True); c = c[ix[0], ix[1]]
    hh = ndimage.gaussian_filter(h, .7); nx, ny = -ndimage.sobel(hh, 1) * 1.5, ndimage.sobel(hh, 0) * 1.5
    nn = np.dstack([nx, ny, np.ones_like(nx)]); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    ao = np.clip(1 - np.maximum(ndimage.gaussian_filter(h, 4) - h, 0) * 3, .3, 1)
    Aa[sl] = np.dstack([np.clip(c, 0, 1), m]); B[sl] = np.dstack([nn[..., :2] * .5 + .5, np.clip(r, .05, 1)]); H[sl] = np.dstack([np.clip(h, 0, 1), ao, mt])
im8(Aa).save(f'{OUT}/tex/decals2.webp', 'WEBP', quality=82, method=5, exact=True)
save(im8(B).resize((768, 768), Image.LANCZOS), f'{OUT}/tex/decals2_n.webp', 78); save(im8(H).resize((512, 512), Image.LANCZOS), f'{OUT}/tex/decals2_h.webp', 75)
if len(sys.argv) > 3:
    bg = Image.new('RGBA', (S, S), (150, 145, 135, 255)); bg.alpha_composite(im8(Aa)); bg.convert('RGB').save(sys.argv[3])
