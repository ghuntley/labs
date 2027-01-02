"""python3 stickers.py <outdir>: an atlas of decals laid over walls, floors and ground.
Twenty-five 256-pixel cells; the order must match DECALS in games/the-martian/js/gfx/decals.js."""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
from fetch import CACHE

S = 256
yy, xx = np.mgrid[0:S, 0:S] / (S - 1.) * 2 - 1
rr = np.hypot(xx, yy)


def font(h, f='BarlowCondensed-SemiBold.ttf'): return ImageFont.truetype(f'{CACHE}/fonts/{f}', h)


def noise(seed, beta=2.4, lo=2):
    g = np.random.default_rng(seed); f = np.fft.fftfreq(S) * S; r = np.hypot(*np.meshgrid(f, f)); r[0, 0] = 1
    a = 1 / r ** (beta / 2); a[r < lo] = 0; n = np.fft.ifft2(a * np.exp(2j * np.pi * g.random((S, S)))).real
    return (n - n.mean()) / n.std()


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def rgba(col, a):
    c = np.broadcast_to(np.array(col, float), (S, S, 3)) if np.ndim(col) == 1 else col
    edge = ss(1, .94, np.maximum(abs(xx), abs(yy)))
    return Image.fromarray((np.dstack([c, np.clip(a * edge, 0, 1)]) * 255).astype(np.uint8), 'RGBA')


def worn(im, seed, k=.5):
    a = np.asarray(im, float) / 255; n = noise(seed, 1.8, 6) * .6 + noise(seed + 1, 1.2, 30) * .4
    a[..., 3] *= 1 - k * ss(.6, 1.4, n); a[..., :3] *= (1 - .12 * ss(0, 2, noise(seed + 2)))[..., None]
    return Image.fromarray((a * 255).astype(np.uint8), 'RGBA')


def canvas(bg=(0, 0, 0, 0)): im = Image.new('RGBA', (S, S), bg); return im, ImageDraw.Draw(im)


def stain(): return rgba((.12, .09, .06), ss(.9, .1, rr + noise(1, 3.2) * .15) * np.clip(.5 + .2 * noise(2, 2.8, 4), 0, 1))
def scorch(): return rgba((.03, .025, .02), ss(.9, .2, rr + noise(3, 3.0) * .15 + .05 * np.sin(np.arctan2(yy, xx) * 13)) * .9)
def dust(): return rgba((.62, .38, .24), ss(.9, .1, rr + noise(4, 3.2) * .18) * np.clip(.6 + .25 * noise(5, 2.4, 6), 0, 1))
def oil():
    r = rr + noise(6, 3.4) * .15; return rgba((.04, .035, .03), ss(.65, .5, r) * .6 + ss(.9, .5, r) * .2)


def drips():
    g = np.random.default_rng(7); a = np.zeros((S, S))
    for _ in range(26):
        x = int(g.uniform(20, S - 20)); L = int(g.uniform(60, 240)); w = g.uniform(1, 5)
        col = np.exp(-((np.arange(S) - x) / w) ** 2); a[:L] += col * np.linspace(1, 0, L)[:, None] * g.uniform(.3, 1)
    return rgba((.16, .11, .07), np.clip(ndimage.gaussian_filter(a, 1.2), 0, .8) * ss(1, .7, abs(xx)))


def cracks():
    im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); g = np.random.default_rng(8)
    def walk(x, y, a, n, w):
        for i in range(n):
            a += g.normal(0, .35); x2, y2 = x + math.cos(a) * 7, y + math.sin(a) * 7; d.line((x, y, x2, y2), 255, max(1, int(w))); x, y = x2, y2; w *= .95
            if g.random() < .12 and w > 1.5: walk(x, y, a + g.choice([-1, 1]) * .8, n // 2, w * .7)
    for k in range(4): walk(128, 128, k * 1.6 + g.uniform(0, 1), 17, 4)
    return rgba((.05, .04, .035), np.asarray(im.filter(ImageFilter.GaussianBlur(.6)), float) / 255 * .85)


def scuffs():
    im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); g = np.random.default_rng(9)
    for _ in range(40):
        x, y, r, a = g.uniform(60, 196), g.uniform(60, 196), g.uniform(20, 90), g.uniform(0, 360)
        d.arc((x - r, y - r, x + r, y + r), a, a + g.uniform(15, 60), int(g.uniform(60, 200)), int(g.integers(1, 4)))
    return rgba((.08, .08, .08), np.asarray(im.filter(ImageFilter.GaussianBlur(.8)), float) / 255 * ss(1, .6, rr))


def hazard():
    st = ((xx + yy) * 4) % 1 < .5; col = np.where(st[..., None], [.85, .62, .08], [.06, .06, .06])
    return worn(rgba(col, np.ones((S, S)) * .95), 10, .7)


def arrow():
    im, d = canvas((230, 225, 210, 0)); d.polygon([(128, 20), (220, 120), (160, 120), (160, 236), (96, 236), (96, 120), (36, 120)], fill=(230, 225, 210, 235)); return worn(im, 11, .7)


def label(lines, bg, fg, seed, border=None):
    im, d = canvas((*bg, 0)); d.rounded_rectangle((10, 50, 246, 206), 10, fill=(*bg, 255), outline=border and (*border, 255), width=6)
    n = len(lines)
    for i, (t, h) in enumerate(lines): d.text((128, 128 + (i - (n - 1) / 2) * 62), t, (*fg, 255), font(h), anchor='mm')
    return worn(im, seed, .25)


def warn():
    im, d = canvas((235, 180, 20, 0)); d.polygon([(128, 18), (244, 226), (12, 226)], fill=(20, 20, 20, 255)); d.polygon([(128, 48), (220, 212), (36, 212)], fill=(235, 180, 20, 255))
    d.polygon([(138, 90), (104, 160), (128, 160), (116, 204), (154, 142), (130, 142), (146, 90)], fill=(20, 20, 20, 255)); return worn(im, 12, .3)


def stencil(t, seed, col=(30, 32, 38)):
    im, d = canvas((*col, 0)); d.text((128, 128), t, (*col, 240), font(150 if len(t) < 3 else 92 if len(t) < 5 else 52), anchor='mm')
    for x in range(40, 230, 46): d.rectangle((x, 0, x + 4, S), fill=(*col, 0))
    return worn(im, seed, .6)


def patch_():
    im, d = canvas((20, 50, 120, 0)); d.ellipse((14, 14, 242, 242), fill=(235, 235, 230, 255)); d.ellipse((26, 26, 230, 230), fill=(18, 44, 110, 255))
    d.ellipse((70, 60, 186, 176), fill=(200, 90, 40, 255)); d.arc((40, 90, 216, 150), 160, 380, fill=(240, 240, 240, 255), width=6)
    d.text((128, 200), 'ARES III', (240, 240, 240, 255), font(34), anchor='mm'); return worn(im, 13, .2)


def poster(seed, kind):
    im, d = canvas((240, 240, 235, 255)); g = np.random.default_rng(seed)
    if kind == 0:  # mission poster
        a = np.zeros((S, S, 3)); a[:] = np.array([.05, .07, .16]); a += (np.random.default_rng(1).random((S, S)) > .995)[..., None] * .8
        disc = rr < .55; sh = np.clip(1 - np.hypot(xx + .25, yy + .3), 0, 1) * (.8 + .15 * noise(3)); a[disc] = (np.array([.85, .42, .2]) * sh[..., None])[disc]
        im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).convert('RGBA'); d = ImageDraw.Draw(im)
        d.text((128, 222), 'ARES  PROGRAM', (240, 235, 225, 255), font(34), anchor='mm'); d.text((128, 30), 'TO MARS', (240, 200, 150, 255), font(30), anchor='mm')
    elif kind == 1:  # chart
        d.rectangle((0, 0, S, 40), fill=(30, 70, 130, 255)); d.text((14, 20), 'MISSION TIMELINE', (255, 255, 255, 255), font(24), anchor='lm')
        for i in range(9):
            x = int(g.uniform(20, 120)); d.rectangle((x, 56 + i * 21, x + int(g.uniform(40, 110)), 68 + i * 21), fill=[(200, 80, 50), (50, 120, 180), (80, 150, 90)][i % 3] + (255,))
    else:  # notice board
        d.rectangle((0, 0, S, S), fill=(150, 110, 70, 255))
        for i in range(9):
            x, y = 14 + (i % 3) * 80 + int(g.integers(-5, 5)), 14 + (i // 3) * 80 + int(g.integers(-5, 5)); c = [(245, 245, 240), (250, 230, 120), (170, 210, 240), (250, 180, 180)][int(g.integers(4))]
            d.rectangle((x, y, x + 64, y + 68), fill=(*c, 255))
            for k in range(6): d.line((x + 8, y + 14 + k * 9, x + int(g.uniform(30, 58)), y + 14 + k * 9), fill=(70, 70, 80, 255), width=2)
            d.ellipse((x + 28, y + 2, x + 36, y + 10), fill=(200, 30, 30, 255))
    return im


def notes():
    im, d = canvas((250, 230, 120, 0)); g = np.random.default_rng(5)
    for i in range(7):
        x, y = int(g.uniform(10, 180)), int(g.uniform(10, 180)); c = [(250, 230, 110), (250, 170, 170), (160, 220, 170)][i % 3]
        d.rectangle((x, y, x + 60, y + 60), fill=(*c, 255))
        for k in range(4): d.line((x + 8, y + 14 + k * 11, x + int(g.uniform(25, 52)), y + 14 + k * 11), fill=(50, 50, 70, 255), width=2)
    return im


def grate():
    im, d = canvas((30, 30, 32, 0)); d.rectangle((12, 12, 244, 244), fill=(90, 92, 95, 255)); d.rectangle((24, 24, 232, 232), fill=(12, 12, 13, 255))
    for i in range(12): d.rectangle((30 + i * 17, 24, 38 + i * 17, 232), fill=(110, 112, 115, 255))
    d.rectangle((24, 124, 232, 132), fill=(110, 112, 115, 255)); return im


def tape():
    im, d = canvas((150, 152, 155, 0))
    for a, o in ((20, 0), (-35, 20), (80, -10)):
        t = Image.new('RGBA', (S, S), (150, 152, 155, 0)); ImageDraw.Draw(t).rectangle((30, 108 + o, 226, 148 + o), fill=(150, 152, 155, 255)); im.alpha_composite(t.rotate(a, Image.BICUBIC))
    return worn(im, 14, .1)


def ring():
    a = (ss(.9, .86, rr) * ss(.74, .78, rr)) + ((abs(xx) < .05) | (abs(yy) < .05)) * (rr < .5)
    return worn(rgba((.9, .88, .8), a * .9), 15, .7)


def exit_(): return label([('EXIT', 110)], (20, 130, 60), (245, 245, 245), 16)


CELLS = [stain, scorch, dust, oil, drips, cracks, scuffs, hazard, arrow, warn,
         lambda: label([('CAUTION', 64), ('HIGH VOLTAGE', 40)], (235, 180, 20), (20, 20, 20), 17, (20, 20, 20)),
         lambda: label([('AIRLOCK', 70), ('CHECK SEAL', 38)], (225, 225, 220), (170, 30, 25), 18, (170, 30, 25)),
         lambda: stencil('03', 19), lambda: stencil('ARES', 20), patch_, lambda: poster(1, 0), lambda: poster(2, 1), lambda: poster(3, 2),
         notes, grate, tape, ring, exit_, lambda: label([('O2', 80), ('NO SMOKING', 36)], (30, 110, 60), (245, 245, 245), 21),
         lambda: stencil('KEEP CLEAR', 22, (220, 170, 30))]

if __name__ == '__main__':
    out = sys.argv[1]; n = 5; A = Image.new('RGBA', (S * n, S * n))
    for i, f in enumerate(CELLS): A.paste(f(), ((i % n) * S, (i // n) * S))
    a = np.asarray(A).astype(np.float32)
    # bleed colour into clear texels so that filtering leaves no dark fringe
    solid = a[..., 3] > 8; _, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True); a[..., :3] = a[iy, ix, :3]
    os.makedirs(f'{out}/t', exist_ok=True); p = f'{out}/t/decals.webp'
    Image.fromarray(a.astype(np.uint8), 'RGBA').save(p, quality=78, alpha_quality=70, method=5, exact=True); print(p, os.path.getsize(p) // 1024, 'KB')
