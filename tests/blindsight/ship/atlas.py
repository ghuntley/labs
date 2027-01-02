"""One atlas of instrument screens, control panels, stencils, placards and grime decals.
  python atlas.py
"""
import os, math, random, functools
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from common import *
import src as fetch

W = H = 2048
GF = 'https://raw.githubusercontent.com/google/fonts/main/'
FONTS = {'sans': 'ofl/barlowcondensed/BarlowCondensed-SemiBold.ttf', 'reg': 'ofl/barlowcondensed/BarlowCondensed-Medium.ttf',
         'mono': 'ofl/sharetechmono/ShareTechMono-Regular.ttf', 'wide': 'ofl/michroma/Michroma-Regular.ttf', 'sten': 'ofl/sairastencilone/SairaStencilOne-Regular.ttf',
         'hand': 'ofl/architectsdaughter/ArchitectsDaughter-Regular.ttf'}
@functools.lru_cache(None)
def font(k, s): return ImageFont.truetype(fetch.save(GF + FONTS[k], f'{SRC}/fonts/{os.path.basename(FONTS[k])}'), int(s))

ITEMS = {}   # name -> (w, h, fn)
def item(name, w, h):
    def d(f): ITEMS[name] = (w, h, f); return f
    return d
def add(name, w, h, f): ITEMS[name] = (w, h, f)


# ------------------------------------------------------------------ drawing helpers
def canvas(w, h, bg=(0, 0, 0, 0)):
    im = Image.new('RGBA', (w, h), bg); return im, ImageDraw.Draw(im)
def text(d, xy, s, f='sans', size=24, fill=(255, 255, 255, 255), anchor='la', sp=0):
    F = font(f, size)
    if not sp: d.text(xy, s, font=F, fill=fill, anchor=anchor); return
    ws = [d.textlength(c, font=F) + sp for c in s]; tot = sum(ws) - sp; x, y = xy
    if anchor[0] == 'm': x -= tot / 2
    elif anchor[0] == 'r': x -= tot
    for c, w_ in zip(s, ws): d.text((x, y), c, font=F, fill=fill, anchor='l' + anchor[1]); x += w_
def fit(d, s, f, w, h):
    size = h
    while size > 8 and d.textlength(s, font=font(f, size)) > w: size -= 2
    return size
def C(c, a=255): return tuple(int(v * 255) for v in hexc(c)) + (a,)
def dim(c, k): return tuple(int(v * k) for v in c[:3]) + (255,)
def glyphs(d, R, x, y, w, rows, c, lh=10, h=4):
    """Rows of unreadable data marks."""
    for j in range(rows):
        xx = x
        while xx < x + w - 8:
            l = R.randint(6, 34)
            if xx + l > x + w: break
            d.rectangle([xx, y + j * lh, xx + l, y + j * lh + h], fill=dim(c, R.uniform(0.4, 1)))
            xx += l + R.randint(4, 10)
            if R.random() < 0.12: break
def trace(d, R, box, c, k=1.0, wd=2, kind=0):
    x0, y0, x1, y1 = box; n = 80; ph = R.random() * 6; pts = []; v = 0.5
    for i in range(n + 1):
        t = i / n
        if kind == 0: v = min(0.95, max(0.05, v + R.gauss(0, 0.06) * k))
        elif kind == 1: v = 0.5 + 0.35 * math.sin(t * 14 + ph) * math.sin(t * 3 + ph) + R.gauss(0, 0.02)
        else:
            q = (t * 4) % 1; v = 0.35 + (0.55 if 0.40 < q < 0.43 else -0.25 if 0.44 < q < 0.47 else 0.12 * math.exp(-((q - 0.65) ** 2) / 0.003))
        pts.append((x0 + t * (x1 - x0), y1 - v * (y1 - y0)))
    d.line(pts, fill=c, width=wd)
def gridl(d, box, c, nx=8, ny=4):
    x0, y0, x1, y1 = box
    for i in range(nx + 1): x = x0 + (x1 - x0) * i / nx; d.line([x, y0, x, y1], fill=c)
    for j in range(ny + 1): y = y0 + (y1 - y0) * j / ny; d.line([x0, y, x1, y], fill=c)
def bars(d, R, box, c, n=12, c2=None):
    x0, y0, x1, y1 = box; w = (x1 - x0) / n
    for i in range(n):
        v = R.uniform(0.15, 1); d.rectangle([x0 + i * w + 1, y1 - v * (y1 - y0), x0 + (i + 1) * w - 2, y1], fill=(c2 if c2 and v > 0.85 else dim(c, 0.5 + 0.5 * v)))
def ring(d, cx, cy, r, c, frac=0.7, wd=4):
    d.arc([cx - r, cy - r, cx + r, cy + r], 0, 360, fill=dim(c, 0.25), width=wd); d.arc([cx - r, cy - r, cx + r, cy + r], -90, -90 + 360 * frac, fill=c, width=wd)
def frame(d, box, c, title=None):
    x0, y0, x1, y1 = box; d.rectangle(box, outline=dim(c, 0.35))
    for (x, y, sx, sy) in ((x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)): d.line([x + 8 * sx, y, x, y, x, y + 8 * sy], fill=c, width=2)
    if title: text(d, (x0 + 6, y0 + 3), title, 'mono', 13, c)
def screen(w, h, c, title, R):
    im, d = canvas(w, h, (6, 9, 11, 255)); c = C(c)
    d.rectangle([0, 0, w, 22], fill=dim(c, 0.22)); text(d, (8, 3), title, 'mono', 15, c)
    for i in range(6): d.rectangle([w - 14 - i * 12, 8, w - 8 - i * 12, 14], fill=dim(c, R.choice([0.3, 1])))
    return im, d, c
def bloom(im):
    a = np.asarray(im).astype(np.float32); g = cv2.GaussianBlur(a[..., :3], (0, 0), 3)
    a[..., :3] = np.clip(a[..., :3] + g * 0.45, 0, 255); a[::3, :, :3] *= 0.9; return Image.fromarray(a.astype(np.uint8))


CY, AM, GR, RD, WH = '#7fd4e8', '#f0a848', '#8fd8a0', '#f05848', '#c8d4dc'

def scr(name, title, c, kind, w=384, h=256):
    def f(w, h):
        R = random.Random(name); im, d, c_ = screen(w, h, c, title, R); g = dim(c_, 0.18); am, rd = C(AM), C(RD)
        if kind == 'nav':
            cx, cy, r = 120, 138, 100
            for k in (0.25, 0.5, 0.75, 1): d.ellipse([cx - r * k, cy - r * k, cx + r * k, cy + r * k], outline=dim(c_, 0.4 if k < 1 else 0.9), width=1 if k < 1 else 2)
            for i in range(72):
                a = i / 72 * math.tau; l = 8 if i % 6 == 0 else 3; d.line([cx + math.cos(a) * r, cy + math.sin(a) * r, cx + math.cos(a) * (r - l), cy + math.sin(a) * (r - l)], fill=c_)
            d.arc([cx - 90, cy - 50, cx + 110, cy + 70], 160, 380, fill=am, width=2)
            for _ in range(9):
                a, q = R.random() * 6.3, R.uniform(20, 90); x, y = cx + math.cos(a) * q, cy + math.sin(a) * q; d.polygon([(x, y - 4), (x + 4, y), (x, y + 4), (x - 4, y)], outline=c_)
            d.polygon([(cx, cy - 8), (cx + 6, cy + 6), (cx - 6, cy + 6)], fill=c_)
            for i, (k, v) in enumerate((('RNG', '0.48 LY'), ('DV', '112.6'), ('INC', '71.04'), ('PER', '40.2 H'))):
                text(d, (240, 36 + i * 34), k, 'mono', 12, dim(c_, 0.6)); text(d, (240, 48 + i * 34), v, 'mono', 18, c_)
            glyphs(d, R, 240, 180, 130, 6, dim(c_, 0.7))
        elif kind == 'sys':
            # ship schematic
            y = 80; d.line([30, y, 350, y], fill=c_, width=2); d.arc([24, y - 14, 52, y + 14], 90, 270, fill=c_, width=2)
            for x0, x1, hh in ((50, 80, 10), (82, 130, 12), (140, 230, 34), (300, 350, 22)): d.rectangle([x0, y - hh, x1, y + hh], outline=c_, width=2)
            d.ellipse([255, y - 44, 275, y + 44], outline=am, width=2); d.rectangle([146, y - 28, 224, y + 28], fill=dim(c_, 0.2))
            for i in range(5):
                x = 14 + i * 74; frame(d, (x, 140, x + 66, 244), c_, ('PWR', 'O2', 'THM', 'ROT', 'COM')[i])
                for j in range(8): d.rectangle([x + 10, 232 - j * 9, x + 40, 238 - j * 9], fill=c_ if j < R.randint(3, 8) else g)
        elif kind == 'med':
            for i, (k, v, col) in enumerate((('HR', '62', C(GR)), ('SPO2', '98', C(CY)), ('BP', '118/74', am))):
                y = 32 + i * 74; gridl(d, (10, y, 270, y + 64), g, 12, 4); trace(d, R, (10, y + 4, 270, y + 60), col, kind=(2, 1, 1)[i])
                text(d, (282, y), k, 'mono', 14, col); text(d, (282, y + 18), v, 'mono', 34 if i < 2 else 26, col)
        elif kind == 'spec':
            gridl(d, (12, 34, 372, 150), g, 16, 6)
            for i in range(180):
                v = 0.08 + R.random() * 0.08 + sum(q * math.exp(-((i - m) ** 2) / s) for m, s, q in ((30, 8, .8), (72, 30, .4), (80, 4, .6), (130, 12, .9), (150, 3, .5)))
                d.line([14 + i * 2, 148, 14 + i * 2, 148 - min(1, v) * 110], fill=dim(c_, 0.5 + 0.5 * min(1, v)))
            for j in range(10):
                for i in range(40): d.rectangle([12 + i * 5, 162 + j * 8, 16 + i * 5, 169 + j * 8], fill=dim(c_, R.random() ** 2))
            glyphs(d, R, 226, 164, 146, 8, c_)
        elif kind == 'fab':
            for i in range(3):
                cx = 66 + i * 126; ring(d, cx, 84, 40, c_ if i != 1 else am, R.uniform(0.3, 0.95), 7); text(d, (cx, 84), f'{R.randint(20, 99)}', 'mono', 26, c_, 'mm')
            for j in range(6):
                y = 146 + j * 17; text(d, (12, y - 2), f'Q{j + 11:02d}', 'mono', 13, dim(c_, 0.7)); d.rectangle([50, y, 370, y + 9], fill=g); d.rectangle([50, y, 50 + R.randint(30, 320), y + 9], fill=c_)
        elif kind == 'list':
            for j in range(13):
                y = 32 + j * 17; col = am if j in (3, 9) else c_
                if j == 5: d.rectangle([8, y - 2, w - 8, y + 14], fill=dim(c_, 0.3))
                d.rectangle([12, y + 2, 20, y + 10], fill=col); text(d, (28, y - 1), f'{R.choice("ABCDEFKMRT")}{R.randint(100, 999)}-{R.randint(10, 99)}', 'mono', 14, col)
                glyphs(d, R, 110, y + 4, 170, 1, dim(c_, 0.8)); text(d, (w - 12, y - 1), f'{R.uniform(0, 99):05.2f}', 'mono', 14, dim(col, 0.8), 'ra')
        elif kind == 'wave':
            for i in range(3):
                b = (10, 32 + i * 74, 250, 98 + i * 74); gridl(d, b, g); trace(d, R, b, c_, kind=i % 2); trace(d, R, b, dim(am, 0.8), kind=0, wd=1)
            frame(d, (262, 32, 374, 246), c_, 'BUS'); bars(d, R, (270, 60, 366, 150), c_, 10, am); glyphs(d, R, 270, 164, 96, 8, c_)
        elif kind == 'cryo':
            text(d, (w // 2, 70), '04.2', 'mono', 64, c_, 'mm'); text(d, (w // 2, 112), 'CORE  K+277', 'mono', 14, dim(c_, 0.7), 'mm')
            trace(d, R, (14, 140, w - 14, 190), c_, 0.3, kind=0)
            for i in range(4): d.rectangle([14 + i * 58, 210, 64 + i * 58, 236], fill=dim(c_, 0.8 if i < 3 else 0.25))
        elif kind == 'small':
            text(d, (10, 30), f'{R.uniform(1, 99):.1f}', 'mono', 44, c_); bars(d, R, (10, 84, w - 10, h - 10), c_, 14, am)
        elif kind == 'small2':
            ring(d, 60, h // 2 + 10, 38, c_, 0.72, 6); glyphs(d, R, 116, 40, w - 126, 7, c_, 11, 5)
        elif kind == 'orbit':
            cx, cy = w // 2, h // 2 + 10
            for k in range(5):
                rx, ry = 40 + k * 28, 18 + k * 13; d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=dim(c_, 0.3 + k * 0.1))
            d.ellipse([cx - 22, cy - 18, cx + 22, cy + 18], fill=dim(rd, 0.7))
            for _ in range(160):
                a = R.random() * 6.3; q = R.gauss(1, 0.06); d.point((cx + math.cos(a) * 110 * q, cy + math.sin(a) * 52 * q), fill=am)
            glyphs(d, R, 10, 34, 80, 6, c_); glyphs(d, R, w - 90, h - 60, 80, 5, c_)
        elif kind == 'tac':
            gridl(d, (10, 32, 374, 246), g, 14, 8)
            for _ in range(14):
                x, y = R.randint(30, 350), R.randint(50, 230); col = R.choice([c_, c_, rd]); d.polygon([(x, y - 7), (x + 7, y), (x, y + 7), (x - 7, y)], outline=col); d.line([x, y, x + R.randint(-30, 30), y + R.randint(-20, 20)], fill=dim(col, 0.6))
            d.ellipse([120, 80, 260, 200], outline=am, width=2)
        return bloom(im)
    k = 0.8 if w > 300 else 1.0
    add(name, int(w * k), int(h * k), lambda W_, H_: f(w, h).resize((W_, H_), Image.LANCZOS))

for a in (('s_nav', 'NAV / EPHEMERIS', CY, 'nav'), ('s_sys', 'THESEUS SYS', CY, 'sys'), ('s_med', 'BIOMED 02', GR, 'med'), ('s_spec', 'MASS SPEC', GR, 'spec'),
          ('s_fab', 'FAB QUEUE', AM, 'fab'), ('s_list', 'CONSENSUS LOG', WH, 'list'), ('s_wave', 'TELEMETRY', CY, 'wave'), ('s_orbit', 'OASA / BEN', AM, 'orbit'),
          ('s_tac', 'TAC LINK', AM, 'tac'), ('s_warn', 'CONTAINMENT', RD, 'wave'), ('s_red', 'DRIVE FAULT', RD, 'sys')): scr(*a)
scr('s_cryo', 'POD 07', CY, 'cryo', 256, 256); scr('s_a', 'AUX', CY, 'small', 192, 128); scr('s_b', 'ENV', AM, 'small2', 192, 128); scr('s_c', 'O2', GR, 'small', 192, 128); scr('s_d', 'LNK', WH, 'small2', 192, 128)


def controls(name, seed, w=384, h=192, lit=0.5):
    """A panel of switches, keys and lamps."""
    def f(w, h):
        R = random.Random(seed); im, d = canvas(w, h, (38, 40, 42, 255)); x = 10
        while x < w - 50:
            gw = R.choice([60, 80, 110, 120]); gw = min(gw, w - 10 - x)
            if gw < 40: break
            d.rounded_rectangle([x, 10, x + gw, h - 10], 4, fill=(30, 32, 34, 255), outline=(70, 72, 74, 255)); d.rectangle([x + 8, 16, x + gw * 0.6, 20], fill=(150, 150, 145, 255))
            k = R.random(); cols = [C(AM), C(GR), C(CY), C(RD), C(WH)]
            if k < 0.35:
                for yy in range(30, h - 30, 24):
                    for xx in range(x + 8, x + gw - 22, 24):
                        on = R.random() < lit; c = R.choice(cols[:3] + cols[:1]) if on else (70, 72, 74, 255)
                        d.rounded_rectangle([xx, yy, xx + 18, yy + 18], 3, fill=c if on else (58, 60, 62, 255), outline=(15, 15, 15, 255))
            elif k < 0.65:
                for yy in range(34, h - 40, 52):
                    for xx in range(x + 10, x + gw - 18, 22):
                        d.rectangle([xx, yy, xx + 12, yy + 30], fill=(14, 14, 15, 255)); up = R.random() < 0.5
                        d.rectangle([xx + 3, yy + (3 if up else 15), xx + 9, yy + (15 if up else 27)], fill=(170, 170, 168, 255)); d.ellipse([xx + 3, yy + 35, xx + 9, yy + 41], fill=R.choice(cols) if R.random() < lit else (60, 60, 60, 255))
            elif k < 0.85:
                for yy in range(52, h - 30, 60):
                    cx = x + gw // 2; r = min(22, gw // 2 - 10); d.ellipse([cx - r, yy - r, cx + r, yy + r], fill=(20, 20, 22, 255), outline=(110, 110, 110, 255), width=2)
                    a = R.uniform(0, 6.3); d.line([cx, yy, cx + math.cos(a) * r, yy + math.sin(a) * r], fill=(230, 230, 220, 255), width=3)
                    for t in range(9): b = 2.4 + t * 0.58; d.point((cx + math.cos(b) * (r + 5), yy + math.sin(b) * (r + 5)), fill=(200, 200, 200, 255))
            else:
                for xx in range(x + 12, x + gw - 14, 20):
                    d.rectangle([xx + 4, 34, xx + 7, h - 24], fill=(10, 10, 10, 255)); yy = R.randint(40, h - 44); d.rectangle([xx, yy, xx + 11, yy + 14], fill=(160, 160, 158, 255))
            x += gw + 8
        return im
    add(name, w, h, f)
controls('k1', 1); controls('k2', 2); controls('k3', 3, 256, 256, 0.3)


@item('keys', 256, 128)
def _(w, h):
    im, d = canvas(w, h, (24, 25, 27, 255))
    for j in range(5):
        for i in range(12):
            if j == 4 and 3 < i < 8: continue
            x, y = 8 + i * 20, 14 + j * 21; d.rounded_rectangle([x, y, x + (96 if (j == 4 and i == 3) else 16), y + 17], 3, fill=(62, 64, 66, 255)); d.rectangle([x + 4, y + 4, x + 8, y + 6], fill=(170, 175, 175, 255))
    return im

@item('rackface', 256, 256)
def _(w, h):
    R = random.Random(4); im, d = canvas(w, h, (20, 21, 22, 255)); y = 4
    while y < h - 20:
        u = R.choice([24, 32, 48]); u = min(u, h - 4 - y); d.rectangle([4, y, w - 4, y + u - 3], fill=(48, 50, 52, 255), outline=(70, 72, 74, 255))
        for i in range(R.randint(4, 14)): d.rectangle([16 + i * 9, y + 7, 20 + i * 9, y + 11], fill=R.choice([C(GR), C(GR), C(AM), C(CY), (20, 30, 20, 255)]))
        for xx in range(150, w - 16, 6): d.rectangle([xx, y + 5, xx + 2, y + u - 8], fill=(18, 18, 18, 255))
        if u > 30:
            for xx in range(16, 140, 14): d.rectangle([xx, y + 18, xx + 10, y + 26], fill=(12, 12, 12, 255))
        y += u
    return im

@item('tabletop', 512, 512)
def _(w, h):
    R = random.Random(8); im, d = canvas(w, h, (8, 10, 12, 255)); c = C(CY); cx = cy = w // 2
    for r, k, wd in ((250, 0.5, 2), (236, 0.2, 1), (150, 0.35, 1), (110, 0.8, 3), (96, 0.3, 1)): d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=dim(c, k), width=wd)
    for i in range(120):
        a = i / 120 * math.tau; l = 12 if i % 10 == 0 else 5; d.line([cx + math.cos(a) * 236, cy + math.sin(a) * 236, cx + math.cos(a) * (236 - l), cy + math.sin(a) * (236 - l)], fill=dim(c, 0.6))
    for s in (0, 1.25, -1.25, 2.5, -2.5):
        a = math.degrees(math.atan2(math.cos(s), math.sin(s)))
        d.arc([cx - 205, cy - 205, cx + 205, cy + 205], a - 16, a + 16, fill=dim(c, 0.7), width=3); d.arc([cx - 190, cy - 190, cx + 190, cy + 190], a - 16, a + 16, fill=dim(c, 0.15), width=22)
        for j in range(5): d.arc([cx - 172, cy - 172, cx + 172, cy + 172], a - 14 + j * 6, a - 10 + j * 6, fill=dim(C(AM) if j == 1 else c, R.uniform(0.3, 0.9)), width=5)
    return bloom(im)


# ------------------------------------------------------------------ stencils (white, tinted per vertex) and placards
def stencil(name, s, w=320, h=72, f='sten', sp=3):
    def fn(w, h):
        im, d = canvas(w, h); size = fit(d, s, f, w - 16 - sp * len(s), int(h * 0.8)); text(d, (w / 2, h / 2), s, f, size, anchor='mm', sp=sp); return wear(im, name)
    add(name, w, h, fn)
def wear(im, seed, k=0.5):
    a = np.asarray(im).astype(np.float32); h, w = a.shape[:2]; R = rnd(seed)
    n = cv2.resize(R.random((h // 6 + 2, w // 6 + 2)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC); f = R.random((h, w)).astype(np.float32)
    a[..., 3] *= np.clip(1 - k * np.clip((n * 0.7 + f * 0.5 - 0.75) * 4, 0, 1), 0, 1) * 0.92; return Image.fromarray(a.astype(np.uint8))
for n, s in (('t_theseus', 'THESEUS'), ('t_scylla', 'SCYLLA'), ('t_charybdis', 'CHARYBDIS'), ('t_fab', 'FABRICATION'), ('t_bio', 'BIOMED'), ('t_crypt', 'CRYPT'), ('t_bridge', 'BRIDGE'),
             ('t_galley', 'GALLEY'), ('t_commons', 'COMMONS'), ('t_spine', 'SPINE'), ('t_dome', 'OBSERVATION'), ('t_fwd', 'FORWARD'), ('t_aft', 'AFT'), ('t_reactor', 'REACTOR'), ('t_lock', 'AIRLOCK')):
    stencil(n, s)
for i in range(1, 13): stencil(f'n{i:02d}', f'{i:02d}', 96, 72, sp=0)
for n in ('A1', 'A2', 'B1', 'B2', 'C3', 'D4'): stencil('n' + n, n, 96, 72, sp=0)


def placard(name, l1, l2='', bg='#d8d4c8', fg='#1a1a1a', band=None, w=256, h=96, icon=None):
    def fn(w, h):
        im, d = canvas(w, h); d.rounded_rectangle([2, 2, w - 3, h - 3], 6, fill=C(bg), outline=C(fg), width=2); x = 14
        if band: d.rectangle([6, 6, w - 7, 34], fill=C(band)); text(d, (w / 2, 20), l1, 'sans', 24, (255, 255, 255, 255), 'mm', 2); text(d, (w / 2, 62), l2, 'reg', fit(d, l2, 'reg', w - 24, 26), C(fg), 'mm'); return wear(im, name, 0.25)
        if icon: ICON[icon](d, 46, h / 2, 30, C(fg)); x = 88
        if l2: text(d, (x, 14), l1, 'sans', fit(d, l1, 'sans', w - x - 12, 36), C(fg)); text(d, (x, 56), l2, 'reg', fit(d, l2, 'reg', w - x - 12, 24), C(fg))
        else: text(d, ((x + w - 10) / 2, h / 2), l1, 'sans', fit(d, l1, 'sans', w - x - 12, 44), C(fg), 'mm')
        return wear(im, name, 0.25)
    add(name, w, h, fn)
def i_rad(d, x, y, r, c):
    for k in range(3): d.pieslice([x - r, y - r, x + r, y + r], k * 120 - 120, k * 120 - 60, fill=c)
    d.ellipse([x - r * .3, y - r * .3, x + r * .3, y + r * .3], fill=C('#d8a020')); d.ellipse([x - r * .2, y - r * .2, x + r * .2, y + r * .2], fill=c)
def i_warn(d, x, y, r, c): d.polygon([(x, y - r), (x + r, y + r * .8), (x - r, y + r * .8)], outline=c, width=5); d.rectangle([x - 3, y - r * .4, x + 3, y + r * .25], fill=c); d.rectangle([x - 3, y + r * .4, x + 3, y + r * .58], fill=c)
def i_cross(d, x, y, r, c): d.rectangle([x - r * .3, y - r, x + r * .3, y + r], fill=c); d.rectangle([x - r, y - r * .3, x + r, y + r * .3], fill=c)
def i_bolt(d, x, y, r, c): d.polygon([(x + r * .3, y - r), (x - r * .6, y + r * .15), (x - r * .05, y + r * .15), (x - r * .3, y + r), (x + r * .6, y - r * .2), (x + r * .05, y - r * .2)], fill=c)
def i_arrow(d, x, y, r, c): d.polygon([(x - r, y - r * .25), (x + r * .1, y - r * .25), (x + r * .1, y - r * .7), (x + r, y), (x + r * .1, y + r * .7), (x + r * .1, y + r * .25), (x - r, y + r * .25)], fill=c)
ICON = dict(rad=i_rad, warn=i_warn, cross=i_cross, bolt=i_bolt, arrow=i_arrow)
placard('p_rad', 'RADIATION', 'SEALED / NO ENTRY', '#d8a020', icon='rad')
placard('p_hv', 'HIGH VOLTAGE', 'ISOLATE BEFORE ACCESS', '#d8a020', icon='bolt')
placard('p_warn', 'CAUTION', 'ROTATING ASSEMBLY', '#d8a020', icon='warn')
placard('p_med', 'MEDICAL', 'BIOMED STORES', '#dcdcd8', '#a02020', icon='cross')
placard('p_o2', 'OXYGEN', 'EMERGENCY SUPPLY', '#2e6a48', '#e8e8e0')
placard('p_fire', 'FIRE', 'SUPPRESSION', '#a02820', '#f0f0e8')
placard('p_cool', 'COOLANT', 'LOOP B  410 KPA', '#2c5a80', '#e8eef0')
placard('p_press', 'PRESSURE', 'CHECK SEAL', '#d8d4c8', icon='warn')
placard('p_exit', 'EGRESS', 'TO SPINE', '#2e6a48', '#f0f0e8', icon='arrow')
placard('p_danger', 'DANGER', 'TELEMATTER CONTAINMENT', band='#a02820')
placard('p_cryo', 'CRYOGENIC', 'N2 / DO NOT VENT', '#d8dce0', '#20406a')
placard('p_zero', 'LOW G', 'USE HANDHOLDS', '#d8d4c8', icon='warn')
placard('p_quar', 'QUARANTINE', 'CONTAINMENT ACTIVE', band='#a02820')
placard('p_h2o', 'POTABLE', 'WATER RECLAIM', '#d8d4c8', '#20406a')
placard('p_step', 'NO STEP', '', '#d8a020')
placard('p_mag', 'MAGNETIC', 'FIELD HAZARD', '#d8a020', icon='warn')

def label(name, seed, w=128, h=64):
    def fn(w, h):
        R = random.Random(seed); im, d = canvas(w, h); bg = R.choice(['#d8d6cc', '#c8ccd0', '#d8b040', '#e0e0e0']); d.rectangle([1, 1, w - 2, h - 2], fill=C(bg))
        d.rectangle([1, 1, w - 2, 14], fill=C(R.choice(['#a02820', '#20406a', '#202020', '#2e6a48'])))
        text(d, (6, 16), f'{R.choice("KTRMX")}{R.choice("ABCDE")}-{R.randint(1000, 9999)}', 'mono', 16, (20, 20, 20, 255))
        x = 6
        while x < 70: b = R.randint(1, 4); d.rectangle([x, 38, x + b - 1, 58], fill=(20, 20, 20, 255)); x += b + R.randint(1, 4)
        for j in range(4): d.rectangle([78, 38 + j * 5, 78 + R.randint(20, 42), 40 + j * 5], fill=(60, 60, 60, 255))
        return im
    add(name, w, h, fn)
for i in range(6): label(f'l{i}', i)

@item('chev', 256, 128)
def _(w, h):
    im, d = canvas(w, h)
    for i in range(3): x = 30 + i * 70; d.polygon([(x, 14), (x + 34, 14), (x + 80, 64), (x + 34, 114), (x, 114), (x + 46, 64)], fill=(255, 255, 255, 255))
    return wear(im, 'chev', 0.8)
@item('stripe', 512, 48)
def _(w, h):
    im, d = canvas(w, h, (20, 20, 20, 255))
    for x in range(-48, w + 48, 48): d.polygon([(x, h), (x + 24, h), (x + 72, 0), (x + 48, 0)], fill=C('#d09a20'))
    return wear(im, 'stripe', 0.7)
@item('line', 256, 32)
def _(w, h):
    im, d = canvas(w, h); d.rectangle([0, 8, w, 24], fill=(255, 255, 255, 255)); return wear(im, 'line', 0.9)
@item('ticks', 512, 48)
def _(w, h):
    im, d = canvas(w, h)
    for i in range(41): x = 6 + i * 12.5; d.rectangle([x, 4, x + 2, 30 if i % 5 == 0 else 16], fill=(255, 255, 255, 255))
    for i in range(0, 41, 10): text(d, (8 + i * 12.5, 38), str(i * 5), 'mono', 14, anchor='lm' if i < 40 else 'rm')
    return im
@item('ringmark', 256, 256)
def _(w, h):
    im, d = canvas(w, h)
    for i in range(12): d.arc([10, 10, 246, 246], i * 30, i * 30 + 20, fill=(255, 255, 255, 255), width=10)
    for a in range(4):
        t = a * math.pi / 2; d.line([128 + math.cos(t) * 80, 128 + math.sin(t) * 80, 128 + math.cos(t) * 104, 128 + math.sin(t) * 104], fill=(255, 255, 255, 255), width=6)
    return wear(im, 'ring', 0.7)
@item('arrow', 128, 128)
def _(w, h):
    im, d = canvas(w, h); i_arrow(d, 64, 64, 54, (255, 255, 255, 255)); return wear(im, 'arrow', 0.6)
@item('radsym', 128, 128)
def _(w, h):
    im, d = canvas(w, h); d.ellipse([2, 2, 126, 126], fill=C('#d8a020')); i_rad(d, 64, 64, 50, (20, 20, 20, 255)); return im
@item('crossym', 128, 128)
def _(w, h):
    im, d = canvas(w, h); d.rounded_rectangle([4, 4, 124, 124], 12, fill=(225, 225, 220, 255)); i_cross(d, 64, 64, 42, (170, 30, 30, 255)); return im


def blot(name, kind, w=256, h=256):
    """Soft grime, drawn white with alpha."""
    def fn(w, h):
        from surf import noise, ss
        R = rnd(name); n = noise(6, int(R.integers(999)), 6, n=256); f = noise(32, int(R.integers(999)), 3, n=256)
        y, x = (np.mgrid[0:256, 0:256] + 0.5) / 256 * 2 - 1; r = np.sqrt(x * x + y * y)
        if kind == 'stain': a = ss(0.95, 0.3, r + (n - 0.5) * 0.8) * (0.4 + 0.6 * f)
        elif kind == 'burn': a = ss(1.0, 0.1, r + (n - 0.5) * 0.7) ** 1.5; ang = np.arctan2(y, x); a = np.clip(a * (0.8 + 0.3 * np.sin(ang * 23 + n * 8)), 0, 1)
        elif kind == 'leak':
            s = noise((40, 2), int(R.integers(999)), 3, n=256); t = (y + 1) / 2; a = ss(0.45, 0.8, s) * (1 - t) ** 1.2 * ss(1, 0.5, np.abs(x)) * ss(0, 0.06, t)
        elif kind == 'scuff':
            im = np.zeros((256, 256), np.float32); Q = random.Random(name)
            for _ in range(40):
                cx, cy, l, an = Q.gauss(128, 40), Q.gauss(128, 40), Q.uniform(10, 60), Q.gauss(0.3, 0.25)
                cv2.ellipse(im, (int(cx), int(cy)), (int(l), int(l * 0.4)), math.degrees(an), 200, 260, Q.uniform(0.2, 0.8), Q.randint(1, 4), cv2.LINE_AA)
            a = cv2.GaussianBlur(im, (0, 0), 0.8) * ss(1, 0.6, r)
        elif kind == 'frost': a = np.clip(ss(0.35, 0.8, n * 0.7 + f * 0.4) * ss(1, 0.4, r), 0, 1)
        elif kind == 'spill': a = ss(0.62, 0.58, r + (n - 0.5) * 0.9) * 0.5 + ss(0.05, 0, np.abs(r + (n - 0.5) * 0.9 - 0.6)) * 0.4
        a = np.clip(a, 0, 1) * ss(1.0, 0.92, np.maximum(np.abs(x), np.abs(y)))
        o = np.dstack([np.full_like(a, 255)] * 3 + [a * 255]).astype(np.uint8); return Image.fromarray(o).resize((w, h))
    add(name, w, h, fn)
for k in ('stain', 'burn', 'leak', 'scuff', 'frost', 'spill'): blot('d_' + k, k, 192, 192)
blot('d_stain2', 'stain', 192, 192); blot('d_leak2', 'leak', 192, 192)


# belongings for the tents: notes, prints, sketches
def note(name, seed, lines):
    def fn(w, h):
        R = random.Random(seed); im, d = canvas(w, h, C(R.choice(['#d8d2c0', '#cfd4d0', '#d8c890'])))
        for i, l in enumerate(lines): text(d, (10, 10 + i * 24), l, 'hand', 18, (40, 44, 60, 255))
        for i in range(len(lines), 5): d.line([(10 + k * 8, 22 + i * 24 + R.randint(-3, 3)) for k in range(R.randint(8, 20))], fill=(60, 64, 80, 255), width=2)
        return im
    add(name, w=192, h=144, f=fn)
note('note1', 1, ['payoff', 'A | B', '-1  +2']); note('note2', 2, ['40.2 h', 'why 9?']); note('note3', 3, ['observe', 'do not', 'infer'])

def photo(name, seed):
    def fn(w, h):
        from surf import noise, ss
        R = random.Random(seed); y, x = np.mgrid[0:h, 0:w] / h; n = cv2.resize(noise(4, seed, 5, n=256), (w, h))
        sky = np.array(hexc(R.choice(['#d89a60', '#7a9ab8', '#c8b8a0']))); low = np.array(hexc(R.choice(['#3a4a30', '#2a3a48', '#5a4030'])))
        hor = 0.55 + (cv2.resize(noise(3, seed + 9, 4, n=256), (w, h))[10] - 0.5) * 0.5
        m = (y > hor[None, :])[..., None]; img = np.where(m, low * (0.6 + 0.8 * n[..., None]), sky * (0.7 + 0.5 * y[..., None]) * (0.85 + 0.3 * n[..., None]))
        sun = np.exp(-(((x - 0.8) ** 2 + (y - 0.35) ** 2) / 0.01))[..., None]; img = np.clip(img + sun * 0.6, 0, 1)
        o = np.ones((h, w, 3)) * 0.85; o[8:h - 24, 8:w - 8] = img[8:h - 24, 8:w - 8]
        return Image.fromarray((np.dstack([o, np.ones((h, w))]) * 255).astype(np.uint8))
    add(name, 192, 160, fn)
for i in range(3): photo(f'photo{i}', 20 + i)

@item('sketch', 256, 192)
def _(w, h):
    R = random.Random(3); im, d = canvas(w, h, C('#d4d0c4')); c = (50, 50, 60, 255)
    for k in range(9):
        a = k / 9 * math.tau; pts = [(128 + math.cos(a + 0.15 * math.sin(t)) * (14 + t * 12), 96 + math.sin(a + 0.15 * math.sin(t)) * (14 + t * 12)) for t in range(6)]; d.line(pts, fill=c, width=2)
        for p in pts[1:]: d.ellipse([p[0] - 2, p[1] - 2, p[0] + 2, p[1] + 2], fill=c)
    d.ellipse([112, 80, 144, 112], outline=c, width=2); return im
@item('chart', 256, 192)
def _(w, h):
    R = random.Random(5); im, d = canvas(w, h, C('#c8ccd0')); gridl(d, (10, 10, 246, 182), (150, 156, 165, 255), 10, 7)
    for _ in range(70): x, y, r = R.randint(14, 240), R.randint(14, 178), R.choice([1, 1, 2, 3]); d.ellipse([x - r, y - r, x + r, y + r], fill=(40, 50, 70, 255))
    d.line([(30, 160), (90, 120), (150, 110), (200, 50)], fill=(170, 40, 30, 255), width=2); return im


# ------------------------------------------------------------------ packing
_rects = None
def rects():
    global _rects
    if _rects: return _rects
    order = sorted(ITEMS, key=lambda n: (-ITEMS[n][1], -ITEMS[n][0], n)); x = y = rowh = 0; pad = 4; out = {}
    for n in order:
        w, h, _ = ITEMS[n]
        if x + w + pad > W: x = 0; y += rowh + pad; rowh = 0
        if y + h > H: raise RuntimeError('atlas full at ' + n)
        out[n] = (x, y, w, h); x += w + pad; rowh = max(rowh, h)
    _rects = out; return out
def rect(n):
    x, y, w, h = rects()[n]; return ((x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H)
def aspect(n): w, h, _ = ITEMS[n]; return w / h


def main():
    sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for n, (x, y, w, h) in rects().items(): sheet.paste(ITEMS[n][2](w, h).convert('RGBA'), (x, y))
    a = np.asarray(sheet).copy()
    # bleed colour into clear texels so filtering leaves no dark fringe
    from scipy import ndimage
    clear = a[..., 3] == 0; i = ndimage.distance_transform_edt(clear, return_distances=False, return_indices=True); a[..., :3] = a[i[0], i[1], :3]
    print(save_img(a, f'{OUT}/atlas.webp', 85, alpha_quality=90))
    bg = Image.new('RGBA', (W, H), (70, 74, 80, 255)); bg.alpha_composite(sheet); bg.convert('RGB').resize((1024, 1024)).save(f'{WORK}/atlas.jpg')

if __name__ == '__main__': main()
