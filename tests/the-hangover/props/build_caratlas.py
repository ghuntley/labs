"""Lettering, plates, gauges and grilles for the vehicles. All names are invented.
python3 build_caratlas.py"""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from atlas import Atlas, noise, img

A = Atlas('cars', 2048, 2048)


def plate(key, num, top='NEVADA', bg=(236, 232, 220), fg=(28, 44, 96), band=(196, 120, 60)):
    def f(p):
        p.grad((*bg, 255), (bg[0] - 30, bg[1] - 30, bg[2] - 25, 255))
        p.poly([(0, .62), (.2, .4), (.32, .52), (.5, .3), (.7, .55), (.85, .42), (1, .58), (1, .7), (0, .7)], (*band, 255))
        p.rect(0, .66, 1, 1, (*bg, 255))
        p.rect(.015, .03, .985, .97, outline=fg, width=5, r=.08)
        p.text(.5, .17, top, .17, fg, 'bold'); p.text(.5, .58, num, .46, fg, 'bold', fit=.86)
        p.text(.5, .88, 'OPEN ROAD COUNTRY', .08, fg, 'sans')
        for x in (.25, .75): p.circ(x, .07, .02, (90, 90, 90))
        p.grain(.06)
    A.add(key, 256, 128, f)


plate('plate0', '6KDR 218', 'GOLDEN COAST', (240, 238, 232), (30, 40, 90), (220, 170, 90))
plate('plate1', '482 XPL')
plate('plate2', 'EX 20417', 'EXEMPT', (235, 235, 235), (20, 20, 20), (200, 200, 200))
plate('plate3', 'TUX 4U', 'GOLDEN COAST', (240, 238, 232), (30, 40, 90), (220, 170, 90))
plate('plate4', '1969', 'CLASSIC', (20, 20, 22), (232, 190, 60), (20, 20, 22))
plate('plate5', 'CAB 7731', 'DESERT', (240, 220, 150), (60, 30, 20), (210, 150, 80))


def gauge(key, face=(18, 18, 20), ink=(235, 230, 215), n=12, label='', needle=(220, 60, 30), classic=False):
    def f(p):
        p.circ(.5, .5, .5, (150, 150, 150) if classic else (40, 40, 40)); p.circ(.5, .5, .46, face)
        for i in range(n * 5 + 1):
            a = math.radians(135 + 270 * i / (n * 5)); big = i % 5 == 0; r0 = .34 if big else .38
            p.line([(.5 + r0 * math.cos(a), .5 + r0 * math.sin(a)), (.5 + .42 * math.cos(a), .5 + .42 * math.sin(a))], ink, 6 if big else 2)
            if big and n <= 12: p.text(.5 + .27 * math.cos(a), .5 + .27 * math.sin(a), str(i // 5 * (10 if n > 8 else 1)), .07, ink, 'sans')
        if label: p.text(.5, .7, label, .06, ink, 'sans')
        a = math.radians(200); p.line([(.5, .5), (.5 + .36 * math.cos(a), .5 + .36 * math.sin(a))], needle, 7); p.circ(.5, .5, .04, (120, 120, 120))
    A.add(key, 192, 192, f)


gauge('speedo', label='MPH', classic=True, needle=(240, 240, 230))
gauge('tacho', n=7, label='RPM', classic=True, needle=(240, 240, 230))
gauge('gauge_s', n=4, classic=True, needle=(240, 240, 230))


@A.cell('cluster', 384, 128, (12, 12, 14, 255))
def _(p):
    for cx, r in ((.3, .42), (.7, .42)):
        p.circ(cx, .52, r, (25, 26, 30), (90, 90, 95), 4)
        for i in range(25):
            a = math.radians(140 + 260 * i / 24); R0 = r * (.78 if i % 4 == 0 else .86); k = p.h / p.w
            p.line([(cx + R0 * k * math.cos(a), .52 + R0 * math.sin(a)), (cx + r * .94 * k * math.cos(a), .52 + r * .94 * math.sin(a))], (230, 235, 240), 4 if i % 4 == 0 else 2)
        a = math.radians(190); p.line([(cx, .52), (cx + r * .8 * p.h / p.w * math.cos(a), .52 + r * .8 * math.sin(a))], (255, 90, 40), 6)
    p.rect(.45, .55, .55, .75, (20, 50, 40)); p.text(.5, .65, '0421', .1, (120, 230, 170), 'mono', fit=.09)


@A.cell('radio', 256, 128, (20, 20, 22, 255))
def _(p):
    p.rect(.2, .12, .8, .42, (60, 90, 70)); p.text(.5, .27, '98.7', .24, (170, 240, 190), 'mono')
    for i in range(6): p.rect(.2 + i * .1, .55, .28 + i * .1, .7, (70, 70, 74), r=.02)
    for x in (.1, .9): p.circ(x, .3, .13, (120, 120, 124)); p.circ(x, .3, .08, (50, 50, 52))
    p.rect(.25, .82, .75, .88, (5, 5, 5))


@A.cell('radio_old', 256, 80, (190, 190, 188, 255))
def _(p):
    p.rect(.22, .15, .78, .55, (25, 22, 18))
    for i in range(21): p.rect(.25 + i * .025, .22, .255 + i * .025, .34 if i % 5 else .42, (230, 220, 190))
    p.rect(.56, .18, .57, .52, (220, 60, 30))
    for i in range(5): p.rect(.27 + i * .095, .66, .35 + i * .095, .88, (225, 220, 205), (60, 60, 60), 2)
    for x in (.1, .9): p.circ(x, .5, .36, (30, 30, 30)); p.circ(x, .5, .2, (200, 200, 200))


@A.cell('vents', 256, 96, (30, 30, 32, 255))
def _(p):
    for i in range(7): p.rect(.05, .1 + i * .12, .95, .16 + i * .12, (8, 8, 8))
    p.rect(.45, .4, .55, .6, (140, 140, 140))


@A.cell('laptop', 256, 160, (20, 40, 80, 255))
def _(p):
    p.rect(0, 0, 1, .12, (40, 80, 150)); p.text(.04, .06, 'DISPATCH', .08, 'white', anchor='lm')
    for i in range(7):
        p.rect(.04, .17 + i * .11, .6, .26 + i * .11, (40, 70, 120) if i % 2 else (30, 55, 100)); p.lines(.06, .2 + i * .11, .5, 1, 0, (190, 210, 240), .025)
    p.rect(.64, .17, .96, .9, (200, 205, 190))
    for i in range(6): p.line([(.64, .2 + i * .13), (.96, .25 + i * .11)], (150, 150, 140), 3); p.line([(.66 + i * .055, .17), (.68 + i * .05, .9)], (150, 150, 140), 3)
    p.circ(.8, .5, .04, (220, 40, 40))


# ---- police livery
NAVY = (16, 22, 40, 255)


@A.cell('police', 768, 160)
def _(p): p.text(.5, .52, 'POLICE', .95, NAVY, 'heavy', fit=.98)


@A.cell('police_w', 512, 110)
def _(p): p.text(.5, .52, 'POLICE', .95, (240, 240, 240, 255), 'heavy', fit=.98)


@A.cell('motto', 512, 48)
def _(p): p.text(.5, .5, 'TO PROTECT AND TO SERVE', .8, NAVY, 'bold', fit=.98)


@A.cell('star', 256, 256)
def _(p):
    p.star(.5, .5, .5, 7, .68, (150, 115, 40, 255)); p.star(.5, .5, .46, 7, .68, (214, 176, 80, 255))
    for i in range(7):
        a = -math.pi / 2 + i * 2 * math.pi / 7; p.circ(.5 + .46 * math.cos(a), .5 + .46 * math.sin(a), .04, (214, 176, 80, 255))
    p.circ(.5, .5, .27, NAVY); p.circ(.5, .5, .2, (214, 176, 80, 255)); p.circ(.5, .5, .17, (60, 90, 130, 255))
    p.poly([(.36, .58), (.45, .44), (.5, .5), (.56, .41), (.64, .58)], (230, 220, 190, 255)); p.circ(.5, .42, .03, (250, 220, 120, 255))
    for i in range(22):
        a = i / 22 * 2 * math.pi; p.circ(.5 + .235 * math.cos(a), .5 + .235 * math.sin(a), .012, (240, 240, 240, 255))


@A.cell('911', 192, 128)
def _(p):
    p.rect(0, 0, 1, 1, NAVY, r=.08); p.text(.5, .2, 'EMERGENCY', .16, 'white'); p.text(.5, .6, '9-1-1', .5, 'white')


@A.cell('911w', 192, 128)
def _(p):
    p.rect(0, 0, 1, 1, (240, 240, 240, 255), r=.08); p.text(.5, .2, 'DIAL', .18, NAVY); p.text(.5, .6, '9-1-1', .5, NAVY)


@A.cell('unit', 384, 192)
def _(p): p.text(.5, .52, '24', .95, NAVY, 'heavy')


@A.cell('unit_s', 192, 64)
def _(p): p.text(.5, .52, '2417', .9, (240, 240, 240, 255), 'bold')


@A.cell('cage', 256, 256)
def _(p):
    for i in range(-8, 17):
        x = i / 8; p.line([(x, 0), (x + .5, 1)], (20, 20, 22, 255), 12); p.line([(x + .5, 0), (x, 1)], (20, 20, 22, 255), 12)


# ---- van
@A.cell('van', 1024, 364)
def _(p):
    ink = (22, 24, 34, 255); gold = (176, 132, 52, 255)
    # bow tie over a shirt front
    cx = .17; k = p.h / p.w
    p.poly([(cx - .3 * k, .12), (cx + .3 * k, .12), (cx + .12 * k, .9), (cx - .12 * k, .9)], ink)
    p.poly([(cx - .17 * k, .12), (cx + .17 * k, .12), (cx, .62)], (250, 250, 250, 255))
    p.poly([(cx, .24), (cx - .2 * k, .13), (cx - .2 * k, .35)], ink); p.poly([(cx, .24), (cx + .2 * k, .13), (cx + .2 * k, .35)], ink)
    p.circ(cx, .24, .045, gold)
    for y in (.38, .47): p.circ(cx, y, .018, ink)
    p.text(.64, .3, 'Dapper Dan’s', .3, ink, 'italic', fit=.66)
    p.rect(.33, .5, .96, .53, gold)
    p.text(.645, .65, 'FORMAL WEAR', .17, ink, 'serifb', fit=.62)
    p.text(.645, .84, 'Tuxedos · Tails · Same-day delivery', .085, gold, 'serifb', fit=.62)


@A.cell('van_rear', 384, 192)
def _(p):
    ink = (22, 24, 34, 255); p.text(.5, .3, 'Dapper Dan’s', .34, ink, 'italic'); p.text(.5, .62, 'FORMAL WEAR', .18, ink, 'serifb'); p.text(.5, .85, '555-0142', .14, (176, 132, 52, 255))


# ---- traffic
@A.cell('taxi', 384, 128, (245, 240, 225, 255))
def _(p):
    p.rect(0, 0, 1, 1, outline=(20, 20, 20), width=10); p.text(.5, .52, 'TAXI', .8, (20, 20, 20), 'heavy')


@A.cell('checker', 512, 64)
def _(p):
    for i in range(32):
        for j in range(4): p.rect(i / 32, j / 4, (i + 1) / 32, (j + 1) / 4, (15, 15, 15, 255) if (i + j) % 2 else (245, 245, 240, 255))


@A.cell('cabco', 384, 128)
def _(p): p.text(.5, .35, 'LUCKY CAB CO.', .42, (20, 20, 20, 255), 'heavy'); p.text(.5, .78, '555-0199  ·  No. 77', .26, (20, 20, 20, 255))


@A.cell('freight', 1024, 256)
def _(p):
    c = (150, 30, 30, 255); b = (30, 50, 90, 255)
    for i in range(3): p.poly([(0, .3 + i * .2), (.2, .3 + i * .2), (.18, .42 + i * .2), (0, .42 + i * .2)], c)
    p.text(.6, .38, 'MESA FREIGHT', .5, b, 'heavy', fit=.76); p.text(.6, .8, 'LONG HAUL · REFRIGERATED · SINCE 1974', .16, c, 'bold', fit=.74)


@A.cell('hybrid', 128, 48)
def _(p): p.text(.5, .5, 'eco', .9, (60, 140, 200, 255), 'heavy')


# ---- grilles and lenses
@A.cell('mesh', 256, 256, (10, 10, 10, 255))
def _(p):
    for i in range(-16, 33):
        x = i / 16; p.line([(x, 0), (x + 1, 1)], (120, 120, 124), 5); p.line([(x + 1, 0), (x, 1)], (90, 90, 94), 5)


@A.cell('slats', 256, 128, (8, 8, 8, 255))
def _(p):
    for i in range(8): p.rect(0, i / 8 + .02, 1, i / 8 + .07, (70, 70, 74)); p.rect(0, i / 8 + .02, 1, i / 8 + .035, (130, 130, 134))


@A.cell('honey', 256, 128, (8, 8, 8, 255))
def _(p):
    for j in range(9):
        for i in range(18):
            cx, cy = (i + (j % 2) * .5) / 16 * p.w, j / 8 * p.h; r = p.w / 30
            p.d.polygon([(cx + r * math.cos(a * math.pi / 3 + math.pi / 6), cy + r * math.sin(a * math.pi / 3 + math.pi / 6)) for a in range(6)], outline=(80, 80, 84), width=5)


@A.cell('corr', 256, 256, (200, 200, 200, 255))
def _(p):
    for i in range(16): p.rect(i / 16, 0, i / 16 + .012, 1, (150, 150, 150)); p.rect(i / 16 + .012, 0, i / 16 + .02, 1, (235, 235, 235))
    p.grain(.1)


@A.cell('crack', 512, 256)
def _(p):
    r = random.Random(4); cx, cy = .62, .45
    for i in range(18):
        a = i / 18 * 6.283 + r.random() * .3; x, y = cx, cy; pts = [(x, y)]
        for k in range(8):
            a += r.uniform(-.3, .3); L = r.uniform(.04, .1); x += math.cos(a) * L * .5; y += math.sin(a) * L; pts.append((x, y))
        p.line(pts, (235, 240, 240, 255), 4)
    for R in (.06, .12, .2, .3):
        pts = [(cx + R * .5 * math.cos(t) * r.uniform(.85, 1.15), cy + R * math.sin(t) * r.uniform(.85, 1.15)) for t in np.linspace(0, 6.283, 19)]
        p.line(pts, (235, 240, 240, 255), 3)
    p.ell(cx - .02, cy - .04, cx + .02, cy + .04, (240, 240, 240, 255))


@A.cell('claws', 256, 256)
def _(p):
    for i in range(4):
        x = .25 + i * .15; pts = [(x + .12 * math.sin(t * 2) , .1 + t * .8 + i * .02) for t in np.linspace(0, 1, 12)]
        for k in range(11):
            w = 26 * math.sin(math.pi * (k + .5) / 11) + 4; p.line(pts[k:k + 2], (214, 196, 140, 255), w)
        for k in range(11):
            w = 8 * math.sin(math.pi * (k + .5) / 11) + 2; p.line(pts[k:k + 2], (120, 100, 70, 255), w)


@A.cell('scrape', 512, 128)
def _(p):
    r = random.Random(9)
    for i in range(70):
        y = r.gauss(.5, .15); x = r.uniform(0, .5); L = r.uniform(.2, .6); c = r.choice([(40, 40, 42, 255), (90, 88, 85, 255), (200, 200, 200, 255), (60, 55, 50, 255)])
        p.line([(x, y), (x + L / 2, y + r.uniform(-.03, .03)), (min(1, x + L), y + r.uniform(-.04, .04))], c, r.uniform(2, 9))


@A.cell('tape', 256, 64, (150, 152, 155, 255))
def _(p):
    for i in range(64): p.rect(i / 64, 0, i / 64 + .004, 1, (135, 137, 140))
    p.grain(.1)


if __name__ == '__main__': A.build()
