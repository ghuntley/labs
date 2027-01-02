# Architecture kit. Fronts face -Y.
from reg import *

WIN = M('glass', '#1c2430')
TRIM = M('plaster', '#f0ece4')


def window(m, x, y, z, w=1.1, h=1.7, lit=False, frame=TRIM, arch=False, shutters=None, cross=True):
    g = glow('#c88a48') if lit else WIN
    if arch:
        m.wall(g, [(-w / 2, 0), (w / 2, 0)] + [(math.cos(a) * w / 2, h - w / 2 + math.sin(a) * w / 2) for a in [i * math.pi / 6 for i in range(7)]], .1, x, y - .02, z)
        m.arch(frame, x, y - .05, z, w, h - w / 2, .14, .2, 6)
    else:
        m.box(g, x, y - .02, z, w, .1, h)
        for s in (-1, 1): m.box(frame, x + s * (w / 2 + .06), y - .06, z, .12, .2, h)
        m.box(frame, x, y - .08, z + h, w + .4, .26, .16)
    m.box(frame, x, y - .12, z - .12, w + .4, .34, .12)
    if cross:
        m.box(frame, x, y - .08, z, .05, .06, h); m.box(frame, x, y - .08, z + h * .55, w, .06, .05)
    if shutters:
        for s in (-1, 1): m.box(shutters, x + s * (w * .75 + .14), y - .06, z, w * .5, .06, h)


def door(m, x, y, w=1.4, h=2.5, mat=WOOD, frame=TRIM, arch=False):
    m.box(mat, x, y - .03, 0, w, .12, h)
    if arch: m.arch(frame, x, y - .1, 0, w, h - w / 2 + .3, .25, .3, 8)
    else:
        for s in (-1, 1): m.box(frame, x + s * (w / 2 + .1), y - .1, 0, .2, .3, h)
        m.box(frame, x, y - .12, h, w + .6, .36, .25)
    m.box(STONE, x, y - .4, -.2, w + .8, .8, .35)


def block(m, wall, w, d, floors, fh=3.4, bays=3, r=None, lit=.25, frame=TRIM, arch=False, shutters=None, sides=True, cornice=True, entry=True, dmat=WOOD):
    r = r or random.Random(int(w * 10 + floors)); H = floors * fh
    m.box(wall, 0, 0, -1, w, d, H + 1)
    if cornice:
        m.box(frame, 0, 0, H - .1, w + .5, d + .5, .4, .05); m.box(frame, 0, 0, -.5, w + .2, d + .2, 1.1)
        for f in range(1, floors): m.box(frame, 0, 0, f * fh - .1, w + .16, d + .16, .18)
    faces = [(0, w, d)] + ([(90, d, w), (180, w, d), (270, d, w)] if sides else [])
    for k, (a, fw, fd) in enumerate(faces):
        nb = max(1, round(bays * fw / w))
        with m.at(rz=a):
            for f in range(floors):
                for i in range(nb):
                    x = (i - (nb - 1) / 2) * fw / nb
                    if f == 0 and k == 0 and entry and i == nb // 2: door(m, x, -fd / 2, mat=dmat, frame=frame, arch=arch); continue
                    if k and f == 0 and r.random() < .5: continue
                    window(m, x, -fd / 2, f * fh + 1.0, 1.1, 1.8 if fh > 3.2 else 1.5, r.random() < lit, frame, arch, shutters if k == 0 else None, k == 0)
    return H


@model()
def house1(m):
    """Keats townhouse."""
    H = block(m, M('plaster', '#e8dcc4'), 9, 8, 3, arch=False, shutters=M('planks', '#5a7a8a'), frame=M('blocks', '#e0d8c8'))
    m.gable(M('roof'), 0, 0, H + .3, 8, 9, 2.6, .5, .2, M('plaster', '#e8dcc4'), rz=90)
    m.box(BRICK, 2.5, 1.5, H, .9, .9, 3.4)
    m.box(STONE, 0, -4.6, 3.3, 4, 1.3, .2)
    for i in range(11): m.box(IRONM, -2 + i * .4, -5.2, 3.5, .04, .04, 1)
    m.box(IRONM, 0, -5.2, 4.5, 4.1, .06, .06)


@model()
def house2(m):
    H = block(m, M('blocks', '#e4d8c0'), 12, 9, 2, 4, 4, arch=True, frame=M('marble', '#e8e0d0'))
    m.box(M('roof', '#c0b0a0'), 0, 0, H + .3, 12.4, 9.4, 2.4, top=(.6, .1))
    for i in range(5): m.box(M('marble', '#e8e0d0'), -6 + i * 3, -4.6, 0, .5, .4, H)


@model()
def house3(m):
    """Roman ochre palazzo."""
    H = block(m, M('adobe', '#f0c890'), 11, 10, 4, 3.5, 4, shutters=M('planks', '#6a7a50'), frame=M('marble', '#e0d4c0'), lit=.1)
    m.box(M('roof'), 0, 0, H + .3, 11.8, 10.8, 2, top=(.7, .3))
    m.box(M('marble', '#e0d4c0'), 0, 0, H - .5, 11.6, 10.6, .5)


@model()
def house4(m):
    """Narrow Jacktown tenement."""
    r = random.Random(4)
    H = block(m, M('adobe', '#b8a898'), 6, 8, 4, 3, 2, frame=M('planks', '#706050'), lit=.4)
    m.gable(M('slate'), 0, 0, H + .3, 6, 8, 3, .3, .2, M('adobe', '#b8a898'))
    for f in (1, 2, 3):
        m.box(PLANK, 0, -4.5, f * 3, 5, 1, .15); m.box(IRONM, 0, -5, f * 3 + 1, 5, .05, .05)
        for i in range(6): m.box(IRONM, -2.5 + i, -5, f * 3, .05, .05, 1)


@model()
def farmhouse(m):
    W = M('planks', '#f4f0e8', .6); F = M('plaster')
    H = block(m, W, 10, 8, 2, 3.1, 3, frame=F, shutters=plain('#2a3a30'), cornice=False, dmat=plain('#6a2020'))
    m.gable(M('slate'), 0, 0, H, 8, 10, 3.2, .5, .2, W, rz=90)
    m.box(DECK, 0, -5.3, -.3, 10, 2.6, .7); m.box(M('slate'), 0, -5.3, 3.2, 10.4, 3, .15, rx=8)
    for i in range(5): m.box(F, -4.8 + i * 2.4, -6.4, .4, .18, .18, 2.7)
    m.box(F, -2.9, -6.4, 1.3, 3.8, .08, .08); m.box(F, 2.9, -6.4, 1.3, 3.8, .08, .08)
    m.box(BRICK, -3, 1, H, 1, 1, 4)


@model()
def college(m):
    """Georgian brick hall."""
    H = block(m, BRICK, 26, 12, 3, 3.8, 9, lit=.15)
    m.box(M('slate'), 0, 0, H + .3, 26.4, 12.4, 3.5, top=(.75, .2))
    for i in range(6): column(m, -5 + i * 2, -8.5, .8, 7, .4, TRIM, False)
    m.box(STONE, 0, -7.5, -.5, 12, 3.4, 1.3); m.stairs(STONE, 0, -10.6, 0, 8, 4, .2, .35)
    m.box(TRIM, 0, -7.6, 7.8, 12, 3.4, .8); m.gable(M('slate'), 0, -7.6, 8.6, 12, 3.4, 2.6, .3, .2, TRIM)
    m.box(TRIM, 0, 0, H + 2, 3.4, 3.4, 5); m.cyl(TRIM, 0, 0, H + 7, 1.5, 3, n=8); m.lathe(metal('#6a9a88'), [(1.7, 0), (1.5, 1), (.8, 2), (.05, 4)], 0, 0, H + 10, 12)


@model()
def adobe(m):
    A = M('adobe', '#f0d0b0')
    m.box(A, 0, 0, -.5, 8, 7, 4, .3, seg=2); m.box(A, 2, 1, 3.4, 4, 4.5, 2.8, .3, seg=2)
    m.lathe(A, [(2.6, 0), (2.4, 1), (1.6, 2), (0, 2.5)], -1.6, 0, 3.4, 16)
    m.wall(WOOD, [(-.7, 0), (.7, 0), (.7, 1.8), (0, 2.5), (-.7, 1.8)], .2, -1.5, -3.5, 0)
    for x in (1.5, 3): m.box(glow('#a06830'), x, -3.5, 1.4, .7, .1, .9)
    m.box(WIN, 2, -1.26, 4.4, .8, .1, .9)
    for i in range(7): m.rod(WOOD, (-3.5 + i * 1.15, -3.3, 3.1), (-3.5 + i * 1.15, -4, 3.1), .08, n=5)
    m.box(A, 0, -5.5, -.3, 9, .4, 1.2, .1)


@model()
def whitehouse(m):
    """Firstsite's whitewashed terraces."""
    W = M('plaster', '#ffffff'); B = plain('#2a5a9a')
    m.box(W, 0, 0, -2, 7, 6, 5.4, .15); m.box(W, -1.5, 1, 3.4, 4, 4, 3, .15)
    m.lathe(gloss('#2a5aa0'), [(1.8, 0), (1.7, .7), (1.1, 1.4), (0, 1.8)], -1.5, 1, 6.4, 16)
    m.box(B, 1.5, -3.02, 0, 1.1, .1, 2.2); m.box(B, -1.8, -3.02, 1.2, 1, .1, 1.1); m.box(WIN, -1.5, -1.02, 4.4, 1, .1, 1.2)
    m.box(W, 2, 0, 3.4, 3, 6, .1); 
    for i in range(4): m.box(WOOD, .8 + i * .9, 0, 5.8, .1, 5, .12)
    for y in (-2.6, 2.6): m.box(WOOD, 3.3, y, 3.4, .14, .14, 2.4)


@model()
def stilt(m):
    """Port Romance weirwood shack on scaffolds."""
    W = M('planks', '#e0c070'); r = random.Random(2)
    for x in (-3, 0, 3):
        for y in (-2.5, 2.5): m.cyl(PLANK, x, y, -6, .18, 6.2, n=6)
    for y in (-2.5, 2.5): m.beam(PLANK, (-3, y, -4), (3, y, -.3), .15); m.beam(PLANK, (3, y, -4), (-3, y, -.3), .15)
    m.box(DECK, 0, -.5, 0, 7.4, 7, .25)
    with m.at(0, .5, .25):
        H = block(m, W, 6, 5, 1 + 1, 2.8, 2, frame=M('planks', '#806040'), cornice=False, lit=.5)
        m.gable(M('iron', '#b0a090'), 0, 0, H, 5, 6, 1.6, .5, .1, W, rz=90)


@model()
def shack(m):
    r = random.Random(5)
    m.box(M('iron', '#a09888'), 0, 0, -.2, 4, 3.4, 2.8); m.box(M('rust'), 0, 0, 2.6, 4.6, 4, .1, rx=7)
    m.box(M('cloth', '#6a7a8a'), -.8, -1.72, 0, 1.1, .06, 2); m.box(glow('#906030'), 1, -1.72, 1.2, .7, .06, .5)
    m.box(PLANK, 2.6, .3, -.2, 1.4, 2.4, 2)


@model()
def tent(m):
    C = M('cloth', '#a8a088')
    m.wall(C, [(-2, 0), (2, 0), (2, 1), (0, 2.6), (-2, 1)], 5)
    m.wall(BLACK, [(-.6, 0), (.6, 0), (0, 1.9)], .05, 0, -2.52, 0)
    for y in (-2.6, 2.6): m.rod(WOOD, (0, y, 0), (0, y, 2.8), .04, n=4)


@model()
def hut(m):
    """Bikura hut of stone, fronds and turf."""
    m.lathe(M('old', '#a09888'), [(2.6, -.5), (2.5, 1.2), (2.3, 1.6)], n=14, jit=.06)
    m.lathe(M('thatch', '#a89870'), [(3.1, 1.3), (2.4, 2.2), (1.2, 3.2), (.1, 3.8)], n=14, jit=.08)
    m.wall(BLACK, [(-.5, -.2), (.5, -.2), (.45, 1.1), (0, 1.4), (-.45, 1.1)], .4, 0, -2.45, 0)


@model()
def pagoda(m):
    R = M('wood', '#c04030'); T = M('slate', '#506058')
    z = 0
    for i, w in enumerate((10, 7.5, 5)):
        m.box(M('plaster', '#e8dcc0'), 0, 0, z, w, w, 3.6)
        for sx in (-1, 1):
            for sy in (-1, 1): m.cyl(R, sx * w / 2, sy * w / 2, z, .25, 3.6, n=8)
        for k in range(4):
            with m.at(rz=k * 90):
                for j in (-1, 0, 1): m.box(glow('#c07030'), j * w * .28, -w / 2 - .02, z + 1, w * .16, .1, 1.6)
        z += 3.6
        m.box(T, 0, 0, z - .2, w + 4, w + 4, .3); m.box(T, 0, 0, z + .1, w + 4, w + 4, 1.8, top=.62)
        for sx in (-1, 1):
            for sy in (-1, 1): m.spike(T, (sx * (w / 2 + 1.5), sy * (w / 2 + 1.5), z), (sx * (w / 2 + 3), sy * (w / 2 + 3), z + 1), .4, 4)
        z += 1.6
    m.spike(GOLD, (0, 0, z), (0, 0, z + 4), .3, 6)


def tower(m, seed, w, H, style):
    r = random.Random(seed); body = M('concrete', '#8a8c94', 2) if style != 1 else M('metal', '#707888', 3)
    m.box(body, 0, 0, -2, w, w, H + 2, .5)
    m.box(M('glass', '#283040'), 0, 0, 4, w + .3, w * .86, H - 8); m.box(M('glass', '#283040'), 0, 0, 4, w * .86, w + .3, H - 8)
    neon = r.choice(['#ff3080', '#30c0ff', '#ffb030', '#60ff90'])
    for f in range(int((H - 10) / 4)):
        z = 6 + f * 4
        if style == 0: m.box(body, 0, 0, z - 1.2, w + .8, w + .8, .5)
        for k in range(4):
            if r.random() < .55:
                with m.at(rz=k * 90):
                    L = r.uniform(.2, .7) * w; m.box(glow(r.choice(['#806040', '#506880', '#807060'])), r.uniform(-.1, .1) * w, -w / 2 - .17, z, L, .05, 1.6)
    for i in range(-2, 3):
        for k in range(4):
            with m.at(rz=k * 90): m.box(body, i * w * .17, -w / 2 - .3, 4, .5, .6, H - 8)
    m.box(body, 0, 0, H, w * .6, w * .6, 8, .3); m.cyl(STEEL, 0, 0, H + 8, .4, 20, .1, 6); m.ball(RED, 0, 0, H + 28, .8, sub=1)
    m.box(glow(neon), 0, -w / 2 - .7, 12, w * .5, .2, 3); m.box(glow(neon), w / 2 - 1, -w / 2 - 1.2, 20, .4, 1.5, 18)


@model(.5)
def tower1(m): tower(m, 1, 24, 110, 0)
@model(.5)
def tower2(m): tower(m, 2, 18, 160, 1)
@model(.5)
def tower3(m): tower(m, 3, 30, 70, 2)


@model(.5)
def hive(m):
    """Lusus industrial hive face."""
    r = random.Random(8); K = M('metal', '#60646c', 3)
    m.box(M('concrete', '#606068', 3), 0, 10, -10, 60, 20, 130)
    for i in range(40):
        x, z = r.uniform(-26, 26), r.uniform(0, 110); w, h, d = r.uniform(4, 12), r.uniform(3, 10), r.uniform(2, 8)
        m.box(r.choice([K, RUST, M('concrete', '#707078', 2)]), x, -d / 2, z, w, d, h)
        m.box(glow(r.choice(['#a07040', '#4080a0', '#a03050', '#806040'])), x, -d - .05, z + h * .4, w * .7, .1, .8)
    for i in range(6): m.cyl(RUST, -25 + i * 10, -1.5, -10, .8, 130, n=8)
    for i in range(5): m.box(K, 0, -5, 15 + i * 22, 60, 3, .6); m.box(glow('#704018'), 0, -6.5, 16 + i * 22, 60, .1, .15)


def column(m, x, y, z, h, r=.5, mat=MARBLE, flutes=True):
    m.box(mat, x, y, z, r * 2.8, r * 2.8, r * .6, r * .08)
    if flutes:
        n = 32; rings = []
        for t, k in ((0, 1), (.5, .97), (1, .84)):
            rings.append([(x + math.cos(a) * r * k * (1 if i % 2 else .9), y + math.sin(a) * r * k * (1 if i % 2 else .9), z + r * .6 + t * (h - r * 1.6)) for i, a in [(i, i * 2 * math.pi / n) for i in range(n)]])
        m.loft(mat, rings, sharp=80)
    else: m.cyl(mat, x, y, z + r * .6, r, h - r * 1.6, r * .85, 12)
    m.lathe(mat, [(r * .85, 0), (r * 1.3, r * .5), (r * 1.4, r * .6)], x, y, z + h - r, 12)
    m.box(mat, x, y, z + h - r * .4, r * 3, r * 3, r * .4)


@model()
def pillar(m): column(m, 0, 0, 0, 8, .55)
@model()
def pillar2(m):
    """Broken column."""
    m.box(MARBLE, 0, 0, 0, 1.6, 1.6, .35, .05); m.lathe(M('marble', '#d8d0c0'), [(.55, .3), (.54, 2), (.52, 3.2), (.3, 3.7), (0, 3.5)], n=14, jit=.05)
    m.rod(M('marble', '#d8d0c0'), (1.2, -.5, .5), (2.6, .6, .5), .5, n=14)
@model()
def gothicpillar(m):
    S = M('blocks', '#b0a8a0')
    m.cyl(S, 0, 0, 0, 1.3, 1, 1.1, 8); m.cyl(S, 0, 0, 1, .7, 13, n=12)
    for i in range(8): a = i * .785; m.cyl(S, math.cos(a) * .75, math.sin(a) * .75, 1, .22, 13, n=8)
    m.cyl(S, 0, 0, 14, .9, 1.2, 1.5, 8)


@model()
def colonnade(m):
    for i in range(5): column(m, -8 + i * 4, 0, .6, 7, .45)
    m.box(MARBLE, 0, 0, -.4, 19, 3, 1); m.box(MARBLE, 0, 0, 7.6, 18.4, 1.6, 1.2, .05); m.box(MARBLE, 0, 0, 8.8, 19, 2, .4, .05)


@model()
def arcade(m):
    S = M('blocks', '#e0d4c0')
    for i in range(4): m.arch(S, -7.5 + i * 5, 0, 0, 4, 4, 1, 1.2, 10, fill=7.5)
    m.box(S, 0, 0, 7.5, 21, 1.6, .5, .05)


@model()
def dome(m):
    """Broken dome of the City of Poets."""
    S = M('marble', '#e0d4c4', 2)
    m.cyl(S, 0, 0, -1, 16, 2, n=32)
    for i in range(16):
        a = i * 22.5
        if i in (3, 4, 11): m.cyl(S, math.cos(rad(a)) * 14, math.sin(rad(a)) * 14, 1, .8, 3 + i % 3, n=10)
        else: column(m, math.cos(rad(a)) * 14, math.sin(rad(a)) * 14, 1, 10, .7, S, False)
    m.lathe(S, [(13, 11), (15, 11), (15, 13), (13, 13), (13, 11)], n=32, arc=250, a0=110)
    prof = [(14.5 * math.cos(t), 13 + 12 * math.sin(t)) for t in [i * .13 for i in range(10)]]
    inner = [(r_ - .8, z) for r_, z in prof[::-1]]
    m.lathe(S, prof + inner + [prof[0]], n=20, arc=160, a0=120)
    m.lathe(S, prof[:5] + [(r_ - .8, z) for r_, z in prof[4::-1]] + [prof[0]], n=8, arc=60, a0=280)
    for i in range(9):
        a = rad(120 + i * 30)
        if i > 5: m.tube(S, [(math.cos(a) * r_, math.sin(a) * r_, z) for r_, z in prof[:7]], .4, 5)


@model()
def ruinwall(m):
    r = random.Random(3); S = M('old', '#d0c0a8')
    pts = [(-6, -1), (6, -1), (6, 2)] + [(6 - i * 1.2, 2 + 4 * math.sin(i / 10 * 3) * r.uniform(.6, 1.1) + .5) for i in range(1, 10)] + [(-6, 3)]
    m.wall(S, pts, 1)
    m.wall(BLACK, [(-1, 1.5), (1, 1.5), (1, 3.5), (0, 4.5), (-1, 3.5)], 1.04, -1, 0, 0)
    for i in range(8): m.cbox(S, r.uniform(-6, 6), r.uniform(-3, -1), .2, r.uniform(.5, 1.2), .6, .5, b=.05, rz=r.uniform(0, 90), rx=r.uniform(-15, 15))


@model()
def rubble(m):
    r = random.Random(6)
    for i in range(22):
        a = r.uniform(0, 6.28); d = r.uniform(0, 3.5); s = r.uniform(.3, 1.3)
        m.cbox(M('concrete', '#706860') if i % 3 else M('old', '#605850'), math.cos(a) * d, math.sin(a) * d, max(.1, 1.4 - d * .4) * r.random(), s * 1.4, s, s * .7, b=.05, rz=r.uniform(0, 180), rx=r.uniform(-40, 40), ry=r.uniform(-40, 40))
    for i in range(4): m.beam(RUST, (r.uniform(-1, 1), r.uniform(-1, 1), 0), (r.uniform(-3, 3), r.uniform(-3, 3), r.uniform(2, 4)), .2)


@model()
def temple(m):
    """Classical temple front."""
    S = M('marble', '#e8e0d0', 1.5)
    for i in range(3): m.box(S, 0, 0, -.6 + i * .5, 20 - i, 30 - i, 1.1 if i == 0 else .5)
    for i in range(6): column(m, -7.5 + i * 3, -12.5, 1.5, 9, .6, S)
    for i in range(1, 8):
        for s in (-1, 1): column(m, s * 7.5, -12.5 + i * 3.5, 1.5, 9, .6, S, False)
    m.box(M('blocks', '#e0d8c8'), 0, 2, 1.5, 11, 20, 9); m.box(BLACK, 0, -8.02, 1.5, 3, .1, 6)
    m.box(S, 0, 0, 10.5, 17, 27.5, 1.4, .05); m.gable(M('roof', '#d0c0b0'), 0, 0, 11.9, 17, 27.5, 3.6, .4, .3, S)


@model()
def cathedral(m):
    """The ruined cathedral on the Hoolie, one west tower unfinished."""
    S = M('old', '#a8a098', 1.5)
    m.box(S, 0, 10, -1, 16, 40, 19); m.gable(M('slate', '#808080'), 0, 14, 18, 16, 30, 9, .5, .4, S)
    m.wall(S, [(-8, -1), (8, -1), (8, 18), (0, 27), (-8, 18)], 2, 0, -10, 0)
    m.box(S, -11, -9, -1, 7, 7, 34, .2); m.cyl(S, -11, -9, 33, 4.5, 14, .1, 8)
    m.wall(S, [(-3.5, -1), (3.5, -1), (3.5, 20), (1, 23), (-1, 19), (-3.5, 25)], 7, 11, -9, 0)
    m.arch(S, 0, -11.3, 0, 5, 6, 1, 1.5, 10, pointed=.7); m.wall(BLACK, [(-2.5, 0), (2.5, 0), (2.5, 6), (0, 10), (-2.5, 6)], .3, 0, -11.05, 0)
    m.cyl(BLACK, 0, -10.9, 16, 3.4, .3, n=20, rx=90); m.torus(S, 0, -11.2, 16, 3.5, .4, 24, 6, rx=90)
    for k in range(8): a = k * .785; m.beam(S, (0, -11.25, 16), (math.cos(a) * 3.4, -11.25, 16 + math.sin(a) * 3.4), .2)
    for i in range(6):
        for s in (-1, 1):
            m.box(S, s * 9, -3 + i * 6, -1, 2.5, 1.6, 15, top=(.4, 1)); m.wall(BLACK, [(-1, 0), (1, 0), (1, 6), (0, 8), (-1, 6)], .2, s * 8.02, i * 6, 7, rz=90)
    for z in (10, 22): m.wall(BLACK, [(-1, 0), (1, 0), (1, 5), (0, 7), (-1, 5)], .2, -11, -12.52, z)


@model(1)
def spiretemple(m):
    """Shrike Temple: part cathedral, part Bosch nightmare."""
    D = M('castle', '#5a5058', 2); K = metal('#3a3438'); r = random.Random(2)
    m.cyl(D, 0, 0, -2, 22, 26, 18, 8, smooth=False)
    m.cyl(D, 0, 0, 24, 13, 30, 9, 8, smooth=False); m.cyl(K, 0, 0, 54, 9, 90, .2, 8, smooth=False)
    for i in range(8):
        a = i * .785 + .39; d = V((math.cos(a), math.sin(a), 0))
        m.tube(D, curve([d * 34, d * 30 + V((0, 0, 25)), d * 20 + V((0, 0, 40)), d * 10 + V((0, 0, 48))], 4), taper(13, 3, 1.2), 6)
        m.tube(K, curve([d * 12 + V((0, 0, 50)), d * 20 + V((0, 0, 62)), d * 14 + V((0, 0, 80)), d * 6 + V((0, 0, 95))], 4), taper(13, 1.6, .2), 5)
        b = a + .39; e = V((math.cos(b), math.sin(b), 0))
        m.wall(glow('#c01810'), [(-1.5, 0), (1.5, 0), (1.5, 10), (0, 14), (-1.5, 10)], 1, e.x * 19, e.y * 19, 6, rz=math.degrees(b) + 90, rx=-8)
    for i in range(12): z = 60 + i * 6; rr = 9 * (1 - (z - 54) / 90); a = i * 2.4; m.spike(K, (math.cos(a) * rr, math.sin(a) * rr, z), (math.cos(a) * (rr + 8), math.sin(a) * (rr + 8), z + 8), 1, 4)


@model()
def mosque(m):
    S = M('blocks', '#e8d8b8', 1.5); T = M('tiles', '#60a0c0')
    m.box(S, 0, 0, -1, 40, 30, 13); m.cyl(T, 0, 0, 12, 11, 6, n=32)
    m.lathe(gloss('#2a7a9a'), [(11.5, 18), (12, 22), (10, 28), (6, 32), (2, 35), (.1, 38)], n=32)
    m.box(T, 0, -16, -1, 16, 4, 24); m.arch(GOLD, 0, -18.2, 0, 9, 10, 1, 1, 12, pointed=.6)
    m.wall(BLACK, [(-4.5, 0), (4.5, 0), (4.5, 10), (0, 17), (-4.5, 10)], .3, 0, -18.05, 0)
    for s in (-1, 1):
        m.cyl(S, s * 22, -15, -1, 2.6, 42, 2, 16); m.cyl(T, s * 22, -15, 32, 3.4, 2, n=16); m.lathe(gloss('#2a7a9a'), [(2.4, 41), (2.6, 43), (1.2, 46), (.05, 50)], s * 22, -15, 0, 16)
        for i in range(3): m.wall(BLACK, [(-1.5, 0), (1.5, 0), (1.5, 5), (0, 7), (-1.5, 5)], .3, s * (11 + i * 3.6), -15.05, 3)


@model()
def chapel(m):
    S = M('old', '#b0a898', .7)
    m.box(S, 0, 0, -.5, 5, 8, 4.5); m.gable(M('thatch', '#908060'), 0, 0, 4, 5, 8, 2.8, .4, .3, S)
    m.wall(glow('#704018'), [(-.8, 0), (.8, 0), (.8, 2), (0, 2.8), (-.8, 2)], .1, 0, -4.02, 0)
    m.box(WOOD, 0, -4, 6.6, .2, .2, 2); m.box(WOOD, 0, -4, 7.8, 1.1, .2, .2)
    for s in (-1, 1):
        for y in (-2, 0, 2): m.box(glow('#704018'), s * 2.52, y, 1.5, .1, .6, 1.4)


@model()
def tomb(m):
    """Siri's white tomb."""
    W = M('marble', '#ffffff')
    m.box(W, 0, 0, -1, 10, 12, 1.4)
    for i in (1, 2): m.box(W, 0, 0, i * .4, 10 - i, 12 - i, .4)
    m.box(W, 0, 1, 1.2, 6, 7, 4.5, .05)
    for i in range(4): column(m, -2.7 + i * 1.8, -4, 1.2, 4.5, .28, W)
    m.box(W, 0, 0, 5.7, 7, 10, .7, .05); m.gable(W, 0, 0, 6.4, 7, 10, 1.6, .2, .2, W)
    m.box(BLACK, 0, -2.52, 1.2, 1.6, .1, 3)


@model()
def manor(m):
    """Old Earth estate with a jade tower."""
    H = block(m, M('marble', '#f0e8dc', 1.5), 30, 14, 2, 5, 9, arch=True, lit=.3)
    m.box(M('slate', '#708880'), 0, 0, H + .3, 30, 14, 4, top=(.8, .3))
    m.cyl(gloss('#2a6a50'), 17, 0, -1, 4, 26, 3, 12); m.lathe(GOLD, [(3.4, 25), (3, 27), (1.5, 30), (.05, 35)], 17, 0, 0, 16)
    for k in range(5): m.torus(GOLD, 17, 0, 4 + k * 5, 3.9 - k * .2, .15, 24, 4)
    m.lathe(M('glass', '#8098a0'), [(7, 0), (7, 4), (6, 7), (3.5, 9.5), (0, 10.5)], -21, 0, 0, 16, smooth=False)
    for k in range(16):
        a = k * math.pi / 8; m.tube(TRIM, [(-21 + math.cos(a) * r_, math.sin(a) * r_, z) for r_, z in ((7, 0), (7, 4), (6, 7), (3.5, 9.5), (0, 10.5))], .08, 4)


@model()
def fountain(m):
    S = M('marble', '#d8d0c4')
    m.lathe(S, [(0, .1), (4, .1), (4.2, 0), (4.4, .8), (4, .9), (3.8, .3), (0, .3)], n=32)
    m.lathe(S, [(.8, .3), (.5, 1.5), (1.8, 2.2), (1.9, 2.5), (.4, 2.4), (.3, 3.4), (.9, 3.8), (0, 3.9)], n=20)
    m.cyl(M('glass', '#203038'), 0, 0, .55, 3.9, .05, n=32)


@model()
def statue(m):
    """Bronze figure wrestling serpents."""
    m.box(MARBLE, 0, 0, 0, 2.4, 1.6, 1.6, .08); m.box(MARBLE, 0, 0, 1.6, 2.7, 1.9, .25, .05)
    B = metal('#6a5030')
    with m.at(z=1.85):
        m.loft(B, [(.85, .17, .12, 0), (1.1, .16, .11, 0), (1.45, .22, .14, 0), (1.68, .26, .13, 0), (1.78, .1, .08, 0), (1.9, .07, .07, 0)], 12, axis='z')
        m.ball(B, .03, 0, 2.02, .13, (1, 1.1, 1.25), 3)
        for s in (-1, 1):
            m.tube(B, curve([(s * .12, 0, 1), (s * .35, -.1, .5), (s * .45, 0, 0)], 3), taper(7, .12, .07), 8)
            m.tube(B, curve([(s * .25, 0, 1.65), (s * .6, 0, 1.8 + s * .2), (s * .8, -.1, 2.2 + s * .3)], 3), taper(7, .08, .05), 8)
        pts = [(.7 * math.cos(t * .5), .35 * math.sin(t * .5), .1 + t * .1) for t in range(24)]
        m.tube(B, curve(pts, 2), .06, 6)


@model()
def obelisk2(m):
    m.box(STONE, 0, 0, 0, 3, 3, 2, .1); m.box(M('pale', '#c0a090'), 0, 0, 2, 1.8, 1.8, 14, top=.6); m.box(GOLD, 0, 0, 16, 1.08, 1.08, 1.4, top=.02)


@model()
def steps(m):
    """The Spanish Steps."""
    S = M('marble', '#e0d4c0', 1.5)
    for i in range(30):
        w = 24 - 8 * math.sin(i / 30 * math.pi); m.box(S, 0, (i * .6 + 24) / 2, -.5, w, 24 - i * .6, i * .3 + .8)
    for s in (-1, 1): m.beam(S, (s * 12.5, 0, .5), (s * 12.5, 18, 9.5), 1, 1.4)
    m.box(M('plaster', '#f0e0c8'), 0, 30, 0, 20, 10, 24)
    for s in (-1, 1): m.box(M('plaster', '#f0e0c8'), s * 8, 27, 24, 5, 5, 10); m.lathe(M('slate'), [(3, 34), (2.5, 36), (0, 39)], s * 8, 27, 0, 8)
    m.wall(M('plaster', '#f0e0c8'), [(-5, 24), (5, 24), (0, 28)], 10, 0, 30, 0)


@model()
def pier(m):
    m.box(DECK, 0, 0, -.25, 4, 16, .25)
    for i in range(5):
        for s in (-1, 1): m.cyl(PLANK, s * 2, -8 + i * 4, -5, .18, 5.8, n=7)


@model()
def landingpad(m):
    m.cyl(M('floor', '#909090'), 0, 0, -1, 22, 1.3, 21, 40); m.torus(plain('#c09020'), 0, 0, .3, 17, .25, 48, 4)
    for i in range(12):
        a = i * math.pi / 6; m.cyl(DARK, math.cos(a) * 20.5, math.sin(a) * 20.5, .3, .3, .5, n=6); m.ball(RED if i % 2 else BLUE, math.cos(a) * 20.5, math.sin(a) * 20.5, .9, .25, sub=1)


@model()
def hangar(m):
    K = M('iron', '#9098a0', 2)
    m.loft(K, [[(math.cos(a) * 15, y, math.sin(a) * 12 - .5) for a in [i * math.pi / 12 for i in range(13)]] for y in (-15, 15)], cap=True)
    m.box(BLACK, 0, -15.05, 0, 16, .2, 8); m.box(WARM, 0, -15.2, 8.3, 16, .2, .3)
    for i in range(6): m.tube(HULL, [(math.cos(a) * 15.2, -15 + i * 6, math.sin(a) * 12.2 - .5) for a in [k * math.pi / 12 for k in range(13)]], .3, 5)


@model()
def bunker(m):
    C = M('concrete', '#8a8880')
    m.box(C, 0, 0, -.5, 8, 6, 3.5, .3, top=.85); m.box(BLACK, 0, -2.75, 1.6, 5, .4, .5); m.box(C, 0, 0, 3, 7.6, 5.6, .5, .2)


@model()
def barrier(m):
    m.side(M('concrete', '#a0a098', .5), [(-.4, 0), (.4, 0), (.15, .5), (.12, 1.1), (-.12, 1.1), (-.15, .5)], 3, b=.03)


@model()
def sandbags(m):
    r = random.Random(1)
    for j in range(4):
        for i in range(6 - (j == 3)):
            m.ball(M('cloth', '#a89878'), -1.6 + i * .64 + (j % 2) * .3, r.uniform(-.03, .03), .14 + j * .25, .4, (1, .6, .38), 2, rz=r.uniform(-6, 6))


@model()
def fence(m):
    for i in range(4): m.box(PLANK, -3 + i * 2, 0, -.2, .14, .14, 1.5)
    for z in (.5, 1.05): m.box(PLANK, 0, 0, z, 6.2, .06, .14)


@model()
def stakes(m):
    r = random.Random(2)
    for i in range(9):
        x = -3 + i * .75; m.tube(M('bark', '#c0a080'), [(x, .6, -.2), (x + r.uniform(-.2, .2), -.6, 1.3), (x, -1, 1.75)], [.07, .06, .005], 5)


@model()
def banner(m):
    m.cyl(WOOD, 0, 0, 0, .05, 5, n=6); m.rod(WOOD, (-.7, 0, 4.7), (.7, 0, 4.7), .03, n=4)
    m.sheet(M('sail', '#ffffff'), lambda u, v: ((u - .5) * 1.3, .1 * math.sin(v * 7 + u * 2), 4.7 - v * 2.4 + (.4 * (1 - abs(u - .5) * 2) * v if v > .9 else 0)), 4, 6, uvr=(0, 0, 1, 2))


@model()
def lamp(m):
    m.lathe(IRONM, [(.2, 0), (.16, .4), (.07, .7), (.05, 3.6), (.12, 3.7)], n=8)
    m.cyl(WARM, 0, 0, 3.7, .14, .45, .22, 6, smooth=False); m.cyl(IRONM, 0, 0, 4.15, .28, .3, .02, 6)
    m.mark('light', 0, 0, 3.9)


@model()
def portal(m):
    """Farcaster portal."""
    m.box(DARK, 0, 0, 0, 5, 1.6, .3, .08)
    for s in (-1, 1): m.box(BRONZE, s * 2, 0, .3, .6, .9, 4.2, .1, top=.8); m.box(CYAN, s * 1.68, 0, .5, .06, .3, 3.8)
    m.box(BRONZE, 0, 0, 4.4, 4.8, 1, .7, .12); m.box(CYAN, 0, 0, 4.36, 3.3, .3, .06)
    m.mark('field', 0, 0, 2.35)


@model()
def gate(m):
    m.arch(M('old'), 0, 0, 0, 5, 4, 1.5, 2, 12, pointed=.5, fill=9.5)
    for s in (-1, 1): m.box(M('old'), s * 4.5, 0, -.5, 2, 2.6, 11.5, .1)


@model()
def bridge(m):
    S = M('old', '#c0b0a0')
    for i in range(3): m.arch(S, -12 + i * 12, 0, -6, 10, 5, 2, 6, 12, fill=12)
    m.box(M('cobble'), 0, 0, 6, 38, 6, .3)
    for s in (-1, 1): m.box(S, 0, s * 2.9, 6.3, 38, .4, 1)


@model()
def oilrig(m):
    for sx in (-1, 1):
        for sy in (-1, 1): m.cyl(RUST, sx * 12, sy * 12, -10, 2, 30, n=10)
    m.box(M('metal', '#807870', 3), 0, 0, 20, 34, 34, 5); m.box(HULL, -6, 5, 25, 14, 12, 8)
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(RUST, (8 + sx * 5, -6 + sy * 5, 25), (8 + sx, -6 + sy, 60), .6)
    for i in range(7): m.box(RUST, 8, -6, 28 + i * 4.5, 9.5 - i * 1.1, 9.5 - i * 1.1, .4)
    m.rod(RUST, (-15, -10, 25), (-30, -20, 45), .6); m.ball(glow('#ff8020'), -30, -20, 47, 2.5, sub=2)


@model()
def wreckage(m):
    """Rusted ribs of the lost dropship."""
    for i in range(9):
        y = -12 + i * 3; a1 = 100 + (i * 37) % 80
        m.tube(RUST, [(math.cos(rad(a)) * 7, y, math.sin(rad(a)) * 7) for a in range(0, a1 + 60, 15)], .35, 6)
    m.box(RUST, 0, 0, -.3, 3, 28, .8)
    m.loft(M('metal', '#706860', 2), [[(math.cos(rad(a)) * 7.2, y, math.sin(rad(a)) * 7.2) for a in range(0, 91, 15)] + [(0, y, 0)] for y in (6, 13)], smooth=False)
