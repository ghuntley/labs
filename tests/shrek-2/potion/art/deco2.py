"""Second decoration atlas: workshop signs, notices, feathers, straw and other small painted things.
Output: assets/potion/tex/deco2.webp and deco2.json."""
import json, math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from texlib import *
from deco import Pic, C, sh, mix, SS, POT, bottle, sign, label

N = 2048


def board(t, w=256, h=96, bg='#6a4a2e', fg='#e8d8b0', seed=1, kind='serif', size=.5):
    p = Pic(w, h, bg, seed); r = p.r
    for i in range(3): p.rect(0, i / 3, 1, (i + 1) / 3, sh(bg, r.uniform(.88, 1.1)))
    for i in range(40):
        y = r.random(); x = r.uniform(-.2, .8); p.line([(x, y), (x + r.uniform(.2, .6), y + r.uniform(-.02, .02))], sh(bg, r.uniform(.7, 1.2)), 1.2)
    for i in (1, 2): p.line([(0, i / 3), (1, i / 3)], sh(bg, .5), 2)
    p.rect(.03, .08, .97, .92, None, sh(fg, .8), 2)
    p.text(t, .5, .52, size, fg, kind, .86)
    for x in (.06, .94):
        for y in (.16, .84): p.ell(x, y, .012, None, '#2a2420')
    return p.grain(.18, 8, seed).vignette(.3)


def neon(t, w=512, h=128, c='#ff60d8'):
    p = Pic(w, h, '#1c0c1c', 3)
    g = Pic(w, h, '#000000', 3); g.text(t, .5, .52, .5, c, 'serif', .84); g.blur(7)
    a = np.asarray(p.im, np.float32) / 255; b = np.asarray(g.im, np.float32) / 255
    a[..., :3] = np.clip(a[..., :3] + b[..., :3] * 1.3, 0, 1); p.im = img(a); p.d = ImageDraw.Draw(p.im, 'RGBA')
    p.rect(.03, .1, .97, .9, None, sh(c, .7), 3)
    p.text(t, .5, .52, .5, mix(c, '#ffffff', .55), 'serif', .84)
    return p


def notices(seed, w=384, h=256):
    p = Pic(w, h, '#7a5a3a', seed); r = p.r; p.grain(.2, 16, seed)
    for i in range(16):
        x, y = r.uniform(.02, .82), r.uniform(.03, .62); pw, ph = r.uniform(.1, .17), r.uniform(.2, .36)
        c = r.choice(['#e8dcc0', '#e0d0b0', '#d8c8e0', '#e8d8a0', '#c8d8d0', '#e8c8c0'])
        p.rect(x + .008, y + .012, x + pw + .008, y + ph + .012, '#4a3420'); p.rect(x, y, x + pw, y + ph, c)
        p.rect(x + .015, y + .03, x + pw - .015, y + .07, r.choice(['#8a2a2a', '#3a4a7a', '#6a3a7a', '#3a6a3a']))
        p.scribble(x + .015, y + .1, x + pw - .015, y + ph - .03, 5, '#5a4a3a', 1)
        p.ell(x + pw / 2, y + .015, .007, None, '#c02020')
    p.rect(0, 0, 1, 1, None, '#4a3020', 10)
    return p.grain(.1, 8, seed)


def punch():
    """Time-card rack."""
    p = Pic(192, 320, '#5a3c26', 4); r = p.r
    for j in range(8):
        for i in range(3):
            x, y = .06 + i * .31, .04 + j * .12
            if r.random() < .8: p.rect(x + .03, y, x + .23, y + .08, r.choice(['#e8dcc0', '#e0c8a0', '#d8d0c0'])); p.rect(x + .05, y + .015, x + .18, y + .03, '#8a3a3a')
            p.rect(x, y + .05, x + .26, y + .1, '#7a5636', '#3a2616', 2)
    return p.grain(.15, 8, 4)


def feather():
    p = Pic(64, 160, None, 5)
    pts = [(.5 + .42 * math.sin(math.pi * u) ** .7 * s, .05 + .8 * u) for s, rr in ((1, range(21)), (-1, range(20, -1, -1))) for u in [i / 20 for i in rr]]
    p.poly(pts, '#f4f2ee')
    for i in range(18):
        y = .15 + i * .04
        for s in (-1, 1): p.line([(.5, y + .06), (.5 + s * .3 * math.sin(math.pi * (y - .05) / .8), y)], '#cfcac4', 1)
    p.line([(.5, .08), (.5, .98)], '#b8b0a8', 2.5)
    return p


def feathers():
    p = Pic(256, 256, None, 6); r = p.r
    for i in range(16):
        a = r.uniform(0, 6.28); d = r.uniform(0, .36); x, y = .5 + math.cos(a) * d, .5 + math.sin(a) * d
        L = r.uniform(.07, .13); ang = r.uniform(0, 6.28); c = sh('#f2f0ec', r.uniform(.8, 1))
        p.leaf(x, y, L, ang, c, .22); p.line([(x, y), (x + math.cos(ang) * L, y + math.sin(ang) * L)], sh(c, .75), 1)
    return p


def strawbits(seed=7, c='#c8a860'):
    p = Pic(256, 256, None, seed); r = p.r
    for i in range(170):
        a = r.uniform(0, 6.28); d = .42 * math.sqrt(r.random()) * (.6 + .4 * r.random()); x, y = .5 + math.cos(a) * d, .5 + math.sin(a) * d
        L = r.uniform(.04, .12); ang = r.uniform(0, 6.28)
        p.line([(x, y), (x + math.cos(ang) * L, y + math.sin(ang) * L)], sh(c, r.uniform(.6, 1.15)), r.uniform(1.5, 3))
    return p


def fringe(seed=8, c='#c8a860'):
    """Straw hanging from the top edge."""
    p = Pic(512, 128, None, seed); r = p.r
    p.rect(0, 0, 1, .12, sh(c, .8))
    for i in range(420):
        x = r.random(); L = r.uniform(.25, .98) * (.6 + .4 * math.sin(x * 20) ** 2 + .2); L = min(L, .98)
        p.line([(x, 0), (x + r.uniform(-.03, .03), L)], sh(c, r.uniform(.55, 1.15)), r.uniform(1.5, 3.5))
    return p


def dial():
    p = Pic(160, 160, None, 2); p.ell(.5, .5, .5, None, '#8a6a30'); p.ell(.5, .5, .44, None, '#e8dcc0')
    p.d.pieslice([.1 * p.w, .1 * p.h, .9 * p.w, .9 * p.h], 320, 400, fill=C('#b03028')); p.d.pieslice([.1 * p.w, .1 * p.h, .9 * p.w, .9 * p.h], 200, 280, fill=C('#508a50'))
    p.ell(.5, .5, .32, None, '#e8dcc0')
    for i in range(13):
        a = math.radians(140 + i * 21.6); p.line([(.5 + .3 * math.cos(a), .5 + .3 * math.sin(a)), (.5 + .4 * math.cos(a), .5 + .4 * math.sin(a))], '#201810', 3 if i % 3 == 0 else 1.5)
    p.star(.5, .68, .06, '#8a6a30'); p.line([(.45, .55), (.74, .28)], '#201810', 4); p.ell(.5, .5, .05, None, '#8a6a30')
    return p.grain(.1)


def counter():
    p = Pic(256, 192, '#d8c8a0', 9); p.rect(.03, .04, .97, .96, None, '#6a2020', 5)
    p.text('DAYS WITHOUT\nA MISHAP', .5, .24, .14, '#6a2020', 'serif', .85)
    p.rect(.32, .44, .68, .9, '#2a2018'); p.text('0', .5, .67, .42, '#f0e8d0', 'serif')
    return p.grain(.12, 6, 9)


def vatno(n):
    p = Pic(128, 128, None, n); p.ell(.5, .5, .49, None, '#3a2a1c'); p.ell(.5, .5, .42, None, None, '#d8c098', 3)
    p.text(str(n), .5, .52, .55, '#e0cca8', 'serif'); return p.grain(.2, 6, n)


def staffboard():
    p = Pic(256, 320, '#b8a0c8', 3); r = p.r; p.rect(.03, .025, .97, .975, None, '#e0c060', 6)
    p.rect(.08, .06, .92, .16, '#e0c060'); p.text('Worker of the Month', .5, .11, .06, '#4a2a5a', 'italic', .8)
    def face(x, y, w, h):
        p.rect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, '#6a4a7a', '#e0c060', 2)
        p.ell(x, y + h * .42, w * .4, h * .2, '#e8e8e8'); p.ell(x, y - h * .02, w * .26, h * .3, '#f0f0ec')
        p.rect(x - w * .16, y - h * .1, x + w * .16, y + h * .02, r.choice(['#60c080', '#6090c0', '#c0a060'])); p.ell(x, y + h * .14, w * .08, None, '#707070')
    face(.5, .33, .36, .28)
    for j in range(3):
        for i in range(5): face(.16 + i * .17, .58 + j * .14, .13, .11)
    return p.grain(.08)


def warning(t, seed=1, bg='#d0a040'):
    p = Pic(192, 192, bg, seed); p.rect(.04, .04, .96, .96, None, '#2a2018', 5)
    p.text(t, .5, .3, .17, '#2a2018', 'serif', .84)
    p.ell(.5, .7, .13, .13, '#2a2018'); p.ell(.45, .67, .035, None, bg); p.ell(.55, .67, .035, None, bg); p.rect(.47, .78, .53, .88, '#2a2018')
    return p.grain(.18, 6, seed).vignette(.3)


def grate():
    p = Pic(128, 128, None, 1); p.rect(0, 0, 1, 1, None, '#3a3836', 12)
    for i in range(1, 8): p.rect(i / 8 - .03, 0, i / 8 + .03, 1, '#4a4642')
    p.rect(0, .47, 1, .53, '#4a4642'); return p.grain(.2)


def chainlink():
    p = Pic(32, 256, None, 1)
    for i in range(8):
        y = i / 8
        if i % 2: p.rect(.38, y - .01, .62, y + .135, '#5a5652')
        else: p.ell(.5, y + .0625, .42, .075, None, '#6a6662', 5)
    return p


def herbs(seed):
    """A hanging bunch of dried herbs."""
    p = Pic(128, 256, None, seed); r = p.r; pal = [['#6a7a3a', '#8a8a4a', '#5a6a30'], ['#8a6aa0', '#7a8a5a', '#a080b0'], ['#a04a2a', '#c07a30', '#7a6a30']][seed % 3]
    for i in range(26):
        x1 = .5 + r.uniform(-.4, .4); y1 = r.uniform(.6, .97); c = r.choice(pal)
        p.line([(.5 + r.uniform(-.04, .04), .02), (.5 + (x1 - .5) * .5, y1 * .5), (x1, y1)], '#6a5a3a', 2)
        for k in range(7):
            u = r.uniform(.35, 1); x = .5 + (x1 - .5) * u; y = y1 * u
            if seed % 3 == 1: p.ell(x, y, .03, None, sh(c, r.uniform(.8, 1.2)))
            elif seed % 3 == 2 and k < 2: p.ell(x, y, .06, .05, sh(c, r.uniform(.8, 1.2)))
            else: p.leaf(x, y, .14, math.pi / 2 + r.uniform(-.9, .9), sh(c, r.uniform(.75, 1.2)), .3)
    p.rect(.42, .12, .58, .18, '#a08860'); return p


def jars(seed, bg='#241a10'):
    """A shelf of ingredient jars and crocks."""
    p = Pic(512, 128, bg, seed); r = p.r; x = .01
    pal = ['#8a6a4a', '#6a7a5a', '#7a5a6a', '#a08a60', '#5a6a7a', '#9a5a3a', '#b0a890']
    while x < .95:
        w = r.uniform(.04, .08); h = r.uniform(.45, .9); c = r.choice(pal); k = r.random()
        if k < .3: bottle(p, x + w / 2, 1, w, h * .95, sh(r.choice(POT), .75), r.randint(0, 3))
        elif k < .65:
            for i in range(8): p.rect(x + w * i / 8, 1 - h, x + w * (i + 1) / 8 + .001, 1, sh(c, .55 + .6 * math.sin((i + .5) / 8 * math.pi)))
            p.rect(x - .003, 1 - h, x + w + .003, 1 - h + .1, '#c8b898' if r.random() < .5 else '#5a4028'); p.rect(x + w * .2, 1 - h * .6, x + w * .8, 1 - h * .3, '#d8ccb0')
        else:
            for i in range(r.randint(1, 3)): p.rect(x, 1 - (i + 1) * .28, x + w * 1.3, 1 - i * .28 - .01, sh('#8a6a48', r.uniform(.7, 1.1)), '#4a3420', 2)
            w *= 1.3
        x += w + r.uniform(.003, .02)
    return p.grain(.12, 16, seed)


def glassrow(seed):
    """Bottles on transparency, for distant shelves."""
    p = Pic(512, 128, None, seed); r = p.r; x = .03
    while x < .97:
        w = r.uniform(.03, .055); bottle(p, x, .995, w, r.uniform(.45, .85), sh(r.choice(POT), r.uniform(.6, 1)), r.randint(0, 3)); x += w + r.uniform(.004, .025)
    return p


def spill(seed=1):
    p = Pic(256, 256, None, seed); r = p.r; ph = [r.random() * 6 for _ in range(4)]
    P = [(.5 + R * math.cos(a), .5 + R * math.sin(a)) for a in np.linspace(0, 6.283, 80) for R in [.3 + .06 * math.sin(3 * a + ph[0]) + .04 * math.sin(7 * a + ph[1]) + .03 * math.sin(13 * a + ph[2])]]
    p.poly(P, '#ffffff')
    for i in range(14):
        a = r.uniform(0, 6.28); d = r.uniform(.36, .46); p.ell(.5 + math.cos(a) * d, .5 + math.sin(a) * d, r.uniform(.008, .03), None, '#ffffff')
    return p.grain(.25, 6, seed)


def drips(seed=2):
    p = Pic(256, 256, None, seed); r = p.r
    p.poly([(0, 0), (1, 0)] + [(1 - i / 30, .12 + .06 * math.sin(i * 1.3) + r.uniform(0, .05)) for i in range(31)], '#ffffff')
    for i in range(16):
        x = r.uniform(.04, .96); L = r.uniform(.25, .95); w = r.uniform(.012, .03)
        p.rect(x - w, 0, x + w, L, '#ffffff'); p.ell(x, L, w * 1.4, None, '#ffffff')
    return p.grain(.25, 6, seed)


def stripes():
    p = Pic(256, 64, '#c89a30', 1)
    for i in range(-1, 9): x = i / 8; p.poly([(x, 1), (x + .0625, 1), (x + .1875, 0), (x + .125, 0)], '#2a2420')
    return p.grain(.25, 8, 1)


def stencil2(t, seed):
    p = Pic(192, 96, None, seed); p.text(t, .5, .5, .4, '#2e2016', 'serif', .92); return p


class Raw:
    """Wraps a finished image for pack_atlas."""
    def __init__(s, c): s.im = img(c).convert('RGBA'); s.w, s.h = s.im.width * SS, s.im.height * SS; s.raw = True


def quarries(seed=3, lit=False):
    """Diamond-leaded cottage glazing, each quarry a slightly different tone."""
    p = Pic(128, 192, '#1c1814', seed); r = p.r; w, h = 1 / 5, 1 / 5
    for j in range(-1, 12):
        for i in range(-1, 7):
            x, y = i * w + (j % 2) * w / 2, j * h / 2
            c = mix('#e8a860', '#ffe0a0', r.random()) if lit else mix('#2a3036', '#5a6670', r.random() ** 2)
            if not lit: c = mix(c, '#8a98a8', max(0, .5 - y) * .8)
            g = .9; p.poly([(x, y - h / 2 * g), (x + w / 2 * g, y), (x, y + h / 2 * g), (x - w / 2 * g, y)], c)
    return p.grain(.15, 6, seed)


def form(seed, c='#a8b8c8'):
    """A printed form with ruled boxes."""
    p = Pic(128, 160, c, seed); r = p.r; ink = '#3a4458'
    p.rect(.08, .06, .6, .11, ink); p.star(.85, .09, .06, ink)
    y = .17
    while y < .9:
        hh = r.uniform(.05, .14); x = .08
        while x < .9:
            w = min(.92 - x, r.uniform(.2, .6)); p.rect(x, y, x + w, y + hh, None, ink, 1); p.rect(x + .02, y + .012, x + w * .5, y + .022, ink)
            if r.random() < .6: p.scribble(x + .03, y + .03, x + w - .03, y + hh - .01, 1, '#2a2a40', 1)
            x += w
        y += hh + .02
    return p.grain(.06, 6, seed)


def ledger():
    p = Pic(256, 176, '#e6dcc4', 5)
    for s in (0, .5):
        for i in range(16): p.line([(s + .04, .12 + i * .052), (s + .46, .12 + i * .052)], '#9aa8b8', 1)
        for x in (.12, .34, .4): p.line([(s + x, .08), (s + x, .95)], '#c08080', 1)
        p.scribble(s + .05, .1, s + .44, .9 if s == 0 else .5, 15 if s == 0 else 8, '#3a3040', 1)
    a = np.asarray(p.im, np.float32) / 255; x = np.linspace(-1, 1, p.w)[None, :, None]
    a[..., :3] *= 1 - .35 * np.exp(-(x / .06) ** 2); p.im = img(a); p.d = ImageDraw.Draw(p.im, 'RGBA')
    return p.grain(.06, 6, 5)


def mag2(seed, c, t, art):
    from paintings import old
    p = Pic(128, 168, c, seed); a = img(old(art, p.w, int(p.h * .78), lift=1.3, sat=1.2)).convert('RGBA'); p.im.paste(a, (0, int(p.h * .22))); p.d = ImageDraw.Draw(p.im, 'RGBA')
    p.text(t, .5, .12, .15, '#fff8e8', 'serif', .9)
    for i in range(3): p.rect(.07, .62 + i * .1, .07 + p.r.uniform(.3, .5), .66 + i * .1, '#fff8e8')
    return p.grain(.05, 6, seed)


def plaque(t, w=256, h=64):
    p = Pic(w, h, '#e8dcc0', 2); p.rect(.02, .08, .98, .92, None, '#8a6a30', 3); p.text(t, .5, .53, .5, '#3a2a20', 'serif', .88); return p.grain(.08)


def items():
    from paintings import gallery
    return {
        'neonroom': neon('POTION ROOM'), 'janitor': board('Janitor', 192, 64, '#c8b088', '#3a2a1c', 2),
        'notices0': notices(1), 'notices1': notices(2), 'punch': punch(), 'feather': feather(), 'feathers': feathers(),
        'strawbits': strawbits(), 'fringe': fringe(), 'dial': dial(), 'counter': counter(),
        'vat3': vatno(3), 'vat5': vatno(5), 'vat7': vatno(7), 'vat9': vatno(9), 'staffboard': staffboard(),
        'warn0': warning('MASKS\nREQUIRED', 1), 'warn1': warning('MIND THE\nGEARS', 2, '#c8b898'), 'warn2': warning('DO NOT\nTASTE', 3, '#c88a50'),
        'grate': grate(), 'chainlink': chainlink(), 'herbs0': herbs(0), 'herbs1': herbs(1), 'herbs2': herbs(2),
        'jars0': jars(1), 'jars1': jars(2), 'glassrow0': glassrow(3), 'glassrow1': glassrow(4),
        'spill0': spill(1), 'spill1': spill(5), 'drips': drips(), 'stripes': stripes(),
        'st0': stencil2('EYE OF\nNEWT', 1), 'st1': stencil2('PIXIE\nDUST', 2), 'st2': stencil2('THIS WAY\nUP', 3),
        'bottling': board('Bottling', 256, 80, seed=4, kind='italic'), 'brewing': board('Brewing', 256, 80, seed=5, kind='italic'),
        'stores': board('Stores', 192, 64, seed=6, kind='italic'),
        'quarry': quarries(), 'quarrylit': quarries(4, True), 'form0': form(1), 'form1': form(2, '#e4dcc8'), 'form2': form(3, '#d8c0c8'), 'ledger': ledger(),
        'gloss0': mag2(1, '#b0507a', 'WANDS', 120286), 'gloss1': mag2(2, '#4a6aa0', 'ROYAL', 150038), 'gloss2': mag2(3, '#5a8a60', 'CHARM', 115067),
        'nameplate': plaque('RECEPTION'), 'motm': plaque('Employee of the Month', 256, 56),
        **{k: Raw(v) for k, v in gallery().items()},
    }


def pack_atlas(items, name):
    ims = {k: v.im if getattr(v, 'raw', False) else v.im.resize((v.w // SS, v.h // SS), Image.LANCZOS) for k, v in items.items()}
    A = Image.new('RGBA', (N, N), (0, 0, 0, 0)); table = {}; pad = 4; G = 8; used = np.zeros((N // G, N // G), bool)
    # Pieces keep their place from one build to the next, so models already built stay valid.
    path = os.path.join(HERE, name + '.json'); old = json.load(open(path)) if os.path.exists(path) else {}
    place = {}
    cellsz = lambda im: (-(-(im.width + 2 * pad) // G), -(-(im.height + 2 * pad) // G))
    for k, (u0, v0, u1, v1) in old.items():
        if k not in ims: continue
        im = ims[k]
        if abs((u1 - u0) * N + 1 - im.width) > 1 or abs((v1 - v0) * N + 1 - im.height) > 1: continue
        x, y = round((u0 * N - .5 - pad) / G), round(((1 - v1) * N - .5 - pad) / G); w, h = cellsz(im)
        used[y:y + h, x:x + w] = True; place[k] = (x * G, y * G)
    for k in sorted(ims, key=lambda k: (-ims[k].height * ims[k].width, k)):
        if k in place: continue
        w, h = cellsz(ims[k]); S = np.pad(used.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        tot = S[h:, w:] - S[:-h, w:] - S[h:, :-w] + S[:-h, :-w]
        free = np.argwhere(tot == 0); assert len(free), 'atlas full at ' + k
        y, x = free[0]; used[y:y + h, x:x + w] = True; place[k] = (int(x) * G, int(y) * G)
    for k in ims:
        im = ims[k]; x, y = place[k]
        a = np.asarray(im); A.paste(Image.fromarray(np.pad(a, ((pad, pad), (pad, pad), (0, 0)), mode='edge')), (x, int(y)))
        u0, v0 = x + pad, int(y) + pad
        table[k] = [round((u0 + .5) / N, 5), round(1 - (v0 + im.height - .5) / N, 5), round((u0 + im.width - .5) / N, 5), round(1 - (v0 + .5) / N, 5)]
    print(name, 'fill', round(sum(i.width * i.height for i in ims.values()) / N / N, 2))
    a = np.asarray(A).copy(); m = a[..., 3] < 128
    idx = ndimage.distance_transform_edt(m, return_distances=False, return_indices=True); a[..., :3] = a[..., :3][idx[0], idx[1]]
    print(name, save(Image.fromarray(a), 'tex/' + name, 82) // 1024, 'KB')
    json.dump(table, open(os.path.join(HERE, name + '.json'), 'w'))
    bg = Image.new('RGBA', (N, N), (90, 110, 130, 255)); bg.alpha_composite(A); bg.convert('RGB').save(f'/tmp/{name}.jpg', quality=85)


if __name__ == '__main__': pack_atlas(items(), 'deco2')
