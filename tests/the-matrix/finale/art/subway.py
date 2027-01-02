"""Wells Street subway station. Platform along Z, track on the +X side, exit stairs at the +Z end.
blender -b --python tests/the-matrix/finale/art/subway.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
import clutter as C

k = Arch('subway', 6776)
k.m('floor', s=1.3, tint='#c8ccc0'); k.m('conc'); k.m('dconc', 'conc', '#a0a49a'); k.m('plaster'); k.m('peel'); k.m('tile'); k.m('gtile', 'tile', '#7aa898'); k.m('rust'); k.m('gravel'); k.m('cloth'); k.m('shutter'); k.m('block'); k.m('timber'); k.m('slab')
k.m('door', 'rust', '#c08070'); k.m('blanket', 'cloth', '#5e5044', double=1); k.m('blanket2', 'cloth', '#4a525a', double=1); k.m('tarp', 'cloth', '#6a6652', double=1)
k.tex('hoard', 'signs', emit_k=0.9, rough=0.5)
k.glow('globe', '#ffe6b8', 5); k.glow('tube', '#d8f0e8', 4); k.glow('uplight', '#c8f0f0', 5); k.glow('tunl', '#ffb070', 5); k.glow('day', '#e8f4f0', 2.2)
k.glow('head', '#fff0d0', 6); k.glow('mred', '#ff2010', 6); k.glow('mgrn', '#20ff60', 5); k.glow('cabin', '#3aa898', 0.7); k.glow('boothl', '#d8fff0', 3); k.glow('kioskl', '#ffd8a0', 1.5)
k.glass('glass', '#a8c8c0', 0.16); k.glass('tglass', '#60c8c0', 0.3)
k.col('bgreen', '#2c5a48', 'satin'); k.col('ss', '#8a9090', 'metal'); k.col('ssd', '#6a6e70', 'metal'); k.col('edgey', '#b09a40', 'matte'); k.col('sleeper', '#3a3028', 'matte')
k.col('ssheet', '#8a9090', 'metal', 'dsheet')
k.surf_in = {'car': {'dmatte': 'dpaint', 'diron': 'dmetal', 'dsheet': 'dmetal'}, 'show_': {'dcard': 'dmatte', 'dgrain': 'dmatte'}}
k.surf_max = 7

WX, EX, Z0, Z1, H = -5.0, 4.0, -42.0, 36.0, 5.0     # inner wall, platform edge, ends, ceiling
TY, TX, FX = -1.25, 5.75, 9.0                        # track bed, track centre, far wall
PX = 2.4                                             # colonnade line
L = []


def lamp(p, c='#ffe2b8', i=14, r=13, b=0.8, **o):
    k.lamp(p, c, i, r, **o); L.append((p, c, b, r * 1.1))


# ------------------------------------------------------------------ platform
k.floor('floor', WX, Z0, EX, Z1, cell=1.0)
k.solid(WX - 3, TY - 1, Z0 - 1, EX, 0, Z1, 'concrete', tag='floor')
k.span('conc', EX - 0.5, -0.04, Z0, EX + 0.02, 0.004, Z1, skip='y')
for z in np.arange(Z0 + 1.5, Z1, 1.5): k.floor('black', EX - .5, z - .006, EX + .02, z + .006, .006)
k.span('edgey', EX - 0.42, 0.004, Z0, EX - 0.3, 0.008, Z1, skip='y')
k.wall('dconc', (EX - 0.3, Z1), (EX - 0.3, Z0), TY, 0, cell=3); k.floor('dconc', EX - 0.3, Z0, EX, Z1, -0.25, down=True)
for z in range(-36, 34, 12): k.fdec('standclear', EX - 0.75, 0, z, 2.4, roll=PI / 2)
k.solid(EX, 0, Z0, EX + 0.2, 4, Z1, clip=True, id='edge')
for i in range(40): k.fdec(k.pick(['stain0', 'stain1', 'stain2', 'crack', 'crack2', 'litter']), k.r(WX + 1, EX - 1.2), 0, k.r(Z0 + 2, Z1 - 2), k.r(1.2, 3))
k.papers(WX, Z0, EX - .5, Z1, 0, 40)

# ceiling with cross beams
k.floor('dconc', WX, Z0, EX + 0.5, Z1, H, down=True, cell=1.5)
k.solid(WX, H, Z0, FX, H + .5, Z1, 'concrete', tag='ceiling')
PZ = [z for z in range(-36, 31, 6)]
for z in PZ:
    k.span('conc', WX, H - 0.5, z - 0.25, PX, H, z + 0.25, 0.03, skip='Y')
    k.span('conc', WX, H - 0.25, z + 2.85, PX, H, z + 3.15, skip='Y')
k.pipe('rust', [(WX + .3, H - .7, Z0), (WX + .3, H - .7, Z1)], .09, 8, 4); k.pipe('iron', [(WX + .6, H - .65, Z0), (WX + .6, H - .65, Z1)], .05, 6)
k.span('galv', -2.2, H - .62, Z0, -1.8, H - .56, Z1, skip='Y')
for z in np.arange(Z0 + 1.5, Z1, 3):
    k.span('iron', -2.25, H - .65, z - .02, -1.75, H - .62, z + .02, -1)
    for x in (-2.24, -1.76): k.cyl('iron', (x, H - .62, z), (x, H, z), .008, n=3, caps=False)
    k.box('iron', (WX + .45, H - .76, z), (.9, .04, .05), -1)
for i in range(3): k.tube('cable', [(-2.1 + i * .1, H - .54, Z0), (-2.1 + i * .1, H - .54, Z1)], .025, n=4, caps=False)

# colonnade
with k.proto('pier'):
    w = 0.38
    k.span('conc', -w - .1, 0, -w - .1, w + .1, 0.5, w + .1, 0.03, skip='y')
    k.span('conc', -w - .05, 0.5, -w - .05, w + .05, 0.62, w + .05, 0.02)
    k.span('conc', -w, 0.62, -w, w, 3.5, w, 0.05, skip='yY')
    for s in range(4):
        with k.at(yaw=s * PI / 2):
            k.span('dconc', -0.22, 0.9, w - .01, 0.22, 3.25, w + .012, -1, skip='z')
            for a, b, c, d in ((-.27, .85, -.22, 3.3), (.22, .85, .27, 3.3), (-.22, .85, .22, .9), (-.22, 3.25, .22, 3.3)): k.span('conc', a, b, w - .01, c, d, w + .03, -1, skip='z')
            k.dec('base', (0, 0.95, w + .015), 0.76, 0.7)
    k.span('conc', -w - .06, 3.5, -w - .06, w + .06, 3.62, w + .06, 0.02); k.span('conc', -w - .14, 3.62, -w - .14, w + .14, 3.85, w + .14, 0.04)
with k.proto('tpier'):
    w = 0.4
    k.span('tile', -w, 0, -w, w, 3.85, w, skip='yY'); k.span('gtile', -w - .01, 0, -w - .01, w + .01, 0.5, w + .01, skip='y'); k.span('gtile', -w - .01, 2.6, -w - .01, w + .01, 2.8, w + .01)
    for s in range(4):
        with k.at(yaw=s * PI / 2): k.dec('base', (0, 0.4, w + .015), 0.82, 0.8)
for z in PZ:
    k.inst('tpier' if z >= 24 else 'pier', PX, 0, z, k.pick([0, PI / 2, PI]))
    k.solid(PX - .42, 0, z - .42, PX + .42, 4, z + .42, 'concrete', tag='cover')
    if k.r() < .5: k.dec(f'tag{k.rnd.randint(0, 5)}', (PX - .4, k.r(1.2, 1.8), z), 0.7, yaw=-PI / 2)
# entablature
k.span('conc', PX - .4, 3.85, Z0, PX + .4, H, Z1, 0.03, skip='Y'); k.span('conc', PX - .5, 3.85, Z0, PX + .5, 4.0, Z1, 0.03); k.span('conc', PX - .48, 4.6, Z0, PX + .48, 4.75, Z1, 0.02)
for z in PZ[:-1]:
    c = z + 3
    k.cyl('iron', (PX, 3.85, c), (PX, 3.45, c), .015, n=4); k.cyl('iron', (PX, 3.5, c), (PX, 3.42, c), .08, .1, n=8); k.ball('globe', (PX, 3.28, c), .17, 12)
    k.cyl('iron', (PX, 3.85, c), (PX, 3.8, c), .1, .04, n=8); k.cyl('iron', (PX, 3.12, c), (PX, 3.07, c), .05, .01, n=6)
    k.batten((-1.6, H - .75, c), 0, 1.5, 'tube', 0.75)
    lamp((PX - .3, 3.1, c), '#ffdcae', 13, 12, 0.9, hy=0.18, halo=2.4)
    if (z // 6) % 2 == 0: lamp((-1.6, 3.9, c), '#d0ece4', 10, 12, 0.7, halo=2.0)
    else: L.append(((-1.6, 3.9, c), '#d0ece4', 0.6, 12))
for z in (-21, 3, 21):
    k.box('black', (-1.2, 3.3, z), (3.4, 0.52, 0.08))
    for s in (0, PI): k.sgn('station' if z != 21 else 'wayout', (-1.2, 3.3, z + (.045 if s == 0 else -.045)), 3.3, 0.48, s, mat='dim')
    for x in (-2.6, 0.2): k.cyl('iron', (x, 3.5, z), (x, H, z), .015, n=4)

# ------------------------------------------------------------------ inner wall
ALC = (-15.0, -11.0)      # old man's arch
KIO = (8.0, 12.0)         # kiosk
ENT = (-40.0, -36.5)      # passage the trio arrive through
west = ((WX, Z1), (WX, Z0)); U = lambda z: Z1 - z
holes = [(U(ALC[1]), U(ALC[0]), 0, 3.4), (U(KIO[1]), U(KIO[0]), 0, 3.0), (U(ENT[1]), U(ENT[0]), 0, 3.2)]
k.wall('plaster', *west, 0, H, holes, depth=0.4, reveal='conc', cell=1.0)
segs = [(Z0, ENT[0]), (ENT[1], ALC[0]), (ALC[1], KIO[0]), (KIO[1], Z1)]
for a, b in segs: k.solid(WX - .4, 0, a, WX, H, b, 'plaster', tag='wallrun')
for (a, b), h in ((ALC, 3.4), (KIO, 3.0), (ENT, 3.2)): k.solid(WX - .4, h, a, WX, H, b, 'plaster')
with k.face(*west):
    Lw = Z1 - Z0; gaps = [(h[0], h[1]) for h in holes]
    k.trim('gtile', Lw, 0, 1.1, 0.03, gaps); k.trim('dconc', Lw, 1.1, 0.1, 0.07, gaps, 0.02); k.trim('conc', Lw, 3.9, 0.25, 0.15, (), 0.03); k.trim('conc', Lw, 4.15, 0.1, 0.25)
    for z in PZ:
        if not any(g0 - .4 < U(z) < g1 + .4 for g0, g1 in gaps): k.span('conc', U(z) - .35, 0, 0, U(z) + .35, H, 0.18, 0.03, skip='zyY')
    u = 0
    for g0, g1 in sorted(gaps) + [(Lw, Lw)]:
        with k.at(u, 0, 0):
            k.grime(g0 - u, 1.2, 3.9, int((g0 - u) / 2.5), s=(1.2, 2.6)); k.skirt(g0 - u, 0, 0.8, 0.035)
            k.grime(g0 - u, 1.3, 3.8, int((g0 - u) / 8), ('crack', 'crack2'), s=(1.5, 2.4))
        u = g1

    def steeldoor(z, sign=None):
        u = U(z); k.span('door', u - .6, 0, 0, u + .6, 2.3, .08, 0.01, skip='z'); k.frame('iron', u, 1.2, 0, 2.3, .1, .14, 0)
        k.box('steel', (u + .45, 1.05, .12), (.14, .03, .05)); k.dec(f'tag{k.rnd.randint(0, 5)}', (u, 1.3, .085), 1.0)
        k.sgn('vent', (u, 0.4, .085), .5, .3)
        for y in (.3, 1.15, 2.0): k.cyl('iron', (u - .6, y, .09), (u - .6, y + .12, .09), .015, n=5)
        k.span('steel', u - .55, .02, .08, u + .55, .2, .085, -1, skip='z'); k.span('iron', u - .2, 2.15, .08, u + .1, 2.22, .14, -1, skip='z')
        if sign: k.sgn(sign, (u, 1.85, .085), .4)
    steeldoor(-27, 'danger'); steeldoor(-3, 'keepout'); steeldoor(19.5); steeldoor(-33)
    for z, g in ((-22, 0), (-17.5, 1), (4.5, 2), (16, 3), (27, 1)): k.dec(f'graf{g}', (U(z), 2.4, 0.005), 3.6)
    for z in (-30, 0.5, 24, 31): k.dec(f'tag{k.rnd.randint(0, 5)}', (U(z), k.r(1.6, 2.6), 0.005), 1.8)
    for z, p in ((-24.5, 0), (-8.0, 3), (14.0, 5), (22.5, 6), (29.5, 2)):
        k.span('iron', U(z) - .65, 1.3, 0, U(z) + .65, 3.1, .06, skip='z'); k.sgn(f'poster{p}' if z != 22.5 else 'map', (U(z), 2.2, .06), 1.2, 1.7)
        u = U(z)
        for a, b, c, d in ((u - .66, 1.29, u + .66, 1.35), (u - .66, 3.05, u + .66, 3.11), (u - .66, 1.35, u - .6, 3.05), (u + .6, 1.35, u + .66, 3.05)): k.span('steel', a, b, .05, c, d, .09, -1, skip='z')
    # arch spandrels over the alcove
    a0, a1 = U(ALC[1]), U(ALC[0]); r = (a1 - a0) / 2; cx = (a0 + a1) / 2; sy = 3.4 - r * 0.7
    pts = [(cx + r * math.cos(t), sy + r * 0.7 * math.sin(t)) for t in np.linspace(0, PI, 13)]
    k.ext('conc', [(a1, sy)] + pts[1:7] + [(cx, 3.45), (a1 + .01, 3.45)], 0.4, (0, 0, -0.2))
    k.ext('conc', [(cx, 3.45)] + pts[6:12] + [(a0, sy), (a0 - .01, 3.45)], 0.4, (0, 0, -0.2))
    k.tube('conc', [(x, y, 0.04) for x, y in pts], 0.1, n=6)

# alcove
AX = WX - 2.6
k.room(AX, ALC[0], WX - .4, ALC[1], 3.4, 'peel', 'floor', 'dconc', skip='e', cell=1, cmat='plaster')
k.floor('floor', WX - .4, ALC[0], WX, ALC[1])
with k.ghost():
    for i in range(5): k.box(k.pick(['card', 'card2']), (AX + k.r(.6, 1.8), .01 + i * .006, k.r(ALC[0] + .8, ALC[1] - .8)), (1.0, .012, 1.3), yaw=k.r(-.4, .4))
    def heapc(mat, c, sx, sz, h, seed):
        n = 12; P = np.zeros((n, n, 3))
        for i in range(n):
            for j in range(n):
                u, v = i / (n - 1) * 2 - 1, j / (n - 1) * 2 - 1; e = max(0, 1 - (u * u + v * v) * .8)
                w = 0.6 + 0.4 * math.sin(u * 7 + seed) * math.sin(v * 5 + seed * 2) + 0.25 * math.sin(u * 13 + v * 9 + seed)
                P[i, j] = (c[0] + v * sx, c[1] + 0.04 + h * e * w, c[2] + u * sz)
        k.surf(mat, P)
    heapc('blanket', (AX + .8, 0, -13.4), .7, 1.1, .25, 1); heapc('blanket2', (AX + .5, 0, -12.0), .5, .6, .5, 2); heapc('tarp', (AX + 1.2, 0, -14.3), .7, .5, .2, 3)
    k.sheet('tarp', (AX + .08, -14.2), (AX + .08, -12.4), 1.3, 0.05, 0.08, 14, 5)
    for i in range(6): k.bag((AX + k.r(.3, 1.2), 0, k.pick([ALC[0] + .4, ALC[1] - .4]) + k.r(-.1, .1)), k.r(.2, .32), k.pick(['rubber', 'rubber', k.c('#8a8a80', 'gloss')]))
    k.carton((AX + .4, 0, -11.6), (.6, .5, .5), .3, True); k.carton((AX + 1.3, 0, -14.6), (.5, .4, .4))
    for i in range(5):
        with k.at(AX + k.r(1.2, 2.4), 0, k.r(-14.5, -11.5)): k.lathe(k.c(k.pick(['#3a5a2a', '#5a3a1a']), 'gloss'), [(0, 0), (.04, 0), (.04, .18), (.015, .24), (.015, .3), (0, .3)], n=8)


def bottle(p, col, lying=None):
    with k.at(p[0], p[1] + (.04 if lying is not None else 0), p[2], lying or 0, pitch=PI / 2 if lying is not None else 0):
        k.lathe(k.c(col, 'gloss'), [(0, 0), (.04, 0), (.04, .18), (.015, .24), (.015, .3), (0, .3)], n=8)


def can(p, col, lying=None):
    with k.at(p[0], p[1] + (.033 if lying is not None else 0), p[2], lying or 0, pitch=PI / 2 if lying is not None else 0):
        k.cyl(k.c(col, 'metal'), (0, 0, 0), (0, .12, 0), .033, n=8)


def wad(p, s=.05, col='#a8a498'):
    g = displace(g_ball(1, 6, 4), .3, 3, k.r(0, 40)); k.add(k.c(col), g, T(p[0], p[1] + s * .6, p[2]) @ R(k.r(0, 6)) @ S(s, s * .8, s))


def bundle(p, s, mat, seed):
    g = displace(displace(g_ball(1, 18, 12), .16, 2.2, seed), .06, 7, seed + 3); k.add(mat, g, T(*p) @ R(seed) @ S(*s))


# the sleeper's corner: flattened card, a backrest of stuffed bags, and rubbish all around
with k.own(6776):
    SX, SZ = -6.75, -13.3
    for i, (dx, dz, w, l, a) in enumerate(((.1, 0, 1.5, 1.3, .3), (.7, .25, 1.0, 1.1, -.2), (-.3, -.5, .9, 1.0, .6), (.5, -.6, .8, .9, .9), (1.0, -.2, .7, .8, .1))):
        k.box(k.c(['#5e4c36', '#6a563c', '#54442f', '#62503a', '#4e4030'][i], 'matte', 'dcard'), (SX + dx, .008 + i * .005, SZ + dz), (w, .012, l), yaw=a, skip='y')
    k.box(k.c('#5a4a36', 'matte', 'dcard'), (AX + .1, .5, SZ - .1), (.02, 1.0, 1.4), roll=-.15, pitch=.05); k.box(k.c('#4e4030', 'matte', 'dcard'), (AX + .16, .35, SZ + 1.0), (.02, .7, .8), roll=-.3, yaw=.2, pitch=-.08)
    k.dec('stain0', (AX + .2, .6, SZ - .3), .8, yaw=PI / 2)
    # backrest
    bundle((SX - .62, .3, SZ - .22), (.3, .34, .5), 'tarp', 1); bundle((SX - .6, .62, SZ - .3), (.24, .2, .36), 'blanket2', 2)
    bundle((SX - .55, .2, SZ + .45), (.3, .22, .32), 'blanket', 3); bundle((SX - .5, .18, SZ - .85), (.32, .2, .3), 'tarp', 4)
    bundle((SX - .05, .1, SZ - 1.15), (.35, .12, .16), 'blanket2', 6)
    heapc('tarp', (AX + .5, 0, -14.6), .45, .4, .3, 3); heapc('blanket2', (AX + 1.6, 0, -11.5), .5, .4, .22, 5)
    grey = k.c('#55554e', 'satin'); green = k.c('#26302a', 'satin'); sack = k.c('#1c1c1c', 'satin')
    for x, z, s, m in ((.35, -14.6, .34, sack), (.9, -14.65, .3, grey), (.4, -11.45, .36, sack), (1.0, -11.4, .28, green), (.3, -12.2, .3, grey), (1.5, -14.6, .26, sack)):
        k.bag((AX + x, 0, z), s, m)
    k.bag((AX + .4, .45, -14.6), .26, green); k.bag((AX + .45, .5, -11.5), .24, sack)
    keep = {n: k.mats[n] for n in ('card', 'card2')}; k.col('card', '#5c4a34', 'matte'); k.col('card2', '#66533a', 'matte')
    k.carton((AX + 1.9, 0, -11.5), (.55, .4, .45), .4, True); k.carton((AX + 1.75, 0, -14.7), (.45, .3, .4), -.3, True); k.carton((AX + 1.95, .4, -11.5), (.4, .28, .35), .2)
    k.mats.update(keep)
    k.box(k.c('#7a6a54', 'matte', 'dcard'), (SX + .9, .03, SZ - 1.0), (.4, .05, .4), yaw=.5)   # pizza box
    for x, z, c, l in ((.75, .75, '#3a5a2a', None), (.95, .6, '#5a3a1a', 1.0), (.3, -.95, '#3a5a2a', 2.2), (1.3, -.5, '#4a5a50', .4), (-.1, .95, '#5a3a1a', None), (1.4, .9, '#3a5a2a', 2.8)):
        bottle((SX + x, 0, SZ + z), c, l)
    for i in range(9):
        a = k.r(-1.6, 1.6); d = k.r(.95, 1.6); can((SX + math.cos(a) * d, 0, SZ + math.sin(a) * d), k.pick(['#8a2a24', '#8a8e90', '#2a4a7a', '#a08a30']), k.r(0, 6) if i % 3 else None)
    for i in range(16):
        a = k.r(-1.8, 1.8); d = k.r(.9, 1.9); wad((SX + math.cos(a) * d, 0, max(ALC[0] + .2, min(ALC[1] - .2, SZ + math.sin(a) * d))), k.r(.03, .07), k.pick(['#8a867a', '#706a5c', '#8a7c64', '#625a4e']))
    k.lathe('paperw', [(.03, 0), (.042, .11)], (SX + .55, .03, SZ + .85), n=8)
    pw = k.mats['paperw']; k.col('paperw', '#6e6a60', 'matte'); k.papers(AX + 1.2, ALC[0] + .3, WX + .3, ALC[1] - .3, .03, 10); k.mats['paperw'] = pw
    k.fdec('litter', SX + 1.2, .035, SZ + .6, 1.8); k.fdec('litter', SX + 1.0, .035, SZ - .9, 1.6); k.fdec('stain1', SX + 1.5, .004, SZ, 2.2)
k.bin((WX + .5, 0, ALC[1] + .8), .32, .9, False); k.post(WX + .5, 0, ALC[1] + .8, .32, .9, 'metal')
k.dec('graf2', (AX, 2.2, -13), 3.2, yaw=PI / 2); k.fdec('litter', AX + 1.5, .03, -13, 3)
lamp((AX + 1.5, 2.8, -13), '#c8d8b0', 4, 7, 0.4, halo=0)

# kiosk
KX = WX - 2.2
k.room(KX, KIO[0], WX - .4, KIO[1], 3.0, 'gtile', 'floor', 'dconc', skip='e', cmat='tile')
k.span('bgreen', WX - .4, 0, KIO[0], WX, 1.05, KIO[1], 0.02); k.span('timber', WX - .5, 1.05, KIO[0] - .1, WX + .15, 1.12, KIO[1] + .1, 0.02)
k.solid(WX - .4, 0, KIO[0], WX, 3, KIO[1], 'wood')
k.span('bgreen', WX - .3, 2.5, KIO[0], WX + .05, 3.0, KIO[1], 0.02); k.sgn('tickets', (WX + .06, 2.75, 10), 1.9, 0.45, PI / 2, mat='dim')
for z in (KIO[0] + .05, 9.3, 10.7, KIO[1] - .05): k.span('bgreen', WX - .25, 1.1, z - .05, WX - .15, 2.5, z + .05)
with k.at(WX, 0, 10, PI / 2):
    for i in range(5): C.raised(k, 'bgreen', -1.9 + i * .77, .2, -1.9 + i * .77 + .68, .9, 0, .015, .05)
    k.span('dgrey', -2, 0, 0, 2, .1, .01, -1, skip='zy'); k.span('bgreen', -2.05, 2.98, 0, 2.05, 3.06, .12, -1, skip='z')
k.sgn('shelf', (KX + .01, 1.6, 10), 3.4, 1.7, PI / 2); k.box('kioskl', (KX + 1, 2.95, 10), (.2, .05, 2)); k.span('shutter', WX - .35, 2.2, KIO[0], WX - .3, 2.5, KIO[1])
lamp((KX + 1.2, 2.4, 10), '#ffd0a0', 5, 7, 0.5, halo=0)
with k.prop('kioskglass'):
    for z in (-1.35, 0, 1.35): k.panel('glass', z - .62, 0, z + .62, 1.38)
with k.toggle('kioskbroken'):
    for i in range(14):
        z = k.r(KIO[0] + .2, KIO[1] - .2); y = k.pick([1.12, 2.5]); d = 1 if y < 2 else -1
        k.ext('glass', [(z - .15, y), (z + .15, y), (z + k.r(-.1, .1), y + d * k.r(.15, .5))], .01, (WX - .2, 0, 0), plane='zy')
    k.papers(WX, KIO[0], WX + 2.5, KIO[1], 0, 14); k.rubble((WX + .8, 0, 10), 1.0, 16, 'grey', .05)

# entrance passage
k.room(WX - 8, ENT[0], WX - .4, ENT[1], 3.2, 'tile', 'floor', 'dconc', skip='e', cmat='tile', cell=1.5)
k.floor('floor', WX - .4, ENT[0], WX, ENT[1]); k.solid(WX - 8, TY - 1, ENT[0], WX - 3, 0, ENT[1], 'concrete', tag='floor')
k.batten((WX - 4, 3.1, -38.2), PI / 2); lamp((WX - 4, 2.8, -38.2), '#d0ece4', 8, 9)
with k.at(WX - 8, 0, -38.25, PI / 2): k.fdoor(0, 0, 2.0, 2.4, 'door3'); k.sgn('exit', (0, 2.8, 0), .6, mat='lit')
k.solid(WX - 6, 0, ENT[0], WX - 5.8, 3, ENT[1], clip=True)

# benches and vending
for z in (-20.5, 25.5):
    with k.at(WX + .45, 0, z, PI / 2):
        for i in range(4): k.box('timber', (0, .45, -.2 + i * .13), (2.2, .04, .1))
        for i in range(2): k.box('timber', (0, .65 + i * .16, -.28), (2.2, .1, .04))
        for x in (-.9, 0, .9):
            k.box('iron', (x, .22, .2), (.06, .45, .06)); k.box('iron', (x, .22, -.22), (.06, .45, .06)); k.box('iron', (x, .41, 0), (.06, .05, .52), -1); k.box('iron', (x, .65, -.31), (.06, .5, .04), -1)
            if x: k.box('iron', (x, .64, -.02), (.05, .04, .5), -1); k.box('iron', (x, .53, .2), (.04, .2, .04), -1)
        k.solid(-1.1, 0, -.3, 1.1, .5, .3, 'wood', tag='vault')
with k.at(WX + .4, 0, -30.5, PI / 2):
    k.box('red', (0, .95, 0), (1.0, 1.9, .75), .02); k.sgn('vend', (0, 1.0, .38), .9, 1.6, mat='dim')
    for a, b, c, d in ((-.5, .14, .5, .2), (-.5, 1.8, .5, 1.88), (-.5, .2, -.45, 1.8), (.45, .2, .5, 1.8)): k.span('steel', a, b, .37, c, d, .42, -1, skip='z')
    k.span('black', -.4, .02, .37, .4, .12, .385, -1, skip='z'); k.box('dgrey', (0, 1.92, 0), (.9, .04, .65), -1, skip='y')
    k.solid(-.5, 0, -.4, .5, 1.9, .4, 'metal')

# damage states
CRZ = -4.8              # beside the steel door at z = -3
with k.toggle('crater'):
    k.dec('crater', (WX + .04, 1.7, CRZ), 2.6, 2.6, PI / 2); k.rubble((WX + .5, 0, CRZ), .7, 22, 'cream', .07)
with k.toggle('crack1'):
    k.dec('crack', (WX + .04, 1.9, 16.5), 3.0, 3.0, PI / 2); k.rubble((WX + .5, 0, 16.5), .6, 14, 'cream', .06)
with k.toggle('holes'):
    for z in (-6, -1, 5, 13.5, 18, 23.5, 28): k.dec('holes', (WX + .045, k.r(1.2, 2.2), z), 1.3, 1.3, PI / 2)
    for z in (0, 6, 12, 18): k.dec('holes', (PX - .41, 1.5, z), .7, .7, -PI / 2)

# ------------------------------------------------------------------ ends and stairs
k.wall('tile', (WX, Z0), (EX, Z0), 0, H, cell=1.5); k.solid(WX, 0, Z0 - .5, EX, H, Z0, 'tile')
with k.face((WX, Z0), (EX, Z0)):
    k.trim('gtile', 9, 0, 1.1, .03); k.dec('graf3', (4.5, 2.5, 0), 4.5); k.skirt(9, 0, .8, .035); k.grime(9, 1, 5, 4)
    k.span('iron', 1, 0, 0, 3.4, 2.6, .05, skip='z'); k.span('shutter', 1.1, 0, .05, 3.3, 2.5, .08, skip='z')

# stairs + escalator rising toward +Z
SX0, SX1, ESC = -3.6, 0.4, 0.6
RISE, RUN = 6.0, 10.0
k.wall('tile', (EX, Z1), (WX, Z1), 0, H, [(EX - 2.0, EX - SX0, 0, H)], cell=1.5)
k.solid(WX, 0, Z1, SX0, H, Z1 + .5, 'tile'); k.solid(2.0, 0, Z1, EX, H, Z1 + .5, 'tile')
with k.at((SX0 + SX1) / 2, 0, Z1): k.stairs('conc', SX1 - SX0, RISE, RUN, 32, nose='edgey', solid=False)
with k.at((ESC + 2.0) / 2, 0, Z1):
    k.stairs('ssd', 1.2, RISE, RUN, 26, nose='steel', solid=False, cmat='metal')
    for s in (-1, 1):
        k.ext('ssheet', [(-1.0, 0), (0, 0), (RUN, RISE), (RUN + 1, RISE), (RUN + 1, RISE + 1), (RUN, RISE + 1), (0, 1), (-1.0, 1)], .12, (s * .68, 0, 0), plane='zy')
        k.beam('ssd', (s * .68, .1, 0), (s * .68, RISE + .1, RUN), .2, .2, -1)
        k.tube('black', [(s * .68, 1.03, -1.0), (s * .68, 1.03, 0), (s * .68, RISE + 1.03, RUN), (s * .68, RISE + 1.03, RUN + 1)], .05, n=6)
    k.solid(-.75, 0, -1.0, -.6, RISE + 1, RUN, 'metal', clip=True)
for x in (SX0 + .1, (SX0 + SX1) / 2):
    k.tube('steel', [(x, 1, 0), (x, RISE + 1, Z1 + RUN)], .025, n=6)
    for i in range(6): t = i / 5; k.cyl('steel', (x, RISE * t, Z1 + RUN * t), (x, RISE * t + 1, Z1 + RUN * t), .02, n=5)
k.solid((SX0 + SX1) / 2 - .04, 0, Z1, (SX0 + SX1) / 2 + .04, RISE + 1, Z1 + RUN, 'metal', clip=True)
TOP = Z1 + RUN
k.wall('tile', (SX0, TOP + 5), (SX0, Z1), 0, RISE + 4, cell=1.5); k.wall('tile', (2.0, Z1), (2.0, TOP + 5), 0, RISE + 4, cell=1.5)
k.solid(SX0 - .5, 0, Z1, SX0, RISE + 4, TOP + 5, 'tile'); k.solid(2.0, 0, Z1, 2.5, RISE + 4, TOP + 5, 'tile')
k.surf('dconc', [[(SX0, H, Z1), (2.0, H, Z1)], [(SX0, RISE + 4, TOP), (2.0, RISE + 4, TOP)]])
k.floor('dconc', SX0, TOP, 2.0, TOP + 5, RISE + 4, down=True); k.floor('slab', SX0, TOP - .2, 2.0, TOP + 5, RISE)
k.solid(SX0, RISE - .5, TOP - .2, 2.0, RISE, TOP + 5, 'concrete', tag='floor')
k.wall('day', (2.0, TOP + 5), (SX0, TOP + 5), RISE, RISE + 4); k.solid(SX0, RISE, TOP + 5, 2.0, RISE + 4, TOP + 5.5)
for i in range(8): k.span('iron', SX0 + i * .75, RISE, TOP + 4.9, SX0 + i * .75 + .06, RISE + 4, TOP + 4.95)
k.span('iron', SX0, RISE + 2.6, TOP + 4.9, 2.0, RISE + 2.7, TOP + 4.95)
for i in range(3): t = .2 + i * .3; k.batten((-0.8, H + (RISE + 4 - H) * t - .1, Z1 + RUN * t), PI / 2, 1.5)
lamp((-0.8, 5.5, Z1 + 5), '#d0ece4', 14, 14); lamp((-0.8, RISE + 2.5, TOP + 3), '#e8f4f0', 30, 22, 1.2, halo=6, hy=0)
with k.face((EX, Z1), (WX, Z1)):
    k.box('black', (EX + .8, 4.3, .3), (3.2, .62, .1)); k.sgn('wayout', (EX + .8, 4.3, .36), 3.1, .58, mat='lit')
    k.trim('gtile', 9, 0, 1.1, .03, [(EX - 2.0, EX - SX0)])
    k.sgn('map', (1.0, 2.0, 0), 1.4, 1.05); k.dec('tag2', (8.3, 2, 0), 1.2)

# ------------------------------------------------------------------ phone booth
BX, BZ = -3.9, 30.5
with k.at(BX, 0, BZ, 2.2):
    w = 0.6
    for x in (-w, w):
        for z in (-w, w): k.box('bgreen', (x, 1.15, z), (.08, 2.3, .08), .012)
    k.box('bgreen', (0, 2.45, 0), (1.34, .34, 1.34), .03); k.box('bgreen', (0, 2.66, 0), (1.2, .08, 1.2), .02); k.box('boothl', (0, 2.27, 0), (.9, .02, .9))
    k.box('dgrey', (0, .01, 0), (1.25, .02, 1.25))
    for i in range(4):
        with k.at(yaw=i * PI / 2):
            k.sgn('phone', (0, 2.45, .672), 1.15, .28, mat='lit'); k.box('brass', (0, 2.29, .675), (1.3, .025, .02), -1, skip='z')
            if i:
                k.box('bgreen', (0, .15, w), (1.2, .3, .05)); k.box('bgreen', (0, 1.15, w), (1.2, .04, .04))
                C.raised(k, 'bgreen', -.45, .06, .45, .24, w + .025, .01, .03); k.box('bgreen', (0, 1.72, w), (1.2, .03, .03), -1, skip='xX')
                k.solid(-w, 0, w - .04, w, 2.3, w + .04, 'glass', cam=False, shot=False)
    k.payphone((0, 1.35, -w + .04), handset=False)
    k.anchor('booth', 0, 0, 0.05, PI); k.anchor('booth_out', 0, 0, 1.5, PI)
    hs = k.W((-0.13, 1.43, -w + .24)); byaw = k.yawW()
with k.prop('boothglass'):
    for i in (1, 2, 3):
        with k.at(yaw=i * PI / 2): k.panel('glass', -.58, .3, .58, 2.28, .6)
with k.prop('handset'): k.handset((0, 0.13, 0))
lamp((BX + .3, 2.1, BZ), '#c8ffe8', 5, 6, 0.6, halo=1.5)

# ------------------------------------------------------------------ track and far wall
TZ0, TZ1 = -190, 150
k.floor('gravel', EX - .3, TZ0, FX, TZ1, TY, cell=6)
with k.proto('sleeper', noshadow=1): k.add('sleeper', bevelled(2.5, .12, .24, .02, 'y', False), T(0, .06, 0))
for i in range(int(150 / 0.7)): k.inst('sleeper', TX, TY, -80 + i * 0.7)
for s in (-.72, .72):
    # rail section: foot, web and head
    x = TX + s; y = TY + .12
    prof = [(-.07, 0), (-.07, .015), (-.012, .03), (-.012, .1), (-.035, .105), (-.035, .14), (-.025, .15), (.025, .15), (.035, .14), (.035, .105), (.012, .1), (.012, .03), (.07, .015), (.07, 0)]
    g = grid(np.array([[(x + a, y + b, z) for a, b in prof] for z in (Z0 - 30, Z1 + 30)]), hard=30)
    if ((g.v - (x, y + .07, 0)) * g.n)[:, :2].sum() < 0: g = Geo(g.v, -g.n, g.uv, g.f[:, ::-1])
    k.add('steel', g)
    for za, zb in ((TZ0, Z0 - 30), (Z1 + 30, TZ1)): k.span('steel', x - .035, y, za, x + .035, y + .15, zb, -1, skip='y')
    for z in np.arange(Z0, Z1, 12): k.box('iron', (x, y + .065, z + s * 5), (.05, .07, .6), -1)
k.span('iron', TX + 1.5, TY + .3, TZ0, TX + 1.58, TY + .42, TZ1); k.span('timber', TX + 1.4, TY + .5, Z0, TX + 1.7, TY + .54, Z1)
# far wall curving over the track
prof = [(FX, TY), (FX, 0.5), (FX, 1.5), (FX, 2.5), (FX - .5, 3.4), (FX - 1.3, 4.2), (FX - 2.5, 4.75), (FX - 4.0, 5.0), (EX + .5, 5.0)]
zs = np.linspace(Z0, Z1, 40)
P = np.array([[(x, y, z) for x, y in prof] for z in zs])
# unrolled along the vault so the formwork joints run on unbroken
arc_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(prof), axis=0), axis=1))]
k.surf('conc', P, flip=True, uv=np.stack(np.meshgrid(zs, arc_ + TY, indexing='ij'), -1), world_uv=False)
k.solid(FX, TY, Z0, FX + 1, H, Z1, 'concrete')
for i, z in enumerate(range(-38, 34, 8)):
    k.span('iron', FX - .12, -0.2, z - 3.1, FX, 2.3, z + 3.1, skip='X')
    for y in (-.24, 2.24): k.span('iron', FX - .2, y, z - 3.15, FX - .1, y + .1, z + 3.15, -1, skip='X')
    for d in (-3.15, 3.05): k.span('iron', FX - .2, -.14, z + d, FX - .1, 2.24, z + d + .1, -1, skip='XyY')
    # a rib over the vault between hoardings
    if z + 4 < Z1: k.tube('dconc', [(x - .05, y - .05, z + 4) for x, y in prof[3:]], 1, prof=[(-.15, -.12), (.15, -.12), (.15, .12), (-.15, .12)], hard=30, caps=False)
    k.sgn(f'hoard{i % 3}', (FX - .13, 1.05, z), 6.0, 2.3, -PI / 2, mat='hoard')
    k.span('uplight', FX - .4, -0.3, z - 3, FX - .25, -0.24, z + 3); k.span('iron', FX - .5, -0.45, z - 3.1, FX, -0.3, z + 3.1)
    L.append(((FX - 1.0, 0.6, z), '#b8f0f0', 0.8, 9))
    if i % 2 == 0: k.lamp((FX - 1.2, 1.2, z), '#a8e8e8', 12, 12, halo=0, tag='hoard')
    k.dec(k.pick(['leak0', 'leak1']), (FX - .01, 1.2, z + 4), 1.5, 2.2, -PI / 2)
# tunnel mouths and tunnels
for zc, d in ((Z0, -1), (Z1, 1)):
    a, b = ((EX - .3, zc), (FX, zc)) if d < 0 else ((FX, zc), (EX - .3, zc))
    k.wall('dconc', a, b, TY, H + .2, [(0.6, 4.6, TY, 3.2)] if d < 0 else [(0.7, 4.7, TY, 3.2)])
    k.solid(EX, 0, zc - .2 if d < 0 else zc, FX, H, zc if d < 0 else zc + .2, clip=True)
    z_end = TZ0 if d < 0 else TZ1
    ring = [(TX - 2.3, TY), (TX - 2.3, 1.5), (TX - 2.0, 2.6), (TX - 1.2, 3.3), (TX, 3.6), (TX + 1.2, 3.3), (TX + 2.0, 2.6), (TX + 2.3, 1.5), (TX + 2.3, TY)]
    zz = np.linspace(zc, z_end, 12)
    with k.part('tunnel', noshadow=1):
        k.surf('dconc', [[(x, y, z) for x, y in ring] for z in zz], flip=d < 0)
        for j in range(1, 16):
            z = zc + d * j * 9
            k.tube('iron', [(x + (TX - x) * .04, y - .05 if y > 0 else y, z) for x, y in ring], .1, n=4, caps=False)
            k.box('tunl', (TX + 2.2, 1.8, z + 2), (.1, .15, .3))
        k.box('void', (TX, 1, z_end), (6, 6, .2))
    k.data.setdefault('tun', []).extend([[TX + 2.1, 1.8, zc + d * j * 9 + 2] for j in range(1, 16)])

# ------------------------------------------------------------------ train car (origin at the centre of the car on rail level, nose +Z)
CL, CW = 15.0, 1.45
def car(front):
    h0, h1 = 0.95, 3.75
    k.ext('ss', [(-CW, h0), (CW, h0), (CW, h1 - .45), (CW - .12, h1 - .15), (CW - .45, h1), (-CW + .45, h1), (-CW + .12, h1 - .15), (-CW, h1 - .45)], CL, b=0.06)
    k.box('dgrey', (0, .6, 0), (2.3, .7, CL - 1)); k.box('ssd', (0, h1 + .08, 0), (1.4, .2, CL - 4), .05)
    for z in (-2.4, -.8, 1.2, 2.6): k.box('black' if z < 0 else 'dgrey', (0, .5, z), (2.5, .5, 1.0), .03)
    for z in (-4.5, 4.5):
        k.box('ssd', (0, h1 + .2, z), (1.2, .12, 1.6), .03)
        for i in range(5): k.floor('black', -.5, z - .6 + i * .28, .5, z - .48 + i * .28, h1 + .263)
    for z in (-CL / 2, CL / 2):
        if front and z > 0: continue
        k.box('black', (0, 2.1, z), (1.3, 2.3, .5), -1)
        for i in range(3): k.box('dgrey', (0, 2.1, z + math.copysign(.08 + i * .07, z)), (1.4, 2.4, .03), -1, skip='zZ')
        k.box('dgrey', (0, .7, z + math.copysign(.2, z)), (.3, .25, .5), -1)
    for z in (-5, 5):
        k.box('black', (0, .45, z), (2.2, .4, 2.6))
        for dz in (-.9, .9):
            for s in (-.72, .72): k.cyl('iron', (s - .06, .42, z + dz), (s + .06, .42, z + dz), .42, n=10)
    for s in (-1, 1):
        with k.at(s * (CW + .005), 0, 0, s * PI / 2):
            for y in (1.15, 1.3, 1.45, 1.6, 3.22, 3.32):
                k.add('ssd', grid(np.array([[(x, y - .01, 0), (x, y + .02, .025), (x, y + .05, 0)] for x in (-CL / 2 + .2, CL / 2 - .2)]), hard=80, flip=True))
            k.span('ssd', -CL / 2 + .1, 1.78, 0, CL / 2 - .1, 1.86, .03, -1, skip='z')
            for i in range(9):
                u = -6.4 + i * 1.6
                if i in (1, 4, 7):
                    k.span('ssd', u - .7, h0 + .05, 0, u + .7, 3.1, .015, -1, skip='z'); k.span('black', u - .01, h0 + .05, 0, u + .01, 3.1, .025, -1, skip='z')
                    for q in (-.35, .35):
                        k.panel('cabin', u + q - .2, 2.1, u + q + .2, 2.9, .02); k.panel('black', u + q - .24, 2.06, u + q + .24, 2.94, .018)
                        C.raised(k, 'ss', u + q - .24, 1.2, u + q + .24, 1.9, .015, .012, .04)
                    for a, b, c, d in ((u - .76, h0 + .05, u - .7, 3.16), (u + .7, h0 + .05, u + .76, 3.16), (u - .7, 3.1, u + .7, 3.16)): k.span('ss', a, b, 0, c, d, .04, -1, skip='z')
                    k.span('steel', u - .7, h0, 0, u + .7, h0 + .05, .08, -1, skip='z')
                else:
                    k.span('black', u - .68, 1.95, 0, u + .68, 3.05, .012, -1, skip='z'); k.panel('cabin', u - .62, 2.0, u + .62, 3.0, .016)
                    for a, b, c, d in ((u - .72, 1.91, u + .72, 1.97), (u - .72, 3.03, u + .72, 3.09), (u - .72, 1.97, u - .66, 3.03), (u + .66, 1.97, u + .72, 3.03)): k.span('ss', a, b, 0, c, d, .045, -1, skip='z')
                    k.span('black', u - .62, 2.7, .016, u + .62, 2.74, .03, -1, skip='zxX')
                    C.seams(k, u - .8, 1.0, u + .8, 1.9, 0, 2, 1, .012)
                    k.span(k.c('#2a6a64'), u - .62, 2.0, .016, u + .62, 2.25, .02, skip='z')
                    if k.r() < .5: q = u + k.r(-.4, .4); k.ball('dgrey', (q, 2.5, .0), (.11, .13, .03), 8); k.box('dgrey', (q, 2.3, .02), (.4, .25, .01), skip='z')
    if front:
        z = CL / 2 + .01
        for s in (-1, 1):
            k.span('black', s * .85 - .4, 2.1, z, s * .85 + .4, 3.1, z + .01); k.panel('cabin', s * .85 - .34, 2.16, s * .85 + .34, 3.04, z + .015)
            k.ball('mred' if s < 0 else 'mgrn', (s * 1.0, 3.3, z), .08, 8)
        k.span('ssd', -.35, 1.1, z, .35, 3.2, z + .02); k.panel('cabin', -.2, 2.2, .2, 3.0, z + .025)
        k.cyl('black', (0, 1.6, z), (0, 1.6, z + .1), .22, n=12); k.cyl('head', (0, 1.6, z + .1), (0, 1.6, z + .12), .17, n=12)
        k.sgn('trainno', (0, 3.42, z + .02), 1.0, .25, mat='lit'); k.box('black', (0, .8, z), (2.6, .3, .3))
        k.box('dgrey', (0, .62, z + .3), (.35, .3, .5)); k.box('iron', (0, .62, z + .58), (.5, .36, .12), -1)
        for s in (-1, 1):
            k.cyl('steel', (s * .42, 1.3, z + .08), (s * .42, 2.0, z + .08), .018, n=5); k.beam('black', (s * .62, 2.13, z + .03), (s * .95, 2.62, z + .03), .018, bev=-1)
            k.tube('black', sag((s * .5, 1.0, z + .05), (s * .15, .7, z + .3), .2, 5), .025, n=4, caps=False)
            for y in (1.3, 1.45, 1.6, 1.75): k.span('ssd', min(s * .5, s * 1.3), y, z, max(s * .5, s * 1.3), y + .04, z + .02, -1, skip='z')
with k.part('car0'): car(True)
with k.part('car1'): car(False)

# ------------------------------------------------------------------ anchors
A = k.anchor
A('start', -1.5, 0, -32, 0); A('start2', -0.3, 0, -33.5, 0); A('start3', -2.6, 0, -34, 0); A('entry', WX - 4, 0, -38.2, PI / 2)
A('mid', -1.2, 0, 0, 0); A('north', -1.2, 0, -24, 0); A('south', -1.2, 0, 20, 0)
A('sleeper', AX + 1.1, 0, -13.2, PI / 2); A('alcove_out', WX + 1.2, 0, -13, -PI / 2)
A('talk_a', -1.6, 0, 28.6, 0.6); A('talk_b', -0.9, 0, 29.7, 0.6 + PI)
A('stand_neo', -2.6, 1.29, Z1 + 2.0, PI); A('stand_smith', -1.2, 0, 14, 0); A('duel_neo', -1.2, 0, 27, PI)
A('wall_a', WX + .45, 0, 16.5, PI / 2); A('wall_b', WX + .45, 0, CRZ, PI / 2); A('kiosk', WX + .6, 0, 10, PI / 2)
A('edge', EX - .8, 0, 3, -PI / 2); A('track', TX, TY, 3, PI); A('track_n', TX, TY, -30, 0)
A('stairs', -2.6, 0, Z1 - 1, 0); A('stairs_top', -2.6, RISE, TOP + 2.5, 0); A('exit', -0.6, RISE, TOP + 3.5, 0)
A('map', WX + 1.0, 0, 22.5, -PI / 2); A('vend', WX + 1.4, 0, -30.5, -PI / 2)
A('p_handset', hs[0], hs[1] - .13, hs[2], byaw); A('p_booth', BX, 0, BZ, byaw)

# The platform is fought over end to end, so only flat litter lies on it. Bulkier things sit on the
# track bed clear of the fight, in the far corners, or hang overhead.
with k.own(6780), k.sharp():
    for i in range(46): C.scrap(k, (k.r(WX + .2, EX - .6), 0, k.r(Z0 + 1, Z1 - 1)), k.r(.07, .13))
    for i in range(16): k.pick([C.can, C.cup, C.wad])(k, (k.pick([WX + k.r(.15, .4), PX + k.r(-.6, .6)]), 0, k.r(Z0 + 1, Z1 - 2)))
    for i in range(24): k.fdec(k.pick(['stain0', 'stain1', 'stain2', 'crack2']), k.r(WX + .5, EX - .8), .002, k.r(Z0 + 1, Z1 - 1), k.r(.5, 1.3))
    for z in PZ:
        for i in range(2): C.scrap(k, (PX + k.r(-.8, .8), 0, z + k.r(-.8, .8)), .1)
    # track bed
    for i in range(40):
        z = k.r(Z0, Z1); x = k.pick([k.r(EX, TX - 1.3), k.r(TX + 1.3, FX - .3), k.r(TX - .5, TX + .5)])
        if abs(z - 3) < 6: continue
        k.pick([C.can, C.bottle, C.cup, C.wad, C.scrap])(k, (x, TY, z))
    for z in (-34, -22, -12, 16, 28): C.sacks(k, (FX - .6, TY, z), -PI / 2)
    for z in (-28, 22): C.debris(k, (FX - 1.0, TY, z), 0)
    C.drum(k, (FX - .5, TY, -38), 0); C.crates(k, (FX - .5, TY, 33), -PI / 2)
    for i in range(10): k.fdec(k.pick(['stain1', 'puddle', 'litter']), k.r(TX + 1.9, FX - .6), TY + .005, k.r(Z0, Z1), 1.2)
    # far corners
    C.stack(k, (WX + .4, 0, Z0 + .5), PI / 4); C.cone(k, (EX - 1.0, 0, Z0 + .6)); C.cone(k, (EX - 1.6, 0, Z0 + .4)); C.stack(k, (EX - .5, 0, Z1 - .4), PI)
    C.newsbundle(k, (WX + .3, 0, KIO[1] + .5), PI / 2); C.litter(k, (WX + .6, 0, ALC[1] + 1.4), 5, .3); C.litter(k, (WX + .5, 0, -31.6), 4, .3)
    # wall fittings above head height and between the run walls' pilasters
    with k.face(*west):
        C.cables(k, Z1 - Z0, 4.45, 3, 6.0)
        for z in (-35, -10, 7, 21, 33.5): C.grille(k, U(z), 3.3, .9, .45)
        for z in (-25.9, -1.9, 20.6): k.span('galv', U(z) - .2, 1.3, 0, U(z) + .2, 1.9, .12, -1, skip='z'); k.cyl('galv', (U(z), 1.9, .05), (U(z), 3.9, .05), .02, n=4, caps=False)
        for z in (-19.3, 2.2, 34): C.flyers(k, U(z), 1.7, 3)
        for i in range(14): k.dec(k.pick(['leak0', 'leak1']), (k.r(2, 76), 3.2, .004), k.r(1, 2), 1.4)
    # stairwell
    for i in range(6): k.dec(k.pick(['leak0', 'leak1', 'stain1']), (SX0 + .005, 3 + i * .9, Z1 + 1.5 + i * 1.6), 1.6, 2.0, PI / 2); k.dec(k.pick(['leak0', 'stain2']), (1.995, 3.2 + i * .9, Z1 + 2 + i * 1.6), 1.6, 2.0, -PI / 2)
    k.dec('graf1', (SX0 + .01, 5.5, Z1 + 6), 3.0, yaw=PI / 2)
    for i in range(8): k.dec('base', (SX0 + .005, i * .75 + .6, Z1 + .6 + i * 1.25), 1.4, .8, PI / 2, roll=-math.atan2(RISE, RUN))

if 'noao' in ARGS: k.done()
else: k.done(ao=k.bake(('static',), 1.5, 0.6, 10, L, amb=(0.36, 0.42, 0.4), gain=1.25), pbits=16)
