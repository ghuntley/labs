"""Decal and sign atlases shared by every finale set. Writes atlas.json for kit.decal().
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_atlas.py"""
import os, sys, json, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *

ATLAS = {}


class Atlas:
    def __init__(self, name, w, h, mode):
        self.name, self.w, self.h = name, w, h; self.im = Image.new(mode, (w, h), (0, 0, 0, 0) if mode == 'RGBA' else (30, 30, 30))
        self.x = self.y = self.row = 0; self.items = []; self.scale = 1

    def add(self, key, im):
        k = self.scale
        if k != 1: im = im.resize((max(8, int(im.size[0] * k)), max(8, int(im.size[1] * k))), Image.LANCZOS)
        self.items.append((key, im)); return im

    def pack(self, q=80):
        pad = 4; G = 16; occ = np.zeros((self.h // G, self.w // G), bool)
        for key, im in sorted(self.items, key=lambda t: -max(t[1].size) * 4096 - t[1].size[0] * t[1].size[1]):
            w, h = im.size; gw, gh = -(-(w + pad) // G), -(-(h + pad) // G); ok = False
            for gy in range(occ.shape[0] - gh + 1):
                for gx in range(occ.shape[1] - gw + 1):
                    if not occ[gy:gy + gh, gx:gx + gw].any(): ok = True; break
                if ok: break
            assert ok, f'{self.name} full at {key}'
            occ[gy:gy + gh, gx:gx + gw] = True; self.x, self.y = gx * G, gy * G
            self.im.paste(im, (self.x, self.y))
            e = 1.0
            ATLAS[key] = [round((self.x + e) / self.w, 5), round((self.y + e) / self.h, 5), round((self.x + w - e) / self.w, 5), round((self.y + h - e) / self.h, 5), round(w / h, 4)]
        print(self.name, 'fill', round(occ.mean(), 2))
        save(self.name + '_c', self.im, q)


def canvas(w, h, bg=(0, 0, 0, 0)):
    im = Image.new('RGBA', (w, h), bg); return im, ImageDraw.Draw(im)


def fit(d, box, s, kind='bold', fill=(255, 255, 255), maxpx=400, **kw):
    x0, y0, x1, y1 = box; px = min(maxpx, int((y1 - y0) * 1.3))
    while px > 6:
        f = font(kind, px); b = d.textbbox((0, 0), s, font=f)
        if b[2] - b[0] <= x1 - x0 and b[3] - b[1] <= y1 - y0: break
        px = int(px * 0.94) - 1
    d.text(((x0 + x1) / 2 - (b[0] + b[2]) / 2, (y0 + y1) / 2 - (b[1] + b[3]) / 2), s, font=f, fill=fill, **kw)


def wear(im, amt=0.4, seed=0):
    a = arr(im).copy(); h, w = a.shape[:2]
    n = fbm(h, 6, 5, seed, m=w); n2 = fbm(h, 40, 2, seed + 1, m=w)
    a[..., 3] *= np.clip(1.15 - amt * (n * 1.2 + (n2 > 0.7) * 0.8), 0, 1)
    return img(a)


def age(im, amt=0.3, seed=0):
    a = arr(im.convert('RGB')).copy(); h, w = a.shape[:2]
    n = fbm(h, 4, 5, seed, m=w); y, x = np.mgrid[0:h, 0:w]
    e = np.minimum.reduce([x, y, w - 1 - x, h - 1 - y]) / (min(w, h) * 0.15)
    k = 1 - amt * (sstep(0.4, 1, n) + (1 - np.clip(e, 0, 1)) * 0.6)
    return img(a * k[..., None] * np.array([1, 0.99, 0.94]))


def rgba(col, alpha):
    return img(np.dstack([np.broadcast_to(hexc(col) if isinstance(col, str) else col, alpha.shape + (3,)), np.clip(alpha, 0, 1)]))


def radial(w, h):
    y, x = np.mgrid[0:h, 0:w]; return np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2))


D = Atlas('decal', 2048, 2048, 'RGBA')
S = Atlas('signs', 2048, 2048, 'RGB'); S.scale = 0.95

# ------------------------------------------------------------------ grime and damage
for i in range(3):
    n = 256; r = radial(n, n); f = fbm(n, 5, 6, 10 + i)
    D.add(f'stain{i}', rgba('#1c1810', sstep(0.0, 0.5, (1 - r) * 1.1 + (f - 0.5) * 1.2 - 0.25) * 0.5))
for i in range(2):
    w, h = 256, 384; y = np.linspace(0, 1, h)[:, None]; x = np.linspace(-1, 1, w)[None]
    st = fbm(h, (2, 28), 4, 30 + i, m=w); ln = fbm(1, (1, 14), 3, 40 + i, m=w)
    a = sstep(0.35, 0.8, st) * sstep(0.0, 0.25, ln * 1.1 + 0.15 - y) * sstep(1, 0.6, abs(x)) * sstep(0, 0.05, y)
    D.add(f'leak{i}', rgba('#241e14', a * 0.8))
w, h = 512, 128; y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]
D.add('base', rgba('#1a1610', np.clip((y * 1.3 - 0.5 + (fbm(h, (3, 12), 5, 5, m=w) - 0.5) * 1.2), 0, 1) * 0.85 * sstep(0, 0.1, np.minimum(x, 1 - x))))
n = 256; r = radial(n, n); f = fbm(n, 4, 5, 77)
D.add('puddle', rgba('#10161a', sstep(0.0, 0.3, (1 - r) + (f - 0.5) * 0.9 - 0.2) * 0.55))
D.add('scorch', rgba('#0a0a0a', sstep(0, 0.8, (1 - r) * 1.3 + (fbm(n, 6, 5, 8) - 0.5)) * 0.9))


def cracks(seed, n=384, k=9, col=(20, 18, 14, 230), wd=3):
    R = random.Random(seed); im, d = canvas(n, n)
    def br(x, y, a, L, w):
        for _ in range(int(L / 8)):
            a += R.uniform(-0.5, 0.5); nx, ny = x + math.cos(a) * 8, y + math.sin(a) * 8
            d.line([x, y, nx, ny], fill=col, width=max(1, int(w))); x, y = nx, ny; w *= 0.97
            if R.random() < 0.08 and w > 1.2: br(x, y, a + R.choice([-1, 1]) * 0.8, L * 0.4, w * 0.7)
    for i in range(k): br(n / 2, n / 2, i / k * 6.283 + R.uniform(-.3, .3), n * R.uniform(0.25, 0.48), wd + 1)
    return im


D.add('crack', cracks(1))
D.add('crack2', cracks(2, 256, 3, wd=2))
D.add('glasscrack', cracks(3, 384, 16, (230, 240, 240, 220), 1))
# crater
n = 384; r = radial(n, n); f = fbm(n, 6, 6, 91); f2 = fbm(n, 24, 3, 92)
m = (1 - r * 1.9) + (f - 0.5) * 0.9
inside = sstep(0.0, 0.04, m); rim = sstep(-0.12, 0.0, m) * (1 - inside)
colr = mix(hexc('#8c8878') * np.ones((n, n, 3)), hexc('#3a3832') * (0.5 + f2)[..., None], sstep(0.0, 0.5, m))
cr = rgba(colr, np.maximum(inside, rim * 0.8)); base = cracks(5, n, 14, wd=4); base.alpha_composite(cr); D.add('crater', base)
# bullet holes
im, d = canvas(256, 256); R = random.Random(4)
for _ in range(14):
    x, y = R.gauss(128, 45), R.gauss(128, 45); x, y = min(240, max(16, x)), min(240, max(16, y)); s = R.uniform(5, 9)
    d.polygon([(x + math.cos(a) * s * R.uniform(1.2, 2.2), y + math.sin(a) * s * R.uniform(1.2, 2.2)) for a in np.linspace(0, 6.28, 10)[:-1]], fill=(90, 86, 78, 150))
    d.ellipse([x - s * .7, y - s * .7, x + s * .7, y + s * .7], fill=(10, 10, 10, 255))
D.add('holes', im)
# blood
n = 256; r = radial(n, n); f = fbm(n, 5, 5, 55); sp = fbm(n, 30, 2, 56)
D.add('blood', rgba('#5a0806', np.maximum(sstep(0.0, 0.1, 0.6 - r + (f - 0.5)), (sp > 0.78) * (r < 0.95) * 1.0) * 0.95))
w, h = 192, 384; y = np.linspace(0, 1, h)[:, None]; x = np.linspace(-1, 1, w)[None]
st = fbm(h, (2, 16), 4, 61, m=w); ln = fbm(1, (1, 10), 3, 62, m=w)
blob = sstep(0, 0.15, 0.55 - np.hypot(x * 0.8, (y - 0.18) * 2.2) + (fbm(h, (8, 4), 4, 63, m=w) - 0.5) * 0.6)
drip = sstep(0.5, 0.6, st) * (y < 0.3 + ln * 0.75) * (y > 0.15) * (abs(x) < 0.6)
D.add('smear', rgba('#5e0a08', np.maximum(blob, drip) * 0.92))

# ------------------------------------------------------------------ graffiti
PAL = [(60, 170, 190), (200, 60, 50), (220, 170, 50), (90, 160, 80), (150, 90, 170), (230, 230, 220), (230, 110, 40), (50, 90, 180)]


def tag(seed, w=384, h=192, col=None):
    R = random.Random(seed); col = col or R.choice(PAL); im, d = canvas(w, h)
    x = w * 0.1; pts = []
    while x < w * 0.85:
        for _ in range(3): pts.append((x + R.uniform(-10, 30), h * R.uniform(0.2, 0.8))); x += R.uniform(4, 16)
    pts = [(px + (h / 2 - py) * 0.3, py) for px, py in pts]
    d.line(pts, fill=col + (235,), width=R.randint(5, 9), joint='curve')
    d.line([(w * .1, h * .85), (w * .5, h * .78), (w * .92, h * .82)], fill=col + (235,), width=6)
    for _ in range(5):
        px, py = R.choice(pts); d.line([px, py, px, py + R.uniform(10, 50)], fill=col + (180,), width=2)
    return wear(im.filter(ImageFilter.GaussianBlur(1.2)), 0.3, seed)


def piece(seed, word, w=512, h=256, bg=None):
    R = random.Random(seed); im, d = canvas(w, h, bg or (0, 0, 0, 0))
    c1, c2, c3 = R.sample(PAL, 3)
    for _ in range(14):
        x, y, s = R.uniform(.1, .9) * w, R.uniform(.2, .8) * h, R.uniform(20, 60) * h / 256
        d.ellipse([x - s * 1.4, y - s, x + s * 1.4, y + s], fill=c3 + (110,))
    im = im.filter(ImageFilter.GaussianBlur(8)); d = ImageDraw.Draw(im)
    L = len(word); cw = w * 0.7 / L
    for pas in range(3):
        rr = random.Random(seed)
        for i, ch in enumerate(word):
            g, gd = canvas(int(cw * 2.2), h); f = font(rr.choice(['heavy', 'slab', 'bold']), h * 0.55)
            b = gd.textbbox((0, 0), ch, font=f); o = ((g.size[0] - b[2]) / 2, (h - b[3]) / 2 - b[1] / 2)
            if pas == 0: gd.text((o[0] + 8, o[1] + 8), ch, font=f, fill=(15, 15, 20, 255), stroke_width=int(h * .06), stroke_fill=(15, 15, 20, 255))
            elif pas == 1: gd.text(o, ch, font=f, fill=c1 + (255,), stroke_width=int(h * .035), stroke_fill=(240, 240, 230, 255))
            else:
                gd.text(o, ch, font=f, fill=c1 + (255,)); a = np.asarray(g).copy(); yy = np.linspace(0, 1, h)[:, None]
                t = np.clip((yy - 0.35) * 2.5, 0, 1)[..., None]; a[..., :3] = (np.array(c1) * (1 - t) + np.array(c2) * t).astype(np.uint8); g = Image.fromarray(a)
            g = g.rotate(rr.uniform(-14, 14), Image.BICUBIC)
            lay, _ = canvas(w, h); lay.paste(g, (int(w * 0.15 + cw * (i + .5) - g.size[0] / 2), int(rr.uniform(-.06, .06) * h))); im.alpha_composite(lay)
    return im


for i in range(6): D.add(f'tag{i}', tag(100 + i))
def fade(im, sat=0.5, k=0.75):
    a = arr(im).copy(); l = a[..., :3].mean(-1, keepdims=True); a[..., :3] = (l + (a[..., :3] - l) * sat) * k; a[..., 3] *= 0.85; return img(a)


for i, wd in enumerate(['ZEPH', 'KROME', 'VAST', 'ONYX']): D.add(f'graf{i}', fade(wear(piece(200 + i, wd), 0.45, i)))

# ------------------------------------------------------------------ stencils and marks
im, d = canvas(384, 160); d.rounded_rectangle([8, 8, 376, 152], 14, outline=(30, 34, 30, 255), width=7)
fit(d, (28, 28, 356, 88), 'CITY PACKING', 'slab', (30, 34, 30, 255)); fit(d, (90, 100, 294, 132), 'FREIGHT  No. 7', 'slab', (30, 34, 30, 255))
D.add('stencil', wear(im, 0.5, 3))
im, d = canvas(384, 96); fit(d, (8, 8, 376, 88), 'CONDEMNED', 'heavy', (150, 30, 25, 255)); D.add('condemned', wear(im, 0.5, 4))
im, d = canvas(256, 128); fit(d, (10, 10, 246, 118), 'EXIT', 'heavy', (200, 200, 190, 255)); D.add('stexit', wear(im, 0.5, 5))
im, d = canvas(128, 384); d.polygon([(64, 20), (118, 130), (84, 130), (84, 364), (44, 364), (44, 130), (10, 130)], fill=(210, 210, 200, 255)); D.add('arrow', wear(im, 0.5, 6))
im, d = canvas(512, 64); fit(d, (8, 6, 504, 58), 'STAND CLEAR', 'heavy', (210, 180, 50, 255)); D.add('standclear', wear(im, 0.5, 7))
im, d = canvas(512, 32, (220, 190, 30, 255))
for i in range(4): fit(d, (i * 128 + 6, 7, i * 128 + 122, 25), 'CAUTION', 'heavy', (20, 20, 20, 255))
D.add('tape', im)
im, d = canvas(256, 256); d.ellipse([8, 8, 248, 248], fill=(40, 40, 40, 255), outline=(70, 70, 68, 255), width=10)
for i in range(-5, 6):
    for j in range(-5, 6):
        if math.hypot(i, j) < 5: d.rectangle([128 + i * 20 - 6, 128 + j * 20 - 6, 128 + i * 20 + 6, 128 + j * 20 + 6], fill=(62, 62, 60, 255))
D.add('manhole', im)
im, d = canvas(256, 128); d.rectangle([0, 0, 255, 127], fill=(45, 45, 44, 255))
for i in range(12): d.rectangle([12 + i * 20, 12, 24 + i * 20, 116], fill=(8, 8, 8, 255))
D.add('drain', im)
# litter
im, d = canvas(384, 384); R = random.Random(9)
for _ in range(40):
    a, rr = R.uniform(0, 6.28), abs(R.gauss(0, 70)); x, y = 192 + math.cos(a) * min(rr, 160), 192 + math.sin(a) * min(rr, 160); s = R.uniform(5, 22); t = R.uniform(0, 3)
    g = R.randint(80, 150); c = (g, g - 5, g - 18, 230) if R.random() < .9 else tuple(int(v * .4 + 50) for v in R.choice(PAL)) + (230,)
    d.polygon([(x + math.cos(t + k * 1.57) * s * R.uniform(.6, 1.2), y + math.sin(t + k * 1.57) * s * R.uniform(.6, 1.2)) for k in range(4)], fill=c)
D.add('litter', wear(im, 0.3, 9))
# neon script
def neon(lines, w, h, col=(70, 240, 225)):
    g, d = canvas(w, h)
    for (box, s, k) in lines: fit(d, box, s, k, (255, 255, 255, 255))
    a = arr(g)[..., 3]; glow = ndimage.gaussian_filter(a, 9) * 1.6 + ndimage.gaussian_filter(a, 3)
    core = ndimage.gaussian_filter(a, 1)
    c = np.array(col) / 255; rgbv = c * np.ones((h, w, 1)); rgbv = mix(rgbv, np.ones(3), sstep(0.6, 1, ndimage.gaussian_filter(a, 2.5)) * 0.7)
    return rgba(rgbv, np.clip(core + glow * 0.6, 0, 1))


D.add('neon', neon([((30, 20, 482, 150), "Heart O'", 'serifi'), ((30, 150, 482, 270), 'the city', 'serifi'), ((40, 300, 472, 420), 'HOTEL', 'serifb')], 512, 448))
D.add('neon2', neon([((20, 20, 364, 108), 'OPEN 24 HRS', 'bold')], 384, 128, (255, 80, 70)))

# ------------------------------------------------------------------ signs
def sign(key, w, h, bg, fg, lines, kind='bold', border=None, amt=0.25, seed=0):
    im, d = canvas(w, h, bg)
    if border: d.rectangle([5, 5, w - 6, h - 6], outline=border, width=max(3, h // 30))
    if isinstance(lines, str): lines = [lines]
    n = len(lines); m = h * 0.14
    for i, s in enumerate(lines):
        y0 = m + (h - 2 * m) * i / n; y1 = m + (h - 2 * m) * (i + 1) / n
        fit(d, (w * 0.07, y0 + (y1 - y0) * 0.08, w * 0.93, y1 - (y1 - y0) * 0.08), s, kind, fg)
    S.add(key, age(im, amt, seed or len(key)))


for i, s in enumerate(['301', '302', '303', '304', '305', '306', '4A', '4B', '4C', '4D']):
    sign('n' + s, 96, 48, (190, 180, 150), (30, 28, 24), s, 'serifb', (60, 55, 45), 0.3, i)
sign('phone', 384, 96, (30, 90, 70), (235, 245, 235), 'TELEPHONE')
sign('phone2', 384, 96, (25, 60, 130), (240, 240, 240), 'Phone')
sign('station', 768, 112, (20, 24, 24), (235, 235, 225), 'WELLS  ST  ·  DOWNTOWN')
sign('exit', 256, 96, (20, 110, 60), (240, 255, 240), 'EXIT')
sign('exitr', 256, 96, (30, 20, 20), (255, 60, 50), 'EXIT')
sign('wayout', 512, 96, (20, 24, 24), (235, 235, 225), 'WAY OUT  ↑  Lake St', 'heavy')
sign('tickets', 384, 96, (90, 30, 25), (230, 220, 190), 'TICKETS', 'serifb')
sign('danger', 192, 128, (225, 220, 205), (20, 20, 20), ['DANGER', 'HIGH VOLTAGE'], 'heavy', (170, 30, 20))
sign('keepout', 192, 128, (225, 220, 205), (160, 25, 20), ['NO ENTRY', 'STAFF ONLY'], 'heavy')
sign('notice', 160, 208, (215, 210, 195), (40, 40, 40), ['NOTICE', 'BUILDING', 'CLOSED FOR', 'WORKS', 'KEEP OUT'], 'bold')
sign('lift', 128, 128, (40, 40, 40), (230, 160, 60), '3', 'mono')
sign('st_wabash', 384, 80, (25, 95, 60), (240, 240, 240), 'N WABASH AV', 'bold', (230, 230, 230))
sign('st_lake', 384, 80, (25, 95, 60), (240, 240, 240), 'E LAKE ST', 'bold', (230, 230, 230))
sign('oneway', 256, 96, (15, 15, 15), (240, 240, 240), 'ONE WAY →', 'heavy')
sign('stop', 128, 128, (170, 25, 25), (245, 245, 245), 'STOP', 'heavy', (240, 240, 240))
sign('nopark', 128, 192, (230, 230, 225), (170, 25, 25), ['NO', 'PARKING', 'ANY', 'TIME'], 'bold', (170, 25, 25))
shops = [('bananas', 'BANANAS', (40, 110, 50), (245, 225, 90)), ('fresh', 'FRESH PRODUCE', (150, 35, 30), (250, 240, 220)), ('market', 'CITY MARKET', (30, 50, 90), (245, 240, 225)),
         ('deli', 'CORNER DELI', (200, 160, 50), (60, 25, 15)), ('liquor', 'LIQUOR & WINE', (25, 25, 28), (230, 190, 90)), ('laundry', 'LAUNDROMAT', (220, 225, 220), (30, 80, 140)),
         ('pawn', 'PAWN · LOANS', (120, 30, 30), (240, 220, 160)), ('cafe', 'CAFÉ ROMA', (40, 60, 50), (235, 225, 200)), ('noodle', 'GOLDEN NOODLE', (170, 40, 25), (250, 215, 90)),
         ('shoes', 'SHOE REPAIR', (60, 45, 35), (230, 220, 200)), ('bank', 'MERIDIAN TRUST', (50, 55, 60), (220, 220, 215)), ('books', 'USED BOOKS', (70, 90, 60), (240, 235, 210)),
         ('fish', 'FISH MARKET', (30, 90, 130), (245, 245, 240)), ('flowers', 'FLOWERS', (110, 50, 90), (250, 230, 240)), ('hardware', 'HARDWARE', (200, 90, 30), (30, 25, 20)), ('pharmacy', 'PHARMACY', (235, 235, 230), (30, 120, 70))]
for i, (k, s, bg, fg) in enumerate(shops): sign(k, 448, 88, bg, fg, s, ['heavy', 'serifb', 'bold', 'slab'][i % 4], fg if i % 3 == 0 else None, 0.3, i)
sign('cjk1', 96, 320, (160, 30, 25), (250, 220, 120), list('金龍茶餐廳'), 'cjk', (240, 200, 90))
sign('cjk2', 384, 96, (25, 70, 50), (245, 235, 200), '新鮮水果市場', 'cjk')
for i, (a, b) in enumerate([('APPLES', '99¢'), ('MELONS', '$2'), ('3 FOR', '$1'), ('FRESH', '50¢')]):
    sign(f'price{i}', 128, 96, (235, 230, 200) if i % 2 else (30, 35, 30), (170, 30, 20) if i % 2 else (240, 240, 230), [a, b], 'heavy', None, 0.2, i)
sign('waste', 256, 96, (40, 70, 55), (220, 200, 80), 'CITY WASTE', 'heavy')
sign('bus', 256, 56, (15, 15, 15), (255, 170, 40), '29  STATE ST', 'mono')
sign('taxi', 128, 48, (240, 220, 120), (20, 20, 20), 'TAXI', 'heavy')
sign('trainno', 192, 48, (15, 15, 15), (120, 255, 150), 'LOOP  4', 'mono')
sign('lease', 256, 160, (230, 230, 225), (170, 30, 30), ['FOR LEASE', '555 0142'], 'heavy')


def poster(i, w=192, h=272):
    R = random.Random(300 + i); bg = R.choice([(200, 60, 50), (40, 70, 130), (230, 200, 80), (30, 30, 35), (220, 215, 200), (60, 130, 110), (210, 110, 50)])
    fg = (245, 240, 230) if sum(bg) < 450 else (30, 30, 30); im, d = canvas(w, h, bg)
    c2 = R.choice(PAL); k = i % 4
    if k == 0: d.ellipse([30, 60, w - 30, h - 80], fill=c2)
    elif k == 1:
        for j in range(8): d.polygon([(0, 60 + j * 18), (w, 30 + j * 18), (w, 40 + j * 18), (0, 70 + j * 18)], fill=c2)
    elif k == 2:
        for j in range(6): d.rectangle([20 + j * 26, h - 70 - R.randint(40, 130), 40 + j * 26, h - 70], fill=c2)
    else: d.polygon([(w / 2, 60), (w - 20, h - 80), (20, h - 80)], fill=c2)
    T1 = ['LIVE TONIGHT', 'NEW SEASON', 'VOLT COLA', 'THE HOLLOW', 'SALE 50%', 'JAZZ FEST', 'MISSING', 'NIGHT OWL', 'ZENITH', 'BIG SHOW', 'ECHO FM', 'CLUB HEL'][i % 12]
    fit(d, (12, 14, w - 12, 52), T1, R.choice(['heavy', 'serifb', 'slab']), fg)
    fit(d, (20, h - 62, w - 20, h - 40), R.choice(['ALL WEEK', 'DOWNTOWN', 'ONE NIGHT ONLY', 'CALL NOW']), 'bold', fg)
    for j in range(3): d.line([30, h - 30 + j * 7, w - 30 - R.randint(0, 50), h - 30 + j * 7], fill=fg, width=2)
    return age(im, 0.4, i)


for i in range(8): S.add(f'poster{i}', poster(i))
# backlit hoardings covered in graffiti for the subway
for i in range(3):
    w, h = 640, 256; base = poster(i + 3, 640, 256).convert('RGBA')
    base = Image.blend(base, Image.new('RGBA', (w, h), (150, 160, 160, 255)), 0.45)
    base.alpha_composite(piece(400 + i, ['RAZE', 'SMOG', 'KILO'][i], 512, 256), (60 * i, 0))
    for j in range(4): base.alpha_composite(tag(500 + i * 9 + j, 256, 128), ((j * 150) % 380, (j % 2) * 128))
    a = arr(base.convert('RGB')); y = np.linspace(0, 1, h)[:, None, None]
    l = a.mean(-1, keepdims=True); a = (l + (a - l) * 0.45) * np.array([0.85, 1.0, 1.0])
    a = a * (0.6 + 0.5 * fbm(h, (3, 8), 5, 70 + i, m=w))[..., None]
    S.add(f'hoard{i}', img(np.clip(a * (0.3 + 1.0 * y ** 1.6), 0, 1)))
# transit map
im, d = canvas(256, 192, (225, 222, 210)); R = random.Random(1)
for c in PAL[:5]:
    x, y = R.randint(20, 230), R.randint(20, 170); p = [(x, y)]
    for _ in range(6): x = min(240, max(15, x + R.choice([-50, 0, 50]))); y = min(180, max(15, y + R.choice([-40, 0, 40]))); p.append((x, y))
    d.line(p, fill=c, width=5)
    for q in p: d.ellipse([q[0] - 4, q[1] - 4, q[0] + 4, q[1] + 4], fill=(255, 255, 255), outline=(0, 0, 0))
S.add('map', age(im, 0.3))
# newspaper
im, d = canvas(192, 256, (205, 200, 185)); fit(d, (10, 10, 182, 40), 'THE HERALD', 'slab', (30, 30, 30)); d.rectangle([14, 52, 100, 120], fill=(90, 90, 88))
for j in range(40):
    for c in range(3):
        if c < 2 and j < 16: continue
        d.line([14 + c * 58, 52 + j * 5, 64 + c * 58, 52 + j * 5], fill=(110, 110, 105), width=2)
S.add('news', age(im, 0.4))
# screens
im, d = canvas(192, 144, (5, 20, 12)); R = random.Random(2)
for j in range(16): d.text((6, 4 + j * 9), ''.join(R.choice('0123456789ABCDEF :') for _ in range(R.randint(8, 28))), font=font('mono', 9), fill=(80, 255, 140))
S.add('screen', im.convert('RGB'))
im, d = canvas(192, 144, (60, 90, 130)); d.rectangle([0, 90, 192, 144], fill=(70, 110, 60)); d.ellipse([70, 30, 120, 80], fill=(220, 180, 150)); d.rectangle([60, 80, 130, 144], fill=(150, 40, 40)); d.rectangle([10, 118, 180, 134], fill=(230, 230, 230))
S.add('tv', im.convert('RGB').filter(ImageFilter.GaussianBlur(2)))
# shop interiors seen through glass
for i in range(4):
    R = random.Random(700 + i); w, h = 384, 256; y = np.linspace(0, 1, h)[:, None, None]
    warm = [np.array([.55, .5, .38]), np.array([.4, .5, .48]), np.array([.6, .45, .3]), np.array([.35, .4, .45])][i]
    im = img(np.broadcast_to(warm * (1.1 - 0.7 * y), (h, w, 3))).convert('RGB'); d = ImageDraw.Draw(im)
    for j in range(3): d.rectangle([30 + j * 120, 8, 110 + j * 120, 16], fill=(255, 255, 240))
    for s in range(4):
        yy = 70 + s * 42; d.rectangle([0, yy + 30, w, yy + 34], fill=(40, 36, 30)); x = 4
        while x < w - 10:
            bw = R.randint(8, 24); bh = R.randint(12, 30); c = tuple(int(v * R.uniform(.4, .9)) for v in R.choice(PAL)); d.rectangle([x, yy + 30 - bh, x + bw - 2, yy + 30], fill=c); x += bw
    if i % 2: d.rectangle([200, 150, 384, 256], fill=(50, 40, 34)); d.rectangle([200, 146, 384, 156], fill=(150, 140, 120))
    a = arr(im.filter(ImageFilter.GaussianBlur(1.5))); xx = np.linspace(0, 1, w)[None, :, None]
    refl = np.clip(1 - abs((xx + y * 0.5) % 0.7 - 0.3) * 5, 0, 1) * 0.12
    S.add(f'shop{i}', img(np.clip(a * 0.85 + refl, 0, 1)))
# windows
for i in range(6):
    R = random.Random(800 + i); w, h = 128, 192; y = np.linspace(0, 1, h)[:, None, None]
    lit = i in (2, 5); base = np.array([.85, .7, .45]) if lit else np.array([.16, .2, .22])
    a = np.broadcast_to(base * ((0.7 + 0.4 * y) if lit else (1.5 - 0.9 * y)), (h, w, 3)).copy()
    im = img(a).convert('RGB'); d = ImageDraw.Draw(im)
    if i in (1, 4):
        for j in range(int(h * R.uniform(.3, .8)) // 8): d.rectangle([0, j * 8, w, j * 8 + 5], fill=(120, 118, 105))
    if i in (2, 3):
        for s in (0, 1):
            for j in range(5): d.rectangle([(0 if s == 0 else w - 40) + j * 8, 0, (0 if s == 0 else w - 40) + j * 8 + 7, h], fill=tuple(int(v * (0.7 + 0.1 * (j % 2))) for v in ((200, 170, 120) if lit else (110, 105, 95))))
    if i == 5: d.rectangle([70, 100, 110, 192], fill=(90, 70, 50)); d.ellipse([20, 40, 50, 70], fill=(255, 240, 200))
    S.add(f'win{i}', age(im, 0.35, i))
# paintings, clock, keypad, misc interior
for i in range(3):
    R = random.Random(900 + i); im, d = canvas(160, 128, R.choice([(120, 140, 150), (170, 140, 100), (90, 110, 90)]))
    d.rectangle([0, 75, 160, 128], fill=(70, 80, 50)); d.polygon([(0, 80), (50, 35), (100, 80)], fill=(90, 90, 100)); d.polygon([(60, 80), (115, 45), (160, 80)], fill=(110, 100, 100)); d.ellipse([110, 15, 130, 35], fill=(240, 220, 170))
    S.add(f'art{i}', age(im.filter(ImageFilter.GaussianBlur(2)), 0.4, i))
im, d = canvas(128, 128, (60, 45, 35)); d.ellipse([6, 6, 122, 122], fill=(230, 225, 210))
for j in range(12): a = j / 12 * 6.283; d.line([64 + math.cos(a) * 46, 64 + math.sin(a) * 46, 64 + math.cos(a) * 54, 64 + math.sin(a) * 54], fill=(20, 20, 20), width=3)
d.line([64, 64, 64, 24], fill=(10, 10, 10), width=4); d.line([64, 64, 92, 74], fill=(10, 10, 10), width=5); S.add('clock', im.convert('RGB'))
im, d = canvas(128, 192, (120, 124, 124))
for j in range(4):
    for i in range(3): d.rectangle([22 + i * 30, 60 + j * 28, 46 + i * 30, 82 + j * 28], fill=(200, 200, 195), outline=(40, 40, 40))
d.rectangle([20, 14, 108, 44], fill=(220, 220, 210)); d.rectangle([84, 20, 100, 38], fill=(20, 20, 20)); S.add('keypad', age(im, 0.3))
im, d = canvas(128, 128, (20, 20, 20)); d.ellipse([8, 8, 120, 120], fill=(210, 205, 190))
for j in range(10): a = j / 12 * 6.283; d.ellipse([64 + math.cos(a) * 40 - 9, 64 + math.sin(a) * 40 - 9, 64 + math.cos(a) * 40 + 9, 64 + math.sin(a) * 40 + 9], fill=(25, 25, 25))
S.add('dial', im.convert('RGB'))
# vending / fuse / vent / ac
im, d = canvas(128, 128, (110, 110, 105))
for j in range(10): d.rectangle([10, 12 + j * 11, 118, 17 + j * 11], fill=(25, 25, 25))
S.add('vent', age(im, 0.4))
im, d = canvas(160, 128, (170, 168, 158)); d.ellipse([14, 14, 114, 114], fill=(40, 40, 40))
for j in range(5): d.ellipse([20 + j * 9, 20 + j * 9, 108 - j * 9, 108 - j * 9], outline=(120, 120, 115), width=2)
for j in range(8): d.line([124, 20 + j * 12, 150, 20 + j * 12], fill=(60, 60, 60), width=4)
S.add('ac', age(im, 0.4))
im, d = canvas(128, 192, (150, 30, 30)); d.rectangle([12, 14, 90, 130], fill=(30, 30, 35)); R = random.Random(5)
for j in range(5):
    for i in range(5): d.rectangle([16 + i * 15, 20 + j * 22, 27 + i * 15, 36 + j * 22], fill=R.choice(PAL))
d.rectangle([98, 40, 118, 90], fill=(200, 200, 200)); d.rectangle([16, 150, 90, 176], fill=(15, 15, 15)); S.add('vend', age(im, 0.3))
im, d = canvas(192, 96, (90, 70, 50)); R = random.Random(6); x = 2
while x < 180:
    bw = R.randint(6, 14); c = tuple(int(v * .6) for v in R.choice(PAL + [(120, 80, 50)] * 4)); d.rectangle([x, R.randint(4, 30), x + bw - 1, 95], fill=c); x += bw
S.add('shelf', age(im, 0.3))
im, d = canvas(192, 128, (150, 115, 75)); fit(d, (30, 40, 162, 80), 'FRAGILE', 'heavy', (60, 40, 25)); d.rectangle([86, 0, 106, 128], fill=(175, 150, 110)); S.add('carton', age(im, 0.4))
# rug
n = 256; y, x = np.mgrid[0:n, 0:n] / n; e = np.minimum.reduce([x, y, 1 - x, 1 - y]); r = np.hypot(x - .5, y - .5)
pat = (np.sin(x * 60) * np.sin(y * 60) > 0.3) * 0.3 + ((e * 20).astype(int) % 2) * (e < 0.15) * 0.5 + (np.sin(r * 50) > 0.5) * (r < 0.25) * 0.5
S.add('rug', age(img(mix(hexc('#5a2420') * np.ones((n, n, 3)), hexc('#b09a70'), pat)), 0.5))
# doors as flat panels for background use
for i, c in enumerate([(70, 85, 75), (95, 50, 40), (150, 145, 125), (60, 60, 65)]):
    im, d = canvas(128, 272, c); dk = tuple(int(v * .7) for v in c)
    if i == 3:
        d.rectangle([16, 16, 112, 150], fill=(40, 50, 55)); d.rectangle([90, 160, 100, 200], fill=(180, 180, 180))
    else:
        for (a, b) in ((20, 120), (150, 250)):
            for (l, r_) in ((16, 58), (70, 112)): d.rectangle([l, a, r_, b], outline=dk, width=4)
        d.ellipse([104, 132, 116, 144], fill=(190, 160, 90))
    S.add(f'door{i}', age(im, 0.45, i))

def mute(im, sat):
    a = arr(im.convert('RGB')); l = a.mean(-1, keepdims=True); return img(l + (a - l) * sat)


S.items = [(key, im if key in ('screen', 'exit', 'exitr', 'trainno', 'bus', 'lift') else mute(im, 0.35 if key == 'shelf' else 0.6)) for key, im in S.items]
D.pack(65); S.pack(72)
json.dump(ATLAS, open(os.path.join(HERE, 'atlas.json'), 'w'), indent=0)
if os.environ.get('PREVIEW'):
    bg = Image.new('RGBA', D.im.size, (120, 120, 110, 255)); bg.alpha_composite(D.im); bg.convert('RGB').save('/tmp/build/decal.jpg'); S.im.save('/tmp/build/signs.jpg')
