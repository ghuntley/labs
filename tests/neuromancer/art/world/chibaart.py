# Pictures, signs and decals made for the Chiba sets. Generated sheets `ch-*.jpg` sit beside the `nm-*.jpg` ones.
import os, math, random, functools, hashlib
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from common import *
import art, surf, fonts
from art import rs, lum, nrm, rgb8, arr, nz, canvas, textmask
from gentex import h2n, pnoise, blur, sstep, mix, col


@functools.lru_cache(8)
def sheet(n): return load_img(f'{art.GENSRC}/ch-{n}.jpg')
def crop(n, x0, y0, x1, y1):
    a = sheet(n); H, W = a.shape[:2]; return a[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)].copy()


def made(name, aspect=1.0, v=1):
    """Register a picture; bump `v` to remake it."""
    def w(f):
        stamp = f'{surf.IMG}/{name}.chv'
        if os.path.exists(f'{surf.IMG}/{name}.npz') and (not os.path.exists(stamp) or open(stamp).read() != str(v)):
            for e in ('.v',):
                if os.path.exists(f'{surf.IMG}/{name}{e}'): os.remove(f'{surf.IMG}/{name}{e}')
        def b():
            d = f(); open(stamp, 'w').write(str(v)); return d
        art.CAT[name] = (b, aspect); return f
    return w


def cut(name, sh, box, size, kind='art', v=1, gain=1.0):
    def b():
        c = np.clip(rs(crop(sh, *box), *size) * gain, 0, 1); l = lum(c)
        if kind == 'flat': return dict(c=c, r=0.4)
        if kind == 'art':
            hp = l - blur(l, 6, False); return dict(c=c, n=nrm(hp, 4), r=np.clip(0.45 + hp * 2, 0.25, 0.7))
        hp = blur(l, 1.2, False); hp = hp - blur(l, 16, False) * 0.6
        return dict(c=c, n=nrm(hp, 6), r=np.clip(0.6 - hp * 0.8, 0.25, 0.9))
    made(name, size[0] / size[1], v)(b)
def quad4(i, e=0.008):
    x, y = (i % 2) / 2, (i // 2) / 2; return (x + e, y + e, x + 0.5 - e, y + 0.5 - e)

for i in range(4): cut(f'ch_kand{i}', 'kandinsky', quad4(i), (384, 384))
for i, n in enumerate(('ch_stars', 'ch_carp', 'ch_cages', 'ch_food')): cut(n, 'market', quad4(i), (448, 448), 'relief')
for i, n in enumerate(('ch_flyers', 'ch_mural', 'ch_greece', 'ch_ad')): cut(n, 'streetart', quad4(i), (448, 448), 'art')
cut('ch_barwall', 'barwall', (0, 0, 1, 1), (768, 768), 'relief')
cut('ch_backbar', 'backbar', (0.01, 0.03, 0.99, 0.97), (768, 448), 'flat', gain=1.15)


# ------------------------------------------------------------------ signs under our own names
def _own(fn, *a, **k):
    """Run one of art's sign makers, filing the result under a ch_ name."""
    keep = art._cached
    art._cached = lambda name, build: keep('ch_' + name, build)
    try: return fn(*a, **k)
    finally: art._cached = keep
def neon(*a, **k): return _own(art.neon, *a, **k)
def sign(*a, **k): return _own(art.sign, *a, **k)
def stencil(*a, **k): return _own(art.stencil, *a, **k)
def term(*a, **k): return _own(art.term, *a, **k)


def F(k, px): return fonts.font(k, px)
def weather(c, k=0.3, seed=0):
    h, w = c.shape[:2]; n = nz(w, h, 6, seed, 5); f = nz(w, h, 40, seed + 7, 2)
    return c * (1 - k * sstep(0.35, 0.9, n) - k * 0.3 * f)[..., None]
def fit_text(d, xy, t, f, px, maxw, fill, **k):
    while px > 8 and F(f, px).getlength(t) > maxw: px -= 2
    d.text(xy, t, font=F(f, px), fill=fill, anchor='mm', **k)


# ---- sign atlases: eight tall light boxes and eight wide ones
TALL = [('居酒屋', '#f4ecd8', '#b01818'), ('麻雀', '#e8c020', '#141414'), ('電脳修理', '#f0f0f0', '#1848a0'), ('焼鳥', '#f8f0e0', '#c02818'),
        ('質屋', '#f0e0b0', '#1c1c1c'), ('診療所', '#ffffff', '#108a50'), ('ホテル', '#ffffff', '#c02870'), ('夜食処', '#1a1a1a', '#f0e8d0')]
WIDE = [('中古部品', 'USED PARTS', '#ffffff', '#b85a10'), ('二十四時間', 'OPEN ALL NIGHT', '#101010', '#e8c020'), ('両替', 'EXCHANGE', '#ffffff', '#186a40'),
        ('寿司', 'SUSHI', '#f0ece0', '#1a2448'), ('カラオケ', 'KARAOKE', '#ffffff', '#a01860'), ('義体', 'PROSTHETICS', '#e8f8ff', '#106080'),
        ('拉麺', 'NOODLES', '#ffffff', '#b01c14'), ('立入禁止', 'NO ENTRY', '#f0f0f0', '#202024')]
def _tall(i):
    t, fg, bg = TALL[i]; w, h = 128, 512; im, d = canvas(w, h, bg)
    d.rectangle([5, 5, w - 6, h - 6], outline=rgb8(fg), width=4)
    n = len(t); px = min(96, int(400 / n)); f = ['jpbold', 'jpbrush', 'jp', 'jpbrush', 'jpserif', 'jp', 'jpround', 'jpbrush'][i]
    for j, ch in enumerate(t): d.text((w / 2, h / 2 + (j - (n - 1) / 2) * px * 1.08), ch, font=F(f, px), fill=rgb8(fg), anchor='mm')
    d.rectangle([20, 22, w - 20, 34], fill=rgb8(fg)); d.text((w / 2, h - 30), f'{i % 5 + 2}F', font=F('cond', 30), fill=rgb8(fg), anchor='mm')
    return weather(arr(im), 0.35, i)
@made('ch_tall', 2.0)
def _talla(): return dict(c=np.concatenate([_tall(i) for i in range(8)], 1), r=0.4)
def _wide(i):
    t, sub, fg, bg = WIDE[i]; w, h = 512, 128; im, d = canvas(w, h, bg)
    d.rectangle([4, 4, w - 5, h - 5], outline=rgb8(fg), width=3)
    fit_text(d, (w / 2, 52), t, ['jpbold', 'jp', 'jpbrush'][i % 3], 74, 460, rgb8(fg))
    fit_text(d, (w / 2, 106), sub, 'cond', 24, 400, rgb8(fg))
    return weather(arr(im), 0.3, 20 + i)
@made('ch_wide', 1.0)
def _widea(): return dict(c=np.concatenate([np.concatenate([_wide(j * 2), _wide(j * 2 + 1)], 1) for j in range(4)], 0), r=0.4)
def talluv(i): return art.sub(i % 8, 8, 1, 0.01)
def wideuv(i): return art.sub(i % 8, 2, 4, 0.01)

NEONS = [('酒', '#ff3020'), ('BAR', '#30c0ff'), ('夢', '#ff40a0'), ('24H', '#ffb020'), ('茶', '#40ff90'), ('HOTEL', '#ff5030'), ('電', '#a060ff'), ('LIVE', '#30ffd0'),
         ('肉', '#ff7020'), ('OPEN', '#ff3050'), ('湯', '#60a0ff'), ('RAM', '#c0ff40'), ('麺', '#ffd040'), ('GIN', '#ff40c0'), ('龍', '#40e0ff'), ('CLUB', '#ff60a0')]
@made('ch_neons', 1.0)
def _neons():
    S = 1024; out = np.zeros((S, S, 3), np.float32); C = 256
    for i, (t, c) in enumerate(NEONS):
        im = Image.new('L', (C, C)); d = ImageDraw.Draw(im); jp = fonts.is_cjk(t)
        fit_text(d, (C / 2, C / 2), t, 'jpround' if jp else 'tube', 150 if jp else 110, 180, 255)
        m = arr(im)
        if jp: m = m - cv2.erode(m, np.ones((7, 7), np.uint8)) * 0.9
        im2 = Image.new('L', (C, C)); d2 = ImageDraw.Draw(im2)
        if i % 3 == 0: d2.ellipse([22, 22, C - 22, C - 22], outline=255, width=6)
        elif i % 3 == 1: d2.rounded_rectangle([22, 60, C - 22, C - 60], 24, outline=255, width=6)
        else: d2.line([40, 190, C - 40, 190], fill=255, width=6)
        m2 = arr(im2); A_, B_ = col(c), col(NEONS[(i + 5) % 16][1])
        core = blur(cv2.erode(m, np.ones((3, 3), np.uint8)), 1, False)
        o = m[..., None] * A_ + core[..., None] * 0.3 + m2[..., None] * B_
        o = o + blur(m, 5, False)[..., None] * A_ * 0.5 + blur(m, 16, False)[..., None] * A_ * 0.3 + blur(m2, 7, False)[..., None] * B_ * 0.5
        y, x = np.mgrid[0:C, 0:C]; e = np.minimum.reduce([y, x, C - 1 - y, C - 1 - x]); o *= sstep(0, 16, e)[..., None]
        out[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = o
    return dict(c=np.clip(out, 0, 1))
def neonuv(i): return art.sub(i % 16, 4, 4, 0.01)


@made('ch_lantern', 2.0)
def _lantern():
    """Four paper lantern skins side by side, each wrapping once around."""
    w, h = 256, 512; out = []
    for i, (bg, fg, t) in enumerate([('#ff4a20', '#200804', '酒処'), ('#ffc070', '#301008', '焼鳥'), ('#ff3018', '#180404', '麺'), ('#ffe0b0', '#a01810', '祭')]):
        im, d = canvas(w, h, bg)
        for cx in (64, 192):
            for j, ch in enumerate(t):
                px = 100 if len(t) == 1 else 84
                g = Image.new('L', (200, 200)); ImageDraw.Draw(g).text((100, 100), ch, font=F('jpbrush', 170), fill=255, anchor='mm')
                g = g.resize((int(px * 0.75), int(px * 1.5))); im.paste(rgb8(fg), (cx - g.width // 2, int(h / 2 + (j - (len(t) - 1) / 2) * px * 1.6 - g.height / 2)), g)
        c = arr(im); y = np.linspace(0, 1, h)[:, None, None]
        rib = 0.82 + 0.18 * np.abs(np.sin(y * math.pi * 16)); fall = 0.45 + 0.55 * np.sin(y * math.pi) ** 0.7
        out.append(c * rib * fall * (0.9 + 0.2 * nz(w, h, 8, i)[..., None]))
    return dict(c=np.concatenate(out, 1))

@made('ch_noren', 2.0)
def _noren():
    """Four cloth curtains: two across, two down."""
    w, h = 512, 128; out = []
    for i, (bg, fg, t) in enumerate([('#1c2a4a', '#e8e0d0', '茶壺'), ('#8a1c14', '#f0e8d8', '焼鳥'), ('#1e3a2c', '#e8e0c8', '寿司'), ('#d8d0c0', '#1a1a1a', '拉麺')]):
        im, d = canvas(w, h, bg)
        for j, ch in enumerate(t): d.text((w * (0.375 + 0.25 * j), h / 2), ch, font=F('jpbrush', 96), fill=rgb8(fg), anchor='mm')
        for cx in (64, 448):
            d.ellipse([cx - 36, 28, cx + 36, 100], outline=rgb8(fg), width=7); d.rectangle([cx - 18, 58, cx + 18, 70], fill=rgb8(fg))
        c = weather(arr(im), 0.4, 40 + i); y, x = np.mgrid[0:h, 0:w]
        out.append(c * (0.92 + 0.08 * np.sin(x * 2.0) * np.sin(y * 2.0))[..., None])
    return dict(c=np.concatenate([np.concatenate(out[:2], 1), np.concatenate(out[2:], 1)], 0).astype(np.float32), r=0.9)
def norenuv(i): return art.sub(i % 4, 2, 2, 0.005)


# ---- bar dressing
@made('ch_barmenu', 0.75)
def _barmenu():
    w, h = 384, 512; im, d = canvas(w, h, (26, 28, 26)); R = random.Random(4)
    d.text((w / 2, 44), 'THE CHAT', font=F('marker', 46), fill=(236, 214, 150), anchor='mm'); d.line([60, 80, w - 60, 80], fill=(200, 120, 100), width=3)
    items = ['DRAFT KIRIN', 'SAPPORO', 'TSINGTAO', 'CARLSBERG', 'WHISKY SOUR', 'RYE  /  NEAT', 'SAKE (HOT)', 'HIGHBALL', 'APOLLINARIS']
    for i, t in enumerate(items):
        y = 104 + i * 38; d.text((28, y), t, font=F('marker', 22), fill=(222, 222, 214)); d.text((w - 30, y + 2), f'{R.randint(3, 18)}00', font=F('marker', 20), fill=(230, 150, 120), anchor='ra')
    d.text((w / 2, 474), 'NO CREDIT  -  NO TROUBLE', font=F('marker', 20), fill=(150, 200, 220), anchor='mm')
    c = arr(im); sm = nz(w, h, 5, 3); return dict(c=c + (sstep(0.4, 1, sm) * 0.08)[..., None], r=0.9)

@made('ch_flags', 4.0)
def _flags():
    """Eight invented signal flags and pennants of far ports."""
    S = 128; im, d = canvas(S * 4, S * 2); R = random.Random(8)
    P = [(170, 30, 30), (230, 190, 40), (30, 60, 140), (235, 230, 215), (30, 110, 70), (25, 25, 28), (220, 110, 30)]
    for i in range(8):
        x, y = (i % 4) * S, (i // 4) * S; a, b, c = R.sample(P, 3); d.rectangle([x, y, x + S, y + S], fill=a); k = i % 6
        if k == 0: d.rectangle([x, y + 42, x + S, y + 86], fill=b)
        elif k == 1: d.polygon([(x, y), (x + S, y), (x, y + S)], fill=b)
        elif k == 2: d.rectangle([x + 50, y, x + 78, y + S], fill=b); d.rectangle([x, y + 50, x + S, y + 78], fill=b)
        elif k == 3: d.ellipse([x + 34, y + 34, x + 94, y + 94], fill=b)
        elif k == 4: d.rectangle([x, y, x + 64, y + 64], fill=b); d.rectangle([x + 64, y + 64, x + S, y + S], fill=b)
        else:
            for j in range(4): d.rectangle([x + j * 32, y, x + j * 32 + 16, y + S], fill=b)
        if i > 5: d.rectangle([x + 48, y + 48, x + 80, y + 80], fill=c)
    return dict(c=weather(arr(im), 0.5, 9) * 0.85, r=0.9)

@made('ch_photos', 2.0)
def _photos():
    """Sixteen small framed snapshots cut from the bar collage."""
    a = sheet('barwall'); R = random.Random(2); S = 128; out = np.zeros((S * 2, S * 4, 3), np.float32)
    boxes = [(0.02, 0.03, 0.27, 0.2), (0.62, 0.04, 0.84, 0.2), (0.02, 0.22, 0.22, 0.4), (0.24, 0.24, 0.5, 0.4), (0.68, 0.28, 0.96, 0.5), (0.34, 0.6, 0.56, 0.78), (0.62, 0.6, 0.9, 0.84), (0.8, 0.36, 0.99, 0.6)]
    for i, b in enumerate(boxes):
        c = rs(crop('barwall', *b), S, S); c[:8] = c[-8:] = 0.8; c[:, :8] = c[:, -8:] = 0.8
        out[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = c
    return dict(c=out, r=0.35)

@made('ch_juke', 0.5)
def _juke():
    w, h = 256, 512; im, d = canvas(w, h, (20, 8, 6))
    for i, c in enumerate([(255, 60, 30), (255, 150, 30), (255, 220, 80), (60, 200, 255)]):
        o = 14 + i * 14; d.arc([o, o, w - o, w - o], 180, 360, fill=c, width=9); d.line([o, 128, o, h - 20], fill=c, width=9); d.line([w - o, 128, w - o, h - 20], fill=c, width=9)
    d.rectangle([76, 120, w - 76, 250], fill=(250, 230, 190))
    for j in range(8):
        for i in range(2): d.rectangle([84 + i * 46, 128 + j * 15, 124 + i * 46, 138 + j * 15], fill=(255, 250, 240), outline=(200, 40, 30))
    for j in range(10): d.line([80, 280 + j * 18, w - 80, 280 + j * 18], fill=(255, 120 + j * 8, 40), width=6)
    d.ellipse([100, 330, 156, 386], fill=(255, 220, 120)); c = arr(im)
    return dict(c=np.clip(c + blur(c, 6, False) * 0.5, 0, 1))

@made('ch_tabletop', v=2)
def _tabletop():
    """A scarred round bar top: planks, ring stains, burns."""
    S = 512; y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S; R = random.Random(5)
    pl = np.floor(x * 6); tone = np.array([R.uniform(0.75, 1.15) for _ in range(7)], np.float32)[pl.astype(int)]
    grain = pnoise(S, (48, 4), 3, 4); c = col('#4a2c1c') * (tone * (0.7 + 0.5 * grain))[..., None]
    seam = (np.abs((x * 6) % 1 - 0.5) > 0.485).astype(np.float32); c *= (1 - 0.7 * seam)[..., None]
    im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    for _ in range(14):
        cx, cy, r = R.uniform(80, 430), R.uniform(80, 430), R.uniform(22, 34); d.arc([cx - r, cy - r, cx + r, cy + r], R.uniform(0, 90), R.uniform(200, 360), fill=R.randint(90, 200), width=4)
    for _ in range(60):
        cx, cy, a, l = R.uniform(0, S), R.uniform(0, S), R.uniform(0, 6.3), R.uniform(10, 60); d.line([cx, cy, cx + math.cos(a) * l, cy + math.sin(a) * l], fill=70, width=1)
    m = blur(arr(im), 0.8, False); r_ = np.sqrt((x - 0.5) ** 2 + (y - 0.5) ** 2) * 2
    edge = sstep(0.8, 1.0, r_ + (pnoise(S, 12, 8) - 0.5) * 0.2)
    c = mix(c, col('#7a5a40'), edge * 0.4); c = c * (1 - 0.5 * m)[..., None]
    return dict(c=c, n=nrm(grain * 0.3 - seam - m * 0.3, 3), r=np.clip(0.3 + m * 0.4 + edge * 0.3 + grain * 0.15, 0, 1))


# ---- Deane's office
@made('ch_fret', 4.0)
def _fret():
    """Stepped-fret frieze in gilt on dark lacquer."""
    w, h = 1024, 256; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); u = 16
    motif = [(0, 12), (2, 12), (2, 10), (4, 10), (4, 8), (6, 8), (6, 6), (8, 6), (8, 4), (14, 4), (14, 10), (10, 10), (10, 7), (12, 7)]
    for k in range(4):
        pts = [(k * 256 + a * u, b * u + 8) for a, b in motif]; d.line(pts, fill=255, width=14, joint='curve')
    d.rectangle([0, 14, w, 30], fill=255); d.rectangle([0, h - 30, w, h - 14], fill=255)
    m = arr(im); hm = blur(m, 3, False); n = nz(w, h, 12, 4)
    c = mix(np.ones((h, w, 3), np.float32) * col('#2a1810'), col('#c89a48') * (0.7 + 0.4 * n[..., None]), m)
    return dict(c=c, n=nrm(hm, 8), r=0.6 - 0.25 * m, m=m * 0.9)

@made('ch_sun')
def _sun():
    """A carved sun disc."""
    S = 512; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 2 - 1; r = np.sqrt(x * x + y * y); a = np.arctan2(y, x)
    h = np.zeros_like(r)
    h += ((r > 0.9) & (r < 0.98)) * 0.6
    h += ((r > 0.62) & (r < 0.88)) * (np.abs(((a / math.tau * 16) % 1) - 0.5) < (0.88 - r) * 1.8) * 0.8
    h += ((r > 0.42) & (r < 0.58)) * (((a / math.tau * 20) % 1) < 0.7) * 0.7
    h += ((r > 0.46) & (r < 0.54) & (np.abs(((a / math.tau * 20) % 1) - 0.35) < 0.15)) * -0.4
    h += (r < 0.36) * 0.8
    face = ((np.abs(np.abs(x) - 0.14) < 0.07) & (np.abs(y + 0.08) < 0.035)) | ((np.abs(x) < 0.13) & (np.abs(y - 0.16) < 0.03))
    h = h - face * 0.6; h = blur(h.astype(np.float32), 2.5, False); n = pnoise(S, 10, 2)
    c = mix(np.ones((S, S, 3), np.float32) * col('#3a5a50'), col('#c09048'), sstep(0.2, 0.6, h)) * (0.75 + 0.4 * n[..., None])
    return dict(c=c, n=nrm(h, 10), r=0.7 - 0.35 * sstep(0.2, 0.6, h), m=sstep(0.2, 0.6, h) * 0.9)

@made('ch_drawers', 0.5)
def _drawers():
    w, h = 256, 512; im, d = canvas(w, h, (150, 118, 80)); hm, hd = canvas(w, h, (60, 60, 60)); R = random.Random(3)
    for j in range(10):
        for i in range(4):
            x, y = i * 64, j * 51; t = R.randint(-14, 14); d.rectangle([x + 3, y + 3, x + 60, y + 48], fill=(176 + t, 142 + t, 100 + t)); hd.rectangle([x + 3, y + 3, x + 60, y + 48], fill=(200, 200, 200))
            d.rectangle([x + 18, y + 10, x + 46, y + 26], fill=(150, 120, 60)); d.rectangle([x + 21, y + 13, x + 43, y + 23], fill=(225, 215, 190)); d.line([x + 24, y + 18, x + 40, y + 18], fill=(60, 50, 40))
            d.ellipse([x + 27, y + 31, x + 37, y + 41], fill=(170, 130, 60)); hd.ellipse([x + 27, y + 31, x + 37, y + 41], fill=(255, 255, 255))
    c = arr(im) * (0.8 + 0.3 * nz(w, h, 16, 1)[..., None]); return dict(c=c, n=nrm(blur(arr(hm)[..., 0], 1.5, False), 6), r=0.5)

@made('ch_printout', 0.5)
def _printout():
    w, h = 192, 384; im, d = canvas(w, h, (222, 208, 170)); R = random.Random(1)
    for j in range(12):
        if j % 2: d.rectangle([16, j * 32, w - 16, j * 32 + 32], fill=(196, 204, 168))
    for y in range(6, h, 16): d.ellipse([4, y, 10, y + 6], fill=(60, 55, 50)); d.ellipse([w - 10, y, w - 4, y + 6], fill=(60, 55, 50))
    for y in range(8, h - 8, 8):
        x = 24
        while x < w - 40 and R.random() < 0.85: l = R.randint(6, 30); d.rectangle([x, y, x + l, y + 3], fill=(80, 78, 84)); x += l + 6
    return dict(c=arr(im), r=0.85)

@made('ch_label', 1.5)
def _label():
    w, h = 384, 256; im, d = canvas(w, h, (232, 228, 216))
    d.rectangle([0, 0, w, 56], fill=(176, 40, 30)); d.text((w / 2, 29), 'J. DEANE  IMPORT EXPORT', font=F('cond', 38), fill=(245, 240, 230), anchor='mm')
    d.text((90, 140), '生姜', font=F('jpbold', 70), fill=(30, 30, 30), anchor='mm')
    for i, t in enumerate(['PRESERVED GINGER', 'TING TING DJAHE', 'NET 40 KG', 'CHIBA / KOBE']): d.text((180, 80 + i * 30), t, font=F('cond', 26), fill=(40, 40, 40))
    R = random.Random(3); x = 180
    while x < 360: b = R.randint(1, 5); d.rectangle([x, 206, x + b, 240], fill=(20, 20, 20)); x += b + R.randint(2, 5)
    return dict(c=weather(arr(im), 0.3, 2), r=0.6)

@made('ch_check')
def _check():
    y, x = np.mgrid[0:64, 0:64]; m = ((x // 8 + y // 8) % 2).astype(np.float32); return dict(c=mix(np.ones((64, 64, 3), np.float32) * 0.92, col('#2850b0'), m), r=0.5)


# ---- decals and light cards
@made('ch_smoke', 2.0)
def _smoke():
    """A drifting stratum of smoke, for additive cards."""
    w, h = 512, 256; y, x = np.mgrid[0:h, 0:w].astype(np.float32); u, v = x / w * 2 - 1, y / h * 2 - 1
    n = rs(pnoise(512, (4, 8), 11, 5), w, h); n2 = rs(pnoise(512, (8, 16), 12, 4), w, h)
    warp = cv2.remap(n, (x + (n2 - 0.5) * 120).astype(np.float32), (y + (n2 - 0.5) * 60).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    env = np.clip(1 - u * u, 0, 1) * np.clip(1 - v * v, 0, 1)
    a = sstep(0.3, 0.85, warp) * env ** 1.5
    return dict(c=np.repeat(a[..., None], 3, 2).astype(np.float32))

@made('ch_plume', 0.5)
def _plume():
    w, h = 256, 512; y, x = np.mgrid[0:h, 0:w].astype(np.float32); u, t = x / w * 2 - 1, 1 - y / h
    n = rs(pnoise(512, (6, 6), 21, 5), w, h); n2 = rs(pnoise(512, (10, 10), 22, 3), w, h)
    warp = cv2.remap(n, (x + (n2 - 0.5) * 90).astype(np.float32), (y + (n2 - 0.5) * 90).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    wd = 0.15 + 0.6 * t; off = 0.15 * np.sin(t * 5)
    a = np.exp(-((u - off) / wd) ** 2 * 2) * sstep(0.25, 0.75, warp) * sstep(0, 0.1, t) * (1 - t) ** 1.2 * (1 - sstep(0.75, 1, np.abs(u)))
    return dict(c=np.repeat(np.clip(a * 1.6, 0, 1)[..., None], 3, 2).astype(np.float32))

@made('ch_glow', 1.0)
def _glow():
    S = 128; d = art.radial(S); v = np.clip(1 - d, 0, 1) ** 2; return dict(c=np.repeat(v[..., None], 3, 2).astype(np.float32))

@made('ch_spill', 1.0)
def _spill():
    """Light falling off from the top edge of a card."""
    S = 128; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S
    v = (1 - y) ** 2 * np.clip(1 - np.abs(x * 2 - 1) ** 4, 0, 1) * sstep(0, 0.04, y); return dict(c=np.repeat(v[..., None], 3, 2).astype(np.float32))

@made('ch_road', 1.0)
def _road():
    """Worn road paint: 止まれ, a crossing arrow, hatching and a lane dash."""
    S = 512; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    for j, ch in enumerate('止まれ'):
        g = Image.new('L', (128, 128)); ImageDraw.Draw(g).text((64, 64), ch, font=F('jp', 110), fill=255, anchor='mm'); g = g.resize((150, 160)); im.paste(g, (50, 10 + (2 - j) * 0 + j * 165))
    d.polygon([(384, 20), (460, 130), (410, 130), (410, 250), (358, 250), (358, 130), (308, 130)], fill=255)
    for k in range(0, 8): d.polygon([(270 + k * 50, 500), (295 + k * 50, 500), (395 + k * 50, 290), (370 + k * 50, 290)], fill=255)
    m = arr(im).copy(); m[256:285, 256:] = 0; m[:, 250:262] = 0
    n = pnoise(S, 16, 5, 5); f = pnoise(S, 64, 6, 2); o = m * sstep(0.25, 0.5, n * 0.7 + f * 0.4)
    return dict(c=np.ones((S, S, 3), np.float32) * col('#d8d4c8'), o=(o * 0.85).astype(np.float32), r=0.6)

@made('ch_drain', 4.0)
def _drain():
    w, h = 512, 128; y, x = np.mgrid[0:h, 0:w]; slot = ((x % 32) > 10) & (y > 18) & (y < h - 18)
    n = nz(w, h, 16, 3); c = np.where(slot[..., None], col('#050505'), col('#5a5650') * (0.6 + 0.6 * n[..., None]))
    return dict(c=c.astype(np.float32), n=nrm(blur((~slot).astype(np.float32), 1.5, False), 5), r=0.5, m=0.6)

@made('ch_grime', 4.0)
def _grime():
    """Dirt gathered along the foot of a wall or a kerb; darkest at the bottom edge."""
    w, h = 512, 128; y, x = np.mgrid[0:h, 0:w].astype(np.float32); n = rs(pnoise(512, (16, 4), 31, 5), w, h)
    o = sstep(0.2, 1.0, y / h + (n - 0.5) * 0.7) * sstep(0, 0.12, x / w) * sstep(1, 0.88, x / w)
    return dict(c=np.ones((h, w, 3), np.float32) * col('#14100c'), o=(o * 0.8).astype(np.float32), r=0.8)

@made('ch_debris')
def _debris():
    """Scattered scraps: ticket stubs, butts, wrappers, flattened card."""
    S = 512; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); R = random.Random(7)
    for _ in range(170):
        a = R.uniform(0, 6.3); r = abs(R.gauss(0, 0.2)) * S; cx, cy = S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r
        if r > S * 0.44: continue
        t = R.random(); ang = R.uniform(0, 6.3)
        if t < 0.4: l, wd, c = 9, 3, (200, 150, 90)
        elif t < 0.75: l, wd, c = R.uniform(8, 18), R.uniform(5, 10), R.choice([(210, 200, 180), (200, 170, 60), (170, 60, 60), (180, 180, 190)])
        else: l, wd, c = R.uniform(14, 30), R.uniform(10, 22), R.choice([(150, 120, 85), (190, 190, 185), (90, 110, 130)])
        k = R.uniform(0.55, 1.0); ca, sa = math.cos(ang), math.sin(ang)
        d.polygon([(cx + ca * p - sa * q, cy + sa * p + ca * q) for p, q in ((-l, -wd), (l, -wd * 0.8), (l * 0.9, wd), (-l, wd * 0.9))], fill=tuple(int(v * k) for v in c) + (255,))
    a = arr(im); return dict(c=a[..., :3], o=a[..., 3], r=0.8)

@made('ch_scuff', 2.0)
def _scuff():
    """A path worn pale across a floor."""
    w, h = 512, 256; y, x = np.mgrid[0:h, 0:w].astype(np.float32); u, v = x / w * 2 - 1, y / h * 2 - 1
    n = rs(pnoise(512, (6, 24), 41, 4), w, h); o = np.clip(1 - u * u, 0, 1) * np.clip(1 - v * v, 0, 1) * sstep(0.3, 0.8, n)
    return dict(c=np.ones((h, w, 3), np.float32) * col('#8a7058'), o=(o * 0.6).astype(np.float32), r=0.35)

@made('ch_tyre', 0.25)
def _tyre():
    w, h = 128, 512; y, x = np.mgrid[0:h, 0:w].astype(np.float32); n = rs(pnoise(512, (4, 8), 51, 4), w, h)
    band = np.exp(-((np.abs(x / w - 0.5) - 0.3) / 0.07) ** 2); tread = 0.6 + 0.4 * (((y + x * 0.7) % 14) < 8)
    o = band * tread * sstep(0.2, 0.7, n) * sstep(0, 0.2, y / h) * sstep(1, 0.8, y / h)
    return dict(c=np.ones((h, w, 3), np.float32) * col('#0a0a0a'), o=(o * 0.7).astype(np.float32), r=0.6)


# ---- Jarre de Thé and Coffin 92
@made('ch_kumiko')
def _kumiko():
    """Hemp-leaf lattice over lit paper."""
    S = 512; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); a = S / 4; h = a * math.sqrt(3) / 2; h = S / 4
    for j in range(-1, 6):
        for i in range(-1, 6):
            x, y = i * a + (j % 2) * a / 2, j * h
            for tri in (((x, y), (x + a, y), (x + a / 2, y + h)), ((x + a, y), (x + a * 1.5, y + h), (x + a / 2, y + h))):
                c = (sum(p[0] for p in tri) / 3, sum(p[1] for p in tri) / 3); d.polygon(tri, outline=255, width=7)
                for p in tri: d.line([c, p], fill=255, width=4)
                for q in range(3):
                    p, r_ = tri[q], tri[(q + 1) % 3]; m = ((p[0] + r_[0]) / 2, (p[1] + r_[1]) / 2); d.line([c, m], fill=200, width=3)
    m = arr(im); n = pnoise(S, 16, 3); paper = np.ones((S, S, 3), np.float32) * col('#f0dcc0') * (0.85 + 0.2 * n[..., None])
    return dict(c=mix(paper, col('#2a1810'), m), n=nrm(blur(m, 1.5, False), 4), r=0.6)

@made('ch_tins', 2.0)
def _tins():
    """Rows of tea caddies."""
    w, h = 768, 384; im, d = canvas(w, h, (22, 14, 12)); hm = Image.new('L', (w, h)); hd = ImageDraw.Draw(hm); R = random.Random(12)
    chars = '茶玉露煎抹茶焙玄米烏龍紅茶'
    for j in range(3):
        y = j * 128; x = 8
        while x < w - 60:
            cw = R.randint(44, 70); ch = R.randint(70, 104); c = R.choice([(150, 30, 30), (30, 30, 34), (190, 150, 70), (50, 90, 70), (220, 210, 190), (60, 70, 120), (170, 90, 60)])
            top = y + 118 - ch; d.rectangle([x, top, x + cw, y + 118], fill=c); d.rectangle([x - 1, top, x + cw + 1, top + 16], fill=tuple(int(v * 0.7) for v in c))
            d.rectangle([x + cw * 0.28, top + 28, x + cw * 0.72, top + ch - 12], fill=(232, 222, 200)); d.text((x + cw / 2, top + 28 + (ch - 40) / 2), R.choice(chars), font=F('jpserif', 20), fill=(30, 20, 20), anchor='mm')
            for q in range(cw): hd.line([x + q, top, x + q, y + 118], fill=int(80 + 170 * math.sin(q / cw * math.pi)))
            x += cw + R.randint(4, 12)
        d.rectangle([0, y + 118, w, y + 128], fill=(70, 44, 30)); hd.rectangle([0, y + 118, w, y + 128], fill=255)
    H_ = arr(hm); c = arr(im) * (0.45 + 0.6 * H_[..., None])
    return dict(c=c, n=nrm(blur(H_, 1, False), 6), r=0.4)

@made('ch_teamenu', 2.0)
def _teamenu():
    w, h = 512, 256; im, d = canvas(w, h, (18, 14, 14))
    d.text((w / 2, 30), 'THÉS  ·  CAFÉS', font=F('serif', 30), fill=(240, 220, 200), anchor='mm'); d.line([40, 56, w - 40, 56], fill=(220, 40, 40), width=2)
    for i, (t, p) in enumerate([('Sencha', '600'), ('Gyokuro', '1200'), ('Hojicha', '500'), ('Matcha', '900'), ('Espresso', '450'), ('Double', '700'), ('Au lait', '650'), ('Darjeeling', '800')]):
        x, y = 40 + (i // 4) * 240, 76 + (i % 4) * 42; d.text((x, y), t, font=F('serif', 22), fill=(225, 215, 200)); d.text((x + 195, y), p, font=F('serif', 22), fill=(240, 90, 80), anchor='ra')
    return dict(c=weather(arr(im), 0.2, 5), r=0.5)

@made('ch_film')
def _film():
    """The film of handling that never comes off: smudges, heavier toward the edges."""
    S = 256; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S; e = np.minimum.reduce([x, y, 1 - x, 1 - y])
    n = pnoise(S, 6, 61, 5); f = pnoise(S, 20, 62, 3)
    o = np.clip((1 - sstep(0, 0.3, e)) * 0.7 + sstep(0.45, 0.9, n) * 0.35, 0, 1) * (0.5 + 0.5 * f)
    return dict(c=np.ones((S, S, 3), np.float32) * col('#6a5a50'), o=o.astype(np.float32), r=0.7)

@made('ch_rules', 0.75)
def _rules():
    w, h = 384, 512; im, d = canvas(w, h, (214, 208, 190)); R = random.Random(9)
    d.rectangle([0, 0, w, 70], fill=(200, 160, 30)); d.text((w / 2, 36), 'HOUSE RULES', font=F('cond', 48), fill=(25, 25, 25), anchor='mm')
    heads = [('館内規則', 'jp'), ('RÈGLEMENT', 'sans'), ('HAUSORDNUNG', 'sans'), ('REGLAMENTO', 'sans'), ('住宿规定', 'jp'), ('이용 규칙', 'jp'), ('RULES', 'sans')]
    for i, (t, f) in enumerate(heads):
        y = 84 + i * 60; d.text((18, y), t, font=F(f, 17), fill=(150, 30, 30))
        for j in range(4):
            x = 18
            while x < w - 50 and R.random() < 0.93: l = R.randint(8, 34); d.rectangle([x, y + 26 + j * 7, x + l, y + 29 + j * 7], fill=(70, 68, 64)); x += l + 5
    return dict(c=weather(arr(im), 0.45, 8), r=0.5)

@made('ch_scrawl', 2.0)
def _scrawl():
    """Phone numbers, tallies and tags scratched by earlier tenants."""
    w, h = 512, 256; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); R = random.Random(14)
    for t, x, y, f, px in [('03-5411-0927', 20, 20, 'marker', 26), ('ZONE  555-0199', 250, 150, 'scrawl', 18), ('帰りたい', 300, 30, 'jpbrush', 40), ('no way home', 40, 170, 'scrawl', 20), ('W+L', 200, 90, 'marker', 30)]:
        d.text((x, y), t, font=F(f, px), fill=R.randint(150, 255))
    for g in range(4):
        for i in range(4): d.line([60 + g * 34 + i * 6, 100, 62 + g * 34 + i * 6, 135], fill=220, width=3)
        d.line([55 + g * 34, 128, 85 + g * 34, 106], fill=220, width=3)
    for _ in range(40):
        x, y, a, l = R.uniform(0, w), R.uniform(0, h), R.uniform(0, 6.3), R.uniform(10, 50); d.line([x, y, x + math.cos(a) * l, y + math.sin(a) * l], fill=90, width=1)
    return dict(c=np.ones((h, w, 3), np.float32) * col('#2a2420'), o=arr(im), r=0.8)

@made('ch_console', 2.0)
def _console():
    w, h = 512, 256; im, d = canvas(w, h, (40, 38, 40)); hm = Image.new('L', (w, h), 128); hd = ImageDraw.Draw(hm)
    d.rounded_rectangle([20, 24, 250, 110], 8, fill=(10, 14, 12)); d.text((135, 67), '02:43', font=F('mono', 64), fill=(255, 90, 60), anchor='mm')
    for i, t in enumerate(['LIGHT', 'AIR', 'TV', 'ALARM', 'LOCK', 'CALL']):
        x, y = 280 + (i % 3) * 74, 30 + (i // 3) * 100; d.rounded_rectangle([x, y, x + 60, y + 60], 10, fill=(190, 184, 170) if i != 4 else (200, 80, 110)); hd.rounded_rectangle([x, y, x + 60, y + 60], 10, fill=255)
        d.text((x + 30, y + 76), t, font=F('cond', 18), fill=(200, 200, 190), anchor='mm')
    for i in range(12): d.rectangle([24 + i * 19, 140, 34 + i * 19, 230], fill=(15, 15, 15)); hd.rectangle([24 + i * 19, 140, 34 + i * 19, 230], fill=0)
    return dict(c=arr(im), n=nrm(blur(arr(hm), 2, False), 5), r=0.45)

@made('ch_memphis')
def _memphis():
    """Faded eighties Milanese laminate."""
    S = 512; im, d = canvas(S, S, (206, 198, 186)); R = random.Random(21)
    P = [(200, 90, 90), (80, 130, 150), (220, 180, 80), (40, 40, 44), (120, 160, 130)]
    for _ in range(90):
        x, y, c, k = R.uniform(0, S), R.uniform(0, S), R.choice(P), R.randrange(4); r = R.uniform(8, 20)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                X, Y = x + ox, y + oy
                if k == 0: d.ellipse([X - r / 2, Y - r / 2, X + r / 2, Y + r / 2], fill=c)
                elif k == 1: d.polygon([(X, Y - r), (X + r, Y + r * 0.7), (X - r, Y + r * 0.7)], fill=c)
                elif k == 2: d.line([(X - r + i * r / 3, Y + (5 if i % 2 else -5)) for i in range(7)], fill=c, width=4)
                else: d.line([X - r, Y, X + r, Y + r / 2], fill=c, width=5)
    return dict(c=weather(arr(im), 0.3, 4), r=0.35)


# ---- arcade, dome, port, Cheap Hotel
MARQ = [('WIZARD', '#ff5030', '#200808'), ('TANK WAR', '#60c0ff', '#081028'), ('NEO RACER', '#ffe040', '#401060'), ('STARFALL', '#80ffb0', '#082018'),
        ('撃破', '#ffffff', '#a01818'), ('GHOST RUN', '#ff60c0', '#180828'), ('KAIJU', '#ffa020', '#101010'), ('宇宙戦', '#40f0ff', '#101040')]
@made('ch_marq', 2.0)
def _marq():
    """Eight arcade marquees."""
    w, h = 512, 256; im, d = canvas(w, h, (0, 0, 0))
    for i, (t, fg, bg) in enumerate(MARQ):
        x, y = (i % 2) * 256, (i // 2) * 64; d.rectangle([x, y, x + 255, y + 63], fill=rgb8(bg))
        for k in range(0, 256, 24): d.polygon([(x + k, y + 63), (x + k + 10, y + 63), (x + min(255, k + 40), y), (x + min(255, k + 30), y)], fill=tuple(int(v * 0.35) for v in rgb8(fg)))
        d.rectangle([x + 3, y + 3, x + 252, y + 60], outline=rgb8(fg), width=3)
        fit_text(d, (x + 128, y + 33), t, 'jpbold' if fonts.is_cjk(t) else ('wide', 'orbit', 'tech', 'wide')[i % 4], 40, 220, rgb8(fg), stroke_width=3, stroke_fill=(0, 0, 0))
    return dict(c=arr(im), r=0.4)
def marquv(i): return art.sub(i % 8, 2, 4, 0.01)

@made('ch_pachi', 0.75)
def _pachi():
    w, h = 192, 256; im, d = canvas(w, h, (30, 10, 60)); R = random.Random(3)
    d.ellipse([6, 10, 186, 200], fill=(200, 40, 90), outline=(255, 220, 80), width=6)
    for j in range(12):
        for i in range(12):
            x, y = 20 + i * 14 + (j % 2) * 7, 24 + j * 14
            if (x - 96) ** 2 + (y - 105) ** 2 < 6400: d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(255, 240, 200))
    d.rounded_rectangle([56, 60, 136, 130], 10, fill=(20, 30, 120), outline=(80, 220, 255), width=4); d.text((96, 95), '777', font=F('wide', 24), fill=(255, 220, 60), anchor='mm')
    for k in range(5): d.ellipse([40 + k * 24, 150 + (k % 2) * 12, 56 + k * 24, 166 + (k % 2) * 12], fill=(80, 255, 160))
    d.rectangle([20, 210, 172, 240], fill=(200, 200, 210))
    return dict(c=arr(im), r=0.3)

@made('ch_ring')
def _ring():
    """The fighting mat at Sammi's."""
    S = 512; im, d = canvas(S, S, (150, 146, 140)); c = S / 2
    d.ellipse([14, 14, S - 14, S - 14], outline=(120, 20, 28), width=18); d.ellipse([120, 120, S - 120, S - 120], outline=(120, 20, 28), width=10)
    d.text((c, c), '闘', font=F('jpbrush', 190), fill=(110, 22, 28), anchor='mm')
    for a in range(4):
        g = Image.new('RGBA', (300, 60)); ImageDraw.Draw(g).text((150, 30), "SAMMI'S", font=F('wide', 40), fill=(30, 30, 36, 255), anchor='mm')
        g = g.rotate(a * 90, expand=True); o = [(c, 80), (80, c), (c, S - 80), (S - 80, c)][a]; im.paste(g, (int(o[0] - g.width / 2), int(o[1] - g.height / 2)), g)
    a = weather(arr(im), 0.45, 17); n = pnoise(S, 5, 71, 4); a = a * (1 - 0.35 * sstep(0.55, 0.8, n))[..., None]
    return dict(c=a.astype(np.float32), r=0.8)

@made('ch_board', 4.0)
def _board():
    """Ringside advertising boards."""
    w, h = 1024, 256; im, d = canvas(w, h, (10, 10, 12))
    ads = [('ONO SENDAI', '#ffffff', '#b01818', 'wide'), ('富士電機', '#ffffff', '#1840a0', 'jpbold'), ('MAAS BIOLABS', '#101010', '#e8e8e0', 'wide'), ('HOSAKA', '#ffd040', '#141418', 'orbit'),
           ('麦酒', '#c01818', '#f0f0e8', 'jpbold'), ('SENDAI', '#ffffff', '#e06a10', 'wide'), ('千葉港', '#ffffff', '#10704a', 'jpbold'), ('FUJI-E', '#e01818', '#f0f0f0', 'orbit')]
    for i, (t, fg, bg, f) in enumerate(ads):
        x, y = (i % 4) * 256, (i // 4) * 128; d.rectangle([x + 2, y + 2, x + 253, y + 125], fill=rgb8(bg)); fit_text(d, (x + 128, y + 64), t, f, 56, 220, rgb8(fg))
    return dict(c=weather(arr(im), 0.25, 3), r=0.5)
def boarduv(i): return art.sub(i % 8, 4, 2, 0.01)

@made('ch_fight', 0.5)
def _fight():
    w, h = 192, 384; im, d = canvas(w, h, (130, 16, 22)); d.rectangle([8, 8, w - 9, h - 9], outline=(230, 210, 170), width=4)
    for j, ch in enumerate('刃闘会'): d.text((w / 2, 80 + j * 110), ch, font=F('jpbrush', 104), fill=(235, 225, 200), anchor='mm')
    return dict(c=weather(arr(im), 0.35, 9), r=0.8)

@made('ch_card', 1.5)
def _card():
    w, h = 384, 256; im, d = canvas(w, h, (8, 8, 14))
    d.rectangle([0, 0, w, 44], fill=(170, 20, 30)); d.text((w / 2, 22), "SAMMI'S  TONIGHT", font=F('wide', 24), fill=(255, 255, 255), anchor='mm')
    d.text((100, 110), 'KURO', font=F('orbit', 40), fill=(255, 90, 90), anchor='mm'); d.text((284, 110), 'VEGA', font=F('orbit', 40), fill=(90, 160, 255), anchor='mm'); d.text((192, 110), 'VS', font=F('cond', 30), fill=(240, 240, 240), anchor='mm')
    d.text((100, 170), '1 : 2.4', font=F('mono', 34), fill=(255, 210, 90), anchor='mm'); d.text((284, 170), '1 : 1.6', font=F('mono', 34), fill=(255, 210, 90), anchor='mm')
    d.text((w / 2, 225), 'ROUND 3    NO LIMIT', font=F('mono', 22), fill=(160, 170, 190), anchor='mm')
    return dict(c=arr(im), r=0.4)

@made('ch_lines')
def _lines():
    """Worn dock paint: a solid line, hatching, and bay numbers."""
    S = 512; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    d.rectangle([20, 0, 60, S], fill=255)
    for k in range(-4, 8): d.polygon([(90, k * 80), (250, k * 80 - 120), (250, k * 80 - 80), (90, k * 80 + 40)], fill=255)
    for i, t in enumerate(('B7', '12', 'C4', '08')): d.text((384, 64 + i * 128), t, font=F('stencil', 120), fill=255, anchor='mm')
    m = arr(im).copy(); m[:, 80:90] = 0; m[:, 250:262] = 0
    n = pnoise(S, 12, 81, 5); f = pnoise(S, 64, 82, 2); o = m * sstep(0.3, 0.5, n * 0.7 + f * 0.4)
    return dict(c=np.ones((S, S, 3), np.float32), o=(o * 0.85).astype(np.float32), r=0.6)

@made('ch_nums', 2.0)
def _nums():
    """Number plates for the coffins."""
    w, h = 512, 256; im, d = canvas(w, h, (30, 30, 30))
    for i in range(32):
        x, y = (i % 8) * 64, (i // 8) * 64; d.rectangle([x + 2, y + 2, x + 61, y + 61], fill=(214, 180, 40) if i % 5 else (220, 220, 210)); d.text((x + 32, y + 33), str(60 + i * 3), font=F('cond', 36), fill=(20, 20, 20), anchor='mm')
    return dict(c=arr(im), r=0.5)

@made('ch_stubs')
def _stubs():
    """Ticket stubs and crushed cups."""
    S = 256; im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); R = random.Random(5)
    for _ in range(90):
        a = R.uniform(0, 6.3); r = min(abs(R.gauss(0, 0.18)), 0.44) * S; cx, cy = S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r
        if R.random() < 0.8:
            ang = R.uniform(0, 6.3); ca, sa = math.cos(ang), math.sin(ang); c = R.choice([(200, 170, 110), (190, 120, 110), (170, 180, 190), (200, 190, 160)])
            d.polygon([(cx + ca * p - sa * q, cy + sa * p + ca * q) for p, q in ((-6, -3), (6, -3), (6, 3), (-6, 3))], fill=c + (255,))
        else: d.ellipse([cx - 6, cy - 5, cx + 6, cy + 5], fill=(190, 190, 185, 255), outline=(150, 40, 40, 255), width=2)
    a = arr(im); return dict(c=a[..., :3], o=a[..., 3], r=0.8)
