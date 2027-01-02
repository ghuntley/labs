"""Surfaces and pictures painted for the early sets: posters, awards, abstract canvases, groceries, weaves, foliage.
/tmp/bl/env/bin/python own/early/art.py [names...]
Atlas layouts are mirrored in own/early/furn.py."""
import os, sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.normpath(os.path.join(HERE, '../..'))
sys.path.insert(0, ART)
import extkit
GAME = extkit.GAME; SRC = extkit.SRC; OUT = f'{GAME}/assets/tex/x'
os.makedirs(OUT, exist_ok=True)

FONTS = {'sans': ['LiberationSans-Bold', 'DejaVuSans-Bold', 'Arial Bold'], 'serif': ['LiberationSerif-Bold', 'DejaVuSerif-Bold', 'Times New Roman Bold'],
         'serifr': ['LiberationSerif-Regular', 'DejaVuSerif', 'Times New Roman'], 'ital': ['LiberationSerif-BoldItalic', 'DejaVuSerif-BoldItalic', 'DejaVuSerif-Bold'],
         'mono': ['LiberationMono-Bold', 'DejaVuSansMono-Bold', 'Courier New Bold'], 'heavy': ['Cantarell-ExtraBold', 'LiberationSans-Bold', 'DejaVuSans-Bold'],
         'reg': ['LiberationSans-Regular', 'DejaVuSans', 'Arial']}
_fc = {}


def font(k, s):
    if k not in _fc:
        found = {}
        for root in ('/usr/share/fonts', '/System/Library/Fonts', '/Library/Fonts', os.path.expanduser('~/.fonts')):
            for dp, _, fs in os.walk(root):
                for f in fs: found[os.path.splitext(f)[0]] = os.path.join(dp, f)
        for kk, L in FONTS.items(): _fc[kk] = next((found[n] for n in L if n in found), None)
    return ImageFont.truetype(_fc[k], int(s)) if _fc[k] else ImageFont.load_default(int(s))


def C(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def F(h): return np.array(C(h), np.float32) / 255
def arr(im): return np.asarray(im.convert('RGB'), np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def noise(w, h, f, seed=0, o=4, wrap=False):
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); a = 1; t = 0
    for i in range(o):
        nx = max(2, int(f * 2 ** i)); ny = max(2, int(round(nx * h / w))); g = r.random((ny, nx)).astype(np.float32)
        cy, cx = np.meshgrid((np.arange(h) + .5) * ny / h, (np.arange(w) + .5) * nx / w, indexing='ij')
        out += a * ndimage.map_coordinates(g, [cy, cx], order=3, mode='grid-wrap'); t += a; a *= .5
    out /= t; return (out - out.min()) / max(out.max() - out.min(), 1e-6)


def text(d, xy, s, k, size, fill, anchor='mm', fit=None, **kw):
    f = font(k, size)
    if fit:
        w = d.textlength(s, font=f)
        if w > fit: f = font(k, size * fit / w)
    d.text(xy, s, font=f, fill=fill, anchor=anchor, **kw)


def grain(im, amt=.05, seed=0, age=0.):
    a = arr(im); h, w = a.shape[:2]; r = np.random.default_rng(seed)
    a = a * (1 + (r.random((h, w, 1)).astype(np.float32) - .5) * amt * 2)
    if age:
        n = noise(w, h, 3, seed + 1)[..., None]; y, x = np.mgrid[0:h, 0:w].astype(np.float32)
        e = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / (min(w, h) * .2); e = np.clip(1 - e, 0, 1)[..., None]
        a = a * (1 - age * .25 * n) * (1 - age * .3 * e) + age * np.array([.03, .015, -.02], np.float32)
    return img(a)


def grad(w, h, top, bot):
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]; return img(np.broadcast_to(F(top) * (1 - t) + F(bot) * t, (h, w, 3)))


def surf(name, im, **k): return extkit.surface('early', 'early_' + name, im, **k)


def flat(name, im, rough=.6, kind='chalk', **k):
    """A printed picture: almost no relief."""
    a = arr(im); h, w = a.shape[:2]; n = noise(w, h, 24, 3, 3)
    return surf(name, im, kind=kind, tile=0, rough=rough, height=.5 + (n - .5) * .3, relief=.6, depth=.001, bump=.4, ao=np.ones((h, w), np.float32), **k)


# ------------------------------------------------------------------ figures for posters and snapshots
def person(d, x, y, s, body, skin='#d8a888', hair='#4a3020', long=False, suit=False, hat=None, arms=0, beard=False):
    """A simple standing figure, feet at (x, y), s tall."""
    B, S, H = C(body) if isinstance(body, str) else body, C(skin), C(hair)
    hr = s * .075; hy = y - s + hr * 1.2; sh = hy + hr * 1.5; sw = s * .14
    dark = tuple(int(c * .55) for c in B)
    d.polygon([(x - sw * .7, y - s * .48), (x + sw * .7, y - s * .48), (x + sw * .55, y), (x + sw * .1, y), (x, y - s * .36), (x - sw * .1, y), (x - sw * .55, y)], fill=dark)
    if long: d.rounded_rectangle([x - hr * 1.35, hy - hr * 1.2, x + hr * 1.35, hy + hr * 2.4], radius=hr, fill=H)
    for g in (-1, 1):
        ex, ey = x + g * sw * (1.25 + arms * .9), sh + s * (.33 - arms * .45)
        d.line([(x + g * sw * .85, sh + hr * .4), (ex, ey)], fill=B, width=int(s * .07)); d.ellipse([ex - hr * .45, ey - hr * .45, ex + hr * .45, ey + hr * .45], fill=S)
    d.rounded_rectangle([x - sw, sh, x + sw, y - s * .44], radius=hr * .8, fill=B)
    d.rectangle([x - hr * .4, hy, x + hr * .4, sh + 2], fill=tuple(int(c * .85) for c in S))
    if suit:
        d.polygon([(x - sw * .35, sh), (x + sw * .35, sh), (x, sh + s * .16)], fill=(235, 232, 225)); d.polygon([(x - sw * .08, sh), (x + sw * .08, sh), (x + sw * .1, sh + s * .13), (x, sh + s * .16), (x - sw * .1, sh + s * .13)], fill=(150, 30, 30))
    d.ellipse([x - hr, hy - hr * 1.15, x + hr, hy + hr * 1.15], fill=S)
    d.chord([x - hr * 1.1, hy - hr * 1.3, x + hr * 1.1, hy + hr * .7], 180, 360, fill=H)
    if beard: d.chord([x - hr, hy - hr * .4, x + hr, hy + hr * 1.3], 0, 180, fill=H)
    if hat: d.ellipse([x - hr * 2, hy - hr * 1.0, x + hr * 2, hy - hr * .5], fill=C(hat)); d.rounded_rectangle([x - hr, hy - hr * 2, x + hr, hy - hr * .7], radius=hr * .4, fill=C(hat))
    for g in (-1, 1): d.ellipse([x + g * hr * .38 - hr * .12, hy - hr * .05, x + g * hr * .38 + hr * .12, hy + hr * .18], fill=(50, 35, 30))
    d.arc([x - hr * .4, hy + hr * .2, x + hr * .4, hy + hr * .7], 20, 160, fill=(120, 50, 40), width=max(1, int(hr * .12)))


def snapshot(w, h, seed, kind='group'):
    """A soft, faded photograph of invented people."""
    r = random.Random(seed); k = 2; W, H = w * k, h * k
    bg = {'group': ('#7aa0c8', '#e8dcc0'), 'pair': ('#8a1c20', '#3a0c10'), 'office': ('#6a5040', '#2a2018'), 'fair': ('#6aa8e0', '#e0ecf0'), 'team': ('#c08040', '#402818')}[kind]
    im = grad(W, H, *bg); d = ImageDraw.Draw(im)
    if kind == 'group':
        d.rectangle([W * .1, H * .18, W * .9, H * .7], fill=(225, 215, 195)); d.polygon([(W * .05, H * .2), (W * .5, H * .04), (W * .95, H * .2)], fill=(200, 190, 170))
        for i in range(8): d.rectangle([W * (.14 + i * .1), H * .22, W * (.17 + i * .1), H * .7], fill=(245, 240, 228))
        d.rectangle([0, H * .68, W, H], fill=(90, 120, 70))
        skins = ['#e8b898', '#c89070', '#8a5a40', '#f0c8a8', '#a87050']; cols = ['#c03030', '#3050a0', '#e0b030', '#308060', '#e8e8e0', '#8040a0', '#e07030']
        person(d, W * .5, H * .78, H * .55, '#20283a', '#e0b090', '#b0b0b0', suit=True)
        for row, (yy, n, s) in enumerate(((.84, 9, .36), (.98, 8, .38))):
            for i in range(n): person(d, W * (.1 + .8 * (i + row * .5) / (n - .5)), H * yy, H * s, r.choice(cols), r.choice(skins), r.choice(['#2a1a10', '#6a4a20', '#c8a060', '#151010']), long=r.random() < .5)
    elif kind == 'pair':
        for i in range(12): d.rectangle([i * W / 12, 0, i * W / 12 + W / 30, H], fill=(90, 15, 20))
        d.rectangle([W * .72, H * .08, W * .92, H * .5], fill=(40, 50, 110))
        for i in range(6): d.rectangle([W * .72, H * (.08 + i * .07), W * .92, H * (.11 + i * .07)], fill=(200, 40, 40))
        person(d, W * .34, H * 1.35, H * 1.15, '#c8202a', '#f0c8b0', '#6a3a20', long=True)
        person(d, W * .64, H * 1.45, H * 1.1, '#1c2234', '#e0b090', '#b8b8b8', suit=True)
    elif kind == 'office':
        d.rectangle([W * .1, H * .1, W * .4, H * .5], fill=(150, 130, 90)); d.rectangle([W * .13, H * .14, W * .37, H * .46], fill=(60, 80, 70))
        person(d, W * .5, H * 1.5, H * 1.35, r.choice(['#20283a', '#3a3a3a', '#4a3a2a']), '#e0b090', '#a8a8a8', suit=True)
        if seed % 2: person(d, W * .8, H * 1.5, H * 1.3, '#5a5048', '#c89878', '#302018', suit=True)
    elif kind == 'team':
        for i in range(6): d.polygon([(W * i / 6, H), (W * (i + 1) / 6, H), (W * (.4 + i * .04), H * .5), (W * (.37 + i * .04), H * .5)], fill=(200, 150, 90) if i % 2 else (170, 120, 70))
        for i in range(4): person(d, W * (.17 + i * .22), H * 1.05, H * .8, '#e8c060', '#d8a888', r.choice(['#3a2a1a', '#8a6a40']), long=i == 1, beard=i < 2)
    elif kind == 'fair':
        cx, cy, R = W * .72, H * .32, H * .26
        d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(240, 240, 240), width=6)
        for i in range(12):
            a = i * math.pi / 6; px, py = cx + R * math.cos(a), cy + R * math.sin(a); d.line([(cx, cy), (px, py)], fill=(240, 240, 240), width=3)
            d.ellipse([px - 14, py - 10, px + 14, py + 16], fill=[(220, 50, 50), (240, 190, 40), (50, 120, 200)][i % 3])
        for i in range(8): d.polygon([(W * .02 + i * W * .05, H * .62), (W * .22, H * .42), (W * .07 + i * W * .05, H * .62)], fill=(210, 50, 50) if i % 2 else (245, 240, 230))
        d.rectangle([0, H * .62, W, H], fill=(120, 140, 70))
        person(d, W * .45, H * 1.5, H * 1.3, '#e86a20', '#f0c8a8', '#d8b060', long=True)
        d.polygon([(W * .3, H * .62), (W * .36, H * .6), (W * .62, H * .95), (W * .56, H)], fill=(250, 250, 245))
        d.ellipse([W * .5, H * .72, W * .6, H * .8], fill=(40, 80, 190))
    im = im.filter(ImageFilter.GaussianBlur(2.2 * k)).resize((w, h), Image.LANCZOS)
    a = arr(im); y, x = np.mgrid[0:h, 0:w].astype(np.float32); v = 1 - .35 * (((x / w - .5) ** 2 + (y / h - .5) ** 2) * 2)
    a = a * v[..., None]; a = a * .88 + np.array([.06, .05, .03]); return grain(img(a), .06, seed)


# ------------------------------------------------------------------ posters: 4 x 2 cells of 384 x 512
def pin_shape(d, x, y, s, fill=(245, 242, 235), band=(200, 30, 30)):
    prof = [(.08, 0), (.16, .28), (.13, .48), (.065, .68), (.085, .86), (.05, .98), (0, 1)]
    pts = [(x + a * s, y - b * s) for a, b in prof] + [(x - a * s, y - b * s) for a, b in prof[::-1]]
    d.polygon(pts, fill=fill)
    for b in (.64, .7): d.rectangle([x - .075 * s, y - (b + .03) * s, x + .075 * s, y - b * s], fill=band)


def poster(i, w=384, h=512):
    r = random.Random(i * 7 + 1)
    if i == 0:  # the bowler in his prime
        im = grad(w, h, '#1c3a48', '#d8e0e0'); d = ImageDraw.Draw(im)
        for yy in range(0, 260, 48):
            for xx in range(-20, w, 60): d.polygon([(xx + 30, yy), (xx + 60, yy + 24), (xx + 30, yy + 48), (xx, yy + 24)], outline=(150, 170, 190), width=4)
        d.rectangle([0, 380, w, h], fill=(150, 110, 70))
        person(d, 190, 470, 400, '#2a3a44', '#d8a888', '#2a2018')
        d.ellipse([90, 300, 160, 370], fill=(170, 25, 25)); d.ellipse([105, 312, 125, 330], fill=(240, 150, 140))
        for k in range(3): pin_shape(d, 290 + k * 30, 470 - k * 8, 90)
        text(d, (w / 2, 36), 'KING OF THE LANES', 'heavy', 40, (250, 250, 245), fit=w - 30)
        text(d, (w / 2, 492), '1974 OPEN CHAMPION', 'sans', 22, (250, 240, 220))
    elif i == 1:  # psychedelic gig poster
        y, x = np.mgrid[0:h, 0:w].astype(np.float32); a = np.arctan2(y - h * .5, x - w / 2); rr = np.hypot(x - w / 2, y - h * .5)
        t = np.sin(rr * .08 + 3 * np.sin(a * 5) + noise(w, h, 3, 4) * 6)
        pal = np.array([F(c) for c in ('#e8401c', '#f0a020', '#7a2a90', '#20a0a0', '#f0e040')]); im = img(pal[((t + 1) * 2.49).astype(int)]); d = ImageDraw.Draw(im)
        d.ellipse([w / 2 - 70, h / 2 - 70, w / 2 + 70, h / 2 + 70], fill=(250, 230, 120))
        text(d, (w / 2, 60), 'COSMIC', 'heavy', 84, (255, 250, 230), fit=w - 30, stroke_width=5, stroke_fill=(60, 10, 70))
        text(d, (w / 2, 130), 'GRAVY', 'heavy', 84, (255, 250, 230), fit=w - 30, stroke_width=5, stroke_fill=(60, 10, 70))
        text(d, (w / 2, 450), 'LIVE AT THE AVALANCHE', 'heavy', 30, (255, 250, 230), fit=w - 30, stroke_width=3, stroke_fill=(60, 10, 70))
        text(d, (w / 2, 485), 'AUG 12 1969', 'heavy', 26, (255, 250, 230), stroke_width=3, stroke_fill=(60, 10, 70))
    elif i == 2:  # surf sunset
        im = grad(w, h, '#3a1a5a', '#f8a040'); d = ImageDraw.Draw(im); d.ellipse([92, 170, 292, 370], fill=(255, 220, 120))
        for k in range(5): d.rectangle([80, 250 + k * 18, 300, 254 + k * 20], fill=(240, 130, 70))
        d.rectangle([0, 330, w, h], fill=(30, 60, 100))
        for k in range(40): yy = r.uniform(335, 500); xx = r.gauss(192, 50); d.line([(xx - 20, yy), (xx + 20, yy)], fill=(250, 170, 80), width=3)
        d.line([(60, 512), (80, 300), (110, 160)], fill=(20, 10, 25), width=12)
        for k in range(8): a = k * .8; d.line([(110, 160), (110 + 50 * math.cos(a), 140 + 30 * math.sin(a)), (110 + 90 * math.cos(a), 190 + 30 * math.sin(a))], fill=(20, 10, 25), width=8)
        text(d, (w / 2, 60), 'MALIBU', 'heavy', 80, (255, 235, 200), fit=w - 40); text(d, (w / 2, 470), 'SURF CLASSIC', 'sans', 30, (255, 235, 200))
    elif i == 3:  # abstract print in a frame
        im = Image.new('RGB', (w, h), (200, 90, 30)); d = ImageDraw.Draw(im)
        d.rectangle([40, 50, 344, 462], fill=(150, 30, 25)); d.ellipse([100, 120, 284, 304], fill=(230, 170, 40))
        for k in range(7): d.polygon([(60 + k * 40, 440), (80 + k * 40, 330 - (k % 3) * 30), (100 + k * 40, 440)], fill=(30, 60, 90))
        d.rectangle([170, 60, 214, 300], fill=(40, 30, 30)); im = im.filter(ImageFilter.GaussianBlur(1.5))
    elif i == 4:  # rally flyer
        im = Image.new('RGB', (w, h), (232, 222, 196)); d = ImageDraw.Draw(im)
        d.ellipse([92, 130, 292, 330], outline=(30, 30, 30), width=18); d.line([(192, 130), (192, 330)], fill=(30, 30, 30), width=18)
        d.line([(192, 230), (122, 300)], fill=(30, 30, 30), width=18); d.line([(192, 230), (262, 300)], fill=(30, 30, 30), width=18)
        text(d, (w / 2, 70), 'GIVE BOWLING', 'heavy', 56, (180, 30, 30), fit=w - 40); text(d, (w / 2, 390), 'A CHANCE', 'heavy', 70, (180, 30, 30), fit=w - 40)
        text(d, (w / 2, 460), 'TEACH-IN  *  SATURDAY NOON', 'mono', 20, (30, 30, 30), fit=w - 40)
    elif i == 5:  # western one-sheet
        im = grad(w, h, '#e8b060', '#a04020'); d = ImageDraw.Draw(im)
        d.polygon([(0, 400), (0, 300), (60, 300), (80, 250), (160, 250), (180, 320), (280, 320), (300, 280), (384, 280), (384, 400)], fill=(120, 50, 30))
        d.rectangle([0, 400, w, h], fill=(70, 30, 20)); person(d, 200, 440, 280, '#3a2418', '#c89878', '#2a1a10', hat='#2a1a10')
        text(d, (w / 2, 60), 'OUTCAST', 'serif', 70, (255, 240, 210), fit=w - 30); text(d, (w / 2, 120), 'CANYON', 'serif', 60, (255, 240, 210), fit=w - 30)
        text(d, (w / 2, 480), 'ONE RIDER LEFT ALIVE', 'serif', 24, (240, 200, 140))
    elif i == 6:  # swamp rock tour
        im = grad(w, h, '#1a2a18', '#6a7a30'); d = ImageDraw.Draw(im); d.ellipse([230, 120, 330, 220], fill=(230, 230, 180))
        for k in range(9):
            xx = r.uniform(0, w); d.line([(xx, 420), (xx + r.uniform(-20, 20), 100)], fill=(15, 20, 12), width=r.randint(6, 16))
            for j in range(6): d.line([(xx + j * 8 - 20, 150 + j * 10), (xx + j * 8 - 18, 220 + r.uniform(0, 60))], fill=(25, 35, 20), width=3)
        d.rectangle([0, 400, w, h], fill=(20, 30, 25))
        text(d, (w / 2, 60), 'BAYOU REVIVAL', 'serif', 60, (240, 210, 120), fit=w - 30); text(d, (w / 2, 450), 'ON TOUR 1970', 'serif', 40, (240, 210, 120), fit=w - 40)
    else:  # calendar / team photo
        im = Image.new('RGB', (w, h), (240, 236, 226)); d = ImageDraw.Draw(im); im.paste(snapshot(344, 230, 5, 'team'), (20, 20))
        text(d, (w / 2, 275), 'SEPTEMBER', 'sans', 30, (170, 30, 30))
        for k in range(30):
            xx, yy = 30 + (k % 7) * 47, 300 + (k // 7) * 40; d.rectangle([xx, yy, xx + 45, yy + 38], outline=(150, 150, 150)); text(d, (xx + 12, yy + 10), str(k + 1), 'reg', 13, (40, 40, 40))
            if k == 9: d.ellipse([xx, yy, xx + 45, yy + 38], outline=(200, 20, 20), width=4)
    return grain(im, .04, i, .5)


def posters():
    A = Image.new('RGB', (1536, 1024))
    for i in range(8): A.paste(poster(i), (i % 4 * 384, i // 4 * 512))
    flat('posters', A, .55)


# ------------------------------------------------------------------ awards: 4 x 4 cells of 384 x 288
def cert(i, w=384, h=288):
    r = random.Random(100 + i)
    titles = [('Certificate of Merit', 'Jeffrey Lebowski'), ('Honorary Doctorate', 'Jeffrey Lebowski'), ('Man of the Year', 'J. Lebowski'), ('Civic Leadership Award', 'Jeffrey Lebowski'),
              ('Lifetime Achievement', 'Jeffrey Lebowski'), ('Key Citizen Citation', 'Jeffrey Lebowski'), ('Philanthropist Laureate', 'J. Lebowski'), ('Chamber of Commerce', 'Jeffrey Lebowski')]
    if i < 8:
        dark = i in (2, 5, 7)
        im = Image.new('RGB', (w, h), (40, 28, 22) if dark else (238, 230, 208)); d = ImageDraw.Draw(im)
        ink = (214, 176, 90) if dark else (40, 34, 30); gold = (200, 160, 60)
        if dark: d.rectangle([18, 18, w - 18, h - 18], fill=(150, 120, 60) if i == 5 else (30, 30, 34)); ink = (40, 28, 10) if i == 5 else gold
        d.rectangle([26, 26, w - 26, h - 26], outline=ink, width=3); d.rectangle([33, 33, w - 33, h - 33], outline=ink, width=1)
        t, n = titles[i]; text(d, (w / 2, 78), t, 'ital', 30, ink, fit=w - 90); text(d, (w / 2, 112), 'is hereby presented to', 'serifr', 14, ink)
        text(d, (w / 2, 145), n, 'serif', 30, ink, fit=w - 100)
        for k in range(3): d.line([(90, 180 + k * 12), (w - 90 - r.randint(0, 40), 180 + k * 12)], fill=ink, width=2)
        d.ellipse([w / 2 - 20, 214, w / 2 + 20, 254], fill=gold if i != 5 else (120, 20, 20)); d.ellipse([w / 2 - 13, 221, w / 2 + 13, 247], outline=(140, 100, 30), width=2)
        for sx in (70, w - 140): d.line([(sx + j * 7, 236 + r.uniform(-6, 6)) for j in range(11)], fill=ink, width=2)
        return grain(im, .03, i, .3)
    if i == 8: return snapshot(w, h, 1, 'pair')
    if i == 9: return snapshot(w, h, 2, 'group')
    if i in (10, 11, 13): return snapshot(w, h, i, 'office' if i != 13 else 'group')
    if i == 12:  # newspaper front page
        im = Image.new('RGB', (w, h), (225, 218, 200)); d = ImageDraw.Draw(im); text(d, (w / 2, 30), 'The Pasadena Courier', 'serif', 30, (30, 30, 30), fit=w - 30)
        d.line([(15, 52), (w - 15, 52)], fill=(30, 30, 30), width=2); text(d, (w / 2, 78), 'LOCAL TYCOON HONORED', 'serif', 30, (20, 20, 20), fit=w - 30)
        im.paste(snapshot(150, 110, 4, 'office').convert('L').convert('RGB'), (20, 105))
        for c in range(3):
            for k in range(22): d.line([(185 + c * 62, 108 + k * 7), (240 + c * 62, 108 + k * 7)], fill=(120, 115, 105), width=2)
        for k in range(6): d.line([(20, 225 + k * 8), (170, 225 + k * 8)], fill=(120, 115, 105), width=2)
        return grain(im, .04, i, .6)
    if i == 14:  # the key to the city on velvet
        im = Image.new('RGB', (w, h), (110, 18, 28)); d = ImageDraw.Draw(im); g = (225, 185, 80)
        d.ellipse([50, 90, 140, 180], outline=g, width=14); d.ellipse([80, 120, 110, 150], outline=g, width=6); d.rectangle([135, 128, 330, 142], fill=g)
        for k in range(3): d.rectangle([270 + k * 22, 140, 284 + k * 22, 180 - (k % 2) * 14], fill=g)
        d.rectangle([110, 215, 274, 255], fill=(190, 160, 90)); text(d, (192, 235), 'KEY TO THE CITY', 'serif', 18, (40, 30, 10), fit=150)
        return grain(im, .05, i, .4)
    # medal on a ribbon
    im = Image.new('RGB', (w, h), (24, 34, 70)); d = ImageDraw.Draw(im)
    d.polygon([(130, 20), (180, 20), (210, 150), (175, 160)], fill=(170, 30, 40)); d.polygon([(254, 20), (204, 20), (174, 150), (209, 160)], fill=(230, 230, 220))
    d.ellipse([137, 140, 247, 250], fill=(220, 180, 70)); d.ellipse([150, 153, 234, 237], outline=(150, 110, 30), width=4)
    d.polygon([(192 + (34 if k % 2 == 0 else 14) * math.sin(k * math.pi / 5), 195 - (34 if k % 2 == 0 else 14) * math.cos(k * math.pi / 5)) for k in range(10)], fill=(160, 120, 40))
    return grain(im, .05, i, .3)


def awards():
    A = Image.new('RGB', (1536, 1152))
    for i in range(16): A.paste(cert(i), (i % 4 * 384, i // 4 * 288))
    flat('awards', A, .35, 'glaze')


# ------------------------------------------------------------------ abstract art: 2 x 2 cells of 512
def stroke(d, pts, w, col, r, n=14):
    for k in range(n):
        o = r.uniform(-w / 2, w / 2); c = tuple(max(0, min(255, int(v + r.uniform(-18, 18)))) for v in col)
        q = [(x + o * .7 + r.uniform(-2, 2), y + o * .7) for x, y in pts]; cut = r.randint(0, max(0, len(q) // 4))
        d.line(q[cut:len(q) - r.randint(0, max(0, len(q) // 5))], fill=c, width=max(2, int(w / n * 2.2)), joint='curve')


def curve(r, x, y, L, n=24, turn=.25):
    a = r.uniform(0, 6.28); pts = []
    for _ in range(n): pts.append((x, y)); a += r.uniform(-turn, turn); x += math.cos(a) * L / n; y += math.sin(a) * L / n
    return pts


def splatter(d, r, w, h, cols, n=300, big=10):
    for _ in range(n):
        x, y = r.uniform(0, w), r.uniform(0, h); s = r.expovariate(1 / big * 2.5) + 1; c = r.choice(cols); d.ellipse([x - s, y - s, x + s, y + s], fill=c)
        if r.random() < .15: d.line([(x, y), (x + r.uniform(-3, 3), y + r.uniform(20, 90))], fill=c, width=max(1, int(s * .6)))


def canvasart():
    S = 512; A = Image.new('RGB', (1024, 1024)); r = random.Random(8)
    # 0: red field with black loops
    im = Image.new('RGB', (S, S), (175, 28, 30)); d = ImageDraw.Draw(im)
    for _ in range(12): stroke(d, curve(r, r.uniform(0, S), r.uniform(0, S), 400), 70, (r.randint(150, 210), 30, 35), r)
    d.polygon([(200, 0), (330, 0), (280, 260), (230, 260)], fill=(150, 150, 150))
    for cx in (170, 330):
        stroke(d, [(cx + 70 * math.cos(a) * (1 + .1 * math.sin(a * 3)), 330 + 110 * math.sin(a)) for a in np.linspace(0, 6.6, 40)], 34, (18, 16, 18), r)
    stroke(d, [(200, 230), (300, 90)], 26, (18, 16, 18), r); stroke(d, [(310, 230), (220, 80)], 26, (18, 16, 18), r)
    A.paste(im, (0, 0))
    # 1: gestural on raw canvas
    im = Image.new('RGB', (S, S), (226, 218, 200)); d = ImageDraw.Draw(im)
    for c in ((30, 60, 140), (230, 170, 30), (20, 20, 20), (200, 60, 40), (60, 130, 120)):
        for _ in range(3): stroke(d, curve(r, r.uniform(80, 430), r.uniform(80, 430), 300, turn=.4), r.uniform(20, 60), c, r)
    splatter(d, r, S, S, [(20, 20, 20), (200, 60, 40)], 200); A.paste(im, (S, 0))
    # 2: colour fields
    a = np.zeros((S, S, 3), np.float32) + F('#5a1a14'); y, x = np.mgrid[0:S, 0:S].astype(np.float32); n = noise(S, S, 6, 2)
    for (y0, y1, c) in ((40, 250, '#d8601c'), (280, 470, '#e8b030')):
        m = ((x > 45 + n * 12) & (x < S - 45 - n * 12) & (y > y0 + n * 10) & (y < y1 - n * 10)).astype(np.float32); m = ndimage.gaussian_filter(m, 5)[..., None]
        a = a * (1 - m) + F(c) * (.85 + .25 * noise(S, S, 10, y0))[..., None] * m
    A.paste(img(a), (0, S))
    # 3: hard-edged geometry
    im = Image.new('RGB', (S, S), (235, 232, 225)); d = ImageDraw.Draw(im)
    d.pieslice([-150, 100, 350, 600], 270, 360, fill=(20, 20, 24)); d.rectangle([300, 60, 460, 300], fill=(30, 80, 170)); d.ellipse([330, 330, 450, 450], fill=(230, 60, 40))
    d.polygon([(60, 60), (260, 60), (60, 200)], fill=(240, 190, 30)); d.line([(0, 400), (512, 250)], fill=(20, 20, 20), width=10); A.paste(im, (S, S))
    a = arr(A); L = a.mean(-1); weave = (np.sin(np.arange(1024) * 1.6)[None, :] * np.sin(np.arange(1024) * 1.6)[:, None]).astype(np.float32)
    hgt = np.clip(.4 + .4 * ndimage.gaussian_filter(np.abs(L - ndimage.gaussian_filter(L, 6)) * 4, 1) + .08 * weave + .1 * noise(1024, 1024, 40, 1), 0, 1)
    surf('canvasart', img(a * (.95 + .05 * weave[..., None])), kind='chalk', tile=0, rough=.5, height=hgt, relief=2.5, depth=.004)


def floorart():
    """The long canvas on the loft floor, 512 x 2048."""
    w, h = 512, 2048; r = random.Random(21); im = Image.new('RGB', (w, h), (214, 206, 190)); d = ImageDraw.Draw(im)
    cols = [(150, 28, 30), (40, 60, 110), (200, 140, 40), (25, 25, 30), (60, 110, 100), (170, 80, 60), (90, 60, 50)]
    for k in range(90):
        c = r.choice(cols); x = r.gauss(w / 2, 110); y = r.uniform(0, h); L = r.uniform(150, 600)
        pts = [(x + 60 * math.sin(t * 5 + k) + r.uniform(-4, 4), y + t * L) for t in np.linspace(0, 1, 30)]
        stroke(d, pts, r.uniform(15, 70), c, r, 10)
    for _ in range(60):
        x, y, c = r.uniform(40, w - 40), r.uniform(0, h), r.choice(cols); s = r.uniform(10, 40); d.ellipse([x - s, y - s * 1.3, x + s, y + s * 1.3], fill=c)
        for _ in range(14):
            a = r.uniform(0, 6.3); l = s * r.uniform(1.2, 3.5); ex, ey = x + math.cos(a) * l, y + math.sin(a) * l * 1.5; q = r.uniform(2, 7)
            d.line([(x, y), (ex, ey)], fill=c, width=3); d.ellipse([ex - q, ey - q, ex + q, ey + q], fill=c)
    splatter(d, r, w, h, cols, 1500, 8)
    a = arr(im); L = a.mean(-1); hgt = np.clip(.3 + (1 - L) * .6, 0, 1)
    surf('floorart', im, kind='chalk', tile=0, rough=np.where(L < .8, .3, .8).astype(np.float32), height=ndimage.gaussian_filter(hgt, 1.5), relief=3, depth=.004)


# ------------------------------------------------------------------ groceries: 8 x 8 cells of 128
BRANDS = ['CRUNCH', 'OATIES', 'ZING', 'MOO', 'FRESH', 'SUDS', 'GLOW', 'POP!', 'BEANS', 'SOUP', 'CRISP', 'NUTTY', 'FIZZ', 'DAIRY', 'GOLDEN', 'SUNNY', 'MUNCH', 'FLAKES',
          'COCOA', 'ZEST', 'PURE', 'JOLLY', 'HONEY', 'RANCH', 'VALLEY', 'MEGA', 'TOASTY', 'BUBBL', 'CHEF', 'FARM', 'KRUNCH', 'LOAF']


def goods():
    c = 128; A = Image.new('RGB', (1024, 1024)); r = random.Random(3)
    pal = ['#d02828', '#f0b820', '#2060c0', '#30a050', '#f07020', '#f4f0e8', '#8030a0', '#20a8b8', '#e85a90', '#6a3a20', '#f8e040', '#18306a']
    for i in range(64):
        bg = r.choice(pal); fg = r.choice([p for p in pal if p != bg]); light = sum(C(bg)) > 520; ink = (30, 30, 40) if light else (255, 255, 250)
        im = Image.new('RGB', (c, c), C(bg)); d = ImageDraw.Draw(im); st = i % 6
        if st == 0: d.rectangle([0, 70, c, c], fill=C(fg)); d.ellipse([30, 55, 98, 115], fill=(240, 220, 170)); d.ellipse([40, 62, 88, 100], fill=(200, 140, 60))
        elif st == 1: d.polygon([(0, 90), (c, 50), (c, 90), (0, 128)], fill=C(fg)); d.ellipse([70, 80, 115, 120], fill=(255, 240, 200))
        elif st == 2: d.rectangle([0, 40, c, 90], fill=(250, 248, 240)); d.ellipse([44, 45, 84, 85], fill=C(fg)); d.rectangle([0, 0, c, 8], fill=(190, 190, 190)); d.rectangle([0, 120, c, c], fill=(190, 190, 190))
        elif st == 3:
            for k in range(12): a = k * .52; d.polygon([(64, 80), (64 + 90 * math.cos(a), 80 + 90 * math.sin(a)), (64 + 90 * math.cos(a + .25), 80 + 90 * math.sin(a + .25))], fill=C(fg))
            d.ellipse([40, 58, 88, 104], fill=(250, 250, 240))
        elif st == 4:
            for k in range(9): x, y = r.uniform(15, 110), r.uniform(60, 115); d.ellipse([x - 12, y - 9, x + 12, y + 9], fill=C(fg))
        else: d.rectangle([10, 55, 118, 115], fill=(250, 250, 245)); d.polygon([(15, 110), (50, 70), (70, 95), (90, 75), (113, 110)], fill=C(fg))
        text(d, (64, 28 if st != 2 else 25), BRANDS[i % 32], 'heavy', 30, ink, fit=112, stroke_width=2, stroke_fill=(0, 0, 0) if not light else (255, 255, 255))
        if st == 2: text(d, (64, 105), 'NET WT 12 OZ', 'sans', 11, ink)
        A.paste(im, (i % 8 * c, i // 8 * c))
    flat('goods', grain(A, .03), .4, 'glaze')


def dairy():
    """Lit shelves of a dairy case, 1024 x 512: four shelves of cartons and tubs."""
    w, h = 1024, 512; r = random.Random(11); im = Image.new('RGB', (w, h), (200, 205, 210)); d = ImageDraw.Draw(im)
    for row in range(4):
        y1 = (row + 1) * 128 - 14; x = 0
        while x < w:
            kind = r.choice(['carton', 'carton', 'jug', 'tub', 'tub', 'box']); col = C(r.choice(['#2050b0', '#c02828', '#2a8a50', '#e8a020', '#e070a0', '#7040a0', '#30a0d0']))
            n = r.randint(3, 7); name = r.choice(['MILK', 'CREAM', 'HALF', 'YOGI', 'BUTTR', 'MOO', 'FRESH'])
            for _ in range(n):
                if kind == 'carton':
                    ww = 30; d.rectangle([x, y1 - 80, x + ww - 2, y1], fill=(248, 248, 245)); d.polygon([(x, y1 - 80), (x + ww / 2, y1 - 98), (x + ww - 2, y1 - 80)], fill=(225, 225, 225))
                    d.rectangle([x, y1 - 55, x + ww - 2, y1 - 20], fill=col); text(d, (x + ww / 2, y1 - 38), name, 'sans', 10, (255, 255, 255), fit=26)
                elif kind == 'jug':
                    ww = 44; d.rounded_rectangle([x, y1 - 85, x + ww - 3, y1], 10, fill=(245, 245, 240)); d.rectangle([x + 14, y1 - 100, x + 26, y1 - 85], fill=col)
                    d.rectangle([x + 5, y1 - 55, x + ww - 8, y1 - 20], fill=col); text(d, (x + 20, y1 - 38), name, 'sans', 11, (255, 255, 255), fit=28)
                elif kind == 'tub':
                    ww = 26
                    for s in range(3): d.polygon([(x, y1 - 30 - s * 32), (x + ww - 2, y1 - 30 - s * 32), (x + ww - 5, y1 - s * 32), (x + 3, y1 - s * 32)], fill=col if s % 2 else (250, 250, 250)); d.rectangle([x, y1 - 20 - s * 32, x + ww - 3, y1 - 12 - s * 32], fill=(255, 255, 255) if s % 2 else col)
                else:
                    ww = 40
                    for s in range(4): d.rectangle([x, y1 - 24 - s * 25, x + ww - 2, y1 - s * 25], fill=col); d.rectangle([x + 6, y1 - 17 - s * 25, x + ww - 8, y1 - 8 - s * 25], fill=(250, 240, 200))
                x += ww
        d.rectangle([0, y1, w, y1 + 14], fill=(235, 235, 230))
        for t in range(0, w, 90): d.rectangle([t + 20, y1 + 2, t + 50, y1 + 12], fill=(250, 220, 60))
    a = arr(im); y = (np.arange(h) % 128) / 128.; a = a * (.75 + .25 * np.sin(y * 3.1))[:, None, None]
    extkit.surface('early', 'early_dairy', img(a), tile=0, emit=.75)


# ------------------------------------------------------------------ weaves and small surfaces
def serape():
    S = 512; r = random.Random(4); rows = []
    y = 0; a = np.zeros((S, S, 3), np.float32)
    bands = [('#b8322a', 60), ('#e8dcc0', 8), ('#2a2a30', 6), ('#e0a030', 30), ('#2a6a6a', 50), ('#e8dcc0', 8), ('#d86a2a', 40), ('#3a2a40', 70), ('#e0a030', 10), ('#5a7a3a', 40), ('#e8dcc0', 10), ('#b8322a', 40), ('#2a2a30', 8), ('#d86a2a', 60), ('#2a6a6a', 72)]
    x = np.arange(S)
    for c, n in bands:
        a[y:y + n] = F(c)
        if n >= 50:
            for k in range(n):
                t = abs(k - n / 2); m = (np.abs((x % 64) - 32) + t * 1.2) < 22; a[y + k][m] = F('#e8dcc0' if c != '#e0a030' else '#b8322a')
                m2 = (np.abs((x % 64) - 32) + t * 1.2) < 9; a[y + k][m2] = F('#e0a030')
        y += n
    yy, xx = np.mgrid[0:S, 0:S]; wv = (np.sin(yy * 1.57) * .5 + .5) * .6 + (np.sin(xx * .8 + yy) * .5 + .5) * .4
    n = noise(S, S, 32, 5, 2); a = a * (.82 + .2 * wv + .12 * n)[..., None]
    g = a.mean(-1, keepdims=True); a = (g + (a - g) * .55) * np.array([.95, .85, .75], np.float32)
    surf('serape', img(a), kind='cloth', tile=.8, rough=.95, height=(wv * .6 + n * .4).astype(np.float32), relief=1.5, depth=.004, sheen=.6)


def wallpaper():
    """Faded seventies bathroom paper."""
    S = 512; im = Image.new('RGB', (S, S), (214, 200, 170)); d = ImageDraw.Draw(im)
    for i in range(4):
        for j in range(4):
            cx, cy = i * 128 + 64 + (j % 2) * 64, j * 128 + 64
            for ox in (-S, 0, S):
                for k in range(6):
                    a = k * math.pi / 3; px, py = cx + ox + 16 * math.cos(a), cy + 16 * math.sin(a); d.ellipse([px - 10, py - 10, px + 10, py + 10], fill=(205, 140, 130))
                d.ellipse([cx + ox - 8, cy - 8, cx + ox + 8, cy + 8], fill=(190, 150, 70))
                d.ellipse([cx + ox + 14, cy + 26, cx + ox + 40, cy + 38], fill=(140, 150, 110)); d.ellipse([cx + ox - 40, cy + 26, cx + ox - 14, cy + 38], fill=(140, 150, 110))
    a = arr(im.filter(ImageFilter.GaussianBlur(1.5))); n = noise(S, S, 4, 9); a = F('#d6c8aa') * .55 + a * .45
    surf('wallpaper', img(a * (.9 + .12 * n)[..., None]), kind='plaster', tile=.7, rough=.7, height=.5 + (n - .5) * .2, relief=.8, depth=.001)


def lane():
    """Maple lane boards running along V."""
    S = 512; r = np.random.default_rng(2); n = 16; bw = S // n; a = np.zeros((S, S, 3), np.float32); h = np.ones((S, S), np.float32)
    g = noise(S, S, 8, 3); streak = ndimage.gaussian_filter(r.random((S, S)).astype(np.float32), (30, .8), mode='wrap'); streak = (streak - streak.mean()) / streak.std()
    for i in range(n):
        cut = int(r.integers(0, S)); t1, t2 = r.uniform(.9, 1.06, 2); tone = np.where(((np.arange(S) - cut) % S) < S // 2, t1, t2)
        a[:, i * bw:(i + 1) * bw] = F('#d8a868') * tone[:, None, None]; a[:, i * bw] *= .72; h[:, i * bw] = .6
    a *= (1 + .05 * streak + .1 * (g - .5))[..., None]
    surf('lane', img(a), kind='polish', tile=.8, rough=.12, height=h, relief=1, depth=.001, coat=1.0)


def marbleball():
    S = 512; y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S
    n1, n2 = noise(S, S, 3, 1, 5), noise(S, S, 4, 2, 5)
    t = np.sin((x * 2 + y + n1 * 3.5) * 6.283) * .5 + .5; u = np.sin((y * 3 - x + n2 * 4) * 6.283) * .5 + .5
    a = F('#0c0c14') * (1 - t[..., None]) + F('#2a2050') * t[..., None]; a = a + F('#6a5a90') * (np.clip(u - .75, 0, 1) * 2.5)[..., None] * t[..., None]
    surf('swirl', img(a), kind='glaze', tile=0, rough=.08, height=np.full((S, S), .5, np.float32), depth=0, coat=1.0, ao=np.ones((S, S), np.float32))


def records():
    """Spines of LPs, 512 x 128 per row, four rows."""
    S = 512; r = random.Random(6); im = Image.new('RGB', (S, S), (20, 18, 16)); d = ImageDraw.Draw(im); H = Image.new('L', (S, S), 0); dh = ImageDraw.Draw(H)
    for row in range(4):
        x = 0
        while x < S:
            w = r.choice([3, 4, 4, 5, 7]); top = row * 128 + r.randint(4, 14); c = tuple(int(v * .6 + 40) for v in (r.randint(30, 230), r.randint(30, 200), r.randint(30, 180))) if r.random() < .45 else r.choice([(230, 225, 215), (30, 30, 30), (150, 120, 90)])
            d.rectangle([x, top, x + w - 1, row * 128 + 127], fill=c); d.line([(x + w - 1, top), (x + w - 1, row * 128 + 127)], fill=tuple(v // 2 for v in c)); dh.rectangle([x, top, x + w - 2, row * 128 + 127], fill=r.randint(150, 255))
            x += w
            if r.random() < .02: x += r.randint(8, 20)
    surf('records', im, kind='chalk', tile=1.4, rough=.5, height=np.asarray(H, np.float32) / 255, relief=2, depth=.01)


def gauges():
    """Instrument cluster, glowing faintly."""
    w, h = 512, 128; im = Image.new('RGB', (w, h), (8, 8, 8)); d = ImageDraw.Draw(im)
    for cx, R in ((90, 56), (256, 60), (420, 56)):
        d.ellipse([cx - R, 64 - R, cx + R, 64 + R], fill=(14, 16, 16), outline=(120, 120, 110), width=3)
        for k in range(13):
            a = math.radians(225 - k * 22.5); d.line([(cx + R * .78 * math.cos(a), 64 - R * .78 * math.sin(a)), (cx + R * .92 * math.cos(a), 64 - R * .92 * math.sin(a))], fill=(170, 240, 200), width=3)
            if k % 3 == 0: text(d, (cx + R * .58 * math.cos(a), 64 - R * .58 * math.sin(a)), str(k * 10 if cx == 256 else k), 'sans', 13, (170, 240, 200))
        a = math.radians(225 - (5 + cx % 4) * 22.5); d.line([(cx, 64), (cx + R * .8 * math.cos(a), 64 - R * .8 * math.sin(a))], fill=(255, 90, 40), width=4); d.ellipse([cx - 6, 58, cx + 6, 70], fill=(60, 60, 60))
    extkit.surface('early', 'early_gauges', im, tile=0, emit=1.0)


def misc():
    """4 x 4 small pictures: sleeves, papers, screens, labels."""
    c = 256; A = Image.new('RGB', (1024, 1024)); r = random.Random(12)
    def cell(i, im): A.paste(im.resize((c, c)), (i % 4 * c, i // 4 * c))
    for i in range(6):  # record sleeves
        bg = C(r.choice(['#1a1a1a', '#c83a2a', '#e8c040', '#2a5a8a', '#e8e0d0', '#3a7a5a'])); im = Image.new('RGB', (c, c), bg); d = ImageDraw.Draw(im)
        fg = tuple(255 - v for v in bg)
        if i % 3 == 0: d.ellipse([58, 58, 198, 198], fill=fg); d.ellipse([108, 108, 148, 148], fill=bg)
        elif i % 3 == 1:
            for k in range(6): d.rectangle([0, 100 + k * 22, c, 110 + k * 22], fill=fg)
        else: d.polygon([(128, 60), (220, 220), (36, 220)], fill=fg)
        text(d, (128, 30), ['NIGHT DRIVE', 'LOW TIDE', 'THE VELVET FOG', 'SIDE B', 'DESERT RADIO', 'MOON UNIT 9'][i], 'heavy', 30, fg, fit=230); cell(i, im)
    im = Image.new('RGB', (c, c), (240, 238, 230)); d = ImageDraw.Draw(im)  # 6 typed page
    for k in range(22): d.line([(30, 30 + k * 9), (226 - r.randint(0, 60) * (k % 5 == 4), 30 + k * 9)], fill=(90, 90, 90), width=3)
    cell(6, im)
    im = Image.new('RGB', (c, c), (215, 210, 198)); d = ImageDraw.Draw(im)  # 7 newspaper
    text(d, (128, 26), 'DAILY HERALD', 'serif', 32, (20, 20, 20), fit=236); text(d, (128, 62), 'TALKS STALL AGAIN', 'serif', 26, (20, 20, 20), fit=236); d.rectangle([14, 84, 130, 170], fill=(110, 110, 110))
    for col in range(4):
        for k in range(28):
            if col < 2 and k < 16: continue
            d.line([(14 + col * 59, 86 + k * 6), (66 + col * 59, 86 + k * 6)], fill=(110, 110, 105), width=2)
    cell(7, im)
    im = Image.new('RGB', (c, c), (30, 30, 34)); d = ImageDraw.Draw(im)  # 8 keypad / answering machine
    for k in range(12): d.rounded_rectangle([60 + k % 3 * 48, 40 + k // 3 * 48, 98 + k % 3 * 48, 78 + k // 3 * 48], 6, fill=(190, 185, 175)); text(d, (79 + k % 3 * 48, 59 + k // 3 * 48), '123456789*0#'[k], 'sans', 22, (20, 20, 20))
    cell(8, im)
    im = Image.new('RGB', (c, c), (245, 240, 225)); d = ImageDraw.Draw(im)  # 9 takeaway carton print
    d.rectangle([0, 0, c, 40], fill=(200, 30, 30)); d.rectangle([0, 216, c, c], fill=(200, 30, 30)); text(d, (128, 110), 'DOUBLE', 'heavy', 50, (200, 30, 30)); text(d, (128, 160), 'STACK', 'heavy', 50, (230, 150, 20)); cell(9, im)
    im = Image.new('RGB', (c, c), (235, 225, 190)); d = ImageDraw.Draw(im)  # 10 liquor label
    d.rectangle([10, 10, 246, 246], outline=(120, 80, 30), width=8); text(d, (128, 80), 'OLD', 'serif', 50, (90, 40, 20)); text(d, (128, 135), 'RESERVE', 'serif', 46, (90, 40, 20), fit=210); text(d, (128, 190), 'EST. 1952', 'serif', 24, (90, 40, 20)); cell(10, im)
    im = Image.new('RGB', (c, c), (200, 40, 40)); d = ImageDraw.Draw(im)  # 11 pizza box
    im = Image.new('RGB', (c, c), (225, 205, 170)); d = ImageDraw.Draw(im); d.ellipse([38, 38, 218, 218], outline=(190, 40, 30), width=10); text(d, (128, 128), 'PIZZA', 'heavy', 54, (190, 40, 30)); cell(11, im)
    im = Image.new('RGB', (c, c), (60, 60, 64)); d = ImageDraw.Draw(im)  # 12 stereo face
    d.rectangle([20, 30, 236, 80], fill=(20, 40, 30))
    for k in range(20): d.line([(30 + k * 10, 60), (30 + k * 10, 72)], fill=(120, 230, 160), width=2)
    d.line([(120, 36), (120, 76)], fill=(255, 80, 40), width=3)
    for k in range(4): d.ellipse([24 + k * 58, 120, 64 + k * 58, 160], fill=(170, 170, 170))
    for k in range(8): d.rectangle([24 + k * 27, 190, 44 + k * 27, 220], fill=(30, 30, 30))
    cell(12, im)
    im = Image.new('RGB', (c, c), (180, 140, 95)); d = ImageDraw.Draw(im)  # 13 cork board with notes
    for _ in range(9):
        x, y = r.randint(10, 180), r.randint(10, 180); d.rectangle([x, y, x + 60, y + 60], fill=r.choice([(250, 240, 150), (245, 245, 240), (250, 190, 200), (180, 220, 240)])); d.ellipse([x + 26, y + 4, x + 34, y + 12], fill=(200, 30, 30))
        for k in range(4): d.line([(x + 8, y + 22 + k * 9), (x + 50, y + 22 + k * 9)], fill=(80, 80, 100), width=2)
    cell(13, im)
    im = Image.new('RGB', (c, c), (240, 236, 220)); d = ImageDraw.Draw(im)  # 14 clock
    d.ellipse([8, 8, 248, 248], outline=(30, 30, 30), width=10)
    for k in range(12): a = k * math.pi / 6; text(d, (128 + 92 * math.sin(a), 128 - 92 * math.cos(a)), str(k or 12), 'serif', 26, (30, 30, 30))
    d.line([(128, 128), (128, 50)], fill=(20, 20, 20), width=6); d.line([(128, 128), (180, 150)], fill=(20, 20, 20), width=8); cell(14, im)
    im = Image.new('RGB', (c, c), (225, 215, 180)); d = ImageDraw.Draw(im)  # 15 road map
    d.polygon([(0, 120), (90, 180), (130, 256), (0, 256)], fill=(150, 190, 210))
    for _ in range(14): d.line([(r.uniform(0, c), r.uniform(0, c)) for _ in range(3)], fill=r.choice([(200, 60, 50), (220, 160, 40), (120, 120, 120)]), width=r.randint(2, 5))
    cell(15, im)
    flat('misc', grain(A, .03), .5)


def rugs():
    """Two carpets from the Cleveland Museum of Art (CC0), side by side."""
    A = Image.new('RGB', (1024, 768))
    for i, (acc, box) in enumerate(RUGS):
        p = f'{SRC}/cma/{acc}.jpg'; extkit._get(f'https://openaccess-cdn.clevelandart.org/{acc}/{acc}_web.jpg', p)
        im = Image.open(p).convert('RGB'); w, h = im.size; im = im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
        A.paste(im.resize((512, 768), Image.LANCZOS), (i * 512, 0))
    a = arr(A); L = a.mean(-1); n = noise(1024, 768, 120, 2, 2)
    surf('rugs', A, kind='cloth', tile=0, rough=.95, height=np.clip(L * .6 + n * .4, 0, 1), relief=2, depth=.006, sheen=.4)


RUGS = [('1989.473', (.05, .04, .95, .95)), ('1961.393', (.08, .05, .9, .95))]


# ------------------------------------------------------------------ cut-outs: 4 x 4 cells of 256 with alpha
def leaf(d, x, y, a, L, W, col, vein=None, n=10, heart=0.):
    pts = []
    for s in (1, -1):
        for i in (range(n + 1) if s > 0 else range(n, -1, -1)):
            t = i / n; w = W * math.sin(math.pi * min(1, t * (1 - heart) + heart * .5) if heart else math.pi * t) ** .8 * (1 - t * .3)
            pts.append((x + math.cos(a) * L * t - math.sin(a) * w * s, y + math.sin(a) * L * t + math.cos(a) * w * s))
    d.polygon(pts, fill=col)
    if vein: d.line([(x, y), (x + math.cos(a) * L * .9, y + math.sin(a) * L * .9)], fill=vein, width=2)


def cutouts():
    c = 256; k = 2; S = c * k; A = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); r = random.Random(5)
    def new(): im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
    def put(i, im): A.paste(im.resize((c, c), Image.LANCZOS), (i % 4 * c, i // 4 * c))
    G = lambda v=0: (int(50 + v + r.uniform(-10, 10)), int(100 + v + r.uniform(-15, 20)), int(40 + v * .5), 255)
    im, d = new()  # 0 trailing pothos, hangs from the top
    for s in range(5):
        x = 120 + s * 68
        L = r.uniform(300, 500); pts = [(x + 22 * math.sin(t / 60 + s), t) for t in range(0, int(L), 10)]; d.line(pts, fill=(70, 90, 40, 255), width=5)
        for j, (px, py) in enumerate(pts[2::4]): leaf(d, px, py, (0.6 if j % 2 else 2.5) + r.uniform(-.3, .3), 62, 24, G(10), (150, 170, 90, 255))
    put(0, im)
    im, d = new()  # 1 fern frond, grows up from the bottom
    d.line([(256, 510), (256, 20)], fill=(70, 90, 40, 255), width=6)
    for j in range(22):
        t = j / 22; y = 480 - t * 450; L = 150 * math.sin(math.pi * (.15 + t * .85))
        for s in (-1, 1): leaf(d, 256, y, -math.pi / 2 + s * 1.15, L, 13, G(), None, 6)
    put(1, im)
    im, d = new()  # 2 broad rubber-plant leaf
    leaf(d, 256, 505, -math.pi / 2, 490, 150, (38, 78, 36, 255), (150, 170, 100, 255), 16)
    for j in range(8):
        y = 440 - j * 48
        for s in (-1, 1): d.line([(256, y), (256 + s * 90, y - 60)], fill=(70, 110, 60, 255), width=3)
    put(2, im)
    im, d = new()  # 3 spider plant blades
    for j in range(26):
        a = -math.pi / 2 + r.uniform(-1.1, 1.1); L = r.uniform(250, 480); bend = r.uniform(.5, 1.5) * (1 if a > -1.57 else -1); pts = []; x, y = 256 + r.uniform(-20, 20), 510
        for q in range(12): pts.append((x, y)); x += math.cos(a) * L / 12; y += math.sin(a) * L / 12; a += bend * .12
        d.line(pts, fill=G(20), width=14); d.line(pts, fill=(200, 210, 160, 255), width=4)
    put(3, im)
    im, d = new()  # 4 palm frond
    d.line([(256, 510), (256, 10)], fill=(110, 110, 60, 255), width=8)
    for j in range(30):
        t = j / 30; y = 470 - t * 450; L = 230 * (1 - t * .6)
        for s in (-1, 1): leaf(d, 256, y, -math.pi / 2 + s * .9, L, 9, G(15), None, 5)
    put(4, im)
    im, d = new()  # 5 leafy shrub cluster
    for j in range(70):
        a = r.uniform(0, 6.28); q = r.uniform(0, 170); leaf(d, 256 + q * math.cos(a), 256 + q * math.sin(a), a + r.uniform(-1, 1), 70, 22, G(r.uniform(-10, 30)), (110, 140, 80, 255), 6)
    put(5, im)
    im, d = new()  # 6 cracked windscreen
    cx, cy = 230, 270; W_ = (235, 240, 245, 255)
    angs = [i * 6.28 / 17 + r.uniform(-.15, .15) for i in range(17)]
    for a in angs:
        pts = [(cx, cy)]; q = 0
        while q < 330: q += 30; aa = a + r.uniform(-.08, .08); pts.append((cx + q * math.cos(aa), cy + q * math.sin(aa)))
        d.line(pts, fill=W_, width=3)
    for q in (30, 60, 100, 150, 210):
        for i in range(17):
            if r.random() < .6: a, b = angs[i], angs[(i + 1) % 17]; q2 = q * r.uniform(.9, 1.1); d.line([(cx + q * math.cos(a), cy + q * math.sin(a)), (cx + q2 * math.cos(b), cy + q2 * math.sin(b))], fill=W_, width=3)
    d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=W_); put(6, im)
    im, d = new()  # 7 paint splat (white, tinted in use)
    d.ellipse([176, 176, 336, 336], fill=(255, 255, 255, 255))
    for _ in range(40):
        a = r.uniform(0, 6.3); l = r.uniform(80, 230); s = r.uniform(5, 22); x, y = 256 + l * math.cos(a), 256 + l * math.sin(a)
        if l < 160: d.line([(256, 256), (x, y)], fill=(255, 255, 255, 255), width=int(s))
        d.ellipse([x - s, y - s, x + s, y + s], fill=(255, 255, 255, 255))
    put(7, im)
    im, d = new()  # 8 hole knocked in plaster
    pts = [(256 + q * math.cos(a), 256 + q * math.sin(a)) for a, q in ((i * .35, r.uniform(120, 200)) for i in range(18))]
    d.polygon(pts, fill=(200, 190, 170, 255)); d.polygon([(256 + (x - 256) * .75, 256 + (y - 256) * .75) for x, y in pts], fill=(45, 35, 28, 255))
    for y in (190, 250, 310): d.rectangle([150, y, 360, y + 26], fill=(120, 90, 60, 255))
    for _ in range(8): a = r.uniform(0, 6.3); d.line([(256 + 150 * math.cos(a), 256 + 150 * math.sin(a)), (256 + 250 * math.cos(a + .1), 256 + 250 * math.sin(a + .1))], fill=(70, 60, 50, 255), width=4)
    put(8, im)
    im, d = new()  # 9 tumbleweed tangle
    for _ in range(90):
        a = r.uniform(0, 6.3); q = r.uniform(20, 200); x, y = 256 + q * math.cos(a) * .8, 256 + q * math.sin(a) * .8; pts = [(x, y)]; b = r.uniform(0, 6.3)
        for _ in range(8): b += r.uniform(-.8, .8); x = min(500, max(12, x + 22 * math.cos(b))); y = min(500, max(12, y + 22 * math.sin(b))); pts.append((x, y))
        v = r.randint(-25, 25); d.line(pts, fill=(150 + v, 120 + v, 80 + v, 255), width=r.randint(4, 8))
    put(9, im)
    im, d = new()  # 10 wrought iron grille
    K_ = (25, 25, 25, 255); d.rectangle([8, 8, 504, 504], outline=K_, width=16)
    for i in range(1, 6): d.line([(i * 85, 8), (i * 85, 504)], fill=K_, width=10)
    for i in range(6):
        for y in (130, 380): d.arc([i * 85 + 10, y - 40, i * 85 + 75, y + 40], 0, 300, fill=K_, width=8)
    d.line([(8, 256), (504, 256)], fill=K_, width=10); put(10, im)
    im, d = new()  # 11 wire mesh / speaker grille
    for i in range(0, 512, 32): d.line([(i, 0), (i + 512, 512)], fill=(150, 150, 150, 255), width=5); d.line([(i - 512, 0), (i, 512)], fill=(150, 150, 150, 255), width=5); d.line([(i, 0), (i - 512, 512)], fill=(150, 150, 150, 255), width=5); d.line([(i + 512, 0), (i, 512)], fill=(150, 150, 150, 255), width=5)
    put(11, im)
    im, d = new()  # 12 flowers in a bunch
    for _ in range(16):
        x, y = r.uniform(90, 420), r.uniform(60, 260); d.line([(256, 510), (x, y)], fill=(60, 100, 40, 255), width=7)
    for _ in range(10): leaf(d, 256 + r.uniform(-60, 60), r.uniform(280, 400), r.uniform(-3, 0), 110, 26, G())
    for _ in range(22):
        x, y = r.uniform(80, 430), r.uniform(60, 270); col = r.choice([(250, 250, 245, 255), (245, 235, 220, 255), (250, 220, 225, 255)])
        for q in range(6): a = q * 1.047; d.ellipse([x + 20 * math.cos(a) - 16, y + 20 * math.sin(a) - 16, x + 20 * math.cos(a) + 16, y + 20 * math.sin(a) + 16], fill=col)
        d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=(230, 180, 50, 255))
    put(12, im)
    im, d = new()  # 13 fringe / macrame
    for i in range(8, 512, 16): d.line([(i, 0), (i + r.uniform(-6, 6), r.uniform(380, 500))], fill=(235, 225, 200, 255), width=9)
    d.rectangle([0, 0, 512, 40], fill=(235, 225, 200, 255)); put(13, im)
    im, d = new()  # 14 dry grass tuft
    for _ in range(60):
        a = -math.pi / 2 + r.uniform(-.8, .8); L = r.uniform(200, 480); x0 = 256 + r.uniform(-50, 50); v = r.randint(-30, 30)
        d.line([(x0, 510), (x0 + math.cos(a) * L * .5, 510 + math.sin(a) * L * .6), (x0 + math.cos(a) * L, 510 + math.sin(a) * L * .9)], fill=(170 + v, 145 + v, 95 + v, 255), width=7)
    put(14, im)
    im, d = new()  # 15 solid
    d.rectangle([0, 0, 512, 512], fill=(255, 255, 255, 255)); put(15, im)
    a = np.asarray(A, np.float32) / 255; al = a[..., 3]
    # bleed colour into the clear texels so that edges do not darken
    idx = ndimage.distance_transform_edt(al < .5, return_distances=False, return_indices=True); rgb = a[..., :3][idx[0], idx[1]]
    out = np.dstack([rgb, al]); Image.fromarray((out * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/early_cut.webp', 'WEBP', quality=88, method=5, exact=True)
    e = extkit.load('early'); e['surf']['early_cut'] = dict(tex='x/early_cut', tile=0, kind='soft', depth=0, bump=1, metal=0, avg=[.3, .3, .3], mask=1, unlit=1); extkit.save('early', e)


def looking():
    """What a small mirror seems to hold: a soft, dim room."""
    S = 256; y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S; n = noise(S, S, 3, 7, 3)
    a = F('#8a8478') * (.55 + .5 * (1 - y))[..., None] * (.8 + .4 * n)[..., None]
    a = a + F('#fff0d8') * (np.exp(-(((x - .7) / .12) ** 2 + ((y - .35) / .2) ** 2)) * .5)[..., None]
    a = a * (1 - .35 * ((y > .68) * 1.))[..., None]; a = ndimage.gaussian_filter(a, (6, 6, 0))
    extkit.surface('early', 'early_mirror', img(a), tile=0, emit=.45)


def scans():
    extkit.haven('early', 'early_bamboo', 'bamboo_wall', kind='wood', tile=1.0, depth=.015, rough=.5)
    extkit.haven('early', 'early_mosaic', 'rounded_square_tiled_wall', kind='glaze', tile=.8, depth=.004, sat=.3, gain=1.25, rough=.25, coat=.4)
    extkit.haven('early', 'early_limestone', 'white_sandstone_blocks_02', kind='stone', tile=3, depth=.02, sat=.6, gain=1.1, clip=1)
    extkit.haven('early', 'early_corrugated', 'corrugated_iron_02', kind='metal', tile=2, depth=.03, rough=.5, clip=1)
    extkit.haven('early', 'early_damask', 'quatrefoil_jacquard_fabric', kind='cloth', tile=.8, depth=.003, rough=.8, sheen=.6)
    extkit.haven('early', 'early_terry', 'terry_cloth', kind='cloth', tile=.4, depth=.004, sat=0, gain=1.6, rough=.95, sheen=.6)


def photos():
    """Loose pictures shown beside the Dude's remarks."""
    d = f'{GAME}/assets/x/early'; os.makedirs(d, exist_ok=True)
    snapshot(360, 480, 3, 'fair').save(f'{d}/fair.webp', quality=85)
    w, h = 640, 400; im = grad(w, h, '#b8bcc0', '#e4e6e8'); dr = ImageDraw.Draw(im)
    dr.rectangle([0, 250, w, h], fill=(232, 234, 236)); dr.line([(0, 250), (w, 250)], fill=(150, 150, 155), width=2)
    dr.rectangle([150, 190, 260, 262], fill=(120, 110, 105)); dr.polygon([(140, 192), (205, 150), (270, 192)], fill=(240, 240, 242)); dr.rectangle([170, 215, 190, 240], fill=(50, 50, 55)); dr.rectangle([215, 220, 235, 262], fill=(70, 50, 45))
    dr.rectangle([360, 200, 470, 258], fill=(110, 60, 55)); dr.chord([360, 165, 470, 235], 180, 360, fill=(235, 235, 238)); dr.rectangle([490, 150, 520, 258], fill=(140, 140, 140)); dr.pieslice([490, 135, 520, 165], 180, 360, fill=(120, 120, 125))
    for x in (80, 300, 580):
        dr.line([(x, 258), (x, 180)], fill=(70, 65, 60), width=4)
        for s in (-1, 1): dr.line([(x, 215), (x + s * 22, 185)], fill=(70, 65, 60), width=2); dr.line([(x, 200), (x + s * 14, 170)], fill=(70, 65, 60), width=2)
    for i in range(12): dr.line([(20 + i * 55, 300 + i * 3), (20 + i * 55, 280 + i * 3)], fill=(90, 80, 75), width=3)
    dr.line([(20, 288), (625, 321)], fill=(110, 100, 95), width=1)
    grain(im.filter(ImageFilter.GaussianBlur(1.3)), .05, 4, .3).save(f'{d}/farm.webp', quality=85)


def glowwin():
    """A great factory window lit from behind: warm panes in a dark grid, 512 x 512."""
    S = 512; y, x = np.mgrid[0:S, 0:S].astype(np.float32); r = np.random.default_rng(4)
    nx, ny = 8, 10; cw, ch = S / nx, S / ny; i, j = (x // cw).astype(int), (y // ch).astype(int)
    tone = r.uniform(.7, 1.05, (ny, nx)).astype(np.float32)[j, i]; n = noise(S, S, 6, 9)
    a = F('#f0d8a8') * (tone * (.8 + .35 * n) * (.75 + .35 * (1 - y / S)))[..., None]
    fx, fy = x % cw, y % ch; bar = ((fx < 3) | (fy < 3) | ((i % 4 == 0) & (fx < 7)) | ((j % 5 == 0) & (fy < 6)))
    a[bar] = F('#1a1612'); extkit.surface('early', 'early_glowwin', img(a), tile=0, emit=1.1)


def shop():
    """4 x 4 cells for the supermarket and the road: carton fronts, price cards, magazines, notices."""
    c = 256; A = Image.new('RGB', (1024, 1024)); r = random.Random(31)
    def cell(i, im): A.paste(im.resize((c, c), Image.LANCZOS), (i % 4 * c, i // 4 * c))
    for i, (bg, fg, a, b) in enumerate((('#c8282a', '#fff4e0', 'HALF', '& HALF'), ('#3a8ad8', '#ffffff', 'NON', 'FAT'), ('#d8a020', '#4a2a10', 'FARM', 'CREAM'), ('#6a3a20', '#f0d8b0', 'CHOC', 'MILK'))):
        im = Image.new('RGB', (200, 400), (246, 244, 236)); d = ImageDraw.Draw(im)
        d.rectangle([0, 0, 200, 70], fill=C(bg)); text(d, (100, 36), 'MEADOW', 'ital', 34, C(fg), fit=180)
        d.rectangle([0, 120, 200, 290], fill=C(bg)); text(d, (100, 170), a, 'heavy', 62, C(fg), fit=180); text(d, (100, 240), b, 'heavy', 62, C(fg), fit=180)
        d.ellipse([60, 80, 140, 112], fill=C(bg)); text(d, (100, 330), 'ONE PINT', 'sans', 26, (60, 60, 60)); d.rectangle([0, 370, 200, 400], fill=C(bg))
        cell(i, im)
    for i, (bg, fg, a, b) in enumerate((('#f8e040', '#c81818', 'SALE', '99¢'), ('#ffffff', '#c81818', 'SPECIAL', '2/$3'), ('#f07020', '#ffffff', 'SAVE', '$1.49'), ('#f8e040', '#1a1a1a', 'DEAL', '69¢'))):
        im = Image.new('RGB', (c, c), C(bg)); d = ImageDraw.Draw(im); d.rectangle([8, 8, c - 8, c - 8], outline=C(fg), width=6)
        text(d, (128, 70), a, 'heavy', 60, C(fg), fit=210); text(d, (128, 165), b, 'heavy', 96, C(fg), fit=215); cell(4 + i, im)
    for i, (bg, fg, a) in enumerate((('#e8e0d0', '#c01818', 'WEEKLY'), ('#20407a', '#f0c020', 'STARS!'), ('#e85a90', '#ffffff', 'GLAM'), ('#2a6a40', '#f8f0d0', 'BOWL'))):
        im = Image.new('RGB', (200, 260), C(bg)); d = ImageDraw.Draw(im)
        person(d, 110, 330, 280, r.choice(['#3a5a8a', '#c8a040', '#8a2a2a']), hair=r.choice(['#3a2a1a', '#c8a060']), long=i % 2 == 0)
        text(d, (100, 34), a, 'heavy', 50, C(fg), fit=185, stroke_width=2, stroke_fill=(0, 0, 0))
        for k in range(3): d.rectangle([12, 110 + k * 26, 70 - k * 8, 124 + k * 26], fill=C(fg))
        cell(8 + i, im)
    im = Image.new('RGB', (c, c), (20, 20, 20)); d = ImageDraw.Draw(im)  # 12 register display
    text(d, (128, 70), '0.69', 'mono', 90, (90, 255, 160))
    for k in range(20): d.rounded_rectangle([20 + k % 5 * 45, 140 + k // 5 * 28, 55 + k % 5 * 45, 162 + k // 5 * 28], 4, fill=(200, 200, 190) if k % 5 < 4 else (220, 80, 60))
    cell(12, im)
    im = Image.new('RGB', (c, c), (150, 30, 24)); d = ImageDraw.Draw(im)  # 13 jerky
    d.polygon([(0, 90), (128, 60), (256, 90), (256, 256), (0, 256)], fill=(90, 40, 20)); text(d, (128, 40), 'RANCH', 'heavy', 50, (250, 220, 150))
    text(d, (128, 140), 'JERKY', 'heavy', 70, (250, 220, 150), fit=230); text(d, (128, 210), 'BEEF', 'serif', 40, (240, 180, 80)); cell(13, im)
    im = Image.new('RGB', (c, c), (240, 190, 20)); d = ImageDraw.Draw(im)  # 14 warning
    d.rectangle([10, 10, 246, 246], outline=(20, 20, 20), width=8); text(d, (128, 90), 'NARROW', 'heavy', 50, (20, 20, 20), fit=210); text(d, (128, 160), 'BRIDGE', 'heavy', 50, (20, 20, 20), fit=210); cell(14, im)
    im = Image.new('RGB', (c, c), (240, 240, 235)); d = ImageDraw.Draw(im)  # 15 notice
    text(d, (128, 50), 'CHECKS', 'heavy', 50, (180, 20, 20), fit=220); text(d, (128, 110), 'WELCOME', 'heavy', 46, (30, 30, 30), fit=220)
    for k in range(5): d.rectangle([40, 150 + k * 18, 216 - (k % 2) * 40, 158 + k * 18], fill=(90, 90, 90))
    cell(15, im)
    flat('shop', grain(A, .03), .45, 'glaze')


def shelves():
    """Packed grocery shelving for the far aisles, 1024 x 512: four shelves."""
    w, h = 1024, 512; r = random.Random(8); im = Image.new('RGB', (w, h), (40, 38, 36)); d = ImageDraw.Draw(im)
    pal = ['#c02828', '#e0a820', '#2050a8', '#2a8a48', '#e06820', '#e8e4d8', '#70308a', '#2098a8', '#d85a88', '#6a3a20', '#e8d040', '#18306a']
    for row in range(4):
        y1 = (row + 1) * 128 - 12; x = 0
        while x < w:
            col, col2 = C(r.choice(pal)), C(r.choice(pal)); ww = r.choice([22, 28, 36, 48]); hh = r.randint(60, 108) if ww > 30 else r.randint(40, 52)
            for _ in range(r.randint(3, 8)):
                for s in range(1 if hh > 60 else 2):
                    yb = y1 - s * (hh + 2); d.rectangle([x, yb - hh, x + ww - 2, yb], fill=col); d.rectangle([x + 3, yb - hh * .7, x + ww - 5, yb - hh * .4], fill=col2)
                    d.rectangle([x + 5, yb - hh * .9, x + ww - 7, yb - hh * .8], fill=(250, 250, 245)); d.line([(x + ww - 2, yb - hh), (x + ww - 2, yb)], fill=(20, 20, 20), width=2)
                x += ww
        d.rectangle([0, y1, w, y1 + 12], fill=(220, 218, 210))
        for t in range(0, w, 70): d.rectangle([t + 10, y1 + 2, t + 34, y1 + 10], fill=(250, 220, 60))
    a = arr(im); y = (np.arange(h) % 128) / 128.; a = a * (.6 + .4 * np.clip(y * 2.5, 0, 1))[:, None, None]
    flat('shelves', img(a), .5, 'glaze')


JOBS = dict(shop=shop, shelves=shelves, glowwin=glowwin, posters=posters, awards=awards, canvasart=canvasart, floorart=floorart, goods=goods, dairy=dairy, serape=serape, wallpaper=wallpaper, lane=lane,
            swirl=marbleball, records=records, gauges=gauges, misc=misc, rugs=rugs, cut=cutouts, mirror=looking, scans=scans, photos=photos)
if __name__ == '__main__':
    for k, f in JOBS.items():
        if len(sys.argv) < 2 or k in sys.argv[1:]: f(); print(k, flush=True)
