"""Ornament atlas for the buildings of the outdoor sets (js/world/exteriors_arch.js): painted beams, lattice doors,
glazing, stained glass, carved panels and signs. Photographic cells come from generated sheets in src/ext_*.webp;
the rest is drawn here. Lettering uses Noto Sans/Serif CJK (OFL).

orn.webp     albedo
orn_d.webp   normal x, normal y, roughness"""
import json, math, os
from urllib import request
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/three-body-problem')
OUT = os.environ.get('AM_OUT', os.path.join(GAME, 'assets')) + '/ext'
FONTS = os.environ.get('AM_FONTS', '/tmp/fonts')
os.makedirs(FONTS, exist_ok=True)
S = 2048
rng = np.random.default_rng(11)


def font(kind, size):
    name = {'serif': 'Serif/SubsetOTF/SC/NotoSerifSC-Bold.otf', 'sans': 'Sans/SubsetOTF/SC/NotoSansSC-Bold.otf'}[kind]
    p = f'{FONTS}/{kind}.otf'
    if not os.path.exists(p):
        open(p, 'wb').write(request.urlopen(request.Request('https://github.com/notofonts/noto-cjk/raw/main/' + name, headers={'User-Agent': 'labs'}), timeout=300).read())
    return ImageFont.truetype(p, size)


def noise(w, h, s=8, seed=None):
    r = np.random.default_rng(seed) if seed is not None else rng
    n = cv2.GaussianBlur(r.standard_normal((h, w)).astype(np.float32), (0, 0), s)
    return n / (n.std() + 1e-6)


def hexc(c): return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


class Cell:
    """A drawing with matching height and roughness layers."""
    def __init__(s, w, h, bg='#000000', ht=.5, ro=.6, ss=2):
        s.w, s.h, s.ss = w, h, ss
        s.c = Image.new('RGB', (w * ss, h * ss), bg); s.t = Image.new('L', (w * ss, h * ss), int(ht * 255)); s.r = Image.new('L', (w * ss, h * ss), int(ro * 255))
        s.dc, s.dt, s.dr = ImageDraw.Draw(s.c), ImageDraw.Draw(s.t), ImageDraw.Draw(s.r)

    def _do(s, fn, pts, col, ht, ro, **k):
        P = [v * s.ss for v in pts] if not isinstance(pts[0], (tuple, list)) else [(a * s.ss, b * s.ss) for a, b in pts]
        if 'width' in k: k['width'] = max(1, int(k['width'] * s.ss))
        for d, v in ((s.dc, col), (s.dt, None if ht is None else int(ht * 255)), (s.dr, None if ro is None else int(ro * 255))):
            if v is None: continue
            getattr(d, fn)(P, fill=v, **k)

    def rect(s, x0, y0, x1, y1, col, ht=None, ro=None): s._do('rectangle', [x0, y0, x1, y1], col, ht, ro)
    def ell(s, x, y, rx, ry, col, ht=None, ro=None): s._do('ellipse', [x - rx, y - ry, x + rx, y + ry], col, ht, ro)
    def poly(s, pts, col, ht=None, ro=None): s._do('polygon', list(pts), col, ht, ro)
    def line(s, pts, col, w=2, ht=None, ro=None): s._do('line', list(pts), col, ht, ro, width=w, joint='curve')

    def text(s, x, y, t, size, col, kind='sans', ht=None, ro=None, vertical=False, gap=1.1):
        f = font(kind, size * s.ss)
        items = [(x, y + (i - (len(t) - 1) / 2) * size * gap, ch) for i, ch in enumerate(t)] if vertical else [(x, y, t)]
        for X, Y, T in items:
            for d, v in ((s.dc, col), (s.dt, None if ht is None else int(ht * 255)), (s.dr, None if ro is None else int(ro * 255))):
                if v is not None: d.text((X * s.ss, Y * s.ss), T, font=f, fill=v, anchor='mm')

    def out(s, grain=.05, bump=3.0, ao=.5):
        c = np.asarray(s.c.resize((s.w, s.h), Image.LANCZOS)).astype(np.float32) / 255
        t = np.asarray(s.t.resize((s.w, s.h), Image.LANCZOS)).astype(np.float32) / 255
        r = np.asarray(s.r.resize((s.w, s.h), Image.LANCZOS)).astype(np.float32) / 255
        n = noise(s.w, s.h, 1.2) * .4 + noise(s.w, s.h, 12) * .6
        c = c * (1 + n[..., None] * grain)
        tb = cv2.GaussianBlur(t, (0, 0), 1.0)
        cav = np.clip((cv2.GaussianBlur(t, (0, 0), 4) - tb) * 3, 0, 1)
        c = c * (1 - cav[..., None] * ao)
        gx = cv2.Sobel(tb, cv2.CV_32F, 1, 0, ksize=3) * bump / 4; gy = cv2.Sobel(tb, cv2.CV_32F, 0, 1, ksize=3) * bump / 4
        nn = np.dstack([-gx, gy, np.ones_like(gx)]); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
        return np.clip(c, 0, 1), np.dstack([nn[..., 0] * .5 + .5, nn[..., 1] * .5 + .5, r])


cells = {}


def cell(name, c, **k): cells[name] = c.out(**k)


GOLD, BLUE = '#c9a040', '#2c4f8a'


# rafter soffit: rows of rafters seen from below
c = Cell(256, 256, '#3a1a12', .2, .7)
for i in range(8):
    c.rect(i * 32 + 6, 0, i * 32 + 24, 256, '#2a5a4a', .8); c.rect(i * 32 + 6, 236, i * 32 + 24, 256, BLUE, .8); c.ell(i * 32 + 15, 246, 5, 5, GOLD, .9, .35)
cell('soffit', c, grain=.1)


# frieze of dentils / meander
c = Cell(512, 64, '#b8b4aa', .4, .7)
for i in range(8):
    x = i * 64; c.line([(x + 4, 54), (x + 4, 10), (x + 54, 10), (x + 54, 44), (x + 20, 44), (x + 20, 26), (x + 38, 26)], '#d4d0c6', 7, .8)
cell('meander', c, grain=.06, bump=5, ao=.8)

# air conditioner
c = Cell(128, 128, '#c8c6c0', .6, .5); c.ell(52, 64, 40, 40, '#2a2a2a', .3)
for i in range(-36, 40, 8): c.line([(52 + i, 30), (52 + i, 98)], '#a0a0a0', 2, .6)
for i in range(6): c.rect(102, 20 + i * 10, 120, 24 + i * 10, '#8a8a88', .4)
cell('ac', c, grain=.1)

# clock
c = Cell(128, 128, '#e0dcc8', .5, .4); c.ell(64, 64, 62, 62, '#222222', .8); c.ell(64, 64, 56, 56, '#e8e4d4', .5)
for i in range(12): t = i / 12 * math.tau; c.line([(64 + math.cos(t) * 44, 64 + math.sin(t) * 44), (64 + math.cos(t) * 52, 64 + math.sin(t) * 52)], '#222222', 4)
c.line([(64, 64), (64 + 30 * math.sin(2.7), 64 - 30 * math.cos(2.7))], '#111111', 6); c.line([(64, 64), (64 + 44 * math.sin(.9), 64 - 44 * math.cos(.9))], '#111111', 4)
cell('clock', c)


def sign(name, text, w=512, h=128, bg='#7a1a14', fg='#f0d890', kind='sans', size=None, vertical=False, border=None):
    c = Cell(w, h, bg, .4, .5)
    if border: c.rect(0, 0, w, h, border, .7, .4); c.rect(8, 8, w - 8, h - 8, bg, .4, .5)
    size = size or int(min((h if not vertical else w) * .66, ((w if not vertical else h) - 30) / max(1, len(text)) * .95))
    c.text(w / 2, h / 2, text, size, fg, kind, .6, .4, vertical)
    cell(name, c, grain=.1, bump=1)


sign('s_church', '天主堂', 384, 128, '#8a8680', '#3a3836', 'serif', border='#a8a49c')
sign('s_num', '甲 17 号', 256, 128, '#1c3a7a', '#f0f0f0', border='#f0f0f0')
sign('s_mil', '军事管理区 禁止入内', 512, 96, '#e8e4d8', '#a01810', border='#a01810')
sign('s_shop1', '百货商场', 512, 128, '#8a1a14', '#f0c860', 'serif')
sign('s_shop2', '古籍书店', 512, 128, '#1c4a3a', '#f0f0e8', 'serif')
sign('s_shop3', '老字号饭庄', 512, 128, '#1a1a1a', '#e0b050', 'serif')
sign('s_shop4', '银行', 256, 128, '#a01a1a', '#ffffff')
sign('s_v1', '照相馆', 96, 384, '#1c3a7a', '#ffffff', vertical=True)
sign('s_v2', '旅社', 96, 256, '#c8a020', '#7a1010', vertical=True)
sign('s_obs', '密云射电天文观测站', 512, 96, '#e8e4d8', '#1a1a1a', 'serif')
sign('s_plan', '天文馆', 384, 128, '#101820', '#d8e8ff', 'serif')
sign('s_sport', '发展体育运动 增强人民体质', 1024, 96, '#8a2a20', '#e8e0d0')
sign('s_road', '河北  60 km', 384, 144, '#1a6a3a', '#ffffff', size=64, border='#ffffff')
sign('s_road2', '河北  20 km', 384, 144, '#1a6a3a', '#ffffff', size=64, border='#ffffff')
sign('s_temple', '静心寺', 384, 160, '#1a2440', '#d8b050', 'serif', border='#b08a30')
sign('s_palace', '承光门', 384, 160, '#1a2c5a', '#d8b050', 'serif', border='#b08a30')
sign('s_works', '安全生产', 512, 128, '#1c4a8a', '#ffffff')
sign('s_chai', '拆', 128, 128, '#8a847a', '#a01a14', size=90)
sign('s_couplet', '福', 128, 128, '#a01a14', '#e0b040', 'serif', size=96)

def photo(name, sheet, box, size, rough=.6, bump=2.0, gain=1.0, flip=False):
    im = Image.open(os.path.join(HERE, f'src/ext_{sheet}.webp')).convert('RGB').crop(box).resize(size, Image.LANCZOS)
    c = np.clip(np.asarray(im).astype(np.float32) / 255 * gain, 0, 1)
    if flip: c = c[:, ::-1].copy()
    l = cv2.GaussianBlur(c.mean(-1), (0, 0), 1.0)
    gx = cv2.Sobel(l, cv2.CV_32F, 1, 0, ksize=3) * bump / 2; gy = cv2.Sobel(l, cv2.CV_32F, 0, 1, ksize=3) * bump / 2
    nn = np.dstack([-gx, gy, np.ones_like(gx)]); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    r = np.clip(rough + (l - l.mean()) * -.3, .05, 1) if rough > .2 else np.full_like(l, rough)
    cells[name] = (c, np.dstack([nn[..., 0] * .5 + .5, nn[..., 1] * .5 + .5, r]))


for i in range(8):
    x, y = i % 4 * 320, i // 4 * 360
    photo(f'win{i}', 'windows', (x + 4, y + 4, x + 316, y + 356), (192, 224), .85 if i > 5 else .12, 1.5 if i > 5 else 0)
photo('beam', 'beams', (4, 14, 1276, 170), (1024, 128), .55, 1.5)
photo('beam2', 'beams', (4, 182, 1276, 346), (1024, 128), .55, 1.5)
photo('carving', 'beams', (320, 360, 660, 524), (384, 192), .7, 4, .95)
photo('gable', 'beams', (420, 530, 760, 698), (384, 192), .5, 2.5)
D8 = lambda i, a=0, b=0, c=1, d=1: (int(i % 4 * 320 + 8 + 304 * a), int(i // 4 * 360 + 8 + 344 * b), int(i % 4 * 320 + 8 + 304 * c), int(i // 4 * 360 + 8 + 344 * d))
photo('door', 'doors', D8(0, .04, 0, .96, 1), (160, 448), .5, 2.5)
photo('door2', 'doors', D8(1, .05, 0, .5, 1), (128, 384), .7, 2.5)
photo('gate', 'doors', D8(2, .03, 0, .97, 1), (256, 448), .5, 3)
photo('tdoor', 'doors', D8(3, .12, .3, .88, 1), (256, 384), .6, 3)
photo('stained', 'doors', D8(4, .2, .04, .7, .96), (160, 384), .15, .5, 1.5)
photo('louvre', 'doors', D8(5, .1, .05, .48, .95), (128, 256), .7, 3)
photo('gdoor', 'doors', D8(6, .05, .05, .95, .97), (256, 256), .3, 1.5)
photo('shutter', 'doors', D8(7), (256, 256), .5, 3)
photo('rose', 'misc', (140, 0, 500, 360), (320, 320), .2, 1, 1.6)
photo('shop', 'misc', (680, 20, 1240, 330), (448, 256), .15, 0)
photo('billboard', 'misc', (20, 380, 620, 700), (448, 224), .6, .3)
photo('billboard2', 'misc', (660, 380, 1260, 700), (448, 224), .6, .3)

# pack in shelves, tallest first
A = np.zeros((S, S, 3), np.float32); D = np.zeros((S, S, 3), np.float32); D[...] = (.5, .5, .7)
idx = {}; pad = 4; G = 8; occ = np.zeros((S // G, S // G), bool)
for name, (c, d) in sorted(cells.items(), key=lambda kv: -kv[1][0].shape[0] * kv[1][0].shape[1]):
    h, w = c.shape[:2]; gw, gh = -(-(w + pad * 2) // G), -(-(h + pad * 2) // G)
    ii = np.pad(occ.astype(int).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    free = (ii[gh:, gw:] - ii[:-gh, gw:] - ii[gh:, :-gw] + ii[:-gh, :-gw]) == 0
    assert free.any(), name
    gy, gx = np.argwhere(free)[0]; occ[gy:gy + gh, gx:gx + gw] = True; x, y = int(gx) * G, int(gy) * G
    for T, src in ((A, c), (D, d)): T[y:y + h + pad * 2, x:x + w + pad * 2] = np.pad(src, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
    idx[name] = [round((x + pad) / S, 5), round((y + pad) / S, 5), round(w / S, 5), round(h / S, 5)]
print('used', occ.mean())
Image.fromarray((A * 255).astype(np.uint8)).save(f'{OUT}/orn.webp', quality=85, method=5)
Image.fromarray((cv2.resize(D, (1024, 1024), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8)).save(f'{OUT}/orn_d.webp', quality=80, method=5)
open(os.path.join(GAME, 'js/gfx/exteriors_orn.js'), 'w').write('// Generated by tests/three-body-problem/art/exteriors_orn.py: cells of orn.webp as [u, v, width, height].\nexport const ORN = ' + json.dumps(idx, separators=(',', ':')) + ';\n')
