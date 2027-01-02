"""Surfaces, decals and signage for Wells Street station.
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_subway.py [names...]"""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *
import tex_world as TW
import graffiti as GF
from concurrent.futures import ThreadPoolExecutor

O = 'subway'


def scan(pid, n):
    f = TW.scan(pid)
    c, nm = TW.load(f['c'], n), TW.load(f['n'], n)
    o = TW.load(f['o'], n).copy() if 'o' in f else np.dstack([np.ones((n, n), np.float32), TW.load(f['r'], n)[..., 0], np.zeros((n, n), np.float32)])
    h = TW.depth(f['d'], n) if 'd' in f else height_from(nm)
    return c, nm, o, h


def z(v): return (v - v.mean()) / (v.std() + 1e-6)


def runs(n, seed, cols=40, amt=1.0):
    """Vertical water runs: thin streaks of varied length hanging from scattered sources."""
    R = rng(seed); out = np.zeros((n, n), np.float32); y = np.arange(n)[:, None] / n
    for _ in range(cols):
        x0, y0, L, w = R.random(), R.random(), R.uniform(.15, .7), R.uniform(.002, .012)
        k = R.uniform(.3, 1)
        xs = np.arange(int((x0 - w * 4) * n), int((x0 + w * 4) * n) + 1); prof = np.exp(-((xs / n - x0) / w) ** 2)
        t = (y - y0) % 1; fall = np.clip(1 - t / L, 0, 1) ** 1.3 * sstep(0, .03, t)
        out[:, xs % n] += (fall * prof[None] * k).astype(np.float32)
    wob = fbm(n, (6, 60), 3, seed + 5)
    return np.clip(out * (.5 + wob) * amt, 0, 1)


def write(name, c, xy, h, orm, kind, depth, scale, src, q=70, nsize=768, budget=150, osize=384, mid=.8, **o):
    save(name + '_c', np.clip(c, 0, 1), q)
    pack(name, normals(xy), h, nsize, budget, mid=mid)
    save(name + '_o', np.clip(orm, 0, 1), 78, osize)
    declare(O, name, kind, depth, scale, src, **o)


# ------------------------------------------------------------------ surfaces
def wall(n=1024):
    """Old lime plaster: broad areas where the skim has come away, rust runs and soot."""
    c, nm, o, h = scan('worn_mossy_plasterwall', n)
    c2, nm2, o2, h2 = scan('rough_plaster_broken', n)
    c3, nm3, _, _ = scan('grey_plaster_02', n)
    f = fbm(n, 3, 7, 70, gain=.6) + (level(h2, 2, 98, flat=.1) - .5) * .3
    cut = np.percentile(f, 22); gone = sstep(cut + .008, cut - .008, f)
    top = TW.grade(TW.flatten(c, .4), .3, .55, '#b2b09a', .9)
    top = top * (.9 + .2 * level(TW.lum(c3), 2, 98, flat=.1))[..., None]
    under = TW.grade(c2, .25, .42, '#a09484', 1.0) * (.8 + .35 * level(TW.lum(c), 2, 98, flat=.1))[..., None]
    col = mix(top, under, gone)
    stain = sstep(.5, .9, fbm(n, 3, 6, 71)); r = runs(n, 72, 16); r2 = runs(n, 73, 12)
    col = mix(col, col * hexc('#a07a58') * 1.3, np.clip(r * .6, 0, 1))
    col = mix(col, col * .6, np.clip(r2 * .5 + stain * .4, 0, 1))
    edge = np.clip(blur(gone, 4) - gone, 0, 1) * 2; inner = np.clip(gone - blur(gone, 5), 0, 1) * 2
    col = col * (1 + .12 * edge - .3 * inner)[..., None]
    hh = np.clip(.75 - .5 * blur(gone, 1.5) + .2 * (level(h, flat=.04) - .5) + .25 * gone * (level(h2, flat=.05) - .5), 0, 1)
    xy = tilt(nm, 1.8) * (1 - gone[..., None] * .5) + tilt(nm2, 1.3) * gone[..., None] + slope(blur(hh, 1.5), 6)
    orm = np.dstack([1 - .4 * inner, .8 + .15 * gone - .15 * r2, np.zeros_like(hh)])
    write('swall', col, xy, hh, orm, 'plaster', .012, 3.4, ['worn_mossy_plasterwall', 'rough_plaster_broken', 'grey_plaster_02'], budget=160)


def skim(n=1024):
    """Plainer painted plaster in vertical bays, as beside the crater."""
    c, nm, o, h = scan('grey_plaster_02', n)
    col = TW.grade(TW.flatten(c, .6), .35, .55, '#b0b098', .75)
    j, var, fx, fy = TW.joints(n, 3, 1, 0, .0025, 5)
    j = j * (np.abs(fy - .5) < .499)
    r = runs(n, 81, 12); g = sstep(.5, .95, fbm(n, 4, 5, 82))
    col = col * (1 + .08 * (var - .5))[..., None] * (1 - .25 * j)[..., None]
    col = mix(col, col * hexc('#a08a70') * 1.3, r * .4); col = mix(col, col * .7, g * .4)
    H = level(h, 2, 98, flat=.05); hh = np.clip(.6 + .4 * H - j * .6, 0, 1)
    xy = tilt(nm, 1.6) + slope(blur(j, 1.2) * -1, 2)
    orm = np.dstack([1 - .5 * j, .78 + .15 * H - .15 * g, np.zeros_like(H)])
    write('sskim', col, xy, hh, orm, 'plaster', .006, 3.0, 'grey_plaster_02', q=55, nsize=512, budget=90, shadow=.5)


def conc(n=1024):
    """Board-marked concrete of the piers and girders."""
    c, nm, o, h = scan('concrete_layers', n)
    c2, nm2, _, _ = scan('concrete_wall_007', n)
    col = TW.grade(TW.flatten(c, .4), .4, .46, '#a8a898', 1.5)
    col = col * (.85 + .3 * level(TW.lum(c2), 2, 98))[..., None]
    r = runs(n, 91, 20); g = sstep(.5, .9, fbm(n, 3, 6, 92))
    col = mix(col, col * .55, np.clip(g * .5 + r * .35, 0, 1))
    col = mix(col, col * hexc('#a08060') * 1.3, runs(n, 93, 10) * .6)
    H = level(height_from(nm), 1.5, 98, flat=.05); hh = np.clip(H, 0, 1)
    xy = tilt(nm, 1.8) + tilt(nm2, 1.0)
    orm = np.dstack([.5 + .5 * o[..., 0], np.clip(.75 + .2 * H - .2 * r, 0, 1), np.zeros_like(H)])
    write('spier', col, xy, hh, orm, 'concrete', .008, 2.4, ['concrete_layers', 'concrete_wall_007'], nsize=512, budget=100, shadow=.6)


def floor(n=1024):
    """Worn screed, polished along the walking line, with saw cuts and gum."""
    c, nm, o, h = scan('garage_floor', n)
    c2, nm2, _, h2 = scan('concrete_floor_damaged_01', n)
    col = TW.grade(TW.flatten(c, .6), .35, .40, '#a8a898', 1.1)
    col = col * (.9 + .2 * level(TW.lum(c2), 2, 98, flat=.1))[..., None]
    j, var, fx, fy = TW.joints(n, 1, 1, 0, .0015, 7); j = j * (.4 + .6 * fbm(n, 8, 3, 104))
    g = sstep(.45, .85, fbm(n, 4, 6, 101)); wear = sstep(.35, .7, fbm(n, 3, 4, 102))
    R = rng(103); gum = np.zeros((n, n), np.float32); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
    for _ in range(160):
        x, y, r = R.integers(8, n - 8), R.integers(8, n - 8), R.uniform(1.5, 4.5); d.ellipse([x - r, y - r, x + r, y + r], fill=int(R.integers(90, 255)))
    gum = blur(arr(im), .8)
    col = col * (1 - .18 * j)[..., None] * (1 + .05 * (var - .5))[..., None]
    col = mix(col, col * .7, g * .5); col = mix(col, col * .45, gum * .7)
    H = level(height_from(nm), 2, 98, flat=.03); hh = np.clip(.7 + .3 * H - j * .7, 0, 1)
    xy = tilt(nm, 1.8) + tilt(nm2, .8) + slope(blur(j, 1) * -1, 1.5)
    rough = np.clip(.78 - .38 * wear + .15 * g + (H - .5) * .2 + j, .3, 1)
    write('sfloor', col, xy, hh, np.dstack([1 - .5 * j, rough, np.zeros_like(H)]), 'concrete', .005, 4.0, ['garage_floor', 'concrete_floor_damaged_01'], nsize=512, budget=80, shadow=.5)


def tile(n=1024, k=8):
    """Square glazed tile, 200 mm, crazed and grimy, a few cracked or gone."""
    R = rng(111); y, x = np.mgrid[0:n, 0:n] / n; s = n / k
    cx, cy = (x * k).astype(int), (y * k).astype(int); fx, fy = (x * k) % 1, (y * k) % 1
    e = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)) * s
    V = R.random((k, k, 4))[cy, cx]
    face = sstep(2, 4.5, e); bev = sstep(1.5, 10, e) ** .6
    sc, snm, _, sh = scan('cracked_concrete_wall', n); det = level(TW.lum(sc), 2, 98, flat=.1)
    col = hexc('#c4c4a4') * (.88 + .14 * V[..., 0])[..., None] * np.ones((n, n, 1))
    col = col * (.9 + .14 * det)[..., None]
    dirt = fbm(n, 4, 6, 112); r = runs(n, 113, 26)
    grime = np.clip(sstep(.5, .95, dirt) * .5 + r * .4 + (1 - sstep(3, 16, e)) * .22, 0, .9)
    col = mix(col, hexc('#4e4a3a'), grime * .8)
    # hairline cracks across some tiles
    im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); rr = random.Random(4)
    for _ in range(9):
        i, j = rr.randrange(k), rr.randrange(k); px, py = i * s + rr.uniform(0, s), j * s
        pts = [(px, py)]
        for t in range(1, 9): px = min((i + 1) * s, max(i * s, px + rr.uniform(-14, 14))); pts.append((px, j * s + t * s / 8))
        d.line(pts, fill=255, width=2)
    cr = blur(arr(im), .7)
    col = mix(col, hexc('#3a362c'), cr * .8)
    gone = (V[..., 1] < .02) * 1.0
    corner = np.hypot(np.where(V[..., 2] < .5, fx, 1 - fx), np.where(V[..., 3] < .5, fy, 1 - fy))
    chip = (V[..., 1] < .2) * sstep(.26, .22, corner + (fbm(n, 48, 3, 114) - .5) * .2)
    bare = np.maximum(gone, chip) * face
    col = mix(col, hexc('#7a7464') * (.75 + .4 * det)[..., None], bare)
    col = mix(hexc('#3e3a30') * (.7 + .6 * det)[..., None], col, face)
    h = bev * (.92 + .08 * V[..., 2]) * (1 - bare * .6) - cr * .15 + (1 - face) * det * .1 + bare * det * .1
    lean = (V[..., 2:] - .5) * .07 * (face * (1 - bare))[..., None]
    xy = slope(blur(h, 1.2), 5) + lean + slope(fbm(n, 24, 2, 115), 3) * face[..., None]
    rough = np.clip(.16 + .6 * (1 - face) + .55 * grime + .8 * bare + .1 * V[..., 0], 0, 1)
    write('stile', col, xy, np.clip(h, 0, 1), np.dstack([.5 + .5 * face, rough, np.zeros_like(h)]), 'tile', .006, 1.6, 'cracked_concrete_wall', nsize=768, budget=110, shadow=.4)


def steel(n=512):
    """Fluted stainless cladding of the train, brushed along its length."""
    y, x = np.mgrid[0:n, 0:n] / n; ribs = 16; f = (y * ribs) % 1
    h = sstep(0, .3, f) * sstep(1, .7, f)
    br = fbm(n, (128, 2), 3, 121); g = sstep(.45, .9, fbm(n, 3, 5, 122)); r = runs(n, 123, 14)
    col = hexc('#a8acac') * (.86 + .2 * br)[..., None] * np.ones((n, n, 1))
    col = mix(col, hexc('#3c3a34'), np.clip(g * .5 + r * .5 + (1 - h) * .25, 0, 1))
    orm = np.dstack([.55 + .45 * h, np.clip(.28 + .15 * br + .35 * g + .2 * r, 0, 1), np.clip(1 - .6 * g - .4 * r, 0, 1)])
    write('sflute', col, slope(blur(h, 1.5), 4), h, orm, 'metal', .012, 1.0, None, nsize=256, budget=40, osize=256, mid=.7)


def wool(n=512):
    """Coarse army blanket."""
    c, nm, o, h = scan('poly_wool_herringbone', n)
    c = np.tile(resize(c, n // 2), (2, 2, 1)); nm = np.tile(resize(nm, n // 2), (2, 2, 1))
    col = TW.grade(c, .2, .5, '#a0a088', 1.6)
    g = sstep(.45, .9, fbm(n, 4, 5, 131)); col = mix(col, col * .7, g * .6)
    save('swool_c', col, 72); save('swool_n', normals(tilt(nm, 2.0)), 80); save('swool_o', np.dstack([np.ones_like(g), .95 - .1 * g, g * 0]), 70, 128)
    declare(O, 'swool', 'fabric', 0, .5, 'poly_wool_herringbone', wear=0)


# ------------------------------------------------------------------ decals
def rgba(col, a):
    return np.dstack([np.broadcast_to(hexc(col) if isinstance(col, str) else col, a.shape + (3,)), np.clip(a, 0, 1)]).astype(np.float32)


def edgefade(w, h, k=.08):
    y, x = np.mgrid[0:h, 0:w]; return np.clip(np.minimum.reduce([x, y, w - 1 - x, h - 1 - y]) / (min(w, h) * k), 0, 1)


def leak(seed, w=256, h=512, col='#5a3a1c', k=.8):
    """Rust and lime weeping from a joint."""
    R = rng(seed); y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]
    a = np.zeros((h, w), np.float32); wob = (fbm(h, (8, 4), 3, seed, m=w) - .5) * .04
    for _ in range(26):
        x0 = np.clip(R.normal(.5, .17), .1, .9); L = R.uniform(.25, 1); wd = R.uniform(.006, .04)
        t = np.clip(1 - y / L, 0, 1); a += np.exp(-((x + wob - x0) / (wd * (.5 + t))) ** 2) * t ** .8 * R.uniform(.3, 1)
    body = sstep(.0, .5, (1 - np.abs(x - .5) * 2.4) - y * 2.2 + (fbm(h, 6, 5, seed + 1, m=w) - .5))
    fine = fbm(h, (4, 40), 4, seed + 2, m=w)
    a = np.clip(a * (.3 + fine) * .7 + body * .45, 0, 1) * sstep(0, .12, y) * edgefade(w, h)
    c = mix(hexc(col) * np.ones((h, w, 1)), hexc(col) * .45, sstep(.5, 1, a))
    return rgba(c, a * k)


def damp(seed, n=384, col='#2a2418', k=.6):
    y, x = np.mgrid[0:n, 0:n] / n - .5; r = np.hypot(x, y) * 2
    f = fbm(n, 4, 6, seed); m = (1 - r) + (f - .5) * 1.1 - .15
    inside = sstep(0, .35, m); tide = np.exp(-((m - .03) / .025) ** 2) + .5 * np.exp(-((m - .18) / .03) ** 2)
    return rgba(col, (inside * .6 + tide * .18) * k * (.6 + .6 * fbm(n, 24, 3, seed + 1)) * edgefade(n, n))


def spall(seed, n=384):
    """A patch where paint and skim have flaked off, with a lifted lip."""
    c, nm, _, h = scan('rough_plaster_03', 512); c = c[:n, :n]
    y, x = np.mgrid[0:n, 0:n] / n - .5; r = np.hypot(x * 1.1, y * .9) * 2
    f = fbm(n, 3, 7, seed, gain=.6); m = (1 - r) * 1.2 + (f - .5) * 1.5 - .35
    inside = sstep(0, .015, m); lip = sstep(-.06, 0, m) * (1 - inside)
    sh = np.clip(ndimage.shift(inside, (-5, -3), order=1) * -1 + inside, 0, 1)
    under = TW.grade(c, .3, .38, '#9a9080', 1.2) * (1 - .6 * blur(sh, 3))[..., None]
    col = mix(hexc('#b8b4a0') * np.ones((n, n, 1)), under, inside)
    return rgba(col, np.maximum(inside * .9, lip * .35) * edgefade(n, n, .04))


def scribble(W, R, box, col, wd, k=.85):
    """Loose looping scrawl."""
    x0, y0, x1, y1 = box; im, d = GF.mask(W.w, W.h); n = R.randint(9, 16)
    P = [(x0 + (x1 - x0) * (i / n) + R.uniform(-.12, .12) * (x1 - x0), R.uniform(y0, y1)) for i in range(n + 1)]
    GF.stroke(d, GF.curve(P, 10), wd, wd * .7, .2)
    m = GF.M(im); m = np.maximum(m, GF.drips(m, R, 3, (y1 - y0) * .5, wd * .4)); W.paint(m, col, k, 1.3)


WORDS = ['KREO', 'VAST', 'MEND', 'OZ', 'SKAR', 'LUME', 'DRIFT', 'NOX', 'HELM', 'WAKE', 'ZEST', 'RUNE']


def hand(W, word, box, R, col, wd, k=.85, drip=3):
    """A quick, rounded handstyle: one flowing line through each letter."""
    x0, y0, x1, y1 = box; H = y1 - y0; im, d = GF.mask(W.w, W.h)
    L = GF.letters(word, R, box, slant=R.uniform(.15, .4), jit=.1, bounce=.1, overlap=.15, first=1.25, last=1.15, tilt=.12)
    prev = None
    for c, paths, (cx, cy, cw, ch) in L:
        for s in paths:
            P = GF.overshoot(s, ch * R.uniform(0, .1), ch * R.uniform(.05, .2))
            Q = [P[0]]
            for a, b in zip(P, P[1:]):
                t = b - a; nrm = np.array([-t[1], t[0]]); Q += [a + t * .5 + nrm * R.uniform(-.12, .12), b]
            Q = GF.curve(Q, 6)
            if prev is not None and R.random() < .6: GF.stroke(d, GF.curve([prev, (prev + Q[0]) / 2 + (0, ch * .15), Q[0]], 8), wd * .6, wd * .8)
            GF.stroke(d, Q, wd * 1.15, wd * .7, .25); prev = Q[-1]
    if R.random() < .6:
        a = np.array([x0, y1 + H * .15]); b = np.array([x1 + H * .1, y1])
        GF.stroke(d, GF.curve([prev, b, (a + b) / 2 + (0, H * .08), a], 10), wd, wd * .4, .3)
    m = GF.M(im); m = np.maximum(m, GF.drips(m, R, drip, H * .5, wd * .4)); W.paint(m, col, k, 1.4)


def tagwall(seed, w, h, inks, n=7, big=None):
    R = random.Random(seed); W = GF.Wall(w, h, seed)
    for i in range(n):
        s = h * R.uniform(.09, .16); word = R.choice(WORDS); l = min(w * .5, s * .75 * len(word))
        gx, gy = i % 3, (i // 3) % 3
        x = np.clip(w * (.08 + gx * .3 + R.uniform(-.05, .08)), w * .05, w * .93 - l); y = np.clip(h * (.12 + gy * .28 + R.uniform(-.06, .06)), h * .08, h * .85 - s)
        if R.random() < .25: scribble(W, R, (x, y, x + l, y + s), R.choice(inks), s * .07, .6)
        else: hand(W, word, (x, y, x + l, y + s), R, R.choice(inks), s * .075, R.uniform(.5, .85), R.randint(0, 3))
    if big:
        word, col = big; hand(W, word, (w * .18, h * .32, w * .8, h * .62), R, col, h * .024, .85, 6)
    return W.done(.55, .85, .95, .88)


def decals():
    A = Atlas(O, 'sdec', 2048, 2048)
    teal, red, pale, dark = '#3aa8b8', '#8a2a20', '#c8ccc0', '#1c1c1a'
    A.add('sd_tags0', tagwall(1, 760, 500, [teal, teal, dark, pale], 7, ('NEUR', teal)))
    A.add('sd_tags1', tagwall(2, 760, 500, [red, dark, red, pale], 7, ('JADE', red)))
    A.add('sd_tags2', tagwall(3, 500, 500, [teal, dark, pale], 6))
    for i, (wd, c) in enumerate([('SKAR', teal), ('OZ', pale), ('LUME', red), ('DRIFT', teal), ('NOX', dark), ('WAKE', pale)]):
        R = random.Random(20 + i); W = GF.Wall(320, 180, 20 + i); hand(W, wd, (40, 55, 260, 120), R, c, 6); A.add(f'sd_tag{i}', W.done(.45, .85, .95, .9))
    A.add('sd_scrawl', (lambda W, R: (scribble(W, R, (50, 60, 330, 300), pale, 7), W.done(.4, .8, .95, .85))[1])(GF.Wall(380, 380, 9), random.Random(9)))
    A.add('sd_rust0', leak(31)); A.add('sd_rust1', leak(32, col='#6a4424')); A.add('sd_soot0', leak(33, col='#1c1812', k=.85)); A.add('sd_lime', leak(34, col='#b8b4a0', k=.45))
    A.add('sd_damp0', damp(41)); A.add('sd_damp1', damp(42, col='#3a2c1a'))
    A.add('sd_spall0', spall(51)); A.add('sd_spall1', spall(52))
    # rising damp along the foot of a wall
    w, h = 1000, 200; y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]
    top = .35 + .4 * fbm(1, (1, 12), 4, 61, m=w); f = fbm(h, (4, 20), 5, 62, m=w)
    m = y - top + (f - .5) * .5; a = sstep(-.1, .6, m) * .75 + np.exp(-(m / .05) ** 2) * .08
    A.add('sd_foot', rgba('#1e1a12', a * sstep(0, .06, np.minimum(x, 1 - x))))
    # cracks running out from an impact
    n = 500; im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); R = random.Random(7)
    def br(px, py, a, L, wd):
        for _ in range(int(L / 6)):
            a += R.uniform(-.35, .35); qx, qy = px + math.cos(a) * 6, py + math.sin(a) * 6; d.line([px, py, qx, qy], fill=255, width=max(1, round(wd))); px, py = qx, qy; wd *= .975
            if R.random() < .07 and wd > 1.5: br(px, py, a + R.choice([-1, 1]) * .9, L * .35, wd * .7)
    for i in range(11): a = i / 11 * 6.283 + R.uniform(-.2, .2); br(n / 2 + math.cos(a) * 30, n / 2 + math.sin(a) * 50, a, R.uniform(90, 200), 4)
    m = arr(im); yy, xx = np.mgrid[0:n, 0:n] / n - .5; dust = sstep(.5, .1, np.hypot(xx * 1.3, yy)) * fbm(n, 8, 4, 8)
    A.add('sd_cracks', rgba(mix(hexc('#a8a494') * np.ones((n, n, 1)), hexc('#14120e'), np.clip(m * 1.5, 0, 1)), np.maximum(m * .9, dust * .35) * edgefade(n, n)))
    # smudged glass
    n = 380; f = fbm(n, 5, 6, 71); st = fbm(n, (3, 30), 3, 72); yy, xx = np.mgrid[0:n, 0:n] / n
    e = 1 - sstep(0, .2, np.minimum.reduce([xx, yy, 1 - xx, 1 - yy]))
    A.add('sd_smudge', rgba('#8a9488', (.08 + .3 * sstep(.45, .9, f) + .15 * sstep(.6, .9, st) + .3 * e * f)))
    save('sdec_c', A.done(), 60, aq=40)
    credit(O, 'sdec', 'rough_plaster_03')


# ------------------------------------------------------------------ signage and lit panels
def text(d, box, s, kind='bold', fill=(255, 255, 255), maxpx=300):
    x0, y0, x1, y1 = box; px = min(maxpx, int((y1 - y0) * 1.3))
    while px > 6:
        f = font(kind, px); b = d.textbbox((0, 0), s, font=f)
        if b[2] - b[0] <= x1 - x0 and b[3] - b[1] <= y1 - y0: break
        px = int(px * .94) - 1
    d.text(((x0 + x1) / 2 - (b[0] + b[2]) / 2, (y0 + y1) / 2 - (b[1] + b[3]) / 2), s, font=f, fill=fill)


def hoarding(seed, pal, word, w=1000, h=400):
    """A torn, over-painted advertising hoarding lit from below."""
    R = random.Random(seed); y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    c = mix(hexc(pal[0]) * np.ones((h, w, 1), np.float32), hexc(pal[1]), sstep(.2, .9, x + (fbm(h, (2, 5), 4, seed, m=w) - .5)))
    for i in range(4):
        cx, cy, r = R.random(), R.random(), R.uniform(.3, .7)
        m = sstep(r, r * .5, np.hypot((x - cx) * 2.5, y - cy) + (fbm(h, (3, 8), 4, seed + i, m=w) - .5) * .6)
        c = mix(c, hexc(pal[2 + i % 2]), m * .6)
    im = img(c); d = ImageDraw.Draw(im)
    text(d, (w * .08, h * .14, w * .62, h * .36), R.choice(['ESCAPE', 'DREAM ON', 'NEW SEASON', 'FEEL ALIVE']), 'heavy', (215, 212, 200))
    for i in range(3): d.rectangle([w * .1, h * (.42 + i * .05), w * (.1 + R.uniform(.2, .4)), h * (.44 + i * .05)], fill=(200, 198, 188))
    c = arr(im.filter(ImageFilter.GaussianBlur(1.5))).copy()
    # torn sheets reveal older layers
    for i in range(3):
        f = fbm(h, (3, 8), 7, seed * 7 + i, gain=.6, m=w); t = np.percentile(f, 84); m = sstep(t, t + .006, f); lip = sstep(t - .012, t, f) * (1 - m)
        c = mix(c, hexc(['#8c887a', '#66767a', '#8a7a66'][i]) * (.75 + .4 * fbm(h, (8, 20), 3, i, m=w))[..., None], m * .8); c = mix(c, hexc('#c0bcae'), lip * .5)
    W = GF.Wall(w, h, seed)
    for _ in range(11):
        s = h * R.uniform(.12, .24); wd = R.choice(WORDS); l = s * .7 * len(wd); px, py = R.uniform(0, w - l), R.uniform(h * .05, h * .9 - s)
        hand(W, wd, (px, py, px + l, py + s), R, R.choice(['#1a1a1a', '#1a1a1a', '#c0c8c8', '#34487a', '#8a3a30']), s * .07, .7, 2)
    for _ in range(3):
        px, py = R.uniform(0, w * .7), R.uniform(h * .1, h * .5); scribble(W, R, (px, py, px + w * .25, py + h * .35), R.choice(['#1a1a1a', '#b0c0c0']), 5, .6)
    hand(W, word, (w * .3, h * .35, w * .72, h * .68), R, '#1a1a1a', h * .03, .75, 6)
    c = mix(c, W.c, W.a * .85)
    c = c * (1 - .35 * sstep(.5, .9, fbm(h, (2, 40), 4, seed + 50, m=w)))[..., None]
    seams = (np.abs(((x * 6) % 1) - .5) > .497); c = c * (1 - .35 * seams)[..., None]
    l = c.mean(-1, keepdims=True); c = l + (c - l) * .75
    # floodlit from a trough at the foot
    lamps = .7 + .3 * np.cos(x * 6.283 * 5)
    glow = (.45 + 1.0 * np.exp(-(1 - y) * 2.2) * lamps)
    return np.clip(c * glow[..., None] * 1.2, 0, 1)


def cabin(seed, w=500, h=300):
    """The lit inside of a carriage seen through its window."""
    R = random.Random(seed); y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    c = mix(hexc('#78b8a8') * np.ones((h, w, 1)), hexc('#1e4444'), sstep(.1, .9, y))
    c = c * (.8 + .3 * fbm(h, (3, 5), 3, seed, m=w))[..., None]
    im = img(c); d = ImageDraw.Draw(im)
    d.rectangle([0, h * .06, w, h * .11], fill=(235, 255, 245))
    for i in range(4): d.rectangle([w * (.04 + i * .25), h * .15, w * (.22 + i * .25), h * .27], fill=R.choice([(110, 120, 100), (80, 115, 120), (110, 100, 95), (100, 125, 110)]))
    for i in range(2):
        x0 = w * (.06 + i * .5); d.rounded_rectangle([x0, h * .32, x0 + w * .38, h * .68], 10, fill=(18, 34, 34), outline=(60, 90, 88), width=4)
    for _ in range(seed % 2):
        px = R.uniform(.15, .85) * w; col = (22, 36, 36)
        d.ellipse([px - 20, h * .42, px + 20, h * .42 + 48], fill=col); d.rounded_rectangle([px - 48, h * .6, px + 48, h * 1.1], 26, fill=col)
    d.rectangle([0, h * .8, w, h], fill=(40, 78, 70)); d.rectangle([0, h * .8, w, h * .82], fill=(80, 120, 110))
    for px in (.5, R.uniform(.1, .3)): d.rectangle([w * px - 4, 0, w * px + 4, h], fill=(150, 190, 180)); d.rectangle([w * px - 4, 0, w * px - 2, h], fill=(230, 255, 245))
    d.rectangle([0, h * .13, w, h * .145], fill=(120, 160, 150))
    c = arr(im.filter(ImageFilter.GaussianBlur(3.5)))
    e = np.minimum.reduce([x, y, 1 - x, 1 - y]); c = c * (.4 + .6 * sstep(0, .25, e))[..., None] * (.75 + .35 * np.exp(-((x - .4) / .4) ** 2))[..., None]
    return c * (.8 + .25 * fbm(h, (4, 6), 4, seed + 3, m=w))[..., None]


def signs():
    A = Atlas(O, 'ssign', 2048, 1536, fill=(20, 20, 20))
    A.add('ss_hoard0', hoarding(1, ['#6a7a80', '#a89878', '#3a5a6a', '#8a4a3a'], 'KROME'))
    A.add('ss_hoard1', hoarding(2, ['#8a8068', '#4a6a70', '#b0a890', '#6a3a30'], 'VASTO'))
    A.add('ss_hoard2', hoarding(3, ['#4a6068', '#90988a', '#a07850', '#2a3a48'], 'ZEPHYR'))
    for i in range(2): A.add(f'ss_cabin{i}', cabin(10 + i))
    A.add('ss_cabin2', cabin(12, 500, 300)[:, 150:300].copy())
    def plate(name, w, h, bg, fg, s, kind='bold', seed=0, pad=.16):
        im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im); text(d, (w * .07, h * pad, w * .93, h * (1 - pad)), s, kind, fg)
        c = arr(im) * (.75 + .3 * fbm(h, (2, 8), 4, seed, m=w))[..., None]; A.add(name, c)
    plate('ss_exit', 480, 110, (6, 14, 10), (90, 255, 150), 'CITY EXIT', seed=1)
    plate('ss_station', 480, 110, (28, 52, 44), (190, 200, 185), 'Wells Street', 'serifb', 2)
    plate('ss_dest', 400, 90, (8, 8, 8), (255, 170, 60), 'LOOP  4', 'mono', 3)
    plate('ss_tickets', 400, 90, (40, 30, 24), (170, 160, 130), 'TICKETS', 'serifb', 4)
    # payphone face
    w, h = 240, 400; im = Image.new('RGB', (w, h), (120, 124, 124)); d = ImageDraw.Draw(im)
    d.rectangle([20, 20, w - 20, 110], fill=(200, 200, 185)); text(d, (30, 28, w - 30, 60), 'LOCAL CALL 35c', 'bold', (30, 30, 40))
    for i in range(4): d.rectangle([34, 70 + i * 9, w - 40 - (i * 23) % 60, 73 + i * 9], fill=(80, 80, 80))
    d.rectangle([60, 140, w - 60, 290], fill=(40, 42, 44))
    for i in range(12):
        x0, y0 = 72 + (i % 3) * 34, 150 + (i // 3) * 34; d.rectangle([x0, y0, x0 + 28, y0 + 28], fill=(170, 172, 170)); text(d, (x0 + 6, y0 + 6, x0 + 22, y0 + 22), '123456789*0#'[i], 'bold', (20, 20, 20))
    d.rectangle([150, 118, 200, 126], fill=(10, 10, 10)); d.rectangle([80, 320, 160, 370], fill=(15, 15, 15))
    A.add('ss_phone', arr(im) * (.7 + .35 * fbm(h, (6, 4), 4, 5, m=w))[..., None])
    # daylight at the head of the stairs: a blurred street beyond the gate
    w, h = 480, 320; y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    c = mix(hexc('#e8f4ec') * np.ones((h, w, 1)), hexc('#8aa098'), sstep(.4, 1, y))
    R = random.Random(3)
    for _ in range(6):
        x0 = R.random(); c = c * (1 - .35 * ((x > x0) & (x < x0 + R.uniform(.08, .25)) & (y < R.uniform(.5, .8))))[..., None]
    A.add('ss_day', ndimage.gaussian_filter(c, (10, 10, 0)))
    plate('ss_tel', 400, 90, (16, 30, 26), (150, 190, 175), 'TELEPHONE', 'bold', 5)
    for n, c in (('red', '#ff2010'), ('green', '#20ff60'), ('white', '#fff0d0'), ('cool', '#b8fff0'), ('warm', '#ffd8a0')):
        A.add('ss_' + n, hexc(c) * np.ones((24, 24, 3)))
    # advert cards above the seats
    im = Image.new('RGB', (480, 80)); d = ImageDraw.Draw(im)
    for i, (bg, fg, s) in enumerate([((150, 140, 110), (40, 40, 50), 'CALL NOW'), ((70, 100, 110), (220, 220, 210), 'NEW SEASON'), ((130, 90, 80), (230, 220, 200), 'SALE 50%')]):
        d.rectangle([i * 160, 0, i * 160 + 156, 80], fill=bg); text(d, (i * 160 + 12, 20, i * 160 + 144, 50), s, 'bold', fg); d.rectangle([i * 160 + 20, 58, i * 160 + 110, 62], fill=fg)
    A.add('ss_cards', arr(im) * .8)
    save('ssign_c', A.done(), 74)


JOBS = {'swall': wall, 'sskim': skim, 'spier': conc, 'sfloor': floor, 'stile': tile, 'sflute': steel, 'swool': wool, 'sdec': decals, 'ssign': signs}
if __name__ == '__main__':
    want = sys.argv[1:] or list(JOBS)
    for k in want: JOBS[k]()
    manifest()
