"""Paints the decal atlas, 4x4 cells: 0 grime, 1 cracks, 2 scorch, 3 leak streaks, 4 oil, 5 moss,
6 scattered leaves, 7 papers, 8 hazard stripes, 9 floor sigil, 10 poster, 11 rust run, 12 tyre marks,
13 frost, 14 drain grate, 15 scuffs. decals.webp is colour and coverage; decals_n.webp relief and roughness."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from pack import OUT

S = 256
rng = np.random.default_rng(21)
yy, xx = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1
rr = np.hypot(xx, yy)


def fbm(base=4, octaves=5):
    o = np.zeros((S, S)); amp = 1.
    for i in range(octaves):
        f = base * 2 ** i; g = rng.random((f + 3, f + 3))
        o += ndimage.zoom(g, S / f, order=3)[:S, :S] * amp; amp *= .5
    return (o - o.min()) / np.ptp(o)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def canvas(): im = Image.new('L', (S, S)); return im, ImageDraw.Draw(im)
def arr(im, blur=0): return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)) if blur else im).astype(float) / 255
def tint(c, v=1.): return np.ones((S, S, 3)) * np.array(c) * (v[..., None] if np.ndim(v) else v)
def blob(r=.8, k=.5): return ss(r, r * .3, rr + (fbm() - .5) * k)


def grime():
    a = blob(.85, .7) * (.4 + .6 * fbm(8)); return tint((.16, .13, .1), .6 + fbm(16) * .8), a * .75, fbm(16) * .2, .9


def cracks():
    im, d = canvas()
    def walk(x, y, a, w, n):
        for _ in range(n):
            a += rng.normal(0, .45); L = rng.uniform(4, 9); nx, ny = x + math.cos(a) * L, y + math.sin(a) * L
            if math.hypot(nx - 128, ny - 128) > 118: return
            d.line((x, y, nx, ny), fill=255, width=max(1, int(w))); x, y, w = nx, ny, w * .93
            if rng.random() < .12 and w > 1.5: walk(x, y, a + rng.choice([-1, 1]) * .8, w * .7, n // 2)
    for i in range(4): walk(128, 128, i * 1.57 + rng.random(), 3.2, 22)
    m = arr(im, .8); return tint((.07, .06, .05)), np.maximum(m * .75, arr(im, 5) * .4), 1 - arr(im, 1.5), .95


def scorch():
    ang = np.arctan2(yy, xx); rays = ndimage.gaussian_filter1d(rng.random(180), 1.5, mode='wrap'); rays = (rays - rays.min()) / np.ptp(rays)
    r = rays[((ang + np.pi) / (2 * np.pi) * 179).astype(int)]
    a = ss(1., .2, rr * (1.25 - r * .5) + (fbm() - .5) * .4); return tint((.04, .035, .03), .7 + fbm(12)), a * .92, fbm(16) * .3, .95


def leak():
    cols = ndimage.gaussian_filter1d(rng.random(S), 3); cols = (cols - cols.min()) / np.ptp(cols)
    L = ndimage.gaussian_filter1d(rng.random(S), 6); L = .3 + (L - L.min()) / np.ptp(L) * .7
    t = (yy + 1) / 2; a = ss(1., .3, t / L[None, :]) * ss(.3, .8, cols[None, :] + (1 - t) * .3) * ss(1, .6, abs(xx)) * ss(0, .08, t)
    return tint((.12, .1, .08), .7 + fbm(8) * .6), a * (.5 + .5 * fbm(6)) * .8, a * .3, .6


def oil():
    a = ss(.3, .7, blob(.8, .8) + (fbm(6) - .5) * .3) * ss(1, .8, rr)
    hue = fbm(3) * 12; c = np.dstack([.04 + .012 * np.sin(hue), .04 + .012 * np.sin(hue + 2), .045 + .015 * np.sin(hue + 4)])
    return c, a * .7, a * .3, .15


def moss():
    f = fbm(24, 3); a = ss(.4, .9, blob(.85, .9) * (.3 + f)); return tint((.2, .22, .12), .5 + f), a * .55, f * a, .95


def leaves():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for _ in range(70):
        r = abs(rng.normal(0, 45)); t = rng.uniform(0, 6.3); x, y = 128 + math.cos(t) * min(r, 105), 128 + math.sin(t) * min(r, 105)
        a = rng.uniform(0, 6.3); L = rng.uniform(6, 12); c = np.array([(120, 70, 30), (140, 100, 40), (90, 60, 35), (100, 90, 45)][rng.integers(4)]) * rng.uniform(.6, 1.1)
        d.polygon([(x + math.cos(a + o) * L * k, y + math.sin(a + o) * L * k) for o, k in ((0, 1), (1.2, .5), (3.14, 1), (-1.2, .5))], fill=tuple(int(v) for v in c) + (255,))
    return from_rgba(im, .8)


def from_rgba(im, rough):
    a = np.asarray(im).astype(float) / 255; m = a[..., 3]
    idx = ndimage.distance_transform_edt(m < .5, return_distances=False, return_indices=True)
    return a[idx[0], idx[1], :3], m, ndimage.gaussian_filter(m * (.5 + a[..., :3].mean(2)), 1), rough


def sheet(d, x, y, w, h, a, c):
    ca, sa = math.cos(a), math.sin(a); P = lambda u, v: (x + u * ca - v * sa, y + u * sa + v * ca)
    d.polygon([P(-w, -h), P(w, -h), P(w, h), P(-w, h)], fill=c)
    for i in range(int(h / 3)): v = -h + 5 + i * 6; d.line([P(-w + 4, v), P(w - 4 - rng.uniform(0, 8), v)], fill=(90, 85, 80, 255), width=1)


def papers():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for _ in range(9):
        k = rng.uniform(.45, .7); sheet(d, rng.uniform(60, 196), rng.uniform(60, 196), 11, 15, rng.uniform(0, 6.3), (int(200 * k), int(190 * k), int(165 * k), 255))
    c, m, h, r = from_rgba(im, .85); return c * (.6 + .6 * fbm(8))[..., None], m * .9, h, r


def worn(a): return a * ss(.25, .5, fbm(6) * .7 + fbm(32, 2) * .4)


def hazard():
    st = ((xx + yy) * 4) % 1 < .5; c = np.where(st[..., None], np.array([.75, .55, .1]), np.array([.06, .06, .06]))
    a = ((abs(yy) < .3) & (abs(xx) < .95)).astype(float); return c * .8, worn(a) * .7, a * .3, .6


def sigil():
    im, d = canvas()
    for r, w in ((118, 5), (104, 2), (60, 3)): d.ellipse((128 - r, 128 - r, 128 + r, 128 + r), outline=255, width=w)
    d.rectangle((122, 50, 134, 206), fill=255)
    for y in (80, 128, 176): d.rectangle((100, y - 5, 156, y + 5), fill=255)
    for i in range(24):
        t = i / 24 * 6.283; d.line((128 + math.cos(t) * 106, 128 + math.sin(t) * 106, 128 + math.cos(t) * 116, 128 + math.sin(t) * 116), fill=255, width=3)
    m = arr(im, .6); return tint((.7, .55, .28), .8 + fbm(8) * .4), m * (.55 + .45 * worn(m)), m, .4


def poster():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    d.rectangle((58, 18, 198, 238), fill=(170, 150, 115, 255)); d.rectangle((66, 26, 190, 230), outline=(110, 25, 20, 255), width=4)
    d.ellipse((98, 50, 158, 110), fill=(110, 25, 20, 255)); d.polygon([(128, 40), (140, 80), (128, 125), (116, 80)], fill=(30, 25, 20, 255))
    for s in (-1, 1):
        for i in range(4): d.line((128 + s * 30, 70 + i * 8, 128 + s * (58 - i * 6), 58 + i * 12), fill=(40, 30, 25, 255), width=5)
    for i in range(9): d.rectangle((80, 140 + i * 9, 176 - rng.integers(0, 30), 143 + i * 9), fill=(60, 50, 40, 255))
    c, m, h, _ = from_rgba(im, .8); f = fbm(5)
    return c * (.6 + .5 * f[..., None]), m * ss(.15, .3, f + .25 - np.maximum(yy, 0) * .3), h, .85


def rust():
    _, a, h, _ = leak(); return tint((.4, .17, .06), .6 + fbm(10) * .8), a, h, .9


def tyres():
    a = np.zeros((S, S))
    for o in (-.4, .4): a = np.maximum(a, ss(.16, .1, abs(xx - o - .1 * np.sin(yy * 2))) * (.6 + .4 * (np.sin(yy * 60 + xx * 20) > 0)))
    return tint((.05, .05, .05)), a * ss(1, .5, abs(yy)) * (.4 + .6 * fbm(6)) * .7, a * .2, .7


def frost():
    f = fbm(6); ridge = 1 - abs(fbm(8) * 2 - 1); a = blob(.9, .8) * ss(.3, .8, f * .6 + ridge * .5)
    return tint((.8, .88, 1.)), a * .7, ridge, .3


def grate():
    box = (abs(xx) < .8) & (abs(yy) < .55); slot = (abs(xx) < .68) & (abs(yy) < .43) & (((xx * 7) % 1) < .55)
    c = np.where(slot[..., None], np.array([.02, .02, .02]), tint((.25, .24, .23), .6 + fbm(8) * .7))
    return c, box.astype(float), ndimage.gaussian_filter((box & ~slot).astype(float), 1.5), .55


def scuffs():
    im, d = canvas()
    for _ in range(60):
        x, y = rng.normal(128, 40, 2); a = rng.normal(.3, .3); L = rng.uniform(10, 50); d.line((x, y, x + math.cos(a) * L, y + math.sin(a) * L), fill=int(rng.uniform(80, 255)), width=int(rng.integers(1, 4)))
    m = arr(im, 1.2) * ss(1, .6, rr); return tint((.3, .28, .26)), m * .35, 1 - m * .3, .7


cells = [grime, cracks, scorch, leak, oil, moss, leaves, papers, hazard, sigil, poster, rust, tyres, frost, grate, scuffs]
A = np.zeros((S * 4, S * 4, 4)); N = np.zeros((S * 4, S * 4, 3))
edge = ss(1, .94, np.maximum(abs(xx), abs(yy)))
for i, f in enumerate(cells):
    c, a, h, r = f(); y, x = (i // 4) * S, (i % 4) * S
    A[y:y + S, x:x + S] = np.dstack([c, a * edge])
    h = ndimage.gaussian_filter(h, 1.); gy, gx = np.gradient(h); n = np.dstack([-gx * 6, gy * 6, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    N[y:y + S, x:x + S] = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.full_like(h, r)])
u8 = lambda v: Image.fromarray((np.clip(v, 0, 1) * 255 + .5).astype(np.uint8))
u8(A).save(OUT + '/tex/decals.webp', quality=85, method=5, exact=True)
u8(N).resize((512, 512), Image.LANCZOS).save(OUT + '/tex/decals_n.webp', quality=80)
