"""Paints the `labels` atlas: plates, liveries, packaging, banknotes, screens and machine fronts for the shared props.
Every brand and banknote here is invented. python build_labels.py SRC OUT"""
import os, sys, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from scipy import ndimage
import paintkit as K
if __name__ == '__main__': K.SRC, OUT = sys.argv[1], sys.argv[2]
from paintkit import C, rgb, arr, im8, save, noise, lum, ss, mix, normal_from, rs
import artwork as A
from artwork import Pic, figure, bust, clouds, ball
from labels import S, SIZES, BOX

L = {}
def lab(*names, rough=.5, metal=0., bump=.3, wear=.3):
    def deco(fn):
        for i, n in enumerate(names or (fn.__name__,)): L[n] = (fn, i, rough, metal, bump, wear)
        return fn
    return deco


def dots(p, x, y, t, sz, c='#ffb020', w=None):
    """Dot-matrix lettering."""
    o = p.layer(); o.t(x, y, t, 'archivo', sz, c, w); a = np.asarray(o.im).copy()
    yy, xx = np.mgrid[0:p.H, 0:p.W]; g = max(3, int(sz * p.k / 9))
    a[..., 3] = (a[..., 3] * (((xx % g) < g - 1) & ((yy % g) < g - 1))).astype(np.uint8)
    p.over(Image.fromarray(a), 2); p.over(Image.fromarray(a))


def scan(p, k=.18):
    a = p.arr(); a[::3] *= 1 - k; y, x = np.mgrid[0:p.H, 0:p.W]
    v = 1 - .45 * (((x / p.W - .5) * 2) ** 2 + ((y / p.H - .5) * 2) ** 2) ** 1.5
    p.put(a * np.clip(v, 0, 1)[..., None])


# ------------------------------------------------------------ vehicles
@lab('platef', 'plater', 'platef2', 'plater2', rough=.35)
def plate(p, i):
    p.rect(0, 0, 1000, p.h, '#e8b020' if i % 2 else '#ecece6'); p.border(8, '#151515', 8)
    p.t(500, p.h / 2 + 6, 'L417 GSC' if i > 1 else 'G682 XFS', 'archivo', 150, '#111111', 900)

@lab(rough=.3)
def taxi(p, i): p.grad(0, p.h, '#ffd040', '#f09a10'); p.t(500, p.h / 2 + 8, 'TAXI', 'archivo', 250, '#1a1008', 880)

@lab(rough=.35)
def police(p, i): p.rect(0, 0, 1000, p.h, '#f0f0ec'); p.t(500, p.h / 2 + 6, 'POLICE', 'archivo', 190, '#16307a', 940)

@lab(rough=.3)
def policebox(p, i): p.rect(0, 0, 1000, p.h, '#1c48c8'); p.t(500, p.h / 2 + 6, 'POLICE', 'archivo', 180, '#ffffff', 920)

@lab('ambulance', 'ambulancem', rough=.35)
def ambulance(p, i):
    p.rect(0, 0, 1000, p.h, '#f0f0ec'); p.t(500, p.h / 2 + 4, 'AMBULANCE', 'archivo', 130, '#c81a14', 960)
    if i: p.put(p.arr()[:, ::-1])

@lab(rough=.35)
def star(p, i):
    p.rect(0, 0, 1000, 1000, '#f0f0ec')
    for k in range(3):
        a = k * math.pi / 3 + math.pi / 2; d = np.array([math.cos(a), math.sin(a)]) * 440; n = np.array([-d[1], d[0]]) * .3; c = np.array([500, 500])
        p.poly([c + d + n, c + d - n, c - d - n, c - d + n], '#1a50b0')
    p.line([(500, 180), (500, 820)], 'white', 40); p.line([(500 + 70 * math.sin(t / 3), 250 + t * 22) for t in range(23)], 'white', 30)

@lab(rough=.35)
def chevron(p, i):
    p.rect(0, 0, 1000, p.h, '#e8d020')
    for k in range(-4, 10):
        x = k * 160; p.poly([(500 - x, 0), (500 - x - 80, 0), (500 - x - 380, p.h), (500 - x - 300, p.h)], '#d8201a')
    p.rect(500, 0, 1000, p.h, '#e8d020')
    o = p.layer()
    for k in range(-4, 10):
        x = k * 160; o.poly([(500 + x, 0), (500 + x + 80, 0), (500 + x + 380, p.h), (500 + x + 300, p.h)], '#d8201a')
    a = np.asarray(o.im).copy(); a[:, :p.W // 2, 3] = 0; p.over(Image.fromarray(a))

@lab('dest1', 'dest2', 'dest3', rough=.3)
def dest(p, i):
    p.rect(0, 0, 1000, p.h, '#0c0c0c')
    if i == 0: p.t(500, p.h / 2 + 4, 'LEITH  16', 'archivo', 120, '#f4f0e0', 920)
    if i == 1:
        p.t(500, 70, 'OXFORD CIRCUS', 'archivo', 90, '#f4f0e0', 900); p.t(500, 180, 'MARBLE ARCH', 'archivo', 90, '#f4f0e0', 900)
    if i == 2: dots(p, 500, p.h / 2 + 4, 'LONDON  590', 130, '#ffb020', 920)

@lab(rough=.3)
def route(p, i): p.rect(0, 0, 1000, 1000, '#0c0c0c'); p.t(500, 520, '73', 'archivo', 640, '#f4f0e0', 900)

@lab('busad1', 'busad2', rough=.4)
def busad(p, i):
    if i == 0:
        p.grad(0, p.h, '#f07a10', '#e04a08'); p.t(420, 86, 'BRAMBLE', 'shrikhand', 120, '#fff4d8', 560, stroke_width=6, stroke_fill='#1a3a8a')
        p.t(830, 60, 'FIZZY', 'archivo', 50, '#1a3a8a', 240); p.t(830, 115, 'SINCE 1901', 'archivo', 36, '#1a3a8a', 260)
        for _ in range(20): p.ell(p.r.uniform(0, 1000), p.r.uniform(0, p.h), p.r.uniform(4, 14), o=(255, 255, 255, 120), w=3)
    else:
        p.rect(0, 0, 1000, p.h, '#f4f0e4'); p.rect(0, 0, 260, p.h, '#1a2a6a'); p.t(130, 86, 'NEWS', 'alfa', 70, 'white', 220)
        p.t(630, 70, 'Read all about it', 'dmserif', 90, '#1a2a6a', 680); p.t(630, 135, 'THE EVENING COURIER  ·  EVERY DAY', 'bebas', 40, '#c81a1a', 640)

@lab(rough=.35)
def lothian(p, i):
    p.rect(0, 0, 1000, p.h, '#7a1c26'); p.ell(110, 104, 80, o='#e8d8b0', w=14); p.t(110, 108, 'F', 'alfa', 110, '#e8d8b0')
    p.t(590, 80, 'FORTH REGION', 'archivo', 90, '#e8d8b0', 740); p.t(590, 160, 'TRANSPORT', 'bebas', 64, '#e8d8b0')

@lab(rough=.35)
def tour(p, i):
    p.rect(0, 0, 1000, p.h, '#c4141a'); p.t(500, 58, 'London Sightseeing', 'archivo', 84, 'white', 940); p.t(500, 120, 'HOP ON  ·  HOP OFF  ·  ALL DAY TOURS', 'bebas', 40, '#ffd840', 800)

@lab(rough=.35)
def coachname(p, i):
    p.rect(0, 0, 1000, p.h, '#eceae2'); p.poly([(0, p.h), (120, 0), (170, 0), (50, p.h)], '#b81c1c'); p.poly([(70, p.h), (190, 0), (215, 0), (95, p.h)], '#e8a818')
    p.t(600, 76, 'NORTHLINK', 'archivo', 110, '#b81c1c', 720)

@lab(rough=.35)
def rail(p, i):
    p.rect(0, 0, 1000, p.h, '#dcdcd6'); p.rect(30, 40, 200, 210, '#1a4aa0', r=20); p.line([(50, 60), (180, 190)], 'white', 30); p.line([(180, 60), (50, 190)], 'white', 30)
    p.t(600, 128, 'Highland Line', 'archivo', 110, '#1a4aa0', 740)

@lab(rough=.4)
def railnum(p, i): p.rect(0, 0, 1000, p.h, '#dcdcd6'); p.t(500, p.h / 2 + 8, '156 478', 'archivo', 200, '#1a1a1a', 900)

@lab(rough=.5, metal=.3, bump=2)
def grille(p, i):
    p.rect(0, 0, 1000, p.h, '#0a0a0a')
    for k in range(6): p.rect(20, 30 + k * 58, 980, 52 + k * 58, '#3a3c40'); p.rect(20, 30 + k * 58, 980, 36 + k * 58, '#6a6c70')
    p.border(0, '#2a2a2c', 22); p.ell(500, p.h / 2, 80, 60, '#b8bcc0'); p.ell(500, p.h / 2, 55, 38, '#1a3a7a')

@lab(rough=.1, bump=1.2)
def lamp(p, i):
    p.rect(0, 0, 1000, p.h, '#202020'); p.grad(30, p.h - 30, '#d8dce0', '#8a9098', 30, 970)
    for k in range(24): p.rect(40 + k * 39, 30, 52 + k * 39, p.h - 30, (255, 255, 255, 90))
    for x in (300, 700): p.ell(x, p.h / 2, 170, c=(255, 255, 250, 150)); p.ell(x, p.h / 2, 60, c='#fffbe8')

@lab(rough=.12, bump=1.2)
def tail(p, i):
    p.rect(0, 0, 1000, p.h, '#151515'); p.rect(20, 20, 980, 300, '#b01010'); p.rect(20, 310, 560, 480, '#e07a10'); p.rect(570, 310, 980, 480, '#c8c8c8')
    for k in range(40): p.rect(20 + k * 24, 20, 28 + k * 24, 480, (0, 0, 0, 60))
    p.rect(20, 60, 980, 100, (255, 255, 255, 50))

@lab(rough=.1, bump=1.2)
def roundlamp(p, i):
    p.rect(0, 0, 1000, 1000, '#303030'); p.ell(500, 500, 480, c='#c8ccd0'); p.ell(500, 500, 420, c='#a8b0b8')
    for r in (380, 300, 220, 140): p.ell(500, 500, r, o='#e8ecf0', w=20)
    for k in range(-8, 9): h = math.sqrt(max(0, 410 ** 2 - (k * 48) ** 2)); p.line([(500 + k * 48, 500 - h), (500 + k * 48, 500 + h)], (255, 255, 255, 80), 12)
    p.ell(500, 500, 70, c='#fffbe8')

def interior(p, i, warm=False):
    p.grad(0, p.h, '#3a3c40' if not warm else '#6a6050', '#1c1c20')
    p.rect(0, 0, 1000, 60, '#8a8478' if warm else '#4a4c50'); p.rect(100, 20, 900, 40, '#e8e0c8' if warm else '#6a6c70')
    p.rect(0, 120, 1000, 300, '#5a6470' if not warm else '#2a3040')  # far windows
    for x in (0, 480, 960): p.rect(x, 100, x + 40, 320, '#2a2a2c')
    for k in range(3):
        x = 90 + k * 330 + (60 if i else 0)
        if (k + i) % 2 == 0 or i == 2:
            sk = p.r.choice(['#c8a088', '#a07860', '#d0a890']); hr = p.r.choice(['#2a2018', '#6a5030', '#888888', '#1a1a1a'])
            bust(p, x + 60, 250, 60, sk, p.r.choice(['#3a4a6a', '#6a3a3a', '#4a5a4a', '#7a6a50']), hr, p.r.choice(['short', 'long', 'crop']))
        p.rect(x + 130, 230, x + 230, p.h + 20, '#7a2a2a' if not warm else '#2a4a7a', r=30); p.rect(x + 130, 230, x + 230, 260, '#c8a020', r=12)
    p.rect(300 if i else 700, 0, 316 if i else 716, p.h, '#c8a020')
    a = p.arr(); y, x = np.mgrid[0:p.H, 0:p.W] / p.H
    refl = np.clip(.35 - y * .5, 0, 1) + .12 * ss(.0, .3, np.sin((x + y) * 5))
    a = a * (.55 if not warm else .8) + refl[..., None] * np.array([.5, .58, .66])
    p.put(ndimage.gaussian_filter(a, (1.2, 1.2, 0)))

@lab('seats', 'seats2', rough=.08, bump=0, wear=0)
def seats(p, i): interior(p, i)
@lab(rough=.08, bump=0, wear=0)
def trainwin(p, i): interior(p, 2, True)
@lab(rough=.08, bump=0, wear=0)
def cabwin(p, i):
    p.grad(0, p.h, '#4a5662', '#10141a')
    for x in (270, 730): p.rect(x - 80, 190, x + 80, 300, '#1c1c20', r=30); p.rect(x - 150, 310, x + 150, 600, '#18181c', r=50)
    p.rect(470, 40, 530, 60, '#222222'); p.rect(450, 60, 550, 110, '#0c0c0e', r=10)
    p.poly([(150, 0), (420, 0), (200, p.h), (-70, p.h)], (200, 220, 240, 40)); p.poly([(520, 0), (600, 0), (380, p.h), (300, p.h)], (200, 220, 240, 30))
    p.put(ndimage.gaussian_filter(p.arr(), (1.5, 1.5, 0)))

@lab(rough=.35, metal=.7, bump=2)
def hub(p, i):
    p.rect(0, 0, 1000, 1000, '#202020'); p.ell(500, 500, 490, c='#a8acb0'); p.ell(500, 500, 440, o='#6a6c70', w=20)
    for k in range(10):
        a = k * .6283; p.ell(500 + 320 * math.cos(a), 500 + 320 * math.sin(a), 55, c='#202022')
    p.ell(500, 500, 150, c='#c0c4c8', o='#707478', w=16); p.ell(500, 500, 50, c='#303034')

@lab(rough=.5, bump=2)
def vent(p, i):
    p.rect(0, 0, 1000, p.h, '#8a8c8c')
    for k in range(8): p.rect(60, 60 + k * 82, 940, 110 + k * 82, '#1a1a1a'); p.rect(60, 110 + k * 82, 940, 122 + k * 82, '#b8baba')

@lab(rough=.4)
def vansign(p, i):
    p.rect(0, 0, 1000, p.h, '#e8e8e4'); p.t(500, 110, 'McLEISH & SONS', 'alfa', 120, '#1a4a8a', 920); p.t(500, 230, 'PLUMBING & HEATING', 'archivo', 64, '#c8201a', 800); p.t(500, 315, 'LEITH  ·  TEL 031 555 0142', 'bebas', 60, '#222222', 700)


# ------------------------------------------------------------ drink and food
def twice(p, fn):
    for cx in (250, 750): fn(cx)

@lab('can1', 'can2', 'can3', rough=.28, metal=.5, bump=.2)
def can(p, i):
    bg, fg, ac, name, sub = [('#c8a040', '#b01a1a', '#fff0c0', 'FORTH', 'LAGER'), ('#1c3a8a', '#f0f0f0', '#e0b030', 'KELVIN', 'EXPORT'), ('#e8e4d8', '#141414', '#d0a030', 'BRAE', 'STOUT')][i]
    p.rect(0, 0, 1000, p.h, bg); p.rect(0, 40, 1000, 60, ac); p.rect(0, p.h - 60, 1000, p.h - 40, ac)
    def f(cx):
        p.ell(cx, 290, 150, 170, ac); p.t(cx, 285, name, 'anton', 150, fg, 250); p.t(cx, 520, sub, 'archivo', 60, fg, 240)
    twice(p, f)

@lab(rough=.28, metal=.5, bump=.2)
def can4(p, i):
    p.rect(0, 0, 1000, p.h, '#e8640c'); p.poly([(0, 330), (1000, 200), (1000, 300), (0, 430)], '#1a3a8a')
    twice(p, lambda cx: p.t(cx, 200, 'Bramble', 'shrikhand', 90, 'white', 300, stroke_width=6, stroke_fill='#1a3a8a'))

@lab('beer1', 'beer2', rough=.4)
def beer(p, i):
    bg, fg, ac = [('#efe6cc', '#8a1a1a', '#c8a040'), ('#1e4a2e', '#f0e0a0', '#c8a040')][i]
    p.rect(0, 0, 1000, p.h, bg); p.border(20, ac, 20); p.ell(500, 330, 260, c=fg if i == 0 else '#c8a040')
    p.t(500, 300, '80/-' if i == 0 else 'PILS', 'alfa', 170, bg, 420); p.t(500, 450, 'HEAVY' if i == 0 else 'LAGER', 'bebas', 90, bg)
    p.t(500, 70, 'CALDER BREWERY', 'bebas', 60, fg, 600)

@lab(rough=.45)
def whisky(p, i):
    p.rect(0, 0, 1000, 1000, '#efe4c8'); p.border(30, '#1a1a1a', 16); p.t(500, 220, 'GLEN', 'alfa', 180, '#1a1a1a'); p.t(500, 420, 'MORRACH', 'alfa', 150, '#1a1a1a', 840)
    p.poly([(0, 700), (1000, 520), (1000, 680), (0, 860)], '#a01a1a'); p.t(500, 690, 'SCOTCH WHISKY', 'bebas', 100, '#f0d890', 700)

@lab(rough=.4)
def tonic(p, i):
    p.rect(0, 0, 1000, p.h, '#e0b020'); p.rect(0, 180, 1000, 480, '#7a1018'); p.t(500, 330, 'VIGOR', 'alfa', 200, '#f0d070', 800); p.t(500, 110, 'TONIC WINE', 'bebas', 110, '#7a1018'); p.t(500, 570, 'FORTIFIED', 'bebas', 90, '#7a1018')

@lab('soup1', 'soup2', 'soup3', rough=.45)
def soup(p, i):
    bg, name, c = [('#1a3a8a', 'TOMATO', '#d83a1a'), ('#1a3a8a', 'CHICKEN', '#d8b060'), ('#2a6a3a', 'LENTIL', '#b8742a')][i]
    p.rect(0, 0, 1000, p.h, bg); p.rect(0, 0, 1000, 40, '#c8201a'); p.rect(0, p.h - 40, 1000, p.h, '#c8201a')
    def f(cx):
        p.t(cx, 105, "MUNRO'S", 'alfa', 70, 'white', 300); p.ell(cx, 235, 120, 75, '#f0ece0'); p.ell(cx, 230, 100, 58, c); p.t(cx, 355, name, 'archivo', 56, '#ffd840', 280)
    twice(p, f)

@lab(rough=.4)
def icecream(p, i):
    p.rect(0, 0, 1000, p.h, '#f4ecd0'); p.rect(0, 0, 1000, 70, '#3a7ac8'); p.t(500, 170, 'Vanilla', 'pacifico', 130, '#6a3a1a', 800)
    for x in (380, 500, 620): p.ell(x, 350, 90, 80, '#fff6d8', '#d8c090', 8)
    p.t(500, 460, 'DAIRY ICE CREAM', 'archivo', 50, '#3a7ac8', 700)

@lab(rough=.3)
def mouthwash(p, i):
    p.rect(0, 0, 1000, p.h, '#f0f4f4'); p.rect(0, 0, 1000, 400, '#1a8a6a'); p.t(500, 210, 'FRESH', 'archivo', 260, 'white', 860)
    p.t(500, 560, 'MINT', 'archivo', 200, '#1a8a6a', 800); p.t(500, 780, 'MOUTHWASH', 'archivo', 130, '#1a3a5a', 860); p.lines(150, 920, 850, 5, '#8aa0a0', 50, 20)

@lab(rough=.85, wear=.8)
def news(p, i):
    p.rect(0, 0, 1000, p.h, '#e4e0d4'); p.rect(40, 40, 960, 200, '#c81a1a'); p.t(500, 122, 'DAILY CLARION', 'alfa', 110, 'white', 860)
    p.t(500, 320, 'WHAT A RESULT!', 'anton', 200, '#111111', 920); p.rect(60, 440, 560, 820, '#777777'); figure(p, 300, 800, 330, '#222222', 'kick')
    p.lines(600, 450, 940, 14, '#555555', 27, 12)
    for x in (60, 370, 680): p.lines(x, 870, x + 260, 12, '#555555', 27, 12)

@lab(rough=.5)
def shake(p, i):
    p.rect(0, 0, 1000, p.h, '#f8f4f0')
    for k in range(10): p.rect(k * 100, 0, k * 100 + 40, p.h, '#e84a7a')
    twice(p, lambda cx: (p.ell(cx, 250, 170, 120, '#f8f4f0', '#e84a7a', 12), p.t(cx, 245, 'Shakes', 'pacifico', 90, '#e84a7a', 280)))

@lab(rough=.35)
def cigs(p, i):
    p.rect(0, 0, 1000, p.h, '#c8a040'); p.rect(0, 0, 1000, 420, '#b08a30'); p.line([(0, 420), (1000, 420)], '#6a5020', 12)
    p.t(500, 700, 'REGENT', 'dmserif', 240, '#3a2a10', 860); p.rect(0, 1150, 1000, p.h, 'white'); p.t(500, 1320, 'FILTER TIPPED', 'archivo', 130, 'black', 900)

@lab(rough=.9, wear=.8)
def mat(p, i): p.rect(0, 0, 1000, 1000, '#1e4a2e'); p.ell(500, 500, 380, c='#8a1a1a', o='#d8b050', w=30); p.t(500, 500, '80/-', 'alfa', 300, '#f0d890', 600)

@lab(rough=.3, metal=.2)
def crisps(p, i):
    p.rect(0, 0, 1000, p.h, '#2a8a3a'); p.ell(500, 450, 400, 260, '#d81a1a', '#ffd820', 30); p.t(500, 450, 'TATTIES', 'shrikhand', 180, '#ffd820', 700)
    for _ in range(7): p.ell(p.r.uniform(300, 700), p.r.uniform(850, 1050), 130, 80, '#e8c060', '#b88a30', 8)


# ------------------------------------------------------------ money and paper
@lab('note20', 'note10', 'note50', rough=.8, bump=.2, wear=.5)
def note(p, i):
    v, c, bg = [('20', '#6a3a8a', '#e4d8e8'), ('10', '#a85a20', '#f0e0c8'), ('50', '#a02a30', '#f0d8d4')][i]
    p.rect(0, 0, 1000, p.h, bg)
    for k in range(14): p.line([(x, 250 + 180 * math.sin(x / 90 + k * .4) * math.cos(x / 300)) for x in range(0, 1001, 20)], rgb(c, 1.3) + (70,), 4)
    p.border(18, c, 8); p.ell(720, 250, 150, 190, rgb(c, 1.2)); bust(p, 720, 210, 90, '#e0d0c8', rgb(c, .6), rgb(c, .7), 'quiff')
    p.rect(560, 440, 880, 480, bg); p.t(230, 230, v, 'alfa', 260, c); p.t(90, 70, '£' + v, 'archivo', 70, c, 140); p.t(300, 430, 'PROMISSORY NOTE', 'bebas', 60, c, 420)
    p.t(330, 70, 'AB 482913', 'elite', 50, '#333333'); p.rect(500, 0, 520, p.h, (160, 160, 170, 160))

@lab(rough=.9, bump=1)
def edges(p, i):
    p.rect(0, 0, 1000, p.h, '#d8d0c4')
    for k in range(25): p.rect(0, k * 10, 1000, k * 10 + 4, p.r.choice(['#a898b0', '#b8a898', '#c0b0a0', '#988a90']))

@lab('passport', 'passport2', rough=.55, bump=1)
def passport(p, i):
    bg = '#6a1424' if i == 0 else '#16244a'; g = '#d0b060'
    p.rect(0, 0, 1000, p.h, bg); p.t(500, 200, 'EUROPEAN' if i == 0 else 'OFFICIAL', 'dmserif', 110, g, 800); p.t(500, 320, 'COMMUNITY' if i == 0 else 'TRAVEL', 'dmserif', 110, g, 800)
    p.ell(500, 680, 230, o=g, w=20); p.poly([(380, 560), (620, 560), (620, 700), (500, 830), (380, 700)], g); p.line([(500, 560), (500, 820)], bg, 20); p.line([(380, 660), (620, 660)], bg, 20)
    p.poly([(400, 520), (400, 440), (450, 480), (500, 420), (550, 480), (600, 440), (600, 520)], g)
    p.t(500, 1130, 'PASSPORT', 'dmserif', 150, g, 800)

@lab(rough=.85, wear=.5)
def envelope(p, i):
    p.rect(0, 0, 1000, p.h, '#ece6d6'); p.rect(820, 40, 950, 190, '#b83a2a'); p.rect(835, 55, 935, 175, o='#f0d8c8', w=6); p.ell(885, 115, 30, 40, '#f0d8c8')
    for k in range(4): p.line([(640 + x, 70 + k * 25 + 8 * math.sin(x / 15)) for x in range(0, 220, 10)], (40, 40, 50, 150), 5)
    for k, t in enumerate(('Mr M. Renton', '14 Caledonian Road', 'London N1')): p.t(330, 250 + k * 75, t, 'hand', 80, '#1a2a7a', 560, 'lm')

@lab(rough=.85, wear=.5)
def letter(p, i):
    p.rect(0, 0, 1000, p.h, '#f2eee2'); p.t(120, 150, 'Dear Mark,', 'hand', 130, '#1a2a7a', 700, 'lm')
    for k in range(11):
        y = 300 + k * 85; x1 = p.r.uniform(600, 880); p.line([(x, y + 14 * math.sin(x * .21 + k) * math.sin(x * .05)) for x in range(120, int(x1), 8)], '#1a2a7a', 8)
    p.t(600, 1280, 'Love, Mum xx', 'hand', 120, '#1a2a7a', 600)

@lab(rough=.7)
def ticket(p, i):
    p.rect(0, 0, 1000, p.h, '#f0e8d0'); p.rect(0, 0, 1000, 110, '#e86a10'); p.rect(0, 390, 1000, 500, '#e86a10'); p.t(500, 200, 'EDINBURGH', 'elite', 110, '#111111', 800); p.t(500, 310, 'TO CORROUR', 'elite', 100, '#111111', 800)

@lab(rough=.4)
def cards(p, i):
    p.rect(0, 0, 1000, p.h, '#f4f0e8'); p.rect(70, 70, 930, p.h - 70, '#b01a24', r=40)
    for k in range(-12, 20):
        p.line([(70 + k * 90, 70), (70 + k * 90 + 1200, 1270)], (255, 255, 255, 90), 10); p.line([(930 - k * 90, 70), (930 - k * 90 - 1200, 1270)], (255, 255, 255, 90), 10)
    p.frame(70, '#f4f0e8'); p.ell(500, p.h / 2, 220, c='#f4f0e8'); p.ell(500, p.h / 2, 170, c='#b01a24')

@lab(rough=.85)
def slip(p, i):
    p.rect(0, 0, 1000, p.h, '#f0d8d8'); p.rect(0, 0, 1000, 220, '#b01a1a'); p.t(500, 110, 'BETTING SLIP', 'archivo', 120, 'white', 880)
    for k in range(8): p.line([(60, 380 + k * 110), (940, 380 + k * 110)], '#c08080', 6)
    p.t(100, 340, '3.30 Ayr - Lucky Beggar', 'hand', 110, '#1a1a6a', 800, 'lm'); p.t(100, 450, '£50 win', 'hand', 120, '#1a1a6a', 600, 'lm')

@lab(rough=.85)
def bingo(p, i):
    p.rect(0, 0, 1000, p.h, '#f4ecd8')
    for r in range(3):
        for c in range(9):
            x, y = 50 + c * 100, 60 + r * 160; on = p.r.random() < .6
            p.rect(x, y, x + 100, y + 160, 'white' if on else '#d88a8a', '#333333', 5)
            if on:
                p.t(x + 50, y + 80, str(c * 10 + p.r.randint(1, 9)), 'archivo', 60, '#111111', 86)
                if p.r.random() < .5: p.ell(x + 50, y + 80, 42, c=(220, 30, 120, 150))


# ------------------------------------------------------------ machines
@lab('vhs', 'vhs2', rough=.45, bump=1)
def vhs(p, i):
    p.rect(0, 0, 1000, p.h, '#18181a'); p.rect(0, 0, 1000, 110, '#222224'); p.line([(0, 110), (1000, 110)], '#000000', 8)
    for x in (200, 800):
        p.rect(x - 120, 180, x + 120, 440, '#3a3a40', r=20); p.ell(x, 310, 110 if x < 500 else 70, c='#2a1a14'); p.ell(x, 310, 45, c='#d8d8d8'); p.ell(x, 310, 20, c='#111111')
    p.rect(350, 170, 650, 470, '#f0ece0'); p.rect(350, 170, 650, 220, '#c81a1a' if i == 0 else '#1a5ac8')
    p.t(500, 300, 'GOALS' if i == 0 else 'PRIVATE', 'marker', 80, '#1a1a1a', 270); p.t(500, 400, '100' if i == 0 else 'T + L', 'marker', 80, '#1a1a1a', 260)

@lab(rough=.5)
def vhsspine(p, i): p.rect(0, 0, 1000, p.h, '#f0ece0'); p.rect(0, 0, 120, p.h, '#c81a1a'); p.t(560, p.h / 2, '100 GREATEST GOALS', 'marker', 100, '#1a1a1a', 800)

@lab(rough=.35)
def vhscase(p, i):
    p.grad(0, p.h, '#1a6a2a', '#0a3a14'); p.rays(500, 1000, 16, (255, 255, 255, 25)); p.t(500, 260, '100', 'anton', 420, '#ffd820', 900)
    p.t(500, 580, 'GREATEST', 'anton', 200, 'white', 880); p.t(500, 800, 'GOALS', 'anton', 240, 'white', 800); ball(p, 500, 1280, 300)

@lab(rough=.4, bump=1.2)
def vcr(p, i):
    p.rect(0, 0, 1000, p.h, '#26262a'); p.rect(60, 30, 520, 110, '#141416', '#444448', 4); p.t(290, 70, 'VIDEO CASSETTE', 'archivo', 30, '#888890')
    p.rect(580, 30, 860, 110, '#050a08'); dots(p, 720, 72, '12:00', 64, '#40e0a0')
    for k in range(8): p.rect(60 + k * 58, 140, 108 + k * 58, 175, '#c81a1a' if k == 7 else '#55555a')
    for k in range(4): p.rect(580 + k * 72, 140, 640 + k * 72, 175, '#55555a')
    p.ell(930, 70, 30, c='#55555a'); p.ell(930, 155, 10, c='#ff2010')

@lab(rough=.4, bump=1)
def tvpanel(p, i):
    p.rect(0, 0, 1000, p.h, '#2a2a2c')
    for k in range(6): p.rect(560 + k * 65, 35, 610 + k * 65, 90, '#b8b8b8')
    for k in range(20): p.rect(40 + k * 20, 30, 50 + k * 20, 95, '#0c0c0c')
    p.t(500, 62, '14', 'archivo', 50, '#d8d8d8')

@lab('screen', 'screen2', 'screen3', rough=.1, bump=0, wear=0)
def screen(p, i):
    if i == 0:
        p.grad(0, 250, '#3a3a4a', '#6a5a6a')
        for _ in range(500): p.ell(p.r.uniform(0, 1000), p.r.uniform(0, 250), 10, c=p.r.choice(['#c8a080', '#a02a2a', '#e8e8e8', '#2a4a8a', '#555555']))
        p.grad(250, p.h, '#2a7a2a', '#4aa040')
        for k in range(5): p.poly([(k * 260 - 100, 250), (k * 260 + 30, 250), (k * 300 - 100, p.h), (k * 300 - 260, p.h)], (255, 255, 255, 25))
        p.line([(0, 330), (1000, 330)], 'white', 8); p.rect(600, 150, 900, 330, o='white', w=12)
        for x, y, c in ((250, 600, '#d82020'), (420, 520, '#f0f0f0'), (560, 640, '#d82020'), (750, 360, '#f0c020')): figure(p, x, y, 160, c, 'kick' if x == 420 else 'walk')
        p.ell(500, 590, 14, c='white'); p.rect(40, 40, 330, 110, '#101830'); p.t(185, 76, 'SCO 2 - 1', 'archivo', 50, 'white', 270)
    elif i == 1:
        for k, c in enumerate(('#e8e8e8', '#e8e020', '#20d8e0', '#20d020', '#d820d8', '#e02020', '#2020e0')): p.rect(k * 143, 0, k * 143 + 144, 560, c)
        for k in range(6): p.rect(k * 167, 560, k * 167 + 168, p.h, rgb('#ffffff', k / 5))
    else:
        p.grad(0, p.h, '#3a0a6a', '#c81a7a'); p.rays(500, 400, 20, (255, 220, 80, 60)); p.star(500, 380, 330, '#ffd820', 12, .7); p.t(500, 390, 'QUIZ!', 'bungee', 170, '#c81a1a', 480)
    scan(p)

def fruit(p, x, y, r, k):
    k %= 6
    if k == 0: p.line([(x - r * .4, y + r * .3), (x, y - r * .8), (x + r * .4, y + r * .3)], '#2a7a1a', r * .12); p.ell(x - r * .4, y + r * .4, r * .42, c='#d8101a'); p.ell(x + r * .4, y + r * .4, r * .42, c='#d8101a')
    if k == 1: p.ell(x, y, r * .95, r * .7, '#f0d010', '#a08000', 6)
    if k == 2: p.pie(x, y + r * .8, r, r * 1.7, 180, 360, '#e8b020'); p.rect(x - r, y + r * .5, x + r, y + r * .8, '#e8b020'); p.ell(x, y + r * .9, r * .2, c='#a07010')
    if k == 3: p.t(x, y, '7', 'alfa', r * 2.2, '#e0101a', stroke_width=8, stroke_fill='#111111')
    if k == 4: p.rect(x - r, y - r * .5, x + r, y + r * .5, '#111111', r=10); p.t(x, y, 'BAR', 'archivo', r * .8, 'white', r * 1.8)
    if k == 5: p.ell(x, y, r * .85, c='#7a2a9a'); p.ell(x + r * .3, y - r * .8, r * .4, r * .2, '#3a9a2a')

@lab(rough=.15, bump=.2, wear=0)
def fruit1(p, i):
    p.grad(0, p.h, '#2a0a6a', '#a00a5a'); p.rays(500, 200, 18, (255, 200, 40, 50))
    p.t(500, 130, 'GOLD RUSH', 'bungee', 150, '#ffd820', 900, stroke_width=10, stroke_fill='#c8101a'); p.t(500, 270, '£10 JACKPOT', 'archivo', 90, 'white', 700)
    for k in range(16):
        t = k / 16 * 2 * math.pi; x, y = 500 + 380 * math.cos(t), 760 + 380 * math.sin(t)
        p.rect(x - 75, y - 50, x + 75, y + 50, ['#e81a1a', '#1a8ae8', '#20b040', '#f0a010'][k % 4], 'white', 6, r=14); p.t(x, y, ['£1', '£2', '£5', 'NUDGE', '£10', 'WIN'][k % 6], 'archivo', 44, 'white', 130)
    p.ell(500, 760, 200, c='#111133', o='#ffd820', w=16); p.t(500, 700, 'HI', 'bungee', 110, '#ff4040'); p.t(500, 830, 'LO', 'bungee', 110, '#40c0ff')
    for k in range(20): p.ell(30 + k * 49, 1220, 16, c='#fff0a0' if k % 2 else '#ff8020')

@lab(rough=.15, bump=.2, wear=0)
def fruit2(p, i):
    p.grad(0, p.h, '#0a1a5a', '#1a0a3a')
    for r in range(4):
        for c in range(2):
            x, y = 60 + c * 480, 70 + r * 120
            for k in range(3): fruit(p, x + 40 + k * 80, y, 34, r + c * 2 + 2)
            p.t(x + 330, y, ['£10', '£5', '£3', '£2', '£1', '80p', '60p', '40p'][c * 4 + r], 'archivo', 60, '#ffd820', 150)

@lab(rough=.2, bump=0, wear=0)
def reels(p, i):
    p.rect(0, 0, 1000, p.h, '#111111')
    for k in range(3):
        x = 30 + k * 325; p.rect(x, 10, x + 290, p.h - 10, '#f4f0e4')
        for j in range(3): fruit(p, x + 145, 50 + j * 137, 55, [3, 0, 3][k] if j == 1 else k + j * 2 + 1)
    a = p.arr(); y = np.linspace(-1, 1, p.H)[:, None, None]; p.put(a * (1 - .6 * y ** 2)); p.line([(0, p.h / 2), (1000, p.h / 2)], (255, 0, 0, 120), 5)

@lab(rough=.2, bump=1.5)
def buttons(p, i):
    p.rect(0, 0, 1000, p.h, '#1a1a1e')
    for k, (t, c) in enumerate((('HOLD', '#e8a010'), ('HOLD', '#e8a010'), ('HOLD', '#e8a010'), ('COLLECT', '#2080e0'), ('START', '#20b040'))):
        x = 20 + k * 196; p.rect(x, 30, x + 176, 158, c, 'white', 6, r=14); p.t(x + 88, 95, t, 'archivo', 50, 'white', 150)

def keys(p, x0, y0, w, c='#c8c8c8', fg='#111111'):
    for k, t in enumerate('123456789*0#'):
        x, y = x0 + (k % 3) * w, y0 + (k // 3) * w; p.rect(x + w * .08, y + w * .08, x + w * .92, y + w * .92, c, '#333333', w * .06, r=w * .12); p.t(x + w / 2, y + w / 2, t, 'archivo', w * .55, fg)

@lab(rough=.4, metal=.5, bump=1.5, wear=.6)
def payphone(p, i):
    p.grad(0, p.h, '#a8acb0', '#80848a'); p.rect(420, 80, 920, 420, '#e8e8e0', '#333333', 10); p.rect(420, 80, 920, 170, '#1a3a8a'); p.t(670, 126, 'PAYPHONE', 'archivo', 64, 'white', 440)
    p.lines(460, 210, 880, 5, '#555555', 40, 14); p.rect(480, 480, 860, 600, '#6a8a50', '#222222', 12); p.t(670, 542, '0.20', 'archivo', 80, '#1a2a10')
    keys(p, 490, 660, 120); p.rect(120, 100, 340, 900, '#3a3c40', r=30); p.rect(150, 1000, 310, 1040, '#111111'); p.t(230, 960, 'COINS', 'archivo', 50, '#111111')
    p.rect(120, 1200, 400, 1450, '#222222', '#555555', 14, r=20); p.rect(500, 1250, 880, 1300, '#111111'); p.t(690, 1360, 'CARD', 'archivo', 60, '#111111')

@lab(rough=.3)
def phonesign(p, i):
    p.rect(0, 0, 1000, p.h, '#1a4aa8'); p.arc(130, 120, 70, 60, 180, 360, '#ffd820', 30); p.rect(50, 110, 100, 160, '#ffd820'); p.rect(160, 110, 210, 160, '#ffd820'); p.t(590, 108, 'Telephone', 'archivo', 130, 'white', 720)

@lab(rough=.4, bump=1.5)
def keypad(p, i): p.rect(0, 0, 1000, p.h, '#cfc6b0'); keys(p, 20, 30, 320, '#f0ece0')

def cone_(p, x, y, r):
    p.ell(x, y, r, c='#151517', o='#8a8c90', w=r * .06)
    for k in range(8): p.ell(x, y, r * (.9 - k * .08), o='#2c2c30', w=r * .03)
    p.ell(x, y, r * .3, c='#3a3a40'); p.ell(x - r * .08, y - r * .08, r * .1, c='#6a6a70')

@lab(rough=.5, bump=2)
def speaker(p, i):
    p.rect(0, 0, 1000, 1000, '#1a1a1c'); cone_(p, 500, 500, 480)
    for k in range(0, 1000, 40): p.line([(k, 0), (k, 1000)], (0, 0, 0, 90), 10); p.line([(0, k), (1000, k)], (0, 0, 0, 90), 10)

@lab(rough=.4, metal=.3, bump=1.5)
def boombox(p, i):
    p.grad(0, p.h, '#3a3c42', '#1c1c20'); cone_(p, 170, 250, 150); cone_(p, 830, 250, 150)
    p.rect(340, 30, 660, 110, '#0c0c10'); p.line([(360, 70), (640, 70)], '#e0a020', 4)
    for k in range(14): p.line([(360 + k * 21, 55), (360 + k * 21, 85)], '#e0a020', 3)
    p.line([(520, 40), (520, 100)], '#ff2010', 6)
    for x in (345, 505):
        p.rect(x, 140, x + 150, 300, '#101012', '#77777c', 5); p.rect(x + 25, 180, x + 125, 250, '#c8c0a8'); p.ell(x + 55, 215, 12, c='#111111'); p.ell(x + 95, 215, 12, c='#111111')
        for k in range(5): p.rect(x + k * 30, 320, x + k * 30 + 26, 370, '#b8bcc0')
    for k in range(10): p.rect(350 + k * 31, 395, 372 + k * 31, 410, '#30e060' if k < 6 else '#f0c020' if k < 8 else '#f02010')

@lab(rough=.1, bump=0, wear=0)
def monitor(p, i):
    p.rect(0, 0, 1000, p.h, '#0a1a8a'); p.rect(0, 0, 1000, 70, '#a8a8a8'); p.t(500, 36, 'PROPERTY REGISTER v2.1', 'elite', 56, '#0a1a8a', 900)
    for k, t in enumerate(('REF 0412  2 BED FLAT', 'HOLLOWAY RD  N7', 'RENT  £180 PW', 'STATUS: AVAILABLE', '', 'REF 0413  STUDIO', 'ARCHWAY  N19', '> _')): p.t(60, 130 + k * 72, t, 'elite', 60, '#f0f040' if k == 3 else '#e0e0e0', 880, 'lm')
    scan(p, .25)

@lab(rough=.5, bump=2)
def keyboard(p, i):
    p.rect(0, 0, 1000, p.h, '#b8b09c')
    for r in range(5):
        for c in range(18):
            if r == 4 and 3 < c < 10: continue
            x, y = 25 + c * 53 + (20 if c > 13 else 0), 30 + r * 65; p.rect(x, y, x + 46, y + 56, '#e4dcc8' if c < 14 else '#a8a090', '#6a6458', 4, r=6)
    p.rect(237, 290, 548, 346, '#e4dcc8', '#6a6458', 4, r=6)

@lab(rough=.35, metal=.7, bump=1.5)
def coin(p, i):
    p.rect(0, 0, 1000, 1000, '#a8acb0'); p.border(30, '#55585c', 20); p.rect(250, 200, 750, 500, '#707478', '#333333', 14); p.rect(470, 250, 530, 450, '#111111'); p.t(500, 680, '50p', 'archivo', 200, '#111111'); p.t(500, 860, 'PER GAME', 'archivo', 100, '#111111', 700)

@lab('locker', 'locker2', 'locker3', rough=.45, metal=.2, bump=1.5, wear=.8)
def locker(p, i):
    p.rect(0, 0, 1000, p.h, '#6a7a84'); p.border(0, '#2a3238', 24); p.border(60, '#7e8e98', 10)
    for k in range(5): p.rect(250, 150 + k * 60, 750, 180 + k * 60, '#1e2428', r=14); p.rect(250, 1150 + k * 50, 750, 1175 + k * 50, '#1e2428', r=12)
    p.rect(330, 520, 670, 700, '#e8e4d8', '#222222', 10); p.t(500, 612, ['17', '42', '108'][i], 'archivo', 130, '#111111', 300)
    p.rect(760, 620, 900, 900, '#b8bcc0', '#333333', 10); p.rect(815, 660, 845, 760, '#111111'); p.ell(830, 830, 40, c='#c8a040'); p.rect(822, 805, 838, 855, '#111111')
    p.rect(250, 800, 650, 1000, '#e8c020'); p.t(450, 860, '£1', 'archivo', 90, '#111111'); p.t(450, 950, 'PER 24 HRS', 'archivo', 50, '#111111', 360)

@lab(rough=.4)
def luggage(p, i): p.rect(0, 0, 1000, p.h, '#1a2a5a'); p.t(500, p.h / 2 + 4, 'LEFT LUGGAGE', 'archivo', 110, 'white', 920)

@lab(rough=.85)
def chart(p, i):
    p.rect(0, 0, 1000, p.h, '#f2f0e8'); p.t(500, 110, 'OBSERVATION', 'archivo', 110, '#1a3a7a', 860)
    for k in range(12): p.line([(80, 250 + k * 60), (920, 250 + k * 60)], '#a0b0c8', 5); p.line([(80 + k * 76, 250), (80 + k * 76, 910)], '#a0b0c8', 5)
    p.line([(80 + k * 76, 600 + 200 * math.sin(k * 1.3) * (1 - k / 14)) for k in range(12)], '#c81a1a', 14); p.lines(80, 1000, 900, 6, '#555555', 55, 16)

@lab(rough=.95, wear=.6)
def chalk(p, i):
    p.rect(0, 0, 1000, p.h, '#1e2622'); a = p.arr() + (p.nz(6, 4)[..., None] * .08); p.put(a)
    p.t(500, 190, 'Today', 'marker', 220, '#f0e8a0', 800); p.line([(150, 340), (850, 330)], '#f0f0f0', 14)
    for k, (a_, b_) in enumerate((('Soup', '£1.50'), ('Roll & sausage', '90p'), ('Fry up', '£2.80'), ('Tea', '50p'), ('Milkshake', '£1.20'))):
        p.t(90, 480 + k * 170, a_, 'hand', 140, '#eeeeee', 560, 'lm'); p.t(910, 480 + k * 170, b_, 'hand', 140, '#f0a0a0', 240, 'rm')
    p.t(500, 1370, 'Come on in!', 'marker', 130, '#a0d0f0', 800)

@lab(rough=.4)
def tolet(p, i):
    p.rect(0, 0, 1000, p.h, '#f4f4f0'); p.rect(0, 0, 1000, 420, '#1a5a3a'); p.t(500, 215, 'TO LET', 'archivo', 260, 'white', 880); p.t(500, 530, 'HART & LLOYD', 'dmserif', 130, '#1a5a3a', 880); p.t(500, 660, '0171 555 0188', 'archivo', 90, '#222222', 800)

@lab(rough=.4, wear=.2)
def carrier(p, i):
    p.rect(0, 0, 1000, p.h, '#ecece8'); p.rect(0, 150, 1000, 260, '#2a6ac8'); p.rect(0, 300, 1000, 340, '#2a6ac8'); p.t(500, 600, 'Thank', 'pacifico', 230, '#d82a2a', 800); p.t(500, 860, 'You!', 'pacifico', 230, '#d82a2a', 800)

@lab(rough=.6)
def sport(p, i):
    p.rect(0, 0, 1000, p.h, '#1c2a50')
    for k in range(3): p.poly([(60 + k * 70, 280), (130 + k * 70, 60), (170 + k * 70, 60), (100 + k * 70, 280)], '#e8e8e8')
    p.t(640, 175, 'STRADA', 'archivo', 170, '#e8e8e8', 620)

@lab(rough=.95, bump=1.5, wear=1)
def mattress(p, i):
    p.rect(0, 0, 1000, p.h, '#c8bca0')
    for k in range(0, 1000, 100): p.rect(k + 20, 0, k + 40, p.h, '#7a8aa0'); p.rect(k + 55, 0, k + 62, p.h, '#7a8aa0')
    for r in range(9):
        for c in range(4): p.ell(125 + c * 250 + (60 if r % 2 else 0) - 30, 120 + r * 220, 22, c='#8a7c64')
    a = p.arr(); n = p.nz(4, 11); n2 = p.nz(12, 12); y, x = np.mgrid[0:p.H, 0:p.W] / np.array([p.H, p.W])[:, None, None]
    st = ss(.55, .7, n * .7 + n2 * .3 + .25 * np.exp(-((x - .5) ** 2 + (y - .5) ** 2) / .05)); ring = ss(.52, .56, n * .7 + n2 * .3 + .25 * np.exp(-((x - .5) ** 2 + (y - .5) ** 2) / .05)) - st
    a = mix(a, a * np.array([.72, .6, .4]), st * .7); a = a * (1 - .25 * np.clip(ring, 0, 1))[..., None]
    p.put(a * (.85 + .2 * n2[..., None]))

@lab(rough=.95, bump=1.5, wear=1)
def ticking(p, i):
    p.rect(0, 0, 1000, p.h, '#b8ac90')
    for k in range(0, 1000, 40): p.rect(k, 0, k + 10, p.h, '#6a7a90')
    p.rect(0, 0, 1000, 14, '#8a7c64'); p.rect(0, p.h - 14, 1000, p.h, '#8a7c64')

@lab(rough=.4, wear=1)
def sticker(p, i):
    p.rect(0, 0, 1000, 1000, '#5a3a24'); p.ell(300, 300, 250, c='#e8c040', o='#a01a1a', w=30); p.t(300, 300, 'PARIS', 'alfa', 130, '#a01a1a', 400)
    p.rect(450, 520, 950, 900, '#2a6aa0', 'white', 20, r=40); p.t(700, 710, 'ROMA', 'alfa', 150, 'white', 420); p.star(250, 760, 200, '#c83a2a', 8, .7)

@lab(rough=.6, wear=1)
def bin(p, i): p.rect(0, 0, 1000, p.h, '#3c4440'); p.t(500, 380, '27', 'marker', 520, '#e8e8e0', 800)

@lab(rough=.3, metal=1, bump=1.5)
def plate(p, i): p.rect(0, 0, 1000, p.h, '#c8a050'); p.border(25, '#7a5a20', 14); p.lines(200, 150, 800, 4, '#6a4a18', 60, 22)

@lab(rough=.6, metal=.5, bump=2)
def weight(p, i):
    p.rect(0, 0, 1000, 1000, '#2a2a2c'); p.ell(500, 500, 480, o='#4a4a4e', w=40); p.ell(500, 500, 110, c='#8a8a8e'); p.ell(500, 500, 60, c='#111111'); p.t(500, 260, '10 KG', 'archivo', 150, '#8a8a8e', 500); p.t(500, 750, 'BARBELL CO', 'archivo', 80, '#6a6a6e', 500)


@lab(rough=.95, bump=1)
def cot(p, i):
    p.rect(0, 0, 1000, 1000, '#e8e4dc')
    for r in range(6):
        for c in range(6): p.star(80 + c * 170 + (80 if r % 2 else 0), 80 + r * 170, 40, ['#8ab0d8', '#e8c870', '#d8a0b0'][(r + c) % 3])

@lab(rough=.4)
def stop(p, i):
    p.rect(0, 0, 1000, 1000, '#f0f0ec'); p.ell(500, 420, 330, o='#c81a1a', w=120); p.rect(80, 350, 920, 490, '#1a2a7a'); p.t(500, 422, 'BUS STOP', 'archivo', 110, 'white', 760); p.t(500, 880, '16  22  25', 'archivo', 130, '#111111', 800)

@lab(rough=.3)
def exit(p, i): p.rect(0, 0, 1000, p.h, '#1a9a4a'); p.t(500, p.h / 2 + 8, 'EXIT', 'archivo', 280, 'white', 800)

@lab(rough=.5, wear=.8)
def tray(p, i):
    p.rect(0, 0, 1000, 1000, '#1a1a1a'); p.ell(500, 500, 400, o='#c8a040', w=20); p.t(500, 450, 'CALDER', 'alfa', 170, '#c8a040', 640); p.t(500, 620, 'BREWERY', 'bebas', 120, '#c8a040')

@lab(rough=.2, bump=1)
def dial(p, i):
    p.rect(0, 0, 1000, 1000, '#222222'); p.ell(500, 500, 470, c='#e8e8e0')
    for k in range(11): a = 2.4 + k * .46; p.line([(500 + 340 * math.cos(a), 500 + 340 * math.sin(a)), (500 + 430 * math.cos(a), 500 + 430 * math.sin(a))], '#111111', 24)
    p.line([(500, 500), (300, 260)], '#c81a1a', 30); p.ell(500, 500, 50, c='#111111')

@lab('keys', rough=.4, bump=1)
def fob(p, i): p.rect(0, 0, 1000, 1000, '#d8a020'); p.t(500, 520, '42', 'archivo', 480, '#111111', 800)

@lab(rough=.8)
def files(p, i):
    p.rect(0, 0, 1000, p.h, '#d8c090'); p.rect(250, 60, 750, 270, '#f4f0e4', '#555555', 6); p.t(500, 165, 'LETTINGS', 'elite', 110, '#111111', 440)


@lab(rough=.3)
def timetable(p, i):
    p.rect(0, 0, 1000, p.h, '#f0f0ea'); p.rect(0, 0, 1000, 260, '#7a1c26'); p.t(500, 135, '16  LEITH', 'archivo', 150, 'white', 880)
    for r in range(16):
        for c in range(6): p.rect(80 + c * 145, 340 + r * 80, 180 + c * 145, 380 + r * 80, '#333333' if c else '#7a1c26')


def build():
    col = np.full((S, S, 3), .3, np.float32); H = np.full((S, S), .5, np.float32); R = np.full((S, S), .5, np.float32); M = np.zeros((S, S), np.float32)
    nz = noise(512, 16, 3, 4)
    for n, (k, (x, y, w, h)) in enumerate(BOX.items()):
        fn, i, rough, metal, bump, wear = L[k]
        p = Pic(w / h, '#808080', w * 2, seed=n + 7); fn(p, i); a = arr(p.im, (w, h))
        if wear: a = A.age(a, n, wear * .6, False)
        l = lum(a); g = np.roll(np.tile(nz, (2, 2)), n * 37, 0)[:h, :w]
        sl = np.s_[y:y + h, x:x + w]
        col[sl] = a; H[sl] = np.clip(.5 + (l - l.mean()) * bump * .5 + (g - .5) * .05 * bump, 0, 1)
        R[sl] = np.clip(rough + (g - .5) * .15 * (rough > .2), .05, 1); M[sl] = metal
    # bleed into the gutters
    mask = np.zeros((S, S), bool)
    for x, y, w, h in BOX.values(): mask[y:y + h, x:x + w] = True
    _, (iy, ix) = ndimage.distance_transform_edt(~mask, return_indices=True)
    col, H, R, M = col[iy, ix], H[iy, ix], R[iy, ix], M[iy, ix]
    save(col, f'{OUT}/tex/labels.webp', 84)
    h2, r2, m2 = rs(H, 1024), rs(R, 1024), rs(M, 1024)
    save(np.dstack([normal_from(h2, 1.5)[..., :2], r2]), f'{OUT}/tex/labels_n.webp', 78)
    ao = np.clip(1 - np.maximum(ndimage.gaussian_filter(h2, 4) - h2, 0) * 2, .5, 1)
    save(np.dstack([h2, ao, m2]), f'{OUT}/tex/labels_h.webp', 75)
    return col


if __name__ == '__main__':
    build()
