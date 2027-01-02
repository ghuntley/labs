# Paints the atlas of decals laid over floors and walls: cracks, stains, grates, markings, posters.
#   python3 tests/feed/art/decals.py
# Writes assets/tex/decals.webp (colour and coverage) and decals_n.webp (normal x, normal y, roughness).
# Cell order must match DECALS in games/feed/js/clutter.js.
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/feed')
N = 256
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N
X, Y = xx - .5, yy - .5
R = np.hypot(X, Y)
rng = np.random.default_rng(7)


def nz(s, seed=None):
    a = ndimage.gaussian_filter(rng.standard_normal((N, N)), s, mode='wrap'); return a / a.std()
def fbm(): return nz(16) * .55 + nz(6) * .3 + nz(2) * .15
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def canvas(): im = Image.new('L', (N * 2, N * 2)); return im, ImageDraw.Draw(im)
def arr(im, blur=0):
    im = im.resize((N, N), Image.LANCZOS)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, np.float32) / 255
def rgb(c): return np.ones((N, N, 3), np.float32) * np.array(c, np.float32)
def mix(a, b, t): return a * (1 - t[..., None]) + np.asarray(b, np.float32) * t[..., None]
def full(v): return np.full((N, N), v, np.float32)
EDGE = ss(.5, .4, R)
BOX = ss(0, .03, np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)))


def crack():
    im, d = canvas()
    def walk(x, y, a, L, w, depth):
        for _ in range(L):
            a += rng.normal(0, .35); nx, ny = x + math.cos(a) * 9, y + math.sin(a) * 9
            d.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w))); x, y = nx, ny; w *= .97
            if depth and rng.random() < .12: walk(x, y, a + rng.choice([-1, 1]) * rng.uniform(.5, 1.1), L // 2, w * .7, depth - 1)
    for k in range(4): walk(256, 256, k * 1.57 + rng.uniform(-.5, .5), 26, 7, 2)
    c = arr(im); halo = arr(im, 6)
    a = np.clip(c * .95 + halo * .5, 0, 1) * EDGE
    return rgb((.05, .045, .04)), a, -c, full(.9)


def oil():
    f = fbm(); m = ss(.36, .22, R + f * .06)
    for _ in range(9):
        cx, cy, r = rng.uniform(-.35, .35), rng.uniform(-.35, .35), rng.uniform(.01, .04)
        m = np.maximum(m, ss(r, r * .6, np.hypot(X - cx, Y - cy)))
    ring = ss(.1, .0, np.abs(R + f * .06 - .27)) * .3
    hue = .5 + .5 * np.sin(f[..., None] * 5 + np.array([0, 2, 4]))
    c = rgb((.03, .03, .035)) + hue * .05 * m[..., None]
    return c, np.clip(m * (.35 + .2 * ss(-1, 1, nz(10))) + ring * .3, 0, .8) * EDGE, m * .1, 1 - m * .75


def stain():
    f = fbm(); d = R + f * .08
    body = ss(.38, .25, d); rim = np.exp(-((d - .32) / .025) ** 2)
    a = (body * .22 + rim * .3) * (.7 + .3 * nz(4)) * EDGE
    return rgb((.28, .2, .12)), np.clip(a, 0, 1), body * .05, full(.7)


def spill():
    f = fbm(); d = np.hypot(X * .8, Y * 1.2) + f * .07
    m = ss(.3, .27, d)
    for _ in range(12):
        a_, r_ = rng.uniform(0, 6.3), rng.uniform(.3, .42); s = rng.uniform(.008, .025)
        m = np.maximum(m, ss(s, s * .7, np.hypot(X - math.cos(a_) * r_, Y - math.sin(a_) * r_)))
    return rgb((.3, .17, .08)), m * (.25 + .2 * ss(.2, .29, d)) * EDGE, ndimage.gaussian_filter(m, 2) * .6, 1 - m * .9


def manhole():
    disc = ss(.44, .43, R); inner = ss(.38, .37, R)
    g = ((np.sin((X + Y) * 90) > .3) ^ (np.sin((X - Y) * 90) > .3)).astype(np.float32)
    g = ndimage.gaussian_filter(g, .8) * ss(.34, .33, R)
    ring = np.exp(-((R - .2) / .012) ** 2)
    h = disc * .5 + inner * -.2 + g * .4 + ring * .4
    rust = ss(.3, 1.5, fbm())
    c = mix(rgb((.2, .2, .21)) * (.7 + .6 * g[..., None]), (.35, .2, .12), rust * .6)
    c = c * (1 - np.exp(-((R - .385) / .01) ** 2)[..., None] * .8)
    return c, disc, h, .55 + rust * .3


def grate():
    o = np.maximum(np.abs(X), np.abs(Y)); frame = ss(.42, .41, o); inner = ss(.36, .35, o)
    bars = ss(.3, .5, np.abs(np.sin(X * 50)))
    c = mix(rgb((.25, .25, .26)), (.02, .02, .02), inner * (1 - bars))
    c *= (.8 + .3 * nz(3))[..., None]
    return c, frame, frame * .6 - inner * (1 - bars) * .8, full(.6)


def scuff():
    im, d = canvas()
    for _ in range(40):
        x, y = rng.normal(256, 70, 2); a = rng.normal(.3, .4); L = rng.uniform(20, 90); b = rng.normal(0, .01)
        pts = [(x + math.cos(a + b * t) * t, y + math.sin(a + b * t) * t) for t in range(0, int(L), 6)]
        d.line(pts, fill=int(rng.uniform(60, 200)), width=int(rng.uniform(2, 7)))
    m = arr(im, 1.2) * (.6 + .4 * ss(-1, 1, nz(2)))
    return rgb((.08, .08, .08)), m * .55 * EDGE, -m * .2, full(.6)


def worn(mask, c, k=.85, wear=1.):
    w = ss(-2.4, -.8, fbm() * 1.3 * wear + nz(1) * .5 * wear + (1 - wear))
    return rgb(c) * (.85 + .15 * nz(3))[..., None], mask * w * k, mask * .15, full(.6)


def arrow():
    im, d = canvas(); d.polygon([(256, 40), (420, 230), (310, 230), (310, 470), (202, 470), (202, 230), (92, 230)], fill=255)
    return worn(arr(im), (.85, .85, .8))


def hazard():
    band = ((np.abs(Y) < .14) & (np.abs(X) < .47)).astype(np.float32)
    st = ss(-.1, .1, np.sin((X + Y) * 40))
    c, a, h, r = worn(band, (1, 1, 1), .9)
    return c * mix(rgb((.9, .7, .08)), (.06, .06, .06), st), a, h, r


def pad():
    """Landing mark for upcars."""
    ring = ss(.03, .02, np.abs(R - .4)) + ss(.015, .008, np.abs(R - .3)) * (np.sin(np.arctan2(Y, X) * 12) > 0)
    chev = sum(ss(.03, .02, np.abs(np.abs(X) * .8 + Y - o)) * (np.abs(X) < .16) for o in (-.06, .06, .18))
    return worn(np.clip(ring + chev, 0, 1), (.9, .75, .2))


def leaves():
    im = Image.new('RGBA', (N * 2, N * 2)); d = ImageDraw.Draw(im)
    for _ in range(70):
        x, y = rng.normal(256, 80, 2); a = rng.uniform(0, 6.3); L = rng.uniform(14, 26)
        col = [(160, 80, 30), (190, 130, 40), (130, 55, 25), (110, 80, 45), (170, 150, 60)][rng.integers(5)]
        pts = [(x + math.cos(a) * L * t - math.sin(a) * L * .45 * math.sin(math.pi * (t + 1) / 2) * s, y + math.sin(a) * L * t + math.cos(a) * L * .45 * math.sin(math.pi * (t + 1) / 2) * s) for s in (1, -1) for t in (np.linspace(-1, 1, 7) if s > 0 else np.linspace(1, -1, 7))]
        k = rng.uniform(.7, 1.1); d.polygon(pts, fill=tuple(int(v * k) for v in col) + (255,))
    A = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    return A[..., :3], A[..., 3] * EDGE, A[..., 3] * .4, full(.8)


def drips():
    """Run-off streaking down from the top edge."""
    col = ndimage.gaussian_filter1d(rng.standard_normal(N), 3); col /= col.std()
    length = .25 + .6 * ss(-1, 1.5, ndimage.gaussian_filter1d(rng.standard_normal(N), 6) * 4)
    m = ss(0, .3, length[None, :] - yy) * ss(-.8, 1.2, col)[None, :]
    m = np.maximum(m, ss(.15, 0, yy) * .6) * (.7 + .3 * nz(3))
    m *= ss(0, .2, xx) * ss(1, .8, xx) * ss(0, .03, yy)
    return rgb((.12, .1, .08)), np.clip(m * .6, 0, 1), m * .05, full(.8)


def moss():
    f = fbm(); m = ss(.1, .9, f * 1.5 + (yy - .55) * 4) * ss(0, .15, xx) * ss(1, .85, xx) * ss(1, .97, yy)
    m *= .6 + .4 * ss(-1, 1, nz(1.5))
    return mix(rgb((.14, .2, .07)), (.25, .28, .1), ss(-1, 1, nz(5))), m * .8, m * .5 + nz(1.5) * .1 * m, full(.95)


def vent():
    o = np.maximum(np.abs(X) * .8, np.abs(Y)); frame = ss(.36, .35, o); inner = ss(.31, .30, o)
    slat = (yy * 14) % 1
    c = mix(rgb((.55, .56, .58)), (.1, .1, .1), inner * (1 - slat) * .95)
    for sx in (-1, 1):
        for sy in (-1, 1): c *= (1 - .6 * ss(.015, .01, np.hypot(X - sx * .41, Y - sy * .33)))[..., None]
    return c, frame, frame * .5 + inner * (slat - .7) * .6, full(.45)


def poster(bg, fg, kind):
    im = Image.new('RGB', (N, N), bg); d = ImageDraw.Draw(im)
    cx, cy = 128, 100
    if kind == 0:
        d.polygon([(cx + math.cos(a) * (70 if i % 2 else 52), cy + math.sin(a) * (70 if i % 2 else 52)) for i, a in enumerate(np.linspace(0, 6.283, 29)[:-1])], fill=fg)
        d.ellipse((cx - 30, cy - 30, cx + 30, cy + 30), fill=bg)
    elif kind == 1:
        d.ellipse((cx - 60, cy - 60, cx + 60, cy + 60), fill=fg)
        for s in (-1, 1): d.ellipse((cx + s * 22 - 8, cy - 25, cx + s * 22 + 8, cy - 3), fill=bg)
        d.arc((cx - 35, cy - 30, cx + 35, cy + 38), 20, 160, fill=bg, width=9)
    else:
        d.polygon([(cx + 15, cy - 70), (cx - 40, cy + 10), (cx - 3, cy + 10), (cx - 18, cy + 70), (cx + 42, cy - 15), (cx + 5, cy - 15)], fill=fg)
    for i, w in enumerate((150, 110, 130)): d.rectangle((128 - w / 2, 185 + i * 18, 128 + w / 2, 195 + i * 18 - (i > 0) * 4), fill=fg)
    c = np.asarray(im, np.float32) / 255
    f = fbm(); inside = ((np.abs(X) < .36) & (np.abs(Y) < .46)).astype(np.float32)
    # a torn corner and general fading
    tear = ss(.0, .03, (X * .8 + Y) * -1 + .5 + f * .08)
    c = mix(c, (.8, .78, .72), .18 + .15 * ss(-1, 1, nz(8)))
    return c, inside * tear, inside * .2 + nz(6) * .08, full(.7)


def tag():
    """An abstract spray-painted squiggle."""
    im, d = canvas(); t = np.linspace(0, 1, 200)
    x = 70 + t * 370 + 30 * np.sin(t * 25); y = 256 + 80 * np.sin(t * 13) * np.cos(t * 5) + 20 * np.sin(t * 40)
    d.line(list(zip(x, y)), fill=255, width=16, joint='curve')
    for k in range(5):
        i = rng.integers(20, 180); d.line([(x[i], y[i]), (x[i], y[i] + rng.uniform(30, 90))], fill=200, width=4)
    m = np.clip(arr(im, 1) + arr(im, 7) * .4, 0, 1)
    return mix(rgb((.9, .15, .5)), (.1, .7, .9), ss(.3, .7, xx + nz(10) * .1)), m * .85 * BOX, m * .05, full(.6)


def gum():
    im, d = canvas()
    for _ in range(30):
        x, y = rng.normal(256, 90, 2); r = rng.uniform(4, 10); d.ellipse((x - r, y - r, x + r, y + r), fill=int(rng.uniform(120, 255)))
    m = arr(im, .8)
    return rgb((.12, .12, .12)), m * .6 * EDGE, m * .3, full(.7)


def patch_():
    """A repair in the road."""
    o = np.maximum(np.abs(X) * .9, np.abs(Y) * 1.3) + nz(8) * .01
    m = ss(.4, .39, o); seam = np.exp(-((o - .395) / .012) ** 2)
    c = rgb((.1, .1, .105)) * (1 + .25 * nz(1))[..., None] * (1 - seam[..., None] * .7)
    return c, np.clip(m * .7 + seam * .8, 0, 1), m * .3 + seam * .3, .8 - seam * .4


def dirt():
    f = fbm(); m = ss(.42, .1, R + f * .1) * (.6 + .4 * ss(-1.5, 1.5, nz(3)))
    return rgb((.25, .2, .14)), m * .6 * EDGE, m * nz(2) * .2, full(.95)


def prints():
    im, d = canvas()
    for i in range(6):
        x, y = 256 + (22 if i % 2 else -22), 60 + i * 75
        d.ellipse((x - 13, y - 24, x + 13, y + 8), fill=255); d.ellipse((x - 10, y + 12, x + 10, y + 30), fill=255)
    m = arr(im, 1.5)
    return rgb((.2, .22, .28)), m * .45, -m, full(.8)


def stickers():
    im = Image.new('RGBA', (N * 2, N * 2)); d = ImageDraw.Draw(im)
    cols = [(240, 50, 130), (40, 190, 240), (250, 200, 40), (90, 220, 110), (160, 80, 240)]
    for i in range(7):
        x, y = rng.uniform(110, 400, 2); r = rng.uniform(35, 60); c = cols[i % 5] + (255,)
        d.ellipse((x - r - 6, y - r - 6, x + r + 6, y + r + 6), fill=(245, 245, 245, 255)); d.ellipse((x - r, y - r, x + r, y + r), fill=c)
        d.polygon([(x + math.cos(a) * r * (.7 if k % 2 == 0 else .3), y + math.sin(a) * r * (.7 if k % 2 == 0 else .3)) for k, a in enumerate(np.linspace(0, 6.283, 11)[:-1])], fill=(255, 255, 255, 255))
    A = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    return A[..., :3], A[..., 3], A[..., 3] * .2, full(.35)


def notice():
    """A pinned-up notice: lines that suggest type without spelling anything."""
    c = rgb((.92, .92, .9)); inside = ((np.abs(X) < .33) & (np.abs(Y) < .43)).astype(np.float32)
    head = ((np.abs(X) < .27) & (np.abs(Y + .32) < .05)).astype(np.float32); c = mix(c, (.15, .4, .75), head)
    for i in range(11):
        w = rng.uniform(.3, .54); row = ((X > -.27) & (X < -.27 + w) & (np.abs(Y - (-.2 + i * .05)) < .008)).astype(np.float32); c = mix(c, (.4, .4, .42), row)
    return c, inside, inside * .15, full(.7)


def cross():
    """A wayfinding stripe with a medical cross."""
    disc = ss(.42, .41, R); pl = (((np.abs(X) < .08) & (np.abs(Y) < .25)) | ((np.abs(Y) < .08) & (np.abs(X) < .25))).astype(np.float32)
    c, a, h, r = worn(disc, (1, 1, 1), .8, .3)
    return c * mix(rgb((.2, .55, .75)), (.95, .95, .95), pl), a, h, r


def floorstar():
    a_ = np.arctan2(Y, X); rr = .3 + .1 * np.cos(a_ * 8)
    m = ss(.015, .005, np.abs(R - rr)) + ss(.2, .19, R) * ss(.1, .11, R)
    return worn(np.clip(m, 0, 1), (.95, .3, .6), .8, .3)


CELLS = [crack, oil, stain, spill, manhole, grate, scuff, arrow, hazard, pad, leaves, drips, moss, vent,
         lambda: poster((220, 40, 90), (255, 230, 80), 0), lambda: poster((30, 120, 200), (255, 255, 255), 1),
         lambda: poster((250, 190, 30), (40, 30, 60), 2), tag, gum, patch_, dirt, prints, stickers, notice, cross, floorstar]
COLS, ROWS = 6, 5

if __name__ == '__main__':
    C = np.zeros((ROWS * N, COLS * N, 4), np.float32); M = np.zeros((ROWS * N, COLS * N, 3), np.float32); M[...] = (.5, .5, .8)
    for i, f in enumerate(CELLS):
        c, a, h, r = f()
        a = np.clip(a, 0, 1) * BOX
        # bleed colour outward so filtering leaves no dark fringe
        idx = ndimage.distance_transform_edt(a < .05, return_distances=False, return_indices=True)
        c = np.clip(c, 0, 1)[idx[0], idx[1]]
        gy, gx = np.gradient(ndimage.gaussian_filter(h.astype(np.float32), .7) * 4)
        y0, x0 = i // COLS * N, i % COLS * N
        C[y0:y0 + N, x0:x0 + N] = np.dstack([c, a])
        M[y0:y0 + N, x0:x0 + N] = np.dstack([.5 - gx * .5, .5 + gy * .5, np.broadcast_to(r, (N, N))])
    Image.fromarray((C * 255).astype(np.uint8), 'RGBA').save(f'{GAME}/assets/tex/decals.webp', quality=88, method=6, exact=True)
    Image.fromarray((np.clip(M, 0, 1) * 255).astype(np.uint8)).resize((COLS * N // 2, ROWS * N // 2), Image.LANCZOS).save(f'{GAME}/assets/tex/decals_n.webp', quality=85)
