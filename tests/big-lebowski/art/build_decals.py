"""Paints the decal atlas (4x4 cells): colour with coverage, normal and roughness, and height, occlusion and metalness.
python build_decals.py SRC OUT"""
import sys, os, math, random, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
from sources import TEXTURES

SRC, OUT = sys.argv[1], sys.argv[2]
N = 256
R = random.Random(8); G = np.random.default_rng(8)
yy, xx = (np.mgrid[0:N, 0:N].astype(np.float32) + .5) / N
rad = np.hypot(xx - .5, yy - .5) * 2
edge = np.clip((1 - np.maximum(abs(xx - .5), abs(yy - .5)) * 2) * 12, 0, 1)


def noise(f, seed, o=5):
    r = np.random.default_rng(seed); out = np.zeros((N, N), np.float32); a = 1
    for i in range(o):
        n = int(f * 2 ** i) + 3; g = r.random((n, n)).astype(np.float32)
        out += a * ndimage.zoom(g, N / (n - 3), order=3)[:N, :N]; a *= .5
    return (out - out.min()) / (out.max() - out.min())


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def C(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def fill(h, var=None, k=.2):
    c = np.ones((N, N, 3), np.float32) * C(h)
    return c if var is None else c * (1 + (var[..., None] - .5) * 2 * k)
def full(v): return np.full((N, N), v, np.float32)
def canvas(): im = Image.new('L', (N * 2, N * 2), 0); return im, ImageDraw.Draw(im)
def arr(im): return np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
def scan(name, k='diff'):
    im = Image.open(f'{SRC}/ph/{TEXTURES[name]}/{k}.jpg').convert('RGB').resize((N * 2, N * 2), Image.LANCZOS)
    return np.asarray(im, np.float32)[N // 3:N // 3 + N, N // 3:N // 3 + N] / 255


def crack(seed, n=3):
    r = random.Random(seed); im, d = canvas()
    def walk(x, y, a, w, L, depth=0):
        a0 = a
        for i in range(L):
            a += r.gauss(0, .4) + (a0 - a) * .3; s = r.uniform(8, 16); nx, ny = x + math.cos(a) * s, y + math.sin(a) * s
            ww = max(1, w * (1 - i / L)); d.line([(x, y), (nx, ny)], fill=255, width=int(ww + .5)); x, y = nx, ny
            if depth < 2 and r.random() < .12: walk(x, y, a + r.choice((-1, 1)) * r.uniform(.5, 1.1), ww * .7, L // 2, depth + 1)
    for i in range(n): walk(N, N, i * 6.28 / n + r.uniform(0, 1), 5, 18)
    m = arr(im) * edge; halo = ndimage.gaussian_filter(m, 3)
    return fill('#1a1612'), np.clip(m * .95 + halo * .5, 0, 1), .5 - m * .5 - halo * .2, full(.95), full(0)


def stain(seed, col='#4a3a28', amt=.55, rough=.8):
    n = noise(4, seed); f = (1 - rad) * 1.3 + (n - .5) * 1.1
    m = ss(.25, .9, f); rim = np.exp(-((f - .45) / .08) ** 2) * .5
    return fill(col, n, .3), np.clip(m * amt * (.6 + .6 * noise(12, seed + 1)) + rim * amt * .5, 0, 1), .5 + (n - .5) * .1, full(rough) + (n - .5) * .2, full(0)


def drip(seed):
    r = np.random.default_rng(seed); col = ndimage.gaussian_filter1d(r.random(N), 3, mode='wrap'); col = (col - col.min()) / np.ptp(col)
    fine = ndimage.gaussian_filter(r.random((N, N)), (30, 1.5)); fine = (fine - fine.min()) / np.ptp(fine)
    side = ss(0, .18, xx) * ss(1, .82, xx)
    L = .35 + .65 * col[None]; m = ss(0, .5, 1 - yy / L) * (.35 + .65 * fine) * side * ss(0, .04, yy)
    return fill('#2a2620', fine, .3), np.clip(m * .75, 0, 1), .5 + (fine - .5) * .15, full(.7) - fine * .2, full(0)


def moss(seed):
    n = noise(5, seed); g = noise(40, seed + 3, 2); t = noise(14, seed + 5, 3); f = (1 - rad) * 1.2 + (n - .5) * 1.4
    m = ss(.3, .8, f + (t - .5) * .8 + (g - .5) * .4)
    # in this climate the cell holds the dusty grime that gathers at the foot of a wall
    c = fill('#5a4c3c', g, .35) * (.75 + .45 * t[..., None])
    return c, m * (.25 + .4 * g), .5 + m * (.1 + .15 * g), full(.95), full(0)


def soot(seed):
    n = noise(5, seed); w = .18 + .3 * (1 - yy); f = 1 - abs(xx - .5) / w + (n - .5) * .8
    m = ss(0, .8, f) * ss(0, .7, yy) * ss(1, .93, yy)
    return fill('#141210'), m * .8, full(.5), full(.95), full(0)


def leaves(seed, n=160):
    r = random.Random(seed); im = Image.new('RGBA', (N * 2, N * 2)); d = ImageDraw.Draw(im)
    pal = ['#8a7448', '#9a8450', '#6e6038', '#a08c58', '#7a6a40', '#5c5034']
    for _ in range(n):
        a = r.uniform(0, 6.3); q = abs(r.gauss(0, 95)); x, y = N + math.cos(a) * q, N + math.sin(a) * q
        if q > 210: continue
        L = r.uniform(12, 26); b = r.uniform(0, 6.3); c = tuple(int(v * 255 * r.uniform(.7, 1.1)) for v in C(r.choice(pal)))
        pts = [(x + math.cos(b) * L * t - math.sin(b) * L * .28 * math.sin(math.pi * (t + 1) / 2) * s, y + math.sin(b) * L * t + math.cos(b) * L * .45 * math.sin(math.pi * (t + 1) / 2) * s)
               for s, ts in ((1, np.linspace(-1, 1, 7)), (-1, np.linspace(1, -1, 7))) for t in ts]
        d.polygon(pts, fill=c + (255,)); d.line([pts[0], pts[6]], fill=tuple(int(v * .6) for v in c) + (255,), width=2)
    a = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    return a[..., :3], a[..., 3], .5 + ndimage.gaussian_filter(a[..., 3], 1.5) * .3, full(.75), full(0)


def oil(seed):
    c, m, h, r, mt = stain(seed, '#121110', .6, .62); return c, m, h, r, mt


def grate():
    fx, fy = abs(xx - .5), abs(yy - .5); outer = ((fx < .46) & (fy < .3)).astype(np.float32); inner = ((fx < .4) & (fy < .24)).astype(np.float32)
    bars = ((xx * 14) % 1 < .5).astype(np.float32) * inner; frame = outer - inner; iron = np.maximum(frame, bars)
    n = noise(10, 5); c = (fill('#3a3836', n, .4) + fill('#3a2010', n, .3) * ss(.55, .75, n)[..., None] * .5) * iron[..., None] + .02
    return c, ndimage.gaussian_filter(outer, .7), .3 + .5 * ndimage.gaussian_filter(iron, 1), .65 + .3 * n, iron * .5 * (1 - ss(.55, .7, n))


def manhole():
    outer = (rad < .92).astype(np.float32); ring = ((rad > .8) & (rad < .92)).astype(np.float32)
    studs = ((np.sin((xx + yy) * 90) * np.sin((xx - yy) * 90)) > .3).astype(np.float32) * (rad < .76)
    gap = ((rad > .77) & (rad < .8)).astype(np.float32); n = noise(10, 9)
    c = fill('#403c38', n, .35) * (1 - gap[..., None] * .8) + studs[..., None] * .06
    h = .5 + .25 * studs + .2 * ring - .4 * gap
    return c, ndimage.gaussian_filter(outer, .7), ndimage.gaussian_filter(h, .8), .72 - .12 * studs + .2 * n, outer * (.3 + .3 * studs)


def font(sz):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/croscore/Arimo-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default(sz)


def poster(seed, bg, fg, lines):
    im = Image.new('RGB', (N * 2, N * 2), bg); d = ImageDraw.Draw(im)
    d.rectangle([70, 30, 442, 482], outline=fg, width=6); y = 80
    for t, sz in lines:
        f = font(sz); w = d.textlength(t, font=f)
        if w > 330: f = font(int(sz * 330 / w)); w = d.textlength(t, font=f)
        d.text((256 - w / 2, y), t, fill=fg, font=f); y += sz * 1.5
    for i in range(6):
        if y < 450: d.rectangle([110, y, 400 - (i * 37) % 80, y + 8], fill=fg); y += 22
    c = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    n = noise(6, seed); g = noise(30, seed + 1, 2)
    c = c * (.72 + .3 * n[..., None]) * np.array([1, .96, .88]) * .9
    box = np.minimum(np.minimum(xx - .1, .9 - xx), np.minimum(yy - .03, .97 - yy))
    m = ss(0, .01, box + (g - .5) * .03 - ss(.7, .85, n) * .06)
    return c, m, .6 + (n - .5) * .3, full(.8), full(0)


def peel(seed):
    """Plaster fallen away to show the brick beneath."""
    n = noise(4, seed); g = noise(24, seed + 2, 3); f = (1 - rad) * 1.3 + (n - .5) * 1.3 + (g - .5) * .3
    m = ss(.5, .53, f); lip = ss(.36, .5, f + (g - .5) * .2) * (1 - m)
    b = scan('brick'); bh = scan('brick', 'disp')[..., 0]; bh = (bh - bh.min()) / np.ptp(bh)
    b = (b.mean((0, 1)) + (b - b.mean((0, 1))) * 1.6) * .75; b = b.mean(-1, keepdims=True) * .35 + b * .65
    # crumbs of the undercoat cling to the brick, and the broken edge throws a shadow inward
    crumb = ss(.55, .65, noise(12, seed + 7, 3) + (1 - ss(.5, .8, f)) * .3)
    b = b * (1 - crumb[..., None] * .8) + fill('#7a7062', g, .25) * crumb[..., None] * .8
    shade = 1 - .55 * np.clip(ndimage.gaussian_filter(np.roll(1 - m, 5, 0), 3) * m * 1.6, 0, 1)
    c = b * shade[..., None] * m[..., None] + fill('#8a8072', g, .25) * (1 - m[..., None])
    return c, np.maximum(m, lip * .55), .75 - m * (.45 - bh * .25), full(.9), full(0)


def scuffs(seed):
    r = random.Random(seed); im, d = canvas()
    for _ in range(40):
        x, y = r.gauss(N, 90), r.gauss(N, 50); L = r.uniform(20, 120); a = r.gauss(0, .25)
        d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=r.randrange(60, 200), width=r.randrange(2, 7))
    m = ndimage.gaussian_filter(arr(im), 1) * ss(1, .5, rad)
    return fill('#2a2622'), m * .6, .5 - m * .1, full(.6), full(0)


def patch(seed):
    """A repair in the tarmac."""
    n = noise(5, seed); g = noise(24, seed + 1, 3); a = scan('asphalt'); a = (a - a.mean((0, 1))) * .8 + .16
    box = np.minimum(.38 - abs(xx - .5), .3 - abs(yy - .5)) + (n - .5) * .16 + (g - .5) * .05
    m = ss(0, .06, box); seam = np.exp(-(box / .02) ** 2) * ss(.3, .6, g)
    return a * (1 - seam[..., None] * .4), np.maximum(m * .5 * (.6 + .6 * n), seam * .35), .52 + (a[..., 0] - .16) * .3, full(.9), full(0)


CELLS = [
    ('crack', crack(1)), ('crack2', crack(5, 2)), ('damp', stain(3)), ('drip', drip(4)),
    ('moss', moss(6)), ('soot', soot(7)), ('leaves', leaves(8)), ('oil', oil(9)),
    ('grate', grate()), ('manhole', manhole()), ('peel', peel(11)), ('scuff', scuffs(12)),
    ('notice', poster(13, '#e4dcc8', '#a02a20', [('NO', 90), ('PARKING', 70), ('TOW AWAY ZONE', 34)])),
    ('poster', poster(14, '#e8c040', '#1e2a50', [('YARD', 90), ('SALE', 90), ('SAT 8AM', 44)])),
    ('repair', patch(15)), ('mud', stain(16, '#6a5840', .5, .9)),
]

A = np.zeros((N * 4, N * 4, 4), np.float32); B = np.zeros((N * 4, N * 4, 3), np.float32); H = np.zeros_like(B)
for i, (name, (c, m, h, r, mt)) in enumerate(CELLS):
    m = np.clip(m, 0, 1) * edge; sl = np.s_[(i // 4) * N:(i // 4 + 1) * N, (i % 4) * N:(i % 4 + 1) * N]
    solid = m > .15
    if solid.any():
        ix = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True); c = c[ix[0], ix[1]]
    hh = ndimage.gaussian_filter(h, .6)
    nx, ny = -ndimage.sobel(hh, 1) * 1.5, ndimage.sobel(hh, 0) * 1.5
    nn = np.dstack([nx, ny, np.ones_like(nx)]); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    ao = np.clip(1 - np.maximum(ndimage.gaussian_filter(h, 4) - h, 0) * 3, .3, 1)
    A[sl] = np.dstack([np.clip(c, 0, 1), m]); B[sl] = np.dstack([nn[..., :2] * .5 + .5, np.clip(r, .05, 1)]); H[sl] = np.dstack([np.clip(h, 0, 1), ao, mt])
u8 = lambda a: Image.fromarray((a * 255 + .5).astype(np.uint8))
u8(A).save(f'{OUT}/tex/decals.webp', 'WEBP', quality=85, method=5, exact=True)
u8(B).save(f'{OUT}/tex/decals_n.webp', 'WEBP', quality=82); u8(H).save(f'{OUT}/tex/decals_h.webp', 'WEBP', quality=80)
if len(sys.argv) > 3:
    bg = Image.new('RGBA', (N * 4, N * 4), (150, 140, 125, 255)); bg.alpha_composite(u8(A)); bg.convert('RGB').save(sys.argv[3])
