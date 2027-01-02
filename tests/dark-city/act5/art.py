"""Printed matter and painted glass for act 5's sets, aged with scanned grime.
   python3 art.py [bills shop sign cab]
Writes assets/act5/<sheet>.webp and the cells of each sheet to js/acts/act5/lib/artmeta.js."""
import json, math, os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from PIL import ImageDraw, ImageFilter, ImageOps, ImageChops

META = os.path.join(JS, 'artmeta.js')


def pic(n, mode='RGB'): return Image.open(f'{ASSETS}/{n}.webp').convert(mode)
def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


_scan = {}
def grain(a, shape, k='diff', px=512, off=(0, 0)):
    """A scan's luminance, normalised, tiled over shape."""
    key = (a, k, px)
    if key not in _scan: _scan[key] = z(lum(img(f'{scan_dir(a)}/{k}.jpg', px)))
    t = _scan[key]; y = (np.arange(shape[0]) + off[0]) % px; x = (np.arange(shape[1]) + off[1]) % px
    return t[y][:, x]


class Card:
    def __init__(s, w, h, bg='#d8d0b8', mode='RGB'):
        s.w, s.h = w, h; s.im = Image.new(mode, (w, h), bg); s.d = ImageDraw.Draw(s.im)

    def text(s, t, x, y, size, f='serif', fill='#222222', maxw=None, anchor='mm', track=0, weight=None, stroke=0, sfill=None, d=None):
        d = d or s.d
        F = font(f, size, weight)
        width = lambda F: F.getlength(t) + track * size * (len(t) - 1)
        if maxw and width(F) > maxw: size *= maxw / width(F); F = font(f, size, weight)
        kw = dict(font=F, fill=fill, stroke_width=stroke, stroke_fill=sfill or fill)
        if not track: d.text((x, y), t, anchor=anchor, **kw); return
        W = width(F); x0 = x - W / 2 if anchor[0] == 'm' else x - W if anchor[0] == 'r' else x
        for ch in t: d.text((x0, y), ch, anchor='l' + anchor[1], **kw); x0 += F.getlength(ch) + track * size

    def rect(s, b, fill=None, outline=None, width=1): s.d.rectangle(b, fill=fill, outline=outline, width=width)
    def lines(s, x0, y0, x1, n, gap, fill, r, th=3):
        for i in range(n):
            x = x0; end = x1 - (r.uniform(.2, .6) * (x1 - x0) if r.random() < .2 else 0)
            while x < end:
                w = min(r.uniform(8, 40) * th / 3, end - x); s.d.rectangle((x, y0 + i * gap, x + w, y0 + i * gap + th), fill=fill); x += w + th * 2


def paper(a, seed, age=1., folds=(1, 1)):
    """Yellows, stains, creases and foxes a sheet."""
    H, W = a.shape[:2]; sh = (H, W); r = np.random.default_rng(seed); xx, yy = grid(sh)
    g = grain('plaster_grey_04', sh, px=512, off=tuple(r.integers(0, 500, 2)))
    a = a * (1 + .035 * g[..., None])
    edge = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy))
    n1 = noise(sh, 4, seed, 5); n2 = noise(sh, 12, seed + 1, 4)
    stain = np.clip(z(grain('dirty_concrete', sh, px=max(H, W), off=tuple(r.integers(0, 300, 2)))), -2, 3)
    brown = np.clip((ss(.25, 0, edge + (n1 - .5) * .2) * .7 + ss(.55, .85, n1) * .5 + np.clip(-stain, 0, 3) * .12) * age, 0, 1)
    a = a * mix(np.ones(3, np.float32), np.array([.72, .6, .42], np.float32), brown)
    fox = ss(.8, .9, noise(sh, 40, seed + 2, 2)) * ss(.4, .7, n2) * age
    a = a * (1 - .25 * fox[..., None])
    for ax, k in ((xx, folds[0]), (yy, folds[1])):
        for i in range(k):
            c = (i + 1) / (k + 1); d = (ax - c) * (W if ax is xx else H)
            a = a * (1 - .18 * np.exp(-(d / 1.5) ** 2) + .06 * np.exp(-((d - 4) / 3) ** 2) - .05 * np.exp(-((d + 6) / 6) ** 2))[..., None]
    return np.clip(a, 0, 1)


def torn(sh, seed, margin=.04, bites=(), rough=1.):
    """Coverage of a pasted bill with ragged edges and corners torn away."""
    H, W = sh; xx, yy = grid(sh)
    n = noise(sh, 16, seed, 5); f = noise(sh, 64, seed + 5, 2)
    e = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)) - margin - (n - .5) * .03 * rough - (f - .5) * .008
    for cx, cy, R in bites: e = np.minimum(e, np.hypot(xx - cx, (yy - cy) * H / W) - R + (n - .5) * .12 + (f - .5) * .02)
    return ss(0, .004, e)


def weather(a, seed, k=1.):
    """Rain streaks and soot over something left outdoors."""
    sh = a.shape[:2]; r = np.random.default_rng(seed); xx, yy = grid(sh)
    st = noise(sh, 24, seed, 4, fy=2); st2 = noise(sh, 6, seed + 1, 4)
    run = ss(.55, .85, st) * ss(1.1, .1, yy) * k
    a = a * (1 - .25 * run[..., None])
    a = mix(a, np.repeat(lum(a)[..., None], 3, -1) * 1.05 + .04, ss(.4, .9, st2) * .4 * k)  # fading
    a = a * (1 - .3 * ss(.6, 1, yy) * k)[..., None]
    return np.clip(a, 0, 1)


def halftone(im, size, ink='#1c1a18', bg='#d8d0b8', cell=5):
    g = arr(ImageOps.autocontrast(ImageOps.fit(im.convert('L'), size), cutoff=1)) ** .7
    xx, yy = np.meshgrid(np.arange(size[0]), np.arange(size[1]))
    u, v = (xx + yy) / cell * 2.2, (xx - yy) / cell * 2.2
    scr = (np.sin(u) * np.sin(v) + 1) / 2
    return u8(mix(C(ink), C(bg), ss(-.15, .15, g - scr * .8 - .1)))


def portrait(i):
    im = pic(f'pictures/portrait{i}'); w, h = im.size; return im.crop((int(w * .2), int(h * .1), int(w * .8), int(h * .7)))


def pasted(card, seed, bites, under=None):
    """A bill on the wall over scraps of older ones."""
    a = weather(paper(arr(card.im), seed, 1.1), seed, .8); sh = a.shape[:2]
    cov = torn(sh, seed, .03, bites)
    # ink worn off in patches
    wear = ss(.8, .86, noise(sh, 14, seed + 7, 5)); a = mix(a, C('#b8ae94'), wear * .35)
    if under is None: return np.dstack([a, cov])
    b = weather(paper(arr(under.im), seed + 3, 1.4), seed + 3, 1.2) * .8
    cov2 = torn(sh, seed + 3, .0, [(r[0], r[1], r[2]) for r in ((.5, 0, .35), (1, .3, .3))])
    shadow = blur(cov, 3, 'nearest')
    out = mix(b * (1 - .4 * shadow[..., None]), a, cov)
    return np.dstack([out, np.maximum(cov, cov2)])


# ---------------------------------------------------------------- the alley
def scrap(w, h, seed, col='#a89060'):
    r = np.random.default_rng(seed); c = Card(w, h, col)
    c.text('AUCTION', w / 2, h * .15, h * .12, 'slab', '#3a2a20', w * .9); c.lines(w * .1, h * .3, w * .9, 20, h * .03, '#4a3a2a', r, 5)
    return c


def bill_safe():
    w, h = 480, 640; r = np.random.default_rng(1); c = Card(w, h, '#d6cba6'); ink, red = '#26303c', '#9a2a1c'
    c.rect((28, 28, w - 28, h - 28), outline=ink, width=8); c.rect((42, 42, w - 42, h - 42), outline=ink, width=2)
    c.rect((44, 44, w - 44, 120), fill=ink); c.text('WORKS SAFETY NOTICE', w / 2, 82, 40, 'oswald', '#d6cba6', w - 120, weight=600, track=.06)
    c.text('KEEP', w / 2, 190, 120, 'slab', ink, w - 130); c.text('SAFE', w / 2, 310, 120, 'slab', red, w - 130)
    cx, cy, R = w / 2, 450, 78
    c.d.polygon([(cx, cy - R), (cx + R * 1.1, cy + R * .8), (cx - R * 1.1, cy + R * .8)], fill='#c89a2a', outline=ink, width=7)
    c.d.polygon([(cx + 12, cy - 40), (cx - 26, cy + 14), (cx - 2, cy + 14), (cx - 14, cy + 52), (cx + 28, cy - 2), (cx + 4, cy - 2), (cx + 22, cy - 40)], fill=ink)
    c.text('REPORT ALL LEAKS AT ONCE', w / 2, 552, 34, 'oswald', ink, w - 120, weight=600)
    c.text('By order of the Superintendent', w / 2, 584, 20, 'italic', ink)
    return pasted(c, 11, [(1, 1, .3), (0, .05, .08)], scrap(w, h, 2))


def bill_shift():
    w, h = 360, 480; r = np.random.default_rng(2); c = Card(w, h, '#cfc6ae'); ink = '#5a1c14'
    c.rect((20, 20, w - 20, h - 20), outline=ink, width=5)
    c.text('MEN WANTED', w / 2, 70, 54, 'slab', ink, w - 70)
    c.text('NIGHT', w / 2, 160, 110, 'cond', '#222222', w - 80); c.text('SHIFT', w / 2, 260, 110, 'cond', '#222222', w - 80)
    c.rect((50, 315, w - 50, 319), fill=ink)
    c.text('Good wages. Steady work.', w / 2, 345, 24, 'italic', '#222222', w - 80)
    c.lines(60, 375, w - 60, 5, 14, '#3a3630', r)
    return pasted(c, 21, [(.0, 1, .25), (1, .6, .1)], scrap(w, h, 4, '#8a9a90'))


def bill_boxing():
    w, h = 360, 480; r = np.random.default_rng(3); c = Card(w, h, '#c8b890'); ink, red = '#1e2a30', '#8a2a1c'
    c.rect((0, 0, w, 110), fill=red); c.text('BOXING', w / 2, 60, 80, 'slab', '#d8c8a0', w - 60)
    c.text('TONIGHT 9 P.M.', w / 2, 140, 40, 'oswald', ink, w - 60, weight=700)
    for i, (p, n) in enumerate(((3, 'KESSLER'), (1, 'MULLANE'))):
        x = 40 + i * 150; c.im.paste(halftone(portrait(p), (130, 160), ink, '#c8b890', 4), (x, 175)); c.text(n, x + 65, 355, 28, 'cond', ink, 130)
    c.text('v.', w / 2, 255, 30, 'italic', red)
    c.text('TWELVE ROUNDS', w / 2, 400, 36, 'slab', red, w - 70); c.text('MERCER AVE. ARENA', w / 2, 440, 24, 'oswald', ink, w - 80, weight=500)
    return pasted(c, 31, [(1, 0, .2), (.1, 1, .15)], scrap(w, h, 6))


def bill_missing():
    w, h = 360, 480; r = np.random.default_rng(4); c = Card(w, h, '#d0c8b4'); ink = '#1e2228'
    c.text('MISSING', w / 2, 62, 70, 'fat', ink, w - 60)
    c.im.paste(halftone(portrait(6), (190, 220), ink, '#d0c8b4', 4), (85, 110)); c.rect((85, 110, 275, 330), outline=ink, width=3)
    c.text('Have you seen this man?', w / 2, 360, 26, 'italic', ink, w - 60)
    c.text('REWARD', w / 2, 405, 44, 'slab', '#7a2a1c'); c.lines(60, 435, w - 60, 2, 12, '#444444', r)
    return pasted(c, 41, [(1, 1, .22), (0, 0, .12)])


def stencil(t, seed):
    w, h = 512, 96; c = Card(w, h, 0, 'L'); c.text(t, w / 2, h / 2, 70, 'stencil', 255, w - 30, track=.08)
    m = arr(c.im); sh = m.shape
    over = blur(m, 3) * .25
    wear = .35 + .65 * ss(.2, .5, noise(sh, 24, seed, 5, fy=5)) * (.7 + .3 * noise(sh, 128, seed + 1, 2, fy=24))
    a = np.clip((m * wear + over * wear), 0, 1)
    return np.dstack([np.ones((*sh, 3), np.float32) * C('#c8c0a0'), a])


def chalk():
    w = 256; c = Card(w, w, 0, 'L'); t = np.linspace(0, 1, 400); a = t * 4.2 * math.tau; R = 8 + t * 105
    c.d.line(list(zip(w / 2 + R * np.cos(a), w / 2 + R * np.sin(a))), fill=255, width=6, joint='curve')
    m = arr(c.im) * ss(.2, .7, noise(w, 64, 5, 3))
    return np.dstack([np.ones((w, w, 3), np.float32) * .85, m * .8])


# ---------------------------------------------------------------- the barber's
def prices():
    w, h = 300, 450; c = Card(w, h, '#e4dcc4'); ink, red = '#24201c', '#8a1c16'
    c.rect((12, 12, w - 12, h - 12), outline=ink, width=4); c.rect((20, 20, w - 20, h - 20), outline=ink, width=1)
    c.text('Prices', w / 2, 70, 64, 'script', red)
    c.text('GENTLEMEN', w / 2, 125, 20, 'serif', ink, track=.2)
    for i, (n, p) in enumerate((('Hair Cut', '50'), ('Shave', '25'), ('Tonic', '15'), ('Trim', '35'), ('Shampoo', '40'), ('Singe', '20'), ('Massage', '60'))):
        y = 170 + i * 36; c.text(n, 44, y, 26, 'serif2', ink, anchor='lm'); c.text(p + '¢', w - 44, y, 26, 'serif', ink, anchor='rm')
        x0 = 44 + font('serif2', 26).getlength(n) + 8
        for x in range(int(x0), w - 95, 8): c.d.ellipse((x, y + 6, x + 2, y + 8), fill=ink)
    return paper(arr(c.im), 51, .6, (0, 0))


def tonic():
    w, h = 400, 500; c = Card(w, h, '#2c4660'); cream, gold = '#e8dcc0', '#c8a050'
    c.rect((14, 14, w - 14, h - 14), outline=gold, width=5); c.rect((24, 24, w - 24, h - 24), outline=cream, width=1)
    c.text('For the Well-Groomed Man', w / 2, 58, 30, 'italic', cream, w - 80)
    p = halftone(portrait(3), (220, 240), '#1c2a3a', cream, 4); mask = Image.new('L', p.size, 0); ImageDraw.Draw(mask).ellipse((0, 0, 219, 239), fill=255)
    c.im.paste(p, (90, 90), mask); c.d.ellipse((88, 88, 312, 332), outline=gold, width=5)
    c.text('BAY RUM', w / 2, 385, 76, 'fat', gold, w - 80, stroke=2, sfill='#1a1410')
    c.text('HAIR TONIC & AFTER SHAVE', w / 2, 448, 26, 'oswald', cream, w - 90, track=.1, weight=500)
    return paper(arr(c.im), 52, .5, (0, 0))


def licence_card():
    w, h = 300, 220; r = np.random.default_rng(8); c = Card(w, h, '#e0d8c0'); ink = '#2a3040'
    c.rect((10, 10, w - 10, h - 10), outline=ink, width=3)
    c.text('CERTIFICATE', w / 2, 45, 32, 'serif', ink, track=.1); c.text('of Registration as Master Barber', w / 2, 80, 16, 'italic', ink, w - 50)
    c.lines(40, 105, w - 40, 4, 14, '#555555', r, 2); c.d.ellipse((210, 150, 260, 200), fill='#a08030'); c.text('A. Moretti', 100, 180, 28, 'hand', '#203060')
    return paper(arr(c.im), 53, .6, (0, 0))


def label(i):
    w, h = 256, 160
    bg, ink, acc, a, b = [('#e6dcc0', '#2a2018', '#8a2018', 'Bay Rum', 'HAIR TONIC'), ('#1e3a5a', '#e8e0c8', '#c8a040', 'Brilliantine', 'FOR THE HAIR'),
                          ('#e8e4d4', '#1a3a2a', '#2a6a4a', 'Witch Hazel', 'ASTRINGENT'), ('#d8b060', '#3a1a10', '#6a1a10', 'Pomade', 'SUPERIOR')][i]
    c = Card(w, h, bg); c.rect((8, 8, w - 8, h - 8), outline=acc, width=5); c.rect((18, 18, w - 18, h - 18), outline=ink, width=1)
    c.text(a, w / 2, 68, 52, 'script', acc if i != 1 else ink, w - 60); c.text(b, w / 2, 118, 22, 'serif', ink, w - 70, track=.12)
    return paper(arr(c.im), 60 + i, .4, (0, 0))


def dial():
    w = 384; c = Card(w, w, '#e6e6dc'); ink = '#1a1a1a'; m = w / 2
    for i in range(60):
        a = i / 60 * math.tau; r0 = m * (.86 if i % 5 == 0 else .91); r1 = m * .96
        c.d.line((m + math.sin(a) * r0, m - math.cos(a) * r0, m + math.sin(a) * r1, m - math.cos(a) * r1), fill=ink, width=6 if i % 5 == 0 else 2)
    for i in range(1, 13):
        a = i / 12 * math.tau; c.text(str(i), m + math.sin(a) * m * .72, m - math.cos(a) * m * .72, 52, 'oswald', ink, weight=500)
    c.text('ELECTRIC', m, m * 1.4, 16, 'serif', ink, track=.2)
    xx, yy = grid(w); a = arr(c.im) * (1 - .25 * ss(.3, .5, np.hypot(xx - .5, yy - .5)))[..., None]
    return paper(a, 55, .3, (0, 0))


def barber_sign():
    """Signwriter's lettering on glass: vermilion, a gold inline and a dark shade, chipped here and there."""
    w, h = 1280, 500
    def layer(fn):
        im = Image.new('L', (w, h), 0); fn(im); return arr(im)
    def letters(im, grow=0):
        F = font('fat', 250); R = 1700; cx, cy = w / 2, 1850
        t = 'BARBER'; ws = [F.getlength(ch) + 14 for ch in t]; a = -sum(ws) / R / 2
        for ch, cw in zip(t, ws):
            mid = a + cw / R / 2; a += cw / R
            g = Image.new('L', (400, 400), 0); ImageDraw.Draw(g).text((200, 200), ch, font=F, fill=255, anchor='mm', stroke_width=grow, stroke_fill=255)
            g = g.rotate(-math.degrees(mid), Image.BICUBIC); im.paste(255, (int(cx + math.sin(mid) * R - 200), int(cy - math.cos(mid) * R - 200)), g)
        F2 = font('fat', 200); d = ImageDraw.Draw(im); t = 'SHOP'; ws = [F2.getlength(ch) + 18 for ch in t]; x = w / 2 - sum(ws) / 2
        for ch, cw in zip(t, ws): d.text((x + 9, 385), ch, font=F2, fill=255, anchor='lm', stroke_width=grow, stroke_fill=255); x += cw
    body = layer(letters); edge = layer(lambda im: letters(im, 3))
    shade = np.maximum.reduce([np.roll(np.roll(edge, k, 0), k, 1) for k in range(2, 14, 2)])
    inner = ndimage.binary_erosion(body > .5, iterations=7); line = (inner & ~ndimage.binary_erosion(inner, iterations=3)).astype(np.float32)
    sh = (h, w); xx, yy = grid(sh)
    red = C('#c41c14') * (.88 + .2 * noise(sh, 8, 3, 4))[..., None]
    col = np.ones((h, w, 3), np.float32) * C('#1a0c08')
    col = mix(col, C('#a88848'), edge); col = mix(col, red, body); col = mix(col, C('#d8b070'), blur(line, .7) * .45)
    chips = ss(.80, .83, noise(sh, 60, 9, 3, fy=24))
    return np.dstack([col, np.maximum(edge, shade) * (1 - chips * .9)])


# ---------------------------------------------------------------- the cab
def ticket(seed=71, word='LOTERIA', num='500'):
    w, h = 512, 256; r = np.random.default_rng(seed); c = Card(w, h, '#d8c890'); ink, blue = '#3a3424', '#2c3c6a'
    # guilloche ground
    for k in range(14):
        t = np.linspace(0, w, 200); c.d.line(list(zip(t, 20 + k * 16 + 6 * np.sin(t / 14 + k))), fill='#c4b47c', width=1)
    c.rect((8, 8, w - 8, h - 8), outline=ink, width=4); c.rect((16, 16, w - 16, h - 16), outline=ink, width=1)
    c.text('GRAN SORTEO NACIONAL', w / 2, 40, 24, 'serif', ink, track=.15)
    c.text(word, w / 2, 92, 64, 'fat', ink, w - 120, track=.05)
    cx, cy = 110, 180
    c.d.ellipse((cx - 46, cy - 46, cx + 46, cy + 46), outline=ink, width=4); c.d.ellipse((cx - 36, cy - 36, cx + 36, cy + 36), outline=ink, width=1)
    for i in range(12): a = i / 12 * math.tau; c.d.line((cx, cy, cx + 36 * math.cos(a), cy + 36 * math.sin(a)), fill=ink, width=2)
    c.text('PREMIO', 220, 145, 22, 'serif', ink); c.lines(180, 170, 270, 5, 10, ink, r, 2)
    c.text(num, 380, 180, 96, 'slab', blue, 190)
    c.text('No. 048213', 400, 232, 16, 'type', '#8a2018')
    return paper(arr(c.im), seed, .7, (1, 0))


def note():
    w, h = 256, 320; c = Card(w, h, '#dcd4bc')
    for i in range(10): c.d.line((0, 50 + i * 26, w, 50 + i * 26), fill='#9aa8c0', width=1)
    c.d.line((36, 0, 36, h), fill='#c08080', width=1)
    for i, t in enumerate(('Fares - Tuesday', 'Mercer Ave  1.20', 'Station  .85', 'Hotel Royale 2.10', 'Pier 9  1.60', 'Call Voss re: tyres', 'KL 5-0192')):
        c.text(t, 44, 40 + i * 26 + (26 if i > 4 else 0), 26, 'hand', '#2a2c40', w - 56, anchor='lm')
    return paper(arr(c.im), 73, .6, (0, 1))


def hack():
    w, h = 384, 256; r = np.random.default_rng(5); c = Card(w, h, '#d8d4c0'); ink = '#22262c'
    c.rect((0, 0, w, 50), fill='#34404a'); c.text('HACK DRIVER LICENCE', w / 2, 26, 30, 'oswald', '#e0dcc8', w - 40, weight=600, track=.08)
    c.im.paste(ImageOps.fit(portrait(6).convert('L'), (120, 150)).convert('RGB'), (22, 72)); c.rect((22, 72, 142, 222), outline=ink, width=2)
    for i, (k, v) in enumerate((('NAME', 'F. KOWALCZYK'), ('No.', '27-4418'), ('CAB', 'No. 318'), ('EXPIRES', 'DEC 31'))):
        c.text(k, 160, 84 + i * 38, 14, 'oswald', '#666666', anchor='lm'); c.text(v, 160, 102 + i * 38, 20, 'type', ink, 200, anchor='lm')
    return paper(arr(c.im), 74, .5, (0, 0))


def meter():
    w, h = 384, 192; c = Card(w, h, '#12100c')
    c.text('FARE', w / 2, 26, 26, 'oswald', '#c8b890', track=.3, weight=500)
    for i, ch in enumerate('085'):
        x = 70 + i * 90 + (20 if i else 0); c.rect((x, 52, x + 76, 150), fill='#d8ccb0'); c.text(ch, x + 38, 100, 84, 'oswald', '#181410', weight=600)
    c.d.ellipse((150, 136, 162, 148), fill='#d8ccb0'); c.text('HIRED', w / 2, 172, 20, 'oswald', '#c04030', track=.3)
    a = arr(c.im); xx, yy = grid((h, w)); return a * (.55 + .45 * np.exp(-((yy - .52) / .3) ** 2))[..., None]


def souvenir():
    """The printed lining of the snow globe, after the game's own Shell Beach billboard.
    It is seen straight on: x spans the dome and y runs from its crown down to the sand."""
    w, h = 768, 522; xx, yy = grid((h, w))
    X, Y = xx * 2 - 1, 1 - yy * 1.36; rr = np.hypot(X, Y)
    deep, mid, pale = C('#2c44b8'), C('#7890dc'), C('#e4e8f2')
    # a milky sky inside a deep blue rim, as cheap souvenirs are printed
    n = noise((h, w), 5, 12, 5, fy=4)
    rim = ss(.55, .98, rr + (n - .5) * .12) * ss(-.1, .25, Y)
    sky = mix(mix(pale, mid, ss(.1, .8, Y) * .8), deep, rim)
    cl = ss(.55, .8, noise((h, w), 6, 13, 5, fy=5)) * ss(.05, .3, Y) * (1 - rim)
    sky = mix(sky, np.ones(3, np.float32), cl * .6)
    sea = mix(C('#8aa4dc'), C('#4a66bc'), ss(-.02, -.3, Y)) * (1 + .05 * z(noise((h, w), 6, 4, 3, fy=60)))[..., None]
    c = Card(w, h); c.im = u8(mix(sky, sea, ss(-.01, -.03, Y))); c.d = ImageDraw.Draw(c.im)
    # the bather, lifted off the billboard with its board seams and fading undone
    S_ = img(f'{ASSETS}/act1/shellsign.webp', (2048, 1024)); Yb, Xb = np.mgrid[0:1024, 0:2048].astype(np.float32)
    seam = np.minimum((Xb + 30) % 64, 64 - (Xb + 30) % 64)
    k = (.78 + .22 * ss(0, 2., seam)) * (1 - .3 * ss(1024 * .8, 1024, Yb))
    for y in (340, 690): k = k * (.82 + .18 * ss(0, 2.5, np.abs(Yb - y)))
    S_ = (S_ / k[..., None] / C('#f4ecd8') - C('#b8a888') * .12) / .86
    g = S_.mean(-1, keepdims=True); S_ = np.clip(g + (S_ - g) / .78, 0, 1)
    b = u8(S_).crop((int(2048 * .715), int(1024 * .24), int(2048 * .975), int(1024 * .99)))
    m = Image.new('L', b.size, 0); d = ImageDraw.Draw(m); bw, bh = b.size
    P = lambda pts: [(x * bw, y * bh) for x, y in pts]
    d.polygon(P([(.5, .015), (.62, .04), (.7, .1), (.78, .22), (.76, .37), (.63, .44), (.76, .47), (.9, .56), (.95, .68), (.97, 1), (.12, 1), (.12, .62), (.2, .5), (.37, .4), (.3, .37), (.24, .25), (.3, .12), (.38, .05)]), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(5))
    H = 370; b = b.resize((int(bw * H / bh), H), Image.LANCZOS); m = m.resize(b.size)
    c.im.paste(b, (int(w * .69 - b.size[0] / 2), h - H + 20), m)
    t = Image.new('RGBA', (640, 400), (0, 0, 0, 0)); td = ImageDraw.Draw(t)
    for s, y, x in (('Shell', 130, 290), ('Beach', 260, 340)):
        F = font('script', 190)
        td.text((x + 4, y + 5), s, font=F, fill=(40, 50, 120, 200), anchor='mm', stroke_width=5, stroke_fill=(40, 50, 120, 200))
        td.text((x, y), s, font=F, fill=(190, 50, 50, 255), anchor='mm', stroke_width=4, stroke_fill=(245, 240, 235, 255))
    t = t.rotate(16, Image.BICUBIC, expand=True); t = t.resize((int(t.width * .66), int(t.height * .66)), Image.LANCZOS)
    c.im.paste(t, (int(w * .35 - t.width / 2), int(h * .58 - t.height / 2)), t)
    # seen through water: softened, cooled and a little milky
    a = blur(arr(c.im), (1.6, 1.6, 0), 'nearest')
    a = mix(a, C('#a8b4e0'), .16 + .3 * ss(.7, 1.05, rr))
    return np.clip(a * C('#eef0ff'), 0, 1)


# ---------------------------------------------------------------- sheets
def pack(name, cells, W=1024, alpha=False, q=84):
    """Lays cells out in rows and records where each lies."""
    pad, G = 4, 8; used = np.zeros((1024, W // G), bool); at = {}
    for n, a in sorted(cells.items(), key=lambda kv: -kv[1].shape[0] * kv[1].shape[1]):
        h, w = a.shape[:2]; gh, gw = -(-(h + pad) // G), -(-(w + pad) // G)
        S_ = np.pad(used.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        free = (S_[gh:, gw:] - S_[:-gh, gw:] - S_[gh:, :-gw] + S_[:-gh, :-gw]) == 0
        j, i = np.argwhere(free)[0]; used[j:j + gh, i:i + gw] = True; at[n] = (int(i) * G + 2, int(j) * G + 2, w, h)
    H = int(math.ceil((max(y + h for _, y, _, h in at.values()) + pad) / 4) * 4); ch = 4 if alpha else 3
    out = np.zeros((H, W, ch), np.float32); uv = {}
    for n, (x, y, w, h) in at.items():
        a = cells[n]
        if alpha and a.shape[2] == 3: a = np.dstack([a, np.ones((h, w), np.float32)])
        if alpha:  # carry colour out under the clear texels
            m = a[..., 3] > .5
            if m.any() and not m.all():
                idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); a = np.dstack([a[..., :3][tuple(idx)], a[..., 3]])
        out[y - 2:y + h + 2, x - 2:x + w + 2] = np.pad(a, ((2, 2), (2, 2), (0, 0)), mode='edge')
        uv[n] = [round((x + 1) / W, 5), round(1 - (y + h - 1) / H, 5), round((x + w - 1) / W, 5), round(1 - (y + 1) / H, 5)]
    kb = save(out, name, q) // 1024; print(name, W, H, kb, 'kB')
    meta = json.loads(open(META).read().split('=', 1)[1].rstrip().rstrip(';')) if os.path.exists(META) else {}
    meta[name] = uv
    open(META, 'w').write('// Generated by tests/dark-city/act5/art.py: where each picture lies in its sheet.\nexport const ART = ' + json.dumps(meta, sort_keys=True) + ';\n')


SHEETS = {
    'bills': lambda: pack('bills', {'b0': bill_safe(), 'b1': bill_shift(), 'b2': bill_boxing(), 'b3': bill_missing(), 's0': stencil('NO LOITERING', 1), 's1': stencil('GOODS INWARD', 2),
                                    's2': stencil('KEEP CLEAR', 3), 'chalk': chalk()}, 1240, True),
    'shop': lambda: pack('shop', {'prices': prices(), 'tonic': tonic(), 'cert': licence_card(), 'dial': dial(), **{f'l{i}': label(i) for i in range(4)}}, 1120),
    'sign': lambda: pack('sign', {'barber': barber_sign()}, 1288, True),
    'cab': lambda: pack('cab', {'beach': souvenir(), 'ticket': ticket(), 'ticket2': ticket(72, 'RIFA', '250'), 'note': note(), 'licence': hack(), 'meter': meter()}, 1320),
}

if __name__ == '__main__':
    for n in sys.argv[1:] or SHEETS: SHEETS[n]()
