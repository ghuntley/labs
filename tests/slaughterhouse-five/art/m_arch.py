"""Architecture modelled in Blender: Dresden's skyline and baroque facades, ruins, houses and sheds."""
import math, random
from mathutils import Vector, noise
from kit import *

SAND, SAND2, DARK, VERD, GOLD = '#b8a888', '#9c8c70', '#5e564a', '#5f8a78', '#d8a840'


def arch_pts(w, h, n=8, y0=0):
    r = w / 2
    return [(-r, y0), (r, y0)] + [(math.cos(a) * r, y0 + h - r + math.sin(a) * r) for a in [math.pi * i / n for i in range(n + 1)]]


def window(m, x, y, z, w=1.2, h=2.2, trim=SAND, lit=False, arched=False, ornate=True, sill=True):
    g, k = ('#ffc880', 'lit') if lit else ('#1c2228', 'window')
    if arched:
        m.extrude(arch_pts(w + .36, h + .3, 6, -.12), .2, x, y, z + .02, trim, 'stone')
        m.extrude(arch_pts(w, h, 6), .2, x, y, z + .06, g, k)
    else:
        m.box(w + .3, h + .3, .16, x, y + h / 2, z + .04, trim, 'stone')
        m.box(w, h, .1, x, y + h / 2, z + .1, g, k)
    m.box(.06, h * (.95 if arched else 1), .06, x, y + h * (.47 if arched else .5), z + .17, '#d8d0c0', 'paint')
    m.box(w, .06, .06, x, y + h * .62, z + .17, '#d8d0c0', 'paint')
    if sill: m.box(w + .5, .12, .34, x, y - .12, z + .14, trim, 'stone')
    if ornate and not arched:
        m.extrude([(-w / 2 - .3, 0), (w / 2 + .3, 0), (0, .45)], .3, x, y + h + .2, z + .14, trim, 'stone')
        m.box(.22, .3, .3, x, y + h + .12, z + .16, trim, 'stone')


def column(m, x, y, z, h, r=.3, col=SAND):
    m.lathe([(r * 1.4, 0), (r * 1.4, .3), (r * 1.1, .4), (r, .5), (r * .85, h - .5), (r * 1.3, h - .2), (r * 1.4, h), (0, h)], x, y, z, col, 'stone', n=10)


def statue(m, x, y, z, s=1, col=SAND):
    with m.at(x, y, z, s=s):
        m.box(.6, .5, .6, 0, .25, 0, col, 'stone')
        m.lathe([(.3, .5), (.28, .9), (.2, 1.4), (.26, 1.8), (.12, 2.0), (0, 2.02)], col=col, kind='stone', n=7, smooth=80)
        m.ball(.15, 0, 2.15, 0, col, 'stone', n=7)
        m.rod((.2, 1.8, 0), (.45, 2.2, .1), .07, col, 'stone', 5)


def urn(m, x, y, z, s=1, col=SAND):
    m.lathe([(r * s, h * s) for r, h in ((.25, 0), (.12, .2), (.35, .6), (.3, .9), (.12, 1.05), (0, 1.4))], x, y, z, col, 'stone', n=8)


def balustrade(m, x0, x1, y, z, col=SAND):
    L = x1 - x0; n = max(2, int(L / .6))
    m.box(L, .15, .35, (x0 + x1) / 2, y + .85, z, col, 'stone'); m.box(L, .12, .35, (x0 + x1) / 2, y + .06, z, col, 'stone')
    for i in range(n): m.box(.16, .7, .16, x0 + (i + .5) * L / n, y + .45, z, col, 'stone')


def onion(m, x, y, z, r, h, col=VERD, n=12):
    P = [(1, 0), (1.15, .12), (1.2, .22), (1.0, .35), (.55, .48), (.3, .58), (.28, .68), (.42, .74), (.3, .82), (.1, .9), (0, 1)]
    m.lathe([(a * r, b * h) for a, b in P], x, y, z, col, 'copper', n=n, smooth=60)
    m.rod((x, y + h * .95, z), (x, y + h * 1.2, z), r * .04 + .03, GOLD, 'gold', 5); m.ball(r * .12 + .05, x, y + h * 1.05, z, GOLD, 'gold', n=8)


def soot(base, amt=.5, sc=.08):
    return lambda v, n: mix(base, DARK, max(0, min(1, (noise.noise(Vector(v) * sc) * .8 + .35) * amt + (.25 if n[1] < -.5 else 0))))


# ------------------------------------------------------------------ Dresden landmarks
@model(ao=8)
def frauenkirche(m):
    sc = soot(SAND, .7)
    m.box(34, 30, 34, 0, 15, 0, SAND, 'ashlar', cut=4, colfn=sc)
    m.box(36, 2, 36, 0, 1, 0, SAND2, 'ashlar'); m.box(36, 1.4, 36, 0, 30, 0, SAND2, 'stone'); m.box(35, .8, 35, 0, 14, 0, SAND2, 'stone')
    for k in range(4):
        with m.at(ry=90 * k):
            m.box(14, 33, 3, 0, 16.5, 17.5, SAND, 'ashlar', cut=2, colfn=sc)
            m.extrude([(-8, 0), (8, 0), (5, 4), (0, 7), (-5, 4)], 2.5, 0, 33, 17.5, SAND2, 'stone')
            window(m, 0, 8, 19, 5, 16, SAND2, arched=True)
            m.extrude(arch_pts(3.5, 6), .4, 0, 0, 19.05, '#3a2a20', 'wood')
            for s in (1, -1):
                column(m, s * 5.5, 2, 19.4, 26, .8); window(m, s * 11.5, 5, 17, 2.6, 7, SAND2, arched=True); window(m, s * 11.5, 17, 17, 2.6, 9, SAND2, arched=True)
                statue(m, s * 7.5, 31, 17.5, 1.6)
    for sx in (1, -1):
        for sz in (1, -1):
            with m.at(sx * 16, 0, sz * 16, ry=45):
                m.box(8, 40, 8, 0, 20, 0, SAND, 'ashlar', cut=2, colfn=sc); m.box(9, 1, 9, 0, 40, 0, SAND2, 'stone')
                for k in range(4):
                    with m.at(ry=90 * k): window(m, 0, 32, 4, 2, 6, SAND2, arched=True, sill=False)
                m.cyl(3.4, 5, 0, 43, 0, SAND2, 'stone', n=8); onion(m, 0, 45.5, 0, 3.4, 12, SAND2, 8)
    # the bell-shaped stone dome
    P = [(17.5, 30), (16, 32), (14.8, 35), (14.2, 39), (14, 44), (13.4, 50), (12, 56), (9.8, 61), (7, 65), (4.6, 67.5), (4, 68)]
    m.lathe(P, col=SAND, kind='ashlar', n=32, smooth=60, colfn=sc)
    for i in range(8):
        with m.at(ry=45 * i + 22.5):
            m.tube([(0, h, r + .1) for r, h in P[1:]], .45, SAND2, 'stone', 5)
            with m.at(ry=22.5):
                m.box(3, 4, 3, 0, 40, 14, SAND2, 'stone'); m.extrude(arch_pts(1.8, 3), .3, 0, 38.4, 15.5, '#1c2228', 'window')
                m.box(2, 2.6, 2, 0, 54, 12.6, SAND2, 'stone'); m.box(1.1, 1.6, .3, 0, 54, 13.6, '#1c2228', 'window')
    m.cyl(4.2, 10, 0, 73, 0, SAND2, 'stone', n=16)
    for i in range(8):
        with m.at(ry=45 * i): m.extrude(arch_pts(1.4, 6, 4), .3, 0, 70, 4.2, '#1c2228', 'window'); column(m, 1.6, 68, 4.6, 10, .35)
    m.cyl(5, 1, 0, 78.5, 0, SAND2, 'stone', n=16)
    onion(m, 0, 79, 0, 3.8, 13, VERD, 16)


def baroque_tower(m, x, z, h, w, col=SAND, top=VERD):
    sc = soot(col, .6)
    with m.at(x, 0, z):
        y = 0; tiers = [(.42, 1.0), (.2, .8), (.16, .62)]
        for i, (f, k) in enumerate(tiers):
            th, tw = h * f, w * k
            if i == 0: m.box(tw, th, tw, 0, y + th / 2, 0, col, 'ashlar', cut=3, colfn=sc)
            else: m.cyl(tw * .55, th, 0, y + th / 2, 0, col, 'ashlar', n=8, ry=22.5, colfn=sc)
            m.box(tw * 1.12, 1, tw * 1.12, 0, y + th, 0, SAND2, 'stone') if i == 0 else m.cyl(tw * .62, 1, 0, y + th, 0, SAND2, 'stone', n=8, ry=22.5)
            for q in range(4):
                with m.at(ry=90 * q):
                    window(m, 0, y + th * (.5 if i == 0 else .2), tw * (.5 if i == 0 else .5), tw * .3, th * (.35 if i == 0 else .6), SAND2, arched=True, sill=False)
                    if i: column(m, tw * .22, y, tw * .55, th, tw * .04); column(m, -tw * .22, y, tw * .55, th, tw * .04)
                    statue(m, tw * .48, y + th + .5, tw * .48 if i == 0 else 0, 1.3)
            if i == 0:
                for q in range(4):
                    with m.at(ry=90 * q): m.cyl(tw * .16, .3, 0, y + th * .3, tw * .5, GOLD, 'gold', rx=90, n=16)
            y += th
        onion(m, 0, y, 0, w * .36, h * .3, top, 12)


@model(ao=8)
def hofkirche(m):
    sc = soot(SAND, .8)
    m.box(26, 26, 60, 0, 13, -20, SAND, 'ashlar', cut=4, colfn=sc)
    m.box(16, 10, 50, 0, 31, -20, SAND, 'ashlar', cut=2, colfn=sc)
    m.loft([[(math.cos(a) * 8.5, 36 + math.sin(a) * 6, z) for a in [math.pi * i / 10 for i in range(11)]] for z in (-45, 5)], VERD, 'copper')
    m.box(27, 1, 61, 0, 26, -20, SAND2, 'stone')
    for s in (1, -1):
        with m.at(s * 13, 0, -20, ry=90 * s):
            for i in range(9):
                x = -26 + i * 6.5; window(m, x, 6, 0, 3, 14, SAND2, arched=True); column(m, x + 3.2, 1, .5, 24, .6)
                statue(m, x, 26.5, 0, 1.5)
            balustrade(m, -30, 30, 26.5, 0)
        with m.at(s * 8, 0, -20, ry=90 * s):
            for i in range(7): window(m, -21 + i * 7, 28, 0, 2.4, 6, SAND2, arched=True, sill=False); statue(m, -21 + i * 7, 36, 0, 1.2)
    baroque_tower(m, 0, 12, 72, 13)


@model(ao=8)
def spire(m):  # Kreuzkirche-like tower
    baroque_tower(m, 0, 0, 80, 14, '#a89c88', VERD)
    m.box(24, 24, 40, 0, 12, -26, '#a89c88', 'ashlar', cut=3, colfn=soot('#a89c88', .7))
    m.extrude([(-13, 24), (13, 24), (0, 34)], 41, 0, 0, -26, '#4a4e52', 'roof')


@model(ao=6)
def palace(m):  # Zwinger-like pavilion and gallery
    sc = soot('#b0a088', .7)
    for s in (1, -1):
        m.box(30, 9, 8, s * 22, 4.5, 0, SAND, 'ashlar', cut=3, colfn=sc)
        for i in range(6):
            window(m, s * (10 + i * 4.8), 1, 4, 3, 6.5, SAND2, arched=True); urn(m, s * (10 + i * 4.8), 10, 4, 1.3)
        balustrade(m, min(s * 7, s * 37), max(s * 7, s * 37), 9, 4)
        with m.at(s * 40, 0, 0):
            m.box(12, 16, 12, 0, 8, 0, SAND, 'ashlar', cut=2, colfn=sc)
            for q in range(4):
                with m.at(ry=90 * q):
                    for x in (-3, 3): window(m, x, 1.5, 6, 2.4, 5, SAND2, arched=True); window(m, x, 9, 6, 2.4, 5, SAND2, arched=True)
                    for x in (-5.5, 0, 5.5): column(m, x, 0, 6.4, 16, .4); statue(m, x, 16.5, 6, 1.2)
            m.box(13, .8, 13, 0, 16.2, 0, SAND2, 'stone')
            m.box(11, 5, 11, 0, 19, 0, VERD, 'copper', taper=(.6, .6)); urn(m, 0, 21.5, 0, 2.5, GOLD)
    m.box(14, 20, 12, 0, 10, 0, SAND, 'ashlar', cut=3, colfn=sc)
    for q in (0, 180):
        with m.at(ry=q):
            m.extrude(arch_pts(6, 9), .5, 0, 0, 6, '#15120f', 'matte')
            for x in (-4.5, 4.5): column(m, x, 0, 6.6, 11, .6); column(m, x * 1.4, 0, 6.4, 11, .5)
            window(m, 0, 12.5, 6, 4, 6, SAND2, arched=True)
            for x in (-6, -3, 3, 6): statue(m, x, 20.5, 6, 1.3)
    m.box(15, 1, 13, 0, 11, 0, SAND2, 'stone'); m.box(15, 1, 13, 0, 20.3, 0, SAND2, 'stone')
    m.lathe([(6.5, 20.5), (6.6, 23), (5.5, 26), (3.5, 28.5), (1.5, 30), (0, 30.5)], col=VERD, kind='copper', n=8, smooth=30)
    m.lathe([(1.2, 30), (1.6, 31.5), (1.0, 32.5), (0, 34)], col=GOLD, kind='gold', n=8)


@model(ao=6)
def opera(m):
    sc = soot('#a89880', .8)
    m.box(50, 20, 30, 0, 10, -10, SAND, 'ashlar', cut=4, colfn=sc)
    m.lathe([(18, 0), (18, 22)], 0, 0, 4, SAND, 'ashlar', n=16, arc=180, smooth=20, colfn=sc)
    m.lathe([(18.8, 21), (18.8, 22.5), (0, 22.5)], 0, 0, 4, SAND2, 'stone', n=16, arc=180)
    m.lathe([(18.5, 10), (18.5, 11)], 0, 0, 4, SAND2, 'stone', n=16, arc=180)
    m.lathe([(16, 22.5), (12, 27), (0, 29)], 0, 0, 4, VERD, 'copper', n=16, arc=180)
    for i in range(9):
        with m.at(0, 0, 4, ry=-80 + i * 20):
            window(m, 0, 2, 17.9, 3, 6.5, SAND2, arched=True); window(m, 0, 12.5, 17.9, 3, 6.5, SAND2, arched=True)
            column(m, 3, 11, 18.3, 10, .5); statue(m, 0, 22.5, 18, 1.4)
    m.box(30, 10, 24, 0, 25, -12, SAND, 'ashlar', colfn=sc); m.box(31, 4, 25, 0, 32, -12, VERD, 'copper', taper=(.8, .7))


# ------------------------------------------------------------------ street facades (front at z=0, facing +z, 12 m wide)
def facade(m, wall, floors=5, W=12, trim='#cfc4ae', roof='#7a4a38', style=0):
    fh = 3.6; H = 4.4 + fh * (floors - 1); D = 12
    m.box(W, H, D, 0, H / 2, -D / 2, wall, 'plaster', cut=4)
    m.box(W + .02, 4.4, .3, 0, 2.2, .1, trim, 'ashlar')
    for i in range(8): m.box(W + .04, .05, .34, 0, .5 + i * .5, .1, mix(trim, '#000000', .25), 'stone')
    m.box(W + .1, .4, .7, 0, 4.5, .2, trim, 'stone'); m.box(W + .3, .5, 1.0, 0, H, .3, trim, 'stone'); m.box(W + .2, .25, .7, 0, H - .4, .2, trim, 'stone')
    for i in range(int(W / .8)): m.box(.25, .3, .5, -W / 2 + .4 + i * .8, H - .65, .25, trim, 'stone')
    bays = 4; bw = W / bays
    for b in range(bays):
        x = -W / 2 + bw * (b + .5)
        if b == 1 + style % 2:
            m.extrude(arch_pts(2.0, 3.6), .3, x, 0, .2, '#3a2618', 'wood'); m.extrude(arch_pts(2.5, 3.9), .25, x, 0, .15, trim, 'stone')
            m.box(.4, .6, .5, x, 3.9, .3, trim, 'stone')
        else:
            m.extrude(arch_pts(2.1, 3.0, 6, .6), .3, x, 0, .2, '#20262c', 'window')
            m.box(2.3, .15, .5, x, .55, .3, trim, 'stone'); m.box(.08, 2.8, .1, x, 2.0, .38, '#2a2a2a', 'iron')
        for f in range(floors - 1):
            y = 5.4 + f * fh
            if style == 1 and b in (1, 2): continue
            window(m, x, y, 0, 1.25, 2.2, trim, lit=random.random() < .12, arched=(style == 2 and f == 0), ornate=f < 2)
            if f == 0 and style != 1: m.ball(.5, x, y + 2.95, .15, trim, 'stone', s=(1.4, .35, .3), n=8)  # garland
    if style == 1:  # oriel bay
        m.box(5, fh * 3, 1.4, 0, 4.8 + fh * 1.5, .7, wall, 'plaster')
        m.box(5, 1.0, 1.4, 0, 4.3, .7, trim, 'stone', taper=(1.0, 1.0))
        for f in range(3):
            for x in (-1.2, 1.2): window(m, x, 5.4 + f * fh, 1.4, 1.3, 2.1, trim, lit=random.random() < .2, ornate=False)
            m.box(5.2, .25, 1.6, 0, 4.8 + f * fh, .75, trim, 'stone')
        m.box(5.3, .3, 1.7, 0, 4.8 + fh * 3, .8, trim, 'stone')
        balustrade(m, -2.5, 2.5, 4.95 + fh * 3, 1.5, trim)
        for x in (-1.2, 1.2): window(m, x, 5.4 + 3 * fh, 0, 1.25, 2.2, trim, ornate=False)
    for x in (-W / 2 + .2, W / 2 - .2): m.box(.45, H - 4.5, .25, x, (H + 4.5) / 2, .1, trim, 'stone')
    if style == 2:
        m.extrude([(-W / 2, H), (W / 2, H), (W / 2 - 1, H + 2.5), (2.5, H + 3.5), (1.8, H + 6), (0, H + 7.5), (-1.8, H + 6), (-2.5, H + 3.5), (-W / 2 + 1, H + 2.5)], .6, 0, 0, -.3, wall, 'plaster')
        window(m, 0, H + 1, 0, 1.3, 2.2, trim, arched=True); urn(m, 0, H + 7.4, -.3, 1.2, trim)
        for s in (1, -1): urn(m, s * (W / 2 - .5), H + .2, 0, 1.2, trim); m.torus(.6, .2, s * 3.2, H + 3.9, 0, trim, 'stone', rx=90, n=10)
        m.extrude([(-W / 2, H), (W / 2, H), (0, H + 5)], D - 1, 0, 0, -D / 2 - .4, roof, 'roof')
    else:  # mansard
        m.extrude([(0.3, H), (-D, H), (-D + 1.5, H + 4), (-6, H + 5.5), (-1.5, H + 4)], W, 0, 0, 0, roof, 'roof', axis='x')
        for b in range(bays):
            x = -W / 2 + bw * (b + .5)
            m.box(1.5, 2.0, 2, x, H + 1.6, -1.4, trim, 'plaster'); m.box(1.0, 1.4, .1, x, H + 1.6, -.38, '#20262c', 'window')
            m.extrude([(-.95, 0), (.95, 0), (0, .8)], 2.2, x, H + 2.6, -1.4, roof, 'roof')
        m.box(1, 3, 1, W / 4, H + 5, -7, '#6a4a3a', 'brick')


@model(ao=3)
def facade_a(m): facade(m, '#c8b48c', 5, style=0)
@model(ao=3)
def facade_b(m): facade(m, '#b8a8a0', 5, roof='#4e5258', style=1)
@model(ao=3)
def facade_c(m): facade(m, '#a8b0a0', 4, style=2)
@model(ao=3)
def facade_d(m): facade(m, '#c0a080', 4, trim='#d8ccb4', roof='#55585e', style=0)


@model(ao=0)
def block_far(m):
    m.box(14, 18, 14, 0, 9, 0, '#a89c88', 'plaster')
    m.box(14.5, 5, 14.5, 0, 20.5, 0, '#5a504c', 'roof', taper=(.6, .6))
    for q in range(4):
        with m.at(ry=90 * q):
            for f in range(4): m.box(11, 1.6, .1, 0, 3 + f * 3.8, 7.02, '#3a3a3c', 'window')


# ------------------------------------------------------------------ ruins
def broken_wall(m, W, H, T=.6, col='#6e645a', holes=True, seed=0):
    """A jagged wall built from cells so that window holes and a broken crown are real openings."""
    c = .5; nx, ny = int(W / c), int(H / c)
    bm = bmesh.new(); rnd = random.Random(seed)
    lean = rnd.uniform(-.5, .5)
    top = []
    for i in range(nx):
        u = i / nx
        h = H * (.62 + lean * (u - .5) + .45 * noise.noise(Vector((u * 2.2, seed * 7.1, 0))) + .12 * noise.noise(Vector((u * 9, seed, 3))))
        top.append(max(2, min(ny, int(h / c) + rnd.choice((0, 0, 1, -1)))))
    def solid(i, j):
        if i < 0 or i >= nx or j < 0 or j >= ny or j >= top[i]: return False
        if holes and 2 <= j % 8 <= 5 and i % 6 in (2, 3, 4) and 0 < i < nx - 1:
            if j % 8 == 5 and i % 6 != 3: return True
            return False
        return True
    cache = {}
    def V(i, j, k):
        key = (i, j, k)
        if key not in cache:
            edge = not (solid(i, j) and solid(i - 1, j) and solid(i, j - 1) and solid(i - 1, j - 1))
            n1 = noise.noise(Vector((i * 1.7, j * 1.3, seed + k * .3))); n2 = noise.noise(Vector((i * 1.1, j * 1.9, seed + 9)))
            a = .13 if edge else .03
            cache[key] = bm.verts.new(((i - nx / 2) * c + n1 * a, max(0, j * c + (n2 * a if j else 0)), (k - .5) * T + n1 * .05))
        return cache[key]
    for i in range(nx):
        for j in range(ny):
            if not solid(i, j): continue
            bm.faces.new((V(i, j, 1), V(i + 1, j, 1), V(i + 1, j + 1, 1), V(i, j + 1, 1)))
            bm.faces.new((V(i + 1, j, 0), V(i, j, 0), V(i, j + 1, 0), V(i + 1, j + 1, 0)))
            if not solid(i - 1, j): bm.faces.new((V(i, j, 0), V(i, j, 1), V(i, j + 1, 1), V(i, j + 1, 0)))
            if not solid(i + 1, j): bm.faces.new((V(i + 1, j, 1), V(i + 1, j, 0), V(i + 1, j + 1, 0), V(i + 1, j + 1, 1)))
            if not solid(i, j + 1): bm.faces.new((V(i, j + 1, 1), V(i + 1, j + 1, 1), V(i + 1, j + 1, 0), V(i, j + 1, 0)))
            if j and not solid(i, j - 1): bm.faces.new((V(i, j, 0), V(i + 1, j, 0), V(i + 1, j, 1), V(i, j, 1)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    def shade(v, n):
        soot = .3 + noise.noise(Vector(v) * .22 + Vector((seed, 0, 0))) * .8 + noise.noise(Vector((v[0] * 1.5 + v[2] * 1.5, v[1] * .15, seed))) * .5
        return mix(col, '#1c1917', max(0, min(.85, soot)))
    m.add(bm, col, 'brick', smooth=35, colfn=shade)


def heap(m, r, h, x=0, z=0, col='#6a625a', n=26, seed=0):
    def f(u, v):
        a = u * 2 * math.pi; d = v * r
        k = max(0, 1 - v) ** 1.3 * h + noise.noise(Vector((math.cos(a) * d * .4 + seed, math.sin(a) * d * .4, 0))) * h * .35 * (1 - v)
        return (x + math.cos(a) * d, k - .15, z + math.sin(a) * d)
    m.grid(20, 7, f, col, 'rubble', colfn=lambda p, nn: mix(col, '#3a3430', .5 + .5 * noise.noise(Vector(p) * .6)))
    for i in range(n):
        a = random.uniform(0, 6.28); v = random.uniform(.05, 1.0); p = f(a / 6.283, v)
        s = random.uniform(.2, .7) * (r / 5) ** .5
        c = random.choice(['#7a5a4a', '#6a625a', '#8a8070', '#4a4440', '#5a4a40'])
        (m.rock(s * .7, p[0], p[1] + s * .1, p[2], c, 'rubble', s=(1.3, .7, 1), sub=1, amp=.35, seed=i, ry=i * 50, smooth=20) if i % 3 else m.box(s * 1.4, s * .7, s * .9, p[0], p[1] + s * .15, p[2], c, 'stone', rx=random.uniform(0, 90), ry=random.uniform(0, 180), rz=random.uniform(0, 60), b=s * .1))
    for i in range(3):
        a = random.uniform(0, 6.28); p = f(a / 6.283, .5)
        m.box(.2, .25, r * .9, p[0], p[1] + .3, p[2], '#1c1816', 'wood', rx=random.uniform(-30, 30), ry=random.uniform(0, 180))


@model(ao=4)
def ruin_a(m):
    broken_wall(m, 14, 16, seed=1); heap(m, 6, 2.5, 0, 2, seed=1)
    with m.at(-7, 0, -4, ry=90): broken_wall(m, 8, 12, seed=2)
@model(ao=4)
def ruin_b(m):
    broken_wall(m, 10, 11, col='#7a6a5c', seed=3); heap(m, 5, 2.2, 1, 1.5, seed=3)
    m.box(1.2, 13, 1.2, 4, 6.5, -3, '#5a4a40', 'brick')
@model(ao=4)
def ruin_c(m):
    broken_wall(m, 18, 20, T=.8, col='#666058', seed=5); heap(m, 8, 3.5, -2, 3, n=34, seed=5)
    with m.at(9, 0, -5, ry=90): broken_wall(m, 10, 14, seed=6)
@model(ao=3)
def heap_a(m): heap(m, 5, 2.4, seed=7)
@model(ao=2)
def heap_b(m): heap(m, 2.5, 1.0, n=14, seed=8)
@model(ao=1)
def bricks(m):
    for i in range(12):
        m.box(.25, .08, .12, random.gauss(0, .5), .04 + (i // 6) * .05, random.gauss(0, .5), random.choice(['#7a4a3a', '#6a5a50', '#4a4440']), 'stone', ry=random.uniform(0, 180), rx=random.uniform(-15, 15))


@model(ao=8)
def ruin_dome(m):  # the Frauenkirche's standing fragments
    col = '#5e564c'
    for k, (x, z, r) in enumerate(((-14, 10, 20), (12, -12, 110))):
        with m.at(x, 0, z, ry=r):
            with m.at(s=3): broken_wall(m, 6, 13, T=.9, col=col, seed=11 + k)
    heap(m, 26, 13, 0, 0, '#6a6054', n=60, seed=12)


# ------------------------------------------------------------------ other buildings
def gable(m, W, D, H, R, wall, roof, kind='plaster', over=.4):
    m.box(W, H, D, 0, H / 2, 0, wall, kind, cut=3)
    m.extrude([(-W / 2, H), (W / 2, H), (0, H + R)], D, 0, 0, 0, wall, kind)
    a = math.degrees(math.atan2(R, W / 2)); L = math.hypot(R, W / 2) + over
    for s in (1, -1):
        cx = s * (W / 4 + over / 2 * math.cos(math.radians(a))); cy = H + R / 2 - over / 2 * math.sin(math.radians(a)) + .08
        m.box(L, .18, D + over * 2, cx, cy, 0, roof, 'roof', rz=-s * a)


@model(ao=3)
def hogbarn(m):  # Slaughterhouse number five
    W, H, D = 14, 4.2, 22
    m.box(W, H, D, 0, H / 2, 0, '#8e8a80', 'stone', cut=5, colfn=lambda v, n: mix('#9a968c', '#5e5a52', max(0, .6 - v[1] * .3 + noise.noise(Vector(v) * .3) * .4)))
    m.box(W + .6, .35, D + .6, 0, H + .15, 0, '#6a665e', 'stone'); m.box(W + .2, .5, D + .2, 0, H + .55, 0, '#7e7a70', 'stone')
    m.box(4.2, 3.2, .2, 0, 1.6, D / 2 + .05, '#4a3a2c', 'plank')
    for i in range(10): m.box(.04, 3.2, .24, -1.9 + i * .42, 1.6, D / 2 + .06, '#2e241c', 'wood')
    m.box(8, .15, .3, 1.5, 3.3, D / 2 + .15, '#2a2a2a', 'iron')
    m.box(1.6, 1.3, .15, 0, 4.3, D / 2 + .2, '#d8d0b8', 'paint'); m.mark('sign', 0, 4.3, D / 2 + .29)
    for s in (1, -1):
        for i in range(5):
            with m.at(s * W / 2, 0, -8 + i * 4, ry=90 * s): window(m, 0, 2.2, 0, 1.6, 1.0, '#7a766c', ornate=False)
        m.cyl(.15, 1.6, s * 3, H + 1.3, s * 4, '#2a2a2a', 'iron')
        m.box(1.6, 1.0, .1, s * 4.5, 2.7, D / 2 + .03, '#20262c', 'window')


@model(ao=3)
def hogbarn_ruin(m):
    with m.at(0, 0, 11): broken_wall(m, 14, 5, .4, '#5a544c', seed=21)
    with m.at(0, 0, -11): broken_wall(m, 14, 5, .4, '#5a544c', seed=22)
    for s in (1, -1):
        with m.at(s * 7, 0, 0, ry=90): broken_wall(m, 22, 5, .4, '#5a544c', seed=23 + s)
    m.box(13, .1, 21, 0, .05, 0, '#2a2826', 'rubble'); heap(m, 3, 1, 2, 3, '#3a3632', 12, 24)


@model(ao=3)
def shed(m):  # prison barrack
    gable(m, 7, 20, 2.8, 1.8, '#4a4038', '#2a2a2c', 'plank')
    m.box(1.3, 2.2, .1, 0, 1.1, 10.03, '#3a3028', 'plank')
    for s in (1, -1):
        for i in range(5): m.box(.08, .9, 1.2, s * 3.52, 1.7, -8 + i * 4, '#15181c', 'window'); m.box(.1, .08, 1.4, s * 3.53, 1.22, -8 + i * 4, '#5a5048', 'wood')
        m.cyl(.14, 1.8, s * 1.2, 4.6, s * 5, '#6a6a6a', 'steel'); m.cyl(.25, .2, s * 1.2, 5.6, s * 5, '#6a6a6a', 'steel', r2=0)
    m.mark('chimney', 1.2, 5.7, 5); m.mark('door', 0, 1.1, 10.1)
    m.box(2, .3, 1, 0, .15, 10.5, '#4a4038', 'plank')


@model(ao=0)
def shed_far(m):
    m.box(7, 2.8, 20, 0, 1.4, 0, '#3e3630', 'plank'); m.extrude([(-3.9, 2.8), (3.9, 2.8), (0, 4.6)], 20.6, 0, 0, 0, '#2a2a2c', 'roof')


@model(ao=2)
def watchtower(m):
    w = '#4a3e32'
    for sx in (1, -1):
        for sz in (1, -1): m.rod((sx * 1.8, 0, sz * 1.8), (sx * 1.3, 6, sz * 1.3), .12, w, 'wood')
        m.rod((sx * 1.7, 1, -1.7), (sx * 1.4, 5, 1.4), .06, w, 'wood'); m.rod((-1.7, 1, sx * 1.7), (1.4, 5, sx * 1.4), .06, w, 'wood')
    m.box(3.4, .2, 3.4, 0, 6, 0, w, 'plank')
    for q in range(4):
        with m.at(ry=90 * q): m.box(3.2, 1.1, .1, 0, 6.6, 1.6, w, 'plank'); m.box(.12, 2.6, .12, 1.55, 7.3, 1.55, w, 'wood')
    m.cyl(2.8, 1.3, 0, 9.2, 0, '#2a2a2c', 'roof', n=4, r2=0, ry=45, smooth=0)
    m.cyl(.3, .5, 1, 7.5, 1.6, '#333333', 'iron', rx=100); m.cyl(.26, .05, 1, 7.45, 1.86, '#fff4d0', 'glow', rx=100)


@model(ao=3)
def cottage(m):
    gable(m, 7, 9, 3.2, 3, '#8a8478', '#3e4046', 'ashlar')
    m.box(1.1, 2.1, .15, 0, 1.05, 4.52, '#4a3424', 'plank'); m.box(1.6, .3, .4, 0, 2.25, 4.55, '#6a645a', 'stone')
    for s in (1, -1):
        window(m, s * 2.2, 1.2, 4.5, .9, 1.1, '#6a645a', lit=True, ornate=False)
        with m.at(s * 3.5, 0, 0, ry=90 * s):
            for x in (-2, 2): window(m, x, 1.2, 0, .9, 1.1, '#6a645a', ornate=False)
    m.box(1, 3, 1, 2, 5.5, -2, '#7a746a', 'ashlar'); m.mark('chimney', 2, 7, -2)


@model(ao=3)
def farmhouse(m):  # the lavender farmhouse
    gable(m, 8, 11, 5.5, 3.5, '#a898c0', '#6a4034', 'plaster')
    m.box(1.2, 2.2, .15, .5, 1.1, 5.52, '#3a2c24', 'plank', rz=4)
    for x in (-2.4, 2.6): window(m, x, 1.2, 5.5, 1, 1.3, '#d8d4cc', ornate=False)
    for x in (-2.4, 0, 2.4): window(m, x, 3.7, 5.5, 1, 1.2, '#d8d4cc', ornate=False)
    for i in range(30): m.cyl(.05, .05, random.uniform(-3.8, 3.8), 2.9 + random.gauss(0, .3), 5.51, '#2a2628', 'matte', rx=90, n=5)
    m.box(.9, 2.5, .9, -1.5, 8, -2, '#7a5a4a', 'brick')


@model(ao=3)
def inn(m):
    gable(m, 10, 14, 6.5, 4.5, '#cfc4ac', '#6a3a2c', 'plaster', .6)
    t = '#3a2a20'
    for z in (7.03,):
        for x in (-5, -2.5, 0, 2.5, 5): m.box(.22, 6.5, .1, x, 3.25, z, t, 'wood')
        for y in (3.3, 6.5): m.box(10, .25, .12, 0, y, z, t, 'wood')
        m.box(.22, 4.3, .1, 0, 8.6, z, t, 'wood')
    for s in (1, -1):
        for i in range(6): m.box(.1, 6.5, .22, s * 5.03, 3.25, -7 + i * 2.8, t, 'wood')
        m.box(.12, .25, 14, s * 5.03, 3.3, 0, t, 'wood')
        with m.at(s * 5, 0, 0, ry=90 * s):
            for i in range(5):
                window(m, -5.6 + i * 2.8, 1.1, 0, 1.2, 1.5, t, lit=True, ornate=False); window(m, -5.6 + i * 2.8, 4.2, 0, 1.1, 1.4, t, lit=i % 2 == 0, ornate=False)
    for x in (-3.75, 3.75): window(m, x, 1.1, 7, 1.2, 1.5, t, lit=True, ornate=False)
    for x in (-3.75, -1.25, 1.25, 3.75): window(m, x, 4.2, 7, 1.1, 1.4, t, lit=True, ornate=False)
    m.box(1.5, 2.5, .2, 1.25, 1.25, 7.05, '#4a3020', 'wood')
    m.rod((2.6, 3.2, 7), (2.6, 3.2, 8.2), .04, '#222222', 'iron'); m.box(.06, .6, .8, 2.6, 2.8, 7.8, '#8a6a30', 'brass')
    m.box(1, 3, 1, 2, 10, -3, '#7a5a4a', 'brick'); m.mark('chimney', 2, 11.5, -3)


@model(ao=3)
def villa(m):  # German suburban house
    gable(m, 9, 10, 6, 4, '#c8bca0', '#8a4a34', 'plaster', .5)
    for x in (-2.5, 2.5):
        for y in (1.2, 4): window(m, x, y, 5, 1.2, 1.6, '#e0d8c8', ornate=False)
        for x2 in (x - .95, x + .95):
            for y in (1.2, 4): m.box(.5, 1.6, .06, x2, y + .8, 5.05, '#3e5a44', 'wood')
    window(m, 0, 6.6, 5, 1, 1.3, '#e0d8c8', ornate=False)
    m.box(1.3, 2.4, .2, 0, 1.2, 5.05, '#5a3a24', 'wood'); m.box(2.4, .6, 1.5, 0, .3, 5.7, '#8a847a', 'stone')
    m.box(1, 3, 1, 2, 9, -2, '#7a5a4a', 'brick')


@model(ao=3)
def georgian(m):  # Billy's house
    W, H, D = 16, 7, 11; wh = '#e6e2d8'
    m.box(W, H, D, 0, H / 2, 0, '#8a4a3a', 'brick', cut=4)
    m.box(W + .4, .4, D + .4, 0, H, 0, wh, 'paint')
    m.box(W + .6, 3.5, D + .6, 0, H + 1.9, 0, '#3a3c42', 'roof', taper=(.55, .1))
    for s in (1, -1):
        m.box(1.2, 5, 1.6, s * 7, 9, 0, '#8a4a3a', 'brick')
        for x in (3.2, 6):
            for y in (1.1, 4.4):
                window(m, s * x, y, D / 2, 1.2, 1.9, wh, lit=(x < 4) == (s > 0), ornate=False)
                for e in (-.95, .95): m.box(.5, 1.9, .06, s * x + e, y + .95, D / 2 + .05, '#1e2a24', 'paint')
        column(m, s * 1.4, .5, D / 2 + 1.6, 3, .18, wh)
    window(m, 0, 4.4, D / 2, 1.2, 1.9, wh, ornate=True)
    m.box(1.4, 2.6, .2, 0, 1.8, D / 2 + .05, '#1e2a24', 'gloss'); m.box(3.6, .5, 2.2, 0, .25, D / 2 + 1, '#b8b4aa', 'stone')
    m.box(3.6, .3, 2.2, 0, 3.6, D / 2 + 1, wh, 'paint'); m.extrude([(-1.9, 0), (1.9, 0), (0, 1.1)], 2.2, 0, 3.75, D / 2 + 1, wh, 'paint')
    m.ball(.15, 1.1, 2.6, D / 2 + .2, '#ffd090', 'glow')


@model(ao=3)
def ranch(m):  # 1960s suburban house
    gable_w = 14
    with m.at(ry=90): gable(m, 9, gable_w, 3, 2, '#c8c0b0', '#4a4440', 'siding', .6)
    m.box(4, 1.6, .1, -3, 1.7, 4.52, '#ffd8a0', 'lit'); m.box(4.2, 1.8, .08, -3, 1.7, 4.5, '#eeeeee', 'paint')
    m.box(1, 2.1, .12, .5, 1.05, 4.53, '#8a2a20', 'paint'); m.box(3, 2.2, .12, 4.5, 1.1, 4.53, '#d8d4cc', 'paint')
    window(m, 2.2, 1.2, 4.5, 1, 1.1, '#eeeeee', ornate=False)
    m.box(1, 5.5, 1, -6, 2.75, 2, '#8a5a4a', 'brick'); m.box(1.6, .2, 1.2, .5, .1, 5.1, '#999999', 'stone')
    m.mark('door', .5, 0, 5.5)


@model(ao=3)
def stonehouse(m):
    gable(m, 10, 12, 6, 3.5, '#8a8070', '#3a3c40', 'ashlar')
    for x in (-3, 3):
        for y in (1.2, 4): window(m, x, y, 6, 1.2, 1.6, '#d8d0c0', lit=True, ornate=False)
    m.box(1.3, 2.4, .2, 0, 1.2, 6.05, '#5a1e1a', 'gloss'); m.box(1, 4, 1.4, 3, 8.5, -2, '#8a8070', 'ashlar')


@model(ao=3)
def shop(m):  # strip-mall unit
    m.box(12, 4.5, 12, 0, 2.25, -6, '#b8ac98', 'brick', cut=2)
    m.box(12.2, 1.2, 2.5, 0, 4.2, 1, '#d8d0c0', 'paint'); m.box(10, 2.6, .1, 0, 1.7, .03, '#2a3440', 'window')
    for i in range(6): m.box(.1, 2.8, .15, -5 + i * 2, 1.7, .06, '#aaaaaa', 'steel')
    m.mark('sign', 0, 4.2, 2.27)


@model(ao=3)
def firehouse(m):
    m.box(12, 8, 14, 0, 4, 0, '#8a3a2a', 'brick', cut=2)
    for x in (-3, 3): m.box(4, 4, .2, x, 2, 7.05, '#d8d0c0', 'paint'); window(m, x, 5.2, 7, 1.5, 1.6, '#d8d0c0', ornate=False)
    m.box(12.4, .5, 14.4, 0, 8, 0, '#d8d0c0', 'stone')
    m.cyl(1.5, 2.5, 0, 9.5, 3, '#d8d0c0', 'paint', n=8); m.cyl(1.9, 2, 0, 11.7, 3, '#3a3a3a', 'roof', n=8, r2=0)


@model(ao=4)
def tower60(m):  # post-war slab block
    m.box(30, 18, 12, 0, 9, 0, '#a8a49c', 'stone', cut=3)
    for s in (1, -1):
        for f in range(6):
            for i in range(10): m.box(1.8, 1.4, .1, -13.5 + i * 3, 1.8 + f * 2.9, s * 6.02, '#2a3038', 'window')
            if f: m.box(30.2, .2, 12.2, 0, f * 2.9 + .4, 0, '#8a867e', 'stone')


@model(ao=0)
def skyscraper(m):
    H = 90
    m.box(24, H, 24, 0, H / 2, 0, '#4a4644', 'stone'); m.box(16, 30, 16, 0, H + 15, 0, '#4a4644', 'stone'); m.box(8, 14, 8, 0, H + 37, 0, '#4a4644', 'stone')
    m.cyl(.6, 16, 0, H + 52, 0, '#888888', 'steel', r2=0, n=6)
    for q in range(4):
        with m.at(ry=90 * q):
            for f in range(22):
                for i in range(7):
                    if random.random() < .4: m.box(2, 2, .1, -10 + i * 3.33, 4 + f * 4, 12.03, random.choice(['#ffd890', '#ffe8c0', '#c8d8ff']), 'lit')
            for f in range(6):
                for i in range(4):
                    if random.random() < .4: m.box(2, 2, .1, -5.4 + i * 3.6, H + 3 + f * 4.5, 8.03, '#ffd890', 'lit')


@model(ao=3)
def tenement(m):
    m.box(12, 16, 12, 0, 8, -6, '#6a4a3e', 'brick', cut=3)
    m.box(12.3, .8, 1, 0, 16, .3, '#3a3430', 'stone')
    for f in range(3):
        for i in range(4): window(m, -4.5 + i * 3, 5 + f * 3.6, 0, 1.2, 2, '#8a8070', lit=random.random() < .3, ornate=False)
        m.box(6, .08, 1.2, 0, 4.6 + f * 3.6, .7, '#1a1a1a', 'iron'); m.box(6, .05, .05, 0, 5.6 + f * 3.6, 1.3, '#1a1a1a', 'iron')
        m.rod((-2.5, 4.6 + f * 3.6, 1), (2.5, 8.2 + f * 3.6, 1), .05, '#1a1a1a', 'iron', 4)
    m.box(11, 3.2, .2, 0, 1.8, .1, '#1e2428', 'window'); m.box(12, 1, .4, 0, 3.9, .2, '#2a2420', 'paint'); m.mark('sign', 0, 3.9, .42)


@model(ao=2)
def tent(m):  # striped wedding marquee
    n = 16; R = 5
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n; c = '#e07a1a' if i % 2 else '#1a1a1a'
        P = lambda a, r, y: (math.cos(a) * r, y, math.sin(a) * r)
        m.grid(2, 4, lambda u, v: P(lerp(a0, a1, u), R * (1 - v) + .01, 2.6 + 2.6 * v ** 1.5), c, 'cloth', two=True)
        m.grid(2, 1, lambda u, v: P(lerp(a0, a1, u), R, 2.6 - v * (.35 + .15 * math.sin(u * math.pi))), c, 'cloth', two=True)
        if i % 2 == 0: m.rod(P(a0, R, 0), P(a0, R, 2.6), .05, '#dddddd', 'paint')
    m.rod((0, 0, 0), (0, 5.8, 0), .08, '#dddddd', 'paint')


@model(ao=2)
def armytent(m):
    m.extrude([(-2.2, 0), (2.2, 0), (2.2, 1.2), (0, 2.8), (-2.2, 1.2)], 5, 0, 0, 0, '#6a6448', 'cloth')
    m.extrude([(-.6, 0), (.6, 0), (0, 2.2)], .05, 0, 0, 2.52, '#1a1810', 'matte')


@model(ao=4)
def unisphere(m):
    R = 12; y = 18
    for i in range(12): m.torus(R, .15, 0, y, 0, '#c8ccd0', 'steel', n=40, m=4, rx=90, ry=i * 15)
    for j in range(-4, 5):
        a = j * math.pi / 10; m.torus(R * math.cos(a), .15, 0, y + R * math.sin(a), 0, '#c8ccd0', 'steel', n=40, m=4)
    for i in range(3): m.torus(R * 1.35, .2, 0, y, 0, '#d8dce0', 'chrome', n=48, m=4, rx=50 + i * 15, ry=i * 60)
    for i in range(3):
        with m.at(ry=120 * i): m.rod((0, 0, 5), (0, y - R + 1, 1.5), .7, '#c8ccd0', 'steel', 8)
    m.cyl(20, .6, 0, .3, 0, '#b8b4ac', 'stone', n=32); m.cyl(19, .1, 0, .62, 0, '#3a6a8a', 'glass', n=32)


@model(ao=4)
def pavilion(m):
    m.lathe([(0, 0), (14, 0), (14, 6), (16, 7), (16, 9), (8, 12), (0, 13)], col='#e0dcd0', kind='paint', n=24)
    for i in range(24):
        with m.at(ry=15 * i): m.box(.4, 10, 2, 0, 5, 16, '#c8a040' if i % 2 else '#3a7aa0', 'paint')


@model(ao=3)
def bridge(m):  # Augustus bridge arches
    for i in range(6):
        x = -75 + i * 30
        pts = [(-15, -5), (-11, -5)] + [(-math.cos(a) * 11, 2 + math.sin(a) * 7) for a in [math.pi * k / 10 for k in range(11)]] + [(11, -5), (15, -5), (15, 12), (-15, 12)]
        m.extrude(pts, 14, x, 0, 0, '#7a7060', 'ashlar')
        m.cyl(3, 10, x + 15, 0, 7, '#7a7060', 'ashlar', n=8)
    m.box(180, 1.2, .6, 0, 12.6, 6.8, '#8a8070', 'stone'); m.box(180, 1.2, .6, 0, 12.6, -6.8, '#8a8070', 'stone')
