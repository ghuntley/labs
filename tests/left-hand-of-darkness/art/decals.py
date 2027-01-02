# Draws the marks that age a surface.
#   python3 tests/left-hand-of-darkness/art/decals.py
# wear.webp (tiling): r smudges, g scratches, b chips and specks.
# decals.webp: 4x4 atlas read by js/gfx/dressing.js. Each cell holds a multiplier in rgb around mid grey
# (0.5 leaves the surface alone, darker stains it, lighter bleaches it), so decals keep the light beneath them.
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../games/left-hand-of-darkness/assets/tex')
R = np.random.default_rng(11)


def fbm(n, cells=4, octaves=5, wrap=True, seed=0, aniso=(1, 1)):
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        cy, cx = max(1, int(cells * 2 ** o * aniso[0])), max(1, int(cells * 2 ** o * aniso[1]))
        if max(cy, cx) > n: break
        g = r.random((cy, cx)).astype(np.float32)
        z = ndimage.zoom(np.tile(g, (3, 3)) if wrap else g, (n / cy, n / cx), order=3, mode='grid-wrap' if wrap else 'nearest', grid_mode=True)
        if wrap: z = z[n:2 * n, n:2 * n]
        out += z[:n, :n] * amp; tot += amp; amp *= .55
    out /= tot
    return (out - out.min()) / (out.max() - out.min() + 1e-6)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def canvas(n): im = Image.new('L', (n, n), 0); return im, ImageDraw.Draw(im)
def arr(im, blur=0): return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)) if blur else im, np.float32) / 255


def wear(n=512):
    smudge = ss(.3, .85, fbm(n, 4, 6, seed=1)) * .6 + fbm(n, 16, 4, seed=2) * .4
    im, d = canvas(n)
    for _ in range(170):
        x, y = R.random(2) * n; a = R.normal(.6, .5) if R.random() < .7 else R.random() * 6.3; L = R.uniform(8, 90); bend = R.normal(0, .01)
        pts = []
        for k in range(8):
            pts.append((x, y)); x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; a += bend * 8
        v = int(R.uniform(70, 255))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=1 if L < 60 else 2)
    scr = arr(im, .5) * 1.6
    chips = fbm(n, 12, 5, seed=3)
    speck = ndimage.gaussian_filter((R.random((n, n)) > .9985).astype(np.float32), 1.2, mode='wrap') * 9
    c = np.clip(chips * .85 + speck, 0, 1)
    Image.fromarray((np.stack([smudge, scr, c], -1).clip(0, 1) * 255).astype(np.uint8)).save(f'{OUT}/wear.webp', quality=85, method=6)


N = 256
yy, xx = (np.mgrid[0:N, 0:N] + .5) / N * 2 - 1
rr = np.hypot(xx, yy)
fade = ss(1, .8, np.maximum(abs(xx), abs(yy)))


def crack(seed, branches=5):
    r = np.random.default_rng(seed); im, d = canvas(N * 2)
    def walk(x, y, a, L, w, depth):
        for _ in range(int(L / 6)):
            a += r.normal(0, .35); nx, ny = x + math.cos(a) * 6, y + math.sin(a) * 6
            if math.hypot(nx - N, ny - N) > N * .85: return
            d.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w))); x, y = nx, ny; w *= .985
            if depth < 2 and r.random() < .07: walk(x, y, a + r.choice((-1, 1)) * r.uniform(.5, 1.1), L * .5, w * .7, depth + 1)
    for i in range(branches): walk(N, N, i / branches * 6.28 + r.uniform(-.4, .4), 260, 5, 0)
    c = arr(im.resize((N, N), Image.LANCZOS))
    halo = ndimage.gaussian_filter(c, 5) * 3
    return -.42 * c - .08 * np.clip(halo, 0, 1) + .06 * np.roll(c, 2, 0) * (1 - c)


def blob(seed, size=.6, rough=.5):
    f = fbm(N, 4, 6, False, seed); g = fbm(N, 10, 4, False, seed + 50); return ss(size + .1, size - .6, rr + (f - .5) * rough + (g - .5) * .25), f * .6 + g * .4


def tint(k, col):
    """k in 0..1 darkens or lightens toward col (multipliers around 1)."""
    return 1 + (np.array(col, np.float32) - 1) * np.clip(k, 0, 1)[..., None]


def grey(v): return np.repeat((1 + v)[..., None], 3, -1)


def cells():
    out = []
    # 0, 1 cracks
    out.append(grey(crack(1))); out.append(grey(crack(5, 3)))
    # 2 damp stain with a tide line
    b, f = blob(3, .7, .7); edge = ss(.1, .3, b) * ss(.6, .35, b)
    out.append(tint(b * (.4 + .6 * f) + edge * .25, (.66, .64, .62)))
    # 3 soot
    b, f = blob(4, .75, .6); out.append(tint(b * (.6 + .5 * f), (.25, .23, .22)))
    # 4 drips running down from the top
    s = fbm(N, 10, 4, False, 6, (.12, 1.6)); L = fbm(N, 6, 2, False, 7, (.2, 1.5))
    t = (yy + 1) / 2; k = ss(.45, .7, s) * ss(L * 1.1 + .1, L * .4, t) * ss(.95, .5, abs(xx)) * ss(0, .06, t)
    out.append(tint(k * .9, (.5, .47, .43)))
    # 5 moss
    b, f = blob(8, .65, .9); g = fbm(N, 24, 3, False, 9); out.append(tint(ss(.15, .8, b * (.2 + 1.3 * g)), (.62, .74, .5)))
    # 6 footprints along v
    im, d = canvas(N)
    for i in range(6):
        x = N / 2 + (14 if i % 2 else -14) + R.normal(0, 2); y = 22 + i * 42
        d.ellipse([x - 7, y - 14, x + 7, y + 4], fill=255); d.ellipse([x - 5.5, y + 5, x + 5.5, y + 15], fill=255)
    p = arr(im, 1.6); rim = np.clip(ndimage.gaussian_filter(p, 4) * 1.5 - p, 0, 1)
    out.append(tint(p, (.55, .62, .76)) * tint(rim, (1.12, 1.12, 1.12)))
    # 7 ruts along v
    f = fbm(N, 8, 4, False, 10, (.3, 2)); k = np.exp(-((abs(xx) - .45 + (f - .5) * .08) / .09) ** 2) * ss(1, .5, abs(yy)) * (.6 + .6 * f)
    out.append(tint(k, (.6, .58, .58)))
    # 8 puddle / wet patch
    b, f = blob(12, .6, .6); out.append(tint(ss(.35, .6, b) * .6 + b * .4, (.6, .62, .66)))
    # 9 frost
    b, f = blob(13, .7, .8); g = fbm(N, 20, 4, False, 14); out.append(tint(ss(.2, .9, b * (.2 + 1.3 * g)), (1.5, 1.55, 1.65)))
    # 10 scattered grit and debris
    im, d = canvas(N); im2, d2 = canvas(N)
    for _ in range(260):
        a, q = R.random() * 6.28, abs(R.normal(0, .33)) * N / 2
        x, y = N / 2 + math.cos(a) * q, N / 2 + math.sin(a) * q; s = R.uniform(1, 4.5)
        (d if R.random() < .7 else d2).ellipse([x - s, y - s * .8, x + s, y + s * .8], fill=int(R.uniform(120, 255)))
    out.append(grey(-.3 * arr(im, .6) + .25 * arr(im2, .6)))
    # 11 straw
    im, d = canvas(N)
    for _ in range(220):
        a, q = R.random() * 6.28, abs(R.normal(0, .3)) * N / 2; x, y = N / 2 + math.cos(a) * q, N / 2 + math.sin(a) * q
        b_, L = R.random() * 6.28, R.uniform(5, 14); d.line([(x, y), (x + math.cos(b_) * L, y + math.sin(b_) * L)], fill=int(R.uniform(120, 255)), width=2)
    out.append(tint(arr(im, .5), (1.6, 1.35, .8)))
    # 12 a carved Karhidish double curve
    im, d = canvas(N); c = N / 2; q = 90
    d.ellipse([c - q, c - q, c + q, c + q], outline=255, width=7)
    d.arc([c - q / 2, c - q, c + q / 2, c], 270, 90, fill=255, width=7); d.arc([c - q / 2, c, c + q / 2, c + q], 90, 270, fill=255, width=7)
    m = arr(im, 1) * (.55 + .6 * fbm(N, 8, 4, False, 15)); out.append(grey(-.35 * np.clip(m, 0, 1) + .12 * np.clip(np.roll(m, 4, 0) - m, 0, 1)))
    # 13 stencilled Orgota tally marks
    im, d = canvas(N)
    for i in range(4):
        x = 40 + i * 46; d.rectangle([x, 90, x + 12, 166], fill=255)
        if i % 2: d.rectangle([x, 90, x + 32, 102], fill=255)
        else: d.rectangle([x, 122, x + 30, 134], fill=255)
        d.rectangle([x + 20, 150, x + 32, 166], fill=255)
    d.rectangle([36, 180, 220, 188], fill=255)
    m = arr(im, .8) * ss(.25, .6, fbm(N, 10, 4, False, 16)); out.append(tint(m * .9, (1.75, 1.6, 1.2)))
    # 14 rust run
    s = fbm(N, 8, 5, False, 17, (.2, 1.4)); t = (yy + 1) / 2
    k = ss(.4, .75, s + .25 * (1 - t) - abs(xx) * .5) * ss(1, .3, t) * ss(0, .08, t); out.append(tint(k, (.85, .5, .3)))
    # 15 worn path / scuffed floor
    b, f = blob(18, .8, .5); out.append(tint(b * (.5 + .5 * f), (1.22, 1.2, 1.16)))
    return out


def atlas():
    A = np.ones((N * 4, N * 4, 3), np.float32)
    for i, c in enumerate(cells()):
        c = 1 + (c - 1) * fade[..., None]
        A[i // 4 * N:(i // 4 + 1) * N, i % 4 * N:(i % 4 + 1) * N] = c
    Image.fromarray((np.clip(A * .5, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/decals.webp', quality=88, method=6)


if __name__ == '__main__':
    wear(); atlas()
