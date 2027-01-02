"""Textures for Radar Peak, the rooms of Red Coast Base and the flights through space.
Run: $PY tests/three-body-problem/art/redcoast_tex.py [land atlas ...]
Ground layers are CC0 Poly Haven scans. Everything else is drawn here."""
import json, math, os, sys, random
from urllib import request
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/three-body-problem')
OUT = os.environ.get('AM_OUT', GAME + '/assets') + '/redcoast'
SRC = os.environ.get('RC_SRC', '/tmp/am/rc')
os.makedirs(OUT, exist_ok=True); os.makedirs(SRC, exist_ok=True)


def get(url, path):
    if not os.path.exists(path):
        open(path, 'wb').write(request.urlopen(request.Request(url, headers={'User-Agent': 'labs-three-body-problem/1.0'}), timeout=120).read())
    return path


def save(a, name, q=80):
    if not isinstance(a, Image.Image): a = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    a.save(f'{OUT}/{name}.webp', quality=q, method=5)


def img(path, size): return np.asarray(Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)).astype(np.float32) / 255


def fbm(S, seed, beta=2.4, lo=2, W=None):
    W = W or S; rng = np.random.default_rng(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(S) * S, np.fft.fftfreq(W) * S, indexing='ij'); r = np.hypot(fx, fy); r[0, 0] = 1
    amp = 1 / r ** (beta / 2 + .4); amp[r < lo] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, W))) * amp).real
    return ((z - z.mean()) / z.std()).astype(np.float32)


def cells(S, n, seed, W=None):
    from scipy.spatial import cKDTree
    W = W or S; rng = np.random.default_rng(seed); p = rng.random((n, 2)) * [W, S]
    t = cKDTree(p, boxsize=[W, S]); y, x = np.mgrid[0:S, 0:W]
    d, i = t.query(np.stack([x.ravel(), y.ravel()], 1).astype(float), 2)
    k = math.sqrt(S * W / n)
    return (d[:, 0] / k).reshape(S, W).astype(np.float32), ((d[:, 1] - d[:, 0]) / k).reshape(S, W).astype(np.float32), i[:, 0].reshape(S, W)


def nrm(h, k=1.0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, -gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=-1, keepdims=True)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- ground
LAND = {'crag': ('rock_face_04', .75, .42), 'soil': ('brown_mud_rocks_01', .35, .34), 'turf': ('aerial_grass_rock', .25, .36), 'snow': ('snow_02', .6, .82)}


def land():
    for name, (pid, desat, gain) in LAND.items():
        files = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json')))
        def fetch(*keys):
            for k in keys:
                if k in files:
                    f = files[k]['1k']; f = f.get('jpg') or f.get('png'); return get(f['url'], f'{SRC}/{pid}_{k}' + os.path.splitext(f['url'])[1])
        c = img(fetch('Diffuse'), 1024); l = c @ np.float32([.3, .59, .11])
        c = (c * (1 - desat) + l[..., None] * desat) * (gain / l.mean())
        m = c.mean((0, 1)); c = m + (c - m) * (1.25 if name == 'crag' else 1.0)
        save(c, name, 78)
        n = img(fetch('nor_gl'), 512); h = img(fetch('Displacement', 'disp'), 512)[..., 0]
        h = (h - np.percentile(h, 2)) / (np.percentile(h, 98) - np.percentile(h, 2))
        # x right, y down the image, height in blue
        save(np.dstack([n[..., 0], 1 - n[..., 1], np.clip(h, 0, 1)]), name + '_n', 80)
    # cloud deck: R billows, G broad masses, B fine wisps
    S = 1024
    w1, _, _ = cells(S, 40, 1); w2, _, _ = cells(S, 160, 2); w3, _, _ = cells(S, 700, 3); w4, _, _ = cells(S, 2600, 4)
    dome = lambda w: np.sqrt(np.clip(1 - (w / .95) ** 2, 0, 1))
    b = dome(w1) * .5 + dome(w2) * .28 + dome(w3) * .15 + dome(w4) * .07
    b = cv2.GaussianBlur(np.tile(b, (3, 3)), (0, 0), 2.5)[S:2 * S, S:2 * S]
    broad = fbm(S, 5, 3.2, 2)
    b = b * .75 + fbm(S, 6, 2.6, 4) * .08
    b = (b - b.min()) / (b.max() - b.min())
    save(np.dstack([b, np.clip(broad * .2 + .5, 0, 1), np.clip(fbm(S, 7, 2.2, 8) * .2 + .5, 0, 1)]), 'deck', 88)


# ---------------------------------------------------------------- signs, boards and papers
FONTS = {'hei': ('notosc.otf', 'https://github.com/notofonts/noto-cjk/raw/main/Sans/SubsetOTF/SC/NotoSansSC-Black.otf'),
         'song': ('notoserif.otf', 'https://github.com/notofonts/noto-cjk/raw/main/Serif/SubsetOTF/SC/NotoSerifSC-Bold.otf'),
         'brush': ('brush.ttf', 'https://github.com/google/fonts/raw/main/ofl/mashanzheng/MaShanZheng-Regular.ttf')}
LATIN = {'sans': 'LiberationSans-Bold', 'mono': 'LiberationMono-Bold', 'serif': 'LiberationSerif-Bold', 'reg': 'LiberationSans-Regular', 'type': 'LiberationMono-Regular'}
_fc = {}


def font(k, s):
    if (k, s) not in _fc:
        p = get(FONTS[k][1], f'{SRC}/{FONTS[k][0]}') if k in FONTS else '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf' if k == 'math' else f'/usr/share/fonts/truetype/liberation/{LATIN[k]}.ttf'
        _fc[k, s] = ImageFont.truetype(p, int(s))
    return _fc[k, s]


def text(d, xy, t, k, s, fill, anchor='mm', maxw=None, spacing=0):
    f = font(k, s)
    if maxw:
        w = d.textlength(t, font=f) + spacing * (len(t) - 1)
        if w > maxw: s = s * maxw / w; spacing *= maxw / w; f = font(k, s)
    if spacing:
        ws = [d.textlength(ch, font=f) for ch in t]; x = xy[0] - (sum(ws) + spacing * (len(t) - 1)) / 2
        for ch, w in zip(t, ws): d.text((x, xy[1]), ch, font=f, fill=fill, anchor='lm'); x += w + spacing
    else: d.text(xy, t, font=f, fill=fill, anchor=anchor)


def star(d, cx, cy, r, fill):
    d.polygon([(cx + math.sin(i * math.pi / 5) * (r if i % 2 == 0 else r * .4), cy - math.cos(i * math.pi / 5) * (r if i % 2 == 0 else r * .4)) for i in range(10)], fill=fill)


def age(im, amt=.12, seed=0, edge=.25, warm=0.):
    """Uneven fading, grain and darkened edges."""
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255; H, W = a.shape[:2]
    n = cv2.resize(fbm(256, seed + 100, 2.4, 2), (W, H)); g = np.random.default_rng(seed).standard_normal((H, W)).astype(np.float32)
    y, x = np.mgrid[0:H, 0:W]; e = np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y)) / (min(W, H) * .12)
    k = 1 - amt * (.5 + .5 * np.tanh(n)) - .025 * g
    k = k * (1 - edge * (1 - np.clip(e + n * .3, 0, 1)))
    a = a * k[..., None]
    if warm: a = a * np.float32([1, 1 - warm * .3, 1 - warm])
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


class Atlas:
    def __init__(self, name, S=2048): self.name, self.S, self.im, self.cells, self.x, self.y, self.row = name, S, Image.new('RGB', (S, S), (40, 40, 40)), {}, 0, 0, 0

    def add(self, key, im):
        w, h = im.size
        if self.x + w > self.S: self.x, self.y, self.row = 0, self.y + self.row, 0
        assert self.y + h <= self.S, key
        self.im.paste(im.convert('RGB'), (self.x, self.y)); self.cells[key] = [self.x, self.y, w, h]; self.x += w; self.row = max(self.row, h)

    def save(self, q=82):
        save(self.im, self.name, q)
        p = f'{GAME}/js/world/redcoast_atlas.js'
        data = json.loads(open(p).read().split('= ', 1)[1].rstrip(';\n')) if os.path.exists(p) else {}
        data[self.name] = {'size': self.S, 'cells': self.cells}
        open(p, 'w').write('// Generated by tests/three-body-problem/art/redcoast_tex.py: where each picture sits in its atlas.\nexport const ATLAS = ' + json.dumps(data, separators=(',', ':')) + ';\n')


def canvas(w, h, bg): im = Image.new('RGB', (w, h), bg); return im, ImageDraw.Draw(im)


RED, CREAM, GOLD, INK = (150, 24, 18), (232, 220, 190), (226, 178, 60), (30, 28, 26)


def banner(t, w=1024, h=128, bg=RED, fg=GOLD, k='hei', seed=0, sub=None):
    im, d = canvas(w, h, bg)
    d.rectangle([6, 6, w - 7, h - 7], outline=fg, width=3)
    if sub:
        text(d, (w / 2, h * .42), t, k, h * .56, fg, maxw=w * .9, spacing=h * .18); text(d, (w / 2, h * .8), sub, 'sans', h * .15, fg, maxw=w * .8, spacing=4)
    else: text(d, (w / 2, h * .5), t, k, h * .66, fg, maxw=w * .92, spacing=h * .25)
    return age(im, .14, seed, .2)


def plaque(t, sub, w=512, h=128, bg=(225, 220, 205), fg=RED, seed=0):
    im, d = canvas(w, h, bg); d.rectangle([5, 5, w - 6, h - 6], outline=fg, width=4)
    text(d, (w / 2, h * .42), t, 'song', h * .5, fg, maxw=w * .88, spacing=8); text(d, (w / 2, h * .8), sub, 'sans', h * .15, fg, maxw=w * .85, spacing=2)
    for x in (16, w - 16):
        for y in (16, h - 16): d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(90, 90, 90))
    return age(im, .12, seed, .2)


def lines(d, R, x, y, w, h, col, gap=9, th=3):
    for yy in range(int(y), int(y + h), gap):
        xx = x + (12 if R.random() < .2 else 0); end = x + w * (R.uniform(.3, .7) if R.random() < .15 else 1)
        while xx < end:
            l = R.uniform(8, 34); d.rectangle([xx, yy, min(end, xx + l), yy + th], fill=col); xx += l + 5


def meter(d, cx, cy, r, R, label='kV'):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(20, 20, 20)); r2 = r * .86
    d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], fill=(228, 222, 200))
    for i in range(31):
        a = math.radians(-225 + i * 9); l = .72 if i % 5 == 0 else .8
        d.line([cx + math.cos(a) * r2 * l, cy + math.sin(a) * r2 * l, cx + math.cos(a) * r2 * .92, cy + math.sin(a) * r2 * .92], fill=RED if i > 24 else INK, width=3 if i % 5 == 0 else 1)
    text(d, (cx, cy + r * .42), label, 'sans', r * .3, INK)
    a = math.radians(R.uniform(-200, 20)); d.line([cx, cy, cx + math.cos(a) * r2 * .85, cy + math.sin(a) * r2 * .85], fill=(10, 10, 10), width=max(2, int(r / 14)))
    d.ellipse([cx - r * .1, cy - r * .1, cx + r * .1, cy + r * .1], fill=INK)


def sqmeter(d, x, y, w, h, R, label='mA'):
    d.rectangle([x, y, x + w, y + h], fill=(22, 22, 22)); d.rectangle([x + 5, y + 5, x + w - 5, y + h * .72], fill=(230, 224, 204))
    cx, cy, r = x + w / 2, y + h * .85, h * .68
    d.arc([cx - r, cy - r, cx + r, cy + r], 225, 315, fill=INK, width=2); d.arc([cx - r, cy - r, cx + r, cy + r], 298, 315, fill=RED, width=5)
    for i in range(11):
        a = math.radians(225 + i * 9); d.line([cx + math.cos(a) * r, cy + math.sin(a) * r, cx + math.cos(a) * (r - 7), cy + math.sin(a) * (r - 7)], fill=INK, width=2)
    a = math.radians(R.uniform(235, 305)); d.line([cx, y + h * .72, cx + math.cos(a) * r, cy + math.sin(a) * r], fill=INK, width=2)
    text(d, (cx, y + h * .55), label, 'sans', h * .16, INK)


def knob(d, cx, cy, r, R):
    for i in range(11):
        a = math.radians(135 + i * 27); d.line([cx + math.cos(a) * r * 1.15, cy + math.sin(a) * r * 1.15, cx + math.cos(a) * r * 1.35, cy + math.sin(a) * r * 1.35], fill=(220, 220, 210), width=2)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(18, 18, 18)); d.ellipse([cx - r * .75, cy - r * .75, cx + r * .75, cy + r * .75], fill=(48, 48, 48))
    a = R.uniform(2.4, 7); d.line([cx, cy, cx + math.cos(a) * r * .9, cy + math.sin(a) * r * .9], fill=(240, 240, 230), width=3)


def panel(seed, kind, w=512, h=256):
    R = random.Random(seed); bg = [(92, 108, 100), (70, 78, 84), (150, 146, 128), (58, 70, 66)][kind % 4]
    im, d = canvas(w, h, bg); fg = INK if kind % 4 == 2 else (225, 225, 215)
    d.rectangle([0, 0, w - 1, h - 1], outline=(25, 25, 25), width=4)
    for x in (14, w - 14):
        for y in (14, h - 14): d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(150, 150, 150)); d.line([x - 4, y, x + 4, y], fill=INK, width=2)
    if kind == 0:
        for i in range(4): sqmeter(d, 34 + i * 114, 26, 100, 86, R, ['kV', 'mA', 'A', 'MW'][i])
        for i in range(8):
            x = 50 + i * 59; d.rectangle([x - 22, 130, x + 22, 144], fill=(20, 20, 20)); d.rectangle([x - 16, 135, x + R.randint(0, 16), 139], fill=(220, 220, 210))
            d.rectangle([x - 12, 160, x + 12, 210], fill=(30, 30, 30)); yy = 172 if R.random() < .6 else 198; d.ellipse([x - 8, yy - 8, x + 8, yy + 8], fill=(200, 200, 195))
    elif kind == 1:
        d.rectangle([30, 30, 330, 110], fill=(15, 15, 12))
        for i in range(60): d.line([40 + i * 4.8, 80, 40 + i * 4.8, 80 - (22 if i % 10 == 0 else 14 if i % 5 == 0 else 8)], fill=(230, 200, 120), width=2)
        for i in range(6): text(d, (44 + i * 48, 44), str(i * 3 + 9), 'mono', 16, (230, 200, 120))
        d.line([190, 34, 190, 106], fill=(230, 40, 20), width=3); text(d, (180, 96), 'MHz  x1000', 'mono', 13, (230, 200, 120))
        meter(d, 410, 80, 56, R, 'S')
        for i in range(5): knob(d, 70 + i * 92, 180, 22, R); d.rectangle([50 + i * 92, 222, 90 + i * 92, 234], fill=(15, 15, 15)); d.rectangle([56 + i * 92, 227, 84 + i * 92, 229], fill=fg)
    elif kind == 2:
        for j in range(4):
            for i in range(12):
                x, y = 44 + i * 38.5, 44 + j * 52; d.ellipse([x - 13, y - 13, x + 13, y + 13], fill=(170, 170, 165)); d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=(10, 10, 10))
                d.rectangle([x - 12, y + 16, x + 12, y + 20], fill=fg)
    elif kind == 3:
        for i in range(3): meter(d, 96 + i * 160, 92, 66, R, ['kW', 'kV', '°C'][i])
        for i in range(6): knob(d, 66 + i * 76, 205, 16, R)
    elif kind == 4:
        for j in range(3):
            for i in range(16):
                x, y = 46 + i * 28, 50 + j * 62; d.rectangle([x - 10, y - 14, x + 10, y + 14], fill=(25, 25, 25)); up = R.random() < .5
                d.rectangle([x - 5, y - 12 if up else y, x + 5, y if up else y + 12], fill=(210, 205, 190) if i % 4 else (190, 40, 30))
                d.rectangle([x - 9, y + 20, x + 9, y + 23], fill=fg)
    elif kind == 5:
        d.rectangle([30, 30, 250, 226], fill=(20, 20, 20))
        for i in range(14): d.rectangle([44, 44 + i * 12.5, 236, 50 + i * 12.5], fill=(70, 78, 84))
        sqmeter(d, 280, 30, 200, 110, R, 'dB')
        for i in range(3): knob(d, 310 + i * 70, 195, 18, R)
    elif kind == 6:
        for j in range(2):
            for i in range(6):
                x, y = 36 + i * 74, 30 + j * 104; d.rectangle([x, y, x + 66, y + 94], outline=INK, width=2); d.rectangle([x + 8, y + 8, x + 58, y + 22], fill=(30, 30, 30))
                text(d, (x + 33, y + 15), f'{j * 6 + i + 1:02d}', 'mono', 13, (230, 230, 220)); knob(d, x + 33, y + 60, 14, R)
    else:
        for i in range(8):
            x = 40 + i * 56; d.rectangle([x, 30, x + 40, 200], fill=(20, 22, 20)); lv = R.uniform(.2, .9)
            for j in range(16): d.rectangle([x + 6, 190 - j * 10, x + 34, 196 - j * 10], fill=((200, 60, 40) if j > 12 else (220, 200, 120)) if j / 16 < lv else (50, 50, 48))
            text(d, (x + 20, 222), str(i + 1), 'mono', 18, fg)
    return age(im, .1, seed, .15)


def chartrec(seed, w=512, h=256):
    R = random.Random(seed); im, d = canvas(w, h, (236, 228, 205))
    for x in range(0, w, 16): d.line([x, 0, x, h], fill=(200, 150, 130) if x % 64 else (180, 110, 90), width=1)
    for y in range(0, h, 16): d.line([0, y, w, y], fill=(200, 150, 130) if y % 64 else (180, 110, 90), width=1)
    for k, col in enumerate([(40, 50, 120), (160, 30, 30)]):
        pts = []; burst = R.uniform(100, 400)
        for x in range(0, w, 2):
            a = 6 + 50 * math.exp(-((x - burst - k * 60) / 30) ** 2); pts.append((x, h * (.35 + .35 * k) + R.gauss(0, a * .5) - a * .4))
        d.line(pts, fill=col, width=2)
    return age(im, .08, seed, .1)


def mimic(seed=1, w=1024, h=512):
    """A mimic board of the transmitter chain."""
    R = random.Random(seed); im, d = canvas(w, h, (44, 58, 56))
    for x in range(0, w, 32): d.line([x, 0, x, h], fill=(38, 51, 50))
    for y in range(0, h, 32): d.line([0, y, w, y], fill=(38, 51, 50))
    d.rectangle([0, 0, w, 56], fill=(120, 22, 18)); text(d, (w / 2, 28), '发射系统状态', 'hei', 36, GOLD, spacing=14)
    cols = [(220, 190, 70), (200, 70, 50), (110, 170, 200), (210, 210, 200)]
    names = ['编码', '激励', '调制', '功放', '馈线', '天线']
    for i, n in enumerate(names):
        x = 90 + i * 168; y = 170
        if i < 5: d.line([x, y, x + 168, y], fill=cols[0], width=8)
        d.rectangle([x - 58, y - 44, x + 58, y + 44], fill=(24, 30, 30), outline=cols[0], width=4); text(d, (x, y - 14), n, 'song', 26, CREAM)
        for j in range(4): d.ellipse([x - 40 + j * 22, y + 12, x - 26 + j * 22, y + 26], fill=(60, 60, 55))
        d.line([x, y + 44, x, 300], fill=cols[1 + i % 3], width=5)
        for j in range(3):
            yy = 310 + j * 62; d.rectangle([x - 60, yy, x + 60, yy + 46], fill=(30, 38, 38), outline=cols[1 + i % 3], width=3)
            text(d, (x - 28, yy + 23), f'{i + 1}-{j + 1}', 'mono', 20, CREAM); d.ellipse([x + 14, yy + 12, x + 36, yy + 34], fill=(60, 60, 55))
    d.line([60, 280, w - 60, 280], fill=cols[1], width=8)
    return age(im, .08, seed, .1)


def statusboard(seed=2, w=512, h=512):
    R = random.Random(seed); im, d = canvas(w, h, (30, 34, 34))
    words = ['电源', '高压', '冷却', '励磁', '编码', '方位', '俯仰', '锁定', '功放一', '功放二', '功放三', '备用', '同步', '记录', '接收', '告警', '门禁', '风速', '温度', '准备', '发射', '完成', '故障', '手动']
    for i, t in enumerate(words):
        x, y = 16 + (i % 4) * 120, 16 + (i // 4) * 80
        on = R.random() < .55; c = [(230, 170, 60), (110, 200, 120), (220, 220, 200), (230, 70, 50)][(i * 7) % 4 if i < 20 else [3, 1, 3, 0][i - 20]]
        if not on: c = tuple(int(v * .22) for v in c)
        d.rectangle([x + 4, y + 4, x + 116, y + 76], fill=c); text(d, (x + 60, y + 40), t, 'song', 30, (30, 20, 10) if on else (90, 90, 85), maxw=96)
    return im


def scope(seed, kind, S=256):
    R = random.Random(seed); y, x = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1; r = np.hypot(x, y)
    im, d = canvas(S, S, (4, 16, 8)); g = (30, 90, 50); b = (120, 255, 150)
    if kind == 0:
        for k in (.25, .5, .75): d.ellipse([S / 2 - k * S / 2, S / 2 - k * S / 2, S / 2 + k * S / 2, S / 2 + k * S / 2], outline=g, width=2)
        d.line([0, S / 2, S, S / 2], fill=g); d.line([S / 2, 0, S / 2, S], fill=g)
        a = np.arctan2(y, x); sw = np.exp(-((a - .6) % (2 * math.pi)) * 2.2)
        base = np.asarray(im).astype(np.float32) / 255 + sw[..., None] * np.float32([.15, .6, .25])
        im = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
        for _ in range(9): px, py = R.uniform(50, 200), R.uniform(50, 200); d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=b)
    else:
        for i in range(1, 8): d.line([i * 32, 0, i * 32, S], fill=g); d.line([0, i * 32, S, i * 32], fill=g)
        if kind == 1: pts = [(i, S / 2 + math.sin(i * .09) * 60 * (.5 + .5 * math.sin(i * .02)) + R.gauss(0, 3)) for i in range(S)]
        elif kind == 2: pts = [(S / 2 + math.sin(t * 3) * 80, S / 2 + math.sin(t * 2 + .5) * 80) for t in np.linspace(0, 6.3, 300)]
        else: pts = [(i, S * .75 - abs(R.gauss(0, 8)) - 120 * math.exp(-((i - 150) / 6) ** 2) - 60 * math.exp(-((i - 80) / 5) ** 2)) for i in range(S)]
        d.line(pts, fill=b, width=3)
    a = np.asarray(im).astype(np.float32) / 255; a = a + cv2.GaussianBlur(a, (0, 0), 5) * .8
    a *= np.clip(1.15 - r, 0, 1)[..., None] ** .5
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def lamps(seed, w=512, h=128):
    R = random.Random(seed); im, d = canvas(w, h, (12, 12, 12))
    for j in range(4):
        for i in range(16):
            c = [(255, 150, 40), (255, 150, 40), (255, 60, 30), (240, 230, 200), (90, 230, 120)][R.randrange(5)]
            if R.random() < .5: c = tuple(v // 7 for v in c)
            d.ellipse([i * 32 + 7, j * 32 + 7, i * 32 + 25, j * 32 + 25], fill=c)
    return im


def terminal(seed, w=512, h=384, big=None):
    R = random.Random(seed); im, d = canvas(w, h, (3, 12, 6)); g = (90, 230, 120)
    for i in range(16):
        s = f'{R.randrange(65536):04X}  ' + ' '.join(f'{R.randrange(256):02X}' for _ in range(R.randint(4, 11)))
        text(d, (20, 24 + i * 22), s, 'mono', 18, g, 'lm')
    if big: d.rectangle([60, 120, w - 60, 260], fill=(3, 12, 6), outline=g, width=3); text(d, (w / 2, 190), big, 'mono', 90, g)
    a = np.asarray(im).astype(np.float32) / 255; a = a + cv2.GaussianBlur(a, (0, 0), 4) * .7; a[::3] *= .7
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def skyplot(seed, w=768, h=512):
    """Back-lit plotting board of the northern sky."""
    R = random.Random(seed); im, d = canvas(w, h, (6, 14, 22)); g = (40, 110, 130)
    for i in range(0, w, 64): d.line([i, 0, i, h], fill=g)
    for j in range(0, h, 64): d.line([0, j, w, j], fill=g)
    for i in range(12): text(d, (i * 64 + 20, h - 12), f'{i * 2}h', 'mono', 14, (90, 170, 190))
    for _ in range(500): x, y, r = R.uniform(0, w), R.uniform(0, h), R.choice([1, 1, 1, 1.5, 2, 3]); d.ellipse([x - r, y - r, x + r, y + r], fill=(200, 230, 255))
    for k, c in enumerate([(255, 170, 60), (255, 90, 60), (120, 230, 160)]):
        ph = R.uniform(0, 6); pts = [(x, h / 2 + math.sin(x / w * 6.28 + ph) * (120 + k * 40)) for x in range(0, w, 6)]
        for i in range(0, len(pts) - 1, 2): d.line([pts[i], pts[i + 1]], fill=c, width=3)
        x, y = pts[R.randrange(20, 100)]; d.ellipse([x - 10, y - 10, x + 10, y + 10], outline=c, width=3); text(d, (x + 16, y - 16), f'BN{R.randrange(10000, 99999)}', 'mono', 16, c, 'lm')
    a = np.asarray(im).astype(np.float32) / 255; a = a + cv2.GaussianBlur(a, (0, 0), 5) * .6
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def warn(w=256, h=256):
    im, d = canvas(w, h, (225, 180, 30)); d.rectangle([6, 6, w - 7, h - 7], outline=INK, width=6)
    d.polygon([(128, 22), (218, 170), (38, 170)], fill=INK); d.polygon([(128, 44), (200, 160), (56, 160)], fill=(225, 180, 30))
    d.polygon([(136, 74), (106, 124), (126, 124), (116, 154), (152, 110), (130, 110)], fill=INK)
    text(d, (128, 210), '高压危险', 'hei', 44, INK, maxw=220); return age(im, .15, 9)


def restrict(w=256, h=384):
    im, d = canvas(w, h, (228, 224, 210)); d.rectangle([8, 8, w - 9, h - 9], outline=RED, width=8)
    for i, ch in enumerate('军事禁区'): text(d, (128, 62 + i * 74), ch, 'hei', 68, RED)
    text(d, (128, 352), 'RESTRICTED', 'sans', 22, RED); return age(im, .18, 11)


def clock(S=256, hh=5, mm=40):
    im, d = canvas(S, S, (40, 40, 40)); c = S / 2; d.ellipse([8, 8, S - 8, S - 8], fill=(235, 230, 215))
    for i in range(60):
        a = i / 60 * math.tau; l = 96 if i % 5 == 0 else 106; d.line([c + math.sin(a) * l, c - math.cos(a) * l, c + math.sin(a) * 112, c - math.cos(a) * 112], fill=INK, width=6 if i % 5 == 0 else 2)
    for i in (12, 3, 6, 9): a = i / 12 * math.tau; text(d, (c + math.sin(a) * 76, c - math.cos(a) * 76), str(i), 'sans', 28, INK)
    for a, l, wd in (((hh + mm / 60) / 12 * math.tau, 58, 10), (mm / 60 * math.tau, 92, 6)): d.line([c, c, c + math.sin(a) * l, c - math.cos(a) * l], fill=INK, width=wd)
    d.ellipse([c - 8, c - 8, c + 8, c + 8], fill=RED); return im


def paper(seed, kind, w=256, h=320):
    R = random.Random(seed); bg = [(232, 226, 208), (226, 214, 180), (236, 236, 226), (214, 200, 170)][kind % 4]; im, d = canvas(w, h, bg)
    if kind == 0:  # red-headed document
        text(d, (w / 2, 36), '红岸工程文件', 'song', 28, RED); d.line([20, 60, w - 20, 60], fill=RED, width=3); lines(d, R, 24, 80, w - 48, 170, (70, 70, 70))
        d.ellipse([150, 240, 220, 310], outline=RED, width=4); star(d, 185, 275, 16, RED)
    elif kind == 1:  # coding sheet
        for x in range(16, w - 10, 14): d.line([x, 40, x, h - 20], fill=(120, 160, 130))
        for y in range(40, h - 10, 16): d.line([16, y, w - 16, y], fill=(120, 160, 130))
        for j in range(14): text(d, (20, 48 + j * 16), ''.join(R.choice('0123456789 ') for _ in range(R.randint(8, 20))), 'type', 13, (40, 40, 110), 'lm')
        text(d, (w / 2, 22), '程序纸', 'song', 20, (60, 110, 80))
    elif kind == 2:  # printout
        for j in range(0, h, 48): d.rectangle([0, j, w, j + 24], fill=(214, 230, 214))
        for j in range(0, h, 16): d.ellipse([5, j + 4, 13, j + 12], fill=(60, 60, 60)); d.ellipse([w - 13, j + 4, w - 5, j + 12], fill=(60, 60, 60))
        for j in range(24): text(d, (22, 14 + j * 12.5), ' '.join(f'{R.randrange(1000):03d}' for _ in range(R.randint(4, 9))), 'type', 11, (60, 60, 80), 'lm')
    elif kind == 3:  # duty roster
        text(d, (w / 2, 26), '值班表', 'song', 26, INK)
        for i in range(6): d.line([16 + i * 44.8, 50, 16 + i * 44.8, h - 16], fill=INK)
        for j in range(11): d.line([16, 50 + j * 25.4, w - 16, 50 + j * 25.4], fill=INK)
        for i in range(5):
            for j in range(10):
                if R.random() < .7: text(d, (38 + i * 44.8, 63 + j * 25.4), R.choice('甲乙丙丁戊己'), 'brush', 18, (40, 40, 120) if R.random() < .8 else RED)
    elif kind == 4:  # calculations
        for j in range(12): text(d, (16 + R.randint(0, 20), 20 + j * 25), R.choice(['∫ E·dS = ', '∂B/∂t = ', 'R(ν) ≈ ', 'λ = c/ν ', 'G = 10^8 ', '[a11 a12] ', 'Δt=16m42s', 'ν=12000MHz']), 'math', 17, (50, 50, 60), 'lm')
    elif kind == 5:  # newspaper
        text(d, (w / 2, 26), '林区日报', 'brush', 36, RED); d.line([10, 50, w - 10, 50], fill=INK, width=2); text(d, (w / 2, 68), '冬季生产简讯', 'hei', 22, INK)
        d.rectangle([14, 88, 120, 160], fill=(110, 110, 105))
        for c in range(3): lines(d, R, 14 + c * 78, 170 if c < 2 else 90, 70, 140 if c < 2 else 220, (90, 90, 90), 6, 2)
    elif kind == 6:  # file cover
        d.rectangle([0, 0, w, h], fill=(176, 140, 90)); d.rectangle([30, 40, w - 30, 200], outline=(90, 50, 30), width=3); text(d, (w / 2, 80), '档案', 'song', 44, (90, 50, 30))
        text(d, (w / 2, 140), f'No. {R.randrange(100, 999)}', 'mono', 22, (60, 40, 30)); d.rectangle([60, 230, 196, 290], outline=RED, width=5); text(d, (128, 260), '绝密', 'hei', 40, RED)
    else:  # journal page
        text(d, (w / 2, 24), 'ASTROPHYS. J.', 'serif', 22, INK); lines(d, R, 16, 50, 106, 250, (90, 90, 90), 7, 2); lines(d, R, 134, 170, 106, 130, (90, 90, 90), 7, 2)
        d.rectangle([134, 50, 240, 156], outline=INK); d.line([(138 + i * 4, 140 - abs(R.gauss(0, 10)) - (60 if 10 < i < 14 else 0)) for i in range(25)], fill=INK, width=2)
    return age(im, .1, seed, .15)


def tape(w=1024, h=64):
    R = random.Random(3); im, d = canvas(w, h, (222, 200, 150))
    for x in range(6, w, 10):
        d.ellipse([x - 1.5, 28, x + 1.5, 31], fill=(40, 30, 20))
        for j in range(8):
            if R.random() < .45: y = 6 + j * 7 + (4 if j > 2 else 0); d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(40, 30, 20))
    return im


def stencil(t, w=256, h=128, bg=(62, 72, 48)):
    im, d = canvas(w, h, bg); text(d, (w / 2, h * .4), t, 'hei', 50, (220, 215, 190), maxw=w * .85); text(d, (w / 2, h * .78), 'No. 147-03', 'mono', 24, (220, 215, 190)); return age(im, .2, 5)


def atlas():
    A = Atlas('signs')
    A.add('gate', banner('红岸基地', 1024, 192, sub='RED COAST BASE', seed=1))
    A.add('slogan1', banner('提高警惕 保卫祖国', 1024, 192, fg=CREAM, seed=2))
    A.add('mimic', mimic())
    A.add('skyplot', skyplot(4))
    A.add('status', statusboard())
    A.add('slogan2', banner('严守机密', 768, 192, seed=3))
    A.add('slogan3', banner('自力更生 艰苦奋斗', 1024, 128, bg=(222, 218, 205), fg=RED, seed=4))
    A.add('slogan4', banner('精心操作 万无一失', 1024, 128, seed=5))
    A.add('p_tx', plaque('发射主控室', 'TRANSMISSION MAIN CONTROL', seed=6)); A.add('p_mon', plaque('监听主控室', 'MONITORING MAIN CONTROL', seed=7))
    A.add('p_arc', plaque('档案室', 'ARCHIVE', seed=8)); A.add('p_lib', plaque('资料室', 'TECHNICAL LIBRARY', seed=9))
    A.add('p_off', plaque('指挥部', 'BASE COMMAND', seed=10)); A.add('p_pow', plaque('配电室', 'POWER', seed=11))
    A.add('p_sec', plaque('绝密', 'TOP SECRET', bg=RED, fg=CREAM, seed=12)); A.add('p_on', plaque('正在发射', 'TRANSMITTING', bg=(200, 30, 20), fg=(255, 230, 200), seed=13))
    A.save()
    B = Atlas('panels')
    for i in range(8): B.add(f'pan{i}', panel(20 + i, i))
    for i in range(4): B.add(f'scope{i}', scope(30 + i, i))
    B.add('warn', warn()); B.add('clock', clock()); B.add('clock2', clock(hh=4, mm=10)); B.add('clock3', clock(hh=10, mm=8))
    B.add('rec0', chartrec(40)); B.add('rec1', chartrec(41)); B.add('lamp0', lamps(42)); B.add('lamp1', lamps(43))
    B.add('term0', terminal(46)); B.add('term1', terminal(47, big='AAAAA')); B.add('term2', terminal(48, big='12000'))
    B.add('restrict', restrict().resize((256, 320)))
    for i in range(8): B.add(f'pap{i}', paper(50 + i, i))
    B.add('tape', tape())
    for i, t in enumerate(['备件', '仪器', '军需', '器材']): B.add(f'sten{i}', stencil(t, 256, 64))
    B.save()


def grass():
    """Four clumps of grass side by side: tall seeding grass, short turf, dry stalks, leafy weeds."""
    W, H, K = 512, 512, 2; out = Image.new('RGBA', (W * 4 * K, H * K), (0, 0, 0, 0)); d = ImageDraw.Draw(out); R = random.Random(7)
    def blade(x0, y0, L, lean, w, c0, c1, droop=.3):
        n = 10; pts = []
        for i in range(n + 1):
            t = i / n; pts.append((x0 + lean * L * t ** 1.5, y0 - L * (t - droop * abs(lean) * t * t)))
        for i in range(n):
            t = i / n; (ax, ay), (bx, by) = pts[i], pts[i + 1]; dx, dy = bx - ax, by - ay; l = math.hypot(dx, dy) or 1; nx, ny = -dy / l, dx / l
            wa, wb = w * (1 - t * .95), w * (1 - (t + .1) * .95); c = tuple(int(c0[j] + (c1[j] - c0[j]) * t) for j in range(3)) + (255,)
            d.polygon([(ax - nx * wa, ay - ny * wa), (ax + nx * wa, ay + ny * wa), (bx + nx * wb, by + ny * wb), (bx - nx * wb, by - ny * wb)], fill=c)
        return pts
    S = W * K
    for cell, (n, Lr, c0, c1, seeds) in enumerate([(130, (.4, .95), (50, 62, 28), (160, 158, 100), 7), (200, (.25, .7), (44, 60, 26), (125, 145, 80), 0), (100, (.45, .98), (80, 66, 40), (185, 168, 125), 9), (60, (.3, .7), (40, 58, 26), (110, 140, 70), 0)]):
        ox = cell * S
        for i in range(n):
            x = ox + S / 2 + R.gauss(0, S * .13); x = min(max(x, ox + S * .15), ox + S * .85); v = R.uniform(.7, 1.15)
            lean = (x - ox - S / 2) / S * 1.1 + R.gauss(0, .18); L = S * R.uniform(*Lr)
            blade(x, S, L, max(-.6, min(.6, lean)), S * R.uniform(.005, .009), [q * v for q in c0], [min(255, q * v) for q in c1])
        for i in range(seeds):
            x = ox + S / 2 + R.gauss(0, S * .1); pts = blade(x, S, S * R.uniform(.75, .97), R.gauss(0, .15), S * .004, c0, c1, .1)
            for (px, py) in pts[7:]:
                for _ in range(3):
                    ex, ey = px + R.gauss(0, 9), py + R.uniform(-10, 30); d.ellipse([ex - 5, ey - 11, ex + 5, ey + 11], fill=(180, 165, 120, 255))
        if cell == 3:
            for i in range(40):
                x, y = ox + S / 2 + R.gauss(0, S * .14), S - R.uniform(.1, .6) * S; r = R.uniform(25, 50); v = R.uniform(.7, 1.2)
                d.line([x, y, ox + S / 2 + (x - ox - S / 2) * .5, S], fill=(60, 80, 35, 255), width=5)
                d.ellipse([x - r, y - r * .55, x + r, y + r * .55], fill=(int(80 * v), int(115 * v), int(50 * v), 255))
    out = out.resize((W * 4, H), Image.LANCZOS); a = np.asarray(out).astype(np.float32) / 255
    # bleed colour into the clear texels so that mip levels keep no dark fringe
    rgb, al = a[..., :3], a[..., 3:]; acc = rgb * al; wsum = al.copy(); fill = np.zeros_like(rgb)
    for s in (4, 16, 64):
        b = cv2.GaussianBlur(acc, (0, 0), s); w = cv2.GaussianBlur(wsum, (0, 0), s)[..., None]; fill = np.where(fill.sum(-1, keepdims=True) > 0, fill, np.where(w > .02, b / np.maximum(w, 1e-4), 0))
    rgb = np.where(al > .5, rgb, fill * .9 + .02)
    Image.fromarray((np.dstack([rgb, al]) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/grass.webp', quality=85, method=5, exact=True)


# ---------------------------------------------------------------- planets
PLANETS = {'jupiter': 'jupiter', 'saturn': 'saturn', 'mars': 'mars', 'venus': 'venus atmosphere', 'moon': 'moon', 'mercury': 'mercury', 'earth': 'earth daymap', 'sun': 'sun'}


def commons(title):
    from urllib.parse import quote
    q = 'https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url|extmetadata&format=json&titles=' + quote('File:' + title)
    info = next(iter(json.load(open(get(q, f'{SRC}/{title}.json')))['query']['pages'].values()))['imageinfo'][0]
    lic = info['extmetadata']['LicenseShortName']['value']; assert lic.startswith('CC BY 4') or 'ublic' in lic or 'CC0' in lic, lic
    return get(info['url'], f'{SRC}/{title}')


def planets():
    import time
    for n, t in PLANETS.items():
        w = 2048 if n in ('jupiter', 'earth', 'saturn') else 1024
        im = Image.open(commons(f'Solarsystemscope texture 2k {t}.jpg')).convert('RGB').resize((w, w // 2), Image.LANCZOS); save(im, n, 84); time.sleep(.5)
    cl = np.asarray(Image.open(commons('Solarsystemscope texture 2k earth clouds.jpg')).convert('L').resize((2048, 1024), Image.LANCZOS)).astype(np.float32) / 255
    nt = np.asarray(Image.open(commons('Solarsystemscope texture 2k earth nightmap.jpg')).convert('L').resize((2048, 1024), Image.LANCZOS)).astype(np.float32) / 255
    e = np.asarray(Image.open(f'{OUT}/earth.webp').convert('RGB')).astype(np.float32) / 255
    sea = ss(.02, .08, e[..., 2] - e[..., 0]) * ss(.6, .3, e.mean(-1))
    save(np.dstack([cl, np.clip((nt - .12) * 1.6, 0, 1), sea]), 'earth_data', 85)


def circuit():
    """A tileable die of the sophon: R conductors, G raised blocks, B vias and pads, for the etching plane."""
    S = 2048; R = random.Random(11); ims = [Image.new('L', (S, S), 0) for _ in range(3)]; D = [ImageDraw.Draw(i) for i in ims]
    def each(f):
        for ox in (-S, 0, S):
            for oy in (-S, 0, S): f(ox, oy)
    def rect(c, x, y, w, h, v): D[c].rectangle([x, y, x + w, y + h], fill=v)
    def line(c, pts, v, w): D[c].line(pts, fill=v, width=w, joint='curve')
    def dot(c, x, y, r, v): D[c].ellipse([x - r, y - r, x + r, y + r], fill=v)
    # split the die into blocks
    blocks = []
    def split(x, y, w, h, d=0):
        if (w < 300 and h < 300 and R.random() < .6) or d > 6 or min(w, h) < 110: blocks.append((x, y, w, h)); return
        t = R.uniform(.35, .65)
        if w > h: s = int(w * t) // 16 * 16; split(x, y, s, h, d + 1); split(x + s, y, w - s, h, d + 1)
        else: s = int(h * t) // 16 * 16; split(x, y, w, s, d + 1); split(x, y + s, w, h - s, d + 1)
    split(0, 0, S, S)
    for (x, y, w, h) in blocks:
        m = 14; x, y, w, h = x + m, y + m, w - 2 * m, h - 2 * m; k = R.random(); lvl = R.randint(60, 200)
        if k < .3:  # memory array
            rect(1, x, y, w, h, lvl); p = R.choice([8, 12, 16])
            for i in range(x + 6, x + w - 6, p):
                for j in range(y + 6, y + h - 6, p): rect(0, i, j, p // 2, p // 2, 150 if (i // 64 + j // 64) % 2 else 90)
            for i in range(x, x + w, 64): rect(0, i, y, 3, h, 255)
        elif k < .55:  # standard-cell rows
            rect(1, x, y, w, h, lvl // 2)
            for j in range(y + 4, y + h - 16, 20):
                rect(0, x, j, w, 2, 200); i = x + 4
                while i < x + w - 20:
                    l = R.randint(6, 40); l = min(l, x + w - 4 - i); rect(1, i, j + 5, l, 11, R.randint(120, 255))
                    if R.random() < .3: rect(0, i + 2, j + 8, max(1, l - 4), 4, 255)
                    if R.random() < .15: dot(2, i + 3, j + 10, 3, 255)
                    i += l + R.randint(2, 8)
        elif k < .8:  # routed buses
            horiz = w > h; n = R.randint(6, 16); L, T = (w, h) if horiz else (h, w)
            P = (lambda a, b: (x + a, y + b)) if horiz else (lambda a, b: (x + b, y + a))
            for g in range(max(1, T // 90)):
                o = g * 90 + 10; sh = R.randint(-30, 30); a0 = R.randint(20, max(21, L // 2))
                for i in range(min(n, 10)):
                    b = o + i * 6
                    if b + abs(sh) > T - 4 or b + sh < 0: continue
                    pts = [P(0, b), P(a0, b), P(a0 + abs(sh), b + sh), P(L, b + sh)]; line(0, pts, 230, 3); dot(2, *P(L, b + sh), 3, 255); dot(2, *P(0, b), 3, 200)
        elif k < .92:  # spiral inductors and pads
            n = max(1, min(w, h)); cx, cy = x + w // 2, y + h // 2; r = n // 2 - 6
            while r > 10:
                D[0].regular_polygon((cx, cy, r), 8, outline=255, width=5); r -= 12
            D[1].regular_polygon((cx, cy, n // 2), 8, fill=lvl); dot(2, cx, cy, 8, 255)
            for i in range(x, x + w - 20, 28):
                if abs(i + 10 - cx) > n // 2: rect(1, i, y, 20, h, 220); rect(2, i + 6, y + 6, 8, 8, 255)
            for j in range(y, y + h - 20, 28):
                if abs(j + 10 - cy) > n // 2: rect(1, x, j, w, 20, 220); rect(2, x + 6, j + 6, 8, 8, 255)
        else:  # scattered logic
            for _ in range(w * h // 500):
                i, j = R.randint(x, x + w - 12), R.randint(y, y + h - 12); a, b = R.randint(x, x + w), R.randint(y, y + h)
                line(0, [(i, j), (a, j), (a, b)], R.randint(90, 220), 2); rect(1, i - 5, j - 5, 10, 10, 255)
                if R.random() < .3: dot(2, a, b, 4, 255)
    # trunk lines between the blocks
    for (x, y, w, h) in blocks:
        for o in (-6, 0, 6):
            if R.random() < .7: each(lambda ox, oy: (line(0, [(x + ox + o, y + oy), (x + ox + o, y + oy + h)], 255, 2), line(0, [(x + ox, y + oy + o), (x + ox + w, y + oy + o)], 255, 2)))
        each(lambda ox, oy: dot(2, x + ox, y + oy, 7, 255))
    Image.merge('RGB', ims).save(f'{OUT}/circuit_data.webp', quality=88, method=5)


if __name__ == '__main__':
    for n in sys.argv[1:] or ['land', 'atlas', 'grass', 'planets', 'circuit']: globals()[n]()
