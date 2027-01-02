# Paints the decal atlas: cracks, stains, drips, tracks, leaves, posters, stencils and fittings.
#   python3 tests/time-enough-for-love/art/decals.py
# assets/tex/decals.webp is 4 x 4 cells of 256 px, in the order named by DECALS in js/clutter.js.
import os, math, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../games/time-enough-for-love/assets/tex/decals.webp')
S = 512
R = np.random.default_rng(7)
Y, X = np.mgrid[0:S, 0:S].astype(np.float32) / (S - 1) * 2 - 1
RAD = np.hypot(X, Y)


def fbm(scale=8, octaves=5, seed=0):
    r = np.random.default_rng(seed); out = np.zeros((S, S), np.float32); a = 1; tot = 0
    for o in range(octaves):
        n = int(scale * 2 ** o)
        g = r.random((n + 3, n + 3)).astype(np.float32)
        z = ndimage.zoom(g, S / n, order=3)[:S, :S]
        out += z * a; tot += a; a *= .55
    out /= tot
    return (out - out.min()) / (out.max() - out.min())


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def canvas(): im = Image.new('L', (S, S), 0); return im, ImageDraw.Draw(im)
def arr(im, blur=0): return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)) if blur else im, np.float32) / 255
def solid(c, a, var=None):
    rgb = np.ones((S, S, 3), np.float32) * np.array(c, np.float32)
    if var is not None: rgb *= var[..., None]
    return np.dstack([rgb, a])
def font(n, kind='LiberationSerif-Bold'):
    f = glob.glob(f'/usr/share/fonts/**/{kind}.ttf', recursive=True) or glob.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True)
    return ImageFont.truetype(f[0], n) if f else ImageFont.load_default()


def crack():
    im, d = canvas()
    def run(x, y, a, L, w, depth):
        while L > 0 and w > .6:
            a += R.normal(0, .3); s = R.uniform(8, 20); nx, ny = x + math.cos(a) * s, y + math.sin(a) * s
            if not (30 < nx < S - 30 and 30 < ny < S - 30): break
            d.line([x, y, nx, ny], fill=255, width=max(1, int(w))); x, y = nx, ny; L -= s; w *= .95
            if depth < 3 and R.random() < .2: run(x, y, a + R.choice([-1, 1]) * R.uniform(.5, 1.1), L * .6, w * .7, depth + 1)
    run(S * .5, 40, 1.57, 560, 8, 0); run(S * .5, S * .3, 2.6, 200, 5, 1)
    a = arr(im, .8); halo = arr(im, 10)
    return solid((.08, .07, .06), np.clip(a * .95 + halo * 1.2, 0, 1))


def stain():
    n = fbm(4, 5, 1); f = fbm(16, 3, 2)
    m = (1 - RAD * 1.25) + (n - .5) * .9
    body = ss(.05, .5, m); ring = ss(.0, .08, m) * (1 - ss(.08, .2, m))
    inner = ss(.4, .45, m) * (1 - ss(.45, .55, m))
    return solid((.22, .16, .09), np.clip(body * .45 * (.6 + .6 * f) + ring * .5 + inner * .25, 0, 1))


def drips():
    a = np.zeros((S, S), np.float32); n = fbm(12, 4, 3)
    for _ in range(46):
        x = R.normal(0, .38); L = R.uniform(.4, 1.8); w = R.uniform(.008, .05); top = -.92 + R.uniform(0, .08)
        t = (Y - top) / L; wob = x + .01 * np.sin(Y * 9 + x * 20)
        a = np.maximum(a, ss(w, 0, np.abs(X - wob) * (1 + np.clip(t, 0, 1))) * (t > 0) * (1 - ss(.3, 1, t)) * R.uniform(.4, 1))
    band = ss(-.95, -.85, Y) * (1 - ss(-.85, -.3, Y + (n - .5) * .4)) * (1 - ss(.4, .9, np.abs(X)))
    return solid((.12, .1, .08), np.clip(np.maximum(a, band * .8) * (.5 + .7 * n), 0, 1))


def scorch():
    n = fbm(6, 5, 4); ang = np.arctan2(Y, X)
    rays = ndimage.gaussian_filter1d(R.random(256), 2, mode='wrap'); rays = (rays - rays.min()) / np.ptp(rays)
    r = rays[((ang + np.pi) / (2 * np.pi) * 255).astype(int)]
    m = 1 - RAD * (1.5 - r * .45) + (n - .5) * .6
    return solid((.03, .025, .02), ss(.05, .7, m) * .95)


def puddle():
    n = fbm(3, 4, 5); m = (1 - RAD * 1.2) + (n - .5) * .8
    return solid((.05, .05, .05), ss(.15, .3, m) * .8 + ss(.0, .2, m) * .2)


def scuffs():
    im, d = canvas()
    for _ in range(160):
        cx, cy, r = R.uniform(60, 450), R.uniform(200, 700), R.uniform(150, 400); a = R.uniform(230, 300)
        d.arc([cx - r, cy - r, cx + r, cy + r], a, a + R.uniform(5, 25), fill=int(R.uniform(40, 160)), width=int(R.uniform(1, 4)))
    return solid((.1, .09, .08), arr(im, 1.6) * (1 - ss(.5, .95, RAD)) * (.5 + fbm(10, 3, 6)))


def prints():
    im, d = canvas()
    for i in range(4):
        x = S / 2 + (-34 if i % 2 else 34); y = 70 + i * 118
        d.ellipse([x - 17, y - 40, x + 17, y + 12], fill=255); d.rounded_rectangle([x - 13, y + 18, x + 13, y + 44], 8, fill=255)
    a = arr(im, 3) * (.6 + .6 * fbm(20, 3, 7))
    return solid((.1, .07, .04), np.clip(a, 0, 1))


def leaves():
    im = Image.new('RGBA', (S, S), (120, 80, 30, 0)); d = ImageDraw.Draw(im)
    for _ in range(90):
        a, r = R.uniform(0, 6.28), abs(R.normal(0, 95)); x, y = S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r
        if r > 215: continue
        t, L = R.uniform(0, 6.28), R.uniform(9, 18); c, s = math.cos(t), math.sin(t)
        pts = [(x + c * u * L - s * v * L, y + s * u * L + c * v * L) for u, v in [(-1, 0), (-.4, .45), (.3, .4), (1, 0), (.3, -.4), (-.4, -.45)]]
        k = R.uniform(.6, 1.1); base = [(150, 95, 35), (120, 70, 30), (165, 130, 50), (95, 90, 40), (130, 55, 25)][R.integers(5)]
        d.polygon(pts, fill=tuple(int(v * k) for v in base) + (255,))
        d.line([pts[0], pts[3]], fill=tuple(int(v * k * .6) for v in base) + (255,), width=1)
    return np.asarray(im, np.float32) / 255


def moss():
    n = fbm(5, 5, 8); f = fbm(40, 3, 9)
    m = (1 - RAD * 1.2) + (n - .5) * 1.1
    a = ss(.2, .55, m + (f - .5) * .6) * .85
    rgb = np.dstack([.16 + .12 * f, .22 + .16 * f, .06 + .04 * n]) * (.6 + .6 * n[..., None])
    return np.dstack([rgb, a])


def ruts():
    n = fbm(10, 4, 10); wob = .04 * np.sin(Y * 3)
    a = np.zeros((S, S), np.float32)
    for s in (-.55, .55): a = np.maximum(a, ss(.13, .04, np.abs(X - s - wob) + (n - .5) * .08))
    return solid((.12, .08, .05), a * (1 - ss(.5, .95, np.abs(Y))) * (.5 + .6 * n))


def poster(title, lines, ink, paper, seed, star=False):
    im = Image.new('RGB', (S, S), paper); d = ImageDraw.Draw(im)
    x0, x1, y0, y1 = 96, 416, 36, 476
    d.rectangle([x0 + 12, y0 + 12, x1 - 12, y1 - 12], outline=ink, width=5); d.rectangle([x0 + 22, y0 + 22, x1 - 22, y1 - 22], outline=ink, width=2)
    y = y0 + 40
    for i, t in enumerate(title):
        f = font(64 if len(t) < 7 else 46); d.text((S / 2, y), t, font=f, fill=ink, anchor='mt'); y += 70 if len(t) < 7 else 54
    d.line([x0 + 40, y + 4, x1 - 40, y + 4], fill=ink, width=3); y += 22
    if star:
        cx, cy = S / 2, y + 62
        d.polygon([(cx + math.sin(k * math.pi / 5) * (62 if k % 2 == 0 else 26), cy - math.cos(k * math.pi / 5) * (62 if k % 2 == 0 else 26)) for k in range(10)], fill=ink); y += 140
    for t in lines: d.text((S / 2, y), t, font=font(21), fill=(50, 40, 30), anchor='mt'); y += 36
    while y < y1 - 50:
        w = R.uniform(80, 125); d.line([S / 2 - w, y + 8, S / 2 + w, y + 8], fill=(90, 80, 65), width=5); y += 16
    rgb = np.asarray(im, np.float32) / 255
    n = fbm(6, 5, seed); f = fbm(24, 3, seed + 1)
    rgb = rgb * (.72 + .35 * n[..., None]) * np.array([1, .96, .88])
    edge = np.minimum.reduce([X * 256 + 256 - x0, x1 - (X * 256 + 256), Y * 256 + 256 - y0, y1 - (Y * 256 + 256)])
    tear = edge - 14 * f - 60 * ss(.6, 1, (X + Y) * .9 + (n - .5))
    rgb *= (.7 + .3 * ss(0, 40, tear))[..., None]
    return np.dstack([rgb, ss(0, 3, tear) * .97])


def stencil():
    im, d = canvas()
    d.text((S / 2, 150), 'C-07', font=font(150, 'LiberationSans-Bold'), fill=255, anchor='mm')
    for x in (150, 222, 300, 372): d.rectangle([x, 80, x + 8, 220], fill=0)
    d.rectangle([60, 250, 452, 262], fill=255)
    d.text((S / 2, 310), 'KEEP CLEAR', font=font(54, 'LiberationSans-Bold'), fill=255, anchor='mm')
    for k in range(3):
        x = 150 + k * 100; d.polygon([(x - 30, 370), (x, 370), (x + 40, 410), (x, 450), (x - 30, 450), (x + 10, 410)], fill=255)
    n = fbm(10, 4, 13)
    return solid((.9, .88, .82), arr(im, .7) * (.5 + .5 * ss(.25, .5, n)) * .9)


def hazard():
    band = (np.abs(Y) < .3) & (np.abs(X) < .94)
    st = ((X + Y) * 4) % 1 < .5
    rgb = np.where(st[..., None], np.array([.85, .62, .1]), np.array([.08, .08, .08])).astype(np.float32)
    n = fbm(12, 4, 14)
    return np.dstack([rgb * (.8 + .3 * n[..., None]), band * (.55 + .45 * ss(.3, .55, n))])


def manhole():
    g = (np.abs(((X + Y) * 7) % 1 - .5) < .12) | (np.abs(((X - Y) * 7) % 1 - .5) < .12)
    ring = (np.abs(RAD - .62) < .03) | (np.abs(RAD - .3) < .03) | (np.abs(RAD - .84) < .025)
    v = np.where(g & (RAD < .8), .32, .2) * np.where(ring, .45, 1.)
    n = fbm(10, 4, 15)
    rgb = np.dstack([v * 1.05, v, v * .95]) * (.7 + .5 * n[..., None]) + np.dstack([.08, .03, 0]) * ss(.55, .8, n)[..., None]
    return np.dstack([rgb, ss(.92, .9, RAD)])


def vent():
    box = (np.abs(X) < .9) & (np.abs(Y) < .6); inner = (np.abs(X) < .78) & (np.abs(Y) < .48)
    sl = ((Y * 9) % 1)
    v = np.where(inner, .05 + .3 * ss(.3, .9, sl), .42)
    for sx in (-.84, .84):
        for sy in (-.54, .54): v = np.where(np.hypot(X - sx, Y - sy) < .025, .15, v)
    n = fbm(10, 3, 16)
    return np.dstack([np.dstack([v, v, v * 1.03]) * (.8 + .3 * n[..., None]), box.astype(np.float32)])


CELLS = [crack, stain, drips, scorch, puddle, scuffs, prints, leaves, moss, ruts,
         lambda: poster(['ENLIST'], ['CAMP FUNSTON', 'SERVE YOUR COUNTRY'], (120, 30, 25), (222, 208, 176), 20, True),
         lambda: poster(['LAND', 'FOR SALE'], ['NEW BEGINNINGS', 'FREE WATER RIGHTS'], (30, 50, 80), (215, 200, 165), 30),
         stencil, hazard, manhole, vent]

if __name__ == '__main__':
    C = 256; atlas = np.zeros((C * 4, C * 4, 4), np.uint8)
    guard = ss(1., .94, np.maximum(np.abs(X), np.abs(Y)))
    for i, f in enumerate(CELLS):
        a = np.clip(f(), 0, 1).astype(np.float32); a[..., 3] *= guard
        # resize colour and coverage apart so edges keep their colour
        rgb = np.asarray(Image.fromarray((a[..., :3] * 255 + .5).astype(np.uint8)).resize((C, C), Image.LANCZOS))
        al = np.asarray(Image.fromarray((a[..., 3] * 255 + .5).astype(np.uint8)).resize((C, C), Image.LANCZOS))
        atlas[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = np.dstack([rgb, al])
    Image.fromarray(atlas, 'RGBA').save(OUT, quality=85, alpha_quality=90, method=6, exact=True)
    print(OUT, os.path.getsize(OUT))
