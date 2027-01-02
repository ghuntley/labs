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
    return dict(c=srgb2lin(mute(c, 0.7, 0.85)), r=full(0.2, c) + lead * 0.4, n=h2n(blur(lead, 1.5) + nz(c.shape[1], c.shape[0], 24, 3) * 0.3, 3, False))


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


SPINE_CUTS = [0, 86, 166, 247, 332, 417, 501, 581, 661, 738, 816, 893, 972, 1050, 1126, 1201, 1280]
NSPINES = 32


def _has(name):
    _ensure(); return os.path.exists(f'{ART}/{name}.jpg')


@functools.lru_cache(4)
def _photo_spines(old=False):
    """32 photographed bindings, each 64 x 768, with their median colours. The second sixteen are re-dyed."""
    a = src('spines'); k = a.shape[1] / 1280; H = a.shape[0]
    base = [rs(a[int(H * 0.012):int(H * 0.988), int((x0 + 3) * k):int((x1 - 3) * k)], 64, 768) for x0, x1 in zip(SPINE_CUTS[:-1], SPINE_CUTS[1:])]
    R = random.Random(7 if old else 3); out_ = []
    for i in range(NSPINES):
        c = base[i % 16].copy()
        med = np.median(c.reshape(-1, 3), 0)
        if i >= 16 or old:
            # re-dye the binding; lettering and gilt, which stand out from the median, keep their colour
            l = lum(c); ml = float(lum(med)); warm = c[..., 0] - c[..., 2]; mw = float(med[0] - med[2])
            wgt = (1 - sstep(0.1, 0.2, l - ml) * sstep(0.05, 0.15, warm - mw))[..., None] if ml < 0.55 else np.ones_like(l)[..., None]
            dyes = ['#4a2c1c', '#5a3a22', '#3e2a20', '#5c2420', '#3a3a28', '#6a4a2c'] if old else ['#7a3a30', '#3c4c64', '#4c5a40', '#8a6a3c', '#6a5a50', '#a89c84', '#5a4050', '#34504e', '#8c5a3c', '#6c7074']
            dye = np.float32(hexc(R.choice(dyes)))
            c = c * (1 - wgt) + np.clip(dye + (l - ml)[..., None] * 0.8, 0, 1) * wgt
            if i >= 16:   # move the title block so that twins do not line up
                c = np.concatenate([c[:60], rs(c[60:110], 64, 110), c[110:560], rs(c[560:700], 64, 80), c[700:]])
        out_.append(mute(c, 0.75, 1.0 if old else 1.05))
    cols = [tuple(float(v) for v in srgb2lin(np.median(c[300:600, 12:52].reshape(-1, 3), 0))) for c in out_]
    return np.concatenate(out_, 1).astype(np.float32), cols


def spine_colors(seed=0, old=False):
    if _has('spines'): return _photo_spines(old)[1]
    R = random.Random(seed + 100); return [R.choice(BOOKC[:6] + ['#3a2418', '#4a1e18'] if old else BOOKC) for _ in range(NSPINES)]


def spines(seed=0, old=False):
    if not _has('spines'):
        d = _drawn_spines(seed, old); return {k: np.concatenate([v, v], 1) for k, v in d.items()}
    top, _ = _photo_spines(old); W, H = 64 * NSPINES, 1024
    c = np.zeros((H, W, 3), np.float32); c[:768] = top
    l = lum(top); med = np.repeat(np.median(l.reshape(768, NSPINES, 64), axis=(0, 2)), 64)[None]
    gilt = sstep(0.12, 0.25, l - med) * sstep(0.08, 0.2, top[..., 0] - top[..., 2]) * (med < 0.5)
    n1 = nz(W, 256, 16, seed); lines = 0.82 + 0.18 * rnd(seed).random(W).astype(np.float32)
    c[768:] = np.float32([0.74, 0.69, 0.58]) * lines[None, :, None] * (0.9 + 0.1 * n1[..., None])
    r = np.full((H, W), 0.9, np.float32); r[:768] = 0.68 - gilt * 0.3
    m = np.zeros((H, W), np.float32); m[:768] = gilt * 0.6
    hp = l - blur(l, 6); hgt = np.zeros((H, W), np.float32); hgt[:768] = hp * 2; hgt[768:] = lines[None] * 0.3
    return out(c, r, h2n(blur(hgt, 0.8), 3, False), m=m)


def _drawn_spines(seed=0, old=False):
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


def flame(w=128, h=256, fire=False):
    """Soft flame on black, drawn additively."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); u = x / w * 2 - 1; v = 1 - y / h
    if fire:
        n = nz(w, h, 4, 8, 4); n2 = nz(w, h, 8, 9, 3); f = np.zeros_like(u)
        for cx, ht, wd in ((0, 0.95, 0.42), (-0.4, 0.6, 0.3), (0.38, 0.7, 0.3), (-0.15, 0.75, 0.25), (0.2, 0.55, 0.3)):
            t = np.clip(v / ht, 0, 1); wob = (n - 0.5) * 0.7 * t
            r = wd * np.clip(np.sin(np.clip(t * 0.85 + 0.15, 0, 1) * math.pi), 0, 1) ** 0.8
            f = np.maximum(f, np.clip(1 - np.abs(u - cx * (1 - t * 0.5) - wob) / np.maximum(r, 1e-3), 0, 1) * (t < 1))
        f = np.clip(f * 1.3 * (0.7 + 0.7 * n2) - v * 0.2, 0, 1) * sstep(0, 0.1, v)
    else:
        t = np.clip((v - 0.05) / 0.9, 0, 1); r = 0.55 * np.clip(np.sin(math.pi * t ** 0.6), 0, 1) ** 1.2
        f = np.clip(1 - np.abs(u) / np.maximum(r, 1e-3), 0, 1) ** 0.7 * (t > 0) * (t < 1)
        f = blur(f, 3) * sstep(0.02, 0.25, t)
    c = np.dstack([np.clip(f * 2.2, 0, 1), np.clip(f * 1.5 - 0.25, 0, 1) * 0.85, np.clip(f * 1.6 - 0.8, 0, 1) * 0.6])
    return dict(c=srgb2lin(c))


def tooled(w=1024, h=440):
    """Gilt tooling around a leather desk top."""
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    d.rectangle([14, 14, w - 15, h - 15], outline=255, width=3); d.rectangle([24, 24, w - 25, h - 25], outline=255, width=1); d.rectangle([44, 44, w - 45, h - 45], outline=255, width=2)
    for x in range(40, w - 36, 14):
        for y in (34, h - 35): d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=255)
    for y in range(48, h - 44, 14):
        for x in (34, w - 35): d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=255)
    for cx, cy, a in ((44, 44, 0), (w - 45, 44, 90), (w - 45, h - 45, 180), (44, h - 45, 270)):
        for r in (18, 28, 38): d.arc([cx - r, cy - r, cx + r, cy + r], a, a + 90, fill=255, width=2)
    a = arr(im) * (0.55 + 0.45 * nz(w, h, 12, 4))
    return dict(c=np.broadcast_to(lin('#c8a060'), (h, w, 3)).copy(), a=a.astype(np.float32))


CAT = {
    'tooled': tooled,
    'flame': flame, 'fire': lambda: flame(256, 256, True),
    'rug': lambda: woven(src('rug_persian'), 0.8, 0.85, 0.35),
    'runner': runner,
    'tapestry': lambda: woven(src('tapestry'), 0.75, 0.85, 0.3, 2),
    'banner': lambda: woven(src('banner'), 0.85, 0.9, 0.25, 3),
    'stained': lambda: stained(src('stained')),
    'view_city': lambda: dict(c=srgb2lin(src('view_city'))),
    'view_street': lambda: dict(c=srgb2lin(src('view_street'))),
    'chintz': lambda: out(_chintz_img(), 0.92, h2n(blur(lum(_chintz_img()), 1), 2)),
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
    """'rug', 'painting2', 'label:TEXT', 'label:TEXT|#fg|#bg|font', 'stencil:TEXT', 'glazing:stained|w|h|lights|seed'."""
    if name in CAT: return CAT[name]()
    kind, _, rest = name.partition(':'); p = rest.split('|')
    if kind == 'memorial': return _memorial(int(p[0]))
    if kind == 'glazing': return glazing(p[0], float(p[1]), float(p[2]), int(p[3]), int(p[4]))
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
    g = np.clip(0.5 + (l - l.mean()) * 0.6, 0, 1)
    return dict(albedo=srgb2lin(np.dstack([g] * 3)), normal=h2n(blur(g, 1.5), 1.5), rough=0.75 - (g - 0.5) * 0.4)


def _chintz_img():
    c = mute(seamless(src('chintz'), 514, 520, 1024, 24), 0.6, 0.92); mu = c.mean((0, 1)); return mu + (c - mu) * 0.75


def _chintz():
    c = _chintz_img(); l = lum(c)
    return dict(albedo=srgb2lin(c), normal=h2n(l - blur(l, 4), 3), rough=0.92)


from . import surfaces as _surf
_surf.custom('build_chintz', _chintz, 0.45, 'fabric')
_surf.custom('build_wallpaper', _wallpaper, 1.3, 'paper')
_surf.scanned('build_flagstones', 'ph:large_floor_tiles_02', 3.0, 'stone', sat=0.6, gain=1.3, rough=(0.25, 0.6))


def _blanket(S=1024):
    """A woollen blanket, 0.9 x 1.8 m: herringbone weave with banded stripes near both ends."""
    from . import texlib
    L = texlib.layer('wool'); d = rs(L['d'][..., 0], 256, 512); weave = np.tile(d, (2, 4))
    v = (np.arange(S) + 0.5) / S; e = np.minimum(v, 1 - v) * 1.8
    base, dark, pale = (np.float32(hexc(c)) for c in ('#8c6c48', '#4a2e24', '#c4b49a'))
    row = np.tile(base, (S, 1))
    for a, b, c in ((0.10, 0.17, dark), (0.19, 0.205, pale), (0.225, 0.25, dark), (0.27, 0.28, pale)): row[(e > a) & (e < b)] = c
    row = cv2.GaussianBlur(row[:, None], (0, 0), 1.2)[:, 0]
    c = row[:, None] * (1 + (weave[..., None] - 1) * 1.1) * (0.93 + 0.14 * nz(S, S, 6, 3))[..., None]
    return out(c, 0.95, h2n(weave * 0.5, 2.5, False))


CAT['blanket'] = _blanket


# ------------------------------------------------------------------ church glass and furnishings
LANCET_ROWS = (0.02, 0.328, 0.64, 0.978)


def _mosaic(w, h, ppm, i, seed, lw=0.6):
    """Ornamental ground glass taken from the foliage of lancet i, mirrored into a field."""
    p = _panel(i, seed % 3); ph, pw = p.shape[:2]
    t = p[int(ph * 0.76):int(ph * 0.93), int(pw * 0.13):int(pw * 0.87)]
    k = lw * ppm / pw; t = rs(t, max(8, t.shape[1] * k), max(8, t.shape[0] * k))
    t = np.concatenate([t, t[::-1]], 0); t = np.concatenate([t, t[:, ::-1]], 1)
    return np.tile(t, (h // t.shape[0] + 1, w // t.shape[1] + 1, 1))[:h, :w].copy()


def _panel(i, j):
    a = src('lancets'); H, W = a.shape[:2]; cw = W / 4
    return a[int(LANCET_ROWS[j] * H) + 3:int(LANCET_ROWS[j + 1] * H) - 3, int(i * cw) + 4:int((i + 1) * cw) - 4]


def _lancet(i, w, h, head_, R, ground):
    """One light of stained glass: figured panels stacked up to the springing, quarried glass in the head."""
    p = _panel(i, 0); body = h - head_; ph = p.shape[0] / p.shape[1] * w
    n = max(1, round(body / ph)); c = ground.copy(); k = R.randrange(3)
    edges = np.linspace(head_, h, n + 1).astype(int)
    for j in range(n):
        c[edges[j]:edges[j + 1]] = rs(_panel(i, (k + j) % 3), w, edges[j + 1] - edges[j]); c[edges[j]:edges[j] + 3] = 0.05
    return c


def _quarries(w, h, ppm, seed=0):
    """Diamond quarries of hand-made glass, about 0.13 m across."""
    q = src('quarries'); S = max(32, int(ppm * 1.3)); t = rs(q, S, S)
    R = rnd(seed); t = np.roll(t, (int(R.integers(S)), int(R.integers(S))), (0, 1))
    return np.tile(t, (h // S + 1, w // S + 1, 1))[:h, :w]


def glazing(kind, w, h, lights=0, seed=0):
    """Glass composed to fit one gothic window's tracery. kind: 'stained', 'grisaille' (clear quarries with
    coloured borders and a medallion) or 'clear'."""
    from .elements import tracery_layout, head
    L = tracery_layout(w, h, lights or None); R = random.Random(seed)
    ppm = min(280, 1536 / max(w, h)); W, H = int(w * ppm), int(h * ppm)
    X = lambda x: int(round((x + w / 2) * ppm)); Y = lambda y: int(round((h - y) * ppm))
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); mx, my = (xx + 0.5) / ppm - w / 2, h - (yy + 0.5) / ppm
    sky = (0.8 + 0.3 * (my / h))[..., None] * (0.88 + 0.24 * nz(W, H, 3, seed))[..., None]
    first, second = [(0, 1), (1, 0), (0, 1), (0, 3)][seed % 4]
    order = [second, first, second, first] if L['n'] % 2 else [first, second, second, first] if seed % 4 == 2 else [first, second, first, second]
    mos = {}
    def ground(i):
        if i not in mos: mos[i] = _mosaic(W, H, ppm, i, seed + i, L['lw'])
        return mos[i]
    c = ground(first).copy() * 0.85 if kind == 'stained' else _quarries(W, H, ppm, seed).copy()
    for i, x in enumerate(L['xs']):
        x0, x1 = max(0, X(x - L['lw'] / 2)), min(W, X(x + L['lw'] / 2)); top = L['base'] + L['rise']; y0 = max(0, Y(top))
        hd = head('pointed', L['lw'] + 0.02, 10, L['rise']) + [x, L['base']]
        mask = Image.new('L', (W, H), 0); ImageDraw.Draw(mask).polygon([(X(x + L['lw'] / 2 + 0.01), H - 1), *[(X(p), Y(q)) for p, q in hd], (X(x - L['lw'] / 2 - 0.01), H - 1)], fill=255)
        m = arr(mask)[y0:, x0:x1, None]; lw_, lh_ = x1 - x0, H - y0
        if kind == 'stained':
            g = _lancet(order[i % 4], lw_, lh_, max(0, Y(L['base'] + L['rise'] * 0.45) - y0), R, ground(order[i % 4])[y0:, x0:x1])
        else:
            g = c[y0:, x0:x1].copy()
            if kind == 'grisaille':
                dist = cv2.distanceTransform(np.pad((m[..., 0] > 0.5).astype(np.uint8), 1), cv2.DIST_L2, 3)[1:-1, 1:-1] / ppm
                band = ground(i % 2)[y0:, x0:x1] * 1.5
                inb = ((dist > 0.03) & (dist < 0.1))[..., None]; lead = ((np.abs(dist - 0.03) < 0.006) | (np.abs(dist - 0.1) < 0.006))[..., None]
                g = np.where(inb, band, g); g = np.where(lead, 0.12, g)
                r = int(min(L['lw'] * 0.3, 0.28) * ppm); cy = int(lh_ - L['base'] * 0.55 * ppm); cx = lw_ // 2
                p = _panel((seed + i) % 4, 1); ph_, pw_ = p.shape[:2]
                med = rs(p[int(ph_ * 0.25):int(ph_ * 0.72), int(pw_ * 0.15):int(pw_ * 0.85)], 2 * r, 2 * r) * 1.4
                u, v = np.mgrid[-r:r, -r:r] / r; d = np.hypot(u, v)[..., None]
                reg = g[cy - r:cy + r, cx - r:cx + r]
                if reg.shape == med.shape: g[cy - r:cy + r, cx - r:cx + r] = np.where(d < 0.95, med, np.where(d < 1.02, 0.1, reg))
        c[y0:, x0:x1] = c[y0:, x0:x1] * (1 - m) + g * m
    if L['R'] and kind != 'clear':
        # the roundel: petals of alternating colour around a golden eye
        r = (np.hypot(mx, my - L['cy']) / L['R'])[..., None]; ang = np.arctan2(my - L['cy'], mx)[..., None]
        k = 6 if L['R'] > 0.35 else 4; pet = (np.floor((ang - math.pi / 2) / (2 * math.pi / k) + 0.5) % 2) == 0
        a_, b_ = (ground(second), ground(first)) if kind == 'stained' else (ground(0) * 1.5, ground(1) * 1.5)
        rad = np.where(r < 0.32, ground(2) * 1.4, np.where(pet, a_, b_))
        rad = np.where(np.abs(r - 0.32) < 0.025, 0.03, rad)
        c = np.where(r < 1.02, rad, c)
    if kind == 'stained':
        # old glass is uneven: some panes have darkened, and the leading stays black
        c = mute(c * sky * (0.8 + 0.35 * nz(W, H, 12, seed + 9))[..., None], 0.95, 1.25)
        return dict(c=srgb2lin(np.clip((c - 0.06) * 1.1, 0, 1)))
    c = mute(c * sky, 0.8, 1.0) * np.float32([0.97, 0.98, 0.95])
    return dict(c=srgb2lin(np.clip(c, 0, 1)))


def _gilt(c, sat=0.9, gain=0.95, r=0.6, gr=0.38, gm=0.7, bump=3.0):
    """Picture whose gold passages (leaf or thread) are metallic."""
    c = mute(c, sat, gain); l = lum(c)
    gold = sstep(0.08, 0.2, c[..., 1] - c[..., 2]) * sstep(0.62, 0.75, c[..., 1] / np.maximum(c[..., 0], 1e-3)) * sstep(0.25, 0.4, l)
    hp = l - blur(l, 4)
    return out(c, r + (gr - r) * gold + hp, h2n(hp + gold * 0.15, bump, False), m=gold * gm)


def _frontal():
    """Widen the embroidered frontal to altar proportions by repeating plain damask either side of the medallion."""
    a = src('frontal'); H, W = a.shape[:2]; f = lambda u: int(u * W)
    plain = a[:, f(0.16):f(0.28)]; ext = np.concatenate([plain[:, ::-1], plain, plain[:, ::-1]], 1)
    c = np.concatenate([a[:, :f(0.28)], ext, a[:, f(0.28):f(0.72)], ext[:, ::-1], a[:, f(0.72):]], 1)
    return _gilt(c, 0.8, 0.9, 0.8, 0.4, 0.7, 4)


def _aisle(w=512, h=1536):
    """A plain crimson aisle carpet with a woven border."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); e = np.minimum(x, w - 1 - x)
    from . import texlib
    d = np.tile(rs(texlib.layer('carpet')['d'][..., 0], 256, 256), (h // 256, w // 256))
    c = np.ones((h, w, 3), np.float32) * np.float32(hexc('#6a2422'))
    for a, b, col in ((14, 22, '#9a7c48'), (30, 58, '#3a1c1c'), (66, 72, '#9a7c48')): c[(e > a) & (e < b)] = hexc(col)
    dia = (np.abs(((y % 40) - 20)) + np.abs(e - 44)) < 9; c[dia] = hexc('#8a7044')
    worn = sstep(0.3, 1.0, 1 - np.abs(x / w - 0.5) * 3.2) * (0.5 + 0.5 * nz(w, h, 6, 2))
    c = c * (1 - worn[..., None] * 0.25) + np.float32(hexc('#7a5a50')) * worn[..., None] * 0.25
    c = c * (1 + (d[..., None] - 1) * 0.8)
    return out(c, 0.95, h2n(d * 0.4, 2, False))


EPITAPHS = [('IN MEMORIAM', 'ALDREDI DE MARISCO', 'QVI OBIIT ANNO MCCCLXXXIV', 'HIC IACET IN PACE|VIR NOBILIS ET PIVS|HVIVS ECCLESIAE|PATRONVS FIDELIS|QVI MVLTA BONA|PAVPERIBVS DEDIT|ET HANC CAPELLAM|SVA PECVNIA|RESTAVRAVIT'),
            ('SACRED TO THE MEMORY', 'OF ELEANOR ASHCOMBE', 'OBIIT MDCCXCII', 'WHO FOR FORTY YEARS|LIVED IN THIS PARISH|BELOVED BY ALL|WHO KNEW HER|GENTLE IN SPIRIT|CONSTANT IN FAITH|AND GENEROUS|TO THE POOR|THIS TABLET WAS RAISED')]


def _memorial(seed=4, w=512, h=768):
    """Engraved lettering for a marble memorial tablet."""
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im); head_, name, date, body = EPITAPHS[seed % 2]
    d.rectangle([20, 20, w - 21, h - 21], outline=255, width=3); d.rectangle([30, 30, w - 31, h - 31], outline=255, width=1)
    def line(t, y, size, f='roman'):
        while d.textlength(t, font=font(f, size)) > w - 100: size -= 1
        d.text((w / 2, y), t, font=font(f, size), fill=255, anchor='mm', stroke_width=1, stroke_fill=255)
    line(head_, 100, 34); line(name, 160, 40); d.line([w / 2 - 80, 205, w / 2 + 80, 205], fill=255, width=3)
    for i, t in enumerate(body.split('|')): line(t, 250 + i * 42, 30, 'serif')
    line(date, 670, 28)
    a = blur(arr(im), 0.6)
    return dict(c=np.broadcast_to(lin('#1c1a18'), (h, w, 3)).copy(), a=a)


CAT.update(altarpiece=lambda: _gilt(src('altarpiece'), 0.9, 0.95, 0.55, 0.4, 0.45, 2), frontal=_frontal, aisle=_aisle, memorial=_memorial)


def _scan(src, S=1024):
    t = sources.tex(src, '1k'); f = lambda k, m='L': load_img(t[k], m, S)
    return srgb2lin(f('c', 'RGB')), f('n', 'RGB') * 2 - 1, f('r'), f('ao') if 'ao' in t else np.ones((S, S), np.float32)


def _grade(c, sat, contrast, color):
    l = (c @ LUM)[..., None]; c = l + (c - l) * sat; mu = c.mean((0, 1)); c = np.maximum(mu + (c - mu) * contrast, mu * 0.2)
    return (c / c.mean((0, 1)) * np.float32(lin(color))).astype(np.float32)


def _ashlar(S=1024):
    """Dressed limestone ashlar from a scan, with the uneven toning of an old wall."""
    c, n, r, ao = _scan('acg:Bricks068', S)
    broad = pnoise(S, 3, 5, 4); stain = pnoise(S, (10, 2), 6, 3)
    c = _grade(c, 0.7, 1.2, '#9c9282') * (0.88 + 0.24 * broad)[..., None] * (0.94 + 0.12 * stain)[..., None]
    c = np.minimum(c * (0.8 + 0.2 * sstep(0.7, 0.97, ao))[..., None], 0.8)
    n = n * np.float32([0.4, 0.4, 1]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return dict(albedo=c.astype(np.float32), normal=n, rough=0.8 + 0.15 * r, ao=0.5 + 0.5 * ao)


def _dressed(S=1024):
    """Plain dressed limestone for mouldings and shafts."""
    from . import texlib
    L = texlib.layer('stone')['d']; broad = pnoise(S, 4, 11, 4); mid = pnoise(S, 16, 12, 3)
    k = (1 + (L[..., 0] - 1) * 0.4) * (0.92 + 0.16 * broad) * (0.95 + 0.1 * mid)
    n = np.dstack([L[..., 2:] * 0.4, np.ones((S, S), np.float32)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return dict(albedo=(np.float32(lin('#9e9484')) * k[..., None]).astype(np.float32), normal=n, rough=0.72 + 0.12 * broad)


def _webbing():
    """Lime-washed vault webbing: the same courses, quieter."""
    c, n, r, ao = _scan('acg:Bricks063')
    c = _grade(c, 0.5, 0.7, '#a89e8c') * (0.92 + 0.16 * pnoise(1024, 3, 8, 4))[..., None]
    n = n * np.float32([0.3, 0.3, 1]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return dict(albedo=np.minimum(c, 0.8).astype(np.float32), normal=n, rough=0.85 + 0.1 * r, ao=0.6 + 0.4 * ao)


_surf.custom('build_webbing', _webbing, 2.4, 'stone')
_surf.custom('build_limestone', _ashlar, 2.6, 'stone')
_surf.custom('build_dressed', _dressed, 1.6, 'stone')
_surf.scanned('build_checker', 'ph:floor_tiles_06', 2.4, 'stone', sat=0.6, gain=1.0, contrast=0.8, rough=(0.2, 0.5))
