"""Surfaces and emblems made for the interiors.
  python surfaces.py [hall ...]"""
import os, sys, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
from tiles import *
from PIL import ImageDraw

T = Tiles('rooms')


def veins(n, seed, k=3.0):
    x, y = grid(n); w = spectral(n, 2.6, seed, lo=1); f = spectral(n, 2.0, seed + 1, lo=4)
    v = np.abs(np.sin((x * 2 + y * 1) * 2 * np.pi + w * k + f * 0.4))
    v2 = np.abs(np.sin((x * -3 + y * 2) * 2 * np.pi + w * k * 1.3 + f * 0.7 + 1))
    return np.maximum(1 - ss(0.0, 0.12, v), (1 - ss(0.0, 0.06, v2)) * 0.7), norm01(w)


def hall():
    n = 1024; x, y = grid(n); r = np.random.default_rng(3)
    # gold leaf laid in squares, each leaf a slightly different tone
    c = 16; cell = (np.floor(y * c) * c + np.floor(x * c)).astype(int); tone = r.normal(0, 1, c * c)[cell]
    fx, fy = (x * c) % 1, (y * c) % 1; seam = 1 - ss(0.0, 0.04, np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)))
    crinkle = nz(n, 11, 1.8, 8); broad = nz(n, 12, 2.8, 1)
    a = mix(col('#a88448'), col('#d8bc80'), np.clip(0.5 + tone * 0.07 + (broad - .5) * .6 + (crinkle - .5) * .2, 0, 1)) * (1 - seam * .1)[..., None]
    T.put('rooms_leaf', a, h=blur(crinkle, 2) * .6 + seam * .1 + tone * .02, k=0.6, r=np.clip(.4 + tone * .03 + (crinkle - .5) * .1, .2, .7), ao=1., rough=1, metal=0.6, wear=0.05, edge=0, imp=0.3, gain=1.0)
    # verde marble
    v, w = veins(n, 21, 1.6); d1, d2, _ = worley(512, 14, 5); cr = np.asarray(Image.fromarray((1 - ss(0, .12, d2 - d1)).astype(np.float32)).resize((n, n)))
    cr = warp(cr, spectral(n, 2.2, 22, lo=2) * 30, spectral(n, 2.2, 23, lo=2) * 30)
    a = mix(col('#12201b'), col('#2a4238'), w); a = mix(a, col('#8aa498'), np.clip(v * .55 + cr * .3, 0, 1))
    T.put('rooms_verde', a, r=.16 + .08 * nz(n, 24, 2, 4), rough=1, wear=0.1, edge=0.2, imp=0.6, gain=1.0)
    # vertical timber slats over dark felt
    T.src.add('teak_veneer'); d = scan('teak_veneer', n); wood = np.rot90(d['a']).copy()
    s = 12; i = np.floor(x * s).astype(int); f = (x * s) % 1; on = ss(.06, .14, f) * ss(.94, .86, f)
    sh = r.integers(0, n, s)[i]; rows = (np.arange(n)[:, None] + sh) % n; wood = wood[rows, np.arange(n)[None, :]] * r.uniform(.85, 1.1, s)[i][..., None]
    wood = wood.mean(-1, keepdims=True) * .35 + wood * .65
    a = mix(col('#1a120c'), wood * 1.05, on)
    T.put('rooms_slats', a, h=blur(on, 1.5), r=.9 - .45 * on, k=6, rough=1, depth=0.012, wear=0.2, edge=0.3, imp=0.3, gain=1.0)
    T.scan('rooms_teak', 'teak_veneer', grade=lambda a: neutral(a, a.mean(), .6), rough=lambda q: np.clip(.3 + .35 * q, 0, 1), wear=0.2, edge=0.4, imp=0.5, gain=1.0)
    T.scan('rooms_walnut', 'walnut_veneer', rough=lambda q: np.clip(.3 + .35 * q, 0, 1), wear=0.2, edge=0.4, imp=0.5, gain=1.1)
    # a woven carpet with a quiet lattice, neutral so that it takes a tint
    m = 512; x, y = grid(m); fib = nz(m, 31, 1.4, 24, hi=120); lo = nz(m, 32, 2.5, 1)
    u, w2 = (x * 4 + y * 4) % 1, (x * 4 - y * 4) % 1; lat = 1 - ss(.02, .06, np.minimum(np.minimum(u, 1 - u), np.minimum(w2, 1 - w2)))
    dot = 1 - ss(.08, .12, np.hypot(u - .5, w2 - .5))
    a = (0.55 + 0.2 * (fib - .5) + 0.12 * (lo - .5) + 0.035 * lat + 0.03 * dot)[..., None] * np.ones(3)
    T.put('rooms_carpet', a, h=fib * .5 + lat * .5, r=.95, k=2, nsize=256, wear=0.3, edge=0, imp=0.2, gain=1.0, q=70)
    emblem(); insignia()


def canvas(n=2048): im = Image.new('L', (n, n), 0); return im, ImageDraw.Draw(im)
def arr(im, n=1024): return np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255


def relief(name, mask, metal_col, field_col):
    """Turns a drawn mask into a raised metal emblem on a coloured ground."""
    n = mask.shape[0]; x, y = grid(n); rad = np.hypot(x - .5, y - .5) * 2
    h = blur(mask, 2.5) ; h = np.clip(h * 1.4, 0, 1)
    g = nz(n, 41, 1.6, 10)
    a = mix(np.asarray(field_col) * (0.8 + 0.3 * (1 - rad))[..., None], np.asarray(metal_col) * (0.85 + 0.25 * g)[..., None], mask)
    a = a * (0.55 + 0.45 * cavity(h, 4))[..., None]
    alpha = ss(1.0, 0.99, rad)
    A = T.A; A.img(np.dstack([a, alpha]), f'{name}.webp', 88)
    nr = normal(h, 3); A.img(np.dstack([nr, .5 - .22 * mask]), f'{name}_n.webp', 85, 512)
    A.img(np.dstack([cavity(h, 4), .5 - .22 * mask, mask * .9]), f'{name}_o.webp', 85, 512)


def leaf(d, cx, cy, ang, L, W):
    pts = []
    for s in (1, -1):
        for t in (np.linspace(0, 1, 12) if s > 0 else np.linspace(1, 0, 12)):
            w = math.sin(t * math.pi) ** .8 * W * s; px, py = t * L, w
            pts.append((cx + px * math.cos(ang) - py * math.sin(ang), cy + px * math.sin(ang) + py * math.cos(ang)))
    d.polygon(pts, fill=255)


def emblem():
    """A polar projection of the world inside an olive wreath."""
    N = 2048; im, d = canvas(N); cx, cy, R = N / 2, N * .46, N * .27
    for i in range(1, 6):
        r = R * i / 5; d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=255, width=14 if i == 5 else 7)
    for i in range(8):
        a = i * math.pi / 4; d.line([cx, cy, cx + R * math.cos(a), cy + R * math.sin(a)], fill=255, width=7)
    for s in (-1, 1):
        stem = []
        for i in range(60):
            t = i / 59; a = math.pi / 2 - s * (-0.12 + t * 2.75); rr = N * (.36 + .02 * math.sin(t * 3))
            stem.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
        d.line(stem, fill=255, width=16)
        for i in range(13):
            t = .1 + i * .07; a = math.pi / 2 - s * (-0.12 + t * 2.75); rr = N * (.36 + .02 * math.sin(t * 3))
            px, py = cx + rr * math.cos(a), cy + rr * math.sin(a); tang = a - s * math.pi / 2
            leaf(d, px, py, tang + .5, N * .085, N * .02); leaf(d, px, py, tang - .5, N * .075, N * .018)
        leaf(d, *stem[-1], tang, N * .08, N * .02)
    m = arr(im, 1024)
    E = rd(f'{OUT}/tex/earth.webp', (2048, 1024)) ** 2.2
    land = ((np.maximum(E[..., 0], E[..., 1]) / np.maximum(E[..., 2], .004)) > .95).astype(np.float32)
    x, y = grid(1024); dx, dy = (x - .5) / .27, (y - .46) / .27; rr = np.hypot(dx, dy); ang = np.arctan2(dx, dy)
    lat = 90 - rr * 150; lon = (np.degrees(ang) + 100) % 360
    L = ndimage.map_coordinates(land, [(90 - lat) / 180 * 1023, lon / 360 * 2047], order=1) * (rr < 1)
    L = ss(.35, .65, ndimage.gaussian_filter(L, 1.2))
    relief('emblem', np.maximum(m, L), col('#e8d098'), col('#3a5a80'))


def insignia():
    """The sword and star of the Space Force."""
    N = 2048; im, d = canvas(N); c = N / 2
    for r, w in ((.47, 30), (.43, 10)): d.ellipse([c - r * N, c - r * N, c + r * N, c + r * N], outline=255, width=w)
    for k in (-.5, .5):
        pts = [(c + N * .36 * math.cos(t) * math.cos(k) - N * .12 * math.sin(t) * math.sin(k), c + N * .36 * math.cos(t) * math.sin(k) + N * .12 * math.sin(t) * math.cos(k)) for t in np.linspace(0, 2 * math.pi, 200)]
        d.line(pts, fill=255, width=12)
    P = lambda *q: [(c + a * N, c + b * N) for a, b in q]
    d.polygon(P((0, -.38), (.035, -.28), (.028, .2), (-.028, .2), (-.035, -.28)), fill=255)
    d.polygon(P((-.13, .19), (.13, .19), (.11, .225), (-.11, .225)), fill=255); d.rectangle([c - .016 * N, c + .225 * N, c + .016 * N, c + .33 * N], fill=255)
    d.ellipse([c - .03 * N, c + .32 * N, c + .03 * N, c + .38 * N], fill=255)
    for s in (-1, 1):
        for i in range(7):  # wings of grain
            a = math.pi / 2 - s * (.35 + i * .17); leaf(d, c + N * .37 * math.cos(a), c + N * .37 * math.sin(a), a - s * (math.pi / 2 - .35), N * .07, N * .016)
    star, sd = canvas(N)
    sd.polygon([(c + (N * (.11 if i % 2 == 0 else .045)) * math.sin(i * math.pi / 5), c - N * .08 - (N * (.11 if i % 2 == 0 else .045)) * math.cos(i * math.pi / 5)) for i in range(10)], fill=255)
    m, st = arr(im), arr(star)
    relief('insignia', np.maximum(m, st), col('#e0c070'), col('#14284e'))
    a = np.asarray(Image.open(f'{T.A.dir}/insignia.webp').convert('RGBA'), np.float32) / 255
    a[..., :3] = mix(a[..., :3], col('#c8302a') * (0.8 + .3 * nz(1024, 5))[..., None], st)
    T.A.img(a, 'insignia.webp', 88)


if __name__ == '__main__':
    for k in sys.argv[1:]: globals()[k]()
    T.save()
