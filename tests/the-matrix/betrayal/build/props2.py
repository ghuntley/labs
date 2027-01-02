"""Street, hotel, tenement and shop dressing."""
import math
import numpy as np
from mats import decal
from props import P, item, legs, books, crt, pi, BOOKS, TOYS, pull, cabdoor
from arch import curtain


def trash(G, r, y, n=10):
    for i in range(n):
        a, q = G.r(0, 6.28), G.r(0, r * .8); x, z = math.cos(a) * q, math.sin(a) * q
        k = i % 3
        if k == 0: G.rock('paper', x, y - 0.02, z, G.r(.04, .08), G.pick(['#ffffff', '#d8d0b0', '#c8b8a0']))
        elif k == 1:
            with G.at(x, y + 0.03, z, ry=a, rz=pi / 2): G.cyl('metal', 0, -0.06, 0, 0.033, 0.12, G.pick(['#c83a2a', '#3a6ac8', '#c8c8c8', '#3a8a4a']), n=8)
        else:
            with G.at(x, y, z, ry=a, rx=G.r(-.4, .4)): G.box('card', 0, 0, 0, 0.16, 0.05, 0.12, bev=0.01)


def bin_(G, r, h, lid=True, fill=True):
    prof = [(r * .82, 0), (r * .84, 0.03)]
    for i in range(1, 6): f = i / 6; rr = r * (.84 + .14 * f); prof += [(rr, h * f - .02), (rr + .012, h * f), (rr, h * f + .02)]
    prof += [(r, h - .02), (r * 1.04, h), (r * .97, h)]
    G.lathe('galv', 0, 0, 0, prof, n=20, cap=False); G.cyl('galv', 0, 0, 0, r * .82, 0.01, n=20)
    for s in (-1, 1):
        with G.at(s * r, h * .8, 0, ry=pi / 2 * s): G.torus('galv', 0, 0, 0, 0.06, 0.01, n=8, k=4, a0=0, a1=pi)
    if lid: G.lathe('galv', 0, h, 0, [(r * 1.07, -0.02), (r * 1.07, 0.01), (r * .7, 0.05), (r * .3, 0.07), (0, 0.075)], n=20); G.tube('galv', [(-.06, h + .07, 0), (-.05, h + .11, 0), (.05, h + .11, 0), (.06, h + .07, 0)], 0.01)
    else:
        G.lathe('dull', 0, 0, 0, [(r * .97, h), (r * .95, h * .8), (r * .9, h * .5), (r * .83, 0.05)], '#8a8e8c', n=24, cap=False); G.cyl('paint', 0, h * .3, 0, r * .88, 0.01, '#3a342c', n=16)
        if fill: trash(G, r * .8, h * .32, 16)


@item('bin')
def _(G, w, h, d, o): bin_(G, w / 2, h, bool(o.get('lid')))


@item('drum')
def _(G, w, h, d, o):
    r = w / 2; c = G.pick(['#3a5a6a', '#7a3a2a', '#4a5a3a'])
    G.lathe('dull', 0, 0, 0, [(r, 0), (r, h * .32), (r + .015, h * .33), (r, h * .35), (r, h * .65), (r + .015, h * .66), (r, h * .68), (r, h), (r * .95, h), (r * .95, h - .02)], c, n=18)


@item('trolley')
def _(G, w, h, d, o):
    G.box('planks', 0, 0.25, 0, w, 0.06, d)
    for sx in (-1, 1):
        for sz in (-1, 1):
            with G.at(sx * w * .4, 0.12, sz * d * .4, rx=pi / 2): G.cyl('rubber', 0, -0.03, 0, 0.12, 0.06)
        G.rod('iron', (-w / 2, 0.3, sx * d * .45), (-w / 2, h, sx * d * .45), 0.02)
    G.rod('iron', (-w / 2, h, -d * .45), (-w / 2, h, d * .45), 0.02)
    for i in range(4): G.soft('cloth', 0.1 + G.r(-.1, .1), 0.31 + i * 0.1, G.r(-.05, .05), 1.0, 0.1, 0.7, '#b8b4a4', 0.04)


@item('dumpster')
def _(G, w, h, d, o):
    c = G.pick(['#2e4a3a', '#3a4a5a', '#5a3a2a'])
    G.side2d('dull', [(-d / 2, 0.12), (d / 2 - 0.1, 0.12), (d / 2, 0.5), (d / 2, h - 0.25), (-d / 2, h)], -w / 2, w / 2, c)
    for i in range(5): G.box('dull', -w / 2 + 0.2 + i * (w - 0.4) / 4, 0.5, d / 2, 0.06, h - 0.78, 0.05, c)
    G.box('dull', 0, h - 0.3, d / 2, w + 0.04, 0.08, 0.08, c)
    for s in (-1, 1):
        G.box('dull', s * (w / 2 + 0.06), 0.8, 0, 0.12, 0.18, d * .8, c)
        with G.at(s * w / 4, h - 0.12, 0, rx=math.atan2(0.25, d)): G.box('rubber', 0, 0, 0, w / 2 - 0.03, 0.04, d + 0.04, bev=0.01)
        for sz in (-1, 1): G.cyl('rubber', s * w * .4, 0, sz * d * .3, 0.07, 0.12, n=8)


def crate(G, x, y, z, s, ry=0, hh=None):
    hh = hh or s
    with G.at(x, y, z, ry=ry):
        G.box('planks', 0, 0, 0, s * .96, hh * .98, s * .96)
        for a in range(4):
            with G.at(ry=a * pi / 2):
                for yy in (0, hh - 0.08): G.box('timber', 0, yy, s * .48, s, 0.08, 0.03, skip='n')
                for sx in (-1, 1): G.box('timber', sx * (s / 2 - 0.04), 0, s * .48, 0.08, hh, 0.035, skip='n')
                with G.at(0, hh / 2, s * .485, rz=math.atan2(hh, s)): G.cbox('timber', 0, 0, 0, math.hypot(s, hh) * .9, 0.07, 0.025, skip='n')


@item('crates')
def _(G, w, h, d, o):
    s = min(w, d, 1.0); nx = max(1, round(w / s)); nz = max(1, round(d / s)); ny = max(1, round(h / 0.9)); cw, cd, ch = w / nx, d / nz, h / ny; q = min(cw, cd)
    for j in range(ny):
        for i in range(nx):
            for k in range(nz):
                if j and G.r() < 0.2 and nx * nz > 1: continue
                crate(G, -w / 2 + cw * (i + .5), j * ch, -d / 2 + cd * (k + .5), q * 0.98, G.r(-.06, .06), ch)


@item('bags')
def _(G, w, h, d, o):
    for i in range(max(2, int(w * 4))):
        r = G.r(0.2, 0.3) * min(1, h / 0.5); x, z = G.r(-w / 2 + r * .6, w / 2 - r * .6), G.r(-d / 4, d / 4)
        if o.get('paper'):
            with G.at(x, 0, z, ry=G.r(0, 3)): G.box('card', 0, 0, 0, 0.3, 0.4, 0.2, bev=0.02)
            continue
        c = G.pick(['#1a1c1c', '#22262a', '#2a2a24'])
        G.lathe('gloss', x, 0, z, [(r * .6, 0), (r, r * .4), (r * .95, r), (r * .6, r * 1.5), (r * .12, r * 1.75), (r * .25, r * 1.95), (0, r * 2)], c, n=9, sharp=80)


@item('litter')
def _(G, w, h, d, o):
    for i in range(o.get('n', 20)):
        x, z = G.r(-w / 2, w / 2), G.r(-d / 2, d / 2); s = G.r(0.06, 0.16)
        with G.at(x, 0.012 + i * 0.0002, z, ry=G.r(0, 6.28)):
            if i % 5 == 0: G.rock('paper', 0, 0, 0, 0.05, '#c8c0b0')
            elif i % 7 == 0:
                with G.at(0, 0.03, 0, rz=pi / 2): G.cyl('metal', 0, 0, 0, 0.033, 0.12, '#a83a2a', n=6)
            else: G.flat('paper', -s, -s * .7, s, s * .7, 0, G.pick(['#ffffff', '#c8c0a8', '#a89878', '#d0d0c8']))


@item('puddles')
def _(G, w, h, d, o):
    for i in range(o.get('n', 5)):
        x, z, r = G.r(-w / 2, w / 2), G.r(-d / 2, d / 2), G.r(0.5, 1.4)
        if o.get('avoid') and math.hypot(x - o['avoid'][0], z - o['avoid'][1]) < 4: x -= 8
        p1, p2, p3 = G.r(0, 6), G.r(0, 6), G.r(0, 6); n = 28
        kk = lambda a: 1 + 0.22 * math.sin(2 * a + p1) + 0.14 * math.sin(3 * a + p2) + 0.07 * math.sin(7 * a + p3)
        pts = [(x + math.cos(a) * r * kk(a) * 1.4, z + math.sin(a) * r * kk(a)) for a in np.linspace(0, math.tau, n + 1)[:-1]]
        V = [(x, 0.008, z)] + [(px, 0.008, pz) for px, pz in pts]; F = [(0, 1 + (k + 1) % n, 1 + k) for k in range(n)]
        UV = [(0.5, 0.5)] + [(0.5 + 0.5 * math.cos(a), 0.5 + 0.5 * math.sin(a)) for a in np.linspace(0, math.tau, n + 1)[:-1]]
        G.add('puddle', V, [(0, 1, 0)] * (n + 1), UV, F)


@item('debrisfield')
def _(G, w, h, d, o):
    for i in range(o.get('n', 40)):
        x, z = G.r(-w / 2, w / 2), G.r(-d / 2, d / 2)
        if i % 3:
            with G.at(x, 0, z, ry=G.r(0, 3), rx=G.r(-.2, .2)): G.box('porcelain', 0, 0, 0, G.r(.05, .14), 0.012, G.r(.04, .1), '#c8c0a0', skip='b')
        else: G.rock('rubble', x, 0, z, G.r(.03, .08))


@item('rubble')
def _(G, w, h, d, o):
    for i in range(int(10 + w * d * 14)):
        a, q = G.r(0, 6.28), G.r() ** 0.7; x, z = math.cos(a) * q * w / 2, math.sin(a) * q * d / 2; y = (1 - q) * h * 0.6
        if i % 4 == 0:
            with G.at(x, y, z, ry=G.r(0, 3), rz=G.r(-.4, .4)): G.box('brick', 0, 0, 0, 0.21, 0.07, 0.1)
        elif i % 7 == 0:
            with G.at(x, y + 0.03, z, ry=G.r(0, 3), rz=G.r(-.3, .3)): G.box('timber', 0, 0, 0, 0.7, 0.02, 0.05)
        else: G.rock('rubble', x, y, z, G.r(.05, .14) * (0.6 + h))


# ---------------------------------------------------------------- derelict hotel
def drape_over(G, w, h, d, col='#b8b0a0', seed=0):
    """Dust sheet over a boxy form."""
    def f(u, v):
        a = u * math.tau; ca, sa = math.cos(a), math.sin(a)
        k = 1 / max(abs(ca), abs(sa)) ** 0.8
        fold = 1 + 0.06 * math.sin(a * 11 + seed) * (1 - v) + 0.03 * math.sin(a * 23 + seed * 2)
        if v < 0.7: t = v / 0.7; s = (1.12 - 0.14 * t) * fold; y = t * h * 0.92
        else: t = (v - 0.7) / 0.3; s = 0.98 * math.cos(t * pi / 2) * (1 + 0.02 * math.sin(a * 5)); y = h * 0.92 + h * 0.1 * math.sin(t * pi / 2)
        return (ca * k * s * w / 2 * 0.92, y, sa * k * s * d / 2 * 0.92)
    G.sheet('cloth2', lambda u, v: f(1 - u, v), 40, 10, col, uv=(2 * (w + d), h))


@item('sheeted')
def _(G, w, h, d, o):
    drape_over(G, w, h * (0.6 if w > 1.5 and h < 1.5 else 1), d, G.pick(['#b0a898', '#a09a8a', '#b8b0a0']), G.r(0, 6))
    if w > 1.5 and h < 1.5:
        with G.at(0, 0, -d * 0.28): drape_over(G, w * .95, h, d * .4, '#b0a898', 3)


@item('toppled')
def _(G, w, h, d, o):
    with G.at(0, 0.22, 0, rz=pi / 2 - 0.1):
        with G.at(0, -0.45, 0): P['chair'](G, 0.45, 0.9, 0.45, {})
    with G.at(0.4, 0, 0.3, ry=1): G.box('planks', 0, 0, 0, 0.9, 0.04, 0.15)


@item('wardrobe')
def _(G, w, h, d, o):
    G.box('wood_dark', 0, 0.08, 0, w, h - 0.2, d, bev=0.01); G.box('wood_dark', 0, h - 0.14, 0, w + 0.1, 0.14, d + 0.08, bev=0.03); G.box('wood_dark', 0, 0, 0, w + 0.04, 0.1, d + 0.04)
    for s in (-1, 1):
        cabdoor(G, s * w / 4, 0.15, d / 2, w / 2 - 0.04, h - 0.35, None, 'wood_dark', 'l' if s > 0 else 'r')
        with G.at(ry=pi): cabdoor(G, s * w / 4, 0.15, d / 2, w / 2 - 0.04, h - 0.35, None, 'wood_dark', 'n')


@item('bed')
def _(G, w, h, d, o):
    G.box('iron', 0, 0.25, 0, w, 0.08, d); G.soft('cloth', 0, 0.33, 0, w - 0.05, 0.22, d - 0.05, '#a89c84', 0.06); legs(G, 'iron', w, d, 0.3)
    for i in range(8): G.rod('iron', (-w / 2 + w * i / 7, 0, -d / 2), (-w / 2 + w * i / 7, 1.1, -d / 2), 0.012, n=5)
    G.rod('iron', (-w / 2, 1.1, -d / 2), (w / 2, 1.1, -d / 2), 0.02)
    G.sheet('cloth2', lambda u, v: ((u - .5) * (w + .1), 0.57 - max(0, abs(u - .5) - .42) * 3 + 0.03 * math.sin(u * 17 + v * 9), (v - .3) * d * .7), 16, 10, '#6a5a50')


@item('pallet')
def _(G, w, h, d, o):
    with G.at(0, 0, 0, rx=-0.25):
        for i in range(7): G.box('planks', 0, i * h / 7, 0, w, h / 7 * .7, 0.025)
        for x in (-.45, 0, .45): G.box('timber', x * w, 0, -0.06, 0.08, h, 0.1)
        G.sheet('cloth2', lambda u, v: ((u - .6) * w * .6, h + 0.02 - v * h * .8, 0.04 + 0.03 * math.sin(u * 25) + (0 if v > .05 else -.1)), 14, 6, '#a8a090')


@item('worktable', 'workbench')
def _(G, w, h, d, o):
    G.box('planks', 0, h - 0.06, 0, w, 0.06, d, bev=0.01); legs(G, 'timber', w, d, h - 0.06, 0.04); G.box('planks', 0, 0.2, 0, w - 0.1, 0.03, d - 0.1)
    if o.get('top') == 'repair':
        crt(G, -0.4, h, -0.05, 0.5, 0.42, 0.45, '#4a4038', ry=2.6)
        G.box('satin', 0.3, h, 0, 0.4, 0.01, 0.3, '#2a5a3a')
        for i in range(10): G.cyl('satin', 0.15 + G.r(0, .3), h + .01, G.r(-.12, .12), 0.012, G.r(.02, .06), G.pick(TOYS + ['#222222']), n=6)
        G.box('satin', 0.6, h, -0.2, 0.3, 0.22, 0.3, '#8a8a80', bev=0.01); G.panel('screen', 0.56, h + 0.12, -0.045, 0.14, 0.1)
        G.tube('iron', [(0.8, h, -0.3), (0.8, h + 0.5, -0.3), (0.6, h + 0.6, -0.05)], 0.012); G.lathe('dull', 0.6, h + 0.5, -0.05, [(.1, 0), (.03, .1)], '#3a5a4a', cap=False); G.ball('lamp', 0.6, h + 0.52, -0.05, 0.035, n=8)
        for i in range(3): G.box('card', -0.5 + i * 0.5, 0.23, 0, 0.4, 0.3, 0.4)
    else:
        for i in range(3): G.cyl('metal', -0.5 + i * 0.3, h, G.r(-.1, .1), 0.09, 0.2, '#a8a8a0', n=12)
        G.box('timber', 0.5, h, 0, 0.6, 0.05, 0.1)


@item('piano')
def _(G, w, h, d, o):
    G.box('wood_dark', 0, 0, -0.1, w, h, d - 0.25, bev=0.02); G.box('wood_dark', 0, 0.65, 0.15, w, 0.1, 0.3, bev=0.01); G.box('porcelain', 0, 0.75, 0.18, w - 0.15, 0.02, 0.16)
    for i in range(30):
        if i % 7 not in (2, 6): G.box('blackp', -w / 2 + 0.12 + i * (w - 0.24) / 30, 0.77, 0.14, 0.02, 0.015, 0.09)
    for s in (-1, 1): G.box('wood_dark', s * (w / 2 - 0.05), 0, 0.25, 0.07, 0.65, 0.07)


@item('pedsink')
def _(G, w, h, d, o):
    G.lathe('porcelain', 0, 0, -0.05, [(.13, 0), (.1, .1), (.08, .6), (.14, h - .2)], '#d8d4c0')
    with G.at(0, h - 0.2, 0, sc=(1.3, 1, 1)): G.lathe('porcelain', 0, 0, 0, [(.1, 0), (.22, .1), (.25, .2), (.22, .2), (.17, .1), (0, .07)], '#d8d4c0', n=20)
    G.tube('chrome', [(0, h, -0.2), (0, h + 0.1, -0.2), (0, h + 0.1, -0.1)], 0.015)
    for s in (-1, 1): G.cyl('chrome', s * 0.1, h, -0.19, 0.02, 0.06, n=8)


@item('tub')
def _(G, w, h, d, o):
    with G.at(sc=(w / d, 1, 1)):
        r = d / 2; G.lathe('porcelain', 0, 0.08, 0, [(r * .6, 0), (r * .9, .15), (r, h - .1), (r * 1.03, h - .08), (r * .92, h - .08), (r * .8, .15), (0, .08)], '#d0ccb8', n=24)
    for sx in (-1, 1):
        for sz in (-1, 1): G.ball('brass', sx * w * .3, 0.07, sz * d * .25, 0.06, n=8)
    G.tube('chrome', [(-w / 2 + 0.05, h, 0), (-w / 2 + 0.05, h + 0.2, 0), (-w / 2 + 0.2, h + 0.2, 0)], 0.018)


@item('stall')
def _(G, w, h, d, o):
    for s in (-1, 1): G.box('satin', s * w / 2, 0.25, 0, 0.04, h - 0.25, d, '#7a8478', bev=0.01)
    with G.at(-w / 2, 0.25, d / 2, ry=-0.9): G.box('satin', 0.4, 0, 0, 0.8, h - 0.3, 0.04, '#7a8478', bev=0.01)
    toilet(G, 0, -d / 2 + 0.35)


def toilet(G, x, z):
    with G.at(x, 0, z):
        G.lathe('porcelain', 0, 0, 0.1, [(.12, 0), (.1, .15), (.2, .38), (.2, .42), (.15, .42), (.05, .3)], '#d8d4c0'); G.box('porcelain', 0, 0.4, -0.2, 0.45, 0.4, 0.2, '#d8d4c0', bev=0.03)


@item('giltmirror')
def _(G, w, h, d, o):
    for s in (-1, 1): G.box('brass', s * w / 2, 0, 0, 0.1, h, 0.07, bev=0.03); G.box('brass', 0, 0 if s < 0 else h - 0.1, 0, w + 0.1, 0.1, 0.07, bev=0.03)
    G.ball('brass', 0, h + 0.05, 0, 0.15, sy=0.6, sz=0.3); G.panel('mirror', 0, h / 2, 0.01, w - 0.1, h - 0.1)


@item('cables')
def _(G, w, h, d, o):
    for k, c in enumerate(['#b8401e', '#c8a060', '#b8401e']):
        pts = [(math.cos(t) * (0.3 + 0.05 * math.sin(t * .7 + k)) + k * .15 - .15, 0.02 + t * 0.004, math.sin(t) * (0.28 + 0.04 * math.cos(t * 1.3))) for t in np.linspace(0, 6 * pi, 60)]
        pts += [(0.5, 0.02, 0.3 + k * .1), (0.9, 0.02, 0.1 * k)]; G.tube('satin', pts, 0.014, c, n=5)


@item('scaffold')
def _(G, w, h, d, o):
    if o.get('shed'):
        import props3; return props3.shed(G, w, h, d)
    for sx in (-1, 1):
        for sz in (-1, 1): G.rod('galv', (sx * w / 2, 0, sz * d / 2), (sx * w / 2, h, sz * d / 2), 0.022, n=6)
        G.rod('galv', (sx * w / 2, 0.1, -d / 2), (sx * w / 2, h - .1, d / 2), 0.015, n=5)
    for y in (0.3, 1.2, h - 0.1):
        for sz in (-1, 1): G.rod('galv', (-w / 2, y, sz * d / 2), (w / 2, y, sz * d / 2), 0.02, n=6)
    G.box('planks', 0, 1.22, 0, w + 0.2, 0.04, d)


# ---------------------------------------------------------------- tenement
@item('shellseats')
def _(G, w, h, d, o):
    G.box('iron', 0, 0.3, -0.05, w, 0.06, 0.08)
    for s in (-1, 1): G.box('iron', s * w * .35, 0, -0.05, 0.06, 0.3, 0.06); G.box('iron', s * w * .35, 0, -0.05, 0.06, 0.04, 0.5)
    for i in (-1, 0, 1):
        def f(u, v, i=i):
            a = (u - .5) * 2; t = v
            # profile: front lip -> seat -> back
            z = 0.28 - 0.5 * min(t / .55, 1) - 0.1 * max(0, t - .55) / .45; y = 0.42 - 0.04 * math.sin(min(t / .55, 1) * pi) + 0.42 * max(0, (t - .5) / .5) ** 1.3
            wd = 0.3 * (0.75 + 0.25 * math.sin(min(1, t * 1.1) * pi)); cup = a * a * 0.07
            return (i * 0.75 + a * wd, y + cup * (1 - max(0, t - .5) * 2) + (0.0), z + cup * max(0, t - .5) * 2)
        G.sheet('shell', f, 10, 12)


@item('cartbin')
def _(G, w, h, d, o):
    G.lathe('satin', 0, 0.08, 0, [(.22, 0), (.27, h - .1), (.25, h - .1), (.22, h - .3)], '#d8d8d0'); G.tube('steel', [(-.2, h - .1, -.2), (-.2, h + .1, -.3), (.2, h + .1, -.3), (.2, h - .1, -.2)], 0.012)
    G.ball('cloth', 0, h - 0.05, 0, 0.24, '#8a3a3a', sy=0.5); G.ball('cloth', 0.1, h, 0.05, 0.15, '#c8c0b0', sy=0.6)
    for s in (-1, 1): G.ball('rubber', s * .2, 0.05, 0, 0.05, n=8)


@item('mailboxes')
def _(G, w, h, d, o):
    G.box('brass', 0, 0, 0, w, h, d, 0.6)
    for i in range(8):
        for j in range(4):
            x, y = -w / 2 + (i + .5) * w / 8, 0.03 + j * (h - .06) / 4
            G.box('brass', x, y, d / 2, w / 8 - 0.02, (h - .06) / 4 - 0.02, 0.015, bev=0.004); G.box('blackp', x, y + 0.15, d / 2 + 0.008, 0.14, 0.02, 0.005); G.box('paper', x, y + 0.06, d / 2 + 0.008, 0.08, 0.03, 0.004)


@item('radiator')
def _(G, w, h, d, o):
    n = int(w / 0.07)
    for i in range(n): G.box('dull', -w / 2 + (i + .5) * w / n, 0.1, 0, 0.045, h - 0.1, d, '#a8a898', bev=0.015)
    G.rod('dull', (-w / 2, 0.15, 0), (w / 2 + 0.1, 0.15, 0), 0.025, '#a8a898')


@item('extinguisher')
def _(G, w, h, d, o):
    G.lathe('gloss', 0, 0, 0.05, [(.07, 0), (.075, .02), (.075, .42), (.03, .5), (.02, .55)], '#b81e14'); G.box('blackp', 0.02, 0.55, 0.05, 0.12, 0.03, 0.03); G.tube('rubber', [(0, .52, .05), (-.1, .45, .08), (-.1, .15, .08)], 0.01)


@item('outside')
def _(G, w, h, d, o): pass


# ---------------------------------------------------------------- wet wall and basement
@item('pipes')
def _(G, w, h, d, o):
    x = -w / 2 + 0.1
    while x < w / 2 - 0.1:
        r = G.pick([0.03, 0.04, 0.06, 0.09, 0.12, 0.05]); x += r; z = G.r(-0.1, 0.08); m = G.pick(['rust', 'rust', 'iron', 'iron', 'dull'])
        c = '#6a7068' if m == 'dull' else None
        G.cyl(m, x, 0, z, r, h, c, n=10 if r > .05 else 7, cap=False)
        y = G.r(0.5, 2)
        while y < h:
            G.cyl(m, x, y, z, r * 1.35, 0.05, c, n=10); G.cyl('iron', x, y + 0.4, z, r * 1.12, 0.04, n=8, cap=False)
            if G.r() < 0.12 and r < 0.1:
                with G.at(x, y + 0.8, z + r + 0.08, rx=pi / 2): G.torus('satin', 0, 0, 0, 0.08, 0.012, '#8a2a1a', n=12, k=4); G.rod('iron', (0, -0.1, 0), (0, 0, 0), 0.015)
            y += G.r(1.8, 3.2)
        x += r + G.r(0.04, 0.3)


@item('crosspipe')
def _(G, w, h, d, o):
    for k in (-0.4, 0, 0.4):
        G.rod('rust', (-w / 2, 0.1 + abs(k) * .3, k), (w / 2, 0.1 + abs(k) * .3, k), 0.07, n=10); G.rod('iron', (-0.1, 0.1 + abs(k) * .3, k), (0.0, 0.1 + abs(k) * .3, k), 0.1, n=10)
    G.box('satin', 0, 0.0, -d / 2 * 0 + (0.62 if o['p'][2] < 0 else -0.62), w, 0.3, 0.06, '#c8a020')
    G.box('iron', 0, 0.02, 0, 0.08, 0.3, d)


@item('boiler')
def _(G, w, h, d, o):
    r = w / 2
    G.lathe('rust', 0, 0, 0, [(r * .9, 0), (r, .2), (r, h * .75), (r * .8, h * .9), (r * .3, h), (r * .25, h), (r * .25, 4.5)], n=24)
    for y in (0.5, 1.3, 2.1): G.cyl('iron', 0, y, 0, r + 0.03, 0.08, n=24, cap=False)
    G.box('iron', 0, 0.5, r, 0.7, 0.6, 0.15, bev=0.03); G.panel('ember', 0, 0.75, r + 0.08, 0.4, 0.06)
    with G.at(0.5, 1.8, r - 0.05, rx=pi / 2): G.cyl('brass', 0, 0, 0, 0.12, 0.08); G.cyl('porcelain', 0, 0.08, 0, 0.1, 0.005)
    G.tube('rust', [(-r * .7, 2, r * .7), (-r, 2, r), (-r, 4.5, r)], 0.1)


# ---------------------------------------------------------------- vehicles and street
def wheel(G, x, z, r=0.34, wd=0.22, s=1):
    with G.at(x, r, z, rz=-s * pi / 2):
        G.lathe('rubber', 0, -wd / 2, 0, [(r * .6, 0), (r * .95, 0), (r, wd * .2), (r, wd * .8), (r * .95, wd), (r * .62, wd)], n=18, cap=False)
        G.lathe('chrome', 0, wd / 2 - 0.03, 0, [(r * .64, 0), (r * .55, .01), (r * .3, .04), (0, .05)], n=14, cap=False)


def car(G, w=1.95, h=1.42, L=5.2, col='#101214', kind='sedan', cabin=True, simple=False):
    """Car facing +Z."""
    hw, hl = w / 2, L / 2; body = 'gloss'; n = 0 if simple else 1
    belt = 0.92 if kind != 'sedan' else 0.9
    # lower body: lofted rounded sections
    def sec(t):
        z = -hl + t * L; e = min(t, 1 - t); k = 1 - 0.1 * max(0, 1 - e / 0.08) ** 2
        top = belt - (0.1 * max(0, (t - 0.68) / 0.32)) - 0.04 * max(0, 1 - t / 0.1); bot = 0.26 + 0.1 * max(0, 1 - e / 0.06)
        return z, hw * k, bot, top
    def f(u, v):
        z, ww, b, t = sec(v); a = u * math.tau; ca, sa = math.cos(a), math.sin(a)
        ex = lambda q: math.copysign(abs(q) ** 0.45, q)
        return (ex(ca) * ww, (b + t) / 2 + ex(sa) * (t - b) / 2, z)
    G.sheet(body, f, 20 if n else 10, 16 if n else 6, col)
    for t, sg in ((0, -1), (1, 1)):
        z, ww, b, tp = sec(t); ring = [f(i / 12, t) for i in range(12)]
        V = [(0, (b + tp) / 2, z)] + ring; F = [((0, 1 + i, 1 + (i + 1) % 12) if sg > 0 else (0, 1 + (i + 1) % 12, 1 + i)) for i in range(12)]
        G.add(body, V, [(0, 0, sg)] * 13, [(0, 0)] * 13, F, col)
    c0, c1 = (-1.5, 0.8) if kind == 'sedan' else (-hl * .55, hl * .3)
    r0, r1 = c0 + 0.5, c1 - 0.55
    if cabin:
        wb, wt, yb, yt = hw * .86, hw * .7, belt - .03, h - .03
        B4 = [(-wb, yb, c0), (wb, yb, c0), (wb, yb, c1), (-wb, yb, c1)]; T4 = [(-wt, yt, r0), (wt, yt, r0), (wt, yt, r1), (-wt, yt, r1)]
        for i in range(4):
            k = (i + 1) % 4; G.quad('glassd', B4[k], B4[i], T4[i], T4[k])
            G.rod(body, B4[i], T4[i], 0.045 if i < 2 else 0.03, col, n=6)
            if n: G.rod('chrome', B4[i], B4[k], 0.012, n=4); G.rod('chrome', T4[i], T4[k], 0.01, n=4)
        G.ext(body, -wt - .02, yt - .02, r0 - .03, wt + .02, h + .02, r1 + .03, col, bev=0.03 if n else 0)
        zm = (c0 + c1) / 2
        for s in (-1, 1):
            G.rod(body, (s * wb, yb, zm), (s * wt, yt, zm), 0.035, col, n=5)
            if n: G.box('chrome', s * (hw + .05), belt + .03, c1 - .2, 0.12, 0.08, 0.06, bev=0.02)
    for sz in (-1, 1):
        for s in (-1, 1):
            if n:
                with G.at(s * (hw - 0.03), 0.36, sz * hl * .6, rz=-s * pi / 2): G.cyl('rubber', 0, 0, 0, 0.38, 0.035, n=18)
                wheel(G, s * (hw - 0.07), sz * hl * .6, s=s)
            else:
                with G.at(s * (hw - 0.1), 0.33, sz * hl * .6, rz=pi / 2): G.cyl('rubber', 0, -0.11, 0, 0.33, 0.22, n=8)
        G.box('chrome', 0, 0.3, sz * (hl + 0.01), w * .98, 0.14, 0.14, bev=0.04 if n else 0)
    for s in (-1, 1):
        G.box('chrome', s * hw * .68, 0.62, hl - 0.01, 0.36, 0.14, 0.06); G.box('gloss', s * hw * .7, 0.66, -hl + 0.01, 0.4, 0.12, 0.06, '#8a1008')
        if n:
            G.rod('chrome', (s * (hw + .003), 0.62, -hl * .8), (s * (hw + .003), 0.62, hl * .8), 0.01, n=4)
            for zz in (-0.3, 0.55): G.box('chrome', s * hw, 0.8, zz - 0.6 + 0.3, 0.03, 0.025, 0.14)
            for zz in (c1 - .05, (c0 + c1) / 2, c0 + .3): G.box('rubber', s * (hw - .005), 0.36, zz, 0.015, 0.5, 0.012)
    G.box('blackp', 0, 0.6, hl, w * .42, 0.17, 0.04)
    if n:
        for i in range(7): G.box('chrome', -w * .18 + i * w * .06, 0.6, hl + 0.02, 0.012, 0.17, 0.01)
    G.box('paint', 0, 0.45, -hl - 0.01, 0.4, 0.13, 0.03, '#c8c0a0')


@item('parked')
def _(G, w, h, d, o): car(G, w, h, d, ['#5a1e1a', '#2a3a4a', '#8a8474', '#3a4a3a'][o.get('c', 0) % 4], 'car')


@item('wreckcar')
def _(G, w, h, d, o):
    with G.at(0, h, 0, rz=pi - 0.12): car(G, w, h, d, '#4a4a44', 'car')
    for i in range(20): G.box('chrome', G.r(-2, 2), 0, G.r(-2.5, 2.5), 0.04, 0.01, 0.05)


def van(G, w, h, L, col, burnt=False):
    m = 'rust' if burnt else 'satin'
    if burnt:  # gutted shell so flames show through
        z0, z1 = -L / 2, L / 2 - 1.0
        G.box(m, 0, 0.4, -0.5, w, 0.75, L - 1.0, col, bev=0.06); G.ext('ember', -w / 2 + .2, 1.15, z0 + .3, w / 2 - .2, 1.17, z1 - .3)
        G.ext(m, -w / 2, h - 0.12, z0 + 0.6, w / 2, h, z1 - 0.4, col, bev=0.04)
        for s in (-1, 1):
            for z in np.linspace(z0 + 0.06, z1 - 0.06, 5): G.box(m, s * (w / 2 - .06), 1.1, z, 0.1, h - 1.15, 0.12, col)
            G.box(m, s * (w / 2 - .06), h - 0.25, -0.5, 0.1, 0.15, L - 1.0, col)
        G.box(m, 0, 1.1, z0 + 1.2, w, 0.5, 0.08, col)
    else: G.box(m, 0, 0.4, -0.5, w, h - 0.4, L - 1.0, col, bev=0.08)
    G.box(m, 0, 0.4, L / 2 - 0.55, w, 0.8, 1.1, col, bev=0.1)
    G.side2d('void' if burnt else 'glassd', [(L / 2 - 1.05, 1.2), (L / 2 - 0.5, 1.2), (L / 2 - 1.0, h - 0.2)], -w / 2 + 0.08, w / 2 - 0.08)
    for s in (-1, 1):
        for sz in (-1, 1): wheel(G, s * (w / 2 - 0.1), sz * L * .32, 0.38, s=s)
    G.box('iron', 0, 0.35, L / 2, w, 0.18, 0.15)


@item('van')
def _(G, w, h, d, o):
    van(G, w, h, d, '#6a5a50', True)
    with G.at(w / 2, 0.5, -d / 2 + 0.5, ry=0.8): G.box('rust', 0, 0, 0.5, 0.05, 1.6, 1.0)


@item('pole')
def _(G, w, h, d, o):
    G.cyl('timber', 0, 0, 0, 0.16, h, r2=0.11, n=10); G.box('timber', 0, h - 0.8, 0, 0.1, 0.12, 2.2); G.box('timber', 0, h - 1.6, 0, 0.1, 0.1, 1.6)
    for z in (-1, -.5, .5, 1): G.cyl('porcelain', 0, h - 0.68, z, 0.04, 0.12, n=6)
    G.cyl('dull', 0.35, h - 3, 0, 0.25, 0.8, '#7a7e7c')
    for z in (-1, -.5, .5, 1):
        G.tube('rubber', [(t * 22, h - 0.58 - 0.7 * math.sin(pi * t), z) for t in np.linspace(0, 1, 10)], 0.012, n=3, cap=False)


@item('payphone')
def _(G, w, h, d, o):
    G.box('steel', 0, 0, -0.1, 0.12, 1.0, 0.12); G.box('steel', 0, 1.0, -0.15, w, 1.0, 0.05); G.box('steel', 0, 2.0, 0, w, 0.08, d)
    for s in (-1, 1): G.box('steel', s * w / 2, 1.1, 0, 0.03, 0.9, d)
    G.box('chrome', 0, 1.2, -0.05, 0.25, 0.5, 0.15, bev=0.01); G.box('blackp', -0.08, 1.4, 0.05, 0.05, 0.22, 0.06, bev=0.02)


@item('hydrant')
def _(G, w, h, d, o):
    G.lathe('satin', 0, 0, 0, [(.16, 0), (.16, .05), (.11, .08), (.11, .6), (.14, .62), (.1, .72), (.03, .8), (0, .82)], '#b8a030')
    for s in (-1, 1): G.rod('satin', (0, .45, 0), (s * .2, .45, 0), 0.05, '#b8a030')


@item('barrier')
def _(G, w, h, d, o):
    G.side2d('concrete', [(-d / 2, 0), (d / 2, 0), (d / 2, .1), (.1, .35), (.08, h), (-.08, h), (-.1, .35), (-d / 2, .1)], -w / 2, w / 2)
    for i in range(int(w / 0.5)):
        for s in (-1, 1): G.box('paint', -w / 2 + 0.25 + i * 0.5, h - 0.25, s * 0.09, 0.25, 0.15, 0.02, '#d8a020')


@item('gate')
def _(G, w, h, d, o):
    gap = o.get('gap', 2); seg = (w - gap) / 2
    for s in (-1, 1):
        x0 = s * gap / 2
        G.box('iron', x0, 0, 0, 0.1, h + 0.2, 0.1)
        for y in (0.1, h / 2, h - 0.1): G.box('iron', x0 + s * seg / 2, y, 0, seg, 0.05, 0.05)
        for i in range(int(seg / 0.14)):
            x = x0 + s * (0.1 + i * 0.14); G.rod('iron', (x, 0.05, 0), (x, h + 0.1, 0), 0.012, n=4)
    with G.at(gap / 2, 0, 0, ry=-1.9):
        for y in (0.1, h - 0.3): G.box('iron', 0.6, y, 0, 1.2, 0.05, 0.05)
        for i in range(8): G.rod('iron', (0.08 + i * 0.15, 0.05, 0), (0.08 + i * 0.15, h - 0.2, 0), 0.012, n=4)


# ---------------------------------------------------------------- TV shop
TVC = ['#2a2a2a', '#3a3632', '#5a4632', '#8a8478', '#6a2a20', '#b8b0a0', '#4a4a50']


def radio(G, x, y, z):
    w = G.r(.3, .5); G.box('wood_mid' if G.r() < .5 else 'satin', x, y, z, w, 0.24, 0.2, None, bev=0.02); G.box('cloth', x - w * .15, y + 0.04, z + 0.1, w * .5, 0.16, 0.01, '#a89870'); G.box('beige', x + w * .28, y + 0.1, z + 0.1, w * .25, 0.08, 0.012)


@item('tvshelf')
def _(G, w, h, d, o):
    n = max(1, round(w / 1.4))
    for i in range(n + 1):
        for s in (-1, 1): G.box('iron', -w / 2 + w * i / n, 0, s * (d / 2 - .02), 0.04, h, 0.04)
    for j in range(4):
        y = 0.1 + j * 0.72; G.box('planks', 0, y, 0, w, 0.04, d)
        x = -w / 2 + 0.06
        while x < w / 2 - 0.4:
            tw = G.r(0.42, 0.68)
            if x + tw > w / 2: break
            r = G.r()
            if r < 0.15: radio(G, x + 0.25, y + 0.04, 0.05); radio(G, x + 0.25, y + 0.28, 0.0); x += 0.55; continue
            if r < 0.22: G.box('card', x + 0.22, y + 0.04, 0, 0.42, 0.4, 0.45); x += 0.48; continue
            th = min(0.62, tw * G.r(.75, .9)); c = G.pick(TVC)
            crt(G, x + tw / 2, y + 0.04, G.r(-.03, .05), tw, th, 0.5, c, 'satin', 'screen' if G.r() < 0.04 else 'glassd', G.r(-.08, .08), simple=j == 3 or G.r() < 0.4)
            x += tw + G.r(0.03, 0.12)


@item('tvstack')
def _(G, w, h, d, o):
    y = 0; k = 0
    while y < h - 0.3:
        tw = w * (0.8 - k * 0.1); th = tw * 0.75
        if y + th > h + 0.2: break
        crt(G, G.r(-.05, .05), y, 0, tw, th, d * .85, G.pick(TVC), ry=G.r(-.15, .15)); y += th; k += 1


@item('tvpyramid')
def _(G, w, h, d, o):
    G.box('satin', 0, 0, 0, w, 0.9, d, '#b8b4a4', bev=0.02)
    for i in range(6): cabdoor(G, -w / 2 + (i + .5) * w / 6, 0.08, d / 2, w / 6, 0.75, '#a8a494', handle='c')
    y = 0.9
    for row, n in enumerate((6, 5, 4, 2, 1)):
        tw = 0.72 - row * 0.06; th = tw * 0.74
        for i in range(n): crt(G, (i - (n - 1) / 2) * (tw + 0.02), y, G.r(-.05, .05), tw, th, 0.6, G.pick(TVC), 'satin', 'screen' if (i + row * 3) % 7 == 1 else 'glassd', G.r(-.06, .06))
        y += th


@item('shopcounter')
def _(G, w, h, d, o):
    G.box('wood_dark', 0, 0, 0, w, h - 0.05, d - 0.06, bev=0.01); G.box('satin', 0, h - 0.05, 0, w + 0.08, 0.05, d + 0.06, '#8a8474', bev=0.015)
    for i in range(5): cabdoor(G, -w / 2 + (i + .5) * w / 5, 0.12, d / 2 - 0.03, w / 5, h - 0.25, None, 'wood_mid', 'n')
    G.box('satin', 1.2, h, -0.1, 0.4, 0.25, 0.4, '#6a6458', bev=0.03); G.box('blackp', 1.2, h + 0.25, -0.2, 0.25, 0.1, 0.1)
    radio(G, -1.3, h, -0.1)
    for i in range(5):
        with G.at(G.r(-1, 1), h + 0.002 + i * .002, G.r(-.2, .2), ry=G.r(0, 3)): G.flat('paper', -.1, -.14, .1, .14, 0)


@item('boxes')
def _(G, w, h, d, o):
    for i, (x, y, z, s) in enumerate([(-.28, 0, 0, .55), (.3, 0, .05, .5), (-.2, .55, 0, .4)]):
        with G.at(x, y, z, ry=G.r(-.2, .2)): G.box('card', 0, 0, 0, s, s * .95 if i < 2 else .3, s, bev=0.01); G.box('paper', 0, (s * .95 if i < 2 else .3), 0, 0.06, 0.003, s)
