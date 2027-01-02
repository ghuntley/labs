"""Paints the picture atlas used on signs, paintings, papers, crests and rugs.
python3 tests/shrek-the-third/world/pictures.py"""
import math, os, sys, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cells import PIC, PIC_GRID

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/shrek-the-third/assets/world')
C = 256; S = 512


def rgb(h):
    if isinstance(h, tuple): return h
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def sh(c, k): return tuple(int(max(0, min(255, v * k))) for v in rgb(c))
def mx(a, b, t): a, b = rgb(a), rgb(b); return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def font(sz):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf', 'DejaVuSerif-Bold.ttf']:
        try: return ImageFont.truetype(f, int(sz))
        except OSError: pass
    return ImageFont.load_default(int(sz))

def fbm(n, seed, cells=4, oct=4):
    r = np.random.default_rng(seed); o = np.zeros((n, n), np.float32); a = 1
    for i in range(oct):
        k = cells * 2 ** i; o += ndimage.zoom(r.random((k + 3, k + 3)).astype(np.float32), n / k, order=3)[:n, :n] * a; a *= .5
    return (o - o.min()) / np.ptp(o)


class P:
    """Drawing in 0..100 units."""
    def __init__(s, bg, seed=0, n=S):
        s.n = n; s.im = Image.new('RGB', (n, n), rgb(bg)); s.d = ImageDraw.Draw(s.im, 'RGBA'); s.r = random.Random(seed); s.seed = seed; s.k = n / 100
    def _p(s, pts): return [(x * s.k, y * s.k) for x, y in pts]
    def _c(s, c, a=255): return None if c is None else (*rgb(c), a)
    def rect(s, x0, y0, x1, y1, c, o=None, w=1, a=255, r=0): s.d.rounded_rectangle([x0 * s.k, y0 * s.k, x1 * s.k, y1 * s.k], r * s.k, fill=s._c(c, a), outline=s._c(o), width=int(w * s.k))
    def ell(s, x, y, rx, ry=None, c='#000', o=None, w=1, a=255):
        ry = rx if ry is None else ry; s.d.ellipse([(x - rx) * s.k, (y - ry) * s.k, (x + rx) * s.k, (y + ry) * s.k], fill=s._c(c, a), outline=s._c(o), width=int(w * s.k))
    def poly(s, pts, c, o=None, w=1, a=255): s.d.polygon(s._p(pts), fill=s._c(c, a), outline=s._c(o), width=int(w * s.k))
    def line(s, pts, c, w=1, a=255):
        q = s._p(pts); s.d.line(q, fill=s._c(c, a), width=max(1, int(w * s.k)), joint='curve')
        for x, y in (q[0], q[-1]): rr = w * s.k / 2; s.d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=s._c(c, a))
    def arc(s, x, y, r, a0, a1, c, w=1): s.d.arc([(x - r) * s.k, (y - r) * s.k, (x + r) * s.k, (y + r) * s.k], a0, a1, fill=s._c(c), width=int(w * s.k))
    def pie(s, x, y, rx, ry, a0, a1, c): s.d.pieslice([(x - rx) * s.k, (y - ry) * s.k, (x + rx) * s.k, (y + ry) * s.k], a0, a1, fill=s._c(c))
    def text(s, t, x, y, sz, c): s.d.text((x * s.k, y * s.k), t, font=font(sz * s.k), fill=s._c(c), anchor='mm')
    def star(s, x, y, r, c, n=5, q=.45): s.poly([(x + math.cos(-1.5708 + i * math.pi / n) * r * (q if i % 2 else 1), y + math.sin(-1.5708 + i * math.pi / n) * r * (q if i % 2 else 1)) for i in range(2 * n)], c)
    def grad(s, top, bot, y0=0, y1=100):
        for i in range(int(y0 * s.k), int(y1 * s.k)): s.d.line([(0, i), (s.n, i)], fill=mx(top, bot, (i / s.k - y0) / (y1 - y0)))
    def glow(s, x, y, r, c, a=120):
        L = Image.new('L', (s.n, s.n), 0); ImageDraw.Draw(L).ellipse([(x - r) * s.k, (y - r) * s.k, (x + r) * s.k, (y + r) * s.k], fill=a)
        s.im.paste(Image.new('RGB', s.im.size, rgb(c)), (0, 0), L.filter(ImageFilter.GaussianBlur(r * s.k * .5)))
    def blur(s, r=1): s.im.paste(s.im.filter(ImageFilter.GaussianBlur(r * s.k)))
    def arr(s): return np.asarray(s.im, np.float32) / 255
    def put(s, a): s.im.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)))
    def grain(s, amt=.12, cells=6):
        a = s.arr(); n = fbm(s.n, s.seed, cells)[..., None]; f = np.random.default_rng(s.seed).random((s.n, s.n, 1)).astype(np.float32)
        s.put(a * (1 - amt + amt * 2 * n) * (1 - amt * .4 + amt * .8 * f))
    def vignette(s, k=.5):
        y, x = np.mgrid[0:s.n, 0:s.n] / s.n - .5; v = 1 - k * np.clip((x * x + y * y) * 2.6, 0, 1); s.put(s.arr() * v[..., None])
    def paint(s):
        """Oil-paint finish: smeared strokes, canvas tooth, varnish."""
        a = s.arr(); n = fbm(s.n, s.seed + 9, 16, 3)
        sm = ndimage.uniform_filter1d(a, 7, axis=1); sm2 = ndimage.uniform_filter1d(a, 7, axis=0)
        a = np.where((n > .5)[..., None], sm, sm2) * .6 + a * .4
        y, x = np.mgrid[0:s.n, 0:s.n]; a = a * (1 + .03 * np.sin(x * 1.6) * np.sin(y * 1.6))[..., None]
        s.put(a * np.array([1.03, 1., .92])); s.grain(.08); s.vignette(.55)
    def paper(s, base='#e6d3a8'):
        s.rect(0, 0, 100, 100, base); s.grain(.1, 5); s.vignette(.25)
    def scribble(s, x0, y0, x1, rows, gap=6, c='#4a3420', w=1.1):
        for i in range(rows):
            y = y0 + i * gap; x = x0; end = x1 - (s.r.uniform(0, 25) if i == rows - 1 or s.r.random() < .15 else 0)
            while x < end - 4:
                L = min(s.r.uniform(5, 14), end - x); s.line([(x + t, y + math.sin(t * 2.2 + i) * .8) for t in np.arange(0, L, 1.)], c, w); x += L + 3
    def ball(s, x, y, rx, ry, c):
        """Softly shaded ellipsoid."""
        s.ell(x, y, rx, ry, sh(c, .62))
        for i in range(1, 7): t = i / 7; s.ell(x - rx * .22 * t, y - ry * .25 * t, rx * (1 - t * .75), ry * (1 - t * .75), mx(sh(c, .7), mx(c, '#fff4dc', .35), t))


def crown(p, x, y, s, c='#e8b830'):
    q = [(-1, .5), (-1.15, -.5), (-.5, 0), (0, -.8), (.5, 0), (1.15, -.5), (1, .5)]
    p.poly([(x + a * s, y + b * s) for a, b in q], c, sh(c, .6), s * .08); p.rect(x - s, y + s * .55, x + s, y + s * .85, sh(c, .85))
    for a, b in ((-1.15, -.5), (0, -.8), (1.15, -.5)): p.ell(x + a * s, y + b * s, s * .16, c=c)
    p.ell(x, y + s * .15, s * .16, c='#c02030')

def portrait(p, bg, coat, hair, kind):
    p.grad(sh(bg, 1.2), sh(bg, .5)); p.glow(40, 35, 30, mx(bg, '#ffe0b0', .5), 110)
    p.rect(0, 0, 22, 100, sh(coat, .6), a=150); p.rect(16, 0, 24, 100, sh(coat, .4), a=120); p.blur(1.5)
    skin = '#e8b48c' if kind != 'frog' else '#7aa848'
    if kind == 'queen': p.ell(50, 42, 19, 24, sh(hair, .8))
    p.ell(50, 100, 38, 34, sh(coat, .7)); p.ell(46, 98, 30, 30, coat); p.ell(40, 92, 14, 18, mx(coat, '#ffffff', .15), a=120)
    p.rect(44, 52, 56, 70, sh(skin, .8))
    if kind == 'frog':
        p.ball(50, 44, 22, 16, skin); p.ball(39, 31, 7, 7, skin); p.ball(61, 31, 7, 7, skin)
        for x in (39, 61): p.ell(x, 31, 4, c='#f4f0d0'); p.ell(x, 31, 2, 3, '#201810')
        p.arc(50, 40, 14, 30, 150, '#3a5020', 1.5); crown(p, 50, 22, 9)
    else:
        p.ball(50, 42, 13, 16, skin)
        if kind == 'king': p.pie(50, 46, 14, 18, 0, 180, hair); p.ell(50, 50, 8, 3, sh(hair, .9))
        if kind == 'prince': p.pie(50, 36, 15, 14, 160, 380, hair); p.ell(58, 30, 10, 6, mx(hair, '#ffffff', .2))
        else: p.pie(50, 37, 14.5, 13, 180, 360, hair)
        for x in (45, 55): p.ell(x, 42, 2.2, 1.4, '#f8f0e8'); p.ell(x, 42, 1.1, c='#302018'); p.line([(x - 3, 38.5), (x + 3, 38.5)], sh(hair, .7), 1)
        p.line([(50, 42), (49, 47), (51, 47.5)], sh(skin, .7), 1); p.arc(50, 48, 5, 40, 140, '#904030', 1.2)
        if kind in ('king', 'queen'): crown(p, 50, 24, 10)
    p.poly([(36, 68), (50, 80), (64, 68), (58, 64), (50, 70), (42, 64)], '#f0e8d8'); p.line([(30, 78), (50, 96), (70, 78)], '#e0b040', 2.5); p.ell(50, 95, 4, c='#e0b040')
    p.paint()

def hills(p, cols, y0=55):
    for i, c in enumerate(cols):
        ph = p.r.uniform(0, 6); y = y0 + i * 11
        p.poly([(0, 100)] + [(x, y + math.sin(x * .06 + ph) * 6 + math.sin(x * .17 + ph * 2) * 2) for x in range(0, 101, 4)] + [(100, 100)], c)
def tree(p, x, y, s, c='#3e6a2a'):
    p.rect(x - s * .08, y - s * .6, x + s * .08, y, '#4a3020')
    for i in range(7): p.ball(x + p.r.uniform(-.3, .3) * s, y - s * (.7 + p.r.uniform(0, .35)), s * .28, s * .25, c)
def castle(p, x, y, s, c='#e8dcc0', roof='#c8683a'):
    p.rect(x - s, y - s * .6, x + s, y, c)
    for dx, h in ((-.9, 1), (-.4, 1.3), (0, 1.8), (.45, 1.25), (.9, 1)):
        p.rect(x + dx * s - s * .14, y - h * s, x + dx * s + s * .14, y, c); p.rect(x + dx * s + s * .04, y - h * s, x + dx * s + s * .14, y, sh(c, .8))
        p.poly([(x + dx * s - s * .2, y - h * s), (x + dx * s, y - h * s - s * .6), (x + dx * s + s * .2, y - h * s)], roof)
def clouds(p, n=5, c='#ffffff'):
    for i in range(n):
        x, y = p.r.uniform(10, 90), p.r.uniform(10, 35)
        for k in range(5): p.ell(x + k * 4 - 8, y + p.r.uniform(-2, 2), 7, 4, c, a=150)

def landscape(p):
    p.grad('#5a8ac8', '#f0dcb0', 0, 60); clouds(p); p.blur(1); hills(p, ['#8aa0b0']); castle(p, 62, 54, 9); hills(p, ['#7a9a50', '#5a8038', '#3e6428'], 62)
    p.poly([(48, 68), (54, 68), (70, 100), (40, 100)], '#c8b088'); tree(p, 18, 88, 40); tree(p, 84, 80, 22, '#6a7a2a'); p.paint()
def seascape(p):
    p.grad('#e89060', '#f8d890', 0, 55); p.glow(60, 48, 14, '#fff0c0', 220); p.grad('#c88a60', '#2a4060', 55, 100)
    for i in range(60): x, y = p.r.uniform(0, 100), p.r.uniform(57, 100); p.line([(x, y), (x + 6, y)], '#f8d8a0' if abs(x - 60) < 15 else '#8090a0', .8, 150)
    shipshape(p, 35, 62, 16, '#3a2a28', '#e8d0b0'); p.paint()
def shipshape(p, x, y, s, hull, sail):
    p.poly([(x - s, y - s * .3), (x + s, y - s * .3), (x + s * .7, y + s * .15), (x - s * .7, y + s * .15)], hull)
    for dx, h in ((-.4, 1.3), (.3, 1.6)):
        p.line([(x + dx * s, y - s * .3), (x + dx * s, y - h * s)], hull, s * .06)
        for k in range(2): yy = y - h * s * (.95 - k * .35); p.poly([(x + dx * s - s * .35, yy), (x + dx * s + s * .35, yy), (x + dx * s + s * .42, yy + s * .42), (x + dx * s - s * .42, yy + s * .42)], sail)
def ship(p):
    p.grad('#4a78b0', '#c8dce8', 0, 62); clouds(p); p.blur(1); p.grad('#3a6a90', '#1a3050', 62, 100)
    for i in range(50): x, y = p.r.uniform(0, 100), p.r.uniform(64, 100); p.line([(x, y), (x + 5, y)], '#c0d8e8', .8, 120)
    shipshape(p, 50, 68, 26, '#5a3420', '#f4ecd8'); p.paint()
def still(p):
    p.grad('#3a2a20', '#1a120c'); p.rect(0, 68, 100, 100, '#6a4a30'); p.poly([(20, 68), (80, 68), (90, 100), (10, 100)], '#d8ccb0')
    p.ball(68, 48, 10, 16, '#3a6a8a'); p.rect(64, 24, 72, 36, '#3a6a8a'); p.ell(42, 72, 24, 6, '#c8c0b0')
    for x, y, c in ((32, 64, '#c02a20'), (46, 62, '#d8a020'), (40, 52, '#c84a20'), (54, 67, '#7a9a30')): p.ball(x, y, 8, 7.5, c)
    for i in range(9): p.ball(22 + (i % 3) * 5 + i, 70 + (i // 3) * 4, 3.4, 3.4, '#5a2a6a')
    p.paint()
def flowers(p):
    p.grad('#2a3a30', '#141a14'); p.ball(50, 78, 14, 16, '#b08850')
    for i in range(14):
        a = i * 2.4; d = 8 + i * 1.6; x, y = 50 + math.cos(a) * d, 42 + math.sin(a) * d * .8; p.line([(50, 66), (x, y)], '#3a6a2a', 1.5); p.ell((x + 50) / 2 + 4, (y + 66) / 2, 5, 2.5, '#4a7a30')
    for i in range(14):
        a = i * 2.4; d = 8 + i * 1.6; x, y = 50 + math.cos(a) * d, 42 + math.sin(a) * d * .8; c = p.r.choice(['#d83a4a', '#f0c040', '#f0e8e0', '#e87aa0', '#8a6ad0'])
        for k in range(6): p.ball(x + math.cos(k) * 4, y + math.sin(k) * 4, 4, 4, c)
        p.ell(x, y, 2.5, c='#e0a020')
    p.paint()

def face(p, x, y, s, hair='#f0c850', skin='#f0c098'):
    p.ell(x, y + s * 1.9, s * 1.6, s * 1.1, '#a02030'); p.rect(x - s * .3, y + s * .6, x + s * .3, y + s * 1.2, sh(skin, .85)); p.ball(x, y, s * .8, s, skin)
    p.pie(x, y - s * .3, s * .95, s * .9, 170, 370, hair); p.ell(x + s * .4, y - s * .75, s * .6, s * .35, mx(hair, '#ffffff', .25))
    for d in (-1, 1): p.ell(x + d * s * .3, y, s * .09, c='#302018')
    p.pie(x, y + s * .35, s * .35, s * .25, 0, 180, '#ffffff')
def poster1(p):
    p.rect(0, 0, 100, 100, '#8a1a2a')
    for i in range(12): a = i * math.pi / 6; p.poly([(50, 52), (50 + math.cos(a) * 80, 52 + math.sin(a) * 80), (50 + math.cos(a + .25) * 80, 52 + math.sin(a + .25) * 80)], '#b02a3a')
    p.rect(3, 3, 97, 97, None, '#e8c878', 6); p.rect(9, 9, 91, 91, None, '#e8b830', 1.5); face(p, 50, 50, 15); crown(p, 50, 22, 11); p.rect(6, 80, 94, 94, '#e8b830'); p.text('TONIGHT', 50, 87, 10, '#6a1020'); p.grain(.08)
def poster2(p):
    p.paper(); p.rect(8, 8, 92, 92, None, '#5a3a20', 1.5); p.text('HEAR YE', 50, 20, 13, '#7a1a1a'); p.star(50, 42, 11, '#c89020'); p.scribble(18, 60, 82, 5); p.grain(.06)
def poster3(p):
    p.paper('#d8e0e8'); p.rect(0, 0, 100, 30, '#2a4a8a'); p.text('JOUST', 50, 15, 16, '#f0d060')
    for d in (-1, 1): p.line([(50 - d * 28, 85), (50 + d * 28, 40)], '#6a4a2a', 3); p.poly([(50 + d * 28, 40), (50 + d * 18, 42), (50 + d * 26, 50)], '#c02a2a')
    shield(p, 50, 64, 16, '#2a4a8a', '#f0d060'); p.grain(.08)
def wanted(p):
    p.paper('#dcc496'); p.text('WANTED', 50, 14, 15, '#3a2414'); p.rect(24, 26, 76, 72, '#c8ac7c', '#3a2414', 1)
    p.ell(50, 52, 15, 15, '#7a9a48'); [p.line([(50 + d * 12, 42), (50 + d * 20, 34)], '#7a9a48', 4) for d in (-1, 1)]
    for d in (-1, 1): p.ell(50 + d * 6, 49, 2, c='#2a1a10'); p.line([(50 + d * 10, 44), (50 + d * 3, 46)], '#2a1a10', 1.5)
    p.arc(50, 64, 7, 220, 320, '#2a1a10', 1.5); p.scribble(20, 80, 80, 2, 7); p.grain(.08)
def shield(p, x, y, s, c, t):
    pts = [(x - s, y - s), (x + s, y - s), (x + s, y)] + [(x + s * math.cos(a) * (1 - a / 4), y + s * 1.3 * math.sin(a)) for a in np.linspace(0, 1.5708, 8)]
    pts += [(2 * x - a, b) for a, b in reversed(pts[3:-1])]; p.poly(pts, c, t, s * .15)

def news(p):
    p.paper('#e4dccb'); p.text('The Kingdom Times', 50, 10, 8.5, '#201c18'); p.line([(6, 17), (94, 17)], '#201c18', 1); p.rect(8, 21, 70, 27, '#302a24')
    p.rect(8, 31, 48, 62, '#a8a090'); castle(p, 28, 60, 13, '#6a645c', '#4a443e')
    p.scribble(53, 33, 92, 6, 5.5, '#5a544c', 1.4); p.scribble(8, 68, 48, 5, 5.5, '#5a544c', 1.4); p.scribble(53, 68, 92, 5, 5.5, '#5a544c', 1.4)
def page(p):
    p.paper('#eadbb8'); p.rect(10, 10, 26, 26, '#8a1a20'); p.text('O', 18, 18, 14, '#e8c050'); p.scribble(30, 13, 90, 3); p.scribble(10, 33, 90, 10); p.rect(5, 5, 95, 95, None, '#a88040', .8)
def letter(p):
    p.paper('#f0e4c8'); p.scribble(14, 16, 50, 1); p.scribble(14, 28, 86, 7, 7, '#2a2a50'); p.scribble(50, 82, 84, 1, c='#2a2a50'); p.ell(24, 84, 7, c='#a01820'); p.ell(24, 84, 4, c='#c02830')
def script(p):
    p.paper('#f2eee4'); p.text('ACT I', 50, 10, 8, '#222222')
    for i in range(4): y = 22 + i * 19; p.rect(40, y, 60, y + 3, '#333333'); p.scribble(22, y + 8, 78, 2, 5, '#555555', 1)
def ticket(p):
    p.rect(0, 0, 100, 100, '#d8a040'); p.rect(5, 5, 95, 95, None, '#7a1a1a', 2); p.rect(9, 9, 91, 91, None, '#7a1a1a', .8); p.text('ADMIT', 50, 36, 20, '#7a1a1a'); p.text('ONE', 50, 64, 20, '#7a1a1a'); p.star(20, 64, 6, '#7a1a1a'); p.star(80, 64, 6, '#7a1a1a'); p.grain(.1)
def chart(p):
    p.paper('#dcc79a'); n = fbm(S, 5, 3, 5); a = p.arr(); land = (n > .52)[..., None]; edge = (np.abs(n - .52) < .008)[..., None]
    a = np.where(land, a * np.array([.95, .9, .7]), a * np.array([.75, .85, .85])); a = np.where(edge, a * .4, a); p.put(a)
    for i in range(14): t = i / 13; p.ell(25 + t * 45, 70 - t * 35 + math.sin(t * 8) * 5, 1, c='#a02020')
    p.line([(68, 31), (74, 37)], '#a02020', 2); p.line([(74, 31), (68, 37)], '#a02020', 2); p.star(15, 18, 9, '#5a3a20', 4, .3)
def notice(p):
    p.rect(0, 0, 100, 100, '#8a6440'); p.grain(.2, 20)
    for i in range(6):
        x, y = 6 + (i % 3) * 31 + p.r.uniform(-2, 2), 8 + (i // 3) * 46 + p.r.uniform(-3, 3); p.rect(x, y, x + 26, y + 36, p.r.choice(['#eadbb8', '#e0c8a0', '#f0e8d8'])); p.scribble(x + 4, y + 10, x + 22, 5, 5, w=.9); p.ell(x + 13, y + 4, 1.8, c='#b02020')
def menu(p):
    p.rect(0, 0, 100, 100, '#26302c'); p.grain(.15); p.text('FARE', 50, 14, 13, '#f0ece0')
    for i in range(6): y = 32 + i * 11; p.scribble(12, y, 60, 1, c='#d8d8d0', w=1.4); p.scribble(76, y, 90, 1, c='#f0d080', w=1.4)

def board(p, c):
    p.rect(0, 0, 100, 100, c); a = p.arr(); n = fbm(S, p.seed, 4); g = ndimage.zoom(np.random.default_rng(p.seed).random((64, 4)), (8, 128))[:S, :S]
    p.put(a * (.85 + .2 * g[..., None]) * (.9 + .2 * n[..., None])); p.rect(4, 4, 96, 96, None, '#d8a838', 2.5); p.vignette(.3)
G = '#e8c060'
def sign_mug(p): board(p, '#5a2a18'); p.arc(62, 54, 13, -90, 90, G, 6); p.rect(28, 34, 62, 78, G, r=3); [p.ell(x, 32, 9, 8, '#fff4e0') for x in (33, 45, 57)]; [p.line([(x, 44), (x, 72)], '#a87a30', 2) for x in (38, 45, 52)]
def sign_bread(p): board(p, '#3a4a2a'); p.ball(50, 55, 32, 18, '#c8843a'); [p.line([(x, 46), (x + 8, 60)], '#f0d098', 3) for x in (34, 46, 58)]
def sign_shoe(p): board(p, '#4a2a5a'); p.poly([(20, 66), (22, 58), (45, 56), (70, 36), (80, 40), (80, 54), (60, 62), (50, 70), (24, 70)], '#a8dcf8', '#ffffff', 1); p.poly([(70, 56), (78, 54), (76, 76), (73, 76)], '#a8dcf8'); p.star(30, 36, 8, '#ffffff', 4, .25)
def sign_potion(p): board(p, '#1e3a3a'); p.rect(43, 20, 57, 42, '#c8e0e0'); p.ell(50, 60, 22, c='#c8e0e0'); p.pie(50, 60, 19, 19, -10, 190, '#b040d0'); p.ell(50, 57, 18, 4, '#d070f0'); p.rect(42, 14, 58, 22, '#a87a48'); p.ell(44, 66, 3, c='#f0c0ff'); p.ell(55, 70, 2, c='#f0c0ff')
def sign_crown(p): board(p, '#7a1a24'); crown(p, 50, 50, 26)
def sign_sword(p):
    board(p, '#2a2e3a')
    for d in (-1, 1): p.line([(50 - d * 26, 76), (50 + d * 28, 22)], '#d0d8e0', 6); p.line([(50 - d * 26, 58), (50 - d * 8, 76)], G, 5); p.ell(50 - d * 30, 80, 4, c=G)
def sign_apple(p): board(p, '#2a4a6a'); p.ball(42, 56, 18, 21, '#c8202a'); p.ball(58, 56, 18, 21, '#c8202a'); p.line([(50, 40), (53, 24)], '#6a4a2a', 4); p.ell(62, 28, 9, 4.5, '#5a9a30')
def sign_boot(p): board(p, '#6a4a1a'); p.poly([(36, 18), (60, 18), (60, 56), (82, 64), (84, 78), (34, 78)], '#2a1a12', G, 1.5); p.rect(32, 16, 64, 28, '#8a5a30', G, 1.5); p.rect(34, 76, 84, 82, G)

def target(p):
    p.rect(0, 0, 100, 100, '#d8c088')
    for i, c in enumerate(['#f0ead8', '#f0ead8', '#2a2a2a', '#2a6ab0', '#c82a2a', '#f0c020']): p.ell(50, 50, 48 - i * 8, c=c, o='#806040', w=.4)
    p.grain(.1, 20)
def darts(p):
    p.ell(50, 50, 50, c='#1a1a1a')
    for i in range(20):
        a = i * 18; p.pie(50, 50, 42, 42, a, a + 18, '#e8d8b0' if i % 2 else '#202020')
    for i in range(20): a = i * 18; p.d.arc([8 * p.k, 8 * p.k, 92 * p.k, 92 * p.k], a, a + 18, fill=rgb('#b02a2a' if i % 2 else '#2a7a3a'), width=int(4 * p.k)); p.d.arc([24 * p.k, 24 * p.k, 76 * p.k, 76 * p.k], a, a + 18, fill=rgb('#b02a2a' if i % 2 else '#2a7a3a'), width=int(4 * p.k))
    p.ell(50, 50, 5, c='#2a7a3a'); p.ell(50, 50, 2.5, c='#b02a2a')
def clock(p):
    p.rect(0, 0, 100, 100, '#e8dcc0'); p.ell(50, 50, 47, c='#f4ecd8', o='#3a2a1a', w=2)
    for i in range(12): a = i * math.pi / 6; p.line([(50 + math.cos(a) * 36, 50 + math.sin(a) * 36), (50 + math.cos(a) * 42, 50 + math.sin(a) * 42)], '#2a1a10', 3 if i % 3 == 0 else 1.5)
    p.line([(50, 50), (50, 20)], '#1a1a1a', 2.5); p.line([(50, 50), (68, 58)], '#1a1a1a', 3.5); p.ell(50, 50, 3, c='#b08a30'); p.grain(.05)
def crest(p, a, b, kind):
    p.rect(0, 0, 100, 100, a)
    if kind == 0: p.rect(50, 0, 100, 50, b); p.rect(0, 50, 50, 100, b); crown(p, 50, 48, 18, '#f4f0e0')
    elif kind == 1: p.poly([(0, 70), (50, 30), (100, 70), (100, 88), (50, 48), (0, 88)], b); [p.star(x, y, 10, b) for x, y in ((25, 25), (75, 25), (50, 78))]
    elif kind == 2: p.rect(42, 0, 58, 100, b); p.rect(0, 36, 100, 52, b)
    else:
        for i in range(0, 100, 25): p.rect(i, 0, i + 12, 100, sh(a, .8))
        p.star(50, 48, 30, b, 12, .7); p.ell(50, 48, 14, c=sh(b, .8))
    p.grain(.1, 12)
def keys(p):
    p.rect(0, 0, 100, 100, '#f4f0e6')
    for i in range(15): p.line([(i * 100 / 14, 0), (i * 100 / 14, 100)], '#403830', .6)
    for i in range(14):
        if i % 7 in (0, 1, 3, 4, 5): x = (i + 1) * 100 / 14; p.rect(x - 2.2, 0, x + 2.2, 62, '#151515')
def endgrain(p):
    y, x = np.mgrid[0:S, 0:S] / S - .5; n = fbm(S, 3, 4); r = np.hypot(x, y) + n * .04
    v = .75 + .12 * np.sin(r * 110) + .1 * n; a = v[..., None] * np.array([.85, .66, .44]); a = np.where((r > .47)[..., None], np.array([.3, .2, .13]), a); p.put(a)
    p.line([(50, 50), (70, 40), (88, 38)], '#5a3a20', 1)
def swirl(p):
    y, x = np.mgrid[0:S, 0:S] / S - .5; t = (np.arctan2(y, x) / 6.283 + np.hypot(x, y) * 5) % 1
    cols = np.array([[.95, .2, .4], [1, .95, .95], [1, .7, .1], [1, .95, .95], [.3, .7, .95], [1, .95, .95]]); p.put(cols[(t * 6).astype(int) % 6])
def blank(p): p.rect(0, 0, 100, 100, '#ffffff')
def runes(p):
    p.rect(0, 0, 100, 100, '#1a1430'); p.ell(50, 50, 42, c=None, o='#c8a0ff', w=2); p.ell(50, 50, 34, c=None, o='#c8a0ff', w=1)
    p.line([(50 + math.cos(i * 2.513 - 1.57) * 34, 50 + math.sin(i * 2.513 - 1.57) * 34) for i in range(6)], '#e0c8ff', 1.5)
    for i in range(16): a = i * .3927; p.ell(50 + math.cos(a) * 38, 50 + math.sin(a) * 38, 1.3, c='#e0c8ff')
def label(p): p.paper('#f0e6cc'); p.rect(6, 10, 94, 90, None, '#8a6a2a', 2); crown(p, 50, 38, 14, '#b08a30'); p.scribble(22, 66, 78, 2, 10)
def cards(p):
    p.rect(0, 0, 100, 100, '#2a6a3a'); p.grain(.1)
    for i in range(5):
        x, y = 10 + i * 15, 25 + abs(i - 2) * 5; p.rect(x, y, x + 22, y + 34, '#faf6ee', '#888888', .5, r=2); c = '#c01a2a' if i % 2 else '#1a1a1a'
        if i % 2: p.poly([(x + 11, y + 9), (x + 17, y + 17), (x + 11, y + 25), (x + 5, y + 17)], c)
        else: p.ell(x + 11, y + 15, 6, c=c); p.poly([(x + 11, y + 15), (x + 14, y + 26), (x + 8, y + 26)], c)
def moon(p): p.rect(0, 0, 100, 100, '#6a4a30'); p.grain(.2); p.ell(50, 50, 30, c='#f0d890'); p.ell(62, 44, 27, c='#5e4029')
def keepout(p): p.rect(0, 0, 100, 100, '#b89a70'); p.grain(.2); p.text('KEEP', 50, 32, 24, '#8a1a14'); p.text('OUT!', 50, 66, 24, '#8a1a14')
def fruit(p):
    p.rect(0, 0, 100, 100, '#3a2a1a')
    for j in range(7):
        for i in range(7): p.ball(i * 15 + (j % 2) * 7 + 4, j * 15 + 5, 8, 8, ['#c82a20', '#e8a020', '#7aa830', '#e86a20'][(i // 3 + j // 4) % 4])
def stars(p):
    p.grad('#101a40', '#2a3a70')
    for i in range(60): p.ell(p.r.uniform(0, 100), p.r.uniform(0, 100), p.r.uniform(.3, 1), c='#ffffff')
    p.ell(65, 35, 16, c='#f8e8b0'); p.ell(72, 30, 14, c='#18244e')
def gingham(p):
    p.rect(0, 0, 100, 100, '#f4ece0')
    for i in range(0, 100, 20): p.rect(i, 0, i + 10, 100, '#c02a30', a=130); p.rect(0, i, 100, i + 10, '#c02a30', a=130)

def rug(p, a, b, c, d):
    p.rect(0, 0, 100, 100, a)
    for (x, y), a0 in (((14, 14), 0), ((86, 14), 90), ((86, 86), 180), ((14, 86), 270)): p.pie(x, y, 20, 20, a0, a0 + 90, c); p.pie(x, y, 18, 18, a0, a0 + 90, b)
    p.rect(7.5, 7.5, 92.5, 92.5, None, b, 9); p.rect(1.5, 1.5, 98.5, 98.5, None, a, 3)
    for i in range(16):
        t = 8 + i * 5.6
        for x, y in ((t, 7.5), (t, 92.5), (7.5, t), (92.5, t)): p.poly([(x, y - 3), (x + 2.5, y), (x, y + 3), (x - 2.5, y)], d if i % 2 else c)
    p.rect(13, 13, 87, 87, None, c, 1.5)
    for i in range(40): x, y = p.r.uniform(18, 82), p.r.uniform(18, 82); p.star(x, y, 1.8, mx(a, c, .6), 4, .5)
    for k, col in ((26, c), (23, b), (16, d), (13, a), (7, c)): p.star(50, 50, k, col, 8, .72)
    for s_ in (-1, 1): p.poly([(50, 50 + s_ * 24), (55, 50 + s_ * 30), (50, 50 + s_ * 35), (45, 50 + s_ * 30)], c)
    weave(p)
def weave(p):
    a = ndimage.uniform_filter(p.arr(), (3, 3, 1)); y, x = np.mgrid[0:p.n, 0:p.n]; f = np.random.default_rng(p.seed).random((p.n // 2, p.n // 2)).repeat(2, 0).repeat(2, 1)
    p.put(a * (.86 + .2 * f)[..., None] * (.85 + .25 * fbm(p.n, p.seed, 3))[..., None])
def quilt(p):
    cols = ['#b84a4a', '#e0c890', '#5a7aa0', '#7a9a5a', '#d89a50', '#efe6d0']
    for i in range(6):
        for j in range(6):
            x, y, s_ = i * 100 / 6, j * 100 / 6, 100 / 6; a, b = p.r.sample(cols, 2); p.rect(x, y, x + s_, y + s_, a); p.poly([(x, y), (x + s_, y), (x, y + s_)] if (i + j) % 2 else [(x + s_ / 2, y), (x + s_, y + s_ / 2), (x + s_ / 2, y + s_), (x, y + s_ / 2)], b); p.rect(x, y, x + s_, y + s_, None, sh(a, .7), .4)
    weave(p)

F = dict(portrait1=lambda p: portrait(p, '#3a4a3a', '#8a1a24', '#d8d0c8', 'king'), portrait2=lambda p: portrait(p, '#4a3a4a', '#2a4a8a', '#8a4a2a', 'queen'),
         portrait3=lambda p: portrait(p, '#5a2a2a', '#a01a2a', '#f0c850', 'prince'), portrait4=lambda p: portrait(p, '#2a3a4a', '#6a1a4a', '#000000', 'frog'),
         crest1=lambda p: crest(p, '#8a1a24', '#e0b040', 0), crest2=lambda p: crest(p, '#2a4a8a', '#e8e0c8', 1), crest3=lambda p: crest(p, '#e8e0c8', '#a8202a', 2), crest4=lambda p: crest(p, '#2a6a3a', '#e8c040', 3),
         rug1=lambda p: rug(p, '#8a1e24', '#23345e', '#d8a848', '#e8dcc0'), rug2=lambda p: rug(p, '#2a4a6a', '#7a2a2a', '#d8c8a0', '#c8883a'), rug3=lambda p: rug(p, '#3e5a3a', '#6a3a24', '#d8b878', '#a84a3a'))

def main():
    gx, gy = PIC_GRID; A = Image.new('RGB', (gx * C, gy * C))
    for i, (name, c) in enumerate(PIC.items()):
        x, y, w, h = c if isinstance(c, tuple) else (c % gx, c // gx, 1, 1)
        p = P('#808080', i + 1, S if w == 1 else 1024); (F.get(name) or globals()[name])(p)
        A.paste(p.im.resize((w * C, h * C), Image.LANCZOS), (x * C, y * C))
    os.makedirs(OUT, exist_ok=True); A.save(os.path.join(OUT, 'pictures.webp'), quality=86, method=5)
    if len(sys.argv) > 1: A.resize((1200, 1200)).save(sys.argv[1])

if __name__ == '__main__': main()
