"""Paints the atlas of one-off surfaces: dials, papers, pictures, rugs, labels, inlays and cut-outs.
atlas.webp colour and coverage, atlas_n.webp normal x, y and height, atlas_m.webp roughness, metalness and occlusion.
Writes atlas.json with the rectangle of every tile.   python3 art.py"""
import json, sys, os
from paint import *

TILES = {}
def tile(w, h, **kw):
    def deco(fn): TILES[fn.__name__] = (w, h, kw, fn); return fn
    return deco
def add(name, w, h, fn, **kw): TILES[name] = (w, h, kw, fn)

PAPER, INK, GOLD = '#e2d8bc', '#2a2420', '#c8a04a'
ROMAN = 'XII I II III IV V VI VII VIII IX X XI'.split()


def fit(im, w, h, cx=.5, cy=.5): return ImageOps.fit(im, (w * K, h * K), Image.LANCZOS, centering=(cx, cy))


# ------------------------------------------------------------------ dials
def clockface(t, roman=False, bg='#e6dcc0', ink='#1c1814', f='serifb'):
    c = t.w / 2; R = c
    t.ell(c, c, R * .98, bg); t.ell(c, c, R * .93, ink, w=1.5); t.ell(c, c, R * .86, ink, w=1)
    for i in range(60):
        a = i / 60 * TAU; r0 = R * (.86 if i % 5 == 0 else .89)
        t.line([(c + r0 * math.sin(a), c - r0 * math.cos(a)), (c + R * .93 * math.sin(a), c - R * .93 * math.cos(a))], ink, 3 if i % 5 == 0 else 1)
    for i in range(12):
        a = i / 12 * TAU; r = R * .7; x, y = c + r * math.sin(a), c - r * math.cos(a)
        if roman: t.text(x, y, ROMAN[i], 'serifb', R * .2, ink, rot=-i * 30)
        else: t.text(x, y, str(i or 12), f, R * .25, ink)
    t.age(.25, 0)


@tile(256, 256, bg='#e6dcc0', rough=.35)
def clock(t): clockface(t); t.text(128, 165, 'REGULATOR', 'serif', 10, '#4a4034')


@tile(256, 256, bg='#a88440', rough=.4, metal=.8)
def clock2(t):
    for sx in (30, 226):
        for sy in (30, 226): t.line(spiral(sx, sy, 26, 2.5), '#6a4c20', 4, h=.8)
    t.ell(128, 128, 118, '#b89a58', m=1, h=.7); t.ell(128, 128, 112, '#ddd6c0', m=.3, r=.45)
    c = 128
    for i in range(12):
        a = i / 12 * TAU; t.text(c + 90 * math.sin(a), c - 90 * math.cos(a), ROMAN[i], 'serifb', 22, '#1c1814', rot=-i * 30, m=0)
    t.ell(c, c, 108, '#1c1814', w=1.5); t.ell(c, c, 74, '#1c1814', w=1.5); t.ell(c, c, 72, '#b89a58', m=1)
    t.line(spiral(c, c, 60, 5, 300), '#8a6c30', 2, h=.4)
    for x in (100, 156): t.ell(x, 150, 6, '#151210', m=0, h=.1)
    t.age(.3, .4)


@tile(192, 192, bg='#141210', rough=.25)
def dial(t):
    c = 96; t.ell(c, c, 94, '#1a1816')
    L = ['', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PRS', 'TUV', 'WXY', 'Z']
    for i in range(10):
        a = math.radians(60 - i * 27); x, y = c + 70 * math.sin(a), c - 70 * math.cos(a)
        t.ell(x, y, 14.5, '#d8d0b8', r=.4, h=.3)
        t.text(x, y + 3, str((i + 1) % 10), 'serifb', 15, '#141210'); t.text(x, y - 8, L[i], 'sans', 7, '#141210')
    t.ell(c, c, 40, '#c8b890', m=1, r=.3); t.ell(c, c, 36, '#e0d8c0', m=0, r=.5)
    t.text(c, c - 12, 'EXCHANGE', 'serifb', 9, '#7a1c14'); t.text(c, c + 2, 'KL 5-0614', 'serifb', 12, '#1c1814'); t.text(c, c + 15, 'TELEPHONE', 'serif', 8, '#3a3430')


@tile(160, 160, bg='#c8a860', rough=.3)
def radio(t):
    c = 80; t.ell(c, c, 78, '#d8bc78'); t.ell(c, c, 74, '#5a3a18', w=2); t.ell(c, c, 50, '#5a3a18', w=1)
    for i in range(41):
        a = math.radians(-140 + i * 7); r0 = 56 if i % 5 == 0 else 62
        t.line([(c + r0 * math.sin(a), c - r0 * math.cos(a)), (c + 70 * math.sin(a), c - 70 * math.cos(a))], '#3a2410', 2 if i % 5 == 0 else 1)
    for i, n in enumerate(['55', '60', '70', '80', '100', '120', '140', '160']):
        a = math.radians(-130 + i * 37); t.text(c + 41 * math.sin(a), c - 41 * math.cos(a), n, 'sans', 11, '#7a1c14')
    t.line([(c, c), (c + 40, c - 55)], '#a01810', 3); t.ell(c, c, 22, '#b08a48'); t.age(.3, 0)


@tile(128, 128, bg='#8a7448', rough=.9, height=.4)
def cloth(t):
    """Loudspeaker cloth."""
    x, y = t.grid(); w = (np.sin(x * 1.6) * np.sin(y * 1.6)); s = .5 + .5 * np.sin(x * .2)
    d = (np.abs(((x + y) % 16) - 8) < 1.5) | (np.abs(((x - y) % 16) - 8) < 1.5)
    t.put(C('#8a7044') * (.75 + .2 * w[..., None] + .15 * s[..., None]) * np.where(d, .7, 1.)[..., None]); t.put(.5 + .3 * w, 'h')


@tile(96, 96, bg='#d8d0b8', rough=.3)
def gauge(t):
    c = 48; t.ell(c, c, 46, '#dcd4bc')
    for i in range(21):
        a = math.radians(-130 + i * 13); r0 = 30 if i % 5 == 0 else 35
        t.line([(c + r0 * math.sin(a), c - r0 * math.cos(a)), (c + 41 * math.sin(a), c - 41 * math.cos(a))], '#a01810' if i > 15 else INK, 2 if i % 5 == 0 else 1)
    t.line([(c, c), (c + 22, c - 26)], INK, 2.5); t.ell(c, c, 4, INK); t.text(c, c + 20, 'PRESSURE', 'sans', 8, INK); t.age(.3, 0)


@tile(192, 96, bg='#b08a48', rough=.35, metal=1)
def lift(t):
    """Half-moon floor indicator."""
    c, b = 96, 92
    t.ell(c, b, 90, '#c8a458', h=.7); t.ell(c, b, 84, '#2a2014', m=.3, h=.4)
    for i in range(9):
        a = math.radians(-80 + i * 20); t.text(c + 68 * math.sin(a), b - 68 * math.cos(a), str(i + 1) if i else 'G', 'deco', 15, '#e0c070', m=1, h=.7)
        t.line([(c + 50 * math.sin(a), b - 50 * math.cos(a)), (c + 56 * math.sin(a), b - 56 * math.cos(a))], '#e0c070', 2, m=1)
    a = math.radians(40); t.poly([(c - 4, b), (c + 4, b), (c + 58 * math.sin(a), b - 58 * math.cos(a))], '#e8d090', m=1, h=.9)


@tile(192, 192, bg='#b89a58', rough=.3, metal=1)
def lens(t):
    c = 96; t.ell(c, c, 95, '#c0a060'); t.ell(c, c, 92, '#6a5028', w=1.5, h=.3); t.ell(c, c, 66, '#6a5028', w=1.5, h=.3)
    t.ring_text(c, c, 79, 'ANASTIGMAT  F 3.5', -80, 80, 'serifb', 15, '#2a2010', m=0, h=.3)
    t.ring_text(c, c, 79, 'No 614  100mm', 130, 230, 'serifb', 13, '#2a2010', m=0, h=.3)
    t.ell(c, c, 64, '#202838', m=0, r=.05)
    x, y = t.grid(); r = np.hypot(x - c, y - c) / 64; col = t.get()
    g = np.dstack([.25 + .3 * (1 - r), .3 + .35 * (1 - r), .55 + .4 * (1 - r)]) * (.8 + .2 * np.sin(r * 18))[..., None]
    t.put(np.where((r < 1)[..., None], g, col))


# ------------------------------------------------------------------ hero papers
def tinted_beach():
    """A linen-postcard colouring of an old seaside photograph."""
    x0, y0, x1, y1 = .04, .1, .96, .93
    im = art('beach', (x0, y0, x1, y1)); g = A(im.convert('L')); H, W = g.shape
    y, x = np.mgrid[0:H, 0:W] / np.array([H, W], np.float32)[:, None, None]
    X, Y = x0 + x * (x1 - x0), y0 + y * (y1 - y0)
    d = np.clip((g - .25) / .6, 0, 1.2)[..., None]
    hz = .545
    sky = mix(C('#1f6cc4'), C('#bfe0f4'), (ss(.2, hz, Y) ** 1.3)[..., None])
    cl = ss(.52, .75, noise(W, 4, 4, 5, fy=6, H=H)) * ss(hz, .35, Y); sky = mix(sky, C('#ffffff'), cl[..., None] * .85)
    shore = .35 + (Y - .6) * .8 + .02 * np.sin(Y * 30)
    wet = ss(-.01, .02, X - shore) * ss(.565, .58, Y)
    sea = mix(C('#1c5fa8'), C('#38a4c0'), ss(.57, .9, Y)[..., None]) * (.45 + .7 * d)
    sea = mix(sea, C('#f6faf8'), (ss(.84, .92, g) * ss(.2, .02, X - shore))[..., None])
    sand = C('#e8c890') * (.55 + .5 * d)
    town = mix(C('#c8643c'), C('#e8dcc0'), ss(.6, .8, g)[..., None]) * (.35 + .9 * d)
    land = mix(town, sand, ss(.58, .62, Y)[..., None])
    ground = mix(land, sea, wet[..., None])
    built = np.maximum(ss(.80, .72, g), ss(hz - .01, hz, Y))
    return I(mix(sky, ground, built[..., None]))


@tile(384, 256, bg='#f0e8d0', rough=.4)
def postcard(t):
    t.paste(tinted_beach(), 6, 6, 378, 250)
    # a long pier on piles
    f = lambda u: (200 + u * 180, 178 + u * 30)
    for i in range(13):
        x, y = f(i / 12); k = .6 + i / 12
        t.line([(x, y), (x, y + 16 * k + 4)], '#4a3426', 2.5 * k); t.line([(x, y - 12 * k), (x, y)], '#6a5040', 1.5)
    t.line([(200, 171), (380, 190)], '#6a5040', 2)
    t.poly([(200, 176), (380, 200), (380, 210), (200, 180)], '#8a6a50'); t.poly([(200, 180), (380, 210), (380, 215), (200, 182)], '#5a4030')
    for i in range(14):
        a = i / 14 * TAU; t.poly([(46 + 22 * math.cos(a - .15), 44 + 22 * math.sin(a - .15)), (46 + 40 * math.cos(a), 44 + 40 * math.sin(a)), (46 + 22 * math.cos(a + .15), 44 + 22 * math.sin(a + .15))], '#f8c020')
    t.ell(46, 44, 24, '#f8c820'); t.ell(38, 39, 2.6, 4.5, '#a04a10'); t.ell(54, 39, 2.6, 4.5, '#a04a10'); t.arc(46, 46, 13, 20, 160, '#a04a10', 3)
    t.text(160, 30, 'Greetings from', 'script', 21, '#f8f0e0', rot=7)
    t.text(222, 82, 'Shell Beach', 'script', 60, '#d82818', rot=7, stroke=2.5, sc='#f8e8b0', fit=290)
    t.grain(.05); t.age(.12, .2)


@tile(192, 128, bg=PAPER, rough=.8)
def postback(t):
    t.text(96, 14, 'POST CARD', 'serifb', 14, '#3a4a3a'); t.line([(96, 28), (96, 118)], '#3a4a3a', 1)
    t.rect(150, 26, 180, 60, '#3a4a3a', w=1); t.rect(154, 30, 176, 56, '#a83a2a'); t.ell(165, 43, 7, '#e8d8b0')
    for i in range(4): t.line([(106, 72 + i * 13), (182, 72 + i * 13)], '#6a7060', 1)
    handwrite(t, 10, 36, 90, 118, 13, '#2a3058', sz=13); t.text(110, 67, 'J. Murdoch', 'hand', 14, '#2a3058', anchor='lm'); t.age(.3, .4)


def crayon_fish(t, x, y, s, c, flip=1, eye=True):
    R = t.R; f = lambda u, v: (x + u * s * flip, y + v * s)
    body = [f(-1, 0), f(-.5, -.5), f(.2, -.55), f(.7, -.15), f(1.2, -.55), f(1.1, 0), f(1.2, .55), f(.7, .15), f(.2, .55), f(-.5, .5), f(-1, 0)]
    t.poly(body, tuple(min(255, v + 90) for v in rgb(c)))
    for i in range(9):
        u = -.8 + i * .17; hh = .45 * math.sin((u + 1) / 1.8 * math.pi); t.line(wobble([f(u, -hh), f(u + .12, hh)], R, 1), c, 2.5)
    t.line(wobble(body, R, 1.2), c, 3)
    t.line(wobble([f(-.2, -.5), f(.1, -.95), f(.4, -.45)], R, 1), c, 2.5)
    if eye: t.ell(*f(-.5, -.1), s * .16, '#f4f0e4'); t.ell(*f(-.5, -.1), s * .16, '#202040', w=1.5); t.ell(*f(-.52, -.1), s * .07, '#202040')


def shell(t, x, y, s, c='#e0a070'):
    pts = [(x, y + s * .6)] + [(x + s * math.cos(a), y + s * .6 - s * 1.3 * math.sin(a)) for a in np.linspace(.3, math.pi - .3, 12)]
    t.poly(pts, c)
    for p in pts[1:]: t.line([(x, y + s * .6), p], '#a06040', 1.5)


@tile(384, 288, bg='#8aa0a8', rough=.75)
def guide(t):
    """The child's scrapbook cover: a collage of cut-out sea life round a hand-lettered label."""
    R = t.R
    for _ in range(26):
        x, y, w, h = R.uniform(-20, 360), R.uniform(-20, 270), R.uniform(40, 110), R.uniform(30, 90)
        c = R.choice(['#6a90b0', '#c8b890', '#d8a040', '#4a6a90', '#a8b8a0', '#c87050', '#e0d8c0', '#7a8a60'])
        t.poly([(x, y + R.uniform(0, 10)), (x + w, y), (x + w - R.uniform(0, 10), y + h), (x + 5, y + h - 5)], c, h=R.uniform(.5, .6))
    for i, (x, y, s) in enumerate([(60, 50, 34), (320, 60, 30), (70, 230, 36), (310, 225, 38), (190, 250, 22), (200, 36, 20), (40, 140, 22), (345, 140, 24)]):
        crayon_fish(t, x, y, s, ['#e06020', '#2a5aa0', '#d8a020', '#3a7a50'][i % 4], 1 if i % 2 else -1)
    for x, y in ((130, 40), (270, 30), (130, 245), (250, 250), (25, 190), (360, 190)): shell(t, x, y, 16, R.choice(['#f0c0a0', '#f0e0c0', '#e8a080']))
    for x, y in ((110, 200), (285, 100)):
        t.poly([(x + (22 if i % 2 == 0 else 9) * math.cos(i * math.pi / 5), y + (22 if i % 2 == 0 else 9) * math.sin(i * math.pi / 5)) for i in range(10)], '#e05030')
    t.poly([(92, 82), (296, 74), (300, 204), (88, 210)], '#ece4cc', h=.7)
    t.text(192, 118, 'Guide to', 'child', 40, '#2a2a40', rot=2); t.text(192, 160, 'Shell Beach', 'child', 46, '#2a2a40', rot=2, fit=190)
    t.text(200, 194, 'by Johnny M.', 'child', 18, '#3a3a50', rot=2)
    for y in (50, 144, 238): t.ell(16, y, 6, '#b0a080', m=1, h=.9, r=.3)
    t.grain(.08); t.age(.3, .5); t.soft('h', .7)


def page(t):
    t.rect(0, 0, t.w, t.h, '#e8e0c8')


@tile(384, 288, bg='#e8e0c8', rough=.85)
def guidepage(t):
    R = t.R; t.rect(14, 14, 370, 274, '#f4f0e4')
    t.rect(24, 20, 360, 58, '#f0dca0'); t.text(190, 40, 'Under the sea', 'child', 36, '#2a4aa0', rot=1)
    scribble(t, 28, 66, 356, 262, '#8ab0e0', 3, 7, .5, 3)
    crayon_fish(t, 120, 120, 46, '#e86a18'); crayon_fish(t, 270, 170, 44, '#e8a020', -1); crayon_fish(t, 110, 205, 26, '#d84a20'); crayon_fish(t, 200, 225, 18, '#3a8a40', -1)
    for i in range(9):
        x = 40 + i * 38; t.line(wobble([(x, 264), (x - 8, 240), (x + 6, 222), (x, 200 + R.uniform(0, 30))], R, 2), '#3a8a30', 3)
    for _ in range(8): t.ell(R.uniform(60, 330), R.uniform(80, 200), R.uniform(3, 7), '#3a60b0', w=1.5)
    t.grain(.1, 90); t.age(.2, .3)


@tile(384, 288, bg='#e8e0c8', rough=.85)
def guidepage2(t):
    R = t.R; t.rect(14, 14, 370, 274, '#f4f0e4')
    scribble(t, 24, 24, 360, 130, '#7ab0e8', 3, 7, .3, 3); scribble(t, 24, 130, 360, 180, '#2a60c0', 3, 6, .1, 3); scribble(t, 24, 180, 360, 264, '#e8c060', 3, 7, .4, 3)
    t.ell(310, 64, 26, '#f8d020')
    for i in range(10): a = i / 10 * TAU; t.line([(310 + 32 * math.cos(a), 64 + 32 * math.sin(a)), (310 + 46 * math.cos(a), 64 + 46 * math.sin(a))], '#f0a020', 3)
    t.line(wobble([(60, 200), (260, 150)], R, 1), '#6a4020', 6)
    for i in range(8): x = 70 + i * 26; y = 198 - i * 6.5; t.line(wobble([(x, y), (x, y + 30)], R, 1), '#6a4020', 4)
    for x, h, c in ((110, 50, '#c03030'), (150, 56, '#3050a0'), (185, 34, '#30a050')):
        y = 250; t.ell(x, y - h, 8, '#f0c8a0'); t.ell(x, y - h, 8, '#402010', w=2); t.line([(x, y - h + 8), (x, y - 12)], c, 5)
        t.line([(x - 12, y - h + 18), (x + 12, y - h + 16)], c, 3); t.line([(x - 8, y), (x, y - 12), (x + 8, y)], '#302020', 3)
    t.text(130, 50, 'My family', 'child', 34, '#c03030', rot=3)
    t.grain(.1, 90); t.age(.2, .3)


@tile(256, 320, bg='#e8e0d0', rough=.85)
def drawing(t):
    """A child's crayon picture: tall dark figures in hats beside a window."""
    R = t.R; scribble(t, 8, 8, 248, 312, '#c04070', 4, 6, 1.1, 4); scribble(t, 8, 8, 248, 312, '#a03060', 3, 11, .4, 4)
    t.rect(24, 24, 100, 110, '#8ab0d8'); t.line(wobble([(24, 24), (100, 24), (100, 110), (24, 110), (24, 24)], R, 1.5), '#203060', 4)
    t.line([(62, 24), (62, 110)], '#203060', 4); t.line([(24, 67), (100, 67)], '#203060', 4)
    for x, top in ((140, 30), (185, 50), (225, 40)):
        t.poly(wobble([(x - 14, top + 50), (x + 14, top + 50), (x + 22, 300), (x - 22, 300)], R, 2), '#1c1a20')
        scribble(t, x - 14, top + 50, x + 14, 300, '#3a3640', 2, 6, 1.4, 2)
        t.ell(x, top + 34, 13, 17, '#f0ece0'); t.ell(x - 5, top + 32, 3, 4, '#101010'); t.ell(x + 5, top + 32, 3, 4, '#101010')
        t.rect(x - 22, top + 16, x + 22, top + 22, '#101010'); t.rect(x - 12, top, x + 12, top + 18, '#101010')
    t.ell(64, 200, 34, '#3a8a50'); t.ell(64, 200, 26, '#c8d8e8'); t.line(spiral(64, 200, 22, 3), '#c03030', 3)
    t.line(wobble([(30, 236), (100, 236)], R), '#4a3020', 5); t.line([(40, 236), (36, 300)], '#4a3020', 5); t.line([(90, 236), (94, 300)], '#4a3020', 5)
    t.grain(.12, 80); t.age(.15, .3)


@tile(192, 112, bg='#ece6d6', rough=.6)
def card(t):
    t.rect(6, 6, 186, 106, '#5a5048', w=1)
    t.text(96, 38, 'Dr. D. P. Schreber', 'serifb', 20, '#1e1a18', fit=164); t.text(96, 62, 'Physician', 'serifi', 14, '#3a3430')
    t.line([(50, 76), (142, 76)], '#5a5048', 1); t.text(96, 90, 'By appointment', 'serif', 11, '#3a3430'); t.age(.2, .3)


@tile(160, 112, bg='#d8ccb0', rough=.6)
def idcard(t):
    t.rect(0, 0, 160, 22, '#5a2a24'); t.text(80, 11, 'OPERATOR LICENCE', 'sans', 13, '#e8dcc0')
    t.paste(photo('man', (.2, .12, .85, .7)), 8, 30, 58, 100)
    t.text(66, 42, 'JOHN MURDOCH', 'type', 12, INK, anchor='lm', fit=88)
    for i, s in enumerate(['No. 614-2291', 'Ht 6-0  Eyes brn', 'Issued 1946']): t.text(66, 60 + i * 14, s, 'type', 10, INK, anchor='lm')
    t.age(.3, .4)


@tile(128, 64, bg='#b8c0a0', rough=.8)
def money(t):
    t.rect(4, 4, 124, 60, '#3a5a40', w=3); t.ell(64, 32, 14, 20, '#5a7058'); t.ell(64, 28, 6, 8, '#a8b090'); t.text(18, 16, '5', 'serifb', 16, '#2a4a30'); t.text(110, 48, '5', 'serifb', 16, '#2a4a30')
    t.age(.3, .3)


# ------------------------------------------------------------------ papers
@tile(160, 208, bg=PAPER, rough=.85)
def typed(t):
    t.text(80, 22, 'POLICE DEPARTMENT', 'type', 12, INK); t.text(80, 36, 'Case report  No. 4471', 'type', 9, INK)
    lines(t, 16, 56, 144, 190, 9, '#3a3430', f='type', sz=8); t.age(.25, .3)


@tile(160, 208, bg='#e4dcc4', rough=.85, seed=2)
def letter(t):
    for y in range(30, 200, 14): t.line([(8, y + 5), (152, y + 5)], '#a8b4c4', 1)
    t.line([(24, 0), (24, 208)], '#c89090', 1); handwrite(t, 28, 30, 150, 190, 14); t.age(.25, .3)


@tile(160, 208, bg='#d8d0b8', rough=.85, seed=3)
def form(t):
    t.rect(10, 10, 150, 30, '#3a3a40'); t.text(80, 20, 'MISSING PERSON', 'sans', 13, '#e0d8c0')
    for i in range(9):
        y = 44 + i * 17; t.rect(10, y, 150, y + 17, '#5a5450', w=1); t.line([(60, y), (60, y + 17)], '#5a5450', 1)
        t.rect(14, y + 7, 50, y + 10, '#6a645c'); t.text(66, y + 9, words(t.R, 2), 'hand', 13, '#2a3058', anchor='lm', fit=80)
    t.age(.3, .3)


@tile(256, 320, bg='#cfc6ae', rough=.9, seed=4)
def news(t):
    t.text(128, 24, 'The Evening Star', 'fraktur', 32, '#1e1c1a', fit=236); t.line([(10, 44), (246, 44)], INK, 2); t.line([(10, 54), (246, 54)], INK, 1)
    t.text(128, 72, 'CITY SLEEPS ON', 'serifb', 30, '#1a1816', fit=236)
    t.paste(photo('board', (.05, .05, .95, .95), 'bw', 1.3), 12, 92, 128, 180)
    for i in range(4):
        x = 12 + i * 60; lines(t, x, 188 if i < 2 else 96, x + 52, 308, 5, '#5e5a54', 2)
    t.line([(0, 160), (256, 160)], '#b0a890', 2, h=.3); t.age(.4, .4)


@tile(256, 160, bg='#d8ccaa', rough=.85, seed=5)
def bookpage(t):
    for x in (14, 142): lines(t, x, 16, x + 100, 146, 6, '#6a6258', 2)
    x, y = t.grid(); g = 1 - .45 * np.exp(-((x - 128) / 10) ** 2); t.put(t.get() * g[..., None]); t.age(.3, .4)


@tile(256, 160, bg='#dcd4b4', rough=.8, seed=6)
def ledger(t):
    for x0 in (0, 128):
        for y in range(24, 156, 12): t.line([(x0 + 6, y), (x0 + 122, y)], '#8a9ab0', 1)
        for x in (20, 80, 100): t.line([(x0 + x, 10), (x0 + x, 156)], '#b07070', 1)
        for y in range(30, 150, 12):
            if t.R.random() < .85: t.text(x0 + 24, y, words(t.R, 2), 'hand', 11, '#2a3058', anchor='lm', fit=54); t.text(x0 + 111, y, str(t.R.randint(100, 999)), 'hand', 11, '#2a3058')
    x, y = t.grid(); t.put(t.get() * (1 - .45 * np.exp(-((x - 128) / 9) ** 2))[..., None]); t.age(.3, .4)


@tile(320, 256, bg='#d8ccaa', rough=.8, seed=7)
def citymap(t):
    R = t.R
    for i in range(16):
        for j in range(12):
            x, y = 10 + i * 19, 10 + j * 20
            if R.random() < .9: t.rect(x, y, x + 15 + R.randint(-3, 1), y + 16, R.choice(['#c8b088', '#c0a880', '#ccb898', '#b8b090']))
    t.rect(105, 70, 158, 126, '#9aa878')
    river = [(0, 200), (60, 180), (110, 200), (170, 170), (220, 190), (270, 150), (320, 160)]; t.line(river, '#7a98a8', 12)
    for a in range(6):
        q = a / 6 * math.pi; t.line([(160 - 300 * math.cos(q), 128 - 300 * math.sin(q)), (160 + 300 * math.cos(q), 128 + 300 * math.sin(q))], '#b05a40', 2.5)
    for r in (50, 100, 150): t.ell(160, 128, r, r * .8, '#8a6a50', w=1.5)
    t.rect(200, 206, 312, 248, '#e8e0c8'); t.rect(200, 206, 312, 248, INK, w=1.5); t.text(256, 220, 'CITY PLAN', 'serifb', 16, INK); t.text(256, 238, 'to Shell Beach', 'serifi', 11, INK)
    t.poly([(300, 234), (308, 238), (300, 242)], INK)
    for x in (80, 160, 240): t.line([(x, 0), (x, 256)], '#b8ac90', 1.5, h=.2)
    t.line([(0, 128), (320, 128)], '#b8ac90', 1.5, h=.2); t.rect(2, 2, 318, 254, INK, w=3); t.age(.35, .4)


@tile(160, 208, bg='#e4e0d4', rough=.6, seed=8)
def fingerprint(t):
    x, y = t.grid(); u, v = (x - 80) / 62, (y - 96) / 80; r = np.hypot(u, v); a = np.arctan2(v, u)
    n = t.noise(6, 3); ridge = np.sin((r * 16) * TAU - a + n * 1.5)
    m = ss(.1, .5, ridge) * ss(1.05, .85, r + (n - .5) * .3) * (.6 + .4 * ss(.3, .5, t.noise(30, 2, 2)))
    t.put(mix(C('#e4e0d4'), C('#18161a'), m[..., None])); t.text(80, 192, 'EXHIBIT 14', 'type', 13, INK); t.age(.2, .3)


@tile(160, 208, bg='#b89a64', rough=.8, seed=10)
def folder(t):
    t.rect(30, 30, 130, 80, '#e4dcc4', h=.6); t.text(80, 46, 'CASE 4471', 'type', 14, INK); t.text(80, 64, 'HOMICIDE', 'type', 12, '#7a1c14')
    t.text(80, 140, 'CONFIDENTIAL', 'sans', 20, '#8a2a20', rot=12); t.ell(110, 170, 22, '#8a6c40', w=3); t.grain(.06); t.age(.4, .5)


@tile(160, 96, bg='#d8c8a0', rough=.85, seed=11)
def envelope(t):
    t.rect(128, 8, 150, 34, '#3a5a7a'); t.ell(120, 30, 14, '#4a4440', w=1.5)
    for i in range(3): t.text(50, 44 + i * 15, words(t.R, 2), 'hand', 15, '#2a3058', anchor='lm', fit=95)
    t.age(.3, .4)


@tile(160, 208, bg='#e0d8c0', rough=.85, seed=12)
def music(t):
    R = t.R
    for s in range(6):
        y = 24 + s * 30
        for l in range(5): t.line([(12, y + l * 4), (148, y + l * 4)], '#4a443c', .8)
        for i in range(12):
            x = 24 + i * 10.5; yy = y + R.randint(0, 8) * 2; t.ell(x, yy, 2.6, 2, INK); t.line([(x + 2.4, yy), (x + 2.4, yy - 12)], INK, 1)
    t.age(.3, .3)


# ------------------------------------------------------------------ pictures
def painting(name, k, box=(.01, .01, .99, .99), c=(.5, .5)):
    def f(t):
        t.paste(fit(art(k, box), t.w, t.h, *c)); t.relief(.25, 1.5)
        x, y = t.grid(); w = np.sin(x * 2.2) * np.sin(y * 2.2); t.put(t.get('h') + .05 * w, 'h'); t.put(.4 + .3 * (lum(t.get()) - .4), 'r')
    add(name, 176, 220, f, rough=.4)


painting('p_flowers', 'flowers', (.05, .1, .95, .95)); painting('p_lady', 'lady'); painting('p_gent', 'gent'); painting('p_moon', 'moon')
painting('p_sea', 'sea', c=(.5, .7)); 


@tile(192, 240, bg='#1c2a30', rough=.45)
def p_expr(t):
    """An expressionist night street: leaning houses, a crooked moon."""
    R = t.R; x, y = t.grid(); t.put(mix(C('#14202c'), C('#5a6a40'), (y / 240)[..., None]))
    t.ell(130, 50, 22, '#d8c878'); t.ell(140, 44, 20, '#1c2a30')
    for i, (bx, w, h, l) in enumerate([(-10, 60, 190, 30), (40, 50, 150, 14), (85, 40, 120, -6), (120, 50, 160, -18), (160, 60, 210, -34)]):
        c = ['#2a2420', '#3a2c24', '#4a3a2a', '#2e2a2c', '#241e1c'][i]
        t.poly([(bx, 240), (bx + l, 240 - h), (bx + w / 2 + l * 1.3, 240 - h - 30), (bx + w + l, 240 - h), (bx + w, 240)], c)
        for j in range(6):
            u, v = R.uniform(.2, .7), R.uniform(.15, .8); wx = bx + u * w + l * v; wy = 240 - h * v
            t.poly([(wx, wy), (wx + 9, wy + 2), (wx + 7, wy + 16), (wx - 2, wy + 14)], R.choice(['#e0b040', '#c88a30', '#8aa060']))
    t.poly([(70, 240), (100, 150), (130, 240)], '#6a5a40')
    for _ in range(300):
        px, py = R.uniform(0, 192), R.uniform(0, 240); c = t.im.getpixel((int(px * K), int(py * K)))
        t.line([(px, py), (px + R.uniform(-4, 4), py + R.uniform(4, 10))], tuple(max(0, min(255, v + R.randint(-14, 14))) for v in c), 3, h=R.uniform(.4, .7))
    t.soft('h', .6)


@tile(176, 220, bg='#d8ccb0', rough=.6)
def p_fish(t):
    t.paste(fit(art('fish', (.0, .05, .62, 1)).rotate(90, expand=True), 140, 184), 18, 18); t.age(.3, .3)


def snap(name, k, box, tone='warm', c=(.5, .4)):
    def f(t):
        t.paste(fit(photo(k, box, tone), t.w - 16, t.h - 16, *c), 8, 8, t.w - 8, t.h - 8); t.grain(.05, 80); t.age(.25, .35)
    add(name, 136, 170, f, bg='#e4dcc8', rough=.35)


snap('ph_woman', 'woman', (.1, .15, .92, .92)); snap('ph_wed', 'wed', (.08, .08, .97, .93), c=(.6, .3)); snap('ph_couple', 'couple', (.15, .1, .85, .8))
snap('ph_man', 'man', (.1, .08, .9, .93)); snap('ph_fam', 'fam', (.12, .15, .9, .85), 'sepia'); 


def rug(name, k, box, rot=0, wear=.3, sat=.8):
    def f(t):
        im = art(k, box)
        if rot: im = im.rotate(rot, expand=True)
        t.paste(ImageEnhance.Color(im).enhance(sat))
        n = t.noise(4, 5); g = t.noise(120, 2, 1); x, y = t.grid()
        mid = np.exp(-(((x / t.w - .5) * 2.2) ** 2 + ((y / t.h - .5) * 2.2) ** 2))
        w = np.clip(wear * (mid * 1.2 + (n - .5) * 1.5), 0, 1)[..., None]
        c = t.get(); c = mix(c, C('#8a7a64') * (.7 + .5 * g[..., None]), w * .7) * (.85 + .3 * g[..., None]); t.put(c)
        t.put(.5 + (lum(c) - lum(c).mean()) * .8 + (g - .5) * .5 - w[..., 0] * .2, 'h')
    add(name, 392, 280, f, rough=.95, seed=len(name) + ord(name[-1]))


rug('rug_grand', 'rugA', (.07, .06, .93, .93), 90, .05, .9)
rug('rug_plain', 'rugB', (.05, .06, .95, .94), 0, .3, .8)
rug('rug_poor', 'rugC', (.04, .04, .96, .96), 90, .8, .55)


# ------------------------------------------------------------------ labels and signs
def label(name, bg, fg, a, b, seed):
    def f(t):
        t.rect(0, 0, 128, 96, bg); t.rect(5, 5, 123, 91, fg, w=2); t.rect(9, 9, 119, 87, fg, w=1)
        t.text(64, 30, a, 'serifb', 22, fg, fit=100); t.line([(24, 46), (104, 46)], fg, 1); t.text(64, 60, b, 'serifi', 13, fg, fit=100)
        t.ell(64, 76, 6, fg); t.age(.3, .4)
    add(name, 128, 96, f, rough=.6, seed=seed)


label('lab_whisky', '#d8c8a0', '#2a1a10', 'OLD MILL', 'Straight Rye', 1); 
label('lab_wine', '#e0d8c8', '#6a1a1a', 'Reserve', 'Vin Rouge', 3); label('lab_chem', '#d8d0b0', '#202020', 'ETHER', 'Poison', 4)
label('lab_tin', '#a83a24', '#f0d890', 'SOUP', 'Tomato', 5); 

@tile(96, 48, bg='#d8d0b8', rough=.7)
def lab_vial(t): t.rect(2, 2, 94, 46, '#5a5048', w=1); t.text(48, 18, 'No. 2291', 'type', 13, INK); t.text(48, 35, 'Goodwin', 'hand', 16, '#2a3058'); t.age(.3, .3)


@tile(192, 128, bg='#000000', alpha=0, rough=.8)
def stencil(t):
    t.text(96, 40, 'FRAGILE', 'sans', 52, '#2a2018', a=1, fit=180); t.text(96, 96, 'THIS SIDE UP', 'sans', 30, '#2a2018', a=1, fit=170)
    t.put(t.get('a') * ss(.2, .35, t.noise(20, 3)), 'a'); t.put(np.ones_like(t.get()) * C('#2a2018'))


@tile(128, 64, bg=GOLD, alpha=0, rough=.3, metal=1)
def kh(t): t.text(64, 32, 'K.H.', 'serifb', 50, GOLD, a=1, h=.8, fit=120)


@tile(384, 96, bg=GOLD, alpha=0, rough=.3, metal=.8)
def doortext(t):
    t.text(192, 36, 'Dr. Daniel P. Schreber', 'serifb', 40, '#d8b050', a=1, fit=370); t.text(192, 76, 'CONSULTATIONS', 'serif', 18, '#d8b050', a=1)


@tile(128, 80, bg='#d8d4c8', rough=.25)
def n614(t): t.ell(64, 40, 62, 38, '#8a7040', m=1); t.ell(64, 40, 58, 34, '#dcd8cc', m=0); t.text(64, 41, '614', 'serif', 40, '#2a2420')


def sign(name, txt, bg, fg, f='deco', w=256, h=64):
    def fn(t):
        t.rect(0, 0, w, h, bg); t.rect(4, 4, w - 4, h - 4, fg, w=2); t.text(w / 2, h / 2 + 2, txt, f, h * .6, fg, fit=w - 30); t.age(.3, .3)
    add(name, w, h, fn, rough=.4)


sign('s_phone', 'TELEPHONE', '#1c2c4a', '#e8dcc0'); sign('s_recep', 'RECEPTION', '#2a1a10', '#d8b060')


@tile(64, 96, bg='#8a1c18', rough=.5)
def fob(t): t.text(32, 40, '614', 'serifb', 24, GOLD, m=1, h=.8); t.text(32, 68, 'HOTEL', 'sans', 14, GOLD, m=1)


@tile(64, 96, bg='#c8a040', rough=.6)
def cigs(t): t.rect(0, 0, 64, 30, '#a82a20'); t.ell(32, 52, 16, '#f0e8d0'); t.text(32, 52, 'ACE', 'deco', 12, '#a82a20'); t.text(32, 82, 'CIGARETTES', 'sans', 10, '#3a2010', fit=56)


@tile(96, 48, bg='#d8d0b8', rough=.7)
def tag(t): t.rect(1, 1, 95, 47, '#8a7040', w=3, m=1, h=.8); t.text(48, 24, 'A – F', 'type', 20, INK)


# ------------------------------------------------------------------ inlays and surfaces
def spines(t, pal, gilt=True, seed=0):
    R = random.Random(seed); x = 0; H = t.h
    t.rect(0, 0, t.w, H, '#120c08', h=0, r=1)
    while x < t.w - 4:
        w = min(R.randint(9, 22), t.w - x); h = R.randint(int(H * .68), H - 4); c = T(R.choice(pal), R.uniform(.7, 1.25)); y = H - h
        for i in range(w):
            s = .55 + .45 * math.sin(math.pi * (i + .5) / w); t.rect(x + i, y, x + i + 1, H, tuple(v * s for v in c), h=.45 + .5 * s, r=.5 + (w % 5) * .07)
        if gilt:
            for yy in (y + 8, y + 12, H - 12, H - 8):
                if R.random() < .8: t.rect(x + 2, yy, x + w - 2, yy + 1, '#b08c46', m=1, r=.35)
            if R.random() < .6: t.rect(x + 2, y + 20, x + w - 2, y + 38, tuple(v * .5 for v in c))
            for k in range(3): t.rect(x + 3, y + 24 + k * 4, x + w - 3, y + 25 + k * 4, '#b08c46', m=1, r=.35)
        else:
            t.rect(x + 2, y + 10, x + w - 2, y + 30, T(R.choice(pal), 1.3)); t.rect(x + w / 2 - 1, y + 40, x + w / 2 + 1, H - 20, '#2a2420')
        x += w


@tile(512, 128)
def books(t): spines(t, ['#5a1e1a', '#3b2416', '#1f3326', '#23304a', '#6b4a22', '#7a2f1c', '#2b2b2b', '#8a7448', '#4a1f2e'], True, 1); t.grain(.12)


@tile(512, 128)
def books2(t): spines(t, ['#8a6a40', '#6a7a6a', '#a08a60', '#7a4a3a', '#5a6a7a', '#b0a080', '#6a5a48'], False, 2); t.grain(.12)


@tile(512, 96, bg='#0a1416', rough=.4, metal=.5, height=.2)
def vialrow(t):
    """Rows of glowing memory vials for distant shelves."""
    R = t.R
    for i in range(24):
        x = 6 + i * 21.2; k = R.uniform(.5, 1); lv = R.uniform(20, 50)
        t.rect(x, 14, x + 13, 90, '#16343a', rad=5, h=.8, r=.15, m=0); t.rect(x + 2, lv, x + 11, 88, T('#40d8e8', k), rad=4, h=.9)
        t.rect(x + 3, 20, x + 5, 84, T('#c0f8ff', k * .8)); t.rect(x - 1, 6, x + 14, 16, '#6a6a60', h=1, m=1, r=.4)


@tile(384, 192, bg='#b8a888', rough=.3, metal=.3)
def acc_grille(t):
    """Pierced grille of the accordion: spirals at both ends, a lens-shaped cartouche, rows of rhinestones."""
    t.rect(0, 0, 384, 192, '#1a1410', m=0, h=0, r=.9)
    G = dict(c='#bcae92', m=.7, h=.9, r=.3)
    t.rect(0, 0, 384, 192, w=10, **G)
    for s in (-1, 1):
        cx = 192 + s * 140
        t.ell(cx, 96, 40, **G); t.line(spiral(cx, 96, 36, 2.6, 160, d=s), '#2a2018', 5, m=0, h=.2, r=.8)
        for dy in (-1, 1):
            t.poly([(192 + s * 60, 96 + dy * 30), (192 + s * 100, 96 + dy * 14), (192 + s * 100, 96 + dy * 44), (192 + s * 20, 96 + dy * 70)], **G)
            for i in range(6):
                x = 192 + s * (40 + i * 11); y = 96 + dy * (52 - i * 3.5)
                t.poly([(x - 3, y + dy * 6), (x + 3, y + dy * 6), (x, y - dy * 8)], '#1a1410', m=0, h=0, r=.9)
            t.rect(192 + s * 70 - 26, 96 + dy * 68 - 9, 192 + s * 70 + 26, 96 + dy * 68 + 9, **G)
            t.rect(192 + s * 70 - 22, 96 + dy * 68 - 6, 192 + s * 70 + 22, 96 + dy * 68 + 6, '#1a1410', m=0, h=0, r=.9)
            for i in range(5): t.ell(192 + s * 70 - 16 + i * 8, 96 + dy * 68, 2.6, '#c8f0ff', m=.4, h=1, r=.05)
        t.poly([(192 + s * 70, 86), (192 + s * 100, 80), (192 + s * 100, 112), (192 + s * 70, 106)], **G)
        for i in range(4): t.ell(192 + s * (76 + i * 6.5), 96, 2.4, '#c8f0ff', m=.4, h=1, r=.05)
    lensp = lambda w, h: [(192 + w * math.cos(a), 96 + h * math.sin(a) * abs(math.sin(a)) ** .3) for a in np.linspace(0, TAU, 48)]
    t.poly(lensp(78, 46), **G); t.poly(lensp(70, 39), '#1a1410', m=0, h=0, r=.9); t.poly(lensp(58, 26), '#6a4a34', m=.2, h=.6, r=.4)
    for i in range(28):
        a = i / 28 * TAU; t.ell(192 + 64 * math.cos(a), 96 + 33 * math.sin(a), 2.2, '#c8f0ff', m=.4, h=1, r=.05)
    t.soft('h', .8)


@tile(384, 192, bg='#6a4a30', rough=.25, metal=.2)
def acc_inlay(t):
    """Mother-of-pearl scrollwork over tortoiseshell."""
    n = t.noise(8, 5); t.put(mix(C('#3a2014'), C('#a8703a'), ss(.35, .7, n)[..., None]))
    P = dict(c='#e8dcc4', m=.3, h=.75, r=.2)
    t.rect(4, 4, 380, 188, w=6, **P); t.rect(14, 14, 370, 178, w=2, **P)
    for i in range(5):
        cx = 48 + i * 72
        t.poly([(cx, 56), (cx + 28, 96), (cx, 136), (cx - 28, 96)], **P); t.poly([(cx, 68), (cx + 19, 96), (cx, 124), (cx - 19, 96)], '#4a2a1a', h=.5, m=.2)
        t.line(spiral(cx, 96, 13, 2), w=3, **P)
        for dy in (-1, 1):
            t.line(spiral(cx - 16, 96 + dy * 58, 14, 1.8, 60, d=dy), w=4, **P); t.line(spiral(cx + 16, 96 + dy * 58, 14, 1.8, 60, d=-dy), w=4, **P)
    for i in range(4):
        cx = 84 + i * 72; t.line([(cx - 10, 86), (cx + 10, 106)], w=4, **P); t.line([(cx + 10, 86), (cx - 10, 106)], w=4, **P)
    t.soft('h', .6)


@tile(128, 128, bg='#4a1414', rough=.5)
def bellows(t):
    for i in range(8):
        for j in range(8):
            x, y = i * 16 + 8 + (j % 2) * 8, j * 16 + 8; t.poly([(x, y - 6), (x + 5, y), (x, y + 6), (x - 5, y)], '#c8a050', m=.8, h=.8, r=.3)


@tile(128, 128, bg='#2a2018', rough=.4)
def buttons(t):
    for j in range(10):
        for i in range(10): t.ell(i * 13 + 6 + (j % 2) * 6, j * 13 + 6, 4.5, '#e8e0cc' if (i + j) % 7 else '#201810', h=1, r=.2)
    t.soft('h', .8)


@tile(256, 64, bg='#e4dcc4', rough=.25, height=.8)
def keys(t):
    """Two octaves."""
    w = 256 / 14
    for i in range(15): t.rect(i * w - .7, 0, i * w + .7, 64, '#5a5040', h=.3)
    for i in range(14):
        if i % 7 in (0, 1, 3, 4, 5): t.rect((i + 1) * w - 5.5, 0, (i + 1) * w + 5.5, 40, '#141210', h=1, r=.3)
    t.age(.2, .1)


@tile(256, 96, bg='#141210', rough=.4, height=.1)
def typekeys(t):
    for r, row in enumerate(['23456789-', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']):
        for i, ch in enumerate(row):
            x = 18 + i * 24 + r * 6; y = 13 + r * 23; t.ell(x, y, 10.5, '#b0a890', m=1, h=.9, r=.3); t.ell(x, y, 8.5, '#181614', m=0, h=1, r=.2); t.text(x, y, ch, 'serifb', 11, '#e8e0c8')


@tile(256, 256, bg='#3a4448', rough=.4, metal=1)
def medallion(t):
    c = 128
    for r, v, h in ((126, '#56626a', .9), (116, '#1c2226', .2), (110, '#46525a', .7)): t.ell(c, c, r, v, h=h)
    for i in range(36):
        a = i / 36 * TAU; t.line([(c + 96 * math.sin(a), c - 96 * math.cos(a)), (c + 108 * math.sin(a), c - 108 * math.cos(a))], '#1c2226', 3 if i % 3 else 6, h=.3)
    t.ell(c, c, 92, '#222a2e', h=.3); t.line(spiral(c, c, 88, 5, 500), '#6a7880', 8, h=1, r=.25)
    for i in range(3):
        a = i / 3 * TAU; t.line(spiral(c, c, 88, 1.2, 100, a0=a, r0=20), '#3a8a90', 2, h=.6, m=0)
    t.ell(c, c, 10, '#7a8890', h=1); t.soft('h', 1); t.grain(.15)


@tile(256, 256, bg='#2a3236', rough=.45, metal=1, height=.5)
def glyphs(t):
    """An alien control panel: rows of studs, slots and small spirals."""
    R = t.R; t.rect(0, 0, 256, 256, '#56626a', w=8, h=.9)
    for j in range(4):
        for i in range(4):
            x, y = 40 + i * 58, 40 + j * 58; k = R.random()
            t.rect(x - 25, y - 25, x + 25, y + 25, '#1a2024', h=.3, rad=4)
            if k < .4: t.line(spiral(x, y, 20, 3, 100, d=R.choice((-1, 1))), '#6a7880', 3.5, h=.9)
            elif k < .7:
                for q in range(5): t.rect(x - 18, y - 18 + q * 8, x + 18, y - 14 + q * 8, '#40c8d8' if q == 2 else '#4a565c', h=.8, m=0 if q == 2 else 1)
            else:
                for q in range(9): t.ell(x - 13 + q % 3 * 13, y - 13 + q // 3 * 13, 4.5, '#40c8d8' if R.random() < .25 else '#7a868c', h=1)
    t.soft('h', .8); t.grain(.12)


@tile(192, 192, bg='#0c1a1c', rough=.2)
def alienclock(t):
    c = 96; x, y = t.grid(); r = np.hypot(x - c, y - c) / 96; n = t.noise(6, 5)
    t.put(C('#50e0b0') * np.clip(1.1 - r * .7 + (n - .5) * .8, 0, 1.2)[..., None])
    R = t.R; G = dict(c='#0c1a1c', h=.9, m=1)
    def vein(x, y, a, L, w):
        pts = [(x, y)]
        for _ in range(6): a += R.gauss(0, .25); x += L / 6 * math.cos(a); y += L / 6 * math.sin(a); pts.append((x, y))
        t.line(pts, w=w, **G)
        if w > 2.5:
            for d in (-.6, .6): vein(x, y, a + d, L * .75, w * .65)
    for i in range(8): vein(c, c, i / 8 * TAU, 34, 8)
    for q in (52, 94): t.line([(c + q * math.cos(a) * (1 + .04 * math.sin(a * 7)), c + q * math.sin(a) * (1 + .04 * math.sin(a * 7))) for a in np.linspace(0, TAU, 80)], w=4, **G)


@tile(128, 128, bg='#2a160c', rough=.08)
def coffee(t): t.line(spiral(64, 64, 58, 4, 300), '#8a6444', 4); t.im = t.im.filter(ImageFilter.GaussianBlur(5))


@tile(128, 128, bg='#e4e0d4', rough=.15)
def china(t):
    t.ell(64, 64, 60, '#2a4a7a', w=3); t.ell(64, 64, 54, '#b08a40', w=1.5); t.ell(64, 64, 40, '#2a4a7a', w=1)
    for i in range(16): a = i / 16 * TAU; t.ell(64 + 47 * math.cos(a), 64 + 47 * math.sin(a), 3, '#2a4a7a')


@tile(128, 128, bg='#d8d0b8', rough=.2)
def china2(t):
    t.ell(64, 64, 58, '#3a6a4a', w=5); t.ell(64, 64, 50, '#3a6a4a', w=1.5); t.age(.3, 0)


@tile(192, 128, bg='#201810', rough=.15)
def stained(t):
    """Leaded lamp glass."""
    R = t.R; pal = ['#d89a30', '#c86a20', '#e8c060', '#4a7a50', '#3a6a9a', '#a83a2a']
    for j in range(6):
        for i in range(14):
            x, y = i * 16 + (j % 2) * 8 - 8, j * 22
            c = pal[(j + (i % 3 == 0) * 3 + (j > 3) * 2) % 6] if j else '#e8d8a0'
            t.poly([(x + 8, y), (x + 17, y + 11), (x + 8, y + 24), (x - 1, y + 11)], T(c, R.uniform(.8, 1.15)), h=.4)
            t.line([(x + 8, y), (x + 17, y + 11), (x + 8, y + 24), (x - 1, y + 11), (x + 8, y)], '#1a1410', 2.5, h=1, m=1, r=.5)


@tile(128, 256, bg='#c8b088', rough=.8, seed=20)
def screenpanel(t):
    """Painted panel of a folding screen: a blossoming branch."""
    R = t.R; x, y = t.grid(); t.put(mix(C('#c8a860'), C('#8a6a3a'), (y / 256)[..., None]))
    t.ell(80, 60, 26, '#a83a2a')
    br = wobble([(10, 256), (40, 190), (50, 140), (90, 100), (110, 60)], R, 3, 10); t.line(br, '#2a1c14', 6)
    for k in (6, 10, 14, 18):
        if k < len(br):
            p = br[k]; q = (p[0] + R.choice((-1, 1)) * R.uniform(25, 45), p[1] - R.uniform(10, 40)); t.line(wobble([p, q], R, 2), '#2a1c14', 3)
            for _ in range(8): t.ell(q[0] + R.gauss(0, 10), q[1] + R.gauss(0, 10), 4, R.choice(['#f0e0d8', '#e8b0b0']))
    t.age(.3, .4)


@tile(384, 256, bg='#7a5c3c', rough=.9, seed=21)
def pinboard(t):
    R = t.R; t.grain(.25, 80); pins = []
    for i in range(40):
        x, y, w, h = R.uniform(6, 330), R.uniform(6, 200), R.uniform(30, 50), R.uniform(36, 52)
        if R.random() < .3:
            t.rect(x, y, x + w, y + h, '#d8d0c0', h=.7); t.paste(photo(R.choice(['man', 'woman', 'couple']), (.15, .1, .85, .9), 'bw'), x + 3, y + 3, x + w - 3, y + h - 8)
        else:
            t.rect(x, y, x + w, y + h, R.choice(['#d8d0b8', '#cfc4a0', '#c8c8b8', '#d8c890']), h=.65); lines(t, x + 5, y + 8, x + w - 5, y + h - 5, 5, '#6a645c', 1.5)
        pins.append((x + w / 2, y + 5))
    for a, b in zip(pins[:5], pins[1:6]): t.line([a, b], '#a01818', 1.5)
    for p in pins: t.ell(*p, 3, '#c02020', h=1)


@tile(384, 256, bg='#1e2422', rough=.9, seed=22)
def chalkboard(t):
    R = t.R; n = t.noise(4, 5); t.put(C('#1e2422') + (ss(.4, .9, n) * .08)[..., None]); ch = '#c8c8c0'
    t.text(192, 24, 'CASES', 'hand', 30, ch); t.line([(20, 44), (364, 44)], ch, 2)
    for x in (130, 260): t.line([(x, 44), (x, 240)], ch, 1.5)
    for i, (a, b, c) in enumerate([('Nov 10', 'Hotel rm 614', '2:25'), ('Nov 14', 'East side', '1:32'), ('Nov 19', 'Ave. K', '8:15'), ('Nov 23', 'Riverside', '6:42'), ('?', 'J. Murdoch', '')]):
        y = 66 + i * 36; t.line([(20, y + 18), (364, y + 18)], '#8a8a84', 1)
        for x, s in ((30, a), (140, b), (275, c)): t.text(x, y, s, 'hand', 24, ch, anchor='lm')
    t.line(spiral(320, 215, 20, 3), ch, 2)


@tile(256, 192, bg='#2a1c12', rough=.6, height=.1)
def keyrack(t):
    for j in range(4):
        for i in range(8):
            x, y = 8 + i * 30, 8 + j * 44; t.rect(x, y, x + 26, y + 40, '#120c08', h=0); t.rect(x, y + 40, x + 26, y + 44, '#6a4a2a', h=1)
            t.rect(x + 26, y, x + 30, y + 44, '#6a4a2a', h=1); t.text(x + 13, y + 7, str(100 * (j + 1) + i + 1), 'sans', 9, '#c8b890')
            if t.R.random() < .7: t.line([(x + 13, y + 14), (x + 13, y + 24)], GOLD, 2, m=1, h=.6); t.ell(x + 13, y + 29, 5, 8, '#8a1c18', h=.7)


@tile(192, 256, bg='#0a1018', rough=.1)
def nightwin(t):
    """A dim city beyond the glass."""
    R = t.R; x, y = t.grid(); t.put(mix(C('#0c1622'), C('#2a3a40'), (y / 256)[..., None]))
    for _ in range(9):
        bx, w, h = R.uniform(-20, 180), R.uniform(30, 60), R.uniform(80, 220); t.rect(bx, 256 - h, bx + w, 256, T('#101820', R.uniform(.7, 1.4)))
        for wy in range(int(262 - h), 250, 12):
            for wx in range(int(bx) + 5, int(bx + w) - 6, 10):
                if R.random() < .18: t.rect(wx, wy, wx + 5, wy + 7, T(R.choice(['#e0b060', '#c8d0a0', '#e09040']), R.uniform(.4, 1)))
    t.im = t.im.filter(ImageFilter.GaussianBlur(1.5))


@tile(128, 128, bg='#6a1c18', rough=.6)
def cover(t):
    t.rect(8, 8, 120, 120, GOLD, w=2, m=1, r=.35, h=.7); t.rect(13, 13, 115, 115, GOLD, w=1, m=1, r=.35); t.line(spiral(64, 64, 26, 3), GOLD, 3, m=1, r=.35, h=.7); t.grain(.1)


@tile(128, 128, bg='#b09060', rough=.6, height=.2)
def cane(t):
    t.rect(0, 0, 128, 128, '#2a1e12', h=0, r=.9)
    for i in range(-128, 256, 16):
        t.line([(i, 0), (i, 128)], '#b8945c', 5, h=.8, r=.55); t.line([(0, i), (128, i)], '#a8844c', 5, h=.7, r=.55)
    for i in range(-128, 256, 32):
        t.line([(i, 0), (i + 128, 128)], '#c8a46c', 3, h=1, r=.55); t.line([(i, 128), (i + 128, 0)], '#c8a46c', 3, h=1, r=.55)


@tile(128, 128, bg='#7a2a24', rough=.95)
def tartan(t):
    x, y = t.grid(); f = lambda u: ((u % 64) < 20) * .6 + (((u + 30) % 64) < 4) * .8
    k = (f(x) + f(y))[..., None]; w = (np.sin((x + y) * 2) * .06)[..., None]
    t.put(mix(C('#7a2a24'), C('#1e2a24'), np.clip(k * .7, 0, 1)) + w + (((x % 64) > 44) & ((x % 64) < 46))[..., None] * C('#403010')); t.put(.5 + w[..., 0] * 4, 'h')


@tile(128, 128, bg='#c8c0b0', rough=.95)
def ticking(t):
    x, y = t.grid(); s = (((x % 32) < 6) | (((x + 10) % 32) < 2)).astype(np.float32)
    t.put(mix(C('#c8c0a8'), C('#4a5a78'), s[..., None])); t.grain(.08); t.age(.5, 0)


@tile(128, 128, bg='#d8d0c0', rough=.95)
def gingham(t):
    x, y = t.grid(); k = (((x % 8) < 4) * .5 + ((y % 8) < 4) * .5)[..., None]; t.put(mix(C('#d0c8b8'), C('#7a3a30'), k)); t.grain(.08)


@tile(128, 128, bg='#c8c8c0', rough=.2, height=.9)
def tiles(t):
    for i in range(4):
        for j in range(4): t.rect(i * 32 + 1.5, j * 32 + 1.5, i * 32 + 30.5, j * 32 + 30.5, T('#e8e8e0', t.R.uniform(.9, 1)), h=.9, r=.15)
    for i in range(5): t.rect(i * 32 - 1.5, 0, i * 32 + 1.5, 128, '#6a665c', h=.2, r=.9); t.rect(0, i * 32 - 1.5, 128, i * 32 + 1.5, '#6a665c', h=.2, r=.9)
    t.soft('h', .8)


@tile(128, 128, bg='#101010', rough=.4, metal=1, height=0)
def mesh(t):
    for i in range(0, 136, 8): t.line([(i, 0), (i, 128)], '#a8a8a0', 3, h=1); t.line([(0, i), (128, i)], '#909088', 3, h=.8)


@tile(128, 64, bg='#101010', rough=.5, height=0)
def vents(t):
    t.rect(0, 0, 128, 64, '#8a8a88', h=1, m=.6)
    for i in range(10): t.rect(8 + i * 11.5, 10, 14 + i * 11.5, 54, '#0c0c0c', h=0, m=0, r=.9, rad=3)
    t.soft('h', .6)


@tile(256, 64, bg='#b08a48', rough=.35, metal=1)
def deco(t):
    """Stepped sunburst frieze."""
    t.rect(0, 0, 256, 64, '#5a4020', h=.3)
    for cx in (32, 96, 160, 224):
        for i in range(9):
            a = math.pi + i / 8 * math.pi; t.line([(cx, 60), (cx + 34 * math.cos(a), 60 + 50 * math.sin(a))], '#d0a858', 4, h=.9)
        t.ell(cx, 60, 10, '#d0a858', h=1)
    t.rect(0, 0, 256, 5, '#d0a858', h=1); t.rect(0, 59, 256, 64, '#d0a858', h=1); t.soft('h', .7)


@tile(128, 128, bg='#3a2a1a', rough=.9)
def gravel(t):
    for _ in range(500): t.ell(t.R.uniform(0, 128), t.R.uniform(0, 128), t.R.uniform(2, 5), T(t.R.choice(['#8a7a60', '#6a5a48', '#a89878', '#5a5048']), t.R.uniform(.7, 1.2)), h=t.R.uniform(.5, 1))


# ------------------------------------------------------------------ cut-outs
@tile(128, 256, bg='#3a5a2a', alpha=0, rough=.45)
def leaf(t):
    pts = [(64 + 56 * math.sin(v * math.pi) ** .8 * s, 250 - v * 244) for s, R_ in ((1, np.linspace(0, 1, 30)), (-1, np.linspace(1, 0, 30))) for v in R_]
    t.poly(pts, '#3e6a2c', a=1)
    x, y = t.grid(); n = t.noise(6, 4); t.put(mix(C('#2e5424'), C('#5a7a30'), (n * .6 + .4 * (1 - np.abs(x - 64) / 64))[..., None]))
    t.line([(64, 256), (64, 10)], '#8a9a50', 3, h=.9)
    for i in range(10):
        yy = 230 - i * 22
        for s in (-1, 1): t.line([(64, yy), (64 + s * 50, yy - 30)], '#6a8a40', 1.5, h=.7)


@tile(128, 320, bg='#3e5a28', alpha=0, rough=.5)
def frond(t):
    for i in range(22):
        v = i / 22; y = 310 - v * 290; L = 60 * math.sin(min(1, v * 1.1 + .15) * math.pi) + 8
        for s in (-1, 1):
            c = T('#44682c', t.R.uniform(.8, 1.2)); t.poly([(64, y), (64 + s * L * .5, y - 22), (64 + s * L, y - 30 + v * 5), (64 + s * L * .5, y - 10)], c, a=1)
    t.line([(64, 320), (64, 14)], '#7a7a40', 4, a=1)


@tile(256, 64, bg='#c8b890', alpha=0, rough=.9)
def fringe(t):
    t.rect(0, 0, 256, 8, '#c8b890', a=1)
    for i in range(64): x = i * 4 + 2; t.line([(x, 4), (x + t.R.uniform(-2, 2), 50 + t.R.uniform(0, 12))], T('#c8b890', t.R.uniform(.75, 1.1)), 2.2, a=1)


@tile(128, 256, bg='#2a2826', alpha=0, rough=.5, metal=.8)
def scroll(t):
    """Wrought-iron scrollwork."""
    G = dict(c='#2e2c2a', a=1, h=.9)
    t.rect(0, 0, 128, 256, w=6, **G); t.line([(64, 0), (64, 256)], w=5, **G)
    for j in range(4):
        for s in (-1, 1): t.line(spiral(64 + s * 31, 34 + j * 63, 28, 1.8, 80, a0=math.pi if s > 0 else 0, d=s * (1 if j % 2 else -1)), w=5, **G)


@tile(192, 192, bg='#3a2a1a', alpha=0, rough=.6)
def lattice(t):
    for i in range(-192, 384, 32):
        t.line([(i, 0), (i + 192, 192)], '#4a3420', 9, a=1, h=.8); t.line([(i, 192), (i + 192, 0)], '#3e2c1c', 9, a=1, h=.6)
    t.rect(0, 0, 192, 192, '#3a2a1a', w=10, a=1)


@tile(64, 512, bg='#8a1c18', alpha=0, rough=.25)
def beads(t):
    for i in range(4):
        x = 8 + i * 16; t.line([(x, 0), (x, 512)], '#4a3a30', 1.2, a=1)
        for j in range(40):
            y = j * 12.8 + 6 + (i % 2) * 6; big = (j + i) % 5 == 0
            t.ell(x, y, 5.5 if big else 3.6, 6.5 if big else 4.5, '#d8d0c0' if big else '#a82418', a=1, h=1)


@tile(128, 128, bg='#6a4a2a', alpha=0, rough=.6)
def ruststain(t):
    """Rust run below a tap."""
    x, y = t.grid(); n = t.noise(8, 4); col = noise(256, 24, 5, 2, fy=1)
    m = (1 - y / 128) * 1.2 - np.abs(x - 64) / 40 + (col - .5) * .8 + (n - .5) * .4
    t.put((m > .35).astype(np.float32), 'a'); t.put(mix(C('#5a3418'), C('#9a6a3a'), n[..., None]))


# ------------------------------------------------------------------ packing
def pack(S=2048, pad=8):
    order = sorted(TILES, key=lambda k: (-TILES[k][1], -TILES[k][0], k))
    # first free place on an occupancy grid
    G = 4; occ = np.zeros((S // G, S // G), bool); out = {}
    for k in order:
        w, h = TILES[k][:2]; gw, gh = -(-(w + pad) // G), -(-(h + pad) // G)
        ii = np.pad(occ.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        tot = ii[gh:, gw:] - ii[:-gh, gw:] - ii[gh:, :-gw] + ii[:-gh, :-gw]
        ys, xs = np.nonzero(tot == 0)
        if not len(ys): raise SystemExit(f'atlas full at {k}; used {occ.mean():.2f}')
        y, x = ys[0], xs[0]; occ[y:y + gh, x:x + gw] = True; out[k] = (int(x * G + pad // 2), int(y * G + pad // 2), w, h)
    print(f'atlas {occ.mean():.0%} full, {len(out)} tiles'); return out


def main():
    S = 2048; rects = pack(S)
    col = np.zeros((S, S, 3), np.float32); ch = {k: np.full((S, S), v, np.float32) for k, v in (('h', .5), ('r', .7), ('m', 0.), ('a', 1.))}
    for k, (x, y, w, h) in rects.items():
        _, _, kw, fn = TILES[k]; t = Tile(w, h, **{'seed': sum(map(ord, k)), **kw}); fn(t); d = t.done()
        if kw.get('alpha', 1) == 0:  # bleed colour outward so that mips stay clean
            m = d['a'] > .3
            if m.any():
                idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); d['c'] = d['c'][idx[0], idx[1]]
        P = 4; pd = lambda a: np.pad(a, ((P, P), (P, P)) + ((0, 0),) * (a.ndim - 2), mode='edge')
        col[y - P:y + h + P, x - P:x + w + P] = pd(d['c'])
        for c in ch: ch[c][y - P:y + h + P, x - P:x + w + P] = pd(d[c])
    save(np.dstack([col, ch['a']]), 'atlas.webp', 82, exact=True)
    h = rs(ch['h'], 1024); n = normal_from(h, 5, 'nearest')
    save(np.dstack([n * .5 + .5, h]), 'atlas_n.webp', 80)
    ao = np.clip(1 - np.maximum(blur(h, 6, 'nearest') - h, 0) * 2, .4, 1)
    save(np.dstack([rs(ch['r'], 1024), rs(ch['m'], 1024), ao]), 'atlas_m.webp', 80)
    e = 1.
    json.dump({k: [int(c * 255) for c in col[y:y + h, x:x + w].reshape(-1, 3).mean(0)] for k, (x, y, w, h) in sorted(rects.items())}, open(f'{HERE}/atlas_avg.json', 'w'), separators=(',', ':'))
    json.dump({k: [round((x + e) / S, 5), round(1 - (y + h - e) / S, 5), round((x + w - e) / S, 5), round(1 - (y + e) / S, 5)] for k, (x, y, w, h) in sorted(rects.items())},
              open(f'{HERE}/atlas.json', 'w'), indent=0)
    I(col * (.25 + .75 * ch['a'][..., None])).save('/tmp/atlas.jpg', quality=88)


if __name__ == '__main__': main()
