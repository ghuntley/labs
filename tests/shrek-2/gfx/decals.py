"""Paints the shared decal atlas and the tiling noise, imperfection and water maps.

    python3 tests/shrek-2/gfx/decals.py

decals.webp    colour of 4x4 cells, in the order of CELLS
decals_a.webp  R coverage, G height, B roughness
noise.webp     R broad fbm, G medium fbm, B fine grain (tileable)
wear.webp      R scratches, G smudges and streaks, B chipped patches (tileable)
water.webp     R,G wave normal, B foam pattern (tileable)
"""
import sys, os, math, glob
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import OUT
from texlib import noise, ss, mix, hexc, ramp, normals, voronoi, norm, blur, white, grid, warp, scan, lum

S = 384
rng = np.random.default_rng(7)
yy, xx = ((np.mgrid[0:S, 0:S] + .5) / S * 2 - 1).astype(np.float32)
rr = np.hypot(xx, yy); ang = np.arctan2(yy, xx)
seed = [100]


def nz(f=4, o=5, aniso=(1, 1)):
    seed[0] += 1
    return norm(noise(S, f, seed[0], o, .55, aniso), .5, 99.5)


def col(h, v=1.0):
    c = np.ones((S, S, 3), np.float32) * hexc(h)
    return c * (v[..., None] if np.ndim(v) else v)


def blob(r=.85, k=.5, soft=.5):
    return ss(r, r * (1 - soft), rr + (nz() - .5) * k)


class Pen:
    def __init__(self, mode='L', bg=0):
        self.k = 3; self.im = Image.new(mode, (S * 3, S * 3), bg); self.d = ImageDraw.Draw(self.im)

    def p(self, x, y):
        return ((x + 1) / 2 * S * self.k, (y + 1) / 2 * S * self.k)

    def line(self, pts, w, fill=255):
        q = [self.p(*a) for a in pts]; W = max(1, int(w * S * 1.5))
        self.d.line(q, fill=fill, width=W, joint='curve')
        for a in (q[0], q[-1]):
            self.d.ellipse([a[0] - W / 2, a[1] - W / 2, a[0] + W / 2, a[1] + W / 2], fill=fill)

    def poly(self, pts, fill=255):
        self.d.polygon([self.p(*a) for a in pts], fill=fill)

    def ell(self, x, y, rx, ry=None, fill=255, rot=0):
        ry = rx if ry is None else ry; c, s = math.cos(rot), math.sin(rot)
        self.poly([(x + rx * math.cos(t) * c - ry * math.sin(t) * s, y + rx * math.cos(t) * s + ry * math.sin(t) * c) for t in np.linspace(0, 6.2832, 40)], fill)

    def ring(self, x, y, r, w, fill=255):
        self.line([(x + r * math.cos(t), y + r * math.sin(t)) for t in np.linspace(0, 6.2832, 120)], w, fill)

    def get(self):
        return np.asarray(self.im.resize((S, S), Image.LANCZOS), np.float32) / 255


def g(a, s):
    return ndimage.gaussian_filter(a, s)


def cracks():
    P = Pen()

    def walk(x, y, a, w, n):
        for _ in range(n):
            a += rng.normal(0, .4); L = rng.uniform(.04, .09); nx, ny = x + math.cos(a) * L, y + math.sin(a) * L
            if math.hypot(nx, ny) > .92: return
            P.line([(x, y), (nx, ny)], w); x, y, w = nx, ny, w * .92
            if rng.random() < .16 and w > .008: walk(x, y, a + rng.choice([-1, 1]) * rng.uniform(.5, 1.1), w * .7, n // 2)
    for i in range(5): walk(0, 0, i * 1.256 + rng.random() * .8, .026, 18)
    m = P.get(); halo = g(m, 6)
    a = np.clip(m * .9 + halo * 1.2, 0, .92)
    return col('#1c1612', .7 + nz(16) * .8), a, 1 - g(m, 1.5), .95


def moss():
    M = scan('Moss002', 512); c = cv2.resize(M['c'], (S, S)); l = lum(c); l = (l - l.mean()) / l.std()
    shape = rr + (nz(3) - .5) * .9 + (nz(14, 3) - .5) * .25
    a = ss(.8, .62, shape)
    c = ramp(np.clip(.5 + l * .18 + (nz(6) - .5) * .5, 0, 1), '#2c3a10', '#4e6a1a', '#7a8e2a')
    return c, a, np.clip(a * .6 + l * .12, 0, 1), .95


def stain():
    shape = rr + (nz(3) - .5) * .7
    a = ss(.78, .7, shape); rim = ss(.6, .76, shape) * a
    inner = .35 + .3 * nz(8)
    return col('#4a3220', .8 + nz(10) * .4), np.clip(a * inner + rim * .35, 0, .85), a * .1, .6


def leafpts(x, y, a, L, w):
    c, s = math.cos(a), math.sin(a)
    side = [(t - .5, w * math.sin(math.pi * t)) for t in np.linspace(0, 1, 12)]
    pts = side + [(u, -v) for u, v in side[::-1]]
    return [(x + (u * c - v * s) * L, y + (u * s + v * c) * L) for u, v in pts]


def scatter_shapes(n, pal, L, w, spread=.75, kind='leaf'):
    C, A, H = Pen('RGB', (90, 60, 30)), Pen(), Pen()
    for i in range(n):
        r = spread * math.sqrt(rng.random()); t = rng.uniform(0, 6.283); x, y = r * math.cos(t), r * math.sin(t)
        a = rng.uniform(0, 6.283); l = L * rng.uniform(.7, 1.3)
        c = tuple(int(v) for v in np.clip(hexc(pal[rng.integers(len(pal))]) * rng.uniform(.75, 1.1) * 255, 0, 255))
        if kind == 'leaf':
            pts = leafpts(x, y, a, l, w); C.poly(pts, c); A.poly(pts); H.poly(pts, int(120 + 120 * i / n))
            C.line([(x - math.cos(a) * l * .6, y - math.sin(a) * l * .6), (x + math.cos(a) * l * .45, y + math.sin(a) * l * .45)], .008, tuple(int(v * .6) for v in c))
            A.line([(x - math.cos(a) * l * .6, y - math.sin(a) * l * .6), (x, y)], .008)
        else:
            C.ell(x, y, l * .5, l * w, c, a); A.ell(x, y, l * .5, l * w, 255, a); H.ell(x, y, l * .5, l * w, int(120 + 120 * i / n), a)
    return C.get(), A.get(), g(H.get(), 1.5), .7


def leaves():
    return scatter_shapes(46, ['#b8641e', '#c8902a', '#8a4a1e', '#a03a1a', '#7a7a2a', '#6a4a24'], .2, .26)


def petals():
    return scatter_shapes(60, ['#f0a0b8', '#f6c8d4', '#e87a9a', '#faf0f0', '#d8506a'], .09, .32, kind='e')


def scorch():
    rays = ndimage.gaussian_filter1d(rng.random(240), 2, mode='wrap'); rays = (rays - rays.min()) / np.ptp(rays)
    r = rays[((ang + np.pi) / (2 * np.pi) * 239).astype(int)]
    a = ss(.95, .25, rr * (1.3 - r * .55) + (nz() - .5) * .4)
    c = ramp(np.clip(1 - a + (nz(12) - .5) * .4, 0, 1), '#0e0c0b', '#1e1814', '#3a2c22')
    return c, a * .95, nz(16) * .4, .95


def font(sz):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', '/usr/share/fonts/truetype/croscore/Tinos-Bold.ttf'] + glob.glob('/usr/share/fonts/**/*Serif*Bold*.ttf', recursive=True):
        if os.path.exists(f): return ImageFont.truetype(f, sz)
    return ImageFont.load_default()


def paper(w=.62, h=.86):
    edge = np.maximum(np.abs(xx) - w, np.abs(yy) - h) + (nz(10, 3) - .5) * .05
    corner = (xx + yy - (w + h - .25)) + (nz(12, 3) - .5) * .12
    a = ss(.005, -.005, np.maximum(edge, corner))
    age = nz(4) * .5 + ss(-.25, 0, edge) * .5
    c = ramp(np.clip(age, 0, 1), '#e8d6ac', '#d4b888', '#a07c50')
    return c, a


def ink(c, m, h='#2a1c14'):
    return mix(c, hexc(h), np.clip(m * (.75 + .3 * nz(20, 2)), 0, 1))


def text(P, s, y, size):
    f = font(int(size * S * 1.5)); x, yy_ = P.p(0, y)
    P.d.text((x, yy_), s, font=f, fill=255, anchor='mm')


def scribble(P, y0, rows, w=.45, gap=.075):
    for i in range(rows):
        x = -w; y = y0 + i * gap; end = w * rng.uniform(.5, 1)
        while x < end:
            L = rng.uniform(.05, .14); P.line([(x, y), (min(x + L, end), y)], .018); x += L + .04


def poster():
    c, a = paper(); P = Pen(); R = Pen()
    P.line([(-.54, -.78), (.54, -.78), (.54, .78), (-.54, .78), (-.54, -.78)], .015)
    text(P, 'WANTED', -.6, .2)
    # a hooded rogue
    P.ell(0, -.2, .13, .16); P.poly([(-.3, .22), (-.22, -.02), (0, -.08), (.22, -.02), (.3, .22)])
    P.poly([(-.17, -.12), (0, -.46), (.17, -.12)]); P.ell(-.05, -.2, .03, .018, 0); P.ell(.05, -.2, .03, .018, 0)
    text(R, 'REWARD', .38, .13); scribble(P, .54, 3)
    c = ink(ink(c, P.get()), R.get(), '#8a2418')
    return c, a, a * .5 + nz(6) * .3, .85


def notice():
    c, a = paper(); P = Pen(); G = Pen()
    # crown
    G.poly([(-.2, -.5), (-.24, -.7), (-.1, -.6), (0, -.74), (.1, -.6), (.24, -.7), (.2, -.5)])
    text(P, 'ROYAL', -.36, .14); text(P, 'DECREE', -.2, .14); scribble(P, -.02, 6)
    R = Pen(); R.ell(.25, .6, .11)
    c = ink(ink(ink(c, P.get()), G.get(), '#a87a20'), R.get(), '#a02020')
    return c, a, a * .5 + R.get() * .4, .85


def runes():
    P = Pen()
    P.ring(0, 0, .9, .025); P.ring(0, 0, .7, .02); P.ring(0, 0, .3, .018)
    P.line([((.7 if i % 2 == 0 else .42) * math.cos(i * .3927), (.7 if i % 2 == 0 else .42) * math.sin(i * .3927)) for i in range(17)], .018)
    for i in range(8):
        t = i * .7854 + .3927; P.line([(.3 * math.cos(t), .3 * math.sin(t)), (.42 * math.cos(t), .42 * math.sin(t))], .014)
    for i in range(16):
        t = i / 16 * 6.2832; cx, cy = .8 * math.cos(t), .8 * math.sin(t); ux, uy = math.cos(t), math.sin(t)
        T = lambda u, v: (cx + ux * v * .07 - uy * u * .05, cy + uy * v * .07 + ux * u * .05)
        P.line([T(0, -1), T(0, 1)], .016)
        for _ in range(2):
            v = rng.uniform(-.8, .8); s = rng.choice([-1, 1]); P.line([T(0, v), T(s, v + rng.uniform(-.7, .7))], .016)
    for i in range(8):
        t = i * .7854 + .3927; P.ell(.56 * math.cos(t), .56 * math.sin(t), .03)
    m = P.get()
    return col('#ffffff'), np.clip(m + g(m, 5) * .8, 0, 1), 1 - m, .6


def footprints():
    P = Pen()
    for i in range(4):
        s = 1 if i % 2 else -1; x, y = s * .16, .66 - i * .44; r = s * .12
        P.ell(x, y - .07, .075, .11, 255, r); P.ell(x - s * .01, y + .11, .058, .07, 255, r)
    m = P.get(); m2 = g(m, 2)
    a = np.clip(m2 * (.55 + .4 * nz(20, 3)), 0, .8)
    return col('#3a2a1c', .8 + nz(16) * .4), a, 1 - g(m, 3), .8


def hooves():
    P = Pen()
    for i in range(4):
        s = 1 if i % 2 else -1; x, y = s * .2, .66 - i * .44
        P.line([(x + .09 * math.cos(t), y + .1 * math.sin(t)) for t in np.linspace(2.4, 7.0, 30)], .045)
    m = P.get()
    return col('#3a2a1c', .8 + nz(16) * .4), np.clip(g(m, 2) * (.6 + .4 * nz(20, 3)), 0, .8), 1 - g(m, 3), .8


def grime():
    a = blob(.9, .8, .7) * (.35 + .65 * nz(10))
    return col('#2e241a', .6 + nz(16) * .8), a * .8, nz(16) * .3, .9


def drips():
    cols = ndimage.gaussian_filter1d(rng.random(S), 4); cols = (cols - cols.min()) / np.ptp(cols)
    L = ndimage.gaussian_filter1d(rng.random(S), 9); L = .35 + (L - L.min()) / np.ptp(L) * .65
    t = (yy + 1) / 2
    a = ss(1., .3, t / L[None, :]) * ss(.3, .8, cols[None, :] + (1 - t) * .35) * ss(.95, .5, np.abs(xx)) * ss(.02, .2, t + (nz(6) - .5) * .15)
    return col('#2e2a1c', .7 + nz(8) * .6), a * (.5 + .5 * nz(6)) * .85, a * .3, .7


def puddle():
    shape = rr + (nz(2.5, 3) - .5) * .7
    a = ss(.8, .72, shape); wet = ss(.95, .75, shape)
    return col('#2a2620', .8 + nz(6) * .4), np.clip(a * .75 + wet * .3, 0, .9) * ss(1, .9, rr), 1 - a, .05 + .5 * (1 - a)


def splat():
    P = Pen(); P.ell(0, 0, .38, .34)
    for i in range(16):
        t = rng.uniform(0, 6.28); L = rng.uniform(.4, .7); w = rng.uniform(.05, .12)
        P.line([(0, 0), (L * math.cos(t), L * math.sin(t))], w); P.ell(L * math.cos(t), L * math.sin(t), w * .7)
    for i in range(22):
        t = rng.uniform(0, 6.28); L = rng.uniform(.55, .9); P.ell(L * math.cos(t), L * math.sin(t), rng.uniform(.012, .04))
    m = ss(.4, .6, g(P.get(), 2) + (nz(12, 3) - .5) * .3)
    h = g(m, 5)
    return col('#e8e8e8', .75 + .3 * nz(10) + (h - .5) * .2), m * .95, h, .25


def ivy():
    C, A = Pen('RGB', (50, 70, 25)), Pen()

    def vine(x, y, a, n, w):
        for i in range(n):
            a += rng.normal(0, .25); a += (-1.5708 - a) * .05; nx, ny = x + math.cos(a) * .06, y + math.sin(a) * .06
            if abs(nx) > .85 or ny < -.88: return
            C.line([(x, y), (nx, ny)], w, (80, 62, 40)); A.line([(x, y), (nx, ny)], w)
            for _ in range(2):
                la = a + rng.choice([-1, 1]) * rng.uniform(.6, 1.4); l = rng.uniform(.08, .14)
                cx, cy = nx + math.cos(la) * l * .5, ny + math.sin(la) * l * .5
                pts = [(cx + l * .6 * (.75 + .3 * math.cos(5 * t)) * math.cos(t + la), cy + l * .6 * (.75 + .3 * math.cos(5 * t)) * math.sin(t + la)) for t in np.linspace(0, 6.28, 30)]
                c = tuple(int(v) for v in np.clip(hexc(['#3e6a22', '#4e7a28', '#335a1e', '#5e8a30'][rng.integers(4)]) * rng.uniform(.7, 1.15) * 255, 0, 255))
                C.poly(pts, c); A.poly(pts)
            x, y = nx, ny
            if rng.random() < .12: vine(x, y, a + rng.choice([-1, 1]) * .8, n // 2, w * .7)
    for x in (-.4, 0, .35): vine(x, .9, -1.5708 + rng.normal(0, .3), 30, .02)
    a = A.get()
    return C.get(), a, g(a, 3), .6


CELLS = [('cracks', cracks), ('moss', moss), ('stain', stain), ('leaves', leaves), ('scorch', scorch), ('poster', poster), ('runes', runes), ('footprints', footprints),
         ('grime', grime), ('drips', drips), ('puddle', puddle), ('splat', splat), ('petals', petals), ('hooves', hooves), ('notice', notice), ('ivy', ivy)]


def save(a, name, q=82):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)


def bleed(c, a):
    """Spread colour into empty texels so mips keep clean edges."""
    m = a > .05
    if m.all() or not m.any(): return c
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return c[idx[0], idx[1]]


def atlas():
    C = np.zeros((S * 4, S * 4, 3), np.float32); D = np.zeros_like(C)
    border = ss(1, .96, np.maximum(np.abs(xx), np.abs(yy)))
    for i, (name, f) in enumerate(CELLS):
        c, a, h, r = f()
        a = np.clip(a, 0, 1) * border
        r = np.broadcast_to(np.asarray(r, np.float32), (S, S))
        y, x = (i // 4) * S, (i % 4) * S
        C[y:y + S, x:x + S] = bleed(np.clip(c, 0, 1), a); D[y:y + S, x:x + S] = np.dstack([a, h, r])
    save(C, 'decals', 85); save(D, 'decals_a', 85)


def shared():
    n = 512
    save(np.dstack([norm(noise(n, 3, 1, 6, .55), .2, 99.8), norm(noise(n, 6, 2, 5, .55), .2, 99.8), norm(noise(n, 24, 3, 4, .6), .2, 99.8)]), 'noise', 88)
    # scratches
    im = Image.new('L', (n * 2, n * 2)); d = ImageDraw.Draw(im); W = n * 2
    for i in range(260):
        x, y = rng.uniform(0, W, 2); a = rng.normal(.6, .5) if i % 3 else rng.uniform(0, 6.28); L = rng.uniform(20, 220); b = rng.normal(0, .3); v = int(rng.uniform(60, 255))
        pts = [(x + math.cos(a + b * t) * L * t, y + math.sin(a + b * t) * L * t) for t in np.linspace(0, 1, 8)]
        for ox in (-W, 0, W):
            for oy in (-W, 0, W): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=2)
    scr = np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255
    smudge = norm(noise(n, 4, 11, 5) * .6 + noise(n, 6, 12, 4, aniso=(4, .5)) * .4)
    chips = norm(noise(n, 8, 13, 5, .65) + (noise(n, 40, 14, 2) - .5) * .4)
    save(np.dstack([np.clip(scr * 1.6, 0, 1), smudge, chips]), 'wear', 85)
    # water: a sum of travelling-wave components with integer wave numbers
    x, y = grid(n); h = np.zeros((n, n), np.float32)
    for i in range(60):
        k = 2 + i * .25; a = rng.normal(.4, .9); kx, ky = round(k * math.cos(a)), round(k * math.sin(a))
        if kx == ky == 0: continue
        ph = 2 * np.pi * (kx * x + ky * y) + rng.uniform(0, 6.28)
        h += (.5 + .5 * np.sin(ph)) ** 1.6 / math.hypot(kx, ky) ** 1.3
    h = norm(h + noise(n, 8, 21, 4) * .25)
    nm = normals(blur(h, 1), .035)
    d1, d2, _, _ = voronoi(n, 160, 22, dx=(noise(n, 8, 23) - .5) * .08, dy=(noise(n, 8, 24) - .5) * .08)
    foam = np.clip((1 - ss(0, .03, d2 - d1)) * .7 + noise(n, 10, 25, 4) * .6 - .1, 0, 1)
    save(np.dstack([nm * .5 + .5, foam]), 'water', 88)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    atlas(); shared()
    for f in ('decals', 'decals_a', 'noise', 'wear', 'water'): print(f, os.path.getsize(f'{OUT}/{f}.webp') // 1024, 'kB')
