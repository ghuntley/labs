"""Pictures used on props and sets: artwork, rugs, pages, book spines, screens, labels and stencils.

Use as `mat.image('art:<name>')` or `g.decal('art:label:CARGO 07', ...)`. `get(name)` returns
{'c': linear rgb, 'a'?, 'n'?, 'r'?, 'm'?, 'e'?}. Painted sources live in the shared library (art.tar).
"""
import os, math, functools, random, tarfile, glob, shutil
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from .common import SRC, WORK, load_img, srgb2lin, hexc, lin, rnd, seed_of
from .texlib import pnoise, h2n, sstep, LUM
from . import sources

ART = os.environ.get('BUILD_ART', f'{SRC}/art')
STORE = os.environ.get('BUILD_STORE', '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/build')

G = 'https://raw.githubusercontent.com/google/fonts/main/'
FONTS = {'serif': 'ofl/ebgaramond/EBGaramond%5Bwght%5D.ttf', 'roman': 'ofl/cinzel/Cinzel%5Bwght%5D.ttf', 'sans': 'ofl/barlow/Barlow-Medium.ttf',
         'bold': 'ofl/barlowcondensed/BarlowCondensed-SemiBold.ttf', 'mono': 'ofl/sharetechmono/ShareTechMono-Regular.ttf',
         'stencil': 'ofl/sairastencilone/SairaStencilOne-Regular.ttf', 'type': 'apache/specialelite/SpecialElite-Regular.ttf', 'hand': 'ofl/caveat/Caveat%5Bwght%5D.ttf'}


@functools.lru_cache(None)
def font(k, size):
    u = FONTS[k]; n = os.path.basename(u).split('%5B')[0]
    if not n.endswith('.ttf'): n += '.ttf'
    try: return ImageFont.truetype(sources.save(G + u, f'{SRC}/fonts/{n}'), int(size))
    except Exception: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', int(size))


def _ensure():
    if not glob.glob(f'{ART}/*.jpg') and os.path.exists(f'{STORE}/art.tar'):
        os.makedirs(ART, exist_ok=True)
        with tarfile.open(f'{STORE}/art.tar') as t: t.extractall(ART, filter='data')


def publish():
    os.makedirs(STORE, exist_ok=True); tmp = f'{WORK}/art.tar'
    with tarfile.open(tmp, 'w') as t:
        for f in sorted(glob.glob(f'{ART}/*.jpg')): t.add(f, arcname=os.path.basename(f))
    shutil.copyfile(tmp, f'{STORE}/art.tar.tmp'); os.replace(f'{STORE}/art.tar.tmp', f'{STORE}/art.tar')


@functools.lru_cache(16)
def src(name):
    _ensure(); return load_img(f'{ART}/{name}.jpg')


def cell(name, cols, rows, i, inset=0.012):
    a = src(name); H, W = a.shape[:2]; cw, ch = W / cols, H / rows; x, y = i % cols, i // cols
    return a[int(y * ch + ch * inset):int((y + 1) * ch - ch * inset), int(x * cw + cw * inset):int((x + 1) * cw - cw * inset)].copy()


def rs(a, w, h): return cv2.resize(a, (int(w), int(h)), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_CUBIC).astype(np.float32)
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s)
def nz(w, h, cells=8, seed=0, oct=4): return rs(pnoise(256, cells, seed, oct), w, h)
def arr(im): return np.asarray(im, np.float32) / 255
def c8(c): return tuple(int(v * 255) for v in hexc(c))
def lum(c): return c @ np.float32([0.3, 0.59, 0.11])
def full(v, c): return np.full(c.shape[:2], v, np.float32) if np.isscalar(v) else v.astype(np.float32)


def out(c, r=0.6, n=None, a=None, m=None, e=None):
    d = dict(c=srgb2lin(np.clip(c, 0, 1)), r=full(r, c))
    if n is not None: d['n'] = n.astype(np.float32)
    if a is not None: d['a'] = a.astype(np.float32)
    if m is not None: d['m'] = full(m, c)
    if e is not None: d['e'] = e.astype(np.float32)
    return d


def mute(c, sat=0.85, gain=1.0):
    l = lum(c)[..., None]; return np.clip((l + (c - l) * sat) * gain, 0, 1)


# ------------------------------------------------------------------ painted sources
def painting(c):
    l = lum(c); hp = l - blur(l, 5); return out(c * 0.95, np.clip(0.45 + hp * 2, 0.3, 0.7), h2n(hp, 4, False))


def woven(c, sat=0.8, gain=0.9, wear=0.3, seed=1):
    h, w = c.shape[:2]; c = mute(c, sat, gain); l = lum(c)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    weave = np.sin(x * 1.9) * 0.5 + np.sin(y * 1.9) * 0.5
    n1 = nz(w, h, 4, seed); worn = sstep(0.55, 0.9, n1) * wear
    c = c * (1 - worn[..., None] * 0.5) + (l[..., None] * 0.9 + 0.12) * worn[..., None] * 0.5
    c = c * (0.94 + 0.06 * weave[..., None]) * (0.9 + 0.15 * nz(w, h, 16, seed + 1))[..., None]
    return out(c, 0.93, h2n(blur(l, 1) * 0.8 + weave * 0.06, 3, False))


def screen(c): return dict(c=srgb2lin(c), r=full(0.12, c))


def stained(c):
    l = lum(c); lead = sstep(0.16, 0.08, blur(l, 1))
    return dict(c=srgb2lin(mute(c, 0.9)), r=full(0.2, c) + lead * 0.4, n=h2n(blur(lead, 1.5) + nz(c.shape[1], c.shape[0], 24, 3) * 0.3, 3, False))


# ------------------------------------------------------------------ drawn
WORDS = 'the of and house river winter garden light north letters collected poems history sea stone quiet years atlas field notes essays city under long road salt iron glass memory small hours'.split()


def text_block(d, x0, y0, x1, y1, R, size=14, ink=(50, 45, 40), f='serif', lead=1.35, para=True):
    F = font(f, size); y = y0; ind = size
    while y + size < y1:
        x = x0 + ind; ind = 0; end = x1
        stop = para and R.random() < 0.12
        if stop: end = x0 + (x1 - x0) * R.uniform(0.2, 0.8)
        while True:
            w = R.choice(WORDS); tw = d.textlength(w + ' ', font=F)
            if x + tw > end: break
            d.text((x, y), w, font=F, fill=ink); x += tw
        y += size * lead
        if stop: ind = size * 1.5


def page(seed=0, kind='print', w=384, h=512):
    R = random.Random(seed); im = Image.new('RGB', (w, h), (226, 218, 198)); d = ImageDraw.Draw(im)
    m = w // 9
    if kind == 'print': text_block(d, m, m, w - m, h - m, R, 13)
    elif kind == 'typed': text_block(d, m, m * 1.5, w - m, h - m, R, 15, (45, 45, 50), 'type', 1.6)
    elif kind == 'notes':
        for y in range(60, h - 20, 26): d.line([(0, y), (w, y)], fill=(160, 175, 190), width=1)
        text_block(d, m, 40, w - m, h * R.uniform(0.5, 0.95), R, 22, (40, 50, 90), 'hand', 26 / 22)
    elif kind == 'news':
        d.rectangle([20, 24, w - 20, 60], fill=(40, 40, 40)); d.text((w / 2, 42), 'THE EVENING LEDGER', font=font('roman', 26), fill=(225, 220, 205), anchor='mm')
        cw = (w - 60) // 3
        for i in range(3):
            x = 20 + i * (cw + 10); y = 80
            if i != 1: d.rectangle([x, y, x + cw, y + 120], fill=(120, 118, 112)); y += 135
            text_block(d, x, y, x + cw, h - 20, R, 9, (70, 70, 70))
    elif kind == 'tome':
        im = Image.new('RGB', (w, h), (205, 185, 145)); d = ImageDraw.Draw(im)
        d.rectangle([m, m, m + 60, m + 60], fill=(130, 30, 25)); d.text((m + 30, m + 30), 'A', font=font('roman', 48), fill=(210, 170, 80), anchor='mm')
        text_block(d, m + 70, m, w - m, m + 70, R, 14, (60, 40, 25)); text_block(d, m, m + 75, w - m, h - m, R, 14, (60, 40, 25))
        d.rectangle([m // 2, m // 2, w - m // 2, h - m // 2], outline=(150, 110, 50), width=3)
    c = arr(im); n1 = nz(w, h, 4, seed)
    y, x = np.mgrid[0:h, 0:w] / np.float32([h, w])[:, None, None]
    edge = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    c = c * (0.93 + 0.08 * n1[..., None]) * (0.85 + 0.15 * sstep(0, 0.08, edge))[..., None]
    return out(c, 0.85, h2n(n1, 2, False))


BOOKC = ['#5a2a24', '#2e3e4e', '#3c4a36', '#7a6440', '#4a3a30', '#6e6a60', '#8a4a2a', '#26303a', '#a89a80', '#54404e', '#2f4a4a', '#b0a898']


def spine_colors(seed=0, old=False):
    R = random.Random(seed + 100); return [R.choice(BOOKC[:6] + ['#3a2418', '#4a1e18'] if old else BOOKC) for _ in range(16)]


def spines(seed=0, old=False):
    """Atlas of 16 book spines (top 3/4, each 1/16 wide) and 4 covers are not included; bottom quarter holds page edges."""
    R = random.Random(seed); W, H = 1024, 1024; im = Image.new('RGB', (W, H), (200, 190, 165)); d = ImageDraw.Draw(im)
    gold = Image.new('L', (W, H), 0); gd = ImageDraw.Draw(gold)
    for i in range(16):
        x0 = i * 64; col = c8(spine_colors(seed, old)[i]); h = 768
        d.rectangle([x0, 0, x0 + 63, h], fill=col)
        light = sum(col) > 400; ink = (40, 35, 30) if light else (200, 175, 120) if old or R.random() < 0.5 else (220, 215, 200)
        gilt = not light and ink[2] < 150
        if old or R.random() < 0.4:
            for y in (60, 200, 420, 560, 700):
                d.rectangle([x0, y, x0 + 63, y + 8], fill=tuple(int(v * 0.7) for v in col)); d.line([(x0 + 6, y + 16), (x0 + 57, y + 16)], fill=ink, width=2)
                if gilt: gd.line([(x0 + 6, y + 16), (x0 + 57, y + 16)], fill=255, width=2)
            d.rectangle([x0 + 8, 90, x0 + 55, 180], fill=(30, 22, 18) if R.random() < 0.6 else (110, 30, 25))
            for k in range(4): d.line([(x0 + 14, 105 + k * 18), (x0 + R.randint(36, 50), 105 + k * 18)], fill=ink, width=4)
        else:
            if R.random() < 0.5: y_ = R.randint(560, 640); d.rectangle([x0, y_, x0 + 63, y_ + 50], fill=c8(R.choice(BOOKC)))
            t = Image.new('L', (560, 64), 0); td = ImageDraw.Draw(t)
            td.text((20, 32), ' '.join(R.sample(WORDS, 2)).upper(), font=font(R.choice(['serif', 'bold', 'roman']), R.randint(26, 38)), fill=255, anchor='lm')
            t = t.rotate(-90, expand=True); im.paste(Image.new('RGB', t.size, ink), (x0, 90), t)
            if gilt: gold.paste(t, (x0, 90), t)
            d.rectangle([x0 + 22, 700, x0 + 42, 720], fill=ink)
    c = arr(im); g = arr(gold)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u = (x % 64) / 64; shade = 0.75 + 0.25 * np.sin(u * math.pi) ** 0.5
    top = y < 768
    n1 = nz(W, H, 16, seed)
    c = np.where(top[..., None], c * shade[..., None] * (0.88 + 0.2 * n1[..., None]), c)
    lines = 0.85 + 0.15 * rnd(seed).random(W).astype(np.float32)
    pg = np.float32([0.78, 0.73, 0.62]) * lines[None, :, None] * (0.9 + 0.1 * n1[..., None])
    c = np.where(top[..., None], c, pg)
    hgt = np.where(top, np.sin(u * math.pi) * 0.6 + lum(c) * 0.3, lines[None] * 0.2 + 0 * y)
    return out(c, np.where(top, 0.6 - g * 0.25, 0.9), h2n(blur(hgt.astype(np.float32), 1), 3, False), m=g * 0.8 * top)


def label(text, fg='#e8e4d8', bg=None, f='bold', w=512, h=128, border=False):
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    s = int(h * 0.62)
    while s > 8 and d.textlength(text, font=font(f, s)) > w * 0.9: s -= 2
    d.text((w / 2, h / 2), text, font=font(f, s), fill=255, anchor='mm')
    if border: d.rectangle([4, 4, w - 5, h - 5], outline=255, width=max(2, h // 24))
    a = arr(im); F = np.float32(hexc(fg))
    if bg is None: return dict(c=np.broadcast_to(srgb2lin(F), (h, w, 3)).copy(), a=a)
    return out(np.float32(hexc(bg)) * (1 - a[..., None]) + F * a[..., None], 0.5)


def hazard(w=512, h=64, a='#c8a020', b='#1c1c1c'):
    y, x = np.mgrid[0:h, 0:w]; s = (((x + y) // (h // 2 + 8)) % 2).astype(np.float32)[..., None]
    return out(np.float32(hexc(a)) * s + np.float32(hexc(b)) * (1 - s), 0.5)


def warn(kind=0, S=256):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    tri = [(S / 2, 16), (S - 12, S - 28), (12, S - 28)]
    d.polygon(tri, fill=(20, 20, 20, 255)); d.polygon([(S / 2, 44), (S - 38, S - 42), (38, S - 42)], fill=(214, 160, 30, 255))
    if kind == 0: d.polygon([(S / 2 - 10, 100), (S / 2 + 10, 100), (S / 2 + 6, 170), (S / 2 - 6, 170)], fill=(20, 20, 20, 255)); d.ellipse([S / 2 - 10, 182, S / 2 + 10, 202], fill=(20, 20, 20, 255))
    elif kind == 1: d.polygon([(140, 90), (100, 160), (126, 160), (116, 208), (158, 140), (132, 140)], fill=(20, 20, 20, 255))
    else:
        for k in range(3): d.pieslice([88, 120, 168, 200], k * 120 - 120, k * 120 - 60, fill=(20, 20, 20, 255))
    a = arr(im); return dict(c=srgb2lin(a[..., :3]), a=a[..., 3])


def controls(seed=0, w=512, h=384):
    """A panel of switches, lamps and legends."""
    R = random.Random(seed); im = Image.new('RGB', (w, h), (58, 60, 62)); d = ImageDraw.Draw(im)
    em = Image.new('RGB', (w, h), 0); e = ImageDraw.Draw(em); hm = Image.new('L', (w, h), 100); hd = ImageDraw.Draw(hm)
    F = font('mono', 13); y = 16
    while y < h - 70:
        rh = R.choice([70, 90, 110]); rh = min(rh, h - 16 - y); x = 16
        while x < w - 80:
            cw = min(R.choice([90, 120, 160, 220]), w - 16 - x)
            d.rectangle([x, y, x + cw - 8, y + rh - 8], fill=(44, 46, 48), outline=(90, 92, 94)); hd.rectangle([x, y, x + cw - 8, y + rh - 8], fill=130)
            d.text((x + 6, y + 4), R.choice(['PWR', 'NAV', 'AUX', 'O2', 'BUS A', 'COMM', 'VENT', 'HTR', 'SYS', 'LK']), font=F, fill=(200, 200, 190))
            k = R.random()
            for i in range((cw - 20) // 26):
                for j in range(max(1, (rh - 34) // 28)):
                    px, py = x + 10 + i * 26, y + 26 + j * 28
                    if k < 0.45:
                        col = R.choice([(230, 150, 40), (90, 200, 120), (220, 60, 40), (120, 180, 230), (200, 200, 190)])
                        on = R.random() < 0.45
                        d.rectangle([px, py, px + 18, py + 16], fill=col if on else tuple(v // 4 for v in col)); hd.rectangle([px, py, px + 18, py + 16], fill=200)
                        if on: e.rectangle([px, py, px + 18, py + 16], fill=col)
                    elif k < 0.75:
                        d.ellipse([px + 2, py, px + 18, py + 16], fill=(20, 20, 20)); d.rectangle([px + 8, py - 4, px + 12, py + 8], fill=(190, 190, 190)); hd.ellipse([px + 4, py + 2, px + 16, py + 14], fill=255)
                    else:
                        d.ellipse([px, py, px + 20, py + 20], fill=(25, 25, 27), outline=(120, 120, 120)); d.line([(px + 10, py + 10), (px + 15, py + 3)], fill=(230, 230, 230), width=2); hd.ellipse([px, py, px + 20, py + 20], fill=255)
            x += cw
        y += rh
    return out(arr(im), 0.45, h2n(blur(arr(hm), 1.2), 4, False), e=srgb2lin(arr(em)))


def vent(w=256, h=256, n=10):
    y, x = np.mgrid[0:h, 0:w] / np.float32(h)
    inner = ((x > 0.08) & (x < 0.92) & (y > 0.08) & (y < 0.92)).astype(np.float32)
    s = (y * n) % 1; hgt = np.where(inner > 0, s, 1.0).astype(np.float32)
    c = np.where(inner[..., None] > 0, (0.05 + 0.3 * s[..., None] ** 2) * np.ones(3, np.float32), np.full(3, 0.4, np.float32))
    return out(c, 0.5, h2n(blur(hgt, 1), 6, False), a=np.ones((h, w), np.float32))


def grille(S=256, n=16):
    y, x = np.mgrid[0:S, 0:S] / S * n; d = np.hypot((x % 1) - 0.5, (y % 1) - 0.5); hole = sstep(0.36, 0.28, d)
    return out((0.3 - 0.28 * hole)[..., None] * np.ones(3, np.float32), 0.5, h2n(-hole, 2, False), m=0.6 * (1 - hole))


def keys(w=512, h=180):
    im = Image.new('RGB', (w, h), (40, 40, 42)); d = ImageDraw.Draw(im); hm = Image.new('L', (w, h), 0); hd = ImageDraw.Draw(hm)
    for j in range(5):
        x = 8
        while x < w - 30:
            kw = 180 if j == 4 and 120 < x < 160 else 28
            d.rounded_rectangle([x, 8 + j * 34, x + kw, 36 + j * 34], 4, fill=(70, 70, 72)); hd.rounded_rectangle([x, 8 + j * 34, x + kw, 36 + j * 34], 4, fill=255); x += kw + 5
    return out(arr(im), 0.5, h2n(blur(arr(hm), 1.5), 4, False))


def plaid(seed=0, S=512, a='#7a3a2a', b='#c8b898', c='#2e3a40'):
    y, x = np.mgrid[0:S, 0:S] / S
    def band(t): return (((t * 4) % 1 < 0.35) * 1.0 + ((t * 4 + 0.5) % 1 < 0.06) * 2.0)
    A, B, C = (np.float32(hexc(k)) for k in (a, b, c))
    f = lambda t: np.where((band(t) == 1)[..., None], A, np.where((band(t) == 2)[..., None], C, B))
    tw = ((np.floor(x * 256) + np.floor(y * 256)) % 4 < 2)[..., None]
    col = np.where(tw, f(x) * 0.7 + f(y) * 0.3, f(y) * 0.7 + f(x) * 0.3)
    return out(col * (0.9 + 0.15 * nz(S, S, 32, seed))[..., None], 0.95, h2n(tw[..., 0].astype(np.float32) * 0.3, 1.5))


def fringe(w=512, h=64):
    R = rnd(3); x = np.arange(w); a = np.zeros((h, w), np.float32)
    for i in range(0, w, 8):
        L = int(h * R.uniform(0.7, 1)); a[:L, i:i + 5] = 1
    return dict(c=np.broadcast_to(srgb2lin([0.66, 0.6, 0.5]), (h, w, 3)).copy() * (0.8 + 0.3 * R.random((1, w, 1))).astype(np.float32), a=a, r=np.full((h, w), 0.95, np.float32))


def runner(w=256, h=1024):
    """A long carpet runner cut from the rug's border."""
    r = src('rug_persian'); H, W = r.shape[:2]
    c = rs(r[int(H * 0.0):H, int(W * 0.36):int(W * 0.64)], w, h)
    b = rs(r[:, :int(W * 0.1)], w // 5, h); c[:, :w // 5] = b; c[:, -(w // 5):] = b[:, ::-1]
    return woven(c, 0.85, 0.85, 0.4, 5)


def dial(S=256):
    im = Image.new('RGB', (S, S), (225, 220, 205)); d = ImageDraw.Draw(im)
    for i in range(40):
        a = math.radians(135 + i * 270 / 40); r0 = 90 if i % 5 == 0 else 100
        d.line([(128 + r0 * math.cos(a), 128 + r0 * math.sin(a)), (128 + 110 * math.cos(a), 128 + 110 * math.sin(a))], fill=(30, 30, 30), width=4 if i % 5 == 0 else 2)
    d.arc([18, 18, 238, 238], 0, 45, fill=(180, 30, 20), width=10); d.line([(128, 128), (190, 70)], fill=(160, 20, 20), width=5); d.ellipse([118, 118, 138, 138], fill=(30, 30, 30))
    return out(arr(im), 0.2)


def cross(S=256):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([8, 8, S - 8, S - 8], 20, fill=(225, 225, 220, 255)); d.rectangle([100, 50, 156, 206], fill=(170, 30, 30, 255)); d.rectangle([50, 100, 206, 156], fill=(170, 30, 30, 255))
    a = arr(im); return dict(c=srgb2lin(a[..., :3]), a=a[..., 3])


def arrows(S=256):
    im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
    for x in (80, 176): d.polygon([(x, 40), (x + 40, 100), (x + 14, 100), (x + 14, 190), (x - 14, 190), (x - 14, 100), (x - 40, 100)], fill=255)
    d.rectangle([40, 205, 216, 222], fill=255)
    return dict(c=np.ones((S, S, 3), np.float32), a=arr(im))


def chevrons(w=512, h=128):
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    for i in range(5): x = 30 + i * 96; d.polygon([(x, 14), (x + 40, 14), (x + 80, 64), (x + 40, 114), (x, 114), (x + 40, 64)], fill=255)
    return dict(c=np.ones((h, w, 3), np.float32), a=arr(im))


CAT = {
    'rug': lambda: woven(src('rug_persian'), 0.8, 0.85, 0.35),
    'runner': runner,
    'tapestry': lambda: woven(src('tapestry'), 0.75, 0.85, 0.3, 2),
    'banner': lambda: woven(src('banner'), 0.85, 0.9, 0.25, 3),
    'stained': lambda: stained(src('stained')),
    'view_city': lambda: dict(c=srgb2lin(src('view_city'))),
    'view_space': lambda: dict(c=srgb2lin(src('view_space'))),
    'spines': lambda: spines(1), 'spines_old': lambda: spines(2, True),
    'hazard': hazard, 'vent': vent, 'grille': grille, 'keys': keys, 'plaid': plaid, 'fringe': fringe, 'dial': dial, 'cross': cross, 'arrows': arrows, 'chevrons': chevrons,
}
for i in range(4):
    CAT[f'painting{i}'] = functools.partial(lambda i: painting(cell('paintings', 2, 2, i)), i)
    CAT[f'screen{i}'] = functools.partial(lambda i: screen(cell('screens', 2, 2, i, 0.004)), i)
    CAT[f'controls{i}'] = functools.partial(controls, i)
for i in range(4): CAT[f'painting{i + 4}'] = functools.partial(lambda i: painting(mute(cell('paintings2', 2, 2, i), 0.8)), i)
for i in range(3): CAT[f'warn{i}'] = functools.partial(warn, i)
for i, k in enumerate(['print', 'typed', 'notes', 'news', 'tome']): CAT[f'page_{k}'] = functools.partial(page, i, k)


def register(name, fn): CAT[name] = fn


@functools.lru_cache(128)
def get(name):
    """'rug', 'painting2', 'label:TEXT', 'label:TEXT:#fg:#bg:font', 'stencil:TEXT'."""
    if name in CAT: return CAT[name]()
    kind, _, rest = name.partition(':'); p = rest.split('|')
    if kind == 'label': return label(p[0], *(p[1:2] or ['#e8e4d8']), bg=(p[2] or None) if len(p) > 2 else None, f=p[3] if len(p) > 3 else 'bold')
    if kind == 'stencil': return label(p[0], '#ffffff', f='stencil')
    if kind == 'plate': return label(p[0], p[1] if len(p) > 1 else '#202020', p[2] if len(p) > 2 else '#d8d4c8', 'bold', border=True)
    if kind == 'page': return page(int(p[1]) if len(p) > 1 else 0, p[0])
    raise KeyError(f'unknown art {name}')


def aspect(name):
    c = get(name)['c']; return c.shape[1] / c.shape[0]


# ------------------------------------------------------------------ tiled surfaces of our own
def seamless(c, px=None, py=None, S=1024, band=48):
    """Crop to whole repeats and cross-fade the edges so that the picture tiles."""
    h, w = c.shape[:2]; px, py = px or w - band, py or h - band
    def fade(a, n):
        o = a[:, :n].copy(); t = np.linspace(0, 1, band, dtype=np.float32)[None, :, None]; o[:, :band] = a[:, n:n + band] * (1 - t) + a[:, :band] * t; return o
    c = fade(c, px); c = fade(c.transpose(1, 0, 2), py).transpose(1, 0, 2)
    return rs(np.ascontiguousarray(c), S, S)


def _wallpaper():
    c = seamless(src('wallpaper'), 768, 957); l = lum(c); l = l - blur(l, 60) + l.mean()
    g = np.clip(0.5 + (l - l.mean()) * 0.9, 0, 1)
    return dict(albedo=srgb2lin(np.dstack([g] * 3)), normal=h2n(blur(g, 1.5), 1.5), rough=0.75 - (g - 0.5) * 0.4)


from . import surfaces as _surf
_surf.custom('build_wallpaper', _wallpaper, 1.3, 'paper')
