# Surface wear: a tiling map of imperfections and an atlas of decals.
#   python3 tests/jumper/art/wear.py
# wear.webp: r smudges and fingerprints, g scratches, b grime.
# decals.webp: 4x4 cells, see js/dress.js for their order.
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/jumper/assets/tex')
R = np.random.default_rng(11); rnd = random.Random(11)


def fbm(n, base=4, oct=5, aniso=(1, 1)):
    t = np.zeros((n, n), np.float32); a = .5; s = 0
    for o in range(oct):
        f = base * 2 ** o
        g = R.standard_normal((n, n)).astype(np.float32)
        g = ndimage.gaussian_filter(g, (n / f / 2 * aniso[0], n / f / 2 * aniso[1]), mode='wrap')
        t += a * g / (g.std() + 1e-9); s += a; a *= .55
    t /= s
    return np.clip(t * .35 + .5, 0, 1)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


N = 512
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
smudge = ss(.5, .8, fbm(N, 5)) * .7
for _ in range(26):  # fingerprints
    cx, cy, r = rnd.uniform(0, N), rnd.uniform(0, N), rnd.uniform(8, 18)
    dx = (xx - cx + N / 2) % N - N / 2; dy = (yy - cy + N / 2) % N - N / 2
    d = np.hypot(dx, dy * .75)
    smudge = np.maximum(smudge, ss(r, r * .5, d) * (.55 + .45 * np.sin(d * 2.2)) * .8)
im = Image.new('L', (N * 3, N * 3)); dr = ImageDraw.Draw(im)
for _ in range(170):
    x, y, a, L = rnd.uniform(0, N), rnd.uniform(0, N), rnd.gauss(.4, .5) if rnd.random() < .7 else rnd.uniform(0, 6.3), rnd.uniform(10, 90)
    v = rnd.randint(70, 255); bend = rnd.uniform(-.3, .3)
    pts = [(x + math.cos(a + bend * i / 6) * L * i / 6, y + math.sin(a + bend * i / 6) * L * i / 6) for i in range(7)]
    for ox in (0, N, 2 * N):
        for oy in (0, N, 2 * N): dr.line([(p + ox, q + oy) for p, q in pts], fill=v, width=1)
scr = np.asarray(im.crop((N, N, 2 * N, 2 * N)).filter(ImageFilter.GaussianBlur(.5)), np.float32) / 255
grime = ss(.35, .85, fbm(N, 4, 6)) * .8 + (R.random((N, N)) > .996) * .6
grime = np.clip(ndimage.gaussian_filter(grime, .6, mode='wrap'), 0, 1)
Image.fromarray((np.stack([smudge, np.clip(scr * 1.6, 0, 1), grime], -1) * 255).astype(np.uint8)).save(f'{OUT}/wear.webp', quality=85, method=6)

# ---------------------------------------------------------------- decals
S = 256
y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S
rad = np.hypot(x - .5, y - .5) * 2
border = ss(0, .06, np.minimum.reduce([x, y, 1 - x, 1 - y]))


def cell(rgb, a):
    c = np.ones((S, S, 4), np.float32)
    c[..., :3] = rgb; c[..., 3] = np.clip(a, 0, 1) * border
    return c


def crack(seed, w=3):
    r = random.Random(seed); im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    def go(px, py, a, n, w):
        for i in range(n):
            a += r.uniform(-.6, .6); nx, ny = px + math.cos(a) * 7, py + math.sin(a) * 7
            d.line([(px, py), (nx, ny)], fill=255, width=max(1, int(w))); px, py = nx, ny; w *= .95
            if w > 1.5 and r.random() < .15: go(px, py, a + r.choice((-1, 1)) * .9, n // 2, w * .7)
    go(S / 2, 20, 1.57, 30, w + 2)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255


def blob(k=.3, base=4, soft=.25): return ss(.0, soft, 1 - rad + (fbm(S, base) - .5) * k * 3 - .25)


def leak():
    cols = ndimage.gaussian_filter1d(R.random(S).astype(np.float32), 3)
    cols = (cols - cols.min()) / (cols.max() - cols.min())
    ln = ndimage.gaussian_filter1d(R.random(S).astype(np.float32), 6); ln = (ln - ln.min()) / (ln.max() - ln.min())
    a = ss(1., .3, y / (.25 + .7 * ln[None])) * ss(.3, .8, cols[None]) * ss(0, .25, np.minimum(x, 1 - x)) * ss(0, .05, y)
    return a * (.6 + .8 * fbm(S, 6))


def poster(bg, fg, kind):
    im = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(im)
    if kind == 0:
        d.ellipse((70, 50, 186, 166), fill=fg); d.polygon([(60, 170), (128, 90), (196, 170)], fill=(30, 30, 40))
    elif kind == 1:
        for i in range(6): d.rectangle((40, 40 + i * 16, 216, 48 + i * 16), fill=fg)
        d.rectangle((90, 30, 166, 150), fill=(240, 200, 60))
    else:
        d.rectangle((44, 40, 212, 120), fill=fg)
        for i in range(5): d.rectangle((50 + i * 33, 60 + (i % 2) * 15, 72 + i * 33, 110), fill=bg)
    for i in range(5): d.rectangle((50, 184 + i * 10, 50 + rnd.randint(80, 156), 188 + i * 10), fill=(40, 40, 44))
    c = np.asarray(im, np.float32) / 255
    n = fbm(S, 6); edge = np.minimum.reduce([x - .12, .88 - x, y - .04, .96 - y])
    a = ss(0, .01, edge + (n - .5) * .05) * (1 - ss(.86, .9, fbm(S, 5)))
    c = c * (.75 + .3 * fbm(S, 8))[..., None]
    return cell(c * .8 + .08, a * .95)


def leaves():
    im = Image.new('RGBA', (S, S), (90, 60, 30, 0)); d = ImageDraw.Draw(im)
    for _ in range(70):
        a, r_ = rnd.uniform(0, 6.3), rnd.random() ** .7 * 100
        px, py, s = 128 + math.cos(a) * r_, 128 + math.sin(a) * r_, rnd.uniform(4, 9)
        c = rnd.choice([(120, 70, 30), (150, 100, 40), (90, 60, 35), (110, 90, 40), (80, 75, 40)])
        t = rnd.uniform(0, 3.1)
        d.polygon([(px + math.cos(t + k * 1.5708) * s * (1 if k % 2 == 0 else .5), py + math.sin(t + k * 1.5708) * s * (1 if k % 2 == 0 else .5)) for k in range(4)], fill=c + (255,))
    return np.asarray(im, np.float32) / 255


def manhole():
    ring = ss(.9, .86, rad); g = ((np.sin((x + y) * 90) > .3) & (np.sin((x - y) * 90) > .3)).astype(np.float32)
    v = .16 + .08 * g * (rad < .72) + .1 * ((rad > .76) & (rad < .82)) + (fbm(S, 8) - .5) * .1
    return cell(np.stack([v, v * .95, v * .9], -1), ring)


def scuffs():
    im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    for _ in range(40):
        px, py, L = rnd.uniform(40, 180), rnd.uniform(70, 190), rnd.uniform(10, 50)
        d.line([(px, py), (px + L, py + rnd.uniform(-6, 6))], fill=rnd.randint(80, 200), width=rnd.randint(1, 4))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(1)), np.float32) / 255


def litter():
    im = Image.new('RGBA', (S, S), (150, 145, 135, 0)); d = ImageDraw.Draw(im)
    for _ in range(14):
        a, r_ = rnd.uniform(0, 6.3), rnd.random() * 90; px, py, s = 128 + math.cos(a) * r_, 128 + math.sin(a) * r_, rnd.uniform(5, 13)
        c = rnd.choice([(200, 196, 185), (170, 160, 140), (150, 60, 50), (60, 90, 130), (190, 170, 90)])
        t = rnd.uniform(0, 3)
        d.polygon([(px + math.cos(t + k * 1.5708 + .4) * s, py + math.sin(t + k * 1.5708 + .4) * s * .8) for k in range(4)], fill=c + (255,))
    return np.asarray(im, np.float32) / 255


def grate():
    inside = (abs(x - .5) < .36) & (abs(y - .5) < .24)
    frame = inside & ((abs(x - .5) > .32) | (abs(y - .5) > .2))
    slat = (y * 16) % 1
    v = np.where(frame, .3, .05 + .22 * slat) + (fbm(S, 8) - .5) * .08
    return cell(np.stack([v, v, v * 1.03], -1), inside.astype(np.float32))


n1, n2 = fbm(S, 4), fbm(S, 10)
stain = blob(.35, 4, .5)
ring = ss(.0, .15, stain) * (1 - ss(.3, .8, stain))
patch = ss(.0, .02, np.minimum.reduce([x - .15, .85 - x, y - .25, .75 - y]) + (n2 - .5) * .05)
cells = [
    cell((.05, .045, .04), crack(1) * .85),                       # 0 crack
    cell((.05, .045, .04), crack(7, 4) * .85),                    # 1 crack
    cell((.14, .1, .06), stain * .22 + ring * .12),               # 2 water stain
    cell((.08, .07, .06), leak() * .6),                           # 3 leak
    cell((.03, .03, .035), blob(.25, 4, .6) * (.3 + .4 * n1)),           # 4 oil
    cell((.25, .14, .06), leak() * .7),                           # 5 rust run
    poster((220, 205, 170), (170, 50, 40), 0),                    # 6
    poster((60, 90, 120), (220, 220, 210), 1),                    # 7
    poster((225, 220, 210), (40, 60, 50), 2),                     # 8
    leaves(),                                                     # 9
    manhole(),                                                    # 10
    cell((.06, .06, .06), scuffs() * .6),                         # 11
    litter(),                                                     # 12
    cell((.1, .1, .11), patch * (.5 + .2 * n2)),                  # 13 asphalt patch
    cell((.16, .2, .08), blob(.6, 5) * ss(.35, .7, n2) * .7),     # 14 moss
    grate(),                                                      # 15 vent
]
atlas = np.zeros((S * 4, S * 4, 4), np.float32)
for i, c in enumerate(cells): atlas[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = c
Image.fromarray((np.clip(atlas, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/decals.webp', quality=85, method=6, exact=True)
