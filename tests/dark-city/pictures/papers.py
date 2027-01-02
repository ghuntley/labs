"""Documents, maps and drawings seen up close. python3 papers.py [names...]"""
import sys, math, random
from kit import *
import kit
need('beach', 'board')
kit.scale(4)
import art as P
from art import PAPER, INK, crayon_fish, shell

REG = {}
def pic(w, h, size=1280, **kw):
    def deco(fn): REG[fn.__name__] = (w, h, size, kw, fn); return fn
    return deco
def reuse(name, tile, size=1024, after=None):
    w, h, kw, fn = P.TILES[tile]
    REG[name] = (w, h, size, {'seed': sum(map(ord, tile)), **kw}, (lambda t: (fn(t), after and after(t))))


def wax(t, base, k=.5):
    """Breaks up everything drawn over `base` like wax crayon on toothed paper."""
    c = t.get(); n = t.noise(160, 2, 7); m = t.noise(30, 3, 8)
    a = (1 - k * ss(.45, .75, n * .7 + m * .3))[..., None]
    t.put(mix(base, c, a))


def gutter(t, k=.4, w=14):
    x, _ = t.grid(); t.put(t.get() * (1 - k * np.exp(-((x - t.w / 2) / w) ** 2))[..., None])


def folds(t, nx=3, ny=2, k=.10):
    x, y = t.grid(); s = np.ones_like(x)
    for i in range(1, nx): d = x - t.w * i / nx; s += k * np.exp(-(d / 1.2) ** 2) * -1.5 + k * np.tanh(d / 6) * np.exp(-abs(d) / 30) * .6
    for i in range(1, ny): d = y - t.h * i / ny; s += k * np.exp(-(d / 1.2) ** 2) * -1.5 + k * np.tanh(d / 6) * np.exp(-abs(d) / 30) * .6
    t.put(t.get() * s[..., None])


def hand(t, x, y, s, sz=14, c='#1c2850', f='hand', jit=.5):
    sz = sz * 1.45
    """Writes word by word with a little wander."""
    F = font(f, sz * kit.paint.K)
    for w in s.split():
        t.text(x, y + t.R.gauss(0, jit), w, f, sz, c, anchor='ls'); x += F.getlength(w + ' ') / kit.paint.K
    return x


def stamp(t, x, y, s, sz=16, c='#a02820', rot=10, f='sans'):
    F = font(f, sz * kit.paint.K); w = F.getlength(s) / kit.paint.K + sz; h = sz * 1.6
    t.text(x, y, s, f, sz, c, rot=rot)
    a = math.radians(-rot); ca, sa = math.cos(a), math.sin(a)
    pts = [(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, -h / 2))]
    t.line(pts, c, sz * .1)


# ------------------------------------------------------------------ the postcard
reuse('postcard', 'postcard')


@pic(384, 256, bg='#e6dcc0', seed=3)
def cardback(t):
    g = '#4a5a48'
    t.text(192, 24, 'P O S T   C A R D', 'serifb', 20, g); t.line([(214, 46), (214, 240)], g, 1.2)
    t.text(112, 46, 'CORRESPONDENCE', 'serif', 8, g); t.text(290, 46, 'ADDRESS', 'serif', 8, g)
    t.rect(330, 54, 368, 100, g, w=1)
    t.rect(333, 57, 365, 97, '#f2ecdc'); t.rect(336, 60, 362, 94, '#9a3a2a')
    for i in range(9): t.ell(333, 59 + i * 4.5, 1.2, '#e6dcc0'); t.ell(365, 59 + i * 4.5, 1.2, '#e6dcc0')
    t.ell(349, 74, 8, '#e8d0a8'); t.text(349, 88, '3¢'.replace('¢', 'c'), 'serifb', 8, '#f0e0c0')
    t.ell(318, 92, 20, '#55504a', w=1.2); t.ell(318, 92, 13, '#55504a', w=.8); t.text(318, 92, 'JUL 9', 'sans', 7, '#55504a')
    for i in range(4): t.line([(338 + u, 80 + i * 6 + 2 * math.sin(u / 4)) for u in range(0, 36, 2)], '#55504a', 1)
    L = ['Johnny -', "Found this card among", "your mother's things.", 'Takes you back,', "doesn't it?", 'Drop in some time.', "Maybe we'll land", 'another mermaid.', 'My love to Emma.', '        Karl']
    for i, s in enumerate(L):
        if i == 9: hand(t, 140, 236, 'Karl', 15)
        else: hand(t, 20, 76 + i * 17.5, s, 11.5)
    for i, s in enumerate(['Mr. John Murdoch', 'c/o Mrs. E. Murdoch', '1180 Caldwell Street', 'The City']):
        y = 140 + i * 26; t.line([(228, y + 3), (368, y + 3)], '#8a8a78', .8); hand(t, 230 + i * 4, y, s, 10.5)
    t.grain(.04); t.age(.25, .35)


# ------------------------------------------------------------------ police papers
@pic(240, 312, 900, bg='#e6e1d2', seed=8)
def print_(t):
    t.text(120, 20, 'BUREAU OF IDENTIFICATION', 'serifb', 13, INK, fit=210); t.line([(14, 32), (226, 32)], INK, 1.2)
    t.text(16, 44, 'Case 4471     Exhibit 14', 'type', 10, INK, anchor='lm'); t.text(16, 58, 'Latent, enlarged 8x', 'type', 10, INK, anchor='lm')
    t.rect(24, 70, 216, 262, '#f2efe6'); t.rect(24, 70, 216, 262, INK, w=1)
    x, y = t.grid(); u, v = (x - 120) / 74, (y - 166) / 88
    n = t.noise(5, 3); r = np.hypot(u + .06 * np.sin(v * 3), v); a = np.arctan2(v, u)
    ph = r * 22 + n * .8
    ridge = np.sin(ph * TAU - a)
    brk = ss(.2, .3, t.noise(40, 2, 5))
    m = ss(-.1, .35, ridge) * ss(1.02, .9, r + (n - .5) * .25) * (.35 + .65 * brk) * (.75 + .25 * t.noise(90, 2, 2))
    t.put(mix(t.get(), C('#1a1820'), (m * .95)[..., None]))
    t.text(16, 278, 'Pattern: SPIRAL (unclassified)', 'type', 10, INK, anchor='lm'); t.text(16, 293, 'No match on file.', 'type', 10, INK, anchor='lm')
    stamp(t, 178, 250, 'NO RECORD', 12, rot=8)
    t.grain(.04); t.age(.2, .3)


def news(head, sub, k, box=(.05, .05, .95, .95)):
    def f(t):
        t.text(128, 24, 'The Evening Star', 'fraktur', 34, '#1e1c1a', fit=236)
        t.line([(10, 44), (246, 44)], INK, 1.6); t.text(14, 50, 'VOL. LXII  No. 212', 'serif', 6, INK, anchor='lm'); t.text(128, 50, 'LATE CITY EDITION', 'serifb', 6, INK); t.text(242, 50, 'FIVE CENTS', 'serif', 6, INK, anchor='rm'); t.line([(10, 56), (246, 56)], INK, .8)
        t.text(128, 76, head, 'sans', 34, '#141210', fit=234); t.text(128, 102, sub, 'serifi', 11, INK, fit=230)
        src = f'{CACHE}/news{t.seed - 40}.jpg'
        im = ImageOps.colorize(ImageEnhance.Contrast(ImageOps.autocontrast(Image.open(src).convert('L'), cutoff=1)).enhance(1.3), '#101010', '#eeeeee') if os.path.exists(src) else photo(k, box, 'bw', 1.35)
        t.paste(ImageOps.fit(im, (600, 440)), 12, 114, 150, 214)
        t.text(12, 221, 'Police at the scene shortly after midnight.', 'serifi', 6, INK, anchor='lm')
        lines(t, 158, 118, 244, 222, 6.5, '#3a3632', f='serif', sz=6)
        for i in range(4):
            x = 12 + i * 59; lines(t, x, 234, x + 53, 310, 5.5, '#4a4640', f='serif', sz=5)
            if i: t.line([(x - 3, 230), (x - 3, 312)], '#8a8478', .5)
        folds(t, 1, 2, .12); t.grain(.05); t.age(.35, .4)
    return f
for i, a in enumerate([('KILLER STRIKES AGAIN', 'Sixth victim found as city lives in fear', 'board'), ('MANHUNT WIDENS', 'Inspector Bumstead takes charge of the case', 'board'), ('SIXTH VICTIM FOUND', 'Strange markings baffle detectives', 'beach'), ('POLICE SEEK SUSPECT', 'Detective Walenski relieved of duty', 'board')]):
    REG[f'news{i}'] = (256, 320, 800, dict(bg='#d2c9b0', seed=40 + i), news(*a))


@pic(160, 208, 640, bg=PAPER, seed=5)
def letter0(t):
    t.text(80, 20, 'DEPARTMENT OF POLICE', 'serifb', 11, INK); t.text(80, 33, 'Missing Persons Bureau', 'serifi', 8, INK); t.line([(14, 41), (146, 41)], INK, .8)
    for i, s in enumerate(['Name: MURDOCH, John', 'Reported by: E. Murdoch', 'Last seen: three weeks ago', '']): t.text(16, 54 + i * 11, s, 'type', 8, INK, anchor='lm')
    lines(t, 16, 92, 144, 180, 9, '#3a3430', f='type', sz=7.5); hand(t, 80, 194, 'F. Bumstead', 9); folds(t, 1, 3, .08); t.age(.25, .3)
reuse('letter1', 'letter', 640); reuse('letter2', 'form', 640); reuse('letter3', 'typed', 640); reuse('ledger', 'ledger', 800)


@pic(400, 280, bg='#dcd6c0', seed=12)
def directory(t):
    R = t.R
    first = 'Aaron Abel Ada Albert Alice Amos Anna Arthur Ben Carl Clara Dora Earl Edith Edna Elmer Emma Frank Fred George Grace Harold Helen Henry Ida Irma Jack Jane John Joseph'.split()
    after = 'Karl Leo Louis Mabel Mae Martin Max Nora Otto Paul Peter Rose Ruth Sam Vera Walter'.split()
    streets = ['Main St', 'Ave K', 'Caldwell St', '9th St', 'River Rd', 'Ave M', 'Fremont Pl', 'Dock St', 'Ave F', 'Canal St', '14th St']
    t.text(105, 18, 'HARRIS', 'serifb', 11, INK); t.text(300, 18, '412', 'serifb', 11, INK)
    for c in range(4):
        x0 = 14 + c * 96 + (8 if c > 1 else 0); t.line([(x0, 27), (x0 + 86, 27)], INK, 1)
        for i in range(26):
            y = 36 + i * 9; nm = R.choice(first if c < 2 else after); st = R.choice(streets); hit = c == 2 and i == 0
            if hit: nm, st = 'Karl', 'Ave C'; t.rect(x0 - 2, y - 5, x0 + 88, y + 5, '#e8d070')
            t.text(x0, y, f'Harris {nm}', 'serifb', 6.5, INK, anchor='lm'); t.text(x0 + 36, y, f'{R.randint(10, 980)} {st}', 'serif', 6, INK, anchor='lm', fit=30)
            t.text(x0 + 86, y, f'KL{R.randint(2, 9)}-{R.randint(1000, 9999)}', 'serif', 6, INK, anchor='rm')
    t.line(wobble([(212 + 46 * math.cos(a) + 44, 36 + 8 * math.sin(a)) for a in np.linspace(0, 6.6, 30)], R, .8), '#a02020', 1.3)
    gutter(t); t.grain(.05); t.age(.3, .35)


# ------------------------------------------------------------------ maps
@pic(408, 300, bg='#e4dcc4', seed=14)
def transit(t):
    t.rect(0, 0, 408, 34, '#23384a'); t.text(16, 18, 'CITY TRANSIT', 'geo', 20, '#f0e6c8', anchor='lm', stroke=.6, sc='#f0e6c8'); t.text(392, 18, 'Rapid Transit Lines', 'serifi', 13, '#d8c8a0', anchor='rm')
    t.line([(-10, 250), (90, 225), (170, 240), (260, 205), (330, 215), (420, 180)], '#b8c8c8', 16)
    L = {'#2a5aa0': [(30, 80), (120, 80), (190, 150), (300, 150), (370, 220)], '#b03a2a': [(60, 270), (60, 200), (110, 150), (190, 150), (190, 70), (260, 70)],
         '#c89a20': [(140, 285), (140, 200), (190, 150), (240, 200), (240, 280)], '#2a7a48': [(40, 240), (100, 240), (190, 150), (270, 150), (330, 90), (360, 90), (360, 62)]}
    names = iter('Canal Dock Union Fremont Grand Market Central Ninth Caldwell Harbor Mill Bridge Court Park Vine Elm Ferry North Gate Arcade Depot Kings Cross Mill Ward Ash Bell Crown'.split())
    seen = set()
    for c, pts in L.items():
        t.line(pts, '#f4eede', 8); t.line(pts, c, 5.5)
    for c, pts in L.items():
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            n = max(1, int(math.hypot(x1 - x0, y1 - y0) // 38))
            for i in range(n + 1):
                p = (round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n))
                if p in seen or p == (360, 62): continue
                seen.add(p); t.ell(*p, 3.6, '#f8f4e8'); t.ell(*p, 3.6, INK, w=1.2)
                if (p[0] * 7 + p[1]) % 3: t.text(p[0] + 6, p[1] - 7, next(names, 'East'), 'geo', 7.5, INK, anchor='lm')
    t.ell(190, 150, 7, '#f8f4e8'); t.ell(190, 150, 7, INK, w=2)
    t.ell(360, 62, 6, '#2a7a48'); t.ell(360, 62, 3, '#f8f4e8')
    t.text(350, 60, 'SHELL BEACH', 'geo', 13, '#1c5a34', anchor='rm', stroke=.5, sc='#1c5a34')
    t.rect(290, 246, 398, 290, '#f0e8d0'); t.rect(290, 246, 398, 290, INK, w=.8)
    for i, (c, s) in enumerate(zip(L, ['Blue Line', 'Red Line', 'Loop', 'Express'])):
        x, y = 296 + (i % 2) * 52, 258 + (i // 2) * 18; t.line([(x, y), (x + 14, y)], c, 4); t.text(x + 18, y, s, 'geo', 8, INK, anchor='lm')
    t.rect(3, 3, 405, 297, INK, w=2); t.grain(.04); t.age(.25, .35)


@pic(420, 300, 1400, bg='#e2d6b4', seed=7)
def citymap(t):
    R = t.R; x, y = t.grid()
    riv = lambda u: 205 + 22 * np.sin(u / 70) + 10 * np.sin(u / 23)
    # districts on their own grids
    for (cx, cy, ang, s) in [(100, 90, .1, 13), (300, 80, -.35, 15), (200, 160, .5, 11), (90, 260, 0, 16), (320, 260, .25, 14), (210, 40, -.1, 12)]:
        ca, sa = math.cos(ang), math.sin(ang)
        for i in range(-9, 10):
            for j in range(-9, 10):
                u, v = i * s * 1.5, j * s; px, py = cx + u * ca - v * sa, cy + u * sa + v * ca
                if math.hypot(u, v) > 75 or abs(py - riv(px)) < 14 or R.random() < .08: continue
                w, h = s * .62, s * .36
                t.poly([(px + a * ca - b * sa, py + a * sa + b * ca) for a, b in ((-w, -h), (w, -h), (w, h), (-w, h))], R.choice(['#d0b890', '#cbb48c', '#d6c09c', '#c4b08c', '#d8b0a0']))
    for (px, py, r) in [(150, 110, 22), (300, 140, 16), (60, 170, 14)]: t.poly(wobble([(px + r * 1.3 * math.cos(a), py + r * math.sin(a)) for a in np.linspace(0, TAU, 14)], R, 2), '#a8b488')
    t.line([(u, float(riv(u))) for u in range(-10, 440, 6)], '#8aa8b4', 13); t.line([(250, 215), (262, 250), (255, 310)], '#8aa8b4', 6)
    for a in (.2, 1.1, 1.9, 2.6): t.line([(205 - 400 * math.cos(a), 150 - 400 * math.sin(a)), (205 + 400 * math.cos(a), 150 + 400 * math.sin(a))], '#c0704a', 2.2)
    t.ell(205, 150, 95, 75, '#c0704a', w=1.8)
    for s, px, py in [('NORTHSIDE', 110, 50), ('EAST WARD', 320, 70), ('OLD TOWN', 200, 135), ('SOUTHBANK', 110, 265), ('DOCKLANDS', 330, 255), ('MIDTOWN', 215, 60)]: t.text(px, py, ' '.join(s), 'serifb', 8, '#5a4a3a')
    for i, s in enumerate('ABCDEFGH'): t.text(26 + i * 52, 8, s, 'serif', 7, INK)
    t.text(60, float(riv(60)) + 1, 'The River', 'serifi', 8, '#3a5a6a', rot=8)
    t.rect(0, 0, 420, 14, '#e2d6b4')
    for i, s in enumerate('ABCDEFGH'): t.text(26 + i * 52, 9, s, 'serif', 7, INK)
    t.rect(318, 252, 412, 292, '#ece2c8'); t.rect(318, 252, 412, 292, INK, w=1.2); t.text(365, 266, 'CITY PLAN', 'serifb', 14, INK); t.text(365, 282, 'Municipal Survey', 'serifi', 8, INK)
    t.ell(30, 40, 12, INK, w=.8); t.poly([(30, 26), (33, 40), (30, 54), (27, 40)], INK); t.text(30, 20, 'N', 'serifb', 8, INK)
    hand(t, 322, 120, 'to the sea?', 11, '#a02020'); t.line(wobble([(330, 128), (405, 128)], R, .8), '#a02020', 1.6); t.line([(397, 123), (406, 128), (397, 133)], '#a02020', 1.6)
    t.rect(2, 2, 418, 298, INK, w=3); folds(t, 4, 2); t.grain(.05); t.age(.3, .35)


# ------------------------------------------------------------------ children's drawings
def figure(t, x, y, h, c='#18161a', hat=True):
    R = t.R; w = h * .16; top = y - h
    body = wobble([(x - w * .7, top + h * .27), (x + w * .7, top + h * .27), (x + w, y - h * .12), (x - w, y - h * .12), (x - w * .7, top + h * .27)], R, 1.5)
    t.poly(body, c); scribble(t, x - w * .8, top + h * .3, x + w * .8, y - h * .13, '#3a3642', 1.6, 5, 1.3, 2)
    for s in (-1, 1):
        t.line(wobble([(x + s * w * .4, y - h * .13), (x + s * w * .45, y)], R, 1), c, h * .04); t.line([(x + s * w * .45, y), (x + s * w * .9, y)], c, h * .035)
        t.line(wobble([(x + s * w * .7, top + h * .3), (x + s * w * 1.5, top + h * .62)], R, 1), c, h * .035)
    hr = h * .085; hy = top + h * .18
    t.ell(x, hy, hr, hr * 1.15, '#f2eee2'); t.ell(x, hy, hr, hr * 1.15, c, w=1.8)
    for s in (-1, 1): t.ell(x + s * hr * .4, hy - hr * .05, hr * .2, hr * .28, c)
    t.line([(x - hr * .35, hy + hr * .6), (x + hr * .35, hy + hr * .55)], c, 1.5)
    if hat: t.poly(wobble([(x - hr * 1.9, hy - hr * .7), (x + hr * 1.9, hy - hr * .8), (x + hr * 1.9, hy - hr * 1.1), (x - hr * 1.9, hy - hr)], R, .6), c); t.poly([(x - hr, hy - hr), (x - hr * .8, hy - hr * 2.2), (x + hr * .8, hy - hr * 2.2), (x + hr, hy - hr)], c)


@pic(380, 280, bg='#ece6d6', seed=21)
def drawing(t):
    R = t.R; base = t.get()
    scribble(t, 10, 10, 370, 225, '#b04878', 3, 7, 1.1, 4); scribble(t, 10, 10, 370, 225, '#8a3a70', 2, 12, .4, 4)
    scribble(t, 10, 228, 370, 270, '#8a5a30', 3, 6, .2, 3)
    t.rect(28, 30, 108, 118, '#2a3a78'); t.line(wobble([(28, 30), (108, 30), (108, 118), (28, 118), (28, 30)], R, 1.5), '#101830', 4)
    t.line([(68, 30), (68, 118)], '#101830', 3); t.line([(28, 74), (108, 74)], '#101830', 3); t.ell(88, 50, 9, '#f0e080'); t.ell(92, 47, 8, '#2a3a78')
    t.line(wobble([(30, 190), (110, 190)], R), '#5a3a20', 5); t.line([(40, 190), (37, 250)], '#5a3a20', 4); t.line([(100, 190), (103, 250)], '#5a3a20', 4)
    t.ell(70, 165, 24, '#9ac8e0'); t.ell(70, 165, 24, '#2a5a80', w=2.5); t.line(spiral(70, 165, 17, 3), '#d03030', 2.5)
    figure(t, 165, 255, 215); figure(t, 240, 250, 195); figure(t, 325, 256, 205); figure(t, 283, 262, 95, hat=False)
    wax(t, base, .45); t.grain(.06, 90); folds(t, 2, 1, .08); t.age(.15, .3)


@pic(384, 288, bg='#8aa0a8', seed=sum(map(ord, 'guide')))
def guidecover(t):
    R = t.R
    for _ in range(30):
        x, y, w, h = R.uniform(-20, 360), R.uniform(-20, 270), R.uniform(40, 110), R.uniform(30, 90)
        t.poly([(x, y + R.uniform(0, 10)), (x + w, y), (x + w - R.uniform(0, 10), y + h), (x + 5, y + h - 5)], R.choice(['#6a90b0', '#c8b890', '#d8a040', '#4a6a90', '#a8b8a0', '#c87050', '#e0d8c0', '#7a8a60']))
    for i, (x, y, s) in enumerate([(64, 50, 32), (320, 56, 30), (72, 236, 34), (312, 232, 36), (192, 256, 20), (196, 34, 20), (44, 144, 20), (350, 144, 22)]):
        crayon_fish(t, x, y, s, ['#e06020', '#2a5aa0', '#d8a020', '#3a7a50'][i % 4], 1 if i % 2 else -1)
    for x, y in ((130, 40), (262, 30), (130, 250), (250, 252), (40, 200), (360, 100)): shell(t, x, y, 15, R.choice(['#f0c0a0', '#f0e0c0', '#e8a080']))
    for x, y in ((112, 214), (290, 96), (40, 96)): t.poly([(x + (20 if i % 2 == 0 else 8) * math.cos(i * math.pi / 5), y + (20 if i % 2 == 0 else 8) * math.sin(i * math.pi / 5)) for i in range(10)], '#e05030')
    t.poly([(84, 84), (306, 76), (310, 214), (80, 220)], '#ece4cc')
    t.text(195, 116, 'A Guide to', 'kid', 30, '#2a2a50', rot=2); t.text(195, 158, 'Shell Beach', 'kid', 38, '#b03a20', rot=2, fit=205); t.text(200, 198, 'by Johnny Murdoch', 'kid', 17, '#2a2a50', rot=2)
    t.rect(0, 0, 22, 288, '#3a3040')
    for y in (50, 144, 238): t.ell(12, y, 5, '#b0a080')
    t.grain(.07); t.age(.3, .5)


def spread(t):
    t.rect(0, 0, t.w, t.h, '#4a6a80'); t.rect(8, 8, t.w - 8, t.h - 8, '#ece4cc')


@pic(480, 320, bg='#4a6a80', seed=30)
def blank(t):
    spread(t)
    for i in range(3): t.line([(8 + i * 2, 10), (8 + i * 2, 310)], '#cfc6ae', .6); t.line([(472 - i * 2, 10), (472 - i * 2, 310)], '#cfc6ae', .6)
    t.grain(.04, 80); t.age(.18, .25); gutter(t, .45, 16)


def sun(t, x, y, r=20):
    for i in range(12): a = i / 12 * TAU; t.line(wobble([(x + (r + 5) * math.cos(a), y + (r + 5) * math.sin(a)), (x + (r + 16) * math.cos(a), y + (r + 16) * math.sin(a))], t.R, .8), '#f0a020', 3)
    t.ell(x, y, r, '#f8d020'); t.ell(x, y, r, '#f0a020', w=2)


def kid(t, x, y, h, c, hair='#5a3010'):
    R = t.R; r = h * .15
    t.line(wobble([(x - r, y), (x, y - h * .35), (x + r, y)], R, .8), '#302020', 3); t.poly([(x - r, y - h * .7), (x + r, y - h * .7), (x + r * 1.2, y - h * .33), (x - r * 1.2, y - h * .33)], c)
    t.line(wobble([(x - r * 2.2, y - h * .5), (x, y - h * .65), (x + r * 2.2, y - h * .75)], R, .8), '#302020', 2.5)
    t.ell(x, y - h * .84, r, '#f0c8a0'); t.ell(x, y - h * .84, r, '#402010', w=1.8); t.arc(x, y - h * .85, r, 180, 360, hair, 4)
    for s in (-1, 1): t.ell(x + s * r * .35, y - h * .85, 1.3, '#201010')
    t.arc(x, y - h * .83, r * .5, 20, 160, '#802010', 1.5)


def waves(t, x0, x1, y0, y1, c='#2a60c0'):
    scribble(t, x0, y0, x1, y1, '#6a9ad8', 3, 6, .1, 3)
    for y in np.arange(y0 + 8, y1, 16): t.line([(x, y + 4 * math.sin(x / 7 + y)) for x in np.arange(x0, x1, 3)], c, 2.5)


def pg_sea(t, x, y, w, h):
    scribble(t, x, y + 40, x + w, y + h, '#8ab0e0', 3, 7, .5, 3); t.text(x + w / 2, y + 18, 'Under the sea', 'kid', 22, '#2a4aa0', rot=1, fit=w)
    crayon_fish(t, x + w * .35, y + h * .4, w * .17, '#e86a18'); crayon_fish(t, x + w * .68, y + h * .62, w * .15, '#e8a020', -1); crayon_fish(t, x + w * .3, y + h * .78, w * .1, '#d84a20')
    for i in range(7):
        u = x + 12 + i * (w - 24) / 6; t.line(wobble([(u, y + h), (u - 7, y + h - 20), (u + 6, y + h - 36), (u, y + h - 50 - t.R.uniform(0, 20))], t.R, 1.5), '#3a8a30', 3)
    for _ in range(8): t.ell(x + t.R.uniform(10, w - 10), y + t.R.uniform(50, h - 40), t.R.uniform(3, 6), '#3a60b0', w=1.5)


def pg_beach(t, x, y, w, h):
    scribble(t, x, y, x + w, y + h * .45, '#8ac0f0', 3, 8, .3, 3); waves(t, x, x + w, y + h * .45, y + h * .68); scribble(t, x, y + h * .68, x + w, y + h, '#e8c060', 3, 7, .4, 3)
    sun(t, x + w * .8, y + h * .17, w * .09); t.text(x + w * .32, y + h * .14, 'My family', 'kid', 22, '#c03030', rot=3, fit=w * .55)
    t.line(wobble([(x + w * .1, y + h * .66), (x + w * .9, y + h * .52)], t.R, 1), '#6a4020', 5)
    for i in range(8): u = x + w * (.14 + i * .1); v = y + h * (.655 - i * .0175); t.line([(u, v), (u, v + h * .1)], '#6a4020', 3)
    kid(t, x + w * .3, y + h * .97, h * .3, '#c03030'); kid(t, x + w * .52, y + h * .97, h * .33, '#3050a0'); kid(t, x + w * .7, y + h * .97, h * .2, '#30a050')


def pg_house(t, x, y, w, h):
    R = t.R; scribble(t, x, y, x + w, y + h * .75, '#f0c8a0', 3, 9, .6, 3); scribble(t, x, y + h * .75, x + w, y + h, '#d8b070', 3, 7, .2, 3)
    t.text(x + w / 2, y + 18, 'Our house', 'kid', 22, '#6a3020', rot=-2, fit=w)
    bx, by, bw, bh = x + w * .22, y + h * .5, w * .56, h * .32
    for i in range(9):
        u = bx + bw * i / 8; t.poly(wobble([(u - 14, by + 10), (u + R.uniform(-8, 8), by - h * R.uniform(.2, .3)), (u + 14, by + 10)], R, 2), R.choice(['#e84020', '#f08020', '#f0b020']))
    t.rect(bx, by, bx + bw, by + bh, '#e8e0d0'); t.line(wobble([(bx, by), (bx + bw, by), (bx + bw, by + bh), (bx, by + bh), (bx, by)], R, 1.5), '#4a3020', 3)
    t.poly([(bx - 10, by), (bx + bw / 2, by - h * .16), (bx + bw + 10, by)], '#8a3a2a')
    t.rect(bx + bw * .42, by + bh * .4, bx + bw * .58, by + bh, '#6a4020')
    for u in (.12, .7): t.rect(bx + bw * u, by + bh * .2, bx + bw * (u + .18), by + bh * .55, '#f0a020'); t.rect(bx + bw * u, by + bh * .2, bx + bw * (u + .18), by + bh * .55, '#4a3020', w=2)


def pg_spiral(t, x, y, w, h):
    t.text(x + w / 2, y + 18, 'Shells I found', 'kid', 22, '#2a6a50', rot=1.5, fit=w)
    for i, (u, v, s) in enumerate([(.28, .38, .17), (.72, .4, .15), (.3, .76, .15), (.7, .76, .18)]):
        cx, cy, r = x + w * u, y + h * v, w * s
        if i % 2: shell(t, cx, cy, r, '#f0b090')
        else: t.ell(cx, cy, r, '#e8d0b0'); t.line(wobble(spiral(cx, cy, r, 4, 120), t.R, .6), '#7a4a30', 2.5)


def pg_boat(t, x, y, w, h):
    scribble(t, x, y, x + w, y + h * .6, '#a8d0f0', 3, 9, .3, 3); waves(t, x, x + w, y + h * .6, y + h); sun(t, x + w * .2, y + h * .2, w * .08)
    cx, cy = x + w * .55, y + h * .66
    t.poly([(cx - w * .3, cy), (cx + w * .3, cy), (cx + w * .2, cy + h * .12), (cx - w * .2, cy + h * .12)], '#b04030'); t.line([(cx, cy), (cx, cy - h * .45)], '#5a3a20', 4)
    t.poly([(cx + 4, cy - h * .43), (cx + w * .26, cy - 6), (cx + 4, cy - 6)], '#f8f4e8'); t.poly([(cx - 4, cy - h * .36), (cx - w * .2, cy - 6), (cx - 4, cy - 6)], '#f0d060')
    t.text(x + w * .62, y + 16, 'Sailing', 'kid', 22, '#2a4aa0', rot=2)


def pg_city(t, x, y, w, h):
    R = t.R; scribble(t, x, y, x + w, y + h, '#3a4a80', 3, 6, 1.2, 3); t.ell(x + w * .78, y + h * .16, w * .09, '#f0e8a0')
    u = x
    while u < x + w - 10:
        bw = min(R.uniform(24, 44), x + w - u); bh = h * R.uniform(.3, .7); t.rect(u, y + h - bh, u + bw - 3, y + h, R.choice(['#20202a', '#2a2630', '#1a1a22']))
        for wy in np.arange(y + h - bh + 8, y + h - 10, 14):
            for wx in np.arange(u + 5, u + bw - 10, 11):
                if R.random() < .5: t.rect(wx, wy, wx + 5, wy + 7, '#f0c840')
        u += bw
    t.text(x + w * .35, y + 20, 'The city', 'kid', 22, '#f0f0e0', rot=-2)


def pg_spread(a, b):
    def f(t):
        spread(t); base = t.get(); a(t, 26, 24, 196, 272); b(t, 258, 24, 196, 272); wax(t, base, .4); t.grain(.05, 90); t.age(.15, .25); gutter(t, .45, 16)
    return f
def pg_one(a):
    def f(t):
        base = t.get(); a(t, 14, 14, 212, 272); wax(t, base, .4); t.grain(.05, 90); t.age(.2, .3)
    return f
for i, (a, b) in enumerate([(pg_beach, pg_sea), (pg_house, pg_spiral), (pg_boat, pg_city)]): REG[f'guide{i}'] = (480, 320, 1280, dict(seed=50 + i), pg_spread(a, b))
for i, a in enumerate([pg_sea, pg_beach, pg_house, pg_spiral, pg_boat, pg_city]): REG[f'page{i}'] = (240, 300, 640, dict(bg='#ece4cc', seed=60 + i), pg_one(a))


# ------------------------------------------------------------------ walls
def scrawl(seed, words_):
    def f(t):
        R = t.R; ink = '#141010'
        def sp(cx, cy, r, turns, w):
            a0 = R.uniform(0, 6); pts = [(cx + r * u * math.cos(a0 + u * turns * TAU) + 2 * math.sin(u * 20), cy + r * u * .95 * math.sin(a0 + u * turns * TAU)) for u in np.linspace(.03, 1, 220)]
            t.line(pts, ink, w, a=1)
        for _ in range(16): sp(R.uniform(20, 460), R.uniform(20, 270), R.uniform(14, 60), R.uniform(3, 7), R.uniform(1, 2.6))
        for _ in range(9):
            x, y, h = R.uniform(20, 460), R.uniform(120, 285), R.uniform(40, 90)
            t.ell(x, y - h, h * .09, h * .11, ink, w=1.8, a=1); t.line([(x - h * .2, y - h * 1.08), (x + h * .2, y - h * 1.08)], ink, 2.5, a=1); t.rect(x - h * .09, y - h * 1.22, x + h * .09, y - h * 1.08, ink, a=1)
            t.poly(wobble([(x - h * .13, y - h * .86), (x + h * .13, y - h * .86), (x + h * .18, y), (x - h * .18, y)], R, 1), ink, a=.85)
        for i, s in enumerate(words_):
            t.text(90 + (i % 3) * 150 + R.uniform(-20, 20), 60 + (i // 3) * 110 + R.uniform(-25, 25), s, R.choice(['scrawl', 'scrawl', 'hand']), R.uniform(18, 30), ink, rot=R.uniform(-14, 14), a=1, fit=150)
        for _ in range(40):
            x, y = R.uniform(0, 480), R.uniform(0, 290); t.line(wobble([(x, y), (x + R.uniform(-60, 60), y + R.uniform(-40, 40))], R, 2), ink, 1, a=.7)
        for _ in range(6): handwrite_a(t, R.uniform(10, 380), R.uniform(10, 250))
        x, y = t.grid(); e = np.minimum(np.minimum(x, 480 - x), np.minimum(y, 290 - y))
        t.put(t.get('a') * (.55 + .45 * ss(.3, .6, t.noise(120, 2))) * ss(0, 30, e + (t.noise(8, 3) - .5) * 40), 'a')
    return f
def handwrite_a(t, x, y):
    for i in range(5): t.text(x, y + i * 9, words(t.R, 5), 'hand', 10, '#141010', anchor='lm', a=.8)
for i, w in enumerate([['NO WAY OUT', 'THEY WATCH', 'ROUND AND ROUND', 'WHO AM I?', 'MIDNIGHT', 'AN ILLUSION'], ['WHERE IS THE SUN', 'REMEMBER', 'THEY TAKE IT', '12:00', 'NOTHING IS REAL', 'WAKE UP'], ['I SAW THEM', 'NO ESCAPE', 'THE CLOCKS', 'STOLEN', 'WHO WAS I', 'UNDERNEATH']]):
    REG[f'scrawl{i}'] = (480, 290, 1280, dict(bg='#141010', alpha=0, seed=70 + i), scrawl(i, w))


@pic(256, 256, 768, bg='#141010', alpha=0, seed=5)
def spiral_(t):
    for k in range(3): t.line(wobble(spiral(128, 128, 118 - k, 7, 400, k * .05), t.R, .8), '#141010', 3.2 - k, a=1 - k * .25)
    t.put(t.get('a') * (.6 + .4 * ss(.3, .6, t.noise(100, 2))), 'a')


@pic(560, 200, 1400, bg='#1f2a26', seed=22)
def chalk(t):
    R = t.R; t.put(C('#1f2a26') + (ss(.35, .95, t.noise(5, 5, )) * .09)[..., None]); base = t.get(); ch = '#dcdcd0'
    t.text(120, 28, 'The Engine', 'chalk', 26, ch); t.line(wobble([(60, 46), (180, 46)], R, .8), ch, 1.5)
    for i, s in enumerate(['Many minds, one will.', 'The engine gathers thought', 'and gives it force.', 'Seize it. Make it yours.']): t.text(28, 72 + i * 28, s, 'hand', 22, ch, anchor='lm')
    cx, cy = 360, 104
    for r in (70, 58, 30): t.line(wobble([(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(0, TAU, 60)], R, .7), ch, 1.8)
    t.line(spiral(cx, cy, 26, 4), ch, 1.5)
    for i in range(12):
        a = i / 12 * TAU; t.line([(cx + 58 * math.cos(a), cy + 58 * math.sin(a)), (cx + 70 * math.cos(a), cy + 70 * math.sin(a))], ch, 1.5)
        if i % 2: t.line([(cx + 32 * math.cos(a), cy + 32 * math.sin(a)), (cx + 56 * math.cos(a), cy + 56 * math.sin(a))], ch, 1)
    for i in range(5):
        px, py = 500 + (i % 2) * 30, 30 + i * 34; t.ell(px, py, 7, ch, w=1.5); t.line(wobble([(px - 9, py), (cx + 74, cy + (i - 2) * 12)], R, .8), ch, 1.2)
    t.text(270, 186, 'FOCUS', 'chalk', 20, '#e8d890', rot=4)
    wax(t, base, .55)


@pic(300, 240, 1024, bg='#0e3a4a', seed=33)
def neptune(t):
    x, y = t.grid(); R = t.R; t.put(mix(C('#1a6a78'), C('#061c2c'), (y / 240)[..., None]))
    for i in range(9): a = -1.2 + i * .3; t.poly([(150, -20), (150 + 400 * math.sin(a - .06), 400 * math.cos(a)), (150 + 400 * math.sin(a + .06), 400 * math.cos(a))], '#2a7a84')
    t.put(mix(mix(C('#1a6a78'), C('#061c2c'), (y / 240)[..., None]), t.get(), .35))
    g = '#d8b060'
    t.line([(150, 70), (150, 215)], g, 5)
    t.line([(150 + 34 * math.cos(a), 110 + 30 * math.sin(a)) for a in np.linspace(0, math.pi, 30)], g, 5)
    for dx in (-34, 0, 34):
        top = 66 if not dx else 84; t.line([(150 + dx, 112), (150 + dx, top)], g, 5); t.poly([(150 + dx - 8, top + 8), (150 + dx, top - 10), (150 + dx + 8, top + 8)], g)
    for i, (fx, fy, s) in enumerate([(60, 120, 22), (240, 150, 26), (75, 180, 14), (235, 100, 13)]):
        d = 1 if fx < 150 else -1; c = ['#e89040', '#e8c050', '#d86040', '#80c0b0'][i]
        t.ell(fx, fy, s, s * .55, c); t.poly([(fx - d * s * .8, fy), (fx - d * s * 1.6, fy - s * .5), (fx - d * s * 1.6, fy + s * .5)], c); t.ell(fx + d * s * .5, fy - s * .1, s * .1, '#10202a')
        t.arc(fx, fy, s * .4, 100 if d > 0 else -80, 260 if d > 0 else 80, '#f8e8c0', 1.5)
    for _ in range(24): t.ell(R.uniform(20, 280), R.uniform(60, 220), R.uniform(1.5, 4), '#a8d8d8', w=.8)
    for j in range(3): t.line([(u, 205 + j * 9 + 4 * math.sin(u / 9 + j)) for u in range(0, 301, 4)], '#6ab0b8', 2)
    t.text(150, 30, "NEPTUNE'S KINGDOM", 'deco', 30, '#f0d890', fit=270, stroke=1.5, sc='#0a2a34')
    t.rect(6, 6, 294, 234, g, w=2.5); t.rect(11, 11, 289, 229, g, w=.8); t.grain(.06); t.age(.3, .4, '#10201c')


def build(name):
    w, h, size, kw, fn = REG[name]
    k = max(2, math.ceil(size * 1.5 / max(w, h))); kit.scale(k)
    t = Tile(w, h, **kw); fn(t)
    im = t.im
    if kw.get('alpha', 1) == 0: im = im.convert('RGBA'); im.putalpha(t.L['a'])
    out(im, name.rstrip('_'), size, 60 if im.mode == 'RGBA' else 80)


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(2) as p: p.map(build, sys.argv[1:] or list(REG))
