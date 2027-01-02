"""Labels, screens, printed paper, cards and table layouts for items and shared models. All names are invented.
python3 build_atlas.py"""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from atlas import Atlas, noise, img

A = Atlas('labels', 2048, 2048)
W = (255, 255, 255, 255); K = (20, 20, 22, 255); RED = (190, 30, 36, 255); GOLD = (214, 176, 90, 255); PAPER = (238, 234, 224, 255)


def cell(key, w, h, bg=(0, 0, 0, 0)): return A.cell(key, w, h, bg if len(bg) == 4 else (*bg, 255))


def suit(p, x, y, r, s, col):
    """Card suit centred at x, y with radius r (fraction of height)."""
    k = p.h / p.w; P = lambda a, b: (x + a * r * k, y + b * r)
    C = lambda a, b, q: p.circ(x + a * r * k, y + b * r, q * r, col)
    if s == 'd': p.poly([P(0, -1), P(.72, 0), P(0, 1), P(-.72, 0)], col)
    elif s == 'h': C(-.45, -.35, .5); C(.45, -.35, .5); p.poly([P(-.93, -.2), P(.93, -.2), P(0, 1)], col)
    elif s == 's': C(-.45, .15, .5); C(.45, .15, .5); p.poly([P(-.93, 0), P(.93, 0), P(0, -1.05)], col); p.poly([P(0, .2), P(.35, 1), P(-.35, 1)], col)
    else: C(0, -.5, .42); C(-.5, .15, .42); C(.5, .15, .42); p.poly([P(0, 0), P(.35, 1), P(-.35, 1)], col)


def scribble(p, x0, y0, x1, n, gap, col, th=3, amp=.012):
    for i in range(n):
        e = x1 - (x1 - x0) * p.r.random() * .35; pts = []; x = x0; y = y0 + i * gap
        while x < e:
            pts.append((x, y + p.r.uniform(-amp, amp))); x += .012 + p.r.random() * .01
            if p.r.random() < .06:
                if len(pts) > 1: p.line(pts, col, th)
                pts = []; x += .03
        if len(pts) > 1: p.line(pts, col, th)


def barcode(p, x0, y0, x1, y1, col=K):
    x = x0
    while x < x1:
        w = (x1 - x0) * p.r.choice([.01, .015, .03]); p.rect(x, y0, min(x1, x + w), y1, col); x += w + (x1 - x0) * p.r.choice([.012, .02])


# ---------------------------------------------------------------- screens
@cell('phone', 128, 224, (10, 14, 24))
def _(p):
    p.grad((30, 60, 110, 255), (120, 50, 90, 255)); p.rect(0, 0, 1, .07, (10, 12, 18)); p.rect(.78, .02, .93, .05, (200, 220, 200))
    p.text(.5, .22, '11:42', .13, W, 'sans'); p.text(.5, .33, 'Saturday', .05, (220, 220, 230), 'sans')
    cols = [(80, 190, 90), (70, 130, 230), (240, 160, 50), (220, 70, 70), (150, 100, 220), (60, 190, 200)]
    for i in range(12):
        x, y = .08 + (i % 4) * .225, .45 + (i // 4) * .14; p.rect(x, y, x + .16, y + .09, cols[(i * 5) % 6], r=.2); p.circ(x + .08, y + .045, .02, (255, 255, 255, 200))
    p.rect(0, .87, 1, 1, (255, 255, 255, 60))
    for i in range(4): p.rect(.08 + i * .225, .89, .24 + i * .225, .98, cols[i], r=.2)


@cell('pager', 128, 64, (140, 160, 110))
def _(p):
    p.text(.5, .38, '555-0142', .3, (30, 40, 25), 'mono'); p.text(.5, .75, 'CALL HOME', .2, (30, 40, 25), 'mono')


@cell('lcd', 192, 128, (20, 30, 40))
def _(p):
    p.grad((90, 140, 200, 255), (230, 180, 120, 255)); p.poly([(0, .7), (.3, .5), (.5, .62), (.75, .45), (1, .65), (1, 1), (0, 1)], (120, 80, 60))
    for x in (.35, .5, .65): p.circ(x, .55, .07, (60, 40, 35)); p.rect(x - .06, .62, x + .06, 1, (50, 50, 70), r=.2)
    p.rect(.04, .05, .16, .12, outline=W, width=3); p.text(.85, .9, '042', .1, W, 'mono')


# ---------------------------------------------------------------- money and paper
def bill(p, tint=(150, 170, 140)):
    p.rect(0, 0, 1, 1, (214, 216, 196)); p.rect(.03, .06, .97, .94, outline=(70, 95, 70), width=8); p.rect(.06, .12, .94, .88, tint)
    p.ell(.38, .14, .62, .86, (220, 222, 205), (70, 95, 70), 5); p.ell(.455, .26, .545, .56, (110, 125, 105)); p.ell(.42, .55, .58, .95, (100, 115, 98))
    p.rect(.36, .87, .64, .95, (214, 216, 196)); p.rect(.36, .86, .64, .9, (70, 95, 70))
    for x, y in ((.15, .27), (.85, .27), (.15, .73), (.85, .73)): p.text(x, y, '100', .2, (50, 75, 55), 'serifb')
    p.circ(.72, .5, .1, (60, 120, 80)); p.circ(.28, .5, .1, (60, 60, 60)); p.text(.5, .1, 'RESERVE NOTE', .07, (50, 70, 50), 'serifb')
    p.grain(.08)


A.add('bill', 256, 112, bill, (214, 216, 196, 255))


@cell('billband', 256, 112, (214, 216, 196))
def _(p):
    bill(p); p.rect(.4, 0, .6, 1, (222, 170, 60)); p.rect(.4, 0, .6, 1, outline=(150, 100, 30), width=4); p.text(.5, .5, '$10K', .16, (90, 50, 10), 'bold', fit=.18)


@cell('keycard', 192, 120, (30, 50, 90))
def _(p):
    p.grad((40, 70, 120, 255), (15, 25, 50, 255)); p.rect(.1, .35, .26, .55, GOLD, r=.1); p.line([(.1, .45), (.26, .45)], (150, 120, 60), 3)
    p.text(.7, .18, 'PLATINUM', .12, (220, 225, 235), 'bold', fit=.45); p.text(.5, .7, '4021  7730  1188  0420', .13, (230, 230, 235), 'mono', fit=.85)
    p.star(.84, .42, .1, fill=GOLD); p.rect(.1, .84, .5, .89, (180, 185, 195))


@cell('envelope', 256, 128, (214, 180, 120))
def _(p):
    p.line([(0, 0), (.5, .45), (1, 0)], (170, 135, 80), 5); p.circ(.5, .45, .06, (150, 110, 60)); scribble(p, .3, .68, .72, 2, .13, (40, 40, 110), 5, .02); p.grain(.08)


@cell('receipt', 96, 256, (244, 242, 236))
def _(p):
    p.text(.5, .07, 'THE PALACE', .05, K, 'bold', fit=.85); p.text(.5, .13, 'DINNER', .04, K, 'mono')
    for i in range(12): y = .2 + i * .045; p.rect(.1, y, .1 + p.r.uniform(.3, .5), y + .012, (70, 70, 70)); p.rect(.72, y, .9, y + .012, (70, 70, 70))
    p.rect(.1, .76, .9, .765, K); p.text(.5, .82, '$800.00', .06, K, 'mono', fit=.85); barcode(p, .15, .89, .85, .96)


@cell('ticket', 192, 96, (232, 196, 90))
def _(p):
    p.rect(.03, .06, .97, .94, outline=(120, 60, 20), width=5); p.text(.4, .3, 'TICKET', .26, (120, 40, 20), 'bold', fit=.6)
    p.text(.4, .66, 'No. 0515', .26, (60, 30, 20), 'mono', fit=.6)
    for i in range(8): p.rect(.76, .08 + i * .11, .775, .14 + i * .11, (120, 60, 20))
    p.star(.87, .5, .14, fill=(150, 50, 20))


@cell('paper', 192, 256, PAPER)
def _(p):
    p.text(.5, .1, 'AGREEMENT', .06, K, 'serifb', fit=.6); p.lines(.12, .18, .88, 16, .036, (90, 90, 95), .012, .25)
    scribble(p, .5, .86, .85, 1, 0, (30, 40, 120), 4, .02); p.rect(.48, .9, .88, .905, K); p.circ(.25, .86, .06, None, (170, 40, 40), 5)


@cell('form', 192, 256, (236, 236, 230))
def _(p):
    p.rect(0, 0, 1, .12, (40, 60, 100)); p.text(.5, .065, 'INCIDENT REPORT', .05, W, 'bold', fit=.8)
    for i in range(9):
        y = .17 + i * .085; p.rect(.08, y, .92, y + .065, outline=(120, 120, 130), width=3); p.rect(.1, y + .01, .3, y + .02, (120, 120, 130))
        scribble(p, .12, y + .045, .8, 1, 0, (30, 40, 110), 3, .008)


@cell('book', 160, 224, (30, 70, 60))
def _(p):
    p.rect(.06, .05, .94, .95, outline=GOLD, width=6); p.rect(.1, .08, .9, .92, outline=GOLD, width=2)
    p.text(.5, .26, 'THE', .07, GOLD, 'serifb', fit=.7); p.text(.5, .37, 'COMPANION', .1, GOLD, 'serifb', fit=.74)
    p.circ(.5, .6, .1, None, GOLD, 6); p.star(.5, .6, .07, 8, .5, GOLD); p.text(.5, .82, 'REVISED EDITION', .045, GOLD, 'serif', fit=.7); p.grain(.1)


@cell('notepad', 160, 224, (244, 232, 160))
def _(p):
    for i in range(14): p.rect(0, .14 + i * .06, 1, .145 + i * .06, (130, 160, 200))
    p.rect(.14, 0, .15, 1, (210, 110, 110)); scribble(p, .2, .185, .9, 8, .06, (40, 40, 60), 4, .012)


@cell('calendar', 192, 256, (246, 244, 240))
def _(p):
    p.rect(0, 0, 1, .4, (90, 150, 210)); p.grad((70, 130, 200, 255), (240, 190, 130, 255)); p.rect(0, .42, 1, 1, (246, 244, 240))
    p.poly([(0, .42), (.25, .22), (.4, .32), (.65, .15), (1, .36), (1, .42)], (150, 90, 60)); p.circ(.8, .12, .04, (255, 240, 200))
    p.text(.5, .48, 'JUNE', .06, (150, 30, 30), 'serifb')
    for i in range(5):
        for j in range(7):
            x, y = .06 + j * .126, .54 + i * .085; p.rect(x, y, x + .126, y + .085, outline=(160, 160, 160), width=2); p.text(x + .04, y + .025, str(i * 7 + j + 1) if i * 7 + j < 30 else '', .025, K, 'sans')
    p.circ(.06 + 6.5 * .126, .54 + 1.5 * .085, .045, None, RED, 6)


@cell('map', 256, 192, (232, 222, 196))
def _(p):
    p.poly([(0, 0), (.3, 0), (.2, .5), (.35, 1), (0, 1)], (150, 190, 215)); p.poly([(.5, .1), (.8, .05), (.9, .4), (.6, .45)], (190, 205, 160))
    for pts, c in (([(.3, .9), (.45, .6), (.6, .5), (.85, .25)], (200, 60, 50)), ([(.25, .3), (.5, .35), (.6, .5), (.95, .7)], (220, 150, 50)), ([(.6, .5), (.7, .95)], (120, 120, 120))): p.line(pts, c, 8)
    for x, y, t in ((.36, .88, 'COAST'), (.82, .2, 'DESERT'), (.62, .56, 'MIDWAY')): p.circ(x, y, .025, K); p.text(x, y + .07, t, .06, K, 'bold')
    for x in (.33, .66): p.rect(x, 0, x + .006, 1, (190, 180, 155))
    p.rect(0, .5, 1, .506, (190, 180, 155)); p.grain(.08)


def photo(p, seed=0):
    r = random.Random(seed)
    skies = [((40, 20, 70), (200, 80, 90)), ((20, 40, 90), (230, 150, 70)), ((60, 20, 30), (220, 120, 60))]
    a, b = skies[seed % 3]; p.grad((*a, 255), (*b, 255))
    for _ in range(18): p.circ(r.random(), r.random() * .6, r.uniform(.02, .07), (r.randrange(180, 255), r.randrange(100, 230), r.randrange(60, 200), 255))
    im = p.im.filter(ImageFilter.GaussianBlur(p.h * .02)); p.im.paste(im)
    for i, x in enumerate((.22, .42, .6, .8)):
        y = .5 + r.uniform(-.05, .08); c = r.choice([(40, 50, 80), (200, 200, 190), (120, 40, 40), (60, 60, 60)])
        p.ell(x - .12, y + .12, x + .12, y + .8, c); p.circ(x, y, .12, (225, 175, 140)); p.ell(x - .08, y - .15, x + .08, y - .03, (70, 50, 35))
        p.rect(x - .05, y - .02, x - .01, y + .02, K); p.rect(x + .01, y - .02, x + .05, y + .02, K)
    p.im.paste(p.im.filter(ImageFilter.GaussianBlur(p.h * .012))); p.text(.85, .92, "06 05 '09", .07, (255, 150, 40), 'mono')


A.add('photo', 192, 128, lambda p: photo(p, 0), K); A.add('photo2', 192, 128, lambda p: photo(p, 1), K)


@cell('portrait', 160, 200, (200, 190, 170))
def _(p):
    p.grad((120, 150, 170, 255), (220, 200, 170, 255))
    p.ell(.1, .6, .55, 1.3, (40, 40, 50)); p.circ(.33, .45, .13, (220, 170, 135)); p.ell(.18, .3, .48, .42, (80, 60, 40))
    p.ell(.45, .62, .92, 1.3, (245, 240, 235)); p.circ(.68, .48, .12, (230, 180, 150)); p.ell(.5, .33, .86, .46, (150, 100, 50))
    p.im.paste(p.im.filter(ImageFilter.GaussianBlur(3)))


# ---------------------------------------------------------------- cards, chips, dice
def card(rank, s):
    def f(p):
        col = RED if s in 'hd' else K
        p.rect(0, 0, 1, 1, (248, 246, 240)); p.text(.14, .1, rank, .12, col, 'bold', fit=.22); suit(p, .14, .22, .045, s, col)
        p.text(.86, .9, rank, .12, col, 'bold', fit=.22); suit(p, .86, .78, .045, s, col)
        if rank == 'A': suit(p, .5, .5, .16, s, col)
        elif rank in 'KQJ':
            p.rect(.25, .2, .75, .8, (240, 220, 160), col, 5); p.circ(.5, .4, .08, (230, 180, 140)); p.poly([(.4, .34), (.42, .25), (.5, .31), (.58, .25), (.6, .34)], (220, 170, 40)); p.poly([(.3, .78), (.35, .52), (.65, .52), (.7, .78)], col); suit(p, .5, .66, .05, s, W)
        else:
            n = int(rank); pos = {10: [(a, b) for a in (.36, .64) for b in (.22, .4, .6, .78)] + [(.5, .31), (.5, .69)], 7: [(.36, .25), (.64, .25), (.5, .38), (.36, .5), (.64, .5), (.36, .75), (.64, .75)], 9: [(a, b) for a in (.36, .64) for b in (.22, .4, .6, .78)] + [(.5, .5)]}[n]
            for x, y in pos: suit(p, x, y, .06, s, col)
    return f


for i, (rk, s) in enumerate((('A', 's'), ('K', 'h'), ('10', 'd'), ('Q', 'c'), ('7', 'h'), ('9', 's'), ('J', 'c'), ('A', 'h'))): A.add(f'card{i}', 96, 134, card(rk, s), W)


@cell('cardback', 96, 134, (248, 246, 240))
def _(p):
    p.rect(.07, .05, .93, .95, (150, 25, 35), r=.06)
    for i in range(-10, 20):
        p.line([(.1, i * .07), (.9, i * .07 + .4)], (220, 120, 120), 2); p.line([(.9, i * .07), (.1, i * .07 + .4)], (220, 120, 120), 2)
    p.rect(0, 0, 1, .05, (248, 246, 240)); p.rect(0, .95, 1, 1, (248, 246, 240)); p.rect(0, 0, .07, 1, (248, 246, 240)); p.rect(.93, 0, 1, 1, (248, 246, 240))
    p.circ(.5, .5, .1, (248, 246, 240)); suit(p, .5, .5, .06, 'd', (150, 25, 35))


CHIPS = [((180, 30, 35), '5'), ((30, 120, 60), '25'), ((25, 25, 28), '100'), ((110, 50, 150), '500'), ((220, 150, 30), '1K'), ((40, 80, 170), '10')]


def chip(c, v):
    def f(p):
        p.circ(.5, .5, .5, c)
        for i in range(8):
            a = i * math.pi / 4; p.poly([(.5 + r * math.cos(a + d), .5 + r * math.sin(a + d)) for r, d in ((.36, -.14), (.5, -.14), (.5, .14), (.36, .14))], (240, 238, 230))
        p.circ(.5, .5, .3, (240, 236, 225), GOLD, 5); p.text(.5, .5, v, .2, c if sum(c) < 450 else (150, 90, 10), 'bold', fit=.45)
    return f


def chipedge(c):
    def f(p):
        p.rect(0, 0, 1, 1, c)
        for i in range(8): p.rect(i / 8 - .022, 0, i / 8 + .022, 1, (240, 238, 230))
        p.rect(.978, 0, 1, 1, (240, 238, 230))
        p.rect(0, 0, 1, .12, (0, 0, 0, 255)); p.rect(0, 0, 1, .1, tuple(int(v * .6) for v in c))
    return f


for i, (c, v) in enumerate(CHIPS): A.add(f'chip{i}', 96, 96, chip(c, v), (*c, 255)); A.add(f'chipe{i}', 128, 16, chipedge(c), (*c, 255))

PIPS = {1: [(.5, .5)], 2: [(.28, .28), (.72, .72)], 3: [(.25, .25), (.5, .5), (.75, .75)], 4: [(.28, .28), (.72, .28), (.28, .72), (.72, .72)], 5: [(.25, .25), (.75, .25), (.5, .5), (.25, .75), (.75, .75)], 6: [(.3, .22), (.7, .22), (.3, .5), (.7, .5), (.3, .78), (.7, .78)]}


@cell('dice', 192, 128, (170, 15, 25))
def _(p):
    for n in range(1, 7):
        ox, oy = ((n - 1) % 3) / 3, ((n - 1) // 3) / 2
        for x, y in PIPS[n]: p.circ(ox + x / 3, oy + y / 2, .05, W)


# ---------------------------------------------------------------- food and drink labels
@cell('beer', 192, 128, (236, 226, 200))
def _(p):
    p.rect(0, 0, 1, .14, (150, 30, 30)); p.rect(0, .86, 1, 1, (150, 30, 30)); p.ell(.2, .2, .8, .8, (30, 60, 110), GOLD, 6)
    p.text(.5, .45, 'MESA', .22, (240, 220, 160), 'serifb', fit=.5); p.text(.5, .64, 'LAGER', .1, W, 'bold')


@cell('champ', 192, 128, (240, 232, 210))
def _(p):
    p.rect(.04, .06, .96, .94, outline=(180, 140, 60), width=6); p.text(.5, .38, 'Maison Doré', .2, (40, 40, 40), 'italic', fit=.8)
    p.text(.5, .62, 'BRUT RÉSERVE', .1, (160, 120, 50), 'serifb'); p.star(.5, .8, .07, fill=(180, 140, 60))


@cell('soda', 256, 128, (200, 30, 40))
def _(p):
    for o in (0, .5):
        p.poly([(o, .7), (o + .5, .45), (o + .5, .6), (o, .85)], (250, 250, 250)); p.text(o + .25, .38, 'FIZZO', .3, W, 'heavy', fit=.4)


@cell('water', 256, 64, (60, 130, 200))
def _(p):
    p.poly([(0, 1), (.2, .4), (.35, .8), (.6, .3), (.8, .8), (1, 1)], (230, 240, 250))
    for o in (.25, .75): p.text(o, .4, 'SPRING', .4, W, 'bold', fit=.3)


@cell('coffee', 256, 96, (150, 105, 70))
def _(p):
    p.grain(.12)
    for o in (.25, .75): p.circ(o, .5, .36, (60, 90, 60)); p.text(o, .5, 'BEAN', .25, W, 'bold', fit=.22)


@cell('almonds', 128, 160, (40, 70, 130))
def _(p):
    p.text(.5, .18, 'ROASTED', .1, GOLD, 'serifb', fit=.8); p.text(.5, .32, 'ALMONDS', .14, W, 'serifb', fit=.85)
    for x, y in ((.35, .6), (.6, .55), (.5, .75), (.7, .75), (.3, .8)): p.ell(x - .1, y - .1, x + .1, y + .08, (170, 110, 60), (110, 70, 35), 3)


@cell('candy', 192, 80, (230, 90, 20))
def _(p):
    p.poly([(0, .6), (1, .2), (1, .5), (0, .9)], (250, 200, 40)); p.text(.5, .5, 'CRUNCH', .5, (90, 30, 10), 'heavy', fit=.8)


@cell('gum', 128, 48, (60, 160, 110))
def _(p): p.rect(0, .7, 1, 1, (230, 240, 235)); p.text(.5, .38, 'MINTY', .5, W, 'heavy', fit=.8)


@cell('cigarband', 128, 32, (160, 25, 30))
def _(p): p.rect(0, 0, 1, .15, GOLD); p.rect(0, .85, 1, 1, GOLD); p.ell(.4, .1, .6, .9, GOLD)


@cell('steak', 256, 192, (150, 40, 40))
def _(p):
    w, h = p.w, p.h; n = np.asarray(img(noise(256, 6, 3, 5)).resize((w, h)), np.float32) / 255; f = np.asarray(img(noise(256, 40, 4, 3)).resize((w, h)), np.float32) / 255
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    base = np.array([.62, .16, .15]) * (.8 + .4 * f[..., None]); vein = np.clip(1 - np.abs(n - .5) * 22, 0, 1) * .8 + np.clip(1 - np.abs(f - .55) * 30, 0, 1) * .35
    r = np.hypot((x - .5) / .5, (y - .5) / .5); fat = np.clip((r - .86 + (n - .5) * .2) * 12, 0, 1) * (y < .75)
    m = np.clip(vein + fat, 0, 1)[..., None]; c = base * (1 - m) + np.array([.93, .85, .78]) * m
    return img(c).convert('RGBA')


@cell('pizza', 192, 192, (220, 160, 60))
def _(p):
    w, h = p.w, p.h; n = np.asarray(img(noise(256, 10, 7, 4)).resize((w, h)), np.float32) / 255
    c = np.array([.93, .72, .32]) * (.8 + .3 * n[..., None]); s = np.clip((n - .58) * 8, 0, 1)[..., None]; c = c * (1 - s) + np.array([.75, .25, .1]) * s
    b = np.clip((.4 - n) * 8, 0, 1)[..., None]; c = c * (1 - b * .5) + np.array([.6, .35, .12]) * b * .5
    return img(c).convert('RGBA')


@cell('pizzabox', 256, 256, (236, 228, 212))
def _(p):
    p.grain(.06); p.rect(.05, .05, .95, .95, outline=(180, 40, 35), width=8)
    for i in range(16):
        for j in (0, 15):
            if i % 2: p.rect(i / 16, j / 16, (i + 1) / 16, (j + 1) / 16, (40, 120, 60))
    p.circ(.5, .5, .3, (180, 40, 35)); p.text(.5, .45, 'PIZZA', .16, W, 'heavy', fit=.5); p.text(.5, .6, 'HOT & FRESH', .06, (250, 220, 150), 'bold', fit=.45)


# ---------------------------------------------------------------- gear
@cell('remote', 64, 192, (30, 30, 33))
def _(p):
    p.circ(.5, .08, .035, RED); p.circ(.5, .3, .07, (90, 90, 95)); p.circ(.5, .3, .03, (40, 40, 44))
    for i in range(4):
        for j in range(3): p.circ(.25 + j * .25, .5 + i * .1, .03, (150, 150, 155))
    for j, c in enumerate(((200, 50, 50), (50, 180, 70), (220, 190, 40), (50, 100, 220))): p.circ(.2 + j * .2, .92, .018, c)


@cell('extlabel', 128, 160, (240, 240, 235))
def _(p):
    p.rect(0, 0, 1, .2, RED); p.text(.5, .1, 'FIRE', .14, W, 'bold'); p.lines(.1, .28, .9, 6, .07, (60, 60, 60), .03); 
    for i in range(3): p.rect(.1 + i * .28, .74, .34 + i * .28, .94, (40, 90, 160))


@cell('wrist', 256, 32, (245, 245, 245))
def _(p): p.rect(0, 0, .08, 1, (60, 130, 210)); p.lines(.12, .25, .5, 3, .22, (60, 60, 70), .1); barcode(p, .6, .2, .9, .8)


@cell('garment', 128, 192)
def _(p): p.text(.5, .38, 'Dapper', .2, GOLD, 'italic', fit=.9); p.text(.5, .56, 'Dan’s', .18, GOLD, 'italic'); p.text(.5, .72, 'FORMAL WEAR', .07, GOLD, 'sans')


@cell('taser', 96, 48, (230, 190, 30))
def _(p): p.poly([(.55, .1), (.35, .55), (.5, .55), (.42, .9), (.68, .42), (.52, .42)], K)


@cell('radioface', 64, 128, (25, 25, 28))
def _(p):
    for i in range(6): p.rect(.15, .08 + i * .06, .85, .11 + i * .06, (70, 70, 75))
    p.rect(.15, .5, .85, .68, (120, 150, 100)); p.text(.5, .59, 'CH 4', .1, K, 'mono', fit=.6)
    for i in range(6): p.rect(.18 + (i % 3) * .23, .75 + (i // 3) * .11, .36 + (i % 3) * .23, .83 + (i // 3) * .11, (90, 90, 95))


@cell('caplogo', 96, 64)
def _(p): p.text(.5, .5, 'VEGAS', .6, (240, 200, 80), 'heavy')


@cell('babybottle', 64, 128)
def _(p):
    for i in range(8): p.rect(.3, .1 + i * .11, .7 if i % 2 == 0 else .5, .12 + i * .11, (60, 110, 180))


@cell('muglogo', 128, 96)
def _(p): suit(p, .5, .38, .3, 'h', (200, 40, 70)); p.text(.5, .84, 'VEGAS', .26, (200, 40, 70), 'heavy')


@cell('batlogo', 192, 48)
def _(p): p.ell(.02, .05, .98, .95, None, K, 5); p.text(.5, .5, 'HOMERUN 34', .45, K, 'italic', fit=.75)


@cell('keys', 64, 64, (30, 30, 32))
def _(p): p.circ(.5, .35, .14, (120, 120, 125)); p.circ(.5, .7, .14, (120, 120, 125))


# ---------------------------------------------------------------- models
@cell('felt_bj', 1024, 512, (184, 152, 112))
def _(p):
    # matches the casino's own tables: tan felt, burgundy ink, laid out over 2.4 x 1.3 m
    p.grain(.06, 24); ink = (122, 20, 32)
    def arc(r, a0, a1, col, w):
        p.line([(.5 + r * 1.15 / 2.4 * math.cos(a), r / 1.3 * math.sin(a)) for a in np.linspace(a0, a1, 60)], col, w)
    arc(.62, .25, math.pi - .25, ink, 8); arc(.74, .25, math.pi - .25, ink, 8)
    def curved(t, r, size, spread):
        import atlas; f = atlas.font('serifb', size / 1.3 * p.h)
        for i, ch in enumerate(t):
            a = math.pi / 2 + (.5 - i / (len(t) - 1)) * spread
            x, y = (.5 + r * 1.15 / 2.4 * math.cos(a)) * p.w, r / 1.3 * math.sin(a) * p.h
            g = Image.new('RGBA', (160, 160)); ImageDraw.Draw(g).text((80, 80), ch, font=f, fill=ink, anchor='mm')
            g = g.rotate(math.degrees(math.pi / 2 - a), Image.BICUBIC); p.im.alpha_composite(g, (int(x - 80), int(y - 80)))
    curved('BLACKJACK PAYS 3 TO 2', .55, .07, 1.9); curved('INSURANCE PAYS 2 TO 1', .68, .055, 1.7)
    p.text(.5, .43 / 1.3, 'P', .1, ink, 'serifb')
    for i in range(5):
        a = .55 + i * (math.pi - 1.1) / 4; x, y = .5 + math.cos(a) * .98 / 2.4, math.sin(a) * 1.04 / 1.3
        p.ell(x - .07 / 2.4, y - .07 / 1.3, x + .07 / 2.4, y + .07 / 1.3, None, ink, 7)


@cell('felt_craps', 1024, 448, (22, 92, 58))
def _(p):
    p.grain(.07, 24); L = (240, 236, 220)
    p.rect(.03, .06, .97, .94, outline=L, width=6, r=.3); p.rect(.08, .06, .92, .8, outline=L, width=5, r=.25)
    for s in (0, 1):
        X = lambda v: v if s == 0 else 1 - v
        for i, n in enumerate(('4', '5', 'SIX', '8', 'NINE', '10')):
            x0 = .12 + i * .045; p.rect(min(X(x0), X(x0 + .045)), .1, max(X(x0), X(x0 + .045)), .3, outline=L, width=4); p.text(X(x0 + .0225), .2, n, .07, (240, 210, 90), 'bold', fit=.04)
        p.text(X(.255), .4, 'COME', .13, (230, 70, 60), 'heavy', fit=.25)
        p.rect(min(X(.12), X(.39)), .5, max(X(.12), X(.39)), .74, outline=L, width=4, r=.1)
        p.text(X(.255), .57, '2 · 3 · 4 · 9 · 10 · 11 · 12', .06, L, 'bold', fit=.24); p.text(X(.255), .67, 'FIELD', .08, (240, 210, 90), 'bold')
        p.text(X(.255), .87, 'PASS LINE', .07, L, 'bold', fit=.2)
    p.rect(.42, .1, .58, .74, outline=L, width=5)
    for i, t in enumerate(('SEVEN', 'HORN', 'ANY CRAPS', 'HARD WAYS')):
        p.rect(.43, .13 + i * .15, .57, .26 + i * .15, outline=(230, 70, 60), width=4); p.text(.5, .195 + i * .15, t, .05, (240, 210, 90), 'bold', fit=.12)


@cell('keys_piano', 1024, 96, (245, 242, 232))
def _(p):
    n = 52
    for i in range(n): p.rect(i / n, 0, i / n + .0015, 1, (120, 115, 105))
    for i in range(n - 1):
        if i % 7 in (0, 2, 3, 5, 6): p.rect((i + .7) / n, 0, (i + 1.3) / n, .62, (15, 15, 16))


@cell('sheet', 128, 160, (240, 236, 220))
def _(p):
    for s in range(6):
        y = .1 + s * .15
        for l in range(5): p.rect(.08, y + l * .015, .92, y + l * .015 + .004, (80, 80, 80))
        for i in range(9): p.circ(.12 + i * .09, y + p.r.randrange(6) * .012, .012, K)


def slot(seed, title, bg, fg):
    def f(p):
        p.grad((*bg, 255), (bg[0] // 3, bg[1] // 3, bg[2] // 3, 255)); r = random.Random(seed)
        for i in range(3):
            x = .08 + i * .29; p.rect(x, .25, x + .26, .8, (250, 248, 240), GOLD, 6, .05)
            for j in range(3):
                y = .35 + j * .175; s = r.randrange(4); cx = x + .13
                if s == 0: p.text(cx, y, '7', .14, RED, 'heavy')
                elif s == 1: p.circ(cx - .03, y + .02, .04, RED); p.circ(cx + .03, y + .03, .04, RED); p.line([(cx - .03, y), (cx + .02, y - .06), (cx + .03, y)], (40, 120, 40), 5)
                elif s == 2: p.rect(cx - .09, y - .04, cx + .09, y + .04, K); p.text(cx, y, 'BAR', .06, GOLD, 'bold', fit=.16)
                else: p.star(cx, y, .07, fill=(240, 180, 30))
        p.rect(.06, .52, .94, .53, (255, 40, 40)); p.text(.5, .12, title, .13, fg, 'heavy', fit=.9); p.text(.5, .9, 'CREDITS 250', .07, (255, 230, 120), 'mono')
    return f


A.add('slot0', 256, 256, slot(1, 'LUCKY 7s', (150, 20, 40), (255, 220, 90)), K)
A.add('slot1', 256, 256, slot(2, 'GOLD RUSH', (30, 60, 150), (255, 220, 90)), K)


@cell('slottop', 256, 96, (60, 10, 80))
def _(p):
    p.grad((120, 20, 140, 255), (40, 10, 70, 255))
    for i in range(14): p.circ(.04 + i * .0708, .1, .04, (255, 230, 150)); p.circ(.04 + i * .0708, .9, .04, (255, 230, 150))
    p.text(.5, .5, 'JACKPOT', .5, (255, 215, 80), 'heavy', fit=.85)


@cell('quilt', 256, 256, (232, 228, 218))
def _(p):
    w, h = p.w, p.h; y, x = np.mgrid[0:h, 0:w] / w * 6
    d = np.minimum(np.abs(((x + y) % 1) - .5), np.abs(((x - y) % 1) - .5)); v = .78 + .22 * np.clip(d * 5, 0, 1)
    n = np.asarray(img(noise(256, 5, 11, 4)).resize((w, h)), np.float32) / 255
    c = np.array([.93, .91, .86]) * v[..., None]; st = np.clip((n - .6) * 5, 0, 1)[..., None] * .35
    return img(c * (1 - st) + np.array([.75, .65, .45]) * st).convert('RGBA')


@cell('hazard', 256, 48, (240, 240, 235))
def _(p):
    for i in range(-2, 12): p.poly([(i * .12, 1), (i * .12 + .06, 1), (i * .12 + .14, 0), (i * .12 + .08, 0)], (235, 100, 20))
    p.grain(.1)


@cell('char', 256, 256, (30, 25, 22))
def _(p):
    w, h = p.w, p.h; n = np.asarray(img(noise(256, 12, 21, 5)).resize((w, h)), np.float32) / 255; f = np.asarray(img(noise(256, 48, 22, 2)).resize((w, h)), np.float32) / 255
    crack = np.clip(1 - np.abs(n - .5) * 25, 0, 1)[..., None]
    c = np.array([.16, .13, .11]) * (.5 + f[..., None]) ; ash = np.clip((n - .6) * 4, 0, 1)[..., None]
    return img(c * (1 - crack * .8) + ash * .25).convert('RGBA')


@cell('tag', 64, 96, (240, 235, 220))
def _(p): p.rect(0, 0, 1, .25, (200, 60, 40)); p.text(.5, .13, 'LAS', .16, W, 'bold'); p.lines(.15, .35, .85, 4, .1, (80, 80, 80), .04); barcode(p, .15, .78, .85, .93)


@cell('blanket', 256, 256, (120, 30, 40))
def _(p):
    for i in range(8):
        p.rect(i / 8, 0, i / 8 + .03, 1, (150, 50, 55)); p.rect(0, i / 8, 1, i / 8 + .03, (150, 50, 55))
        p.rect(i / 8 + .06, 0, i / 8 + .07, 1, (190, 150, 90)); p.rect(0, i / 8 + .06, 1, i / 8 + .07, (190, 150, 90))
    p.grain(.1, 32)


@cell('white', 16, 16, (255, 255, 255))
def _(p): pass


if __name__ == '__main__': A.build(86)
