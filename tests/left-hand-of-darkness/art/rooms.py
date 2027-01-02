# Furnished interiors with light baked per vertex. The entrance is at -Y, the focus toward +Y.
from reg import *
from props import chair, armchair, stool, table, tankard, jug, bowl, plate, candle, hearth, shelf, chest, rug, barrel, crate, sack, radio, banner, lamp, chandelier
import props, craft


def room(): return model(1, False)


def shell(m, W, D, H, wall, floor, ceil=None, beams=None, wains=None, amb=(.05, .05, .06), grid=.7, bounce=.4):
    m.grid = grid; m.amb = amb; m.bounce = bounce
    m.meta['room'] = [W / 2, D / 2, H]
    t = .4
    m.box(floor, 0, 0, -t, W + 2 * t, D + 2 * t, t)
    m.box(ceil or wall, 0, 0, H, W + 2 * t, D + 2 * t, t)
    for s in (-1, 1):
        m.box(wall, s * (W / 2 + t / 2), 0, 0, t, D, H); m.box(wall, 0, s * (D / 2 + t / 2), 0, W + 2 * t, t, H)
        if wains:
            m.box(wains, s * (W / 2 - .03), 0, 0, .06, D, 1.2); m.box(wains, 0, s * (D / 2 - .03), 0, W, .06, 1.2)
            m.box(WOOD, s * (W / 2 - .06), 0, 1.2, .1, D, .08); m.box(WOOD, 0, s * (D / 2 - .06), 1.2, W, .1, .08)
    if beams:
        n = int(D // 2.2)
        for i in range(n + 1): m.box(beams, 0, -D / 2 + .3 + i * (D - .6) / n, H - .35, W, .28, .35)


def win(m, x, y, z, rz=0, w=1, h=1.8, c='#a8c0e8', i=10, live=False, curtain=None):
    """A window on the inside of a wall, facing -Y in its own frame."""
    with m.at(x, y, 0, rz):
        m.sheet(M('pane', c), lambda u, v: ((u - .5) * w, -.03, z + v * h), 1, 1, two=False)
        for s in (-1, 1): m.box(WOOD, s * w / 2, -.1, z - .05, .12, .2, h + .1, .015)
        for k in (0, 1): m.box(WOOD, 0, -.12, z - .1 + k * (h + .1), w + .3, .26, .1, .015)
        m.box(WOOD, 0, -.18, z - .14, w + .4, .36, .06, .015)
        if w > .7: m.box(WOOD, 0, -.07, z, .05, .06, h)
        n = max(1, round(h / .9))
        for k in range(1, n): m.box(WOOD, 0, -.07, z + h * k / n, w, .06, .05)
        if curtain:
            m.rod(BRONZE, (-w / 2 - .9, -.3, z + h + .32), (w / 2 + .9, -.3, z + h + .32), .025, n=6)
            for s in (-1, 1):
                def cf(u, v, s=s):
                    pinch = 1 - .45 * math.exp(-((v - .62) / .15) ** 2)
                    return (s * (w / 2 + .75 - (1 - u) * .8 * pinch), -.3 - .06 * math.sin(u * 22), z + h + .3 - v * min(h + .9, z + h + .28))
                m.sheet(cloth(curtain), cf, 20, 8, two=True, uvr=(0, 0, 1.5, 3))
        m.light(0, -.8, z + h / 2, c, i, .5, live)


def doorway(m, x, y, rz=0, w=1.3, h=2.3, mat=WOOD, frame=ASHLAR):
    with m.at(x, y, 0, rz):
        m.box(mat, 0, -.05, 0, w, .1, h)
        leaves = 2 if w > 1.5 else 1
        for i in range(leaves):
            lw = w / leaves; cx = -w / 2 + (i + .5) * lw
            for z0, hh in ((.2, h * .32), (h * .5, h * .42)): m.box(mat, cx, -.11, z0, lw - .3, .04, hh, .02)
        for s in (-1, 1): m.box(frame, s * (w / 2 + .12), -.1, 0, .25, .25, h + .25)
        m.box(frame, 0, -.1, h, w + .5, .28, .28)
        m.ball(BRONZE, w * .35 if leaves == 1 else .12, -.16, 1.05, .05, sub=1)


def seat(m, n, x, y, face, kind='chair', **k):
    {'chair': chair, 'arm': armchair}.get(kind, lambda m, x, y, rz: stool(m, x, y))(m, x, y, face, **k)
    m.spot(n, x, y, face)


def face_to(x, y, tx, ty): return math.degrees(math.atan2(tx - x, -(ty - y)))


def marks(m, cx=0, cy=0, gap=1.0, W=8, D=8):
    """Default conversation cluster and spread spots."""
    P = {'a': (-gap, 0), 'b': (gap, 0), 'c': (-gap * .6, 1.3), 'd': (gap * .6, 1.3), 'e': (gap * 1.8, -1.2), 'f': (-gap * 1.8, -1.2)}
    for n, (x, y) in P.items():
        if n not in m.marks: m.spot(n, cx + x, cy + y, face_to(x, y, 0, .2))
    S = [(-.6, .5), (.6, .5), (-.6, -.3), (.6, -.3), (0, .7), (0, -.5)]
    for i, (x, y) in enumerate(S):
        n = f's{i + 1}'
        if n not in m.marks: m.spot(n, x * W / 2, y * D / 2, face_to(x, y, 0, 0))
    if 'start' not in m.marks: m.spot('start', 0, -D / 2 + 1.2, 180)
    if 'end' not in m.marks: m.spot('end', 0, -D / 2 + .8, 0)


def tbl(m, x, y, w=2, d=1, **k):
    table(m, x, y, w, d, **k); m.solid(x, y, w, d, k.get('rz', 0))


# ------------------------------------------------------------------ Karhide
@room()
def r_hearth(m):
    W, D, H = 9, 8, 4.2
    shell(m, W, D, H, M('red', '#c8a8a0'), BOARDS, PANEL, WOOD, PANEL, (.05, .04, .04))
    hearth(m, 0, D / 2, 0, 2.2, 1.4, H, i=16)
    rug(m, 0, 1.2, 4.5, 3.2, '#7a2a24')
    seat(m, 'seat1', -1.5, 1.3, 110, high=1.3, seat='#3a5a3a'); seat(m, 'seat2', 1.5, 1.3, -110, high=1.3, seat='#3a5a3a')
    table(m, 0, 2.0, .7, .6, .6); tankard(m, -.15, 2.0, .6); tankard(m, .15, 1.95, .6); jug(m, 0, 2.15, .6, SILVER, .8)
    tbl(m, -2.8, -1.6, 1.1, 2.2); [plate(m, -2.8, -2.2 + k * 1.1, .78) for k in range(2)]; candle(m, -2.8, -1.6, .78, i=2.5); jug(m, -2.6, -1.3, .78)
    chair(m, -3.6, -1.6, 90); chair(m, -2.0, -1.6, -90)
    shelf(m, W / 2 - .25, 1.5, -90, 2.4, 2.6, 3); shelf(m, -W / 2 + .25, 1.8, 90, 2, 2.6, 4)
    win(m, W / 2, -1.8, 1.2, -90, 1, 2, '#6078b0', 5, curtain='#2e4a30')
    tbl(m, 3.6, -1.8, .8, 1.4); m.box(plain('#d8ccb0'), 3.6, -1.8, .78, .4, .5, .01); candle(m, 3.7, -1.3, .78, i=2)
    chest(m, -3.6, 3.5); banner(m, 2.8, D / 2 - .1, 3.6, 1.2, 2.2, '#2e4a30', '#b89a50')
    doorway(m, 0, -D / 2, 180); lamp(m, 0, -1, 3.0, i=5, drop=1.2)
    m.spot('s1', 2.7, -1.8, 90); m.spot('s2', -1.8, -1.6, -90)
    marks(m, 0, -1.2, 1, W, D)


@room()
def r_anteroom(m):
    W, D, H = 7, 14, 7
    shell(m, W, D, H, RED, M('paving', '#c0a0a0'), PANEL, WOOD, None, (.06, .045, .045), .9)
    hearth(m, -W / 2, 1, 90, 2.4, 1.8, H, i=18)
    tbl(m, -2.6, 4.2, .9, 1.8); radio(m, -2.7, 4.6, .78, 90); bowl(m, -2.6, 3.7, .78, BRONZE, '#8a8a90'); stool(m, -1.7, 4.4)
    doorway(m, 0, D / 2, 0, 2.6, 3.6); doorway(m, 0, -D / 2, 180, 1.8, 3)
    for y in (-4, 0, 4): banner(m, W / 2 - .1, y, 5.5, 1.4, 3.5, '#7a1414', '#a08040', -90, .3, y)
    rug(m, 0, 0, 2.2, 11, '#6a1a1a'); chandelier(m, 0, -2, 4.6, 1, 10, 2.4)
    m.spot('s1', -1.6, 1, -90); m.spot('s2', -1.6, 3.4, -90); m.spot('s3', -1.7, 4.9, -90)
    marks(m, 0, 0, 1, W, D)


@room()
def r_redhall(m):
    W, D, H = 16, 44, 14
    shell(m, W, D, H, M('red', '#e0b0a8', 1.5), M('paving', '#d0a8a0', 1.5), PANEL, None, None, (.07, .04, .04), 1.4, .5)
    for i in range(11):
        y = -20 + i * 4
        m.box(WOOD, 0, y, H - .8, W, .5, .8)
        for s in (-1, 1):
            m.box(RED, s * (W / 2 - .4), y, 0, .8, 1.2, H); m.beam(WOOD, (s * (W / 2 - .6), y, H - 4), (s * (W / 2 - 4), y, H - .6), .4)
            if i < 10:
                win(m, s * W / 2, y + 2, 7, -s * 90, .5, 4, '#8090b8', 14)
                banner(m, s * 5.5, y, H - 1, 1.8, 6, '#8a1818', '#9a7a40', 0, 1.2, i * 2 + s)
    m.box(M('paving', '#c09890'), 0, 17, 0, 14, 10, .45); m.box(M('paving', '#c09890'), 0, 11.7, 0, 8, .6, .22)
    with m.at(0, 0, .45):
        hearth(m, 0, D / 2, 0, 4, 3, 9, M('ashlar', '#c0a098'), 1.5, 60)
        for s in (-1, 1): hearth(m, s * 5.2, D / 2, 0, 2, 2, 6, M('ashlar', '#c0a098'), 1, 22)
        table(m, 2.6, 17.5, 1.4, .9); chair(m, 2.6, 18.5, 0, high=1.6); stool(m, -1.8, 18.6, .5)
        candle(m, 2.9, 17.5, .78, i=3)
    for s in (-1, 1): m.sheet(cloth('#5a0c0c'), lambda u, v, s=s: (s * (W / 2 - .3) - .1 * math.sin(u * 20), 13 + u * 3, 6 - v * 6), 12, 4)
    rug(m, 0, -4, 3, 30, '#5a1010')
    for y in (-12, -2, 8): chandelier(m, 0, y, 8, 1.8, 40, 6)
    m.light(0, 13, 4, '#ffb080', 25, 1, True)
    doorway(m, 0, -D / 2, 180, 3.4, 5)
    m.spot('throne', 0, 18.2, 0, .45); m.spot('a', 0, 15.2, 180, .45); m.spot('b', 1.2, 16.5, -120, .45)
    m.meta['steps'] = [[-7, -22, 7, -12, .45]]
    m.spot('start', 0, -6, 180); m.spot('prop', 1.3, 15.6, 200, .45)
    marks(m, 0, 8, 1.2, W, D)


@room()
def r_circle(m):
    W, D, H = 14, 18, 9
    shell(m, W, D, H, M('castle', '#b0a8a0'), M('flag', '#a8a8a8'), PLANK, TIMBER, None, (.035, .04, .055), 1.0)
    hearth(m, 0, D / 2, 0, 3, 2, H, CASTLE, .8, 16)
    for s in (-1, 1):
        for y in (-5, 0, 5): win(m, s * W / 2, y, 5.5, -s * 90, .4, 2.4, '#7088c0', 16)
    m.cyl(M('flag', '#c8c8c8'), 0, -1, 0, 4.2, .03, n=32)
    m.light(0, -1, 5, '#8098d0', 14, 1, True)
    m.spot('center', 0, 2.2, 0)
    for i in range(8):
        a = rad(40 + i * 40); x, y = math.sin(a) * 3.2, -1 + math.cos(a) * 3.2
        m.spot(f'r{i + 1}', x, y, face_to(x, y, 0, -1))
    m.spot('a', 0, -1.2, 180); m.spot('b', 1, -.5, -100)
    for i, x in enumerate((-3.5, 3.5, -2.2)):
        m.box(TIMBER, x, 6.6, 0, 1.2, .5, .45); m.spot(f'w{i + 1}', x, 5.8, face_to(x, 5.8, 0, -1))
    doorway(m, 0, -D / 2, 180, 2, 3)
    marks(m, 0, -1, 1, W, D)


@room()
def r_tower(m):
    W, D, H = 7, 7, 4.5
    shell(m, W, D, H, RUBBLE, M('flag'), PLANK, TIMBER, None, (.05, .05, .06))
    hearth(m, 0, D / 2, 0, 2, 1.5, H, CASTLE, .5, 9)
    win(m, -W / 2, 0, 1.4, 90, .6, 1.8, '#90a8d0', 10, True)
    red = M('ashlar', '#c09080', .6)
    m.box(red, 1.2, .6, .7, 1.6, 1.0, .14, .03); m.box(red, 1.2, .6, 0, .6, .5, .7); m.solid(1.2, .6, 1.6, 1)
    seat(m, 'seat1', 1.2, 1.6, 0, high=1.4); candle(m, 1.7, .6, .84, i=2.5)
    props.bed(m, 2.7, -2.2, 0, '#4a3a30'); radio(m, -3, 2.5, .78, 90); tbl(m, -3, 2.5, .7, 1)
    doorway(m, 0, -D / 2, 180)
    m.spot('a', .6, -1.0, 165); m.spot('b', -.8, -.2, 120)
    marks(m, -.5, -.8, .9, W, D)


@room()
def r_island(m):
    W, D, H = 8, 7, 3.4
    shell(m, W, D, H, M('plaster', '#c8b8a0'), BOARDS, PLANK, TIMBER, PLANK, (.08, .07, .065))
    hearth(m, -W / 2, .5, 90, 1.6, 1.2, H, RUBBLE, .8, 10)
    win(m, 1, D / 2, 1.1, 0, 1.3, 1.6, '#c0d0e8', 14, True, '#7a5a30')
    props.bed(m, 3.2, 2.2, 0, '#3a5a58'); tbl(m, 1, 2.8, 1.6, .8); radio(m, 1.4, 2.9, .78); candle(m, .6, 2.8, .78, i=2)
    chair(m, 1, 2.0, 180, seat='#6a5a40'); chest(m, 3.3, -.5, -90); shelf(m, -2, D / 2 - .25, 0, 1.6, 2, 7)
    rug(m, 0, 0, 3, 2.4, '#4a5a50'); doorway(m, 0, -D / 2, 180); lamp(m, 0, -.5, 2.6, i=6, drop=.8)
    marks(m, 0, -.6, 1, W, D)


@room()
def r_hut(m):
    W, D, H = 6, 6, 3
    shell(m, W, D, H, M('timber', '#b09880'), BOARDS, PLANK, TIMBER, None, (.05, .045, .045), .6)
    hearth(m, 0, D / 2, 0, 1.6, 1.2, H, RUBBLE, .8, 10)
    props.pelt(m, -.7, .5, 1.6, 2.3, 0, '#7a6a58', .06, seed=1); props.pelt(m, .8, .7, 1.3, 1.8, 0, '#a09078', .05, 15, seed=2)
    shelf(m, 2.0, D / 2 - .25, 0, 1.2, 1.8, 9, 'pots')
    chest(m, 2.5, 1.5, -90); tbl(m, -2.3, -1.2, .8, 1.3, mat=TIMBER); jug(m, -2.3, -1.4, .78); bowl(m, -2.3, -.9, .78); candle(m, -2.4, -1.7, .78, i=2)
    seat(m, 'seat1', -1.5, -1.2, -90, 'stool'); barrel(m, 2.4, -2.3)
    win(m, W / 2, -.6, 1.2, -90, .7, .8, '#8098c8', 4); doorway(m, 0, -D / 2, 180, 1.1, 2, PLANK, TIMBER)
    for i in range(6): m.rod(BARK, (-2.6 + (i % 3) * .2, 2.2, .1 + (i // 3) * .18), (-2.6 + (i % 3) * .2, 2.9, .1 + (i // 3) * .18), .1, n=6)
    m.spot('a', -.6, .5, 100); m.spot('b', .7, .6, -95); m.spot('c', .3, -1.2, 180)
    marks(m, 0, 0, .8, W, D)


@room()
def r_inn(m):
    W, D, H = 12, 10, 4.5
    shell(m, W, D, H, RUBBLE, M('flag'), PLANK, TIMBER, PLANK, (.07, .055, .045), .9)
    hearth(m, 0, D / 2, 0, 3, 1.8, H, CASTLE, 1.2, 26)
    m.lathe(IRONM, [(0, .5), (.3, .55), (.4, .8), (.35, 1.0)], .6, D / 2 - .5, n=14); m.fx('steam', .6, D / 2 - .6, 1.1, .6)
    for s in (-1, 1):
        tbl(m, s * 3.8, .5, 1.2, 4, mat=TIMBER)
        for k in (-1, 1): m.box(TIMBER, s * 3.8 + k * 1.0, .5, .4, .35, 3.8, .07); m.box(TIMBER, s * 3.8 + k, .5, 0, .1, 3.4, .4)
        for k in range(4): bowl(m, s * 3.8 + (k % 2 - .5) * .5, -1 + k, .78); tankard(m, s * 3.8 - (k % 2 - .5) * .5, -.8 + k, .78, BRONZE)
        candle(m, s * 3.8, .5, .78, i=3); lamp(m, s * 3.8, .5, 3, i=8, drop=1.5)
        barrel(m, s * 5.3, 4.3); barrel(m, s * 4.5, 4.4); shelf(m, s * 3.4, D / 2 - .25, 0, 1.6, 2.2, s + 5, 'pots')
        win(m, s * W / 2, -3, 1.4, -s * 90, .8, 1.2, '#6070a0', 3)
    lamp(m, 0, -1.5, 3.2, i=8, live=True, drop=1.3); doorway(m, 0, -D / 2, 180, 1.6, 2.4, PLANK, TIMBER)
    marks(m, 0, .5, 1.1, W, D)


@room()
def r_estrehall(m):
    W, D, H = 11, 13, 6
    shell(m, W, D, H, M('castle', '#b8bcc0'), M('flag', '#b0b4b8'), PLANK, TIMBER, None, (.06, .065, .075), .9)
    hearth(m, 0, D / 2, 0, 3, 2, H, M('ashlar', '#b8bcc0'), 1.2, 24)
    for y in (-2, 2.5): win(m, -W / 2, y, 1.6, 90, .7, 2.6, '#a8b8d0', 22, y > 0)
    # the wheeled chair
    with m.at(1.6, 3.4, 0, -40):
        chair(m, 0, 0, 0, high=1.4, seat='#4a4a50')
        for s in (-1, 1):
            m.torus(WOOD, s * .38, .08, .4, .38, .03, 28, 6, ry=90); m.torus(IRONM, s * .38, .08, .4, .41, .012, 28, 4, ry=90)
            m.cyl(BRONZE, s * .38 - .05, .08, .4, .06, .1, n=10, ry=90)
            for k in range(6): m.cbox(WOOD, s * .38, .08, .4, .025, .03, .76, rx=k * 30)
            m.cyl(IRONM, s * .22 - .02, -.32, .09, .09, .04, n=12, ry=90); m.rod(IRONM, (s * .22, -.32, .09), (s * .22, -.22, .42), .015, n=5)
            m.rod(WOOD, (s * .23, .23, 1.1), (s * .23, .45, 1.1), .02, n=6)
        m.rod(IRONM, (-.38, .08, .4), (.38, .08, .4), .02, n=6); m.box(WOOD, 0, -.5, .06, .45, .25, .03)
    m.spot('seat1', 1.6, 3.4, -40)
    rug(m, 0, 2, 5, 4, '#4a5058'); tbl(m, 4, -1.5, 1.2, 4, mat=WOOD)
    for k in range(3): candle(m, 4, -3 + k * 1.5, .78, i=2.5)
    for y in (-3, 1, 4.5): banner(m, W / 2 - .1, y, 5, 1.3, 3, '#34452f', '#a88a4a', -90, .2, int(y))
    shelf(m, -3.6, D / 2 - .25, 0, 2, 2.6, 11); chest(m, 3.8, 6, 0)
    chandelier(m, 0, -1, 4.2, 1.2, 12, 1.8); doorway(m, 0, -D / 2, 180, 1.8, 2.8)
    m.spot('a', -.2, 1.2, 140); m.spot('c', -2.4, 2.6, 70); m.spot('b', 0, 3, 0)
    m.mark('window', -W / 2, 2.5, 2.8)
    marks(m, 0, 0, 1, W, D)


# ------------------------------------------------------------------ Orgoreyn
def office_lamp(m, x, y, H, i=14, live=False, c='#e8f0ff'):
    m.box(PLATE, x, y, H - .5, 1.6, .4, .1); m.box(glow(c), x, y, H - .53, 1.5, .3, .04); m.rod(IRONM, (x, y, H - .4), (x, y, H), .02, n=4)
    m.light(x, y, H - .8, c, i, .5, live)


@room()
def r_ward(m):
    W, D, H = 10, 12, 3.8
    shell(m, W, D, H, M('plaster', '#c8d0c8'), M('floor', '#b0b8b0'), PLASTER, None, M('concrete', '#8aa098'), (.12, .13, .13), .9)
    for s in (-1, 1):
        for k in range(3):
            y = -3.5 + k * 3.5
            with m.at(s * 3.8, y, 0, -s * 90):
                m.box(STEEL, 0, 0, .5, 1, 2, .06); m.box(cloth('#d8dcd8'), 0, 0, .56, .95, 1.95, .15, .04); m.box(cloth('#7a8a90'), 0, -.3, .68, 1, 1.3, .08, .03)
                for q in (-1, 1):
                    for e in (-1, 1): m.rod(STEEL, (q * .48, e, 0), (q * .48, e, 1.1 if e > 0 else .8), .025, n=5)
                m.rod(STEEL, (-.48, 1, 1.1), (.48, 1, 1.1), .025, n=5); m.solid(0, 0, 1, 2)
            m.box(STEEL, s * 4.6, y + 1.1, 0, .5, .5, .8); tankard(m, s * 4.6, y + 1.1, .8, STEEL)
        win(m, s * W / 2, 1.75, 1.5, -s * 90, 1.2, 1.5, '#c8d8e8', 10)
    for y in (-3, 0, 3): office_lamp(m, 0, y, H, 10, y == 0)
    doorway(m, 0, -D / 2, 180, 1.6, 2.4, PLATE, CONC)
    marks(m, 0, 0, 1, W, D)


def orgota_room(m, W, D, H, wall='#c8b8a0', amb=(.08, .07, .065)):
    shell(m, W, D, H, M('plaster', wall), M('boards', '#c0a890'), PLASTER, None, M('panel', '#ffffff'), amb, .8)


@room()
def r_salon(m):
    W, D, H = 10, 9, 4
    orgota_room(m, W, D, H)
    hearth(m, 0, D / 2, 0, 2, 1.3, H, PALE, .8, 10)
    rug(m, 0, .5, 6, 5, '#3a4a6a')
    m.cyl(WOOD, 0, 1.2, .5, .6, .06, n=28, b=.015); m.lathe(WOOD, [(.35, 0), (.3, .06), (.1, .15), (.08, .4), (.2, .5)], 0, 1.2, n=16); m.solid(0, 1.2, 1, 1)
    jug(m, 0, 1.2, .56, gloss('#8a5a28'), .85); [props.goblet(m, .32 * math.cos(k * 2), 1.2 + .32 * math.sin(k * 2), .56, SILVER) for k in range(3)]
    for i, a in enumerate((-100, 100, 30)):
        x, y = math.sin(rad(a)) * 1.7, 1.2 + math.cos(rad(a)) * 1.7
        seat(m, f'seat{i + 1}', x, y, face_to(x, y, 0, 1.2), 'arm', c=['#7a4a3a', '#4a5a7a', '#6a6a4a'][i])
    for s in (-1, 1):
        win(m, s * W / 2, 1, 1.0, -s * 90, 1.2, 2.2, '#7088b8', 6, curtain='#6a2a3a')
        shelf(m, s * 3.2, D / 2 - .25, 0, 2, 2.8, s + 20)
        props.sideboard(m, s * (W / 2 - .35), -2.3, -s * 90, 2.2)
        props.picture(m, s * W / 2, -2.3, 1.7, -s * 90, 1.5, 1.0, s + 4)
        props.sconce(m, s * (W / 2), -.6, 2.5, -s * 90, 5); props.sconce(m, s * 2.6, -D / 2, 2.5, 180, 5)
        props.picture(m, s * 3.4, -D / 2, 1.6, 180, .8, 1.1, s + 7)
    chandelier(m, 0, 0, 3.2, .8, 14, .8); doorway(m, 0, -D / 2, 180, 1.6, 2.6)
    m.light(0, -2.5, 2.8, '#ffd0a0', 5, .8)
    marks(m, 0, -1.9, 1.1, W, D)


@room()
def r_suite(m):
    W, D, H = 8, 8, 3.6
    orgota_room(m, W, D, H, '#d0c0b0', (.12, .12, .13))
    win(m, 0, D / 2, .9, 0, 1.6, 2.2, '#d0dcf0', 30, True, '#8a3a3a')
    props.bed(m, -3, 1.5, 0, '#8a4a4a', 1.6); armchair(m, 2.6, 1.8, -60, '#5a6a8a'); armchair(m, 2.8, -.4, -110, '#5a6a8a')
    tbl(m, 1.2, 3.2, 1.2, .7); m.box(gloss('#6a5040'), 1.2, 3.2, .78, .5, .25, .3, .04); plate(m, .85, 3.1, .78)
    for k in range(8): m.box(glow('#c04a20') if k % 2 else IRONM, -1.6 + k * .08 - .3, D / 2 - .15, .2, .06, .15, .6)
    m.light(-1.6, D / 2 - .6, .6, '#ff7040', 2)
    rug(m, 0, 0, 4, 4, '#6a5a7a'); lamp(m, 0, 0, 2.9, '#ffe0c0', 8, drop=.7); doorway(m, 0, -D / 2, 180)
    props.sideboard(m, -W / 2 + .35, -2, 90, 1.8); props.picture(m, -W / 2, -2, 1.6, 90, 1.2, .9, 2); props.picture(m, W / 2, .7, 1.6, -90, 1.4, 1, 3); props.picture(m, -2.4, -D / 2, 1.5, 180, .9, 1.1, 5)
    marks(m, 0, -.3, 1, W, D)


@room()
def r_banquet(m):
    W, D, H = 12, 16, 6
    shell(m, W, D, H, M('plaster', '#e8e4dc'), M('paving', '#d8d0c8'), PLASTER, None, M('pale'), (.16, .15, .14), 1.1)
    tbl(m, 0, 0, 1.8, 8, cover='#e0dcd4'); m.box(cloth('#7a5a2a'), 0, 0, .79, .5, 8.06, .006)
    k = 0
    order = [(-1, 0), (-1, 1.6), (-1, -1.6), (0, 4.6), (1, 0), (1, 1.6), (1, -1.6), (1, 3.2), (-1, 3.2)]
    for s, y in order:
        k += 1
        if s == 0: seat(m, f'seat{k}', 0, y, 0, high=1.3, seat='#8a6a30'); plate(m, 0, 3.6, .79); continue
        seat(m, f'seat{k}', s * 1.35, y, -s * 90 if s > 0 else 90, high=1.2, seat='#8a6a30')
        plate(m, s * .65, y, .79); props.goblet(m, s * .45, y + .25, .79, SILVER)
        for q in (-1, 1): m.box(SILVER, s * .65, y + q * .18, .79, .16, .015, .006)
    for i, y in enumerate((-2.6, -.9, .9, 2.6)):
        [props.fruit, lambda m, x, y, z, seed=0: props.roast(m, x, y, z, 90)][i % 2](m, 0, y, .795, **({} if i % 2 else {'seed': i}))
        bowl(m, .2, y + .45, .79, gloss('#d8d4cc'), '#6a3a1a'); props.loaf(m, -.18, y + .5, .79, .9, 60, i); props.loaf(m, .15, y - .5, .79, .8, 20, i + 5)
        jug(m, -.2, y - .45, .79, SILVER, .8)
        for q in (-.3, .3): candle(m, 0, y + q * 2.6, .79, i=1.5)
    for s in (-1, 1):
        for y in (-5, 0, 5):
            m.box(PALE, s * (W / 2 - .3), y, 0, .6, .8, H)
            if y < 5: win(m, s * W / 2, y + 2.5, 1.5, -s * 90, 1, 3, '#c8d4f0', 12)
        tbl(m, s * 5, -6.5, 2.5, .8, cover='#c8b8a0'); [bowl(m, s * 5 + q * .6, -6.5, .79) for q in (-1, 0, 1)]
    for y in (-3, 3): chandelier(m, 0, y, 4.2, 1.3, 40, 1.8)
    banner(m, 0, D / 2 - .1, 5.2, 3, 3.5, '#8a6a2a', '#e8e0c8'); doorway(m, 0, -D / 2, 180, 2.4, 3.2)
    for s in (-1, 1):
        props.picture(m, s * 3.6, D / 2, 2, 0, 1.6, 2, s + 2); props.sideboard(m, s * 3.6, D / 2 - .35, 0, 2.2)
        for y in (-5, 0, 5): props.sconce(m, s * (W / 2 - .6), y, 2.8, -s * 90, 6)
    marks(m, 0, -6, 1, W, D)


@room()
def r_council(m):
    W, D, H = 24, 24, 10
    shell(m, W, D, H, M('pale', '#e8e0d0'), M('floor', '#c8c0b0'), PLASTER, None, None, (.14, .14, .14), 1.6)
    seats = []
    for t in range(3):
        R = 6 + t * 1.8; z = t * .6
        m.lathe(M('panel'), [(R, z + .72), (R, z)], n=44, arc=220, a0=-20, smooth=False)
        m.lathe(WOOD, [(R + .55, z + .72), (R + .55, z + .79), (R - .05, z + .79), (R - .05, z + .72)], n=44, arc=220, a0=-20, smooth=False)
        m.lathe(WOOD, [(R + .55, z + .72), (R + .55, z)], n=44, arc=220, a0=-20, smooth=False)
        m.lathe(GOLD, [(R - .01, z + .64), (R - .01, z + .58)], n=44, arc=220, a0=-20)
        if t:
            m.lathe(M('floor'), [(R + 1.8, z), (R, z)], n=44, arc=220, a0=-20, smooth=False)
            m.lathe(WOOD, [(R, z), (R, z - .6)], n=44, arc=220, a0=-20, smooth=False)
        for i in range(11):
            a = rad(-10 + i * 20); x, y = math.cos(a) * (R + 1.05), math.sin(a) * (R + 1.05)
            face = math.degrees(a) - 90
            with m.at(x, y, z, face):
                m.box(WOOD, 0, 0, 0, .5, .45, .42); m.box(cloth('#4a4a6a'), 0, 0, .42, .56, .5, .1, .03); m.box(cloth('#4a4a6a'), 0, .27, .45, .56, .1, .75, .03)
                if i % 2 == t % 2: m.box(plain('#d8d0c0'), 0, -.75, .79, .3, .22, .02)
            seats.append([round(x, 2), round(z, 2), round(-y, 2), round(rad(face), 3)])
    m.meta['seats'] = seats
    m.lathe(M('panel'), [(11.4, 3.2), (11.4, 1.2)], n=44, arc=220, a0=-20, smooth=False)
    m.cyl(M('carpet', '#7a6c50'), 0, 0, 0, 4, .02, n=32); m.cyl(M('carpet', '#4e4a58'), 0, 0, .005, 3.6, .02, n=32)
    # the speaker's dais and lectern
    m.box(PALE, 0, 4.6, 0, 3.4, 2.2, .4, .05); m.box(PALE, 0, 3.3, 0, 2.4, .5, .2, .03)
    m.box(M('panel'), 0, 3.95, .4, .5, .35, .95, .03, top=(1.3, 1.2)); m.box(WOOD, 0, 3.95, 1.35, .85, .55, .06, .02)
    m.cyl(GOLD, 0, 3.73, 1.05, .14, .03, n=20, rx=90)
    m.sheet(M('pane', '#e8d8b0'), lambda u, v: ((u - .5) * 5, D / 2 - .1, 4.5 + v * 4.5), 2, 2, two=False)
    for k in range(6): m.box(WOOD, -2.5 + k, D / 2 - .2, 4.5, .15, .2, 4.5)
    for z in (4.4, 9): m.box(WOOD, 0, D / 2 - .2, z, 5.3, .3, .2)
    for s in (-1, 1): banner(m, s * 5, D / 2 - .15, 9, 2, 5, '#3a4a6a', '#c8a850', 0, 0, s + 3)
    for a in range(0, 360, 60): m.light(math.cos(rad(a)) * 6, math.sin(rad(a)) * 6, 8, '#fff4e0', 70, 1.5, a in (60, 240))
    for a in range(0, 360, 45): m.box(glow('#c8c8d0'), math.cos(rad(a)) * 5, math.sin(rad(a)) * 5, H - .1, 2, 2, .1)
    m.spot('throne', 0, 4.6, 0, .4); m.spot('a', 0, -.5, 180); m.spot('c', -3.0, 1.5, 60); m.spot('d', 3.0, 1.5, -60); m.spot('e', -3.4, -1.2, 100); m.spot('b', 1, 1, -150)
    m.spot('start', 0, -8, 180)
    marks(m, 0, 0, 1, W, D)

@room()
def r_factory(m):
    W, D, H = 14, 16, 6
    shell(m, W, D, H, M('ribbed', '#c0c0c0'), M('floor'), CONC, None, None, (.08, .085, .09), 1.1)
    for s in (-1, 1):
        for k in range(3):
            x, y = s * 4, -4 + k * 4.5
            paint = gloss('#4e6460')
            m.box(paint, x, y, 0, 1.8, 2.6, 1.1, .05); m.box(DARK, x, y, 1.1, 1.85, 2.65, .06); m.box(paint, x + s * .4, y, 1.1, .8, 1.2, 1.4, .05)
            m.box(paint, x, y, 2.3, 1.4, .8, .4, .04)
            m.cyl(STEEL, x - s * .4, y, 1.5, .1, .8, n=12); m.box(STEEL, x - s * .4, y, 1.4, .4, .4, .12, .02)
            m.box(glow('#c06020'), x - s * .91, y, .7, .02, .5, .1)
            for q in range(3): m.cyl(glow('#60c080') if q else glow('#c03020'), x - s * .9, y - .9 + q * .15, .85, .04, .03, n=8, ry=-s * 90)
            m.tube(DARK, [(x + s * .4, y + .6, 2), (x + s * .4, y + 1, 2.2), (x + s * .4, y + 1.2, 1.1)], .05, 6)
            for q in range(4): m.box(gloss('#a8b8c0'), x - s * .6, y + .5 + q * .2, 1.16, .15, .15, .1, .01)
            m.solid(x, y, 1.8, 2.6)
        m.tube(IRONM, [(s * 6.5, -8, 4.5), (s * 6.5, 8, 4.5)], .25, 10); m.tube(BRONZE, [(s * 6.6, -8, 3.8), (s * 6.6, 8, 3.8)], .1, 8)
    for y in (-5, 0, 5):
        office_lamp(m, 0, y, H, 30, y == 0); m.box(IRONM, 0, y, H - .4, W, .3, .4)
    for i in range(5): crate(m, -2 + i, 7.2, 0, .8)
    m.box(gloss('#4e6460'), 0, 2.2, 0, 2.4, 1, .85, .04); m.box(DARK, 0, 2.2, .85, 2.6, .8, .08); m.solid(0, 2.2, 2.4, 1)
    for q in range(12): m.cyl(STEEL, -1.2 + q * .218, 1.8, .95, .04, .8, n=8, rx=-90)
    for q in range(5): m.box(gloss('#a8b8c0'), -.9 + q * .45, 2.2, .99, .2, .2, .14, .015); m.box(gloss('#8098a8'), -.9 + q * .45, 2.2, 1.13, .21, .21, .03, .01)
    for q in range(3): m.box(gloss('#a8b8c0'), 1.8, 2 + (q % 2) * .25, (q // 2) * .2 + 0, .22, .22, .18, .015)
    m.spot('a', -.6, 1.2, 180); m.spot('b', .8, 1.2, 200)
    marks(m, 0, -1, 1, W, D)


@room()
def r_garret(m):
    W, D, H = 5, 5, 2.8
    shell(m, W, D, H, M('plaster', '#a09888'), BOARDS, PLANK, TIMBER, None, (.04, .04, .05), .5)
    win(m, 0, D / 2, 1.1, 0, .8, 1.1, '#5068a0', 4)
    m.box(cloth('#6a6458'), -1.6, .8, 0, 1, 2, .25, .08, seg=2); props.pelt(m, -1.6, .5, 1.05, 1.3, .25, '#6a5c50', .06, drop=.1)
    props.pelt(m, 0, .2, 1.4, 1.4, 0, '#6a5a48', .03, seed=4)
    tbl(m, 1.8, 1.6, .9, 1.2, mat=TIMBER); m.box(plain('#d8ccb0'), 1.7, 1.5, .78, .25, .32, .03); candle(m, 1.9, 2.0, .78, i=5)
    m.light(1.2, 1.2, 1.6, '#ffa860', 3, .2, True); stool(m, 1.1, 1.5); chest(m, 1.9, -1.8, -90, .9)
    m.spot('a', 0, .2, 20)
    marks(m, 0, 0, .7, W, D)


@room()
def r_cell(m):
    W, D, H = 5, 6, 3.2
    shell(m, W, D, H, M('concrete', '#a8a8a0'), M('floor', '#909088'), CONC, None, None, (.1, .1, .1), .6)
    office_lamp(m, 0, 0, H, 16, True, '#f0f8ff'); office_lamp(m, 0, 1.8, H, 8)
    m.box(STEEL, -1.6, 1.5, .8, .8, 2, .06); m.box(STEEL, -1.6, 1.5, 0, .2, .2, .8); m.solid(-1.6, 1.5, .8, 2)
    for y in (1, 2): m.box(HIDE, -1.6, y, .86, .84, .08, .02)
    m.box(STEEL, 1.8, 2.2, 0, .6, .6, 1); doorway(m, 0, -D / 2, 180, 1.2, 2.2, PLATE, IRONM)
    marks(m, .2, -.4, .8, W, D)


@room()
def r_truck(m):
    W, D, H = 2.8, 7, 2.5
    shell(m, W, D, H, M('metal', '#a0a0a0'), M('planks', '#807870'), PLATE, None, None, (.03, .035, .045), .5)
    for i in range(8):
        for s in (-1, 1): m.box(IRONM, s * (W / 2 - .04), -3.2 + i * .9, 0, .08, .1, H)
        m.box(IRONM, 0, -3.2 + i * .9, H - .08, W, .1, .08)
    m.box(glow('#8098c8'), 0, -D / 2 + .03, 1.7, 1.2, .04, .18)
    for k in range(12): m.box(IRONM, -.6 + k * .11, -D / 2 + .06, 1.7, .015, .02, .18)
    m.light(0, -D / 2 + .6, 1.8, '#8aa0d0', 3.5, .3, True); m.light(0, 1.5, 2.2, '#6070a0', .8, .5)
    m.cyl(plain('#8a9098'), .9, 3, 0, .15, .4, n=10)
    for n, (x, y) in zip('abcde', ((-.8, .2), (.8, .6), (-.8, 1.6), (.8, -.8), (.8, 2.2))): m.spot(n, x, y, 90 if x < 0 else -90)
    marks(m, 0, 0, .6, W, D)


@room()
def r_cellar(m):
    W, D, H = 10, 12, 4
    shell(m, W, D, H, RUBBLE, M('mud', '#a09080'), RUBBLE, None, None, (.025, .025, .03), .9)
    for y in (-3, 1, 5):
        for s in (-1, 1): m.box(RUBBLE, s * 3, y, 0, .8, .8, H); m.solid(s * 3, y, .8, .8)
        m.box(TIMBER, 0, y, H - .4, W, .4, .4)
    r = random.Random(3)
    for i in range(14): sack(m, r.choice((-4.3, 4.3)) + r.uniform(-.2, .2), r.uniform(-5, 5), (i % 3) * .3 if i > 9 else 0, r.uniform(0, 90))
    m.ball(M('stubble'), 3.5, 4.8, 0, 1.8, (1, 1, .6), 2)
    doorway(m, 0, -D / 2, 180, 2, 2.6, PLANK, RUBBLE); m.box(glow('#ff9040'), 0, -D / 2 + .12, 2.3, 1.6, .02, .05)
    m.light(0, -D / 2 + 1, 2.4, '#ff8840', 4, .4); m.light(0, 1, 3.2, '#7080b0', 5, 1, True); m.light(-2, 3, 2.5, '#6070a0', 2, 1)
    m.stairs(RUBBLE, 0, -D / 2 + 1.5, 0, 2.4, 3, .15, .4, 180)
    m.spot('end', 0, -3.8, 0); m.spot('start', 0, -2.5, 180)
    marks(m, 0, 1, 1.3, W, D)


@room()
def r_barracks(m):
    W, D, H = 7, 18, 3.6
    shell(m, W, D, H, M('planks', '#9a948c'), M('floor'), PLANK, TIMBER, None, (.07, .075, .08), 1.0)
    r = random.Random(5)
    for s in (-1, 1):
        for z in (.45, 2.05):
            m.box(PLANK, s * (W / 2 - .8), 0, z - .08, 1.6, D - 2, .08)
            m.box(TIMBER, s * (W / 2 - 1.6), 0, z - .16, .08, D - 2, .2)
            for k in range(8):
                y = -7 + k * 2
                if s < 0 and z < 1 and k in (3, 4): continue
                c = r.choice(['#5a5850', '#4e5048', '#625c54', '#55585c'])
                m.box(cloth('#6a665c'), s * (W / 2 - .8), y, z, 1.3, 1.85, .07, .03)
                if r.random() < .75: m.loft(cloth(c), [[(s * (W / 2 - .8) + math.cos(a * .628) * (.3 + .08 * math.sin(j)), y - .8 + j * .26, z + .07 + max(0, math.sin(a * .628)) * (.16 + .08 * math.sin(j * .8 + k))) for a in range(10)] for j in range(7)], 10)
        for k in range(9):
            if s < 0 and k in (3, 4): continue
            m.box(TIMBER, s * (W / 2 - 1.6), -8 + k * 2, 0, .1, .1, H)
        m.solid(s * (W / 2 - .8), 0, 1.6, D - 2)
        for k in range(4): win(m, s * W / 2, -6 + k * 4, 2.7, -s * 90, 1, .5, '#a0b0c8', 5)
    # the bunk where Genly lies and Asra sits
    for y in (-1, 1): m.box(cloth('#6a665c'), -(W / 2 - .8), y, .45, 1.3, 1.9, .07, .03)
    m.box(cloth('#7a766c'), -2.5, -1.65, .52, .5, .3, .08, .03)
    m.cyl(IRONM, 0, 6, 0, .35, .9, n=12); m.cyl(IRONM, 0, 6, .9, .08, H - .9, n=8); m.box(glow('#a03a10'), 0, 5.65, .3, .2, .02, .12); m.light(0, 5.3, .5, '#ff7030', 2, .2)
    m.solid(0, 6, .8, .8)
    for y in (-4, 0, 4): lamp(m, 0, y, 3.0, '#c8d0e0', 5, y == 0, .6)
    m.light(-1.0, -.6, 1.8, '#c0c8d8', 3, .5, True)
    doorway(m, 0, -D / 2, 180, 1.4, 2.3, PLATE, TIMBER)
    m.spot('a', -2.5, -1, 180, .52); m.spot('b', -2.3, .6, 30, .52)
    marks(m, 0, 0, .8, W, D)


@room()
def r_tent(m):
    """Inside the polyskin tent, lit by the Chabe stove."""
    m.grid = .4; m.amb = (.04, .035, .035); m.bounce = .5; m.meta['room'] = [2.4, 2.4, 2.3]; m.meta['tent'] = 1
    R, H, N = 2.7, 2.35, 8
    def f(u, v, inset=0):
        a = u * 2 * math.pi; k = (u * N) % 1
        el = v * math.pi / 2 * .97
        sag = math.sin(k * math.pi) * .035 * (1 - v * .5)
        wr = .012 * noise.noise(V((math.cos(a) * 4, math.sin(a) * 4, v * 5)))
        r = R * math.cos(el) ** .8 * (1 - sag - wr) - inset
        return (r * math.cos(a), r * math.sin(a), H * math.sin(el) - inset * .5)
    m.sheet(M('polyskin', '#d8a070'), lambda u, v: f(1 - u, v), 64, 16, two=False, uvr=(N, 0, 0, 1))
    # groundsheet and skirt
    m.cyl(M('leather', '#6a5a4c'), 0, 0, -.05, R, .05, n=32)
    m.sheet(M('leather', '#5a4c40'), lambda u, v: f(1 - u, v * .06, .015), 48, 2, two=False, uvr=(0, 0, 20, .5))
    for i in range(N): m.tube(M('steel', '#5a5650'), [f(i / N, v / 12, .03) for v in range(13)], .014, 6)
    m.cyl(DARK, 0, 0, H - .12, .16, .08, n=12)
    # the valve door at the back
    with m.at(0, 2.45, .75, rx=-18):
        m.cyl(M('leather', '#2e2824'), 0, 0, 0, .48, .04, n=24, rx=90)
        m.torus(DARK, 0, -.05, 0, .5, .05, 24, 6, rx=90)
        m.torus(M('leather', '#6a5444'), 0, -.08, 0, .56, .06, 24, 6, rx=90)
        for k in range(8):
            a = k * .785; m.rod(plain('#a89878'), (math.cos(a) * .45, -.06, math.sin(a) * .45), (0, -.1, 0), .006, n=4)
        m.ball(plain('#a89878'), 0, -.1, 0, .04, sub=1)
    craft.chabe(m, 0, .75, 0)
    m.cyl(plain('#3a3a3a'), 0, .75, 0, .26, .01, n=16)
    m.light(0, .75, .5, '#ff9a58', 2.6, .12, True, True); m.light(0, -.6, 1.6, '#ffc8a0', 1.2, .5); m.light(0, 1.6, 1.6, '#8098c8', .35, .5)
    # sleeping pads
    for s, c in ((-1, '#5e5044'), (1, '#74665a')):
        with m.at(s * 1.15, 0, 0, s * 6):
            m.box(cloth('#4a4a44'), 0, 0, 0, .85, 2.1, .07, .03, seg=2)
            props.pelt(m, 0, 0, .95, 2.15, .06, c, .05, seed=s + 3)
            m.box(cloth('#5e5448'), 0, .85, .08, .5, .3, .1, .045, seg=2)
    # camp clutter
    m.lathe(STEEL, [(0, 0), (.1, 0), (.11, .12), (.1, .12), (.095, .02), (0, .02)], .45, 1.15, n=14)
    m.torus(STEEL, .45, 1.15, .12, .1, .005, 12, 4, rx=90, arc=180)
    tankard(m, -.42, 1.0, 0, STEEL); tankard(m, .45, .45, 0, STEEL); bowl(m, -.45, .55, 0, STEEL, '#6a4a2a')
    for i, (x, y, c) in enumerate(((-.75, 1.95, '#6a5c48'), (.8, 1.9, '#5a5448'), (-1.75, 1.2, '#7a6a50'))):
        sack(m, x, y, 0, i * 50, c, .75)
    for i in range(5): m.box(plain(['#8a3a2a', '#a89878', '#6a7a5a'][i % 3]), 1.55 - (i % 3) * .16, 1.3 + (i // 3) * .02, (i // 3) * .09, .14, .1, .08, .01, rz=20)
    # a notebook and a folded map
    m.box(M('leather', '#3a2a20'), .5, -.2, 0, .16, .22, .03, rz=25); m.box(plain('#a89a80'), -.45, -.1, 0, .36, .28, .006, rz=-15)
    for k in range(3): m.box(plain('#5a6070'), -.45 + k * .04 - .04, -.1 + k * .06 - .06, .006, .22 - k * .05, .008, .002, rz=-15 + k * 20)
    # a coil of line and boots by the door
    for k in range(4): m.torus(plain('#a08a60'), -1.9, -.9, .03 + k * .03, .2 - k * .01, .018, 16, 5)
    for k in range(2):
        with m.at(1.9 + k * .16, -.9 + k * .05, 0, 30 + k * 15):
            m.box(M('leather', '#3a2c24'), 0, 0, 0, .12, .28, .1, .03); m.cyl(M('leather', '#3a2c24'), 0, .07, .05, .065, .25, n=10); m.torus(fur('#8a7a68'), 0, .07, .3, .065, .025, 10, 5)
    # mittens drying on a line
    m.tube(plain('#a89878'), [(-1.6, 1.3, 1.55), (0, 1.5, 1.4), (1.6, 1.3, 1.55)], .005, 4)
    for x, c in ((-.9, '#6a3a2a'), (-.7, '#6a3a2a'), (.8, '#4a4a50')):
        m.box(cloth(c), x, 1.42, 1.22 + abs(x) * .08, .1, .04, .18, .02)
    m.spot('a', -.95, -.05, 70); m.spot('b', .95, -.05, -70)
    marks(m, 0, 0, .8, 4, 4)
