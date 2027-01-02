# Buildings of Karhide and Orgoreyn. Front faces -Y.
from reg import *
import trim


def window(m, x, y, z, w=.8, h=1.5, lit=True, frame=ASHLAR, rz=0, arch=True):
    with m.at(x, y, z, rz):
        pane = WARM if lit is True else (lit or PANE)
        m.box(pane, 0, -.02, 0, w, .06, h)
        for s in (-1, 1): m.box(frame, s * (w / 2 + .1), -.1, -.05, .2, .3, h + .1)
        m.box(frame, 0, -.14, -.2, w + .6, .4, .18, .03)
        if arch: m.arch(frame, 0, -.1, h - .01, w, .01, .2, .3, 6, pointed=.3); m.wall(pane, [(-w / 2, 0), (w / 2, 0), (w * .3, w * .45), (0, w * .62), (-w * .3, w * .45)], .06, 0, -.02, h)
        else: m.box(frame, 0, -.1, h, w + .5, .32, .25)
        e, m.ease = m.ease, False
        m.box(WOOD, 0, -.07, 0, .06, .06, h); m.box(WOOD, 0, -.07, h * .55, w, .06, .06)
        m.ease = e


def door(m, x, y, z, w=1.4, h=2.3, frame=ASHLAR, rz=0, leaf=WOOD):
    with m.at(x, y, z, rz):
        m.box(leaf, 0, -.04, 0, w, .1, h)
        m.wall(leaf, [(-w / 2, 0), (w / 2, 0), (w * .35, w * .4), (0, w * .6), (-w * .35, w * .4)], .1, 0, -.04, h)
        m.arch(frame, 0, -.15, 0, w, h, .3, .45, 8, pointed=.25)
        for k in (.25, .7): m.box(IRONM, 0, -.11, h * k, w * .9, .04, .08)
        m.ball(BRONZE, w * .25, -.14, h * .45, .06, sub=1)


def chimney(m, x, y, z, h=4, mat=CASTLE):
    m.box(mat, x, y, z, 1.1, 1.1, h); m.box(ASHLAR, x, y, z + h, 1.4, 1.4, .3, .05); m.mark(f'chim{len(m.marks)}', x, y, z + h + .4)
    with m.detail(): m.box(ASHLAR, x, y, z + h - .7, 1.25, 1.25, .18)
    trim.pots(m, x, y, z + h + .3, 2)


def house(m, seed, W=8, D=10, H=9, wall=CASTLE, roof=SLATE, pitch=1.3, lit=.5, winter=True, frame=ASHLAR):
    """A deep-founded Karhidish house: steep roof, winter door high on the wall."""
    r = random.Random(seed)
    m.box(wall, 0, 0, -3, W + .5, D + .5, 4.2, top=(W / (W + .5), D / (D + .5)))
    m.box(wall, 0, 0, 1, W, D, H - 1)
    m.box(frame, 0, 0, H - .3, W + .4, D + .4, .35, .05)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(frame, sx * W / 2, sy * D / 2, 0, .6, .6, H)
    rh = W / 2 * pitch
    m.gable(roof, 0, 0, H, W, D, rh, .6, .3, wall)
    m.box(WOOD, 0, 0, H + rh + .1, .3, D + 1.3, .3)
    door(m, -W * .2 if winter else 0, -D / 2, 0, frame=frame)
    if winter:
        door(m, W * .22, -D / 2, 3.4, 1.1, 1.9, frame)
        m.box(TIMBER, W * .22, -D / 2 - .6, 3.25, 1.8, 1.2, .15)
        for s in (-1, 1): m.beam(TIMBER, (W * .22 + s * .7, -D / 2, 2.3), (W * .22 + s * .7, -D / 2 - 1.1, 3.25), .12)
    floors = int((H - 1) // 3.2)
    for f in range(floors):
        z = 1.3 + f * 3.2 + (0 if f == 0 else .6)
        if z + 2 > H: break
        for i in range(max(1, int(W // 3))):
            x = (i - (int(W // 3) - 1) / 2) * 3
            if f == 0 and abs(x - (-W * .2 if winter else 0)) < 1.6: continue
            if winter and f < 2 and abs(x - W * .22) < 1.5: continue
            window(m, x, -D / 2, z, lit=r.random() < lit, frame=frame)
        for s in (-1, 1):
            for i in range(int(D // 4)):
                window(m, s * W / 2, (i - (int(D // 4) - 1) / 2) * 3.6, z, lit=r.random() < lit, frame=frame, rz=s * 90, arch=False)
    window(m, 0, -D / 2, H + .6, .7, 1.2, r.random() < lit, frame)
    chimney(m, W * .25, D * .2, H + rh * .3, rh * .7 + 1.5, wall)
    with m.detail():
        # outline detail
        q = random.Random(seed * 7 + 1)
        trim.quoins(m, frame, W, D, 1.3, min(H - .4, 6.1))
        trim.rafters(m, TIMBER, W, D, H, rh)
        trim.barge(m, M('timber', '#6a5444'), W, D, H, rh)
        for e in (-1, 1): trim.finial(m, 0, e * (D / 2 + .6), H + rh + .3, 1.0 + W * .06)
        if W >= 10: trim.cresting(m, 0, 0, H + rh + .38, D * .8)
        if H > 6: m.box(frame, 0, 0, 4.75 if not winter else 1.15, W + .24, D + .24, .2)
        if H > 8 and q.random() < .7: trim.sign(m, -W / 2 + .9 if winter else W / 2 - .9, -D / 2, 3.6, q.choice(['#7a2a24', '#2e4a6a', '#8a6a24', '#3a5a3a']))
        if winter:  # a rail round the winter landing
            for s in (-1, 1):
                m.box(TIMBER, W * .22 + s * .85, -D / 2 - 1.15, 3.4, .08, .08, .9); m.box(TIMBER, W * .22 + s * .85, -D / 2 - .6, 4.25, .07, 1.15, .07)
    # dormer
    if D > 8:
        with m.at(W * .28, -D * .15, H + rh * .35, 90):
            m.box(wall, 0, 0, -.5, 1.8, 2, 2.2); window(m, 0, -1, 0, .7, 1.1, r.random() < lit, frame, arch=False); m.gable(roof, 0, 0, 1.7, 1.8, 2, 1.2, .2, .15, wall)


@model()
def house1(m): house(m, 1)
@model()
def house2(m): house(m, 2, 10, 12, 12, M('castle', '#c8b8b0'), pitch=1.2)
@model()
def house3(m): house(m, 3, 7, 9, 7, RUBBLE, pitch=1.4, lit=.6)
@model()
def house4(m): house(m, 4, 12, 14, 14, M('ashlar', '#b0a8a0'), pitch=1.1, lit=.4)
@model()
def cottage(m): house(m, 5, 6, 8, 3.6, RUBBLE, M('slate', '#7a7068'), 1.5, .8, False, RUBBLE)
@model()
def cottage2(m): house(m, 6, 7, 11, 4.5, M('rubble', '#b8b0a8'), SLATE, 1.4, .7, True, CASTLE)


def tower(m, R=4, H=30, wall=CASTLE, roof=SLATE, n=12, seed=1, spire=2.2, lit=.4):
    r = random.Random(seed)
    m.lathe(wall, [(R * 1.2, -3), (R, 4), (R * .92, H), (R * 1.08, H + .8), (R * 1.08, H + 2), (0, H + 2)], n=n, smooth=n > 8)
    m.lathe(roof, [(R * 1.2, H + 1.8), (R * .7, H + 2 + R * .7), (R * .25, H + 2 + R * spire * .7), (0, H + 2 + R * spire)], n=n, smooth=n > 8)
    m.rod(IRONM, (0, 0, H + R * spire), (0, 0, H + R * spire + 5), .08, .02, 5)
    trim.machicolation(m, wall, R * .93, H + .5, n, R / 4)
    with m.detail():
        m.ball(IRONM, 0, 0, H + R * spire + 2.6, .3, sub=1); m.box(IRONM, 0, 0, H + R * spire + 3.6, 1.6, .06, .06)
        for k in range(1, int(H // 9) + 1):
            zz = k * 9 + 1.5; rr = R + (R * .92 - R) * (zz - 4) / (H - 4)
            if zz < H - 3: m.lathe(ASHLAR, [(rr - .1, zz), (rr + .18, zz + .1), (rr + .18, zz + .4), (rr - .1, zz + .5)], n=n, smooth=n > 8)
        for k in range(4 if R > 3 else 2):  # lucarnes on the spire
            with m.at(rz=k * 90 + 45):
                zz = H + 2 + R * .45; rr = R * .85
                m.box(wall, 0, -rr, zz - .6, 1.1, 1.6, 1.9); m.box(WARM if k % 2 else PANE, 0, -rr - .81, zz, .4, .05, .9)
                m.prism(roof, [(-.7, -1), (.7, -1), (.7, 1), (-.7, 1)], 1.1, 0, -rr, zz + 1.3, top=.05)
    for i in range(int(H // 6)):
        a = r.uniform(0, 360); z = 6 + i * 5.5
        with m.at(rz=a): window(m, 0, -R * .95, z, .6, 1.6, r.random() < lit, arch=False)


@model()
def tower1(m): tower(m)
@model()
def tower2(m): tower(m, 5, 40, M('ashlar', '#a09890'), n=8, seed=2, spire=2.8)
@model()
def remny(m):
    """Remny Tower, where the hour gongs hang."""
    m.box(CASTLE, 0, 0, -3, 10, 10, 33, top=.85)
    for z in (10, 20, 30): m.box(ASHLAR, 0, 0, z, 10.6 - z * .05, 10.6 - z * .05, .6, .1)
    for k in range(4):
        with m.at(rz=k * 90):
            m.arch(ASHLAR, 0, -3.8, 30.6, 4, 4, 1.2, 1, 10, pointed=.3, fill=8)
            window(m, 0, -4.6, 14, .8, 2.4); window(m, 0, -4.4, 23, .8, 2.4, False)
    m.cyl(BRONZE, 0, 0, 34.5, 1.6, .15, n=24, rx=90); m.torus(GOLD, 0, .08, 34.5, 1.6, .1, 24, 6, rx=90)
    m.box(ASHLAR, 0, 0, 38.6, 9.4, 9.4, .6); m.prism(SLATE, ngon(6.6, 4, 45), 16, z=39.2, top=.02)
    with m.detail():
        trim.finial(m, 0, 0, 54.5, 5, GOLD)
        for sx in (-1, 1):
            for sy in (-1, 1): m.box(ASHLAR, sx * 4.3, sy * 4.3, 39.2, .9, .9, 2); m.prism(SLATE, ngon(.7, 4, 45), 4, sx * 4.3, sy * 4.3, 41.2, top=.03)


@model()
def redHouse(m):
    """The Corner Red Dwelling."""
    house(m, 11, 11, 13, 11, RED, pitch=1.3, lit=.7, frame=M('ashlar', '#d0b0a0'))
    with m.at(6, -5): tower(m, 2.6, 16, RED, seed=3, lit=.8)


@model(.6)
def royalHouse(m):
    """The grim red walls of the King's House."""
    r = random.Random(3)
    m.box(M('red', '#ffffff', 2), 0, 0, -4, 60, 30, 30, top=(.97, .95))
    m.gable(M('slate', '#6a6a70', 2), 0, 0, 26, 30, 60, 16, 1, .6, RED, rz=90)
    for i in range(9):
        x = -28 + i * 7
        m.box(RED, x, -15.5, -4, 2, 3, 32, top=(.7, .4))
        if i < 8:
            for z in (8, 17): window(m, x + 3.5, -14.8, z, 1.0, 4.5, r.random() < .5)
    for s in (-1, 1):
        with m.at(s * 31, -14): tower(m, 6, 44, M('red', '#ffffff', 2), seed=s + 5, spire=2.5)
        with m.at(s * 12, 4): tower(m, 4.5, 52, M('red', '#ffffff', 2), n=8, seed=s + 9, spire=3)
    m.box(RED, 0, -17, -4, 14, 6, 22); m.arch(ASHLAR, 0, -20.2, 0, 6, 8, 1.2, 1.5, 12, pointed=.4)
    m.box(WOOD, 0, -20.1, 0, 6, .3, 12)
    with m.detail():
        for i in range(9): m.prism(ASHLAR, ngon(1.1, 4, 45), 5, -28 + i * 7, -15.5, 28, top=.05)
        for i in range(8): m.box(RED, -6.3 + i * 1.8, -19.7, 18, 1, .6, 1.3)
        trim.cresting(m, 0, 0, 42.4, 56, 2.5, 1.6, rz=90)


@model()
def palaceWall(m):
    m.box(CASTLE, 0, 0, -2, 20, 3, 12, top=(1, .8))
    for i in range(10): m.box(CASTLE, -9 + i * 2, -1, 10, 1.2, .6, 1.2)
    for x in (-6, 6): m.box(CASTLE, x, -1.8, -2, 1.6, 1.6, 10, top=(.8, .3))
    with m.detail():
        m.box(ASHLAR, 0, 0, 9.6, 20, 3.0, .4); trim.corbels(m, ASHLAR, 20, 0, -1.2, 9.6, gap=2, s=1.6)
        for i in range(10): m.box(ASHLAR, -9 + i * 2, -1, 11.2, 1.35, .75, .15)
@model()
def gatehouse(m):
    m.arch(CASTLE, 0, 0, 0, 6, 5, 3, 6, 12, pointed=.3, fill=13)
    m.gable(SLATE, 0, 0, 13, 6, 12, 5, .5, .3, CASTLE, rz=90)
    for s in (-1, 1):
        with m.at(s * 8, 0): tower(m, 3.5, 18, seed=s + 20)
        m.box(WARM, s * 3.6, -3.2, 3, .3, .3, .5); m.box(IRONM, s * 3.6, -3.1, 2.85, .4, .45, .15); m.box(IRONM, s * 3.6, -3.2, 3.5, .4, .4, .08)
        trim.finial(m, s * 6.3, 0, 18.2, 2)
    with m.at(rz=90): trim.rafters(m, TIMBER, 6, 12, 13, 5, .5)


@model()
def gardenWall(m):
    for s in (-1, 1): m.box(RED, s * 5.2, 0, -.5, 7, .8, 3.6); m.box(ASHLAR, s * 5.2, 0, 3.1, 7.2, 1.1, .2)
    m.arch(RED, 0, 0, 0, 2.6, 2.4, .5, .9, 10, pointed=.2)
    m.wall(M('red', '#ffb0a0'), [(-.2, 3.65), (.2, 3.65), (.3, 4.4), (-.3, 4.4)], 1.0)
@model()
def pool(m):
    r = random.Random(2)
    m.cyl(glass('#0a1014'), 0, 0, -.1, 3, .22, n=24)
    for i in range(18):
        a = i / 18 * 6.283; m.rock(ROCK, math.cos(a) * 3.2, math.sin(a) * 3.2, .1, r.uniform(.5, .9), (1.2, 1, .6), i, 2, math.degrees(a))


# ---- the Arch of the River Gate
AW, AH, AT, AD = 16, 12, 4, 7
def voussoir(m, i, n, mat, grow_=0):
    r = AW / 2; a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
    p = lambda a, rr: (-math.cos(a) * rr, AH + math.sin(a) * rr)
    m.wall(mat, [p(a0, r), p(a1, r), p(a1, r + AT + grow_), p(a0, r + AT + grow_)], AD + grow_, b=.06)


@model()
def greatArch(m):
    st = M('pale', '#c8c0b8')
    n = 15
    for s in (-1, 1):
        x = s * (AW / 2 + AT / 2)
        m.box(st, x, 0, -2, AT, AD, AH + 2)
        m.box(ASHLAR, x, 0, -2, AT + 1.6, AD + 1.6, 4, .1); m.box(ASHLAR, x, 0, AH - .8, AT + .8, AD + .8, .8, .1)
        m.box(st, s * (AW / 2 + AT + 3), 0, -2, 6, AD - 1, AH + 10)
        m.box(ASHLAR, s * (AW / 2 + AT + 3), 0, AH + 8, 6.6, AD - .4, .7, .1)
        for f in (-1, 1): m.box(ASHLAR, x, f * AD / 2, 3, 1.6, .4, AH - 5, .05)
    for i in range(n):
        if i != n // 2: voussoir(m, i, n, st)
    # scaffolding of raw timber
    top = AH + AW / 2 + AT
    for i in range(11):
        x = -15 + i * 3
        for y in (-AD / 2 - 1.2, -AD / 2 - 3):
            m.rod(RAW, (x, y, 0), (x, y, top - 1 if abs(x) < 10 else AH + 9), .1, n=6)
    for z in (4, 8, 12, 16, 20):
        w = 15 if z <= 16 else 9
        m.box(RAW, 0, -AD / 2 - 2.1, z, w * 2, 2, .12)
        m.rod(RAW, (-w, -AD / 2 - 3, z + 1), (w, -AD / 2 - 3, z + 1), .05, n=5)
        for i in range(int(w * 2 / 6)):
            x = -w + i * 6; m.rod(RAW, (x, -AD / 2 - 3, z - 4), (x + 3, -AD / 2 - 3, z), .06, n=5)
    m.box(RAW, 0, -AD / 2 - 1.6, top - 1.6, 9, 3.2, .15)
    # gangplank
    for k in range(5):
        z0 = k * 4; sx = -1 if k % 2 else 1
        m.beam(RAW, (sx * 8, -AD / 2 - 3.8, z0), (-sx * 8, -AD / 2 - 3.8, z0 + 4), 1.4, .12)
    # crane
    m.rod(TIMBER, (6, 0, top - 2), (6, 0, top + 9), .25); m.rod(TIMBER, (8, 0, top + 8), (-1, 0, top + 9), .2)
    m.mark('key', 0, 0, 0); m.mark('top', -2.2, -AD / 2 - 1.2, top - 1.45); m.mark('top2', 2.2, -AD / 2 - 1.2, top - 1.45); m.mark('hook', 0, 0, top + 9)


@model(.5, False)
def keystone(m):
    voussoir(m, 7, 15, M('pale', '#d8d0c8'), .5)
    r = AW / 2; a = math.pi / 30
    for s in (-1, 1): m.beam(plain('#c86a70'), (s * math.sin(a) * r, 0, AH + r), (s * math.sin(a) * (r + AT), 0, AH + r + AT), .18, AD + .1)


@model()
def dais(m):
    m.box(RAW, 0, 0, 0, 10, 6, 1.2); m.box(RAW, 0, 0, 1.2, 10.4, 6.4, .15)
    m.stairs(RAW, 0, -4.6, 0, 3, 5, .27, .3)
    for i in range(6): m.box(TIMBER, -5 + i * 2, 3.1, 1.3, .12, .12, 1.1)
    m.box(TIMBER, 0, 3.1, 2.3, 10, .1, .1)
    m.box(cloth('#c89a28'), 0, -3.22, .3, 10.4, .04, 1.0)


@model(.6)
def oldBridge(m):
    st = M('castle', '#d0c8c0', 1.5)
    for i in range(5):
        x = (i - 2) * 22
        m.arch(st, x, 0, -6, 18, 10, 2, 8, 14, fill=23)
        m.wall(plain('#a85a58'), [(-1, 21.8), (1, 21.8), (1.4, 24.4), (-1.4, 24.4)], 8.3, x, 0, -6)
    m.box(st, 0, 0, 17, 112, 9, 1)
    for s in (-1, 1): m.box(st, 0, s * 4.2, 18, 112, .6, 1.2)


@model()
def quay(m):
    m.box(ASHLAR, 0, 5, -6, 20, 10, 6); m.box(M('ashlar', '#c0c0c0'), 0, .3, -.3, 20, 1, .5, .05)
    for x in (-6, 6): m.cyl(IRONM, x, 1, .2, .25, .7, .3, 10)


@model()
def pier(m):
    m.box(PLANK, 0, 0, 0, 4, 24, .2)
    for i in range(7):
        for s in (-1, 1): m.cyl(TIMBER, s * 2, -12 + i * 4, -5, .2, 6, n=8)
    for s in (-1, 1): m.box(TIMBER, s * 1.9, 0, -.4, .25, 24, .4)


@model()
def bridge(m):
    """Small stone bridge over the Ey."""
    m.arch(RUBBLE, 0, 0, -5, 14, 1, 1.2, 5, 14, fill=10.5)
    for s in (-1, 1):
        m.box(RUBBLE, s * 12, 0, -5, 8, 5, 10.5); m.box(RUBBLE, 0, s * 2.3, 5.5, 32, .5, 1)


# ---- Rer
@model(.6)
def unpalace(m):
    """Blood-red, windowless towers of the Un-Palace."""
    red = M('red', '#ff9080', 2.5)
    for (x, y, R, H) in ((0, 0, 14, 110), (30, 12, 10, 80), (-28, 8, 11, 90), (10, 34, 9, 70), (-14, -24, 8, 60)):
        m.lathe(red, [(R * 1.35, -5), (R * 1.05, H * .2), (R * .9, H * .8), (R, H * .82), (R, H * .86), (R * .8, H * .87), (R * .55, H), (0, H * 1.08)], x, y, n=10, smooth=False)
        for k in range(10):
            a = k * .6283
            m.beam(red, (x + math.cos(a) * R * 1.5, y + math.sin(a) * R * 1.5, -5), (x + math.cos(a) * R * .95, y + math.sin(a) * R * .95, H * .5), R * .22, R * .3)
    m.box(red, 0, 8, -5, 60, 24, 30, top=(.95, .9))
    m.beam(red, (-28, 8, 60), (0, 0, 70), 5, 6); m.beam(red, (0, 0, 55), (30, 12, 50), 5, 6)


@model()
def rerHouse(m):
    """Massive, deep-founded, with its door in the roof."""
    st = M('rubble', '#a8a098')
    m.box(st, 0, 0, -3, 12, 10, 10, top=(.85, .85))
    m.prism(M('slate', '#706860'), [(-5.4, -4.6), (5.4, -4.6), (5.4, 4.6), (-5.4, 4.6)], 5, z=7, top=.45)
    m.box(st, 0, -3.6, 7, 2.6, 2.4, 2.8); door(m, 0, -4.8, 7.2, 1.1, 1.7, CASTLE); m.gable(SLATE, 0, -3.6, 9.8, 2.6, 2.4, 1.4, .2, .2, st)
    door(m, 2.5, -4.9, 0, 1.6, 2.4, CASTLE)
    for x in (-3, 0): window(m, x, -4.75, 3.5, .6, 1.2, x < 0, CASTLE, arch=False)
    chimney(m, 2, 1, 10, 4, st)
    with m.detail():
        m.box(CASTLE, 0, 0, 6.7, 10.9, 9.2, .4); trim.finial(m, 0, 0, 11.8, 2.5)
        for sx in (-1, 1):
            for sy in (-1, 1): m.box(CASTLE, sx * 5.3, sy * 4.4, -1, 1.4, 1.4, 6, top=.6)
@model()
def tunnel(m):
    st = M('rubble', '#a8a098')
    for s in (-1, 1): m.box(st, s * 2, 0, -1, .8, 16, 3.2)
    with m.at(0, 0, 2.2, rx=90): m.lathe(st, [(2.4, -8), (2.4, 8)], n=10, arc=180, smooth=False)
    with m.at(0, 0, 2.2, rx=90): m.lathe(st, [(1.7, 8), (1.7, -8)], n=10, arc=180, smooth=False)
    for y in (-8, 8): m.arch(CASTLE, 0, y, 0, 3.3, 2.2, .8, .8, 10)


# ---- Otherhord and the country
def lodge(m, W, D, H, seed=1):
    r = random.Random(seed); w = M('planks', '#8a5a48'); t = M('timber', '#7a5040')
    m.box(RUBBLE, 0, 0, -1.5, W + .4, D + .4, 2.1)
    m.box(w, 0, 0, .6, W, D, H)
    for i in range(int(W // 2) + 1):
        for s in (-1, 1): m.box(t, -W / 2 + i * W / int(W // 2), s * D / 2, .5, .25, .25, H + .1)
    m.gable(M('timber', '#5a4038', 1.5), 0, 0, H + .6, W, D, W * .55, 1.0, .25, w)
    m.box(t, 0, -D / 2 - .05, .6, 1.2, .15, 2.1); m.box(WOOD, 0, -D / 2 - 1, 0, 2.4, 2, .6)
    for s in (-1, 1):
        window(m, s * W * .3, -D / 2, 1.6, .8, .9, r.random() < .7, t, arch=False)
        window(m, s * W / 2, 0, 1.6, 1, .9, True, t, s * 90, False)
    chimney(m, -W * .3, D * .25, 0, H + W * .55 + 1.5, RUBBLE)
    with m.detail():
        trim.rafters(m, t, W, D, H + .6, W * .55, 1.0, .8); trim.barge(m, t, W, D, H + .6, W * .55, 1.0, .25)
        m.box(t, 0, 0, H + .6 + W * .55 + .15, .25, D + 2.2, .25)
        for s in (-1, 1): trim.shutters(m, s * W * .3, -D / 2, 1.6, .8, .9, mat=M('planks', '#5a6a58'))
        m.box(t, 0, -D / 2 - .05, H + .35, W + .3, .3, .25)


@model()
def lodge1(m): lodge(m, 5, 6, 2.8, 1)
@model()
def lodge2(m): lodge(m, 8, 14, 3.6, 2)
@model()
def hutOut(m): lodge(m, 4, 5, 2.4, 3)
@model()
def hallOut(m):
    m.box(CASTLE, 0, 0, -2, 14, 22, 10); m.gable(SLATE, 0, 0, 8, 14, 22, 9, .8, .4, CASTLE)
    door(m, 0, -11, 0, 2.4, 3.2)
    for s in (-1, 1):
        for i in range(5): m.box(CASTLE, s * 7.4, -9 + i * 4.5, -2, 1.2, 1.2, 9, top=(.5, .8))
        for i in range(4): window(m, s * 7, -6.75 + i * 4.5, 3, .9, 2.6, i % 2 == 0, rz=s * 90)
        trim.finial(m, 0, s * 11.6, 17.2, 2.5)
    trim.rafters(m, TIMBER, 14, 22, 8, 9, .8, 1.2); trim.cresting(m, 0, 0, 17.3, 20, 1.2, .7)


@model()
def keep(m):
    """A Domain's hearth-tower."""
    st = M('rubble', '#b0aaa4', 1.5)
    m.box(st, 0, 0, -6, 14, 14, 30, top=.85)
    m.box(st, 0, 0, 24, 13, 13, 1.5, .1)
    m.prism(SLATE, ngon(9, 4, 45), 12, z=25.5, top=.05)
    for k in range(4):
        with m.at(rz=k * 90):
            for z in (8, 14, 20):
                for x in (-2.5, 2.5): window(m, x, -6.95 + (z + 6) * .035, z, .7, 1.8, (z + x + k) % 3 < 1.5, CASTLE, arch=False)
    door(m, 0, -6.9, 0, 2.4, 3, CASTLE)
    with m.detail():
        trim.finial(m, 0, 0, 37, 4)
        for k in range(4):
            with m.at(rz=k * 90):
                trim.corbels(m, CASTLE, 12, 0, -6.0, 24, gap=1.5, s=2.2)
                for i in range(6): m.box(st, -5.5 + i * 2.2, -6.3, 25.5, 1.2, .5, 1.1)
            with m.at(rz=45 + k * 90):  # corner bartizans
                m.lathe(st, [(.2, 19), (1.5, 21.5), (1.5, 27)], 0, -8.6, n=10); m.lathe(SLATE, [(1.8, 27), (0, 31)], 0, -8.6, n=10)
    with m.at(11, 2): house(m, 8, 9, 16, 8, RUBBLE, lit=.6, frame=CASTLE)
    with m.at(-10, 4, rz=20): house(m, 9, 8, 12, 6, RUBBLE, lit=.5, frame=CASTLE)


@model(.6)
def eyrie(m):
    """Ariskostor Fastness, clinging to the rock."""
    m.rock(M('cliff', '#a0a0a0', 2), 0, 0, 0, 30, (1.3, 1, .8), 40, 3)
    for i, (x, y, h) in enumerate(((0, 0, 22), (10, 4, 14), (-9, 5, 16), (3, -8, 10))):
        m.box(CASTLE, x, y, 10, 8, 8, h + 8, top=.85); m.prism(SLATE, ngon(5.4, 4, 45), 7, x, y, 18 + h, top=.05)
        window(m, x, y - 3.8, 12 + h, .8, 2, True, arch=False)


@model()
def barn(m):
    m.box(RUBBLE, 0, 0, -2, 10, 16, 5); m.box(PLANK, 0, 0, 3, 10, 16, 3)
    m.gable(M('timber', '#6a6058', 1.5), 0, 0, 6, 10, 16, 6, .7, .3, PLANK)
    m.box(TIMBER, 0, -8.05, 0, 3.5, .2, 4)
    with m.detail():
        trim.rafters(m, TIMBER, 10, 16, 6, 6, .7, 1.0); trim.barge(m, TIMBER, 10, 16, 6, 6, .7)
        for s in (-1, 1): m.beam(WOOD, (s * 1.6, -8.18, .2), (s * .1, -8.18, 3.8), .15, .06)
        m.box(TIMBER, 0, -8.6, 9.5, .25, 1.6, .25); m.box(WOOD, 0, 0, 11.6, 1.4, 1.4, 1.6); m.prism(SLATE, ngon(1.2, 4, 45), 1.2, z=13.2, top=.05); trim.finial(m, 0, 0, 14.2, 1.2)
@model()
def haystack(m): m.lathe(M('stubble', '#e0c080'), [(1.6, 0), (1.8, 1), (1.3, 2.2), (.3, 3.2), (0, 3.3)], n=14, jit=.1); m.rod(TIMBER, (0, 0, 3), (0, 0, 4), .05)
@model()
def fence(m):
    for i in range(4): m.box(TIMBER, -3 + i * 2, 0, -.3, .15, .15, 1.6); m.prism(TIMBER, ngon(.11, 4, 45), .12, -3 + i * 2, 0, 1.3, top=.1)
    for z in (.5, 1.0): m.box(TIMBER, 0, 0, z, 6.2, .08, .12)
@model()
def stoneWall(m):
    r = random.Random(1); m.box(RUBBLE, 0, 0, -.5, 8, .8, 1.5, top=(1, .7))
    for i in range(10): m.rock(ROCK, -3.6 + i * .8, 0, 1.05, .35, (1.2, .9, .5), i, 1)


# ---- Orgoreyn
def block(m, seed, W, D, H, mat=PALE, steep=True):
    """Mishnory: blank walls, high slits, steep roofs, sheds for sledges far above the street."""
    r = random.Random(seed)
    m.box(mat, 0, 0, -2, W, D, H + 2)
    m.box(M('concrete', '#b0a898'), 0, 0, -2, W + .6, D + .6, 3)
    if steep: m.gable(M('iron', '#6a7078', 2), 0, 0, H, W, D, W * .8, .5, .4, mat)
    else:
        m.box(mat, 0, 0, H, W * .8, D * .8, H * .15); m.box(M('concrete'), 0, 0, H - .5, W + 1, D + 1, 1)
    rows = int((H - 6) // 4)
    for f in range(rows):
        for i in range(int(W // 3)):
            if r.random() < .45: continue
            x = (i - (int(W // 3) - 1) / 2) * 3
            m.box(WARM if r.random() < .4 else PANE, x, -D / 2 - .02, 7 + f * 4, .5, .08, 2.2)
        for s in (-1, 1):
            for i in range(int(D // 4)):
                if r.random() < .5: m.box(WARM if r.random() < .4 else PANE, s * (W / 2 + .02), (i - (int(D // 4) - 1) / 2) * 4, 7 + f * 4, .08, .5, 2.2)
    m.box(M('concrete', '#a09888'), 0, -D / 2 - 1.5, 5.4, W * .7, 3, .3)
    m.box(PLATE, 0, -D / 2 - .05, 5.7, 2, .1, 2.4); m.box(PLATE, 0, -D / 2 - .05, 0, 2.4, .1, 3)
    m.box(COLD, 0, -D / 2 - .1, 3.3, 1.2, .1, .15)
    with m.detail():
        q = random.Random(seed * 13); strip = M('concrete', '#a8a090')
        if steep:
            trim.flues(m, q, W, D, H, W * .8, 4)
            m.box(strip, 0, 0, H - .4, W + .5, D + .5, .4)
            for e in (-1, 1): trim.finial(m, 0, e * (D / 2 + .3), H + W * .8 + .2, 3)
            for s in (-1, 1):
                trim.downpipe(m, s * (W / 2 - .5), -D / 2 - .12, 1, H - .4)
                m.beam(IRONM, (s * W * .3, -D / 2, 8.5), (s * W * .3, -D / 2 - 2.8, 5.7), .08)
                m.box(IRONM, s * W * .35, -D / 2 - 1.5, 6.6, .05, 3, .05)
                for k in range(4): m.box(IRONM, s * W * .35, -D / 2 - .1 - k * .95, 5.7, .05, .05, .95)
            m.box(IRONM, 0, -D / 2 - 2.95, 6.6, W * .7, .05, .05)
            for k in range(int(W * .7 / 1.5) + 1): m.box(IRONM, -W * .35 + k * W * .7 / int(W * .7 / 1.5), -D / 2 - 2.95, 5.7, .05, .05, .95)
            if mat.tex == 'concrete': trim.joints(m, strip, W, D, 2, H - .4)
            else:
                for sx in (-1, 1):
                    for sy in (-1, 1): m.box(strip, sx * W / 2, sy * D / 2, 1, .7, .7, H - 1.4)
        else:
            trim.plant(m, q, W * .8, D * .8, H * 1.15, 8)


@model()
def block1(m): block(m, 1, 14, 18, 18)
@model()
def block2(m): block(m, 2, 18, 22, 26, M('pale', '#e8dcc0'))
@model()
def block3(m): block(m, 3, 12, 14, 14, M('concrete', '#c8c0b0'))
@model(.6)
def ministry(m):
    block(m, 4, 50, 30, 40, M('pale', '#f0e4c8', 2), False)
    for i in range(13): m.box(M('pale', '#f0e4c8', 2), -24 + i * 4, -16, -2, 1.6, 2.4, 40)
    m.stairs(PALE, 0, -22, 0, 20, 8, .3, .6)
@model(.6)
def temple(m):
    """A Yomesh temple: one great eye of light."""
    st = M('pale', '#f4ecd8', 2)
    m.prism(st, ngon(22, 8, 22.5), 30, z=-2, top=.8); m.prism(st, ngon(16, 8, 22.5), 30, z=28, top=.3)
    m.cyl(GOLD, 0, 0, 58, 1, 20, .1, 8)
    m.cyl(glow('#fff0c0'), 0, -19.5, 16, 6, .6, n=32, rx=90); m.torus(GOLD, 0, -20, 16, 6.5, .8, 32, 8, rx=90)
    m.box(glow('#ffe0a0'), 0, -20.4, 0, 5, .5, 8)
@model()
def prison(m):
    """Kundershaden."""
    st = M('castle', '#807870', 1.5)
    m.box(st, 0, 0, -2, 50, 16, 20)
    for i in range(6):
        with m.at(-25 + i * 10, -8 if i % 2 else 6): tower(m, 3.5, 26 + (i % 3) * 6, st, n=8, seed=i, spire=1.5, lit=.1)
    for i in range(12): m.box(BLACK, -22 + i * 4, -8.05, 10, .5, .1, 1.5)
@model()
def lampPost(m):
    m.cyl(IRONM, 0, 0, 0, .25, 9, .1, 8); m.cyl(IRONM, 0, 0, 0, .34, .8, .28, 8); m.box(IRONM, 0, -.26, 1.2, .2, .12, .4); m.tube(IRONM, curve([(0, 0, 8.8), (0, -.3, 9.6), (0, -1.5, 9.7)], 4), .07, 6)
    m.box(IRONM, 0, -1.6, 9.5, .5, .9, .2, .05); m.box(glow('#ffe8c8'), 0, -1.6, 9.45, .4, .8, .06); m.mark('lamp', 0, -1.6, 9.2)
@model()
def lantern(m):
    m.cyl(IRONM, 0, 0, 0, .12, 3.4, .06, 8); m.cyl(IRONM, 0, 0, 0, .2, .5, .12, 8)
    m.cyl(WARM, 0, 0, 3.4, .16, .45, .22, 6); m.cyl(IRONM, 0, 0, 3.85, .3, .3, .02, 6); m.mark('lamp', 0, 0, 3.6)
    with m.detail():
        m.cyl(IRONM, 0, 0, 3.33, .2, .08, n=6); m.ball(IRONM, 0, 0, 4.18, .05, sub=1); m.box(IRONM, 0, 0, 2.9, .6, .04, .04)
        for k in range(6): a = k * 1.0472; m.rod(IRONM, (math.cos(a) * .165, math.sin(a) * .165, 3.4), (math.cos(a) * .225, math.sin(a) * .225, 3.85), .012, n=4)
@model()
def checkpoint(m):
    m.box(CONC, 0, 0, 0, 3, 3, 3); m.box(CONC, 0, 0, 3, 4, 4, .3); m.box(COLD, 0, -1.52, 1.4, 2, .05, .8)
    with m.detail():
        m.box(CONC, 0, -1.6, 1.28, 2.3, .25, .12); trim.finial(m, -1, 1, 3.3, 3); m.box(PLATE, .8, .6, 3.3, 1, .8, .6, .03)
    m.box(IRONM, 2.5, 0, 0, .3, .3, 1.2)
    for i in range(8): m.box(plain('#b02020' if i % 2 else '#e0e0e0'), 3.2 + i, 0, 1.0, 1, .12, .15)
@model()
def warehouse(m):
    m.box(M('ribbed'), 0, 0, -1, 16, 24, 9); m.gable(M('iron', '#707478', 2), 0, 0, 8, 16, 24, 5, .4, .3, M('ribbed'))
    m.box(PLATE, 0, -12.05, 0, 5, .2, 5); m.box(COLD, 0, -12.2, 5.5, 2, .2, .2)
    with m.detail():
        m.box(CONC, 0, 0, -1, 16.3, 24.3, 1.8); m.box(IRON, 0, -13, 6.2, 6.5, 2, .15, rx=8)
        for s in (-1, 1):
            for i in range(7): m.box(CONC, s * 8.1, -12 + i * 4, 0, .5, .5, 8)
            trim.downpipe(m, s * 7.6, -12.15, 0, 8)
        for i in range(4): m.cyl(IRONM, 0, -9 + i * 6, 12.5, .5, 1.6, n=10); m.cyl(IRONM, 0, -9 + i * 6, 14.2, .8, .5, .1, 10)


# ---- Pulefen
@model()
def barracksOut(m):
    m.box(CONC, 0, 0, -1, 9, 26, 1.6); m.box(M('iron', '#8a8e90'), 0, 0, .6, 9, 26, 3.6)
    m.gable(M('iron', '#6a6e70'), 0, 0, 4.2, 9, 26, 2.5, .4, .2, IRON)
    for s in (-1, 1):
        for i in range(6): m.box(glow('#d8e8ff'), s * 4.52, -10 + i * 4, 2.4, .05, 1.2, .6)
    m.box(PLATE, 0, -13.05, 0, 1.8, .1, 2.6); m.box(COLD, 0, -13.2, 3, .6, .2, .2)
    with m.detail():
        for i in range(3): m.cyl(IRONM, 1.5, -8 + i * 8, 5, .15, 3, n=8); m.cyl(IRONM, 1.5, -8 + i * 8, 8.1, .3, .2, .02, 8)
        for s in (-1, 1):
            for i in range(7): m.box(IRONM, s * 4.55, -12 + i * 4, .6, .12, .15, 3.6)
            for i in range(6): m.box(IRONM, s * 4.6, -10 + i * 4, 2.3, .2, 1.4, .08)
        m.box(IRON, 0, -13.7, 3.5, 3, 1.4, .1, rx=10)
@model()
def sawmill(m):
    for i in range(4):
        for s in (-1, 1): m.box(TIMBER, s * 4, -6 + i * 4, 0, .3, .3, 4)
    m.gable(M('iron', '#707478'), 0, 0, 4, 8, 13, 2.5, .5, .15)
    m.box(PLATE, 0, 0, 0, 1.4, 8, 1); m.cyl(STEEL, 0, 0, 1.3, .8, .03, n=24, ry=90)
    m.tube(BARK, [(0, -4, 1.35), (0, -1, 1.35)], .35, 10)
@model()
def lumber(m):
    for j in range(8):
        for i in range(5): m.box(RAW, (i - 2) * .42, 0, j * .16, .38, 4, .12)
@model()
def wire(m):
    for i in range(4):
        m.box(IRONM, -4.5 + i * 3, 0, -.3, .12, .12, 4); m.beam(IRONM, (-4.5 + i * 3, 0, 3.6), (-4.5 + i * 3, -.6, 4.2), .08)
    for k in range(9): m.box(STEEL, 0, 0, .3 + k * .4, 9, .02, .02)
    for k in range(3): m.box(STEEL, 0, -.2 - k * .2, 3.8 + k * .2, 9, .02, .02)
@model()
def watchtower(m):
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(TIMBER, (sx * 1.8, sy * 1.8, -.5), (sx * 1.2, sy * 1.2, 7), .25)
    for z in (2, 4.5):
        for s in (-1, 1): m.beam(TIMBER, (-1.6, s * 1.5, z - 1.5), (1.4, s * 1.4, z + 1.5), .12); m.beam(TIMBER, (s * 1.5, -1.6, z - 1.5), (s * 1.4, 1.4, z + 1.5), .12)
    m.box(PLANK, 0, 0, 7, 3.4, 3.4, 1.2); m.prism(IRON, ngon(2.8, 4, 45), 1.5, z=9.4, top=.05)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(TIMBER, sx * 1.5, sy * 1.5, 8, .15, .15, 1.5)
    m.cyl(COLD, 0, -1.8, 8.6, .3, .3, n=12, rx=90); m.mark('lamp', 0, -2.2, 8.6)
@model()
def vat(m): m.cyl(PLATE, 0, 0, 0, 1.5, 2.4, n=20, b=.05); m.cyl(M('chips'), 0, 0, 2.4, 1.35, .03, n=20); m.tube(IRONM, [(1, 0, 2.4), (1, 0, 3.4), (2.5, 0, 3.4), (2.5, 0, 0)], .1)
@model()
def borderPost(m):
    m.box(TIMBER, 0, 0, -.5, .18, .18, 2.2); m.box(plain('#b01818'), 0, 0, 1.3, .2, .2, .45)
    for z in (.6, 1.1): m.box(IRONM, 2, 0, z, 4, .02, .02)


@model()
def whiteTower(m):
    w = plain('#eef2f8')
    m.lathe(w, [(8, -2), (6, 10), (5, 40), (6, 42), (5, 44), (2, 60), (0, 75)], n=12)
    for i in range(6):
        a = i * 1.047; m.lathe(w, [(2, -2), (1.4, 20 + i % 2 * 8), (0, 30 + i % 2 * 8)], math.cos(a) * 9, math.sin(a) * 9, n=8)
