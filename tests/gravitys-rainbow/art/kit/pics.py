# Period pictures: public-domain paintings, maps and posters from gen/, and papers, notices,
# blackboards, dials and window interiors drawn here.
import os, json, math, random, textwrap
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from common import *
import art, fonts, surf
from art import CAT, made, rs, lum, nrm, rgb8, arr, nz, canvas, _cached, _key, textmask
from gentex import pnoise, blur, sstep, mix, col

MAN = json.load(open(f'{art.GENSRC}/sources.json')) if os.path.exists(f'{art.GENSRC}/sources.json') else {}
USED = set()


def aged(c, k=1.0, seed=0, folds=0):
    """Yellowing, foxing and fold creases over a sheet."""
    h, w = c.shape[:2]; y, x = np.mgrid[0:h, 0:w].astype(np.float32); e = np.minimum.reduce([x, y, w - 1 - x, h - 1 - y]) / min(w, h)
    n = nz(w, h, 6, seed, 5); f = nz(w, h, 40, seed + 1, 2)
    t = np.clip((1 - sstep(0, 0.18, e)) * 0.5 + (n - 0.4) * 0.8, 0, 1) * k
    out = c * (1 - t[..., None] * np.array([0.12, 0.22, 0.4], np.float32)) * (0.95 + 0.08 * f[..., None])
    if folds:
        for i in range(1, folds + 1):
            for ax, L in ((x, w), (y, h)):
                d = (ax - L * i / (folds + 1)) / max(2, L / 300); out = out * (1 - 0.18 * np.exp(-d * d) + 0.06 * np.exp(-(d - 2.5) ** 2))[..., None]
    return np.clip(out, 0, 1).astype(np.float32)


def _gen(name, kind):
    def b():
        c = art.src(name); h, w = c.shape[:2]
        if kind == 'art':
            l = lum(c); hp = l - blur(l, 5, False); return dict(c=c, n=nrm(hp, 4), r=np.clip(0.4 + hp * 2, 0.25, 0.7))
        if kind == 'rug':
            y, x = np.mgrid[0:h, 0:w]; weave = (np.sin(x * 2.1) * np.sin(y * 2.1)) * 0.08
            return dict(c=c * 0.9, n=nrm(blur(lum(c), 1, False) * 0.6 + weave, 3), r=0.95)
        if kind == 'map':
            c = aged(c, 0.5, 3, 3); return dict(c=c, n=nrm(blur(nz(w, h, 8, 2), 2, False), 10), r=0.7)
        if kind == 'photo':
            l = lum(c); return dict(c=np.dstack([l * 1.0, l * 0.93, l * 0.8]).astype(np.float32), r=0.35)
        return dict(c=aged(c, 0.6, len(name)), n=nrm(blur(nz(w, h, 6, 1), 2, False), 8), r=0.6)
    return b


for _n, _m in MAN.items():
    _k = 'art' if _n.startswith('art') else 'rug' if _n.startswith('rug') else 'map' if _n.startswith('map') else 'photo' if _n.startswith('photo') else 'poster'
    CAT[_n] = (_gen(_n, _k), _m['w'] / _m['h'])

_img = art.img
def img(name):
    if name in MAN: USED.add(name)
    return _img(name)
art.img = img


def crop(name, src, box, size=None, kind='map'):
    """Register a crop (x0, y0, x1, y1 in 0..1) of a fetched picture."""
    m = MAN[src]; W, H = m['w'] * (box[2] - box[0]), m['h'] * (box[3] - box[1])
    def b():
        a = art.src(src); h, w = a.shape[:2]; c = a[int(box[1] * h):int(box[3] * h), int(box[0] * w):int(box[2] * w)]
        if size: c = rs(c, *size)
        return dict(c=aged(c, 0.4, 5, 2) if kind == 'map' else c, r=0.7)
    CAT[name] = (b, W / H); USED.add(src); return name


# ------------------------------------------------------------------ paper
WORDS = ('the of and to in that is was for on with as by at from this which be are have not or had but were all their one has been '
         'report section office district incident supply order file noted further reference attached committee returns subject matter '
         'regarding above under dated copy received forwarded enquiry schedule estimate observed recorded premises authority').split()
def prose(R, n): return ' '.join(R.choice(WORDS) for _ in range(n))


def sheet(w, h, c=(226, 218, 196)): return canvas(w, h, c)


def typed(d, R, x, y, w, rows, f, ink=(50, 46, 48), lh=None, text=None):
    lh = lh or int(f.size * 1.35); per = max(8, int(w / (f.size * 0.6)))
    lines = []
    if text:
        for para in text.split('\n'): lines += textwrap.wrap(para, per) or ['']
    while len(lines) < rows:
        lines += textwrap.wrap(prose(R, R.randint(15, 50)).capitalize() + '.', per) + ['']
    for i, l in enumerate(lines[:rows]): d.text((x, y + i * lh), l, font=f, fill=ink)
    return y + rows * lh


def scribble(d, R, x, y, w, rows, lh=14, ink=(40, 50, 90)):
    for i in range(rows):
        cx = x + R.randint(0, 6); end = x + w * R.uniform(0.6, 1.0); yy = y + i * lh
        while cx < end:
            L = R.randint(10, 40); pts = [(cx + j * 2.5, yy + R.uniform(-lh * 0.28, lh * 0.2)) for j in range(int(L / 2.5))]
            d.line(pts, fill=ink, width=1); cx += L + R.randint(5, 10)


def doc(title='MEMORANDUM', text='', stamp=None, seed=0, size=(384, 512), hand=False, paper=(228, 220, 198)):
    """A typed or handwritten page. -> image name"""
    def b():
        w, h = size; R = random.Random(seed or title); im, d = sheet(w, h, paper); m = w // 10
        d.text((w / 2, m), title, font=fonts.font('hand' if hand else 'monob', w // 14), fill=(40, 38, 40), anchor='mm')
        d.line([m, m * 1.6, w - m, m * 1.6], fill=(60, 56, 56), width=2)
        f = fonts.font('hand' if hand else 'mono', w // (20 if hand else 26)); lh = int(f.size * 1.35)
        typed(d, R, m, int(m * 2.1), w - 2 * m, int((h - m * 3.6) / lh), f, (35, 45, 95) if hand else (55, 52, 55), lh, text)
        if stamp:
            s = Image.new('L', (w, h)); sd = ImageDraw.Draw(s); sf = fonts.font('cond', w // 9); tw = sf.getlength(stamp)
            cx, cy = w / 2, h * 0.72; sd.rectangle([cx - tw / 2 - 12, cy - w // 12, cx + tw / 2 + 12, cy + w // 12], outline=255, width=5); sd.text((cx, cy), stamp, font=sf, fill=255, anchor='mm')
            a = arr(s.rotate(12, center=(cx, cy))) * (0.5 + 0.5 * nz(w, h, 30, 4)) * 0.8
            c = mix(arr(im), col('#a02820'), a)
        else: c = arr(im)
        return dict(c=aged(c, 0.5, seed), r=0.85)
    return _cached('d_' + _key(title, text, stamp, seed, size, hand, paper), b)[0]


def _paper2():
    R = random.Random(7); im, d = sheet(256, 340); d.text((128, 26), 'MEMORANDUM', font=fonts.font('monob', 16), fill=(50, 48, 50), anchor='mm')
    typed(d, R, 26, 50, 204, 20, fonts.font('mono', 10)); return dict(c=aged(arr(im), 0.5), r=0.85)
CAT['paper'] = (_paper2, 0.75)


@made('docs')
def _docs():
    """4x4 atlas of assorted papers."""
    S = 1024; C = 256; im, d = sheet(S, S); R = random.Random(21)
    heads = ['REPORT', 'MEMO', 'NOTICE', 'INVOICE', 'ORDERS', 'RETURN', 'MINUTES', 'SCHEDULE']
    for i in range(16):
        x, y = (i % 4) * C, (i // 4) * C; bg = R.choice([(228, 220, 198), (220, 205, 165), (200, 210, 205), (225, 200, 190), (205, 180, 130), (232, 228, 215)])
        d.rectangle([x, y, x + C, y + C], fill=bg); k = i % 5
        if k == 0:
            d.text((x + C / 2, y + 24), R.choice(heads), font=fonts.font('monob', 18), fill=(50, 48, 50), anchor='mm'); typed(d, R, x + 24, y + 48, C - 48, 14, fonts.font('mono', 10))
        elif k == 1: scribble(d, R, x + 24, y + 30, C - 48, 14, 15)
        elif k == 2:
            for j in range(12): d.line([x + 16, y + 30 + j * 18, x + C - 16, y + 30 + j * 18], fill=(120, 130, 150))
            for j in (60, 130, 190): d.line([x + j, y + 20, x + j, y + C - 20], fill=(160, 80, 80))
            scribble(d, R, x + 20, y + 42, C - 44, 10, 18, (50, 50, 55))
        elif k == 3:
            d.rectangle([x + 20, y + 20, x + C - 20, y + C - 20], outline=(60, 60, 60))
            pts = [(x + 30 + j * 20, y + 200 - j * 12 - R.randint(0, 50)) for j in range(11)]; d.line(pts, fill=(150, 40, 30), width=3)
            for j in range(10): d.rectangle([x + 30 + j * 20, y + 220 - R.randint(10, 90), x + 42 + j * 20, y + 225], outline=(50, 60, 90))
        else:
            d.rectangle([x + 30, y + 24, x + 150, y + 40], fill=(150, 40, 35)); typed(d, R, x + 30, y + 60, C - 60, 10, fonts.font('mono', 11))
            d.ellipse([x + 150, y + 170, x + 220, y + 240], outline=(120, 50, 110), width=4)
    return dict(c=aged(arr(im), 0.35, 8), r=0.85)


def news(head='ALLIES ADVANCE', mast='The Daily Courier', seed=0, size=(384, 512)):
    def b():
        w, h = size; R = random.Random(seed or head); im, d = sheet(w, h, (214, 208, 192))
        d.text((w / 2, 34), mast, font=fonts.font('fraktur', w // 9), fill=(30, 30, 30), anchor='mm'); d.line([12, 62, w - 12, 62], fill=(30, 30, 30), width=2)
        f = fonts.font('old', w // 11)
        while f.getlength(head) > w - 24: f = fonts.font('old', f.size - 2)
        d.text((w / 2, 88), head, font=f, fill=(25, 25, 25), anchor='mm')
        cw = (w - 24) / 4
        for c in range(4):
            x = 12 + c * cw; y = 116
            if c in (1, 2) and seed % 2 == 0: y = 250
            d.rectangle([x + 4, y, x + cw - 8, y + 8], fill=(50, 50, 50)); y += 16
            while y < h - 14:
                d.line([x + 4, y, x + cw - 6 - (R.randint(0, 30) if R.random() < 0.15 else 0), y], fill=(110, 108, 104), width=2); y += 5
        a = arr(im).copy()
        if seed % 2 == 0:
            p = art.src(f'photo{seed % 4}') if f'photo{seed % 4}' in MAN else np.full((8, 8, 3), 0.4, np.float32)
            ph = lum(rs(p, int(cw * 2) - 8, 126)); a[116:242, int(12 + cw) + 4:int(12 + cw) + 4 + ph.shape[1]] = (0.15 + ph * 0.7)[..., None]
        return dict(c=aged(a, 0.6, seed, 1), r=0.9)
    return _cached('nw_' + _key(head, mast, seed, size), b)[0]
for _i, _h in enumerate(['ALLIES ADVANCE', 'HEAVY FOG OVER LONDON', 'RATION CHANGES', 'LATE EXTRA']):
    CAT[f'news{_i}'] = ((lambda h=_h, i=_i: {k: v for k, v in surf.maps(news(h, seed=i)).items() if k in ('c', 'r')}), 0.75)


def notice(lines, fg='#1c1a18', bg='#e2d8bc', f='cond', size=(384, 512), border=True, wear=0.6, accent=None):
    """A letterpress bill. lines: list of str or (str, scale[, font]). -> image name"""
    L = tuple((l, 1.0, f) if isinstance(l, str) else (l[0], l[1], l[2] if len(l) > 2 else f) for l in lines)
    def b():
        w, h = size; im, d = sheet(w, h, rgb8(bg)); F = rgb8(fg); m = int(min(w, h) * 0.08)
        if border: d.rectangle([m // 2, m // 2, w - m // 2, h - m // 2], outline=F, width=max(2, m // 6)); d.rectangle([m * 0.75, m * 0.75, w - m * 0.75, h - m * 0.75], outline=F, width=1)
        tot = sum(s for _, s, _ in L); unit = (h - 2.4 * m) / (tot * 1.25); y = m * 1.2
        for i, (t, s, ff) in enumerate(L):
            px = unit * s; F_ = fonts.font(ff, px)
            while F_.getlength(t) > w - 2.4 * m and px > 8: px *= 0.94; F_ = fonts.font(ff, px)
            d.text((w / 2, y + unit * s * 0.62), t, font=F_, fill=rgb8(accent) if accent and s == max(q[1] for q in L) else F, anchor='mm'); y += unit * s * 1.25
        return dict(c=aged(arr(im), wear, len(L)), r=0.75)
    return _cached('b_' + _key(L, fg, bg, size, border, wear, accent), b)[0]


def board(lines=(), seed=0, size=(1024, 640), kind='math', bg='#23282a'):
    """A chalk blackboard."""
    lines = tuple(lines)
    def b():
        w, h = size; R = random.Random(seed); im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); f = fonts.font('chalk', h // 16)
        y = 30
        for l in lines: d.text((40, y), l, font=f, fill=230); y += h // 12
        if kind == 'math':
            eq = ['P(k) = e^-m m^k / k!', 'm = 537 / 576 = 0.932', 'X2 = 1.17', 'sum (O - E)^2 / E', 'n = 576', 'sigma = sqrt(m)', 'E[k] = N P(k)', 'df = 4', 'H0: random']
            for i in range(9):
                if y > h - 60: break
                d.text((40 + (i % 2) * 20, y), eq[(i + seed) % len(eq)], font=f, fill=R.randint(150, 230)); y += h // 13
            x0, y0 = w * 0.58, h * 0.8; d.line([x0, y0, x0 + w * 0.36, y0], fill=220, width=3); d.line([x0, y0, x0, h * 0.2], fill=220, width=3)
            for i, v in enumerate([0.39, 0.37, 0.17, 0.05, 0.012]): d.rectangle([x0 + 20 + i * w * 0.065, y0 - v * h * 1.4, x0 + 20 + (i + 1) * w * 0.065 - 6, y0], outline=220, width=3)
        elif kind == 'arc':
            pts = [(w * (0.1 + 0.8 * t), h * 0.85 - h * 0.65 * 4 * t * (1 - t)) for t in np.linspace(0, 1, 40)]; d.line(pts, fill=230, width=4)
            d.line([w * 0.05, h * 0.85, w * 0.95, h * 0.85], fill=200, width=3)
            for t in (0.25, 0.5, 0.75): x = w * (0.1 + 0.8 * t); d.line([x, h * 0.85, x, h * 0.85 - h * 0.65 * 4 * t * (1 - t)], fill=140, width=2)
        elif kind == 'grid':
            for i in range(9):
                d.line([w * 0.5 + i * w * 0.05, h * 0.2, w * 0.5 + i * w * 0.05, h * 0.2 + 8 * w * 0.05], fill=180, width=2); d.line([w * 0.5, h * 0.2 + i * w * 0.05, w * 0.9, h * 0.2 + i * w * 0.05], fill=180, width=2)
            for _ in range(30): x, yy = w * 0.5 + R.random() * w * 0.4, h * 0.2 + R.random() * w * 0.4; d.ellipse([x - 5, yy - 5, x + 5, yy + 5], fill=230)
        a = arr(im) * (0.55 + 0.6 * nz(w, h, 120, seed, 2)); smudge = blur(arr(im), 18, False) * 0.5 + (nz(w, h, 5, seed + 3) - 0.4) * 0.25
        c = mix(np.ones((h, w, 3), np.float32) * col(bg), col('#d8d8d0'), np.clip(a + np.maximum(smudge, 0), 0, 1))
        return dict(c=c, r=0.9)
    return _cached('cb_' + _key(lines, seed, size, kind, bg), b)[0]


@made('dials')
def _dials():
    """4x4 atlas of instrument dials."""
    S = 512; C = 128; im, d = sheet(S, S, (25, 24, 22)); R = random.Random(5)
    for i in range(16):
        x, y = (i % 4) * C + 64, (i // 4) * C + 64; dark = i % 3 == 0; bg, fg = ((20, 20, 20), (220, 215, 190)) if dark else ((225, 218, 195), (25, 25, 25))
        d.ellipse([x - 60, y - 60, x + 60, y + 60], fill=bg, outline=(120, 100, 60), width=5)
        for k in range(21):
            a = math.radians(-135 + k * 13.5); r0 = 40 if k % 5 == 0 else 46
            d.line([x + math.sin(a) * r0, y - math.cos(a) * r0, x + math.sin(a) * 52, y - math.cos(a) * 52], fill=fg, width=3 if k % 5 == 0 else 1)
        if i % 2: d.arc([x - 50, y - 50, x + 50, y + 50], -20, 40, fill=(170, 40, 30), width=5)
        a = R.uniform(-2, 2); d.line([x, y, x + math.sin(a) * 46, y - math.cos(a) * 46], fill=(190, 40, 30) if i % 4 == 1 else fg, width=3); d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=fg)
    return dict(c=arr(im), r=0.25)


@made('tally')
def _tally():
    w, h = 512, 256; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); R = random.Random(3)
    for r in range(4):
        for g in range(R.randint(4, 8)):
            x, y = 20 + g * 60 + R.randint(-3, 3), 16 + r * 60
            for k in range(4): d.line([x + k * 10, y + R.randint(0, 5), x + k * 10 + R.randint(-3, 3), y + 44], fill=220, width=4)
            d.line([x - 6, y + 36, x + 40, y + 8], fill=220, width=4)
    a = arr(im) * (0.4 + 0.8 * nz(w, h, 60, 2, 2)); return dict(c=np.ones((h, w, 3), np.float32) * 0.85, o=np.clip(a, 0, 1).astype(np.float32), r=0.95)


@made('tape')
def _tape():
    """Anti-blast tape across a window."""
    S = 256; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    for o in range(-S, S, 128): d.line([o, 0, o + S, S], fill=255, width=7); d.line([o + S, 0, o, S], fill=255, width=7)
    return dict(c=np.ones((S, S, 3), np.float32) * col('#6e6450'), o=arr(im), r=0.8)


@made('chalkx')
def _chalkx():
    S = 256; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); d.ellipse([40, 40, 216, 216], outline=255, width=10); d.line([128, 20, 128, 236], fill=255, width=10); d.line([60, 150, 196, 110], fill=255, width=10)
    return dict(c=np.ones((S, S, 3), np.float32) * 0.9, o=np.clip(arr(im) * (0.3 + nz(S, S, 50, 1, 2)), 0, 1).astype(np.float32), r=0.95)


@made('piano')
def _piano():
    w, h = 1024, 128; im, d = canvas(w, h, (232, 226, 205)); n = 52; k = w / n
    for i in range(n): d.line([i * k, 0, i * k, h], fill=(90, 85, 75), width=1)
    for i in range(n - 1):
        if i % 7 in (0, 2, 3, 5, 6): d.rectangle([(i + 0.7) * k, 0, (i + 1.3) * k, h * 0.62], fill=(18, 16, 15))
    return dict(c=arr(im), r=0.3)
CAT['piano'] = (CAT['piano'][0], 8.0)


@made('chess')
def _chess():
    y, x = np.mgrid[0:256, 0:256] // 32; return dict(c=np.where(((x + y) % 2)[..., None], col('#3a2416'), col('#d8c8a0')).astype(np.float32), r=0.3)


@made('roulette', 2.0)
def _roulette():
    w, h = 768, 384; im, d = canvas(w, h, (28, 84, 52)); f = fonts.font('old', 26)
    for i in range(12):
        for j in range(3):
            x, y = 110 + i * 48, 60 + j * 64; n = i * 3 + 3 - j
            d.rectangle([x, y, x + 48, y + 64], outline=(220, 210, 170), width=2); d.ellipse([x + 6, y + 14, x + 42, y + 50], fill=(150, 30, 28) if (i + j) % 2 else (20, 20, 20)); d.text((x + 24, y + 32), str(n), font=f, fill=(230, 220, 190), anchor='mm')
    for i in range(3): d.rectangle([110 + i * 192, 252, 302 + i * 192, 300], outline=(220, 210, 170), width=2)
    for i in range(6): d.rectangle([110 + i * 96, 300, 206 + i * 96, 350], outline=(220, 210, 170), width=2)
    d.polygon([(110, 60), (60, 60), (40, 156), (60, 252), (110, 252)], outline=(220, 210, 170)); d.text((80, 156), '0', font=f, fill=(230, 220, 190), anchor='mm')
    return dict(c=arr(im) * (0.9 + 0.15 * nz(w, h, 80, 1, 2))[..., None], r=0.95)


def _books(seed, pal):
    def b():
        S = 512; im, d = canvas(S, S, (20, 14, 10)); hm, hd = canvas(S, S); R = random.Random(seed)
        for row in range(2):
            x = 0; base = (row + 1) * 256 - 4
            while x < S:
                t = R.randint(14, 40); h = R.randint(150, 240); c = R.choice(pal); c = tuple(int(v * R.uniform(0.7, 1.2)) for v in c); y = base - h
                d.rectangle([x, y, x + t - 2, base], fill=c); hd.rectangle([x + 1, y, x + t - 3, base], fill=(200, 200, 200)); hd.rectangle([x + t // 3, y, x + 2 * t // 3, base], fill=(255, 255, 255))
                g = (180, 150, 80) if sum(c) < 330 else (40, 30, 25)
                for q in (0.08, 0.12, 0.85, 0.9): d.line([x + 2, y + h * q, x + t - 4, y + h * q], fill=g, width=2)
                if R.random() < 0.5: d.rectangle([x + 3, y + h * 0.2, x + t - 5, y + h * 0.4], fill=tuple(int(v * 0.5) for v in c))
                for q in range(4): d.line([x + 5, y + h * 0.23 + q * 8, x + t - 7, y + h * 0.23 + q * 8], fill=g)
                x += t + (R.randint(10, 50) if R.random() < 0.05 else 0)
        H = blur(arr(hm)[..., 0], 3, False); c = arr(im) * (0.5 + 0.5 * H[..., None]) * (0.85 + 0.3 * nz(S, S, 16, seed)[..., None])
        return dict(c=c, n=nrm(H, 6), r=0.6)
    return b
CAT['oldbooks'] = (_books(1, [(90, 30, 22), (60, 40, 25), (35, 50, 35), (110, 80, 50), (40, 30, 28), (70, 25, 30)]), 1.0)
CAT['books'] = (_books(2, [(120, 40, 30), (40, 60, 90), (60, 90, 60), (170, 140, 80), (150, 140, 120), (50, 45, 50), (160, 90, 40)]), 1.0)


@made('files')
def _files():
    S = 512; im, d = canvas(S, S, (25, 20, 15)); R = random.Random(4)
    for row in range(2):
        x = 0; base = (row + 1) * 256 - 4
        while x < S:
            t = R.randint(30, 60); h = R.randint(190, 235); c = R.choice([(150, 125, 85), (120, 100, 70), (90, 95, 80), (130, 60, 45), (70, 75, 90)])
            d.rectangle([x, base - h, x + t - 3, base], fill=c); d.rectangle([x + 6, base - h + 30, x + t - 9, base - h + 90], fill=(215, 208, 185))
            for q in range(4): d.line([x + 10, base - h + 40 + q * 12, x + t - 14, base - h + 40 + q * 12], fill=(60, 60, 60), width=2)
            d.ellipse([x + t / 2 - 7, base - 50, x + t / 2 + 5, base - 38], fill=(20, 18, 15)); x += t
    c = arr(im); return dict(c=c, n=nrm(blur(lum(c), 2, False), 4), r=0.7)


@made('ledger', 1.4)
def _ledger():
    w, h = 700, 500; im, d = sheet(w, h, (225, 215, 185)); R = random.Random(9)
    for p in (0, 350):
        for j in range(22): d.line([p + 20, 50 + j * 20, p + 330, 50 + j * 20], fill=(140, 150, 170))
        for q in (90, 230, 280): d.line([p + q, 30, p + q, 480], fill=(170, 90, 90))
        scribble(d, R, p + 28, 64, 290, 18 if p == 0 else 9, 20)
    x = np.linspace(-1, 1, w)[None, :, None]; return dict(c=aged(arr(im), 0.5) * (0.55 + 0.45 * np.minimum(1, np.abs(x) * 6)).astype(np.float32), r=0.85)


def rug(i):
    pal = [('#7a2420', '#1e2a48', '#c8a870'), ('#24385a', '#8a3a28', '#d0b890'), ('#5a3a24', '#2a3a30', '#b89868'), ('#6a1e2a', '#c0a070', '#2a2a3a')][i % 4]
    def b():
        w, h = 768, 512; y, x = np.mgrid[0:h, 0:w].astype(np.float32); A_, B_, C_ = map(col, pal)
        u, v = np.abs(x / w - 0.5) * 1.5, np.abs(y / h - 0.5); e = np.minimum(0.75 - u, 0.5 - v)
        c = np.ones((h, w, 3), np.float32) * A_
        med = (u * 0.9 + v) ; c = np.where((med < 0.28)[..., None], B_, c); c = np.where((np.abs(med - 0.28) < 0.012)[..., None] | (np.abs(med - 0.16) < 0.01)[..., None], C_, c)
        c = np.where((med < 0.08)[..., None], C_, c); c = np.where(((u - 0.62) ** 2 + (v - 0.37) ** 2 < 0.03)[..., None], B_, c)
        g = (np.sin(u * 70) * np.sin(v * 70)); c = np.where(((g > 0.75) & (med > 0.3))[..., None], c * 0.6 + C_ * 0.4, c)
        c = np.where(((g < -0.8) & (med < 0.27) & (med > 0.09))[..., None], A_, c)
        bd = e < 0.12; pat = (np.sin((u + v) * 90) > 0.3)
        c = np.where(bd[..., None], np.where(pat[..., None], B_, B_ * 0.7 + C_ * 0.3), c)
        for t in (0.02, 0.11, 0.13): c = np.where((np.abs(e - t) < 0.006)[..., None], C_, c)
        n = nz(w, h, 8, i, 4); weave = (np.sin(x * 2.3) * np.sin(y * 2.3)).astype(np.float32)
        c = blur(c.astype(np.float32), 1.0, False) * (0.75 + 0.35 * n[..., None]) * (0.94 + 0.06 * weave[..., None])
        return dict(c=c, n=nrm(weave * 0.1 + lum(c), 3), r=0.95)
    return b
for _i in range(4):
    if f'rug{_i}' not in CAT: CAT[f'rug{_i}'] = (rug(_i), 1.5)


# ------------------------------------------------------------------ rooms behind windows
ROOMS = ['parlour', 'lace', 'blind', 'blackout', 'kitchen', 'office', 'study', 'shop', 'pub', 'cafe', 'hall', 'empty', 'bakery', 'books', 'hotel', 'attic']
art.ROOMS[:] = ROOMS; art.ROOM.update({n: i for i, n in enumerate(ROOMS)})


def _room(i, S=256):
    R = random.Random(100 + i); k = ROOMS[i]
    wall = col(R.choice(['#b89a70', '#a8a088', '#c0a888', '#98a088', '#b08878'])); y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S
    # one-point perspective box
    vx, vy = R.uniform(0.4, 0.6), R.uniform(0.42, 0.55); dx, dy = x - vx, y - vy; r = np.maximum(np.abs(dx), np.abs(dy)) / 0.5
    back = r < 0.5; ceil = ~back & (dy < 0) & (np.abs(dy) > np.abs(dx)); flo = ~back & (dy > 0) & (np.abs(dy) > np.abs(dx))
    c = np.ones((S, S, 3), np.float32) * wall
    c[ceil] = (0.85, 0.82, 0.75); c[flo] = (0.35, 0.24, 0.16); c[~back & ~ceil & ~flo] *= 0.8
    im = Image.fromarray(u8(c)); d = ImageDraw.Draw(im); P = lambda a, b: (int((vx + a * 0.25) * S), int((vy + b * 0.25) * S))
    box = lambda a, b, e, f, cc: d.rectangle([*P(a, b), *P(e, f)], fill=cc)
    if k in ('parlour', 'study', 'hotel', 'lace', 'blind'):
        box(-0.4, -0.7, 0.3, -0.1, (90, 70, 40)); box(-0.33, -0.62, 0.23, -0.18, (70, 80, 70)); box(-0.9, 0.3, 0.6, 1, (90, 40, 35)); box(0.6, -0.5, 0.95, 1, (60, 40, 25))
    elif k in ('office', 'books', 'shop', 'bakery', 'pub'):
        for j in range(4):
            yy = -0.8 + j * 0.42; box(-1, yy + 0.3, 1, yy + 0.36, (50, 35, 25)); a = -0.95
            while a < 0.9:
                t = R.uniform(0.06, 0.2); box(a, yy + R.uniform(0, 0.15), min(1, a + t), yy + 0.3, tuple(R.randint(50, 190) for _ in range(3))); a += t + 0.02
    elif k in ('kitchen', 'cafe'):
        box(-1, 0.2, 1, 1, (120, 110, 95)); box(-0.8, -0.6, 0.0, -0.1, (150, 140, 120)); box(0.3, -0.8, 0.9, 1, (70, 55, 40))
    else: box(-0.3, -0.6, 0.3, 1, (60, 45, 35))
    c = arr(im).copy()
    lx, ly = vx + R.uniform(-0.1, 0.1), vy - 0.2; L = np.exp(-(((x - lx) ** 2 + (y - ly) ** 2) / 0.08)); c = c * (0.25 + 1.1 * L[..., None])
    c += np.exp(-(((x - lx) ** 2 + (y - ly) ** 2) / 0.0012))[..., None] * 1.5
    c = blur(c, 1.5, False)
    cur = col(R.choice(['#6a2a24', '#3a4a3a', '#7a6a48', '#4a3a50', '#8a7a68'])); fold = (0.6 + 0.4 * np.sin(x * 60 + i))[..., None]
    if k in ('parlour', 'study', 'hotel', 'hall', 'attic'):
        wd = R.uniform(0.15, 0.3); m = ((x < wd) | (x > 1 - wd))[..., None]; c = np.where(m, cur * fold * 0.6, c)
    if k in ('lace', 'cafe', 'kitchen'):
        m = sstep(0.45, 0.5, y)[..., None] if k != 'lace' else np.ones((S, S, 1), np.float32) * 0.75
        c = c * (1 - m * 0.6) + m * 0.6 * col('#e8e0d0') * (0.7 + 0.3 * np.sin(x * 90))[..., None] * (0.4 + L[..., None])
    if k in ('blind', 'office'):
        m = (y < R.uniform(0.35, 0.7))[..., None]; c = np.where(m, col('#c8b890') * (0.45 + 0.6 * L[..., None]), c)
    if k == 'blackout': c = np.ones((S, S, 3), np.float32) * 0.03 + ((np.abs(x - 0.5) < 0.008) | (y > 0.985))[..., None] * 0.9
    if k == 'empty': c = c * 0.3
    return np.clip(c, 0, 1).astype(np.float32)


@made('rooms')
def _rooms():
    S = 256; A = np.zeros((S * 4, S * 4, 3), np.float32)
    for i in range(16): A[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = _room(i, S)
    return dict(c=A, r=0.1)
