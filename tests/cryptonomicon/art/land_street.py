# Packs the window interiors rendered by land_rooms.py and paints the street atlas:
# period shop signs, doors, shutters, capiz windows, ironwork, awnings and curtains.
#   land_street.py <work dir> <rooms dir> <assets/ext/land> <street-atlas.js>
import sys, os, json, math, random, glob, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

work, rooms, out, man = sys.argv[1:5]
R = random.Random(11); G = np.random.default_rng(5)
FONTS = {'brush': 'yujiboku/YujiBoku-Regular.ttf', 'song': 'notoserifsc/NotoSerifSC%5Bwght%5D.ttf', 'deco': 'limelight/Limelight-Regular.ttf',
         'fat': 'abrilfatface/AbrilFatface-Regular.ttf', 'cond': 'oswald/Oswald%5Bwght%5D.ttf', 'serif': 'playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf',
         'gothic': 'delagothicone/DelaGothicOne-Regular.ttf', 'round': 'righteous/Righteous-Regular.ttf'}
def font(k, size):
    p = f'{work}/fonts/{k}.ttf'
    if not os.path.exists(p):
        os.makedirs(f'{work}/fonts', exist_ok=True); subprocess.run(['curl', '-sSfL', '-o', p, 'https://raw.githubusercontent.com/google/fonts/main/ofl/' + FONTS[k]], check=True)
    f = ImageFont.truetype(p, size)
    try: f.set_variation_by_axes([800 if k != 'cond' else 600])
    except Exception: pass
    return f

# ---------------------------------------------------------------- interiors
names = json.load(open(f'{rooms}/rooms.json')); C = 512
A = Image.new('RGB', (C * 4, C * 4))
for i, n in enumerate(names):
    a = np.asarray(Image.open(glob.glob(f'{rooms}/*_{n}.png')[0]).convert('RGB')).astype(np.float32) / 255
    a = np.clip(a * (.36 / max(a.mean(), .05)) ** .7, 0, 1)  # even out exposure
    A.paste(Image.fromarray((a * 255).astype(np.uint8)), (i % 4 * C, i // 4 * C))
A.save(f'{out}/rooms.webp', quality=80, method=6)

# ---------------------------------------------------------------- street atlas
S = 2048
col = np.zeros((S, S, 4), np.float32); hgt = np.zeros((S, S), np.float32); rgh = np.full((S, S), .6, np.float32)
RECT = {}
def noise(h, w, s, seed=None):
    g = (np.random.default_rng(seed) if seed is not None else G).normal(0, 1, (h, w)).astype(np.float32)
    g = ndimage.gaussian_filter(g, s, mode='wrap'); return g / (g.std() + 1e-6)
def tex(k, w, h, rot=False, zoom=1.0):
    im = Image.open(f'{work}/tex/{k}_c.jpg').convert('RGB')
    if rot: im = im.rotate(90)
    t = int(512 * zoom); im = im.resize((t, t)); a = np.asarray(im).astype(np.float32) / 255
    return np.tile(a, (h // t + 1, w // t + 1, 1))[:h, :w]
def lum(a): return a.mean(2)
def put(name, x, y, c, h=None, a=None, r=.6):
    H, W = c.shape[:2]
    col[y:y + H, x:x + W, :3] = np.clip(c, 0, 1); col[y:y + H, x:x + W, 3] = 1 if a is None else a
    hgt[y:y + H, x:x + W] = lum(c) * .3 if h is None else h; rgh[y:y + H, x:x + W] = r
    RECT[name] = [round(v, 5) for v in ((x + 1.5) / S, (y + 1.5) / S, (x + W - 1.5) / S, (y + H - 1.5) / S)]
def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def mask(w, h, fn):
    im = Image.new('L', (w * 2, h * 2)); fn(ImageDraw.Draw(im), 2); return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
def fit(k, text, w, h):
    s = int(h)
    while s > 8:
        f = font(k, s); b = f.getbbox(text)
        if b[2] - b[0] <= w and b[3] - b[1] <= h: return f
        s -= 2
    return font(k, 8)
def text(w, h, t, k, box=None):
    x0, y0, x1, y1 = box or (0, 0, w, h)
    def d(dr, m):
        f = fit(k, t, (x1 - x0) * m, (y1 - y0) * m); b = f.getbbox(t)
        dr.text(((x0 + x1) * m / 2 - (b[0] + b[2]) / 2, (y0 + y1) * m / 2 - (b[1] + b[3]) / 2), t, fill=255, font=f)
    return mask(w, h, d)
def vtext(w, h, t, k, pad=14):
    n = len(t); cell = (h - 2 * pad) / n; m = np.zeros((h, w), np.float32)
    for i, ch in enumerate(t): m = np.maximum(m, text(w, h, ch, k, (pad, pad + i * cell + 3, w - pad, pad + (i + 1) * cell - 3)))
    return m
def frame(w, h, i, t):
    m = np.zeros((h, w), np.float32); m[i:h - i, i:w - i] = 1; m[i + t:h - i - t, i + t:w - i - t] = 0; return m
def aged(c, ink, m, wear=.5, wood='walnut'):
    """Paint on a board: grain shows through, paint flakes, dirt gathers."""
    h, w = m.shape; g = lum(tex(wood, w, h, zoom=.8)); g = (g - g.mean()) / (g.std() + 1e-3)
    n1, n2 = noise(h, w, 12), noise(h, w, 2)
    flake = np.clip((n1 * .6 + n2 * .5 - (2.2 - wear * 1.6)) * 3, 0, 1)
    base = c * (1 + .08 * g[..., None]) * (1 + .07 * n1[..., None])
    o = base * (1 - m[..., None]) + ink * (1 + .05 * n2[..., None]) * m[..., None]
    o = o * (1 - flake[..., None] * .7) + np.array([.32, .25, .18]) * (1 + .2 * g[..., None]) * flake[..., None] * .7
    yy = np.linspace(0, 1, h)[:, None]; streak = noise(h, w, (20, 2))
    o *= (1 - .12 * wear * np.clip(streak, 0, 2)[..., None]) * (1 - .1 * yy[..., None] * wear)
    return o, m * .5 + g * .05 - flake * .3

# horizontal fascias 512x96: 4 columns
FASCIA = [('cn0', '濟生堂藥號', 'brush', '1c1410', 'd8b060'), ('cn1', '瑞豐祥綢緞莊', 'song', '6a1410', 'e8c878'), ('cn2', '萬昌南貨號', 'brush', '14281e', 'e0d0a0'), ('cn3', '稻香村茶食', 'song', '20283c', 'e8e0c8'),
          ('cn4', 'WHANGPOO & CO.', 'deco', '1e2a24', 'd8c090'), ('cn5', 'CATHAY SILK CO.', 'fat', '5a1a18', 'ecdcb8'), ('cn6', '中西大藥房', 'brush', 'd8ccb0', '8a1a14'), ('cn7', 'ORIENT TRADING', 'deco', '18202e', 'd0b070'),
          ('ph0', 'BOTICA SAN JOSE', 'fat', '1e3a30', 'e8dcc0'), ('ph1', 'LA PERLA DE ESCOLTA', 'serif', '2a1c14', 'd8b870'), ('ph2', 'PANADERIA LA ESPERANZA', 'serif', 'e0d4b8', '7a2018'), ('ph3', 'CASA MUNOZ', 'deco', '1a2438', 'e0d8c0'),
          ('ph4', 'BAZAR DEL PUERTO', 'fat', '7a2a1c', 'f0e0c0'), ('ph5', 'INSULAR COMMERCIAL', 'serif', 'e4dcc8', '1c2c44'),
          ('uk0', 'J. HARRIS & SON', 'serif', '1a2a22', 'd0b060'), ('uk1', 'THE RED LION', 'fat', '4a1414', 'd8b868'), ('uk2', 'W. H. COOPER, CHEMIST', 'serif', '16203a', 'e0d8c0'),
          ('it0', 'ALIMENTARI ROSSI', 'serif', 'd8ccb0', '6a2a1a'), ('it1', 'TRATTORIA DA GINO', 'fat', '2c3a28', 'e8dcc0'),
          ('us0', 'BOOKS & COFFEE', 'serif', '23403a', 'f0e8d8'), ('us1', 'MAIN ST. HARDWARE', 'cond', '8a2420', 'f4f0e8'), ('us2', 'CORNER DELI', 'round', 'f0e8d0', '1e4a7a'), ('us3', 'VIDEO RENTAL', 'round', '1e2a6a', 'f8d030'), ('us4', 'PACIFIC CLEANERS', 'cond', 'e8e8e0', '206a5a'),
          ('jp0', '電気パーツ', 'gothic', 'f4f4f0', 'd01818'), ('jp1', 'パソコン専門店', 'gothic', '1840a0', 'ffffff'), ('jp2', 'ゲームセンター', 'gothic', 'f8d020', '181818'), ('jp3', '無線センター', 'gothic', '108048', 'ffffff'),
          ('as0', 'KEDAI KOPI', 'cond', 'f0e0b0', 'a02018'), ('as1', 'RESTORAN SELERA', 'round', '0e6a50', 'fff0c0'), ('as2', '金龍電器', 'gothic', 'c01818', 'ffe060'), ('as3', 'PASAR MALAM 24', 'cond', 'f08020', 'ffffff')]
for i, (n, t, k, bg, ink) in enumerate(FASCIA):
    w, h = 512, 80; modern = n[:2] in ('us', 'jp', 'as')
    m = np.maximum(text(w, h, t, k, (22, 14, w - 22, h - 14)), frame(w, h, 5, 2 if modern else 3))
    c, hh = aged(rgb(bg), rgb(ink), m, .05 if modern else .3)
    put(n, i % 4 * 512, i // 4 * 80, c, hh, r=.35 if modern else .55)
Y0 = 640
# vertical blades 112x448
BLADES = [('vcn0', '大昌綢緞局', 'brush', '7a1612', 'f0d080'), ('vcn1', '永明鐘表行', 'song', '16120e', 'd8b060'), ('vcn2', '杏林春酒家', 'brush', 'e0d4b4', '1a1410'), ('vcn3', '華新百貨', 'song', '1c3048', 'ece4cc'),
          ('vcn4', '王記剪刀鋪', 'brush', 'b8862a', '2a1408'), ('vcn5', '老順興菜館', 'brush', '1e3a2a', 'e8d8a8'),
          ('vjp0', '秋葉原電気', 'gothic', 'ffffff', 'e01020'), ('vjp1', 'カラオケ', 'gothic', '101040', 'ff40c0'), ('vjp2', 'ラーメン', 'gothic', 'e01818', 'ffffff'), ('vjp3', '無線パーツ', 'gothic', 'ffe020', '1030a0'),
          ('vjp4', '中古ソフト', 'gothic', '083018', '40ff90'), ('vjp5', '麻雀クラブ', 'gothic', '200830', '40d0ff'),
          ('vas0', 'HOTEL', 'cond', '101828', 'ff4060'), ('vas1', '大華旅店', 'gothic', 'f8f0e0', 'c01818'), ('vas2', '海鮮酒家', 'gothic', '0c2c20', 'ffd040'), ('vus0', 'CAFE', 'round', '7a2a20', 'f8ecd0')]
for i, (n, t, k, bg, ink) in enumerate(BLADES):
    w, h = 112, 448; modern = not n.startswith('vcn')
    m = np.maximum(vtext(w, h, t, k, 16), frame(w, h, 5, 4))
    c, hh = aged(rgb(bg), rgb(ink), m, .05 if modern else .3, 'boards')
    put(n, i * 112, Y0, c, hh, r=.35 if modern else .55)

# cloth banners 128x448
for i, (t, bg, ink) in enumerate([('茶', 'e4dcc4', '1a1a1a'), ('酒', '8a1c16', 'f0e6cc')]):
    w, h = 128, 448; m = vtext(w, h, t, 'brush', 18) if len(t) > 1 else text(w, h, t, 'brush', (14, 60, w - 14, 200))
    m = np.maximum(m, frame(w, h, 8, 5)); f = lum(tex('linen', w, h, zoom=.5)); f = f / f.mean()
    xx = np.arange(w)[None] / w; fold = np.sin(xx * 14 + noise(h, w, 30) * .8)
    c = (rgb(bg) * (1 - m[..., None]) + rgb(ink) * m[..., None]) * (f * (1 + .1 * fold))[..., None]
    put(f'banner{i}', 1792 + i * 128, Y0, c, fold * .5)

Y1 = Y0 + 448  # 1088
def panels(w, h, rects, base, depth=1.0):
    """Raised and sunk joinery: returns height and shade."""
    H = np.full((h, w), .6, np.float32)
    for (x0, y0, x1, y1, v) in rects: H[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = v
    Hs = ndimage.gaussian_filter(H, 2.0)
    gy, gx = np.gradient(ndimage.gaussian_filter(H, 1.5)); sh = 1 + (gy + gx * .5) * 5 * depth - (ndimage.gaussian_filter(H, 6) - H).clip(0) * 2.5
    return base * sh[..., None], Hs
def painted(w, h, c, k='walnut', amt=.12):
    g = lum(tex(k, w, h, rot=True, zoom=.7)); g = (g - g.mean()) / (g.std() + 1e-3); return c * (1 + amt * g[..., None])
def wear(c, a=.5):
    h, w = c.shape[:2]; n = noise(h, w, 8) * .6 + noise(h, w, 1.5) * .5; f = np.clip((n - 2.0 + a) * 2, 0, 1)[..., None] * .6
    yy = np.linspace(0, 1, h)[:, None, None]; return (c * (1 - f) + np.array([.3, .24, .18]) * f) * (1 - .25 * a * yy ** 3)

# doors 192x384
def door(i, name, c, kind):
    w, h = 192, 384; x = i * 192
    base = painted(w, h, rgb(c)) if c else tex('walnut', w, h, rot=True) * 1.1
    if kind == 'panel':
        rc = [(a, b, a + .3, b + d, .35) for a in (.14, .56) for b, d in ((.07, .2), (.32, .3), (.7, .22))] + [(a + .05, b + .03, a + .25, b + d - .03, .55) for a in (.14, .56) for b, d in ((.07, .2), (.32, .3), (.7, .22))]
        o, H = panels(w, h, rc, base)
    elif kind == 'double':
        rc = [(.495, 0, .505, 1, 0)] + [(a, b, a + .3, b + d, .35) for a in (.1, .6) for b, d in ((.08, .45), (.6, .32))]
        o, H = panels(w, h, rc, base)
    elif kind == 'glazed':
        rc = [(.15, .07, .85, .58, .1), (.15, .66, .85, .92, .4)]; o, H = panels(w, h, rc, base)
        g = (H < .3); yy, xx = np.mgrid[0:h, 0:w]; gl = np.stack([.10 + .1 * (1 - yy / h), .12 + .1 * (1 - yy / h), .14 + .1 * (1 - yy / h)], -1) + (np.sin((xx + yy) * .03) > .8)[..., None] * .05
        o = np.where(g[..., None], gl, o)
    elif kind == 'studded':
        rc = [(.495, 0, .505, 1, 0)] + [(j / 8, 0, j / 8 + .006, 1, .4) for j in range(1, 8)]; o, H = panels(w, h, rc, base)
        yy, xx = np.mgrid[0:h, 0:w]; d = np.hypot((xx % 24) - 12, (yy % 40) - 20); st = np.clip((5 - d) / 2, 0, 1) * (yy > 30) * (yy < h - 30)
        o = o * (1 - st[..., None]) + np.array([.6, .48, .25]) * st[..., None]; H = H + st * .5
    o = wear(o, .4); yy, xx = np.mgrid[0:h, 0:w]
    for kx in ((.44, .56) if kind in ('double', 'studded') else (.86,)):
        d = np.hypot(xx - kx * w, yy - .56 * h); kn = np.clip((7 - d) / 2, 0, 1)[..., None]; o = o * (1 - kn) + np.array([.75, .6, .3]) * (1.2 - d[..., None] / 10) * kn
    put(name, x, Y1, o, H, r=.5)
for i, (n, c, k) in enumerate([('door0', '1e3a2c', 'panel'), ('door1', '5a1a16', 'double'), ('door2', None, 'double'), ('door3', '1c2a44', 'glazed'), ('door4', '8a1e14', 'studded'), ('door5', '2a2622', 'panel'), ('door6', '6a4a2a', 'glazed')]): door(i, n, c, k)

# shutters 128x256 beside the doors
X = 1344
def louvre(w, h, c):
    yy, xx = np.mgrid[0:h, 0:w]; sl = (yy % 12) / 12.; inner = (xx > 14) & (xx < w - 14) & (yy > 14) & (yy < h - 14) & (abs(yy - h / 2) > 7)
    H = np.where(inner, sl * .7, .8); sh = np.where(inner, .55 + .6 * sl, 1.0)
    return wear(painted(w, h, rgb(c)) * sh[..., None], .5), H
for i, c in enumerate(['3e5a44', '5a3e2a', '3a5878', '7a7a70']):
    o, H = louvre(128, 256, c); put(f'louvre{i}', X + i * 128, Y1, o, H)
# capiz shell window 192x256
w, h = 192, 256; yy, xx = np.mgrid[0:h, 0:w]; cell = 24
grid = ((xx % cell) < 4) | ((yy % cell) < 4) | (xx < 10) | (xx > w - 10) | (yy < 10) | (yy > h - 10) | (abs(xx - w / 2) < 6)
tone = G.uniform(.75, 1.1, (h // cell + 1, w // cell + 1))[yy // cell, xx // cell]; pearl = noise(h, w, 3) * .06
shellc = np.stack([.86 * tone + pearl, .82 * tone + pearl * .5, .72 * tone - pearl * .5], -1)
put('capiz', X, Y1 + 256, np.where(grid[..., None], painted(w, h, rgb('4a3020')), shellc), grid * 1.0, r=.35)
# boarded shop shutter
w2 = 256; o = tex('boards', w2, 256, rot=True, zoom=.6) * 1.5; xx2 = np.mgrid[0:256, 0:w2][1]; gap = (xx2 % 32) < 3
put('boarded', X + 192, Y1 + 256, o * np.where(gap, .3, 1)[..., None], (~gap) * 1.0)
# roller shutter
o = tex('roller', 256, 256, zoom=.5); put('roller', X + 448, Y1 + 256, wear(o, .5), lum(o), r=.5)
# air conditioner face 192x128
w, h = 192, 128; yy, xx = np.mgrid[0:h, 0:w]; d = np.hypot(xx - 70, yy - 64); fan = d < 50
o = np.ones((h, w, 3)) * np.array([.72, .71, .67]); o[fan] = .12; ring = fan & (((d % 9) < 2.5) | (abs(xx - 70) < 2) | (abs(yy - 64) < 2)); o[ring] = .6
o[(xx > 135) & (xx < 180) & (yy > 20) & (yy < 108) & (yy % 8 < 3)] = .3
put('aircon', X, Y1 + 512, wear(o.astype(np.float32), .4), (~fan | ring) * 1.0)

# ironwork with alpha 512x160
Y2 = Y1 + 384  # 1472
def iron(name, x, y, fn, c='1c1c1c', w=512, h=160):
    m = mask(w, h, fn); put(name, x, y, np.ones((h, w, 3)) * rgb(c) * (1 + .2 * noise(h, w, 4))[..., None] + .03, m, a=m, r=.5)
def bars(d, m, ornate):
    W_, H_ = 512 * m, 160 * m; d.rectangle((0, 0, W_, 9 * m), 255); d.rectangle((0, H_ - 12 * m, W_, H_ - 5 * m), 255)
    if ornate:
        d.rectangle((0, 30 * m, W_, 35 * m), 255)
        for i in range(8):
            cx = (i + .5) * W_ / 8; d.ellipse((cx - 26 * m, 50 * m, cx + 26 * m, 135 * m), outline=255, width=5 * m); d.ellipse((cx - 10 * m, 76 * m, cx + 10 * m, 110 * m), outline=255, width=4 * m)
            d.rectangle((i * W_ / 8, 0, i * W_ / 8 + 6 * m, H_), 255); d.ellipse((cx - 9 * m, 11 * m, cx + 9 * m, 29 * m), outline=255, width=4 * m)
    else:
        for i in range(0, 512, 22): d.rectangle((i * m, 0, (i + 5) * m, H_), 255)
iron('rail0', 0, Y2, lambda d, m: bars(d, m, False)); iron('rail1', 512, Y2, lambda d, m: bars(d, m, True))
def balusters(d, m):
    d.rectangle((0, 0, 1024, 14 * m), 255); d.rectangle((0, 146 * m, 1024, 320), 255)
    for i in range(16):
        cx = (i + .5) * 64
        for y in range(14, 146):
            t = (y - 14) / 132; r = (5 + 6 * math.sin(t * math.pi * 2 - 1.2) ** 2 + 3 * (t > .9 or t < .1)) * m; d.line((cx - r, y * m, cx + r, y * m), 255, width=m)
iron('rail2', 0, Y2 + 160, balusters, '5a4030')
def grille(d, m):
    for i in range(-160, 512, 40): d.line((i * m, 0, (i + 160) * m, 320), 255, width=4 * m); d.line(((i + 160) * m, 0, i * m, 320), 255, width=4 * m)
    d.rectangle((0, 0, 1023, 319), outline=255, width=8 * m)
iron('rail3', 512, Y2 + 160, grille, '3a3a38')

# awnings 256x256
for i, (a, b) in enumerate([('8a2a20', 'd8ccb0'), ('2a4a3a', 'd8ccb0'), ('a07a30', 'a07a30'), ('2a3e60', 'd0d0c8'), ('7a6a50', '7a6a50')]):
    w = h = 256; yy, xx = np.mgrid[0:h, 0:w]; st = ((xx // 32) % 2)[..., None]
    f = lum(tex('linen', w, h, zoom=.5)); f = f / f.mean()
    c = np.where(st, rgb(b), rgb(a)) * (f * (1 + .05 * noise(h, w, 20)))[..., None] * (.8 + .2 * yy / h)[..., None]
    put(f'awning{i}', i * 256, Y2 + 320, c, f * .2, r=.9)

# curtains and blinds for the window shader, 256x256 each, in a strip: stored with alpha
def curtain(kind, c):
    w = h = 256; yy, xx = np.mgrid[0:h, 0:w] / 256.
    f = lum(tex('linen', w, h, zoom=.5)); f = f / f.mean()
    if kind == 'pair':
        e = .3 - .14 * np.sin(yy * math.pi * .9) ; a = ((xx < e) | (xx > 1 - e)).astype(np.float32); fold = np.sin(xx * 70) * .5 + np.sin(xx * 23) * .3
    elif kind == 'half':
        a = (xx < .55 + .02 * np.sin(yy * 5)).astype(np.float32); fold = np.sin(xx * 60) * .5 + np.sin(xx * 17) * .3
    elif kind == 'net':
        a = np.where(yy > .45, .75, 0).astype(np.float32) * (.8 + .2 * np.sin(xx * 200) * np.sin(yy * 200)); fold = np.sin(xx * 90) * .25
    elif kind == 'blind':
        a = ((yy < .5) & ((yy * 40) % 1 < .8)).astype(np.float32); fold = ((yy * 40) % 1) - .5
    elif kind == 'shade':
        a = (yy < .42).astype(np.float32); fold = np.zeros_like(xx)
    else:
        a = np.ones_like(xx); fold = np.sin(xx * 50) * .5
    return np.clip(rgb(c) * (f * (1 + .35 * fold))[..., None], 0, 1), a
CUR = [('pair', '7a2a24'), ('pair', 'c8b898'), ('half', '4a5a48'), ('net', 'e8e4d8'), ('blind', 'c8c4b8'), ('shade', 'b8a888'), ('full', '8a6a48'), ('pair', '3a4a6a')]
CU = np.zeros((512, 1024, 4), np.float32)
for i, (k, c) in enumerate(CUR):
    o, a = curtain(k, c); CU[i // 4 * 256:i // 4 * 256 + 256, i % 4 * 256:i % 4 * 256 + 256] = np.dstack([o, a])
Image.fromarray((CU * 255).astype(np.uint8)).save(f'{out}/curtains.webp', quality=80, method=6, exact=True)

# posters and small things 256x320 at (1024,1472) -> 320x256
def poster(i, bg, fg, t, k):
    w, h = 160, 224; yy, xx = np.mgrid[0:h, 0:w]
    m = np.maximum(text(w, h, t, k, (12, 14, w - 12, 70)), frame(w, h, 6, 3))
    art = ((((abs(xx - 80) < (yy - 85) * .7) & (yy < 165)) if i % 2 else ((abs(xx - 80) < 50) & (yy > 90) & (yy < 165) & ((xx // 20 + yy // 25) % 2 == 0))) | ((yy > 180) & (yy < 205) & (xx > 25) & (xx < 135) & (yy % 8 < 4))).astype(np.float32)
    c = rgb(bg) * np.ones((h, w, 3)); c = c * (1 - art[..., None]) + rgb(fg) * .8 * art[..., None] + .1 * art[..., None]; c = c * (1 - m[..., None]) + rgb(fg) * m[..., None]
    c = c * (1 + .08 * noise(h, w, 10))[..., None] * .92
    px, py = [(1024, Y2), (1184, Y2), (1536, Y1 + 512), (1696, Y1 + 512), (1856, Y1 + 512)][i]; put(f'poster{i}', px, py, c, r=.8)
poster(0, 'd8c8a0', '8a2018', 'DIG FOR VICTORY', 'cond'); poster(1, 'c8b890', '1c2c50', 'CINE LUNA', 'deco'); poster(2, 'e0d0b0', 'a02818', '上海牌', 'brush'); poster(3, 'f0f0e8', '2040a0', 'SALE 50%', 'gothic'); poster(4, 'f8e040', 'c01818', '特売日', 'gothic')
# clock face
w = h = 128; yy, xx = (np.mgrid[0:h, 0:w] - 64) / 64.; d = np.hypot(xx, yy); an = np.arctan2(yy, xx)
c = np.ones((h, w, 3)) * np.array([.9, .87, .78]); tick = (d > .7) & (d < .85) & (np.abs(((an / (2 * np.pi) * 12) + .5) % 1 - .5) < .06)
hand = ((abs(xx) < .03) & (yy < 0) & (yy > -.7)) | ((abs(yy - xx * .5) < .04) & (xx > 0) & (xx < .45))
c[tick | hand] = .08; c[d > .9] = (.2, .17, .12); put('clock', 1856, Y1, c, r=.3)
# vending machine front
w, h = 160, 288; c = np.ones((h, w, 3)) * rgb('b02020'); c[14:150, 12:148] = .92
for r_ in range(3):
    for j in range(8): c[24 + r_ * 42:52 + r_ * 42, 18 + j * 16:28 + j * 16] = rgb(R.choice(['c02020', '2060c0', 'e0a020', '30a050', '603020', 'f0f0f0'])); c[55 + r_ * 42:59 + r_ * 42, 19 + j * 16:27 + j * 16] = (.2, .5, 1)
c[230:262, 25:135] = .08; c[165:200, 110:135] = .6
put('vending', 1280, Y2 + 320, np.asarray(Image.fromarray((c * 255).astype(np.uint8)).resize((150, 256), Image.LANCZOS)).astype(np.float32) / 255, r=.3)
# laundry 352x160 with alpha
def laundry():
    w, h = 600, 200; c = np.zeros((h, w, 3), np.float32); a = np.zeros((h, w), np.float32); x = 6
    f = lum(tex('linen', w, h, zoom=.5)); f = f / f.mean()
    a[4:7] = 1; c[4:7] = .2
    while x < w - 60:
        cw, ch = R.randint(44, 70), R.randint(70, 180); k = rgb(R.choice(['d8d4c8', '6a8aa8', 'a84a40', 'c8b070', '4a5a78', 'e0e0e0', '7a8a6a']))
        yy, xx = np.mgrid[0:ch, 0:cw]; m = np.ones((ch, cw), bool)
        if R.random() < .5: m &= ~((yy > ch * .35) & ((xx < cw * .2) | (xx > cw * .8)))
        else: m &= ~((yy > ch * .4) & (abs(xx - cw / 2) < 4)) if R.random() < .5 else m
        sub = c[6:6 + ch, x:x + cw]; sub[m] = (k * (1 + .15 * np.sin(xx * .25))[..., None] * f[6:6 + ch, x:x + cw, None])[m]; a[6:6 + ch, x:x + cw][m] = 1; x += cw + R.randint(4, 14)
    put('laundry', 1440, Y2 + 330, c, a=a, r=.9)
laundry()

# bleed colour into cut-outs
solid = col[..., 3] > .3
ii = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True); col[..., :3] = col[ii[0], ii[1], :3]
Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/signs.webp', quality=82, method=6, exact=True)
gy, gx = np.gradient(ndimage.gaussian_filter(hgt, 1.0)); k = 3.0
n = np.dstack([-gx * k, -gy * k, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
N = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, rgh])
Image.fromarray((N * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f'{out}/signs_n.webp', quality=75, method=6)
open(man, 'w').write('// Generated by tests/cryptonomicon/art/land_street.py\nexport const ROOMS = ' + json.dumps(names) + ';\nexport const SIGNS = ' + json.dumps(RECT, separators=(',', ':')) + ';\n')
for f in ('rooms', 'signs', 'signs_n', 'curtains'): print(f, os.path.getsize(f'{out}/{f}.webp') // 1024, 'KB')
