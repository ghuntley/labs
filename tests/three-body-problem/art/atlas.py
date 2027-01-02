"""Painted surfaces for props: instruments, screens, paper, book spines and ornament.
Writes assets/props/atlas.webp (colour) and atlas_n.webp (normal X/Y, roughness), and atlas.json,
which tells bkit.py where each tile lies and how it is shaded.
Modes: 1 tints the palette colour (mid grey leaves it unchanged), 2 replaces it, 3 glows,
4 replaces it with gilded parts made metal, 5 replaces it as bare metal."""
import json, os, math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

here = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('AM_OUT', os.path.join(here, '../../../games/three-body-problem/assets')) + '/props'
N, NH, U = 2048, 3072, 128
SS = 2  # supersampling
CHARS = open(f'{here}/src/chars.txt', encoding='utf8').read().strip(); HAN = ''.join(ch for ch in CHARS if ord(ch) > 255)
WORDS = '电源 开关 频率 增益 电压 电流 输出 发射 接收 监测 控制 调节 音量 编号 日期 姓名 单位 物理 天文 数学 光学 力学 化学 历史 地理 哲学 文学 信号 系统 宇宙 星空 档案 资料 文件 通知 报告 记录 危险 注意 电压表 物理学报 天文研究 数学分析 力学原理 光学手册 文学选集 哲学导论 化学工程 电子线路 信号系统 无线电技术 高压危险 小心触电 档案资料 工作报告 监测记录 机密文件 科学研究 红岸基地 生产建设 宇宙'.split()
WORDS = [w for w in WORDS if all(ch in CHARS for ch in w)]
FONTS = {}


def font(px):
    if px not in FONTS: FONTS[px] = ImageFont.truetype(f'{here}/src/sc.ttf', px)
    return FONTS[px]


class Tile:
    def __init__(s, w, h, bg=(128, 128, 128), rough=.6, seed=0, design=None):
        s.out = (w, h)
        if design: w, h = design
        s.w, s.h = w, h; s.W, s.H = w * SS, h * SS
        s.c = Image.new('RGB', (s.W, s.H), bg); s.z = Image.new('L', (s.W, s.H), 128); s.r = Image.new('L', (s.W, s.H), int(rough * 255))
        s.dc, s.dz, s.dr = ImageDraw.Draw(s.c), ImageDraw.Draw(s.z), ImageDraw.Draw(s.r)
        s.rng = random.Random(seed); s.np = np.random.default_rng(seed); s.k = 2.0

    def _each(s, fn, pts, c, z, r, **k):
        P = [v * SS for v in pts] if not isinstance(pts[0], (tuple, list)) else [(x * SS, y * SS) for x, y in pts]
        if 'width' in k: k['width'] = max(1, int(k['width'] * SS))
        if 'radius' in k: k['radius'] = k['radius'] * SS
        for d, v in ((s.dc, c), (s.dz, z), (s.dr, None if r is None else int(r * 255))):
            if v is None: continue
            kk = dict(k)
            if fn == 'line': kk['fill'] = v
            elif kk.pop('outline', False): kk['outline'] = v
            else: kk['fill'] = v
            getattr(d, fn)(P, **kk)

    def rect(s, x0, y0, x1, y1, c=None, z=None, r=None, **k): s._each('rounded_rectangle' if 'radius' in k else 'rectangle', (x0, y0, x1, y1), c, z, r, **k)
    def ell(s, x0, y0, x1, y1, c=None, z=None, r=None, **k): s._each('ellipse', (x0, y0, x1, y1), c, z, r, **k)
    def circ(s, x, y, R, c=None, z=None, r=None, **k): s.ell(x - R, y - R, x + R, y + R, c, z, r, **k)
    def line(s, pts, c=None, z=None, r=None, width=1): s._each('line', list(pts), c, z, r, width=width)
    def poly(s, pts, c=None, z=None, r=None): s._each('polygon', list(pts), c, z, r)
    def arc(s, x, y, R, a0, a1, c=None, z=None, r=None, width=2): s._each('arc', (x - R, y - R, x + R, y + R), c, z, r, width=width, start=a0, end=a1)

    def glyph(s, x, y, g, c, width=1, z=None, ch=None):
        ch = ch or s.rng.choice(HAN); f = font(max(4, int(g * SS)))
        for d, v in ((s.dc, c), (s.dz, z)):
            if v is not None: d.text(((x + g / 2) * SS, (y + g / 2) * SS), ch, fill=v, font=f, anchor='mm')

    def text(s, x, y, n, g, c, gap=1.25, width=1, vert=False, z=None):
        """n is a string, or a count of characters taken from a fitting word."""
        if isinstance(n, int):
            fit = [w for w in WORDS if len(w) == n]
            n = s.rng.choice(fit) if fit else ''.join(s.rng.choice(HAN) for _ in range(n))
        for i, ch in enumerate(n): s.glyph(x + (0 if vert else i * g * gap), y + (i * g * gap if vert else 0), g, c, width, z, ch)

    def lines(s, x0, y0, x1, y1, c, step=8, th=2):
        """Rows of tiny print."""
        y = y0; R = s.rng
        while y < y1:
            end = x1 if R.random() > .2 else x0 + (x1 - x0) * R.uniform(.3, .8); x = x0 + (step * 2 if R.random() < .2 else 0)
            while x < end:
                w = R.uniform(th * 2, th * 9); s.rect(x, y, min(x + w, end), y + th, c); x += w + th * 1.5
            y += step

    def arr(s): return np.asarray(s.c).astype(np.float32) / 255
    def put(s, a): s.c = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); s.dc = ImageDraw.Draw(s.c)
    def putz(s, a): s.z = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); s.dz = ImageDraw.Draw(s.z)
    def putr(s, a): s.r = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); s.dr = ImageDraw.Draw(s.r)
    def zarr(s): return np.asarray(s.z).astype(np.float32)
    def rarr(s): return np.asarray(s.r).astype(np.float32) / 255

    def noise(s, scale, amp=1):
        h, w = max(2, int(s.H / scale / SS)), max(2, int(s.W / scale / SS))
        return cv2.resize(s.np.standard_normal((h, w)).astype(np.float32), (s.W, s.H), interpolation=cv2.INTER_CUBIC) * amp

    def age(s, amt=.08, edge=.0, col=(.45, .35, .22)):
        a = s.arr(); n = s.noise(40) * .6 + s.noise(8) * .3 + s.noise(1.5) * .2
        a = a * (1 + n[..., None] * amt)
        if edge:
            y, x = np.mgrid[0:s.H, 0:s.W]; d = np.minimum(np.minimum(x, s.W - x), np.minimum(y, s.H - y)) / min(s.W, s.H)
            e = np.clip(1 - d * 8 + n * .3, 0, 1)[..., None] * edge
            a = a * (1 - e) + a * np.float32(col) * 1.6 * e
        s.put(a)

    def done(s):
        c = cv2.resize(s.arr(), s.out, interpolation=cv2.INTER_AREA)
        z = cv2.GaussianBlur(cv2.resize(s.zarr(), s.out, interpolation=cv2.INTER_AREA), (0, 0), .9) / 255
        r = cv2.resize(s.rarr(), s.out, interpolation=cv2.INTER_AREA)
        gx = cv2.Sobel(z, cv2.CV_32F, 1, 0, ksize=3) * s.k; gy = cv2.Sobel(z, cv2.CV_32F, 0, 1, ksize=3) * s.k
        n = np.dstack([-gx, gy, np.ones_like(z)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        return c, np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, r])


TILES = []


def tile(name, w, h, mode=2, **k):
    def deco(f): TILES.append((name, w, h, mode, f, k)); return f
    return deco


def orn(sheet, i):
    im = Image.open(f'{here}/src/ornament{sheet}.webp').convert('RGB'); W = im.width // 2; x, y = (i % 2) * W, (i // 2) * W
    return im.crop((x + 6, y + 6, x + W - 6, y + W - 6))


def from_image(t, im, depth=1.0, rough=None):
    t.c = im.resize((t.W, t.H), Image.LANCZOS); t.dc = ImageDraw.Draw(t.c)
    a = t.arr(); l = a @ np.float32([.3, .59, .11])
    t.putz(128 + (l - cv2.GaussianBlur(l, (0, 0), 20)) * 400 * depth + (l - l.mean()) * 100 * depth)
    if rough is not None: t.putr(rough(a, l))


gold = lambda a: np.clip((a[..., 1] - a[..., 2]) * 5 - .4, 0, 1) * np.clip(a[..., 1] * 3 - .5, 0, 1)


@tile('dragon', 4, 4, 4, rough=.3)
def _(t): from_image(t, orn(1, 0), 1.4, lambda a, l: .28 + .1 * (1 - gold(a)))
@tile('taotie', 4, 4, 5, rough=.45)
def _(t):
    from_image(t, orn(1, 1), 1.6, lambda a, l: np.clip(.75 - l * .9, .3, .8))
    a = t.arr(); t.put(a * np.float32([1.25, 1.1, .95]) * 1.1)
@tile('qinghua', 2, 2, 2, rough=.12)
def _(t): from_image(t, orn(1, 2), .1)
@tile('brocade', 2, 2, 2, rough=.6)
def _(t): from_image(t, orn(1, 3), .6, lambda a, l: .7 - gold(a) * .3)
@tile('peony', 2, 2, 2, rough=.2)
def _(t): from_image(t, orn(2, 0), .05)
@tile('inkscape', 4, 4, 2, rough=.7)
def _(t): from_image(t, orn(2, 1), .1)
@tile('quilt', 2, 2, 2, rough=.9)
def _(t): from_image(t, orn(2, 2), .4)
@tile('suncloud', 4, 4, 4, rough=.3)
def _(t): from_image(t, orn(1 + 1, 3), 1.4, lambda a, l: .3 + .05 * (1 - gold(a)))


# ---------------------------------------------------------------- instruments
def dial(t, cx, cy, R, face=(226, 218, 196), ink=(30, 28, 26), needle=None, red=True):
    t.circ(cx, cy, R, (25, 25, 25), 200, .4); t.circ(cx, cy, R * .88, face, 110, .15)
    for i in range(41):
        a = math.radians(135 + i * 270 / 40); L = .2 if i % 5 == 0 else .1
        t.line([(cx + math.cos(a) * R * .8, cy + math.sin(a) * R * .8), (cx + math.cos(a) * R * (.8 - L), cy + math.sin(a) * R * (.8 - L))], ink, width=max(1, R * (.035 if i % 5 == 0 else .018)))
    if red: t.arc(cx, cy, R * .8, 330, 405, (170, 30, 20), width=max(2, R * .08))
    t.glyph(cx - R * .1, cy + R * .3, R * .2, ink, ch=t.rng.choice('VA'))
    a = math.radians(135 + 270 * (needle if needle is not None else t.rng.uniform(.2, .8)))
    t.line([(cx - math.cos(a) * R * .15, cy - math.sin(a) * R * .15), (cx + math.cos(a) * R * .72, cy + math.sin(a) * R * .72)], (150, 20, 15) if red else ink, width=max(1.5, R * .05))
    t.circ(cx, cy, R * .09, ink)


def meter(t, x, y, w, h, face=(226, 218, 196), ink=(30, 28, 26)):
    t.rect(x, y, x + w, y + h, (28, 28, 28), 200, .4, radius=w * .06)
    m = w * .08; t.rect(x + m, y + m, x + w - m, y + h * .72, face, 110, .15)
    cx, cy, R = x + w / 2, y + h * .78, h * .55
    t.arc(cx, cy, R, 225, 315, ink, width=max(1, w * .015)); t.arc(cx, cy, R, 295, 315, (170, 30, 20), width=max(2, w * .04))
    for i in range(21):
        a = math.radians(225 + i * 4.5); L = .14 if i % 5 == 0 else .07
        t.line([(cx + math.cos(a) * R, cy + math.sin(a) * R), (cx + math.cos(a) * R * (1 - L), cy + math.sin(a) * R * (1 - L))], ink, width=max(1, w * .012))
    a = math.radians(t.rng.uniform(235, 300))
    t.line([(cx + math.cos(a) * R * .15, cy + math.sin(a) * R * .15), (cx + math.cos(a) * R * .98, cy + math.sin(a) * R * .98)], ink, width=max(1.5, w * .02))
    t.rect(x + m, y + h * .72, x + w - m, y + h - m, (28, 28, 28), 200, .4)
    t.circ(cx, y + h * .84, w * .04, (90, 90, 90), 220)


def knob(t, x, y, R, c=(30, 30, 30), ink=(220, 220, 210)):
    for i in range(11):
        a = math.radians(135 + i * 27); t.line([(x + math.cos(a) * R * 1.2, y + math.sin(a) * R * 1.2), (x + math.cos(a) * R * 1.45, y + math.sin(a) * R * 1.45)], ink, width=max(1, R * .1))
    t.circ(x, y, R, c, 230, .35); t.circ(x, y, R * .7, tuple(min(255, v + 25) for v in c), 250)
    a = math.radians(t.rng.uniform(135, 405)); t.line([(x, y), (x + math.cos(a) * R * .9, y + math.sin(a) * R * .9)], (235, 235, 225), width=max(1.5, R * .18))


def lampd(t, x, y, R, c):
    t.circ(x, y, R * 1.3, (40, 40, 40), 180, .4); t.circ(x, y, R, c, 230, .15); t.circ(x - R * .3, y - R * .3, R * .3, tuple(min(255, v + 90) for v in c))


def toggle(t, x, y, s):
    t.circ(x, y, s, (150, 150, 150), 190, .3); up = t.rng.choice((-1, 1))
    t.line([(x, y), (x, y + up * s * 1.8)], (200, 200, 200), 255, .3, width=max(2, s * .7)); t.circ(x, y + up * s * 1.8, s * .5, (230, 230, 230), 255)


def label(t, x, y, w, h, bg=(20, 20, 20), fg=(220, 220, 210)):
    t.rect(x, y, x + w, y + h, bg, 150); g = h * .6; n = max(1, int((w - h * .4) / (g * 1.25)))
    n = 2 if n < 4 else 4; w_ = t.rng.choice(WORDS[:12] if n == 2 else ['信号系统', '监测记录', '电子线路']); g = min(g, (w - 4) / (n * 1.2))
    t.text(x + (w - n * g * 1.2) / 2 + g * .1, y + (h - g) / 2, w_, g, fg, 1.2)


def screws(t, m=10, R=4):
    for x in (m, t.w - m):
        for y in (m, t.h - m): t.circ(x, y, R, (150, 150, 145), 200, .3); t.line([(x - R, y), (x + R, y)], (50, 50, 50), 120)


def vents(t, x, y, w, h, n=8):
    for i in range(n):
        yy = y + i * h / n; t.rect(x, yy, x + w, yy + h / n * .5, (18, 18, 18), 40, .8, radius=2)


LAMPS = [(200, 40, 25), (60, 170, 70), (230, 150, 30), (220, 215, 190)]


@tile('gauge', 1, 1, 2, rough=.3, seed=1)
def _(t): t.rect(0, 0, 128, 128, (25, 25, 25)); dial(t, 64, 64, 63, needle=.62)
@tile('gauge2', 1, 1, 2, rough=.3, seed=2)
def _(t): t.rect(0, 0, 128, 128, (25, 25, 25)); dial(t, 64, 64, 63, (22, 22, 24), (225, 220, 200), .35)
@tile('meter', 1, 1, 2, rough=.4, seed=3)
def _(t): meter(t, 0, 0, 128, 128)
@tile('clock', 1, 1, 2, rough=.3, seed=4)
def _(t):
    t.rect(0, 0, 128, 128, (40, 40, 40)); t.circ(64, 64, 58, (230, 226, 214), 110, .15)
    for i in range(60):
        a = i / 60 * math.tau; L = 10 if i % 5 == 0 else 4
        t.line([(64 + math.cos(a) * 54, 64 + math.sin(a) * 54), (64 + math.cos(a) * (54 - L), 64 + math.sin(a) * (54 - L))], (20, 20, 20), width=3 if i % 5 == 0 else 1)
    t.line([(64, 64), (44, 48)], (20, 20, 20), width=5); t.line([(64, 64), (92, 36)], (20, 20, 20), width=3); t.line([(64, 74), (64, 16)], (170, 20, 20), width=1.5); t.circ(64, 64, 4, (20, 20, 20))


def scope(t, kind):
    W = t.w; c = W / 2; y, x = (np.mgrid[0:t.H, 0:t.W] + .5) / t.W * 2 - 1; r = np.hypot(x, y)
    g = np.clip(1 - r, 0, 1) * .22 + .05
    grid = ((np.abs((x * 5 + .5) % 1 - .5) < .03) | (np.abs((y * 5 + .5) % 1 - .5) < .03)) * .16
    if kind == 2: grid = (np.abs((r * 4 + .5) % 1 - .5) < .025) * .2 + ((np.abs(x) < .008) | (np.abs(y) < .008)) * .2
    v = g + grid
    if kind == 0:
        f = .35 * np.sin(x * 9) * np.exp(-x * x * 1.5) + .08 * np.sin(x * 31); d = np.abs(y - f)
        v = v + np.exp(-(d / .018) ** 2) * 1.2 + np.exp(-(d / .08) ** 2) * .25
    elif kind == 1:
        f = .45 - .9 * np.exp(-((x + .1) / .05) ** 2) - .5 * np.exp(-((x - .4) / .04) ** 2) - .06 * np.abs(np.sin(x * 90)) * np.sin(x * 37)
        d = np.abs(y - f); v = v + np.exp(-(d / .02) ** 2) * 1.2 + np.exp(-(d / .09) ** 2) * .25
        v = v + ((np.abs(x + .1) < .02) & (y > -.4) & (y < .45)) * .9 + ((np.abs(x - .4) < .015) & (y > 0) & (y < .45)) * .8
    else:
        a = (np.arctan2(y, x) - .8) % math.tau; v = v + np.exp(-a * 2.5) * .5 + (a < .03) * 1.0
        for bx, by in ((.4, .3), (.2, -.5), (-.5, .1), (.55, .05)): v = v + np.exp(-((x - bx) ** 2 + (y - by) ** 2) / .0015) * 1.2
    v = v * np.clip((1 - r) * 12, 0, 1)
    t.put(np.dstack([v * .35, v, v * .5]))


for i in range(3): tile(f'scope{i}', 2, 2, 3, rough=.1)(lambda t, i=i: scope(t, i))


def faceplate(t, bg, ink, style):
    w, h = t.w, t.h; t.rect(0, 0, w, h, bg); t.rect(3, 3, w - 3, h - 3, None, 150); screws(t, 12, 4)
    R = t.rng
    if style == 0:  # meters and knobs
        for i in range(3): meter(t, 30 + i * 110, 30, 96, 96)
        for i in range(6): knob(t, 60 + i * 70, 180, 15, ink=ink); label(t, 38 + i * 70, 215, 44, 14)
        for i in range(4): lampd(t, 380 + (i % 2) * 50, 50 + (i // 2) * 50, 10, LAMPS[i])
        label(t, 360, 20, 90, 12)
    elif style == 1:  # tuning scale
        t.rect(30, 30, 330, 110, (20, 20, 20), 190, .4, radius=6); t.rect(38, 38, 322, 102, (214, 190, 130), 110, .15)
        for j in range(3):
            y = 52 + j * 18; t.line([(50, y), (310, y)], (40, 30, 20), width=1.5)
            for i in range(53): t.line([(50 + i * 5, y), (50 + i * 5, y - (8 if i % 5 == 0 else 4))], (40, 30, 20) if j != 1 else (150, 30, 20), width=1)
        t.line([(170, 40), (170, 100)], (190, 20, 10), width=3)
        knob(t, 180, 180, 32, ink=ink); knob(t, 70, 180, 18, ink=ink); knob(t, 290, 180, 18, ink=ink)
        dial(t, 420, 85, 58); 
        for i in range(3): toggle(t, 380 + i * 40, 190, 7); label(t, 364 + i * 40, 218, 32, 12)
    elif style == 2:  # lamp matrix and switches
        t.rect(28, 28, 300, 150, (24, 26, 26), 100, .5)
        for i in range(12):
            for j in range(5):
                c = LAMPS[(j + (i // 4)) % 3]; on = R.random() < .55
                t.rect(38 + i * 21.5, 38 + j * 21.5, 54 + i * 21.5, 54 + j * 21.5, c if on else tuple(v // 3 for v in c), 170, .2, radius=2)
        for i in range(12): toggle(t, 46 + i * 21.5, 190, 5)
        for i in range(4): label(t, 40 + i * 64, 220, 54, 13)
        vents(t, 330, 36, 150, 110, 9); knob(t, 370, 195, 16, ink=ink); knob(t, 445, 195, 16, (150, 30, 20), ink=ink)
    else:  # patch bay
        for i in range(2): dial(t, 80 + i * 120, 80, 50)
        meter(t, 280, 30, 90, 100); meter(t, 390, 30, 90, 100)
        t.rect(30, 155, 482, 230, (30, 30, 30), 110)
        for i in range(16):
            for j in range(2): t.circ(48 + i * 27.7, 175 + j * 34, 8, (140, 130, 110), 180, .3); t.circ(48 + i * 27.7, 175 + j * 34, 4.5, (5, 5, 5), 20)
        for _ in range(5):
            a, b = R.randrange(16), R.randrange(16); c = R.choice([(160, 30, 25), (200, 170, 40), (40, 90, 50), (200, 200, 190)])
            pts = [(48 + (a + (b - a) * u) * 27.7, 175 + 34 * u + math.sin(u * math.pi) * 18) for u in np.linspace(0, 1, 12)]
            t.line(pts, c, 240, .5, width=5)
    t.age(.05, .25)


tile('panel0', 4, 2, 2, rough=.5, seed=11)(lambda t: faceplate(t, (112, 124, 114), (25, 28, 26), 0))
tile('panel1', 4, 2, 2, rough=.5, seed=12)(lambda t: faceplate(t, (58, 62, 62), (210, 210, 200), 1))
tile('panel2', 4, 2, 2, rough=.5, seed=13)(lambda t: faceplate(t, (150, 150, 140), (25, 25, 25), 2))
tile('panel3', 4, 2, 2, rough=.5, seed=14)(lambda t: faceplate(t, (84, 96, 100), (220, 220, 210), 3))


@tile('keys', 4, 1, 2, rough=.5, seed=15)
def _(t):  # a bank of push keys on a console desk
    t.rect(0, 0, 512, 128, (52, 56, 56)); screws(t, 8, 3)
    for g in range(6):
        x0 = 22 + g * 80; label(t, x0 + 6, 10, 56, 11)
        for i in range(4):
            for j in range(3):
                c = t.rng.choice([(205, 200, 185)] * 5 + [(170, 40, 30), (210, 160, 40), (60, 110, 70), (30, 30, 30)])
                t.rect(x0 + i * 17, 30 + j * 24, x0 + i * 17 + 14, 30 + j * 24 + 19, c, 230, .35, radius=2)
        t.rect(x0, 106, x0 + 66, 116, (190, 185, 170)); t.lines(x0 + 3, 109, x0 + 60, 112, (60, 60, 60), 4, 1.5)
    t.age(.05)


@tile('keyboard', 4, 1, 2, rough=.5, seed=16)
def _(t):
    t.rect(0, 0, 512, 128, (40, 40, 42))
    for j in range(5):
        for i in range(15):
            if j == 4 and 3 < i < 10: continue
            x = 10 + i * 24 + (j % 2) * 5; t.rect(x, 8 + j * 23, x + 20, 27 + j * 23, (70, 70, 74), 230, .45, radius=3); t.rect(x + 5, 13 + j * 23, x + 10, 16 + j * 23, (170, 170, 170))
        for i in range(4): x = 400 + i * 26; t.rect(x, 8 + j * 23, x + 21, 27 + j * 23, (70, 70, 74), 230, .45, radius=3)
    t.rect(111, 100, 250, 119, (70, 70, 74), 230, .45, radius=3)


@tile('typekeys', 2, 1, 2, rough=.4, seed=17)
def _(t):
    t.rect(0, 0, 256, 128, (30, 30, 30))
    for j in range(4):
        for i in range(11 - (j == 3) * 2):
            x, y = 18 + i * 21 + j * 5, 18 + j * 24; t.circ(x, y, 9, (200, 195, 175) if (i + j) % 9 else (160, 40, 30), 240, .35); t.circ(x, y, 3, (60, 60, 60))
    t.rect(70, 110, 186, 122, (60, 60, 60), 230, radius=4)


@tile('screen0', 2, 2, 3, rough=.1, seed=21)
def _(t):  # a desktop of the early 2000s, drawn wide in a square
    t.rect(0, 0, 256, 256, (30, 70, 130)); t.rect(0, 240, 256, 256, (60, 100, 190)); t.rect(0, 240, 34, 256, (60, 150, 60))
    for i in range(5): t.rect(8, 10 + i * 40, 22, 30 + i * 40, (200, 200, 160))
    t.rect(40, 20, 230, 210, (225, 228, 232)); t.rect(40, 20, 230, 36, (40, 90, 200)); t.rect(216, 23, 226, 33, (210, 70, 50))
    t.rect(50, 50, 220, 140, (15, 25, 40))
    pts = [(50 + i * 5, 95 + 25 * math.sin(i * .5) * math.sin(i * .13) + t.rng.uniform(-5, 5)) for i in range(35)]; t.line(pts, (90, 220, 140), width=2)
    t.line([(x, 95 + (y - 95) * -.6) for x, y in pts], (240, 180, 70), width=1.5)
    t.lines(50, 150, 150, 200, (70, 75, 90), 7, 3)
    for i in range(6): t.rect(160 + i * 10, 200 - t.rng.uniform(10, 48), 167 + i * 10, 200, (60, 110, 190))


@tile('screen1', 2, 2, 3, rough=.1, seed=22)
def _(t):  # green terminal
    t.rect(0, 0, 256, 256, (6, 18, 10)); t.rect(10, 12, 246, 30, (60, 200, 100)); t.lines(16, 19, 150, 22, (6, 30, 12), 8, 5)
    t.lines(14, 44, 240, 210, (70, 210, 110), 11, 5); t.rect(14, 222, 26, 232, (90, 240, 130))
    a = t.arr(); y, x = (np.mgrid[0:t.H, 0:t.W] / t.W - .5) * 2; t.put(a * (1.1 - (x * x + y * y) * .4)[..., None] * (.8 + .2 * (np.arange(t.H) // 4 % 2))[:, None, None])


@tile('screen2', 2, 2, 3, rough=.1, seed=23)
def _(t):  # instrument display
    t.rect(0, 0, 256, 256, (8, 16, 28))
    for i in range(0, 256, 32): t.line([(i, 0), (i, 256)], (20, 45, 70)); t.line([(0, i), (256, i)], (20, 45, 70))
    for k in range(4): t.circ(80, 90, 20 + k * 16, (50, 140, 200), outline=True, width=1.5)
    t.circ(80, 90, 8, (255, 190, 80)); t.circ(116, 90, 5, (120, 200, 255)); t.circ(50, 48, 5, (255, 120, 90))
    t.lines(165, 30, 245, 150, (110, 190, 240), 12, 5)
    for i in range(40): h = 10 + 50 * abs(math.sin(i * .3)) * t.rng.uniform(.5, 1); t.rect(12 + i * 6, 240 - h, 16 + i * 6, 240, (80, 200, 220))


@tile('rackface', 2, 4, 2, rough=.45, seed=24)
def _(t):
    t.rect(0, 0, 256, 512, (14, 14, 16)); y = 6; R = t.rng
    while y < 470:
        h = R.choice([22, 22, 44, 44, 66]); c = R.choice([(48, 50, 54), (60, 62, 66), (36, 38, 42), (90, 92, 96)])
        t.rect(10, y, 246, y + h - 3, c, 180, .4)
        kind = R.randrange(3)
        if kind == 0:
            for i in range(8): t.rect(30 + i * 22, y + 4, 48 + i * 22, y + h - 7, (25, 25, 28), 120); t.rect(33 + i * 22, y + h - 12, 37 + i * 22, y + h - 9, (80, 230, 110))
        elif kind == 1:
            for i in range(24): t.rect(24 + i * 8, y + 7, 30 + i * 8, y + 14, (10, 10, 10), 60); t.rect(25 + i * 8, y + 3, 28 + i * 8, y + 5, R.choice([(80, 230, 110), (240, 170, 40), (30, 60, 30)]))
        else:
            for i in range(30): t.rect(60 + i * 6, y + 5, 62 + i * 6, y + h - 8, (15, 15, 15), 60)
            t.circ(30, y + h / 2 - 1, 4, (90, 160, 255)); t.circ(44, y + h / 2 - 1, 3, (80, 230, 110))
        y += h


@tile('vent', 1, 1, 1, rough=.6, seed=25)
def _(t): t.rect(0, 0, 128, 128, (128, 128, 128)); vents(t, 12, 14, 104, 104, 8)
@tile('grille', 1, 1, 1, rough=.6, seed=26)
def _(t):
    for i in range(12):
        for j in range(12): t.circ(10 + i * 9.8 + (j % 2) * 2, 10 + j * 9.8, 3.2, (15, 15, 15), 30, .9)
@tile('hazard', 2, 1, 2, rough=.5, seed=27)
def _(t):
    t.rect(0, 0, 256, 128, (205, 160, 30))
    for i in range(-4, 10): t.poly([(i * 48, 128), (i * 48 + 24, 128), (i * 48 + 88, 0), (i * 48 + 64, 0)], (25, 25, 25))
    t.age(.12, .3)
@tile('warn', 1, 1, 2, rough=.5, seed=28)
def _(t):
    t.rect(0, 0, 128, 128, (200, 196, 180)); t.poly([(64, 8), (122, 104), (6, 104)], (20, 20, 20)); t.poly([(64, 22), (110, 97), (18, 97)], (215, 165, 25))
    t.poly([(70, 42), (52, 72), (64, 72), (58, 92), (78, 64), (66, 64)], (20, 20, 20)); t.text(34, 109, '高压危险', 12, (150, 25, 20), width=2); t.age(.1, .4)
@tile('plate', 2, 1, 5, rough=.35, seed=29)
def _(t):
    t.rect(0, 0, 256, 128, (150, 140, 115)); t.rect(8, 8, 248, 120, (60, 55, 45), 100, outline=True, width=3); screws(t, 16, 5)
    t.text(70, 20, '无线电技术', 20, (40, 36, 30), width=3, z=100); t.lines(34, 56, 222, 108, (50, 45, 38), 10, 4); t.age(.1)
@tile('stencil', 2, 1, 1, rough=.6, seed=30)
def _(t): t.text(40, 36, '注意', 56, (40, 40, 40), 2.2); t.age(.06)


# ---------------------------------------------------------------- paper and books
def page(t, kind):
    t.rect(0, 0, t.w, t.h, (226, 222, 210)); ink = (55, 55, 60)
    if kind == 0:
        t.text(88, 22, '通知', 16, (150, 30, 25), 4); t.line([(24, 50), (232, 50)], (150, 30, 25), width=2)
        for j in range(14): t.text(26 + (16 if j % 5 == 0 else 0), 62 + j * 12, t.rng.randint(14, 22) if j % 5 == 4 else 24 - (2 if j % 5 == 0 else 0), 7, ink, width=.8)
        t.circ(190, 215, 22, (180, 40, 35), outline=True, width=3); t.poly([(190 + math.cos(a) * (10 if i % 2 == 0 else 4), 215 + math.sin(a) * (10 if i % 2 == 0 else 4)) for i, a in enumerate(np.linspace(-math.pi / 2, math.pi * 1.5, 11)[:-1])], (180, 40, 35))
    elif kind == 1:
        t.lines(24, 20, 150, 30, ink, 12, 6)
        for i in range(6): t.line([(24 + i * 41, 44), (24 + i * 41, 150)], ink)
        for j in range(9): t.line([(24, 44 + j * 13.25), (229, 44 + j * 13.25)], ink)
        t.lines(28, 49, 225, 148, (90, 90, 100), 13.25, 3)
        t.line([(30, 165), (30, 235), (140, 235)], ink, width=1.5); t.line([(30 + i * 10, 230 - 60 * (1 - math.exp(-i / 3))) for i in range(11)], (40, 60, 150), width=2)
        t.lines(155, 165, 232, 235, ink, 8, 2.5)
    elif kind == 2:  # manuscript grid paper
        for j in range(12):
            for i in range(14):
                x, y = 23 + i * 15, 20 + j * 18; t.rect(x, y, x + 15, y + 14, (190, 110, 100), outline=True, width=.6)
                if t.rng.random() < .85: t.glyph(x + 3, y + 2.5, 9, (35, 45, 100), 1.1)
    else:  # newspaper
        t.text(16, 12, '人民日报', 26, (150, 30, 25), width=4); t.line([(14, 46), (242, 46)], ink, width=2)
        t.text(16, 54, '科学研究工作生产建设', 13, ink, width=2); t.rect(140, 80, 240, 150, (120, 120, 118)); t.ell(165, 90, 205, 135, (70, 70, 70)); t.rect(150, 125, 230, 150, (90, 90, 90))
        for c in range(4): t.lines(16 + c * 58, 80 if c < 2 else 158, 66 + c * 58, 244, (95, 95, 98), 5, 2)
    t.age(.03, .2)


for i, n in enumerate(('doc', 'doc2', 'manuscript', 'news')): tile(n, 2, 2, 2, rough=.85, seed=40 + i)(lambda t, i=i: page(t, i))


@tile('folder', 2, 2, 2, rough=.85, seed=45)
def _(t):
    t.rect(0, 0, 256, 256, (186, 152, 98)); ink = (120, 40, 30)
    t.rect(30, 30, 226, 226, ink, outline=True, width=2); t.text(78, 48, '档案资料', 22, ink, width=3)
    for j in range(6): t.line([(50, 100 + j * 20), (206, 100 + j * 20)], ink, width=1); t.text(54, 86 + j * 20, ['编号', '单位', '姓名', '日期', '文件', '记录'][j], 10, ink); t.text(100, 87 + j * 20, t.rng.randint(3, 8), 9, (40, 45, 90), width=1)
    t.rect(160, 8, 240, 26, (150, 30, 25)); t.age(.07, .35)
@tile('scroll', 2, 2, 2, rough=.85, seed=46)
def _(t):
    t.rect(0, 0, 256, 256, (196, 168, 116))
    for i in range(11):
        x = 222 - i * 20; t.line([(x + 17, 16), (x + 17, 240)], (150, 90, 60), width=.8); t.text(x, 22, t.rng.randint(8, 12) if i % 4 else 12, 14, (40, 30, 25), 1.28, 1.8, True)
    t.rect(18, 200, 44, 226, (160, 40, 30)); t.age(.1, .5)
@tile('pages', 1, 1, 2, rough=.9, seed=47)
def _(t):
    t.rect(0, 0, 128, 128, (214, 204, 180))
    for i in range(0, 128, 2): v = t.rng.randint(170, 225); t.rect(0, i, 128, i + 1.5, (v, v - 10, v - 32), v - 60)
    t.age(.06, .3)
@tile('label', 1, 1, 2, rough=.8, seed=48)
def _(t):
    t.rect(0, 0, 128, 128, (222, 216, 198)); t.rect(8, 14, 120, 114, (60, 70, 120), outline=True, width=3)
    for j in range(3): t.line([(16, 48 + j * 28), (112, 48 + j * 28)], (120, 120, 150)); t.text(20, 28 + j * 28, t.rng.randint(3, 5), 15, (30, 35, 70), width=2)
    t.age(.06, .3)


BOOKC = [(104, 44, 38), (40, 62, 96), (48, 82, 58), (150, 118, 62), (58, 52, 48), (190, 180, 156), (120, 70, 40), (70, 96, 110), (130, 40, 36), (86, 60, 80), (160, 150, 120), (36, 44, 52)]


def spine(t, x, w, c, style):
    R = t.rng; h = t.h; t.rect(x, 0, x + w, h, c, 160)
    light = sum(c) > 420; fg = (50, 40, 35) if light else (205, 175, 100) if style < 2 else (225, 220, 205)
    g = min(w * .62, 22); cx = x + (w - g) / 2
    title = R.choice([q for q in WORDS if len(q) in (4, 5) and q not in ('高压危险', '小心触电', '红岸基地', '机密文件')])
    if style == 0:
        for y in (.08, .12, .86, .9): t.rect(x + 2, h * y, x + w - 2, h * y + 3, fg, 200, .35)
        t.rect(x + 4, h * .18, x + w - 4, h * .42, tuple(v // 2 for v in c), 170); t.text(cx, h * .2, title[:2], g, (210, 180, 100), width=max(1.5, g * .12), vert=True)
        for y in (.55, .7): t.rect(x, h * y, x + w, h * y + 5, tuple(min(255, v + 20) for v in c), 230)
    elif style == 1:
        t.rect(x, 0, x + w, h * .1, fg); t.text(cx, h * .2, title, g, fg, width=max(1.5, g * .12), vert=True); t.circ(x + w / 2, h * .9, g * .35, fg)
    elif style == 2:
        t.rect(x, h * .15, x + w, h * .3, (220, 215, 200)); t.rect(x, h * .75, x + w, h * .8, R.choice(BOOKC)); t.text(cx + 2, h * .34, title[:4], g * .8, fg, width=max(1.5, g * .12), vert=True)
    else:
        t.rect(x + w * .2, h * .08, x + w * .8, h * .55, (225, 218, 196)); t.text(cx + g * .1, h * .11, title[:4], g * .8, (40, 35, 30), width=max(1.2, g * .1), vert=True)
        t.rect(x + w * .25, h * .88, x + w * .75, h * .96, (230, 228, 220))


@tile('spines', 8, 2, 2, rough=.65, seed=50)
def _(t):  # 32 spines, each 32 x 256
    for i in range(32): spine(t, i * 32, 32, BOOKC[(i * 5 + i // 12) % 12], i % 4)
    a = t.arr(); u = (np.arange(t.W) / (32 * SS)) % 1; sh = .62 + .45 * np.sin(u * np.pi) ** .6
    t.put(a * sh[None, :, None]); t.putz(t.zarr() * .3 + (np.sin(u * np.pi) * 150)[None, :]); t.age(.07)


@tile('cover', 2, 2, 1, rough=.6, seed=51)
def _(t):
    t.rect(0, 0, 256, 256, (128, 128, 128)); t.rect(14, 0, 20, 256, (95, 95, 95), 80)
    t.rect(36, 16, 240, 240, (190, 180, 150), 170, .4, outline=True, width=3); t.rect(44, 24, 232, 232, (170, 165, 140), 160, outline=True, width=1.5)
    t.text(76, 60, '物理学报', 26, (215, 205, 170), width=4, z=190); t.circ(138, 160, 26, (190, 180, 150), 170, outline=True, width=3); t.age(.08, .4)
@tile('cover2', 2, 2, 2, rough=.6, seed=52)
def _(t):
    t.rect(0, 0, 256, 256, (214, 206, 186)); t.rect(0, 150, 256, 256, (60, 90, 110)); t.rect(0, 140, 256, 150, (170, 60, 40))
    t.text(50, 40, '天文研究', 32, (40, 40, 45), width=5); t.lines(60, 100, 196, 120, (90, 90, 90), 10, 4); t.circ(128, 200, 24, (214, 206, 186), outline=True, width=3); t.age(.06, .3)
@tile('carton', 2, 2, 2, rough=.9, seed=53)
def _(t):
    t.rect(0, 0, 256, 256, (170, 138, 96)); t.rect(0, 0, 256, 50, (158, 126, 86), 170); t.line([(0, 50), (256, 50)], (90, 70, 45), 60, width=3)
    t.rect(40, 90, 216, 200, (90, 60, 40), outline=True, width=3); t.text(70, 104, '档案资料', 24, (110, 50, 35), width=4)
    for j in range(3): t.line([(56, 150 + j * 16), (200, 150 + j * 16)], (90, 60, 40), width=1.5); t.text(64, 139 + j * 16, t.rng.randint(4, 10), 9, (40, 40, 70), width=1.2)
    t.rect(108, 214, 148, 232, (50, 38, 25), 40, radius=8); t.age(.1, .4)


# ---------------------------------------------------------------- small things
@tile('rotary', 1, 1, 2, rough=.3, seed=60)
def _(t):
    t.rect(0, 0, 128, 128, (20, 20, 20)); t.circ(64, 64, 62, (215, 210, 195), 140, .3)
    for i in range(10):
        a = math.radians(-300 + i * 28 + 60); x, y = 64 + math.cos(a) * 44, 64 + math.sin(a) * 44
        t.circ(x, y, 10, (30, 30, 30), 60); t.glyph(x - 6, y - 6, 12, (220, 220, 210), ch=str((i + 1) % 10))
    t.circ(64, 64, 24, (235, 230, 215), 160); t.circ(64, 64, 24, (150, 30, 25), outline=True, width=2); t.text(50, 59, '114', 10, (60, 60, 60), .9)
    t.line([(88, 100), (104, 116)], (170, 170, 170), 240, .2, width=7)
@tile('cassette', 2, 1, 2, rough=.4, seed=61)
def _(t):
    t.rect(0, 0, 256, 128, (45, 45, 48)); t.rect(70, 20, 240, 110, (15, 15, 15), 90, .15, radius=6); t.rect(90, 36, 220, 90, (200, 190, 160), 110)
    for x in (125, 185): t.circ(x, 63, 12, (40, 30, 25)); t.circ(x, 63, 6, (220, 220, 220))
    for i in range(5):
        for j in range(9): t.circ(14 + i * 10, 22 + j * 10, 3, (10, 10, 10), 50)
    t.circ(236, 12, 4, (220, 30, 20))
@tile('bottlelabel', 1, 1, 2, rough=.6, seed=62)
def _(t):
    t.rect(0, 0, 128, 128, (225, 218, 196)); t.rect(6, 6, 122, 122, (160, 30, 25), outline=True, width=5); t.circ(64, 60, 34, (170, 35, 30)); t.glyph(46, 42, 36, (230, 200, 120), 5, ch='酒'); t.lines(30, 102, 98, 112, (60, 60, 60), 6, 3); t.age(.08, .3)
@tile('numberplate', 2, 1, 2, rough=.4, seed=63)
def _(t):
    t.rect(0, 0, 256, 128, (25, 60, 140)); t.rect(6, 8, 250, 120, (230, 230, 230), outline=True, width=4, radius=8)
    t.glyph(18, 44, 36, (235, 235, 235), 5, ch='京')
    for i, ch in enumerate('A70318'): t.glyph(40 + i * 28 + (8 if i else 0), 34, 56, (235, 235, 235), ch=ch)
    t.age(.06, .3)
@tile('headlamp', 2, 1, 5, rough=.1, seed=64)
def _(t):
    t.rect(0, 0, 256, 128, (150, 152, 155))
    for x in (70, 180):
        for k in range(8): v = 120 + k * 15; t.circ(x, 64, 56 - k * 6, (v, v, v), 100 + k * 15)
        t.circ(x, 64, 10, (250, 245, 230))
    for i in range(0, 256, 8): t.line([(i, 0), (i, 128)], None, 200, width=2)
@tile('cargrille', 4, 1, 2, rough=.5, seed=65)
def _(t):
    t.rect(0, 0, 512, 128, (12, 12, 12), 40)
    for j in range(7): t.rect(0, 8 + j * 17, 512, 16 + j * 17, (60, 60, 62), 220, .35)
    t.rect(0, 0, 512, 127, (150, 150, 150), 240, .25, outline=True, width=6)
@tile('doily', 2, 2, 2, rough=.9, seed=66)
def _(t):  # crocheted antimacassar
    t.rect(0, 0, 256, 256, (150, 140, 125), 90); c = (232, 228, 216)
    for k in range(1, 9): t.circ(128, 128, k * 15, c, 200, outline=True, width=5)
    for i in range(24):
        a = i / 24 * math.tau; t.line([(128, 128), (128 + math.cos(a) * 125, 128 + math.sin(a) * 125)], c, 200, width=4)
    for i in range(12):
        a = i / 12 * math.tau; t.circ(128 + math.cos(a) * 80, 128 + math.sin(a) * 80, 16, c, 220, outline=True, width=6)
    t.circ(128, 128, 22, c, 220)
@tile('plaid', 2, 2, 1, rough=.9, seed=67)
def _(t):
    y, x = np.mgrid[0:t.H, 0:t.W] / t.W
    def band(u): u = (u * 2) % 1; return .75 + .35 * (u < .3) - .3 * ((u > .55) & (u < .62)) + .25 * ((u > .8) & (u < .83))
    tw = ((x * 128 + y * 128).astype(int) % 2)
    v = np.where(tw, band(x), band(y)) * .5; t.put(np.dstack([v * 1.05, v, v * .95])); t.putz(100 + tw * 50)
@tile('fret', 4, 1, 1, rough=.5, seed=68)
def _(t):  # key-fret border
    t.rect(0, 0, 512, 128, (80, 80, 80), 70); c = (190, 190, 190)
    t.rect(0, 8, 512, 18, c, 200); t.rect(0, 110, 512, 120, c, 200)
    for i in range(8):
        x = i * 64; t.line([(x, 100), (x + 52, 100), (x + 52, 30), (x + 12, 30), (x + 12, 80), (x + 34, 80), (x + 34, 52), (x + 26, 52)], c, 200, width=9)
        t.line([(x + 52, 100), (x + 64, 100)], c, 200, width=9)
@tile('carving', 2, 2, 1, rough=.5, seed=69)
def _(t):  # a carved medallion in relief only
    im = orn(2, 3); t.c = im.resize((t.W, t.H)); l = t.arr() @ np.float32([.3, .59, .11])
    l = cv2.GaussianBlur(l, (0, 0), 1.5); v = .3 + np.clip(l * 1.3, 0, .6); t.put(np.dstack([v, v, v])); t.putz(60 + l * 300); t.k = 3
@tile('stars', 4, 2, 5, rough=.35, seed=70)
def _(t):  # engraved celestial sphere
    t.rect(0, 0, 512, 256, (176, 108, 66)); d = (90, 52, 32)
    for i in range(24): t.line([(i * 512 / 24, 0), (i * 512 / 24, 256)], d, 80, .6, width=1.5 if i % 3 else 3)
    for j in range(1, 12): t.line([(0, j * 256 / 12), (512, j * 256 / 12)], d, 80, .6, width=1.5 if j % 3 else 3)
    t.line([(x, 128 + 50 * math.sin(x / 512 * math.tau)) for x in range(0, 513, 8)], (60, 34, 20), 60, .6, width=4)
    for _ in range(26):
        x, y = t.rng.uniform(10, 500), t.rng.uniform(30, 226); P = [(x, y)]
        for _ in range(t.rng.randint(3, 6)): x += t.rng.uniform(-22, 22); y += t.rng.uniform(-16, 16); P.append((x, y))
        t.line(P, (110, 64, 40), 100, width=1.2)
        for p in P: t.circ(*p, t.rng.uniform(1.5, 3.5), (240, 200, 130), 220, .2)
    t.age(.12)
@tile('scale', 4, 1, 1, rough=.4, seed=71)
def _(t):  # graduated band
    t.rect(0, 0, 512, 128, (140, 140, 140)); d = (50, 50, 50)
    t.rect(0, 6, 512, 12, d, 80); t.rect(0, 116, 512, 122, d, 80)
    for i in range(64): t.rect(i * 8, 12, i * 8 + 2, 12 + (40 if i % 8 == 0 else 26 if i % 4 == 0 else 14), d, 80)
    for i in range(8): t.text(i * 64 + 14, 70, str(i * 10 + 10), 28, d, .7, z=80)
@tile('drumskin', 2, 2, 2, rough=.6, seed=72)
def _(t):
    t.rect(0, 0, 256, 256, (200, 176, 130)); y, x = (np.mgrid[0:t.H, 0:t.W] / t.W - .5) * 2; r = np.hypot(x, y)
    t.put(t.arr() * (.75 + .25 * np.clip(r * 1.6, 0, 1))[..., None]); t.circ(128, 128, 112, (140, 40, 30), outline=True, width=5); t.circ(128, 128, 100, (140, 40, 30), outline=True, width=2); t.age(.1)
@tile('coals', 2, 2, 3, rough=.9, seed=73)
def _(t):
    from scipy.spatial import cKDTree
    S = 256; p = t.np.random((70, 2)) * S; y, x = np.mgrid[0:S, 0:S]; d, i = cKDTree(p).query(np.stack([x.ravel(), y.ravel()], 1), 2)
    e = (d[:, 1] - d[:, 0]).reshape(S, S); heat = t.np.random(70)[i[:, 0]].reshape(S, S)
    v = np.exp(-e / 7) * 1.3 + (heat > .4) * .6 * np.exp(-d[:, 0].reshape(S, S) / 16) + .12
    r = np.hypot(x - S / 2, y - S / 2) / (S / 2); v = v * np.clip(1.3 - r * .8, .2, 1)
    a = np.dstack([v * 1.3, v * v * .6, v ** 3 * .15]); t.put(cv2.resize(a.astype(np.float32), (t.W, t.H)))
@tile('core', 2, 2, 3, rough=.1, seed=74)
def _(t):  # glow behind a reactor port
    y, x = (np.mgrid[0:t.H, 0:t.W] / t.W - .5) * 2; r = np.hypot(x, y); a = np.arctan2(y, x)
    n = t.noise(30) * .5 + t.noise(10) * .3
    v = .3 + .3 * (1 - r).clip(0) + np.exp(-(r / .45) ** 2) * 1.0 + np.exp(-((r - .7) / .03) ** 2) * .5 + (np.abs(np.sin(a * 6 + n)) ** 30) * .5 * (r < .8) + n * .08
    v = v * (r < .97); t.put(np.dstack([v * .3, v * .8, v]))
@tile('dishface', 4, 4, 2, rough=.45, seed=75)
def _(t):  # reflector seen along its axis
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1; r = np.hypot(x, y); a = (np.arctan2(y, x) / math.tau) % 1
    rings = np.array([0, .12, .3, .48, .66, .83, 1.01]); k = np.clip(np.searchsorted(rings, r) - 1, 0, 5)
    cnt = np.array([8, 16, 24, 32, 48, 48])[k]; seg = np.floor(a * cnt).astype(int)
    tone = t.np.normal(0, 1, (6, 48))[k, seg]
    fr = (r - rings[k]) / (rings[k + 1] - rings[k]); fa = (a * cnt) % 1
    dr = np.minimum(fr, 1 - fr) * (rings[k + 1] - rings[k]) * S / 2; da = np.minimum(fa, 1 - fa) / cnt * math.tau * r * S / 2
    d = np.minimum(dr, da); seam = np.clip(1.8 - d, 0, 1)
    n = cv2.resize(t.np.standard_normal((16, 16)).astype(np.float32), (S, S), interpolation=cv2.INTER_CUBIC)
    st = t.np.standard_normal(400); streak = cv2.GaussianBlur(st[None].astype(np.float32), (0, 0), 1.5)[0][(a * 400).astype(int) % 400]
    v = .80 + tone * .025 + n * .02 - seam * .3 - np.clip(streak, 0, 2) * .04 * r - np.clip(1 - r * 3, 0, 1) * .12
    v = np.where(r < .12, .45, v)
    c = np.dstack([v, v, v * .98]); t.put(cv2.resize(c.astype(np.float32), (t.W, t.H)))
    t.putz(cv2.resize((150 - seam * 100 + tone * 12 + np.sin(fr * np.pi) * np.sin(fa * np.pi) * 20).astype(np.float32), (t.W, t.H)))
    t.putr(cv2.resize((.42 + tone * .06 + seam * .3).astype(np.float32), (t.W, t.H)))
@tile('endgrain', 1, 1, 2, rough=.8, seed=76)
def _(t):
    y, x = (np.mgrid[0:t.H, 0:t.W] / t.W - .5) * 2; n = t.noise(30); r = np.hypot(x + .05, y) + n * .03
    ring = (np.sin(r * 70) * .5 + .5) ** 2; v = .85 - ring * .18 - (r > .9) * .5
    a = np.arctan2(y, x); crack = (np.abs(np.sin(a * 1.5 + .3)) < .02) & (r > .25); v = v - crack * .5
    t.put(np.dstack([v * .85, v * .68, v * .48])); t.putz(128 - ring * 30 - crack * 80)
@tile('shade', 1, 1, 3, rough=.9, seed=77)
def _(t):  # lamplight through a pleated shade
    y, x = np.mgrid[0:t.H, 0:t.W] / t.W; v = (.55 + .45 * np.sin(y * np.pi)) * (.85 + .15 * np.sin(x * np.pi * 32))
    v = v * np.where((y < .06) | (y > .94), .4, 1); t.put(np.dstack([v, v * .72, v * .4]))


LATE = []


def late(name, w, h, mode=2, **k):
    def deco(f): LATE.append((name, w, h, mode, f, k)); return f
    return deco


import sys, atlas_hand
atlas_hand.add(sys.modules[__name__])


def pack():
    occ = np.zeros((NH // U, N // U), bool); place = {}
    big = lambda q: (-q[2] * q[1], -q[2])
    for name, w, h, *_ in sorted(TILES, key=big) + sorted(LATE, key=lambda q: (-q[2], -q[1])):
        for y in range(NH // U - h + 1):
            for x in range(N // U - w + 1):
                if not occ[y:y + h, x:x + w].any(): occ[y:y + h, x:x + w] = True; place[name] = (x, y); break
            if name in place: break
        else: raise SystemExit(f'atlas full at {name}')
    return place


def main():
    os.makedirs(OUT, exist_ok=True); place = pack()
    C = np.full((NH, N, 3), .5, np.float32); Nn = np.zeros((NH, N, 3), np.float32); Nn[...] = (.5, .5, .6); meta = {}
    P = 4
    for name, w, h, mode, f, k in TILES + LATE:
        W, H = w * U, h * U; t = Tile(W, H, **k); f(t); c, n = t.done()
        x, y = place[name][0] * U, place[name][1] * U
        for dst, src in ((C, c), (Nn, n)):
            small = cv2.resize(src, (W - 2 * P, H - 2 * P), interpolation=cv2.INTER_AREA)
            dst[y:y + H, x:x + W] = cv2.copyMakeBorder(small, P, P, P, P, cv2.BORDER_REPLICATE)
        meta[name] = [round((x + P + 1) / N, 5), round((y + P + 1) / NH, 5), round((x + W - P - 1) / N, 5), round((y + H - P - 1) / NH, 5), mode]
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im(C).save(f'{OUT}/atlas.webp', quality=82, method=5); im(Nn).save(f'{OUT}/atlas_n.webp', quality=75, method=5)
    json.dump(meta, open(f'{here}/atlas.json', 'w'), indent=0)
    if os.environ.get('PREVIEW'): im(C).save(os.environ['PREVIEW'], quality=85)


if __name__ == '__main__': main()
