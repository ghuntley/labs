"""Paints the decal atlases placed by dress.py.
  python3 tests/the-matrix/training/decals.py        (needs numpy, scipy and Pillow)
Writes assets/training/decal_<atlas>.webp (colour and coverage) and decal_<atlas>_n.webp
(normal x, y in red and green, roughness in blue)."""
import os, sys, math
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from decal_layout import CELLS, GRID, ATLASES

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/the-matrix/assets/training/')
U = 192          # pixels per grid unit while painting
SIZE, NSIZE = 1024, 512
FONTS = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']
SERIF = ['/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf']


def font(px, faces=FONTS):
    for f in faces:
        if os.path.exists(f): return ImageFont.truetype(f, int(px))
    return ImageFont.load_default(int(px))


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


class Cell:
    def __init__(self, w, h, seed):
        self.w, self.h = w, h
        self.r = np.random.default_rng(seed)
        y, x = np.mgrid[0:h, 0:w].astype(np.float32)
        self.x, self.y = (x + 0.5) / w, (y + 0.5) / h          # 0..1, y down
        self.cx, self.cy = self.x * 2 - 1, self.y * 2 - 1
        self.rad = np.hypot(self.cx, self.cy)
        self.c = np.zeros((h, w, 3), np.float32); self.a = np.zeros((h, w), np.float32)
        self.z = np.zeros((h, w), np.float32); self.g = np.full((h, w), 0.8, np.float32)
        self.k = 3.0

    def noise(self, scale=8, oct=5, ax=1.0, ay=1.0, gain=0.5):
        """Fractal noise, roughly 0..1 around 0.5. `scale` is cells across the short side."""
        out = np.zeros((self.h, self.w), np.float32); amp, tot = 1.0, 0.0
        m = min(self.w, self.h)
        for o in range(oct):
            nx = max(2, int(scale * ax * self.w / m * 2 ** o) + 2); ny = max(2, int(scale * ay * self.h / m * 2 ** o) + 2)
            if nx > self.w * 1.5 and ny > self.h * 1.5: break
            g = self.r.random((ny, nx)).astype(np.float32)
            out += amp * ndimage.zoom(g, (self.h / (ny - 1), self.w / (nx - 1)), order=3, mode='nearest')[:self.h, :self.w]
            tot += amp; amp *= gain
        return out / tot

    def mask(self, draw, blur=0):
        im = Image.new('L', (self.w, self.h), 0); draw(ImageDraw.Draw(im))
        if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
        return np.asarray(im, np.float32) / 255

    def put(self, m, col, a=1.0, z=None, g=None):
        """Lay a layer over what is there."""
        m = np.clip(m * a, 0, 1).astype(np.float32)
        col = hexc(col) if isinstance(col, str) else np.asarray(col, np.float32)
        if col.ndim == 1: col = np.broadcast_to(col, self.c.shape)
        na = m + self.a * (1 - m)
        w = (m / np.maximum(na, 1e-5))[..., None]
        self.c = self.c * (1 - w) + col * w
        self.a = na
        if z is not None: self.z = self.z + m * z
        if g is not None: self.g = self.g * (1 - m) + g * m

    def border(self, e=0.08):
        return ss(0, e, self.x) * ss(0, e, 1 - self.x) * ss(0, e, self.y) * ss(0, e, 1 - self.y)

    def text(self, s, box, faces=FONTS, track=0):
        """Text fitted into box (x0, y0, x1, y1) in 0..1."""
        x0, y0, x1, y1 = box[0] * self.w, box[1] * self.h, box[2] * self.w, box[3] * self.h
        f = font(200, faces); im = Image.new('L', (int(260 * len(s)) + 100, 320), 0); d = ImageDraw.Draw(im); x = 20
        for ch in s:
            d.text((x, 40), ch, 255, font=f); x += d.textlength(ch, font=f) + track * 200
        im = im.crop(im.getbbox())
        k = min((x1 - x0) / im.width, (y1 - y0) / im.height)
        im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS)
        out = Image.new('L', (self.w, self.h), 0); out.paste(im, (int((x0 + x1 - im.width) / 2), int((y0 + y1 - im.height) / 2)))
        return np.asarray(out, np.float32) / 255

    def worn(self, m, k=0.5):
        """Chip paint away."""
        n = self.noise(24, 4) * 0.65 + self.noise(5, 3) * 0.35
        t = 0.3 + k * 0.3
        return m * ss(t - 0.03, t + 0.05, n) * (0.7 + 0.3 * self.noise(30, 2))


def shade(col, v):
    return np.clip(hexc(col)[None, None, :] * v[..., None], 0, 1)


def blob(C, r=0.6, rough=0.5, soft=0.15, scale=4):
    n = C.noise(scale, 5)
    return ss(r + soft, r - soft, C.rad + (n - 0.5) * rough * 2)


def drips(C, n=14, top=0.05, length=0.8, width=0.03, spread=0.8):
    """Streaks running down from a ragged source."""
    m = np.zeros((C.h, C.w), np.float32); wob = C.noise(6, 3)
    for _ in range(n):
        x0 = 0.5 + (C.r.random() - 0.5) * spread; L = length * (0.25 + 0.75 * C.r.random() ** 1.5); w = width * (0.4 + C.r.random())
        t = (C.y - top) / L
        d = np.abs(C.x - x0 + (wob - 0.5) * 0.04) / (w * (1 - 0.6 * np.clip(t, 0, 1)))
        m = np.maximum(m, ss(1.2, 0.2, d) * ss(1.0, 0.5, t) * ss(-0.02, 0.05, t) * (0.5 + 0.5 * C.r.random()))
    return m


def cracks(C, n=3, steps=40, width=3, branch=0.08):
    im = Image.new('L', (C.w, C.h), 0); d = ImageDraw.Draw(im)
    def run(x, y, a, k, w):
        a0 = a
        for i in range(k):
            a += (C.r.random() - 0.5) * 0.7 + (a0 - a) * 0.25; s = C.w / 70
            nx, ny = x + math.cos(a) * s, y + math.sin(a) * s
            if not (C.w * .06 < nx < C.w * .94 and C.h * .06 < ny < C.h * .94): return
            ww = max(1, w * (1 - i / k * 0.7)); d.line([x, y, nx, ny], 255, int(round(ww)))
            x, y = nx, ny
            if C.r.random() < branch and w > 1.5: run(x, y, a + C.r.choice([-1, 1]) * (0.5 + C.r.random()), k // 2, w * 0.6)
    for i in range(n):
        run(C.w / 2, C.h / 2, i * math.tau / n + C.r.random(), steps, width)
    return np.asarray(im, np.float32) / 255


def stencil(C, s, col='#c8c4b4', box=(0.06, 0.2, 0.94, 0.8), k=0.45, frame=False):
    m = C.text(s, box, track=0.04)
    if frame: m = np.maximum(m, C.mask(lambda d: d.rectangle([C.w * .03, C.h * .1, C.w * .97, C.h * .9], outline=255, width=max(3, C.h // 28))))
    # stencil bridges
    C.put(C.worn(m, k), col, 0.8, z=0.15, g=0.7)


def disc(C, r, cx=0, cy=0, e=0.02):
    return ss(r + e, r - e, np.hypot(C.cx - cx, C.cy - cy))


def rect(C, x0, y0, x1, y1, e=0.01):
    return ss(x0 - e, x0 + e, C.x) * ss(x1 + e, x1 - e, C.x) * ss(y0 - e, y0 + e, C.y) * ss(y1 + e, y1 - e, C.y)


P = {}
def paint(*names):
    def f(fn):
        for n in names: P[n] = fn
        return fn
    return f


# ------------------------------------------------------------------ ship
@paint('leak')
def _(C, n):
    src = ss(0.5, 0.0, np.hypot((C.x - .5) * 1.1, (C.y - .12) * 3) + (C.noise(5) - .5) * .3)
    m = np.maximum(src, drips(C, 22, 0.1, 0.85, 0.025)) * C.border()
    C.put(m * (0.6 + 0.6 * C.noise(12)), '#1c1814', 0.75, g=0.35)


@paint('rust')
def _(C, n):
    src = ss(0.45, 0.05, np.hypot((C.x - .5) * 1.2, (C.y - .15) * 2.6) + (C.noise(6) - .5) * .4)
    m = np.maximum(src, drips(C, 18, 0.12, 0.8, 0.03, 0.6)) * C.border()
    f = C.noise(16)
    C.put(m, shade('#7a3c1c', 0.6 + f * 0.8), 0.8, z=f * 0.6, g=0.9)
    C.put(ss(0.6, 0.9, src + (f - .5) * .5), '#3a1e10', 0.8, z=0.5)


@paint('oil')
def _(C, n):
    m = blob(C, 0.55, 0.45, 0.08)
    for i in range(9):
        a, d = C.r.random() * 6.3, 0.55 + C.r.random() * 0.3
        m = np.maximum(m, disc(C, 0.02 + C.r.random() * 0.05, math.cos(a) * d, math.sin(a) * d, 0.015))
    C.put(blob(C, 0.75, 0.4, 0.25), '#1a1612', 0.35, g=0.5)
    C.put(m, '#0e0c0b', 0.8, g=0.12)


@paint('soot')
def _(C, n):
    m = blob(C, 0.5, 0.5, 0.4, 3) * (0.5 + 0.8 * C.noise(8))
    C.put(m * C.border(), '#0c0b0a', 0.85, g=0.95)


@paint('scuff')
def _(C, n):
    def dr(d):
        for i in range(70):
            x, y = C.r.normal(C.w / 2, C.w / 6), C.r.normal(C.h / 2, C.h / 6); a = C.r.normal(0.3, 0.35); L = C.w * (0.03 + C.r.random() * 0.2)
            d.line([x, y, x + math.cos(a) * L, y + math.sin(a) * L], int(80 + C.r.random() * 175), int(1 + C.r.random() * 3))
    m = C.mask(dr, 0.6) * ss(1, 0.5, C.rad)
    C.put(blob(C, 0.5, 0.5, 0.35), '#2a2622', 0.25)
    C.put(m, '#a8a49c', 0.55, z=-0.8, g=0.35)


@paint('grime')
def _(C, n):
    m = blob(C, 0.55, 0.6, 0.4, 3) * ss(0.3, 0.7, C.noise(7))
    C.put(m * C.border(), shade('#2c241c', 0.7 + C.noise(20) * 0.6), 0.6, g=0.9)


@paint('vent')
def _(C, n):
    C.put(rect(C, .06, .06, .94, .94), '#5a5854', 1, z=0.6, g=0.5)
    inner = rect(C, .14, .14, .86, .86)
    sl = (C.y * 11) % 1
    C.put(inner, shade('#4a4844', 0.15 + 0.9 * ss(0.2, 0.9, sl)), 1, z=-0.8 + sl, g=0.6)
    for x in (-.78, .78):
        for y in (-.78, .78): C.put(disc(C, .05, x, y), '#8a8884', 1, z=0.6, g=0.4)
    C.put(ss(.5, .8, C.noise(6)) * C.a, '#2a2018', 0.4)
    C.k = 5


@paint('access')
def _(C, n):
    # only the seam, screws and grime, so the wall's own paint shows through
    o = rect(C, .05, .05, .95, .95); i = rect(C, .075, .075, .925, .925)
    C.put(rect(C, .02, .02, .98, .98, .06) * (0.4 + C.noise(8)), '#1a1612', 0.3, g=0.8)
    C.put(np.clip(o - i, 0, 1), '#141312', 0.9, z=-0.8)
    C.put(np.clip(i - rect(C, .09, .09, .91, .91), 0, 1), '#8a867e', 0.35, z=0.6, g=0.45)
    for x in (-.72, 0, .72):
        for y in (-.72, .72): C.put(disc(C, .04, x, y), '#6a665e', 1, z=0.7, g=0.4)
    C.put(rect(C, .4, .47, .6, .53), '#1a1816', 0.9, z=-1)
    C.put(ss(.55, .8, C.noise(5)) * i, '#3a2a1c', 0.3)
    C.k = 5


@paint('gauge')
def _(C, n):
    C.put(disc(C, .92), '#8a8478', 1, z=1, g=0.35); C.put(disc(C, .76), '#c8c4b0', 1, z=-0.8, g=0.2)
    def dr(d):
        c = C.w / 2
        for i in range(13):
            a = math.radians(135 + i * 22.5); r0 = c * (0.52 if i % 3 == 0 else 0.6)
            d.line([c + math.cos(a) * r0, c + math.sin(a) * r0, c + math.cos(a) * c * .7, c + math.sin(a) * c * .7], 255, 4 if i % 3 == 0 else 2)
    C.put(C.mask(dr), '#1a1a1a')
    c = C.w / 2
    C.put(C.mask(lambda d: d.arc([c * .32, c * .32, c * 1.68, c * 1.68], -10, 45, 255, 8)), '#a02818')
    C.put(C.mask(lambda d: d.line([c, c, c + c * .4, c - c * .42], 255, 5)), '#a02818'); C.put(disc(C, .08), '#222222')


@paint('warn')
def _(C, n):
    w = C.w
    tri = C.mask(lambda d: d.polygon([(w * .5, w * .08), (w * .94, w * .88), (w * .06, w * .88)], 255))
    inn = C.mask(lambda d: d.polygon([(w * .5, w * .2), (w * .85, w * .83), (w * .15, w * .83)], 255))
    bolt = C.mask(lambda d: d.polygon([(w * .54, w * .36), (w * .4, w * .62), (w * .5, w * .62), (w * .45, w * .79), (w * .62, w * .55), (w * .52, w * .55), (w * .6, w * .36)], 255))
    keep = C.worn(np.ones_like(tri), 0.35)
    C.put(tri * keep, '#16140f', 0.95, g=0.6); C.put(inn * keep, '#c09a28', 0.95, z=0.2, g=0.6); C.put(bolt * keep, '#16140f', 0.95)


@paint('hazard')
def _(C, n):
    band = rect(C, .01, .12, .99, .88, .005); keep = C.worn(band, 0.45)
    st = ss(.48, .52, np.abs(((C.x * 8 + C.y * 1.5) % 1) - .5) * 2)
    C.put(keep, '#16140f', 0.85, g=0.7); C.put(keep * st, '#9a7a2a', 0.85, z=0.2, g=0.65)


@paint('seam')
def _(C, n):
    # a welded joint between two plates
    y = np.abs(C.cy + (C.noise(6, 3) - .5) * .05)
    end = ss(0, .04, C.x) * ss(0, .04, 1 - C.x)
    C.put(ss(.9, .1, y) * end * (0.5 + C.noise(8)), '#1a1612', 0.45, g=0.85)
    bead = ss(.22, .1, y) * end
    rip = 0.5 + 0.5 * np.sin(C.x * 260 + y * 20)
    C.put(bead, shade('#5c5650', 0.6 + rip * 0.5), 0.9, z=1.0 + rip * 0.5, g=0.5)
    C.k = 4


@paint('bolts')
def _(C, n):
    end = ss(0, .03, C.x) * ss(0, .03, 1 - C.x)
    C.put(rect(C, 0, .2, 1, .8) * end, '#4c4a46', 0.85, z=0.6, g=0.55)
    C.put((rect(C, 0, .19, 1, .22) + rect(C, 0, .78, 1, .81)) * end, '#121110', 0.9, z=-0.6)
    for i in range(12):
        d = np.hypot((C.x - (i + .5) / 12) * 4, C.y - .5)
        C.put(ss(.16, .12, d), '#2a2622', 0.6)
        C.put(ss(.11, .08, d), '#8c8880', 1, z=ss(.12, 0, d) * 1.5, g=0.4)
    C.k = 4


for key, s, col, fr in (('s_deck', 'DECK 02', '#c4c0b0', False), ('s_volt', 'HIGH VOLTAGE', '#c09a28', True), ('s_emp', 'EMP', '#b03a28', True),
                        ('s_core', 'CORE 11', '#c4c0b0', False), ('s_galley', 'GALLEY', '#c4c0b0', False), ('s_bay', 'BAY 3', '#c09a28', False),
                        ('s_o2', 'O2 / H2O', '#9ab4b8', True), ('s_num', '07', '#c4c0b0', False), ('s_num2', '11', '#c09a28', False),
                        ('s_roof', 'R-41', '#d8d4c8', False), ('s_exit', 'EXIT', '#d8d4c8', True)):
    paint(key)(lambda C, n, s=s, col=col, fr=fr: stencil(C, s, col, (0.1, 0.26, 0.9, 0.74) if fr else (0.06, 0.18, 0.94, 0.82), 0.4, fr))


@paint('s_arrow')
def _(C, n):
    w = C.w
    m = C.mask(lambda d: d.polygon([(w * .1, w * .4), (w * .55, w * .4), (w * .55, w * .2), (w * .92, w * .5), (w * .55, w * .8), (w * .55, w * .6), (w * .1, w * .6)], 255))
    C.put(C.worn(m, .4), '#c09a28', 0.85, z=0.15, g=0.7)


@paint('s_cross')
def _(C, n):
    m = np.maximum(rect(C, .38, .12, .62, .88), rect(C, .12, .38, .88, .62))
    C.put(C.worn(m, .5), '#7a3a30', 0.75, z=0.15, g=0.6)


@paint('label')
def _(C, n):
    C.put(rect(C, .06, .2, .94, .8), '#8c887c', 1, z=0.6, g=0.4)
    C.put(rect(C, .1, .25, .9, .4), '#1e2a30', 1)
    C.put(C.text('MK III', (.14, .27, .6, .38)), '#b8b8a8')
    C.put(C.mask(lambda d: [d.rectangle([C.w * .12, C.h * (.47 + i * .07), C.w * (.4 + C.r.random() * .48), C.h * (.5 + i * .07)], 255) for i in range(4)]), '#2a2824', 0.8)


@paint('note')
def _(C, n):
    m = rect(C, .18, .1, .82, .92) * (1 - ss(.0, .02, (C.x - .7) + (C.y - .8)))
    C.put(rect(C, .2, .13, .85, .95, .03), '#000000', 0.35)
    C.put(m, shade('#a09880', 0.8 + C.noise(5) * 0.3), 1, z=0.4, g=0.85)
    def dr(d):
        for i in range(11):
            y = C.h * (.22 + i * .058); x = C.w * .25
            while x < C.w * (.55 + C.r.random() * .2):
                L = C.w * (.03 + C.r.random() * .1); d.line([x, y, x + L, y + C.r.normal(0, 1)], 200, 3); x += L + C.w * .03
    C.put(C.mask(dr, .5), '#2a3040', 0.8)
    C.put(rect(C, .38, .06, .62, .15), '#b0a070', 0.85, z=0.2)


@paint('tape')
def _(C, n):
    for a in (0.7, -0.75):
        u = C.cx * math.cos(a) + C.cy * math.sin(a); v = -C.cx * math.sin(a) + C.cy * math.cos(a)
        m = ss(.2, .18, np.abs(v)) * ss(.9, .86, np.abs(u) + (C.noise(20, 2) - .5) * .1)
        wr = C.noise(10, 3)
        C.put(m, shade('#7c7c78', 0.85 + wr * 0.3 + 0.06 * np.sin(u * 120)), 1, z=0.5 + wr * 0.6, g=0.45)


@paint('spill')
def _(C, n):
    m = blob(C, 0.5, 0.5, 0.06)
    ring = np.clip(m - blob(C, 0.42, 0.5, 0.1), 0, 1)
    C.put(m, '#6a6450', 0.45, g=0.25); C.put(ring, '#8a8468', 0.5, z=0.4, g=0.4)
    r2 = ss(.05, .01, np.abs(np.hypot(C.cx - .4, C.cy + .4) - .3))
    C.put(r2 * ss(.3, .6, C.noise(6)), '#4a3a28', 0.5, g=0.5)


@paint('switches')
def _(C, n):
    C.put(rect(C, .02, .06, .98, .94), '#2a2c2c', 1, z=0.5, g=0.55)
    for i in range(8):
        for j in range(2):
            x, y = (i + .5) / 8 * .92 + .04, .32 + j * .4
            d = np.hypot((C.x - x) * 2, C.y - y)
            C.put(rect(C, x - .035, y - .2, x + .035, y - .16, .004), '#b8b4a4', 0.8)
            C.put(ss(.1, .08, d), '#8a8a86', 1, z=0.8, g=0.35)
            C.put(rect(C, x - .01, y - (.1 if (i + j) % 3 else 0), x + .01, y + (0 if (i + j) % 3 else .1), .004), '#c8c8c0', 1, z=1.2, g=0.3)
    C.k = 4


# ------------------------------------------------------------------ world
@paint('crack')
def _(C, n):
    m = cracks(C, 3, 30, 4, 0.12)
    C.put(ndimage.gaussian_filter(m, 6) * 2.5, '#2a2826', 0.35)
    C.put(ndimage.gaussian_filter(m, .7), '#121110', 0.95, z=-1.5, g=0.95)
    C.k = 4


@paint('stain')
def _(C, n):
    m = blob(C, 0.55, 0.55, 0.2, 3)
    edge = np.clip(m - ndimage.gaussian_filter(m, 10) * 1.1, 0, 1) * 3
    C.put(m * (0.5 + C.noise(10) * .8), '#3a342c', 0.45, g=0.6); C.put(edge, '#2a241e', 0.4)


@paint('damp')
def _(C, n):
    top = ss(.75, .1, C.y + (C.noise(5, 4, 2, .3) - .5) * .9) * ss(.5, .3, np.abs(C.x - .5) + (C.noise(4) - .5) * .2)
    m = np.maximum(top, drips(C, 20, 0.05, 0.9, 0.03, 0.85)) * C.border(.06)
    C.put(m * (0.6 + .6 * C.noise(10)), '#24221e', 0.6, g=0.45)


@paint('scorch')
def _(C, n):
    a = np.arctan2(C.cy, C.cx); rays = C.noise(20, 3)
    streak = ndimage.map_coordinates(rays, [C.rad * C.h * .3, (a + math.pi) / math.tau * (C.w - 1)], order=1)
    m = ss(.85, .2, C.rad + (streak - .5) * .5 + (C.noise(5) - .5) * .5)
    C.put(m * C.border(), shade('#141210', 0.8 + C.noise(20) * .8), 0.9, z=C.noise(20) * .5, g=0.95)


@paint('slime')
def _(C, n):
    src = ss(0.5, 0.1, np.hypot((C.x - .5) * 1.1, (C.y - .15) * 2.4) + (C.noise(5) - .5) * .4)
    m = np.maximum(src, drips(C, 16, 0.12, 0.85, 0.05, 0.7)) * C.border()
    f = C.noise(10)
    C.put(ss(.1, .6, m), shade('#262c22', 0.6 + f), 0.9, z=m + f, g=0.2)
    C.k = 5


@paint('patch')
def _(C, n):
    f = C.noise(14)
    m = rect(C, .12, .16, .88, .84, .01)
    d = np.maximum(np.abs(C.cx) * 1.0, np.abs(C.cy) * 1.1) + (C.noise(8) - .5) * .12
    m = ss(.74, .73, d); rim = ss(.765, .75, d) * (1 - ss(.735, .72, d))
    C.put(m, shade('#3a3a3a', 0.7 + f * .7), 0.8, z=0.4 + f * .6, g=0.85)
    C.put(rim, '#161616', 0.8, z=0.6, g=0.4)


@paint('wear')
def _(C, n):
    m = blob(C, 0.5, 0.5, 0.45, 3) * (0.5 + C.noise(10, 4, .3, 2))
    C.put(m * C.border(), '#8a7c64', 0.4, g=0.35)


@paint('manhole')
def _(C, n):
    C.put(disc(C, .95), '#1a1a1a', 0.8)
    C.put(disc(C, .88), '#4a4844', 1, z=0.5, g=0.6)
    grid = (np.abs(((C.cx + C.cy) * 7) % 1 - .5) < .18) | (np.abs(((C.cx - C.cy) * 7) % 1 - .5) < .18)
    C.put(disc(C, .74) * grid, '#6a665e', 1, z=0.8, g=0.45)
    C.put(ss(.04, .01, np.abs(C.rad - .78)), '#151515', 1, z=-0.8)
    C.put(ss(.5, .75, C.noise(6)) * disc(C, .88), '#5a3420', 0.5, g=0.85)
    C.k = 4


@paint('drain')
def _(C, n):
    C.put(rect(C, .04, .2, .96, .8), '#4a4844', 1, z=0.5, g=0.6)
    bars = ss(.3, .35, (C.x * 12) % 1) * rect(C, .1, .28, .9, .72)
    C.put(bars, '#080808', 1, z=-1.5, g=0.9)
    C.put(ss(.5, .75, C.noise(6)) * rect(C, .04, .2, .96, .8), '#5a3420', 0.4)
    C.k = 4


@paint('gum')
def _(C, n):
    for i in range(40):
        a, d = C.r.random() * 6.3, math.sqrt(C.r.random()) * .85
        C.put(disc(C, .02 + C.r.random() * .035, math.cos(a) * d, math.sin(a) * d, .012), '#2c2a28' if i % 4 else '#8a867c', 0.7, z=0.5, g=0.6)


@paint('leaves')
def _(C, n):
    for i in range(16):
        a, d = C.r.random() * 6.3, math.sqrt(C.r.random()) * .75; cx, cy = math.cos(a) * d, math.sin(a) * d; t = C.r.random() * 6.3; L = .1 + C.r.random() * .08
        u = ((C.cx - cx) * math.cos(t) + (C.cy - cy) * math.sin(t)) / L; v = (-(C.cx - cx) * math.sin(t) + (C.cy - cy) * math.cos(t)) / L
        m = ss(1, .85, np.abs(u) ** 1.6 + np.abs(v * 2.2) ** 1.6)
        C.put(m, ['#6a5428', '#7a6a30', '#4e5a28', '#5a3c20'][i % 4], 1, z=0.5, g=0.7)


@paint('line')
def _(C, n):
    m = rect(C, .005, .3, .995, .7, .01)
    C.put(C.worn(m, .5), '#b09a48', 0.85, z=0.3, g=0.6)


@paint('edge')
def _(C, n):
    # dirt gathered along the foot of a wall; the wall is at the top of the cell
    m = ss(.95, .0, C.y + (C.noise(6, 4) - .5) * .6) * ss(0, .08, C.x) * ss(0, .08, 1 - C.x) * ss(0, .03, C.y)
    C.put(m * (0.6 + .7 * C.noise(16)), '#2a2620', 0.7, g=0.9)


def poster(C, bg, fg, title, sub):
    m = rect(C, .14, .04, .86, .96, .005) * ss(.3, .36, C.noise(8) + .25 - ss(.6, 1, C.x + C.y - .8) * .3)
    C.put(m, bg, 1, z=0.3, g=0.7)
    # an abstract skyline over a banded sky
    sky = rect(C, .2, .1, .8, .56, .004)
    C.put(m * sky, shade(fg, 0.5 + C.y), 0.9)
    def dr(d):
        x = C.w * .2
        while x < C.w * .8:
            w = C.w * (.04 + C.r.random() * .07); d.rectangle([x, C.h * (.22 + C.r.random() * .25), min(C.w * .8, x + w), C.h * .56], 255); x += w
    C.put(m * C.mask(dr), '#1c1c1c', 0.85)
    C.put(m * C.text(title, (.2, .62, .8, .74)), fg); C.put(m * C.text(sub, (.24, .79, .76, .85)), fg, 0.8)
    C.put(m * ss(.4, .8, C.noise(5)), '#3a3428', 0.35)


paint('poster')(lambda C, n: poster(C, '#b8b0a0', '#7a2a24', 'NOCTURNE', 'LIVE FRIDAY'))
paint('poster2')(lambda C, n: poster(C, '#2c4448', '#c8b890', 'MERIDIAN', 'NOW OPEN'))


@paint('paper')
def _(C, n):
    m = rect(C, .12, .1, .88, .9, .005); f = C.noise(6, 3)
    C.put(m, shade('#b4b0a4', 0.75 + f * .4), 1, z=f * 2, g=0.9)
    def dr(d):
        w, h = C.w, C.h
        d.rectangle([w * .18, h * .16, w * .82, h * .24], 255); d.rectangle([w * .18, h * .3, w * .5, h * .52], 150)
        for c in range(3):
            for i in range(22):
                y = h * (.3 + i * .025)
                if c < 2 and y < h * .54: continue
                d.line([w * (.18 + c * .22), y, w * (.36 + c * .22), y], 120, 2)
    C.put(C.mask(dr) * m, '#2a2a2a', 0.8)


@paint('sign')
def _(C, n):
    C.put(rect(C, .1, .1, .9, .9), '#1e3a30', 1, z=0.5, g=0.4)
    C.put(rect(C, .14, .14, .86, .86) - rect(C, .17, .17, .83, .83), '#c8c8b8')
    C.put(C.text('P', (.3, .25, .7, .75)), '#c8c8b8')


def shop(C, s, bg, fg):
    C.put(rect(C, .005, .08, .995, .92, .004), bg, 1, z=0.4, g=0.4)
    C.put(C.text(s, (.08, .3, .92, .7), SERIF, 0.12), fg, 1, z=0.6, g=0.3)


paint('shop')(lambda C, n: shop(C, 'HALVERN & CO', '#1c2422', '#c0a878'))
paint('shop2')(lambda C, n: shop(C, 'ASHGROVE TRUST', '#24221e', '#c8c8c0'))


@paint('rug')
def _(C, n):
    m = rect(C, .04, .04, .96, .96, .005); f = C.noise(30, 2)
    C.put(m, shade('#4a1e1a', .8 + f * .4), 1, z=f, g=0.95)
    d = np.maximum(np.abs(C.cx), np.abs(C.cy))
    C.put(ss(.86, .84, d) * ss(.7, .72, d), '#2a2420', 0.9)
    C.put(ss(.03, .01, np.abs(d - .66)) + ss(.03, .01, np.abs(np.abs(C.cx) + np.abs(C.cy) - .45)), '#8a6a40', 0.8)


@paint('wine')
def _(C, n):
    C.put(ss(.06, .02, np.abs(C.rad - .55) + (C.noise(8) - .5) * .05) * ss(.35, .55, C.noise(4)), '#5a1420', 0.6, g=0.6)
    C.put(disc(C, .08, .3, .75) + disc(C, .05, .5, .7), '#5a1420', 0.6)


@paint('menu')
def _(C, n):
    C.put(rect(C, .2, .06, .8, .94), '#2a1a14', 1, z=0.6, g=0.5)
    C.put(rect(C, .24, .1, .76, .9) - rect(C, .255, .115, .745, .885), '#a88848', 1, g=0.35)
    C.put(C.text('CARTE', (.32, .3, .68, .4), SERIF), '#a88848', 1, g=0.35)


@paint('seal')
def _(C, n):
    # a carved family crest for the dojo's lintel
    C.put(disc(C, .9), '#1e1610', 1, z=0.5, g=0.5)
    m = ss(.06, .03, np.abs(C.rad - .74))
    for i in range(3):
        a = i * math.tau / 3 - math.pi / 2
        m = np.maximum(m, disc(C, .2, math.cos(a) * .3, math.sin(a) * .3))
    C.put(m, '#a08040', 1, z=0.8, g=0.35)


@paint('ash')
def _(C, n):
    m = blob(C, 0.6, 0.6, 0.4, 3) * ss(.3, .6, C.noise(12, 4, .5, 1.5))
    C.put(m * C.border(), shade('#7a7a74', .7 + C.noise(30, 2) * .6), 0.8, z=C.noise(20) * .6, g=1)


@paint('moss')
def _(C, n):
    f = C.noise(16); m = ss(.4, .6, blob(C, .55, .6, .3, 4) * (f + .5))
    C.put(m, shade('#343c28', .6 + f), 0.9, z=f * 1.5, g=0.95)


@paint('tyre')
def _(C, n):
    m = np.zeros_like(C.x)
    for o in (.3, .7): m = np.maximum(m, ss(.14, .08, np.abs(C.y - o - np.sin(C.x * 3) * .05)))
    tread = .6 + .4 * ss(.3, .6, (C.x * 40 + C.y * 6) % 1)
    C.put(m * tread * ss(0, .25, C.x) * ss(0, .25, 1 - C.x) * (.5 + C.noise(6)), '#141414', 0.55, g=0.7)


def bleed(c, a):
    """Carry colour out under clear pixels so filtering leaves no dark fringe."""
    solid = a > 0.08
    if not solid.any(): return c
    idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    return c[idx[0], idx[1]]


def main():
    N = U * GRID
    for ai, atlas in enumerate(ATLASES):
        col = np.zeros((N, N, 4), np.float32); nrm = np.zeros((N, N, 3), np.float32); nrm[...] = (0.5, 0.5, 0.8)
        for i, (name, (at, c, r, w, h)) in enumerate(CELLS.items()):
            if at != atlas: continue
            C = Cell(w * U, h * U, 100 + i); P[name](C, name)
            C.a *= C.border(0.012)
            rgb = bleed(C.c, C.a)
            z = ndimage.gaussian_filter(C.z, 1.2) * C.k * 1.6
            gy, gx = np.gradient(z)
            nx, ny = -gx, -gy           # v runs down the image, as in glTF
            l = np.sqrt(nx * nx + ny * ny + 1)
            sl = (slice(r * U, (r + h) * U), slice(c * U, (c + w) * U))
            col[sl] = np.dstack([rgb, C.a])
            nrm[sl] = np.dstack([nx / l * .5 + .5, ny / l * .5 + .5, np.clip(C.g, 0.05, 1)])
        b = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
        # Resize channels apart, or Pillow premultiplies the colour away.
        chans = [Image.fromarray(b(col[..., k])).resize((SIZE, SIZE), Image.LANCZOS) for k in range(4)]
        Image.merge('RGBA', chans).save(OUT + f'decal_{atlas}.webp', quality=82, alpha_quality=80, exact=True, method=6)
        Image.fromarray(b(nrm)).resize((NSIZE, NSIZE), Image.LANCZOS).save(OUT + f'decal_{atlas}_n.webp', quality=85, method=6)
        if '--preview' in sys.argv:
            bg = np.full((N, N, 3), 0.45, np.float32); a = col[..., 3:]
            Image.fromarray(b(bg * (1 - a) + col[..., :3] * a)).save(f'/tmp/v/decal_{atlas}.jpg', quality=85)
        print(atlas, os.path.getsize(OUT + f'decal_{atlas}.webp') // 1024, os.path.getsize(OUT + f'decal_{atlas}_n.webp') // 1024, 'KiB')


if __name__ == '__main__':
    main()
