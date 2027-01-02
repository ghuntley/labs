# Pictures, decals and surfaces for the orbital and Freeside sets. All names carry the ob_ prefix.
# Generated source sheets ob-*.jpg live beside the nm-*.jpg sheets in $NM_GEN.
import os, math, random, hashlib, inspect
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from common import *
import surf, art, fonts, fetch, tex
from art import rs, lum, nrm, rgb8, arr, nz, canvas
from gentex import h2n, pnoise, blur, sstep, mix, col, cavity
from geo import Mat

REG = {}
def made(name, aspect=1.0, v=1):
    def w(f):
        REG[name] = (f, f'{v}'); art.CAT[name] = (f, aspect); return f
    return w
def reg(name, f, aspect=1.0, v=1): REG[name] = (f, f'{v}'); art.CAT[name] = (f, aspect)

def img(name):
    """Like art.img, but rebuilt when its version changes."""
    if name not in REG: return art.img(name)
    f, v = REG[name]; st = f'{surf.IMG}/{name}.v'; key = art.VER
    mine = f'{surf.IMG}/{name}.ob'
    if surf.has_image(name) and os.path.exists(mine) and open(mine).read() == v: return name
    d = f(); c = d.pop('c'); d.setdefault('q', 78)
    surf.image(name, np.clip(c, 0, 1).astype(np.float32), **d); open(st, 'w').write(key); open(mine, 'w').write(v)
    return name
def M(name, c='#ffffff', **k): return surf.pic(img(name), c, **k)
def lit(name, e=1.5, c='#ffffff', mode='emit', **k): k.setdefault('z', 1.0); return M(name, c, e=e, mode=mode, **k)
def scr(name, e=1.6, c='#ffffff', **k): k.setdefault('z', 1.0); return M(name, c, e=e, mode='screen', **k)
def dec(name, a=1.0, c='#ffffff', **k): return M(name, c, mode='decal', x=a, **k)
def tile(name, c='#ffffff', **k): return Mat(img(name), c, **k)

def src(name): return load_img(f'{art.GENSRC}/ob-{name}.jpg')
def cell(name, cols, rows, i, inset=0.015):
    a = src(name); H, W = a.shape[:2]; cw, ch = W / cols, H / rows; x, y = i % cols, i // cols
    return a[int(y * ch + ch * inset):int((y + 1) * ch - ch * inset), int(x * cw + cw * inset):int((x + 1) * cw - cw * inset)].copy()

def relief(c, k=6, r=0.55, metal=False):
    l = lum(c); hp = blur(l, 1.0, False); hp = hp - blur(l, 14, False) * 0.6
    d = dict(c=c, n=nrm(hp, k), r=np.clip(r - (hp - 0.15) * 0.8, 0.2, 0.95).astype(np.float32))
    if metal:
        sat = c.max(-1) - c.min(-1); d['m'] = (sstep(0.14, 0.04, sat) * sstep(0.2, 0.45, l) * 0.7).astype(np.float32)
    return d

# ------------------------------------------------------------------ generated sheets
reg('ob_scrubber', lambda: relief(rs(src('scrubber'), 576, 768), 4, 0.6), 0.75)
for i, n in enumerate(['gauges', 'breakers', 'bay', 'mixer']):
    reg('ob_' + n, (lambda i=i: relief(rs(cell('panels', 2, 2, i), 384, 384), 7, 0.5, True)))
for i in range(4):
    reg(f'ob_mural{i}', (lambda i=i: relief(rs(cell('murals', 2, 2, i), 448, 448) * 0.9, 3, 0.75)))
    reg(f'ob_cloth{i}', (lambda i=i: dict(c=rs(cell('cloth', 2, 2, i), 384, 384) * 0.85, r=0.92)))
for i in (1, 2):
    reg(f'ob_jungle{i}', (lambda i=i: relief(rs(src(f'jungle{i}'), 1024, 576), 3, 0.7)), 16 / 9)

# ------------------------------------------------------------------ lettering
def label(text, c='#e0e0d0', f='stencil', res=64, wear=0.45):
    """Painted lettering as a decal. -> (name, aspect)"""
    f = art._fontfor(text, f, 'stencil')
    n = 'ob_t' + hashlib.md5(repr((text, c, f, res, wear)).encode()).hexdigest()[:8]
    def b():
        m = art.textmask(text, f, 128, False, 0.05, 0.12); W, H = art._dims(m, res, 512); m = rs(m, W, H)
        q = nz(W, H, 16, len(text) + 3, 5); o = m * (1 - wear * sstep(0.45, 0.75, q))
        return dict(c=np.ones((H, W, 3), np.float32) * col(c), o=o.astype(np.float32), r=0.7)
    reg(n, b); img(n); i = surf.info(n); return n, i['w'] / i['h']

def board(text, fg='#ffffff', bg='#202020', f='cond', res=64, wear=0.2, border=True, sub=None):
    """A painted sign board. -> (name, aspect)"""
    f = art._fontfor(text, f)
    n = 'ob_s' + hashlib.md5(repr((text, fg, bg, f, res, wear, border, sub)).encode()).hexdigest()[:8]
    def b():
        m = art.textmask(text, f, 128, False, 0.04, 0.4)
        if sub:
            s = art.textmask(sub, art._fontfor(sub, None, 'sans'), 52, False, 0.12, 0.1); W = max(m.shape[1], s.shape[1] + 60)
            o = np.zeros((m.shape[0] + s.shape[0] + 30, W), np.float32); x = (W - m.shape[1]) // 2; o[:m.shape[0], x:x + m.shape[1]] = m
            x = (W - s.shape[1]) // 2; y = m.shape[0] - 20; o[y:y + s.shape[0], x:x + s.shape[1]] = np.maximum(o[y:y + s.shape[0], x:x + s.shape[1]], s); m = o
        h, w = m.shape
        if border:
            t = int(min(h, w) * 0.07); k = max(3, int(min(h, w) * 0.025)); m = m.copy()
            m[t:t + k, t:w - t] = 1; m[h - t - k:h - t, t:w - t] = 1; m[t:h - t, t:t + k] = 1; m[t:h - t, w - t:w - t + k] = 1
        W, H = art._dims(m, res, 768); m = rs(m, W, H)
        c = mix(np.ones((H, W, 3), np.float32) * col(bg), col(fg), m)
        if wear: c = c * (1 - wear * 0.6 * sstep(0.4, 0.9, nz(W, H, 8, len(text))))[..., None]
        return dict(c=c, r=0.5)
    reg(n, b); img(n); i = surf.info(n); return n, i['w'] / i['h']

# ------------------------------------------------------------------ shipboard
@made('ob_screens', v=2)
def _screens():
    """2x2 atlas of tug displays: docking plot, systems, radar, log."""
    S = 512; im, d = canvas(S, S, (3, 8, 6)); R = random.Random(4); f = fonts.font('mono', 15); F = fonts.font('mono', 22)
    G, Rd, Am, Cy = (70, 255, 120), (255, 60, 40), (255, 170, 50), (90, 210, 255)
    # docking: red dotted path to a segmented green circle
    for i in range(0, 256, 32): d.line([i, 0, i, 255], fill=(8, 30, 16)); d.line([0, i, 255, i], fill=(8, 30, 16))
    cx, cy = 160, 110
    for i in range(16):
        if i % 4 != 3: d.arc([cx - 62, cy - 62, cx + 62, cy + 62], i * 22.5, i * 22.5 + 18, fill=G, width=4)
    d.arc([cx - 40, cy - 40, cx + 40, cy + 40], 20, 300, fill=(30, 130, 60), width=2)
    for i in range(14):
        t = i / 13; x = 20 + t * 95; y = 220 - 120 * t ** 0.8; d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=Rd)
    d.text((12, 10), 'DOCK  FREESIDE', font=f, fill=G); d.text((12, 30), 'RNG 0412.6', font=f, fill=G); d.text((150, 225), 'DV 0.38', font=f, fill=Rd)
    # systems
    o = 256; d.text((o + 12, 10), 'LIFE SUPPORT', font=F, fill=Am)
    for i, t in enumerate(['O2', 'CO2', 'H2O', 'N2', 'TEMP', 'BATT', 'FUEL']):
        y = 50 + i * 28; d.text((o + 12, y), t, font=f, fill=Am); v = R.randint(50, 150)
        d.rectangle([o + 70, y, o + 240, y + 14], outline=(120, 70, 20))
        for x in range(0, v, 8): d.rectangle([o + 73 + x, y + 3, o + 78 + x, y + 11], fill=Rd if i == 1 else Am)
    # radar
    o = 256; cx, cy = 128, o + 128
    for r in (30, 60, 90, 112): d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(30, 90, 110), width=1)
    d.line([cx - 112, cy, cx + 112, cy], fill=(30, 90, 110)); d.line([cx, cy - 112, cx, cy + 112], fill=(30, 90, 110))
    for i in range(20):
        a = 0.8 - i * 0.04; k = 1 - i / 20; d.line([cx, cy, cx + math.cos(a) * 112, cy + math.sin(a) * 112], fill=tuple(int(v * k * 0.6) for v in Cy), width=4)
    for _ in range(9):
        a, r = R.uniform(0, 6.3), R.uniform(20, 105); x, y = cx + math.cos(a) * r, cy + math.sin(a) * r; d.rectangle([x - 3, y - 3, x + 3, y + 3], fill=Cy)
    # log
    o = 256; d.rectangle([o + 6, o + 6, 505, o + 30], fill=(40, 160, 90)); d.text((o + 12, o + 10), 'GARVEY // NAV LOG', font=f, fill=(0, 10, 5))
    for i in range(11):
        d.text((o + 12, o + 40 + i * 19), f'{i + 2:02d}:{R.randint(0, 59):02d} {R.choice(["BURN", "TRIM", "SYNC", "ATT", "RCS", "LINK"])} {R.randint(100, 9999)}.{R.randint(0, 9)} {R.choice(["OK", "OK", "HOLD", "ERR"])}', font=f, fill=G if i != 6 else Rd)
    a = arr(im); return dict(c=np.clip(a + blur(a, 3, False) * 0.7, 0, 1))

@made('ob_bits')
def _bits():
    """4x4 atlas of small shipboard faces: gauges, switches, keypads, labels, vents."""
    S = 512; im, d = canvas(S, S, (40, 40, 40)); hm, h = canvas(S, S, (100, 100, 100)); R = random.Random(11)
    f = fonts.font('mono', 13); fm = fonts.font('marker', 20); fc = fonts.font('cond', 30)
    def at(i): return (i % 4) * 128, (i // 4) * 128
    def bg(i, c, hv=110):
        x, y = at(i); d.rectangle([x, y, x + 127, y + 127], fill=c); h.rectangle([x, y, x + 127, y + 127], fill=(hv,) * 3); return x, y
    def gauge(cx, cy, r, face=(215, 210, 190)):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(25, 25, 25)); h.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(220,) * 3)
        q = r - 5; d.ellipse([cx - q, cy - q, cx + q, cy + q], fill=face); h.ellipse([cx - q, cy - q, cx + q, cy + q], fill=(150,) * 3)
        for k in range(11):
            a = math.radians(135 + k * 27); d.line([cx + math.cos(a) * q * 0.75, cy + math.sin(a) * q * 0.75, cx + math.cos(a) * q * 0.92, cy + math.sin(a) * q * 0.92], fill=(180, 30, 20) if k > 8 else (20, 20, 20), width=2)
        a = math.radians(R.uniform(150, 380)); d.line([cx, cy, cx + math.cos(a) * q * 0.8, cy + math.sin(a) * q * 0.8], fill=(200, 30, 20), width=3); d.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=(20, 20, 20))
    x, y = bg(0, (70, 74, 70)); gauge(x + 64, y + 64, 58)
    x, y = bg(1, (60, 62, 64))
    for i in range(4): gauge(x + 34 + (i % 2) * 60, y + 34 + (i // 2) * 60, 27)
    x, y = bg(2, (90, 92, 88))   # toggles
    for j in range(3):
        for i in range(5):
            cx, cy = x + 18 + i * 23, y + 26 + j * 38; d.rectangle([cx - 8, cy - 16, cx + 8, cy - 12], fill=(210, 210, 200))
            d.ellipse([cx - 6, cy - 4, cx + 6, cy + 8], fill=(30, 30, 30)); h.ellipse([cx - 5, cy - 3, cx + 5, cy + 7], fill=(255,) * 3)
            d.line([cx, cy + 2, cx, cy + R.choice([-8, 12])], fill=(200, 200, 205), width=4)
    x, y = bg(3, (35, 35, 38))   # keypad
    for j in range(4):
        for i in range(4):
            c = (150, 145, 130) if i < 3 else [(170, 50, 40), (60, 130, 70), (190, 150, 40), (60, 90, 150)][j]
            b = [x + 10 + i * 28, y + 10 + j * 28, x + 32 + i * 28, y + 32 + j * 28]; d.rounded_rectangle(b, 3, fill=c); h.rounded_rectangle(b, 3, fill=(230,) * 3)
    x, y = bg(4, (80, 82, 80))   # vent
    for j in range(9): d.rectangle([x + 10, y + 12 + j * 12, x + 118, y + 18 + j * 12], fill=(12, 12, 12)); h.rectangle([x + 10, y + 12 + j * 12, x + 118, y + 18 + j * 12], fill=(0,) * 3)
    x, y = bg(5, (200, 160, 30))  # hazard
    for k in range(-128, 128, 32): d.polygon([(x + k, y + 127), (x + k + 16, y + 127), (x + k + 80, y), (x + k + 64, y)], fill=(25, 25, 25))
    d.rectangle([x + 128, y, x + 255, y + 127], fill=(0, 0, 0))
    x, y = bg(6, (215, 210, 195)); d.rectangle([x + 6, y + 6, x + 121, y + 36], fill=(170, 30, 25)); d.text((x + 64, y + 21), 'DANGER', font=fc, fill=(240, 240, 230), anchor='mm')
    for j in range(8): d.rectangle([x + 14, y + 48 + j * 9, x + R.randint(70, 114), y + 51 + j * 9], fill=(60, 60, 60))
    x, y = bg(7, (30, 60, 45))   # pcb
    for _ in range(30):
        a, b = x + R.randint(5, 120), y + R.randint(5, 120); d.line([a, b, a + R.randint(-30, 30), b], fill=(150, 130, 60)); d.line([a, b, a, b + R.randint(-20, 20)], fill=(150, 130, 60))
    for _ in range(12):
        a, b = x + R.randint(8, 100), y + R.randint(8, 105); bb = [a, b, a + R.randint(8, 22), b + R.randint(6, 14)]; d.rectangle(bb, fill=R.choice([(20, 20, 22), (20, 20, 22), (160, 120, 60), (50, 80, 150)])); h.rectangle(bb, fill=(220,) * 3)
    x, y = bg(8, (175, 170, 160)); d.text((x + 64, y + 40), 'NO', font=fonts.font('marker', 34), fill=(150, 25, 20), anchor='mm'); d.text((x + 64, y + 85), 'TOUCH', font=fm, fill=(30, 30, 30), anchor='mm')
    x, y = bg(9, (210, 205, 190))  # checklist
    for j in range(9):
        d.rectangle([x + 12, y + 14 + j * 12, x + 19, y + 21 + j * 12], outline=(40, 40, 40)); d.line([x + 26, y + 18 + j * 12, x + R.randint(60, 115), y + 18 + j * 12], fill=(50, 60, 110), width=2)
    x, y = bg(10, (50, 52, 55))  # knobs
    for j in range(2):
        for i in range(3):
            cx, cy = x + 24 + i * 40, y + 36 + j * 56; d.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], fill=(18, 18, 18)); h.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], fill=(255,) * 3)
            a = R.uniform(0, 6); d.line([cx, cy, cx + math.cos(a) * 12, cy + math.sin(a) * 12], fill=(230, 230, 220), width=3)
    x, y = bg(11, (40, 40, 42))  # faders
    for i in range(7):
        cx = x + 16 + i * 16; d.rectangle([cx - 2, y + 14, cx + 2, y + 114], fill=(8, 8, 8)); cy = y + R.randint(25, 100)
        d.rectangle([cx - 6, cy - 7, cx + 6, cy + 7], fill=(190, 185, 175) if i < 6 else (190, 50, 40)); h.rectangle([cx - 6, cy - 7, cx + 6, cy + 7], fill=(255,) * 3)
    x, y = bg(12, (120, 125, 110)); d.text((x + 64, y + 34), 'O2', font=fonts.font('cond', 48), fill=(230, 230, 220), anchor='mm'); d.text((x + 64, y + 80), 'RESERVE', font=fc, fill=(230, 230, 220), anchor='mm'); d.rectangle([x, y + 104, x + 127, y + 116], fill=(40, 120, 60))
    x, y = bg(13, (60, 60, 60))  # fan
    d.ellipse([x + 8, y + 8, x + 120, y + 120], fill=(12, 12, 12)); h.ellipse([x + 8, y + 8, x + 120, y + 120], fill=(0,) * 3)
    for r in (16, 28, 40, 52): d.ellipse([x + 64 - r, y + 64 - r, x + 64 + r, y + 64 + r], outline=(120, 120, 120), width=3); h.ellipse([x + 64 - r, y + 64 - r, x + 64 + r, y + 64 + r], outline=(200,) * 3, width=3)
    d.line([x + 64, y + 10, x + 64, y + 118], fill=(120, 120, 120), width=3); d.line([x + 10, y + 64, x + 118, y + 64], fill=(120, 120, 120), width=3)
    x, y = bg(14, (150, 140, 120)); d.text((x + 64, y + 30), 'SPARE', font=fm, fill=(30, 30, 40), anchor='mm'); d.text((x + 64, y + 62), 'FUSES', font=fm, fill=(30, 30, 40), anchor='mm'); d.text((x + 64, y + 98), 'B-12', font=fm, fill=(140, 30, 20), anchor='mm')
    x, y = bg(15, (25, 25, 28))  # sockets
    for j in range(3):
        for i in range(3):
            cx, cy = x + 26 + i * 38, y + 26 + j * 38; d.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], fill=(150, 150, 150)); d.ellipse([cx - 9, cy - 9, cx + 9, cy + 9], fill=(10, 10, 10)); h.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], fill=(220,) * 3); h.ellipse([cx - 8, cy - 8, cx + 8, cy + 8], fill=(0,) * 3)
    c = arr(im) * (0.8 + 0.3 * pnoise(S, 12, 5)[..., None]); hh = arr(hm)[..., 0]
    return dict(c=c, n=nrm(blur(hh, 1.5, False), 5), r=0.5)

@made('ob_leds', v=2)
def _leds():
    """4x4 atlas of indicator lights and readouts."""
    S = 512; im, d = canvas(S, S, (6, 6, 7)); R = random.Random(3)
    C = [(60, 255, 90), (255, 150, 30), (255, 40, 30), (70, 170, 255), (255, 230, 180)]
    dim = lambda c, k: tuple(int(v * k) for v in c)
    for i in range(16):
        x, y = (i % 4) * 128, (i // 4) * 128; k = i % 4; main = C[(i // 4) % 4]
        if k == 0:
            for a in range(10):
                for b in range(8):
                    c = R.choice([main, main, C[0], C[1], C[2]]); on = R.random() < 0.45
                    d.rectangle([x + 8 + a * 11.5, y + 10 + b * 14, x + 13 + a * 11.5, y + 15 + b * 14], fill=dim(c, R.uniform(0.5, 1) if on else 0.08))
        elif k == 1:
            d.rectangle([x + 8, y + 14, x + 120, y + 60], fill=dim(main, 0.07)); d.rectangle([x + 8, y + 70, x + 120, y + 112], fill=dim(main, 0.07))
            d.text((x + 64, y + 37), f'{R.randint(10, 99)}.{R.randint(0, 99):02d}', font=fonts.font('mono', 36), fill=main, anchor='mm'); d.text((x + 64, y + 91), f'{R.choice(["AUX", "PSI", "BUS", "TMP"])} {R.randint(10, 99)}', font=fonts.font('mono', 26), fill=dim(main, 0.7), anchor='mm')
        elif k == 2:
            for a in range(14):
                v = R.randint(3, 16)
                for b in range(16): d.rectangle([x + 8 + a * 8, y + 116 - b * 7, x + 13 + a * 8, y + 120 - b * 7], fill=dim(C[0] if b < 9 else C[1] if b < 13 else C[2], 0.8 if b < v else 0.06))
        else:
            for a in range(5):
                for b in range(5):
                    c = R.choice([main, main, C[4], C[1]]); on = R.random() < 0.5
                    d.rounded_rectangle([x + 8 + a * 23, y + 8 + b * 23, x + 26 + a * 23, y + 24 + b * 23], 3, fill=dim(c, R.uniform(0.35, 0.8) if on else 0.07))
                    d.line([x + 12 + a * 23, y + 16 + b * 23, x + 22 + a * 23, y + 16 + b * 23], fill=(0, 0, 0), width=2)
    return dict(c=arr(im))

@made('ob_tape', 4.0)
def _tape():
    w, h = 256, 64; n = nz(w, h, 16, 3, 4); y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    wr = np.sin(x * 0.25 + n * 8) * 0.5 + np.sin(x * 0.9) * 0.15
    edge = (np.minimum(x, w - 1 - x) > 6 + 8 * nz(w, h, 32, 9, 2)).astype(np.float32)
    c = np.ones((h, w, 3), np.float32) * (0.72 + 0.2 * n + 0.04 * wr)[..., None]
    return dict(c=c, o=edge, n=nrm(wr + n, 1.5), r=0.55)

@made('ob_hull', v=2)
def _hull():
    """Tiling welded hull plating, patched and streaked."""
    S = 1024; R = random.Random(21); c = np.zeros((S, S, 3), np.float32); h = np.zeros((S, S), np.float32); r = np.zeros((S, S), np.float32)
    base = tex._maps('ph:rusty_metal_sheet'); grime = lum(base['c']); grime = (grime - grime.mean()) / (grime.std() + 1e-3)
    pal = ['#6e6a60', '#5f645e', '#77705f', '#585a5a', '#6a5a48', '#4f5a58', '#7a7468']
    def split(x0, y0, x1, y1, k):
        w, hh = x1 - x0, y1 - y0
        if k > 0 and (w > 200 or hh > 200):
            t = R.uniform(0.35, 0.65)
            if w > hh: m = int(x0 + w * t); split(x0, y0, m, y1, k - 1); split(m, y0, x1, y1, k - 1)
            else: m = int(y0 + hh * t); split(x0, y0, x1, m, k - 1); split(x0, m, x1, y1, k - 1)
            return
        c[y0:y1, x0:x1] = col(R.choice(pal)) * R.uniform(0.85, 1.1); r[y0:y1, x0:x1] = R.uniform(0.4, 0.7)
        yy, xx = np.mgrid[y0:y1, x0:x1]; e = np.minimum.reduce([yy - y0, y1 - 1 - yy, xx - x0, x1 - 1 - xx]).astype(np.float32)
        h[y0:y1, x0:x1] = sstep(0, 7, e) * R.uniform(0.6, 1.0)
        for (px, py) in [(x0 + 16, y0 + 16), (x1 - 16, y0 + 16), (x0 + 16, y1 - 16), (x1 - 16, y1 - 16)] + [((x0 + x1) // 2, y0 + 14), ((x0 + x1) // 2, y1 - 14)]:
            cv2.circle(h, (px, py), 5, 1.5, -1, cv2.LINE_AA)
    split(0, 0, S, S, 5)
    n1 = pnoise(S, 4, 3, 5); n2 = pnoise(S, (24, 3), 4, 4); n3 = pnoise(S, 32, 5, 3)
    cav = cavity(h, 8, 1.2)
    c = c * (1 + 0.10 * grime[..., None]) * (0.8 + 0.35 * n1[..., None]) * (0.45 + 0.55 * cav[..., None])
    rust = sstep(0.62, 0.85, n2 * 0.6 + (1 - cav) * 0.5 + n3 * 0.3)
    c = mix(c, col('#5a3420') * (0.7 + 0.6 * n3[..., None]), rust * 0.6)
    r = np.clip(r + (n1 - 0.5) * 0.3 + rust * 0.3, 0.2, 1)
    hn = np.clip(h / 1.5, 0, 1).astype(np.float32)
    return dict(c=c, n=h2n(blur(hn, 1.2) + (grime * 0.01), 10)[..., :2] * 2 - 1, r=r.astype(np.float32), m=0.25, h=hn, d=0.012, tile=True, size=2.4)

@made('ob_sheet', 1.5, v=3)
def _sheet():
    """Battered yellow plastic sheeting, taped and creased."""
    w, h = 768, 512; R = random.Random(5)
    n1 = nz(w, h, 6, 1, 5); n2 = nz(w, h, 24, 2, 3); y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    cr = np.zeros((h, w), np.float32)
    for _ in range(70):
        a = (R.choice([0, w, R.randint(0, w)]), R.choice([0, 0, h, R.randint(0, h)])); ang = R.uniform(0, 6.3); L = R.uniform(60, 300)
        cv2.line(cr, a, (int(a[0] + math.cos(ang) * L), int(a[1] + math.sin(ang) * L)), R.uniform(-1, 1), R.randint(1, 4), cv2.LINE_AA)
    cr = blur(cr, 2.5, False)
    c = np.ones((h, w, 3), np.float32) * col('#f0cc48') * (0.85 + 0.2 * n1[..., None]) * (1 + 0.25 * cr[..., None])
    dirt = sstep(0.55, 1.0, y / h) * sstep(0.3, 0.8, n2 * 0.5 + n1 * 0.6) + sstep(0.68, 0.9, n1) * 0.4
    c = mix(c, col('#6a5028'), np.clip(dirt, 0, 1) * 0.4)
    im = Image.fromarray(u8(c)); d = ImageDraw.Draw(im); hm = Image.fromarray(u8(np.clip(cr * 0.4 + 0.5 + (n1 - 0.5) * 0.5, 0, 1))); hd = ImageDraw.Draw(hm)
    for sx in (w // 3, 2 * w // 3): d.line([sx, 0, sx + 6, h], fill=(200, 165, 55), width=4); hd.line([sx, 0, sx + 6, h], fill=230, width=6)
    for _ in range(4):
        cx, cy, a, L = R.randint(60, w - 60), R.randint(60, h - 60), R.uniform(0, 3.14), R.randint(40, 80)
        p = [(cx - math.cos(a) * L / 2, cy - math.sin(a) * L / 2), (cx + math.cos(a) * L / 2, cy + math.sin(a) * L / 2)]
        d.line(p, fill=R.choice([(150, 145, 135), (190, 160, 90)]), width=11); hd.line(p, fill=180, width=11)
    for _ in range(1):
        px, py, s = R.randint(40, w - 160), R.randint(80, h - 160), R.randint(70, 120)
        d.rectangle([px, py, px + s, py + s * 0.7], fill=(205, 165, 60), outline=(160, 125, 45), width=2); hd.rectangle([px, py, px + s, py + s * 0.7], fill=170)
    for i in range(9):
        cx = 30 + i * (w - 60) / 8; d.ellipse([cx - 9, 10, cx + 9, 28], fill=(150, 150, 150), outline=(60, 60, 60), width=2); d.ellipse([cx - 4, 15, cx + 4, 23], fill=(20, 20, 20))
    c = arr(im) * (0.88 + 0.2 * n2[..., None])
    return dict(c=c, n=nrm(arr(hm), 10), r=np.clip(0.35 + dirt * 0.4 + (n2 - 0.5) * 0.2, 0.2, 0.9).astype(np.float32))

@made('ob_scrawl', 2.0)
def _scrawl():
    """Welders' initials and symbols scratched into plating (2x2 cells)."""
    w, h = 512, 256; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); R = random.Random(8)
    words = ['JAH', 'I&I', 'ZION', 'A.M. 61', 'ONE LOVE', 'K.T.', 'DUB', 'R.B+M']
    for i, t in enumerate(words):
        x, y = (i % 4) * 128 + 64, (i // 4) * 128 + 50
        d.text((x, y), t, font=fonts.font('marker', 34 if len(t) < 5 else 22), fill=255, anchor='mm')
        if i % 2 == 0:
            pts = [(x + math.sin(k * 2.513) * 26, y + 48 - math.cos(k * 2.513) * 26) for k in range(6)]; d.line(pts, fill=255, width=3)
        else:
            for k in range(3): d.line([x - 40, y + 36 + k * 12, x + 40 - k * 10, y + 34 + k * 12], fill=255, width=4)
    o = arr(im) * (0.5 + 0.5 * sstep(0.3, 0.6, nz(w, h, 32, 4)))
    return dict(c=np.ones((h, w, 3), np.float32) * 0.9, o=o.astype(np.float32), r=0.6)

@made('ob_net')
def _net():
    """Coarse cargo netting, tiling."""
    S = 256; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 6
    a = np.abs(((x + y) % 1) - 0.5); b = np.abs(((x - y) % 1) - 0.5); dd = np.minimum(a, b)
    o = sstep(0.09, 0.05, dd); c = np.ones((S, S, 3), np.float32) * (0.55 + 0.4 * (1 - dd * 10).clip(0, 1))[..., None]
    return dict(c=c, o=o.astype(np.float32), r=0.9, tile=True, size=0.8, mode='cut')
