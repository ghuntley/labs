# Pictures, decals and surfaces made for the Sprawl, hotel and Istanbul sets.
# Generated source sheets (sp-*.jpg) live beside the shared ones in $NM_GEN.
import os, math, random, functools
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from common import *
import art, surf, fonts
from art import made, canvas, arr, rs, lum, nrm, nz, rgb8
from gentex import h2n, pnoise, blur, sstep, mix, col


def have(name): return os.path.exists(f'{art.GENSRC}/sp-{name}.jpg')
@functools.lru_cache(6)
def src(name): return load_img(f'{art.GENSRC}/sp-{name}.jpg')
def crop(a, x0, y0, x1, y1):
    H, W = a.shape[:2]; return a[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)].copy()
def cell(name, cols, rows, i, inset=0.012):
    x, y = i % cols, i // cols
    return crop(src(name), (x + inset) / cols, (y + inset) / rows, (x + 1 - inset) / cols, (y + 1 - inset) / rows)


def backdrop(name, sh, box, size, fallback):
    def b():
        a = crop(src(sh), *box) if have(sh) else art.src(fallback)
        return dict(c=rs(a, *size), r=0.8, q=80)
    art.CAT[name] = (b, size[0] / size[1])
backdrop('sp_bgfree', 'freeside', (0.17, 0, 1, 1), (1024, 704), 'freeside')
backdrop('sp_bgchiba', 'chiba', (0.12, 0, 0.87, 0.92), (1024, 704), 'chiba-day')
backdrop('sp_bgist', 'istanbul', (0.25, 0, 1, 1), (1024, 768), 'istanbul')
backdrop('sp_bgutah', 'utah', (0.16, 0.09, 0.93, 0.82), (1024, 544), 'sprawl-day')


def cutout(name, sh, i, size, kind, fallback, cols=2, rows=2, sat=1.0):
    def b():
        if not have(sh): return art.CAT[fallback][0]()
        c = rs(cell(sh, cols, rows, i, 0.015), *size); l = lum(c); w, h = size
        c = (l[..., None] + (c - l[..., None]) * sat).astype(np.float32)
        if kind == 'rug':
            y, x = np.mgrid[0:h, 0:w]; wv = (np.sin(x * 2.1) * np.sin(y * 2.1)) * 0.08
            return dict(c=c * 0.9, n=nrm(blur(l, 1, False) * 0.6 + wv, 3), r=0.92)
        if kind == 'flat': return dict(c=c, r=0.3)
        hp = blur(l, 1.2, False); hp = hp - blur(l, 16 if kind == 'relief' else 6, False) * (0.6 if kind == 'relief' else 1)
        return dict(c=c, n=nrm(hp, 6 if kind == 'relief' else 4), r=np.clip(0.5 - hp, 0.25, 0.85))
    art.CAT[name] = (b, size[0] / size[1])
for i, f in enumerate(('art8', 'art6', 'iznik', 'art6')): cutout(f'sp_art{i}', 'art', i, (448, 448), 'art', f)
for i in range(4): cutout(f'sp_rug{i}', 'rugs', i, (448, 448), 'rug', f'rug{i}', sat=(0.45, 0.7, 0.7, 1.0)[i])


def F(k, s): return fonts.font(k, s)
def glowup(im, k=0.6, r=4): a = arr(im); return np.clip(a + blur(a, r, False) * k, 0, 1)


# ------------------------------------------------------------------ screens and paper
@made('sp_roompanel', 1.5)
def _roompanel():
    w, h = 384, 256; im, d = canvas(w, h, (8, 18, 24)); c = (120, 220, 230); g = (240, 190, 120)
    d.text((16, 12), 'INTERCONTINENTAL', font=F('tech', 17), fill=g); d.text((16, 40), '335W', font=F('cond', 64), fill=c)
    d.text((170, 48), 'LADO-ACHESON  17:42', font=F('mono', 18), fill=c); d.text((170, 72), 'CLIMATE 23 C', font=F('mono', 18), fill=c)
    for i, t in enumerate(('VIEW: DESIDERATA', 'VIEW: TERRACES', 'VIEW: OFF', 'ROOM SERVICE', 'CONCIERGE', 'PRIVACY')):
        x, y = 16 + (i % 2) * 180, 124 + (i // 2) * 40
        d.rounded_rectangle([x, y, x + 170, y + 32], 8, outline=g if i == 0 else c, width=2, fill=(60, 44, 20) if i == 0 else None)
        d.text((x + 85, y + 16), t, font=F('mono', 15), fill=g if i == 0 else c, anchor='mm')
    return dict(c=glowup(im, 0.5))

@made('sp_vitals', 1.5)
def _vitals():
    w, h = 384, 256; im, d = canvas(w, h, (4, 10, 8)); g = (90, 255, 140); R = random.Random(3)
    d.text((10, 6), 'USAMF UTAH  WARD 4', font=F('mono', 20), fill=g)
    for j, (c, lab) in enumerate(((g, 'ECG'), ((255, 190, 60), 'ART'), ((90, 190, 255), 'RESP'))):
        y0 = 80 + j * 66; pts = []
        for x in range(10, 280, 2):
            t = (x % 90) / 90
            v = (-34 if 0.4 < t < 0.43 else 14 if 0.43 <= t < 0.46 else -6 * math.exp(-((t - 0.65) * 12) ** 2)) if j == 0 else (-18 * math.sin(t * 3.14) ** 3 if j == 1 else 10 * math.sin(x / 30))
            pts.append((x, y0 + v + R.uniform(-1, 1)))
        d.line(pts, fill=c, width=2); d.text((290, y0 - 30), lab, font=F('mono', 16), fill=c); d.text((290, y0 - 12), ('72', '118/76', '14')[j], font=F('mono', 26 if j == 1 else 34), fill=c)
    return dict(c=glowup(im, 0.6))

@made('sp_brochure', 0.7)
def _brochure():
    w, h = 192, 256; im, d = canvas(w, h, (10, 14, 40))
    for y in range(h): d.line([0, y, w, y], fill=(10 + y // 12, 16 + y // 10, 50 + y // 4))
    R = random.Random(2)
    for _ in range(60): d.point((R.randrange(w), R.randrange(h)), fill=(220, 220, 255))
    d.ellipse([30, 100, 162, 140], fill=(235, 235, 240)); d.rectangle([70, 104, 122, 136], fill=(200, 205, 215)); d.line([162, 120, 185, 120], fill=(230, 230, 230), width=3)
    d.text((w / 2, 44), 'FREESIDE', font=F('tech', 22), fill=(255, 255, 255), anchor='mm'); d.text((w / 2, 190), 'WHY WAIT?', font=F('cond', 34), fill=(255, 200, 120), anchor='mm')
    d.text((w - 22, h - 16), 'T-A', font=F('tech', 9), fill=(200, 200, 200), anchor='mm')
    return dict(c=arr(im), r=0.3)

@made('sp_note', 0.75)
def _note():
    w, h = 192, 256; im, d = canvas(w, h, (232, 228, 216)); d.text((w / 2, 22), 'HYATT', font=F('serif', 16), fill=(120, 100, 70), anchor='mm')
    for i, t in enumerate(('HEY ITS OKAY', 'BUT ITS TAKING', 'THE EDGE OFF', 'MY GAME', 'WATCH YOUR ASS', 'OKAY? XXX MOLLY')):
        d.text((14, 56 + i * 28), t, font=F('marker', 17), fill=(30, 30, 50))
    d.line([0, 128, w, 128], fill=(200, 196, 184), width=2)
    return dict(c=arr(im), r=0.8)

@made('sp_scroll', 0.4)
def _scroll():
    w, h = 160, 400; n = nz(w, h, 8, 5); c = np.ones((h, w, 3), np.float32) * col('#d8ccb0') * (0.9 + 0.1 * n[..., None])
    im = Image.fromarray(u8(c)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, 60], fill=(70, 80, 70)); d.rectangle([0, 350, w, h], fill=(70, 80, 70)); d.rectangle([0, 60, 18, 350], fill=(70, 80, 70)); d.rectangle([w - 18, 60, w, 350], fill=(70, 80, 70))
    for i, ch in enumerate('静寂'): d.text((w / 2, 140 + i * 110), ch, font=F('jpbrush', 96), fill=(25, 22, 20), anchor='mm')
    d.rectangle([100, 310, 122, 332], fill=(170, 40, 30))
    return dict(c=arr(im), r=0.85)


# ------------------------------------------------------------------ decals
@made('sp_coffee', 0.6)
def _coffee():
    w, h = 192, 320; y, x = np.mgrid[0:h, 0:w].astype(np.float32); n = nz(w, h, 10, 7, 5)
    dd = np.hypot((x - w / 2) / 70, (y - 80) / 55); o = sstep(1.0, 0.8, dd + (n - 0.5) * 0.9)
    R = random.Random(4); im = Image.new('L', (w, h)); dr = ImageDraw.Draw(im)
    for _ in range(14):
        px = R.gauss(w / 2, 28); L = R.uniform(60, 220); t = R.uniform(2, 6)
        dr.line([px, 90, px + R.uniform(-4, 4), 90 + L], fill=200, width=int(t)); dr.ellipse([px - t, 86 + L, px + t, 94 + L], fill=220)
    for _ in range(30):
        a = R.uniform(0, 6.3); r = R.uniform(60, 90); px, py = w / 2 + math.cos(a) * r, 80 + math.sin(a) * r * 0.7; s = R.uniform(1, 4); dr.ellipse([px - s, py - s, px + s, py + s], fill=200)
    o = np.maximum(o, blur(arr(im), 1, False))
    edge = sstep(0.3, 0.6, o) * (1 - sstep(0.7, 1.0, o))
    return dict(c=np.ones((h, w, 3), np.float32) * col('#4a2810'), o=np.clip(o * 0.55 + edge * 0.3, 0, 1).astype(np.float32), r=0.5)

@made('sp_rain', 1.0)
def _rain():
    """Rain running down glass, for additive use."""
    S = 512; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); R = random.Random(9)
    for _ in range(70):
        x, y = R.uniform(0, S), R.uniform(-100, S); L = R.uniform(40, 260); v = R.randint(40, 120); pts = [(x, y)]
        for k in range(8): x += R.uniform(-3, 3); y += L / 8; pts.append((x, y))
        d.line(pts, fill=v, width=1); d.ellipse([x - 2, y - 2, x + 2, y + 3], fill=200)
    for _ in range(700):
        x, y, r = R.uniform(0, S), R.uniform(0, S), R.uniform(0.6, 2.4); d.ellipse([x - r, y - r, x + r, y + r * 1.3], fill=R.randint(40, 150))
    a = blur(arr(im), 0.6, False); return dict(c=np.repeat(a[..., None], 3, 2))

@made('sp_mist', 2.0)
def _mist():
    w, h = 512, 256; y, x = np.mgrid[0:h, 0:w].astype(np.float32); u, v = x / w * 2 - 1, y / h * 2 - 1
    n = nz(w, h, 5, 21, 5); a = np.clip(1 - np.hypot(u, v), 0, 1) ** 1.2 * (0.4 + 0.9 * n)
    return dict(c=np.repeat(np.clip(a, 0, 1)[..., None], 3, 2).astype(np.float32))

@made('sp_falls', 0.5)
def _falls():
    w, h = 256, 512; y, x = np.mgrid[0:h, 0:w].astype(np.float32); u = x / w * 2 - 1; v = y / h
    n = rs(pnoise(256, (24, 3), 5, 4), w, h); n2 = rs(pnoise(256, (8, 6), 6, 4), w, h)
    a = np.clip(1 - np.abs(u) / (0.5 + 0.4 * v), 0, 1) ** 0.8 * (0.3 + n) * (0.5 + n2) * sstep(0, 0.1, v) * (1 - sstep(0.6, 1, v))
    return dict(c=np.repeat(np.clip(a, 0, 1)[..., None], 3, 2).astype(np.float32))

@made('sp_soft', 1.0)
def _soft():
    """Soft rectangular contact shadow."""
    S = 128; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 2 - 1
    d = np.maximum(np.abs(x), np.abs(y)); return dict(c=np.zeros((S, S, 3), np.float32), o=(1 - sstep(0.45, 1.0, d)).astype(np.float32), r=1.0)

@made('sp_edge', 4.0)
def _edge():
    """Grime or shade along the foot of a wall; darkest at the bottom."""
    w, h = 512, 128; v = np.linspace(0, 1, h, dtype=np.float32)[:, None]; n = nz(w, h, 12, 3, 4)
    o = np.clip(v ** 2.2 * (0.6 + 0.8 * n), 0, 1)
    return dict(c=np.ones((h, w, 3), np.float32) * col('#1a140e'), o=o.astype(np.float32), r=0.9)


# ------------------------------------------------------------------ surfaces
@made('sp_lattice', 0.5)
def _lattice():
    """Kumiko lattice, cut out."""
    w, h = 256, 512; im = Image.new('L', (w * 2, h * 2)); d = ImageDraw.Draw(im); s = 64
    for i in range(-20, 30):
        d.line([i * s, 0, i * s + 590, 1024], fill=255, width=7); d.line([i * s, 0, i * s - 590, 1024], fill=255, width=7)
    for j in range(0, 1100, 111): d.line([0, j, 512, j], fill=255, width=7)
    d.rectangle([0, 0, 511, 1023], outline=255, width=22)
    o = arr(im.resize((w, h), Image.LANCZOS)); n = nz(w, h, 8, 2)
    return dict(c=np.ones((h, w, 3), np.float32) * col('#c8a070') * (0.8 + 0.3 * n[..., None]), o=o, r=0.6)

@made('sp_mashrabiya')
def _mash():
    S = 512; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); k = 128
    for i in range(-1, 5):
        for j in range(-1, 5):
            cx, cy = i * k + k / 2, j * k + k / 2
            for rot in (0, 45):
                P = [(cx + 62 * math.cos(math.radians(rot + 45 + 90 * q)), cy + 62 * math.sin(math.radians(rot + 45 + 90 * q))) for q in range(5)]
                d.line(P, fill=255, width=11)
            d.ellipse([cx - 16, cy - 16, cx + 16, cy + 16], outline=255, width=9)
    o = arr(im); return dict(c=np.ones((S, S, 3), np.float32) * col('#8a6040'), o=o, r=0.5)

@made('sp_washi', 0.5)
def _washi():
    w, h = 256, 512; n = nz(w, h, 20, 3, 5); f = rs(pnoise(256, (60, 12), 8, 2), w, h)
    c = np.ones((h, w, 3), np.float32) * col('#f2e8d4') * (0.88 + 0.1 * n[..., None] + 0.05 * f[..., None])
    return dict(c=c, r=0.9)

@made('sp_onyx')
def _onyx():
    """Backlit banded stone."""
    S = 512; y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S; n = pnoise(S, 4, 11, 5); m = pnoise(S, 12, 12, 4)
    t = np.sin((y * 5 + n * 3.5 + x) * 3.14) * 0.5 + 0.5
    c = mix(col('#c86a28') * np.ones((S, S, 3), np.float32), col('#ffe0a8'), np.clip(t * 0.8 + (m - 0.5) * 0.8, 0, 1))
    c = c * (1 - 0.5 * sstep(0.03, 0.0, np.abs(n - 0.5)))[..., None]
    return dict(c=c.astype(np.float32), r=0.2)

def _transp(i):
    def b():
        w, h = 256, 384; c = rs(cell_shared(i), w, h)
        im = Image.fromarray(u8(c)); d = ImageDraw.Draw(im)
        d.rectangle([0, 0, w - 1, h - 1], outline=(12, 10, 14), width=10)
        d.rectangle([10, h - 54, w - 11, h - 11], fill=(20, 10, 30)); d.text((w / 2, h - 32), 'LIVE AT SENSE/NET' if i == 9 else 'TALLY ISHAM', font=F('cond', 30 if i == 9 else 36), fill=(255, 170, 220), anchor='mm')
        return dict(c=arr(im), r=0.2)
    return b
def cell_shared(i): return art.cell('posters-c', 3, 2, 0, 0.02)[20:380, 60:300][:, ::-1] if i == 9 else art.cell('posters-c', 3, 2, i, 0.02)
for k, i in enumerate((0, 1, 2, 5, 9)): art.CAT[f'sp_ciba{k}'] = (_transp(i), 2 / 3)

@made('sp_chart', 0.75)
def _chart():
    w, h = 192, 256; im, d = canvas(w, h, (220, 216, 200)); d.rectangle([0, 0, w, 30], fill=(60, 80, 60)); d.text((w / 2, 15), 'PATIENT CHART', font=F('sans', 16), fill=(230, 230, 220), anchor='mm')
    R = random.Random(1)
    for y in range(44, 240, 14):
        d.line([10, y + 10, w - 10, y + 10], fill=(170, 170, 160)); d.line([14, y + 5, 14 + R.randint(40, 150), y + 5], fill=(50, 50, 90), width=2)
    d.rectangle([110, 200, 180, 236], outline=(170, 30, 30), width=3); d.text((145, 218), 'CLASSIFIED', font=F('cond', 15), fill=(170, 30, 30), anchor='mm')
    return dict(c=arr(im), r=0.8)


# ------------------------------------------------------------------ loft and Metro Holografix
for n, i, f in (('sp_scrap', 0, 'junkwall'), ('sp_paperbacks', 1, 'oldbooks'), ('sp_scope', 2, 'cockpitp'), ('sp_pinboard', 3, 'oldbooks')): cutout(n, 'junk', i, (448, 448), 'relief', f)

@made('sp_fronts')
def _fronts():
    """Sixteen faceplates of dead equipment, 2 x 8."""
    S = 512; im, d = canvas(S, S); R = random.Random(12); hm = Image.new('L', (S, S), 128); hd = ImageDraw.Draw(hm)
    for i in range(16):
        x, y = (i % 2) * 256, (i // 2) * 64
        bg = R.choice([(150, 145, 130), (60, 62, 66), (120, 110, 90), (40, 40, 42), (170, 165, 150), (90, 100, 95), (130, 70, 50), (70, 85, 110)])
        fg = (25, 25, 25) if sum(bg) > 300 else (190, 190, 180)
        d.rectangle([x, y, x + 255, y + 63], fill=bg); d.rectangle([x + 1, y + 1, x + 254, y + 62], outline=tuple(v // 2 for v in bg), width=3)
        hd.rectangle([x, y, x + 255, y + 63], outline=60, width=3)
        k = i % 4; px = x + 14
        while px < x + 220:
            t = R.random()
            if t < 0.25:
                d.rectangle([px, y + 14, px + 44, y + 42], fill=(20, 30, 25) if k % 2 else (215, 200, 160)); hd.rectangle([px, y + 14, px + 44, y + 42], fill=70)
                d.line([px + 22, y + 40, px + R.randint(6, 38), y + 18], fill=(200, 60, 40) if not k % 2 else (80, 220, 120), width=2); px += 52
            elif t < 0.55:
                r = R.randint(7, 14); d.ellipse([px, y + 32 - r, px + 2 * r, y + 32 + r], fill=(30, 30, 30), outline=fg); hd.ellipse([px, y + 32 - r, px + 2 * r, y + 32 + r], fill=230)
                d.line([px + r, y + 32, px + r + r // 2, y + 32 - r // 2], fill=(230, 230, 230), width=2); px += 2 * r + 8
            elif t < 0.75:
                for j in range(6): d.rectangle([px, y + 12 + j * 7, px + 40, y + 15 + j * 7], fill=(15, 15, 15)); hd.rectangle([px, y + 12 + j * 7, px + 40, y + 15 + j * 7], fill=40)
                px += 48
            elif t < 0.9:
                for j in range(4):
                    c = R.choice([(200, 50, 40), (220, 180, 60), (200, 200, 190), (60, 120, 180)]); d.rectangle([px + j * 11, y + 26, px + j * 11 + 8, y + 40], fill=c); hd.rectangle([px + j * 11, y + 26, px + j * 11 + 8, y + 40], fill=200)
                px += 50
            else:
                d.text((px, y + 24), R.choice(['AKAI', 'SONY', 'TEAC', 'RX-7', 'AMP']), font=F('cond', 16), fill=fg); px += 40
    c = arr(im) * (0.8 + 0.3 * nz(S, S, 16, 4)[..., None]); h = blur(arr(hm), 1.2, False)
    return dict(c=c, n=nrm(h, 8), r=0.5)

@made('sp_mags')
def _mags():
    S = 512; im, d = canvas(S, S); R = random.Random(5)
    T_ = ['OMNI', 'BYTE', 'LIFE', 'POPULAR', 'RADIO', 'LOOK', 'TIME', 'WIRED', 'ANALOG', 'MECHANIX', 'VIVA', 'SKY', 'AUTO', 'HIFI', 'ORBIT', 'NEWS']
    for i in range(16):
        x, y = (i % 4) * 128, (i // 4) * 128; bg = tuple(R.randint(60, 200) for _ in range(3)); ac = tuple(R.randint(40, 230) for _ in range(3))
        d.rectangle([x, y, x + 127, y + 127], fill=bg); d.ellipse([x + 30, y + 40, x + 100, y + 110], fill=ac); d.polygon([(x, y + 127), (x + 60, y + 70), (x + 127, y + 127)], fill=tuple(v // 2 for v in bg))
        d.text((x + 64, y + 22), T_[i], font=F('cond', 34), fill=(240, 235, 220), anchor='mm')
        for j in range(3): d.rectangle([x + 8, y + 50 + j * 10, x + 8 + R.randint(20, 40), y + 54 + j * 10], fill=(235, 230, 210))
    c = arr(im); l = lum(c)[..., None]; c = (l + (c - l) * 0.55) * col('#e8d8b0') * (0.8 + 0.25 * nz(S, S, 12, 2)[..., None])
    return dict(c=c.astype(np.float32), r=0.6)

@made('sp_maze', 1.5)
def _maze():
    """The rainbow pixel maze on Case's monitor."""
    w, h = 96, 64; R = np.random.default_rng(3); g = (R.random((h // 2, w // 2)) > 0.45).astype(np.float32)
    g = np.kron(g, np.ones((2, 2), np.float32)); y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    hue = ((x / w * 0.8 + y / h * 0.5) * 179).astype(np.uint8)
    c = cv2.cvtColor(np.dstack([hue, np.full_like(hue, 220), (g * 255).astype(np.uint8)]), cv2.COLOR_HSV2RGB).astype(np.float32) / 255
    c = cv2.resize(c, (384, 256), interpolation=cv2.INTER_NEAREST)
    return dict(c=np.clip(c * 0.8 + blur(c, 5, False) * 0.5, 0, 1))

@made('sp_libmap', 1.5)
def _libmap():
    w, h = 384, 256; im, d = canvas(w, h, (4, 8, 14)); c = (70, 160, 255)
    d.rectangle([20, 30, 360, 230], outline=c, width=2); d.rectangle([170, 230, 210, 250], outline=c, width=2)
    for i in range(8):
        x = 50 + i * 38
        if i != 4: d.rectangle([x, 70, x + 12, 190], outline=c, width=1)
    d.line([(190, 245), (190, 130), (120, 130), (120, 60)], fill=(255, 60, 60), width=2); d.ellipse([184, 200, 196, 212], fill=(255, 50, 50)); d.ellipse([114, 50, 126, 62], fill=(60, 255, 100))
    d.text((20, 6), 'S/N RESEARCH  B4   0467839', font=F('mono', 16), fill=c)
    return dict(c=glowup(im, 0.6))

@made('sp_target')
def _target():
    S = 256; im, d = canvas(S, S, (150, 120, 80)); R = random.Random(2)
    for i, r in enumerate((110, 85, 60, 35, 14)): d.ellipse([128 - r, 128 - r, 128 + r, 128 + r], fill=(200, 190, 170) if i % 2 == 0 else (140, 30, 30))
    for _ in range(60):
        x, y, a = R.gauss(128, 30), R.gauss(128, 30), R.uniform(0, 3.14); d.line([x - 7 * math.cos(a), y - 7 * math.sin(a), x + 7 * math.cos(a), y + 7 * math.sin(a)], fill=(40, 28, 18), width=2)
    return dict(c=arr(im) * (0.8 + 0.3 * nz(S, S, 10, 1)[..., None]), r=0.9)

@made('sp_printout', 0.25)
def _printout():
    w, h = 128, 512; im, d = canvas(w, h, (225, 222, 205)); R = random.Random(8)
    for y in range(0, h, 16): d.rectangle([12, y, w - 12, y + 7], fill=(195, 215, 195))
    for y in range(4, h, 10): d.ellipse([3, y, 7, y + 4], fill=(90, 90, 90)); d.ellipse([w - 8, y, w - 4, y + 4], fill=(90, 90, 90))
    for y in range(4, h, 8): d.line([18, y, 18 + R.randint(20, 90), y], fill=(70, 70, 80), width=2)
    return dict(c=arr(im), r=0.9)

@made('sp_lane', 4.0)
def _lane():
    """Worn painted floor line."""
    w, h = 512, 128; y = np.linspace(-1, 1, h, dtype=np.float32)[:, None]; n = nz(w, h, 16, 31, 5)
    o = (np.abs(y) < 0.6).astype(np.float32) * sstep(0.3, 0.5, n + 0.1) * np.ones((h, w), np.float32)
    return dict(c=np.ones((h, w, 3), np.float32) * col('#c8a030'), o=blur(o, 1, False).astype(np.float32), r=0.7)

@made('sp_ghost', 4.0)
def _ghost():
    """Faded factory lettering under whitewash."""
    m = art.textmask('KESSLER & SONS  BINDERY', 'stencil', 128, track=0.08, pad=0.2); w, h = 1024, 256
    m = rs(m, w, h); n = nz(w, h, 20, 6, 5)
    return dict(c=np.ones((h, w, 3), np.float32) * col('#3a3430'), o=(m * sstep(0.25, 0.7, n) * 0.8).astype(np.float32), r=0.9)


def tilesurf(name, build):
    if not surf.has_image(name): surf.image(name, **build(), tile=True)
    return name

def _dots():
    """White hospital tile moulded with small raised disks."""
    S = 512; y, x = np.mgrid[0:S, 0:S].astype(np.float32); k = 32
    row = (y // k) % 2; u = ((x + row * k / 2) % k) / k - 0.5; v = (y % k) / k - 0.5
    dd = np.hypot(u, v); h = sstep(0.36, 0.28, dd).astype(np.float32)
    seam = ((x % 256 < 2) | (y % 256 < 2)).astype(np.float32); n = pnoise(S, 6, 3, 4)
    c = np.ones((S, S, 3), np.float32) * col('#d8d8d4') * (0.9 + 0.04 * h + 0.06 * n - 0.15 * seam)[..., None]
    return dict(c=c.astype(np.float32), n=h2n(blur(h - seam, 1.2), 1.2)[..., :2] * 2 - 1, r=(0.45 - 0.15 * h + 0.1 * n).astype(np.float32), h=np.clip(h * 0.8 + 0.2 - seam * 0.2, 0, 1), d=0.002, size=1.0, mode='floor')
def dots(): return tilesurf('sp_dots', _dots)
